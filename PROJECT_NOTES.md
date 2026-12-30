# บันทึกโครงการ: ระบบตอกบัตรเข้างานผ่าน LINE LIFF

อัปเดตล่าสุด: 30/12/2026

## ลิงก์และรหัสอ้างอิงสำคัญ

| รายการ | ค่า |
|---|---|
| Google Sheets | https://docs.google.com/spreadsheets/d/1uBiym2FZhCUtsuSLQJbWIj8_RATsaULuw2XUqSzCSv0/edit (ชื่อ "ตอกบัตรพนักงาน") |
| Apps Script project | https://script.google.com/u/0/home/projects/1732Gf-GyMbPQpwdxaJPqyQn3iL-wcZW5dcG023sQ0PnOgAA37v7pZQPq/edit (ผูกกับชีต; ไฟล์โค้ดในโปรเจกต์ชื่อ `รหัส`) |
| GAS Web App URL (production) | `https://script.google.com/macros/s/AKfycbzWOAGM2FWLm_iRHquzpbqxomvG4EcO6N2PWrjXrtY7KeNdtrW0wn2jgy43ULBi6ijx/exec` |
| Production Deployment ID | `AKfycbzWOAGM2FWLm_iRHquzpbqxomvG4EcO6N2PWrjXrtY7KeNdtrW0wn2jgy43ULBi6ijx` |
| GitHub repo | https://github.com/parinyaparsitsilsiri-sketch/attendance-liff (branch `main`) |
| GitHub Pages | https://parinyaparsitsilsiri-sketch.github.io/attendance-liff/ |
| LIFF พนักงาน | `2013451187-vxgnCEvi` → https://liff.line.me/2013451187-vxgnCEvi |
| LIFF ผู้ดูแล | `2013451187-OIx3YH9K` → https://liff.line.me/2013451187-OIx3YH9K |
| โฟลเดอร์ Drive รูป | `ROOT_FOLDER_ID` ใน `gas/Code.gs` = `1vDKPm98AReMUgtqsE3Ch5_hvSjHx0Gwe` |
| Spreadsheet ID | `1uBiym2FZhCUtsuSLQJbWIj8_RATsaULuw2XUqSzCSv0` |

## สิ่งที่เปลี่ยนรอบนี้ (30/12/2026)

### 1) เช็คอินเข้างานอย่างเดียว (ไม่มีออกงาน)

- `index.html`: เอาปุ่ม/ตัวเลือก `CheckOut` ออก, ส่ง `type: "CheckIn"` เสมอ; หน้า "ไม่พบข้อมูลพนักงาน" เพิ่มปุ่ม **"ส่งคำขอลงทะเบียน"**
- `gas/Code.gs`:
  - `VALID_TYPES = ['CheckIn']` — ส่ง `CheckOut` จะได้ `INVALID_TYPE`
  - `TYPE_META.CheckOut` คงไว้เพื่อแสดงประวัติเดิมเท่านั้น (label: "ออกงาน (รายการเดิม)")
  - `getNotifyConfig_()` กรอง `NOTIFY_TYPES` เหลือเฉพาะ `CheckIn` (ค่าเดิม `CheckIn,CheckOut` จึงทำงานได้โดยไม่ต้องแก้)
  - Dashboard: สถิติเหลือ `checkedInCount`, `notCheckedInCount`, `totalCheckInEvents`, `totalLogs`; `trend` มีแค่ `checkInCount`; `roster` มี state `working` / `not_arrived`
- `admin.html`: การ์ดสถิติ 4 ใบ, กราฟแนวโน้มแท่งเดียว, ตัวกรอง "เข้างานแล้ว / ยังไม่เข้างาน", ไม่มีป้าย/คอลัมน์ออกงาน (ยกเว้นประวัติเดิม)
- `richmenu/`: ข้อความเปลี่ยนเป็น "ตอกบัตรเข้างาน" + render PNG ใหม่แล้ว

### 2) ระบบบริหารจัดการคน

- **แท็บ "พนักงาน"** (`admin.html`): เพิ่ม/แก้ไข/ระงับ/ลบพนักงาน (ของเดิม) + กล่อง **คำขอลงทะเบียนรออนุมัติ**
  - พนักงานกดส่งคำขอจากหน้า LIFF → `POST { action: "requestAccess", userId, displayName }`
  - เก็บในแท็บ `Requests` (สร้างอัตโนมัติ)
  - ผู้ดูแลกด "อนุมัติ (เพิ่มเป็นพนักงาน)" → เปิดฟอร์มเพิ่มพนักงาน (เติม LINE ID/ชื่อให้) → บันทึกผ่าน `adminSaveEmployee` (`mode: "create"`) → ระบบลบคำขอให้อัตโนมัติ
  - ปุ่ม "ปฏิเสธ (ลบคำขอ)" → `adminRejectAccessRequest`
- **แท็บใหม่ "ผู้ดูแล"** (`admin.html`): เพิ่ม/ลบผู้ดูแลระบบในแอป
  - เก็บในแท็บ `Admins` (สร้างอัตโนมัติ) — `adminAddAdmin`, `adminRemoveAdmin`
  - `requireAdmin_` ตรวจสิทธิ์จาก `ADMIN_LINE_USER_IDS` + แท็บ `Admins`
  - ห้ามลบตัวเอง (`CANNOT_REMOVE_SELF`) และลบรายชื่อที่มาจาก Script Properties ไม่ได้ (`ADMIN_FROM_PROPERTY`)
  - `setupRichMenu()` ใช้ผู้ดูแลทุกคนจากทั้งสองแหล่ง

### ชีต/แท็บใน Google Sheets (สถานะปัจจุบัน)

- `Branches` (gid `1806001568`) — 3 สาขา: RVC (River City), ICS (Icon Siam), AST (Asiatique) รัศมี 300 ม.
- `Employees` (gid `482228522`) — 8 คน สถานะ Active
- `Logs` (gid `682295255`) — 8 รายการ เป็น CheckIn ทั้งหมด (ยังไม่มีแถว CheckOut เดิม)
- `Requests` (gid `675521159`) — สร้างใหม่แล้ว (หัวคอลัมน์: `LINE_UserId`, `DisplayName`, `RequestedAt`, `Status`)
- `Admins` (gid `511301256`) — สร้างใหม่แล้ว (หัวคอลัมน์: `LINE_UserId`, `DisplayName`, `AddedBy`, `AddedAt`)

### Script Properties ที่ตั้งไว้แล้ว (ไม่บันทึกค่าลับในไฟล์นี้)

- `LINE_LOGIN_CHANNEL_ID` — ตั้งแล้ว
- `ADMIN_LINE_USER_IDS` — ตั้งแล้ว (1 คน)
- `LINE_CHANNEL_ACCESS_TOKEN` — ตั้งแล้ว
- `BOSS_NOTIFY_IDS` — ตั้งแล้ว (2 ปลายทาง)
- `NOTIFY_TYPES` — ยังเป็นค่าเดิม; โค้ดใหม่กรองเหลือ `CheckIn` อัตโนมัติ

## การ Deploy รอบนี้ (30/12/2026)

- อัปเดตโค้ด Apps Script ไฟล์ `รหัส` เป็น `gas/Code.gs` ล่าสุด → สร้าง Version 6 → อัปเดต production deployment (`AKfycbzWOAG...`, URL เดิม) เป็น Version 6
- รัน `setupSpreadsheet()` ผ่าน deployment ชั่วคราว → สร้างแท็บ `Requests` และ `Admins` (ลบ deployment ชั่วคราวแล้ว)
- Push GitHub repo `main` commit `d9e2478` — "Switch to check-in only; add employee requests and admin management"
- ตรวจ production URL แล้ว: `GET ?action=init` คืน 3 สาขา; `POST {action:"requestAccess"}` ที่ไม่มี userId คืน `UNAUTHORIZED` (ยืนยันว่าโค้ดใหม่ทำงาน)

## วิธีอัปเดตครั้งถัดไป (สำคัญมาก!)

1. แก้โค้ดที่ workspace: `gas/Code.gs`, `index.html`, `admin.html`, `README.md`, `richmenu/`
2. **Apps Script:**
   - วาง `gas/Code.gs` ทับในไฟล์ `รหัส` ของโปรเจกต์ Apps Script (`1732Gf-...`) หรือใช้ `clasp` (ดูด้านล่าง)
   - สร้าง Version ใหม่ → Deploy → Manage deployments → แก้ deployment `AKfycbzWOAG...` → เลือก Version ใหม่ → Deploy (URL เดิมไม่เปลี่ยน)
   - ฟังก์ชันที่ควรรันหลังแก้: `setupSpreadsheet()` (ถ้าเพิ่มแท็บ), `setupRichMenu()` (ถ้าแก้เมนู/รายชื่อผู้ดูแล)
3. **GitHub Pages:** commit + push ไฟล์ `index.html`, `admin.html` (และ `richmenu/` ถ้าแก้) ขึ้น branch `main` แล้วรอ Pages build ~1–3 นาที
4. ทดสอบ: เปิด LIFF พนักงาน → ส่งคำขอ/เช็คอิน; เปิด LIFF ผู้ดูแล → อนุมัติ/ปฏิเสธ, เพิ่ม/ลบผู้ดูแล, ดูแดชบอร์ด

### หมายเหตุการใช้ clasp จากเครื่องนี้

- `clasp` ไม่ได้ติดตั้ง global แต่มีใน npx cache: `%LOCALAPPDATA%\npm-cache\_npx\27bda8ea3e8461f3\node_modules\.bin\clasp.cmd` (เวอร์ชัน 3.4.1)
- ล็อกอิน Google เก็บใน `%USERPROFILE%\.clasprc.json` (บัญชี parinya.parsitsilsiri@gmail.com)
- GitHub credential เก็บใน Windows Credential Manager ผ่าน Git (`credential.helper=manager`) — ใช้ `git clone/push` ได้ตามปกติ
- Token/รหัสจริงไม่ได้บันทึกในไฟล์นี้

## ข้อควรรู้/สิ่งที่ยังทำได้ต่อ

- ผู้ดูแลที่เพิ่มผ่านแท็บ "ผู้ดูแล" จะเข้าเว็บหลังบ้านได้ทันที แต่ถ้าอยากเห็นปุ่ม "หลังบ้านผู้ดูแล" ใน Rich Menu ต้องรัน `setupRichMenu()` ใหม่
- รายชื่อใน `ADMIN_LINE_USER_IDS` (Script Properties) ลบจากหน้าเว็บไม่ได้ — ต้องแก้ใน Apps Script
- พนักงาน 7 จาก 8 คนในชีตใช้ `EmpID` เป็นค่าเดียวกับ LINE UserId (ข้อมูลเดิม) — แก้เป็นรหัสพนักงานจริงได้ในแท็บ "พนักงาน"
- ข้อมูล/รูป `CheckOut` เดิม (ถ้ามีในอนาคต) จะไม่ถูกลบ แต่จะแสดงเป็น "ออกงาน (รายการเดิม)" และไม่นับสถิติ
- Deployment เก่า (Version 1–3) ยังอยู่ใน Apps Script แต่ URL ที่หน้าเว็บใช้ (`AKfycbzWOAG...`) อัปเดตเป็น Version 6 แล้ว
- ทดสอบอัตโนมัติที่ทำรอบนี้: ตรวจ syntax ผ่าน; backend mock 41 tests ผ่าน; browser mock (Playwright + Chrome) 31 tests ผ่าน

## ไฟล์สำคัญ

- `index.html` — หน้าพนักงาน (LIFF)
- `admin.html` — หน้าหลังบ้าน (LIFF)
- `gas/Code.gs` — Backend Apps Script
- `README.md` — คู่มือเต็ม
- `richmenu/` — รูปและซอร์ส Rich Menu
- `PROJECT_NOTES.md` — ไฟล์บันทึกนี้
