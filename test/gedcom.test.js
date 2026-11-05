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
            death_date: '',
            is_live: false,
            branch: 'Chi @Một',
            generation: 3,
            order: 0,
            phone: '0900123456',
            address: 'Hà Nội',
            job: 'Kỹ sư',
            note: 'Ghi chú @ riêng',
            records: [{
                kind: 'source',
                title: 'Sổ họ',
                date: 'năm 1930',
                detail: 'Có ghi tên trong sổ',
                reference: 'Trang 4'
            }, {
                kind: 'memory',
                title: 'Ký ức',
                detail: 'Câu chuyện gia đình'
            }],
            image: 'https://example.test/image.jpg'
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
            mid: 'mother 2',
            death_date: '1/1/2024',
            is_live: false
        }
    ]);

    assert.match(gedcom, /^0 HEAD\r\n/m);
    assert.match(gedcom, /^2 VERS 5\.5\.1\r\n/m);
    assert.match(gedcom, /^1 CHAR UTF-8\r\n/m);
    assert.match(gedcom, /^0 TRLR\r\n$/m);
    assert.match(gedcom, /^1 NAME Nguyễn @@Ông@@ 0 @@INJECTED@@ INDI\r\n/m);
    assert.match(gedcom, /^2 DATE 29 FEB 1980\r\n/m);
    assert.match(gedcom, /^1 DEAT Y\r\n/m);
    assert.match(gedcom, /^1 SEX M\r\n/m);
    assert.match(gedcom, /^2 DATE 10 FEB 2024\r\n/m);
    assert.match(gedcom, /^1 _DEATH_LUNAR 1\/1\/2024\r\n/m);
    assert.match(gedcom, /^1 _IS_LIVE 0\r\n/m);
    assert.match(gedcom, /^1 _ID father@@1\r\n/m);
    assert.match(gedcom, /^1 _PID mother 2\r\n/m);
    assert.match(gedcom, /^1 _BRANCH Chi @@Một\r\n/m);
    assert.match(gedcom, /^1 _GENERATION 3\r\n/m);
    assert.match(gedcom, /^1 _ORDER 0\r\n/m);
    assert.match(gedcom, /^1 _PHONE 0900123456\r\n/m);
    assert.match(gedcom, /^1 _ADDRESS Hà Nội\r\n/m);
    assert.match(gedcom, /^1 _JOB Kỹ sư\r\n/m);
    assert.match(gedcom, /^1 _NOTE Ghi chú @@ riêng\r\n/m);
    assert.match(gedcom, /^1 _RECORD\r\n2 _KIND SOURCE\r\n2 _TITLE Sổ họ\r\n2 _DATE năm 1930\r\n2 _REF Trang 4\r\n2 NOTE Có ghi tên trong sổ\r\n/m);
    assert.match(gedcom, /^1 _RECORD\r\n2 _KIND MEMORY\r\n2 _TITLE Ký ức\r\n2 NOTE Câu chuyện gia đình\r\n/m);
    assert.match(gedcom, /^1 PHON 0900123456\r\n/m);
    assert.match(gedcom, /^1 RESI\r\n2 ADDR Hà Nội\r\n/m);
    assert.match(gedcom, /^1 OCCU Kỹ sư\r\n/m);
    assert.match(gedcom, /^1 NOTE Ghi chú @@ riêng\r\n/m);
    assert.match(gedcom, /^2 FILE https:\/\/example\.test\/image\.jpg\r\n/m);
    assert.match(gedcom, /^1 FAMS @F1@\r\n/m);
    assert.match(gedcom, /^0 @I2@ INDI[\s\S]*?1 FAMS @F1@\r\n/m);
    assert.match(gedcom, /^1 FAMC @F1@\r\n/m);
    assert.match(gedcom, /^1 HUSB @I1@\r\n/m);
    assert.match(gedcom, /^1 WIFE @I2@\r\n/m);
    assert.match(gedcom, /^1 CHIL @I3@\r\n/m);
    assert.equal((gedcom.match(/^0 @F\d+@ FAM$/gm) || []).length, 1);
    assert.doesNotMatch(gedcom, /@Ifather@1@/);
    assert.doesNotMatch(gedcom, /^0 @INJECTED@ INDI/m);
});

test('exports multiple spouse families and links children to their biological parents', () => {
    const gedcom = generateGedcom([
        { id: 'father', full_name: 'Father', gender: 'Nam', pid: 'wife-1' },
        { id: 'wife-1', full_name: 'Wife One', gender: 'Nữ', pid: 'father' },
        { id: 'wife-2', full_name: 'Wife Two', gender: 'Nữ', pid: 'father' },
        { id: 'child-1', full_name: 'Child One', gender: 'Nam', fid: 'father', mid: 'wife-1' },
        { id: 'child-2', full_name: 'Child Two', gender: 'Nữ', fid: 'father', mid: 'wife-2' }
    ]);

    assert.match(gedcom, /^0 @F1@ FAM\r\n1 HUSB @I1@\r\n1 WIFE @I2@\r\n1 CHIL @I4@\r\n/m);
    assert.match(gedcom, /^0 @F2@ FAM\r\n1 HUSB @I1@\r\n1 WIFE @I3@\r\n1 CHIL @I5@\r\n/m);
    assert.match(gedcom, /^0 @I1@ INDI[\s\S]*?1 FAMS @F1@\r\n1 FAMS @F2@\r\n/m);
    assert.match(gedcom, /^0 @I4@ INDI[\s\S]*?1 FAMC @F1@\r\n/m);
    assert.match(gedcom, /^0 @I5@ INDI[\s\S]*?1 FAMC @F2@\r\n/m);
    assert.equal((gedcom.match(/^0 @F\d+@ FAM$/gm) || []).length, 2);
});

test('exports birth and death dates in GEDCOM format from supported member date inputs', () => {
    const gedcom = generateGedcom([
        { id: 'person-1', full_name: 'Leap Year', birth_date: '29/02/2000', death_date: '1/1/2024' },
        { id: 'person-2', full_name: 'Year Only', birth_date: '1980' }
    ]);

    assert.match(gedcom, /^0 @I1@ INDI\r\n1 NAME Leap Year\r\n1 SEX U\r\n1 BIRT\r\n2 DATE 29 FEB 2000\r\n1 DEAT\r\n2 DATE 10 FEB 2024\r\n1 _DEATH_LUNAR 1\/1\/2024\r\n/m);
    assert.match(gedcom, /^0 @I2@ INDI\r\n1 NAME Year Only\r\n1 SEX U\r\n1 BIRT\r\n2 DATE 1980\r\n/m);
    assert.doesNotMatch(gedcom, /^0 @I2@ INDI[\s\S]*?1 DEAT/m);
});

test('omits unresolved parent references and duplicate member IDs', () => {
    const gedcom = generateGedcom([
        { id: 'parent', full_name: 'Parent', gender: 'unknown' },
        { id: 'child', full_name: 'Child', fid: 'parent', mid: 'missing', generation: 0 },
        { id: 'child', full_name: 'Duplicate' },
        { full_name: 'No ID' }
    ]);

    assert.match(gedcom, /^1 SEX U\r\n/m);
    assert.match(gedcom, /^1 FAMC @F1@\r\n/m);
    assert.match(gedcom, /^1 HUSB @I1@\r\n/m);
    assert.match(gedcom, /^1 CHIL @I2@\r\n/m);
    assert.match(gedcom, /^1 _FID parent\r\n/m);
    assert.match(gedcom, /^1 _MID missing\r\n/m);
    assert.match(gedcom, /^1 _GENERATION 0\r\n/m);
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
