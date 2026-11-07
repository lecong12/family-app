const test = require('node:test');
const assert = require('node:assert/strict');
const { findRelationship } = require('../utils/genealogy-relationships');

const members = [
    { id: '1', full_name: 'Lê Công Tổ', gender: 'Nam', generation: 1 },
    { id: '2', full_name: 'Lê Công An', gender: 'Nam', generation: 2, fid: '1' },
    { id: '3', full_name: 'Lê Công Bình', gender: 'Nam', generation: 2, fid: '1' },
    { id: '4', full_name: 'Lê Công Cường', gender: 'Nam', generation: 3, fid: '2' },
    { id: '5', full_name: 'Lê Công Dũng', gender: 'Nam', generation: 4, fid: '4' },
    { id: '6', full_name: 'Lê Thị Em', gender: 'Nữ', generation: 3, mid: '2' },
    { id: '7', full_name: 'Nguyễn Văn Xa', gender: 'Nam', generation: 1 },
    { id: '8', full_name: 'Lê Công Vòng', gender: 'Nam', generation: 4, fid: '5' }
];

test('finds the common ancestor and both intermediate lineages', () => {
    const result = findRelationship('4', '3', members);
    assert.equal(result.status, 'related');
    assert.equal(result.relationships[0].commonAncestor.id, '1');
    assert.deepEqual(result.relationships[0].firstPath.map(member => member.id), ['1', '2', '4']);
    assert.deepEqual(result.relationships[0].secondPath.map(member => member.id), ['1', '3']);
    assert.equal(result.relationships[0].firstGenerations, 2);
    assert.equal(result.relationships[0].secondGenerations, 1);
});

test('returns the closest common ancestors before more distant ones', () => {
    const result = findRelationship('5', '4', members);
    assert.deepEqual(
        result.relationships.map(relationship => relationship.commonAncestor.id),
        ['4', '2', '1']
    );
});

test('reports disconnected records without inventing a relationship', () => {
    const result = findRelationship('7', '8', members);
    assert.equal(result.status, 'no-recorded-path');
    assert.deepEqual(result.relationships, []);
});

test('handles parent cycles without looping', () => {
    const cyclicMembers = [
        { id: 'a', full_name: 'Người A', fid: 'b' },
        { id: 'b', full_name: 'Người B', fid: 'a' },
        { id: 'c', full_name: 'Người C', fid: 'b' }
    ];
    const result = findRelationship('a', 'c', cyclicMembers);
    assert.equal(result.status, 'related');
    assert.ok(result.relationships.length > 0);
    assert.ok(result.relationships.every(relationship =>
        relationship.firstPath.length <= cyclicMembers.length
        && relationship.secondPath.length <= cyclicMembers.length
    ));
});

test('reports identical and missing member selections', () => {
    assert.equal(findRelationship('4', '4', members).status, 'same-member');
    assert.equal(findRelationship('missing', '4', members).status, 'member-not-found');
});
