/**
 * ============================================================
 *  ระบบตอกบัตรเข้างาน (เช็คอิน) ผ่าน LINE LIFF — Backend (Google Apps Script)
 * ------------------------------------------------------------
 *  วิธีใช้โดยย่อ:
 *  1) สร้างสคริปต์นี้จาก Google Sheets ที่ต้องการใช้: Extensions > Apps Script
 *     (หรือตั้งค่า SPREADSHEET_ID ด้านล่างหากใช้สคริปต์แยกอิสระ)
 *  2) สร้างแท็บ Branches, Employees, Logs ให้ตรงกับคอลัมน์ใน README.md
 *  3) ตั้งค่า ROOT_FOLDER_ID เป็น ID ของโฟลเดอร์ Google Drive หลัก
 *  4) Deploy > New deployment > Web app
 *     - Execute as: Me
 *     - Who has access: Anyone
 * ============================================================
 */

// ====== การตั้งค่าหลัก (แก้ไขก่อน Deploy) ======
const ROOT_FOLDER_ID = '1vDKPm98AReMUgtqsE3Ch5_hvSjHx0Gwe';
const SHEET_BRANCHES = 'Branches';
const SHEET_EMPLOYEES = 'Employees';
const SHEET_LOGS = 'Logs';
const SHEET_REQUESTS = 'Requests'; // คำขอลงทะเบียนพนักงานที่ส่งเองจากหน้า LIFF
const SHEET_ADMINS = 'Admins';     // ผู้ดูแลระบบที่เพิ่ม/ลบได้เองจากหน้าหลังบ้าน

// ไม่บังคับ: เว้นว่างไว้เมื่อสร้างสคริปต์จาก Google Sheets (Extensions > Apps Script)
// หากสร้างสคริปต์แยกอิสระ ให้ใส่ ID ของ Google Sheets ที่นี่
const SPREADSHEET_ID = '1uBiym2FZhCUtsuSLQJbWIj8_RATsaULuw2XUqSzCSv0';

// ====== ค่าคงที่ของระบบ ======
const TIME_ZONE = 'Asia/Bangkok';
const EARTH_RADIUS_METERS = 6371000;
const DUPLICATE_WINDOW_MS = 5 * 60 * 1000; // ป้องกันการบันทึกซ้ำภายใน 5 นาที
const LOCK_TIMEOUT_MS = 15000;             // รอคิวนานสุด 15 วินาที
const MAX_IMAGE_BYTES = 3 * 1024 * 1024;   // ขนาดรูปหลัง decode สูงสุด 3 MB
// ระบบรองรับเฉพาะเช็คอินเข้างาน (CheckOut เดิมเลิกใช้แล้ว — เก็บไว้เพียงเพื่อแสดงประวัติในหลังบ้าน)
const VALID_TYPES = ['CheckIn'];

// ====== การตั้งค่าผ่าน Script Properties (ระบบหลังบ้าน + แจ้งเตือน LINE) ======
// ตั้งค่าใน Apps Script: Project Settings > Script Properties
//   LINE_LOGIN_CHANNEL_ID      = Channel ID ของ LINE Login channel (ใช้ตรวจ ID token)
//   ADMIN_LINE_USER_IDS        = LINE userId ของผู้ดูแลระบบ คั่นด้วยจุลภาค
//   LINE_CHANNEL_ACCESS_TOKEN  = Channel access token ของ Messaging API channel
//   BOSS_NOTIFY_IDS            = userId/groupId ผู้รับแจ้งเตือน คั่นด้วยจุลภาค
//   NOTIFY_TYPES               = CheckIn (ค่าเริ่มต้น; ระบบแจ้งเตือนเฉพาะเช็คอินเข้างาน)
const PROP_LINE_LOGIN_CHANNEL_ID = 'LINE_LOGIN_CHANNEL_ID';
const PROP_ADMIN_LINE_USER_IDS = 'ADMIN_LINE_USER_IDS';
const PROP_LINE_CHANNEL_ACCESS_TOKEN = 'LINE_CHANNEL_ACCESS_TOKEN';
const PROP_BOSS_NOTIFY_IDS = 'BOSS_NOTIFY_IDS';
const PROP_NOTIFY_TYPES = 'NOTIFY_TYPES';
const LINE_VERIFY_URL = 'https://api.line.me/oauth2/v2.1/verify';
const LINE_PUSH_URL = 'https://api.line.me/v2/bot/message/push';
const ADMIN_LOG_LIMIT = 300; // จำนวนรายการบันทึกสูงสุดที่ส่งให้ Dashboard ต่อครั้ง

// ====== Rich Menu (เมนูลัดในแชต LINE Official Account) ======
const LIFF_URL_EMPLOYEE = 'https://liff.line.me/2013451187-vxgnCEvi';
const LIFF_URL_ADMIN = 'https://liff.line.me/2013451187-OIx3YH9K';
const RICHMENU_IMAGE_BASE_URL = 'https://parinyaparsitsilsiri-sketch.github.io/attendance-liff/richmenu/';
const RICHMENU_WIDTH = 2500;
const RICHMENU_HEIGHT = 843;
const RICHMENU_MENUS = {
  employee: {
    name: 'attendance-employee-menu',
    imageFile: 'rich-menu-employee.png',
    chatBarText: 'เมนูตอกบัตร',
    areas: [
      {
        bounds: { x: 0, y: 0, width: 2500, height: 843 },
        action: { type: 'uri', label: 'ตอกบัตรเข้างาน', uri: LIFF_URL_EMPLOYEE }
      }
    ]
  },
  admin: {
    name: 'attendance-admin-menu',
    imageFile: 'rich-menu-admin.png',
    chatBarText: 'เมนูผู้ดูแล',
    areas: [
      {
        bounds: { x: 0, y: 0, width: 1250, height: 843 },
        action: { type: 'uri', label: 'หลังบ้านผู้ดูแล', uri: LIFF_URL_ADMIN }
      },
      {
        bounds: { x: 1250, y: 0, width: 1250, height: 843 },
        action: { type: 'uri', label: 'ตอกบัตรเข้างาน', uri: LIFF_URL_EMPLOYEE }
      }
    ]
  }
};

const TYPE_META = {
  CheckIn: { labelTh: 'เข้างาน', actionTh: 'เช็คอิน (เข้างาน)' },
  // คงไว้สำหรับแสดงประวัติรายการ CheckOut เดิมในหลังบ้านเท่านั้น (ไม่รับบันทึกใหม่และไม่ส่งแจ้งเตือน)
  CheckOut: { labelTh: 'ออกงาน (รายการเดิม)', actionTh: 'เช็คเอาท์ (ออกงาน)' }
};

// ลำดับคอลัมน์ในแท็บ Branches (A-E)
const BRANCH_COLS = { ID: 1, NAME: 2, LAT: 3, LNG: 4, RADIUS: 5 };
// ลำดับคอลัมน์ในแท็บ Employees (A-E)
const EMPLOYEE_COLS = { USER_ID: 1, EMP_ID: 2, EMP_NAME: 3, DEFAULT_BRANCH: 4, STATUS: 5 };
// ลำดับคอลัมน์ในแท็บ Logs (A-J)
const LOG_HEADERS = [
  'Timestamp', 'LINE_UserId', 'EmpID', 'EmpName', 'Type',
  'BranchName', 'DistanceMeters', 'AccuracyMeters', 'LatLng', 'PhotoURL'
];
// ลำดับคอลัมน์ในแท็บ Requests (A-D) — สร้างแท็บอัตโนมัติเมื่อมีการส่งคำขอครั้งแรก
const REQUEST_HEADERS = ['LINE_UserId', 'DisplayName', 'RequestedAt', 'Status'];
const REQUEST_STATUS_PENDING = 'Pending';
// ลำดับคอลัมน์ในแท็บ Admins (A-D) — สร้างแท็บอัตโนมัติเมื่อเพิ่มผู้ดูแลครั้งแรก
const ADMIN_HEADERS = ['LINE_UserId', 'DisplayName', 'AddedBy', 'AddedAt'];

// ====== ตัวช่วยจัดการข้อผิดพลาดและการตอบกลับ ======

/**
 * สร้าง Error ที่มีรหัสและข้อมูลเพิ่มเติมสำหรับส่งกลับเป็น JSON
 */
function appError_(code, message, extra) {
  const err = new Error(message);
  err.isAppError = true;
  err.code = code;
  err.extra = extra || {};
  return err;
}

/**
 * แปลง object เป็น JSON Response ของ ContentService
 */
function jsonOutput_(payload) {
  return ContentService
    .createTextOutput(JSON.stringify(payload))
    .setMimeType(ContentService.MimeType.JSON);
}

/**
 * แปลง Error เป็น JSON Response (ไม่เปิดเผยรายละเอียดภายในกับ client)
 */
function errorOutput_(err, context) {
  if (err && err.isAppError) {
    return jsonOutput_(Object.assign({
      ok: false,
      code: err.code,
      message: err.message
    }, err.extra || {}));
  }
  console.error((context || 'GAS') + ' unexpected error: ' + (err && err.stack ? err.stack : err));
  return jsonOutput_({
    ok: false,
    code: 'INTERNAL_ERROR',
    message: 'ระบบขัดข้อง กรุณาลองใหม่อีกครั้ง หากยังพบปัญหา กรุณาติดต่อผู้ดูแลระบบ'
  });
}

function cellText_(value) {
  if (value === null || value === undefined) return '';
  return String(value).trim();
}

function toFiniteNumber_(value) {
  if (value === null || value === undefined || value === '') return null;
  const num = typeof value === 'number' ? value : Number(String(value).trim());
  return isFinite(num) ? num : null;
}

function roundTo_(value, digits) {
  const factor = Math.pow(10, digits);
  return Math.round(value * factor) / factor;
}

// ====== การเข้าถึง Google Sheets / Drive ======

function getSpreadsheet_() {
  const id = cellText_(SPREADSHEET_ID);
  if (id && !/^(PUT_|YOUR_)/i.test(id)) {
    try {
      return SpreadsheetApp.openById(id);
    } catch (err) {
      throw appError_('CONFIG_ERROR', 'ไม่สามารถเปิด Google Sheet ตาม SPREADSHEET_ID ได้ กรุณาตรวจสอบค่า SPREADSHEET_ID และสิทธิ์การเข้าถึง');
    }
  }
  const active = SpreadsheetApp.getActiveSpreadsheet();
  if (!active) {
    throw appError_('CONFIG_ERROR', 'ไม่พบ Google Sheet ที่ผูกกับสคริปต์ กรุณาสร้างสคริปต์จากเมนู Extensions > Apps Script ใน Google Sheets หรือตั้งค่า SPREADSHEET_ID');
  }
  return active;
}

function getSheet_(sheetName) {
  const sheet = getSpreadsheet_().getSheetByName(sheetName);
  if (!sheet) {
    throw appError_('CONFIG_ERROR', 'ไม่พบแท็บ "' + sheetName + '" ใน Google Sheet กรุณาตรวจสอบชื่อแท็บและโครงสร้างคอลัมน์ตาม README');
  }
  return sheet;
}

function getRootFolder_() {
  const folderId = cellText_(ROOT_FOLDER_ID);
  if (!folderId || /^(PUT_|YOUR_)/i.test(folderId)) {
    throw appError_('CONFIG_ERROR', 'ยังไม่ได้ตั้งค่า ROOT_FOLDER_ID กรุณาใส่ ID ของโฟลเดอร์ Google Drive หลักในไฟล์ Code.gs');
  }
  try {
    return DriveApp.getFolderById(folderId);
  } catch (err) {
    throw appError_('CONFIG_ERROR', 'ไม่พบโฟลเดอร์ Google Drive ตาม ROOT_FOLDER_ID กรุณาตรวจสอบ ID และสิทธิ์การเข้าถึงโฟลเดอร์');
  }
}

/**
 * อ่านแท็บ Branches เป็น array ของ object
 */
function readBranches_() {
  const sheet = getSheet_(SHEET_BRANCHES);
  const lastRow = sheet.getLastRow();
  if (lastRow < 2) return [];

  const values = sheet.getRange(2, 1, lastRow - 1, 5).getValues();
  const branches = [];
  for (let i = 0; i < values.length; i++) {
    const row = values[i];
    const id = cellText_(row[BRANCH_COLS.ID - 1]);
    const name = cellText_(row[BRANCH_COLS.NAME - 1]);
    if (!id || !name) continue;
    branches.push({
      id: id,
      name: name,
      lat: toFiniteNumber_(row[BRANCH_COLS.LAT - 1]),
      lng: toFiniteNumber_(row[BRANCH_COLS.LNG - 1]),
      radiusMeters: toFiniteNumber_(row[BRANCH_COLS.RADIUS - 1])
    });
  }
  return branches;
}

/**
 * อ่านแท็บ Employees เป็น Map โดยใช้ LINE_UserId เป็น key
 */
function readEmployeesMap_() {
  const sheet = getSheet_(SHEET_EMPLOYEES);
  const lastRow = sheet.getLastRow();
  const map = new Map();
  if (lastRow < 2) return map;

  const values = sheet.getRange(2, 1, lastRow - 1, 5).getValues();
  for (let i = 0; i < values.length; i++) {
    const row = values[i];
    const lineUserId = cellText_(row[EMPLOYEE_COLS.USER_ID - 1]);
    if (!lineUserId || map.has(lineUserId)) continue;
    const status = cellText_(row[EMPLOYEE_COLS.STATUS - 1]);
    map.set(lineUserId, {
      lineUserId: lineUserId,
      empId: cellText_(row[EMPLOYEE_COLS.EMP_ID - 1]),
      empName: cellText_(row[EMPLOYEE_COLS.EMP_NAME - 1]),
      defaultBranch: cellText_(row[EMPLOYEE_COLS.DEFAULT_BRANCH - 1]),
      status: status,
      isActive: status.toLowerCase() === 'active'
    });
  }
  return map;
}

function findBranchById_(branches, branchId) {
  for (let i = 0; i < branches.length; i++) {
    if (branches[i].id === branchId) return branches[i];
  }
  return null;
}

// ====== ตัวช่วยด้านเวลา / ระยะทาง / รูปภาพ ======

function formatThaiTime_(date) {
  return Utilities.formatDate(date, TIME_ZONE, 'HH:mm:ss');
}

function formatThaiDateTime_(date) {
  const datePart = Utilities.formatDate(date, TIME_ZONE, 'dd/MM/yyyy');
  const timePart = Utilities.formatDate(date, TIME_ZONE, 'HH:mm:ss');
  const parts = datePart.split('/');
  const buddhistYear = Number(parts[2]) + 543;
  return parts[0] + '/' + parts[1] + '/' + buddhistYear + ' ' + timePart + ' น.';
}

function formatMeters_(meters) {
  return roundTo_(meters, 1).toFixed(1);
}

/**
 * คำนวณระยะทางระหว่างพิกัดสองจุดบนพื้นโลก (เมตร) ด้วย Haversine Formula
 */
function haversineMeters_(lat1, lng1, lat2, lng2) {
  const toRad = Math.PI / 180;
  const dLat = (lat2 - lat1) * toRad;
  const dLng = (lng2 - lng1) * toRad;
  const a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1 * toRad) * Math.cos(lat2 * toRad) *
    Math.sin(dLng / 2) * Math.sin(dLng / 2);
  const clamped = Math.min(1, Math.max(0, a));
  const c = 2 * Math.atan2(Math.sqrt(clamped), Math.sqrt(1 - clamped));
  return EARTH_RADIUS_METERS * c;
}

function validateBranchConfig_(branch) {
  if (branch.lat === null || branch.lng === null ||
      branch.lat < -90 || branch.lat > 90 || branch.lng < -180 || branch.lng > 180 ||
      branch.radiusMeters === null || branch.radiusMeters < 0) {
    throw appError_('BRANCH_CONFIG_ERROR', 'ข้อมูลพิกัดหรือรัศมีของสาขา "' + branch.name + '" ไม่ถูกต้อง กรุณาติดต่อผู้ดูแลระบบ');
  }
}

function parseLogTimestamp_(value) {
  if (value instanceof Date && !isNaN(value.getTime())) return value;
  if (typeof value === 'string') {
    const text = value.trim();
    if (!text) return null;
    const parsed = new Date(text);
    return isNaN(parsed.getTime()) ? null : parsed;
  }
  return null;
}

/**
 * ตรวจสอบว่า EmpID เดียวกันลงเวลา Type เดียวกันภายใน 5 นาทีล่าสุดหรือไม่
 * คืนค่า Date ของรายการล่าสุดที่พบ หรือ null หากไม่พบ
 */
function findRecentDuplicate_(empId, type, now) {
  const sheet = getSheet_(SHEET_LOGS);
  const lastRow = sheet.getLastRow();
  if (lastRow < 2) return null;

  // อ่านเฉพาะคอลัมน์ A-E: Timestamp, LINE_UserId, EmpID, EmpName, Type
  const values = sheet.getRange(2, 1, lastRow - 1, 5).getValues();
  const nowMs = now.getTime();
  let latest = null;

  for (let i = 0; i < values.length; i++) {
    const row = values[i];
    if (cellText_(row[2]) !== empId) continue;
    if (cellText_(row[4]) !== type) continue;
    const timestamp = parseLogTimestamp_(row[0]);
    if (!timestamp) continue;
    const diff = nowMs - timestamp.getTime();
    if (diff >= 0 && diff <= DUPLICATE_WINDOW_MS) {
      if (!latest || timestamp.getTime() > latest.getTime()) latest = timestamp;
    }
  }
  return latest;
}

/**
 * ตรวจสอบว่าเป็นข้อมูล URL รูปแบบ JPEG Base64 และ decode เป็น byte array
 */
function decodeJpegBase64_(imageBase64) {
  let raw = typeof imageBase64 === 'string' ? imageBase64.trim() : '';
  if (!raw) {
    throw appError_('IMAGE_REQUIRED', 'ไม่พบรูปภาพยืนยันตัวตน กรุณาถ่ายรูปใหม่');
  }

  if (/^data:/i.test(raw)) {
    const match = /^data:image\/jpe?g;base64,([\s\S]+)$/i.exec(raw);
    if (!match) {
      throw appError_('INVALID_IMAGE', 'รูปภาพต้องเป็นไฟล์ JPEG เท่านั้น กรุณาถ่ายรูปใหม่');
    }
    raw = match[1];
  }

  raw = raw.replace(/\s+/g, '');
  if (!raw || !/^[A-Za-z0-9+/]+={0,2}$/.test(raw) || raw.length % 4 !== 0) {
    throw appError_('INVALID_IMAGE', 'ข้อมูลรูปภาพไม่ถูกต้อง กรุณาถ่ายรูปใหม่');
  }

  const estimatedBytes = Math.floor((raw.length * 3) / 4);
  if (estimatedBytes > MAX_IMAGE_BYTES) {
    throw appError_('IMAGE_TOO_LARGE', 'รูปภาพมีขนาดใหญ่เกินไป กรุณาถ่ายรูปใหม่');
  }

  let bytes;
  try {
    bytes = Utilities.base64Decode(raw);
  } catch (err) {
    throw appError_('INVALID_IMAGE', 'ไม่สามารถอ่านข้อมูลรูปภาพได้ กรุณาถ่ายรูปใหม่');
  }

  if (!bytes || bytes.length < 100) {
    throw appError_('INVALID_IMAGE', 'ข้อมูลรูปภาพไม่สมบูรณ์ กรุณาถ่ายรูปใหม่');
  }
  if (bytes.length > MAX_IMAGE_BYTES) {
    throw appError_('IMAGE_TOO_LARGE', 'รูปภาพมีขนาดใหญ่เกินไป กรุณาถ่ายรูปใหม่');
  }
  // ตรวจ magic bytes ของ JPEG: FF D8 FF
  if ((bytes[0] & 0xFF) !== 0xFF || (bytes[1] & 0xD8) !== 0xD8 || (bytes[2] & 0xFF) !== 0xFF) {
    throw appError_('INVALID_IMAGE', 'รูปภาพไม่ใช่ไฟล์ JPEG ที่ถูกต้อง กรุณาถ่ายรูปใหม่');
  }
  return bytes;
}

/**
 * บันทึกรูป JPEG ลง Drive ใต้โฟลเดอร์หลัก แยกโฟลเดอร์ย่อยตาม Type และปี-เดือน (เช่น CheckIn_2026-12)
 * ตั้งค่าสิทธิ์เป็น ANYONE_WITH_LINK (View)
 */
function savePhotoToDrive_(bytes, empId, type, serverNow) {
  const root = getRootFolder_();
  const monthFolderName = type + '_' + Utilities.formatDate(serverNow, TIME_ZONE, 'yyyy-MM');

  let folder = null;
  const existing = root.getFoldersByName(monthFolderName);
  if (existing.hasNext()) {
    folder = existing.next();
  } else {
    folder = root.createFolder(monthFolderName);
  }

  const safeEmpId = String(empId).replace(/[\\/:*?"<>|]/g, '-');
  const stamp = Utilities.formatDate(serverNow, TIME_ZONE, 'yyyyMMdd_HHmmss');
  const fileName = safeEmpId + '_' + type + '_' + stamp + '.jpg';
  const blob = Utilities.newBlob(bytes, 'image/jpeg', fileName);
  const file = folder.createFile(blob);

  try {
    file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
  } catch (shareErr) {
    try { file.setTrashed(true); } catch (cleanupErr) { /* ไม่ต้องทำอะไร */ }
    console.error('Drive setSharing failed: ' + (shareErr && shareErr.stack ? shareErr.stack : shareErr));
    throw appError_('DRIVE_SHARING_FAILED', 'ไม่สามารถตั้งค่าสิทธิ์การเข้าถึงรูปภาพได้ กรุณาติดต่อผู้ดูแลระบบ (ตรวจสอบนโยบายการแชร์ไฟล์ของ Google Drive)');
  }

  return { file: file, url: file.getUrl() };
}

// ====== ตรวจสอบการตั้งค่าครั้งแรก (รันจาก Editor) ======

/**
 * รันฟังก์ชันนี้หนึ่งครั้งใน Apps Script Editor เพื่อเตรียมโครงสร้าง Google Sheet อัตโนมัติ
 * - สร้างแท็บ Branches / Employees / Logs ที่ยังไม่มีพร้อมหัวคอลัมน์
 * - เติมหัวคอลัมน์ให้แท็บที่ยังว่างเปล่า
 * - ตรวจสอบว่าเข้าถึงโฟลเดอร์ Drive หลักได้
 * ไม่ลบหรือแก้ไขข้อมูลเดิมของแท็บที่มีข้อมูลอยู่แล้ว (หากหัวคอลัมน์ไม่ตรงจะแจ้งให้แก้ไข)
 */
function setupSpreadsheet() {
  const ss = getSpreadsheet_();
  const expectedHeaders = {
    Branches: ['BranchID', 'BranchName', 'Lat', 'Lng', 'RadiusMeters'],
    Employees: ['LINE_UserId', 'EmpID', 'EmpName', 'DefaultBranch', 'Status'],
    Logs: LOG_HEADERS,
    Requests: REQUEST_HEADERS,
    Admins: ADMIN_HEADERS
  };
  const notes = [];
  const problems = [];

  Object.keys(expectedHeaders).forEach(function (sheetName) {
    const expected = expectedHeaders[sheetName];
    const sheet = ss.getSheetByName(sheetName);
    if (!sheet) {
      const created = ss.insertSheet(sheetName);
      created.getRange(1, 1, 1, expected.length).setValues([expected]);
      created.setFrozenRows(1);
      notes.push('สร้างแท็บ "' + sheetName + '" พร้อมหัวคอลัมน์แล้ว');
      return;
    }

    const lastCol = sheet.getLastColumn();
    const firstRow = lastCol > 0
      ? sheet.getRange(1, 1, 1, lastCol).getValues()[0].map(cellText_)
      : [];
    const isEmptyRow = firstRow.every(function (value) { return !value; });
    if (isEmptyRow) {
      sheet.getRange(1, 1, 1, expected.length).setValues([expected]);
      sheet.setFrozenRows(1);
      notes.push('เติมหัวคอลัมน์ในแท็บ "' + sheetName + '" แล้ว');
      return;
    }
    for (let i = 0; i < expected.length; i++) {
      if (firstRow[i] !== expected[i]) {
        problems.push('แท็บ "' + sheetName + '" คอลัมน์ ' + (i + 1) + ' ต้องเป็น "' + expected[i] + '" แต่พบ "' + (firstRow[i] || '') + '" กรุณาแก้ไขหัวคอลัมน์');
        break;
      }
    }
  });

  const root = getRootFolder_();
  if (problems.length) {
    throw new Error('ยังต้องแก้ไขการตั้งค่าฐานข้อมูล:\n- ' + problems.join('\n- '));
  }

  const result = 'ตั้งค่าฐานข้อมูลพร้อมใช้งาน: Google Sheet "' + ss.getName() + '" | โฟลเดอร์ Drive "' + root.getName() + '"' +
    (notes.length ? '\n- ' + notes.join('\n- ') : '\n- โครงสร้างแท็บครบถ้วนแล้ว') +
    '\nขั้นตอนถัดไป: เพิ่มข้อมูลสาขาในแท็บ Branches, เพิ่มพนักงานในแท็บ Employees (หรือผ่านหน้า admin.html) แล้ว Deploy เป็น Web app';
  Logger.log(result);
  return result;
}

/**
 * รันฟังก์ชันนี้หนึ่งครั้งใน Apps Script Editor เพื่ออนุญาตสิทธิ์ (OAuth)
 * และตรวจสอบว่าแท็บ/คอลัมน์/โฟลเดอร์ Drive ตั้งค่าครบหรือไม่
 */
function authorizeApp() {
  const ss = getSpreadsheet_();
  const expectedHeaders = {
    Branches: ['BranchID', 'BranchName', 'Lat', 'Lng', 'RadiusMeters'],
    Employees: ['LINE_UserId', 'EmpID', 'EmpName', 'DefaultBranch', 'Status'],
    Logs: LOG_HEADERS,
    Requests: REQUEST_HEADERS,
    Admins: ADMIN_HEADERS
  };
  const problems = [];

  Object.keys(expectedHeaders).forEach(function (sheetName) {
    const sheet = ss.getSheetByName(sheetName);
    if (!sheet) {
      problems.push('ไม่พบแท็บ "' + sheetName + '"');
      return;
    }
    const expected = expectedHeaders[sheetName];
    const actual = sheet.getRange(1, 1, 1, expected.length).getValues()[0].map(cellText_);
    for (let i = 0; i < expected.length; i++) {
      if (actual[i] !== expected[i]) {
        problems.push('แท็บ "' + sheetName + '" คอลัมน์ ' + (i + 1) + ' ต้องเป็น "' + expected[i] + '" (พบ "' + actual[i] + '")');
        break;
      }
    }
  });

  const root = getRootFolder_();
  if (problems.length) {
    throw new Error('การตั้งค่ายังไม่ครบ:\n- ' + problems.join('\n- '));
  }

  const result = 'พร้อมใช้งาน: Google Sheet "' + ss.getName() + '" | โฟลเดอร์ Drive "' + root.getName() + '"';
  Logger.log(result);
  return result;
}

// ====== doGet: โหลดข้อมูลเริ่มต้นสำหรับ LIFF ======

/**
 * GET ?action=init&userId=...
 * คืนค่ารายชื่อสาขาเฉพาะ id, name และข้อมูลพนักงานของ userId (หรือ null หากไม่พบ)
 */
function doGet(e) {
  try {
    const action = cellText_(e && e.parameter ? e.parameter.action : '').toLowerCase();
    if (action !== 'init') {
      return jsonOutput_({
        ok: false,
        code: 'INVALID_ACTION',
        message: 'ไม่รู้จักคำสั่งที่ร้องขอ (รองรับเฉพาะ action=init)'
      });
    }

    const userId = cellText_(e && e.parameter ? e.parameter.userId : '');
    const branches = readBranches_().map(function (branch) {
      // ห้ามส่งพิกัดหรือรัศมีจริงไปยัง Client
      return { id: branch.id, name: branch.name };
    });

    let employee = null;
    if (userId) {
      const emp = readEmployeesMap_().get(userId);
      if (emp) {
        employee = {
          empId: emp.empId,
          empName: emp.empName,
          defaultBranch: emp.defaultBranch,
          status: emp.isActive ? 'Active' : 'Inactive'
        };
      }
    }

    return jsonOutput_({
      ok: true,
      branches: branches,
      employee: employee,
      serverTime: new Date().toISOString()
    });
  } catch (err) {
    return errorOutput_(err, 'doGet');
  }
}

// ====== ระบบหลังบ้าน: การยืนยันตัวตนผู้ดูแล ======

function getScriptProperty_(key) {
  try {
    return cellText_(PropertiesService.getScriptProperties().getProperty(key));
  } catch (err) {
    console.error('อ่าน Script Property ไม่สำเร็จ (' + key + '): ' + err);
    return '';
  }
}

function parseIdList_(raw) {
  const out = [];
  const seen = Object.create(null);
  String(raw || '').split(/[\s,;]+/).forEach(function (part) {
    const id = part.trim();
    if (id && !seen[id]) {
      seen[id] = true;
      out.push(id);
    }
  });
  return out;
}

/**
 * ตรวจสอบ LINE ID token กับ LINE Login Verify API
 * สำเร็จเมื่อ LINE ยืนยันว่า token ถูกออกให้ผู้ใช้รายนี้จริงใน LINE Login channel ที่กำหนด
 */
function verifyLineIdToken_(idToken, channelId) {
  let response;
  try {
    response = UrlFetchApp.fetch(LINE_VERIFY_URL, {
      method: 'post',
      contentType: 'application/x-www-form-urlencoded',
      payload: 'id_token=' + encodeURIComponent(idToken) + '&client_id=' + encodeURIComponent(channelId),
      muteHttpExceptions: true
    });
  } catch (err) {
    console.error('LINE verify request failed: ' + (err && err.stack ? err.stack : err));
    throw appError_('ADMIN_AUTH_FAILED', 'ไม่สามารถตรวจสอบตัวตนผู้ดูแลกับ LINE ได้ กรุณาลองใหม่อีกครั้ง');
  }

  const status = response.getResponseCode();
  const body = response.getContentText();
  let data = null;
  try {
    data = JSON.parse(body);
  } catch (parseErr) {
    data = null;
  }

  if (status < 200 || status >= 300 || !data) {
    console.error('LINE verify failed: HTTP ' + status + ' ' + String(body).slice(0, 300));
    throw appError_('ADMIN_AUTH_FAILED', 'การยืนยันตัวตนผู้ดูแลกับ LINE ไม่สำเร็จ กรุณาเปิดหน้าใหม่แล้วลองอีกครั้ง');
  }

  const userId = cellText_(data.sub);
  if (!userId) {
    throw appError_('ADMIN_AUTH_FAILED', 'ไม่พบรหัสผู้ใช้ LINE จากผลการยืนยันตัวตน กรุณาเปิดหน้าใหม่แล้วลองอีกครั้ง');
  }
  if (data.aud && cellText_(data.aud) !== channelId) {
    console.error('LINE verify audience mismatch: ' + cellText_(data.aud));
    throw appError_('ADMIN_AUTH_FAILED', 'การยืนยันตัวตนผู้ดูแลกับ LINE ไม่สำเร็จ กรุณาเปิดหน้าใหม่แล้วลองอีกครั้ง');
  }

  return { userId: userId, displayName: cellText_(data.name) };
}

// ====== ระบบหลังบ้าน: ผู้ดูแลระบบ (เพิ่ม/ลบได้จากหน้าหลังบ้าน) ======

function findAdminsSheet_() {
  return getSpreadsheet_().getSheetByName(SHEET_ADMINS);
}

function getAdminsSheet_() {
  const ss = getSpreadsheet_();
  let sheet = ss.getSheetByName(SHEET_ADMINS);
  if (!sheet) sheet = ss.insertSheet(SHEET_ADMINS);
  const lastCol = sheet.getLastColumn();
  const firstRow = lastCol > 0
    ? sheet.getRange(1, 1, 1, lastCol).getValues()[0].map(cellText_)
    : [];
  if (firstRow.every(function (value) { return !value; })) {
    sheet.getRange(1, 1, 1, ADMIN_HEADERS.length).setValues([ADMIN_HEADERS]);
    sheet.setFrozenRows(1);
  }
  return sheet;
}

/**
 * อ่านผู้ดูแลระบบที่เพิ่มผ่านหน้าหลังบ้าน (แท็บ Admins) — คืนเฉพาะแถวที่มี LINE_UserId
 */
function readSheetAdmins_() {
  const sheet = findAdminsSheet_();
  if (!sheet) return [];
  const lastRow = sheet.getLastRow();
  if (lastRow < 2) return [];
  const values = sheet.getRange(2, 1, lastRow - 1, ADMIN_HEADERS.length).getValues();
  const list = [];
  for (let i = 0; i < values.length; i++) {
    const row = values[i];
    const lineUserId = cellText_(row[0]);
    if (!lineUserId) continue;
    const addedAt = parseLogTimestamp_(row[3]);
    list.push({
      lineUserId: lineUserId,
      displayName: cellText_(row[1]),
      addedBy: cellText_(row[2]),
      addedAtText: addedAt ? formatThaiDateTime_(addedAt) : ''
    });
  }
  return list;
}

function getAllAdminIds_() {
  const ids = parseIdList_(getScriptProperty_(PROP_ADMIN_LINE_USER_IDS));
  readSheetAdmins_().forEach(function (item) {
    if (ids.indexOf(item.lineUserId) === -1) ids.push(item.lineUserId);
  });
  return ids;
}

function deleteSheetAdminByUserId_(lineUserId) {
  const sheet = findAdminsSheet_();
  if (!sheet) return 0;
  const lastRow = sheet.getLastRow();
  if (lastRow < 2) return 0;
  const values = sheet.getRange(2, 1, lastRow - 1, 1).getValues();
  let removed = 0;
  for (let i = values.length - 1; i >= 0; i--) {
    if (cellText_(values[i][0]) === lineUserId) {
      sheet.deleteRow(i + 2);
      removed++;
    }
  }
  return removed;
}

/**
 * รวมรายชื่อผู้ดูแลระบบจาก Script Properties (ADMIN_LINE_USER_IDS) และแท็บ Admins
 * ใช้แสดงในหน้าหลังบ้าน — source = 'property' (ลบในแอปไม่ได้) หรือ 'sheet' (ลบได้ในแอป)
 */
function listAdminsForDashboard_() {
  const propIds = parseIdList_(getScriptProperty_(PROP_ADMIN_LINE_USER_IDS));
  const sheetAdmins = readSheetAdmins_();
  const byId = Object.create(null);
  sheetAdmins.forEach(function (item) { byId[item.lineUserId] = item; });

  const out = [];
  const seen = Object.create(null);
  propIds.forEach(function (id) {
    if (seen[id]) return;
    seen[id] = true;
    const sheetItem = byId[id];
    out.push({
      lineUserId: id,
      displayName: sheetItem ? sheetItem.displayName : '',
      source: 'property',
      sourceLabel: 'Script Properties (ADMIN_LINE_USER_IDS)',
      addedAtText: ''
    });
  });
  sheetAdmins.forEach(function (item) {
    if (seen[item.lineUserId]) return;
    seen[item.lineUserId] = true;
    out.push({
      lineUserId: item.lineUserId,
      displayName: item.displayName,
      source: 'sheet',
      sourceLabel: 'เพิ่มผ่านหน้าหลังบ้าน',
      addedAtText: item.addedAtText
    });
  });
  return out;
}

function sanitizeDisplayName_(value, maxLen) {
  let name = cellText_(value)
    .replace(/[\u0000-\u001F\u007F]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (name.length > maxLen) name = name.slice(0, maxLen);
  return name;
}

function adminAddAdmin_(payload, admin) {
  const lineUserId = cellText_(payload && payload.lineUserId);
  if (!lineUserId) {
    throw appError_('INVALID_ADMIN_DATA', 'กรุณาระบุ LINE User ID ของผู้ดูแลระบบที่ต้องการเพิ่ม');
  }
  if (lineUserId.length > 128 || !/^[A-Za-z0-9_-]+$/.test(lineUserId)) {
    throw appError_('INVALID_ADMIN_DATA', 'LINE User ID ไม่ถูกต้อง ต้องเป็นตัวอักษรหรือตัวเลขภาษาอังกฤษ (A-Z, a-z, 0-9) หรือเครื่องหมาย - _ เท่านั้น และไม่มีช่องว่าง');
  }
  const displayName = sanitizeDisplayName_(payload && payload.displayName, 100);

  return withScriptLock_(function () {
    if (getAllAdminIds_().indexOf(lineUserId) !== -1) {
      throw appError_('ADMIN_EXISTS', 'LINE User ID นี้เป็นผู้ดูแลระบบอยู่แล้ว');
    }
    const sheet = getAdminsSheet_();
    sheet.appendRow([lineUserId, displayName, admin.userId, new Date()]);
    console.log('adminAddAdmin by=' + admin.userId + ' newAdmin=' + maskLineId_(lineUserId));
    return {
      ok: true,
      code: 'SUCCESS',
      message: 'เพิ่มผู้ดูแลระบบ ' + (displayName || maskLineId_(lineUserId)) + ' แล้ว',
      admin: { lineUserId: lineUserId, displayName: displayName, source: 'sheet' }
    };
  });
}

function adminRemoveAdmin_(payload, admin) {
  const lineUserId = cellText_(payload && payload.lineUserId);
  if (!lineUserId) {
    throw appError_('INVALID_ADMIN_DATA', 'ไม่พบ LINE User ID ของผู้ดูแลระบบที่ต้องการลบ');
  }
  if (lineUserId === admin.userId) {
    throw appError_('CANNOT_REMOVE_SELF', 'ไม่สามารถลบสิทธิ์ผู้ดูแลระบบของบัญชีตัวเองได้ กรุณาให้ผู้ดูแลท่านอื่นเป็นผู้ลบ');
  }
  return withScriptLock_(function () {
    const propIds = parseIdList_(getScriptProperty_(PROP_ADMIN_LINE_USER_IDS));
    if (propIds.indexOf(lineUserId) !== -1) {
      throw appError_('ADMIN_FROM_PROPERTY', 'ผู้ดูแลรายนี้กำหนดไว้ใน Script Properties (ADMIN_LINE_USER_IDS) จึงลบจากหน้าเว็บไม่ได้ กรุณาแก้ไขใน Apps Script');
    }
    const removed = deleteSheetAdminByUserId_(lineUserId);
    if (!removed) {
      throw appError_('ADMIN_NOT_FOUND', 'ไม่พบผู้ดูแลระบบรายนี้ อาจถูกลบไปแล้ว กรุณารีเฟรชข้อมูล');
    }
    console.log('adminRemoveAdmin by=' + admin.userId + ' removed=' + maskLineId_(lineUserId));
    return {
      ok: true,
      code: 'SUCCESS',
      message: 'ลบสิทธิ์ผู้ดูแลระบบแล้ว',
      lineUserId: lineUserId
    };
  });
}

/**
 * ตรวจสิทธิ์ผู้ดูแล: ต้องมี ID token ที่ถูกต้อง และ LINE userId ต้องอยู่ใน ADMIN_LINE_USER_IDS
 * หรือแท็บ Admins (ผู้ดูแลที่เพิ่มผ่านหน้าหลังบ้าน)
 * กรณีไม่มีสิทธิ์/ยังตั้งค่าไม่ครบ จะแนบ userId ที่ LINE ยืนยันแล้วกลับไปให้หน้าเว็บแสดงรหัสสำหรับตั้งค่า
 */
function requireAdmin_(payload) {
  const channelId = getScriptProperty_(PROP_LINE_LOGIN_CHANNEL_ID);
  if (!channelId) {
    throw appError_(
      'ADMIN_NOT_CONFIGURED',
      'ยังไม่ได้ตั้งค่าการตรวจสอบผู้ดูแลระบบ กรุณาตั้งค่า Script Properties: LINE_LOGIN_CHANNEL_ID และ ADMIN_LINE_USER_IDS',
      { missing: [PROP_LINE_LOGIN_CHANNEL_ID] }
    );
  }

  const idToken = cellText_(payload && payload.idToken);
  if (!idToken) {
    throw appError_('ADMIN_AUTH_FAILED', 'ไม่พบข้อมูลยืนยันตัวตนจาก LINE กรุณาเปิดหน้าใหม่อีกครั้ง');
  }

  const verified = verifyLineIdToken_(idToken, channelId);
  const adminIds = getAllAdminIds_();

  if (!adminIds.length) {
    throw appError_(
      'ADMIN_NOT_CONFIGURED',
      'ยังไม่ได้กำหนดรายชื่อผู้ดูแลระบบ กรุณานำรหัสผู้ใช้ LINE ของคุณไปใส่ใน Script Properties: ADMIN_LINE_USER_IDS',
      { missing: [PROP_ADMIN_LINE_USER_IDS], userId: verified.userId }
    );
  }
  if (adminIds.indexOf(verified.userId) === -1) {
    throw appError_(
      'FORBIDDEN',
      'บัญชี LINE นี้ไม่มีสิทธิ์เข้าถึงระบบหลังบ้าน หากต้องการเป็นผู้ดูแลระบบ กรุณานำรหัสผู้ใช้ LINE ด้านล่างไปให้ผู้ดูแลระบบเพิ่มในแท็บ "ผู้ดูแล" ของหน้าหลังบ้าน หรือใส่ใน Script Properties: ADMIN_LINE_USER_IDS',
      { userId: verified.userId }
    );
  }
  return verified;
}

// ====== ระบบหลังบ้าน: การแจ้งเตือน LINE Messaging API ======

function getNotifyConfig_() {
  const accessToken = getScriptProperty_(PROP_LINE_CHANNEL_ACCESS_TOKEN);
  const targets = parseIdList_(getScriptProperty_(PROP_BOSS_NOTIFY_IDS));
  const rawTypes = getScriptProperty_(PROP_NOTIFY_TYPES) || 'CheckIn';
  const types = [];
  String(rawTypes).split(/[\s,;]+/).forEach(function (part) {
    if (VALID_TYPES.indexOf(part) !== -1 && types.indexOf(part) === -1) types.push(part);
  });
  return {
    accessToken: accessToken,
    targets: targets,
    types: types.length ? types : ['CheckIn']
  };
}

function getNotifyStatus_() {
  const config = getNotifyConfig_();
  const missing = [];
  if (!config.accessToken) missing.push(PROP_LINE_CHANNEL_ACCESS_TOKEN);
  if (!config.targets.length) missing.push(PROP_BOSS_NOTIFY_IDS);
  return {
    configured: missing.length === 0,
    hasAccessToken: Boolean(config.accessToken),
    recipientCount: config.targets.length,
    types: config.types,
    missing: missing
  };
}

function maskLineId_(id) {
  const text = String(id || '');
  if (text.length <= 6) return '***';
  return text.slice(0, 2) + '…' + text.slice(-4);
}

function pushLineText_(accessToken, target, text) {
  try {
    const response = UrlFetchApp.fetch(LINE_PUSH_URL, {
      method: 'post',
      contentType: 'application/json; charset=utf-8',
      headers: { Authorization: 'Bearer ' + accessToken },
      payload: JSON.stringify({ to: target, messages: [{ type: 'text', text: text }] }),
      muteHttpExceptions: true
    });
    const status = response.getResponseCode();
    const body = response.getContentText();
    if (status >= 200 && status < 300) {
      return { ok: true, status: status, error: '' };
    }
    let errorMessage = '';
    try {
      const parsed = JSON.parse(body);
      errorMessage = cellText_(parsed.message) || cellText_(parsed.details && parsed.details[0] && parsed.details[0].message);
    } catch (parseErr) { /* ใช้ค่าเริ่มต้น */ }
    console.error('LINE push failed: HTTP ' + status + ' target=' + maskLineId_(target) + ' body=' + String(body).slice(0, 300));
    return { ok: false, status: status, error: errorMessage || ('HTTP ' + status) };
  } catch (err) {
    console.error('LINE push error: ' + (err && err.stack ? err.stack : err));
    return { ok: false, status: 0, error: 'REQUEST_FAILED' };
  }
}

function buildBossNotificationText_(type, emp, branch, serverNow, distanceMeters, photoUrl) {
  return '🔔 แจ้งเตือนพนักงาน' + TYPE_META[type].labelTh + '\n' +
    '👤 ' + (emp.empName || emp.empId) + ' (' + emp.empId + ')\n' +
    '🏢 สาขา: ' + branch.name + '\n' +
    '🕒 เวลา: ' + formatThaiDateTime_(serverNow) + '\n' +
    '📍 ระยะห่างจากสาขา: ' + formatMeters_(distanceMeters) + ' เมตร\n' +
    '🔗 รูปถ่าย: ' + photoUrl;
}

/**
 * ส่งข้อความแจ้งเตือนเจ้านายผ่าน LINE Messaging API
 * ไม่ throw ข้อผิดพลาดออกไป เพื่อไม่ให้กระทบการบันทึกเวลาเข้างาน
 */
function sendBossNotifications_(type, emp, branch, serverNow, distanceMeters, photoUrl) {
  const config = getNotifyConfig_();
  if (!config.accessToken || !config.targets.length || config.types.indexOf(type) === -1) {
    return { attempted: false, sentCount: 0, failedCount: 0, results: [] };
  }

  const text = buildBossNotificationText_(type, emp, branch, serverNow, distanceMeters, photoUrl);
  const results = [];
  let sentCount = 0;
  let failedCount = 0;

  config.targets.forEach(function (target) {
    const result = pushLineText_(config.accessToken, target, text);
    results.push({ target: maskLineId_(target), ok: result.ok, status: result.status, error: result.error });
    if (result.ok) sentCount++;
    else failedCount++;
  });

  return { attempted: true, sentCount: sentCount, failedCount: failedCount, results: results };
}

/**
 * ส่งข้อความทดสอบไปยังผู้รับแจ้งเตือนทุกปลายทาง (ใช้ทั้งจากหลังบ้านและจาก Editor)
 */
function adminSendTestNotification_() {
  const status = getNotifyStatus_();
  if (!status.configured) {
    throw appError_(
      'NOTIFY_NOT_CONFIGURED',
      'ยังตั้งค่าการแจ้งเตือน LINE ไม่ครบ กรุณาตั้งค่า Script Properties: ' + status.missing.join(', '),
      { missing: status.missing }
    );
  }

  const config = getNotifyConfig_();
  const now = new Date();
  const text = '✅ ทดสอบการแจ้งเตือนจากระบบตอกบัตร\n' +
    'หากคุณได้รับข้อความนี้ แสดงว่าตั้งค่าการแจ้งเตือน LINE สำเร็จ\n' +
    '🕒 เวลา: ' + formatThaiDateTime_(now) + '\n' +
    '📌 ประเภทที่แจ้งเตือน: ' + config.types.map(function (type) { return TYPE_META[type].labelTh; }).join(', ');

  const results = [];
  let sentCount = 0;
  config.targets.forEach(function (target) {
    const result = pushLineText_(config.accessToken, target, text);
    results.push({ target: maskLineId_(target), ok: result.ok, status: result.status, error: result.error });
    if (result.ok) sentCount++;
  });
  const failedCount = results.length - sentCount;

  if (!sentCount) {
    throw appError_(
      'NOTIFY_FAILED',
      'ส่งข้อความทดสอบไม่สำเร็จ กรุณาตรวจสอบ Channel access token และรายชื่อผู้รับ (ต้องเพิ่มเพื่อน OA แล้วและอยู่ใต้ Provider เดียวกัน)',
      { results: results, sentCount: sentCount, failedCount: failedCount }
    );
  }

  return {
    ok: true,
    code: 'SUCCESS',
    message: failedCount === 0
      ? 'ส่งข้อความทดสอบสำเร็จ ' + sentCount + ' ปลายทาง'
      : 'ส่งข้อความทดสอบสำเร็จ ' + sentCount + ' จาก ' + results.length + ' ปลายทาง',
    sentCount: sentCount,
    failedCount: failedCount,
    results: results
  };
}

/**
 * ตรวจสอบการตั้งค่า Script Properties ที่เกี่ยวข้องกับหลังบ้านและการแจ้งเตือน (ไม่แสดงค่าลับ)
 */
function checkAdminConfig() {
  const channelId = getScriptProperty_(PROP_LINE_LOGIN_CHANNEL_ID);
  const adminIds = parseIdList_(getScriptProperty_(PROP_ADMIN_LINE_USER_IDS));
  let sheetAdminCount = 0;
  try { sheetAdminCount = readSheetAdmins_().length; } catch (sheetErr) { sheetAdminCount = 0; }
  const notify = getNotifyStatus_();
  const lines = [
    PROP_LINE_LOGIN_CHANNEL_ID + ': ' + (channelId ? 'ตั้งค่าแล้ว' : 'ยังไม่ได้ตั้งค่า'),
    PROP_ADMIN_LINE_USER_IDS + ': ' + (adminIds.length ? adminIds.length + ' คน' : 'ยังไม่ได้ตั้งค่า') +
      (sheetAdminCount ? ' + แท็บ Admins ' + sheetAdminCount + ' คน' : ''),
    PROP_LINE_CHANNEL_ACCESS_TOKEN + ': ' + (notify.hasAccessToken ? 'ตั้งค่าแล้ว' : 'ยังไม่ได้ตั้งค่า'),
    PROP_BOSS_NOTIFY_IDS + ': ' + (notify.recipientCount ? notify.recipientCount + ' ปลายทาง' : 'ยังไม่ได้ตั้งค่า'),
    PROP_NOTIFY_TYPES + ': ' + notify.types.join(', ')
  ];
  const result = 'สถานะการตั้งค่าหลังบ้านและการแจ้งเตือน LINE:\n- ' + lines.join('\n- ');
  Logger.log(result);
  return result;
}

/**
 * ฟังก์ชันสำหรับรันใน Apps Script Editor เพื่อทดสอบส่งข้อความแจ้งเตือน (และอนุญาตสิทธิ์ UrlFetch)
 */
function sendTestBossNotification() {
  const result = adminSendTestNotification_();
  Logger.log(result.message + '\n' + JSON.stringify(result.results));
  return result.message;
}

// ====== Rich Menu: สร้าง/อัปเดต/ลบเมนูลัดในแชต OA ======

function lineApiRequest_(token, method, url, options) {
  const opts = Object.assign({ method: method, muteHttpExceptions: true, headers: {} }, options || {});
  opts.headers = Object.assign({ Authorization: 'Bearer ' + token }, opts.headers || {});
  const response = UrlFetchApp.fetch(url, opts);
  const status = response.getResponseCode();
  const body = response.getContentText();
  let json = null;
  try { json = body ? JSON.parse(body) : null; } catch (parseErr) { json = null; }
  return { status: status, ok: status >= 200 && status < 300, body: body, json: json };
}

function formatLineApiError_(label, res) {
  let detail = '';
  if (res && res.json) {
    detail = cellText_(res.json.message);
    if (!detail && res.json.details && res.json.details[0]) detail = cellText_(res.json.details[0].message);
  }
  return label + ' ไม่สำเร็จ (HTTP ' + (res ? res.status : 0) + ')' + (detail ? ': ' + detail : '');
}

function getLineTokenForRichMenu_() {
  const token = getScriptProperty_(PROP_LINE_CHANNEL_ACCESS_TOKEN);
  if (!token) {
    throw new Error('ยังไม่ได้ตั้งค่า Script Property ' + PROP_LINE_CHANNEL_ACCESS_TOKEN + ' กรุณาตั้งค่าก่อนสร้าง Rich Menu');
  }
  return token;
}

function listRichMenus_(token) {
  const res = lineApiRequest_(token, 'get', 'https://api.line.me/v2/bot/richmenu/list');
  if (!res.ok) throw new Error(formatLineApiError_('ดึงรายการ Rich Menu', res));
  return res.json && Array.isArray(res.json.richmenus) ? res.json.richmenus : [];
}

/**
 * สร้าง Rich Menu 1 ชุดจาก config แล้วอัปโหลดรูป (ต้องมีรูปอยู่ที่ RICHMENU_IMAGE_BASE_URL)
 */
function createRichMenuFromConfig_(token, menu) {
  const imageUrl = RICHMENU_IMAGE_BASE_URL + menu.imageFile;
  const imageRes = UrlFetchApp.fetch(imageUrl, { method: 'get', muteHttpExceptions: true });
  if (imageRes.getResponseCode() !== 200) {
    throw new Error('โหลดรูป Rich Menu ไม่สำเร็จ (' + imageUrl + ' → HTTP ' + imageRes.getResponseCode() +
      ') กรุณาตรวจสอบว่าอัปโหลดโฟลเดอร์ richmenu ขึ้น GitHub Pages แล้ว');
  }
  const imageBlob = imageRes.getBlob().setName(menu.imageFile);
  if (!imageBlob || imageBlob.getBytes().length < 1000) {
    throw new Error('ไฟล์รูป Rich Menu ว่างหรือเล็กเกินไป: ' + imageUrl);
  }

  const createRes = lineApiRequest_(token, 'post', 'https://api.line.me/v2/bot/richmenu', {
    contentType: 'application/json; charset=utf-8',
    payload: JSON.stringify({
      size: { width: RICHMENU_WIDTH, height: RICHMENU_HEIGHT },
      selected: true,
      name: menu.name,
      chatBarText: menu.chatBarText,
      areas: menu.areas
    })
  });
  if (!createRes.ok) throw new Error(formatLineApiError_('สร้าง Rich Menu "' + menu.name + '"', createRes));
  const richMenuId = cellText_(createRes.json && createRes.json.richMenuId);
  if (!richMenuId) throw new Error('สร้าง Rich Menu ไม่สำเร็จ: LINE ไม่ได้คืน richMenuId');

  const uploadRes = lineApiRequest_(token, 'post', 'https://api-data.line.me/v2/bot/richmenu/' + richMenuId + '/content', {
    contentType: 'image/png',
    payload: imageBlob
  });
  if (!uploadRes.ok) {
    try { lineApiRequest_(token, 'delete', 'https://api.line.me/v2/bot/richmenu/' + richMenuId); } catch (cleanupErr) { /* ไม่ต้องทำอะไร */ }
    throw new Error(formatLineApiError_('อัปโหลดรูป Rich Menu "' + menu.name + '"', uploadRes));
  }
  return richMenuId;
}

/**
 * ฟังก์ชันสำหรับรันใน Apps Script Editor:
 * สร้าง Rich Menu 2 ชุด (พนักงานทุกคน / ผู้ดูแล) อัปโหลดรูป และกำหนดเมนูให้อัตโนมัติ
 * - ค่าเริ่มต้นสำหรับทุกคน = เมนูพนักงาน (ปุ่ม "ตอกบัตรเข้างาน")
 * - ผู้ดูแลใน ADMIN_LINE_USER_IDS = เมนูผู้ดูแล (มีปุ่ม "หลังบ้านผู้ดูแล" เพิ่ม)
 */
function setupRichMenu() {
  const token = getLineTokenForRichMenu_();
  const adminIds = getAllAdminIds_();

  const employeeId = createRichMenuFromConfig_(token, RICHMENU_MENUS.employee);
  const adminId = createRichMenuFromConfig_(token, RICHMENU_MENUS.admin);
  const createdIds = [employeeId, adminId];

  try {
    const defaultRes = lineApiRequest_(token, 'post', 'https://api.line.me/v2/bot/user/all/richmenu/' + employeeId);
    if (!defaultRes.ok) throw new Error(formatLineApiError_('ตั้ง Rich Menu หลัก (ทุกคน)', defaultRes));

    adminIds.forEach(function (userId) {
      const res = lineApiRequest_(token, 'post', 'https://api.line.me/v2/bot/user/' + encodeURIComponent(userId) + '/richmenu/' + adminId);
      if (!res.ok) throw new Error(formatLineApiError_('กำหนด Rich Menu ผู้ดูแลให้ ' + maskLineId_(userId), res));
    });
  } catch (assignErr) {
    createdIds.forEach(function (id) {
      try { lineApiRequest_(token, 'delete', 'https://api.line.me/v2/bot/richmenu/' + id); } catch (cleanupErr) { /* ไม่ต้องทำอะไร */ }
    });
    throw assignErr;
  }

  // ลบเมนูเวอร์ชันเก่าที่ชื่อเดียวกัน (ยกเว้นที่เพิ่งสร้าง)
  let deleted = 0;
  try {
    listRichMenus_(token).forEach(function (existing) {
      const id = cellText_(existing.richMenuId);
      const name = cellText_(existing.name);
      if (!id || createdIds.indexOf(id) !== -1) return;
      if (name === RICHMENU_MENUS.employee.name || name === RICHMENU_MENUS.admin.name) {
        const delRes = lineApiRequest_(token, 'delete', 'https://api.line.me/v2/bot/richmenu/' + id);
        if (delRes.ok) deleted++;
      }
    });
  } catch (listErr) {
    console.error('ลบ Rich Menu เก่าไม่สำเร็จ: ' + listErr);
  }

  const result = [
    'สร้าง Rich Menu สำเร็จ',
    '- เมนูหลักสำหรับทุกคน (พนักงาน): ' + employeeId,
    '- เมนูผู้ดูแล (' + adminIds.length + ' คน): ' + adminId,
    '- ลบเมนูเวอร์ชันเก่าที่ชื่อซ้ำ: ' + deleted + ' รายการ',
    'เปิดแชต OA แล้วดูแถบเมนูด้านล่างสุด (chatBarText) เพื่อตรวจสอบ'
  ].join('\n');
  Logger.log(result);
  return result;
}

/**
 * ตรวจสอบ Rich Menu ปัจจุบันของ OA (รันใน Apps Script Editor)
 */
function checkRichMenu() {
  const token = getLineTokenForRichMenu_();
  const menus = listRichMenus_(token);
  let defaultId = '';
  const defRes = lineApiRequest_(token, 'get', 'https://api.line.me/v2/bot/user/all/richmenu');
  if (defRes.ok && defRes.json) defaultId = cellText_(defRes.json.richMenuId);

  const lines = ['Rich Menu ทั้งหมด ' + menus.length + ' รายการ:'];
  menus.forEach(function (m) {
    const id = cellText_(m.richMenuId);
    lines.push('- ' + (cellText_(m.name) || '(ไม่มีชื่อ)') + ' | ' + id + (id === defaultId ? ' | [เมนูหลัก]' : ''));
  });
  if (!defaultId) lines.push('ยังไม่ได้ตั้ง Rich Menu หลัก (ทุกคน)');
  const result = lines.join('\n');
  Logger.log(result);
  return result;
}

/**
 * ลบ Rich Menu ที่สร้างโดยระบบนี้ (ทั้งเมนูหลักและเมนูผู้ดูแล) — ใช้เมื่อต้องการเริ่มใหม่
 */
function removeRichMenu() {
  const token = getLineTokenForRichMenu_();
  const targetNames = [RICHMENU_MENUS.employee.name, RICHMENU_MENUS.admin.name];
  const menus = listRichMenus_(token);
  let removed = 0;
  menus.forEach(function (m) {
    if (targetNames.indexOf(cellText_(m.name)) === -1) return;
    const res = lineApiRequest_(token, 'delete', 'https://api.line.me/v2/bot/richmenu/' + cellText_(m.richMenuId));
    if (res.ok) removed++;
  });
  // ยกเลิกเมนูหลัก (ถ้ามี) — ไม่สนสถานะ เพราะถ้าไม่มีอยู่แล้ว LINE จะตอบ 404
  lineApiRequest_(token, 'delete', 'https://api.line.me/v2/bot/user/all/richmenu');
  const result = 'ลบ Rich Menu ของระบบแล้ว ' + removed + ' รายการ';
  Logger.log(result);
  return result;
}

// ====== ระบบหลังบ้าน: ข้อมูลพื้นฐาน / วันที่ / การล็อก ======

function getBangkokTodayString_(now) {
  return Utilities.formatDate(now || new Date(), TIME_ZONE, 'yyyy-MM-dd');
}

function parseBangkokDateStart_(dateStr) {
  const text = cellText_(dateStr);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) return null;
  const date = new Date(text + 'T00:00:00+07:00');
  if (isNaN(date.getTime())) return null;
  // ป้องกันวันที่ไม่มีจริง เช่น 2026-02-31 ที่ JavaScript อาจปัดไปเป็นเดือนถัดไป
  if (Utilities.formatDate(date, TIME_ZONE, 'yyyy-MM-dd') !== text) return null;
  return date;
}

function formatThaiDateFromMs_(ms) {
  const parts = Utilities.formatDate(new Date(ms), TIME_ZONE, 'dd/MM/yyyy').split('/');
  return parts[0] + '/' + parts[1] + '/' + (Number(parts[2]) + 543);
}

function formatThaiDateLongFromMs_(ms) {
  const weekdayNames = ['อาทิตย์', 'จันทร์', 'อังคาร', 'พุธ', 'พฤหัสบดี', 'ศุกร์', 'เสาร์'];
  // ใช้เวลาเที่ยงวันตามเวลาไทยเพื่อเลี่ยงปัญหาเรื่องขอบวัน
  const bkkNoon = new Date(ms + 12 * 60 * 60 * 1000);
  const weekday = weekdayNames[bkkNoon.getUTCDay()];
  return 'วัน' + weekday + 'ที่ ' + formatThaiDateFromMs_(ms);
}

/**
 * อ่านรายชื่อพนักงานพร้อมเลขแถวในชีตสำหรับงานหลังบ้าน (เรียงตามลำดับในชีต)
 * ข้ามเฉพาะแถวว่างทั้งหมด และข้ามแถวที่ไม่มี LINE_UserId (แถวนั้นใช้งานร่วมกับระบบไม่ได้)
 */
function readEmployeesAdmin_() {
  const sheet = getSheet_(SHEET_EMPLOYEES);
  const lastRow = sheet.getLastRow();
  if (lastRow < 2) return [];
  const values = sheet.getRange(2, 1, lastRow - 1, 5).getValues();
  const list = [];
  for (let i = 0; i < values.length; i++) {
    const row = values[i];
    const lineUserId = cellText_(row[0]);
    const empId = cellText_(row[1]);
    const empName = cellText_(row[2]);
    const defaultBranch = cellText_(row[3]);
    const rawStatus = cellText_(row[4]);
    const isEmpty = !lineUserId && !empId && !empName && !defaultBranch && !rawStatus;
    if (isEmpty || !lineUserId) continue;
    const isActive = rawStatus.toLowerCase() === 'active';
    list.push({
      lineUserId: lineUserId,
      empId: empId,
      empName: empName,
      defaultBranch: defaultBranch,
      status: isActive ? 'Active' : 'Inactive',
      isActive: isActive,
      rowNumber: i + 2
    });
  }
  return list;
}

function hasInvalidControlOrFileChars_(text) {
  // ตรวจอักขระควบคุม/ขึ้นบรรทัดใหม่ และอักขระที่ใช้เป็นชื่อไฟล์ไม่ได้
  return /[\u0000-\u001F\u007F]/.test(text) || /[\\\/:*?"<>|]/.test(text);
}

function validateEmployeeInput_(payload) {
  const lineUserId = cellText_(payload.lineUserId);
  if (!lineUserId) {
    throw appError_('INVALID_EMPLOYEE_DATA', 'กรุณาระบุ LINE User ID ของพนักงาน');
  }
  if (lineUserId.length > 128 || !/^[A-Za-z0-9_-]+$/.test(lineUserId)) {
    throw appError_('INVALID_EMPLOYEE_DATA', 'LINE User ID ไม่ถูกต้อง ต้องเป็นตัวอักษรหรือตัวเลขภาษาอังกฤษโดยไม่มีช่องว่าง');
  }

  const empId = cellText_(payload.empId);
  if (!empId) {
    throw appError_('INVALID_EMPLOYEE_DATA', 'กรุณาระบุรหัสพนักงาน (EmpID)');
  }
  if (empId.length > 50 || /[\u0000-\u001F\u007F]/.test(empId) || /[\\\/:*?"<>|]/.test(empId)) {
    throw appError_('INVALID_EMPLOYEE_DATA', 'รหัสพนักงานไม่ถูกต้อง ความยาวต้องไม่เกิน 50 ตัวอักษร และห้ามมีอักขระ \\ / : * ? " < > |');
  }

  const empName = cellText_(payload.empName);
  if (!empName) {
    throw appError_('INVALID_EMPLOYEE_DATA', 'กรุณาระบุชื่อพนักงาน');
  }
  if (empName.length > 100 || /[\u0000-\u001F\u007F]/.test(empName)) {
    throw appError_('INVALID_EMPLOYEE_DATA', 'ชื่อพนักงานไม่ถูกต้อง ความยาวต้องไม่เกิน 100 ตัวอักษร และห้ามขึ้นบรรทัดใหม่');
  }

  const defaultBranch = cellText_(payload.defaultBranch);
  if (!defaultBranch) {
    throw appError_('INVALID_EMPLOYEE_DATA', 'กรุณาเลือกสาขาเริ่มต้นของพนักงาน');
  }

  const rawStatus = cellText_(payload.status).toLowerCase();
  if (rawStatus !== 'active' && rawStatus !== 'inactive') {
    throw appError_('INVALID_EMPLOYEE_DATA', 'สถานะพนักงานต้องเป็น Active หรือ Inactive');
  }

  return {
    lineUserId: lineUserId,
    empId: empId,
    empName: empName,
    defaultBranch: defaultBranch,
    status: rawStatus === 'active' ? 'Active' : 'Inactive'
  };
}

/**
 * รันงานที่ต้องใช้ล็อกกลางของสคริปต์ (รอคิวไม่เกิน 15 วินาที) แล้วปล่อยล็อกใน finally
 */
function withScriptLock_(fn) {
  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(LOCK_TIMEOUT_MS);
  } catch (lockErr) {
    throw appError_('LOCK_TIMEOUT', 'ระบบมีการบันทึกอื่นอยู่ กรุณารอสักครู่แล้วลองใหม่อีกครั้ง');
  }
  try {
    return fn();
  } finally {
    try {
      lock.releaseLock();
    } catch (releaseErr) {
      console.error('releaseLock failed: ' + releaseErr);
    }
  }
}

// ====== ระบบคำขอลงทะเบียนพนักงาน (พนักงานส่งคำขอเองจากหน้า LIFF) ======

function findRequestsSheet_() {
  return getSpreadsheet_().getSheetByName(SHEET_REQUESTS);
}

function getRequestsSheet_() {
  const ss = getSpreadsheet_();
  let sheet = ss.getSheetByName(SHEET_REQUESTS);
  if (!sheet) sheet = ss.insertSheet(SHEET_REQUESTS);
  const lastCol = sheet.getLastColumn();
  const firstRow = lastCol > 0
    ? sheet.getRange(1, 1, 1, lastCol).getValues()[0].map(cellText_)
    : [];
  if (firstRow.every(function (value) { return !value; })) {
    sheet.getRange(1, 1, 1, REQUEST_HEADERS.length).setValues([REQUEST_HEADERS]);
    sheet.setFrozenRows(1);
  }
  return sheet;
}

/**
 * อ่านคำขอลงทะเบียนที่ยังรออนุมัติ (Status = Pending) เรียงจากคำขอเก่าสุดก่อน
 */
function readAccessRequests_() {
  const sheet = findRequestsSheet_();
  if (!sheet) return [];
  const lastRow = sheet.getLastRow();
  if (lastRow < 2) return [];
  const values = sheet.getRange(2, 1, lastRow - 1, REQUEST_HEADERS.length).getValues();
  const list = [];
  for (let i = 0; i < values.length; i++) {
    const row = values[i];
    const lineUserId = cellText_(row[0]);
    if (!lineUserId) continue;
    const status = cellText_(row[3]) || REQUEST_STATUS_PENDING;
    if (status.toLowerCase() !== REQUEST_STATUS_PENDING.toLowerCase()) continue;
    const requestedAt = parseLogTimestamp_(row[2]);
    list.push({
      lineUserId: lineUserId,
      displayName: cellText_(row[1]),
      requestedAt: requestedAt ? requestedAt.toISOString() : '',
      requestedAtText: requestedAt ? formatThaiDateTime_(requestedAt) : '',
      requestedAtMs: requestedAt ? requestedAt.getTime() : 0
    });
  }
  list.sort(function (a, b) { return a.requestedAtMs - b.requestedAtMs; });
  return list.map(function (item) {
    return {
      lineUserId: item.lineUserId,
      displayName: item.displayName,
      requestedAt: item.requestedAt,
      requestedAtText: item.requestedAtText
    };
  });
}

/**
 * ลบแถวคำขอลงทะเบียนทั้งหมดของ LINE_UserId ที่ระบุ (ใช้เมื่ออนุมัติเป็นพนักงานหรือปฏิเสธคำขอ)
 */
function deleteAccessRequestsByUserId_(lineUserId) {
  const sheet = findRequestsSheet_();
  if (!sheet) return 0;
  const lastRow = sheet.getLastRow();
  if (lastRow < 2) return 0;
  const values = sheet.getRange(2, 1, lastRow - 1, 1).getValues();
  let removed = 0;
  for (let i = values.length - 1; i >= 0; i--) {
    if (cellText_(values[i][0]) === lineUserId) {
      sheet.deleteRow(i + 2);
      removed++;
    }
  }
  return removed;
}

/**
 * รับคำขอลงทะเบียนจากพนักงาน (เรียกจาก doPost ด้วย action = "requestAccess")
 * payload: { action: "requestAccess", userId, displayName, idToken }
 * ต้องมี LINE ID token ที่ตรวจกับ LINE Verify API แล้วว่าเป็นของ userId เดียวกัน
 */
function handleRequestAccess_(payload) {
  const userId = cellText_(payload && payload.userId);
  if (!userId) {
    throw appError_('UNAUTHORIZED', 'ไม่พบรหัสผู้ใช้ LINE กรุณาเปิดแอปผ่าน LINE ใหม่อีกครั้ง');
  }
  if (userId.length > 128 || !/^[A-Za-z0-9_-]+$/.test(userId)) {
    throw appError_('INVALID_REQUEST', 'รหัสผู้ใช้ LINE ไม่ถูกต้อง กรุณาเปิดแอปผ่าน LINE ใหม่อีกครั้ง');
  }

  // ยืนยันตัวตนกับ LINE เพื่อป้องกันการยิงคำขอด้วย userId ปลอม/สุ่ม
  const channelId = getScriptProperty_(PROP_LINE_LOGIN_CHANNEL_ID);
  if (!channelId) {
    throw appError_('REQUEST_AUTH_UNAVAILABLE', 'ยังไม่ได้ตั้งค่าการยืนยันตัวตนสำหรับคำขอลงทะเบียน กรุณาติดต่อผู้ดูแลระบบ');
  }
  const idToken = cellText_(payload && payload.idToken);
  if (!idToken) {
    throw appError_('REQUEST_AUTH_FAILED', 'ไม่พบข้อมูลยืนยันตัวตนจาก LINE กรุณาปิดหน้าต่างแล้วเปิดแอปจาก LINE ใหม่อีกครั้ง');
  }
  let verified;
  try {
    verified = verifyLineIdToken_(idToken, channelId);
  } catch (verifyErr) {
    throw appError_('REQUEST_AUTH_FAILED', 'ยืนยันตัวตนกับ LINE ไม่สำเร็จ กรุณาปิดหน้าต่างแล้วเปิดแอปจาก LINE ใหม่อีกครั้ง');
  }
  if (verified.userId !== userId) {
    throw appError_('UNAUTHORIZED', 'รหัสผู้ใช้ LINE ไม่ตรงกับบัญชีที่ยืนยันตัวตน กรุณาเปิดแอปผ่าน LINE ใหม่อีกครั้ง');
  }

  let displayName = cellText_(payload && payload.displayName)
    .replace(/[\u0000-\u001F\u007F]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (displayName.length > 100) displayName = displayName.slice(0, 100);

  return withScriptLock_(function () {
    const existingEmp = readEmployeesMap_().get(userId);
    if (existingEmp) {
      throw appError_(
        'ALREADY_REGISTERED',
        existingEmp.isActive
          ? 'บัญชี LINE นี้เป็นพนักงานในระบบแล้ว กรุณาปิดหน้าต่างแล้วเปิดแอปจาก LINE ใหม่อีกครั้ง'
          : 'บัญชี LINE นี้มีข้อมูลพนักงานอยู่แล้วแต่ถูกระงับการใช้งาน กรุณาติดต่อผู้ดูแลระบบ'
      );
    }

    const sheet = getRequestsSheet_();
    const lastRow = sheet.getLastRow();
    const now = new Date();
    if (lastRow >= 2) {
      const values = sheet.getRange(2, 1, lastRow - 1, REQUEST_HEADERS.length).getValues();
      for (let i = 0; i < values.length; i++) {
        if (cellText_(values[i][0]) !== userId) continue;
        const keepName = displayName || cellText_(values[i][1]);
        const wasPending = (cellText_(values[i][3]) || REQUEST_STATUS_PENDING).toLowerCase() === REQUEST_STATUS_PENDING.toLowerCase();
        sheet.getRange(i + 2, 2, 1, 3).setValues([[keepName, now, REQUEST_STATUS_PENDING]]);
        return {
          ok: true,
          code: wasPending ? 'ALREADY_REQUESTED' : 'SUCCESS',
          message: wasPending
            ? 'คุณได้ส่งคำขอลงทะเบียนไว้แล้ว กรุณารอผู้ดูแลระบบตรวจสอบและอนุมัติ'
            : 'ส่งคำขอลงทะเบียนแล้ว กรุณารอผู้ดูแลระบบตรวจสอบและอนุมัติ'
        };
      }
    }

    sheet.appendRow([userId, displayName, now, REQUEST_STATUS_PENDING]);
    return {
      ok: true,
      code: 'SUCCESS',
      message: 'ส่งคำขอลงทะเบียนแล้ว กรุณารอผู้ดูแลระบบตรวจสอบและอนุมัติ'
    };
  });
}

/**
 * ผู้ดูแลปฏิเสธ/ลบคำขอลงทะเบียน (ตาม LINE_UserId)
 */
function adminRejectAccessRequest_(payload, admin) {
  const lineUserId = cellText_(payload && payload.lineUserId);
  if (!lineUserId) {
    throw appError_('INVALID_ADMIN_DATA', 'ไม่พบรหัสผู้ใช้ LINE ของคำขอที่ต้องการลบ');
  }
  return withScriptLock_(function () {
    const removed = deleteAccessRequestsByUserId_(lineUserId);
    if (!removed) {
      throw appError_('REQUEST_NOT_FOUND', 'ไม่พบคำขอลงทะเบียนนี้ อาจถูกดำเนินการไปแล้ว กรุณารีเฟรชข้อมูล');
    }
    console.log('adminRejectAccessRequest by=' + admin.userId + ' lineUserId=' + maskLineId_(lineUserId));
    return {
      ok: true,
      code: 'SUCCESS',
      message: 'ปฏิเสธและลบคำขอลงทะเบียนแล้ว',
      lineUserId: lineUserId
    };
  });
}

// ====== ระบบหลังบ้าน: Dashboard ======

function makeAdminLogEntry_(row, ts) {
  const type = cellText_(row[4]);
  const meta = TYPE_META[type];
  const distance = toFiniteNumber_(row[6]);
  const accuracy = toFiniteNumber_(row[7]);
  return {
    timestamp: ts.toISOString(),
    timestampText: formatThaiDateTime_(ts),
    timeText: Utilities.formatDate(ts, TIME_ZONE, 'HH:mm:ss'),
    lineUserId: cellText_(row[1]),
    empId: cellText_(row[2]),
    empName: cellText_(row[3]) || cellText_(row[2]),
    type: type,
    typeLabel: meta ? meta.labelTh : type,
    branchName: cellText_(row[5]),
    distanceMeters: distance === null ? null : roundTo_(distance, 1),
    accuracyMeters: accuracy === null ? null : roundTo_(accuracy, 1),
    latLng: cellText_(row[8]),
    photoUrl: cellText_(row[9])
  };
}

function makeAdminRosterItem_(emp, agg, isKnown) {
  const checkIn = agg ? agg.checkIn : null;
  const state = checkIn ? 'working' : 'not_arrived';

  return {
    lineUserId: emp.lineUserId || '',
    empId: emp.empId || '',
    empName: emp.empName || (agg && agg.anyName) || '-',
    defaultBranch: emp.defaultBranch || '',
    defaultBranchName: emp.defaultBranchName || '',
    status: emp.status || 'Inactive',
    isKnown: Boolean(isKnown),
    state: state,
    checkIn: checkIn,
    // คงไว้เป็น null เพื่อความเข้ากันได้กับ admin.html เวอร์ชันเก่า (ระบบไม่มีเช็คเอาท์แล้ว)
    checkOut: null,
    lastLog: agg ? agg.lastLog : null,
    logCount: agg ? agg.logCount : 0
  };
}

function adminRosterPriority_(item) {
  if (!item.isKnown) return 5;
  if (item.status !== 'Active') return 4;
  if (item.state === 'working') return 0;
  return 3;
}

/**
 * สร้างข้อมูลทั้งหมดที่ Dashboard ต้องใช้สำหรับวันที่ที่เลือก (ค่าเริ่มต้น = วันนี้ตามเวลาไทย)
 */
function buildAdminDashboardData_(payload) {
  const now = new Date();
  const today = getBangkokTodayString_(now);
  const requestedDate = cellText_(payload && payload.date);
  const dateStr = requestedDate || today;

  const dayStart = parseBangkokDateStart_(dateStr);
  if (!dayStart) {
    throw appError_('INVALID_DATE', 'รูปแบบวันที่ไม่ถูกต้อง (ต้องเป็น YYYY-MM-DD)');
  }

  const DAY_MS = 24 * 60 * 60 * 1000;
  const startMs = dayStart.getTime();
  const endMs = startMs + DAY_MS;
  const trendStartMs = startMs - 6 * DAY_MS;

  const branches = readBranches_().map(function (branch) {
    return { id: branch.id, name: branch.name };
  });
  const branchNameById = Object.create(null);
  branches.forEach(function (branch) {
    branchNameById[branch.id] = branch.name;
  });

  const employees = readEmployeesAdmin_().map(function (emp) {
    return {
      lineUserId: emp.lineUserId,
      empId: emp.empId,
      empName: emp.empName,
      defaultBranch: emp.defaultBranch,
      defaultBranchName: branchNameById[emp.defaultBranch] || emp.defaultBranch,
      status: emp.status
    };
  });

  // ถังนับแนวโน้ม 7 วันย้อนหลังถึงวันที่เลือก (นับเฉพาะเช็คอินเข้างาน)
  const trendOrder = [];
  const trendBuckets = Object.create(null);
  for (let i = 0; i < 7; i++) {
    const ms = trendStartMs + i * DAY_MS;
    const key = Utilities.formatDate(new Date(ms), TIME_ZONE, 'yyyy-MM-dd');
    trendOrder.push(key);
    trendBuckets[key] = { checkIn: Object.create(null) };
  }

  const selectedLogs = [];
  const logSheet = getSheet_(SHEET_LOGS);
  const lastRow = logSheet.getLastRow();
  if (lastRow >= 2) {
    const values = logSheet.getRange(2, 1, lastRow - 1, 10).getValues();
    for (let i = 0; i < values.length; i++) {
      const row = values[i];
      const ts = parseLogTimestamp_(row[0]);
      if (!ts) continue;
      const ms = ts.getTime();
      if (ms < trendStartMs || ms >= endMs) continue;

      const type = cellText_(row[4]);
      const empId = cellText_(row[2]);
      const bucket = trendBuckets[Utilities.formatDate(ts, TIME_ZONE, 'yyyy-MM-dd')];
      if (bucket && empId && type === 'CheckIn') {
        bucket.checkIn[empId] = true;
      }
      if (ms >= startMs && ms < endMs) {
        selectedLogs.push({ ts: ts, entry: makeAdminLogEntry_(row, ts) });
      }
    }
  }

  // รายการล่าสุดก่อน แล้วจึงตัดเหลือจำนวนสูงสุดที่ส่งกลับ
  const selectedAsc = selectedLogs.slice().sort(function (a, b) {
    return a.ts.getTime() - b.ts.getTime();
  });
  const logsDesc = selectedLogs.slice().sort(function (a, b) {
    return b.ts.getTime() - a.ts.getTime();
  });
  const logs = logsDesc.slice(0, ADMIN_LOG_LIMIT).map(function (item) { return item.entry; });

  // สรุปต่อพนักงานในวันที่เลือก (สถานะอิงเฉพาะรายการเช็คอินเข้างาน)
  const aggByEmp = Object.create(null);
  selectedAsc.forEach(function (item) {
    const log = item.entry;
    const key = log.empId || ('__unknown__' + log.empName);
    if (!aggByEmp[key]) {
      aggByEmp[key] = {
        checkIn: null, lastLog: null, logCount: 0,
        anyName: log.empName, lineUserId: log.lineUserId
      };
    }
    const agg = aggByEmp[key];
    agg.logCount++;
    agg.lastLog = log;
    if (log.empName) agg.anyName = log.empName;
    if (log.type === 'CheckIn' && !agg.checkIn) agg.checkIn = log;
  });

  const roster = [];
  const knownEmpIds = Object.create(null);
  employees.forEach(function (emp) {
    if (emp.empId) knownEmpIds[emp.empId] = true;
    const agg = emp.empId ? aggByEmp[emp.empId] : null;
    roster.push(makeAdminRosterItem_(emp, agg, true));
  });
  Object.keys(aggByEmp).forEach(function (key) {
    if (knownEmpIds[key]) return;
    const agg = aggByEmp[key];
    const isUnknownKey = key.indexOf('__unknown__') === 0;
    roster.push(makeAdminRosterItem_({
      lineUserId: agg.lineUserId || '',
      empId: isUnknownKey ? '' : key,
      empName: agg.anyName || '-',
      defaultBranch: '',
      defaultBranchName: '',
      status: 'Inactive'
    }, agg, false));
  });

  roster.sort(function (a, b) {
    const diff = adminRosterPriority_(a) - adminRosterPriority_(b);
    if (diff !== 0) return diff;
    return String(a.empId || a.empName).localeCompare(String(b.empId || b.empName));
  });

  const stats = {
    totalEmployees: employees.length,
    activeEmployees: 0,
    inactiveEmployees: 0,
    checkedInCount: 0,
    notCheckedInCount: 0,
    unknownLogEmployeeCount: 0,
    totalCheckInEvents: 0,
    totalLogs: selectedLogs.length,
    // ฟิลด์ความเข้ากันได้กับ admin.html เวอร์ชันเก่า (ระหว่างรอ GitHub Pages อัปเดต)
    workingCount: 0,
    completedCount: 0,
    checkoutOnlyCount: 0,
    totalCheckOutEvents: 0
  };
  roster.forEach(function (item) {
    if (!item.isKnown) {
      stats.unknownLogEmployeeCount++;
      return;
    }
    if (item.status !== 'Active') {
      stats.inactiveEmployees++;
      return;
    }
    stats.activeEmployees++;
    if (item.checkIn) stats.checkedInCount++;
    else stats.notCheckedInCount++;
  });
  selectedLogs.forEach(function (item) {
    if (item.entry.type === 'CheckIn') stats.totalCheckInEvents++;
    else if (item.entry.type === 'CheckOut') stats.totalCheckOutEvents++;
  });
  // ระบบมีเฉพาะเช็คอิน: ทุกคนที่เช็คอินแล้วถือเป็น "เข้างานแล้ว" ไม่มีการนับออกงาน
  stats.workingCount = stats.checkedInCount;
  stats.completedCount = 0;
  stats.checkoutOnlyCount = 0;

  const trend = trendOrder.map(function (key) {
    const bucket = trendBuckets[key];
    return {
      date: key,
      label: Utilities.formatDate(new Date(key + 'T00:00:00+07:00'), TIME_ZONE, 'dd/MM'),
      checkInCount: Object.keys(bucket.checkIn).length,
      checkOutCount: 0,
      isSelected: key === dateStr
    };
  });

  return {
    serverTime: now.toISOString(),
    today: today,
    selectedDate: dateStr,
    isToday: dateStr === today,
    dateLabel: formatThaiDateFromMs_(startMs),
    dateLabelLong: formatThaiDateLongFromMs_(startMs),
    branches: branches,
    employees: employees,
    stats: stats,
    roster: roster,
    logs: logs,
    logsTotal: selectedLogs.length,
    logsTruncated: selectedLogs.length > logs.length,
    trend: trend,
    requests: readAccessRequests_(),
    admins: listAdminsForDashboard_(),
    notification: getNotifyStatus_()
  };
}

// ====== ระบบหลังบ้าน: จัดการพนักงาน ======

function adminSaveEmployee_(payload, admin) {
  const mode = cellText_(payload && payload.mode).toLowerCase();
  if (mode !== 'create' && mode !== 'update') {
    throw appError_('INVALID_EMPLOYEE_DATA', 'รูปแบบคำสั่งบันทึกพนักงานไม่ถูกต้อง');
  }
  const input = validateEmployeeInput_(payload || {});

  return withScriptLock_(function () {
    const branch = findBranchById_(readBranches_(), input.defaultBranch);
    if (!branch) {
      throw appError_('BRANCH_NOT_FOUND', 'ไม่พบสาขาเริ่มต้นที่เลือก กรุณาเลือกสาขาใหม่');
    }

    const rows = readEmployeesAdmin_();
    let target = null;
    for (let i = 0; i < rows.length; i++) {
      if (rows[i].lineUserId === input.lineUserId) {
        target = rows[i];
        break;
      }
    }

    const empKey = input.empId.toUpperCase();
    for (let j = 0; j < rows.length; j++) {
      if (mode === 'update' && rows[j].lineUserId === input.lineUserId) continue;
      if (rows[j].empId && rows[j].empId.toUpperCase() === empKey) {
        throw appError_('EMP_ID_DUPLICATE', 'รหัสพนักงาน ' + input.empId + ' ถูกใช้งานแล้ว กรุณาใช้รหัสอื่น');
      }
    }

    const sheet = getSheet_(SHEET_EMPLOYEES);
    if (mode === 'create') {
      if (target) {
        throw appError_('EMPLOYEE_EXISTS', 'มี LINE User ID นี้ในทะเบียนพนักงานแล้ว หากต้องการแก้ไขให้ใช้ปุ่มแก้ไข');
      }
      sheet.appendRow([input.lineUserId, input.empId, input.empName, input.defaultBranch, input.status]);
    } else {
      if (!target) {
        throw appError_('EMPLOYEE_NOT_FOUND', 'ไม่พบข้อมูลพนักงานที่ต้องการแก้ไข กรุณารีเฟรชข้อมูลแล้วลองใหม่');
      }
      sheet.getRange(target.rowNumber, 1, 1, 5).setValues([[
        input.lineUserId, input.empId, input.empName, input.defaultBranch, input.status
      ]]);
    }

    // เมื่อเพิ่ม/บันทึกพนักงานสำเร็จ ให้ลบคำขอลงทะเบียนที่ค้างอยู่ของคนนี้อัตโนมัติ (ถ้ามี)
    try {
      deleteAccessRequestsByUserId_(input.lineUserId);
    } catch (cleanupErr) {
      console.error('deleteAccessRequestsByUserId_ failed: ' + (cleanupErr && cleanupErr.stack ? cleanupErr.stack : cleanupErr));
    }

    console.log('adminSaveEmployee mode=' + mode + ' by=' + admin.userId + ' lineUserId=' + maskLineId_(input.lineUserId) + ' empId=' + input.empId);
    return {
      ok: true,
      code: 'SUCCESS',
      message: mode === 'create' ? 'เพิ่มพนักงานสำเร็จ' : 'บันทึกการแก้ไขพนักงานสำเร็จ',
      mode: mode,
      employee: {
        lineUserId: input.lineUserId,
        empId: input.empId,
        empName: input.empName,
        defaultBranch: input.defaultBranch,
        defaultBranchName: branch.name,
        status: input.status
      }
    };
  });
}

function adminDeleteEmployee_(payload, admin) {
  const lineUserId = cellText_(payload && payload.lineUserId);
  if (!lineUserId) {
    throw appError_('INVALID_EMPLOYEE_DATA', 'ไม่พบ LINE User ID ของพนักงานที่ต้องการลบ');
  }

  return withScriptLock_(function () {
    const rows = readEmployeesAdmin_();
    let target = null;
    for (let i = 0; i < rows.length; i++) {
      if (rows[i].lineUserId === lineUserId) {
        target = rows[i];
        break;
      }
    }
    if (!target) {
      throw appError_('EMPLOYEE_NOT_FOUND', 'ไม่พบข้อมูลพนักงานที่ต้องการลบ อาจถูกลบไปแล้ว กรุณารีเฟรชข้อมูล');
    }

    getSheet_(SHEET_EMPLOYEES).deleteRow(target.rowNumber);
    console.log('adminDeleteEmployee by=' + admin.userId + ' lineUserId=' + maskLineId_(lineUserId) + ' empId=' + target.empId);
    return {
      ok: true,
      code: 'SUCCESS',
      message: 'ลบพนักงาน ' + (target.empName || target.empId || lineUserId) + ' ออกจากทะเบียนแล้ว',
      lineUserId: lineUserId
    };
  });
}

// ====== ระบบหลังบ้าน: ตัวกระจายคำสั่ง admin* ======

function handleAdminRequest_(action, payload) {
  if (action === 'adminDashboard') {
    const admin = requireAdmin_(payload);
    const data = buildAdminDashboardData_(payload);
    return jsonOutput_(Object.assign({ ok: true, adminUserId: admin.userId }, data));
  }
  if (action === 'adminSaveEmployee') {
    const admin = requireAdmin_(payload);
    return jsonOutput_(adminSaveEmployee_(payload, admin));
  }
  if (action === 'adminDeleteEmployee') {
    const admin = requireAdmin_(payload);
    return jsonOutput_(adminDeleteEmployee_(payload, admin));
  }
  if (action === 'adminRejectAccessRequest') {
    const admin = requireAdmin_(payload);
    return jsonOutput_(adminRejectAccessRequest_(payload, admin));
  }
  if (action === 'adminAddAdmin') {
    const admin = requireAdmin_(payload);
    return jsonOutput_(adminAddAdmin_(payload, admin));
  }
  if (action === 'adminRemoveAdmin') {
    const admin = requireAdmin_(payload);
    return jsonOutput_(adminRemoveAdmin_(payload, admin));
  }
  if (action === 'adminTestNotification') {
    const admin = requireAdmin_(payload);
    const result = adminSendTestNotification_();
    console.log('adminTestNotification by=' + admin.userId + ' sent=' + result.sentCount + ' failed=' + result.failedCount);
    return jsonOutput_(result);
  }
  throw appError_('INVALID_ACTION', 'ไม่รู้จักคำสั่งของผู้ดูแลระบบ');
}

// ====== doPost: บันทึกเวลาเข้างาน (เช็คอิน) ======

function buildSuccessMessage_(type, empName, branchName, serverNow, distanceMeters) {
  return TYPE_META[type].actionTh + ' สำเร็จ\n' +
    'เวลา: ' + formatThaiDateTime_(serverNow) + '\n' +
    'พนักงาน: ' + empName + '\n' +
    'สาขา: ' + branchName + '\n' +
    'ระยะห่างจากสาขา: ' + formatMeters_(distanceMeters) + ' เมตร';
}

/**
 * POST body (Content-Type: text/plain;charset=utf-8) เป็น JSON:
 * {
 *   userId, type: "CheckIn" (รองรับเฉพาะเช็คอินเข้างาน), branchId,
 *   lat, lng, accuracy, imageBase64 (data:image/jpeg;base64,...)
 * }
 * ไม่รับเวลา (timestamp) จาก Client — ใช้ new Date() ฝั่ง Server เท่านั้น
 */
function doPost(e) {
  let lock = null;
  let lockAcquired = false;

  try {
    if (!e || !e.postData || typeof e.postData.contents !== 'string' || !e.postData.contents) {
      throw appError_('INVALID_REQUEST', 'ไม่พบข้อมูลที่ส่งมา กรุณาลองใหม่อีกครั้ง');
    }

    let payload;
    try {
      payload = JSON.parse(e.postData.contents);
    } catch (parseErr) {
      throw appError_('INVALID_JSON', 'รูปแบบข้อมูลที่ส่งมาไม่ถูกต้อง กรุณาลองใหม่อีกครั้ง');
    }
    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
      throw appError_('INVALID_JSON', 'รูปแบบข้อมูลที่ส่งมาไม่ถูกต้อง กรุณาลองใหม่อีกครั้ง');
    }

    // คำสั่งของระบบหลังบ้าน: adminDashboard / adminSaveEmployee / adminDeleteEmployee /
    // adminRejectAccessRequest / adminTestNotification
    // คำสั่งของพนักงาน: requestAccess (ส่งคำขอลงทะเบียนเมื่อยังไม่มีข้อมูลในแท็บ Employees)
    if (payload.action !== undefined && payload.action !== null && cellText_(payload.action) !== '') {
      const action = cellText_(payload.action);
      if (action.indexOf('admin') === 0) {
        return handleAdminRequest_(action, payload);
      }
      if (action === 'requestAccess') {
        return jsonOutput_(handleRequestAccess_(payload));
      }
      throw appError_('INVALID_ACTION', 'ไม่รู้จักคำสั่งที่ร้องขอ');
    }

    // 1) ตรวจสอบตัวตนและสถานะพนักงาน
    const userId = cellText_(payload.userId);
    if (!userId) {
      throw appError_('UNAUTHORIZED', 'ไม่พบรหัสผู้ใช้ LINE กรุณาเปิดแอปผ่าน LINE ใหม่อีกครั้ง');
    }

    const emp = readEmployeesMap_().get(userId);
    if (!emp) {
      throw appError_('UNAUTHORIZED', 'ไม่พบข้อมูลพนักงานสำหรับบัญชี LINE นี้ กรุณาติดต่อผู้ดูแลระบบ');
    }
    if (!emp.isActive) {
      throw appError_('INACTIVE', 'บัญชีของคุณถูกปิดการใช้งาน (Status ไม่ใช่ Active) กรุณาติดต่อผู้ดูแลระบบ');
    }
    if (!emp.empId) {
      throw appError_('EMPLOYEE_CONFIG_ERROR', 'ข้อมูลรหัสพนักงาน (EmpID) ไม่ครบถ้วน กรุณาติดต่อผู้ดูแลระบบ');
    }
    const empName = emp.empName || emp.empId;

    // 2) ตรวจสอบประเภทและสาขา
    const type = cellText_(payload.type);
    if (VALID_TYPES.indexOf(type) === -1) {
      throw appError_('INVALID_TYPE', 'ประเภทการบันทึกไม่ถูกต้อง (รองรับเฉพาะ CheckIn เข้างานเท่านั้น)');
    }

    let branchId = cellText_(payload.branchId);
    if (!branchId) branchId = emp.defaultBranch;
    if (!branchId) {
      throw appError_('BRANCH_REQUIRED', 'กรุณาเลือกสาขาที่ปฏิบัติงาน');
    }

    const branch = findBranchById_(readBranches_(), branchId);
    if (!branch) {
      throw appError_('BRANCH_NOT_FOUND', 'ไม่พบสาขาที่เลือก กรุณาเลือกสาขาใหม่');
    }
    validateBranchConfig_(branch);

    // 3) ตรวจสอบพิกัดและคำนวณระยะทางจริงฝั่ง Server ด้วย Haversine Formula
    const lat = toFiniteNumber_(payload.lat);
    const lng = toFiniteNumber_(payload.lng);
    const accuracy = toFiniteNumber_(payload.accuracy);
    if (lat === null || lng === null || lat < -90 || lat > 90 || lng < -180 || lng > 180) {
      throw appError_('INVALID_LOCATION', 'พิกัดตำแหน่งไม่ถูกต้อง กรุณาลองใหม่อีกครั้ง');
    }
    if (accuracy === null || accuracy < 0) {
      throw appError_('INVALID_ACCURACY', 'ค่าความแม่นยำของตำแหน่งไม่ถูกต้อง กรุณาลองใหม่อีกครั้ง');
    }

    const distance = haversineMeters_(lat, lng, branch.lat, branch.lng);
    if (distance > branch.radiusMeters) {
      throw appError_(
        'OUT_OF_RANGE',
        'คุณอยู่ห่างจากสาขา ' + branch.name + ' ประมาณ ' + formatMeters_(distance) +
          ' เมตร ซึ่งเกินระยะที่กำหนด (' + formatMeters_(branch.radiusMeters) +
          ' เมตร) กรุณาไปที่สาขาแล้วลองใหม่อีกครั้ง',
        { distanceMeters: roundTo_(distance, 1), branchName: branch.name }
      );
    }

    // 4) ตรวจสอบรูปภาพและ decode เป็น bytes (ต้องเป็น JPEG)
    const imageBytes = decodeJpegBase64_(payload.imageBase64);
    getSheet_(SHEET_LOGS); // ตรวจสอบว่ามีแท็บ Logs ก่อนเริ่มสร้างไฟล์บน Drive

    // 5) ล็อกสคริปต์เพื่อป้องกัน Race Condition (รอคิวไม่เกิน 15 วินาที)
    lock = LockService.getScriptLock();
    try {
      lock.waitLock(LOCK_TIMEOUT_MS);
      lockAcquired = true;
    } catch (lockErr) {
      throw appError_('LOCK_TIMEOUT', 'ระบบมีผู้ใช้งานจำนวนมาก กรุณารอสักครู่แล้วลองใหม่อีกครั้ง');
    }

    // ใช้เวลาจากฝั่ง Server เท่านั้น (หลังได้ล็อกแล้ว)
    const serverNow = new Date();

    // 6) ป้องกันการกดเช็คอินซ้ำภายใน 5 นาทีล่าสุด
    const duplicateAt = findRecentDuplicate_(emp.empId, type, serverNow);
    if (duplicateAt) {
      const elapsed = serverNow.getTime() - duplicateAt.getTime();
      const waitSeconds = Math.max(1, Math.ceil((DUPLICATE_WINDOW_MS - elapsed) / 1000));
      const waitText = waitSeconds >= 60
        ? Math.ceil(waitSeconds / 60) + ' นาที'
        : waitSeconds + ' วินาที';
      throw appError_(
        'DUPLICATE_ACTION',
        'คุณได้บันทึก' + TYPE_META[type].labelTh + 'ไปแล้วเมื่อเวลา ' + formatThaiTime_(duplicateAt) +
          ' น. กรุณารออีกประมาณ ' + waitText + ' แล้วลองใหม่อีกครั้ง',
        { retryAfterSeconds: waitSeconds }
      );
    }

    // 7) บันทึกรูปภาพลง Google Drive และบันทึกแถวใหม่ในแท็บ Logs
    const distanceMeters = roundTo_(distance, 1);
    const accuracyMeters = roundTo_(accuracy, 1);
    const latLng = lat.toFixed(6) + ',' + lng.toFixed(6);

    const photo = savePhotoToDrive_(imageBytes, emp.empId, type, serverNow);
    const logSheet = getSheet_(SHEET_LOGS);
    try {
      logSheet.appendRow([
        serverNow, userId, emp.empId, empName, type,
        branch.name, distanceMeters, accuracyMeters, latLng, photo.url
      ]);
    } catch (appendErr) {
      // ลบไฟล์ที่เพิ่งสร้างเพื่อไม่ให้มีรูปกำพร้าใน Drive
      try { photo.file.setTrashed(true); } catch (cleanupErr) { /* ไม่ต้องทำอะไร */ }
      throw appendErr;
    }

    // ปล่อยล็อกก่อนส่งแจ้งเตือน LINE เพื่อลดเวลารอคิวของผู้ใช้อื่น
    if (lockAcquired && lock) {
      try {
        lock.releaseLock();
      } catch (releaseErr) {
        console.error('releaseLock failed: ' + releaseErr);
      }
      lockAcquired = false;
      lock = null;
    }

    // 8) แจ้งเตือนเจ้านายผ่าน LINE Messaging API (หากตั้งค่าไว้) — ล้มเหลวได้โดยไม่กระทบการบันทึก
    try {
      const notifyResult = sendBossNotifications_(
        type,
        { empId: emp.empId, empName: empName },
        branch,
        serverNow,
        distanceMeters,
        photo.url
      );
      if (notifyResult.attempted && notifyResult.failedCount > 0) {
        console.error('Boss notification partially failed: ' + JSON.stringify(notifyResult.results));
      }
    } catch (notifyErr) {
      console.error('Boss notification error: ' + (notifyErr && notifyErr.stack ? notifyErr.stack : notifyErr));
    }

    // 9) ตอบกลับพร้อมข้อความสรุปเวลาและระยะห่าง
    return jsonOutput_({
      ok: true,
      code: 'SUCCESS',
      message: buildSuccessMessage_(type, empName, branch.name, serverNow, distanceMeters),
      type: type,
      typeLabel: TYPE_META[type].labelTh,
      timestamp: serverNow.toISOString(),
      timestampText: formatThaiDateTime_(serverNow),
      empId: emp.empId,
      empName: empName,
      branchId: branch.id,
      branchName: branch.name,
      distanceMeters: distanceMeters,
      accuracyMeters: accuracyMeters,
      latLng: latLng,
      photoUrl: photo.url
    });
  } catch (err) {
    return errorOutput_(err, 'doPost');
  } finally {
    if (lockAcquired && lock) {
      try {
        lock.releaseLock();
      } catch (releaseErr) {
        console.error('releaseLock failed: ' + releaseErr);
      }
    }
  }
}


