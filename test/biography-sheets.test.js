const test = require('node:test');
const assert = require('node:assert/strict');
const {
    getBiographyColumnIndex,
    columnIndexToLetter
} = require('../utils/biography-sheets');

test('uses the default biography column when it is available', () => {
    assert.equal(getBiographyColumnIndex(Array(16).fill('field'), 'Data'), 16);
    assert.equal(getBiographyColumnIndex(Array(15).fill('field'), 'dData'), 15);
});

test('preserves occupied default columns and appends biography after existing headers', () => {
    const dataHeaders = Array(17).fill('field');
    const dDataHeaders = Array(16).fill('field');

    assert.equal(getBiographyColumnIndex(dataHeaders, 'Data'), 17);
    assert.equal(getBiographyColumnIndex(dDataHeaders, 'dData'), 16);
});

test('recognizes Vietnamese biography headers wherever they already exist', () => {
    assert.equal(getBiographyColumnIndex(['id', 'Tên', 'Tiểu sử cuộc đời'], 'Data'), 2);
    assert.equal(getBiographyColumnIndex(['id', 'life_story'], 'dData'), 1);
});

test('converts zero-based column indexes to Google Sheets letters', () => {
    assert.equal(columnIndexToLetter(0), 'A');
    assert.equal(columnIndexToLetter(25), 'Z');
    assert.equal(columnIndexToLetter(26), 'AA');
});

test('rejects duplicate biography columns instead of choosing ambiguously', () => {
    assert.throws(
        () => getBiographyColumnIndex(['biography', 'Tiểu sử'], 'Data'),
        /nhiều hơn một cột biography/
    );
});
