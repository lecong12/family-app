const test = require('node:test');
const assert = require('node:assert/strict');
const { answerGenealogyQuestion } = require('../utils/genealogy-assistant');

const members = [
    { id: '1', full_name: 'Lê Công A', gender: 'Nam', generation: 1, branch: '1', birth_date: '1900', is_live: false, death_date: '1970' },
    { id: '2', full_name: 'Lê Công B', gender: 'Nam', generation: 2, branch: '1', fid: '1', birth_date: '1950', is_live: true, job: 'Giáo viên' },
    { id: '3', full_name: 'Nguyễn Thị C', gender: 'Nữ', generation: 2, branch: '1', pid: '2', is_live: true },
    { id: '4', full_name: 'Lê Công D', gender: 'Nam', generation: 3, branch: '1', fid: '2', mid: '3', is_live: true },
    { id: '5', full_name: 'Lê Công E', gender: 'Nữ', generation: 3, branch: '2', fid: '2', mid: '3', birth_date: '2000', is_live: true }
];

test('answers member and generation totals from the provided genealogy records', () => {
    assert.match(answerGenealogyQuestion('Gia phả có bao nhiêu thành viên?', members), /5 thành viên và 3 đời/);
});

test('lists members by generation and gender', () => {
    const answer = answerGenealogyQuestion('Tìm những người nam đời thứ 3', members);
    assert.match(answer, /1 thành viên/);
    assert.match(answer, /Lê Công D/);
    assert.doesNotMatch(answer, /Lê Công E/);
});

test('counts direct children using either parent relationship', () => {
    const answer = answerGenealogyQuestion('Lê Công B có bao nhiêu người con?', members);
    assert.match(answer, /2 người con/);
    assert.match(answer, /Lê Công D, Lê Công E/);
});

test('understands "mấy con" and "mấy người con" as child-count questions', () => {
    for (const question of [
        'Lê Công B có mấy con?',
        'Lê Công B có mấy người con?',
        'Lê Công B mấy người con'
    ]) {
        assert.match(answerGenealogyQuestion(question, members), /2 người con được ghi nhận/);
    }
});

test('reports relationship paths only when recorded links connect the members', () => {
    const answer = answerGenealogyQuestion('Quan hệ giữa Lê Công A và Lê Công D là gì?', members);
    assert.match(answer, /cha\/mẹ → con/);
});

test('does not claim two unlinked members are unrelated', () => {
    const isolatedMembers = [
        members[0],
        { id: '9', full_name: 'Trần Văn X', gender: 'Nam', generation: 1 }
    ];
    const answer = answerGenealogyQuestion('Quan hệ giữa Lê Công A và Trần Văn X là gì?', isolatedMembers);
    assert.match(answer, /không khẳng định họ không có quan hệ/);
});

test('returns a clear limitation for unsupported questions', () => {
    assert.match(answerGenealogyQuestion('Bạn nghĩ gì về thời tiết?', members), /chưa hiểu câu hỏi/);
});

test('answers parent and spouse lookups', () => {
    assert.match(answerGenealogyQuestion('Cha mẹ của Lê Công D là ai?', members), /Ông Lê Công D .*là con của ông Lê Công B và bà Nguyễn Thị C/);
    assert.match(answerGenealogyQuestion('Vợ của Lê Công B là ai?', members), /Nguyễn Thị C/);
});

test('distinguishes asking who a person is the child of from asking about their children', () => {
    const family = [
        { id: '10', full_name: 'Lê Công Biên', gender: 'Nam', generation: 1 },
        { id: '11', full_name: 'Lê Thị Trai', gender: 'Nữ', generation: 1 },
        { id: '12', full_name: 'Lê Công Kỷ', gender: 'Nam', generation: 2, fid: '10', mid: '11' },
        { id: '13', full_name: 'Lê Nguyễn Phúc Nguyên', generation: 3, fid: '12' },
        { id: '14', full_name: 'Lê Công Sang', generation: 3, fid: '12' }
    ];
    const answer = answerGenealogyQuestion('lê công kỷ là con ai', family);
    assert.match(answer, /Ông Lê Công Kỷ .*là con của ông Lê Công Biên và bà Lê Thị Trai/);
    assert.doesNotMatch(answer, /Lê Nguyễn Phúc Nguyên|Lê Công Sang/);
});

test('asks for a corrected name instead of returning an unrelated generic answer', () => {
    const answer = answerGenealogyQuestion('lê công kỷ là con ai', members);
    assert.match(answer, /chưa tìm thấy tên thành viên.*kiểm tra cách viết họ tên/i);
});

test('prefers the full member name over shorter names contained within it', () => {
    const family = [
        { id: '10', full_name: 'Lê Công Biên', generation: 1 },
        { id: '11', full_name: 'Lê Thị Trai', generation: 1 },
        { id: '12', full_name: 'Lê Công Kỷ', generation: 2, fid: '10', mid: '11' },
        { id: '15', full_name: 'Công Kỷ', generation: 2 },
        { id: '16', full_name: 'Kỷ', generation: 1 }
    ];
    const answer = answerGenealogyQuestion('Lê Công Kỷ là con ai?', family);
    assert.match(answer, /Lê Công Kỷ .*là con của Lê Công Biên và Lê Thị Trai/);
    assert.doesNotMatch(answer, /nhiều tên thành viên/);
});

test('answers all duplicate-name records in generation then branch order', () => {
    const family = [
        { id: '20', full_name: 'Lê Công Kỷ', gender: 'Nam', generation: 3, branch: '2', fid: '22', mid: '23' },
        { id: '21', full_name: 'Lê Công Kỷ', gender: 'Nam', generation: 2, branch: '2', fid: '24', mid: '25' },
        { id: '22', full_name: 'Lê Công Ba', gender: 'Nam', generation: 2, branch: '2' },
        { id: '23', full_name: 'Lê Thị Ba', gender: 'Nữ', generation: 2, branch: '2' },
        { id: '24', full_name: 'Lê Công Hai', gender: 'Nam', generation: 1, branch: '2' },
        { id: '25', full_name: 'Lê Thị Hai', gender: 'Nữ', generation: 1, branch: '2' },
        { id: '26', full_name: 'Lê Công Kỷ', gender: 'Nam', generation: 2, branch: '1', fid: '27', mid: '28' },
        { id: '27', full_name: 'Lê Công Nhất', gender: 'Nam', generation: 1, branch: '1' },
        { id: '28', full_name: 'Lê Thị Nhất', gender: 'Nữ', generation: 1, branch: '1' }
    ];

    const answer = answerGenealogyQuestion('Lê Công Kỷ là con ai?', family);
    assert.ok(answer.indexOf('đời thứ 2, phái Nhất') < answer.indexOf('đời thứ 2, phái Nhì'));
    assert.ok(answer.indexOf('đời thứ 2, phái Nhì') < answer.indexOf('đời thứ 3, phái Nhì'));
    assert.equal(answer.split('\n').length, 3);
    assert.ok(answer.split('\n').every(line => line.startsWith('• ')));
    assert.doesNotMatch(answer, /theo gia phả/i);
    assert.match(answer, /Lê Công Nhất và bà Lê Thị Nhất/);
    assert.match(answer, /ông Lê Công Hai và bà Lê Thị Hai/);
    assert.match(answer, /ông Lê Công Ba và bà Lê Thị Ba/);
});

test('preserves Vietnamese tone marks when distinguishing similar names', () => {
    const family = [
        { id: '30', full_name: 'Lê Công Kỷ', gender: 'Nam', generation: 2, branch: '1', fid: '32', mid: '33' },
        { id: '31', full_name: 'Lê Công Ký', gender: 'Nam', generation: 2, branch: '2', fid: '34', mid: '35' },
        { id: '32', full_name: 'Lê Công Biên', gender: 'Nam' },
        { id: '33', full_name: 'Lê Thị Trai', gender: 'Nữ' },
        { id: '34', full_name: 'Lê Công Vĩnh', gender: 'Nam' },
        { id: '35', full_name: 'Nguyễn Thị Hoạt', gender: 'Nữ' },
        { id: '36', full_name: 'Lê Công Con Kỷ', gender: 'Nam', generation: 3, fid: '30' },
        { id: '37', full_name: 'Lê Công Con Ký', gender: 'Nam', generation: 3, fid: '31' }
    ];

    const kyAnswer = answerGenealogyQuestion('Lê Công Kỷ có mấy con?', family);
    assert.match(kyAnswer, /1 người con được ghi nhận/);
    assert.match(kyAnswer, /Lê Công Con Kỷ/);
    assert.doesNotMatch(kyAnswer, /Lê Công Con Ký/);

    const kyParentAnswer = answerGenealogyQuestion('Lê Công Kỷ là con ai?', family);
    assert.match(kyParentAnswer, /Lê Công Biên và bà Lê Thị Trai/);
    assert.doesNotMatch(kyParentAnswer, /Lê Công Vĩnh|Nguyễn Thị Hoạt/);

    const kýAnswer = answerGenealogyQuestion('Lê Công Ký là con ai?', family);
    assert.match(kýAnswer, /Lê Công Vĩnh và bà Nguyễn Thị Hoạt/);
    assert.doesNotMatch(kýAnswer, /Lê Công Biên|Lê Thị Trai/);

    const unaccentedAnswer = answerGenealogyQuestion('Le Cong Ky la con ai?', family);
    assert.match(unaccentedAnswer, /Lê Công Biên và bà Lê Thị Trai/);
    assert.match(unaccentedAnswer, /Lê Công Vĩnh và bà Nguyễn Thị Hoạt/);
});

test('lists children, siblings, ancestors, and descendants', () => {
    assert.match(answerGenealogyQuestion('Lê Công B có những người con nào?', members), /Lê Công D, Lê Công E/);
    assert.match(answerGenealogyQuestion('Anh chị em của Lê Công D là ai?', members), /Lê Công E/);
    const ancestorsAnswer = answerGenealogyQuestion('Tổ tiên của Lê Công D là ai?', members);
    assert.match(ancestorsAnswer, /Lê Công A/);
    assert.match(ancestorsAnswer, /Nguyễn Thị C/);
    assert.match(answerGenealogyQuestion('Hậu duệ của Lê Công B gồm những ai?', members), /Lê Công D, Lê Công E/);
});

test('filters by living status and birth year', () => {
    assert.match(answerGenealogyQuestion('Ai đã mất?', members), /Lê Công A/);
    assert.match(answerGenealogyQuestion('Những ai sinh năm 2000?', members), /Lê Công E/);
});

test('answers specific birth date and occupation questions', () => {
    assert.match(answerGenealogyQuestion('Lê Công B sinh năm nào?', members), /1950/);
    assert.match(answerGenealogyQuestion('Lê Công B làm nghề gì?', members), /Giáo viên/);
});

test('finds records with missing parent links', () => {
    assert.match(answerGenealogyQuestion('Ai chưa có thông tin cha mẹ?', members), /Lê Công A/);
});

test('counts distinct recorded generations and accepts Vietnamese branch ordinals', () => {
    assert.match(answerGenealogyQuestion('Gia phả có bao nhiêu đời?', members), /3 đời/);
    assert.match(answerGenealogyQuestion('Liệt kê thành viên chi thứ hai', members), /Lê Công E/);
});

test('does not classify unknown life status as living or deceased', () => {
    const records = [
        { id: '1', full_name: 'Lê Công A', generation: 1 },
        { id: '2', full_name: 'Lê Công B', generation: 1, is_live: false }
    ];
    assert.match(answerGenealogyQuestion('Có bao nhiêu người còn sống?', records), /0 thành viên/);
    assert.match(answerGenealogyQuestion('Có bao nhiêu người đã mất?', records), /1 thành viên/);
});
