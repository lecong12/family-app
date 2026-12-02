const CLAN_BOOK_CONTENT_LIMITS = Object.freeze({
    preface: 6000,
    history: 12000,
    ngoai_pha: 12000,
    phu_khao: 12000,
    family_name: 100,
    origin_place: 200,
    ancestral_hall: 200,
    ancestor_anniversary: 100,
    chief_name: 160,
    compilers: 500,
    compiled_year: 12
});

function normalizeClanBookContent(input) {
    if (!input || typeof input !== 'object' || Array.isArray(input)) {
        throw new TypeError('Nội dung sổ gia phả không hợp lệ.');
    }

    return Object.fromEntries(Object.entries(CLAN_BOOK_CONTENT_LIMITS).map(([field, maxLength]) => {
        const value = input[field] === undefined ? '' : input[field];
        if (typeof value !== 'string') {
            throw new TypeError(`Trường ${field} phải là văn bản.`);
        }

        const normalized = value.replace(/\0/g, '').trim();
        if (normalized.length > maxLength) {
            throw new RangeError(`Trường ${field} không được vượt quá ${maxLength} ký tự.`);
        }
        return [field, normalized];
    }));
}

function emptyClanBookContent() {
    return Object.fromEntries(Object.keys(CLAN_BOOK_CONTENT_LIMITS).map(field => [field, '']));
}

module.exports = {
    CLAN_BOOK_CONTENT_LIMITS,
    emptyClanBookContent,
    normalizeClanBookContent
};
