# ระบบตอกบัตรเข้างานผ่าน LINE LIFF + Google Apps Script

ระบบเช็คอิน (เข้างาน) แบบ **Serverless** โดยไม่มีเซิร์ฟเวอร์ให้ดูแลเอง (ไม่มีการเช็คเอาท์/ออกงาน — ระบบรองรับเฉพาะเช็คอินเข้างาน):

- **Frontend พนักงาน:** `index.html` โฮสต์บน **GitHub Pages** และเปิดผ่าน **LINE LIFF**
- **Frontend หลังบ้าน:** `admin.html` (แยก LIFF app) สำหรับดูแดชบอร์ด จัดการพนักงาน และทดสอบแจ้งเตือน
- **Backend API:** `gas/Code.gs` ทำงานบน **Google Apps Script** (`doGet` / `doPost`)
- **ฐานข้อมูล:** **Google Sheets** (แท็บหลัก `Branches`, `Employees`, `Logs` + แท็บ `Requests` และ `Admins` ที่สร้างอัตโนมัติสำหรับระบบบริหารจัดการคน)
- **ที่เก็บรูปภาพ:** **Google Drive** (แยกโฟลเดอร์ตามประเภทและปี-เดือนอัตโนมัติ)
- **แจ้งเตือน:** **LINE Messaging API** (push ข้อความไปยังเจ้านายเมื่อมีคนเช็คอินเข้างาน)

> บันทึกเวลาใช้ `new Date()` จากฝั่ง Server เท่านั้น, ตรวจสอบระยะห่างด้วย Haversine Formula ฝั่ง Server, บังคับถ่ายภาพจากกล้องสดพร้อมลายน้ำ และป้องกันการกดบันทึกซ้ำภายใน 5 นาที

---

## สารบัญ

1. [ฟีเจอร์หลัก](#1-ฟีเจอร์หลัก)
2. [โครงสร้างโปรเจกต์](#2-โครงสร้างโปรเจกต์)
3. [ภาพรวมการทำงาน](#3-ภาพรวมการทำงาน)
4. [ตั้งค่า Google Sheets (ฐานข้อมูล)](#4-ตั้งค่า-google-sheets-ฐานข้อมูล)
5. [ตั้งค่า Google Drive (ที่เก็บรูป)](#5-ตั้งค่า-google-drive-ที่เก็บรูป)
6. [ตั้งค่าและ Deploy Google Apps Script](#6-ตั้งค่าและ-deploy-google-apps-script)
7. [ตั้งค่า GitHub Pages](#7-ตั้งค่า-github-pages)
8. [สร้าง LINE Login Channel และ LIFF App](#8-สร้าง-line-login-channel-และ-liff-app)
9. [การใช้งานจริงและการทดสอบ](#9-การใช้งานจริงและการทดสอบ)
10. [API Reference](#10-api-reference)
11. [แก้ไขปัญหาเบื้องต้น (Troubleshooting)](#11-แก้ไขปัญหาเบื้องต้น-troubleshooting)
12. [ข้อจำกัดและข้อควรระวังด้านความปลอดภัย](#12-ข้อจำกัดและข้อควรระวังด้านความปลอดภัย)
13. [ระบบหลังบ้าน (admin.html)](#13-ระบบหลังบ้าน-adminhtml)
14. [ตั้งค่าหลังบ้านและการแจ้งเตือน LINE](#14-ตั้งค่าหลังบ้านและการแจ้งเตือน-line)
15. [API หลังบ้าน (Admin Actions)](#15-api-หลังบ้าน-admin-actions)
16. [การแจ้งเตือนเจ้านายผ่าน LINE](#16-การแจ้งเตือนเจ้านายผ่าน-line)
17. [ทดสอบหลังบ้านและแก้ปัญหาเฉพาะหลังบ้าน](#17-ทดสอบหลังบ้านและแก้ปัญหาเฉพาะหลังบ้าน)
18. [Rich Menu (เมนูลัดในแชต LINE OA)](#18-rich-menu-เมนูลัดในแชต-line-oa)

---

## 1. ฟีเจอร์หลัก

| ด้าน | รายละเอียด |
|---|---|
| ตัวตนผู้ใช้ | ใช้ `profile.userId` จาก LINE LIFF โดยอัตโนมัติ |
| สิทธิ์การใช้งาน | ตรวจ `LINE_UserId` ในแท็บ `Employees` ต้องมีตัวตนและ `Status = Active` ทั้งฝั่ง Frontend และ Backend |
| ผู้ใช้ยังไม่ลงทะเบียน | แสดงกล่องรหัส `userId` พร้อมปุ่มคัดลอกให้ส่งให้ผู้ดูแลระบบ |
| ความเป็นส่วนตัวของพิกัด | `doGet` ส่งเฉพาะ `id`, `name` ของสาขาไปฝั่ง Client ไม่ส่งพิกัดหรือรัศมีจริง |
| ตรวจสอบระยะห่าง | คำนวณ Haversine ฝั่ง Server เทียบกับรัศมีของสาขา หากเกินระยะจะปฏิเสธและแจ้งระยะห่างจริง |
| กันบันทึกซ้ำ | ใช้ `LockService.getScriptLock()` รอคิวไม่เกิน 15 วินาที + ตรวจ `Type` เดียวกันภายใน 5 นาทีย้อนหลัง |
| กล้องสด 100% | ใช้ `getUserMedia` + `<video autoplay playsinline muted>` เท่านั้น ไม่มีปุ่มอัปโหลดไฟล์จากแกลเลอรี |
| รูปถ่าย | ย่อความกว้างไม่เกิน 640px, ประทับแถบลายน้ำสีดำโปร่งแสง (วันเวลา + ชื่อสาขา), แปลงเป็น JPEG คุณภาพ ~0.72 |
| GPS | ใช้ `enableHighAccuracy: true`, `timeout: 12000`, `maximumAge: 0` และปฏิเสธหาก `accuracy > MAX_GPS_ACCURACY` (ค่าเริ่มต้น 80 เมตร) |
| Google Drive | แยกโฟลเดอร์ `CheckIn_YYYY-MM`, ตั้งชื่อไฟล์ `EmpID_CheckIn_yyyyMMdd_HHmmss.jpg`, แชร์แบบ `ANYONE_WITH_LINK` (View) |
| เวลาที่บันทึก | ใช้ `new Date()` ฝั่ง Server หลังได้ล็อกแล้วเท่านั้น ไม่รับเวลาจาก Client |
| ประสบการณ์ใช้งาน | Mobile-first ภาษาไทยทั้งหมด, Loading state กันกดเบิ้ล, Error message ที่เข้าใจง่าย, ปิดหน้าต่าง LIFF อัตโนมัติหลัง 2 วินาทีเมื่อสำเร็จ |
| ระบบหลังบ้าน | `admin.html` แสดงแดชบอร์ดรายวัน (สถิติ, สถานะพนักงาน, แนวโน้ม 7 วัน, บันทึกเวลาและลิงก์รูป), จัดการพนักงาน (เพิ่ม/แก้ไข/ระงับ/ลบ), จัดการผู้ดูแลระบบ และทดสอบแจ้งเตือน LINE |
| บริหารจัดการคนด้วยตัวเอง | **พนักงาน:** แท็บ "พนักงาน" เพิ่ม/แก้ไข/ระงับ/ลบได้เอง และมีกล่อง **คำขอลงทะเบียนรออนุมัติ** — พนักงานที่ยังไม่มีข้อมูลในระบบกด "ส่งคำขอลงทะเบียน" จากหน้า LIFF แล้วผู้ดูแลกด **อนุมัติ** (เพิ่มเป็นพนักงาน) หรือ **ปฏิเสธ** (ลบคำขอ) ได้ทันที · **ผู้ดูแลระบบ:** แท็บ "ผู้ดูแล" เพิ่ม/ลบผู้ดูแลระบบได้เองในแอป (ไม่ต้องแก้ Script Properties) โดยเก็บรายชื่อผู้ดูแลที่เพิ่มในแอปไว้ในแท็บ `Admins` |
| ความปลอดภัยหลังบ้าน | ทุกคำขอต้องมี LINE ID token (`liff.getIDToken()`) — Server ตรวจกับ LINE Verify API และเทียบกับรายชื่อผู้ดูแล (`ADMIN_LINE_USER_IDS` + แท็บ `Admins`) |
| แจ้งเตือนเจ้านาย | หลังบันทึกสำเร็จ (และปล่อยล็อกแล้ว) ส่งข้อความ LINE ผ่าน Messaging API ไปยัง `BOSS_NOTIFY_IDS`; หากส่งไม่สำเร็จไม่กระทบการบันทึก |

---

## 2. โครงสร้างโปรเจกต์

```text
ตอกบัตรผ่านไลน์/
├── index.html          # Frontend พนักงาน (Single File) สำหรับ GitHub Pages / LINE LIFF
├── admin.html          # Frontend หลังบ้าน (Single File) สำหรับ GitHub Pages / LINE LIFF (แยก LIFF app)
├── gas/
│   └── Code.gs         # Backend API บน Google Apps Script (doGet / doPost)
└── README.md           # คู่มือนี้
```

- **GitHub Pages ต้องมีไฟล์ `index.html` และ `admin.html` อยู่ที่ root ของ repository** (ระดับเดียวกัน)
- **Google Apps Script ใช้ไฟล์ `gas/Code.gs`** — โปรเจกต์นี้เป็นสคริปต์ที่ผูกกับ Google Sheets "ตอกบัตรพนักงาน" และตั้งค่า `SPREADSHEET_ID` ของชีตไว้แล้ว จึงใช้ได้ทั้งแบบผูกกับชีตและแบบสคริปต์แยกอิสระ (หากสร้างใหม่แบบผูกกับชีตจะเว้น `SPREADSHEET_ID = ''` ก็ได้)
- ไม่มีคีย์ลับหรือ Service Account ในไฟล์ HTML — `LIFF_ID`, `ADMIN_LIFF_ID` และ `GAS_API_URL` เป็นค่าที่เปิดเผยได้บนฝั่ง Client ส่วน **Channel access token, Channel ID สำหรับตรวจ token และรายชื่อผู้ดูแล/ผู้รับแจ้งเตือน เก็บใน Script Properties ของ Apps Script เท่านั้น**

---

## 3. ภาพรวมการทำงาน

```text
[ผู้ใช้เปิด LIFF ใน LINE]
        │
        ▼
index.html (GitHub Pages)
  ├─ liff.init({ liffId })  ──► liff.getProfile() ──► userId
  ├─ GET  GAS_API_URL?action=init&userId=...
  │        └─► ได้ branches [{id, name}] + employee (หรือ null)
  ├─ ถ้าไม่พบผู้ใช้ → แสดง userId ให้คัดลอก
  ├─ ถ้า Status ไม่ใช่ Active → แจ้งระงับการใช้งาน
  └─ ถ้า Active → เปิดกล้องสด → ถ่ายรูป → ประทับลายน้ำ → ตรวจ GPS
        │
        ▼
  POST GAS_API_URL (Content-Type: text/plain;charset=utf-8)
        └─► Lock 15s → ตรวจสิทธิ์ Active → ตรวจสาขา → Haversine
            → ตรวจรูป JPEG → กันซ้ำ 5 นาที → บันทึกรูปขึ้น Drive
            → appendRow ลงแท็บ Logs ด้วยเวลา Server → ตอบ JSON สรุป
        │
        ▼
  แสดงผลสำเร็จ → ถ้าอยู่ใน LINE เรียก liff.closeWindow() หลัง 2 วินาที
        │
        └─► (หลังปล่อยล็อก) ถ้าตั้งค่าแจ้งเตือนครบและประเภทตรงกับ NOTIFY_TYPES
              └─► POST https://api.line.me/v2/bot/message/push ไปยัง BOSS_NOTIFY_IDS ทุกปลายทาง
                  (ล้มเหลวได้โดยไม่กระทบผลการบันทึก)

[ผู้ดูแลเปิด admin.html ผ่าน LIFF app ที่แยกจาก index.html]
        │
        ▼
  liff.init → liff.getIDToken() → POST GAS_API_URL { action: "adminDashboard", idToken }
        └─► GAS ตรวจ ID token กับ LINE Verify API (LINE_LOGIN_CHANNEL_ID)
            → ตรวจ userId อยู่ใน ADMIN_LINE_USER_IDS หรือแท็บ Admins → คืนข้อมูลแดชบอร์ด/จัดการ/ทดสอบ
```

> รายละเอียดโฟลว์หลังบ้านและรูปแบบข้อมูลดูหัวข้อ 13–16

---

## 4. ตั้งค่า Google Sheets (ฐานข้อมูล)

### 4.1 สร้างสเปรดชีตและแท็บ

1. สร้าง Google Sheets ใหม่ ตั้งชื่อตามต้องการ เช่น `Attendance_DB`
2. สร้างแท็บ (Worksheet) **3 แท็บหลัก** โดยใช้ชื่อตรงตามนี้ทุกตัวอักษร (ตัวพิมพ์เล็ก/ใหญ่ต้องตรง):
   - `Branches`
   - `Employees`
   - `Logs`
3. ลบแท็บเริ่มต้น (`Sheet1`) หรือแท็บอื่นที่ไม่ใช้งานออก เพื่อป้องกันการสับสน
4. พิมพ์หัวตารางใน **แถวที่ 1 ช่อง A1 เป็นต้นไป** ให้ตรงกับตารางด้านล่างทุกคอลัมน์ **ห้ามแทรกหรือสลับคอลัมน์**
5. **แท็บ `Requests` และ `Admins`** (สำหรับระบบบริหารจัดการคน) ไม่จำเป็นต้องสร้างเอง — ระบบจะสร้างแท็บและหัวคอลัมน์ให้อัตโนมัติเมื่อมีการส่งคำขอลงทะเบียนหรือเพิ่มผู้ดูแลครั้งแรก (หรือรัน `setupSpreadsheet()` ให้สร้างครบทั้ง 5 แท็บ)

> เคล็ดลับ: พิมพ์หัวตารางทีละเซลล์หรือคั่นด้วยแท็บ (Tab) แล้ววางในช่อง A1 จะได้คอลัมน์ตรงกันทันที

### 4.2 แท็บ `Branches` — ข้อมูลสาขาและพื้นที่ตรวจสอบ

| คอลัมน์ | ชื่อหัวตาราง | ชนิดข้อมูล | ตัวอย่าง | คำอธิบาย |
|---|---|---|---|---|
| A | `BranchID` | ข้อความ | `BKK` | รหัสสาขา (ไม่ซ้ำกัน) ใช้อ้างอิงใน `Employees.DefaultBranch` |
| B | `BranchName` | ข้อความ | `สำนักงานใหญ่` | ชื่อสาขาที่แสดงในแอปและบันทึกลง `Logs` |
| C | `Lat` | ตัวเลข | `13.7563` | ละติจูดของสาขา (ทศนิยม WGS84) |
| D | `Lng` | ตัวเลข | `100.5018` | ลองจิจูดของสาขา (ทศนิยม WGS84) |
| E | `RadiusMeters` | ตัวเลข | `100` | รัศมีที่อนุญาตให้เช็คอินเข้างาน (เมตร) |

ตัวอย่างข้อมูล (แถวที่ 2 เป็นต้นไป):

```tsv
BranchID	BranchName	Lat	Lng	RadiusMeters
BKK	สำนักงานใหญ่	13.7563	100.5018	100
CNX	สาขาเชียงใหม่	18.7883	98.9853	150
```

> พิกัดและรัศมีจริงจะถูกเก็บไว้ฝั่ง Server เท่านั้น ฝั่ง Client จะได้รับแค่ `id` และ `name` ของสาขา

### 4.3 แท็บ `Employees` — ทะเบียนพนักงาน

| คอลัมน์ | ชื่อหัวตาราง | ชนิดข้อมูล | ตัวอย่าง | คำอธิบาย |
|---|---|---|---|---|
| A | `LINE_UserId` | ข้อความ | `U1234567890abcdef...` | รหัสผู้ใช้ LINE (คัดลอกจากกล่องในแอปกรณีพบ "ไม่พบข้อมูลพนักงาน") ต้องไม่ซ้ำกัน |
| B | `EmpID` | ข้อความ | `EMP001` | รหัสพนักงาน ใช้ในชื่อไฟล์รูปและบันทึกลง `Logs` |
| C | `EmpName` | ข้อความ | `สมชาย ใจดี` | ชื่อ-นามสกุลที่แสดงในแอปและบันทึกลง `Logs` |
| D | `DefaultBranch` | ข้อความ | `BKK` | **ต้องเป็นค่า `BranchID`** ของสาขาเริ่มต้น (ไม่ใช่ชื่อสาขา) |
| E | `Status` | ข้อความ | `Active` | `Active` = ใช้งานได้, ค่าอื่นใด (เช่น `Inactive`) = ถูกระงับ |

ตัวอย่างข้อมูล:

```tsv
LINE_UserId	EmpID	EmpName	DefaultBranch	Status
U1234567890abcdef1234567890abcdef	EMP001	สมชาย ใจดี	BKK	Active
Uabcdef1234567890abcdef1234567890	EMP002	สมหญิง งดงาม	CNX	Inactive
```

**ขั้นตอนเพิ่มพนักงานใหม่**

1. ให้พนักงานเปิดแอปผ่าน LINE ครั้งแรก ระบบจะแสดงรหัสผู้ใช้ LINE (userId) พร้อมปุ่มคัดลอก
2. พนักงานส่งรหัสให้ผู้ดูแลระบบ
3. ผู้ดูแลระบบเพิ่มแถวใหม่ในแท็บ `Employees` โดยวาง `LINE_UserId` ในคอลัมน์ A และตั้ง `Status` เป็น `Active`
4. พนักงานปิดหน้าต่างแล้วเปิดแอปจาก LINE ใหม่อีกครั้ง

### 4.4 แท็บ `Logs` — บันทึกเวลาเข้างาน

สร้างเฉพาะ **แถวหัวตาราง** ในแถวที่ 1 (ไม่ต้องพิมพ์ข้อมูลเอง ระบบจะเพิ่มแถวใหม่ต่อท้ายอัตโนมัติเมื่อเช็คอินเข้างานสำเร็จ):

| คอลัมน์ | ชื่อหัวตาราง | ตัวอย่าง | หมายเหตุ |
|---|---|---|---|
| A | `Timestamp` | `27/12/2026 14:32:08` | ระบบเขียนเป็น `Date` ของ Google Sheets จากเวลา Server (`new Date()`) |
| B | `LINE_UserId` | `U1234567890abcdef...` | รหัสผู้ใช้ LINE |
| C | `EmpID` | `EMP001` | รหัสพนักงาน |
| D | `EmpName` | `สมชาย ใจดี` | ชื่อพนักงาน |
| E | `Type` | `CheckIn` | ค่าที่ระบบบันทึกใหม่คือ `CheckIn` (เข้างาน) เท่านั้น — แถว `CheckOut` เดิมที่เคยมีจะยังแสดงในประวัติหลังบ้านแต่ไม่ถูกนับเป็นการเข้างาน |
| F | `BranchName` | `สำนักงานใหญ่` | ชื่อสาขาที่บันทึก |
| G | `DistanceMeters` | `12.4` | ระยะห่างจริงจากสาขา (เมตร) คำนวณฝั่ง Server |
| H | `AccuracyMeters` | `8.5` | ค่า `accuracy` จาก GPS ที่ Client ส่งมา (เมตร) |
| I | `LatLng` | `13.756400,100.501900` | พิกัดที่ใช้บันทึก รูปแบบ `lat,lng` |
| J | `PhotoURL` | `https://drive.google.com/file/d/.../view` | ลิงก์รูปใน Google Drive |

ตัวอย่างหัวตารางสำหรับคัดลอก (คั่นด้วยแท็บ):

```tsv
Timestamp	LINE_UserId	EmpID	EmpName	Type	BranchName	DistanceMeters	AccuracyMeters	LatLng	PhotoURL
```

> แนะนำจัดรูปแบบคอลัมน์ A (`Timestamp`) เป็นวันที่/เวลา และคอลัมน์ G, H เป็นตัวเลขทศนิยม 1 ตำแหน่ง เพื่อให้อ่านง่าย

### 4.5 แท็บ `Requests` — คำขอลงทะเบียนพนักงาน (สร้างอัตโนมัติ)

ใช้เก็บคำขอลงทะเบียนที่พนักงานกดส่งเองจากหน้า `index.html` (หน้าจอ "ไม่พบข้อมูลพนักงาน") เพื่อให้ผู้ดูแลระบบเห็นและกดอนุมัติ/ปฏิเสธในหน้าหลังบ้าน ระบบสร้างแท็บและหัวคอลัมน์ให้อัตโนมัติเมื่อมีการส่งคำขอครั้งแรก:

| คอลัมน์ | ชื่อหัวตาราง | ตัวอย่าง | คำอธิบาย |
|---|---|---|---|
| A | `LINE_UserId` | `U1234567890abcdef...` | รหัสผู้ใช้ LINE ของผู้ขอ (ไม่ซ้ำกัน — ส่งซ้ำจะอัปเดตเวลา/ชื่อเดิม) |
| B | `DisplayName` | `สมศรี ใจดี` | ชื่อที่แสดงจากโปรไฟล์ LINE (ใช้เติมในฟอร์มอนุมัติ) |
| C | `RequestedAt` | วันที่/เวลา | เวลาที่ส่งคำขอ (เวลา Server) |
| D | `Status` | `Pending` | ค่า `Pending` = รออนุมัติ; เมื่อผู้ดูแลกด **อนุมัติ** (บันทึกเป็นพนักงาน) หรือ **ปฏิเสธ** ระบบจะลบแถวนั้นออกจากแท็บนี้ทันที |

### 4.6 แท็บ `Admins` — ผู้ดูแลระบบที่เพิ่มผ่านหน้าเว็บ (สร้างอัตโนมัติ)

ใช้เก็บรายชื่อผู้ดูแลระบบที่เพิ่มจากแท็บ **ผู้ดูแล** ในหน้า `admin.html` (ผู้ดูแลที่ตั้งไว้ใน Script Properties `ADMIN_LINE_USER_IDS` ยังใช้ได้ตามเดิมและไม่ถูกเก็บซ้ำในแท็บนี้) ระบบสร้างแท็บและหัวคอลัมน์ให้อัตโนมัติเมื่อมีการเพิ่มผู้ดูแลครั้งแรก:

| คอลัมน์ | ชื่อหัวตาราง | ตัวอย่าง | คำอธิบาย |
|---|---|---|---|
| A | `LINE_UserId` | `U1234567890abcdef...` | รหัสผู้ใช้ LINE ของผู้ดูแลระบบ |
| B | `DisplayName` | `คุณสมศรี` | ชื่อผู้ดูแล (ไม่บังคับ) |
| C | `AddedBy` | `Uadmin...` | LINE User ID ของผู้ดูแลที่เพิ่มรายการนี้ |
| D | `AddedAt` | วันที่/เวลา | เวลาที่เพิ่ม (เวลา Server) |

> ผู้ดูแลที่เพิ่มผ่านหน้าเว็บสามารถลบได้จากแท็บ **ผู้ดูแล** (ยกเว้นบัญชีตัวเอง) ส่วนผู้ดูแลใน `ADMIN_LINE_USER_IDS` จะแสดงในรายการแต่ลบจากหน้าเว็บไม่ได้ — ต้องแก้ที่ Apps Script

### 4.7 ข้อควรระวังเรื่อง Google Sheets

- ชื่อแท็บและหัวตารางต้องตรงทุกตัวอักษร ระบบตรวจสอบหัวตารางทั้ง 5 แท็บให้ผ่านฟังก์ชัน `authorizeApp()` ใน Apps Script (แท็บ `Requests`/`Admins` ต้องมีอยู่ก่อน — สร้างด้วย `setupSpreadsheet()` หรือปล่อยให้ระบบสร้างอัตโนมัติเมื่อใช้งานครั้งแรก)
- `Type` ในแท็บ `Logs` ที่ระบบบันทึกใหม่ใช้ค่า `CheckIn` (ตัวพิมพ์ใหญ่ตามนี้) ขณะที่หน้าจอแสดงเป็น "เข้างาน" (หากมีแถว `CheckOut` เดิมในชีต ระบบจะแสดงเป็น "ออกงาน (รายการเดิม)" และไม่นำมาคิดสถานะเข้างาน)
- `Status` ต้องเป็น `Active` (ไม่สนตัวพิมพ์เล็ก/ใหญ่ แต่แนะนำให้ใช้ `Active` ตรงตัว)
- `DefaultBranch` ต้องเป็น `BranchID` ที่มีอยู่จริงในแท็บ `Branches`
- ไม่ควรแก้ไขหรือเรียงแถว `Logs` ด้วยมือระหว่างที่มีการใช้งาน เพราะระบบตรวจสอบย้อนหลัง 5 นาทีจากข้อมูลในแท็บนี้
- ควรให้สิทธิ์แก้ไขสเปรดชีตเฉพาะผู้ดูแลระบบเท่านั้น

---

## 5. ตั้งค่า Google Drive (ที่เก็บรูป)

1. สร้างโฟลเดอร์ใหม่ใน Google Drive ของบัญชีที่จะใช้ Deploy GAS เช่น `Attendance_Photos`
   - แนะนำให้ใช้บัญชี Google เดียวกับเจ้าของ Google Sheets
   - ไม่จำเป็นต้องแชร์โฟลเดอร์หลักให้ผู้อื่น (ระบบแชร์เฉพาะไฟล์รูปที่สร้าง)
2. เปิดโฟลเดอร์นั้น แล้วคัดลอก **Folder ID** จาก URL:
   ```text
   https://drive.google.com/drive/folders/1AbCdEfGhIjKlMnOpQrStUvWxYz
                                             └────────── Folder ID ──────────┘
   ```
3. นำ Folder ID ไปใส่ในตัวแปร `ROOT_FOLDER_ID` ด้านบนของ `gas/Code.gs`:

```javascript
const ROOT_FOLDER_ID = '1AbCdEfGhIjKlMnOpQrStUvWxYz';
```

### ลักษณะการจัดเก็บไฟล์อัตโนมัติ

- ระบบสร้างโฟลเดอร์ย่อยใต้โฟลเดอร์หลักโดยอัตโนมัติ:
  - `CheckIn_YYYY-MM` เช่น `CheckIn_2026-12`
  - (โฟลเดอร์ `CheckOut_YYYY-MM` เดิมที่เคยมีจะไม่ถูกสร้างใหม่และยังอยู่ตามเดิม)
- ชื่อไฟล์รูป: `EmpID_CheckIn_yyyyMMdd_HHmmss.jpg`
  - ตัวอย่าง: `EMP001_CheckIn_20261227_143208.jpg`
  - วันเวลาในชื่อโฟลเดอร์และชื่อไฟล์ใช้เขตเวลา `Asia/Bangkok` ตามค่าคงที่ `TIME_ZONE` ใน `Code.gs`
- สิทธิ์ไฟล์: `ANYONE_WITH_LINK` + `VIEW` (ตรงกับ `DriveApp.Access.ANYONE_WITH_LINK`, `DriveApp.Permission.VIEW`)
- ลิงก์ไฟล์ถูกบันทึกในคอลัมน์ `PhotoURL` ของแท็บ `Logs`

> **สำคัญ:** การตั้งค่า `ANYONE_WITH_LINK` อาจถูกบล็อกหากนโยบาย Google Workspace ขององค์กรห้ามแชร์ไฟล์แบบสาธารณะ หากพบข้อผิดพลาด `DRIVE_SHARING_FAILED` ให้ตรวจสอบนโยบายการแชร์หรือใช้บัญชี Google ส่วนบุคคลสำหรับระบบนี้

## 6. ตั้งค่าและ Deploy Google Apps Script

### 6.1 วางโค้ด Backend

1. เปิดโปรเจกต์ Apps Script ของระบบ (ในโปรเจกต์นี้ผูกกับ Google Sheets "ตอกบัตรพนักงาน" และมีโค้ด `gas/Code.gs` อยู่แล้ว) หรือสร้างโปรเจกต์ใหม่แล้ววางโค้ดจากไฟล์ `gas/Code.gs` ทั้งหมด (ไม่ต้องเก็บโค้ดตัวอย่างเดิม)
   - **แบบผูกกับชีต:** เปิด Google Sheets → **Extensions (ส่วนขยาย) → Apps Script**
   - **แบบสคริปต์แยกอิสระ:** เปิด [script.google.com](https://script.google.com/) → **New project** แล้วต้องตั้ง `SPREADSHEET_ID` ให้เป็น ID ของ Google Sheets (คัดลอกจาก URL `https://docs.google.com/spreadsheets/d/<SPREADSHEET_ID>/edit`)
2. ตรวจค่าด้านบนสุดของไฟล์:
   - `ROOT_FOLDER_ID` = Folder ID ของโฟลเดอร์ Google Drive จากหัวข้อ 5 (โปรเจกต์นี้ตั้งค่าไว้แล้ว: โฟลเดอร์ "ตอกบัตรพนักงาน")
   - `SPREADSHEET_ID` = ID ของ Google Sheets (โปรเจกต์นี้ตั้งค่าไว้แล้ว — ใช้ได้ทั้งสคริปต์ผูกกับชีตและสคริปต์แยกอิสระ; หากสร้างสคริปต์ผูกกับชีตใหม่จะเว้นเป็น `''` ก็ได้)
3. ตรวจสอบเขตเวลา: ไปที่ **Project Settings (การตั้งค่าโปรเจกต์)** แล้วตั้ง **Time zone** เป็น `(GMT+07:00) Bangkok` และตั้งเขตเวลาของ Google Sheets เป็นเวลาไทยเช่นกัน (เมนู **File → Settings → Time zone**)

> ไม่ต้องแก้ `TIME_ZONE` ในโค้ด เพราะใช้ `Asia/Bangkok` อยู่แล้ว และไม่ควรแก้ชื่อแท็บหรือลำดับคอลัมน์ `LOG_HEADERS`
> ชื่อไฟล์ใน Apps Script Editor ไม่สำคัญ (เช่น `รหัส.js` หรือ `Code.gs`) ขอเพียงมีฟังก์ชันครบตามไฟล์ `gas/Code.gs`

### 6.2 อนุญาตสิทธิ์และตรวจสอบการตั้งค่าครั้งแรก

1. ใน Apps Script Editor เลือกฟังก์ชัน **`setupSpreadsheet`** จากรายการด้านบน แล้วกด **Run** (รันครั้งแรกก่อน)
   - ระบบจะสร้างแท็บ `Branches`, `Employees`, `Logs`, `Requests`, `Admins` ที่ยังไม่มีพร้อมหัวคอลัมน์ และเติมหัวคอลัมน์ให้แท็บว่าง
   - หากพบหัวคอลัมน์ไม่ตรง จะแจ้ง problem โดย **ไม่ลบข้อมูลเดิม**
2. เลือกฟังก์ชัน **`authorizeApp`** แล้วกด **Run** เพื่อตรวจสอบอีกครั้งและอนุญาตสิทธิ์ (Google Sheets, Google Drive, การเรียก URL ภายนอก เช่น LINE API)
3. ระบบจะแสดงหน้าขออนุญาตสิทธิ์ ให้กด **Review permissions → เลือกบัญชี Google → Allow**
   - หากเจอหน้า "Google hasn't verified this app" ให้กด **Advanced → Go to ... (unsafe)** เพื่ออนุญาตสคริปต์ของตัวเอง (ข้อความนี้เกิดกับสคริปต์ที่ยังไม่ผ่านการตรวจสอบของ Google)
4. เปิด **Execution log** ควรเห็นข้อความทำนองนี้:
   ```text
   พร้อมใช้งาน: Google Sheet "ตอกบัตรพนักงาน" | โฟลเดอร์ Drive "ตอกบัตรพนักงาน"
   ```
5. หลังตั้งค่า Script Properties ตามหัวข้อ 14 แล้ว ให้รัน **`checkAdminConfig`** เพื่อดูว่าตั้งค่าหลังบ้าน/แจ้งเตือนครบหรือไม่ (ไม่แสดงค่าลับ) และรัน **`sendTestBossNotification`** เพื่อทดสอบส่งข้อความ (ดูหัวข้อ 14)
6. หากขึ้นข้อความแจ้งปัญหา ให้แก้แท็บ/หัวคอลัมน์/`ROOT_FOLDER_ID`/`SPREADSHEET_ID` ตามนั้น แล้วกด Run ซ้ำจนผ่าน

### 6.3 Deploy เป็น Web app

1. กด **Deploy → New deployment**
2. กดไอคอนเฟือง ⚙️ ข้าง "Select type" แล้วเลือก **Web app**
3. ตั้งค่าดังนี้:
   - **Description:** เช่น `Attendance API v1`
   - **Execute as:** **Me** (บัญชีเจ้าของสคริปต์) — สำคัญมาก เพราะสคริปต์ต้องใช้สิทธิ์นี้เขียน Sheets/Drive
   - **Who has access:** **Anyone** — ต้องเลือกตัวนี้เท่านั้น
4. กด **Deploy** แล้วกด **Authorize access** หากถูกขออีกครั้ง
5. คัดลอก **Web app URL** ที่ได้ จะมีรูปแบบ:
   ```text
   https://script.google.com/macros/s/AKfycb.../exec
   ```

> **สำคัญ:**
> - ต้องใช้ URL ที่ลงท้ายด้วย **`/exec`** เท่านั้น ห้ามใช้ `/dev` เพราะ `/dev` ใช้ได้เฉพาะเจ้าของที่ล็อกอินอยู่ในเบราว์เซอร์ และจะคืนหน้า HTML ล็อกอินแทน JSON เมื่อเรียกจากแอป
> - ต้องเลือก **Anyone** ไม่ใช่ **Anyone with Google account** มิฉะนั้น `fetch` จาก LIFF จะถูกพาไปหน้าเข้าสู่ระบบ Google และโหลดข้อมูลไม่สำเร็จ
> - หากบัญชีเป็น Google Workspace ขององค์กรและไม่มีตัวเลือก `Anyone` หรือนโยบายองค์กรห้ามแชร์ลิงก์สาธารณะ อาจต้องใช้บัญชี Google ส่วนบุคคลสำหรับระบบนี้ หรือให้ผู้ดูแล Workspace เปิดนโยบายที่เกี่ยวข้อง
> - `Execute as: Me` ทำให้ไฟล์และแถวทั้งหมดถูกสร้างด้วยบัญชีเจ้าของสคริปต์ ไม่ใช่บัญชีผู้ใช้ LINE
> - หากเปิด URL `/exec` แล้วเห็นหน้า "การเข้าถึงถูกปฏิเสธ" (HTTP 403) ทั้งที่ตั้ง `Who has access: Anyone` แล้ว มักเกิดจากยังไม่เคยอนุญาตสิทธิ์สคริปต์ — ให้กลับไปรัน `setupSpreadsheet()` หรือ `authorizeApp()` ใน Apps Script Editor แล้วกด **Allow** ให้เรียบร้อยก่อน

### 6.4 อัปเดตโค้ดภายหลัง (รักษา URL เดิม)

เมื่อแก้ `gas/Code.gs` แล้ว:

1. กดบันทึก (Ctrl+S)
2. ไปที่ **Deploy → Manage deployments**
3. กดไอคอนดินสอ ✏️ ของ deployment เดิม
4. ที่ช่อง **Version** เลือก **New version**
5. กด **Deploy** — URL เดิมจะยังใช้ได้ต่อ ไม่ต้องแก้ `GAS_API_URL` ใน `index.html` และ `admin.html`

> หลังเพิ่มส่วนหลังบ้าน/แจ้งเตือนใน `gas/Code.gs` ครั้งแรก ต้อง Deploy **New version** (หรือ New deployment) ก่อน หน้า `admin.html` และการแจ้งเตือนจึงจะทำงาน — การกด New deployment ซ้ำจะได้ URL ใหม่ ต้องนำ URL ใหม่ไปแก้ในทั้ง `index.html` และ `admin.html` (ตัวแปร `GAS_API_URL`)

### 6.5 ทดสอบว่า API ทำงาน

เปิด URL ต่อไปนี้ในเบราว์เซอร์ (แทนที่ค่าให้ตรง):

```text
https://script.google.com/macros/s/AKfycb.../exec?action=init&userId=Utest0001
```

ถ้าตั้งค่าถูกต้องจะเห็น JSON คล้ายนี้ (ไม่มีพิกัดหรือรัศมีของสาขา):

```json
{
  "ok": true,
  "branches": [
    { "id": "BKK", "name": "สำนักงานใหญ่" },
    { "id": "CNX", "name": "สาขาเชียงใหม่" }
  ],
  "employee": {
    "empId": "EMP001",
    "empName": "สมชาย ใจดี",
    "defaultBranch": "BKK",
    "status": "Active"
  },
  "serverTime": "2026-12-27T07:32:08.000Z"
}
```

หากยังไม่มีข้อมูลพนักงานสำหรับ `userId` นั้น จะได้ `"employee": null`

---

## 7. ตั้งค่า GitHub Pages

1. สร้าง repository ใหม่บน GitHub (แบบ **Public** สำหรับบัญชีฟรี และควรตั้งชื่อ เช่น `attendance-liff`)
2. อัปโหลดไฟล์ **`index.html`** และ **`admin.html`** ไว้ที่ **root ของ repository** (ระดับเดียวกับโฟลเดอร์ `.git` ไม่ใช่ในโฟลเดอร์ย่อย) — จะอัปโหลด `gas/` และ `README.md` ไปด้วยหรือไม่ก็ได้ เพราะ Pages ใช้แค่ไฟล์ HTML
3. แก้ค่าด้านบนของ `<script>` ใน `index.html` และ `admin.html` ก่อนอัปโหลด (หรือแก้แล้ว commit ใหม่):
   ```javascript
   // ใน index.html (หน้าพนักงาน)
   const LIFF_ID = '1234567890-AbCdEfGh'; // LIFF ID ของ LIFF app ที่ชี้มาที่ index.html (หัวข้อ 8.2)
   const GAS_API_URL = 'https://script.google.com/macros/s/AKfycb.../exec'; // URL จากหัวข้อ 6.3 (ใช้ค่าเดียวกันทั้ง 2 ไฟล์)
   const MAX_GPS_ACCURACY = 80; // เมตร (ปรับได้ตามหน้างาน)

   // ใน admin.html (หน้าหลังบ้าน)
   const ADMIN_LIFF_ID = '1234567890-XyZwVuTs'; // LIFF ID ของ LIFF app ที่ชี้มาที่ admin.html (หัวข้อ 14.3)
   const GAS_API_URL = 'https://script.google.com/macros/s/AKfycb.../exec'; // URL เดียวกับ index.html
   ```
4. ไปที่ **Settings → Pages**
5. ที่ **Build and deployment** เลือก **Source: Deploy from a branch**
6. เลือก **Branch: `main`** (หรือ `master` ตาม repo) และโฟลเดอร์ **`/ (root)`** แล้วกด **Save**
7. รอ 1–3 นาที จนหน้า Settings แสดง URL ของเว็บ เช่น:
   ```text
   https://<username>.github.io/attendance-liff/
   ```
8. เปิด URL นั้นเพื่อเช็กว่าหน้าโหลดได้ (ถ้าเปิดตรง ๆ นอก LINE ระบบจะพาไปล็อกอิน LINE ตามขั้นตอน LIFF ปกติ) และตรวจสอบว่ามี **HTTPS** (Pages เปิดให้อัตโนมัติ แนะนำให้ติ๊ก **Enforce HTTPS**)

> - URL ของ GitHub Pages ต้องลงท้ายด้วย `/` (เช่น `https://<username>.github.io/attendance-liff/`) และต้องตรงกับ **Endpoint URL** ของ LIFF app พนักงาน (`index.html`) ทุกตัวอักษร
> - ส่วน LIFF app หลังบ้านให้ใช้ Endpoint URL เป็น `https://<username>.github.io/attendance-liff/admin.html` (ดูหัวข้อ 14.3)
> - ห้ามเปิดไฟล์ผ่าน `file://` หรือเปิดเดโมจากเครื่อง เพราะกล้องและ GPS ต้องใช้ HTTPS และ LIFF ต้องมี Endpoint URL จริง
> - หากแก้ `index.html`/`admin.html` ภายหลัง ให้ commit แล้วรอ Pages build สักครู่ อาจต้องกด Refresh หรือเปิดหน้าต่างใหม่ใน LINE เพื่อไม่ให้ติดแคช

---

## 8. สร้าง LINE Login Channel และ LIFF App

### 8.1 สร้าง Provider และ LINE Login Channel

1. เข้า [LINE Developers Console](https://developers.line.biz/console/) แล้วล็อกอินด้วยบัญชี LINE
2. สร้าง **Provider** ใหม่ (หรือใช้ Provider ที่มีอยู่) เช่น `บริษัทของคุณ`
3. ในหน้า Provider กด **Create a new channel** แล้วเลือก **LINE Login**
4. กรอกข้อมูลที่จำเป็น:
   - **Channel name:** เช่น `ตอกบัตรพนักงาน`
   - **Channel description:** เช่น `ระบบเช็คอินเข้างานผ่าน LINE LIFF`
   - **App type:** `Web app`
   - **Email address:** อีเมลผู้ดูแล
   - ยอมรับเงื่อนไขแล้วกด **Create**
5. เปิดแท็บ **Basic settings** เก็บ **Channel ID** และ **Channel secret** ไว้ (ไม่ต้องนำ Channel secret มาใส่ใน `index.html` เด็ดขาด)

### 8.2 เพิ่ม LIFF App

1. ในหน้าของ LINE Login channel ไปที่แท็บ **LIFF** แล้วกด **Add LIFF app**
2. กรอก/เลือกค่าดังนี้:
   - **LIFF app name:** เช่น `ตอกบัตรพนักงาน`
   - **Size:** `Full`
   - **Endpoint URL:** URL ของ GitHub Pages จากหัวข้อ 7 เช่น `https://<username>.github.io/attendance-liff/`
     - ต้องเป็น **HTTPS**
     - ต้องตรงกับหน้าเว็บจริง และ **ห้ามมี query string หรือ `#fragment`**
   - **Scopes:** ติ๊ก **`profile`** และ **`openid`**
     - `profile` จำเป็นสำหรับ `liff.getProfile()` (ใช้ดึง `userId` ของหน้าพนักงาน)
     - `openid` จำเป็นสำหรับ `liff.getIDToken()` ซึ่งหน้า `admin.html` ใช้ยืนยันตัวตนผู้ดูแลกับ Server (จึงต้องเปิด `openid` ไว้ด้วย)
   - ตัวเลือกอื่น (เช่น Scan QR, Chat consent) ไม่จำเป็นสำหรับระบบนี้
3. กด **Add** (หรือ **Update**)
4. คัดลอก **LIFF ID** ที่แสดง (รูปแบบประมาณ `1234567890-AbCdEfGh`) ไปใส่ใน `const LIFF_ID` ของ `index.html` แล้วอัปเดตไฟล์บน GitHub Pages
5. สร้าง **LIFF app อีกอันหนึ่ง** สำหรับหน้า `admin.html` (Endpoint URL ต่างกัน) ตามหัวข้อ 14.3 — LIFF 1 app ผูกกับ Endpoint URL ได้เพียง URL เดียว จึงต้องแยก app

### 8.3 เผยแพร่ (Publish) Channel

LINE Login channel ใหม่จะมีสถานะเป็น **Developing** ซึ่งใช้ได้เฉพาะบัญชีผู้ดูแลและบัญชีทดสอบที่เพิ่มไว้เท่านั้น ผู้ใช้ทั่วไปจะยังเข้าไม่ได้:

1. ระหว่างทดสอบ ให้เพิ่มบัญชี LINE ของผู้ทดสอบในส่วน **Roles / Testers** ของ channel (ถ้ามี)
2. เมื่อพร้อมใช้งานจริง ให้กด **Publish** ในหน้า channel (โดยทั่วไปอยู่ที่แท็บ **Basic settings** หรือปุ่มสถานะ Developing) และกรอกข้อมูลที่ Console ร้องขอจนสถานะเปลี่ยนเป็น **Published**
3. หลัง Publish แล้ว พนักงานทั่วไปจึงจะเปิด LIFF และกดอนุญาตสิทธิ์ได้ตามปกติ

> หากยังไม่ Publish แล้วผู้ใช้ทั่วไปเจอหน้าแจ้งว่าไม่มีสิทธิ์หรือเปิด LIFF ไม่ได้ ให้กลับมาตรวจสอบสถานะ channel เป็นอันดับแรก

### 8.4 เปิดใช้งานผ่าน LINE

- ลิงก์สำหรับเปิด LIFF คือ:
  ```text
  https://liff.line.me/<LIFF_ID>
  ```
  เช่น `https://liff.line.me/1234567890-AbCdEfGh`
- วิธีเผยแพร่ให้พนักงาน:
  - วางลิงก์นี้ใน Rich Menu / ปุ่มในแชตของ LINE Official Account
  - หรือส่งลิงก์ให้พนักงานกดเปิดในแอป LINE (ต้องเปิดด้วยแอป LINE จึงจะได้ประสบการณ์เต็มรูปแบบ รวมถึงการปิดหน้าต่างอัตโนมัติหลังบันทึกสำเร็จ)
- ไม่ต้องใช้ `https://liff.line.me/<LIFF_ID>` ไปวางในช่อง Endpoint URL — Endpoint URL ต้องเป็นหน้า GitHub Pages เท่านั้น
- ลิงก์สำหรับผู้ดูแลระบบคือ `https://liff.line.me/<ADMIN_LIFF_ID>` (ส่งเฉพาะผู้ดูแล ไม่ควรวางใน Rich Menu สาธารณะ) — เปิดแล้วจะเห็นหน้า `admin.html`

> **การปิดหน้าต่างอัตโนมัติ:** หลังบันทึกสำเร็จ ระบบจะเรียก `liff.closeWindow()` หลัง 2 วินาทีเมื่อเปิดอยู่ในแอป LINE (`liff.isInClient()` เป็นจริง) หากเปิดในเบราว์เซอร์ภายนอกจะไม่ปิดเอง แต่จะแสดงปุ่ม "เสร็จสิ้น" ให้กดกลับเอง

## 9. การใช้งานจริงและการทดสอบ

### 9.1 เตรียมข้อมูลทดสอบ

ในแท็บ `Branches` และ `Employees` ใส่ข้อมูลตัวอย่าง เช่น สาขาที่คุณอยู่จริง (พิกัดและรัศมี 100 เมตร) และพนักงานทดสอบ 1 คนที่มี `Status = Active` แล้วจึงเริ่มทดสอบ

### 9.2 ขั้นตอนทดสอบบนมือถือ

> ควรทดสอบด้วยโทรศัพท์จริงที่เปิดผ่านแอป LINE เพราะกล้องและ GPS บนคอมพิวเตอร์อาจไม่แม่นยำหรือไม่รองรับ

| ลำดับ | การกระทำ | ผลที่คาดหวัง |
|---|---|---|
| 1 | เปิด `https://liff.line.me/<LIFF_ID>` ด้วยบัญชีที่ยังไม่มีในแท็บ `Employees` | แสดงหน้า "ไม่พบข้อมูลพนักงาน" พร้อมปุ่ม **ส่งคำขอลงทะเบียน** และปุ่มคัดลอก `userId` |
| 2 | กด **ส่งคำขอลงทะเบียน** → ผู้ดูแลเปิด `admin.html` แท็บ **พนักงาน** → กด **อนุมัติ (เพิ่มเป็นพนักงาน)** กรอกรหัสพนักงาน/สาขา แล้วบันทึก (หรือเพิ่มเองในแท็บ `Employees` พร้อมตั้ง `Status = Active`) → เปิด LIFF ใหม่ | ระบบขึ้น "ส่งคำขอแล้ว ✓" และมีแถวใหม่ในแท็บ `Requests`; คำขอแสดงในกล่อง **คำขอลงทะเบียนรออนุมัติ** ของหลังบ้าน; เมื่ออนุมัติแล้วพนักงานเข้าสู่หน้าหลักได้ เห็นชื่อพนักงานและรายชื่อสาขาใน dropdown (ไม่มีตัวเลือกออกงานแล้ว) และคำขอถูกลบออกจากแท็บ `Requests` |
| 3 | อนุญาตสิทธิ์กล้องและตำแหน่งที่ตั้ง | กล้องหน้าแสดงภาพสด ปุ่ม "ถ่ายรูป" ใช้งานได้ |
| 4 | เลือกสาขา → กด "ถ่ายรูป" → ตรวจภาพ → กด "ยืนยันเข้างาน" | ระบบตรวจ GPS แล้วบันทึกสำเร็จ แสดงข้อความสรุปเวลาและระยะห่าง พร้อมกล่อง "เช็คอินสำเร็จ" และลิงก์ดูรูป จากนั้นปิดหน้าต่างอัตโนมัติใน 2 วินาที (เมื่ออยู่ใน LINE) |
| 5 | ตรวจแท็บ `Logs` และโฟลเดอร์ Drive `CheckIn_YYYY-MM` | มีแถวใหม่ครบ 10 คอลัมน์ เวลาเป็นเวลาปัจจุบันของ Server และมีไฟล์ `EmpID_CheckIn_yyyyMMdd_HHmmss.jpg` |
| 6 | เปิด LIFF แล้วกดยืนยัน "เข้างาน" ซ้ำภายใน 5 นาที | ถูกปฏิเสธด้วยข้อความแจ้งให้รออีกประมาณ X นาที และไม่มีไฟล์หรือแถวใหม่เพิ่ม |
| 7 | ยิง `POST` ด้วย `type: "CheckOut"` ตรง ๆ | ถูกปฏิเสธด้วย `INVALID_TYPE` (รองรับเฉพาะ `CheckIn` เท่านั้น) |
| 8 | ตั้ง `Status` เป็น `Inactive` แล้วเปิด LIFF ใหม่ | แสดงหน้าจองดใช้งาน ไม่เปิดกล้องและไม่สามารถบันทึกได้ (แม้จะยิง API ตรงก็ถูกปฏิเสธ) |
| 9 | ทดสอบอยู่นอกพื้นที่สาขา (หรือแก้พิกัดสาขาในชีตทดสอบให้ไกลจากที่อยู่จริง) | แสดงข้อความ `OUT_OF_RANGE` พร้อมระยะห่างจริงเป็นเมตร และไม่มีไฟล์/แถวใหม่ |
| 10 | ปิด GPS/เน็ต หรือไม่อนุญาตตำแหน่ง แล้วลองใหม่ | แสดงข้อความภาษาไทยที่บอกวิธีแก้ไขโดยไม่ค้างอยู่ที่ Loading |
| 11 | ยกเลิกสิทธิ์กล้องหรือใช้กล้องไม่ได้ | แสดงข้อความแจ้งเหตุผลพร้อมปุ่ม "ลองเปิดกล้องอีกครั้ง" |

### 9.3 รายการตรวจสอบก่อนใช้งานจริง (Checklist)

- [ ] `ROOT_FOLDER_ID` และ `GAS_API_URL` เป็นค่าจริง ไม่มีข้อความ `PUT_YOUR_...` / `YOUR_...` หลงเหลือ
- [ ] `LIFF_ID` ใน `index.html` เป็นค่าจริง และอัปเดตขึ้น GitHub Pages แล้ว
- [ ] Deploy GAS เป็น Web app, `Execute as: Me`, `Who has access: Anyone`, ใช้ URL `/exec`
- [ ] LIFF Endpoint URL ตรงกับ GitHub Pages (HTTPS, ไม่มี query/hash) และ Scope มี `profile` + `openid`
- [ ] LINE Login channel เปลี่ยนสถานะเป็น Published แล้ว (สำหรับผู้ใช้ทั่วไป)
- [ ] รัน `authorizeApp()` ผ่าน และมีข้อมูลสาขา/พนักงานพร้อมในชีต
- [ ] ทดสอบบันทึกจริงบนมือถือ แล้วเห็นทั้งแถวใน `Logs` และไฟล์รูปใน Drive
- [ ] เปิดสิทธิ์ดูไฟล์รูปได้จากลิงก์ในคอลัมน์ `PhotoURL`
- [ ] `ADMIN_LIFF_ID` ใน `admin.html` เป็นค่าจริง และอัปโหลด `admin.html` ขึ้น GitHub Pages แล้ว
- [ ] ตั้ง Script Properties ครบ (`LINE_LOGIN_CHANNEL_ID`, `ADMIN_LINE_USER_IDS`, `LINE_CHANNEL_ACCESS_TOKEN`, `BOSS_NOTIFY_IDS`) และรัน `checkAdminConfig()` แล้ว (ระบบแจ้งเตือนเฉพาะเช็คอินเข้างาน ไม่ต้องตั้ง `NOTIFY_TYPES`)
- [ ] ส่งข้อความทดสอบ (`sendTestBossNotification()` หรือปุ่มในแท็บแจ้งเตือน) แล้วผู้รับได้รับข้อความจริง
- [ ] เข้าหน้า `admin.html` ด้วยบัญชีผู้ดูแล เห็นแดชบอร์ด และเพิ่ม/แก้ไข/ลบพนักงานทดสอบได้
- [ ] ทดสอบส่งคำขอลงทะเบียนจากหน้า LIFF แล้วกดอนุมัติ/ปฏิเสธในแท็บ **พนักงาน** และเพิ่ม/ลบผู้ดูแลระบบในแท็บ **ผู้ดูแล** ได้

> รายการทดสอบเฉพาะหลังบ้านดูหัวข้อ 17

---

## 10. API Reference

- **Base URL:** URL ของ GAS Web app ที่ลงท้ายด้วย `/exec`
- รูปแบบการตอบกลับเป็น JSON เสมอ (ทั้งความสำเร็จและข้อผิดพลาด) โดย GAS มักตอบด้วย HTTP `200` แม้เป็นกรณีผิดพลาด ดังนั้นฝั่ง Client ต้องตรวจที่ `ok` และ `code` ใน JSON ด้วย
- ข้อผิดพลาดทุกรูปแบบใช้โครงสร้าง:
  ```json
  {
    "ok": false,
    "code": "ERROR_CODE",
    "message": "ข้อความภาษาไทยสำหรับแสดงให้ผู้ใช้",
    "...": "ฟิลด์เพิ่มเติมแล้วแต่กรณี เช่น distanceMeters, retryAfterSeconds"
  }
  ```

### 10.1 `GET /exec?action=init&userId=<LINE_UserId>`

ใช้โหลดข้อมูลเริ่มต้น ไม่มี Header พิเศษ (เลี่ยง CORS preflight) และ Frontend จะต่อ `&_=<timestamp>` เพื่อกันแคช

| Query | จำเป็น | คำอธิบาย |
|---|---|---|
| `action` | ใช่ | ต้องเป็น `init` เท่านั้น |
| `userId` | ใช่ | รหัสผู้ใช้ LINE จาก `liff.getProfile()` |

**ตอบกลับสำเร็จ**

```json
{
  "ok": true,
  "branches": [
    { "id": "BKK", "name": "สำนักงานใหญ่" },
    { "id": "CNX", "name": "สาขาเชียงใหม่" }
  ],
  "employee": {
    "empId": "EMP001",
    "empName": "สมชาย ใจดี",
    "defaultBranch": "BKK",
    "status": "Active"
  },
  "serverTime": "2026-12-27T07:32:08.000Z"
}
```

- `branches`: มีเฉพาะ `id` และ `name` เท่านั้น **ไม่ส่ง `Lat`, `Lng`, `RadiusMeters`**
- `employee`: เป็น `null` หากไม่พบ `userId` ในแท็บ `Employees`
- `employee.status`: เป็น `Active` หรือ `Inactive` (ค่าในชีตที่ไม่ใช่ `Active` จะถูกแปลงเป็น `Inactive`)

**ข้อผิดพลาดที่อาจพบ:** `INVALID_ACTION`, `CONFIG_ERROR`, `INTERNAL_ERROR` (รวมถึงกรณีไม่พบแท็บที่กำหนด)

### 10.2 `POST /exec`

- **Content-Type:** `text/plain;charset=utf-8` (ส่ง JSON เป็น string เพื่อไม่ให้เบราว์เซอร์ทำ CORS preflight)
- **ไม่รับ `timestamp` จาก Client** แม้จะส่งมาก็จะถูกละเว้นและใช้เวลา Server เสมอ

**Request body**

```json
{
  "userId": "U1234567890abcdef1234567890abcdef",
  "type": "CheckIn",
  "branchId": "BKK",
  "lat": 13.7564,
  "lng": 100.5019,
  "accuracy": 12.5,
  "imageBase64": "data:image/jpeg;base64,/9j/4AAQSkZJRgABAQ..."
}
```

| ฟิลด์ | ชนิด | คำอธิบาย |
|---|---|---|
| `userId` | string | รหัสผู้ใช้ LINE ต้องมีอยู่ในแท็บ `Employees` และ `Status = Active` |
| `type` | string | ต้องเป็น `CheckIn` เท่านั้น (ตัวพิมพ์ตรงตามนี้) — ค่าอื่นรวมถึง `CheckOut` จะได้ `INVALID_TYPE` |
| `branchId` | string | `BranchID` ที่เลือก; หากไม่ส่งหรือว่างจะใช้ `DefaultBranch` ของพนักงาน ถ้ายังว่างจะได้ `BRANCH_REQUIRED` |
| `lat`, `lng` | number | ละติจูด (-90..90) และลองจิจูด (-180..180) จาก GPS |
| `accuracy` | number | ความแม่นยำ (เมตร) ต้องเป็นตัวเลข ≥ 0; Frontend ตรวจไม่ให้เกิน `MAX_GPS_ACCURACY` (80) ก่อนส่ง |
| `imageBase64` | string | รูป JPEG แบบ Base64 อาจเป็น data URL `data:image/jpeg;base64,...` หรือ Base64 ล้วนก็ได้; ตรวจ magic bytes `FF D8 FF` และขนาดหลัง decode ไม่เกิน 3 MB |

**ลำดับการตรวจสอบฝั่ง Server**

1. อ่าน JSON และตรวจ `userId` → พบพนักงาน (`UNAUTHORIZED`) → `Status = Active` (`INACTIVE`) → มี `EmpID` (`EMPLOYEE_CONFIG_ERROR`)
2. ตรวจ `type` (`INVALID_TYPE`) → หา `branchId` (`BRANCH_REQUIRED` / `BRANCH_NOT_FOUND`) → ตรวจพิกัด/รัศมีของสาขา (`BRANCH_CONFIG_ERROR`)
3. ตรวจ `lat`, `lng` (`INVALID_LOCATION`) และ `accuracy` (`INVALID_ACCURACY`)
4. คำนวณ Haversine เทียบรัศมีสาขา → เกินระยะได้ `OUT_OF_RANGE` พร้อม `distanceMeters`, `branchName`
5. ตรวจรูป JPEG และขนาด (`IMAGE_REQUIRED` / `INVALID_IMAGE` / `IMAGE_TOO_LARGE`) และตรวจว่ามีแท็บ `Logs`
6. ขอ `LockService.getScriptLock()` รอไม่เกิน 15 วินาที (`LOCK_TIMEOUT`)
7. ใช้ `new Date()` ของ Server เป็นเวลาบันทึก แล้วตรวจรายการ `EmpID` เดียวกัน + `Type` เดียวกันภายใน 5 นาที (`DUPLICATE_ACTION` พร้อม `retryAfterSeconds`)
8. บันทึกรูปขึ้น Drive (`DRIVE_SHARING_FAILED` หากแชร์ไม่ได้) แล้ว `appendRow` ลง `Logs` (หากเขียนแถวไม่สำเร็จจะย้ายไฟล์รูปที่เพิ่งสร้างไปถังขยะ)
9. ปล่อยล็อกใน `finally` และตอบกลับ

**ตอบกลับสำเร็จ**

```json
{
  "ok": true,
  "code": "SUCCESS",
  "message": "เช็คอิน (เข้างาน) สำเร็จ\nเวลา: 27/12/2569 14:32:08 น.\nพนักงาน: สมชาย ใจดี\nสาขา: สำนักงานใหญ่\nระยะห่างจากสาขา: 6.4 เมตร",
  "type": "CheckIn",
  "typeLabel": "เข้างาน",
  "timestamp": "2026-12-27T07:32:08.000Z",
  "timestampText": "27/12/2569 14:32:08 น.",
  "empId": "EMP001",
  "empName": "สมชาย ใจดี",
  "branchId": "BKK",
  "branchName": "สำนักงานใหญ่",
  "distanceMeters": 6.4,
  "accuracyMeters": 12.5,
  "latLng": "13.756400,100.501900",
  "photoUrl": "https://drive.google.com/file/d/1AbCdEf.../view"
}
```

- `timestamp` เป็น ISO UTC; `timestampText` และข้อความ `message` ใช้เวลาไทยและปี พ.ศ.
- `distanceMeters`, `accuracyMeters` ปัดเป็นทศนิยม 1 ตำแหน่ง
- `latLng` รูปแบบ `lat,lng` ทศนิยม 6 ตำแหน่ง

### 10.3 `POST /exec` — `action: "requestAccess"` (พนักงานส่งคำขอลงทะเบียนเอง)

เรียกจากหน้าจอ "ไม่พบข้อมูลพนักงาน" ใน `index.html` โดยไม่ต้องผ่านสิทธิ์ผู้ดูแล แต่ **ต้องแนบ LINE ID token** (`liff.getIDToken()` — LIFF app ต้องเปิด Scope `openid`) เพื่อยืนยันว่า `userId` เป็นของบัญชีที่ส่งคำขอจริง ผู้ดูแลยังต้องตรวจสอบก่อนอนุมัติเสมอ

**Request body**

```json
{
  "action": "requestAccess",
  "userId": "U1234567890abcdef...",
  "displayName": "สมศรี ใจดี",
  "idToken": "<LINE ID token จาก liff.getIDToken()>"
}
```

| ฟิลด์ | จำเป็น | คำอธิบาย |
|---|---|---|
| `action` | ใช่ | ต้องเป็น `requestAccess` |
| `userId` | ใช่ | รหัสผู้ใช้ LINE (`A-Z a-z 0-9 _ -` ยาวไม่เกิน 128) |
| `idToken` | ใช่ | LINE ID token จาก `liff.getIDToken()` — Server ตรวจกับ LINE Verify API (`LINE_LOGIN_CHANNEL_ID`) และต้องมี `sub` ตรงกับ `userId` |
| `displayName` | ไม่ | ชื่อที่แสดง (จาก `liff.getProfile().displayName`) ตัดอักขระควบคุม/ช่องว่างซ้ำ และจำกัด 100 ตัวอักษร |

- ไม่มี/ตรวจ `idToken` ไม่ผ่าน → `REQUEST_AUTH_FAILED`; `sub` ใน token ไม่ตรงกับ `userId` → `UNAUTHORIZED`; ยังไม่ได้ตั้ง `LINE_LOGIN_CHANNEL_ID` → `REQUEST_AUTH_UNAVAILABLE`
- ถ้า `userId` เป็นพนักงานในแท็บ `Employees` อยู่แล้ว → `ALREADY_REGISTERED` (ไม่สร้างคำขอ)
- ส่งซ้ำขณะยังมีคำขอ `Pending` → `ok: true`, `code: "ALREADY_REQUESTED"` (อัปเดตชื่อ/เวลาเดิม ไม่เพิ่มแถวซ้ำ)
- สำเร็จ → `ok: true`, `code: "SUCCESS"`, `message: "ส่งคำขอลงทะเบียนแล้ว กรุณารอผู้ดูแลระบบตรวจสอบและอนุมัติ"` และเพิ่ม/อัปเดตแถวในแท็บ `Requests` (สร้างแท็บอัตโนมัติหากยังไม่มี)
- รหัสข้อผิดพลาดเพิ่มเติม: `INVALID_REQUEST` (รูปแบบ `userId` ผิด), `REQUEST_AUTH_FAILED`, `REQUEST_AUTH_UNAVAILABLE`, `ALREADY_REGISTERED`, `LOCK_TIMEOUT`, `CONFIG_ERROR`, `INTERNAL_ERROR`

**รหัสข้อผิดพลาดทั้งหมด** (ของ `GET action=init` และ `POST` บันทึกเวลา/ส่งคำขอ)

| `code` | ความหมาย | ฟิลด์เพิ่มเติม |
|---|---|---|
| `CONFIG_ERROR` | แท็บ/สเปรดชีต/โฟลเดอร์ Drive ตั้งค่าไม่ครบหรือเข้าถึงไม่ได้ (ฝั่ง `doGet`/`doPost`) | — |
| `INVALID_ACTION` | `doGet` ไม่ได้ส่ง `action=init` หรือ `action` ไม่รู้จัก | — |
| `INVALID_REQUEST` | `doPost` ไม่มี body หรือรูปแบบ `userId` ของ `requestAccess` ผิด | — |
| `INVALID_JSON` | body ไม่ใช่ JSON object | — |
| `UNAUTHORIZED` | ไม่พบ `userId` ในแท็บ `Employees` (หรือ `requestAccess` ไม่มี `userId` / `sub` ใน token ไม่ตรงกับ `userId`) | — |
| `REQUEST_AUTH_FAILED` | `requestAccess` ไม่มี ID token หรือตรวจ ID token กับ LINE ไม่สำเร็จ | — |
| `REQUEST_AUTH_UNAVAILABLE` | `requestAccess` เรียกใช้แต่ยังไม่ได้ตั้ง `LINE_LOGIN_CHANNEL_ID` | — |
| `ALREADY_REGISTERED` | `requestAccess` แต่ `userId` เป็นพนักงานในแท็บ `Employees` อยู่แล้ว | — |
| `INACTIVE` | พนักงานถูกระงับ (`Status` ไม่ใช่ `Active`) | — |
| `EMPLOYEE_CONFIG_ERROR` | พนักงานไม่มี `EmpID` | — |
| `INVALID_TYPE` | `type` ไม่ใช่ `CheckIn` | — |
| `BRANCH_REQUIRED` | ไม่มีทั้ง `branchId` และ `DefaultBranch` | — |
| `BRANCH_NOT_FOUND` | ไม่พบ `BranchID` ที่ระบุ | — |
| `BRANCH_CONFIG_ERROR` | พิกัด/รัศมีของสาขาในชีตไม่ถูกต้อง | — |
| `INVALID_LOCATION` | `lat`/`lng` ไม่ใช่ตัวเลขหรืออยู่นอกช่วง | — |
| `INVALID_ACCURACY` | `accuracy` ไม่ใช่ตัวเลขหรือติดลบ | — |
| `OUT_OF_RANGE` | อยู่นอกพื้นที่สาขา | `distanceMeters`, `branchName` |
| `IMAGE_REQUIRED` | ไม่มีรูป | — |
| `INVALID_IMAGE` | รูปไม่ใช่ JPEG ที่ถูกต้องหรือ Base64 เสีย | — |
| `IMAGE_TOO_LARGE` | รูปหลัง decode เกิน 3 MB | — |
| `LOCK_TIMEOUT` | รอล็อกไม่สำเร็จภายใน 15 วินาที | — |
| `DUPLICATE_ACTION` | มีรายการ `EmpID` + `Type` เดียวกันใน 5 นาทีล่าสุด | `retryAfterSeconds` |
| `DRIVE_SHARING_FAILED` | ตั้งสิทธิ์ `ANYONE_WITH_LINK` ไม่สำเร็จ | — |
| `INTERNAL_ERROR` | ข้อผิดพลาดภายในที่ไม่คาดคิด (ไม่ส่งรายละเอียดภายในออกไป) | — |

---

## 11. แก้ไขปัญหาเบื้องต้น (Troubleshooting)

| อาการ | สาเหตุที่พบบ่อย | วิธีแก้ไข |
|---|---|---|
| หน้าเว็บแจ้ง "ยังไม่ได้ตั้งค่า LIFF_ID" หรือ "ยังไม่ได้ตั้งค่า GAS_API_URL" | ยังไม่ได้แก้ค่า placeholder ใน `index.html` หรืออัปโหลดไฟล์เวอร์ชันเก่าขึ้น Pages | แก้ค่าจริงในไฟล์ที่ commit ขึ้น GitHub Pages แล้วรอ deploy เสร็จ จากนั้นเปิด LIFF ใหม่ |
| `liff.init` ล้มเหลว / "เชื่อมต่อ LINE ไม่สำเร็จ" | `LIFF_ID` ผิด, Endpoint URL ไม่ตรงกับหน้าเว็บ, เปิดผิดโดเมน หรือเน็ตหลุด | ตรวจ LIFF ID และ Endpoint URL ใน Console ให้ตรงกับ URL ของ Pages; ตรวจว่าอัปเดต `index.html` แล้ว |
| `liff.getProfile()` ล้มเหลว | ไม่ได้เพิ่ม Scope `profile`, ผู้ใช้ยังไม่อนุญาต, channel ยังไม่ Publish | เพิ่ม Scope `profile` (และ `openid`) แล้วบันทึก; ให้ผู้ใช้เปิดใหม่และกดอนุญาต; Publish channel |
| ขึ้น "เชื่อมต่อเซิร์ฟเวอร์ไม่สำเร็จ" และข้อความเกี่ยวกับ `/exec` / `Anyone` | ใช้ URL `/dev`, ตั้งสิทธิ์เป็น `Anyone with Google account`, ยังไม่ Deploy เวอร์ชันล่าสุด, หรือไม่มีสิทธิ์เข้าถึงชีต/โฟลเดอร์ | ใช้ URL `/exec`; ตั้ง `Who has access: Anyone`; Deploy New version; รัน `authorizeApp()` และดู Execution log |
| เปิด URL `/exec` ในเบราว์เซอร์แล้วเห็นหน้า HTML ให้ล็อกอิน Google | URL เป็น `/dev` หรือสิทธิ์ไม่ใช่ `Anyone` | สร้าง/แก้ deployment ให้ถูกต้อง แล้วคัดลอก URL ใหม่ที่ลงท้าย `/exec` |
| เปิด LIFF แล้วเจอข้อความ `CONFIG_ERROR` | ชื่อแท็บไม่ตรง, หัวคอลัมน์ผิด/สลับ, `ROOT_FOLDER_ID` ผิด, ไม่มีแท็บ `Logs` | รัน `authorizeApp()` แล้วแก้ตามข้อความ; ตรวจ Folder ID และสิทธิ์ของบัญชีที่ Deploy |
| พนักงานใหม่เห็นหน้า "ไม่พบข้อมูลพนักงาน" | ยังไม่เพิ่ม `LINE_UserId` ในแท็บ `Employees` หรือค่าพิมพ์ไม่ตรง (มีช่องว่าง/ตัวพิมพ์ต่าง) | คัดลอก `userId` จากกล่องในแอปไปวางในคอลัมน์ A ของแท็บ `Employees` แล้วเปิดใหม่ |
| ขึ้นว่า "ไม่พบข้อมูลพนักงาน" ทั้งที่เพิ่มแล้ว | ใช้คนละ Provider/Channel กับตอนคัดลอก `userId` หรือมีช่องว่างท้ายเซลล์ | ตรวจว่าใช้ LIFF จาก Provider/Channel เดิม และตัดช่องว่างหน้า-หลังของ `LINE_UserId` |
| กล้องไม่ขึ้น / ถูกบล็อก | ผู้ใช้ไม่อนุญาตสิทธิ์กล้อง, แอป LINE ไม่มีสิทธิ์กล้องในระดับระบบปฏิบัติการ, มีแอปอื่นใช้กล้องอยู่, ไม่ได้เปิดผ่าน HTTPS | อนุญาตกล้องในการตั้งค่าแอป LINE และการตั้งค่าเบราว์เซอร์/เว็บไซต์; ปิดแอปที่ใช้กล้อง; ตรวจ URL เป็น `https://`; กด "ลองเปิดกล้องอีกครั้ง" |
| ขึ้น "สัญญาณ GPS คลาดเคลื่อน..." | ค่า `accuracy` เกิน `MAX_GPS_ACCURACY` (80 ม.) เช่น อยู่ในอาคารหรือเพิ่งเปิด GPS | ขยับไปที่โล่งขึ้น เปิด Wi-Fi/Positioning แล้วลองใหม่; อาจปรับ `MAX_GPS_ACCURACY` ถ้าพื้นที่หน้างานจำเป็น แต่ค่ายิ่งสูงยิ่งเสี่ยงต่อการยืนยันตำแหน่งคลาดเคลื่อน |
| ขึ้น "ไม่สามารถระบุตำแหน่งได้" / "ใช้เวลาค้นหาตำแหน่งนานเกินไป" | ไม่ได้เปิดบริการตำแหน่ง (GPS) หรือไม่ให้สิทธิ์ตำแหน่งแก่ LINE/เบราว์เซอร์ | เปิด Location/GPS ของเครื่อง และอนุญาตตำแหน่งให้แอป LINE/เบราว์เซอร์ แล้วลองใหม่ |
| ขึ้น `OUT_OF_RANGE` | พิกัดที่ได้รับอยู่นอก `RadiusMeters` ของสาขา | ตรวจ `Lat`, `Lng`, `RadiusMeters` ในแท็บ `Branches` และตรวจว่าผู้ใช้เลือกสาขาถูกต้อง; ข้อความจะบอกระยะห่างจริงให้เทียบ |
| ขึ้น `DUPLICATE_ACTION` | มีการบันทึก `EmpID` + `Type` เดียวกันภายใน 5 นาทีล่าสุด | รอตามเวลาที่ข้อความแจ้ง (`retryAfterSeconds`) แล้วลองใหม่ (ระบบมีเฉพาะ `CheckIn` จึงกันซ้ำการเช็คอินเข้างานภายใน 5 นาที) |
| ขึ้น `DRIVE_SHARING_FAILED` | นโยบาย Google Workspace องค์กรห้ามแชร์แบบ `ANYONE_WITH_LINK` หรือบัญชีไม่มีสิทธิ์แชร์ | ตรวจสอบนโยบายการแชร์ขององค์กร หรือใช้บัญชี Google ส่วนบุคคลสำหรับระบบนี้; ตรวจสิทธิ์ของโฟลเดอร์หลัก |
| ขึ้น `LOCK_TIMEOUT` | มีคำขออื่นถือล็อกอยู่เกิน 15 วินาที | รอสักครู่แล้วกดยืนยันอีกครั้ง (ระบบกันซ้ำฝั่ง Server ช่วยป้องกันรายการซ้ำ) |
| รูปไม่แสดงเมื่อกดลิงก์ หรือเปิดแล้วขอสิทธิ์ | ไฟล์ไม่ได้แชร์ `ANYONE_WITH_LINK` หรือถูกเปลี่ยนสิทธิ์ภายหลัง | ตรวจสิทธิ์ไฟล์ใน Drive และตรวจว่ารอบันทึกไม่มี error `DRIVE_SHARING_FAILED` |
| เวลาใน `Logs` หรือชื่อโฟลเดอร์/ไฟล์ไม่ตรงเวลาไทย | Time zone ของโปรเจกต์ Apps Script หรือของ Google Sheets ไม่ใช่เวลาไทย | ตั้ง Time zone ของ Apps Script เป็น Bangkok และตั้งเขตเวลาของ Google Sheets เป็นเวลาไทย; `TIME_ZONE` ในโค้ดคือ `Asia/Bangkok` |
| หลังบันทึกสำเร็จหน้าเว็บไม่ปิดเอง | เปิด LIFF ในเบราว์เซอร์ภายนอก ไม่ได้เปิดในแอป LINE | เป็นพฤติกรรมที่ออกแบบไว้: `liff.closeWindow()` ใช้ได้ใน LINE เท่านั้น; ให้เปิดผ่าน `https://liff.line.me/<LIFF_ID>` ในแอป LINE |
| แก้โค้ด GAS/หน้าเว็บแล้วยังเห็นเวอร์ชันเก่า | ยังไม่ได้ Deploy เวอร์ชันใหม่ หรือ Pages ยัง build ไม่เสร็จ / ติดแคช | GAS: Manage deployments → แก้เป็น New version → Deploy; Pages: รอ build แล้วเปิดหน้าต่างใหม่ใน LINE |

---

## 12. ข้อจำกัดและข้อควรระวังด้านความปลอดภัย

### 12.1 การยืนยันตัวตนและการเรียก API

#### ฝั่งพนักงาน (`doGet` / `doPost` บันทึกเวลา)

- ระบบนี้ **ไม่ได้ตรวจสอบความถูกต้องของ `userId` ฝั่ง Server กับ LINE** สำหรับคำขอบันทึกเวลา: Frontend ส่ง `userId` ที่ได้จาก `liff.getProfile()` มาในคำขอ และ GAS Web app เปิดเป็น `Anyone` ตามข้อกำหนดของสถาปัตยกรรมนี้
- ผู้ที่ทราบ URL ของ GAS และทราบ `LINE_UserId` ของพนักงานคนอื่น สามารถส่งคำขอปลอมเพื่อบันทึกเวลาในนามคนนั้นได้ (ยังต้องผ่านเงื่อนไขสาขา/ระยะทาง/รูป JPEG/กันซ้ำทุกข้อ)
- **ส่วนระบบหลังบ้าน (`admin*`) ปลอดภัยกว่า:** ทุกคำขอต้องแนบ **LINE ID token** (`liff.getIDToken()`) ซึ่ง Server ตรวจกับ LINE Verify API ด้วย `LINE_LOGIN_CHANNEL_ID` แล้วจึงตรวจว่า `userId` อยู่ใน `ADMIN_LINE_USER_IDS` หรือแท็บ `Admins` — ไม่เชื่อ `userId` ที่ Client ส่งมาเอง
- **การบันทึกเวลา:** ใช้ `userId` ที่ Client ส่งมา (จาก `liff.getProfile()`) เช่นเดียวกับรูปแบบเดิม และให้ผู้ดูแลตรวจสอบรูป/เวลา/ตำแหน่งย้อนหลังได้
- **คำขอลงทะเบียน (`requestAccess`):** ตรวจ LINE ID token (`liff.getIDToken()` → LINE Verify API) และบังคับว่า `sub` ของ token ตรงกับ `userId` ที่ส่งมา — ป้องกันการยิงคำขอด้วย `userId` ปลอม/สุ่ม และคำขอลงทะเบียนไม่ทำให้ได้สิทธิ์ใช้งานทันที ต้องผ่านการอนุมัติจากผู้ดูแลก่อนเสมอ
- **ข้อจำกัดของ ID token:** อายุของ ID token สั้น (ประมาณ 1 ชั่วโมง) หน้า `admin.html` จึงต้องมี LIFF app เปิด Scope `openid` และถ้า token หมดอายุก่อนให้รีเฟรชหน้าใหม่; Token ถูกส่งผ่าน HTTPS ไปยัง GAS เท่านั้น ไม่ได้เก็บลง localStorage หรือแสดงในหน้าเว็บ
- **การปกปิดข้อมูล:** ผลการทดสอบแจ้งเตือนและ error จะส่ง `userId`/`groupId` ของผู้รับกลับมาแบบปิดบางส่วน (`Ub…7890`) เท่านั้น ไม่ส่ง Channel access token หรือรายการ `BOSS_NOTIFY_IDS` เต็มกลับไป; กรณี `FORBIDDEN`/`ADMIN_NOT_CONFIGURED` จะส่ง `userId` ที่ LINE ยืนยันแล้วกลับไปเพื่อให้ผู้ดูแลนำไปตั้งค่าได้ แต่กรณี `ADMIN_AUTH_FAILED` จะไม่ส่ง `userId` ใด ๆ
- ควรจำกัดผู้ที่เข้าถึง URL `/exec` และไม่เผยแพร่ลิงก์ LIFF ของหลังบ้านให้บุคคลทั่วไป; หากต้องการความปลอดภัยกับฝั่งพนักงานสูงขึ้น ต้องเพิ่มการตรวจ LINE ID token ในเส้นทางบันทึกเวลาด้วย (นอกเหนือจากโค้ดชุดนี้)

### 12.2 ข้อมูลส่วนบุคคลและรูปถ่าย

- ระบบเก็บ **รูปใบหน้า**, พิกัดตำแหน่ง (`LatLng`, `DistanceMeters`, `AccuracyMeters`), เวลา และรหัสผู้ใช้ LINE ของพนักงาน ซึ่งเป็นข้อมูลส่วนบุคคลตาม PDPA ควรแจ้งวัตถุประสงค์และขอความยินยอมจากพนักงานก่อนใช้งานจริง
- รูปทุกไฟล์ถูกตั้งเป็น **`ANYONE_WITH_LINK` (View)** ตามข้อกำหนด: ผู้ใดก็ตามที่มีลิงก์สามารถเปิดดูรูปได้ (ไม่ต้องล็อกอิน) ลิงก์จะถูกบันทึกในแท็บ `Logs` และแสดงในหน้าสำเร็จ จึงควรรักษาสิทธิ์การเข้าถึง Google Sheets และไม่ส่งลิงก์รูปต่อสาธารณะ
- ควรจำกัดสิทธิ์แก้ไข Google Sheets และโฟลเดอร์ Drive ให้เฉพาะผู้ดูแลระบบ และมีนโยบายลบรูป/ข้อมูลเมื่อครบกำหนดเก็บรักษา
- ห้ามใส่ **Channel secret**, Channel access token, หรือข้อมูลลับอื่น ๆ ลงใน `index.html` / `admin.html` เพราะทุกคนสามารถดูซอร์สโค้ดฝั่ง Client ได้ — ค่าลับทั้งหมดเก็บใน Script Properties ของ Apps Script

### 12.3 ความถูกต้องของตำแหน่งและภาพถ่าย

- ระบบบังคับใช้กล้องสดผ่าน `getUserMedia` และไม่มี `<input type="file">` ทำให้ไม่สามารถอัปโหลดรูปจากแกลเลอรีผ่านหน้าเว็บได้ตามปกติ แต่ไม่สามารถป้องกันอุปกรณ์ที่ถูกแก้ไข (root/jailbreak), แอปจำลองกล้อง หรือการปลอมแปลงข้อมูล GPS ในระดับระบบปฏิบัติการได้ทั้งหมด
- ค่า `accuracy > MAX_GPS_ACCURACY` ถูกตรวจที่ Frontend เท่านั้น (Server ตรวจเพียงว่าเป็นตัวเลข ≥ 0) แต่ระยะห่างจากสาขาถูกคำนวณใหม่ฝั่ง Server ด้วย Haversine เสมอ จึงไม่สามารถเลี่ยงการตรวจระยะทางได้จากการแก้ค่า `accuracy`
- รูปภาพถูกตรวจเฉพาะโครงสร้าง Base64 และ magic bytes `FF D8 FF` ว่าเป็น JPEG ไม่ได้วิเคราะห์เนื้อหาภาพ (เช่น การจับใบหน้า)
- ค่า `Lat`, `Lng`, `RadiusMeters` ของสาขาไม่ถูกส่งไปยัง Client แต่ผู้ใช้ที่เข้าถึง Google Sheets ได้จะเห็นข้อมูลเหล่านี้

### 12.4 ข้อจำกัดของ Google Apps Script / Google Sheets

- `LockService.getScriptLock()` เป็นล็อกระดับสคริปต์ (ทั้งโปรเจกต์) ไม่ใช่ระดับสาขา การบันทึกทุกครั้งจึงเข้าคิวทีละรายการและรอนานสุด 15 วินาที หากมีผู้ใช้พร้อมกันมากอาจเจอ `LOCK_TIMEOUT`
- Google Sheets และ Apps Script มีโควตาการใช้งานรายวันและเวลาประมวลผลต่อคำขอ (โดยทั่วไปประมาณ 6 นาทีสำหรับบัญชีผู้ใช้ทั่วไป) และมีขีดจำกัดขนาดคำขอ; รูปถูกย่อเหลือความกว้างไม่เกิน 640px JPEG คุณภาพ 0.72 และ Server จำกัดขนาดหลัง decode ไว้ 3 MB
- การตรวจบันทึกซ้ำอ่านข้อมูลย้อนหลังจากแท็บ `Logs` ทุกครั้งที่บันทึก เมื่อข้อมูลมีจำนวนมากอาจทำให้ช้าลง ควรวางแผนเก็บสำรอง/Archive ข้อมูลเก่าตามรอบ โดยไม่ให้กระทบหน้าต่างกันซ้ำ 5 นาที
- ระบบไม่มีการทำงานแบบออฟไลน์ ต้องมีอินเทอร์เน็ตและเปิดผ่าน LINE (สำหรับประสบการณ์เต็มรูปแบบ) ทุกครั้ง
- มีระบบหลังบ้าน `admin.html` สำหรับดูรายงานและบริหารจัดการคน (เพิ่ม/แก้ไข/ระงับ/ลบพนักงาน, อนุมัติ/ปฏิเสธคำขอลงทะเบียน, เพิ่ม/ลบผู้ดูแลระบบ) โดยยังไม่มีหน้ารายงานส่งออก (Export), การแก้ไขข้อมูลย้อนหลังในแท็บ `Logs` หรือระบบลบไฟล์รูปอัตโนมัติ — หากต้องการให้จัดการผ่าน Google Sheets / Google Drive โดยตรง
- การโหลดแดชบอร์ดอ่านแท็บ `Logs` ทั้งหมดในช่วง 7 วันของวันที่เลือก (เพื่อคำนวณแนวโน้มและสถิติ) และส่งรายการล่าสุดไม่เกิน 300 รายการต่อครั้ง หากมีข้อมูลมากอาจใช้เวลานานขึ้น
- `MAX_GPS_ACCURACY` และข้อความต่าง ๆ ของหน้าพนักงานอยู่ใน `index.html`; ข้อความ/ค่าคงที่ของหลังบ้านอยู่ใน `admin.html`; การแก้ไขต้องอัปเดต GitHub Pages และรอ deploy ก่อนจึงจะมีผล

---

## 13. ระบบหลังบ้าน (`admin.html`)

`admin.html` เป็นหน้าเว็บ Single File สำหรับ **ผู้ดูแลระบบ** เปิดผ่าน LINE LIFF app แยกต่างหาก (ดูหัวข้อ 14.3) เพื่อไม่ให้กระทบหน้า `index.html` ของพนักงาน และเพราะ LIFF 1 app กำหนด Endpoint URL ได้เพียง URL เดียว

### 13.1 ขั้นตอนการเข้าสู่ระบบหลังบ้าน

```text
เปิด https://liff.line.me/<ADMIN_LIFF_ID>
  → liff.init({ liffId: ADMIN_LIFF_ID })
  → ถ้ายังไม่ล็อกอิน LINE → liff.login() (ใน LINE หรือเบราว์เซอร์ภายนอก)
  → liff.getIDToken()  (ต้องมี Scope openid)
  → POST GAS_API_URL  Content-Type: text/plain;charset=utf-8
       { "action": "adminDashboard", "idToken": "<ID token>" }
  → GAS ตรวจ ID token กับ LINE Verify API (client_id = LINE_LOGIN_CHANNEL_ID)
      → ตรวจ userId ว่าอยู่ใน ADMIN_LINE_USER_IDS หรือแท็บ Admins (ผู้ดูแลที่เพิ่มผ่านหน้าเว็บ)
      → คืนข้อมูลแดชบอร์ด (รวมคำขอลงทะเบียนและรายชื่อผู้ดูแล)
```

- ค่าที่ต้องแก้ใน `admin.html` (ด้านบนสุดของ `<script>`):
  - `ADMIN_LIFF_ID` = LIFF ID ของ LIFF app ที่ชี้ Endpoint URL มาที่ `admin.html`
  - `GAS_API_URL` = URL ของ GAS Web app ที่ลงท้ายด้วย `/exec` (ค่าเดียวกับใน `index.html`)
- ชื่อผู้ดูแลบนหัวหน้าแสดงจาก `liff.getDecodedIDToken().name` หรือ `liff.getProfile().displayName` (ถ้าอ่านไม่ได้จะแสดง "ผู้ดูแลระบบ")
- หน้าจอเริ่มต้นมี 4 แบบ: **กำลังโหลด** → **แอปหลัก** หรือ **แจ้งข้อผิดพลาดทั่วไป** (เช่น `ADMIN_LIFF_ID` เป็น placeholder, `GAS_API_URL` เป็น `/dev`, โหลด LIFF ไม่สำเร็จ, Token หมดอายุ) หรือ **ไม่มีสิทธิ์ผู้ดูแล**
- หน้าจอ **ไม่มีสิทธิ์/ตั้งค่าไม่ครบ** จะแสดงรหัส `userId` ของผู้ใช้ LINE (ที่ Server ยืนยันตัวตนกับ LINE แล้วเท่านั้น) พร้อมปุ่มคัดลอก เพื่อนำไปให้ผู้ดูแลระบบเพิ่มในแท็บ **ผู้ดูแล** หรือใส่ใน `ADMIN_LINE_USER_IDS`:
  - `FORBIDDEN` — ยืนยันตัวตนแล้วแต่ `userId` ไม่อยู่ในรายชื่อผู้ดูแล → แสดง `userId` + วิธีตั้งค่า + ปุ่ม "ลองใหม่อีกครั้ง"
  - `ADMIN_NOT_CONFIGURED` — ยังไม่ได้ตั้ง `LINE_LOGIN_CHANNEL_ID` หรือยังไม่มีผู้ดูแลระบบเลย (ทั้ง `ADMIN_LINE_USER_IDS` และแท็บ `Admins` ว่าง) → แสดง `userId` (ถ้า Server ตรวจ token ได้แล้ว) + รายการที่ขาด
  - `ADMIN_AUTH_FAILED` — ตรวจ ID token กับ LINE ไม่สำเร็จ (token หมดอายุ/Channel ID ไม่ตรง) → **ไม่แสดง `userId`** และเสนอปุ่ม "โหลดหน้าใหม่"

### 13.2 แท็บในหน้าแอปหลัก

| แท็บ | รายละเอียด |
|---|---|
| **ภาพรวม** | การ์ดสถิติ 4 ใบ (เข้างานแล้ว, ยังไม่เข้างาน, พนักงานทั้งหมด, เช็คอินในวันนี้), กราฟแนวโน้ม 7 วัน (แท่งเช็คอินเข้างาน กดที่วันเพื่อเปลี่ยนวันที่ดูได้), รายชื่อพนักงานพร้อมสถานะและเวลาเข้างาน (กรองได้: ทั้งหมด / เข้างานแล้ว / ยังไม่เข้างาน) |
| **พนักงาน** | กล่อง **คำขอลงทะเบียนรออนุมัติ** (แสดงเมื่อมีคำขอ): ดูชื่อ/LINE ID/เวลาที่ขอ, กด **อนุมัติ (เพิ่มเป็นพนักงาน)** เพื่อเปิดฟอร์มเพิ่มพนักงานที่เติม LINE ID + ชื่อให้อัตโนมัติ (กรอกรหัสพนักงาน/สาขาแล้วบันทึก = อนุมัติทันที), กด **ปฏิเสธ (ลบคำขอ)** · รายการพนักงานทั้งหมด ค้นหาด้วยชื่อ/รหัสพนักงาน/LINE User ID/สาขา, กรองสถานะ Active/Inactive, เพิ่ม/แก้ไข/ลบผ่านหน้าต่างยืนยัน; คัดลอก LINE User ID ได้ |
| **บันทึกเวลา** | รายการบันทึกของวันที่เลือก (ล่าสุดก่อน สูงสุด 300 รายการ) แสดงเวลาไทย ประเภท สาขา ระยะห่างจากสาขา ความแม่นยำ GPS และปุ่มเปิดรูปถ่ายใน Google Drive |
| **แจ้งเตือน** | สถานะการตั้งค่าแจ้งเตือน (ไม่แสดงค่าลับ), ปุ่ม **ส่งข้อความทดสอบ** ไปยังผู้รับทุกปลายทางพร้อมผลรายปลายทาง (ID แบบปิดบางส่วน), คู่มือตั้งค่า |
| **ผู้ดูแล** | รายชื่อผู้ดูแลระบบทั้งหมด (จาก `ADMIN_LINE_USER_IDS` + แท็บ `Admins`), ฟอร์มเพิ่มผู้ดูแลใหม่ด้วย LINE User ID + ชื่อ (ไม่บังคับ), ปุ่มลบสิทธิ์ผู้ดูแลที่เพิ่มผ่านหน้าเว็บ (ลบตัวเองไม่ได้ และลบรายการที่มาจาก Script Properties ไม่ได้) |

- **แถบวันที่** ใช้เวลาไทย (Asia/Bangkok): ปุ่มวันก่อนหน้า / วันถัดไป / วันนี้ และช่องเลือกวันที่ (ดูได้ถึงวันนี้เท่านั้น), แสดงวันที่แบบไทยพร้อมปี พ.ศ. และเวลาอัปเดตล่าสุด
- **รีเฟรช** ด้วยปุ่มบนหัวหน้า, รีเฟรชอัตโนมัติทุก 60 วินาที **เฉพาะเมื่อกำลังดูข้อมูลของวันนี้** และหน้าอยู่ในสถานะแอปไม่มีการเปิดหน้าต่าง/กำลังบันทึก, รวมถึงเมื่อสลับกลับมาแท็บเบราว์เซอร์ (ถ้าข้อมูลเก่ากว่า 30 วินาที) — การดูวันย้อนหลังจะไม่ถูกรีเฟรชอัตโนมัติ
- หากยังตั้งค่าการแจ้งเตือนไม่ครบ จะมี **แบนเนอร์เตือน** ด้านบนพร้อมปุ่ม "ดูวิธีตั้งค่า" และจุดแจ้งเตือนที่แท็บ "แจ้งเตือน"
- เมื่อเซิร์ฟเวอร์ตอบ `FORBIDDEN` / `ADMIN_NOT_CONFIGURED` / `ADMIN_AUTH_FAILED` ระหว่างใช้งาน (เช่นตอนบันทึกพนักงาน) หน้าเว็บจะสลับไปหน้าจอแจ้งสิทธิ์ทันที
- ค่าที่แสดงเป็นข้อความทั้งหมดถูก escape ก่อนสร้าง HTML และลิงก์รูปถ่ายรับเฉพาะ URL ที่ขึ้นต้นด้วย `https://` เท่านั้น

### 13.3 การจัดการพนักงานผ่านหน้าเว็บ

- **เพิ่มพนักงาน:** กรอก LINE User ID (คัดลอกจากกล่องในหน้า `index.html` ของพนักงานเมื่อยังไม่พบข้อมูลในระบบ), รหัสพนักงาน (EmpID), ชื่อ–นามสกุล, สาขาเริ่มต้น (จากแท็บ `Branches`) และสถานะ (`Active` / `Inactive`)
- **แก้ไข:** แก้ได้ทุกช่องยกเว้น LINE User ID (ใช้ระบุตัวตนและไม่สามารถเปลี่ยนได้ หากต้องการเปลี่ยนให้ลบแล้วเพิ่มใหม่)
- **ลบ:** ต้องยืนยันในหน้าต่างยืนยัน — ลบเฉพาะแถวในแท็บ `Employees` **บันทึกเวลาเดิมในแท็บ `Logs` และไฟล์รูปใน Drive ไม่ถูกลบ**
- การตรวจสอบทำทั้งฝั่งหน้าเว็บและฝั่ง Server (ดูหัวข้อ 15.2) — ข้อมูลที่บันทึกแล้วจะไปปรากฏในแท็บ `Employees` ทันที และหน้าเว็บโหลดแดชบอร์ดใหม่ให้อัตโนมัติ

---

## 14. ตั้งค่าหลังบ้านและการแจ้งเตือน LINE

### 14.1 Script Properties (ตั้งค่าใน Apps Script)

ไปที่ Apps Script Editor → **Project Settings (การตั้งค่าโปรเจกต์) → Script Properties → Add script property** แล้วเพิ่มค่าต่อไปนี้:

| Key | จำเป็น | ค่า / รูปแบบ | คำอธิบาย |
|---|---|---|---|
| `LINE_LOGIN_CHANNEL_ID` | ใช่ (สำหรับหลังบ้าน) | ตัวเลข เช่น `1234567890` | **Channel ID** ของ **LINE Login channel** ที่ใช้สร้าง LIFF app ทั้งสอง (ดูได้ที่แท็บ Basic settings — **ไม่ใช่ LIFF ID**) ใช้เป็น `client_id` ตรวจ ID token กับ LINE Verify API |
| `ADMIN_LINE_USER_IDS` | ใช่ (สำหรับหลังบ้าน) | `Uxxxx...,Uyyyy...` | รายชื่อ `userId` ของผู้ดูแลระบบ คั่นด้วยจุลภาค (รองรับช่องว่าง/เซมิโคลอนเป็นตัวคั่น และตัดค่าว่าง/ซ้ำอัตโนมัติ) |
| `LINE_CHANNEL_ACCESS_TOKEN` | ใช่ (สำหรับแจ้งเตือน) | token ยาว | **Channel access token (long-lived)** ของ **Messaging API channel** ใช้เรียก `POST /v2/bot/message/push` |
| `BOSS_NOTIFY_IDS` | ใช่ (สำหรับแจ้งเตือน) | `Uxxxx...,Cyyyy...` | `userId` ของเจ้านาย (ขึ้นต้น `U`) และ/หรือ `groupId` ของกลุ่ม (ขึ้นต้น `C`) คั่นด้วยจุลภาค |
| `NOTIFY_TYPES` | ไม่บังคับ | `CheckIn` (ค่าเริ่มต้น) | ไม่จำเป็นต้องตั้ง — ระบบส่งแจ้งเตือนเฉพาะ `CheckIn` (เข้างาน) เท่านั้น ค่าอื่นจะถูกข้ามและใช้ `CheckIn` |

> - **ประเภทของ userId/groupId ต้องออกโดย Provider เดียวกัน** กับ LINE Login channel ที่ใช้สร้าง LIFF — จึงควรสร้าง LINE Login channel และ Messaging API channel ไว้ใต้ **Provider เดียวกัน**
> - หากมี Messaging API หลาย channel ใต้ Provider เดียวกัน `userId` ของผู้ใช้จะเหมือนกันทุก channel (เป็น provider-scoped user ID)
> - หลังแก้ Script Properties แล้วไม่มีขั้นตอน Deploy เพิ่ม — แต่หน้า `admin.html` ต้องกดรีเฟรชข้อมูล (หรือโหลดใหม่) เพื่ออ่านสถานะล่าสุด และหากแก้รายการ `ADMIN_LINE_USER_IDS` ให้กด "ลองใหม่อีกครั้ง" ที่หน้าจอไม่มีสิทธิ์

### 14.2 วิธีหา `userId` ของผู้ดูแล / เจ้านาย และ `groupId`

1. **`userId` ของผู้ดูแล:** เปิด `https://liff.line.me/<ADMIN_LIFF_ID>` ด้วยบัญชีที่จะเป็นผู้ดูแล → ถ้ายังไม่มีสิทธิ์/ยังไม่มีรายชื่อ จะเห็นหน้าจอแจ้งสิทธิ์พร้อมรหัส `userId` และปุ่มคัดลอก → ส่งรหัสให้ผู้ดูแลระบบท่านหนึ่งเพื่อเพิ่มในแท็บ **ผู้ดูแล** ของหน้าหลังบ้าน (หรือนำไปใส่ `ADMIN_LINE_USER_IDS` ใน Script Properties สำหรับผู้ดูแลคนแรก) แล้วกด "ลองใหม่อีกครั้ง"
   - **ทางเลือก:** ดูจาก Execution log ของ Apps Script หลังเรียกหลังบ้าน (โค้ดบันทึก `adminSaveEmployee ... by=<userId>` และ `adminTestNotification by=<userId>`)
2. **`userId` ของเจ้านาย (แชตส่วนตัว):**
   - วิธีที่ง่ายที่สุดในระบบนี้: ให้เจ้านายเปิด `https://liff.line.me/<ADMIN_LIFF_ID>` แล้วคัดลอก `userId` จากหน้าจอแจ้งสิทธิ์ (จากนั้นลบออกจาก `ADMIN_LINE_USER_IDS` ถ้าไม่ต้องการให้เป็นผู้ดูแล) — บัญชีนั้นต้องเป็น Tester ของ channel หรือ channel Published แล้ว และใช้ LINE account เดียวกับที่จะรับแจ้งเตือน
   - หรือใช้เครื่องมือรับ Webhook ชั่วคราว (เช่น webhook.site) เพื่อดู `events[].source.userId` เมื่อเจ้านายส่งข้อความหา OA
3. **`groupId` ของกลุ่ม:**
   - เชิญ LINE Official Account (OA) ของ Messaging API channel เข้ากลุ่ม แล้วตั้ง Webhook URL ชั่วคราวเพื่อดู `events[].source.groupId` (ขึ้นต้นด้วย `C`) จากนั้นนำไปใส่ `BOSS_NOTIFY_IDS`
   - OA ต้องอยู่ในกลุ่มและไม่ปิด "Allow bot to join group chats"/ต้องไม่บล็อกข้อความจาก OA

> `userId` ของเจ้านายกับ `userId` ที่ปรากฏในหน้าจอ `admin.html` จะตรงกันก็ต่อเมื่อทั้ง LINE Login channel และ Messaging API channel อยู่ใต้ Provider เดียวกัน (หรือใช้ LIFF ของ Messaging API channel นั้นเอง)

### 14.3 ตั้งค่า Messaging API channel (สำหรับแจ้งเตือนเจ้านาย)

1. เข้า [LINE Developers Console](https://developers.line.biz/console/) → เลือก **Provider เดียวกัน** กับ LINE Login channel (หัวข้อ 8.1)
2. กด **Create a new channel → Messaging API** กรอกชื่อ/คำอธิบาย/หมวดหมู่ แล้วสร้าง (หากมี LINE Official Account อยู่แล้วสามารถใช้ OA นั้นเปิด Messaging API ได้)
3. เปิดแท็บ **Messaging API** ของ channel:
   - กด **Issue** ที่ Channel access token (long-lived) หากยังไม่มี แล้วคัดลอก token ไปใส่ Script Property `LINE_CHANNEL_ACCESS_TOKEN`
   - ตั้งค่า **Allow messages from users / Webhook** ตามต้องการ (ระบบนี้ส่งแบบ push ไม่ได้ใช้ Webhook ของ OA)
   - ปิด "Auto-reply messages"/"Greeting messages" ของ OA หากไม่ต้องการให้ OA ตอบกลับอัตโนมัติ (ไม่กระทบการ push)
4. ให้เจ้านาย/ผู้รับแจ้งเตือน **เพิ่มเพื่อน OA** ของ Messaging API channel นี้ (เพิ่มผ่าน QR code ใน LINE Official Account Manager หรือปุ่มเพิ่มเพื่อนในแท็บ Messaging API)
   - หากผู้รับไม่ได้เพิ่มเพื่อน OA การ push จะได้ HTTP 4xx (เช่น `The user has not added this bot as a friend.`) — ระบบจะรายงานผลในหน้าทดสอบโดยไม่ทำให้การบันทึกเวลาล้มเหลว
5. นำ `userId`/`groupId` ที่ได้จากหัวข้อ 14.2 ไปใส่ `BOSS_NOTIFY_IDS` (ระบบแจ้งเตือนเฉพาะตอนเช็คอินเข้างาน ไม่ต้องตั้ง `NOTIFY_TYPES`)
6. ทดสอบโดยรันฟังก์ชัน **`sendTestBossNotification`** ใน Apps Script Editor (ครั้งแรกจะขออนุญาตสิทธิ์เรียก URL ภายนอก `script.external_request` ด้วย) หรือกดปุ่ม "ส่งข้อความทดสอบ" ในแท็บแจ้งเตือนของ `admin.html`

> **ห้าม**ใส่ Channel access token ไว้ใน `admin.html` หรือ `index.html` — เก็บใน Script Properties เท่านั้น

### 14.4 สร้าง LIFF app สำหรับหน้า `admin.html` (app ที่ 2)

1. ไปที่ LINE Login channel เดิม (หัวข้อ 8.1) → แท็บ **LIFF** → **Add LIFF app**
2. ตั้งค่า:
   - **LIFF app name:** เช่น `หลังบ้านตอกบัตร`
   - **Size:** `Full`
   - **Endpoint URL:** `https://<username>.github.io/attendance-liff/admin.html` (ต้องเป็น HTTPS, ตรงทุกตัวอักษร, **ไม่มี query string หรือ `#fragment`**)
   - **Scopes:** ติ๊ก **`profile`** และ **`openid`** (`openid` จำเป็นสำหรับ `liff.getIDToken()`)
   - ตัวเลือกอื่นไม่จำเป็น
3. กด **Add** แล้วคัดลอก **LIFF ID** ไปใส่ `ADMIN_LIFF_ID` ใน `admin.html`
4. อัปโหลด `admin.html` ขึ้น GitHub Pages และตรวจว่าสถานะ channel เป็น Published (หรือเพิ่มบัญชีผู้ดูแลเป็น Tester ระหว่างทดสอบ)
5. เปิด `https://liff.line.me/<ADMIN_LIFF_ID>` ด้วยบัญชีผู้ดูแล — ถ้าระบบแจ้ง `ADMIN_NOT_CONFIGURED`/`FORBIDDEN` ให้คัดลอก `userId` ไปตั้ง `ADMIN_LINE_USER_IDS` ตามหัวข้อ 14.2 แล้วกด "ลองใหม่อีกครั้ง"

### 14.5 ฟังก์ชันช่วยตั้งค่าใน Apps Script Editor

| ฟังก์ชัน | หน้าที่ |
|---|---|
| `setupSpreadsheet()` | สร้างแท็บ `Branches`/`Employees`/`Logs`/`Requests`/`Admins` ที่ขาดพร้อมหัวคอลัมน์ หรือเติมหัวคอลัมน์ในแท็บว่าง และตรวจโฟลเดอร์ Drive; ถ้าหัวคอลัมน์ไม่ตรงจะแจ้งปัญหาโดยไม่ลบข้อมูล |
| `authorizeApp()` | ตรวจสิทธิ์และตรวจว่าแท็บ/คอลัมน์ทั้ง 5 แท็บ (`Branches`, `Employees`, `Logs`, `Requests`, `Admins`) และโฟลเดอร์ Drive ครบ |
| `checkAdminConfig()` | แสดงสถานะ Script Properties ทั้ง 5 ตัวใน Execution log (ตั้งค่าแล้ว/ยังไม่ได้ตั้งค่า + จำนวนผู้ดูแล/ผู้รับ + ประเภทที่แจ้งเตือน) โดยไม่แสดงค่าลับ |
| `sendTestBossNotification()` | ส่งข้อความทดสอบไปยัง `BOSS_NOTIFY_IDS` ทุกปลายทางและคืนข้อความสรุป (ใช้ยืนยันว่าตั้งค่าถูกต้อง) |

---

## 15. API หลังบ้าน (Admin Actions)

### 15.1 รูปแบบคำขอร่วม

- **URL:** `GAS_API_URL` (`/exec`) เดียวกับหน้าพนักงาน
- **Method:** `POST`
- **Content-Type:** `text/plain;charset=utf-8` (เลี่ยง CORS preflight)
- **Body (JSON):**

```json
{
  "action": "adminDashboard",
  "idToken": "<LINE ID token จาก liff.getIDToken()>",
  "...": "ฟิลด์เฉพาะคำสั่ง"
}
```

- `action` ที่ขึ้นต้นด้วย `admin` จะถูกส่งไปยังตัวจัดการหลังบ้าน (`handleAdminRequest_`) และ **ทุกคำสั่งต้องผ่าน `requireAdmin_`**:
  1. อ่าน Script Property `LINE_LOGIN_CHANNEL_ID` — ถ้าไม่มี → `ADMIN_NOT_CONFIGURED` (`missing: ["LINE_LOGIN_CHANNEL_ID"]`)
  2. ตรวจ `idToken` กับ LINE Verify API (`POST https://api.line.me/oauth2/v2.1/verify` ด้วย `id_token` + `client_id=LINE_LOGIN_CHANNEL_ID`) — ถ้าขาด token, LINE ปฏิเสธ, aud ไม่ตรง หรือเรียกไม่สำเร็จ → `ADMIN_AUTH_FAILED`
  3. รวมรายชื่อผู้ดูแลจาก `ADMIN_LINE_USER_IDS` + แท็บ `Admins` — ถ้าไม่มีเลย → `ADMIN_NOT_CONFIGURED` (`missing: ["ADMIN_LINE_USER_IDS"]`, `userId` ที่ LINE ยืนยันแล้ว); ถ้า `userId` ไม่อยู่ในรายการ → `FORBIDDEN` (`userId` ที่ LINE ยืนยันแล้ว)
- คำขอที่มี `action` แต่ไม่ขึ้นต้นด้วย `admin` (และไม่ว่าง) → `INVALID_ACTION`; หากไม่มี `action` เลยจะถือเป็นเส้นทางบันทึกเวลาปกติของพนักงาน (หัวข้อ 10.2)
- รูปแบบ Error เหมือนหน้าพนักงาน: `{ "ok": false, "code": "...", "message": "...", ... }` โดย GAS มักตอบ HTTP 200

### 15.2 `adminDashboard`

**Request**

```json
{ "action": "adminDashboard", "idToken": "...", "date": "2026-12-27" }
```

| ฟิลด์ | จำเป็น | คำอธิบาย |
|---|---|---|
| `idToken` | ใช่ | LINE ID token |
| `date` | ไม่ | วันที่รูปแบบ `YYYY-MM-DD` (ค.ศ. ตามเวลาไทย) ค่าเริ่มต้น = วันนี้ตามเวลาไทย; วันที่ไม่มีจริงหรือรูปแบบผิด → `INVALID_DATE` (ฝั่งหน้าเว็บจำกัดไม่ให้เลือกวันล่วงหน้า) |

**Response (สำเร็จ)**

```json
{
  "ok": true,
  "adminUserId": "Uadmin...",
  "serverTime": "2026-12-27T05:55:00.000Z",
  "today": "2026-12-27",
  "selectedDate": "2026-12-27",
  "isToday": true,
  "dateLabel": "27/12/2569",
  "dateLabelLong": "วันอาทิตย์ที่ 27/12/2569",
  "branches": [{ "id": "BKK", "name": "สำนักงานใหญ่" }],
  "employees": [
    { "lineUserId": "U...", "empId": "EMP001", "empName": "สมชาย ใจดี", "defaultBranch": "BKK", "defaultBranchName": "สำนักงานใหญ่", "status": "Active" }
  ],
  "stats": {
    "totalEmployees": 5, "activeEmployees": 4, "inactiveEmployees": 1,
    "checkedInCount": 2, "notCheckedInCount": 2, "unknownLogEmployeeCount": 1,
    "totalCheckInEvents": 4, "totalLogs": 4
  },
  "roster": [
    {
      "lineUserId": "U...", "empId": "EMP002", "empName": "สมหญิง งดงาม",
      "defaultBranch": "BKK", "defaultBranchName": "สำนักงานใหญ่",
      "status": "Active", "isKnown": true, "state": "working",
      "checkIn": { "timeText": "08:05:00", "photoUrl": "https://drive.google.com/file/d/.../view", "...": "..." },
      "lastLog": null, "logCount": 1
    }
  ],
  "logs": [
    {
      "timestamp": "2026-12-27T00:32:08.000Z", "timestampText": "27/12/2569 07:32:08 น.", "timeText": "07:32:08",
      "lineUserId": "U...", "empId": "EMP001", "empName": "สมชาย ใจดี",
      "type": "CheckIn", "typeLabel": "เข้างาน", "branchName": "สำนักงานใหญ่",
      "distanceMeters": 3.1, "accuracyMeters": 8.8,
      "latLng": "13.756300,100.501800", "photoUrl": "https://drive.google.com/file/d/.../view"
    }
  ],
  "logsTotal": 4,
  "logsTruncated": false,
  "trend": [
    { "date": "2026-12-21", "label": "21/12", "checkInCount": 1, "isSelected": false }
  ],
  "requests": [
    {
      "lineUserId": "Unew...", "displayName": "สมศรี ใจดี",
      "requestedAt": "2026-12-27T01:10:00.000Z", "requestedAtText": "27/12/2569 08:10:00 น."
    }
  ],
  "admins": [
    { "lineUserId": "Uadmin1...", "displayName": "", "source": "property", "sourceLabel": "Script Properties (ADMIN_LINE_USER_IDS)", "addedAtText": "" },
    { "lineUserId": "Uadmin2...", "displayName": "คุณสมศรี", "source": "sheet", "sourceLabel": "เพิ่มผ่านหน้าหลังบ้าน", "addedAtText": "27/12/2569 09:00:00 น." }
  ],
  "notification": {
    "configured": true, "hasAccessToken": true, "recipientCount": 2,
    "types": ["CheckIn"], "missing": []
  }
}
```

**ความหมายของข้อมูล**

- `employees`: พนักงานทุกคนในแท็บ `Employees` เรียงตามลำดับในชีต (ข้ามแถวว่างทั้งหมดและแถวที่ไม่มี `LINE_UserId`)
- `roster`: รายชื่อสำหรับมุมมองสถานะรายวัน ประกอบด้วยพนักงานทุกคน (รวม Inactive) + รายการของ `EmpID` ที่ไม่อยู่ในทะเบียนปัจจุบัน (`isKnown: false`, `status: "Inactive"`) เรียงลำดับ: เข้างานแล้ว → ยังไม่เข้างาน → ระงับ → นอกทะเบียน
  - `state`: `working` (มีรายการ CheckIn เข้างานแล้ว) / `not_arrived` (ยังไม่มีรายการ CheckIn)
  - `checkIn` = รายการ CheckIn แรกของวัน, `lastLog` = รายการล่าสุดของพนักงานคนนั้น (ใช้อ้างอิงเท่านั้น), `checkOut` = `null` (คงไว้เพื่อความเข้ากันได้กับหน้าเว็บเวอร์ชันเก่า — ระบบไม่มีเช็คเอาท์แล้ว)
  - การจับคู่รายการกับพนักงานใช้ `EmpID` (ตัวพิมพ์ตรงกัน)
- `stats`:
  - นับจากพนักงาน `Active` ในทะเบียน: `activeEmployees`, `checkedInCount` (มี CheckIn), `notCheckedInCount` (ไม่มี CheckIn)
  - `inactiveEmployees` = จำนวนพนักงาน `Inactive`, `unknownLogEmployeeCount` = จำนวน `EmpID` นอกทะเบียนที่มีรายการในวันนั้น
  - `totalCheckInEvents` = จำนวน **รายการ** CheckIn (นับซ้ำได้ถ้ามีหลายรายการ), `totalLogs` = จำนวนรายการทั้งหมดในวันนั้น (ก่อนตัด 300; อาจรวมแถว `CheckOut` เดิมที่เคยมีในชีตเพื่อการตรวจสอบ)
  - **พนักงาน Inactive และรายการนอกทะเบียนไม่ถูกนับในสถิติการเข้างาน** แต่ยังแสดงใน `roster`/`logs` เพื่อการตรวจสอบ
- `logs`: รายการของวันที่เลือก **เรียงล่าสุดก่อน** สูงสุด `ADMIN_LOG_LIMIT = 300` รายการ; `logsTruncated = true` เมื่อมีมากกว่า 300 (`logsTotal` คือจำนวนทั้งหมดของวันนั้น และสถิติคำนวณจากทุกรายการ) — แถว `CheckOut` เดิม (ถ้ามี) จะแสดงเป็น `typeLabel: "ออกงาน (รายการเดิม)"` โดยไม่ถูกนับในสถิติการเข้างาน
- `trend`: 7 วันย้อนหลังถึงวันที่เลือก (ตามเวลาไทย) นับ **จำนวน `EmpID` ที่ไม่ซ้ำกัน** ที่มี CheckIn ในแต่ละวัน (ไม่นับแถวที่ไม่มี `EmpID` และไม่นับ CheckOut เดิม) — มี `checkOutCount: 0` คงไว้เพื่อความเข้ากันได้กับหน้าเว็บเวอร์ชันเก่า
- **ฟิลด์ความเข้ากันได้กับ `admin.html` เวอร์ชันเก่า** (ระหว่างรอ GitHub Pages อัปเดต): `stats.workingCount` = `checkedInCount`, `stats.completedCount` = 0, `stats.checkoutOnlyCount` = 0, `stats.totalCheckOutEvents` = จำนวนแถว `CheckOut` เดิม (ถ้ามี), `roster[].checkOut` = `null` — หน้าเว็บเวอร์ชันใหม่ไม่ใช้ฟิลด์เหล่านี้
- `requests`: คำขอลงทะเบียนที่ยังรออนุมัติ (`Status = Pending`) จากแท็บ `Requests` เรียงเก่าสุดก่อน — `lineUserId`, `displayName`, `requestedAt` (ISO), `requestedAtText` (เวลาไทยปี พ.ศ.)
- `admins`: รายชื่อผู้ดูแลระบบทั้งหมด (รวมจาก `ADMIN_LINE_USER_IDS` + แท็บ `Admins`) — `source: "property"` (ลบในแอปไม่ได้) หรือ `"sheet"` (ลบได้ในแท็บผู้ดูแล), `sourceLabel`, `addedAtText`
- `notification`: สถานะการตั้งค่าการแจ้งเตือน — `configured`, `hasAccessToken` (บูลีน), `recipientCount` (จำนวนปลายทาง), `types`, `missing` (รายชื่อ Script Property ที่ขาด) **ไม่ส่ง token หรือรายการ userId/groupId จริง**
- `dateLabel`/`dateLabelLong`: วันที่แบบปี พ.ศ. ตามเวลาไทย
- ข้อผิดพลาดเพิ่มเติม: `INVALID_DATE`, `CONFIG_ERROR` (หากแท็บ/สเปรดชีตมีปัญหา)

### 15.3 `adminSaveEmployee`

**Request**

```json
{
  "action": "adminSaveEmployee",
  "idToken": "...",
  "mode": "create",
  "lineUserId": "U1234567890abcdef...",
  "empId": "EMP001",
  "empName": "สมชาย ใจดี",
  "defaultBranch": "BKK",
  "status": "Active"
}
```

| ฟิลด์ | กฎการตรวจสอบ (ฝั่ง Server) |
|---|---|
| `mode` | ต้องเป็น `create` หรือ `update` เท่านั้น |
| `lineUserId` | จำเป็น, ความยาว 1–128, เฉพาะ `A-Z a-z 0-9 _ -` (ไม่มีช่องว่าง); ใช้ระบุแถวพนักงาน — `create` ต้องไม่มีอยู่เดิม (`EMPLOYEE_EXISTS`), `update` ต้องมีอยู่เดิม (`EMPLOYEE_NOT_FOUND`) และไม่สามารถเปลี่ยน LINE User ID ได้ |
| `empId` | จำเป็น, ไม่เกิน 50 ตัวอักษร, ห้ามอักขระควบคุม/ขึ้นบรรทัดใหม่ และห้าม `\ / : * ? " < > |`; **ห้ามซ้ำกับพนักงานคนอื่นโดยไม่สนตัวพิมพ์เล็ก/ใหญ่** (`EMP_ID_DUPLICATE`) — ตอน `update` ยกเว้นแถวของตัวเอง |
| `empName` | จำเป็น, ไม่เกิน 100 ตัวอักษร, ห้ามอักขระควบคุม/ขึ้นบรรทัดใหม่ |
| `defaultBranch` | จำเป็น และต้องมี `BranchID` นี้ในแท็บ `Branches` (`BRANCH_NOT_FOUND`) |
| `status` | `Active` หรือ `Inactive` (ไม่สนตัวพิมพ์) — ค่าอื่นได้ `INVALID_EMPLOYEE_DATA` |

- ข้อมูลไม่ผ่านกฎ → `INVALID_EMPLOYEE_DATA`
- การตรวจสอบ/เขียนชีตใช้ `LockService.getScriptLock()` รอคิวไม่เกิน 15 วินาที (`LOCK_TIMEOUT`) แล้วปล่อยใน `finally`
- `create` → `appendRow` แถวใหม่ในแท็บ `Employees`; `update` → เขียนทับ 5 คอลัมน์ของแถวเดิม
- เมื่อบันทึกพนักงานสำเร็จ (ทั้ง `create` และ `update`) ระบบจะลบคำขอลงทะเบียนที่ค้างอยู่ของ `lineUserId` นั้นออกจากแท็บ `Requests` อัตโนมัติ — การกด "อนุมัติ (เพิ่มเป็นพนักงาน)" ในหน้าหลังบ้านจึงใช้คำสั่งนี้กับ `mode: "create"`

**Response (สำเร็จ)**

```json
{
  "ok": true,
  "code": "SUCCESS",
  "message": "เพิ่มพนักงานสำเร็จ",
  "mode": "create",
  "employee": {
    "lineUserId": "U...", "empId": "EMP001", "empName": "สมชาย ใจดี",
    "defaultBranch": "BKK", "defaultBranchName": "สำนักงานใหญ่", "status": "Active"
  }
}
```

- `message` เป็น `"เพิ่มพนักงานสำเร็จ"` สำหรับ `create` หรือ `"บันทึกการแก้ไขพนักงานสำเร็จ"` สำหรับ `update`

### 15.4 `adminDeleteEmployee`

**Request**

```json
{ "action": "adminDeleteEmployee", "idToken": "...", "lineUserId": "U1234567890abcdef..." }
```

- ต้องมี `lineUserId` (ถ้าไม่มี → `INVALID_EMPLOYEE_DATA`) และต้องพบแถวในแท็บ `Employees` (ถ้าไม่พบ → `EMPLOYEE_NOT_FOUND`)
- ลบแถวออกจากแท็บ `Employees` ภายใต้ `LockService` 15 วินาที — **ไม่ลบแถวในแท็บ `Logs` และไม่ลบไฟล์รูปใน Drive**
- Response: `{ "ok": true, "code": "SUCCESS", "message": "ลบพนักงาน <ชื่อ> ออกจากทะเบียนแล้ว", "lineUserId": "..." }`

### 15.5 `adminRejectAccessRequest` (ปฏิเสธ/ลบคำขอลงทะเบียน)

**Request**

```json
{ "action": "adminRejectAccessRequest", "idToken": "...", "lineUserId": "Unew..." }
```

- ลบทุกแถวของ `lineUserId` นั้นออกจากแท็บ `Requests` ภายใต้ `LockService` (ใช้ทั้งปุ่ม "ปฏิเสธ (ลบคำขอ)" และการล้างคำขอค้าง)
- ไม่พบคำขอ → `REQUEST_NOT_FOUND`
- Response: `{ "ok": true, "code": "SUCCESS", "message": "ปฏิเสธและลบคำขอลงทะเบียนแล้ว", "lineUserId": "Unew..." }`
- การ **อนุมัติ** ไม่มีคำสั่งแยก — ใช้ `adminSaveEmployee` (`mode: "create"`) แล้วระบบลบคำขอให้อัตโนมัติ (ดูหัวข้อ 15.3)

### 15.6 `adminAddAdmin` (เพิ่มผู้ดูแลระบบจากหน้าเว็บ)

**Request**

```json
{ "action": "adminAddAdmin", "idToken": "...", "lineUserId": "Uadmin2...", "displayName": "คุณสมศรี" }
```

| ฟิลด์ | กฎการตรวจสอบ (ฝั่ง Server) |
|---|---|
| `lineUserId` | จำเป็น, ความยาว 1–128, เฉพาะ `A-Z a-z 0-9 _ -`; ถ้าอยู่ใน `ADMIN_LINE_USER_IDS` หรือแท็บ `Admins` แล้ว → `ADMIN_EXISTS` |
| `displayName` | ไม่บังคับ, ตัดอักขระควบคุม/ช่องว่างซ้ำ, ไม่เกิน 100 ตัวอักษร |

- เพิ่มแถวในแท็บ `Admins` (`LINE_UserId`, `DisplayName`, `AddedBy`, `AddedAt`) ภายใต้ `LockService` — สร้างแท็บอัตโนมัติหากยังไม่มี
- Response: `{ "ok": true, "code": "SUCCESS", "message": "เพิ่มผู้ดูแลระบบ ... แล้ว", "admin": { "lineUserId": "...", "displayName": "...", "source": "sheet" } }`
- ผู้ที่ถูกเพิ่มเข้าหน้าหลังบ้านได้ทันทีโดยไม่ต้อง Deploy ใหม่ (ตรวจสิทธิ์จากแท็บ `Admins` ทุกครั้ง)

### 15.7 `adminRemoveAdmin` (ลบสิทธิ์ผู้ดูแลระบบจากหน้าเว็บ)

**Request**

```json
{ "action": "adminRemoveAdmin", "idToken": "...", "lineUserId": "Uadmin2..." }
```

- ลบแถวของ `lineUserId` ออกจากแท็บ `Admins` ภายใต้ `LockService`
- ข้อจำกัด: ลบบัญชีตัวเองไม่ได้ (`CANNOT_REMOVE_SELF`), ลบรายชื่อที่มาจาก `ADMIN_LINE_USER_IDS` ไม่ได้ (`ADMIN_FROM_PROPERTY`), ไม่พบในแท็บ `Admins` → `ADMIN_NOT_FOUND`
- Response: `{ "ok": true, "code": "SUCCESS", "message": "ลบสิทธิ์ผู้ดูแลระบบแล้ว", "lineUserId": "Uadmin2..." }`

### 15.8 `adminTestNotification`

**Request**

```json
{ "action": "adminTestNotification", "idToken": "..." }
```

- ส่งข้อความทดสอบไปยังทุกปลายทางใน `BOSS_NOTIFY_IDS`:
  ```text
  ✅ ทดสอบการแจ้งเตือนจากระบบตอกบัตร
  หากคุณได้รับข้อความนี้ แสดงว่าตั้งค่าการแจ้งเตือน LINE สำเร็จ
  🕒 เวลา: 27/12/2569 12:55:00 น.
  📌 ประเภทที่แจ้งเตือน: เข้างาน
  ```
- ยังไม่ได้ตั้ง `LINE_CHANNEL_ACCESS_TOKEN` หรือ `BOSS_NOTIFY_IDS` → `NOTIFY_NOT_CONFIGURED` (`missing: [...]`)
- **ส่งสำเร็จอย่างน้อย 1 ปลายทาง → `ok: true`** (แม้บางปลายทางล้มเหลว) :

```json
{
  "ok": true, "code": "SUCCESS",
  "message": "ส่งข้อความทดสอบสำเร็จ 1 จาก 2 ปลายทาง",
  "sentCount": 1, "failedCount": 1,
  "results": [
    { "target": "Ub…7890", "ok": false, "status": 400, "error": "The user has not added this bot as a friend." },
    { "target": "Cg…7890", "ok": true, "status": 200, "error": "" }
  ]
}
```

- **ส่งไม่สำเร็จทุกปลายทาง → `ok: false`, code `NOTIFY_FAILED`** พร้อม `results`, `sentCount: 0`, `failedCount` ใน error body
- `target` ถูกปิดบางส่วน (2 ตัวแรก + `…` + 4 ตัวท้าย; ถ้ายาวไม่เกิน 6 → `***`) ไม่มีทางเห็น token หรือ ID เต็มจาก response

### 15.9 รหัสข้อผิดพลาดของคำสั่งหลังบ้าน

| `code` | ความหมาย | ฟิลด์เพิ่มเติม |
|---|---|---|
| `ADMIN_NOT_CONFIGURED` | ยังไม่ได้ตั้ง `LINE_LOGIN_CHANNEL_ID` หรือยังไม่มีผู้ดูแลระบบเลย (ทั้ง `ADMIN_LINE_USER_IDS` และแท็บ `Admins` ว่าง) | `missing`, `userId` (ถ้าตรวจ token ผ่านแล้ว) |
| `ADMIN_AUTH_FAILED` | ตรวจ ID token กับ LINE ไม่สำเร็จ (ไม่มี token, token หมดอายุ/ไม่ถูกต้อง, aud ไม่ตรง, เรียก LINE ไม่ได้) | — |
| `FORBIDDEN` | ยืนยันตัวตนแล้วแต่ `userId` ไม่อยู่ใน `ADMIN_LINE_USER_IDS` และไม่อยู่ในแท็บ `Admins` | `userId` (ที่ LINE ยืนยันแล้ว) |
| `INVALID_ACTION` | `action` ขึ้นต้นด้วย `admin` แต่ไม่รู้จัก หรือส่ง `action` ที่ไม่รู้จักปนมากับเส้นทางบันทึกเวลา | — |
| `REQUEST_NOT_FOUND` | ไม่พบคำขอลงทะเบียนสำหรับ `lineUserId` ใน `adminRejectAccessRequest` (อาจถูกอนุมัติ/ปฏิเสธไปแล้ว) | — |
| `ADMIN_EXISTS` | `lineUserId` ที่จะเพิ่มเป็นผู้ดูแลมีอยู่แล้ว | — |
| `ADMIN_NOT_FOUND` | ไม่พบผู้ดูแลในแท็บ `Admins` สำหรับลบ | — |
| `ADMIN_FROM_PROPERTY` | ผู้ดูแลรายนั้นมาจาก `ADMIN_LINE_USER_IDS` จึงลบจากหน้าเว็บไม่ได้ | — |
| `CANNOT_REMOVE_SELF` | พยายามลบสิทธิ์ผู้ดูแลของบัญชีตัวเอง | — |
| `INVALID_ADMIN_DATA` | ข้อมูลเพิ่ม/ลบผู้ดูแลหรือคำขอลงทะเบียนไม่ผ่านกฎ (ขาด `lineUserId` หรือรูปแบบผิด) | — |
| `INVALID_DATE` | `date` ใน `adminDashboard` ไม่ใช่ `YYYY-MM-DD` หรือวันที่ไม่มีจริง | — |
| `INVALID_EMPLOYEE_DATA` | ข้อมูลพนักงานไม่ผ่านกฎ (ฟิลด์ขาด/ผิดรูปแบบ/สถานะไม่ถูกต้อง) หรือ `mode` ผิด | — |
| `BRANCH_NOT_FOUND` | ไม่พบ `defaultBranch` ในแท็บ `Branches` | — |
| `EMPLOYEE_EXISTS` | `create` แต่มี `LINE_UserId` นี้อยู่แล้ว | — |
| `EMP_ID_DUPLICATE` | `EmpID` ซ้ำกับพนักงานคนอื่น (ไม่สนตัวพิมพ์) | — |
| `EMPLOYEE_NOT_FOUND` | ไม่พบพนักงานสำหรับ `update`/`delete` (อาจถูกลบไปแล้ว) | — |
| `LOCK_TIMEOUT` | รอล็อกไม่สำเร็จภายใน 15 วินาที | — |
| `NOTIFY_NOT_CONFIGURED` | เรียก `adminTestNotification` ขณะตั้งค่าแจ้งเตือนไม่ครบ | `missing` |
| `NOTIFY_FAILED` | ส่งข้อความทดสอบไม่สำเร็จทุกปลายทาง | `results`, `sentCount`, `failedCount` |
| `CONFIG_ERROR` | ปัญหาแท็บ/สเปรดชีต (เช่น แท็บ `Employees`/`Logs`/`Branches` หาย) | — |
| `INTERNAL_ERROR` | ข้อผิดพลาดภายในที่ไม่คาดคิด (ไม่ส่งรายละเอียดภายในออกไป) | — |

---

## 16. การแจ้งเตือนเจ้านายผ่าน LINE

### 16.1 ลำดับการทำงาน

1. เมื่อ `doPost` บันทึกเวลา (รูปขึ้น Drive + แถวใหม่ใน `Logs`) สำเร็จ
2. **ปล่อย `LockService` ก่อน** เพื่อลดเวลารอคิวของผู้ใช้คนอื่น
3. เรียก `sendBossNotifications_` ใน `try/catch` — หากเกิดข้อผิดพลาดใด ๆ จะบันทึกใน Execution log (`console.error`) เท่านั้น **ไม่กระทบผลการบันทึกที่ตอบกลับผู้ใช้**
4. ส่งเมื่อครบเงื่อนไข: ตั้ง `LINE_CHANNEL_ACCESS_TOKEN` แล้ว + มี `BOSS_NOTIFY_IDS` อย่างน้อย 1 รายการ + `type` ของรายการนั้นอยู่ใน `NOTIFY_TYPES` (ค่าเริ่มต้น `CheckIn`)
5. ส่งทีละปลายทางด้วย `POST https://api.line.me/v2/bot/message/push` (`Authorization: Bearer <token>`, body `{ to, messages: [{ type: "text", text }] }`)

### 16.2 ข้อความแจ้งเตือน

```text
🔔 แจ้งเตือนพนักงานเข้างาน
👤 สมชาย ใจดี (EMP001)
🏢 สาขา: สำนักงานใหญ่
🕒 เวลา: 27/12/2569 08:00:05 น.
📍 ระยะห่างจากสาขา: 6.4 เมตร
🔗 รูปถ่าย: https://drive.google.com/file/d/.../view
```

- ระบบส่งแจ้งเตือนเฉพาะรายการ `CheckIn` (เข้างาน) เท่านั้น ไม่มีการแจ้งเตือนออกงาน
- เวลาเป็นเวลาไทย ปี พ.ศ. จากเวลา Server (`new Date()` หลังได้ล็อก) ตัวเดียวกับที่บันทึกลง `Logs`

### 16.3 ความล้มเหลวและการปกปิดข้อมูล

- หากมีหลายปลายทาง ระบบส่งต่อให้ครบทุกปลายทางแม้บางรายการจะล้มเหลว; ถ้า `failedCount > 0` จะบันทึก log (`Boss notification partially failed`) แต่การบันทึกเวลายังตอบ `ok: true` ตามปกติ
- Error ที่พบบ่อย: HTTP 401 (token ผิด/ถูกเพิกถอน), HTTP 400 `The user has not added this bot as a friend.` (ยังไม่เพิ่มเพื่อน OA หรือผู้ใช้ออกจากกลุ่ม), `Invalid reply token`/`userId not found` (คนละ Provider)
- **ไม่แสดง/ไม่ส่งค่าลับกลับ Client:** `adminDashboard` ส่งเฉพาะสถานะ (`configured`, `hasAccessToken`, `recipientCount`, `types`, `missing`), `adminTestNotification` ส่ง `target` แบบปิดบางส่วน, Execution log ของระบบไม่พิมพ์ token หรือ userId เต็ม (ใช้ `maskLineId_`)
- ข้อจำกัด: เป็นการส่งแบบ **push** (คิดโควตาข้อความตามแพ็กเกจ OA) และเป็นแบบ best-effort — หากต้องการรับประกันการส่ง ควรมีระบบคิว/retry แยกต่างหาก

---

## 17. ทดสอบหลังบ้านและแก้ปัญหาเฉพาะหลังบ้าน

### 17.1 ลำดับการทดสอบที่แนะนำ

1. รัน `setupSpreadsheet()` → `authorizeApp()` → ตั้ง Script Properties ทั้ง 5 ตัว → รัน `checkAdminConfig()` ตรวจ log
2. รัน `sendTestBossNotification()` → ตรวจว่าบัญชีเจ้านายได้รับข้อความ; ถ้าไม่ได้รับดูข้อความ error ใน Execution log
3. Deploy Web app (New version) → คัดลอก URL `/exec` ไปใส่ `GAS_API_URL` ทั้ง `index.html` และ `admin.html`
4. ตั้งค่า LIFF app ที่ 2 สำหรับ `admin.html` → ใส่ `ADMIN_LIFF_ID` → อัปโหลดขึ้น GitHub Pages
5. เปิด `https://liff.line.me/<ADMIN_LIFF_ID>` ด้วยบัญชีผู้ดูแล:
   - ครั้งแรกที่ยังไม่มีผู้ดูแลระบบเลย → เห็นหน้าจอ "ต้องตั้งค่า Script Properties ก่อนใช้งาน" พร้อม `userId` → คัดลอกไปใส่ `ADMIN_LINE_USER_IDS` (ผู้ดูแลคนแรก) → กด "ลองใหม่อีกครั้ง" (หลังจากนั้นเพิ่ม/ลบผู้ดูแลคนอื่นได้ในแท็บ **ผู้ดูแล**)
   - เข้าสู่หน้าแอป → เห็นการ์ดสถิติ, กราฟ 7 วัน, รายชื่อพนักงาน
6. แท็บ **พนักงาน** → เพิ่มพนักงานทดสอบ → ตรวจว่าแถวใหม่ปรากฏในแท็บ `Employees` และรายชื่อในหน้าเว็บ; ลองกรอก `EmpID` ซ้ำ/`LINE User ID` ซ้ำ → ต้องขึ้นข้อความเตือนภาษาไทยในหน้าต่าง
7. แก้ไขพนักงาน (เปลี่ยนชื่อ/สาขา/สถานะเป็น Inactive) → ตรวจว่าแถวเดิมถูกอัปเดต; เปิดหน้า `index.html` ด้วยบัญชีนั้นต้องถูกระงับ
8. ลบพนักงานทดสอบ → แถวหายจาก `Employees` แต่แถวใน `Logs` (ถ้ามี) ยังอยู่
9. บันทึกเวลาเข้างานจากหน้า `index.html` → ตรวจว่าแดชบอร์ดแสดงสถิติ/รายการใหม่หลังรีเฟรช และเจ้านายได้รับข้อความ LINE
10. เปิด `admin.html` ด้วยบัญชี LINE ที่ไม่ใช่ผู้ดูแล → ต้องเห็นหน้า "บัญชี LINE นี้ยังไม่ใช่ผู้ดูแลระบบ" พร้อม `userId` และปุ่มคัดลอก
11. ทดสอบดูข้อมูลวันย้อนหลังด้วยปุ่มลูกศร/ช่องวันที่/คลิกกราฟ → ข้อมูลเปลี่ยนตามวันที่ และปุ่ม "วันนี้" กลับมาวันปัจจุบัน

### 17.2 แก้ปัญหาเฉพาะหลังบ้าน

| อาการ | สาเหตุที่พบบ่อย | วิธีแก้ไข |
|---|---|---|
| หน้า `admin.html` แจ้ง "ยังไม่ได้ตั้งค่า ADMIN_LIFF_ID" / "ยังไม่ได้ตั้งค่า GAS_API_URL" | ยังไม่ได้แก้ placeholder ใน `admin.html` หรือไฟล์บน Pages ยังเป็นเวอร์ชันเก่า | แก้ค่าจริงใน `admin.html` แล้ว commit/อัปโหลดใหม่ รอ Pages build แล้วเปิด LIFF ใหม่ |
| เปิดแล้วค้างที่ "กำลังเชื่อมต่อ LINE..." หรือวนกลับหน้า login | `ADMIN_LIFF_ID` ไม่ตรง, Endpoint URL ไม่ใช่ `.../admin.html`, channel ยังเป็น Developing และบัญชีไม่ใช่ Tester | ตรวจ LIFF ID และ Endpoint URL ให้ตรงกับ `admin.html`; เพิ่มบัญชีเป็น Tester หรือ Publish channel |
| ขึ้น "ไม่พบข้อมูลยืนยันตัวตน (ID token)" | LIFF app ของ `admin.html` ไม่ได้เปิด Scope `openid` | แก้ Scopes ของ LIFF app ให้ติ๊ก `openid` (และ `profile`) แล้วบันทึก เปิดหน้าใหม่ |
| หน้าแจ้ง "ต้องตั้งค่า Script Properties ก่อนใช้งาน" (`ADMIN_NOT_CONFIGURED`) | ยังไม่ตั้ง `LINE_LOGIN_CHANNEL_ID` หรือยังไม่มีผู้ดูแลระบบคนแรกเลย | ตั้งค่าตามหัวข้อ 14.1 แล้วกด "ลองใหม่อีกครั้ง"; ถ้าแก้โค้ดให้ Deploy New version ด้วย |
| หน้าแจ้ง "บัญชี LINE นี้ยังไม่ใช่ผู้ดูแลระบบ" (`FORBIDDEN`) | `userId` ที่ LINE ยืนยันยังไม่อยู่ในรายชื่อผู้ดูแล | คัดลอก `userId` จากกล่องในหน้าจอไปให้ผู้ดูแลระบบเพิ่มในแท็บ **ผู้ดูแล** (หรือเพิ่มใน `ADMIN_LINE_USER_IDS` คั่นด้วยจุลภาค) แล้วกด "ลองใหม่อีกครั้ง" |
| ขึ้น "การยืนยันตัวตนผู้ดูแลกับ LINE ไม่สำเร็จ" (`ADMIN_AUTH_FAILED`) | `LINE_LOGIN_CHANNEL_ID` ไม่ใช่ Channel ID ของ LINE Login channel ที่สร้าง LIFF, token หมดอายุ/หมดสภาพ, หรือ Apps Script เรียก LINE ไม่ได้ | ตรวจ `LINE_LOGIN_CHANNEL_ID` ให้ตรงกับ Basic settings ของ LINE Login channel (ไม่ใช่ LIFF ID หรือ Messaging API Channel ID); ตั้ง Time zone/ตรวจอินเทอร์เน็ต; กด "โหลดหน้าใหม่" |
| เพิ่มพนักงานแล้วขึ้น `EMPLOYEE_EXISTS` | `LINE User ID` มีอยู่ในแท็บ `Employees` แล้ว (แม้จะอยู่แถวล่าง) | ใช้ปุ่ม "แก้ไข" กับการ์ดพนักงานคนนั้นแทนการเพิ่มใหม่ |
| ขึ้น `EMP_ID_DUPLICATE` | `EmpID` ซ้ำกับพนักงานคนอื่น (ไม่สนตัวพิมพ์เล็ก/ใหญ่) | เปลี่ยน `EmpID` ให้ไม่ซ้ำ |
| ขึ้น `EMPLOYEE_NOT_FOUND` ตอนแก้ไข/ลบ | พนักงานถูกลบไปแล้วจากหน้าจออื่น หรือแก้ชีตโดยตรง | รีเฟรชข้อมูล (ปุ่มรีเฟรช) แล้วลองใหม่ |
| แดชบอร์ดไม่แสดงพนักงาน/บันทึกของวันนี้ | วันที่เลือกไม่ใช่วันนี้ตามเวลาไทย, ยังไม่มีข้อมูลในแท็บ, หรือชื่อแท็บ/หัวคอลัมน์ไม่ตรง | กดปุ่ม "วันนี้"; ตรวจแท็บ `Employees`/`Logs`; รัน `authorizeApp()` ดูปัญหา |
| แท็บแจ้งเตือนขึ้น "ยังตั้งค่าการแจ้งเตือนไม่ครบ" | ขาด `LINE_CHANNEL_ACCESS_TOKEN` หรือ `BOSS_NOTIFY_IDS` | เพิ่ม Script Properties แล้วกดรีเฟรชข้อมูลบนหน้าเว็บ |
| ปุ่ม "ส่งข้อความทดสอบ" ได้ `NOTIFY_FAILED` หรือผู้รับไม่ได้รับ | token ผิด/ถูกเพิกถอน, ยังไม่เพิ่มเพื่อน OA, `userId`/`groupId` คนละ Provider กับ Messaging API channel, หรือ OA ถูกเชิญออกจากกลุ่ม | ตรวจ token (ออกใหม่ได้ใน Messaging API tab), ให้ผู้รับเพิ่มเพื่อน OA, ตรวจว่า LINE Login + Messaging API อยู่ใต้ Provider เดียวกัน, ตรวจ `BOSS_NOTIFY_IDS` |
| บันทึกเวลาเข้างานสำเร็จแต่เจ้านายไม่ได้รับข้อความ | ยังไม่ได้ตั้งค่า `LINE_CHANNEL_ACCESS_TOKEN` / `BOSS_NOTIFY_IDS` หรือการ push ล้มเหลว | รัน `checkAdminConfig()` / `sendTestBossNotification()`; ตรวจ token, ผู้รับต้องเพิ่มเพื่อน OA และอยู่ใต้ Provider เดียวกัน; ดู Execution log (`Boss notification ...`) |
| ข้อความแจ้งเตือนใน LINE ขึ้น error ว่า user not found / has not added bot | ผู้รับยังไม่ได้เพิ่มเพื่อน OA หรือ `userId` ไม่ได้มาจาก Provider เดียวกัน | ให้ผู้รับเพิ่มเพื่อน OA ของ Messaging API channel นั้น และใช้ `userId`/`groupId` จาก Provider เดียวกัน |
| แก้ไขพนักงานในหน้าเว็บแล้วข้อมูลไม่เปลี่ยน | ไม่ได้กดบันทึกในหน้าต่าง หรือเซิร์ฟเวอร์ตอบ error (ข้อความจะแสดงในหน้าต่าง) | ดูข้อความ error ในหน้าต่างแล้วแก้ตามนั้น; ถ้าแก้ชีตจากที่อื่นให้กดรีเฟรชข้อมูลก่อน |
| ข้อมูลบนแดชบอร์ดไม่สดเป็นเวลา 60 วินาที | เป็นรอบรีเฟรชอัตโนมัติ (ทำงานเฉพาะเมื่อดูวันนี้และแท็บเบราว์เซอร์แสดงอยู่) | กดปุ่มรีเฟรชบนหัวหน้าเพื่ออัปเดตทันที |
| รูปถ่ายในแท็บบันทึกเวลาเปิดไม่ได้ | ไฟล์ใน Drive ถูกย้าย/ลบ หรือสิทธิ์การแชร์ถูกเปลี่ยน | ตรวจไฟล์ตาม `PhotoURL` ในแท็บ `Logs` และสิทธิ์ `ANYONE_WITH_LINK` ของโฟลเดอร์ |

---

## 18. Rich Menu (เมนูลัดในแชต LINE OA)

โปรเจกต์มีรูป Rich Menu ขนาด **2500 × 843 px** และฟังก์ชันสร้างเมนูอัตโนมัติอยู่ใน `gas/Code.gs` (โฟลเดอร์ [richmenu/](richmenu/README.md))

### 18.1 รูปแบบเมนู

| เมนู | ภาพ | ปุ่มและปลายทาง | ผู้ที่เห็น |
|---|---|---|---|
| **เมนูพนักงาน** (ค่าเริ่มต้น) | `richmenu/rich-menu-employee.png` | ปุ่มเต็มภาพ "ตอกบัตรเข้างาน" → `https://liff.line.me/2013451187-vxgnCEvi` | ผู้ใช้ทุกคนของ OA |
| **เมนูผู้ดูแล** | `richmenu/rich-menu-admin.png` | ครึ่งซ้าย "หลังบ้านผู้ดูแล" → `https://liff.line.me/2013451187-OIx3YH9K`; ครึ่งขวา "ตอกบัตรเข้างาน" → `https://liff.line.me/2013451187-vxgnCEvi` | ผู้ดูแลทุกคน (`ADMIN_LINE_USER_IDS` + แท็บ `Admins` ขณะรัน `setupRichMenu`) |

- เมนูเป็นของ OA ใน Messaging API channel ที่ออก `LINE_CHANNEL_ACCESS_TOKEN` — พนักงานต้อง **เพิ่มเพื่อน OA** จึงจะเห็นเมนู (ลิงก์ `liff.line.me` ใช้เปิดได้แม้ไม่ได้เพิ่มเพื่อน)
- ปุ่ม "หลังบ้านผู้ดูแล" แสดงเฉพาะผู้ดูแล (กำหนดผ่าน per-user rich menu) — พนักงานทั่วไปไม่เห็นปุ่มนี้; หากเพิ่ม/ลบผู้ดูแลในแท็บ **ผู้ดูแล** ให้รัน `setupRichMenu()` ใหม่เพื่ออัปเดตเมนูของผู้ดูแล (ผู้ดูแลใหม่ยังเปิดหน้าหลังบ้านผ่านลิงก์ `ADMIN_LIFF_ID` ได้ทันทีอยู่แล้ว)
- ภาพ preview แสดงขอบเขตปุ่ม: `richmenu/employee-areas-preview.png`, `richmenu/admin-areas-preview.png`

### 18.2 วิธีสร้าง/อัปเดตเมนู

1. ตรวจว่ารูปอยู่บน GitHub Pages แล้ว: `https://<username>.github.io/attendance-liff/richmenu/rich-menu-employee.png` และ `rich-menu-admin.png`
2. Apps Script Editor → เลือกฟังก์ชัน **`setupRichMenu`** → **Run**
   - สร้าง Rich Menu 2 ชุด → อัปโหลดรูป → ตั้งเมนูพนักงานเป็นค่าเริ่มต้นของทุกคน → กำหนดเมนูผู้ดูแลให้ผู้ดูแลทุกคน (`ADMIN_LINE_USER_IDS` + แท็บ `Admins`) → ลบเมนูชื่อซ้ำเวอร์ชันเก่า
   - Execution log แสดง `richMenuId` ของทั้งสองเมนู
3. เปิดแชต OA ใน LINE → ตรวจแถบเมนูด้านล่าง (แปรผันตามรายชื่อผู้ดูแล) → กดทดสอบทั้งสองปุ่ม

| ฟังก์ชัน | หน้าที่ |
|---|---|
| `setupRichMenu()` | สร้าง/อัปเดต Rich Menu ทั้งสองชุดและกำหนดให้ผู้ใช้ |
| `checkRichMenu()` | แสดงรายการ Rich Menu ทั้งหมด + เมนูหลักปัจจุบันใน Execution log |
| `removeRichMenu()` | ลบ Rich Menu ที่ระบบสร้างทั้งสองชื่อ และยกเลิกเมนูหลัก |

> ต้องตั้งค่า `LINE_CHANNEL_ACCESS_TOKEN` (และ `ADMIN_LINE_USER_IDS`) ก่อนรัน `setupRichMenu` — ฟังก์ชันนี้ใช้ token เดียวกับแจ้งเตือน
> การอัปเดตโค้ด `setupRichMenu` ใน Apps Script ไม่กระทบ URL `/exec` ของ Web app (ไม่ต้อง Deploy ใหม่ให้หน้าเว็บ เพราะเป็นฟังก์ชันสำหรับรันใน Editor เท่านั้น)
