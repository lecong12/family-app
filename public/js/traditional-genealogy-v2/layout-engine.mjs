import { branchLabelOf, comparePdfBranches } from '../pdf-family-data.mjs';
import { DRAGON_PAIR_ARTWORK, TRADITIONAL_HEADER_ARTWORK } from './assets.mjs';
import { resolveConfig } from './config.mjs';

function estimatedCardSize(member, config, generation) {
    const { cardWidthMm, cardHeightMm, minCardWidthMm, maxCardWidthMm } = config.layout;
    const portraitFromGeneration = Number(config.layout.portraitFromGeneration) || 6;
    if (Number(generation) > 0 && Number(generation) < portraitFromGeneration) {
        return {
            widthMm: config.layout.landscapeCardWidthMm,
            heightMm: config.layout.landscapeCardHeightMm
        };
    }
    const widthMm = Math.max(
        minCardWidthMm,
        Math.min(maxCardWidthMm, cardWidthMm)
    );
    const heightMm = cardHeightMm;
    return { widthMm, heightMm };
}

function branchKey(member) {
    const value = String(member?.branch ?? '').trim();
    return !value || value === '0' || value.toLocaleLowerCase('vi') === 'gốc'
        ? ''
        : value;
}

function branchLabel(value) {
    const text = String(value).trim();
    const phaiOrdinals = ['Nhất', 'Nhì', 'Ba', 'Bốn', 'Năm', 'Sáu', 'Bảy', 'Tám', 'Chín', 'Mười'];
    const number = /^\d+$/.test(text) ? Number(text) : null;
    if (Number.isInteger(number) && number > 0 && number <= phaiOrdinals.length) {
        return `Phái ${phaiOrdinals[number - 1]}`;
    }

    if (/^phái\b/i.test(text)) return text;
    const chiMatch = /^chi\b\s*(.*)$/i.exec(text);
    if (chiMatch) {
        const suffix = chiMatch[1].replace(/^thứ\s+/i, '').trim();
        const ordinal = {
            'nhất': 'Nhất',
            'hai': 'Nhì',
            'nhì': 'Nhì',
            'ba': 'Ba',
            'tư': 'Bốn',
            'bốn': 'Bốn',
            'năm': 'Năm',
            'sáu': 'Sáu',
            'bảy': 'Bảy',
            'tám': 'Tám',
            'chín': 'Chín',
            'mười': 'Mười'
        }[suffix.toLocaleLowerCase('vi')];
        return `Phái ${ordinal || suffix}`.trim();
    }
    return branchLabelOf({ branch: text });
}

function compareFamilyNodes(first, second) {
    const firstBranch = first.branch || '';
    const secondBranch = second.branch || '';
    if (firstBranch !== secondBranch) {
        if (!firstBranch) return 1;
        if (!secondBranch) return -1;
        const branchOrder = comparePdfBranches(
            { branch: firstBranch },
            { branch: secondBranch }
        );
        if (branchOrder) return branchOrder;
    }

    const firstOrder = Number.parseInt(first.representative.order, 10);
    const secondOrder = Number.parseInt(second.representative.order, 10);
    const normalizedFirstOrder = Number.isFinite(firstOrder) && firstOrder > 0
        ? firstOrder
        : Number.MAX_SAFE_INTEGER;
    const normalizedSecondOrder = Number.isFinite(secondOrder) && secondOrder > 0
        ? secondOrder
        : Number.MAX_SAFE_INTEGER;
    if (normalizedFirstOrder !== normalizedSecondOrder) {
        return normalizedFirstOrder - normalizedSecondOrder;
    }
    const nameOrder = String(first.representative.full_name || '')
        .localeCompare(String(second.representative.full_name || ''), 'vi');
    return nameOrder || String(first.id).localeCompare(String(second.id), undefined, { numeric: true });
}

function createFamilyNodes(graph) {
    const rankByMemberId = new Map();
    let rank = 0;
    graph.generations.forEach(generation => {
        (graph.orderedByGeneration.get(generation) || []).forEach(member => {
            rankByMemberId.set(member.id, rank++);
        });
    });

    const nodesById = new Map();
    const nodeByMemberId = new Map();
    graph.members.forEach(member => {
        const id = graph.spouseClusterById.get(member.id) || `member:${member.id}`;
        if (!nodesById.has(id)) {
            nodesById.set(id, {
                id,
                generation: graph.generationById.get(member.id),
                members: [],
                children: [],
                parent: null,
                representative: null,
                branch: '',
                width: 0,
                cardWidth: 0,
                childWidth: 0,
                branchGroups: []
            });
        }
        nodesById.get(id).members.push(member);
        nodeByMemberId.set(member.id, nodesById.get(id));
    });

    const nodes = Array.from(nodesById.values());
    nodes.forEach(node => {
        node.members.sort((first, second) =>
            (rankByMemberId.get(first.id) ?? Number.MAX_SAFE_INTEGER) -
            (rankByMemberId.get(second.id) ?? Number.MAX_SAFE_INTEGER)
        );

        const candidates = node.members.filter(member =>
            [member.fid, member.mid].some(parentId => {
                const parentNode = nodeByMemberId.get(parentId);
                return parentNode && parentNode !== node && parentNode.generation < node.generation;
            })
        );
        candidates.sort((first, second) => {
            const firstHasFather = first.fid
                && nodeByMemberId.get(first.fid)?.generation < node.generation;
            const secondHasFather = second.fid
                && nodeByMemberId.get(second.fid)?.generation < node.generation;
            if (firstHasFather !== secondHasFather) return firstHasFather ? -1 : 1;
            if ((first.gender === 'Nam') !== (second.gender === 'Nam')) {
                return first.gender === 'Nam' ? -1 : 1;
            }
            return (rankByMemberId.get(first.id) ?? Number.MAX_SAFE_INTEGER) -
                (rankByMemberId.get(second.id) ?? Number.MAX_SAFE_INTEGER);
        });
        node.representative = candidates[0]
            || node.members.find(member => member.gender === 'Nam')
            || node.members[0];
        node.branch = branchKey(node.representative);
        node.cardWidth = node.members.reduce((total, member, index) =>
            total + estimatedCardSize(member, graph.config, graph.generationById.get(member.id)).widthMm +
                (index ? graph.config.layout.spouseGapMm : 0), 0);
    });

    const warnings = [];
    nodes.forEach(node => {
        const representative = node.representative;
        const fatherNode = nodeByMemberId.get(representative.fid);
        const motherNode = nodeByMemberId.get(representative.mid);
        const validFatherNode = fatherNode && fatherNode !== node
            && fatherNode.generation < node.generation ? fatherNode : null;
        const validMotherNode = motherNode && motherNode !== node
            && motherNode.generation < node.generation ? motherNode : null;
        if (validFatherNode && validMotherNode && validFatherNode !== validMotherNode) {
            warnings.push({
                code: 'PARENTS_IN_DIFFERENT_FAMILIES',
                memberId: representative.id,
                message: `Cha và mẹ của ${representative.full_name} chưa được ghép vào cùng một cụm gia đình; nhánh được đặt theo cha.`
            });
        }

        node.parent = validFatherNode || validMotherNode;
        if (node.parent) node.parent.children.push(node);
        else if ((fatherNode && fatherNode !== node) || (motherNode && motherNode !== node)) {
            warnings.push({
                code: 'NON_ASCENDING_FAMILY_LINK',
                memberId: representative.id,
                message: `Không thể đặt cụm gia đình của ${representative.full_name} dưới cha/mẹ vì đời không tăng theo quan hệ.`
            });
        }
    });

    return {
        nodes,
        roots: nodes.filter(node => !node.parent),
        warnings
    };
}

function groupChildren(node, siblingGapMm, branchGapMm) {
    const sortedChildren = node.children.slice().sort(compareFamilyNodes);
    const groupsByBranch = new Map();
    sortedChildren.forEach(child => {
        const key = child.branch;
        if (!groupsByBranch.has(key)) groupsByBranch.set(key, []);
        groupsByBranch.get(key).push(child);
    });

    const groups = Array.from(groupsByBranch, ([key, children]) => ({
        key,
        label: key ? branchLabel(key) : '',
        children,
        width: 0,
        childrenWidth: 0,
        left: 0,
        showLabel: false
    })).sort((first, second) => compareFamilyNodes(
        { branch: first.key, representative: { order: 1, full_name: first.label }, id: first.key },
        { branch: second.key, representative: { order: 1, full_name: second.label }, id: second.key }
    ));

    groups.forEach(group => {
        group.childrenWidth = group.children.reduce((total, child) => total + child.width, 0)
            + Math.max(0, group.children.length - 1) * siblingGapMm;
        group.showLabel = Boolean(group.key)
            && (groups.length > 1 || group.key !== node.branch);
        const labelWidth = group.showLabel
            ? Math.max(68, Array.from(group.label).length * 6.2 + 34)
            : 0;
        group.width = Math.max(group.childrenWidth, labelWidth);
    });
    node.branchGroups = groups;
    node.childWidth = groups.reduce((total, group) => total + group.width, 0)
        + Math.max(0, groups.length - 1) * branchGapMm;
}

function createFamilyConnectors(graph, positions, warnings) {
    const parentsByChild = new Map();
    graph.parentLinks.forEach(link => {
        if (!parentsByChild.has(link.childId)) parentsByChild.set(link.childId, []);
        parentsByChild.get(link.childId).push(link.parentId);
    });

    const families = new Map();
    graph.members.forEach(member => {
        const parents = [...new Set(parentsByChild.get(member.id) || [])]
            .filter(parentId => positions.has(parentId))
            .sort((first, second) => String(first).localeCompare(String(second), undefined, { numeric: true }));
        if (!parents.length) return;
        const generation = graph.generationById.get(member.id);
        const key = JSON.stringify([parents, generation]);
        if (!families.has(key)) families.set(key, { parentIds: parents, childIds: [], generation });
        families.get(key).childIds.push(member.id);
    });

    const connectors = [];
    families.forEach(family => {
        const parents = family.parentIds.map(id => positions.get(id)).filter(Boolean);
        const children = family.childIds.map(id => positions.get(id)).filter(Boolean);
        if (!parents.length || !children.length) return;
        const parentBottom = parents.reduce(
            (maximum, card) => Math.max(maximum, card.y + card.height),
            -Infinity
        );
        const leftParent = parents.reduce(
            (left, card) => card.x < left.x ? card : left
        );
        const rightParent = parents.reduce(
            (right, card) => card.x + card.width > right.x + right.width ? card : right
        );
        const childTop = children.reduce(
            (minimum, card) => Math.min(minimum, card.y),
            Infinity
        );
        if (childTop <= parentBottom) {
            warnings.push({
                code: 'NON_FORWARD_PARENT_CONNECTOR',
                memberIds: family.childIds,
                message: `Không thể vẽ đường nối cha mẹ–con cho ${family.childIds.length} thành viên vì các thẻ không nằm ở các đời tăng dần.`
            });
            return;
        }

        const gap = childTop - parentBottom;
        const childBusY = childTop - Math.min(8, gap / 3);
        const parentJoin = parents.length > 1
            ? {
                x: (leftParent.x + leftParent.width + rightParent.x) / 2,
                y: parentBottom
            }
            : {
                x: leftParent.x + leftParent.width / 2,
                y: leftParent.y + leftParent.height
            };
        const childCenters = [...new Map(children.map(card => [
            card.id,
            {
                id: card.id,
                x: card.x + card.width / 2,
                y: card.y
            }
        ])).values()].sort((first, second) =>
            first.x - second.x || String(first.id).localeCompare(String(second.id), undefined, { numeric: true })
        );
        const busLeft = Math.min(parentJoin.x, ...childCenters.map(child => child.x));
        const busRight = Math.max(parentJoin.x, ...childCenters.map(child => child.x));
        connectors.push({
            type: 'parent-family',
            parentIds: family.parentIds,
            childIds: family.childIds,
            parentJoin,
            childCenters,
            busLeft,
            busRight,
            childBusY
        });
    });
    return connectors;
}

export function calculateLayout(graph, inputConfig) {
    const config = resolveConfig(inputConfig);
    const layoutConfig = config.layout;
    const { nodes, roots, warnings: familyWarnings } = createFamilyNodes({
        ...graph,
        config
    });
    const siblingGapMm = layoutConfig.horizontalGapMm;
    const branchGapMm = Math.max(siblingGapMm * 2, 16);
    const rootGapMm = Math.max(branchGapMm, 24);

    nodes.slice().sort((first, second) =>
        second.generation - first.generation || compareFamilyNodes(first, second)
    ).forEach(node => {
        node.children.sort(compareFamilyNodes);
        groupChildren(node, siblingGapMm, branchGapMm);
        node.width = Math.max(node.cardWidth, node.childWidth);
    });
    roots.sort(compareFamilyNodes);
    const rootsWidth = roots.reduce((total, root) => total + root.width, 0)
        + Math.max(0, roots.length - 1) * rootGapMm;
    let canvasWidthMm = Math.max(
        config.paper.widthMm,
        rootsWidth + layoutConfig.marginMm * 2
    );
    const artworkWidthMm = Math.min(
        TRADITIONAL_HEADER_ARTWORK.maxWidthMm,
        Math.max(1, canvasWidthMm - layoutConfig.marginMm * 2)
    );
    const artworkHeightMm = artworkWidthMm *
        TRADITIONAL_HEADER_ARTWORK.height / TRADITIONAL_HEADER_ARTWORK.width
        * TRADITIONAL_HEADER_ARTWORK.displayHeightScale;
    const headerYOffsetMm = TRADITIONAL_HEADER_ARTWORK.topOffsetMm;
    const dragonPairWidthMm = Math.min(
        DRAGON_PAIR_ARTWORK.maxWidthMm,
        Math.max(1, canvasWidthMm - layoutConfig.marginMm * 2)
    );
    const dragonPairHeightMm = dragonPairWidthMm *
        DRAGON_PAIR_ARTWORK.height / DRAGON_PAIR_ARTWORK.width;
    const headerMm = config.decoration.hoanhPhi
        ? Math.max(layoutConfig.headerMm, headerYOffsetMm + artworkHeightMm)
        : config.decoration.dragon
            ? Math.max(
                layoutConfig.headerMm,
                DRAGON_PAIR_ARTWORK.topOffsetMm + dragonPairHeightMm
            )
            : layoutConfig.headerMm;

    const membersByGeneration = new Map(graph.generations.map(generation => [generation, []]));
    graph.members.forEach(member => {
        membersByGeneration.get(graph.generationById.get(member.id)).push(member);
    });
    const generationIndexByNumber = new Map(graph.generations.map(
        (generation, index) => [generation, index]
    ));
    const rowData = graph.generations.map(generation => {
        const members = membersByGeneration.get(generation);
        const sizes = new Map(members.map(member => [
            member.id,
            estimatedCardSize(member, config, generation)
        ]));
        const height = members.reduce(
            (maximum, member) => Math.max(maximum, sizes.get(member.id).heightMm),
            0
        );
        return { generation, members, sizes, height, y: 0 };
    });
    const rowByGeneration = new Map();
    let rowY = headerMm + layoutConfig.marginMm;
    rowData.forEach(row => {
        row.y = rowY;
        rowByGeneration.set(row.generation, row);
        rowY += row.height + layoutConfig.verticalGapMm;
    });

    const rowsHeight = rowData.reduce((total, row) => total + row.height, 0)
        + Math.max(0, rowData.length - 1) * layoutConfig.verticalGapMm;
    const canvasHeightMm = Math.max(
        config.paper.heightMm,
        headerMm + layoutConfig.marginMm * 2 +
            rowsHeight + layoutConfig.footerMm
    );

    const cards = [];
    const positions = new Map();
    const branchLabels = [];
    const pending = [];
    let rootLeft = (canvasWidthMm - rootsWidth) / 2;
    const rootPlacements = roots.map(root => {
        const placement = { node: root, left: rootLeft };
        rootLeft += root.width + rootGapMm;
        return placement;
    });
    for (let index = rootPlacements.length - 1; index >= 0; index--) {
        pending.push(rootPlacements[index]);
    }

    while (pending.length) {
        const { node, left } = pending.pop();
        const row = rowByGeneration.get(node.generation);
        const cardGroupLeft = left + (node.width - node.cardWidth) / 2;
        let cardX = cardGroupLeft;
        node.members.forEach((member, index) => {
            const size = row.sizes.get(member.id);
            const card = {
                id: member.id,
                member,
                x: cardX,
                y: row.y,
                width: size.widthMm,
                height: row.height,
                generation: graph.generationById.get(member.id),
                generationIndex: generationIndexByNumber.get(node.generation),
            spouseClusterId: graph.spouseClusterById.get(member.id),
            isSpouse: graph.spouseLinks.some(link => link.a === member.id || link.b === member.id)
            };
            cards.push(card);
            positions.set(member.id, card);
            cardX += size.widthMm + (index < node.members.length - 1
                ? layoutConfig.spouseGapMm
                : 0);
        });

        let groupLeft = left + (node.width - node.childWidth) / 2;
        const childPlacements = [];
        node.branchGroups.forEach(group => {
            group.left = groupLeft;
            let childLeft = group.left + (group.width - group.childrenWidth) / 2;
            group.children.forEach(child => {
                childPlacements.push({ node: child, left: childLeft });
                childLeft += child.width + siblingGapMm;
            });
            if (group.showLabel && group.children.length) {
                const childRows = group.children
                    .map(child => rowByGeneration.get(child.generation))
                    .filter(Boolean);
                const firstChildY = Math.min(...childRows.map(childRow => childRow.y));
                const parentBottom = row.y + row.height;
                branchLabels.push({
                    id: `${node.id}:${group.key}`,
                    text: group.label,
                    x: group.left + group.width / 2,
                    y: parentBottom + (firstChildY - parentBottom) / 2,
                    width: Math.max(68, Array.from(group.label).length * 6.2 + 34)
                });
            }
            groupLeft += group.width + branchGapMm;
        });
        for (let index = childPlacements.length - 1; index >= 0; index--) {
            pending.push(childPlacements[index]);
        }
    }

    let contentLeft = Infinity;
    let contentRight = -Infinity;
    cards.forEach(card => {
        contentLeft = Math.min(contentLeft, card.x);
        contentRight = Math.max(contentRight, card.x + card.width);
    });
    branchLabels.forEach(label => {
        contentLeft = Math.min(contentLeft, label.x - label.width / 2);
        contentRight = Math.max(contentRight, label.x + label.width / 2);
    });
    if (Number.isFinite(contentLeft)) {
        const founderRoot = roots
            .filter(root => root.members.length > 1)
            .sort((first, second) =>
                second.width - first.width || compareFamilyNodes(first, second)
            )[0]
            || roots.slice().sort((first, second) =>
                second.width - first.width || compareFamilyNodes(first, second)
            )[0];
        const founderCards = founderRoot
            ? founderRoot.members.map(member => positions.get(member.id)).filter(Boolean)
            : [];
        const founderLeft = founderCards.length
            ? Math.min(...founderCards.map(card => card.x))
            : (contentLeft + contentRight) / 2;
        const founderRight = founderCards.length
            ? Math.max(...founderCards.map(card => card.x + card.width))
            : founderLeft;
        const founderCenter = (founderLeft + founderRight) / 2;
        const halfCanvasWidth = Math.max(
            config.paper.widthMm / 2,
            canvasWidthMm / 2,
            founderCenter - contentLeft + layoutConfig.marginMm,
            contentRight - founderCenter + layoutConfig.marginMm
        );
        const horizontalOffset = halfCanvasWidth - founderCenter;
        canvasWidthMm = halfCanvasWidth * 2;
        cards.forEach(card => {
            card.x += horizontalOffset;
        });
        branchLabels.forEach(label => {
            label.x += horizontalOffset;
        });
    }

    cards.sort((first, second) =>
        first.y - second.y || first.x - second.x ||
        String(first.id).localeCompare(String(second.id), undefined, { numeric: true })
    );
    const connectors = createFamilyConnectors(graph, positions, familyWarnings);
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

    const allWarnings = [...graph.warnings, ...familyWarnings];
    const availableWidth = config.paper.widthMm - layoutConfig.marginMm * 2;
    const cardsByGeneration = new Map(rowData.map(row => [row.generation, []]));
    cards.forEach(card => cardsByGeneration.get(card.generation).push(card));
    const denseGenerations = rowData.filter(row => {
        const generationCards = cardsByGeneration.get(row.generation);
        if (!generationCards.length) return false;
        const left = generationCards.reduce((minimum, card) => Math.min(minimum, card.x), Infinity);
        const right = generationCards.reduce(
            (maximum, card) => Math.max(maximum, card.x + card.width),
            -Infinity
        );
        return right - left > availableWidth;
    });
    if (denseGenerations.length) {
        allWarnings.push({
            code: 'WIDE_GENERATION',
            generations: denseGenerations.map(row => row.generation),
            message: `Các đời ${denseGenerations.map(row => row.generation).join(', ')} rộng hơn một tờ A0; bản liên tục sẽ tự mở rộng, bản ghép sẽ chia nhiều tờ.`
        });
    }

    const rows = rowData.map(row => {
        const rowCards = cardsByGeneration.get(row.generation) || [];
        const left = rowCards.length
            ? rowCards.reduce((minimum, card) => Math.min(minimum, card.x), Infinity)
            : 0;
        const right = rowCards.length
            ? rowCards.reduce(
                (maximum, card) => Math.max(maximum, card.x + card.width),
                -Infinity
            )
            : 0;
        return {
            generation: row.generation,
            count: rowCards.length,
            widthMm: right - left,
            heightMm: row.height
        };
    });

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
        branchLabels,
        positions,
        rows,
        warnings: allWarnings,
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
