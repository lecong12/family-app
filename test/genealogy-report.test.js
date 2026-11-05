const test = require('node:test');
const assert = require('node:assert/strict');
const { toGenealogyDiagnosticsCsv } = require('../utils/genealogy-report');

test('exports diagnostics with UTF-8 BOM, escaped CSV fields, and spreadsheet formula protection', () => {
    const csv = toGenealogyDiagnosticsCsv([{
        severity: 'warning',
        code: 'missing-parent',
        memberId: '=HYPERLINK("https://example.test")',
        memberName: 'Tên, có dấu',
        relatedMemberId: 'parent',
        relatedMemberName: null,
        message: 'Thiếu "cha"\r\nkiểm tra'
    }]);

    assert.ok(csv.startsWith('\uFEFF'));
    assert.ok(csv.includes("\"'=HYPERLINK(\"\"https://example.test\"\")\""));
    assert.match(csv, /"Tên, có dấu"/);
    assert.match(csv, /"Thiếu ""cha""\r\nkiểm tra"/);
    assert.ok(csv.endsWith('\r\n'));
});

test('exports a header-only report when there are no diagnostics', () => {
    const csv = toGenealogyDiagnosticsCsv([]);

    assert.equal(csv.split('\r\n').filter(Boolean).length, 1);
    assert.match(csv, /"Mức độ","Mã cảnh báo"/);
});
