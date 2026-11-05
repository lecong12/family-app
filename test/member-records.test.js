const test = require('node:test');
const assert = require('node:assert/strict');
const { normalizeMemberRecords } = require('../utils/member-records');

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
