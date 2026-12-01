const test = require('node:test');
const assert = require('node:assert/strict');
const {
    planTreePdfPages,
    measureTreePdfPage,
    renderTreePdfPageSvg
} = require('../public/js/tree-pdf-layout');

function makeTree(id, generation = 1, children = []) {
    const person = { id, full_name: id, generation, gender: 'Nam' };
    return {
        data: {
            id,
            lineageMember: person,
            members: [person]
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
    assert.equal(pages[0].title, 'Sơ đồ cây gia phả');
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

test('lays out syllable cards and spouse markers on an A4 landscape page', () => {
    const primary = {
        id: 'primary',
        full_name: 'Nguyễn Văn An',
        generation: 1,
        gender: 'Nam',
        birth_date: '1900-01-01',
        death_date: '1970-01-01'
    };
    const spouse = {
        id: 'spouse',
        full_name: 'Trần Thị Bình',
        generation: 1,
        gender: 'Nữ'
    };
    const child = {
        id: 'child',
        full_name: 'Lê Minh',
        generation: 2,
        gender: 'Nam'
    };
    const root = linkParents({
        data: {
            id: 'couple',
            lineageMember: primary,
            members: [primary, spouse]
        },
        children: [{
            data: {
                id: 'child-node',
                lineageMember: child,
                members: [child]
            },
            children: []
        }]
    });
    const ids = ['couple', 'child-node'];
    const page = { nodeIds: ids, title: 'Phả hệ từ Nguyễn Văn An — Đời 1' };
    const svg = renderTreePdfPageSvg([root], page, 2, 4);
    const measurement = measureTreePdfPage([root], ids);

    assert.ok(measurement.scale > 0);
    assert.match(svg, /width="2526px" height="1785px"/);
    assert.match(svg, /Nguyễn<\/text>/);
    assert.match(svg, /Văn<\/text>/);
    assert.match(svg, /An<\/text>/);
    assert.match(svg, /stroke-dasharray="1\.5 1\.5"/);
    assert.match(svg, /Trang 2 \/ 4/);
    assert.match(svg, /SƠ ĐỒ CÂY GIA PHẢ|Phả hệ từ Nguyễn Văn An/);
});
