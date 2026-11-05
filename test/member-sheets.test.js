const test = require('node:test');
const assert = require('node:assert/strict');
const {
    getMemberSheetName,
    splitMembersBySheet,
    getEmptyMemberSheets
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

test('splits members by saved source and detects an empty destination before sync', () => {
    const groups = splitMembersBySheet([
        { id: '1', sheet_source: 'dData' },
        { id: '2', sheet_source: 'Data' }
    ]);

    assert.deepEqual(groups, {
        Data: [{ id: '2', sheet_source: 'Data' }],
        dData: [{ id: '1', sheet_source: 'dData' }]
    });
    assert.deepEqual(getEmptyMemberSheets(groups), []);
    assert.deepEqual(getEmptyMemberSheets(splitMembersBySheet([{ id: '1' }])), ['dData']);
});
