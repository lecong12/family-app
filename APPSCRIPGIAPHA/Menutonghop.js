/**
 * GIA PHẢ HỌ LÊ CÔNG – TOOLS V14
 * Tất cả cột được xác định theo header; không suy đoán giới tính từ ID.
 */
function onOpen() {
  SpreadsheetApp.getUi().createMenu('🌳 Quản lý gia phả V14')
    .addItem('1. Kiểm toán và tự sửa an toàn', 'kiemTraVaTuSuaAnToan_V14')
    .addSeparator()
    .addItem('2. Tô màu dòng bất thường', 'toMauBatThuongGiaPha_V14')
    .addItem('3. Kiểm tra và cập nhật lại check_pid', 'dongBoToanBoHeThong_V14')
    .addSeparator()
    .addItem('4. Xuất GEDCOM', 'exportGedcomUniversal')
    .addItem('5. Xuất CSV Balkan', 'exportForBalkan_FullNames')
    .addItem('6. Xuất CSV bản chuẩn', 'exportCSV_Banchuan')
    .addItem('7. Xuất XML', 'generateFullGiaPhaXML')
    .addSeparator()
    .addItem('8. Chuẩn hóa ID tự động', 'resetID_ToanBo_V14')
    .addSeparator()
    .addItem('9. Xuất GEDCOM cho tree-V3', 'exportGedcom551_V3')
    .addItem('10. Xuất CSV cho tree-V3', 'exportCsvV3')
    .addToUi();
}

function cleanNameSimple(t) { return normalizeHeader_(t).replace(/_/g, ''); }
function chuanHoaGender(t) { return normalizeGender_(t); }

function kiemTraToanBoGiaPha_V14(options) {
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

function kiemTraVaTuSuaAnToan_V14() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const data = readSheetObjects_('Data'), spouses = readSheetObjects_('dData');
  let skipReason = '', syncResult = null;
  const missingColumns = [];
  if (data.map.check_pid === undefined) missingColumns.push('Data.check_pid');
  if (spouses.map.pid === undefined) missingColumns.push('dData.pid');
  if (spouses.map.check_pid === undefined) missingColumns.push('dData.check_pid');
  if (missingColumns.length) {
    skipReason = 'Thiếu cột ' + missingColumns.join(', ') + '.';
  } else {
    const seenIds = Object.create(null), duplicateIds = [];
    data.rows.forEach(function(member) {
      const id = cleanId(member.id);
      if (!id) return;
      if (seenIds[id]) duplicateIds.push(id);
      else seenIds[id] = true;
    });
    if (duplicateIds.length) {
      skipReason = 'ID Data bị trùng: ' + Array.from(new Set(duplicateIds)).slice(0, 10).join(', ') + '.';
    } else {
      syncResult = dongBoToanBoHeThong_V14();
    }
  }

  const audit = kiemTraToanBoGiaPha_V14();
  const message = skipReason
    ? 'Đã kiểm toán ' + audit.count + ' phát hiện; bỏ qua tự cập nhật check_pid. ' + skipReason
    : 'Đã kiểm toán ' + audit.count + ' phát hiện và cập nhật ' +
      (syncResult.filled + syncResult.ddataFilled) + ' ô check_pid.';
  ss.toast(message);
  return {audit: audit, sync: syncResult, skippedReason: skipReason};
}

function normalizeName_(v) { return String(v || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/đ/g,'d').replace(/[^a-z0-9]/g,''); }

const GP_AUDIT_COLOR_STATE_SHEET_ = '_KIEM_TOAN_MAU_GOC_V14';
const GP_AUDIT_COLOR_LEGACY_STATE_SHEET_ = '_KIEM_TOAN_MAU_GOC_V13';
const GP_AUDIT_COLOR_HEADERS_ = ['Sheet','Dong','ID','Ho_ten','Nen_goc','Mau_danh_dau'];
const GP_AUDIT_LEVELS_ = {'LỖI': 4, 'CẢNH BÁO': 3, 'CẦN XÁC MINH': 2, 'THÔNG TIN': 1};
const GP_AUDIT_COLORS_ = {'LỖI': '#f4cccc', 'CẢNH BÁO': '#fce5cd', 'CẦN XÁC MINH': '#fff2cc', 'THÔNG TIN': '#d9ead3'};

function getAuditColorStateSheet_(ss) {
  let state = ss.getSheetByName(GP_AUDIT_COLOR_STATE_SHEET_);
  if (!state) {
    state = ss.getSheetByName(GP_AUDIT_COLOR_LEGACY_STATE_SHEET_);
    if (state) state.setName(GP_AUDIT_COLOR_STATE_SHEET_);
  }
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

function toMauBatThuongGiaPha_V14() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const state = getAuditColorStateSheet_(ss);
  const result = kiemTraToanBoGiaPha_V14({writeReport: false}), rowsBySheet = {Data: {}, dData: {}};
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

function dongBoToanBoHeThong_V14() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const data = readSheetObjects_('Data'), spouses = readSheetObjects_('dData');
  if (data.map.check_pid === undefined) throw new Error('Sheet Data không có cột check_pid.');
  if (spouses.map.pid === undefined) throw new Error('Sheet dData không có cột pid.');
  if (spouses.map.check_pid === undefined) throw new Error('Sheet dData không có cột check_pid.');

  const spouseByMember = {}, dataById = Object.create(null);
  const duplicateDataIds = [];
  data.rows.forEach(function(member) {
    const id = cleanId(member.id);
    if (!id) return;
    if (Object.prototype.hasOwnProperty.call(dataById, id)) duplicateDataIds.push(id);
    else dataById[id] = member;
  });
  if (duplicateDataIds.length) {
    throw new Error('Không thể cập nhật check_pid vì ID bị trùng trong Data: ' +
      Array.from(new Set(duplicateDataIds)).slice(0, 10).join(', ') + '.');
  }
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
  const dataWrites = [], dataColors = [];
  let filled = 0, replaced = 0;
  for (let i = 1; i < data.values.length; i++) {
    const memberId = cleanId(data.values[i][dataIdColumn]);
    const related = memberId ? spouseByMember[memberId] : null;
    const expectedName = related ? related.map(function(item) { return item.name; }).join(', ') : '';
    const existing = data.values[i][checkPidColumn];
    if (cleanText(existing)) replaced++;
    if (expectedName) filled++;
    dataWrites.push([expectedName]);
    const gender = related && related.length ? related[0].gender : '';
    dataColors.push([gender === 'F' ? '#FF1493' : gender === 'M' ? '#0000FF' : '#000000']);
  }
  if (dataWrites.length) {
    const range = data.sheet.getRange(2, checkPidColumn + 1, dataWrites.length, 1);
    range.setValues(dataWrites);
    range.setFontColors(dataColors);
  }

  const ddataWrites = [];
  let ddataFilled = 0;
  for (let i = 1; i < spouses.values.length; i++) {
    const pid = cleanId(spouses.values[i][ddataPidColumn]);
    const linkedMember = pid ? dataById[pid] : null;
    const expectedName = linkedMember ? cleanText(linkedMember.full_name) : '';
    if (expectedName) ddataFilled++;
    ddataWrites.push([expectedName]);
    if (cleanText(spouses.values[i][ddataCheckPidColumn])) replaced++;
  }
  if (ddataWrites.length) {
    spouses.sheet.getRange(2, ddataCheckPidColumn + 1, ddataWrites.length, 1).setValues(ddataWrites);
  }

  ss.toast('Đã kiểm tra lại toàn bộ check_pid: cập nhật ' + filled + ' ô Data, ' +
    ddataFilled + ' ô dData; xóa giá trị cũ ở các ô không còn liên kết. Công thức cũ trong hai cột đã được thay bằng kết quả kiểm tra.');
  return { filled: filled, preserved: 0, ddataFilled: ddataFilled, replaced: replaced };
}

function dongBoToanBoHeThong_V11() {
  return dongBoToanBoHeThong_V14();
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

function resetID_ToanBo_V14() {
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
      const text = String(value == null ? '' : value).trim();
      if (!text) return 9999;
      const number = Number(text);
      return Number.isFinite(number) ? number : 9999;
    }
    function firstMemberValue(member, fields, fallback) {
      for (let i = 0; i < fields.length; i++) {
        const value = member[fields[i]];
        if (value !== null && value !== undefined && String(value).trim() !== '') return value;
      }
      return fallback;
    }
    function compareIds(a, b) {
      if (!a) return b ? 1 : 0;
      if (!b) return -1;
      const numberA = Number(a), numberB = Number(b);
      if (Number.isFinite(numberA) && Number.isFinite(numberB) && numberA !== numberB) {
        return numberA - numberB;
      }
      return String(a).localeCompare(String(b));
    }
    function compareMembers(a, b) {
      const generationA = numberOrLast(firstMemberValue(a, ['generation','doi'], ''));
      const generationB = numberOrLast(firstMemberValue(b, ['generation','doi'], ''));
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

      const fidA = cleanId(a.fid), fidB = cleanId(b.fid);
      const fidOrder = compareIds(fidA, fidB);
      if (fidOrder !== 0) return fidOrder;

      const orderA = numberOrLast(firstMemberValue(a, ['order','stt','thu_tu','sap_xep'], ''));
      const orderB = numberOrLast(firstMemberValue(b, ['order','stt','thu_tu','sap_xep'], ''));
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

    // Cập nhật liên kết dựa trên GIÁ TRỊ GỐC của từng bản ghi, không đọc từ
    // dòng đã copy (copyRow có khôi phục công thức và có thể khiến cột tham chiếu
    // chứa chuỗi công thức thay vì ID thực tế).
    let updatedDataRefs = 0, updatedDdataRefs = 0;
    function remapReferences(info, orderedMembers, outputRows, fields) {
      fields.forEach(function(field) {
        const column = info.map[field];
        orderedMembers.forEach(function(member, index) {
          const oldRef = cleanId(member[field]);
          if (!oldRef || !Object.prototype.hasOwnProperty.call(mapping, oldRef)) return;
          const newRef = mapping[oldRef];
          if (oldRef === newRef) return;
          // Ghi ID mới dưới dạng giá trị để không giữ lại công thức tham chiếu ID cũ.
          outputRows[index][column] = Number(newRef);
          if (info.sheet.getName() === 'Data') updatedDataRefs++;
          else updatedDdataRefs++;
        });
      });
    }
    remapReferences(data, orderedDataRows, dataValues, ['fid','mid']);
    remapReferences(ddata, orderedDdataRows, ddataValues, ['pid']);

    // Kiểm tra trước khi ghi: mọi liên kết trỏ tới ID có trong mapping
    // phải mang ID mới tương ứng ở cả hai sheet.
    function verifyReferences(info, orderedMembers, outputRows, fields) {
      fields.forEach(function(field) {
        const column = info.map[field];
        orderedMembers.forEach(function(member, index) {
          const oldRef = cleanId(member[field]);
          if (!oldRef || !Object.prototype.hasOwnProperty.call(mapping, oldRef)) return;
          const expected = cleanId(mapping[oldRef]);
          const actual = cleanId(outputRows[index][column]);
          if (actual !== expected) {
            throw new Error('Không đồng bộ được ' + info.sheet.getName() + '.' + field +
              ' tại dòng dữ liệu ' + member._row + ': ID cũ ' + oldRef +
              ', cần đổi thành ' + expected + ' nhưng nhận được ' + actual + '.');
          }
        });
      });
    }
    verifyReferences(data, orderedDataRows, dataValues, ['fid','mid']);
    verifyReferences(ddata, orderedDdataRows, ddataValues, ['pid']);

    if (dataValues.length) data.sheet.getRange(2, 1, dataValues.length, dataValues[0].length).setValues(dataValues);
    if (ddataValues.length) ddata.sheet.getRange(2, 1, ddataValues.length, ddataValues[0].length).setValues(ddataValues);
    ss.toast('Đã chuẩn hóa ID và đồng bộ ' + updatedDataRefs +
      ' liên kết fid/mid trong Data, ' + updatedDdataRefs +
      ' liên kết pid trong dData.');
  } catch (e) {
    ui.alert('Không thể chuẩn hóa ID: ' + e.message);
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

// Preserve old Apps Script button/menu entry points while the project uses V14.
function kiemTraToanBoGiaPha_V13(options) { return kiemTraToanBoGiaPha_V14(options); }
function kiemTraVaTuSuaAnToan_V13() { return kiemTraVaTuSuaAnToan_V14(); }
function toMauBatThuongGiaPha_V13() { return toMauBatThuongGiaPha_V14(); }
function dongBoToanBoHeThong_V13() { return dongBoToanBoHeThong_V14(); }
function resetID_ToanBo_V13() { return resetID_ToanBo_V14(); }
function kiemTraToanBoGiaPha_V11() { return kiemTraToanBoGiaPha_V14(); }
