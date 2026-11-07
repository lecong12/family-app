const test = require('node:test');
const assert = require('node:assert/strict');
const {
    archiveCategories,
    detectArchiveFile,
    sanitizeArchiveFilename,
    validateArchiveFile
} = require('../utils/archive-files');

test('detects supported historical archive file signatures', () => {
    assert.equal(detectArchiveFile(Buffer.from([0xff, 0xd8, 0xff])).mimeType, 'image/jpeg');
    assert.equal(detectArchiveFile(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])).mimeType, 'image/png');
    assert.equal(detectArchiveFile(Buffer.from('RIFF0000WEBP')).mimeType, 'image/webp');
    assert.equal(detectArchiveFile(Buffer.from('%PDF-1.7')).mimeType, 'application/pdf');
    assert.equal(detectArchiveFile(Buffer.from('0000ftypisom')).mimeType, 'video/mp4');
    assert.equal(detectArchiveFile(Buffer.from('not a document')), null);
});

test('requires a valid signature and matching extension and MIME type', () => {
    const pdf = { buffer: Buffer.from('%PDF-1.7'), originalname: 'record.pdf', mimetype: 'application/pdf' };
    assert.deepEqual(validateArchiveFile(pdf), {
        valid: true,
        mimeType: 'application/pdf',
        extension: '.pdf'
    });
    assert.equal(validateArchiveFile({ ...pdf, originalname: 'record.jpg' }).valid, false);
    assert.equal(validateArchiveFile({ ...pdf, mimetype: 'image/jpeg' }).valid, false);
    assert.equal(validateArchiveFile({ ...pdf, buffer: Buffer.from('not a pdf') }).valid, false);
});

test('accepts supported archive categories and sanitizes uploaded filenames', () => {
    assert.deepEqual(archiveCategories, ['ancient_record', 'decree', 'photo', 'video', 'document', 'other']);
    assert.equal(sanitizeArchiveFilename('C:\\private\\old-record.pdf'), 'old-record.pdf');
    assert.equal(sanitizeArchiveFilename('../old-record?.pdf'), 'old-record_.pdf');
});
