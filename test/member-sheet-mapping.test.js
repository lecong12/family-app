const test = require('node:test');
const assert = require('node:assert/strict');
const {
    buildMemberSheetHeaderMap,
    getMemberSheetValues,
    findMemberRowsById,
    columnIndexToLetter
} = require('../utils/member-sheet-mapping');

test('maps fields by header names even when columns are reordered', () => {
    const headers = ['timestamp', 'full_name', 'pid', 'id', 'birth_date', 'gender', 'biography'];
    const map = buildMemberSheetHeaderMap(headers, 'dData');
    const row = getMemberSheetValues({
        id: '5001', full_name: 'Nguyễn Văn A', pid: '100',
        birth_date: '01/01/1950', gender: 'Nam', biography: 'Tiểu sử'
    }, 'dData', headers, map);
    assert.deepEqual(row, ['', 'Nguyễn Văn A', '100', '5001', '01/01/1950', 'Nam', 'Tiểu sử']);
});

test('preserves unrelated columns and existing values while updating mapped fields', () => {
    const headers = ['id', 'full_name', 'timestamp', 'custom_note', 'fid', 'mid'];
    const map = buildMemberSheetHeaderMap(headers, 'Data');
    const row = getMemberSheetValues(
        { id: '10', full_name: 'Tên mới', fid: '2' },
        'Data', headers, map,
        ['10', 'Tên cũ', '2026-01-01', 'giữ nguyên', '1', '']
    );
    assert.deepEqual(row, ['10', 'Tên mới', '2026-01-01', 'giữ nguyên', '2', '']);
});

test('rejects missing required headers and duplicate mapped fields', () => {
    assert.throws(() => buildMemberSheetHeaderMap(['id', 'gender'], 'Data'), /ID và họ tên/);
    assert.throws(() => buildMemberSheetHeaderMap(['id', 'full_name', 'fullname'], 'Data'), /nhiều cột/);
});

test('finds records using the ID header column rather than assuming column A', () => {
    const values = [
        ['timestamp', 'full_name', 'id'],
        ['t1', 'Người A', '1'],
        ['t2', 'Người B', '2']
    ];
    assert.deepEqual(findMemberRowsById(values, '2', 2), [3]);
});

test('converts column indexes to Google Sheets column letters', () => {
    assert.equal(columnIndexToLetter(0), 'A');
    assert.equal(columnIndexToLetter(25), 'Z');
    assert.equal(columnIndexToLetter(26), 'AA');
});


test('discovers schema fields and adds missing columns without changing existing headers', () => {
    const headers = ['id', 'full_name', 'gender', 'fid', 'mid'];
    const members = [
        { id: '1', full_name: 'Người A', latitude: 16.1, longitude: 108.2, gps_ward: 'Hòa Xuân' }
    ];
    const plan = require('../utils/member-sheet-mapping').extendMemberSheetHeaders(
        headers, members, 'Data', ['latitude', 'longitude', 'gps_ward', 'sheet_source', '_id', '__v']
    );
    assert.deepEqual(plan.headers.slice(0, headers.length), headers);
    assert.ok(plan.added.includes('latitude'));
    assert.ok(plan.added.includes('longitude'));
    assert.ok(plan.added.includes('gps_ward'));
    assert.equal(new Set(plan.headers).size, plan.headers.length);
});

test('maps and serializes newly introduced primitive and nested fields dynamically', () => {
    const { extendMemberSheetHeaders } = require('../utils/member-sheet-mapping');
    const member = {
        id: '5001', full_name: 'Người B', pid: '10',
        latitude: 16.1, gps_meta: { precision: 'exact', source: 'manual' },
        tags: ['founder', 'branch-a']
    };
    const plan = extendMemberSheetHeaders(['id', 'full_name', 'pid'], [member], 'dData');
    const map = buildMemberSheetHeaderMap(plan.headers, 'dData');
    const row = getMemberSheetValues(member, 'dData', plan.headers, map);
    assert.equal(row[map.latitude], 16.1);
    assert.equal(row[map.gps_meta], JSON.stringify(member.gps_meta));
    assert.equal(row[map.tags], JSON.stringify(member.tags));
});
