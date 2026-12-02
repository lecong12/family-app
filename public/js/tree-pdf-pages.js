(function (root, factory) {
    const api = factory();
    if (typeof module === 'object' && module.exports) module.exports = api;
    if (root) root.treePdfPages = api;
})(typeof globalThis === 'undefined' ? this : globalThis, function () {
    const DEFAULT_LEAF_BUDGET = 24;
    const MAX_GENERATIONS_PER_PAGE = 6;

    function memberId(person) {
        return String(person.id);
    }

    function planTreePdfPages({
        roots,
        childrenByParent,
        personById,
        generationOffset = 0,
        budget: budgetOption,
        singlePage = false
    }) {
        if (!Array.isArray(roots) || !(childrenByParent instanceof Map) || !(personById instanceof Map)) {
            throw new TypeError('Cần có gốc cây và các bảng quan hệ để dàn trang PDF.');
        }

        if (!roots.length) return [];

        const budget = Number.isFinite(budgetOption) && budgetOption >= 4
            ? Math.floor(budgetOption)
            : DEFAULT_LEAF_BUDGET;
        const kidsOf = id => (childrenByParent.get(String(id)) || [])
            .map(childId => personById.get(String(childId)))
            .filter(person => person && person.generation !== null && person.generation !== undefined);
        const generationLabel = person => {
            const generation = Number(person.generation);
            return Number.isFinite(generation)
                ? `Đời ${generation - generationOffset}`
                : 'không rõ đời';
        };
        const countLeaves = (startRoots, memberFilter) => {
            let count = 0;
            const stack = [...startRoots];
            while (stack.length) {
                const person = stack.pop();
                const children = kidsOf(person.id)
                    .filter(child => !memberFilter || memberFilter.has(memberId(child)));
                if (!children.length) count++;
                else stack.push(...children);
            }
            return count || 1;
        };
        const descendantsOf = id => {
            const result = new Set([String(id)]);
            const queue = [String(id)];
            for (let index = 0; index < queue.length; index++) {
                for (const child of kidsOf(queue[index])) {
                    const childId = memberId(child);
                    if (!result.has(childId)) {
                        result.add(childId);
                        queue.push(childId);
                    }
                }
            }
            return result;
        };
        const descendantsIn = (id, memberFilter) => {
            const result = new Set();
            for (const descendantId of descendantsOf(id)) {
                if (!memberFilter || memberFilter.has(descendantId)) result.add(descendantId);
            }
            return result;
        };
        const kidsIn = (id, memberFilter) => kidsOf(id)
            .filter(person => !memberFilter || memberFilter.has(memberId(person)));
        const pages = [];
        let sequence = 0;

        const addPage = (rootsForPage, memberFilter, title, subtitle) => {
            pages.push({
                roots: rootsForPage,
                memberFilter,
                title,
                subtitle,
                generation: Number(rootsForPage[0]?.generation) || 0,
                sequence: sequence++
            });
        };

        if (singlePage) {
            addPage(roots, undefined, 'Sơ đồ cây gia phả');
            pages[0].fitPage = true;
            return pages.map(({ roots: pageRoots, memberFilter, title, subtitle, generation, sequence, fitPage }) => ({
                roots: pageRoots,
                memberFilter,
                title,
                subtitle,
                generation,
                sequence,
                fitPage
            }));
        }

        function subtreeDepth(rootsForPage, memberFilter) {
            let maxDepth = 1;
            const stack = rootsForPage.map(person => ({ person, depth: 1 }));
            while (stack.length) {
                const { person, depth } = stack.pop();
                maxDepth = Math.max(maxDepth, depth);
                for (const child of kidsIn(person.id, memberFilter)) {
                    stack.push({ person: child, depth: depth + 1 });
                }
            }
            return maxDepth;
        }

        function depthSlice(rootsForPage, memberFilter, maxGenerations) {
            const included = new Set();
            const frontier = [];
            const stack = rootsForPage
                .slice()
                .reverse()
                .map(person => ({ person, depth: 0 }));
            while (stack.length) {
                const { person, depth } = stack.pop();
                included.add(memberId(person));
                const children = kidsIn(person.id, memberFilter);
                if (depth + 1 >= maxGenerations) {
                    if (children.length) frontier.push(person);
                    continue;
                }
                for (let index = children.length - 1; index >= 0; index--) {
                    stack.push({ person: children[index], depth: depth + 1 });
                }
            }
            return { included, frontier };
        }

        function emitTree(rootsForPage, memberFilter, title, subtitle) {
            const isDeep = subtreeDepth(rootsForPage, memberFilter) > MAX_GENERATIONS_PER_PAGE;
            const isWide = countLeaves(rootsForPage, memberFilter) > budget;
            if (!isDeep && !isWide) {
                addPage(rootsForPage, memberFilter, title, subtitle);
                return;
            }

            const { included, frontier } = depthSlice(
                rootsForPage,
                memberFilter,
                MAX_GENERATIONS_PER_PAGE
            );
            const sliceIsWide = countLeaves(rootsForPage, included) > budget;

            if (!sliceIsWide) {
                addPage(
                    rootsForPage,
                    included,
                    title,
                    subtitle ? `${subtitle} · đời sau ở trang kế` : 'Đời sau tiếp ở trang kế'
                );
                frontier.forEach(person => {
                    emitTree(
                        [person],
                        descendantsIn(person.id, memberFilter),
                        `Phả hệ từ ${person.full_name} — ${generationLabel(person)} (tiếp)`,
                        undefined
                    );
                });
                return;
            }

            const children = rootsForPage.flatMap(person => kidsIn(person.id, memberFilter));
            const overview = new Set([
                ...rootsForPage.map(memberId),
                ...children.map(memberId)
            ]);
            addPage(
                rootsForPage,
                overview,
                title,
                subtitle || 'Tổng quan các nhánh'
            );
            children
                .filter(child => kidsIn(child.id, memberFilter).length > 0)
                .forEach(child => {
                    emitTree(
                        [child],
                        descendantsIn(child.id, memberFilter),
                        `Phả hệ từ ${child.full_name} — ${generationLabel(child)}`,
                        undefined
                    );
                });
        }

        emitTree(roots, undefined, 'Sơ đồ cây gia phả', undefined);
        return pages
            .sort((first, second) =>
                first.generation - second.generation || first.sequence - second.sequence
            )
            .map(({ roots: pageRoots, memberFilter, title, subtitle, generation, sequence, fitPage }) => ({
                roots: pageRoots,
                memberFilter,
                title,
                subtitle,
                generation,
                sequence,
                fitPage
            }));
    }

    return { planTreePdfPages };
});
