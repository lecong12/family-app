const test = require('node:test');
const assert = require('node:assert/strict');
const generateAccountPassword = require('../utils/account-password');

test('generates passwords containing exactly three digits', () => {
    for (let index = 0; index < 100; index++) {
        assert.match(generateAccountPassword(), /^\d{3}$/);
    }
});
