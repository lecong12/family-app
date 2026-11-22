const ARCHIVE_SHEET_NAME = 'Kho tư liệu lịch sử dòng họ';
const { getShortArchiveId } = require('./archive-id');
const ARCHIVE_HEADERS = [
    '_id',
    'title',
    'description',
    'category',
    'period',
    'generation',
    'branch',
    'member_id',
    'file_url',
    'file_name',
    'file_type',
    'file_size',
    'cloudinary_public_id',
    'cloudinary_resource_type',
    'author',
    'created_at',
    'updated_at'
];

function mapArchiveItemToRow(item) {
    const asString = value => value === null || value === undefined ? '' : String(value);
    const asDate = value => value ? new Date(value).toISOString() : '';

    return [
        getShortArchiveId(item),
        asString(item.title),
        asString(item.description),
        asString(item.category),
        asString(item.period),
        asString(item.generation),
        asString(item.branch),
        asString(item.member_id),
        asString(item.file_url),
        asString(item.file_name),
        asString(item.file_type),
        item.file_size ?? '',
        asString(item.cloudinary_public_id),
        asString(item.cloudinary_resource_type),
        asString(item.author),
        asDate(item.created_at),
        asDate(item.updated_at)
    ];
}

async function ensureArchiveSheet(sheets, spreadsheetId) {
    const response = await sheets.spreadsheets.get({
        spreadsheetId,
        fields: 'sheets.properties.title'
    });
    const existingSheets = response.data.sheets || [];
    if (existingSheets.some(sheet => sheet.properties?.title === ARCHIVE_SHEET_NAME)) return;

    await sheets.spreadsheets.batchUpdate({
        spreadsheetId,
        requestBody: {
            requests: [{
                addSheet: {
                    properties: { title: ARCHIVE_SHEET_NAME }
                }
            }]
        }
    });
}

async function syncArchiveItemsToSheet(sheets, spreadsheetId, items) {
    await ensureArchiveSheet(sheets, spreadsheetId);

    const range = `'${ARCHIVE_SHEET_NAME}'!A:Q`;
    const existing = await sheets.spreadsheets.values.get({ spreadsheetId, range });
    const existingRowCount = existing.data.values?.length || 0;
    const values = [ARCHIVE_HEADERS, ...items.map(mapArchiveItemToRow)];

    await sheets.spreadsheets.values.update({
        spreadsheetId,
        range: `'${ARCHIVE_SHEET_NAME}'!A1`,
        valueInputOption: 'RAW',
        requestBody: { values }
    });

    const firstStaleRow = values.length + 1;
    if (existingRowCount >= firstStaleRow) {
        await sheets.spreadsheets.values.clear({
            spreadsheetId,
            range: `'${ARCHIVE_SHEET_NAME}'!A${firstStaleRow}:Q${existingRowCount}`
        });
    }
}

module.exports = {
    ARCHIVE_HEADERS,
    ARCHIVE_SHEET_NAME,
    mapArchiveItemToRow,
    syncArchiveItemsToSheet
};
