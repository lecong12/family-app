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

function getTargetBiographyColumnIndex(sheetName) {
    return sheetName === 'Data' ? 16 : 15;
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

async function ensureBiographyHeaders(sheets, spreadsheetId, sheetNames) {
    const [headerResponses, propertiesResponse] = await Promise.all([
        Promise.all(sheetNames.map(sheetName => sheets.spreadsheets.values.get({
            spreadsheetId,
            range: `${sheetName}!1:1`
        }))),
        sheets.spreadsheets.get({
            spreadsheetId,
            fields: 'sheets.properties'
        })
    ]);

    const sheetProperties = new Map(
        (propertiesResponse.data.sheets || []).map(sheet => [sheet.properties.title, sheet.properties])
    );
    const biographyColumns = {};

    for (let index = 0; index < sheetNames.length; index += 1) {
        const sheetName = sheetNames[index];
        const targetIndex = getTargetBiographyColumnIndex(sheetName);
        const targetColumn = columnIndexToLetter(targetIndex);
        const headers = headerResponses[index].data.values?.[0] || [];
        const existingBiographyIndex = headers.findIndex(header =>
            BIOGRAPHY_HEADERS.has(normalizeBiographyHeader(header))
        );
        if (headers.slice(existingBiographyIndex + 1).some(header =>
            BIOGRAPHY_HEADERS.has(normalizeBiographyHeader(header))
        )) {
            throw new Error(`Sheet ${sheetName} có nhiều hơn một cột biography.`);
        }

        if (existingBiographyIndex === targetIndex) {
            biographyColumns[sheetName] = targetColumn;
            continue;
        }

        const targetValuesResponse = await sheets.spreadsheets.values.get({
            spreadsheetId,
            range: `${sheetName}!${targetColumn}:${targetColumn}`
        });
        const targetValues = targetValuesResponse.data.values || [];
        const targetIsOccupied = Boolean(headers[targetIndex])
            || targetValues.some(row => row.some(value => String(value ?? '').trim() !== ''));

        let oldBiographyValues = [];
        if (existingBiographyIndex >= 0) {
            const oldBiographyColumn = columnIndexToLetter(existingBiographyIndex);
            const response = await sheets.spreadsheets.values.get({
                spreadsheetId,
                range: `${sheetName}!${oldBiographyColumn}:${oldBiographyColumn}`
            });
            oldBiographyValues = response.data.values || [];
        }

        const properties = sheetProperties.get(sheetName);
        if (!properties) {
            throw new Error(`Không tìm thấy sheet "${sheetName}" trong Google Sheets.`);
        }
        const currentColumnCount = properties.gridProperties?.columnCount;
        if (!Number.isInteger(currentColumnCount)) {
            throw new Error(`Không đọc được giới hạn cột của sheet "${sheetName}".`);
        }

        const requests = [];
        if (targetIsOccupied) {
            requests.push({
                insertDimension: {
                    range: {
                        sheetId: properties.sheetId,
                        dimension: 'COLUMNS',
                        startIndex: targetIndex,
                        endIndex: targetIndex + 1
                    },
                    inheritFromBefore: true
                }
            });
        } else if (targetIndex >= currentColumnCount) {
            requests.push({
                appendDimension: {
                    sheetId: properties.sheetId,
                    dimension: 'COLUMNS',
                    length: targetIndex + 1 - currentColumnCount
                }
            });
        }

        if (requests.length) {
            await sheets.spreadsheets.batchUpdate({
                spreadsheetId,
                requestBody: { requests }
            });
        }

        let biographyValues = [['biography']];
        if (oldBiographyValues.length) {
            biographyValues = [
                ['biography'],
                ...oldBiographyValues.slice(1).map(row => [row[0] ?? ''])
            ];
        }

        await sheets.spreadsheets.values.update({
            spreadsheetId,
            range: `${sheetName}!${targetColumn}1`,
            valueInputOption: 'RAW',
            requestBody: { values: biographyValues }
        });
        if (oldBiographyValues.length) {
            const oldColumnIndex = existingBiographyIndex >= targetIndex
                ? existingBiographyIndex + (targetIsOccupied ? 1 : 0)
                : existingBiographyIndex;
            await sheets.spreadsheets.values.clear({
                spreadsheetId,
                range: `${sheetName}!${columnIndexToLetter(oldColumnIndex)}:${columnIndexToLetter(oldColumnIndex)}`
            });
        }
        biographyColumns[sheetName] = targetColumn;
    }

    return biographyColumns;
}

module.exports = {
    getBiographyColumnIndex,
    columnIndexToLetter,
    ensureSheetColumnsCapacity,
    ensureBiographyHeaders
};
