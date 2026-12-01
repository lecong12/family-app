const test = require('node:test');
const assert = require('node:assert/strict');
const { planTreePdfPages } = require('../public/js/tree-pdf-pages');

function makeFamily(generations) {
    const personById = new Map();
    const childrenByParent = new Map();
    const roots = [];
    for (let generation = 1; generation <= generations; generation++) {
        const person = {
            id: `gen-${generation}`,
            full_name: `Member ${generation}`,
            generation
        };
        personById.set(person.id, person);
        if (generation === 1) roots.push(person);
        else childrenByParent.set(`gen-${generation - 1}`, [person.id]);
    }
    return { roots, childrenByParent, personById };
}

test('keeps a shallow family on one page', () => {
    const family = makeFamily(3);
    const pages = planTreePdfPages(family);

    assert.equal(pages.length, 1);
    assert.equal(pages[0].title, 'Sơ đồ cây gia phả');
    assert.equal(pages[0].memberFilter, undefined);
});

test('supports the reference module single-page layout option', () => {
    const family = makeFamily(8);
    const pages = planTreePdfPages({ ...family, singlePage: true });

    assert.equal(pages.length, 1);
    assert.equal(pages[0].fitPage, true);
    assert.equal(pages[0].memberFilter, undefined);
});

test('splits deep families by six generations and repeats the boundary as context', () => {
    const family = makeFamily(8);
    const pages = planTreePdfPages(family);

    assert.equal(pages.length, 2);
    assert.equal(pages[0].memberFilter.size, 6);
    assert.equal(pages[0].subtitle, 'Đời sau tiếp ở trang kế');
    assert.equal(pages[1].roots[0].id, 'gen-6');
    assert.match(pages[1].title, /tiếp/);
    assert.equal(pages[1].memberFilter.size, 3);
});

test('adds an overview then emits complete descendant branches when the tree is wide', () => {
    const root = { id: 'root', full_name: 'Root', generation: 1 };
    const childrenByParent = new Map();
    const personById = new Map([[root.id, root]]);
    const childIds = [];
    for (let index = 1; index <= 5; index++) {
        const child = { id: `child-${index}`, full_name: `Child ${index}`, generation: 2 };
        const grandchild = {
            id: `grandchild-${index}`,
            full_name: `Grandchild ${index}`,
            generation: 3
        };
        childIds.push(child.id);
        personById.set(child.id, child);
        personById.set(grandchild.id, grandchild);
        childrenByParent.set(child.id, [grandchild.id]);
    }
    childrenByParent.set(root.id, childIds);
    const pages = planTreePdfPages({
        roots: [root],
        childrenByParent,
        personById,
        budget: 4
    });

    assert.equal(pages.length, 6);
    assert.equal(pages[0].subtitle, 'Tổng quan các nhánh');
    assert.deepEqual(
        pages.slice(1).map(page => page.roots[0].id),
        childIds
    );
    assert.ok(pages.slice(1).every(page => page.memberFilter.size === 2));
});

test('orders pages by their root generation', () => {
    const makeBranch = (prefix, generation) => {
        const family = {
            roots: [],
            childrenByParent: new Map(),
            personById: new Map()
        };
        let parent;
        for (let index = 0; index < 8; index++) {
            const person = {
                id: `${prefix}-${generation + index}`,
                full_name: `${prefix} ${generation + index}`,
                generation: generation + index
            };
            family.personById.set(person.id, person);
            if (parent) family.childrenByParent.set(parent.id, [person.id]);
            else family.roots.push(person);
            parent = person;
        }
        return family;
    };
    const second = makeBranch('second', 2);
    const first = makeBranch('first', 1);
    const childrenByParent = new Map([
        ...first.childrenByParent,
        ...second.childrenByParent
    ]);
    const personById = new Map([...first.personById, ...second.personById]);
    const pages = planTreePdfPages({
        roots: [...second.roots, ...first.roots],
        childrenByParent,
        personById
    });

    assert.deepEqual(
        pages.map(page => page.generation),
        [2, 6, 7]
    );
});
