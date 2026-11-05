const test = require('node:test');
const assert = require('node:assert/strict');
const { sortMembersByCardOrder } = require('../public/js/member-card-order');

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
