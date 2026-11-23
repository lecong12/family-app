const test = require('node:test');
const assert = require('node:assert/strict');
const { toFamilyChartData } = require('../public/js/family-chart-view');

test('maps all recorded parents, children, and multiple spouses without modifying source records', () => {
    const members = [
        Object.freeze({ id: 1, full_name: 'Lê Công A', gender: 'Nam' }),
        Object.freeze({ id: 2, full_name: 'Nguyễn Thị B', gender: 'Nữ', pid: 1 }),
        Object.freeze({ id: 3, full_name: 'Nguyễn Thị C', gender: 'Nữ', pid: 1 }),
        Object.freeze({ id: 4, full_name: 'Lê Công D', gender: 'Nam', fid: 1, mid: 2 })
    ];

    const result = toFamilyChartData(members);
    const father = result.find(member => member.id === '1');
    const child = result.find(member => member.id === '4');

    assert.deepEqual(father.rels.spouses, ['2', '3']);
    assert.deepEqual(father.rels.children, ['4']);
    assert.deepEqual(child.rels.parents, ['1', '2']);
    assert.deepEqual(result.find(member => member.id === '2').rels.spouses, ['1']);
    assert.equal(result.find(member => member.id === '4').data.name, 'Lê Công D');
    assert.equal(members[0].pid, undefined);
});

test('filters missing relationship references without dropping family members', () => {
    const result = toFamilyChartData([
        { id: '1', full_name: 'Lê Công A', gender: 'Nam', fid: 'missing', pid: 'missing' },
        { id: '2', full_name: 'Lê Công B', gender: 'Nữ', mid: '1' }
    ]);

    assert.equal(result.length, 2);
    assert.deepEqual(result[0].rels.parents, []);
    assert.deepEqual(result[0].rels.spouses, []);
    assert.deepEqual(result[1].rels.parents, ['1']);
    assert.deepEqual(result[0].rels.children, ['2']);
});

test('rejects duplicate IDs and unsupported gender values clearly', () => {
    assert.throws(() => toFamilyChartData([
        { id: '1', full_name: 'Lê Công A', gender: 'Nam' },
        { id: '1', full_name: 'Lê Công B', gender: 'Nữ' }
    ]), /Mã thành viên bị trùng/);
    assert.throws(() => toFamilyChartData([
        { id: '1', full_name: 'Lê Công A', gender: 'Không rõ' }
    ]), /Giới tính.*không hợp lệ/);
});
