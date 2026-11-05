const test = require('node:test');
const assert = require('node:assert/strict');
const {
    getMemberSheetName,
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

test('classifies website members from IDs in the restored sheets regardless of ID range', () => {
    const groups = classifyMembersBySheetIds(
        [{ id: '12', full_name: 'Member A' }, { id: '15', full_name: 'Member B' }],
        [['12']],
        [['15']]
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

test('rejects extra, duplicate, or ambiguous IDs before sheet synchronization', () => {
    assert.throws(
        () => classifyMembersBySheetIds([{ id: '1' }], [['1'], ['1']], []),
        /xuất hiện ở nhiều sheet/
    );
    assert.throws(
        () => classifyMembersBySheetIds([{ id: '1' }], [['1'], ['2']], []),
        /có trên sheet nhưng không có/
    );
});
