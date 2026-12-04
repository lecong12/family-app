const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

test('print asset library exposes SVG, font and runtime decoration', () => {
    const root = path.resolve(__dirname, '..');
    const publicRoot = path.join(root, 'public');
    const manifest = JSON.parse(
        fs.readFileSync(path.join(publicRoot, 'assets-manifest.json'), 'utf8')
    );

    assert.equal(manifest.backgrounds, '/backgrounds');
    assert.equal(manifest.watermarks, '/watermarks');
    assert.equal(fs.existsSync(path.join(publicRoot, 'backgrounds', 'cuonthu.svg')), true);
    assert.equal(fs.existsSync(path.join(publicRoot, 'backgrounds', 'hcm.png')), true);
    assert.equal(fs.existsSync(path.join(publicRoot, 'backgrounds', 'dragon-moon.png')), true);
    assert.equal(fs.existsSync(path.join(publicRoot, 'mascot', 'dragon-traditional.svg')), true);
    assert.equal(fs.existsSync(path.join(publicRoot, 'mascot', 'phoenix.svg')), true);
    assert.equal(fs.existsSync(path.join(publicRoot, 'watermarks', 'dragon.png')), true);
    assert.equal(fs.existsSync(path.join(publicRoot, 'watermarks', 'phoenix.png')), true);
    assert.equal(fs.existsSync(path.join(publicRoot, 'fonts', 'NotoSerif-Vietnamese.ttf')), true);
});
