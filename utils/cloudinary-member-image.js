const crypto = require('crypto');

<<<<<<< HEAD
function slugifyImageNamePart(value, fallback, maxLength) {
    const slug = String(value ?? '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[đĐ]/g, character => character === 'đ' ? 'd' : 'D')
        .toLowerCase()
        .replace(/[^a-z0-9]/g, '')
        .slice(0, maxLength);
    return slug || fallback;
}

function createMemberImagePublicId({ fullName, generation, branch } = {}) {
    const name = slugifyImageNamePart(fullName, 'member', 24);
    const generationId = slugifyImageNamePart(generation, '0', 6);
    const branchId = slugifyImageNamePart(branch, '0', 8);
    const uniqueId = crypto.randomBytes(6).toString('hex');
    return `${name}_g${generationId}_p${branchId}_${uniqueId}`;
=======
function createMemberImageFileName(fullName, generation, branch) {
    const slugify = value => {
        if (!value) return 'unknown';
        const normalized = String(value)
            .normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '')
            .replace(/đ/g, 'd')
            .replace(/Đ/g, 'D');
        return normalized.toLowerCase().replace(/\s+/g, '').replace(/[^a-z0-9]/g, '');
    };

    const suffix = crypto.randomBytes(4)
        .toString('base64')
        .replace(/\+/g, '-')
        .replace(/\//g, '_')
        .slice(0, 5);

    return `${slugify(fullName)}_g${generation}_p${branch}_${suffix}`;
>>>>>>> f370e1330a87c12becffdf8ff60efce8cb7b188f
}

function extractMemberImagePublicId(imageUrl, cloudName) {
    if (!imageUrl || !cloudName) return null;

    let url;
    try {
        url = new URL(imageUrl);
    } catch (error) {
        return null;
    }

    if (url.protocol !== 'https:' || url.hostname !== 'res.cloudinary.com' || url.port) {
        return null;
    }

    const segments = url.pathname.split('/').filter(Boolean);
    if (segments[0] !== cloudName) return null;

    const uploadIndex = segments.findIndex((segment, index) =>
        segment === 'upload' && segments[index - 1] === 'image'
    );
    if (uploadIndex === -1) return null;

    const folderIndex = segments.findIndex((segment, index) =>
        index > uploadIndex && segment === 'family-app' && segments[index + 1] === 'members'
    );
    if (folderIndex === -1 || folderIndex + 2 >= segments.length) return null;

    const publicIdSegments = segments.slice(folderIndex);
    const lastSegment = publicIdSegments[publicIdSegments.length - 1];
    publicIdSegments[publicIdSegments.length - 1] = lastSegment.replace(/\.[^.]+$/, '');
    const publicId = publicIdSegments.join('/');

    return publicId === 'family-app/members' ? null : publicId;
}

<<<<<<< HEAD
module.exports = { createMemberImagePublicId, extractMemberImagePublicId };
=======
module.exports = {
    createMemberImageFileName,
    extractMemberImagePublicId
};
>>>>>>> f370e1330a87c12becffdf8ff60efce8cb7b188f
