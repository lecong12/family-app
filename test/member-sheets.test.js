const test = require('node:test');
const assert = require('node:assert/strict');
const {
    getMemberSheetName,
    findMemberSheetRows,
    orderMembersBySheetRows,
    classifyMembersBySheetIds
} = require('../utils/member-sheets');

test('preserves the assigned sheet after member IDs change', () => {
    assert.equal(getMemberSheetName({ id: '12', sheet_source: 'dData' }), 'dData');
    assert.equal(getMemberSheetName({ id: '6000', sheet_source: 'Data' }), 'Data');
});

test('uses the legacy ID boundary when sheet source is not recorded', () => {
    assert.equal(getMemberSheetName({ id: '5000' }), 'Data');
    assert.equal(getMemberSheetName({ id: '5001' }), 'dData');
    assert.equal(getMemberSheetName({ id: 'new-id' }), 'Data');
});

test('matches sheet IDs exactly, including string IDs and leading zeroes', () => {
    const rows = [['id'], ['S17938911800709h7t8'], ['001'], ['1']];

    assert.deepEqual(findMemberSheetRows(rows, 'S17938911800709h7t8'), [2]);
    assert.deepEqual(findMemberSheetRows(rows, '001'), [3]);
    assert.deepEqual(findMemberSheetRows(rows, '1'), [4]);
    assert.deepEqual(findMemberSheetRows(rows, ''), []);
});

test('preserves existing sheet row order and appends members not yet on that sheet', () => {
    const members = [{ id: '4' }, { id: '10' }, { id: '2' }, { id: '3' }];

    const ordered = orderMembersBySheetRows(
        members,
        [['2'], ['removed-member'], ['4']]
    );

    assert.deepEqual(ordered.map(member => member.id), ['2', '4', '3', '10']);
    assert.deepEqual(members.map(member => member.id), ['4', '10', '2', '3']);
});

test('classifies website members from IDs in the restored sheets regardless of ID range', () => {
    const groups = classifyMembersBySheetIds(
        [{ id: '12', full_name: 'Member A' }, { id: '15', full_name: 'Member B' }],
        [['12', 'Member A']],
        [['15', 'Member B']]
    );

    assert.deepEqual(groups.Data.map(member => member.sheet_source), ['Data']);
    assert.deepEqual(groups.dData.map(member => member.sheet_source), ['dData']);
});

test('allows an intentionally empty sheet when every member ID matches the other sheet', () => {
    const groups = classifyMembersBySheetIds(
        [{ id: '1' }, { id: '2' }],
        [['1'], ['2']],
        []
    );

    assert.deepEqual(groups.Data.map(member => member.id), ['1', '2']);
    assert.deepEqual(groups.dData, []);
});

test('routes IDs missing from restored sheets to their legacy sheet by ID range', () => {
    const groups = classifyMembersBySheetIds(
        [{ id: '781' }, { id: '5001' }],
        [],
        []
    );

    assert.deepEqual(groups.Data.map(member => member.id), ['781']);
    assert.deepEqual(groups.dData.map(member => member.id), ['5001']);
});

test('allows sheet-only IDs to be cleaned up and rejects duplicate or ambiguous IDs', () => {
    const groups = classifyMembersBySheetIds([{ id: '1' }], [['1'], ['5001']], []);
    assert.deepEqual(groups.Data.map(member => member.id), ['1']);

    assert.throws(
        () => classifyMembersBySheetIds([{ id: '1' }], [['1'], ['1']], []),
        /xuất hiện ở nhiều sheet/
    );
});

test('keeps saved sheet source despite ID collisions', () => {
    const groups = classifyMembersBySheetIds(
        [
            { id: '1', full_name: 'Person from dData', sheet_source: 'dData' },
            { id: '2', full_name: 'Person from Data', sheet_source: 'Data' }
        ],
        [['1', 'A different old member']],
        [['2', 'Another old member']]
    );

    assert.deepEqual(groups.Data.map(member => member.id), ['2']);
    assert.deepEqual(groups.dData.map(member => member.id), ['1']);
});

test('recovers the original sheet for untagged members by matching full name', () => {
    const groups = classifyMembersBySheetIds(
        [{ id: '781', full_name: 'Member from dData' }],
        [['12', 'Different person']],
        [['5001', 'Member from dData']]
    );
    assert.deepEqual(groups.dData.map(member => member.id), ['781']);
});

test('prefers an exact sheet ID over a same-name match in the other sheet', () => {
    const groups = classifyMembersBySheetIds(
        [{ id: '5001', full_name: 'Same name' }],
        [['12', 'Same name']],
        [['5001', 'Previous name']]
    );

    assert.deepEqual(groups.Data, []);
    assert.deepEqual(groups.dData.map(member => member.id), ['5001']);
});

test('stops safely when an untagged ID collides with a different sheet member', () => {
    assert.throws(
        () => classifyMembersBySheetIds(
            [{ id: '1', full_name: 'Renumbered member' }],
            [['1', 'Different old member']],
            [['5001', 'Another member']]
        ),
        /không thể xác định sheet nguồn an toàn/
    );
});
