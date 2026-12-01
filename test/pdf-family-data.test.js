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
