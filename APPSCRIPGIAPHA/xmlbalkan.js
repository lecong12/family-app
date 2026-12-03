/**
 * Tệp giữ tên tương thích với dự án cũ.
 * Hàm generateFullGiaPhaXML đã được hợp nhất trong Menutonghop.js V13
 * để dùng chung bộ đọc header; không khai báo trùng hàm.
 */
function escapeXml(unsafe) {
  return String(unsafe == null ? '' : unsafe).replace(/[<>&"']/g, function(c) {
    return {'<':'&lt;','>':'&gt;','&':'&amp;','"':'&quot;',"'":'&apos;'}[c];
  });
}
