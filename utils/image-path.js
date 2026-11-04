const normalizeImagePath = imagePath => {
    let safePath = String(imagePath || '').trim().replace(/\\/g, '/');
    if (!safePath) return '';

    safePath = safePath.replace(/^\/+(https?:\/\/)/i, '$1');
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

module.exports = { normalizeImagePath };
