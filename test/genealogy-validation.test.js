const test = require('node:test');
const assert = require('node:assert/strict');
const { validateGenealogy } = require('../utils/genealogy-validation');

test('accepts a consistent family without changing its source records', () => {
    const members = [
        { id: 'father', full_name: 'Người cha', gender: 'Nam', generation: 1, pid: 'mother' },
        { id: 'mother', full_name: 'Người mẹ', gender: 'Nữ', generation: 1, pid: 'father' },
        { id: 'child', full_name: 'Người con', fid: 'father', mid: 'mother', generation: 2 }
    ];
    const snapshot = structuredClone(members);

    const result = validateGenealogy(members);

    assert.deepEqual(result.summary, {
        memberCount: 3,
        issueCount: 0,
        errorCount: 0,
        warningCount: 0
    });
    assert.deepEqual(members, snapshot);
});

test('reports duplicate and missing member identifiers without dropping records from counts', () => {
    const result = validateGenealogy([
        { id: 'same', full_name: 'Người thứ nhất' },
        { id: 'same', full_name: 'Người trùng' },
        { full_name: 'Thiếu mã' }
    ]);

    assert.equal(result.summary.memberCount, 3);
    assert.deepEqual(result.issues.map(issue => issue.code), ['duplicate-id', 'missing-id']);
    assert.equal(result.summary.errorCount, 2);
});

test('reports missing links, self-relations, and invalid generations', () => {
    const result = validateGenealogy([{
        id: 'member',
        full_name: 'Thành viên',
        fid: 'unknown-father',
        mid: 'member',
        pid: 'unknown-spouse',
        generation: 0
    }]);

    assert.deepEqual(
        result.issues.map(issue => issue.code),
        ['missing-parent', 'self-parent', 'missing-spouse', 'invalid-generation']
    );
    assert.equal(result.summary.errorCount, 1);
    assert.equal(result.summary.warningCount, 3);
});

test('reports parent cycles and inconsistent generation ordering', () => {
    const result = validateGenealogy([
        { id: 'first', full_name: 'Người thứ nhất', fid: 'second', generation: 2 },
        { id: 'second', full_name: 'Người thứ hai', mid: 'first', generation: 1 },
        { id: 'child', full_name: 'Người con', fid: 'first', generation: 2 }
    ]);

    assert.equal(result.issues.filter(issue => issue.code === 'parent-cycle').length, 1);
    assert.equal(result.issues.filter(issue => issue.code === 'generation-order').length, 2);
    assert.ok(result.issues.find(issue => issue.code === 'parent-cycle').cycle.length >= 3);
});

test('explains which parent generation is inconsistent and the expected child generation', () => {
    const result = validateGenealogy([
        { id: 'mother', full_name: 'Người mẹ', generation: 5 },
        { id: 'child', full_name: 'Người con', mid: 'mother', generation: 5 }
    ]);

    assert.equal(
        result.issues.find(issue => issue.code === 'generation-order').message,
        'Mẹ "Người mẹ" ở đời 5; thành viên này cũng ở đời 5. '
        + 'Đời của con phải lớn hơn đời cha/mẹ (ít nhất đời 6). Hãy kiểm tra lại số đời hoặc quan hệ mẹ-con.'
    );
});

test('reports mismatched spouse generations with a common actionable message', () => {
    const result = validateGenealogy([
        { id: '19', full_name: 'Người thứ 19', generation: 4, pid: '5030' },
        { id: '5030', full_name: 'Người thứ 5030', generation: 5 }
    ]);

    const issue = result.issues.find(item => item.code === 'spouse-generation-mismatch');
    assert.ok(issue);
    assert.equal(
        issue.message,
        'Vợ/chồng 19 và 5030 đang bị lệch số đời, một người đời thứ 4, một người đời thứ 5. '
        + 'Hãy kiểm tra và sửa lại chính xác.'
    );
});

test('detects mismatched spouse generations through reverse pid references once', () => {
    const result = validateGenealogy([
        { id: 'a', full_name: 'Người A', generation: 2 },
        { id: 'b', full_name: 'Người B', generation: 3, pid: 'a' }
    ]);

    assert.equal(
        result.issues.filter(item => item.code === 'spouse-generation-mismatch').length,
        1
    );
});

test('accepts one-way spouse references and reports a shared father/mother identifier', () => {
    const result = validateGenealogy([
        { id: 'parent', full_name: 'Cha mẹ', pid: 'spouse', generation: 1 },
        { id: 'spouse', full_name: 'Vợ hoặc chồng', pid: 'other', generation: 1 },
        { id: 'child', full_name: 'Người con', fid: 'parent', mid: 'parent', generation: 2 },
        { id: 'other', full_name: 'Người khác' }
    ]);

    assert.equal(result.issues.some(issue => issue.code === 'one-sided-spouse'), false);
    assert.equal(result.issues.filter(issue => issue.code === 'same-father-mother').length, 1);
});

test('handles long ancestry chains without recursion overflow', () => {
    const members = Array.from({ length: 2500 }, (_, index) => ({
        id: `member-${index}`,
        full_name: `Thành viên ${index}`,
        ...(index > 0 ? { fid: `member-${index - 1}` } : {})
    }));

    const result = validateGenealogy(members);

    assert.equal(result.summary.memberCount, 2500);
    assert.equal(result.summary.issueCount, 0);
});

test('does not interpret boolean generation values as generation one', () => {
    const result = validateGenealogy([{ id: 'member', full_name: 'Thành viên', generation: true }]);

    assert.deepEqual(result.issues.map(issue => issue.code), ['invalid-generation']);
});

test('reports invalid calendar dates, death before birth, and conflicting living status', () => {
    const result = validateGenealogy([
        {
            id: 'invalid',
            full_name: 'Ngày không hợp lệ',
            birth_date: '31/02/1980',
        },
        {
            id: 'contradictory',
            full_name: 'Ngày mất trước ngày sinh',
            birth_date: '29/02/1980',
            death_date: '1/1/1970',
            is_live: true
        },
        { id: 'invalid-lunar', full_name: 'Ngày âm lịch không hợp lệ', death_date: '31/2/1980' },
        { id: 'leap', full_name: 'Ngày nhuận', birth_date: '29/02/2000', death_date: '2000' },
        { id: 'legacy', full_name: 'Ngày ghi tự do', birth_date: 'khoảng năm 1900' }
    ]);

    assert.deepEqual(
        result.issues.map(issue => issue.code),
        ['invalid-date', 'death-before-birth', 'death-status-conflict', 'invalid-date']
    );
    assert.equal(result.summary.warningCount, 4);
});

test('extended checks flag missing dates, missing gender and isolated members', () => {
    const result = validateGenealogy([
        { id: 'unknown', full_name: 'Thiếu dữ liệu', gender: '', is_live: false },
        { id: 'future', full_name: 'Ngày tương lai', gender: 'Nam', birth_date: '01/01/9999', is_live: true }
    ], { extended: true });
    const codes = result.issues.map(issue => issue.code);
    assert.ok(codes.includes('missing-birth-year'));
    assert.ok(codes.includes('missing-death-year'));
    assert.ok(codes.includes('missing-gender'));
    assert.ok(codes.includes('isolated-member'));
    assert.ok(codes.includes('future-birth-date'));
});

test('extended checks flag implausible parent age and parent death before child birth', () => {
    const result = validateGenealogy([
        { id: 'father', full_name: 'Cha', gender: 'Nam', birth_date: '01/01/1980', death_date: '01/01/1988', death_calendar: 'solar', is_live: false },
        { id: 'child', full_name: 'Con', gender: 'Nam', birth_date: '01/01/1990', fid: 'father', is_live: true }
    ], { extended: true });
    const childIssues = result.issues.filter(issue => issue.memberId === 'child').map(issue => issue.code);
    assert.ok(childIssues.includes('implausible-parent-age'));
    assert.ok(childIssues.includes('parent-died-before-birth'));
});

test('extended checks flag duplicate birth order and order-date conflict among siblings', () => {
    const result = validateGenealogy([
        { id: 'father', full_name: 'Cha', gender: 'Nam' },
        { id: 'older', full_name: 'Con lớn', gender: 'Nam', fid: 'father', order: 1, birth_date: '01/01/1990' },
        { id: 'same-order', full_name: 'Con cùng thứ tự', gender: 'Nam', fid: 'father', order: 1, birth_date: '01/01/1995' },
        { id: 'younger', full_name: 'Con nhỏ', gender: 'Nam', fid: 'father', order: 2, birth_date: '01/01/1985' }
    ], { extended: true });
    const codes = result.issues.map(issue => issue.code);
    assert.ok(codes.includes('duplicate-birth-order'));
    assert.ok(codes.includes('birth-order-date-conflict'));
});
