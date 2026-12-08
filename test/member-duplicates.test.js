const test = require('node:test');
const assert = require('node:assert/strict');
const {
    normalizeDuplicateName,
    compareMemberPair,
    findDuplicateMemberCandidates
} = require('../utils/member-duplicates');

test('normalizes Vietnamese names consistently', () => {
    assert.equal(normalizeDuplicateName('  LÊ   CÔNG  '), 'le cong');
    assert.equal(normalizeDuplicateName('Đặng Thị Ánh'), 'dang thi anh');
});

test('ranks matching name, birth year, gender and parent IDs as high suspicion', () => {
    const pair = compareMemberPair(
        { id: '1', full_name: 'Lê Công An', birth_date: '1980', gender: 'Nam', fid: '10', mid: '11' },
        { id: '2', full_name: 'Le Cong An', birth_date: '1980-05-02', gender: 'Nam', fid: '10', mid: '11' }
    );
    assert.equal(pair.level, 'high');
    assert.equal(pair.score, 100);
});

test('reduces suspicion when birth year and gender conflict', () => {
    const pair = compareMemberPair(
        { id: '1', full_name: 'Nguyễn Văn A', birth_date: '1970', gender: 'Nam' },
        { id: '2', full_name: 'Nguyen Van A', birth_date: '1990', gender: 'Nữ' }
    );
    assert.equal(pair.level, 'low');
    assert.ok(pair.score < 60);
});

test('does not compare different normalized names and returns each pair once', () => {
    assert.equal(compareMemberPair(
        { full_name: 'Lê Văn A' }, { full_name: 'Lê Văn B' }
    ), null);
    const candidates = findDuplicateMemberCandidates([
        { id: '1', full_name: 'Trần Văn B' },
        { id: '2', full_name: 'Tran Van B' },
        { id: '3', full_name: 'Trần Văn C' }
    ]);
    assert.equal(candidates.length, 1);
    assert.deepEqual(candidates[0].members.map(member => member.id), ['1', '2']);
});
