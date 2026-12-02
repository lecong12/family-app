const test = require('node:test');
const assert = require('node:assert/strict');
const {
    createMemberImagePublicId,
    extractMemberImagePublicId
} = require('../utils/cloudinary-member-image');

test('creates a bounded public ID with normalized member details and a unique suffix', () => {
    const firstId = createMemberImagePublicId({
        fullName: 'Lê Công Bình',
        generation: 9,
        branch: 4
    });
    const secondId = createMemberImagePublicId({
        fullName: 'Lê Công Bình',
        generation: 9,
        branch: 4
    });

    assert.match(firstId, /^lecongbinh_g9_p4_[a-f0-9]{12}$/);
    assert.equal(firstId.length, 29);
    assert.notEqual(firstId, secondId);
});

test('extracts a member image public ID with a version and transformation', () => {
    const url = 'https://res.cloudinary.com/family/image/upload/c_fill,w_400/v123456/family-app/members/abc_g2_p1.jpg';
    assert.equal(
        extractMemberImagePublicId(url, 'family'),
        'family-app/members/abc_g2_p1'
    );
});

test('extracts a member image public ID without a version segment', () => {
    const url = 'https://res.cloudinary.com/family/image/upload/family-app/members/abc.png';
    assert.equal(extractMemberImagePublicId(url, 'family'), 'family-app/members/abc');
});

test('does not extract IDs outside the configured cloud or member folder', () => {
    assert.equal(
        extractMemberImagePublicId('https://res.cloudinary.com/other/image/upload/family-app/members/a.jpg', 'family'),
        null
    );
    assert.equal(
        extractMemberImagePublicId('https://res.cloudinary.com/family/image/upload/family-app/posts/a.jpg', 'family'),
        null
    );
    assert.equal(extractMemberImagePublicId('https://example.com/family-app/members/a.jpg', 'family'), null);
});
