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
  - พนักงานกดส่งคำขอจากหน้า LIFF → `POST { action: "requestAccess", userId, displayName, idToken }` — Server ตรวจ `idToken` กับ LINE Verify API (`LINE_LOGIN_CHANNEL_ID`) และต้องมี `sub` ตรงกับ `userId` (กันการยิงคำขอด้วย userId ปลอม; ต้องมี Scope `openid` ใน LIFF)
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
- เพิ่มฟิลด์ความเข้ากันได้กับหน้าเว็บเวอร์ชันเก่า (`stats.workingCount`, `stats.completedCount`, `stats.checkoutOnlyCount`, `stats.totalCheckOutEvents`, `roster[].checkOut`, `trend[].checkOutCount`) → สร้าง Version 7 และอัปเดต production deployment เป็น Version 7 (ระหว่างรอ GitHub Pages deploy หน้าเว็บใหม่)
- แก้ตามผลตรวจ `code-reviewer`: บังคับ LINE ID token ใน `requestAccess`, `authorizeApp()` ตรวจหัวตารางครบ 5 แท็บ, `adminRejectAccessRequest` ใช้ `INVALID_ADMIN_DATA` เมื่อขาด `lineUserId`, แก้เอกสาร `roster[].checkOut`/`richmenu/README.md` → สร้าง Version 8 และอัปเดต production deployment เป็น Version 8 (ล่าสุด)
- รัน `setupSpreadsheet()` ผ่าน deployment ชั่วคราว → สร้างแท็บ `Requests` และ `Admins` (ลบ deployment ชั่วคราวแล้ว)
- Push GitHub repo `main`:
  - `d9e2478` — "Switch to check-in only; add employee requests and admin management"
  - `efdd1de` — "Add PROJECT_NOTES.md deployment and maintenance notes"
  - `e9d782b` — "Deploy GitHub Pages via Actions workflow (static files)"
  - `5148cda` — "Use ubuntu-22.04 runner for Pages deploy"
- เปลี่ยน GitHub Pages จาก build_type `legacy` (Jekyll) เป็น `workflow` และเพิ่มไฟล์ `.github/workflows/pages.yml` (อัปโหลดไฟล์ static ทั้ง repo แล้ว deploy ด้วย `actions/deploy-pages`) เนื่องจาก legacy build ค้างในคิว/ล้มเหลว — หลัง push ขึ้น `main` ให้ดูสถานะที่แท็บ **Actions** ของ repo (workflow "Deploy static site to Pages")
- ตรวจ production URL แล้ว: `GET ?action=init` คืน 3 สาขา; `POST {action:"requestAccess"}` ที่ไม่มี userId คืน `UNAUTHORIZED` (ยืนยันว่าโค้ดใหม่ทำงาน)

## วิธีอัปเดตครั้งถัดไป (สำคัญมาก!)

1. แก้โค้ดที่ workspace: `gas/Code.gs`, `index.html`, `admin.html`, `README.md`, `richmenu/`
2. **Apps Script:**
   - วาง `gas/Code.gs` ทับในไฟล์ `รหัส` ของโปรเจกต์ Apps Script (`1732Gf-...`) หรือใช้ `clasp` (ดูด้านล่าง)
   - สร้าง Version ใหม่ → Deploy → Manage deployments → แก้ deployment `AKfycbzWOAG...` → เลือก Version ใหม่ → Deploy (URL เดิมไม่เปลี่ยน)
   - ฟังก์ชันที่ควรรันหลังแก้: `setupSpreadsheet()` (ถ้าเพิ่มแท็บ), `setupRichMenu()` (ถ้าแก้เมนู/รายชื่อผู้ดูแล)
3. **GitHub Pages:** commit + push ไฟล์ `index.html`, `admin.html` (และ `richmenu/` ถ้าแก้) ขึ้น branch `main` → GitHub Actions workflow **"Deploy static site to Pages"** (`.github/workflows/pages.yml`) จะ deploy ไฟล์ static ให้อัตโนมัติ (ดูสถานะที่แท็บ Actions ของ repo) — ถ้าคิวค้างให้รอหรือกด Re-run jobs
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
- Deployment เก่า (Version 1–3) ยังอยู่ใน Apps Script แต่ URL ที่หน้าเว็บใช้ (`AKfycbzWOAG...`) อัปเดตเป็น Version 8 แล้ว (วันที่ 31/12/2026 เวลาไทย)
- **สถานะ GitHub Pages (ล่าสุด):** push ไฟล์ใหม่ขึ้น `main` แล้ว แต่ workflow "Deploy static site to Pages" ยังค้าง `queued` ไม่ได้ runner (affected ทั้ง legacy Pages build และ workflow ปกติ; GitHub Status ระบุ operational) — เมื่อ runner กลับมา ให้ตรวจแท็บ Actions และตรวจหน้าเว็บจริงว่ามี `requestAccessBtn` และไม่มี `typeCheckOutBtn`
- หน้าเว็บเวอร์ชันใหม่ต้องมี `liff.getIDToken()` ส่งไปกับ `requestAccess` (ถ้า Pages ยังเป็นเวอร์ชันเก่าอยู่ ให้ถือว่า requestAccess ยังใช้งานไม่ได้จนกว่า Pages จะอัปเดต)
- ทดสอบอัตโนมัติที่ทำรอบนี้: ตรวจ syntax ผ่าน; backend mock 41 tests ผ่าน; browser mock (Playwright + Chrome) 31 tests ผ่าน

## Subagents ที่กำหนดไว้ให้ช่วยงาน (OpenCode)

- `.opencode/agents/code-reviewer.md` — `code-reviewer` ตรวจโค้ดแบบอ่านอย่างเดียว (ห้ามแก้ไฟล์/รัน shell)
- `.opencode/agents/verifier.md` — `verifier` ตรวจ syntax / รันเทส / เช็คสถานะ GitHub Actions–Pages (ห้ามแก้ไฟล์/push/deploy)
- `.opencode/agents/researcher.md` — `researcher` ค้นคว้าเอกสารออนไลน์แบบอ่านอย่างเดียว
- `AGENTS.md` — คำสั่งโปรเจกต์ให้ main agent เรียก subagent ช่วยงานเมื่อแยกงานได้ และสรุปกฎสำคัญของโปรเจกต์
- วิธีเรียกใช้: สั่ง main agent ว่า "ใช้ code-reviewer ตรวจ..." / "ให้ verifier รันเทส..." หรือเรียกผ่าน tool `subagent` ด้วยชื่อ agent เหล่านั้น (กำหนดนิยามไว้ใน `.opencode/agents/` แล้ว)

## ไฟล์สำคัญ

- `index.html` — หน้าพนักงาน (LIFF)
- `admin.html` — หน้าหลังบ้าน (LIFF)
- `gas/Code.gs` — Backend Apps Script
- `README.md` — คู่มือเต็ม
- `richmenu/` — รูปและซอร์ส Rich Menu
- `PROJECT_NOTES.md` — ไฟล์บันทึกนี้
- `AGENTS.md` + `.opencode/agents/` — คำสั่งโปรเจกต์และนิยาม subagents
