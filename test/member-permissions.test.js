const test = require('node:test');
const assert = require('node:assert/strict');
const { canEditMember, canCreateMember } = require('../utils/member-permissions');

test('admins and owners can edit members in any branch', () => {
    for (const role of ['admin', 'owner']) {
        assert.equal(canEditMember({ role }, { branch: '4' }), true);
        assert.equal(canCreateMember({ role }, '4'), true);
    }
});

test('branch editors can edit and create only within their assigned branch', () => {
    const user = { role: 'viewer', inputBranch: '2' };
    assert.equal(canEditMember(user, { branch: '2' }), true);
    assert.equal(canEditMember(user, { branch: '3' }), false);
    assert.equal(canCreateMember(user, '2'), true);
    assert.equal(canCreateMember(user, '3'), false);
});

test('viewers without an editing branch cannot modify members', () => {
    const viewer = { role: 'viewer' };
    assert.equal(canEditMember(viewer, { branch: '2' }), false);
    assert.equal(canCreateMember(viewer, '2'), false);
});
