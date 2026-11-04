const test = require('node:test');
const assert = require('node:assert/strict');
const { normalizeImagePath } = require('../utils/image-path');

test('preserves Cloudinary URLs as absolute URLs', () => {
    const url = 'https://res.cloudinary.com/example/image/upload/family-app/posts/photo.jpg';
    assert.equal(normalizeImagePath(url), url);
});

test('removes a leading slash accidentally added before an absolute URL', () => {
    const url = '/https://res.cloudinary.com/example/image/upload/photo.jpg';
    assert.equal(normalizeImagePath(url), url.slice(1));
});

test('keeps local upload paths rooted at the web server', () => {
    assert.equal(normalizeImagePath('uploads/photo.jpg'), '/uploads/photo.jpg');
    assert.equal(normalizeImagePath('public/images/photo.jpg'), '/images/photo.jpg');
});

test('normalizes empty values', () => {
    assert.equal(normalizeImagePath(''), '');
    assert.equal(normalizeImagePath(null), '');
});
