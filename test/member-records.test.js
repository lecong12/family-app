const test = require('node:test');
const assert = require('node:assert/strict');
const { normalizeMemberRecords } = require('../utils/member-records');
const { preserveMemberRecords } = require('../utils/member-sheet-import');

test('accepts and normalizes source records and memories', () => {
    assert.deepEqual(normalizeMemberRecords(JSON.stringify([{
        kind: 'memory',
        title: '  Chuyện xưa  ',
        date: 'năm 1960',
        detail: '  Nội dung  ',
        reference: '  Bà kể  '
    }])), [{
        kind: 'memory',
        title: 'Chuyện xưa',
        date: 'năm 1960',
        detail: 'Nội dung',
        reference: 'Bà kể'
    }]);
});

test('preserves omitted fields for compatibility and accepts an empty list to clear records', () => {
    assert.equal(normalizeMemberRecords(undefined), undefined);
    assert.deepEqual(normalizeMemberRecords([]), []);
});

test('rejects malformed, oversized, and empty records explicitly', () => {
    assert.throws(() => normalizeMemberRecords('{'), /không hợp lệ/);
    assert.throws(() => normalizeMemberRecords({}), /phải là danh sách/);
    assert.throws(() => normalizeMemberRecords(Array(51).fill({ title: 'x' })), /tối đa 50/);
    assert.throws(() => normalizeMemberRecords([{ kind: 'other', title: 'x' }]), /Loại ghi chép/);
    assert.throws(() => normalizeMemberRecords([{ title: 'x'.repeat(201) }]), /vượt quá 200/);
    assert.throws(() => normalizeMemberRecords([{ kind: 'source' }]), /cần có/);
});

test('ignores malformed sheet records values and preserves website records by member ID', () => {
    const existingRecords = [{ kind: 'memory', title: 'Ký ức cũ', detail: 'Nội dung' }];
    const imported = preserveMemberRecords(
        [
            { id: '1', full_name: 'Có ghi chép', records: 'không phải JSON' },
            { id: '2', full_name: 'Thành viên mới', records: 'text ngoài định dạng' }
        ],
        [{ id: '1', records: existingRecords }]
    );

    assert.deepEqual(imported, [
        { id: '1', full_name: 'Có ghi chép', records: existingRecords },
        { id: '2', full_name: 'Thành viên mới' }
    ]);
});

test('preserves an intentionally empty website records list', () => {
    assert.deepEqual(
        preserveMemberRecords(
            [{ id: '1', records: '[invalid sheet value]' }],
            [{ id: '1', records: [] }]
        ),
        [{ id: '1', records: [] }]
    );
});
