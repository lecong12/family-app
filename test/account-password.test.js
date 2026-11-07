const test = require('node:test');
const assert = require('node:assert/strict');
const generatePassword = require('../utils/password');

test('generates three-digit passwords for account creation and reset', () => {
    for (let index = 0; index < 100; index++) {
        assert.match(generatePassword(), /^\d{3}$/);
    }
});
