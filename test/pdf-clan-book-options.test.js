const test = require('node:test');
const assert = require('node:assert/strict');

test('normalizes supported layout settings and bounds custom text', async () => {
    const { normalizeClanBookOptions } = await import('../public/js/pdf-clan-book-options.mjs');
    const options = normalizeClanBookOptions({
        paperSize: 'A3',
        treeDensity: 'readable',
        font: 'sans',
        includeCover: false,
        compiledYear: ' 2026 ',
        preface: `  ${'lời '.repeat(2000)}  `
    });

    assert.equal(options.paperSize, 'A3');
    assert.equal(options.treeDensity, 'readable');
    assert.equal(options.font, 'sans');
    assert.equal(options.includeCover, false);
    assert.equal(options.compiledYear, '2026');
    assert.equal(options.preface.length, 6000);
    assert.equal(options.includeContents, true);
});

test('plans table-of-contents page numbers from enabled sections and front matter', async () => {
    const { planClanBookSections } = await import('../public/js/pdf-clan-book-options.mjs');
    const sections = planClanBookSections(
        { introduction: 2, tree: 3, register: 4, profiles: 1 },
        {
            includeCover: true,
            includeContents: true,
            includeIntroduction: true,
            includeTree: true,
            includeRegister: false,
            includeProfiles: false
        }
    );

    assert.deepEqual(sections.map(section => [section.key, section.startPage, section.pageCount]), [
        ['introduction', 3, 2],
        ['tree', 5, 3]
    ]);
});

test('does not reserve pages for disabled or empty sections', async () => {
    const { planClanBookSections } = await import('../public/js/pdf-clan-book-options.mjs');
    const sections = planClanBookSections(
        { tree: 2, register: 4, appendix: 0 },
        { includeCover: false, includeContents: false, includeTree: true, includeRegister: false }
    );

    assert.deepEqual(sections, [{
        key: 'tree',
        title: 'Sơ đồ phả hệ',
        startPage: 1,
        pageCount: 2
    }]);
});
