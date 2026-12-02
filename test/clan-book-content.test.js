const test = require('node:test');
const assert = require('node:assert/strict');
const {
    emptyClanBookContent,
    normalizeClanBookContent
} = require('../utils/clan-book-content');

test('normalizes the supported text fields without changing their content', () => {
    const content = normalizeClanBookContent({
        preface: '  Lời nói đầu  ',
        history: 'Lịch sử',
        ngoai_pha: 'Ngoại phả',
        phu_khao: 'Phụ khảo',
        family_name: 'Họ Lê Công',
        origin_place: 'Quảng Trị',
        ancestral_hall: '',
        ancestor_anniversary: '',
        chief_name: '',
        compilers: 'Ban biên soạn',
        compiled_year: '2026',
        ignored: 'Không lưu trường ngoài danh sách'
    });

    assert.equal(content.preface, 'Lời nói đầu');
    assert.equal(content.history, 'Lịch sử');
    assert.equal(content.ngoai_pha, 'Ngoại phả');
    assert.equal(content.family_name, 'Họ Lê Công');
    assert.equal(content.origin_place, 'Quảng Trị');
    assert.equal(content.compilers, 'Ban biên soạn');
    assert.equal(content.compiled_year, '2026');
    assert.equal(Object.hasOwn(content, 'ignored'), false);
});

test('fills omitted fields with empty strings for singleton content updates', () => {
    const content = normalizeClanBookContent({ preface: 'Lời nói đầu' });

    assert.equal(content.preface, 'Lời nói đầu');
    assert.equal(content.history, '');
    assert.deepEqual(emptyClanBookContent(), Object.fromEntries(
        Object.keys(content).map(field => [field, ''])
    ));
});

test('rejects invalid payloads, non-text values, and content beyond each field limit', () => {
    assert.throws(() => normalizeClanBookContent(null), /không hợp lệ/);
    assert.throws(() => normalizeClanBookContent([]), /không hợp lệ/);
    assert.throws(() => normalizeClanBookContent({ preface: 5 }), /phải là văn bản/);
    assert.throws(() => normalizeClanBookContent({ history: 'x'.repeat(12001) }), /12000 ký tự/);
    assert.throws(() => normalizeClanBookContent({ family_name: 'x'.repeat(101) }), /100 ký tự/);
});
