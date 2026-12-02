const test = require('node:test');
const assert = require('node:assert/strict');
const {
    describeMemberImageChange,
    shortenMemberImageUrlsInDescription
} = require('../utils/member-activity');

test('describes adding, replacing, and removing a member image without exposing its URL', () => {
    const oldImage = 'https://res.cloudinary.com/family/image/upload/old.jpg';
    const newImage = 'https://res.cloudinary.com/family/image/upload/new.jpg';

    assert.equal(describeMemberImageChange('', newImage), 'thêm ảnh đại diện');
    assert.equal(describeMemberImageChange(oldImage, newImage), 'thay ảnh đại diện');
    assert.equal(describeMemberImageChange(oldImage, ''), 'xóa ảnh đại diện');
});

test('shortens Cloudinary URLs in existing profile-image activity descriptions only', () => {
    const description = 'chỉnh sửa thành viên Bùi Thị Việt: đổi ảnh đại diện từ chưa có ảnh thành https://res.cloudinary.com/family/image/upload/member.jpg';

    assert.equal(
        shortenMemberImageUrlsInDescription(description),
        'chỉnh sửa thành viên Bùi Thị Việt: đổi ảnh đại diện từ chưa có ảnh thành ảnh mới'
    );
    assert.equal(
        shortenMemberImageUrlsInDescription('đăng bài: https://res.cloudinary.com/family/image/upload/post.jpg'),
        'đăng bài: https://res.cloudinary.com/family/image/upload/post.jpg'
    );
});
