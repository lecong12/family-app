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

test('uses actual father-link distance for the confirmed paternal ancestor titles in both directions', () => {
    const titlesByDistance = {
        1: 'Cha',
        2: 'Bà nội',
        3: 'Cố nội',
        4: 'Vãi',
        5: 'Cao',
        6: 'Ngài'
    };

    for (const [distanceText, title] of Object.entries(titlesByDistance)) {
        const distance = Number(distanceText);
        const family = [{ id: 'ancestor', full_name: 'Tổ tiên', gender: 'Nữ', generation: 1 }];
        let parentId = 'ancestor';
        for (let generation = 1; generation <= distance; generation += 1) {
            const id = `descendant-${generation}`;
            family.push({
                id,
                full_name: `Hậu duệ ${generation}`,
                gender: 'Nam',
                generation: 99 - generation,
                fid: parentId
            });
            parentId = id;
        }

        const result = findRelationship(parentId, 'ancestor', family);
        const relationship = result.relationships[0];
        assert.equal(relationship.firstGenerations, distance);
        assert.equal(relationship.kinship, title);
        assert.equal(relationship.firstToSecond, `Hậu duệ đời thứ ${distance}`);
        assert.equal(relationship.secondToFirst, title);
    }

    const grandfatherLine = [
        { id: 'grandfather', full_name: 'Ông nội', gender: 'Nam' },
        { id: 'child', full_name: 'Con', gender: 'Nam', fid: 'grandfather' },
        { id: 'grandchild', full_name: 'Cháu', gender: 'Nam', fid: 'child' }
    ];
    assert.equal(
        findRelationship('grandchild', 'grandfather', grandfatherLine).relationships[0].kinship,
        'Ông nội'
    );
});

test('identifies paternal first cousins as anh em con chú con bác with their shared ông nội', () => {
    const family = [
        { id: 'grandfather', full_name: 'Ông nội', gender: 'Nam', mid: 'grandmother' },
        { id: 'grandmother', full_name: 'Bà nội', gender: 'Nữ' },
        { id: 'older-uncle', full_name: 'Bác', gender: 'Nam', fid: 'grandfather', mid: 'grandmother', order: 1 },
        { id: 'younger-uncle', full_name: 'Chú', gender: 'Nam', fid: 'grandfather', mid: 'grandmother', order: 2 },
        { id: 'cousin-a', full_name: 'Anh', gender: 'Nam', fid: 'older-uncle', mid: 'older-mother' },
        { id: 'older-mother', full_name: 'Mẹ Anh', gender: 'Nữ' },
        { id: 'cousin-b', full_name: 'Em', gender: 'Nam', fid: 'younger-uncle', mid: 'younger-mother' },
        { id: 'younger-mother', full_name: 'Mẹ Em', gender: 'Nữ' }
    ];

    const result = findRelationship('cousin-a', 'cousin-b', family);
    assert.equal(result.relationships[0].kinship, 'Anh em con chú con bác');
    assert.equal(result.relationships[0].commonAncestorTitle, 'Ông nội');
});

test('identifies paternal aunts by shared father and recorded birth order in both directions', () => {
    const family = [
        { id: 'grandfather', full_name: 'Ông nội', gender: 'Nam' },
        { id: 'grandmother', full_name: 'Bà nội', gender: 'Nữ' },
        { id: 'father', full_name: 'Cha', gender: 'Nam', fid: 'grandfather', mid: 'grandmother', order: 2 },
        { id: 'aunt', full_name: 'Cô', gender: 'Nữ', fid: 'grandfather', mid: 'grandmother', order: 1 },
        { id: 'child', full_name: 'Con', gender: 'Nam', fid: 'father' }
    ];

    const childToAunt = findRelationship('child', 'aunt', family).relationships[0];
    assert.equal(childToAunt.kinship, 'Bác gái');
    assert.equal(childToAunt.firstToSecond, 'Cháu');
    assert.equal(childToAunt.secondToFirst, 'Bác gái');

    const auntToChild = findRelationship('aunt', 'child', family).relationships[0];
    assert.equal(auntToChild.firstToSecond, 'Bác gái');
    assert.equal(auntToChild.secondToFirst, 'Cháu');
});

test('distinguishes Bác, Chú, Bác gái and O by sibling order', () => {
    const cases = [
        { gender: 'Nam', order: 1, expected: 'Bác' },
        { gender: 'Nam', order: 3, expected: 'Chú' },
        { gender: 'Nữ', order: 1, expected: 'Bác gái' },
        { gender: 'Nữ', order: 3, expected: 'O' }
    ];

    for (const [index, item] of cases.entries()) {
        const family = [
            { id: 'grandfather', full_name: 'Ông nội', gender: 'Nam' },
            { id: 'father', full_name: 'Cha', gender: 'Nam', fid: 'grandfather', order: 2 },
            { id: `sibling-${index}`, full_name: 'Anh chị em của cha', gender: item.gender, fid: 'grandfather', order: item.order },
            { id: 'child', full_name: 'Con', gender: 'Nam', fid: 'father' }
        ];
        assert.equal(
            findRelationship('child', `sibling-${index}`, family).relationships[0].kinship,
            item.expected
        );
    }

    const missingOrder = [
        { id: 'grandfather', full_name: 'Ông nội', gender: 'Nam' },
        { id: 'father', full_name: 'Cha', gender: 'Nam', fid: 'grandfather' },
        { id: 'sibling', full_name: 'Anh chị em của cha', gender: 'Nữ', fid: 'grandfather' },
        { id: 'child', full_name: 'Con', gender: 'Nam', fid: 'father' }
    ];
    assert.equal(findRelationship('child', 'sibling', missingOrder).relationships[0].kinship, null);
});

test('uses the confirmed cousin term for either sex when the fathers are full brothers', () => {
    const family = [
        { id: 'grandfather', full_name: 'Ông nội', gender: 'Nam', mid: 'grandmother' },
        { id: 'grandmother', full_name: 'Bà nội', gender: 'Nữ' },
        { id: 'father-a', full_name: 'Cha A', gender: 'Nam', fid: 'grandfather', mid: 'grandmother' },
        { id: 'father-b', full_name: 'Cha B', gender: 'Nam', fid: 'grandfather', mid: 'grandmother' },
        { id: 'woman-a', full_name: 'Chị A', gender: 'Nữ', fid: 'father-a' },
        { id: 'woman-b', full_name: 'Chị B', gender: 'Nữ', fid: 'father-b' },
        { id: 'man-b', full_name: 'Anh B', gender: 'Nam', fid: 'father-b' }
    ];

    assert.equal(
        findRelationship('woman-a', 'woman-b', family).relationships[0].kinship,
        'Anh em con chú con bác'
    );
    assert.equal(
        findRelationship('woman-a', 'man-b', family).relationships[0].kinship,
        'Anh em con chú con bác'
    );

    const paternalHalfBrotherBranches = [
        { id: 'grandfather', full_name: 'Ông', gender: 'Nam' },
        { id: 'grandmother-a', full_name: 'Bà A', gender: 'Nữ' },
        { id: 'grandmother-b', full_name: 'Bà B', gender: 'Nữ' },
        { id: 'father-a', full_name: 'Cha A', gender: 'Nam', fid: 'grandfather', mid: 'grandmother-a' },
        { id: 'father-b', full_name: 'Cha B', gender: 'Nam', fid: 'grandfather', mid: 'grandmother-b' },
        { id: 'mother-a', full_name: 'Mẹ A', gender: 'Nữ' },
        { id: 'mother-b', full_name: 'Mẹ B', gender: 'Nữ' },
        { id: 'a', full_name: 'A', gender: 'Nam', fid: 'father-a', mid: 'mother-a' },
        { id: 'b', full_name: 'B', gender: 'Nam', fid: 'father-b', mid: 'mother-b' }
    ];
    assert.equal(findRelationship('a', 'b', paternalHalfBrotherBranches).relationships[0].kinship, null);
});

test('identifies grandchildren of two full brothers as anh em thúc bá lại', () => {
    const family = [
        { id: 'ancestor', full_name: 'Cố', gender: 'Nam' },
        { id: 'grandmother', full_name: 'Bà', gender: 'Nữ' },
        { id: 'brother-a', full_name: 'Anh', gender: 'Nam', fid: 'ancestor', mid: 'grandmother' },
        { id: 'brother-b', full_name: 'Em', gender: 'Nam', fid: 'ancestor', mid: 'grandmother' },
        { id: 'parent-a', full_name: 'Cha A', gender: 'Nam', fid: 'brother-a' },
        { id: 'parent-b', full_name: 'Cha B', gender: 'Nam', fid: 'brother-b' },
        { id: 'grandchild-a', full_name: 'Cháu A', gender: 'Nam', fid: 'parent-a' },
        { id: 'grandchild-b', full_name: 'Cháu B', gender: 'Nữ', fid: 'parent-b' }
    ];

    const relationship = findRelationship('grandchild-a', 'grandchild-b', family).relationships[0];
    assert.equal(relationship.kinship, 'Anh em thúc bá lại');
    assert.equal(relationship.firstGenerations, 3);
    assert.equal(relationship.secondGenerations, 3);
});

test('does not follow maternal links when finding a shared ancestor', () => {
    const family = [
        { id: 'grandmother', full_name: 'Bà', gender: 'Nữ' },
        { id: 'father-a', full_name: 'Cha A', gender: 'Nam', mid: 'grandmother' },
        { id: 'father-b', full_name: 'Cha B', gender: 'Nam', mid: 'grandmother' },
        { id: 'cousin-a', full_name: 'A', gender: 'Nam', fid: 'father-a' },
        { id: 'cousin-b', full_name: 'B', gender: 'Nam', fid: 'father-b' }
    ];

    const result = findRelationship('cousin-a', 'cousin-b', family);
    assert.equal(result.status, 'no-recorded-path');
    assert.deepEqual(result.relationships, []);
});

test('follows the recorded father line only when both parents are present', () => {
    const family = [
        { id: 'paternal-grandfather', full_name: 'Ông nội', gender: 'Nam' },
        { id: 'father-a', full_name: 'Cha A', gender: 'Nam', fid: 'paternal-grandfather' },
        { id: 'father-b', full_name: 'Cha B', gender: 'Nam', fid: 'paternal-grandfather' },
        { id: 'maternal-grandfather', full_name: 'Ông ngoại', gender: 'Nam' },
        { id: 'mother-a', full_name: 'Mẹ A', gender: 'Nữ', fid: 'maternal-grandfather' },
        { id: 'mother-b', full_name: 'Mẹ B', gender: 'Nữ', fid: 'maternal-grandfather' },
        { id: 'cousin-a', full_name: 'A', gender: 'Nam', fid: 'father-a', mid: 'mother-a' },
        { id: 'cousin-b', full_name: 'B', gender: 'Nam', fid: 'father-b', mid: 'mother-b' }
    ];

    const result = findRelationship('cousin-a', 'cousin-b', family);
    assert.equal(result.relationships[0].commonAncestor.id, 'paternal-grandfather');
    assert.ok(result.relationships.every(relationship =>
        relationship.commonAncestor.id !== 'maternal-grandfather'
    ));
});

test('returns only the closest common ancestor to avoid contradictory relationship labels', () => {
    const result = findRelationship('5', '4', members);
    assert.equal(result.relationships.length, 1);
    assert.equal(result.relationships[0].commonAncestor.id, '4');
});

test('does not label people with the same father as cousins through a more distant ancestor', () => {
    const family = [
        { id: 'grandfather', full_name: 'Lê Công Tùng', gender: 'Nam' },
        { id: 'father', full_name: 'Lê Công Biên', gender: 'Nam', fid: 'grandfather' },
        { id: 'first', full_name: 'Lê Công Kỷ', gender: 'Nam', fid: 'father' },
        { id: 'second', full_name: 'Lê Công Bằng', gender: 'Nam', fid: 'father' }
    ];

    const result = findRelationship('first', 'second', family);
    assert.equal(result.relationships.length, 1);
    assert.equal(result.relationships[0].commonAncestor.id, 'father');
    assert.equal(result.relationships[0].kinship, null);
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
