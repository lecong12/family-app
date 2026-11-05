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

module.exports = { extractMemberImagePublicId };
