const { isBase64ImageDataUrl } = require('./image-path');

const INLINE_IMAGE_DATA_URL = /data:image\/[a-zA-Z0-9.+-]+;base64,[A-Za-z0-9+/=]+/gi;

const hasInlineBase64Image = value => new RegExp(INLINE_IMAGE_DATA_URL.source, 'i').test(String(value || ''));

const replaceInlineBase64Images = async (content, uploadImage) => {
    const source = String(content || '');
    const matches = [...source.matchAll(new RegExp(INLINE_IMAGE_DATA_URL.source, 'gi'))];
    if (!matches.length) return source;

    let result = source;
    const uploadedUrls = new Map();
    for (const match of matches) {
        if (uploadedUrls.has(match[0])) continue;
        const uploaded = await uploadImage(match[0]);
        const secureUrl = String(uploaded?.secure_url || '').trim();
        if (!/^https:\/\/res\.cloudinary\.com\//i.test(secureUrl)) {
            throw new Error('Cloudinary không trả về secure URL hợp lệ cho ảnh bài viết.');
        }
        uploadedUrls.set(match[0], secureUrl);
    }
    for (const [dataUrl, secureUrl] of uploadedUrls) {
        result = result.split(dataUrl).join(secureUrl);
    }
    return result;
};

const getCloudinaryUploadUrl = file => {
    const url = String(file?.path || file?.secure_url || file?.url || '').trim();
    if (!/^https:\/\/res\.cloudinary\.com\/[^/]+\/image\/upload\//i.test(url)) {
        throw new Error('Tải ảnh bài viết lên Cloudinary không thành công hoặc không nhận được URL ảnh bảo mật.');
    }
    return url;
};

const formatPostActivityValue = (field, value) => {
    if (field === 'is_pinned') return value ? 'đã ghim' : 'không ghim';
    if (field === 'image') return String(value || '').trim() ? 'đã có ảnh' : 'chưa có ảnh';
    if (value == null || String(value).trim() === '') return 'trống';
    const text = String(value).replace(INLINE_IMAGE_DATA_URL, '[ảnh đính kèm]');
    return field === 'content' && text.length > 180 ? text.slice(0, 180) + '…' : text;
};

const redactBase64ImagesInActivity = description =>
    String(description || '').replace(INLINE_IMAGE_DATA_URL, '[ảnh đính kèm]');

const isLegacyBase64Image = value => isBase64ImageDataUrl(value);

module.exports = {
    hasInlineBase64Image,
    replaceInlineBase64Images,
    getCloudinaryUploadUrl,
    formatPostActivityValue,
    redactBase64ImagesInActivity,
    isLegacyBase64Image
};
