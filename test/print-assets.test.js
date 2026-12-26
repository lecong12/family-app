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
    assert.ok(exporterSource.includes("'/js/traditional-genealogy-v2/assets.mjs'"));
    assert.ok(exporterSource.includes('await response.text()'));
    assert.ok(exporterSource.includes("'export const DRAGON_PAIR_ARTWORK'"));
    assert.ok(exporterSource.includes('function ScrollBanner'));
    assert.ok(exporterSource.includes('function CoupletColumn'));
    assert.ok(exporterSource.includes('function DiemBorder'));
    assert.ok(exporterSource.includes('function PineTree'));
    assert.ok(!exporterSource.includes('headerPng'));
    assert.ok(!exporterSource.includes("from './assets.mjs'"));
    // React-PDF Image is a page-level component, not a supported SVG primitive.
    // Keep both decorative images as absolutely positioned siblings before the SVG.
    assert.ok(exporterSource.includes('top: mmToPt(artworkLocalY(dragonPairYOffsetMm))'));
    assert.ok(exporterSource.includes('backgroundColor: config.decoration.background ? COLORS.paper :'));
    assert.ok(!exporterSource.includes('src={document.printAssets.headerPng}\n                        x='));
    assert.ok(!exporterSource.includes('src={document.printAssets.dragonPairPng}\n                    x='));
    assert.equal(DRAGON_PAIR_ARTWORK.src, '/mascot/dragon-traditional.jpeg');
    // Cuốn thư is vector artwork: no raster altar photo (and none of its
    // baked-in stock watermark) is embedded in the printed poster.
    assert.equal(TRADITIONAL_HEADER_ARTWORK.kind, 'vector-scroll');
    assert.equal(TRADITIONAL_HEADER_ARTWORK.src, undefined);
    assert.equal(
        fs.existsSync(path.join(publicRoot, DRAGON_PAIR_ARTWORK.src.replace(/^\/+/, ''))),
        true
    );
    assert.equal(fs.existsSync(path.join(publicRoot, 'mascot', 'dragon-traditional.jpeg')), true);
    assert.equal(fs.existsSync(path.join(publicRoot, 'watermarks', 'dragon.png')), true);
    assert.equal(fs.existsSync(path.join(publicRoot, 'watermarks', 'phoenix.png')), true);
    assert.equal(fs.existsSync(path.join(publicRoot, 'fonts', 'NotoSerif-Vietnamese.ttf')), true);
});
