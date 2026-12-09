const test = require('node:test');
const assert = require('node:assert/strict');
const {
    hasInlineBase64Image,
    replaceInlineBase64Images,
    getCloudinaryUploadUrl,
    formatPostActivityValue,
    redactBase64ImagesInActivity
} = require('../utils/post-image');

test('detects inline Base64 image data in article content', () => {
    assert.equal(hasInlineBase64Image('Nội dung data:image/png;base64,QUJDRA=='), true);
    assert.equal(hasInlineBase64Image('Nội dung bình thường'), false);
});

test('moves legacy inline Base64 images to Cloudinary URLs before returning content', async () => {
    const content = 'Đầu bài data:image/png;base64,QUJDRA== cuối bài';
    const migrated = await replaceInlineBase64Images(content, async () => ({
        secure_url: 'https://res.cloudinary.com/family/image/upload/family-app/posts/legacy.png'
    }));
    assert.equal(migrated, 'Đầu bài https://res.cloudinary.com/family/image/upload/family-app/posts/legacy.png cuối bài');
    assert.equal(hasInlineBase64Image(migrated), false);
});

test('rejects upload middleware results that are not Cloudinary secure URLs', () => {
    assert.throws(() => getCloudinaryUploadUrl({ path: 'data:image/png;base64,QUJDRA==' }), /Cloudinary/);
    assert.equal(
        getCloudinaryUploadUrl({ path: 'https://res.cloudinary.com/family/image/upload/family-app/posts/a.jpg' }),
        'https://res.cloudinary.com/family/image/upload/family-app/posts/a.jpg'
    );
});

test('activity logs summarize image changes instead of storing or showing URL/Base64 values', () => {
    assert.equal(formatPostActivityValue('image', 'data:image/png;base64,QUJDRA=='), 'đã có ảnh');
    assert.equal(formatPostActivityValue('content', 'Mô tả data:image/png;base64,QUJDRA=='), 'Mô tả [ảnh đính kèm]');
    assert.equal(
        redactBase64ImagesInActivity('đổi ảnh từ data:image/png;base64,QUJDRA== sang ảnh mới'),
        'đổi ảnh từ [ảnh đính kèm] sang ảnh mới'
    );
});

test('detects Base64 image data consistently across repeated checks', () => {
    const content = 'data:image/png;base64,QUJDRA==';
    assert.equal(hasInlineBase64Image(content), true);
    assert.equal(hasInlineBase64Image('Văn bản thông thường'), false);
    assert.equal(hasInlineBase64Image(content), true);
});

test('uploads each repeated legacy inline image only once and replaces every occurrence', async () => {
    let uploads = 0;
    const dataUrl = 'data:image/png;base64,QUJDRA==';
    const migrated = await replaceInlineBase64Images(dataUrl + ' ' + dataUrl, async () => {
        uploads += 1;
        return { secure_url: 'https://res.cloudinary.com/family/image/upload/family-app/posts/shared.png' };
    });
    assert.equal(uploads, 1);
    assert.equal(migrated, 'https://res.cloudinary.com/family/image/upload/family-app/posts/shared.png https://res.cloudinary.com/family/image/upload/family-app/posts/shared.png');
});
