const test = require('node:test');
const assert = require('node:assert/strict');
const {
    getBiographyColumnIndex,
    columnIndexToLetter,
    ensureSheetColumnsCapacity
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

test('expands a sheet before writing a column beyond its current grid', async () => {
    const calls = [];
    const sheets = {
        spreadsheets: {
            get: async request => {
                calls.push(['get', request]);
                return {
                    data: {
                        sheets: [{
                            properties: {
                                sheetId: 123,
                                title: 'Data',
                                gridProperties: { columnCount: 20 }
                            }
                        }]
                    }
                };
            },
            batchUpdate: async request => calls.push(['batchUpdate', request])
        }
    };

    await ensureSheetColumnsCapacity(sheets, 'spreadsheet-id', { Data: 20 });

    assert.deepEqual(calls[1][1].requestBody.requests, [{
        appendDimension: {
            sheetId: 123,
            dimension: 'COLUMNS',
            length: 1
        }
    }]);
});

test('does not change grid dimensions when the target column already exists', async () => {
    let updateCount = 0;
    const sheets = {
        spreadsheets: {
            get: async () => ({
                data: {
                    sheets: [{
                        properties: {
                            sheetId: 123,
                            title: 'Data',
                            gridProperties: { columnCount: 21 }
                        }
                    }]
                }
            }),
            batchUpdate: async () => { updateCount += 1; }
        }
    };

    await ensureSheetColumnsCapacity(sheets, 'spreadsheet-id', { Data: 20 });

    assert.equal(updateCount, 0);
});

test('reports when the target sheet is missing instead of silently skipping expansion', async () => {
    const sheets = {
        spreadsheets: {
            get: async () => ({ data: { sheets: [] } }),
            batchUpdate: async () => assert.fail('must not change unknown sheets')
        }
    };

    await assert.rejects(
        ensureSheetColumnsCapacity(sheets, 'spreadsheet-id', { Data: 20 }),
        /Không tìm thấy sheet "Data"/
    );
});
