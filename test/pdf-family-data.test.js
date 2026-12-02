const test = require('node:test');
const assert = require('node:assert/strict');

test('builds parent and spouse links for the PDF family tree', async () => {
    const { createPdfFamilyDataFromMembers } = await import('../public/js/pdf-family-data.mjs');
    const members = [
        { id: '1', full_name: 'Nguyễn Văn An', gender: 'Nam', generation: 1, pid: '2' },
        { id: '2', full_name: 'Trần Thị Bình', gender: 'Nữ', generation: 1, pid: '1' },
        { id: '3', full_name: 'Nguyễn Văn Cường', gender: 'Nam', generation: 2, fid: '1', mid: '2' }
    ];

    const family = createPdfFamilyDataFromMembers(members);

    assert.deepEqual(family.roots.map(person => person.id), ['1']);
    assert.deepEqual(family.childrenByParent.get('1'), ['3']);
    assert.deepEqual(family.spousesByPerson.get('1'), ['2']);
    assert.deepEqual(family.spousesByPerson.get('2'), ['1']);
});

test('assigns missing descendant generations and rejects empty data', async () => {
    const { createPdfFamilyDataFromMembers } = await import('../public/js/pdf-family-data.mjs');
    const members = [
        { id: 'root', full_name: 'Tổ tiên', generation: 1 },
        { id: 'child', full_name: 'Hậu duệ', fid: 'root' }
    ];
    const family = createPdfFamilyDataFromMembers(members);

    assert.equal(family.personById.get('child').generation, 2);
    assert.equal(members[1].generation, undefined);
    assert.throws(() => createPdfFamilyDataFromMembers([]), /Không có dữ liệu thành viên/);
});

test('identifies connected tree roots after assigning missing generations', async () => {
    const { createPdfFamilyDataFromMembers } = await import('../public/js/pdf-family-data.mjs');
    const family = createPdfFamilyDataFromMembers([
        { id: 'root', full_name: 'Tổ tiên' },
        { id: 'orphan', full_name: 'Người chưa nối', generation: 4 }
    ]);

    assert.deepEqual(Array.from(family.connectedRootIds), ['root']);
});

test('orders siblings and cousin branches by recorded order before unordered members', async () => {
    const { createPdfFamilyDataFromMembers } = await import('../public/js/pdf-family-data.mjs');
    const family = createPdfFamilyDataFromMembers([
        { id: 'ancestor', full_name: 'Tổ tiên', generation: 1, order: 1 },
        { id: 'older-uncle', full_name: 'Anh con bác', generation: 2, fid: 'ancestor', order: 1 },
        { id: 'younger-uncle', full_name: 'Em con chú', generation: 2, fid: 'ancestor', order: 2 },
        { id: 'younger-sibling', full_name: 'Em', generation: 3, fid: 'older-uncle', order: 2 },
        { id: 'older-sibling', full_name: 'Anh', generation: 3, fid: 'older-uncle', order: 1 },
        { id: 'first-cousin', full_name: 'Anh con bác', generation: 3, fid: 'younger-uncle', order: 1 },
        { id: 'unordered', full_name: 'Chưa rõ thứ tự', generation: 2, fid: 'ancestor' }
    ]);

    assert.deepEqual(family.childrenByParent.get('ancestor'), [
        'older-uncle',
        'younger-uncle',
        'unordered'
    ]);
    assert.deepEqual(family.childrenByParent.get('older-uncle'), [
        'older-sibling',
        'younger-sibling'
    ]);
    assert.deepEqual(family.childrenByParent.get('younger-uncle'), ['first-cousin']);
});

test('orders generations first, then numeric branch order, then sibling order', async () => {
    const { comparePdfMembers } = await import('../public/js/pdf-family-data.mjs');
    const members = [
        { id: 'later-generation', generation: 2, branch: '1', order: 1 },
        { id: 'branch-10', generation: 1, branch: '10', order: 1 },
        { id: 'branch-2', generation: 1, branch: '2', order: 1 },
        { id: 'branch-1-later-child', generation: 1, branch: '1', order: 2 },
        { id: 'branch-1-first-child', generation: 1, branch: '1', order: 1 }
    ];

    assert.deepEqual(members.sort(comparePdfMembers).map(member => member.id), [
        'branch-1-first-child',
        'branch-1-later-child',
        'branch-2',
        'branch-10',
        'later-generation'
    ]);
});
