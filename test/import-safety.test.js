const test = require('node:test');
const assert = require('node:assert/strict');
const { hasMemberIdentity, validateReplacementMembers } = require('../utils/import-safety');

test('ignores sheet rows without a member ID or name', () => {
    assert.equal(hasMemberIdentity({ phone: '0123456789', address: 'Hà Nội' }), false);
    assert.equal(hasMemberIdentity({ id: 'S1', fullname: '' }), true);
    assert.equal(hasMemberIdentity({ hoten: 'Thành viên' }), true);
});

test('rejects empty replacement data', () => {
    assert.throws(
        () => validateReplacementMembers([]),
        /không có thành viên hợp lệ/
    );
});

test('rejects replacement data with missing IDs, names, or duplicate IDs', () => {
    assert.throws(() => validateReplacementMembers([{ full_name: 'Thiếu mã' }]), /không có mã định danh/);
    assert.throws(() => validateReplacementMembers([{ id: '1', full_name: ' ' }]), /chưa có họ tên/);
    assert.throws(() => validateReplacementMembers([
        { id: '1', full_name: 'Người thứ nhất' },
        { id: '1', full_name: 'Người trùng' }
    ]), /bị trùng/);
});

test('returns valid replacement records without modifying them', () => {
    const members = [{ id: '1', full_name: 'Thành viên' }];

    assert.equal(validateReplacementMembers(members), members);
    assert.deepEqual(members, [{ id: '1', full_name: 'Thành viên' }]);
});
