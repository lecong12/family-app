const test = require('node:test');
const assert = require('node:assert/strict');
const { mapMemberImageFiles } = require('../public/js/member-image-batch');

const members = [
    { id: 'M100', full_name: 'Lê Công A', branch: '1' },
    { id: 'M200', full_name: 'Nguyễn Thị B', branch: '2' }
];

test('matches images only by exact member ID in the filename', () => {
    const [match, unknown] = mapMemberImageFiles([
        { name: 'M100.jpg', size: 100, type: 'image/jpeg' },
        { name: 'Le-Cong-A.jpg', size: 100, type: 'image/jpeg' }
    ], members);

    assert.equal(match.member.full_name, 'Lê Công A');
    assert.equal(match.status, 'ready');
    assert.equal(unknown.status, 'unmatched');
});

test('marks every duplicate member image instead of choosing one arbitrarily', () => {
    const results = mapMemberImageFiles([
        { name: 'M100.jpg', size: 100, type: 'image/jpeg' },
        { name: 'M100.png', size: 100, type: 'image/png' }
    ], members);

    assert.deepEqual(results.map(result => result.status), ['duplicate', 'duplicate']);
});

test('skips members that already have an image', () => {
    const results = mapMemberImageFiles([
        { name: 'M100.jpg', size: 100, type: 'image/jpeg' },
        { name: 'M200.jpg', size: 100, type: 'image/jpeg' }
    ], [
        { ...members[0], image: 'https://res.cloudinary.com/family/image/upload/family-app/members/M100.jpg' },
        members[1]
    ]);

    assert.deepEqual(results.map(result => result.status), ['already-has-image', 'ready']);
});

test('rejects unsupported, oversized, and unauthorized files', () => {
    const results = mapMemberImageFiles([
        { name: 'M100.gif', size: 100, type: 'image/gif' },
        { name: 'M100.jpg', size: 10 * 1024 * 1024 + 1, type: 'image/jpeg' },
        { name: 'M200.jpg', size: 100, type: 'image/jpeg' }
    ], members, memberId => memberId === 'M100');

    assert.deepEqual(results.map(result => result.status), ['invalid', 'too-large', 'forbidden']);
});
