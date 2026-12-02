/** * LƯU Ý: Khi copy vào Google Apps Script, hãy đảm bảo 
 * tên các Sheet trong File Google Sheets là: "Data", "dData", "Users"
 */

function doGet() {
  return HtmlService.createTemplateFromFile('index')
      .evaluate()
      .setTitle('Hệ Thống Gia Phả 2026')
      .addMetaTag('viewport', 'width=device-width, initial-scale=1')
      .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}

function include(filename) {
  try {
    return HtmlService.createHtmlOutputFromFile(filename).getContent();
  } catch (e) {
    // Trả về thông báo lỗi hiển thị trực tiếp trên giao diện thay vì làm sập web
    return "<div style='color:red; padding:10px; border:1px solid red; background:#fff0f0; margin:10px;'>" +
           "⚠️ <b>Lỗi hệ thống:</b> Không tìm thấy tệp tin giao diện: <code>" + filename + ".html</code><br>" +
           "<small>Hãy kiểm tra lại: 1. Tên file có viết hoa/thường không? 2. Đó có phải là file HTML không?</small>" +
           "</div>";
  }
}

// Hàm lấy dữ liệu - Đảm bảo trả về mảng object
function getSheetData() {
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    if (!ss) return [];
    
    let allData = [];
    // Đọc cả sheet Data (chính) và dData (dâu/rể)
    const targetSheets = ["Data", "dData"];

    targetSheets.forEach(name => {
      const sheet = ss.getSheetByName(name) || ss.getSheetByName(name.toLowerCase());
      if (!sheet) return;

      const values = sheet.getDataRange().getValues();
      if (values.length < 2) return;

      const header = values[0].map(h => String(h).toLowerCase().trim().replace(/\s+/g,"_"));
      const rows = values.slice(1).map(row => {
        let obj = {};
        header.forEach((key, i) => {
          if (key) {
            if (row[i] instanceof Date) {
              obj[key] = Utilities.formatDate(row[i], ss.getSpreadsheetTimeZone(), "yyyy-MM-dd");
            } else {
              obj[key] = row[i];
            }
          }
        });
        // Đổi tên key hệ thống để tránh hiển thị chữ "Data" nếu frontend in ra tất cả
        obj.data_source = name; 
        return obj;
      });
      allData = allData.concat(rows);
    });
    
    return allData;
  } catch (e) {
    console.error(e);
    return [];
  }
}

// Kiểm tra đăng nhập
function checkLogin(u, p) {
  try {
    // [TỐI ƯU] Sử dụng Cache để kiểm tra nhanh, tránh đọc Sheet mỗi lần đăng nhập
    const cache = CacheService.getScriptCache();
    const cachedUsers = cache.get("app_users_v1");
    let usersData = [];

    if (cachedUsers) {
      usersData = JSON.parse(cachedUsers);
    } else {
      const ss = SpreadsheetApp.getActiveSpreadsheet();
      if (!ss) return { success: false, msg: "Lỗi kết nối Sheet" };
      const sheet = ss.getSheetByName("Users") || ss.getSheetByName("users");
      if (!sheet) return { success: false, msg: "Không tìm thấy sheet Users" };
      
      const raw = sheet.getDataRange().getValues();
      // Bỏ dòng tiêu đề, chỉ lấy dữ liệu từ dòng 2
      if (raw.length > 1) {
        usersData = raw.slice(1).map(r => [String(r[0]), String(r[1])]);
        cache.put("app_users_v1", JSON.stringify(usersData), 600); // Lưu cache 10 phút
      }
    }

    // Username không phân biệt hoa thường
    const inputU = String(u || "").trim().toLowerCase();
    const inputP = String(p || "").trim();

    for (let i = 0; i < usersData.length; i++) {
      let rowU = String(usersData[i][0]).trim().toLowerCase();
      let rowP = String(usersData[i][1]).trim();
      if (rowU === inputU && rowP === inputP) {
        return { success: true, user: usersData[i][0] };
      }
    }
    return { success: false, msg: "Sai thông tin đăng nhập" };
  } catch (e) {
    return { success: false, msg: e.toString() };
  }
}

// Lưu dữ liệu đồng bộ 2 bảng
function saveMember(item) {
  // Sử dụng LockService để tránh trùng ID khi nhiều người cùng lưu
  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(30000); // Đợi tối đa 30 giây
  } catch (e) {
    return "Hệ thống đang bận, vui lòng thử lại sau.";
  }

  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    
    // Xác định lưu vào Data (Con cháu) hay dData (Dâu/Rể)
    // Logic: Nếu có PID (Partner ID) mà không có FID/MID (Cha/Mẹ) thì khả năng cao là Dâu/Rể
    // Hoặc nếu frontend gửi cờ item.type = 'spouse' (khuyến nghị thêm vào frontend)
    const isSpouse = (item.pid && !item.fid && !item.mid) || item.type === 'spouse';
    const targetSheetName = isSpouse ? "dData" : "Data";
    const sheet = ss.getSheetByName(targetSheetName);
    
    if (!sheet) return "Lỗi: Không tìm thấy sheet " + targetSheetName;

    const vData = sheet.getDataRange().getValues();
    // Data bắt đầu từ 0, dData bắt đầu từ 4999 (theo logic cũ của bạn)
    let maxId = isSpouse ? 4999 : 0;

    if (vData.length > 1) {
      for (let i = 1; i < vData.length; i++) {
        let val = Number(vData[i][0]) || 0;
        if (val > maxId) maxId = val;
      }
    }
    const nextId = maxId + 1;

    let row;
    if (isSpouse) {
      // Cấu trúc cột dData: ID, Name, Gender, PID, ...
      row = [nextId, item.full_name, item.gender, item.pid, 1, "", "", "", "", "", item.branch, item.generation, "", "Admin", new Date(), "OK"];
    } else {
      // Cấu trúc cột Data: ID, Name, Gender, FID, MID, ...
      row = [nextId, item.full_name, item.gender, item.fid, item.mid, 1, "", "", "", "", "", "", item.branch, item.generation, "", "Admin", new Date(), "OK", item.pid];
    }
    
    sheet.appendRow(row);
    return "Đã thêm thành viên ID: " + nextId + " vào " + targetSheetName;

  } catch (e) {
    return "Lỗi khi lưu: " + e.toString();
  } finally {
    lock.releaseLock();
  }
}

// Hàm cập nhật thông tin thành viên
function updateMember(item) {
  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(30000);
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const sheetName = item.data_source || item._sheet; // Lấy tên sheet từ dữ liệu gửi lên
    const sheet = ss.getSheetByName(sheetName);
    if (!sheet) return "Lỗi: Không tìm thấy dữ liệu nguồn.";

    const data = sheet.getDataRange().getValues();
    const idToFind = String(item.id);
    let rowIndex = -1;

    // Tìm dòng chứa ID (Cột A - index 0)
    for (let i = 1; i < data.length; i++) {
      if (String(data[i][0]) === idToFind) {
        rowIndex = i + 1; // Row trong Sheet bắt đầu từ 1
        break;
      }
    }

    if (rowIndex === -1) return "Lỗi: Không tìm thấy ID " + idToFind;

    // Cập nhật dữ liệu dựa trên cấu trúc cột của từng sheet
    // Data: 0:ID, 1:Name, 2:Gender, 3:FID, 4:MID, ..., 12:Branch, 13:Gen, ..., 18:PID
    // dData: 0:ID, 1:Name, 2:Gender, 3:PID, ..., 10:Branch, 11:Gen
    
    if (sheetName === "Data") {
      sheet.getRange(rowIndex, 2).setValue(item.full_name); // Col B
      sheet.getRange(rowIndex, 3).setValue(item.gender);    // Col C
      sheet.getRange(rowIndex, 4).setValue(item.fid);       // Col D
      sheet.getRange(rowIndex, 5).setValue(item.mid);       // Col E
      sheet.getRange(rowIndex, 13).setValue(item.branch);   // Col M
      sheet.getRange(rowIndex, 14).setValue(item.generation); // Col N
      sheet.getRange(rowIndex, 19).setValue(item.pid);      // Col S
    } else if (sheetName === "dData") {
      sheet.getRange(rowIndex, 2).setValue(item.full_name);
      sheet.getRange(rowIndex, 3).setValue(item.gender);
      sheet.getRange(rowIndex, 4).setValue(item.pid);
      sheet.getRange(rowIndex, 11).setValue(item.branch);
      sheet.getRange(rowIndex, 12).setValue(item.generation);
    }

    return "Đã cập nhật thành công ID: " + idToFind;
  } catch (e) {
    return "Lỗi update: " + e.toString();
  } finally {
    lock.releaseLock();
  }
}

// Hàm xóa thành viên
function deleteMember(id, sheetName) {
  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(30000);
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const sheet = ss.getSheetByName(sheetName);
    if (!sheet) return "Lỗi: Không tìm thấy sheet.";

    const data = sheet.getDataRange().getValues();
    for (let i = 1; i < data.length; i++) {
      if (String(data[i][0]) === String(id)) {
        sheet.deleteRow(i + 1);
        return "Đã xóa thành công ID: " + id;
      }
    }
    return "Không tìm thấy ID để xóa.";
  } catch (e) {
    return "Lỗi xóa: " + e.toString();
  } finally {
    lock.releaseLock();
  }
}