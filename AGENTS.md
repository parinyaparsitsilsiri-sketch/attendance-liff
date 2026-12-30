# Project instructions — ระบบตอกบัตรเข้างานผ่าน LINE LIFF

## ภาพรวม
- `index.html` = หน้า LIFF พนักงาน (เช็คอินเข้างานเท่านั้น), `admin.html` = หน้า LIFF ผู้ดูแล, `gas/Code.gs` = Google Apps Script backend (ผูกกับ Google Sheets), `richmenu/` = รูป/ซอร์ส Rich Menu, `README.md` = คู่มือเต็ม, `PROJECT_NOTES.md` = บันทึกการ deploy/ลิงก์/รหัสอ้างอิงสำคัญ
- ระบบรองรับเฉพาะ `CheckIn` — **ห้ามเพิ่มตัวเลือก/รับ `CheckOut` กลับมา** (คงไว้เพียงแสดงประวัติเดิมว่า "ออกงาน (รายการเดิม)")
- ข้อมูลจริง: Google Sheets "ตอกบัตรพนักงาน" + Apps Script project "ตอกบัตรพนักงาน" + GitHub repo `parinyaparsitsilsiri-sketch/attendance-liff` (branch `main`) → GitHub Pages ดูรหัส/ลิงก์ทั้งหมดใน `PROJECT_NOTES.md`
- ห้ามเขียน token, รหัสลับ, หรือค่าจริงจาก `.clasprc.json` / Script Properties ลงในไฟล์ในโปรเจกต์

## การใช้ subagents (กำหนดไว้แล้วใน `.opencode/agents/`)
ให้สร้าง subagent ช่วยงานเมื่อเหมาะสม โดยเฉพาะงานที่แยกอิสระกันได้:
- `code-reviewer` — ใช้ตรวจโค้ดที่แก้ (อ่านอย่างเดียว) เช่น หลังแก้ `index.html`, `admin.html`, `gas/Code.gs` สำคัญ ๆ
- `verifier` — ใช้ตรวจ syntax / รันเทส mock / เช็คสถานะ GitHub Actions–Pages (ไม่แก้ไฟล์ ไม่ push/deploy)
- `researcher` — ใช้ค้นคว้าเอกสารออนไลน์ (LINE LIFF, Apps Script, GitHub Pages, OpenCode) แบบอ่านอย่างเดียว
- ใช้ `explore` / `general` ของ built-in ได้ตามความเหมาะสม; งานที่ต้องแก้ไฟล์จริงหรือ deploy ให้ทำใน session หลักเท่านั้น

## การทดสอบและ deploy
- ตรวจ syntax: คัดลอก `gas/Code.gs` เป็นไฟล์ `.js` ใน temp แล้ว `node --check`; script ใน HTML ให้ดึงเฉพาะ `<script>` inline ไป `node --check`
- ทดสอบ UI ด้วย Playwright + Chrome แบบ mock LIFF/GAS API (สคริปต์ชั่วคราวใน `%TEMP%\opencode-check`) — อย่ายิง write API จริงกับชีตจริงระหว่างทดสอบ
- Apps Script: แก้ `gas/Code.gs` → อัปเดตไฟล์ `รหัส` ใน project (`1732Gf-...`) → สร้าง Version ใหม่ → อัปเดต production deployment `AKfycbzWOAG...` (รักษา URL เดิม) — รายละเอียดใน `PROJECT_NOTES.md`
- หลังแก้แท็บ/ฟีเจอร์ใหม่ ให้รัน `setupSpreadsheet()` (หรือปล่อยให้ระบบสร้างแท็บอัตโนมัติ); ถ้าแก้ Rich Menu/รายชื่อผู้ดูแล ให้รัน `setupRichMenu()`
- GitHub Pages: push ขึ้น `main` แล้ว workflow "Deploy static site to Pages" (`.github/workflows/pages.yml`) จะ deploy ไฟล์ static; ตรวจสถานะที่แท็บ Actions และตรวจ URL จริงก่อนสรุปว่าเสร็จ
- หลัง deploy ต้องอัปเดต `PROJECT_NOTES.md` (เวอร์ชัน/commit/สถานะ) และ `README.md` หากพฤติกรรมหรือ API เปลี่ยน

## แนวทางการเขียนโค้ด
- Frontend เป็นไฟล์เดียวจบ ใช้ vanilla JS, escape ข้อความก่อนใส่ HTML (`esc()`), หลีกเลี่ยง CORS preflight โดยส่ง JSON เป็น `text/plain;charset=utf-8`
- Backend ใช้ `LockService` ในการเขียนชีต, ตรวจสิทธิ์ทุกคำขอ `admin*` ด้วย `requireAdmin_`, ใช้ `new Date()` ฝั่ง Server เท่านั้น, ข้อความ error ภาษาไทยที่ผู้ใช้เข้าใจได้
- รักษาฟิลด์ความเข้ากันได้ของ `adminDashboard` (`workingCount`, `completedCount`, `checkoutOnlyCount`, `totalCheckOutEvents`, `roster[].checkOut`, `trend[].checkOutCount`) ไว้จนกว่าจะแน่ใจว่าหน้าเว็บทุกเครื่องอัปเดตแล้ว
- ห้ามลบ/แก้ข้อมูลเดิมในชีต `Logs` หรือไฟล์รูปใน Drive โดยไม่ได้รับอนุญาต
