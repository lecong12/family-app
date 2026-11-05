const test = require('node:test');
const assert = require('node:assert/strict');
const {
    getMemberSheetName,
    classifyMembersBySheetIds,
    getMemberSheetSourcesFromOriginalIds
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

test('keeps saved sheet source despite ID collisions after renumbering', () => {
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

test('stops safely when an untagged renumbered ID collides with a different sheet member', () => {
    assert.throws(
        () => classifyMembersBySheetIds(
            [{ id: '1', full_name: 'Renumbered member' }],
            [['1', 'Different old member']],
            [['5001', 'Another member']]
        ),
        /không thể xác định sheet nguồn an toàn/
    );
});

test('maps original IDs to their source sheets before renumbering', () => {
    const sources = getMemberSheetSourcesFromOriginalIds(
        [{ id: '12', full_name: 'Member A' }, { id: '5001', full_name: 'Member B' }],
        [['12', 'Member A']],
        [['5001', 'Member B']]
    );

    assert.equal(sources.get('12'), 'Data');
    assert.equal(sources.get('5001'), 'dData');
});

test('rejects missing, duplicate, or name-mismatched original sheet IDs', () => {
    assert.throws(
        () => getMemberSheetSourcesFromOriginalIds([{ id: '12', full_name: 'Member A' }], [], []),
        /Không tìm thấy mã/
    );
    assert.throws(
        () => getMemberSheetSourcesFromOriginalIds([{ id: '12' }], [['12']], [['12']]),
        /xuất hiện ở cả hai sheet gốc/
    );
    assert.throws(
        () => getMemberSheetSourcesFromOriginalIds(
            [{ id: '12', full_name: 'Different member' }],
            [['12', 'Member A']],
            []
        ),
        /họ tên không khớp/
    );
});

test('rejects original sheet IDs that are missing from the website', () => {
    assert.throws(
        () => getMemberSheetSourcesFromOriginalIds(
            [{ id: '12', full_name: 'Member A' }],
            [['12', 'Member A'], ['13', 'Not on website']],
            []
        ),
        /có trên sheet gốc nhưng không có trong dữ liệu website/
    );
});
