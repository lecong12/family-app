const test = require('node:test');
const assert = require('node:assert/strict');
const { isSyncableImage, safeEqual } = require('../utils/image-sync');

test('nhận link Cloudinary ảnh thành viên và gỡ ảnh', () => {
    assert.equal(isSyncableImage('https://res.cloudinary.com/doqmshx5y/image/upload/v1/family-app/members/495_1.jpg'), true);
    assert.equal(isSyncableImage('https://res.cloudinary.com/doqmshx5y/image/upload/c_fill,w_400/v1/family-app/members/abc.jpg'), true);
    assert.equal(isSyncableImage(''), true);
});

test('từ chối host khác và thư mục bài viết', () => {
    assert.equal(isSyncableImage('https://example.com/family-app/members/495.jpg'), false);
    assert.equal(isSyncableImage('https://res.cloudinary.com/doqmshx5y/image/upload/family-app/posts/a.jpg'), false);
    assert.equal(isSyncableImage('http://res.cloudinary.com/doqmshx5y/image/upload/family-app/members/a.jpg'), false);
});

test('so khóa đồng bộ an toàn', () => {
    assert.equal(safeEqual('abc', 'abc'), true);
    assert.equal(safeEqual('abc', 'abd'), false);
    assert.equal(safeEqual('', ''), false);
});
