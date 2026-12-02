/**
 * ============================================================
 * HỆ THỐNG GIA PHẢ LÊ CÔNG - PHIÊN BẢN SIÊU TỔNG LỰC V12.1
 * Tối ưu hóa: Sạch dấu ngoặc kép, 17 cột chuẩn, Không trùng hàm.
 * ============================================================
 */

function onOpen() {
  const ui = SpreadsheetApp.getUi();
  ui.createMenu('🌳 Quản lý gia phả')
      .addItem('1. Kiểm tra lỗi phả hệ (dọc)', 'kiemTraToanBoGiaPha_V11')
      .addItem('2. Đồng bộ & Tô màu 2 bảng (ngang)', 'dongBoToanBoHeThong_V11')
      .addSeparator()
      .addItem('3. Chuẩn hóa ID (Sửa lỗi mất liên kết)', 'resetID_ToanBo_V11')
      .addSeparator()
      .addItem('4. Xuất file .ged (Chuẩn Universal)', 'exportGedcomUniversal')
      .addItem('5. Xuất file .csv (Balkan Format)', 'exportForBalkan_FullNames')
      .addItem('6. Xuất file .csv (Bản chuẩn )', 'exportCSV_Banchuan')
      .addSeparator()
      .addItem('Làm mới menu', 'onOpen')
      .addToUi();
}

// --- CÁC HÀM TIỆN ÍCH DÙNG CHUNG (ĐÃ TỐI ƯU) ---

// Làm sạch ID: Xóa khoảng trắng, dấu ngoặc, lấy phần trước dấu | hoặc .
function cleanId(val) {
  if (!val) return "";
  return String(val).split('|')[0].split('.')[0].replace(/[, \s"]/g, "").trim();
}

// Làm sạch Văn bản: Xóa sạch dấu ngoặc kép và ký tự xuống dòng
function cleanText(text) {
  if (!text) return "";
  return String(text)
    .replace(/"/g, "")          // Xóa sạch dấu ngoặc kép
    .replace(/[\n\r\t]/g, " ")    // Thay thế xuống dòng bằng khoảng cách
    .trim();
}

const cleanNameSimple = (t) => String(t || "").toLowerCase().replace(/\s|_/g, "");

function chuanHoaGender(t) {
  const g = cleanNameSimple(t);
  if (["nam", "male", "m", "trai"].includes(g)) return "M";
  if (["nữ", "nu", "female", "f", "gái"].includes(g)) return "F";
  return "U";
}

// ============================================================
// 1. KIỂM TRA LỖI PHẢ HỆ (DỌC)
// ============================================================
function kiemTraToanBoGiaPha_V11() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const s = ss.getSheetByName("Data");
  const data = s.getDataRange().getValues();
  const h = data[0].map(cleanNameSimple);
  const c = { id: h.indexOf("id"), fi: h.indexOf("fid"), ge: h.indexOf("generation"), cl: h.indexOf("checklogic") };
  
  if (c.cl === -1) { SpreadsheetApp.getUi().alert("Lỗi: Không tìm thấy cột 'check_logic'!"); return; }

  const mem = {};
  data.forEach((r, i) => { if (i > 0 && r[c.id]) mem[String(r[c.id])] = parseInt(r[c.ge]) || 0; });

  const res = []; const colors = [];
  for (let i = 1; i < data.length; i++) {
    let fid = cleanId(data[i][c.fi]);
    let currentGen = parseInt(data[i][c.ge]) || 0;
    if (fid && fid !== "0" && mem[fid] !== undefined && mem[fid] >= currentGen) {
      res.push(["ERR: Cha >= Con"]); colors.push(["#cc0000"]);
    } else {
      res.push(["OK"]); colors.push(["#008000"]);
    }
  }
  s.getRange(2, c.cl + 1, res.length, 1).clearContent().setValues(res).setFontColors(colors).setFontWeight("normal");
  ss.toast("Đã kiểm tra xong lỗi dọc.");
}

// ============================================================
// 2. ĐỒNG BỘ & TÔ MÀU 2 BẢNG (NGANG)
// ============================================================
function dongBoToanBoHeThong_V11() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sData = ss.getSheetByName("Data");
  const sdData = ss.getSheetByName("dData");
  const dVal = sData.getDataRange().getValues();
  const ddVal = sdData.getDataRange().getValues();
  const hD = dVal[0].map(cleanNameSimple);
  const hDD = ddVal[0].map(cleanNameSimple);

  const c = { id: hD.indexOf("id"), fn: hD.indexOf("fullname"), cp: hD.indexOf("checkpid") };
  if (c.id === -1) c.id = hD.indexOf("id"); // Dự phòng trường hợp header khác

  const cc = { pi: hDD.indexOf("pid"), fn: hDD.indexOf("fullname"), gd: hDD.indexOf("gender"), cp: hDD.indexOf("checkpid") };

  const mapData = {}; 
  dVal.forEach((r, i) => { if (i > 0 && r[c.id]) mapData[cleanId(r[c.id])] = r[c.fn]; });

  const mapSpouse = {};
  for (let j = 1; j < ddVal.length; j++) {
    let pid = cleanId(ddVal[j][cc.pi]);
    if (pid) {
      if (!mapSpouse[pid]) mapSpouse[pid] = [];
      mapSpouse[pid].push({ name: ddVal[j][cc.fn], gender: chuanHoaGender(ddVal[j][cc.gd]) });
    }
  }

  if (c.cp !== -1) {
    const resD = []; const colD = [];
    for (let i = 1; i < dVal.length; i++) {
      let ps = mapSpouse[cleanId(dVal[i][c.id])];
      if (ps && ps.length > 0) {
        resD.push([ps.map(p => p.name).join(", ")]);
        colD.push([(ps[0].gender === "F") ? "#FF1493" : "#0000FF"]);
      } else { resD.push([""]); colD.push(["#000000"]); }
    }
    sData.getRange(2, c.cp + 1, resD.length, 1).setValues(resD).setFontColors(colD);
  }

  if (cc.cp !== -1) {
    const resDD = []; const colDD = [];
    for (let j = 1; j < ddVal.length; j++) {
      let name = mapData[cleanId(ddVal[j][cc.pi])];
      if (name) {
        resDD.push([name]);
        colDD.push([(chuanHoaGender(ddVal[j][cc.gd]) === "F") ? "#0000FF" : "#FF1493"]);
      } else { resDD.push([ddVal[j][cc.pi] ? "Lỗi ID" : ""]); colDD.push(["#cc0000"]); }
    }
    sdData.getRange(2, cc.cp + 1, resDD.length, 1).setValues(resDD).setFontColors(colDD);
  }
  ss.toast("Đã đồng bộ thành công.");
}

// ============================================================
// 3. CHUẨN HÓA ID (RESET LIÊN KẾT)
// ============================================================
function resetID_ToanBo_V11() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sData = ss.getSheetByName("Data");
  const sdData = ss.getSheetByName("dData");
  const rawD = sData.getDataRange().getValues();
  const rawDD = sdData.getDataRange().getValues();
  
  const hD = rawD[0].map(cleanNameSimple);
  const hDD = rawDD[0].map(cleanNameSimple);
  const idxId = hD.indexOf("id"), idxFid = hD.indexOf("fid"), idxMid = hD.indexOf("mid"), idxGen = hD.indexOf("generation"), idxFn = hD.indexOf("fullname");
  const idxDId = hDD.indexOf("id"), idxDPid = hDD.indexOf("pid"), idxDFn = hDD.indexOf("fullname");

  let mapOldToNew = {}; 
  let listData = rawD.slice(1).filter(r => r[idxFn]);
  listData.sort((a, b) => (parseInt(a[idxGen]) || 0) - (parseInt(b[idxGen]) || 0));
  listData.forEach((r, i) => {
    let old = cleanId(r[idxId]);
    if (old) { let nid = i + 1; mapOldToNew[old] = nid; r[idxId] = nid; }
  });

  let listDData = rawDD.slice(1).filter(r => r[idxDFn]);
  listDData.forEach((r, i) => {
    let old = cleanId(r[idxDId]);
    if (old) { let nid = 5000 + i + 1; mapOldToNew[old] = nid; r[idxDId] = nid; }
  });

  listData.forEach(r => {
    let ofid = cleanId(r[idxFid]), omid = cleanId(r[idxMid]);
    if (ofid && mapOldToNew[ofid]) r[idxFid] = mapOldToNew[ofid];
    if (omid && mapOldToNew[omid]) r[idxMid] = mapOldToNew[omid];
  });

  listDData.forEach(r => {
    let opid = cleanId(r[idxDPid]);
    if (opid && mapOldToNew[opid]) r[idxDPid] = mapOldToNew[opid];
  });

  sData.getRange(2, 1, sData.getLastRow(), rawD[0].length).clearContent();
  sData.getRange(2, 1, listData.length, rawD[0].length).setValues(listData);
  sdData.getRange(2, 1, sdData.getLastRow(), rawDD[0].length).clearContent();
  sdData.getRange(2, 1, listDData.length, rawDD[0].length).setValues(listDData);

  ss.toast("Đã chuẩn hóa toàn bộ ID.");
}

// ============================================================
// 4. XUẤT FILE .GED - BẢN FIX TRIỆT ĐỂ CHO MYHERITAGE
// ============================================================
function exportGedcomUniversal() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const dVal = ss.getSheetByName("Data").getDataRange().getValues();
  const ddVal = ss.getSheetByName("dData").getDataRange().getValues();
  
  // Lấy tiêu đề và tìm vị trí cột
  const hD = dVal[0].map(t => String(t).toLowerCase().trim());
  const hDD = ddVal[0].map(t => String(t).toLowerCase().trim());

  const c = { id: hD.indexOf("id"), fn: hD.indexOf("full_name"), gd: hD.indexOf("gender"), fi: hD.indexOf("fid"), mi: hD.indexOf("mid") };
  const cc = { id: hDD.indexOf("id"), fn: hDD.indexOf("full_name"), gd: hDD.indexOf("gender"), pi: hDD.indexOf("pid") };

  let families = {}; 
  let indiToFamC = {}; // Gia đình người đó là con
  let indiToFamS = {}; // Gia đình người đó là vợ/chồng
  let allIndis = {};   // Danh sách cá nhân duy nhất

  // --- BƯỚC 1: THU THẬP TẤT CẢ CÁ NHÂN (CHỐNG TRÙNG ID) ---
  const processSheet = (data, cols, isDData) => {
    for (let i = 1; i < data.length; i++) {
      let id = cleanId(data[i][cols.id]);
      if (!id || !data[i][cols.fn]) continue;
      
      if (!allIndis[id]) {
        let rawGender = String(data[i][cols.gd]).toLowerCase();
        let sex = "M"; // Mặc định là Nam
        
        // Logic giới tính: 
        // 1. Nếu cột gender chứa "fe" hoặc "nữ" -> Nữ
        // 2. Nếu ID >= 5000 (dải phối ngẫu bạn quy ước là nữ) -> Nữ
        if (rawGender.includes("fe") || rawGender.includes("nữ") || parseInt(id) >= 5000) {
          sex = "F";
        }

        allIndis[id] = {
          name: cleanText(data[i][cols.fn]),
          sex: sex
        };
      }
    }
  };

  processSheet(dVal, c, false);
  processSheet(ddVal, cc, true);

  // --- BƯỚC 2: XÁC ĐỊNH QUAN HỆ GIA ĐÌNH (FAM) ---
  // A. Từ bảng dData (Xác định cặp Vợ/Chồng)
  for (let j = 1; j < ddVal.length; j++) {
    let id = cleanId(ddVal[j][cc.id]); // Người phối ngẫu (thường > 5000)
    let pid = cleanId(ddVal[j][cc.pi]); // Người huyết thống (chồng)
    if (!id || !pid || !allIndis[id] || !allIndis[pid]) continue;

    let h = (allIndis[id].sex === "M") ? id : pid;
    let w = (allIndis[id].sex === "F") ? id : pid;
    let fKey = "FAM_" + h + "_" + w;

    if (!families[fKey]) families[fKey] = { h: h, w: w, ch: [] };
    
    if (!indiToFamS[h]) indiToFamS[h] = []; indiToFamS[h].push(fKey);
    if (!indiToFamS[w]) indiToFamS[w] = []; indiToFamS[w].push(fKey);
  }

  // B. Từ bảng Data (Xác định con cái)
  for (let i = 1; i < dVal.length; i++) {
    let id = cleanId(dVal[i][c.id]);
    let fid = cleanId(dVal[i][c.fi]);
    let mid = cleanId(dVal[i][c.mi]);
    if (!id || (!fid && !mid)) continue;

    let fKey = "FAM_" + (fid || "0") + "_" + (mid || "0");
    if (!families[fKey]) families[fKey] = { h: fid, w: mid, ch: [] };
    
    families[fKey].ch.push(id);
    indiToFamC[id] = fKey;
  }

  // --- BƯỚC 3: XUẤT NỘI DUNG GEDCOM ---
  let ged = "0 HEAD\n1 CHAR UTF-8\n1 GEDC\n2 VERS 5.5.1\n";

  // Xuất INDI (Cá nhân) - Mỗi ID chỉ xuất 1 lần duy nhất ở đây
  for (let id in allIndis) {
    ged += `0 @I${id}@ INDI\n1 NAME ${allIndis[id].name}\n1 SEX ${allIndis[id].sex}\n`;
    if (indiToFamC[id]) ged += `1 FAMC @${indiToFamC[id]}@\n`;
    if (indiToFamS[id]) {
      let uniqueFams = [...new Set(indiToFamS[id])];
      uniqueFams.forEach(fk => ged += `1 FAMS @${fk}@\n`);
    }
  }

  // Xuất FAM (Gia đình)
  for (let fKey in families) {
    ged += `0 @${fKey}@ FAM\n`;
    if (families[fKey].h) ged += `1 HUSB @I${families[fKey].h}@\n`;
    if (families[fKey].w) ged += `1 WIFE @I${families[fKey].w}@\n`;
    
    let children = [...new Set(families[fKey].ch)];
    children.forEach(cid => {
      if (allIndis[cid]) ged += `1 CHIL @I${cid}@\n`;
    });
  }

  ged += "0 TRLR";

  const file = DriveApp.createFile("GiaPha_Fixed_MyHeritage.ged", ged, MimeType.PLAIN_TEXT);
  SpreadsheetApp.getUi().alert("XONG! Đã fix lỗi x2 phối ngẫu và giới tính.\nLink: " + file.getUrl());
}

function exportForBalkan_FullNames() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const dSheet = ss.getSheetByName("Data");
  const ddSheet = ss.getSheetByName("dData");
  
  const dVal = dSheet.getDataRange().getValues();
  const ddVal = ddSheet.getDataRange().getValues();
  
  const hD = dVal[0].map(t => t.toString().toLowerCase().trim());
  const hDD = ddVal[0].map(t => t.toString().toLowerCase().trim());

  const c = { id: hD.indexOf("id"), fn: hD.indexOf("full_name"), fi: hD.indexOf("fid"), mi: hD.indexOf("mid"), gd: hD.indexOf("gender") };
  const cc = { id: hDD.indexOf("id"), fn: hDD.indexOf("full_name"), pi: hDD.indexOf("pid") };

  let nameMap = {};
  let partnerMap = {}; // Lưu trữ quan hệ: ID chồng -> [danh sách ID vợ]

  // 1. Thu thập tên và ánh xạ vợ chồng
  for (let i = 1; i < dVal.length; i++) {
    let id = cleanId(dVal[i][c.id]);
    if (id) nameMap[id] = cleanText(dVal[i][c.fn]);
  }
  
  for (let j = 1; j < ddVal.length; j++) {
    let spouseId = cleanId(ddVal[j][cc.id]);
    let husbandId = cleanId(ddVal[j][cc.pi]);
    if (spouseId && husbandId) {
      nameMap[spouseId] = cleanText(ddVal[j][cc.fn]);
      if (!partnerMap[husbandId]) partnerMap[husbandId] = [];
      partnerMap[husbandId].push(spouseId);
    }
  }

  // Header chuẩn: Cột 'pids' (số nhiều) là chìa khóa để Balkan nối dây
  let csvContent = "\uFEFFid,pids,name,gender,tags,parent_name,spouse_name\n";

  // 2. XỬ LÝ NHÓM HUYẾT THỐNG
  for (let i = 1; i < dVal.length; i++) {
    let id = cleanId(dVal[i][c.id]);
    if (!id) continue;

    let name = cleanText(dVal[i][c.fn]);
    let fid = cleanId(dVal[i][c.fi]);
    let mid = cleanId(dVal[i][c.mi]);
    let gender = cleanText(dVal[i][c.gd]).toLowerCase().includes("fe") ? "female" : "male";
    
    // Nếu có cả cha và mẹ, Balkan cần pids: "id_cha id_me"
    let pids = (fid && mid) ? `${fid} ${mid}` : (fid || mid || "");
    
    let spouseList = partnerMap[id] || [];
    let spouseNames = spouseList.map(sId => nameMap[sId]).join(" & ");

    csvContent += [id, `"${pids}"`, `"${name}"`, gender, "", `"${nameMap[fid] || ""}"`, `"${spouseNames}"`].join(",") + "\n";
  }

  // 3. XỬ LÝ NHÓM PHỐI NGẪU
  for (let j = 1; j < ddVal.length; j++) {
    let id = cleanId(ddVal[j][cc.id]);
    let husbandId = cleanId(ddVal[j][cc.pi]);
    if (!id || !husbandId) continue;

    let name = cleanText(ddVal[j][cc.fn]);
    
    // ĐỂ NỐI ĐƯỢC: Vợ phải có pids trỏ về chồng
    csvContent += [id, `"${husbandId}"`, `"${name}"`, "female", "partner", "", `"${nameMap[husbandId] || ""}"`].join(",") + "\n";
  }

  const file = DriveApp.createFile("GiaPha_Fix_NoiQuanHe.csv", csvContent, MimeType.CSV);
  SpreadsheetApp.getUi().alert("ĐÃ FIX! Thử nạp lại file này vào code HTML của bạn.\nLink: " + file.getUrl());
}

function cleanId(v) { return v ? v.toString().trim() : ""; }
function cleanText(v) { return v ? v.toString().replace(/"/g, '""').trim() : ""; }
// ============================================================
// ============================================================
// 6. XUẤT CSV TỔNG HỢP - FIX LỖI GIỚI TÍNH DDATA & IS_LIVE
// ============================================================
function exportCSV_Banchuan() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const dSheet = ss.getSheetByName("Data");
  const ddSheet = ss.getSheetByName("dData");
  
  if (!dSheet || !ddSheet) {
    SpreadsheetApp.getUi().alert("Lỗi: Không tìm thấy sheet 'Data' hoặc 'dData'.");
    return;
  }
  
  const dVal = dSheet.getDataRange().getValues();
  const ddVal = ddSheet.getDataRange().getValues();
  
  const hD = dVal[0].map(t => t.toString().toLowerCase().trim());
  const hDD = ddVal[0].map(t => t.toString().toLowerCase().trim());

  const esc = (val) => {
    if (val === null || val === undefined) return '""';
    let s = String(val).replace(/"/g, '""'); 
    return `"${s}"`;
  };

  const c = { 
    id: hD.indexOf("id"), fn: hD.indexOf("full_name"), fi: hD.indexOf("fid"), 
    mi: hD.indexOf("mid"), gd: hD.indexOf("gender"), br: hD.indexOf("branch"), 
    ge: hD.indexOf("generation"), or: hD.indexOf("order"),
    ph: hD.indexOf("phone"), ad: hD.indexOf("address"), jb: hD.indexOf("job"),
    no: hD.indexOf("note"), im: hD.indexOf("image"), il: hD.indexOf("is_live") 
  };
  
  const cc = { 
    id: hDD.indexOf("id"), fn: hDD.indexOf("full_name"), pi: hDD.indexOf("pid"),
    gd: hDD.indexOf("gender"), // THÊM: Xác định cột giới tính ở sheet dData
    br: hDD.indexOf("branch"), ge: hDD.indexOf("generation"), or: hDD.indexOf("order"),
    ph: hDD.indexOf("phone"), ad: hDD.indexOf("address"), jb: hDD.indexOf("job"),
    no: hDD.indexOf("note"), im: hDD.indexOf("image"), il: hDD.indexOf("is_live")
  };

  let nameMap = {}; 
  let wivesMap = {}; 

  [dVal, ddVal].forEach(sheet => {
    for(let i = 1; i < sheet.length; i++) {
      let id = String(sheet[i][0]).trim();
      let name = String(sheet[i][1]).trim();
      if(id) nameMap[id] = name;
    }
  });

  for (let j = 1; j < ddVal.length; j++) {
    let wId = String(ddVal[j][cc.id]).trim(); 
    let hId = String(ddVal[j][cc.pi]).trim();
    if (wId && hId) {
      if (!wivesMap[hId]) wivesMap[hId] = [];
      if (!wivesMap[hId].includes(wId)) wivesMap[hId].push(wId);
    }
  }

  let csvRows = [];
  csvRows.push("id,full_name,gender,fid,mid,pid,birth_date,death_date,is_live,branch,generation,order,phone,address,job,note,image,desc");

  // 3. XỬ LÝ SHEET DATA
  let lastFid = "";
  let currentMid = "";
  let wifePointer = 0;
  let lastOrder = -1;

  for (let k = 1; k < dVal.length; k++) {
    let id = String(dVal[k][c.id]).trim();
    if (!id) continue;
    
    let fid = String(dVal[k][c.fi]).trim();
    let order = parseFloat(dVal[k][c.or]) || 0;
    let mid = (c.mi !== -1) ? String(dVal[k][c.mi]).trim() : "";

    if (!mid && fid && wivesMap[fid]) {
      let listWives = wivesMap[fid];
      if (fid !== lastFid) {
        wifePointer = 0; lastFid = fid;
        currentMid = listWives[0];
      } else if (order <= lastOrder && order !== 0) {
        if (wifePointer < listWives.length - 1) {
          wifePointer++;
          currentMid = listWives[wifePointer];
        }
      }
      mid = currentMid;
      lastOrder = order;
    }

    let gender = String(dVal[k][c.gd]).includes("Nữ") ? "Nữ" : "Nam";
    let pid = wivesMap[id] ? wivesMap[id].join(";") : "";
    let desc = (fid ? `Con của ${nameMap[fid] || fid}` : "") + (mid ? ` và ${nameMap[mid] || mid}` : "");
    let isLiveRaw = (c.il !== -1) ? dVal[k][c.il] : 1;
    let isLive = (isLiveRaw === 0 || isLiveRaw === "0") ? 0 : 1;

    let row = [
      id, esc(dVal[k][c.fn]), gender, fid, mid, pid, "", "", isLive, 
      esc(dVal[k][c.br]), dVal[k][c.ge], order, esc(dVal[k][c.ph]), 
      esc(dVal[k][c.ad]), esc(dVal[k][c.jb]), esc(dVal[k][c.no]), 
      esc(dVal[k][c.im]), esc(desc)
    ];
    csvRows.push(row.join(","));
  }

  // 4. XỬ LÝ SHEET DDATA (Đã fix lỗi giới tính)
  for (let m = 1; m < ddVal.length; m++) {
    let id = String(ddVal[m][cc.id]).trim();
    if (!id) continue;
    
    let pid = String(ddVal[m][cc.pi]).trim();
    let desc = `Vợ/Chồng của ${nameMap[pid] || pid}`;
    
    // FIX: Lấy giới tính thực tế từ cột gender của sheet dData
    let gender = "Nữ"; // Mặc định
    if (cc.gd !== -1) {
      let gVal = String(ddVal[m][cc.gd]);
      gender = gVal.includes("Nam") ? "Nam" : "Nữ";
    }

    let isLiveRaw = (cc.il !== -1) ? ddVal[m][cc.il] : 1;
    let isLive = (isLiveRaw === 0 || isLiveRaw === "0") ? 0 : 1;

    let row = [
      id, esc(ddVal[m][cc.fn]), gender, "", "", pid, "", "", isLive, 
      esc(ddVal[m][cc.br]), ddVal[m][cc.ge], ddVal[m][cc.or], esc(ddVal[m][cc.ph]), 
      esc(ddVal[m][cc.ad]), esc(ddVal[m][cc.jb]), esc(ddVal[m][cc.no]), 
      esc(ddVal[m][cc.im]), esc(desc)
    ];
    csvRows.push(row.join(","));
  }

  const csvContent = "\uFEFF" + csvRows.join("\n");
  const fileName = "Banchuan_Hoanthien.csv";
  DriveApp.createFile(fileName, csvContent, MimeType.CSV);
  
  SpreadsheetApp.getUi().alert(`Đã tổng hợp chính xác ${csvRows.length - 1} người.\nGiới tính trong dData đã được cập nhật đúng.`);
}