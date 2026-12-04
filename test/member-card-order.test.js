const test = require('node:test');
const assert = require('node:assert/strict');
const {
    getMemberCardDisplayName,
    sortFamilyMembersByGender,
    sortMembersByCardOrder,
    sortCardIdsByVisualOrder
} = require('../public/js/member-card-order');

test('shows only three name words through generation five without honorific prefixes', () => {
    assert.equal(
        getMemberCardDisplayName({
            full_name: 'Hiển tằng tổ khảo Lê Công Minh',
            generation: 5
        }),
        'Lê Công Minh'
    );
    assert.equal(
        getMemberCardDisplayName({ full_name: 'Lê Công Thị Minh Anh', generation: 3 }),
        'Thị Minh Anh'
    );
});

test('preserves short names and full names after generation five', () => {
    assert.equal(
        getMemberCardDisplayName({ full_name: 'Hiển tằng Lê Công', generation: 5 }),
        'Lê Công'
    );
    assert.equal(
        getMemberCardDisplayName({ full_name: 'Lê Công Thị Minh Anh', generation: 6 }),
        'Lê Công Thị Minh Anh'
    );
});

test('places a husband left of one wife', () => {
    const members = [
        { id: 'wife', gender: 'Nữ', order: 1 },
        { id: 'husband', gender: 'Nam' },
    ];

    assert.deepEqual(
        sortFamilyMembersByGender(members).map(member => member.id),
        ['husband', 'wife']
    );
    assert.deepEqual(members.map(member => member.id), ['wife', 'husband']);
});

test('places the first wife left of her husband and the second wife right by order', () => {
    const members = [
        { id: 'wife-2', gender: 'Nữ', order: 2 },
        { id: 'husband', gender: 'Nam' },
        { id: 'wife-1', gender: 'Nữ', order: 1 }
    ];

    assert.deepEqual(
        sortFamilyMembersByGender(members).map(member => member.id),
        ['wife-1', 'husband', 'wife-2']
    );
    assert.deepEqual(members.map(member => member.id), ['wife-2', 'husband', 'wife-1']);
});

test('orders members by generation, branch, ancestry and spouse gender', () => {
    const members = [
        { id: 'b-child', generation: 2, branch: '2', fid: 'b-parent', order: 1, gender: 'Nữ' },
        { id: 'spouse', generation: 2, branch: '1', pid: 'a-child', gender: 'Nữ' },
        { id: 'a-parent', generation: 1, branch: '1', order: 1, gender: 'Nam' },
        { id: 'b-parent', generation: 1, branch: '2', order: 1, gender: 'Nam' },
        { id: 'a-child', generation: 2, branch: '1', fid: 'a-parent', order: 1, gender: 'Nam' }
    ];

    assert.deepEqual(
        sortMembersByCardOrder(members).map(member => member.id),
        ['a-parent', 'b-parent', 'a-child', 'spouse', 'b-child']
    );
});

test('sorts a filtered list using ancestry from the complete member list', () => {
    const allMembers = [
        { id: 'parent', generation: 1, branch: '1', order: 1 },
        { id: 'first', generation: 2, branch: '1', fid: 'parent', order: 1 },
        { id: 'second', generation: 2, branch: '1', fid: 'parent', order: 2 }
    ];

    assert.deepEqual(
        sortMembersByCardOrder([allMembers[2], allMembers[1]], allMembers).map(member => member.id),
        ['first', 'second']
    );
});

test('handles long ancestry chains without recursive overflow', () => {
    const ancestors = Array.from({ length: 12000 }, (_, index) => ({
        id: `ancestor-${index}`,
        fid: index ? `ancestor-${index - 1}` : null,
        order: 1
    }));
    const members = [
        { id: 'later', generation: 20, branch: '1', fid: 'ancestor-11999', order: 2 },
        { id: 'earlier', generation: 20, branch: '1', fid: 'ancestor-11999', order: 1 }
    ];

    assert.deepEqual(
        sortMembersByCardOrder(members, [...ancestors, ...members]).map(member => member.id),
        ['earlier', 'later']
    );
});

test('breaks otherwise-equal card order by numeric member ID consistently', () => {
    const members = [
        { id: '12', generation: 1, branch: '1', order: 1, gender: 'Nam' },
        { id: '8', generation: 1, branch: '1', order: 1, gender: 'Nam' }
    ];

    assert.deepEqual(
        sortMembersByCardOrder(members).map(member => member.id),
        ['8', '12']
    );
    assert.deepEqual(
        sortMembersByCardOrder([...members].reverse()).map(member => member.id),
        ['8', '12']
    );
});

test('orders card IDs row-by-row from left to right on desktop layouts', () => {
    const cards = [
        { id: '4', top: 0, left: 300 },
        { id: '2', top: 0, left: 100 },
        { id: '1', top: 0, left: 0 },
        { id: '3', top: 0, left: 200 },
        { id: '6', top: 110, left: 100 },
        { id: '5', top: 110, left: 0 }
    ];

    assert.deepEqual(sortCardIdsByVisualOrder(cards), ['1', '2', '3', '4', '5', '6']);
});

test('uses the visual column count to keep mobile card order top-down', () => {
    const cards = [
        { id: '3', top: 220, left: 0 },
        { id: '1', top: 0, left: 0 },
        { id: '2', top: 110, left: 0 }
    ];

    assert.deepEqual(sortCardIdsByVisualOrder(cards), ['1', '2', '3']);
});
