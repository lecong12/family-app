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
    .addItem('4. Kiểm tra liên kết (giữ nguyên check_pid)', 'dongBoToanBoHeThong_V11')
    .addSeparator()
    .addItem('5. Xuất GEDCOM', 'exportGedcomUniversal')
    .addItem('6. Xuất CSV Balkan', 'exportForBalkan_FullNames')
    .addItem('7. Xuất CSV bản chuẩn', 'exportCSV_Banchuan')
    .addItem('8. Xuất XML', 'generateFullGiaPhaXML')
    .addSeparator()
    .addItem('Thông tin về chuẩn hóa ID (đang khóa an toàn)', 'thongBaoKhoaResetID_V13')
    .addToUi();
}

function cleanNameSimple(t) { return normalizeHeader_(t).replace(/_/g, ''); }
function chuanHoaGender(t) { return normalizeGender_(t); }

function kiemTraToanBoGiaPha_V13() {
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
    } else if (src === 'dData') {
      const pid = cleanId(m.pid);
      if (pid && !byId[pid]) add('LỖI', src, m._row, m, 'pid', pid, 'Không tìm thấy người phối ngẫu được tham chiếu', 'Kiểm tra PID; không tự tạo người mới.');
      if (pid && pid === id) add('LỖI', src, m._row, m, 'pid', pid, 'Thành viên tự tham chiếu phối ngẫu', 'Sửa PID sau khi xác minh.');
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
      const sample = list[0].member;
      add('THÔNG TIN', 'Data', sample._row, sample, 'order', n, 'Dãy thứ tự con có khoảng trống ở nhóm FID/MID ' + key, 'Có thể do lược bỏ hoặc quy ước gia phả; cần xác minh, không tự điền.');
    }
  });

  const headers = ['Mức độ','Sheet','Dòng','ID','Họ tên','Trường','Giá trị hiện tại','Phát hiện','Đề nghị xử lý'];
  let report = ss.getSheetByName('KIEM_TOAN'); if (!report) report = ss.insertSheet('KIEM_TOAN');
  report.clearContents();
  report.getRange(1,1,1,headers.length).setValues([headers]);
  report.getRange(2,1,1,headers.length).merge();
  report.getRange(2,1).setValue('Thời điểm kiểm toán: ' + Utilities.formatDate(new Date(), ss.getSpreadsheetTimeZone(), 'dd/MM/yyyy HH:mm:ss') + ' | Tổng phát hiện: ' + issues.length + ' | Chỉ báo cáo, không tự sửa dữ liệu.');
  if (issues.length) report.getRange(3,1,issues.length,headers.length).setValues(issues);
  report.setFrozenRows(2); report.getRange(1,1,1,headers.length).setFontWeight('bold').setBackground('#1f4e78').setFontColor('#ffffff');
  report.autoResizeColumns(1, headers.length); report.setColumnWidth(8, 360); report.setColumnWidth(9, 360);
  if (issues.length) {
    const colors = issues.map(function(r){ return [r[0] === 'LỖI' ? '#f4cccc' : r[0] === 'CẢNH BÁO' ? '#fce5cd' : r[0] === 'CẦN XÁC MINH' ? '#fff2cc' : '#d9ead3']; });
    report.getRange(3,1,issues.length,1).setBackgrounds(colors);
    report.getRange(3,1,issues.length,headers.length).setWrap(true).setVerticalAlignment('top');
  }
  ss.setActiveSheet(report); ss.toast('Kiểm toán hoàn tất: ' + issues.length + ' phát hiện. Dữ liệu gốc không bị thay đổi.');
  return { count: issues.length };
}
function normalizeName_(v) { return String(v || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/đ/g,'d').replace(/[^a-z0-9]/g,''); }

function dongBoToanBoHeThong_V11() {
  // check_pid chứa thông tin lịch sử/tên gọi; không được ghi đè tự động.
  kiemTraToanBoGiaPha_V13();
  SpreadsheetApp.getActiveSpreadsheet().toast('Đã chạy kiểm toán. Trường check_pid được giữ nguyên để tránh ghi đè ghi chép lịch sử.');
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
function thongBaoKhoaResetID_V13() {
  SpreadsheetApp.getUi().alert('Chức năng chuẩn hóa ID đang được khóa an toàn. Việc đánh lại ID có thể làm đứt liên kết với gia phả, hình ảnh, hồ sơ và các ứng dụng khác. Chỉ mở lại sau khi có bảng ánh xạ ID cũ–mới, kiểm thử và sao lưu đầy đủ.');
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
function resetID_ToanBo_V11() { return thongBaoKhoaResetID_V13(); }
