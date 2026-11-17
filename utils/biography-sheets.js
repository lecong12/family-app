const BIOGRAPHY_HEADERS = new Set([
    'biography',
    'lifestory',
    'tieusu',
    'tieusucuocdoi'
]);

function normalizeBiographyHeader(value) {
    return String(value || '')
        .trim()
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/đ/g, 'd')
        .replace(/[\s_]+/g, '');
}

function getBiographyColumnIndex(headers, sheetName) {
    const matches = [];
    headers.forEach((header, index) => {
        if (BIOGRAPHY_HEADERS.has(normalizeBiographyHeader(header))) matches.push(index);
    });
    if (matches.length > 1) {
        throw new Error(`Sheet ${sheetName} có nhiều hơn một cột biography.`);
    }
    if (matches.length === 1) return matches[0];

    const expectedIndex = sheetName === 'Data' ? 16 : 15;
    if (!headers[expectedIndex]) return expectedIndex;
    return Math.max(expectedIndex, headers.length - 1) + 1;
}

function columnIndexToLetter(index) {
    let column = index + 1;
    let letters = '';
    while (column > 0) {
        const remainder = (column - 1) % 26;
        letters = String.fromCharCode(65 + remainder) + letters;
        column = Math.floor((column - 1) / 26);
    }
    return letters;
}

async function ensureSheetColumnsCapacity(sheets, spreadsheetId, columnsBySheetName) {
    const requiredSheets = Object.entries(columnsBySheetName)
        .filter(([, columnIndex]) => Number.isInteger(columnIndex));
    if (!requiredSheets.length) return;

    const response = await sheets.spreadsheets.get({
        spreadsheetId,
        fields: 'sheets.properties'
    });
    const sheetProperties = new Map(
        (response.data.sheets || []).map(sheet => [sheet.properties.title, sheet.properties])
    );
    const requests = [];

    for (const [sheetName, columnIndex] of requiredSheets) {
        const properties = sheetProperties.get(sheetName);
        if (!properties) {
            throw new Error(`Không tìm thấy sheet "${sheetName}" trong Google Sheets.`);
        }
        const currentColumnCount = properties.gridProperties?.columnCount;
        if (!Number.isInteger(currentColumnCount)) {
            throw new Error(`Không đọc được giới hạn cột của sheet "${sheetName}".`);
        }
        const requiredColumnCount = columnIndex + 1;
        if (requiredColumnCount > currentColumnCount) {
            requests.push({
                appendDimension: {
                    sheetId: properties.sheetId,
                    dimension: 'COLUMNS',
                    length: requiredColumnCount - currentColumnCount
                }
            });
        }
    }

    if (requests.length) {
        await sheets.spreadsheets.batchUpdate({
            spreadsheetId,
            requestBody: { requests }
        });
    }
}

module.exports = {
    getBiographyColumnIndex,
    columnIndexToLetter,
    ensureSheetColumnsCapacity
};
