(function (root, factory) {
    const planTreePdfPages = factory();
    if (typeof module === 'object' && module.exports) {
        module.exports = planTreePdfPages;
    }
    if (root) root.planTreePdfPages = planTreePdfPages;
})(typeof globalThis === 'undefined' ? this : globalThis, function () {
    function planTreePdfPages(roots, measureScale, options = {}) {
        if (!Array.isArray(roots) || typeof measureScale !== 'function') {
            throw new TypeError('Cần danh sách nút gốc và hàm đo tỷ lệ trang PDF.');
        }

        const maxDepth = options.maxDepth ?? 6;
        const leafBudget = options.leafBudget ?? 24;
        const minScale = options.minScale ?? 0.55;
        const pages = [];
        let sequence = 0;

        function collect(startNodes, depthLimit = Infinity) {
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

        function leafCount(rootNode) {
            let count = 0;
            const stack = [rootNode];
            while (stack.length) {
                const node = stack.pop();
                const children = node.children || [];
                if (!children.length) count++;
                else stack.push(...children);
            }
            return count;
        }

        function treeDepth(rootNode) {
            let depth = 0;
            const stack = [{ node: rootNode, depth: 1 }];
            while (stack.length) {
                const current = stack.pop();
                depth = Math.max(depth, current.depth);
                for (const child of current.node.children || []) {
                    stack.push({ node: child, depth: current.depth + 1 });
                }
            }
            return depth;
        }

        function nodeName(node) {
            const members = node.data?.members || [];
            return node.data?.lineageMember?.full_name
                || members[0]?.full_name
                || 'thành viên';
        }

        function nodeGeneration(node) {
            const generation = Number(
                node.data?.lineageMember?.generation ?? node.data?.members?.[0]?.generation
            );
            return Number.isFinite(generation) ? generation : 0;
        }

        function addPage(nodes, title, rootNode) {
            const uniqueNodes = [...new Set(nodes)];
            pages.push({
                nodeIds: uniqueNodes.map(node => String(node.data.id)),
                title,
                generation: nodeGeneration(rootNode),
                sequence: sequence++
            });
        }

        function fits(nodes) {
            return measureScale(nodes.map(node => String(node.data.id))) >= minScale;
        }

        function emitBranch(rootNode, continuation = false) {
            const fullNodes = collect([rootNode]).nodes;
            const depth = treeDepth(rootNode);
            const leaves = leafCount(rootNode);
            const branchTitle = `Phả hệ từ ${nodeName(rootNode)}${nodeGeneration(rootNode) ? ` — Đời ${nodeGeneration(rootNode)}` : ''}`;

            if (depth <= maxDepth && leaves <= leafBudget && fits(fullNodes)) {
                addPage(fullNodes, continuation ? `${branchTitle} (tiếp)` : branchTitle, rootNode);
                return;
            }

            if (depth > maxDepth) {
                const slice = collect([rootNode], maxDepth - 1);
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
                        ? nodeName(group[0])
                        : `${nodeName(group[0])} đến ${nodeName(group[group.length - 1])}`}`
                    : ' — tổng quan nhánh';
                addPage(overviewNodes, `${branchTitle}${groupLabel}`, rootNode);
                group = [];
                groupLeaves = 0;
            };

            for (const child of children) {
                const childLeaves = leafCount(child);
                const candidate = [...group, child];
                const candidateNodes = [rootNode, ...candidate];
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
        const allNodes = collect(roots).nodes;
        if (fits(allNodes)) {
            addPage(allNodes, 'Toàn cảnh cây gia phả', roots[0]);
        } else {
            roots.forEach(rootNode => emitBranch(rootNode));
        }

        return pages
            .sort((a, b) => a.generation - b.generation || a.sequence - b.sequence)
            .map(({ nodeIds, title, generation }) => ({ nodeIds, title, generation }));
    }

    return planTreePdfPages;
});
