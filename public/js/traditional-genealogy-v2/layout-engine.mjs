import { resolveConfig } from './config.mjs';

function estimatedCardSize(member, config) {
    const { minCardWidthMm, maxCardWidthMm, cardHeightMm } = config.layout;
    const nameLength = Array.from(member.full_name).length;
    const longestWord = member.full_name.split(/\s+/)
        .reduce((longest, word) => Math.max(longest, Array.from(word).length), 0);
    const widthMm = Math.max(
        minCardWidthMm,
        Math.min(maxCardWidthMm, Math.max(cardWidthDefault(config), 34 + longestWord * 1.4, 34 + nameLength * 0.55))
    );
    const charsPerLine = Math.max(12, Math.floor(widthMm * 0.48));
    let lineCount = 0;
    let lineLength = 0;
    member.full_name.split(/\s+/).forEach(word => {
        let remainingLength = Array.from(word).length;
        while (remainingLength > charsPerLine) {
            if (lineLength > 0) {
                lineCount++;
                lineLength = 0;
            }
            lineCount++;
            remainingLength -= charsPerLine;
        }
        const candidateLength = lineLength ? lineLength + 1 + remainingLength : remainingLength;
        if (candidateLength > charsPerLine && lineLength > 0) {
            lineCount++;
            lineLength = remainingLength;
        } else {
            lineLength = candidateLength;
        }
    });
    if (lineLength > 0) lineCount++;
    lineCount = Math.max(1, lineCount);
    const heightMm = Math.max(cardHeightMm, 9 + lineCount * 5 + 9);
    return { widthMm, heightMm };
}

function cardWidthDefault(config) {
    return config.layout.cardWidthMm;
}

function textCompare(first, second) {
    return String(first ?? '').localeCompare(String(second ?? ''), 'vi', { numeric: true });
}

function orderCompare(first, second) {
    const firstOrder = Number.isFinite(first.order) && first.order > 0
        ? first.order
        : Number.MAX_SAFE_INTEGER;
    const secondOrder = Number.isFinite(second.order) && second.order > 0
        ? second.order
        : Number.MAX_SAFE_INTEGER;
    return firstOrder - secondOrder;
}

function sortMembers(first, second, graph) {
    const firstParents = (graph.parentIds.get(first.id) || []).slice().sort(textCompare).join('|');
    const secondParents = (graph.parentIds.get(second.id) || []).slice().sort(textCompare).join('|');
    const firstCluster = graph.spouseClusterById.get(first.id) || first.id;
    const secondCluster = graph.spouseClusterById.get(second.id) || second.id;
    return textCompare(firstParents, secondParents)
        || textCompare(firstCluster, secondCluster)
        || textCompare(first.branch, second.branch)
        || orderCompare(first, second)
        || textCompare(first.full_name, second.full_name)
        || textCompare(first.id, second.id);
}

export function calculateLayout(graph, inputConfig) {
    const config = resolveConfig(inputConfig);
    const layoutConfig = config.layout;
    const rowData = graph.generations.map(generation => {
        const members = (graph.orderedByGeneration.get(generation) || [])
            .slice()
            .sort((first, second) => sortMembers(first, second, graph));
        const sizes = new Map(members.map(member => [member.id, estimatedCardSize(member, config)]));
        const width = members.reduce((total, member) => total + sizes.get(member.id).widthMm, 0)
            + Math.max(0, members.length - 1) * layoutConfig.horizontalGapMm;
        const height = members.reduce(
            (maximum, member) => Math.max(maximum, sizes.get(member.id).heightMm),
            layoutConfig.cardHeightMm
        );
        return { generation, members, sizes, width, height };
    });
    const maxRowWidth = rowData.reduce((maximum, row) => Math.max(maximum, row.width), 0);
    const canvasWidthMm = Math.max(
        config.paper.widthMm,
        maxRowWidth + layoutConfig.marginMm * 2
    );
    const rowsHeight = rowData.reduce((total, row) => total + row.height, 0)
        + Math.max(0, rowData.length - 1) * layoutConfig.verticalGapMm;
    const canvasHeightMm = Math.max(
        config.paper.heightMm,
        layoutConfig.headerMm + layoutConfig.marginMm * 2 + rowsHeight + layoutConfig.footerMm
    );

    const cards = [];
    const positions = new Map();
    let rowY = layoutConfig.headerMm + layoutConfig.marginMm;
    rowData.forEach((row, generationIndex) => {
        let x = (canvasWidthMm - row.width) / 2;
        const y = rowY;
        row.members.forEach(member => {
            const size = row.sizes.get(member.id);
            const card = {
                id: member.id,
                member,
                x,
                y,
                width: size.widthMm,
                height: row.height,
                generation: graph.generationById.get(member.id),
                generationIndex,
                spouseClusterId: graph.spouseClusterById.get(member.id)
            };
            cards.push(card);
            positions.set(member.id, card);
            x += size.widthMm + layoutConfig.horizontalGapMm;
        });
        rowY += row.height + layoutConfig.verticalGapMm;
    });

    const connectors = graph.parentLinks.flatMap(link => {
        const parent = positions.get(link.parentId);
        const child = positions.get(link.childId);
        return parent && child ? [{
            type: 'parent-child',
            parentId: link.parentId,
            childId: link.childId,
            x1: parent.x + parent.width / 2,
            y1: parent.y + parent.height,
            x2: child.x + child.width / 2,
            y2: child.y
        }] : [];
    });
    const spouseConnectors = graph.spouseLinks.flatMap(link => {
        const first = positions.get(link.a);
        const second = positions.get(link.b);
        if (!first || !second) return [];
        const left = first.x <= second.x ? first : second;
        const right = left === first ? second : first;
        return [{
            type: 'spouse',
            memberA: link.a,
            memberB: link.b,
            x1: left.x + left.width,
            y1: left.y + left.height / 2,
            x2: right.x,
            y2: right.y + right.height / 2
        }];
    });

    const warnings = [...graph.warnings];
    const availableWidth = config.paper.widthMm - layoutConfig.marginMm * 2;
    const denseRows = rowData.filter(row => row.width > availableWidth);
    if (denseRows.length) {
        warnings.push({
            code: 'WIDE_GENERATION',
            generations: denseRows.map(row => row.generation),
            message: `Các đời ${denseRows.map(row => row.generation).join(', ')} rộng hơn một tờ A0; bản liên tục sẽ tự mở rộng, bản ghép sẽ chia nhiều tờ.`
        });
    }

    return {
        canvas: {
            widthMm: canvasWidthMm,
            heightMm: canvasHeightMm,
            minX: 0,
            minY: 0
        },
        cards,
        connectors,
        spouseConnectors,
        positions,
        rows: rowData.map(row => ({
            generation: row.generation,
            count: row.members.length,
            widthMm: row.width,
            heightMm: row.height
        })),
        warnings,
        stats: {
            memberCount: graph.members.length,
            cardCount: cards.length,
            generationCount: graph.generations.length,
            maxMembersInGeneration: rowData.reduce(
                (maximum, row) => Math.max(maximum, row.members.length),
                0
            ),
            canvasWidthMm,
            canvasHeightMm
        }
    };
}
