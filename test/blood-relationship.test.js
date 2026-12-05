const test = require('node:test');
const assert = require('node:assert/strict');
const { areBloodRelated } = require('../utils/blood-relationship');

const family = [
    { id: 'root', full_name: 'Tổ', gender: 'Nam' },
    { id: 'grandmother', full_name: 'Bà', gender: 'Nữ' },
    { id: 'father-a', fid: 'root', mid: 'grandmother' },
    { id: 'father-b', fid: 'root', mid: 'grandmother' },
    { id: 'mother-a', gender: 'Nữ' },
    { id: 'mother-b', gender: 'Nữ' },
    { id: 'child-a', fid: 'father-a', mid: 'mother-a' },
    { id: 'child-b', fid: 'father-b', mid: 'mother-b' },
    { id: 'maternal-a', mid: 'grandmother' },
    { id: 'maternal-b', mid: 'grandmother' },
    { id: 'cousin-a', fid: 'mother-a', mid: 'maternal-a' },
    { id: 'cousin-b', fid: 'mother-b', mid: 'maternal-b' },
    { id: 'unrelated' }
];

test('blocks direct parent-child relationships in either direction', () => {
    assert.equal(areBloodRelated('root', 'father-a', family), true);
    assert.equal(areBloodRelated('child-a', 'father-a', family), true);
});

test('blocks siblings and paternal cousins through a shared father-side ancestor', () => {
    assert.equal(areBloodRelated('father-a', 'father-b', family), true);
    assert.equal(areBloodRelated('child-a', 'child-b', family), true);
});

test('blocks maternal relationships through mother links', () => {
    assert.equal(areBloodRelated('maternal-a', 'maternal-b', family), true);
    assert.equal(areBloodRelated('cousin-a', 'cousin-b', family), true);
});

test('allows people with no shared recorded ancestor', () => {
    assert.equal(areBloodRelated('child-a', 'unrelated', family), false);
});

test('treats selecting the same person as invalid', () => {
    assert.equal(areBloodRelated('child-a', 'child-a', family), true);
});

test('handles missing parent records and cyclic data without looping', () => {
    const cyclic = [
        { id: 'a', fid: 'b' },
        { id: 'b', mid: 'a' },
        { id: 'c', fid: 'missing' }
    ];
    assert.equal(areBloodRelated('a', 'b', cyclic), true);
    assert.equal(areBloodRelated('a', 'c', cyclic), false);
});
