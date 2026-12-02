function generateFullGiaPhaXML() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const dataSheet = ss.getSheetByName("Data");
  const dDataSheet = ss.getSheetByName("dData");
  
  if (!dataSheet || !dDataSheet) {
    SpreadsheetApp.getUi().alert("Lỗi: Không tìm thấy sheet 'Data' hoặc 'dData'");
    return;
  }

  const mData = dataSheet.getDataRange().getValues();
  const rData = dDataSheet.getDataRange().getValues();
  
  // Tự động tìm chỉ số cột từ tiêu đề sheet dData
  const rHeaders = rData[0].map(h => h.toString().toLowerCase().trim());
  const colId = 0; // Giả định cột ID luôn ở đầu
  const colFid = rHeaders.indexOf("fid");
  const colMid = rHeaders.indexOf("mid");
  const colPid = rHeaders.indexOf("pid") !== -1 ? rHeaders.indexOf("pid") : rHeaders.indexOf("pids");

  const memberMap = new Map();

  // 1. Đọc sheet Data
  for (let i = 1; i < mData.length; i++) {
    let id = mData[i][0] ? mData[i][0].toString().trim() : "";
    if (!id) continue;
    memberMap.set(id, {
      id: id,
      name: mData[i][1] || "",
      gender: (mData[i][2] || "").toString().toLowerCase().includes("nam") ? "male" : "female",
      fid: "", mid: "", pids: new Set()
    });
  }

  // 2. Đọc sheet dData và ép lấy PID
  for (let j = 1; j < rData.length; j++) {
    let id = rData[j][colId] ? rData[j][colId].toString().trim() : "";
    if (memberMap.has(id)) {
      let m = memberMap.get(id);
      
      if (colFid > -1) m.fid = rData[j][colFid].toString().trim();
      if (colMid > -1) m.mid = rData[j][colMid].toString().trim();
      
      // Lấy PID
      if (colPid > -1) {
        let pVal = rData[j][colPid].toString().trim();
        if (pVal) {
          // Xử lý nếu một ô có nhiều PID cách nhau bằng dấu phẩy
          pVal.split(',').forEach(p => {
            let cleanP = p.trim();
            if (cleanP) {
              m.pids.add(cleanP);
              // Ánh xạ ngược ngay lập tức
              if (memberMap.has(cleanP)) {
                memberMap.get(cleanP).pids.add(id);
              }
            }
          });
        }
      }
    }
  }

  // 3. Xuất XML
  let xml = '<?xml version="1.0" encoding="UTF-8"?>\n<nodes>\n';
  memberMap.forEach((m) => {
    let pStr = m.pids.size > 0 ? ` pids="${Array.from(m.pids).join(',')}"` : "";
    let mStr = m.mid ? ` mid="${m.mid}"` : "";
    let fStr = m.fid ? ` fid="${m.fid}"` : "";
    xml += `  <node id="${m.id}"${pStr}${mStr}${fStr} name="${escapeXml(m.name)}" gender="${m.gender}"/>\n`;
  });
  xml += '</nodes>';

  DriveApp.createFile("giapha_chuan_balkan.xml", xml, "application/xml");
  SpreadsheetApp.getUi().alert("Đã tạo file thành công. Hãy kiểm tra giá trị pids trong file XML!");
}

function escapeXml(unsafe) {
  if (!unsafe) return "";
  return unsafe.toString().replace(/[<>&"']/g, c => ({'<':'&lt;','>':'&gt;','&':'&amp;','"':'&quot;',"'":"&apos;"}[c]));
}