const test = require('node:test');
const assert = require('node:assert/strict');

test('splits a wide family overview into readable branch pages', async () => {
    const { prepareTreePdfV2 } = await import('../public/js/pdf-tree-pages-v2.mjs');
    const members = [{ id: 'root', full_name: 'Tổ tiên', generation: 1 }];
    for (let index = 1; index <= 17; index++) {
        members.push({
            id: `child-${index}`,
            full_name: `Hậu duệ ${index}`,
            generation: 2,
            fid: 'root'
        });
    }

    const { pages } = prepareTreePdfV2(members);

    assert.equal(pages.length, 3);
    assert.ok(pages.every(page => page.roots.length === 1));
    assert.deepEqual(pages.map(page => page.memberFilter.size), [9, 9, 2]);
});

test('groups unrelated roots instead of putting every lineage on one page', async () => {
    const { prepareTreePdfV2 } = await import('../public/js/pdf-tree-pages-v2.mjs');
    const members = Array.from({ length: 10 }, (_, index) => ({
        id: `root-${index + 1}`,
        full_name: `Tổ tiên ${index + 1}`,
        generation: 1
    }));

    const { pages } = prepareTreePdfV2(members);

    assert.equal(pages.length, 2);
    assert.deepEqual(pages.map(page => page.roots.length), [6, 4]);
});
