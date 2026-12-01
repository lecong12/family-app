(function (root, factory) {
    const api = factory();
    if (typeof module === 'object' && module.exports) module.exports = api;
    if (root) {
        root.treePdfLayout = api;
        root.planTreePdfPages = api.planTreePdfPages;
    }
})(typeof globalThis === 'undefined' ? this : globalThis, function () {
    const PAGE_WIDTH = 842;
    const PAGE_HEIGHT = 595;
    const SVG_WIDTH = PAGE_WIDTH - 56 * 2;
    const SVG_HEIGHT = 352;
    const COLORS = {
        ink: '#1F1A17',
        muted: '#6F665F',
        divider: '#D8CFC2',
        primary: '#7A2230',
        accent: '#B8862A',
        paper: '#F8F1E1'
    };

    function collectNodes(startNodes, depthLimit = Infinity) {
        const nodes = [];
        const frontier = [];
        const stack = startNodes.map(node => ({ node, depth: 0 }));
        while (stack.length) {
            const { node, depth } = stack.pop();
            nodes.push(node);
            const children = node.children || [];
            if (depth >= depthLimit) {
                if (children.length) frontier.push(node);
                continue;
            }
            for (let index = children.length - 1; index >= 0; index--) {
                stack.push({ node: children[index], depth: depth + 1 });
            }
        }
        return { nodes, frontier };
    }

    function getNodeName(node) {
        const members = node.data?.members || [];
        return node.data?.lineageMember?.full_name
            || members[0]?.full_name
            || 'thành viên';
    }

    function getNodeGeneration(node) {
        const generation = Number(
            node.data?.lineageMember?.generation ?? node.data?.members?.[0]?.generation
        );
        return Number.isFinite(generation) ? generation : 0;
    }

    function planTreePdfPages(roots, measureScale, options = {}) {
        if (!Array.isArray(roots) || typeof measureScale !== 'function') {
            throw new TypeError('Cần danh sách nút gốc và hàm đo tỷ lệ trang PDF.');
        }

        const maxDepth = options.maxDepth ?? 6;
        const leafBudget = options.leafBudget ?? 24;
        const minScale = options.minScale ?? 0.55;
        const pages = [];
        let sequence = 0;

        function leafCount(rootNode) {
            let count = 0;
            const stack = [rootNode];
            while (stack.length) {
                const node = stack.pop();
                const children = node.children || [];
                if (!children.length) count++;
                else children.forEach(child => stack.push(child));
            }
            return count;
        }

        function treeDepth(rootNode) {
            let depth = 0;
            const stack = [{ node: rootNode, depth: 1 }];
            while (stack.length) {
                const current = stack.pop();
                depth = Math.max(depth, current.depth);
                (current.node.children || []).forEach(child => {
                    stack.push({ node: child, depth: current.depth + 1 });
                });
            }
            return depth;
        }

        function leafCountIn(nodes) {
            const ids = new Set(nodes.map(node => String(node.data.id)));
            return nodes.filter(node =>
                !(node.children || []).some(child => ids.has(String(child.data.id)))
            ).length;
        }

        function addPage(nodes, title, rootNode) {
            const uniqueNodes = [...new Set(nodes)];
            pages.push({
                nodeIds: uniqueNodes.map(node => String(node.data.id)),
                title,
                generation: getNodeGeneration(rootNode),
                sequence: sequence++
            });
        }

        function fits(nodes) {
            return measureScale(nodes.map(node => String(node.data.id))) >= minScale;
        }

        function emitBranch(rootNode, continuation = false) {
            const fullNodes = collectNodes([rootNode]).nodes;
            const depth = treeDepth(rootNode);
            const leaves = leafCount(rootNode);
            const generation = getNodeGeneration(rootNode);
            const branchTitle = `Phả hệ từ ${getNodeName(rootNode)}${generation ? ` — Đời ${generation}` : ''}`;

            if (depth <= maxDepth && leaves <= leafBudget && fits(fullNodes)) {
                addPage(fullNodes, continuation ? `${branchTitle} (tiếp)` : branchTitle, rootNode);
                return;
            }

            if (depth > maxDepth) {
                const slice = collectNodes([rootNode], maxDepth - 1);
                if (slice.frontier.length && fits(slice.nodes)) {
                    addPage(
                        slice.nodes,
                        continuation ? `${branchTitle} (tiếp)` : branchTitle,
                        rootNode
                    );
                    slice.frontier.forEach(node => emitBranch(node, true));
                    return;
                }
            }

            const children = rootNode.children || [];
            if (!children.length) {
                addPage(fullNodes, branchTitle, rootNode);
                return;
            }

            let group = [];
            let groupLeaves = 0;
            const flushGroup = () => {
                if (!group.length) return;
                const overviewNodes = [rootNode, ...group];
                const groupLabel = children.length > group.length
                    ? ` — tổng quan ${group[0] === group[group.length - 1]
                        ? getNodeName(group[0])
                        : `${getNodeName(group[0])} đến ${getNodeName(group[group.length - 1])}`}`
                    : ' — tổng quan nhánh';
                addPage(overviewNodes, `${branchTitle}${groupLabel}`, rootNode);
                group = [];
                groupLeaves = 0;
            };

            for (const child of children) {
                const childLeaves = leafCount(child);
                const candidateNodes = [rootNode, ...group, child];
                if (group.length && (
                    groupLeaves + childLeaves > leafBudget ||
                    !fits(candidateNodes)
                )) {
                    flushGroup();
                }
                group.push(child);
                groupLeaves += childLeaves;
            }
            flushGroup();

            children
                .filter(child => (child.children || []).length > 0)
                .forEach(child => emitBranch(child));
        }

        if (!roots.length) return [];
        const allNodes = collectNodes(roots).nodes;
        if (fits(allNodes)) {
            addPage(allNodes, 'Sơ đồ cây gia phả', roots[0]);
        } else {
            const deepest = roots.reduce((max, rootNode) => Math.max(max, treeDepth(rootNode)), 0);
            let overviewCreated = false;
            if (deepest > maxDepth) {
                const slice = collectNodes(roots, maxDepth - 1);
                if (
                    slice.frontier.length &&
                    leafCountIn(slice.nodes) <= leafBudget &&
                    fits(slice.nodes)
                ) {
                    addPage(slice.nodes, 'Sơ đồ cây gia phả', roots[0]);
                    slice.frontier.forEach(node => emitBranch(node, true));
                    overviewCreated = true;
                }
            }

            if (!overviewCreated) {
                const firstGeneration = [
                    ...roots,
                    ...roots.flatMap(rootNode => rootNode.children || [])
                ];
                if (
                    firstGeneration.length > roots.length &&
                    leafCountIn(firstGeneration) <= leafBudget &&
                    fits(firstGeneration)
                ) {
                    addPage(firstGeneration, 'Sơ đồ cây gia phả — Tổng quan', roots[0]);
                    roots
                        .flatMap(rootNode => rootNode.children || [])
                        .filter(node => (node.children || []).length > 0)
                        .forEach(node => emitBranch(node));
                    overviewCreated = true;
                }
            }

            if (!overviewCreated) roots.forEach(rootNode => emitBranch(rootNode));
        }

        return pages
            .sort((a, b) => a.generation - b.generation || a.sequence - b.sequence)
            .map(({ nodeIds, title, generation }) => ({ nodeIds, title, generation }));
    }

    function splitName(name) {
        const syllables = String(name || '').trim().split(/\s+/).filter(Boolean);
        return syllables.length ? syllables : ['?'];
    }

    function yearOf(person) {
        const getYear = value => {
            const match = String(value || '').match(/(?:^|[/-])(\d{4})$/);
            if (match) return match[1];
            const leadingYear = String(value || '').match(/^(\d{4})(?:$|[-/])/);
            return leadingYear ? leadingYear[1] : '';
        };
        const birth = getYear(person.birth_date);
        const death = getYear(person.death_date);
        const living = person.is_living === true || person.is_live === true;
        if (birth && death) return `${birth}-${death}`;
        if (birth && living) return `sinh ${birth}`;
        if (birth && !living) return `${birth}-`;
        if (death && !living) return `-${death}`;
        return '';
    }

    function getMembers(node) {
        const source = node.data?.members || [];
        const primaryId = String(node.data?.lineageMember?.id ?? source[0]?.id ?? '');
        const primary = source.find(person => String(person.id) === primaryId) || source[0];
        if (!primary) return { primary: node.data?.lineageMember || { full_name: 'thành viên' }, spouses: [] };
        return {
            primary,
            spouses: source.filter(person => String(person.id) !== String(primary.id)).slice(0, 2)
        };
    }

    function getSvgLayout(roots, nodeIds) {
        const included = new Set(nodeIds.map(String));
        const nodes = collectNodes(roots).nodes.filter(node => included.has(String(node.data.id)));
        const pageRoots = nodes.filter(node =>
            !node.parent || !included.has(String(node.parent.data?.id))
        );
        const renderedPeople = [];
        nodes.forEach(node => {
            const { primary, spouses } = getMembers(node);
            if (primary) renderedPeople.push(primary);
            renderedPeople.push(...spouses);
        });

        let maxSyllables = 1;
        let maxSyllableLength = 1;
        renderedPeople.forEach(person => {
            const syllables = splitName(person.full_name);
            maxSyllables = Math.max(maxSyllables, syllables.length);
            syllables.forEach(syllable => {
                maxSyllableLength = Math.max(maxSyllableLength, Array.from(syllable).length);
            });
        });
        maxSyllables = Math.min(maxSyllables, 6);

        const nameFontSize = 7;
        const yearFontSize = 5;
        const lineHeight = nameFontSize + 3.4;
        const paddingTop = 5;
        const paddingBottom = 3;
        const cardWidth = Math.round(Math.min(34, Math.max(15, maxSyllableLength * nameFontSize * 0.62 + 5)));
        const cardHeight = Math.round(paddingTop + maxSyllables * lineHeight + yearFontSize + 2 + paddingBottom);
        const marriageGap = 6;
        const siblingGap = 12;
        const rowGap = 26;
        const rowPitch = cardHeight + rowGap;
        const cards = [];
        const childLinks = [];
        const marriageLinks = [];
        let cursor = 0;

        function childrenOf(node) {
            return (node.children || []).filter(child => included.has(String(child.data.id)));
        }

        function place(node, depth) {
            const { primary, spouses } = getMembers(node);
            const groupWidth = (1 + spouses.length) * cardWidth + spouses.length * marriageGap;
            const children = childrenOf(node);
            const firstCardIndex = cards.length;
            const childCards = [];
            let groupLeft;

            if (!children.length) {
                groupLeft = cursor;
                cursor += groupWidth + siblingGap;
            } else {
                const childrenStart = cursor;
                children.forEach(child => childCards.push(place(child, depth + 1)));
                const childrenWidth = cursor - siblingGap - childrenStart;
                const childrenCenter = (
                    childCards[0].coupleCenterX +
                    childCards[childCards.length - 1].coupleCenterX
                ) / 2;
                if (groupWidth > childrenWidth) {
                    const shift = (groupWidth - childrenWidth) / 2;
                    for (let index = firstCardIndex; index < cards.length; index++) {
                        cards[index].cx += shift;
                        cards[index].coupleCenterX += shift;
                    }
                    groupLeft = childrenStart;
                    cursor = childrenStart + groupWidth + siblingGap;
                } else {
                    groupLeft = childrenCenter - groupWidth / 2;
                }
            }

            const y = depth * rowPitch;
            const primaryCard = {
                person: primary,
                cx: groupLeft + cardWidth / 2,
                y,
                spouse: false,
                coupleCenterX: groupLeft + groupWidth / 2,
                hasSpouse: spouses.length > 0
            };
            cards.push(primaryCard);
            let spouseX = groupLeft + cardWidth + marriageGap;
            spouses.forEach(person => {
                const spouseCard = {
                    person,
                    cx: spouseX + cardWidth / 2,
                    y,
                    spouse: true,
                    coupleCenterX: spouseX + cardWidth / 2,
                    hasSpouse: false
                };
                cards.push(spouseCard);
                marriageLinks.push({ first: primaryCard, second: spouseCard });
                spouseX += cardWidth + marriageGap;
            });
            childCards.forEach(childCard => childLinks.push({ parent: primaryCard, child: childCard }));
            return primaryCard;
        }

        const connectedRoots = pageRoots.filter(node => childrenOf(node).length > 0);
        connectedRoots.forEach(rootNode => place(rootNode, 0));

        const singleRoots = pageRoots.filter(node => childrenOf(node).length === 0);
        if (singleRoots.length) {
            const treeBottom = cards.reduce((max, card) => Math.max(max, card.y + cardHeight), 0);
            const gridTop = connectedRoots.length ? treeBottom + rowGap * 1.4 : 0;
            const columns = Math.max(1, Math.ceil(Math.sqrt(singleRoots.length * (SVG_WIDTH / SVG_HEIGHT))));
            let x = 0;
            let y = gridTop;
            let column = 0;
            singleRoots.forEach(node => {
                const { primary, spouses } = getMembers(node);
                const groupWidth = (1 + spouses.length) * cardWidth + spouses.length * marriageGap;
                const primaryCard = {
                    person: primary,
                    cx: x + cardWidth / 2,
                    y,
                    spouse: false,
                    coupleCenterX: x + groupWidth / 2,
                    hasSpouse: spouses.length > 0
                };
                cards.push(primaryCard);
                let spouseX = x + cardWidth + marriageGap;
                spouses.forEach(person => {
                    const spouseCard = {
                        person,
                        cx: spouseX + cardWidth / 2,
                        y,
                        spouse: true,
                        coupleCenterX: spouseX + cardWidth / 2,
                        hasSpouse: false
                    };
                    cards.push(spouseCard);
                    marriageLinks.push({ first: primaryCard, second: spouseCard });
                    spouseX += cardWidth + marriageGap;
                });
                x += groupWidth + siblingGap;
                column++;
                if (column >= columns) {
                    column = 0;
                    x = 0;
                    y += cardHeight + rowGap * 0.7;
                }
            });
        }

        if (!cards.length) throw new Error('Không có thành viên để vẽ trang phả đồ.');
        const minX = cards.reduce((min, card) => Math.min(min, card.cx - cardWidth / 2), 0);
        if (minX < 0) {
            cards.forEach(card => {
                card.cx -= minX;
                card.coupleCenterX -= minX;
            });
        }
        const contentWidth = cards.reduce((max, card) => Math.max(max, card.cx + cardWidth / 2), 1);
        const contentHeight = cards.reduce((max, card) => Math.max(max, card.y + cardHeight), 1);
        const scale = Math.min(SVG_WIDTH / contentWidth, SVG_HEIGHT / contentHeight);
        return {
            cards,
            childLinks,
            marriageLinks,
            cardWidth,
            cardHeight,
            contentWidth,
            contentHeight,
            scale,
            maxSyllables
        };
    }

    function escapeXml(value) {
        return String(value ?? '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&apos;');
    }

    function renderTreePdfPageSvg(roots, page, pageNumber, pageCount, rasterScale = 3) {
        const layout = getSvgLayout(roots, page.nodeIds);
        const drawWidth = layout.contentWidth * layout.scale;
        const drawHeight = layout.contentHeight * layout.scale;
        const chartX = 56 + (SVG_WIDTH - drawWidth) / 2;
        const chartY = 146;
        const maxSyllables = layout.maxSyllables;
        const lineHeight = 7 + 3.4;
        const paddingTop = 5;
        const text = [];
        const paths = [];

        layout.childLinks.forEach(link => {
            const parentX = link.parent.coupleCenterX;
            const parentY = link.parent.hasSpouse
                ? link.parent.y + layout.cardHeight / 2
                : link.parent.y + layout.cardHeight;
            const childX = link.child.cx;
            const childY = link.child.y;
            const middleY = (link.parent.y + layout.cardHeight + childY) / 2;
            paths.push(`<path d="M ${parentX} ${parentY} V ${middleY} H ${childX} V ${childY}" stroke="${COLORS.accent}" stroke-width="0.9" fill="none"/>`);
        });
        layout.marriageLinks.forEach(link => {
            const y = link.first.y + layout.cardHeight / 2;
            paths.push(`<path d="M ${link.first.cx + layout.cardWidth / 2} ${y} H ${link.second.cx - layout.cardWidth / 2}" stroke="${COLORS.primary}" stroke-width="0.9" fill="none"/>`);
        });

        layout.cards.forEach(card => {
            const person = card.person;
            const x = card.cx - layout.cardWidth / 2;
            const fill = card.spouse
                ? '#F4EBD6'
                : person.gender === 'Nam'
                    ? '#EFE0B8'
                    : person.gender === 'Nữ'
                        ? '#EFCDBE'
                        : '#EDE5D3';
            const dash = card.spouse ? ' stroke-dasharray="1.5 1.5"' : '';
            text.push(`<rect x="${x}" y="${card.y}" width="${layout.cardWidth}" height="${layout.cardHeight}" rx="2.5" fill="${fill}" stroke="${COLORS.accent}" stroke-width="0.9"${dash}/>`);
            text.push(`<rect x="${x + 1.6}" y="${card.y + 1.6}" width="${layout.cardWidth - 3.2}" height="${layout.cardHeight - 3.2}" rx="1.4" fill="none" stroke="${COLORS.accent}" stroke-width="0.3" opacity="0.6"/>`);

            const syllables = splitName(person.full_name);
            const lines = syllables.length > maxSyllables
                ? [...syllables.slice(0, maxSyllables - 1), `${syllables[maxSyllables - 1]}…`]
                : syllables;
            lines.forEach((line, index) => {
                const y = card.y + paddingTop + (index + 1) * lineHeight - 1.8;
                text.push(`<text x="${card.cx}" y="${y}" font-family="Georgia, 'Times New Roman', serif" font-size="7" font-weight="${card.spouse ? 400 : 600}" fill="${COLORS.ink}" text-anchor="middle">${escapeXml(line)}</text>`);
            });
            const years = yearOf(person);
            if (years) {
                const y = card.y + layout.cardHeight - 4;
                text.push(`<text x="${card.cx}" y="${y}" font-family="Georgia, 'Times New Roman', serif" font-size="5" fill="${COLORS.muted}" text-anchor="middle">${escapeXml(years)}</text>`);
            }
        });

        const title = escapeXml(page.title || 'Sơ đồ cây gia phả');
        const titleFontSize = Math.max(14, Math.min(22, 730 / Math.max(1, String(page.title || '').length * 0.62)));
        const intro = 'Mỗi ô là một thành viên; ô viền đứt là vợ/chồng. Tên đọc từ trên xuống; đời sau nối xuống dưới.';
        const footerY = 557;
        const scale = Math.max(1, rasterScale);
        return `<svg xmlns="http://www.w3.org/2000/svg" width="${PAGE_WIDTH * scale}px" height="${PAGE_HEIGHT * scale}px" viewBox="0 0 ${PAGE_WIDTH} ${PAGE_HEIGHT}">
            <rect width="${PAGE_WIDTH}" height="${PAGE_HEIGHT}" fill="${COLORS.paper}"/>
            <rect x="24" y="24" width="794" height="547" fill="none" stroke="#3A2A22" stroke-width="2.4"/>
            <rect x="32" y="32" width="778" height="531" fill="none" stroke="${COLORS.accent}" stroke-width="0.7"/>
            <path d="M32 96 C42 96 48 90 48 80 M32 96 C40 102 46 106 54 106 M810 96 C800 96 794 90 794 80 M810 96 C802 102 796 106 788 106 M32 500 C42 500 48 506 48 516 M32 500 C40 494 46 490 54 490 M810 500 C800 500 794 506 794 516 M810 500 C802 494 796 490 788 490" fill="none" stroke="${COLORS.accent}" stroke-width="1"/>
            <text x="56" y="58" font-family="Georgia, 'Times New Roman', serif" font-size="${titleFontSize}" font-weight="600" fill="${COLORS.primary}">${title}</text>
            <path d="M56 70 H116" stroke="${COLORS.accent}" stroke-width="1.5"/>
            <text x="56" y="96" font-family="Georgia, 'Times New Roman', serif" font-size="10" fill="${COLORS.muted}">${escapeXml(intro)}</text>
            <rect x="56" y="128" width="${SVG_WIDTH}" height="372" fill="#FBF7EC" stroke="${COLORS.divider}" stroke-width="0.6"/>
            <svg x="${chartX}" y="${chartY}" width="${drawWidth}" height="${drawHeight}" viewBox="0 0 ${layout.contentWidth} ${layout.contentHeight}" preserveAspectRatio="xMidYMin meet">${paths.join('')}${text.join('')}</svg>
            <path d="M56 535 H786" stroke="${COLORS.divider}" stroke-width="0.7"/>
            <rect x="58" y="548" width="10" height="5" fill="#EFE0B8" stroke="${COLORS.accent}" stroke-width="0.5"/>
            <text x="72" y="${footerY}" font-family="Georgia, 'Times New Roman', serif" font-size="8.5" fill="${COLORS.muted}">Nam</text>
            <rect x="108" y="548" width="10" height="5" fill="#EFCDBE" stroke="${COLORS.accent}" stroke-width="0.5"/>
            <text x="122" y="${footerY}" font-family="Georgia, 'Times New Roman', serif" font-size="8.5" fill="${COLORS.muted}">Nữ</text>
            <rect x="156" y="548" width="10" height="5" fill="#F4EBD6" stroke="${COLORS.accent}" stroke-width="0.5" stroke-dasharray="1.5 1.5"/>
            <text x="170" y="${footerY}" font-family="Georgia, 'Times New Roman', serif" font-size="8.5" fill="${COLORS.muted}">Vợ/chồng</text>
            <path d="M238 550 H254" stroke="${COLORS.accent}" stroke-width="0.9"/>
            <text x="260" y="${footerY}" font-family="Georgia, 'Times New Roman', serif" font-size="8.5" fill="${COLORS.muted}">Cha mẹ - con</text>
            <text x="786" y="${footerY}" text-anchor="end" font-family="Georgia, 'Times New Roman', serif" font-size="8.5" fill="${COLORS.muted}">Trang ${pageNumber} / ${pageCount}</text>
        </svg>`;
    }

    function measureTreePdfPage(roots, nodeIds) {
        const layout = getSvgLayout(roots, nodeIds);
        return {
            scale: layout.scale,
            width: layout.contentWidth,
            height: layout.contentHeight
        };
    }

    return {
        planTreePdfPages,
        measureTreePdfPage,
        renderTreePdfPageSvg
    };
});
