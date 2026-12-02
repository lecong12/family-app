function describeMemberImageChange(previousImage, nextImage) {
    const hadImage = String(previousImage ?? '').trim() !== '';
    const hasImage = String(nextImage ?? '').trim() !== '';

    if (!hadImage && hasImage) return 'thêm ảnh đại diện';
    if (hadImage && !hasImage) return 'xóa ảnh đại diện';
    return 'thay ảnh đại diện';
}

function shortenMemberImageUrlsInDescription(description) {
    const text = String(description || '');
    if (!/ảnh đại diện/i.test(text)) return text;

    return text.replace(/https?:\/\/res\.cloudinary\.com\/[^\s<>"']+/gi, 'ảnh mới');
}

module.exports = {
    describeMemberImageChange,
    shortenMemberImageUrlsInDescription
};
