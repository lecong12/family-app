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

test('lists children and siblings in ascending recorded order', () => {
    const family = [
        { id: 'parent', full_name: 'Lê Công Biên', gender: 'Nam' },
        { id: 'child-3', full_name: 'Lê Thị Thúy', gender: 'Nữ', fid: 'parent', order: 3 },
        { id: 'child-1', full_name: 'Lê Thị Mến', gender: 'Nữ', fid: 'parent', order: 1 },
        { id: 'child-4', full_name: 'Lê Công Bằng', gender: 'Nam', fid: 'parent', order: 4 },
        { id: 'child-2', full_name: 'Lê Công Điện', gender: 'Nam', fid: 'parent', order: 2 }
    ];

    const childrenAnswer = answerGenealogyQuestion('Lê Công Biên có những người con nào?', family);
    assert.ok(childrenAnswer.indexOf('Lê Thị Mến') < childrenAnswer.indexOf('Lê Công Điện'));
    assert.ok(childrenAnswer.indexOf('Lê Công Điện') < childrenAnswer.indexOf('Lê Thị Thúy'));
    assert.ok(childrenAnswer.indexOf('Lê Thị Thúy') < childrenAnswer.indexOf('Lê Công Bằng'));

    const siblingsAnswer = answerGenealogyQuestion('Anh chị em của Lê Công Điện là ai?', family);
    assert.ok(siblingsAnswer.indexOf('Lê Thị Mến') < siblingsAnswer.indexOf('Lê Thị Thúy'));
    assert.ok(siblingsAnswer.indexOf('Lê Thị Thúy') < siblingsAnswer.indexOf('Lê Công Bằng'));
});

test('uses a respectful honorific for the person whose children are being listed', () => {
    const family = [
        { id: 'father', full_name: 'Lê Công Biên', gender: 'Nam' },
        { id: 'daughter', full_name: 'Lê Thị Mến', gender: 'Nữ', fid: 'father', order: 1 },
        { id: 'mother', full_name: 'Nguyễn Thị Hoa', gender: 'Nữ' },
        { id: 'son', full_name: 'Lê Công Điện', gender: 'Nam', mid: 'mother', order: 1 }
    ];

    assert.equal(
        answerGenealogyQuestion('Lê Công Biên có những người con nào?', family),
        'Ông Lê Công Biên có 1 người con là: Lê Thị Mến.'
    );
    assert.equal(
        answerGenealogyQuestion('Nguyễn Thị Hoa có những người con nào?', family),
        'Bà Nguyễn Thị Hoa có 1 người con là: Lê Công Điện.'
    );
});

test('understands "mấy con" and "mấy người con" as child-count questions', () => {
    for (const question of [
        'Lê Công B có mấy con?',
        'Lê Công B có mấy người con?',
        'Lê Công B mấy người con'
    ]) {
        assert.match(answerGenealogyQuestion(question, members), /2 người con là:/);
    }
});

test('reports relationship paths only when recorded links connect the members', () => {
    const answer = answerGenealogyQuestion('Quan hệ giữa Lê Công A và Lê Công D là gì?', members);
    assert.match(answer, /Ông Lê Công A là ông nội của Lê Công D/);
});

test('asks to disambiguate duplicate names before answering a relationship question', () => {
    const family = [
        { id: 'tung', full_name: 'Lê Công Tùng', gender: 'Nam', generation: 1 },
        { id: 'sang-1', full_name: 'Lê Công Sang', gender: 'Nam', generation: 2, fid: 'tung' },
        { id: 'sang-2', full_name: 'Lê Công Sang', gender: 'Nam', generation: 3, fid: 'sang-1' }
    ];

    const answer = answerGenealogyQuestion(
        'Quan hệ giữa Lê Công Sang và Lê Công Tùng là gì?',
        family
    );

    assert.match(answer, /nhiều hồ sơ trùng tên/);
    assert.match(answer, /Lê Công Sang \(đời thứ 2/);
    assert.match(answer, /Lê Công Sang \(đời thứ 3/);
    assert.match(answer, /bổ sung đời hoặc phái/);
    assert.doesNotMatch(answer, /là cha|là con|Theo các liên kết đang lưu/);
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
    assert.match(kyAnswer, /1 người con là:/);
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

test('counts recorded families once per distinct spouse or parent pair', () => {
    const familyRecords = [
        { id: 'm1', full_name: 'Ông A', gender: 'Nam', generation: 1 },
        { id: 'w1', full_name: 'Bà A', gender: 'Nữ', pid: 'm1', generation: 1 },
        { id: 'w2', full_name: 'Bà B', gender: 'Nữ', pid: 'm1', generation: 1 },
        { id: 'w3', full_name: 'Bà C', gender: 'Nữ', pid: 'm1', generation: 1 },
        { id: 'm2', full_name: 'Ông B', gender: 'Nam', generation: 1 },
        { id: 'w4', full_name: 'Bà D', gender: 'Nữ', pid: 'm2', generation: 1 },
        { id: 'child', full_name: 'Con A', gender: 'Nam', fid: 'm1', mid: 'w1', generation: 2 }
    ];

    assert.match(answerGenealogyQuestion('Số gia đình được ghi nhận là bao nhiêu?', familyRecords), /4 gia đình/);
});

test('counts and lists men by their recorded number of wives', () => {
    const familyRecords = [
        { id: 'm1', full_name: 'Ông Một', gender: 'Nam' },
        { id: 'w1', full_name: 'Bà Một', gender: 'Nữ', pid: 'm1' },
        { id: 'm2', full_name: 'Ông Hai', gender: 'Nam' },
        { id: 'w2', full_name: 'Bà Hai', gender: 'Nữ', pid: 'm2' },
        { id: 'w3', full_name: 'Bà Ba', gender: 'Nữ', pid: 'm2' },
        { id: 'm3', full_name: 'Ông Ba', gender: 'Nam' },
        { id: 'w4', full_name: 'Bà Bốn', gender: 'Nữ', pid: 'm3' },
        { id: 'w5', full_name: 'Bà Năm', gender: 'Nữ', pid: 'm3' },
        { id: 'w6', full_name: 'Bà Sáu', gender: 'Nữ', pid: 'm3' }
    ];

    assert.match(answerGenealogyQuestion('Có bao nhiêu người có vợ?', familyRecords), /3 người đàn ông có ít nhất một vợ/);
    assert.match(answerGenealogyQuestion('Số người có 2 vợ là bao nhiêu?', familyRecords), /1 người đàn ông có đúng 2 vợ/);
    assert.match(answerGenealogyQuestion('Những ai có 3 vợ?', familyRecords), /Ông Ba/);
    assert.match(answerGenealogyQuestion('Có bao nhiêu người có từ 2 vợ trở lên?', familyRecords), /2 người đàn ông có từ 2 vợ/);
});

test('understands written generation ordinals and named branches', () => {
    const familyRecords = [
        { id: '1', full_name: 'Người Gốc', generation: 1, branch: 'Gốc' },
        { id: '2', full_name: 'Người Nhất', generation: 2, branch: 'Phái Nhất' },
        { id: '3', full_name: 'Người Nhì', generation: 2, branch: '2' }
    ];

    assert.match(answerGenealogyQuestion('Tìm thành viên đời thứ hai', familyRecords), /2 thành viên/);
    assert.match(answerGenealogyQuestion('Có bao nhiêu người thuộc phái nhất?', familyRecords), /1 thành viên/);
    assert.match(answerGenealogyQuestion('Có bao nhiêu người thuộc phái gốc?', familyRecords), /1 thành viên/);
});

test('summarizes branch and generation counts and highest recorded generation', () => {
    assert.match(answerGenealogyQuestion('Thống kê số thành viên theo từng phái', members), /phái Nhất: 4 người; phái Nhì: 1 người/);
    assert.match(answerGenealogyQuestion('Thống kê theo từng đời', members), /đời 1: 1 người; đời 2: 2 người; đời 3: 2 người/);
    const highestGenerationAnswer = answerGenealogyQuestion('Đời cao nhất trong gia phả là đời nào?', members);
    assert.match(highestGenerationAnswer, /đời thứ 1/);
    assert.match(highestGenerationAnswer, /ông Lê Công A/);
    assert.doesNotMatch(highestGenerationAnswer, /Lê Công D|Lê Công E/);
});

test('lists all people at highest recorded generation with their honorifics', () => {
    const founders = [
        { id: 'm', full_name: 'Lê Công Mao', gender: 'Nam', generation: 1 },
        { id: 'w', full_name: 'Tịnh Bà', gender: 'Nữ', generation: 1 },
        { id: 'child', full_name: 'Lê Công Con', gender: 'Nam', generation: 2 }
    ];
    assert.equal(
        answerGenealogyQuestion('Đời cao nhất được ghi nhận là đời nào?', founders),
        'Đời cao nhất được ghi nhận trong gia phả là đời thứ 1, gồm ông Lê Công Mao, bà Tịnh Bà.'
    );
    assert.equal(
        answerGenealogyQuestion('Đời cao nhất trong gia phả là đời nào?', [
            { id: 'm', full_name: 'Lê Công Mao', gender: 'Nam', generation: 13 },
            { id: 'w', full_name: 'Tịnh Bà', gender: 'Nữ', generation: 13 },
            { id: 'ancestor', full_name: 'Lê Công Tùng', gender: 'Nam', generation: 1 }
        ]),
        'Đời cao nhất được ghi nhận trong gia phả là đời thứ 1, gồm ông Lê Công Tùng.'
    );
});

test('describes direct family relationships in plain language', () => {
    assert.match(answerGenealogyQuestion('Quan hệ giữa Lê Công B và Lê Công D là gì?', members), /Ông Lê Công B là cha của Lê Công D/);
    assert.match(answerGenealogyQuestion('Quan hệ giữa Lê Công D và Lê Công E là gì?', members), /anh\/chị\/em/);
});

test('answers generation questions using a short name and ignores question words that match other members', () => {
    const records = [
        { id: '1', full_name: 'Lê Công Biên', gender: 'Nam', generation: 8 },
        { id: '2', full_name: 'Nguyễn Thị May', gender: 'Nữ', generation: 13 }
    ];

    assert.equal(
        answerGenealogyQuestion('Ông Biên đời thứ mấy?', records),
        'Ông Lê Công Biên thuộc đời thứ 8.'
    );
    assert.equal(
        answerGenealogyQuestion('Ông Lê Công Biên thuộc đời thứ mấy?', records),
        'Ông Lê Công Biên thuộc đời thứ 8.'
    );
});

test('uses Vietnamese kinship terms for grandparents, great-grandparents, and paternal uncles', () => {
    const family = [
        { id: 'tung', full_name: 'Lê Công Tùng', gender: 'Nam' },
        { id: 'bien', full_name: 'Lê Công Biên', gender: 'Nam', fid: 'tung' },
        { id: 'mother', full_name: 'Nguyễn Thị Hoa', gender: 'Nữ' },
        { id: 'ky', full_name: 'Lê Công Kỷ', gender: 'Nam', fid: 'bien', mid: 'mother', order: 2 },
        { id: 'bang', full_name: 'Lê Công Bằng', gender: 'Nam', fid: 'bien', mid: 'mother', order: 1 },
        { id: 'wife', full_name: 'Trần Thị Lan', gender: 'Nữ' },
        { id: 'sang', full_name: 'Lê Công Sang', gender: 'Nam', fid: 'ky', mid: 'wife' }
    ];

    assert.equal(
        answerGenealogyQuestion('Quan hệ giữa Lê Công Biên và Lê Công Sang là gì?', family),
        'Ông Lê Công Biên là ông nội của Lê Công Sang.'
    );
    assert.equal(
        answerGenealogyQuestion('Quan hệ giữa Lê Công Tùng và Lê Công Sang là gì?', family),
        'Ông Lê Công Tùng là cụ nội của Lê Công Sang.'
    );
    assert.equal(
        answerGenealogyQuestion('Quan hệ giữa Lê Công Bằng và Lê Công Sang là gì?', family),
        'Ông Lê Công Bằng là bác ruột của Lê Công Sang.'
    );
});

test('distinguishes maternal grandparent, aunt, and nephew/niece relationships', () => {
    const family = [
        { id: 'grandma', full_name: 'Nguyễn Thị Hạnh', gender: 'Nữ' },
        { id: 'grandpa', full_name: 'Trần Văn An', gender: 'Nam' },
        { id: 'mother', full_name: 'Nguyễn Thị Hoa', gender: 'Nữ', fid: 'grandpa', mid: 'grandma', order: 2 },
        { id: 'uncle', full_name: 'Nguyễn Văn Bình', gender: 'Nam', fid: 'grandpa', mid: 'grandma', order: 1 },
        { id: 'father', full_name: 'Lê Văn Nam', gender: 'Nam' },
        { id: 'child', full_name: 'Lê Công Sang', gender: 'Nam', fid: 'father', mid: 'mother' }
    ];

    assert.equal(
        answerGenealogyQuestion('Quan hệ giữa Nguyễn Thị Hạnh và Lê Công Sang là gì?', family),
        'Bà Nguyễn Thị Hạnh là bà ngoại của Lê Công Sang.'
    );
    assert.equal(
        answerGenealogyQuestion('Quan hệ giữa Nguyễn Văn Bình và Lê Công Sang là gì?', family),
        'Ông Nguyễn Văn Bình là cậu ruột của Lê Công Sang.'
    );
    assert.equal(
        answerGenealogyQuestion('Quan hệ giữa Lê Công Sang và Nguyễn Văn Bình là gì?', family),
        'Ông Lê Công Sang là cháu ruột của ông Nguyễn Văn Bình.'
    );
});

test('uses recorded sibling order to distinguish a paternal uncle from an older brother of the father', () => {
    const family = [
        { id: 'grandfather', full_name: 'Ông A', gender: 'Nam' },
        { id: 'father', full_name: 'Ông B', gender: 'Nam', fid: 'grandfather', order: 2 },
        { id: 'uncle', full_name: 'Ông C', gender: 'Nam', fid: 'grandfather', order: 3 },
        { id: 'greatUncle', full_name: 'Ông D', gender: 'Nam', fid: 'grandfather', order: 1 },
        { id: 'child', full_name: 'Ông E', gender: 'Nam', fid: 'father' }
    ];

    assert.match(answerGenealogyQuestion('Quan hệ giữa Ông C và Ông E là gì?', family), /chú ruột/);
    assert.match(answerGenealogyQuestion('Quan hệ giữa Ông D và Ông E là gì?', family), /bác ruột/);
});

test('describes children of paternal brothers as cousins instead of a long link path', () => {
    const family = [
        { id: 'grandfather', full_name: 'Lê Công Biên', gender: 'Nam' },
        { id: 'olderSon', full_name: 'Lê Công Bằng', gender: 'Nam', fid: 'grandfather', order: 1 },
        { id: 'youngerSon', full_name: 'Lê Công Kỷ', gender: 'Nam', fid: 'grandfather', order: 2 },
        { id: 'sang', full_name: 'Lê Công Sang', gender: 'Nam', fid: 'youngerSon' },
        { id: 'haLan', full_name: 'Lê Thị Hà Lan', gender: 'Nữ', fid: 'olderSon' }
    ];

    const answer = answerGenealogyQuestion('Lê Công Sang và Lê Thị Hà Lan có quan hệ gì?', family);
    assert.equal(
        answer,
        'Lê Công Sang và Lê Thị Hà Lan là chị em họ, con chú con bác.'
    );
    assert.doesNotMatch(answer, /Đường liên kết|Theo các liên kết/);
});
