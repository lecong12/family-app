const isBase64ImageDataUrl = value => /^data:image\/[a-zA-Z0-9.+-]+;base64,/i.test(String(value || '').trim());

const normalizeImagePath = imagePath => {
    let safePath = String(imagePath || '').trim().replace(/\\/g, '/');
    if (!safePath || isBase64ImageDataUrl(safePath)) return '';

    safePath = safePath.replace(/^\/+((?:https?:\/\/))/i, '$1');
    if (!/^https?:\/\//i.test(safePath)) {
        if (safePath.includes('public/')) {
            safePath = safePath.split('public/').pop();
        } else if (safePath.includes('uploads/')) {
            safePath = 'uploads/' + safePath.split('uploads/').pop();
        }
        if (!safePath.startsWith('/')) safePath = '/' + safePath;
    }

    return safePath;
};

module.exports = { normalizeImagePath, isBase64ImageDataUrl };
