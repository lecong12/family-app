const test = require('node:test');
const assert = require('node:assert/strict');
const planTreePdfPages = require('../public/js/tree-pdf-layout');

function makeTree(id, generation = 1, children = []) {
    return {
        data: {
            id,
            lineageMember: { full_name: id, generation },
            members: []
        },
        children: children.map(child => ({
            ...child,
            parent: null
        }))
    };
}

function linkParents(node, parent = null, depth = 1) {
    node.parent = parent;
    node.depth = depth;
    for (const child of node.children) linkParents(child, node, depth + 1);
    return node;
}

test('keeps a tree on one page when it fits', () => {
    const root = linkParents(makeTree('root', 1, [
        makeTree('child-a', 2),
        makeTree('child-b', 2)
    ]));
    const pages = planTreePdfPages([root], () => 1);

    assert.equal(pages.length, 1);
    assert.equal(pages[0].title, 'Toàn cảnh cây gia phả');
    assert.deepEqual(pages[0].nodeIds, ['root', 'child-a', 'child-b']);
});

test('splits a deep tree into bounded pages and repeats the boundary as context', () => {
    let root = makeTree('gen-8', 8);
    for (let generation = 7; generation >= 1; generation--) {
        root = makeTree(`gen-${generation}`, generation, [root]);
    }
    linkParents(root);

    const pages = planTreePdfPages([root], ids => ids.length <= 6 ? 1 : 0.4);
    const allIds = new Set(pages.flatMap(page => page.nodeIds));

    assert.ok(pages.length > 1);
    assert.deepEqual([...allIds].sort(), Array.from({ length: 8 }, (_, index) => `gen-${index + 1}`).sort());
    assert.ok(pages.every(page => page.nodeIds.length <= 6));
});

test('groups broad sibling branches within the page leaf budget', () => {
    const root = linkParents(makeTree('root', 1, Array.from({ length: 7 }, (_, index) =>
        makeTree(`child-${index + 1}`, 2)
    )));
    const pages = planTreePdfPages([root], ids => ids.length <= 3 ? 1 : 0.4, {
        leafBudget: 2,
        maxDepth: 6
    });
    const leafPages = pages.filter(page => page.title.includes('tổng quan'));

    assert.ok(leafPages.length >= 4);
    assert.ok(leafPages.every(page => page.nodeIds.length <= 3));
    assert.deepEqual(
        new Set(pages.flatMap(page => page.nodeIds)),
        new Set(['root', ...Array.from({ length: 7 }, (_, index) => `child-${index + 1}`)])
    );
});
