const test = require('node:test');
const assert = require('node:assert/strict');
const {
    getSpouseSequenceFloor,
    isValidSpouseMemberId
} = require('../utils/member-id');

test('mã phối ngẫu tiếp nối ID lớn nhất đã có và luôn lớn hơn 5000', () => {
    assert.equal(getSpouseSequenceFloor([{ id: '5001' }, { id: '5008' }, { id: '42' }]), 5008);
    assert.equal(getSpouseSequenceFloor([{ id: '12' }, { id: '5000' }]), 5000);
});

test('chỉ chấp nhận ID phối ngẫu số, lớn hơn 5000 và chưa tồn tại', () => {
    const existing = [{ id: '5001' }, { id: '624' }];
    assert.equal(isValidSpouseMemberId('5002', '624', existing), true);
    assert.equal(isValidSpouseMemberId('624', '624', existing), false);
    assert.equal(isValidSpouseMemberId('5001', '624', existing), false);
    assert.equal(isValidSpouseMemberId('5000', '624', existing), false);
    assert.equal(isValidSpouseMemberId('abc', '624', existing), false);
});
