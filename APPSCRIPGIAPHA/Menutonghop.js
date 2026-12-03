/**
 * GIA PHẢ HỌ LÊ CÔNG – TOOLS V13
 * Tất cả cột được xác định theo header; không suy đoán giới tính từ ID.
 */
function onOpen() {
  SpreadsheetApp.getUi().createMenu('🌳 Quản lý gia phả')
    .addItem('1. Kiểm toán toàn bộ dữ liệu', 'kiemTraToanBoGiaPha_V13')
    .addItem('2. Tạo bảng duyệt chỉnh sửa', 'taoBangDuyetSua_V13')
    .addItem('3. Áp dụng các dòng APPROVED', 'apDungDuyetSua_V13')
    .addSeparator()
    .addItem('4. Tô màu dòng bất thường trên Data/dData', 'toMauBatThuongGiaPha_V13')
    .addItem('5. Kiểm tra liên kết (điền ô trống Data/dData.check_pid)', 'dongBoToanBoHeThong_V11')
    .addSeparator()
    .addItem('6. Xuất GEDCOM', 'exportGedcomUniversal')
    .addItem('7. Xuất CSV Balkan', 'exportForBalkan_FullNames')
    .addItem('8. Xuất CSV bản chuẩn', 'exportCSV_Banchuan')
    .addItem('9. Xuất XML', 'generateFullGiaPhaXML')
    .addSeparator()
    .addItem('Chuẩn hóa ID tự động (như bản gốc)', 'resetID_ToanBo_V11')
    .addToUi();
}

function cleanNameSimple(t) { return normalizeHeader_(t).replace(/_/g, ''); }
function chuanHoaGender(t) { return normalizeGender_(t); }

function kiemTraToanBoGiaPha_V13(options) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const d = readSheetObjects_('Data'), dd = readSheetObjects_('dData');
  const all = d.rows.concat(dd.rows), byId = {}, issues = [];
  function add(level, src, row, m, field, value, issue, suggestion) {
    issues.push([level, src, row, cleanId(m.id), cleanText(m.full_name), field, String(value == null ? '' : value), issue, suggestion]);
  }
  all.forEach(function(m) {
    const id = cleanId(m.id);
    if (!id) add('LỖI', m.data_source, m._row, m, 'id', '', 'Thiếu ID', 'Bổ sung ID duy nhất sau khi xác minh.');
    else if (byId[id]) add('LỖI', m.data_source, m._row, m, 'id', id, 'ID trùng với ' + byId[id].data_source + ' dòng ' + byId[id]._row, 'Xác định đúng bản ghi; không tự đổi ID.');
    else byId[id] = m;
  });
  const seenBySheet = {};
  all.forEach(function(m) {
    const id = cleanId(m.id), src = m.data_source;
    const key = src + '|' + id;
    if (seenBySheet[key]) add('LỖI', src, m._row, m, 'id', id, 'ID bị trùng trong cùng sheet', 'Giữ một bản ghi đúng và xử lý liên kết trước khi xóa bản ghi trùng.');
    seenBySheet[key] = true;
    const gender = normalizeGender_(m.gender);
    if (src === 'Data') {
      [['fid','M'],['mid','F']].forEach(function(pair) {
        const ref = cleanId(m[pair[0]]); if (!ref) return;
        const parent = byId[ref];
        if (!parent) add('LỖI', src, m._row, m, pair[0], ref, 'Không tìm thấy ID được tham chiếu', 'Kiểm tra ID cha/mẹ hoặc bản ghi bị thiếu.');
        else {
          const pg = normalizeGender_(parent.gender);
          if (pg !== 'U' && pg !== pair[1]) add('CẢNH BÁO', src, m._row, m, pair[0], ref, 'Giới tính người được gán vào vai trò ' + (pair[0] === 'fid' ? 'cha' : 'mẹ') + ' không phù hợp', 'Xác minh dữ liệu; không tự động đảo FID/MID.');
          const pgeneration = Number(parent.generation), cgeneration = Number(m.generation);
          if (pgeneration && cgeneration && pgeneration >= cgeneration) add('CẢNH BÁO', src, m._row, m, pair[0], ref, 'Đời của cha/mẹ không nhỏ hơn đời của con', 'Kiểm tra quy ước đánh đời và quan hệ.');
          if (ref === id) add('LỖI', src, m._row, m, pair[0], ref, 'Thành viên tự tham chiếu làm cha/mẹ', 'Sửa liên kết sau khi xác minh.');
        }
      });
      if (cleanId(m.fid) && cleanId(m.mid) && cleanId(m.fid) === cleanId(m.mid)) add('LỖI', src, m._row, m, 'fid/mid', m.fid, 'ID cha và mẹ trùng nhau', 'Kiểm tra lại hai trường.');
      const motherId = cleanId(m.mid), fatherId = cleanId(m.fid), mother = byId[motherId];
      if (mother && mother.data_source === 'dData' && fatherId && cleanId(mother.pid) && cleanId(mother.pid) !== fatherId) {
        const spouse = byId[cleanId(mother.pid)];
        add('CẦN XÁC MINH', src, m._row, m, 'mid', motherId,
          'Mẹ được tham chiếu là dData ID ' + motherId + ', nhưng PID của bản ghi này là ' + cleanId(mother.pid) +
            (spouse ? ' (' + spouse.full_name + ')' : '') + ', khác FID ' + fatherId,
          'Xác minh quan hệ cha/mẹ và liên kết phối ngẫu; không tự sửa FID, MID hoặc PID.');
      }
    } else if (src === 'dData') {
      const pid = cleanId(m.pid);
      if (pid && !byId[pid]) add('LỖI', src, m._row, m, 'pid', pid, 'Không tìm thấy người phối ngẫu được tham chiếu', 'Kiểm tra PID; không tự tạo người mới.');
      if (pid && pid === id) add('LỖI', src, m._row, m, 'pid', pid, 'Thành viên tự tham chiếu phối ngẫu', 'Sửa PID sau khi xác minh.');
      if (pid && byId[pid] && cleanText(m.generation) && cleanText(byId[pid].generation)) {
        const spouseGeneration = Number(m.generation), linkedGeneration = Number(byId[pid].generation);
        if (Number.isFinite(spouseGeneration) && Number.isFinite(linkedGeneration) && spouseGeneration !== linkedGeneration) {
          add('CẦN XÁC MINH', src, m._row, m, 'generation', m.generation,
            'Đời của dData (' + m.generation + ') khác đời của người tại PID ' + pid + ' (' + byId[pid].generation + ')',
            'Kiểm tra quy ước đánh đời và quan hệ phối ngẫu; không tự điều chỉnh đời.');
        }
      }
      if (pid && byId[pid] && m.check_pid) {
        const actual = normalizeName_(byId[pid].full_name), recorded = normalizeName_(m.check_pid);
        if (actual && recorded && actual !== recorded) add('CẦN XÁC MINH', src, m._row, m, 'check_pid', m.check_pid, 'Tên check_pid không khớp tên người tại PID (' + byId[pid].full_name + ')', 'Kiểm tra ý nghĩa trường check_pid và quan hệ phối ngẫu.');
      }
    }
    if (gender === 'U' && cleanText(m.gender)) add('THÔNG TIN', src, m._row, m, 'gender', m.gender, 'Giá trị giới tính chưa được nhận diện', 'Chuẩn hóa nếu có căn cứ; giữ nguyên nếu là quy ước riêng.');
  });

  // Kiểm tra trùng số thứ tự trong cùng nhóm cha-mẹ; khoảng trống chỉ ghi nhận, không kết luận lỗi.
  const orderGroups = {};
  d.rows.forEach(function(m) {
    const fid = cleanId(m.fid), mid = cleanId(m.mid), order = cleanId(m.order);
    if (!order) return;
    const key = fid + '|' + mid;
    if (!orderGroups[key]) orderGroups[key] = [];
    orderGroups[key].push({ order: Number(order), member: m });
  });
  Object.keys(orderGroups).forEach(function(key) {
    const list = orderGroups[key], used = {};
    list.forEach(function(x) {
      if (used[x.order]) add('CẢNH BÁO', 'Data', x.member._row, x.member, 'order', x.order, 'Trùng thứ tự con trong cùng cặp FID/MID', 'Xác minh quy ước thứ tự; không tự đánh lại.');
      used[x.order] = true;
    });
    const nums = Object.keys(used).map(Number).filter(Number.isFinite).sort(function(a,b){return a-b;});
    if (nums.length > 1) for (let n = nums[0] + 1; n < nums[nums.length - 1]; n++) if (!used[n]) {
      issues.push(['THÔNG TIN','Data','','','','order',String(n),
        'Dãy thứ tự con có khoảng trống ở nhóm FID/MID ' + key,
        'Có thể do lược bỏ hoặc quy ước gia phả; cần xác minh, không tự điền.']);
    }
  });

  if (!options || options.writeReport !== false) {
    const headers = ['Mức độ','Sheet','Dòng','ID','Họ tên','Trường','Giá trị hiện tại','Phát hiện','Đề nghị xử lý'];
    let report = ss.getSheetByName('KIEM_TOAN'); if (!report) report = ss.insertSheet('KIEM_TOAN');
    const previousLastRow = report.getLastRow();
    if (previousLastRow > 2) report.getRange(3, 1, previousLastRow - 2, 1).setBackground('#ffffff');
    report.clearContents();
    report.getRange(1,1,1,headers.length).setValues([headers]);
    report.getRange(2,1,1,headers.length).merge();
    report.getRange(2,1).setValue('Thời điểm kiểm toán: ' + Utilities.formatDate(new Date(), ss.getSpreadsheetTimeZone(), 'dd/MM/yyyy HH:mm:ss') + ' | Tổng phát hiện: ' + issues.length + ' | Chỉ báo cáo, không tự sửa dữ liệu.');
    if (issues.length) report.getRange(3,1,issues.length,headers.length).setValues(issues);
    report.setFrozenRows(2); report.getRange(1,1,1,headers.length).setFontWeight('bold').setBackground('#1f4e78').setFontColor('#ffffff');
    report.autoResizeColumns(1, headers.length); report.setColumnWidth(8, 360); report.setColumnWidth(9, 360);
    if (issues.length) {
      const reportColors = issues.map(function(r){ return [r[0] === 'LỖI' ? '#f4cccc' : r[0] === 'CẢNH BÁO' ? '#fce5cd' : r[0] === 'CẦN XÁC MINH' ? '#fff2cc' : '#d9ead3']; });
      report.getRange(3,1,issues.length,1).setBackgrounds(reportColors);
      report.getRange(3,1,issues.length,headers.length).setWrap(true).setVerticalAlignment('top');
    }
    ss.setActiveSheet(report);
    ss.toast('Kiểm toán hoàn tất: ' + issues.length + ' phát hiện. Dữ liệu gốc không bị thay đổi.');
  }
  return { count: issues.length, issues: issues };
}
function normalizeName_(v) { return String(v || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/đ/g,'d').replace(/[^a-z0-9]/g,''); }

const GP_AUDIT_COLOR_STATE_SHEET_ = '_KIEM_TOAN_MAU_GOC_V13';
const GP_AUDIT_COLOR_HEADERS_ = ['Sheet','Dong','ID','Ho_ten','Nen_goc','Mau_danh_dau'];
const GP_AUDIT_LEVELS_ = {'LỖI': 4, 'CẢNH BÁO': 3, 'CẦN XÁC MINH': 2, 'THÔNG TIN': 1};
const GP_AUDIT_COLORS_ = {'LỖI': '#f4cccc', 'CẢNH BÁO': '#fce5cd', 'CẦN XÁC MINH': '#fff2cc', 'THÔNG TIN': '#d9ead3'};

function getAuditColorStateSheet_(ss) {
  let state = ss.getSheetByName(GP_AUDIT_COLOR_STATE_SHEET_);
  if (!state) {
    state = ss.insertSheet(GP_AUDIT_COLOR_STATE_SHEET_);
    state.getRange(1, 1, 1, GP_AUDIT_COLOR_HEADERS_.length).setValues([GP_AUDIT_COLOR_HEADERS_]);
  } else {
    const header = state.getRange(1, 1, 1, GP_AUDIT_COLOR_HEADERS_.length).getValues()[0];
    if (header.join('|') !== GP_AUDIT_COLOR_HEADERS_.join('|')) throw new Error('Sheet lưu màu kiểm toán không đúng cấu trúc; không thay đổi màu trên Data/dData.');
    restoreAuditColorSnapshots_(ss, state);
    state.clearContents();
    state.getRange(1, 1, 1, GP_AUDIT_COLOR_HEADERS_.length).setValues([GP_AUDIT_COLOR_HEADERS_]);
  }
  if (!state.isSheetHidden()) state.hideSheet();
  return state;
}

function restoreAuditColorSnapshots_(ss, state) {
  if (state.getLastRow() < 2) return;
  const snapshots = state.getRange(2, 1, state.getLastRow() - 1, GP_AUDIT_COLOR_HEADERS_.length).getValues(), infos = {};
  snapshots.forEach(function(snapshot) {
    const sheetName = String(snapshot[0] || ''), row = Number(snapshot[1]);
    if (!['Data', 'dData'].includes(sheetName) || !Number.isInteger(row) || row < 2) return;
    if (!infos[sheetName]) infos[sheetName] = readSheetObjects_(sheetName);
    const info = infos[sheetName], id = cleanId(snapshot[2]), name = cleanText(snapshot[3]);
    const atSavedRow = info.rows.find(function(member) {
      return member._row === row && (
        (id && cleanId(member.id) === id) ||
        (name && cleanText(member.full_name) === name) ||
        (!id && !name && !cleanId(member.id) && !cleanText(member.full_name))
      );
    });
    const idMatches = id ? info.rows.filter(function(member) { return cleanId(member.id) === id; }) : [];
    const nameMatches = name ? info.rows.filter(function(member) { return cleanText(member.full_name) === name; }) : [];
    const target = atSavedRow || (idMatches.length === 1 ? idMatches[0] : nameMatches.length === 1 ? nameMatches[0] : null);
    if (!target) return;
    let original;
    try { original = JSON.parse(String(snapshot[4])); }
    catch (e) { throw new Error('Không đọc được màu nền gốc đã lưu của ' + sheetName + ' dòng ' + row + '.'); }
    if (!Array.isArray(original) || !original.length) throw new Error('Màu nền gốc đã lưu của ' + sheetName + ' dòng ' + row + ' không hợp lệ.');
    const restoreColumns = Math.min(original.length, info.sheet.getLastColumn());
    if (restoreColumns > 0) info.sheet.getRange(target._row, 1, 1, restoreColumns).setBackgrounds([original.slice(0, restoreColumns)]);
  });
}

function toMauBatThuongGiaPha_V13() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const state = getAuditColorStateSheet_(ss);
  const result = kiemTraToanBoGiaPha_V13({writeReport: false}), rowsBySheet = {Data: {}, dData: {}};
  result.issues.forEach(function(issue) {
    const sheetName = issue[1], row = Number(issue[2]), level = issue[0];
    if (!rowsBySheet[sheetName] || !Number.isInteger(row) || row < 2 || level === 'THÔNG TIN') return;
    const current = rowsBySheet[sheetName][row];
    if (!current || GP_AUDIT_LEVELS_[level] > GP_AUDIT_LEVELS_[current.level]) {
      rowsBySheet[sheetName][row] = {level: level, id: cleanId(issue[3]), name: cleanText(issue[4])};
    }
  });
  const snapshots = [];
  let highlighted = 0;
  Object.keys(rowsBySheet).forEach(function(sheetName) {
    const sheet = getSheet_(sheetName), lastRow = sheet.getLastRow(), lastColumn = sheet.getLastColumn();
    if (lastRow < 2 || lastColumn < 1) return;
    const backgrounds = sheet.getRange(2, 1, lastRow - 1, lastColumn).getBackgrounds();
    const auditColors = Object.keys(GP_AUDIT_COLORS_).map(function(level) { return GP_AUDIT_COLORS_[level]; });
    for (let i = 0; i < backgrounds.length; i++) {
      if (!backgrounds[i].length) continue;
      const fill = String(backgrounds[i][0]).toLowerCase();
      if (auditColors.indexOf(fill) >= 0 && backgrounds[i].every(function(color) { return String(color).toLowerCase() === fill; })) {
        backgrounds[i] = new Array(lastColumn).fill('#ffffff');
      }
    }
    Object.keys(rowsBySheet[sheetName]).forEach(function(rowText) {
      const row = Number(rowText), finding = rowsBySheet[sheetName][row];
      if (row > lastRow) return;
      const original = backgrounds[row - 2].slice();
      snapshots.push([sheetName, row, finding.id, finding.name, JSON.stringify(original), GP_AUDIT_COLORS_[finding.level]]);
      backgrounds[row - 2] = new Array(lastColumn).fill(GP_AUDIT_COLORS_[finding.level]);
      highlighted++;
    });
    sheet.getRange(2, 1, lastRow - 1, lastColumn).setBackgrounds(backgrounds);
  });
  if (snapshots.length) state.getRange(2, 1, snapshots.length, GP_AUDIT_COLOR_HEADERS_.length).setValues(snapshots);
  ss.toast('Đã tô màu ' + highlighted + ' dòng có bất thường trên Data/dData; dòng hết bất thường đã được khôi phục màu nền.');
  return { count: result.count, highlighted: highlighted };
}

function dongBoToanBoHeThong_V11() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const data = readSheetObjects_('Data'), spouses = readSheetObjects_('dData');
  if (data.map.check_pid === undefined) throw new Error('Sheet Data không có cột check_pid.');
  if (spouses.map.pid === undefined) throw new Error('Sheet dData không có cột pid.');
  if (spouses.map.check_pid === undefined) throw new Error('Sheet dData không có cột check_pid.');

  const spouseByMember = {}, dataById = Object.create(null);
  data.rows.forEach(function(member) {
    const id = cleanId(member.id);
    if (id && !Object.prototype.hasOwnProperty.call(dataById, id)) dataById[id] = member;
  });
  spouses.rows.forEach(function(spouse) {
    const pid = cleanId(spouse.pid), name = cleanText(spouse.full_name);
    if (!pid || !name) return;
    if (!spouseByMember[pid]) spouseByMember[pid] = [];
    if (!spouseByMember[pid].some(function(item) { return item.name === name; })) {
      spouseByMember[pid].push({name: name, gender: normalizeGender_(spouse.gender)});
    }
  });

  const checkPidColumn = data.map.check_pid;
  const dataIdColumn = data.map.id;
  const ddataCheckPidColumn = spouses.map.check_pid, ddataPidColumn = spouses.map.pid;
  const sheetRows = data.values.length - 1;
  if (sheetRows < 1) {
    ss.toast('Sheet Data chưa có thành viên để đồng bộ.');
    return { filled: 0, preserved: 0 };
  }
  const formulas = data.sheet.getRange(2, checkPidColumn + 1, sheetRows, 1).getFormulas();
  let batchStart = 0, batchValues = [], batchColor = '', filled = 0, preserved = 0;
  function flushBatch() {
    if (!batchValues.length) return;
    const range = data.sheet.getRange(batchStart, checkPidColumn + 1, batchValues.length, 1);
    range.setValues(batchValues);
    if (batchColor) range.setFontColor(batchColor);
    batchStart = 0; batchValues = []; batchColor = '';
  }
  for (let i = 1; i < data.values.length; i++) {
    const sheetRow = i + 1, memberId = cleanId(data.values[i][dataIdColumn]);
    const related = memberId ? spouseByMember[memberId] : null;
    const existing = data.values[i][checkPidColumn];
    const isFormula = formulas[i - 1] && formulas[i - 1][0];
    if (!related || cleanText(existing) || isFormula) {
      if (cleanText(existing)) preserved++;
      flushBatch();
      continue;
    }
    const firstGender = related[0].gender;
    const color = firstGender === 'F' ? '#FF1493' : firstGender === 'M' ? '#0000FF' : '';
    if (batchValues.length && (sheetRow !== batchStart + batchValues.length || color !== batchColor)) flushBatch();
    if (!batchValues.length) { batchStart = sheetRow; batchColor = color; }
    batchValues.push([related.map(function(item) { return item.name; }).join(', ')]);
    filled++;
  }
  flushBatch();

  const ddataSheetRows = spouses.values.length - 1;
  const ddataFormulas = ddataSheetRows > 0
    ? spouses.sheet.getRange(2, ddataCheckPidColumn + 1, ddataSheetRows, 1).getFormulas()
    : [];
  let ddataBatchStart = 0, ddataBatchValues = [], ddataFilled = 0;
  function flushDdataBatch() {
    if (!ddataBatchValues.length) return;
    spouses.sheet.getRange(ddataBatchStart, ddataCheckPidColumn + 1, ddataBatchValues.length, 1).setValues(ddataBatchValues);
    ddataBatchStart = 0;
    ddataBatchValues = [];
  }
  for (let i = 1; i < spouses.values.length; i++) {
    const sheetRow = i + 1, pid = cleanId(spouses.values[i][ddataPidColumn]);
    const linkedMember = pid ? dataById[pid] : null;
    const expectedName = linkedMember ? cleanText(linkedMember.full_name) : '';
    const existing = spouses.values[i][ddataCheckPidColumn];
    const isFormula = ddataFormulas[i - 1] && ddataFormulas[i - 1][0];
    if (!expectedName || cleanText(existing) || isFormula) {
      flushDdataBatch();
      continue;
    }
    if (ddataBatchValues.length && sheetRow !== ddataBatchStart + ddataBatchValues.length) flushDdataBatch();
    if (!ddataBatchValues.length) ddataBatchStart = sheetRow;
    ddataBatchValues.push([expectedName]);
    ddataFilled++;
  }
  flushDdataBatch();

  ss.toast('Đã điền ' + filled + ' ô Data.check_pid và ' + ddataFilled +
    ' ô dData.check_pid còn trống; giữ nguyên ô đã có giá trị hoặc công thức. Không mở KIEM_TOAN.');
  return { filled: filled, preserved: preserved, ddataFilled: ddataFilled };
}

function taoBangDuyetSua_V13() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sh = ss.getSheetByName('DUYET_SUA'); if (!sh) sh = ss.insertSheet('DUYET_SUA');
  sh.clearContents();
  const h = ['Trang_thai','Sheet','ID','Truong','Gia_tri_hien_tai_mong_doi','Gia_tri_moi','Ghi_chu'];
  sh.getRange(1,1,1,h.length).setValues([h]).setFontWeight('bold').setBackground('#1f4e78').setFontColor('#ffffff');
  sh.getRange(2,1).setValue('Nhập APPROVED sau khi kiểm tra từng thay đổi. Không sửa cột ID. Nên chạy kiểm toán và sao lưu trước khi áp dụng.');
  sh.setFrozenRows(1); sh.autoResizeColumns(1,h.length); ss.setActiveSheet(sh);
}
function apDungDuyetSua_V13() {
  const ss = SpreadsheetApp.getActiveSpreadsheet(), sh = ss.getSheetByName('DUYET_SUA');
  if (!sh || sh.getLastRow() < 2) { SpreadsheetApp.getUi().alert('Chưa có bảng DUYET_SUA hoặc chưa có thay đổi.'); return; }
  const values = sh.getDataRange().getValues(), headers = values[0].map(normalizeHeader_);
  const ix = {}; headers.forEach(function(h,i){ix[h]=i;});
  ['trang_thai','sheet','id','truong','gia_tri_hien_tai_mong_doi','gia_tri_moi'].forEach(function(k){if(ix[k]===undefined) throw new Error('Thiếu cột ' + k);});
  const approved = [];
  for (let r=1;r<values.length;r++) if (String(values[r][ix.trang_thai] || '').trim().toUpperCase()==='APPROVED') approved.push({r:r+1, sheet:String(values[r][ix.sheet]), id:cleanId(values[r][ix.id]), field:normalizeHeader_(values[r][ix.truong]), expected:values[r][ix.gia_tri_hien_tai_mong_doi], value:values[r][ix.gia_tri_moi]});
  if (!approved.length) { SpreadsheetApp.getUi().alert('Không có dòng APPROVED.'); return; }
  const allowed = ['full_name','gender','fid','mid','pid','generation','branch','order','check_pid'];
  const ui = SpreadsheetApp.getUi();
  if (ui.alert('XÁC NHẬN ÁP DỤNG', 'Sẽ áp dụng ' + approved.length + ' thay đổi đã APPROVED. Hệ thống tạo bản sao Data và dData trước khi ghi. Tiếp tục?', ui.ButtonSet.YES_NO) !== ui.Button.YES) return;
  const stamp = Utilities.formatDate(new Date(), ss.getSpreadsheetTimeZone(), 'yyyyMMdd_HHmmss');
  ['Data','dData'].forEach(function(n){const src=getSheet_(n); src.copyTo(ss).setName(n+'_BAK_'+stamp);});
  let done=0;
  approved.forEach(function(a){
    try {
      if (!['Data','dData'].includes(a.sheet) || !allowed.includes(a.field) || a.field==='id') throw new Error('Sheet/trường không được phép sửa.');
      const info=readSheetObjects_(a.sheet), row=findRowById_(info,a.id), col=info.map[a.field];
      if(row<2 || col===undefined) throw new Error('Không tìm thấy ID hoặc cột.');
      const current=info.values[row-1][col];
      if(String(current == null ? '' : current)!==String(a.expected == null ? '' : a.expected)) throw new Error('Giá trị hiện tại đã thay đổi; bỏ qua để tránh ghi đè.');
      info.sheet.getRange(row,col+1).setValue(a.value); sh.getRange(a.r,1).setValue('APPLIED'); done++;
    } catch(e) { sh.getRange(a.r,7).setValue('Không áp dụng: '+e.message); }
  });
  ui.alert('Hoàn tất: ' + done + '/' + approved.length + ' thay đổi. Bản sao lưu: Data_BAK_' + stamp + ', dData_BAK_' + stamp + '.');
}
const GP_ID_REVIEW_SHEET_ = 'CHUAN_HOA_ID';
const GP_ID_REVIEW_HEADERS_ = ['Sheet','Dòng','ID hiện tại','Họ tên','ID mới','Trạng thái','Phát hiện','Dấu vân tay'];

function isPositiveIntegerId_(value) {
  const id = cleanId(value);
  return /^[1-9]\d*$/.test(id) && Number.isSafeInteger(Number(id));
}

function idRowFingerprint_(values, formulas) {
  const payload = JSON.stringify({values: values, formulas: formulas});
  return Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, payload, Utilities.Charset.UTF_8)
    .map(function(b) { const v = (b < 0 ? b + 256 : b).toString(16); return v.length === 1 ? '0' + v : v; }).join('');
}

function getIdNormalizationSources_() {
  const data = readSheetObjects_('Data'), ddata = readSheetObjects_('dData');
  if (data.map.fid === undefined || data.map.mid === undefined || ddata.map.pid === undefined) {
    throw new Error('Thiếu một trong các cột Data.fid, Data.mid hoặc dData.pid; không thể bảo đảm cập nhật đủ liên kết.');
  }
  data.formulas = data.sheet.getDataRange().getFormulas();
  ddata.formulas = ddata.sheet.getDataRange().getFormulas();
  return [data, ddata];
}

function taoBangXemTruocChuanHoaID_V13() {
  const ss = SpreadsheetApp.getActiveSpreadsheet(), ui = SpreadsheetApp.getUi();
  if (ss.getSheetByName(GP_ID_REVIEW_SHEET_)) {
    ui.alert('Bảng ' + GP_ID_REVIEW_SHEET_ + ' đã tồn tại. Không ghi đè để tránh mất mapping đang duyệt; hãy hoàn tất rồi đổi tên hoặc xóa bảng đó trước khi tạo lượt mới.');
    return;
  }
  const sources = getIdNormalizationSources_(), all = [];
  sources.forEach(function(info) {
    info.rows.forEach(function(member) {
      if (cleanId(member.id) || cleanText(member.full_name)) all.push({info: info, member: member});
    });
  });
  const idCounts = Object.create(null), usedIds = Object.create(null);
  all.forEach(function(item) {
    const id = cleanId(item.member.id);
    if (id) {
      idCounts[id] = (idCounts[id] || 0) + 1;
      if (isPositiveIntegerId_(id)) usedIds[id] = true;
    }
  });
  const nextIds = {Data: 0, dData: 4999};
  all.forEach(function(item) {
    const id = cleanId(item.member.id), sheetName = item.info.sheet.getName();
    if (isPositiveIntegerId_(id)) nextIds[sheetName] = Math.max(nextIds[sheetName], Number(id));
  });
  const rows = all.map(function(item) {
    const info = item.info, member = item.member, id = cleanId(member.id);
    const sheetName = info.sheet.getName();
    const duplicate = id && idCounts[id] > 1;
    const valid = isPositiveIntegerId_(id);
    let proposed = id, status = 'KEEP', issue = '';
    if (duplicate) {
      proposed = '';
      status = 'REVIEW';
      issue = 'ID trùng (' + idCounts[id] + ' bản ghi); không thể tự xác định tham chiếu cần đổi.';
    } else if (!valid) {
      let nextId = nextIds[sheetName];
      do {
        nextId++;
        if (!Number.isSafeInteger(nextId)) throw new Error('Không thể tạo ID gợi ý an toàn; hãy nhập ID mới thủ công.');
      } while (usedIds[String(nextId)]);
      proposed = nextId;
      usedIds[String(nextId)] = true;
      nextIds[sheetName] = nextId;
      status = 'REVIEW';
      issue = id ? 'ID hiện tại không phải số nguyên dương.' : 'Thiếu ID.';
    }
    const sourceRow = member._row - 1;
    return [
      info.sheet.getName(), member._row, id, cleanText(member.full_name), proposed, status, issue,
      idRowFingerprint_(info.values[sourceRow], info.formulas[sourceRow])
    ];
  });
  const review = ss.insertSheet(GP_ID_REVIEW_SHEET_);
  review.getRange(1, 1, 1, GP_ID_REVIEW_HEADERS_.length).setValues([GP_ID_REVIEW_HEADERS_])
    .setFontWeight('bold').setBackground('#1f4e78').setFontColor('#ffffff');
  if (rows.length) review.getRange(2, 1, rows.length, GP_ID_REVIEW_HEADERS_.length).setValues(rows);
  review.setFrozenRows(1);
  review.autoResizeColumns(1, GP_ID_REVIEW_HEADERS_.length - 1);
  review.hideColumns(GP_ID_REVIEW_HEADERS_.length);
  ss.setActiveSheet(review);
  ui.alert('Đã tạo bảng xem trước. Sửa cột “ID mới” cho từng bản ghi cần đổi và đặt “Trạng thái” thành APPROVED. ID trùng phải được xử lý thủ công trước; hệ thống sẽ không đoán quan hệ nào thuộc bản ghi trùng.');
}

function buildIdNormalizationPlan_(review, sources) {
  const values = review.getDataRange().getValues(), headers = values[0].map(normalizeHeader_), ix = {};
  headers.forEach(function(header, i) { if (ix[header] === undefined) ix[header] = i; });
  const required = ['sheet','dong','id_hien_tai','ho_ten','id_moi','trang_thai','dau_van_tay'];
  required.forEach(function(key) { if (ix[key] === undefined) throw new Error('Bảng duyệt thiếu cột ' + key + '.'); });

  const sourceByRow = Object.create(null), allRecords = [], idCounts = Object.create(null);
  sources.forEach(function(info) {
    info.rows.forEach(function(member) {
      const record = {info: info, member: member, id: cleanId(member.id)};
      sourceByRow[info.sheet.getName() + '|' + member._row] = record;
      allRecords.push(record);
      if (record.id) idCounts[record.id] = (idCounts[record.id] || 0) + 1;
    });
  });
  const approved = [], mapping = Object.create(null), approvedSourceRows = Object.create(null);
  for (let r = 1; r < values.length; r++) {
    if (String(values[r][ix.trang_thai] || '').trim().toUpperCase() !== 'APPROVED') continue;
    const sheetName = String(values[r][ix.sheet] || '').trim(), row = Number(values[r][ix.dong]);
    if (!['Data','dData'].includes(sheetName) || !Number.isInteger(row) || row < 2) throw new Error('Dòng ' + (r + 1) + ': sheet hoặc số dòng nguồn không hợp lệ.');
    const record = sourceByRow[sheetName + '|' + row];
    if (!record) throw new Error('Dòng ' + (r + 1) + ': không tìm thấy bản ghi nguồn; hãy tạo lại bảng xem trước.');
    const currentId = cleanId(values[r][ix.id_hien_tai]);
    const name = cleanText(values[r][ix.ho_ten]);
    const fingerprint = String(values[r][ix.dau_van_tay] || '');
    const rowIndex = row - 1;
    if (record.id !== currentId || cleanText(record.member.full_name) !== name ||
        idRowFingerprint_(record.info.values[rowIndex], record.info.formulas[rowIndex]) !== fingerprint) {
      throw new Error('Dòng ' + (r + 1) + ': dữ liệu nguồn đã thay đổi kể từ khi tạo bảng xem trước; hãy tạo bảng mới.');
    }
    const newId = cleanId(values[r][ix.id_moi]);
    if (!isPositiveIntegerId_(newId)) throw new Error('Dòng ' + (r + 1) + ': ID mới phải là số nguyên dương an toàn.');
    if (currentId === newId) continue;
    const sourceKey = sheetName + '|' + row;
    if (approvedSourceRows[sourceKey]) throw new Error('Bản ghi ' + sheetName + ' dòng ' + row + ' được duyệt nhiều lần.');
    approvedSourceRows[sourceKey] = true;
    if (currentId && idCounts[currentId] !== 1) {
      throw new Error('ID hiện tại ' + currentId + ' không duy nhất trong Data/dData; không thể cập nhật tham chiếu an toàn. Hãy xử lý trùng thủ công trước.');
    }
    if (currentId && Object.prototype.hasOwnProperty.call(mapping, currentId)) throw new Error('Có nhiều mapping cho ID hiện tại ' + currentId + '.');
    const approvedItem = {reviewRow: r + 1, record: record, oldId: currentId, newId: newId};
    approved.push(approvedItem);
    if (currentId) mapping[currentId] = newId;
  }
  if (!approved.length) throw new Error('Không có mapping ID nào cần áp dụng. Đặt APPROVED cho dòng muốn đổi.');

  const finalIds = Object.create(null), selectedByRow = Object.create(null);
  approved.forEach(function(item) {
    selectedByRow[item.record.info.sheet.getName() + '|' + item.record.member._row] = item;
  });
  allRecords.forEach(function(record) {
    const selected = selectedByRow[record.info.sheet.getName() + '|' + record.member._row];
    const finalId = selected ? selected.newId : record.id;
    if (finalId) finalIds[finalId] = (finalIds[finalId] || 0) + 1;
  });
  approved.forEach(function(item) {
    if (finalIds[item.newId] !== 1) throw new Error('ID mới ' + item.newId + ' sẽ bị trùng sau khi áp dụng; chọn ID khác.');
  });

  const idUpdates = [], referenceUpdates = [];
  approved.forEach(function(item) {
    const info = item.record.info, member = item.record.member, row = member._row;
    const idColumn = info.map.id;
    if (info.formulas[row - 1][idColumn]) throw new Error(info.sheet.getName() + ' dòng ' + row + ': ô ID là công thức, không thể ghi an toàn.');
    idUpdates.push({sheet: info.sheet.getName(), row: row, column: idColumn + 1, oldId: item.oldId, newId: item.newId, reviewRow: item.reviewRow});
  });
  sources.forEach(function(info) {
    const fields = info.sheet.getName() === 'Data' ? ['fid','mid'] : ['pid'];
    fields.forEach(function(field) {
      const column = info.map[field];
      info.rows.forEach(function(member) {
        const row = member._row, oldId = cleanId(info.values[row - 1][column]);
        if (!oldId || !Object.prototype.hasOwnProperty.call(mapping, oldId)) return;
        if (info.formulas[row - 1][column]) throw new Error(info.sheet.getName() + ' dòng ' + row + ', cột ' + field + ' là công thức; không thể cập nhật an toàn.');
        referenceUpdates.push({sheet: info.sheet.getName(), row: row, column: column + 1, field: field, oldId: oldId, newId: mapping[oldId]});
      });
    });
  });
  return {approved: approved, idUpdates: idUpdates, referenceUpdates: referenceUpdates, statusColumn: ix.trang_thai + 1};
}

function createIdNormalizationBackups_(ss, stamp) {
  const names = [];
  ['Data','dData'].forEach(function(sheetName) {
    const base = sheetName + '_ID_BAK_' + stamp;
    let name = base, suffix = 1;
    while (ss.getSheetByName(name)) { name = base + '_' + suffix; suffix++; }
    getSheet_(sheetName).copyTo(ss).setName(name);
    names.push(name);
  });
  return names;
}

function resetID_ToanBo_V11() {
  const ss = SpreadsheetApp.getActiveSpreadsheet(), ui = SpreadsheetApp.getUi();
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    const sources = getIdNormalizationSources_();
    const data = sources[0];
    ['generation','branch','order'].forEach(function(field) {
      if (data.map[field] === undefined) throw new Error('Sheet Data thiếu cột ' + field + '.');
    });

    const oldIdCounts = Object.create(null);
    sources.forEach(function(info) {
      info.rows.forEach(function(member) {
        const id = cleanId(member.id);
        if (id) oldIdCounts[id] = (oldIdCounts[id] || 0) + 1;
      });
    });
    Object.keys(oldIdCounts).forEach(function(id) {
      if (oldIdCounts[id] > 1) throw new Error('ID hiện tại ' + id + ' bị trùng; cần xử lý trùng trước khi chuẩn hóa.');
    });

    const branchOrder = ['Đầu họ','Phái Nhất','Phái Nhì','Phái Ba','Phái Bốn'];
    function numberOrLast(value) {
      const number = parseInt(value, 10);
      return Number.isNaN(number) ? 9999 : number;
    }
    function compareMembers(a, b) {
      const generationA = numberOrLast(a.generation || a.doi);
      const generationB = numberOrLast(b.generation || b.doi);
      if (generationA !== generationB) return generationA - generationB;

      const branchA = String(a.branch || a.phai || a.chi || 'Đầu họ').trim();
      const branchB = String(b.branch || b.phai || b.chi || 'Đầu họ').trim();
      if (branchA !== branchB) {
        const indexA = branchOrder.indexOf(branchA), indexB = branchOrder.indexOf(branchB);
        if (indexA !== -1 && indexB !== -1) return indexA - indexB;
        if (indexA !== -1) return -1;
        if (indexB !== -1) return 1;
        return branchA.localeCompare(branchB);
      }

      const orderA = numberOrLast(a.order || a.stt || a.thu_tu || a.sap_xep || 9999);
      const orderB = numberOrLast(b.order || b.stt || b.thu_tu || b.sap_xep || 9999);
      if (orderA !== orderB) return orderA - orderB;
      return (parseInt(a.id || a.ma_thanh_vien, 10) || 0) -
        (parseInt(b.id || b.ma_thanh_vien, 10) || 0);
    }

    const dataRows = data.rows.filter(function(member) { return cleanText(member.full_name); });
    const unnamedDataRows = data.rows.filter(function(member) { return !cleanText(member.full_name); });
    dataRows.sort(compareMembers);
    const orderedDataRows = dataRows.concat(unnamedDataRows);
    const ddata = sources[1], ddataRows = ddata.rows.filter(function(member) { return cleanText(member.full_name); });
    const unnamedDdataRows = ddata.rows.filter(function(member) { return !cleanText(member.full_name); });
    const orderedDdataRows = ddataRows.concat(unnamedDdataRows);
    const mapping = Object.create(null);

    function copyRow(info, member) {
      const rowIndex = member._row - 1, row = info.values[rowIndex].slice();
      info.formulas[rowIndex].forEach(function(formula, column) {
        if (formula) row[column] = formula;
      });
      return row;
    }

    let dataIndex = 0;
    const dataValues = orderedDataRows.map(function(member) {
      const row = copyRow(data, member);
      if (!cleanText(member.full_name)) return row;
      const oldId = cleanId(member.id), newId = String(++dataIndex);
      if (oldId) {
        mapping[oldId] = newId;
        row[data.map.id] = Number(newId);
      }
      return row;
    });
    let ddataIndex = 0;
    const ddataValues = orderedDdataRows.map(function(member) {
      const row = copyRow(ddata, member);
      if (!cleanText(member.full_name)) return row;
      const oldId = cleanId(member.id), newId = String(5001 + ddataIndex++);
      if (oldId) {
        mapping[oldId] = newId;
        row[ddata.map.id] = Number(newId);
      }
      return row;
    });

    const output = [{info: data, rows: dataValues}, {info: ddata, rows: ddataValues}];
    output.forEach(function(item) {
      const info = item.info;
      const fields = info.sheet.getName() === 'Data' ? ['fid','mid'] : ['pid'];
      fields.forEach(function(field) {
        const column = info.map[field];
        item.rows.forEach(function(row) {
          const oldId = cleanId(row[column]);
          if (!oldId || !Object.prototype.hasOwnProperty.call(mapping, oldId) || mapping[oldId] === oldId) return;
          row[column] = Number(mapping[oldId]);
        });
      });
    });

    if (dataValues.length) data.sheet.getRange(2, 1, dataValues.length, dataValues[0].length).setValues(dataValues);
    if (ddataValues.length) ddata.sheet.getRange(2, 1, ddataValues.length, ddataValues[0].length).setValues(ddataValues);
    ss.toast('Đã sắp xếp theo đời, phái, thứ tự và chuẩn hóa ID.');
  } catch (e) {
    ui.alert('Không thể chuẩn hóa ID: ' + e.message);
    throw e;
  } finally {
    lock.releaseLock();
  }
}

function apDungChuanHoaID_V13() {
  const ss = SpreadsheetApp.getActiveSpreadsheet(), ui = SpreadsheetApp.getUi();
  const review = ss.getSheetByName(GP_ID_REVIEW_SHEET_);
  if (!review || review.getLastRow() < 2) {
    taoBangXemTruocChuanHoaID_V13();
    return;
  }
  let initialPlan;
  try {
    initialPlan = buildIdNormalizationPlan_(review, getIdNormalizationSources_());
  } catch (e) {
    ui.alert('Không thể chuẩn hóa ID: ' + e.message);
    return;
  }
  const initialSignature = JSON.stringify({
    ids: initialPlan.idUpdates.map(function(x) { return [x.sheet,x.row,x.oldId,x.newId]; }),
    refs: initialPlan.referenceUpdates.map(function(x) { return [x.sheet,x.row,x.field,x.oldId,x.newId]; })
  });
  if (ui.alert('XÁC NHẬN CHUẨN HÓA ID',
    'Sẽ đổi ' + initialPlan.idUpdates.length + ' ID và cập nhật ' + initialPlan.referenceUpdates.length +
      ' tham chiếu fid/mid/pid trong Data/dData. Hệ thống sao lưu đầy đủ hai sheet trước khi ghi. Không cập nhật ID/tham chiếu nằm ngoài hai sheet này. Tiếp tục?',
    ui.ButtonSet.YES_NO) !== ui.Button.YES) return;

  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  let backupNames = [], writesStarted = false;
  try {
    const currentReview = ss.getSheetByName(GP_ID_REVIEW_SHEET_);
    if (!currentReview) throw new Error('Không tìm thấy bảng duyệt ID.');
    const plan = buildIdNormalizationPlan_(currentReview, getIdNormalizationSources_());
    const signature = JSON.stringify({
      ids: plan.idUpdates.map(function(x) { return [x.sheet,x.row,x.oldId,x.newId]; }),
      refs: plan.referenceUpdates.map(function(x) { return [x.sheet,x.row,x.field,x.oldId,x.newId]; })
    });
    if (signature !== initialSignature) throw new Error('Dữ liệu hoặc mapping đã thay đổi sau khi xác nhận; hãy rà soát và xác nhận lại.');
    const stamp = Utilities.formatDate(new Date(), ss.getSpreadsheetTimeZone(), 'yyyyMMdd_HHmmss');
    backupNames = createIdNormalizationBackups_(ss, stamp);
    writesStarted = true;
    plan.idUpdates.forEach(function(update) {
      getSheet_(update.sheet).getRange(update.row, update.column).setValue(Number(update.newId));
    });
    plan.referenceUpdates.forEach(function(update) {
      getSheet_(update.sheet).getRange(update.row, update.column).setValue(Number(update.newId));
    });
    const verifiedSources = getIdNormalizationSources_(), verifiedBySheet = {};
    verifiedSources.forEach(function(info) { verifiedBySheet[info.sheet.getName()] = info; });
    plan.idUpdates.concat(plan.referenceUpdates).forEach(function(update) {
      const info = verifiedBySheet[update.sheet];
      if (cleanId(info.values[update.row - 1][update.column - 1]) !== update.newId) {
        throw new Error(update.sheet + ' dòng ' + update.row + ': xác minh sau khi ghi không khớp.');
      }
    });
    plan.approved.forEach(function(item) { currentReview.getRange(item.reviewRow, plan.statusColumn).setValue('APPLIED'); });
    ui.alert('Chuẩn hóa ID hoàn tất.\nĐã đổi ' + plan.idUpdates.length + ' ID, cập nhật ' + plan.referenceUpdates.length +
      ' tham chiếu.\nBản sao lưu: ' + backupNames.join(', ') +
      '. Các tham chiếu ngoài Data/dData cần được kiểm tra riêng.');
  } catch (e) {
    ui.alert((writesStarted
      ? 'Có lỗi trong lúc ghi. Không tiếp tục chỉnh sửa; dùng bản sao lưu để khôi phục nếu cần: ' + backupNames.join(', ') + '. '
      : 'Không có dữ liệu nào được ghi. ') + e.message);
    throw e;
  } finally {
    lock.releaseLock();
  }
}

function exportGedcomUniversal() {
  const d=readSheetObjects_('Data').rows, dd=readSheetObjects_('dData').rows, people={};
  d.concat(dd).forEach(function(m){const id=cleanId(m.id); if(id && !people[id]) people[id]={name:cleanText(m.full_name),sex:normalizeGender_(m.gender),famc:[],fams:[]};});
  const fams={};
  function fam(key, husband, wife) { if(!fams[key]) fams[key]={h:husband||'',w:wife||'',children:[]}; return fams[key]; }
  d.forEach(function(m){const id=cleanId(m.id), fid=cleanId(m.fid), mid=cleanId(m.mid); if(!id || (!fid&&!mid)) return; const validFid=people[fid]?fid:'', validMid=people[mid]?mid:'', key='F_'+(validFid||'0')+'_'+(validMid||'0'), f=fam(key,validFid,validMid); if(!f.children.includes(id)) f.children.push(id); if(people[id]&&!people[id].famc.includes(key)) people[id].famc.push(key); [fid,mid].forEach(function(p){if(people[p]&&!people[p].fams.includes(key)) people[p].fams.push(key);}); });
  dd.forEach(function(m){const sid=cleanId(m.id), pid=cleanId(m.pid); if(!sid||!pid||!people[sid]||!people[pid]) return; const s=people[sid].sex, p=people[pid].sex; let h, w; if (s==='M' || (s==='U' && p==='F')) { h=sid; w=pid; } else { h=pid; w=sid; } const key='F_'+h+'_'+w; fam(key,h,w); [sid,pid].forEach(function(x){if(people[x]&&!people[x].fams.includes(key)) people[x].fams.push(key);}); });
  let out='0 HEAD\n1 SOUR LE_CONG_FAMILY\n1 CHAR UTF-8\n1 GEDC\n2 VERS 5.5.1\n';
  Object.keys(people).forEach(function(id){const p=people[id];out+='0 @I'+id+'@ INDI\n1 NAME '+p.name.replace(/\//g,'\\/')+'\n';if(p.sex!=='U')out+='1 SEX '+p.sex+'\n';p.famc.forEach(function(k){out+='1 FAMC @'+k+'@\n';});p.fams.forEach(function(k){out+='1 FAMS @'+k+'@\n';});});
  Object.keys(fams).forEach(function(k){const f=fams[k];out+='0 @'+k+'@ FAM\n';if(f.h)out+='1 HUSB @I'+f.h+'@\n';if(f.w)out+='1 WIFE @I'+f.w+'@\n';f.children.forEach(function(id){out+='1 CHIL @I'+id+'@\n';});});
  out+='0 TRLR'; createExportFile_('GiaPha_LeCong.ged',out,MimeType.PLAIN_TEXT);
}
function exportForBalkan_FullNames() {
  const d=readSheetObjects_('Data').rows, dd=readSheetObjects_('dData').rows, names={};
  d.concat(dd).forEach(function(m){const id=cleanId(m.id);if(id)names[id]=cleanText(m.full_name);});
  const rows=[['id','pids','name','gender','tags','parent_name','spouse_name']];
  d.forEach(function(m){const id=cleanId(m.id);if(!id)return;const fid=cleanId(m.fid),mid=cleanId(m.mid),pids=[fid,mid].filter(function(x){return x && names[x];}).join(' ');const spouses=dd.filter(function(s){return cleanId(s.pid)===id;}).map(function(s){return cleanText(s.full_name);}).join(' & ');rows.push([id,pids,cleanText(m.full_name),genderLabel_(m.gender),'', [names[fid],names[mid]].filter(Boolean).join(' & '),spouses]);});
  dd.forEach(function(m){const id=cleanId(m.id),pid=cleanId(m.pid);if(!id)return;rows.push([id,pid,cleanText(m.full_name),genderLabel_(m.gender),'partner',names[pid]||'','']);});
  createExportFile_('GiaPha_Balkan.csv',rowsToCsv_(rows),MimeType.CSV);
}
function exportCSV_Banchuan() {
  const d=readSheetObjects_('Data').rows, dd=readSheetObjects_('dData').rows, nameMap={};
  d.concat(dd).forEach(function(m){nameMap[cleanId(m.id)]=cleanText(m.full_name);});
  const headers=['id','full_name','gender','fid','mid','pid','birth_date','death_date','is_live','branch','generation','order','phone','address','job','note','image','desc'];
  const rows=[headers];
  d.forEach(function(m){rows.push(headers.map(function(k){
    if(k==='pid')return dd.filter(function(s){return cleanId(s.pid)===cleanId(m.id);}).map(function(s){return cleanId(s.id);}).join(';');
    if(k==='gender')return genderVietnamese_(m.gender);
    if(k==='desc')return [cleanId(m.fid)?'Con của '+((nameMap[cleanId(m.fid)] || cleanId(m.fid))):'',cleanId(m.mid)?' và '+(nameMap[cleanId(m.mid)] || cleanId(m.mid)): ''].join('');
    return m[k] == null ? '' : m[k];
  }));});
  dd.forEach(function(m){rows.push(headers.map(function(k){
    if(k==='fid'||k==='mid')return '';
    if(k==='pid')return cleanId(m.pid);
    if(k==='gender')return genderVietnamese_(m.gender);
    if(k==='note' && !m[k])return 'Phối ngẫu';
    if(k==='desc')return 'Vợ/Chồng của '+(nameMap[cleanId(m.pid)] || cleanId(m.pid));
    return m[k] == null ? '' : m[k];
  }));});
  createExportFile_('GiaPha_LeCong_BanChuan.csv',rowsToCsv_(rows),MimeType.CSV);
}
function generateFullGiaPhaXML() {
  const d=readSheetObjects_('Data').rows, dd=readSheetObjects_('dData').rows, all=d.concat(dd);
  let xml='<?xml version="1.0" encoding="UTF-8"?>\n<nodes>\n';
  all.forEach(function(m){const id=cleanId(m.id);if(!id)return;const attrs={id:id,name:cleanText(m.full_name),gender:genderLabel_(m.gender),fid:cleanId(m.fid),mid:cleanId(m.mid),pids:cleanId(m.pid)};xml+='  <node';Object.keys(attrs).forEach(function(k){if(attrs[k])xml+=' '+k+'="'+escapeXml_(attrs[k])+'"';});xml+='/>'+'\n';});
  xml+='</nodes>'; createExportFile_('GiaPha_LeCong.xml',xml,'application/xml');
}
function genderLabel_(v) { const g=normalizeGender_(v); return g==='M'?'male':g==='F'?'female':''; }
function genderVietnamese_(v) { const g=normalizeGender_(v); return g==='M'?'Nam':g==='F'?'Nữ':''; }
function escapeXml_(v) { return String(v == null ? '' : v).replace(/[<>&"']/g,function(c){return {'<':'&lt;','>':'&gt;','&':'&amp;','"':'&quot;',"'":'&apos;'}[c];}); }
function rowsToCsv_(rows) { return '\uFEFF'+rows.map(function(r){return r.map(function(v){return '"'+String(v == null ? '' : v).replace(/"/g,'""')+'"';}).join(',');}).join('\r\n'); }
function createExportFile_(name, content, mime) { const file=DriveApp.createFile(name,content,mime); SpreadsheetApp.getUi().alert('Đã xuất tệp: '+name+'\n'+file.getUrl()); return file.getUrl(); }

// Tên hàm cũ được giữ để các macro/menu cũ không bị lỗi.
function kiemTraToanBoGiaPha_V11() { return kiemTraToanBoGiaPha_V13(); }
