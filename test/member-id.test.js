const test = require('node:test');
const assert = require('node:assert/strict');
const {
    getSpouseSequenceFloor,
    getNextAvailableMemberId,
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


test('allocates the next ID from the current MongoDB maximum without stale sequence gaps', () => {
    const members = [{ id: '100' }, { id: '101' }, { id: '5001' }, { id: '5003' }];
    assert.equal(getNextAvailableMemberId(members, 101), '102');
    assert.equal(getNextAvailableMemberId(members, 5003), '5004');
});

test('skips an already-used ID when allocating the next candidate', () => {
    const members = [{ id: '100' }, { id: '101' }, { id: '102' }];
    assert.equal(getNextAvailableMemberId(members, 100), '103');
});
