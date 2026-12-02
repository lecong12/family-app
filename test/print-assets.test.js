const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

test('print asset library exposes SVG, font and runtime decoration', () => {
    const root = path.resolve(__dirname, '..');
    const assetRoot = path.join(root, 'public', 'lib', 'print-assets');
    const manifest = JSON.parse(
        fs.readFileSync(path.join(assetRoot, 'manifest.json'), 'utf8')
    );

    assert.equal(manifest.decorations.dragon.svg, '/lib/print-assets/dragon.svg');
    assert.equal(manifest.decorations.dragon.runtimeModule, '/lib/print-assets/dragon.mjs');
    assert.equal(manifest.decorations.phoenix.svg, '/lib/print-assets/phoenix.svg');
    assert.equal(manifest.decorations.watermarks.dragon, '/lib/print-assets/watermarks/dragon.png');
    assert.equal(manifest.decorations.watermarks.phoenix, '/lib/print-assets/watermarks/phoenix.png');
    assert.equal(fs.existsSync(path.join(assetRoot, 'dragon.svg')), true);
    assert.equal(fs.existsSync(path.join(assetRoot, 'dragon.mjs')), true);
    assert.equal(fs.existsSync(path.join(assetRoot, 'phoenix.svg')), true);
    assert.equal(fs.existsSync(path.join(assetRoot, 'fonts', 'NotoSerif-Vietnamese.ttf')), true);
});
