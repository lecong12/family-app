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

module.exports = {
    getBiographyColumnIndex,
    columnIndexToLetter
};
