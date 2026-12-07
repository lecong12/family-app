const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

test('print asset library exposes SVG, font and runtime decoration', async () => {
    const root = path.resolve(__dirname, '..');
    const publicRoot = path.join(root, 'public');
    const manifest = JSON.parse(
        fs.readFileSync(path.join(publicRoot, 'assets-manifest.json'), 'utf8')
    );
    const {
        DRAGON_PAIR_ARTWORK,
        TRADITIONAL_HEADER_ARTWORK
    } = await import(pathToFileURL(path.join(publicRoot, 'js', 'traditional-genealogy-v2', 'assets.mjs')).href);

    assert.equal(manifest.backgrounds, '/backgrounds');
    assert.equal(manifest.watermarks, '/watermarks');
    const exporterSource = fs.readFileSync(
        path.join(publicRoot, 'js', 'traditional-genealogy-v2', 'traditional-pdf-export.jsx'),
        'utf8'
    );
    assert.match(exporterSource, /traditional-genealogy-v2\\/assets\\.mjs/);
    assert.match(exporterSource, /traditional-genealogy-v2\\/assets\\.mjs/);
    assert.match(exporterSource, /await response\\.text\\(\\)/);
    assert.match(exporterSource, /TRADITIONAL_HEADER_ARTWORK/);
    assert.doesNotMatch(exporterSource, /from ['"]\\.\\/assets\\.mjs['"]/);
    assert.equal(DRAGON_PAIR_ARTWORK.src, '/mascot/dragon-traditional.jpeg');
    assert.equal(
        fs.existsSync(path.join(publicRoot, TRADITIONAL_HEADER_ARTWORK.src.replace(/^\/+/, ''))),
        true
    );
    assert.equal(
        fs.existsSync(path.join(publicRoot, DRAGON_PAIR_ARTWORK.src.replace(/^\/+/, ''))),
        true
    );
    assert.equal(fs.existsSync(path.join(publicRoot, 'mascot', 'dragon-traditional.jpeg')), true);
    assert.equal(fs.existsSync(path.join(publicRoot, 'mascot', 'phoenix.svg')), true);
    assert.equal(fs.existsSync(path.join(publicRoot, 'watermarks', 'dragon.png')), true);
    assert.equal(fs.existsSync(path.join(publicRoot, 'watermarks', 'phoenix.png')), true);
    assert.equal(fs.existsSync(path.join(publicRoot, 'fonts', 'NotoSerif-Vietnamese.ttf')), true);
});
