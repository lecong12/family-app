const csvCell = value => {
    let text = String(value ?? '');
    if (/^[\t\r\n ]*[=+\-@]/.test(text)) text = `'${text}`;
    return `"${text.replace(/"/g, '""')}"`;
};

const toGenealogyDiagnosticsCsv = issues => {
    const rows = [
        ['Mức độ', 'Mã cảnh báo', 'Mã thành viên', 'Tên thành viên', 'Mã liên quan', 'Tên liên quan', 'Chi tiết'],
        ...(Array.isArray(issues) ? issues : []).map(issue => [
            issue.severity === 'error' ? 'Lỗi' : 'Cảnh báo',
            issue.code,
            issue.memberId,
            issue.memberName,
            issue.relatedMemberId,
            issue.relatedMemberName,
            issue.message
        ])
    ];
    return `\uFEFF${rows.map(row => row.map(csvCell).join(',')).join('\r\n')}\r\n`;
};

module.exports = { toGenealogyDiagnosticsCsv };
