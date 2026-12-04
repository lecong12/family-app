/**
 * GIA PHẢ HỌ LÊ CÔNG – SERVER CORE V14
 * Tương thích header thực tế: Data (21 cột), dData (19 cột).
 * Không dùng vị trí cột cố định; mọi thao tác tra cột theo tên tiêu đề.
 */
const GP_CONFIG = Object.freeze({
  DATA: 'Data', DDATA: 'dData', USERS: 'Users', SESSION_PREFIX: 'gp_session_',
  SESSION_TTL: 21600, PRIVATE_FIELDS: ['phone', 'address', 'biography', 'user', 'timestamp']
});

function doGet() {
  return HtmlService.createTemplateFromFile('index').evaluate()
    .setTitle('Hệ Thống Gia Phả Họ Lê Công')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1');
}

function include(filename) {
  try { return HtmlService.createHtmlOutputFromFile(filename).getContent(); }
  catch (e) { return '<div class="alert alert-danger">Không tải được thành phần giao diện: ' + escapeHtml_(filename) + '</div>'; }
}

function normalizeHeader_(value) {
  return String(value == null ? '' : value).trim().toLowerCase()
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd').replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
}
function getHeaderMap_(sheet) {
  if (!sheet || sheet.getLastColumn() < 1) throw new Error('Sheet không có tiêu đề.');
  const headers = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getDisplayValues()[0];
  const map = {};
  headers.forEach((h, i) => { const k = normalizeHeader_(h); if (k && map[k] === undefined) map[k] = i; });
  if (map.id === undefined || map.full_name === undefined) throw new Error('Sheet ' + sheet.getName() + ' thiếu cột id hoặc full_name.');
  return { headers: headers, map: map };
}
function getSheet_(name) {
  const sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(name);
  if (!sh) throw new Error('Không tìm thấy sheet ' + name + '.');
  return sh;
}
function readSheetObjects_(sheetName) {
  const sheet = getSheet_(sheetName), hm = getHeaderMap_(sheet);
  const values = sheet.getDataRange().getValues();
  const rows = [];
  for (let r = 1; r < values.length; r++) {
    const obj = {};
    hm.headers.forEach((header, c) => {
      const key = normalizeHeader_(header);
      if (!key) return;
      let value = values[r][c];
      if (value instanceof Date) value = Utilities.formatDate(value, SpreadsheetApp.getActive().getSpreadsheetTimeZone(), 'yyyy-MM-dd');
      obj[key] = value == null ? '' : value;
    });
    obj.data_source = sheetName;
    obj._row = r + 1;
    rows.push(obj);
  }
  return { sheet: sheet, headers: hm.headers, map: hm.map, rows: rows, values: values };
}
function cleanId(val) {
  if (val === null || val === undefined || val === '') return '';
  const s = String(val).trim();
  if (!s) return '';
  return s.replace(/\.0+$/, '');
}
function cleanText(text) { return String(text == null ? '' : text).replace(/[\r\n\t]/g, ' ').trim(); }
function normalizeGender_(value) {
  const g = String(value == null ? '' : value).trim().toLowerCase();
  if (['nam','male','m','trai','man'].indexOf(g) >= 0) return 'M';
  if (['nữ','nu','female','f','gái','woman'].indexOf(g) >= 0) return 'F';
  return 'U';
}
function escapeHtml_(value) {
  return String(value == null ? '' : value).replace(/[&<>"']/g, function(c) {
    return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];
  });
}

/** Public view is read-only; sensitive contact/biography fields are returned only to a valid session. */
function getSheetData(sessionToken) {
  const session = getSession_(sessionToken, false);
  const all = readSheetObjects_(GP_CONFIG.DATA).rows.concat(readSheetObjects_(GP_CONFIG.DDATA).rows);
  if (!session) all.forEach(function(m) { GP_CONFIG.PRIVATE_FIELDS.forEach(function(k) { if (Object.prototype.hasOwnProperty.call(m, k)) m[k] = ''; }); });
  all.forEach(function(m) { delete m._row; });
  return all;
}

function checkLogin(username, password) {
  const u = String(username || '').trim().toLowerCase();
  const p = String(password == null ? '' : password).trim();
  if (!u || !p) return { success: false, msg: 'Vui lòng nhập tên đăng nhập và mật khẩu.' };
  const cache = CacheService.getScriptCache();
  const attemptKey = 'gp_login_attempt_' + Utilities.base64EncodeWebSafe(u).slice(0, 80);
  const attempts = Number(cache.get(attemptKey) || 0);
  if (attempts >= 8) return { success: false, msg: 'Bạn đã đăng nhập sai nhiều lần. Vui lòng thử lại sau 10 phút.' };
  try {
    const sh = getSheet_(GP_CONFIG.USERS), hm = getHeaderMapUsers_(sh);
    const rows = sh.getDataRange().getValues();
    let matched = null;
    for (let i = 1; i < rows.length; i++) {
      const rowUser = String(rows[i][hm.username] || '').trim();
      if (rowUser.toLowerCase() !== u) continue;
      const stored = String(rows[i][hm.password] == null ? '' : rows[i][hm.password]).trim();
      const valid = stored.indexOf('sha256:') === 0
        ? sha256Hex_(p) === stored.substring(7).toLowerCase()
        : p === stored; // tương thích tài khoản cũ; nên chuyển sang sha256:<hash>
      if (valid) matched = { user: rowUser, role: String(hm.role >= 0 ? rows[i][hm.role] : 'Editor') };
      break;
    }
    if (!matched) {
      cache.put(attemptKey, String(attempts + 1), 600);
      return { success: false, msg: 'Sai thông tin đăng nhập.' };
    }
    cache.remove(attemptKey);
    const token = Utilities.getUuid() + Utilities.getUuid().replace(/-/g, '');
    cache.put(GP_CONFIG.SESSION_PREFIX + token, JSON.stringify({ user: matched.user, role: matched.role, created: Date.now() }), GP_CONFIG.SESSION_TTL);
    return { success: true, user: matched.user, role: matched.role, token: token, expiresIn: GP_CONFIG.SESSION_TTL };
  } catch (e) { return { success: false, msg: 'Không thể xác thực: ' + e.message }; }
}
function getHeaderMapUsers_(sheet) {
  const headers = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getDisplayValues()[0].map(normalizeHeader_);
  return { username: headers.indexOf('username'), password: headers.indexOf('password'), role: headers.indexOf('role') };
}
function sha256Hex_(value) {
  return Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, value, Utilities.Charset.UTF_8)
    .map(function(b) { const v = (b < 0 ? b + 256 : b).toString(16); return v.length === 1 ? '0' + v : v; }).join('');
}
function getSession_(token, required) {
  const t = String(token || '').trim();
  if (!t) { if (required) throw new Error('Phiên đăng nhập không hợp lệ. Vui lòng đăng nhập lại.'); return null; }
  const raw = CacheService.getScriptCache().get(GP_CONFIG.SESSION_PREFIX + t);
  if (!raw) { if (required) throw new Error('Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.'); return null; }
  try { return JSON.parse(raw); } catch (e) { if (required) throw new Error('Phiên đăng nhập không hợp lệ.'); return null; }
}
function requireEditor_(token) {
  const s = getSession_(token, true), role = String(s.role || '').toLowerCase();
  if (['superadmin','admin','editor','quản trị','quan tri','biên tập'].indexOf(role) < 0) throw new Error('Tài khoản không có quyền chỉnh sửa.');
  return s;
}
function logout(token) {
  const t = String(token || '').trim();
  if (t) CacheService.getScriptCache().remove(GP_CONFIG.SESSION_PREFIX + t);
  return { success: true };
}

function findRowById_(sheetInfo, id) {
  const idx = sheetInfo.map.id;
  let found = -1;
  for (let i = 1; i < sheetInfo.values.length; i++) {
    if (cleanId(sheetInfo.values[i][idx]) === cleanId(id)) {
      if (found !== -1) return -2; // ID trùng: không cho sửa/xóa nhầm bản ghi.
      found = i + 1;
    }
  }
  return found;
}
function getCombinedIdSet_() {
  const set = {};
  [GP_CONFIG.DATA, GP_CONFIG.DDATA].forEach(function(n) {
    const x = readSheetObjects_(n);
    x.rows.forEach(function(r) { const id = cleanId(r.id); if (id) set[id] = { name: r.full_name, source: n }; });
  });
  return set;
}
function validateMemberInput_(item, targetSheet) {
  if (!item || !cleanText(item.full_name)) throw new Error('Họ và tên không được để trống.');
  if (targetSheet !== GP_CONFIG.DATA && targetSheet !== GP_CONFIG.DDATA) throw new Error('Sheet dữ liệu không hợp lệ.');
  const ids = getCombinedIdSet_();
  const refs = targetSheet === GP_CONFIG.DATA ? ['fid','mid'] : ['pid'];
  refs.forEach(function(k) {
    const id = cleanId(item[k]);
    if (id && !ids[id]) throw new Error('Không tìm thấy ID ' + id + ' được khai báo ở trường ' + k.toUpperCase() + '.');
    if (id && cleanId(item.id) && id === cleanId(item.id)) throw new Error('Thành viên không thể tự tham chiếu ở trường ' + k.toUpperCase() + '.');
  });
  if (targetSheet === GP_CONFIG.DATA && cleanId(item.fid) && cleanId(item.fid) === cleanId(item.mid)) throw new Error('ID cha và ID mẹ không thể trùng nhau.');
}
function appendByHeaders_(sheet, obj) {
  const hm = getHeaderMap_(sheet), row = new Array(hm.headers.length).fill('');
  Object.keys(obj).forEach(function(k) { const idx = hm.map[normalizeHeader_(k)]; if (idx !== undefined) row[idx] = obj[k]; });
  sheet.appendRow(row);
}
function saveMember(item, sessionToken) {
  const session = requireEditor_(sessionToken);
  const lock = LockService.getScriptLock(); lock.waitLock(30000);
  try {
    const isSpouse = item && (item.type === 'spouse' || (cleanId(item.pid) && !cleanId(item.fid) && !cleanId(item.mid)));
    const sheetName = isSpouse ? GP_CONFIG.DDATA : GP_CONFIG.DATA;
    validateMemberInput_(item, sheetName);
    const info = readSheetObjects_(sheetName);
    const idIdx = info.map.id;
    let maxId = isSpouse ? 4999 : 0;
    for (let i = 1; i < info.values.length; i++) maxId = Math.max(maxId, Number(cleanId(info.values[i][idIdx])) || 0);
    const nextId = maxId + 1;
    const obj = { id: nextId, full_name: cleanText(item.full_name), gender: item.gender || '', generation: item.generation || '', branch: item.branch || '', order: item.order || '', user: session.user, timestamp: new Date() };
    if (isSpouse) obj.pid = cleanId(item.pid);
    else { obj.fid = cleanId(item.fid); obj.mid = cleanId(item.mid); }
    appendByHeaders_(info.sheet, obj);
    CacheService.getScriptCache().remove('gp_users_cache');
    return { success: true, message: 'Đã thêm thành viên ID ' + nextId + ' vào ' + sheetName + '.', id: nextId, data_source: sheetName };
  } finally { lock.releaseLock(); }
}
function updateMember(item, sessionToken) {
  const session = requireEditor_(sessionToken);
  const lock = LockService.getScriptLock(); lock.waitLock(30000);
  try {
    const sheetName = String(item && (item.data_source || item._sheet) || '');
    if (![GP_CONFIG.DATA, GP_CONFIG.DDATA].includes(sheetName)) throw new Error('Không xác định được bảng dữ liệu cần cập nhật.');
    const info = readSheetObjects_(sheetName), row = findRowById_(info, item.id);
    if (row === -2) throw new Error('ID ' + item.id + ' bị trùng trong sheet; cần xử lý trùng ID trước khi sửa.');
    if (row < 2) throw new Error('Không tìm thấy ID ' + item.id + '.');
    validateMemberInput_(item, sheetName);
    const allowed = sheetName === GP_CONFIG.DATA
      ? ['full_name','gender','fid','mid','branch','generation','order','birth_date','death_date','is_live','phone','address','job','note','image','biography']
      : ['full_name','gender','pid','branch','generation','order','birth_date','death_date','is_live','phone','address','job','note','image','biography'];
    allowed.forEach(function(k) {
      if (!Object.prototype.hasOwnProperty.call(item, k)) return;
      const idx = info.map[normalizeHeader_(k)];
      if (idx !== undefined) info.sheet.getRange(row, idx + 1).setValue(item[k] == null ? '' : item[k]);
    });
    if (info.map.user !== undefined) info.sheet.getRange(row, info.map.user + 1).setValue(session.user);
    if (info.map.timestamp !== undefined) info.sheet.getRange(row, info.map.timestamp + 1).setValue(new Date());
    return { success: true, message: 'Đã cập nhật thành công ID ' + cleanId(item.id) + '.' };
  } finally { lock.releaseLock(); }
}
function deleteMember(id, sheetName, sessionToken) {
  requireEditor_(sessionToken);
  const lock = LockService.getScriptLock(); lock.waitLock(30000);
  try {
    if (![GP_CONFIG.DATA, GP_CONFIG.DDATA].includes(sheetName)) throw new Error('Sheet không hợp lệ.');
    const target = readSheetObjects_(sheetName), row = findRowById_(target, id);
    if (row === -2) throw new Error('ID ' + id + ' bị trùng trong sheet; không thể xóa an toàn.');
    if (row < 2) throw new Error('Không tìm thấy ID ' + id + '.');
    const refs = [];
    const d = readSheetObjects_(GP_CONFIG.DATA), dd = readSheetObjects_(GP_CONFIG.DDATA), targetId = cleanId(id);
    if (sheetName === GP_CONFIG.DATA) {
      d.rows.forEach(function(m) { if (cleanId(m.fid) === targetId || cleanId(m.mid) === targetId) refs.push('Data ID ' + m.id + ' (' + m.full_name + ')'); });
      dd.rows.forEach(function(m) { if (cleanId(m.pid) === targetId) refs.push('dData ID ' + m.id + ' (' + m.full_name + ')'); });
    } else {
      d.rows.forEach(function(m) { if (cleanId(m.mid) === targetId || cleanId(m.fid) === targetId) refs.push('Data ID ' + m.id + ' (' + m.full_name + ')'); });
    }
    if (refs.length) throw new Error('Không thể xóa vì ID này đang được tham chiếu: ' + refs.slice(0, 8).join('; ') + (refs.length > 8 ? '; ...' : '') + '. Hãy xử lý liên kết trước.');
    target.sheet.deleteRow(row);
    return { success: true, message: 'Đã xóa ID ' + targetId + ' khỏi ' + sheetName + '.' };
  } finally { lock.releaseLock(); }
}

// Dùng khi cần chuyển tài khoản Users từ mật khẩu thuần sang SHA-256.
function hashPasswordSha256ForMigration(password) { return 'sha256:' + sha256Hex_(String(password == null ? '' : password)); }
