const crypto = require('crypto');

const ARCHIVE_ID_ALPHABET = '0123456789ABCDEFGHJKLMNPQRSTUVWXYZ';

function generateArchiveId() {
    let id = '';
    for (let i = 0; i < 4; i++) {
        id += ARCHIVE_ID_ALPHABET[crypto.randomInt(ARCHIVE_ID_ALPHABET.length)];
    }
    return id;
}

function getShortArchiveId(item) {
    const shortId = String(item?.short_id || '').trim().toUpperCase();
    if (/^[0-9A-Z]{4}$/.test(shortId)) return shortId;

    const mongoId = String(item?._id || '').replace(/[^0-9A-Z]/gi, '').toUpperCase();
    return mongoId.slice(-4) || '0000';
}

module.exports = {
    generateArchiveId,
    getShortArchiveId
};
