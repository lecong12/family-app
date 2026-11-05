const test = require('node:test');
const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');

const loadSecret = envSetup => spawnSync(process.execPath, [
    '-e',
    `${envSetup}; require('./utils/jwt-secret')`
], { encoding: 'utf8' });

test('requires a JWT secret with at least 32 characters', () => {
    const missing = loadSecret('delete process.env.JWT_SECRET');
    assert.notEqual(missing.status, 0);
    assert.match(missing.stderr, /JWT_SECRET must be configured/);

    const valid = loadSecret("process.env.JWT_SECRET = 'x'.repeat(32)");
    assert.equal(valid.status, 0, valid.stderr);
});
