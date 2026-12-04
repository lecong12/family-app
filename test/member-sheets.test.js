const test = require('node:test');
const assert = require('node:assert/strict');
const {
    isSpouseMember,
    getNewMemberSheetName,
    getMemberSequenceFloor,
    getMemberSheetName,
    findMemberSheetRows,
    orderMembersBySheetRows,
    classifyMembersBySheetIds
} = require('../utils/member-sheets');

test('preserves an assigned sheet for non-numeric IDs while applying spouse rules to numeric IDs', () => {
    assert.equal(getMemberSheetName({ id: 'member-A', sheet_source: 'dData' }), 'dData');
    assert.equal(getMemberSheetName({ id: '6000', sheet_source: 'Data', fid: '1' }), 'Data');
    assert.equal(getMemberSheetName({ id: '6000', sheet_source: 'Data', pid: '2' }), 'dData');
});

test('routes only spouses with IDs above 5000 to dData when sheet source is not recorded', () => {
    assert.equal(getMemberSheetName({ id: '5000' }), 'Data');
    assert.equal(getMemberSheetName({ id: '5001' }), 'Data');
    assert.equal(getMemberSheetName({ id: '5001', pid: '2' }), 'dData');
    assert.equal(getMemberSheetName({ id: '6000', fid: '1', pid: '2' }), 'Data');
    assert.equal(getMemberSheetName({ id: 'new-id' }), 'Data');
});

test('classifies a spouse as a spouse-only record and ignores non-spouse IDs above 5000', () => {
    assert.equal(isSpouseMember({ pid: '2' }), true);
    assert.equal(isSpouseMember({ pid: '2', fid: '1' }), false);
    assert.equal(getNewMemberSheetName({ id: '5001', pid: '2' }), 'dData');
    assert.equal(getNewMemberSheetName({ id: '6001', fid: '1' }), 'Data');
    assert.equal(getNewMemberSheetName({ id: '5001', pid: '2', mid: '3' }), 'Data');
});

test('keeps new member ID sequences separate from the other sheet range', () => {
    const members = [
        { id: '980' },
        { id: '5010' },
        { id: '7000' },
        { id: 'non-numeric' }
    ];

    assert.equal(getMemberSequenceFloor(members, 'Data'), 980);
    assert.equal(getMemberSequenceFloor(members, 'dData'), 7000);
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
        [
            { id: '12', full_name: 'Member A' },
            { id: '5015', full_name: 'Member B', pid: '12' }
        ],
        [['12', 'Member A']],
        [['5015', 'Member B']]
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

test('routes new unmatched website records by spouse status, not old sheet-source values', () => {
    const groups = classifyMembersBySheetIds(
        [
            { id: '6001', full_name: 'New descendant', fid: '1', sheet_source: 'dData' },
            { id: '6002', full_name: 'New spouse', pid: '2', sheet_source: 'Data' }
        ],
        [['1', 'Existing']],
        [['5001', 'Existing spouse']]
    );

    assert.deepEqual(groups.Data.map(member => member.id), ['6001']);
    assert.deepEqual(groups.dData.map(member => member.id), ['6002']);
});

test('moves numeric members to the sheet required by their role even if currently stored in the other sheet', () => {
    const groups = classifyMembersBySheetIds(
        [
            { id: '6001', full_name: 'Descendant', fid: '1', sheet_source: 'dData' },
            { id: '6002', full_name: 'Spouse', pid: '2', sheet_source: 'Data' }
        ],
        [['6001', 'Descendant']],
        [['6002', 'Spouse']]
    );

    assert.deepEqual(groups.Data.map(member => member.id), ['6001']);
    assert.deepEqual(groups.dData.map(member => member.id), ['6002']);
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
            { id: 'member-A', full_name: 'Person from dData', sheet_source: 'dData' },
            { id: 'member-B', full_name: 'Person from Data', sheet_source: 'Data' }
        ],
        [['member-A', 'A different old member']],
        [['member-B', 'Another old member']]
    );

    assert.deepEqual(groups.Data.map(member => member.id), ['member-B']);
    assert.deepEqual(groups.dData.map(member => member.id), ['member-A']);
});

test('recovers the original sheet for untagged members by matching full name', () => {
    const groups = classifyMembersBySheetIds(
        [{ id: 'member-781', full_name: 'Member from dData' }],
        [['member-12', 'Different person']],
        [['member-5001', 'Member from dData']]
    );
    assert.deepEqual(groups.dData.map(member => member.id), ['member-781']);
});

test('prefers an exact sheet ID over a same-name match in the other sheet', () => {
    const groups = classifyMembersBySheetIds(
        [{ id: 'member-5001', full_name: 'Same name' }],
        [['member-12', 'Same name']],
        [['member-5001', 'Previous name']]
    );

    assert.deepEqual(groups.Data, []);
    assert.deepEqual(groups.dData.map(member => member.id), ['member-5001']);
});

test('stops safely when an untagged ID collides with a different sheet member', () => {
    assert.throws(
        () => classifyMembersBySheetIds(
            [{ id: 'member-1', full_name: 'Renumbered member' }],
            [['member-1', 'Different old member']],
            [['member-5001', 'Another member']]
        ),
        /không thể xác định sheet nguồn an toàn/
    );
});
