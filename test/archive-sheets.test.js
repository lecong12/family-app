const test = require('node:test');
const assert = require('node:assert/strict');
const { generateArchiveId, getShortArchiveId } = require('../utils/archive-id');
const {
    ARCHIVE_HEADERS,
    ARCHIVE_SHEET_NAME,
    mapArchiveItemToRow,
    syncArchiveItemsToSheet
} = require('../utils/archive-sheets');

test('generates and displays four-character archive IDs', () => {
    assert.match(generateArchiveId(), /^[0-9A-HJK-NP-Z]{4}$/);
    assert.equal(getShortArchiveId({ short_id: 'ab12' }), 'AB12');
    assert.equal(getShortArchiveId({ _id: '6aeedd748cacffc0b8d89ae6' }), '9AE6');
});

test('maps every archive field to a stable backup row', () => {
    const item = {
        _id: 'archive-id',
        short_id: 'A12B',
        title: 'Gia phả cổ',
        description: 'Bản chép tay',
        category: 'ancient_record',
        period: 'Triều Nguyễn',
        generation: '5',
        branch: 'Chi cả',
        member_id: 'M12',
        file_url: 'https://example.com/archive.pdf',
        file_name: 'archive.pdf',
        file_type: 'application/pdf',
        file_size: 1234,
        cloudinary_public_id: 'archive/public-id',
        cloudinary_resource_type: 'raw',
        author: 'user-id',
        created_at: new Date('2024-01-02T03:04:05.000Z'),
        updated_at: new Date('2024-02-03T04:05:06.000Z')
    };

    assert.equal(ARCHIVE_HEADERS.length, mapArchiveItemToRow(item).length);
    assert.deepEqual(mapArchiveItemToRow(item), [
        'A12B',
        'Gia phả cổ',
        'Bản chép tay',
        'ancient_record',
        'Triều Nguyễn',
        '5',
        'Chi cả',
        'M12',
        'https://example.com/archive.pdf',
        'archive.pdf',
        'application/pdf',
        1234,
        'archive/public-id',
        'raw',
        'user-id',
        '2024-01-02T03:04:05.000Z',
        '2024-02-03T04:05:06.000Z'
    ]);
});

test('creates the archive tab and clears obsolete rows during sync', async () => {
    const calls = [];
    const sheets = {
        spreadsheets: {
            get: async () => ({ data: { sheets: [{ properties: { title: 'Data' } }] } }),
            batchUpdate: async request => calls.push(['addSheet', request]),
            values: {
                get: async () => ({ data: { values: Array.from({ length: 5 }, () => ['old']) } }),
                update: async request => calls.push(['update', request]),
                clear: async request => calls.push(['clear', request])
            }
        }
    };

    await syncArchiveItemsToSheet(sheets, 'spreadsheet-id', [{
        _id: 'archive-id',
        title: 'Tư liệu',
        file_size: 10
    }]);

    assert.equal(calls[0][0], 'addSheet');
    assert.deepEqual(calls[0][1].requestBody.requests[0].addSheet.properties, {
        title: ARCHIVE_SHEET_NAME
    });
    assert.equal(calls[1][0], 'update');
    assert.equal(calls[1][1].range, `'${ARCHIVE_SHEET_NAME}'!A1`);
    assert.equal(calls[1][1].valueInputOption, 'RAW');
    assert.deepEqual(calls[1][1].requestBody.values, [
        ARCHIVE_HEADERS,
        mapArchiveItemToRow({ _id: 'archive-id', title: 'Tư liệu', file_size: 10 })
    ]);
    assert.deepEqual(calls[2], ['clear', {
        spreadsheetId: 'spreadsheet-id',
        range: `'${ARCHIVE_SHEET_NAME}'!A3:Q5`
    }]);
});

test('keeps an existing archive tab and writes headers even when there are no archive items', async () => {
    const calls = [];
    const sheets = {
        spreadsheets: {
            get: async () => ({
                data: { sheets: [{ properties: { title: ARCHIVE_SHEET_NAME } }] }
            }),
            batchUpdate: async () => assert.fail('should not create an existing tab'),
            values: {
                get: async () => ({ data: { values: [ARCHIVE_HEADERS, ['old']] } }),
                update: async request => calls.push(['update', request]),
                clear: async request => calls.push(['clear', request])
            }
        }
    };

    await syncArchiveItemsToSheet(sheets, 'spreadsheet-id', []);

    assert.deepEqual(calls[0][1].requestBody.values, [ARCHIVE_HEADERS]);
    assert.deepEqual(calls[1][1], {
        spreadsheetId: 'spreadsheet-id',
        range: `'${ARCHIVE_SHEET_NAME}'!A2:Q2`
    });
});
