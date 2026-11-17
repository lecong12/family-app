const test = require('node:test');
const assert = require('node:assert/strict');
const {
    columnIndexToLetter,
    ensureBiographyHeaders
} = require('../utils/biography-sheets');

test('converts zero-based column indexes to Google Sheets letters', () => {
    assert.equal(columnIndexToLetter(0), 'A');
    assert.equal(columnIndexToLetter(25), 'Z');
    assert.equal(columnIndexToLetter(26), 'AA');
});

test('moves biography immediately after image and preserves columns that occupied that position', async () => {
    const calls = [];
    const headers = Array(21).fill('');
    headers[15] = 'image';
    headers[16] = 'custom field';
    headers[20] = 'life_story';
    const sheet = {
        spreadsheets: {
            values: {
                get: async ({ range }) => {
                    if (range === 'Data!1:1') return { data: { values: [headers] } };
                    if (range === 'Data!Q:Q') return { data: { values: [['custom field'], ['keep me']] } };
                    if (range === 'Data!U:U') return { data: { values: [['life_story'], ['A biography']] } };
                    throw new Error(`Unexpected range ${range}`);
                },
                update: async request => calls.push(['update', request]),
                clear: async request => calls.push(['clear', request])
            },
            get: async () => ({
                data: {
                    sheets: [{
                        properties: {
                            sheetId: 456,
                            title: 'Data',
                            gridProperties: { columnCount: 21 }
                        }
                    }]
                }
            }),
            batchUpdate: async request => calls.push(['batchUpdate', request])
        }
    };

    const columns = await ensureBiographyHeaders(sheet, 'spreadsheet-id', ['Data']);

    assert.deepEqual(columns, { Data: 'Q' });
    assert.deepEqual(calls[0][1].requestBody.requests, [{
        insertDimension: {
            range: {
                sheetId: 456,
                dimension: 'COLUMNS',
                startIndex: 16,
                endIndex: 17
            },
            inheritFromBefore: true
        }
    }]);
    assert.equal(calls[1][1].range, 'Data!Q1');
    assert.deepEqual(calls[1][1].requestBody.values, [['biography'], ['A biography']]);
    assert.deepEqual(calls[2][1], {
        spreadsheetId: 'spreadsheet-id',
        range: 'Data!V:V'
    });
});

test('writes the biography header to the target column when it is empty', async () => {
    const calls = [];
    const sheet = {
        spreadsheets: {
            values: {
                get: async ({ range }) => {
                    if (range === 'Data!1:1') return { data: { values: [['id', 'image']] } };
                    if (range === 'Data!Q:Q') return { data: { values: [] } };
                    throw new Error(`Unexpected range ${range}`);
                },
                update: async request => calls.push(['update', request])
            },
            get: async () => ({
                data: {
                    sheets: [{
                        properties: {
                            sheetId: 123,
                            title: 'Data',
                            gridProperties: { columnCount: 16 }
                        }
                    }]
                }
            }),
            batchUpdate: async request => calls.push(['batchUpdate', request])
        }
    };

    const columns = await ensureBiographyHeaders(sheet, 'spreadsheet-id', ['Data']);

    assert.deepEqual(columns, { Data: 'Q' });
    assert.deepEqual(calls[0][1].requestBody.requests, [{
        appendDimension: {
            sheetId: 123,
            dimension: 'COLUMNS',
            length: 1
        }
    }]);
    assert.equal(calls[1][1].range, 'Data!Q1');
    assert.deepEqual(calls[1][1].requestBody.values, [['biography']]);
});

test('uses an existing biography header already placed after image', async () => {
    let updateCalled = false;
    let batchUpdateCalled = false;
    const headers = Array(17).fill('');
    headers[15] = 'image';
    headers[16] = 'biography';
    const sheet = {
        spreadsheets: {
            values: {
                get: async () => ({ data: { values: [headers] } }),
                update: async () => { updateCalled = true; }
            },
            get: async () => ({ data: { sheets: [] } }),
            batchUpdate: async () => { batchUpdateCalled = true; }
        }
    };

    const columns = await ensureBiographyHeaders(sheet, 'spreadsheet-id', ['Data']);

    assert.deepEqual(columns, { Data: 'Q' });
    assert.equal(updateCalled, false);
    assert.equal(batchUpdateCalled, false);
});

test('rejects duplicate biography columns instead of choosing ambiguously', async () => {
    const headers = Array(18).fill('');
    headers[16] = 'biography';
    headers[17] = 'Tiểu sử';
    const sheet = {
        spreadsheets: {
            values: {
                get: async () => ({ data: { values: [headers] } })
            },
            get: async () => ({ data: { sheets: [] } })
        }
    };

    await assert.rejects(
        ensureBiographyHeaders(sheet, 'spreadsheet-id', ['Data']),
        /nhiều hơn một cột biography/
    );
});
