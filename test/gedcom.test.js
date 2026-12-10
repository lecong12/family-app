const test = require('node:test');
const assert = require('node:assert/strict');
const { generateGedcom } = require('../utils/api');
const { parseGedcom } = require('../utils/importers');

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
    assert.doesNotMatch(gedcom, /_RECORD|_KIND SOURCE|_KIND MEMORY/);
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


test('exports current member fields and respects explicit solar/lunar calendar settings', () => {
    const gedcom = generateGedcom([
        {
            id: 'current-1',
            full_name: 'Nguyễn Văn A',
            other_names: 'A Nguyễn; Văn A',
            birth_date: '2000-01-07',
            birth_calendar: 'solar',
            death_date: '1/1/2024',
            death_calendar: 'lunar',
            death_lunar_year: 2024,
            death_lunar_month: 1,
            death_lunar_day: 1,
            death_lunar_is_leap: false,
            death_anniv_lunar_month: 1,
            death_anniv_lunar_day: 1,
            biography: 'Tiểu sử thành viên',
            latitude: 16.047079,
            longitude: 108.206230,
            gps_province: 'Đà Nẵng',
            gps_province_code: '48',
            gps_ward: 'Hải Châu',
            gps_ward_code: '20194',
            gps_hamlet: 'Tổ 1',
            gps_precision: 'exact',
            sheet_source: 'Data'
        }
    ]);

    assert.match(gedcom, /^1 BIRT\\r\\n2 DATE 7 JAN 2000\\r\\n/m);
    assert.match(gedcom, /^1 DEAT\\r\\n2 DATE 10 FEB 2024\\r\\n/m);
    assert.match(gedcom, /^1 _BIRTH_CAL solar\\r\\n/m);
    assert.match(gedcom, /^1 _DEATH_CAL lunar\\r\\n/m);
    assert.match(gedcom, /^1 _DEATH_LUNAR 1\\/1\\/2024\\r\\n/m);
    assert.match(gedcom, /^1 _DEATH_ANNIV_LUNAR_MONTH 1\\r\\n/m);
    assert.match(gedcom, /^1 _DEATH_ANNIV_LUNAR_DAY 1\\r\\n/m);
    assert.match(gedcom, /^1 _OTHER_NAMES A Nguyễn; Văn A\\r\\n/m);
    assert.match(gedcom, /^1 NAME A Nguyễn\\r\\n2 TYPE aka\\r\\n/m);
    assert.match(gedcom, /^1 _BIOGRAPHY Tiểu sử thành viên\\r\\n/m);
    assert.match(gedcom, /^2 MAP\\r\\n3 LATI N16\\.047079\\r\\n3 LONG E108\\.206230\\r\\n/m);
    assert.match(gedcom, /^1 _GPS_PROVINCE Đà Nẵng\\r\\n/m);
    assert.match(gedcom, /^1 _GPS_WARD Hải Châu\\r\\n/m);
    assert.match(gedcom, /^1 _GPS_HAMLET Tổ 1\\r\\n/m);
    assert.match(gedcom, /^1 _GPS_PRECISION exact\\r\\n/m);
    assert.match(gedcom, /^1 _SHEET_SOURCE Data\\r\\n/m);
});


test('imports GEDCOM exported by this app without losing IDs, relationships or extended fields', () => {
    const source = [
        { id: 'F-1', full_name: 'Nguyễn Văn Cha', gender: 'Nam', pid: 'M-1', generation: 1, birth_date: '1970-01-02', birth_calendar: 'solar', other_names: 'Ông @@; Cha', latitude: 16.047079, longitude: 108.20623, address: 'Đà Nẵng', gps_province: 'Đà Nẵng', phone: '0900' },
        { id: 'M-1', full_name: 'Trần Thị Mẹ', gender: 'Nữ', pid: 'F-1' },
        { id: 'C-1', full_name: 'Nguyễn Văn Con', gender: 'Nam', fid: 'F-1', mid: 'M-1', generation: 2, birth_date: '1/1/2000', birth_calendar: 'lunar', birth_lunar_year: 2000, birth_lunar_month: 1, birth_lunar_day: 1, birth_lunar_is_leap: false, death_anniv_lunar_month: 2, death_anniv_lunar_day: 3, biography: 'Tiểu sử' }
    ];
    const gedcom = generateGedcom(source);
    const imported = parseGedcom(gedcom);
    const father = imported.find(person => person.id === 'F-1');
    const child = imported.find(person => person.id === 'C-1');

    assert.equal(imported.length, 3);
    assert.equal(father.full_name, 'Nguyễn Văn Cha');
    assert.equal(father.pid, 'M-1');
    assert.equal(father.latitude, 16.047079);
    assert.equal(father.longitude, 108.20623);
    assert.equal(father.gps_province, 'Đà Nẵng');
    assert.equal(child.fid, 'F-1');
    assert.equal(child.mid, 'M-1');
    assert.equal(child.birth_calendar, 'lunar');
    assert.equal(child.birth_date, '1/1/2000');
    assert.equal(child.birth_lunar_day, 1);
    assert.equal(child.death_anniv_lunar_month, 2);
    assert.equal(child.biography, 'Tiểu sử');
});

test('imports generation from both _GEN and _GENERATION tags', () => {
    const gedcom = [
        '0 HEAD',
        '0 @I1@ INDI','1 NAME /Nguyễn/ Thế Hệ Một','1 _GEN 1',
        '0 @I2@ INDI','1 NAME /Nguyễn/ Thế Hệ Chín','1 _GEN 9',
        '0 @I3@ INDI','1 NAME /Nguyễn/ Generation Ten','1 _GENERATION 10',
        '0 @I4@ INDI','1 NAME /Nguyễn/ Generation Zero','1 _GEN 0',
        '0 TRLR'
    ].join('\\n');
    const people = parseGedcom(gedcom);
    assert.equal(people.find(person => person.id === 'GEDCOM_I1').generation, 1);
    assert.equal(people.find(person => person.id === 'GEDCOM_I2').generation, 9);
    assert.equal(people.find(person => person.id === 'GEDCOM_I3').generation, 10);
    assert.equal(people.find(person => person.id === 'GEDCOM_I4').generation, 0);
});

test('imports standard GEDCOM INDI/FAM relationships without custom ID tags', () => {
    const gedcom = [
        '0 HEAD','1 CHAR UTF-8',
        '0 @I1@ INDI','1 NAME Nguyễn Văn Cha','1 SEX M',
        '0 @I2@ INDI','1 NAME Trần Thị Mẹ','1 SEX F',
        '0 @I3@ INDI','1 NAME Nguyễn Văn Con','1 SEX M',
        '0 @F1@ FAM','1 HUSB @I1@','1 WIFE @I2@','1 CHIL @I3@',
        '0 TRLR'
    ].join('\n');
    const people = parseGedcom(gedcom);
    const child = people.find(person => person.id === 'GEDCOM_I3');
    assert.equal(child.fid, 'GEDCOM_I1');
    assert.equal(child.mid, 'GEDCOM_I2');
    assert.equal(people.find(person => person.id === 'GEDCOM_I1' ).pid, 'GEDCOM_I2');
    assert.equal(people.find(person => person.id === 'GEDCOM_I2' ).pid, 'GEDCOM_I1');
});

test('rejects GEDCOM files with duplicate member IDs or missing names', () => {
    const duplicate = [
        '0 HEAD','0 @I1@ INDI','1 NAME Người Một','1 _ID DUP',
        '0 @I2@ INDI','1 NAME Người Hai','1 _ID DUP','0 TRLR'
    ].join('\n');
    const missingName = ['0 HEAD','0 @I1@ INDI','1 SEX M','0 TRLR'].join('\n');
    assert.throws(() => parseGedcom(duplicate), /bị trùng/);
    assert.throws(() => parseGedcom(missingName), /không có họ tên/);
});
