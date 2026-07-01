var SHEET_NAMES = {
  CERTIFICATES: "Certificates",
  QUESTIONS: "Questions",
  RESPONSES: "Responses",
  SETTINGS: "Settings",
  USERS: "Users"
};

var STATUS = {
  WAIT: "ยังไม่ประเมิน",
  DONE: "ประเมินแล้ว",
  READY: "พร้อมดาวน์โหลด"
};

var SHEET_SCHEMA = {
  Certificates: ["runNo", "certNo", "fullName", "school", "group", "dateGroup", "status", "fileUrl", "createdAt"],
  Questions: ["questionId", "part", "section", "category", "questionText", "questionType", "choices", "required", "orderNo", "active"],
  Responses: ["timestamp", "certNo", "fullName", "school", "answersJSON"],
  Settings: ["key", "value", "description"],
  Users: ["role", "password", "displayName"]
};

var DEFAULT_SETTINGS = [
  ["startNumber", "1", "เลขเริ่มต้นสำหรับสร้าง certNo"],
  ["certCount", "0", "จำนวนเกียรติบัตรที่ต้องการสร้างอัตโนมัติ"],
  ["certPrefix", "CERT-", "prefix ของเลขเกียรติบัตร เช่น CERT-"],
  ["folderId", "", "Google Drive folder id สำหรับเก็บไฟล์ในอนาคต"],
  ["templateId", "", "Template id ถ้ามีการใช้เอกสารต้นแบบในอนาคต"],
  ["sheetId", "", "Spreadsheet id ของฐานข้อมูล"],
  ["projectName", "โครงการอบรมพัฒนาสมรรถนะและความฉลาดรู้", "ชื่อโครงการที่แสดงบนหน้าเว็บและเกียรติบัตร"],
  ["certDate", "19 มิถุนายน 2569", "วันที่ออกเกียรติบัตร"],
  ["trainingGroups", "กลุ่มที่ 1|กลุ่มที่ 2|กลุ่มที่ 3", "รายการกลุ่มผู้อบรม คั่นด้วย |"],
  ["ratingYear", "2569", "ปีการศึกษา/ปีรายงานผล"]
];

var DEFAULT_USERS = [
  ["admin", "admin1234", "ผู้ดูแลระบบ"],
  ["staff", "staff1234", "เจ้าหน้าที่"]
];

var DEFAULT_QUESTIONS = [
  ["Q001", "part1", "ข้อมูลทั่วไป", "กลุ่มผู้อบรม", "กรุณาเลือกกลุ่มผู้อบรม/ความฉลาดรู้ที่ท่านเข้าร่วม", "radio", "กลุ่มที่ 1|กลุ่มที่ 2|กลุ่มที่ 3", "true", 1, "true"],
  ["Q002", "part2", "ความพึงพอใจ", "เนื้อหา", "เนื้อหาการอบรมมีความเหมาะสมและนำไปใช้ได้จริง", "rating", "5=มากที่สุด|4=มาก|3=ปานกลาง|2=น้อย|1=น้อยที่สุด", "true", 2, "true"],
  ["Q003", "part2", "ความพึงพอใจ", "วิทยากร", "วิทยากรถ่ายทอดความรู้ชัดเจนและเข้าใจง่าย", "rating", "5=มากที่สุด|4=มาก|3=ปานกลาง|2=น้อย|1=น้อยที่สุด", "true", 3, "true"],
  ["Q004", "part2", "ความพึงพอใจ", "การจัดกิจกรรม", "รูปแบบกิจกรรมมีความเหมาะสมกับเวลาและวัตถุประสงค์", "rating", "5=มากที่สุด|4=มาก|3=ปานกลาง|2=น้อย|1=น้อยที่สุด", "true", 4, "true"],
  ["Q005", "part3", "ข้อเสนอแนะ", "ความคิดเห็น", "ข้อเสนอแนะเพิ่มเติม", "textarea", "", "false", 5, "true"]
];

function setupDatabase() {
  var ss = getSpreadsheet_();
  ensureSheet_(ss, SHEET_NAMES.CERTIFICATES, SHEET_SCHEMA.Certificates);
  ensureSheet_(ss, SHEET_NAMES.QUESTIONS, SHEET_SCHEMA.Questions);
  ensureSheet_(ss, SHEET_NAMES.RESPONSES, SHEET_SCHEMA.Responses);
  ensureSheet_(ss, SHEET_NAMES.SETTINGS, SHEET_SCHEMA.Settings);
  ensureSheet_(ss, SHEET_NAMES.USERS, SHEET_SCHEMA.Users);
  seedIfEmpty_(SHEET_NAMES.SETTINGS, DEFAULT_SETTINGS);
  seedIfEmpty_(SHEET_NAMES.USERS, DEFAULT_USERS);
  seedIfEmpty_(SHEET_NAMES.QUESTIONS, DEFAULT_QUESTIONS);
  writeSetting_("sheetId", ss.getId(), "Spreadsheet id ของฐานข้อมูล");
  clearCache_();
  return {
    ok: true,
    spreadsheetId: ss.getId(),
    message: "Database setup completed"
  };
}

function getSpreadsheet_() {
  var active = SpreadsheetApp.getActiveSpreadsheet();
  if (active) return active;
  var props = PropertiesService.getScriptProperties();
  var id = props.getProperty("SPREADSHEET_ID");
  if (id) return SpreadsheetApp.openById(id);
  throw new Error("ไม่พบ Spreadsheet: ให้เปิด Apps Script จาก Google Sheet หรือกำหนด Script Property SPREADSHEET_ID");
}

function ensureSheet_(ss, sheetName, headers) {
  var sheet = ss.getSheetByName(sheetName) || ss.insertSheet(sheetName);
  var current = sheet.getRange(1, 1, 1, Math.max(sheet.getLastColumn(), headers.length)).getValues()[0];
  var hasHeader = current.some(function(value) { return String(value || "").trim(); });
  if (!hasHeader) {
    sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
    sheet.setFrozenRows(1);
    sheet.autoResizeColumns(1, headers.length);
    return;
  }
  var existing = current.map(function(value) { return String(value || "").trim(); });
  headers.forEach(function(header) {
    if (existing.indexOf(header) === -1) {
      sheet.getRange(1, sheet.getLastColumn() + 1).setValue(header);
    }
  });
  sheet.setFrozenRows(1);
}

function seedIfEmpty_(sheetName, rows) {
  var sheet = getSheet_(sheetName);
  if (sheet.getLastRow() > 1) return;
  if (rows.length) {
    sheet.getRange(2, 1, rows.length, rows[0].length).setValues(rows);
  }
}

function getSheet_(sheetName) {
  var sheet = getSpreadsheet_().getSheetByName(sheetName);
  if (!sheet) throw new Error("ไม่พบชีต " + sheetName + " กรุณารัน setupDatabase()");
  return sheet;
}

function getHeaders_(sheet) {
  if (sheet.getLastColumn() === 0) return [];
  return sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0].map(function(header) {
    return String(header || "").trim();
  });
}

function readSheetAsObjects_(sheetName) {
  var sheet = getSheet_(sheetName);
  var headers = getHeaders_(sheet);
  var lastRow = sheet.getLastRow();
  if (lastRow < 2) return [];
  var values = sheet.getRange(2, 1, lastRow - 1, headers.length).getValues();
  return values.map(function(row, rowOffset) {
    var object = { _rowIndex: rowOffset + 2 };
    headers.forEach(function(header, index) {
      object[header] = normalizeCell_(row[index]);
    });
    return object;
  });
}

function normalizeCell_(value) {
  if (Object.prototype.toString.call(value) === "[object Date]" && !isNaN(value.getTime())) {
    return Utilities.formatDate(value, Session.getScriptTimeZone(), "yyyy-MM-dd");
  }
  return value;
}

function writeObjectToRow_(sheetName, rowIndex, object) {
  var sheet = getSheet_(sheetName);
  var headers = getHeaders_(sheet);
  var values = headers.map(function(header) {
    return object[header] !== undefined ? object[header] : "";
  });
  sheet.getRange(rowIndex, 1, 1, headers.length).setValues([values]);
}

function appendObject_(sheetName, object) {
  var sheet = getSheet_(sheetName);
  var headers = getHeaders_(sheet);
  var values = headers.map(function(header) {
    return object[header] !== undefined ? object[header] : "";
  });
  sheet.appendRow(values);
}

function deleteRowsDescending_(sheetName, rowIndexes) {
  var sheet = getSheet_(sheetName);
  rowIndexes.sort(function(a, b) { return b - a; }).forEach(function(rowIndex) {
    sheet.deleteRow(rowIndex);
  });
}

function getSettingsObject_() {
  var cache = CacheService.getScriptCache();
  var cached = cache.get("settings");
  if (cached) return JSON.parse(cached);
  var rows = readSheetAsObjects_(SHEET_NAMES.SETTINGS);
  var settings = {};
  rows.forEach(function(row) {
    settings[row.key] = row.value;
  });
  settings.certDateText = formatThaiDate_(settings.certDate);
  cache.put("settings", JSON.stringify(settings), 300);
  return settings;
}

function writeSetting_(key, value, description) {
  var sheet = getSheet_(SHEET_NAMES.SETTINGS);
  var rows = readSheetAsObjects_(SHEET_NAMES.SETTINGS);
  var found = rows.find(function(row) { return String(row.key) === String(key); });
  if (found) {
    sheet.getRange(found._rowIndex, 2).setValue(value);
    if (description !== undefined) sheet.getRange(found._rowIndex, 3).setValue(description);
  } else {
    sheet.appendRow([key, value, description || ""]);
  }
}

function saveSettingsObject_(settings) {
  Object.keys(settings || {}).forEach(function(key) {
    writeSetting_(key, settings[key], "");
  });
  clearCache_();
  return getSettingsObject_();
}

function clearCache_() {
  CacheService.getScriptCache().removeAll(["settings", "questions", "certificates"]);
}

function getCachedObjects_(sheetName, cacheKey, seconds) {
  var cache = CacheService.getScriptCache();
  var cached = cache.get(cacheKey);
  if (cached) return JSON.parse(cached);
  var rows = readSheetAsObjects_(sheetName);
  cache.put(cacheKey, JSON.stringify(rows), seconds || 120);
  return rows;
}

function nowText_() {
  return Utilities.formatDate(new Date(), Session.getScriptTimeZone(), "yyyy-MM-dd HH:mm:ss");
}

function padNumber_(value, width) {
  var raw = String(Math.max(0, Number(value) || 0));
  while (raw.length < width) raw = "0" + raw;
  return raw;
}

function buildCertNo_(runNo, settings) {
  var prefix = settings.certPrefix || "CERT-";
  return prefix + padNumber_(runNo, 4);
}

function nextRunNo_(certificates) {
  var max = certificates.reduce(function(current, row) {
    return Math.max(current, Number(row.runNo) || 0);
  }, 0);
  return max + 1;
}

function parseBool_(value) {
  return String(value).toLowerCase() === "true" || value === true;
}

function safeJsonParse_(text, fallback) {
  try {
    return JSON.parse(text || "");
  } catch (err) {
    return fallback;
  }
}

function formatThaiDate_(value) {
  if (!value) return "";
  if (Object.prototype.toString.call(value) === "[object Date]" && !isNaN(value.getTime())) {
    return thaiDateFromDate_(value);
  }
  var text = String(value).trim();
  if (!text) return "";
  if (/[\u0E00-\u0E7F]/.test(text) && /(25|24)\d{2}/.test(text)) return text;
  var iso = text.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (iso) {
    var y = Number(iso[1]);
    var m = Number(iso[2]) - 1;
    var d = Number(iso[3]);
    return thaiDateParts_(d, m, y);
  }
  var slash = text.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})$/);
  if (slash) {
    return thaiDateParts_(Number(slash[1]), Number(slash[2]) - 1, Number(slash[3]));
  }
  return text;
}

function thaiDateFromDate_(date) {
  return thaiDateParts_(date.getDate(), date.getMonth(), date.getFullYear());
}

function thaiDateParts_(day, monthIndex, year) {
  var months = ["มกราคม", "กุมภาพันธ์", "มีนาคม", "เมษายน", "พฤษภาคม", "มิถุนายน", "กรกฎาคม", "สิงหาคม", "กันยายน", "ตุลาคม", "พฤศจิกายน", "ธันวาคม"];
  var buddhistYear = Number(year) >= 2400 ? Number(year) : Number(year) + 543;
  return day + " " + months[monthIndex] + " " + buddhistYear;
}

function withLock_(callback) {
  var lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    return callback();
  } finally {
    lock.releaseLock();
  }
}
