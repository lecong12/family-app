const test = require('node:test');
const assert = require('node:assert/strict');
const { generatePassword, isValidPassword } = require('../utils/password');

test('generates six-digit passwords for account creation and reset', () => {
    for (let index = 0; index < 100; index++) {
        assert.match(generatePassword(), /^\d{6}$/);
    }
});

test('requires at least six non-whitespace characters for manually set passwords', () => {
    assert.equal(isValidPassword('abc123'), true);
    assert.equal(isValidPassword('abc12'), false);
    assert.equal(isValidPassword('      '), false);
    assert.equal(isValidPassword(123456), false);
});
