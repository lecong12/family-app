const test = require('node:test');
const assert = require('node:assert/strict');
const { generateGedcom } = require('../utils/api');

test('exports valid GEDCOM records and family relationships', () => {
    const gedcom = generateGedcom([
        {
            id: 'father@1',
            full_name: 'Nguyễn @Ông@\n0 @INJECTED@ INDI',
            gender: 'Nam',
            pid: 'mother 2',
            birth_date: '1980-02-29',
            branch: 'Chi @Một',
            order: 0,
            is_live: false
        },
        {
            id: 'mother 2',
            full_name: 'Trần Bà',
            gender: 'Nữ',
            pid: 'father@1'
        },
        {
            id: 'child 3',
            full_name: 'Nguyễn Con',
            gender: 'Nam',
            fid: 'father@1',
            mid: 'mother 2'
        }
    ]);

    assert.match(gedcom, /^0 HEAD\r\n/m);
    assert.match(gedcom, /^2 VERS 5\.5\.1\r\n/m);
    assert.match(gedcom, /^1 CHAR UTF-8\r\n/m);
    assert.match(gedcom, /^0 TRLR\r\n$/);
    assert.match(gedcom, /^1 NAME Nguyễn @@Ông@@ 0 @@INJECTED@@ INDI\r\n/m);
    assert.match(gedcom, /^2 DATE 29 FEB 1980\r\n/m);
    assert.match(gedcom, /^1 DEAT Y\r\n/m);
    assert.match(gedcom, /^1 _BRANCH Chi @@Một\r\n/m);
    assert.match(gedcom, /^1 _ORDER 0\r\n/m);
    assert.doesNotMatch(gedcom, /^1 NOTE (Phái|Thứ tự):/m);
    assert.match(gedcom, /^1 FAMS @F1@\r\n/m);
    assert.match(gedcom, /^1 FAMC @F1@\r\n/m);
    assert.match(gedcom, /^1 HUSB @I1@\r\n/m);
    assert.match(gedcom, /^1 WIFE @I2@\r\n/m);
    assert.match(gedcom, /^1 CHIL @I3@\r\n/m);
    assert.doesNotMatch(gedcom, /@Ifather@1@/);
    assert.doesNotMatch(gedcom, /^0 @INJECTED@ INDI/m);
});

test('omits unresolved parent references and duplicate member IDs', () => {
    const gedcom = generateGedcom([
        { id: 'parent', full_name: 'Parent', gender: 'unknown' },
        { id: 'child', full_name: 'Child', fid: 'parent', mid: 'missing' },
        { id: 'child', full_name: 'Duplicate' },
        { full_name: 'No ID' }
    ]);

    assert.match(gedcom, /^1 SEX U\r\n/m);
    assert.match(gedcom, /^1 FAMC @F1@\r\n/m);
    assert.match(gedcom, /^1 HUSB @I1@\r\n/m);
    assert.match(gedcom, /^1 CHIL @I2@\r\n/m);
    assert.doesNotMatch(gedcom, /Duplicate|No ID|@I3@/);
});

test('wraps long UTF-8 text without exceeding GEDCOM line length', () => {
    const gedcom = generateGedcom([
        { id: '1', full_name: 'Person', note: 'ế'.repeat(300) }
    ]);
    const lines = gedcom.split('\r\n').filter(Boolean);

    assert.ok(lines.some(line => line.startsWith('2 CONC ')));
    assert.ok(lines.every(line => Buffer.byteLength(line, 'utf8') <= 255));
});
