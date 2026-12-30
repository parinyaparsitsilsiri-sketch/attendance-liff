# Rich Menu (เมนูลัดในแชต LINE Official Account)

โฟลเดอร์นี้เก็บรูป Rich Menu ขนาด **2500 × 843 px** (PNG, ไม่เกิน 1 MB) สำหรับระบบตอกบัตรผ่าน LINE LIFF

| ไฟล์ | ใช้ทำอะไร |
|---|---|
| `rich-menu-employee.png` | **เมนูหลัก (ค่าเริ่มต้นสำหรับทุกคน)** — ปุ่มเดียวเต็มภาพ "ตอกบัตรเข้างาน" → เปิด LIFF พนักงาน |
| `rich-menu-admin.png` | **เมนูผู้ดูแล** — ครึ่งซ้าย "หลังบ้านผู้ดูแล" → เปิด LIFF หลังบ้าน, ครึ่งขวา "ตอกบัตรเข้างาน" → เปิด LIFF พนักงาน |
| `employee-areas-preview.png` | ภาพตัวอย่างแสดงขอบเขตปุ่มของเมนูพนักงาน (สำหรับตรวจสอบ ไม่ได้อัปโหลดขึ้น LINE) |
| `admin-areas-preview.png` | ภาพตัวอย่างแสดงขอบเขตปุ่มของเมนูผู้ดูแล (สำหรับตรวจสอบ) |

## พิกัดปุ่ม (areas)

**เมนูพนักงาน** (`rich-menu-employee.png`)

| ปุ่ม | ขอบเขต (x, y, width, height) | ปลายทาง |
|---|---|---|
| ตอกบัตรเข้างาน | `0, 0, 2500, 843` | `https://liff.line.me/2013451187-vxgnCEvi` |

**เมนูผู้ดูแล** (`rich-menu-admin.png`)

| ปุ่ม | ขอบเขต (x, y, width, height) | ปลายทาง |
|---|---|---|
| หลังบ้านผู้ดูแล | `0, 0, 1250, 843` | `https://liff.line.me/2013451187-OIx3YH9K` |
| ตอกบัตรเข้างาน | `1250, 0, 1250, 843` | `https://liff.line.me/2013451187-vxgnCEvi` |

## วิธีนำไปใช้ (อัตโนมัติ — แนะนำ)

1. ตรวจว่าอัปโหลดโฟลเดอร์ `richmenu/` ขึ้น GitHub Pages แล้ว (รูปต้องเปิดได้ที่
   `https://parinyaparsitsilsiri-sketch.github.io/attendance-liff/richmenu/rich-menu-employee.png`)
2. ตรวจว่า Script Properties มี `LINE_CHANNEL_ACCESS_TOKEN` (ของ Messaging API channel) และ `ADMIN_LINE_USER_IDS` (ผู้ดูแลคนแรก) แล้ว — ผู้ดูแลที่เพิ่มผ่านแท็บ **ผู้ดูแล** (แท็บ `Admins`) จะถูกนำไปกำหนดเมนูผู้ดูแลด้วยเมื่อรัน `setupRichMenu`
3. เปิด Apps Script Editor → เลือกฟังก์ชัน **`setupRichMenu`** → กด **Run**
   - สร้าง Rich Menu 2 ชุด, อัปโหลดรูป, ตั้งเมนูพนักงานเป็นเมนูหลักของทุกคน และกำหนดเมนูผู้ดูแลให้ผู้ดูแลทุกคน (`ADMIN_LINE_USER_IDS` + แท็บ `Admins`)
   - ลบ Rich Menu เวอร์ชันเก่าที่ชื่อ `attendance-employee-menu` / `attendance-admin-menu` ให้อัตโนมัติ
4. เปิดแชต OA ใน LINE → ดูแถบเมนูด้านล่างสุด (เช่น "เมนูตอกบัตร") → กดทดสอบทั้งสองปุ่ม

ฟังก์ชันช่วยอื่น ๆ ใน `gas/Code.gs`:

| ฟังก์ชัน | หน้าที่ |
|---|---|
| `setupRichMenu()` | สร้าง/อัปเดต Rich Menu ทั้งสองชุดและกำหนดให้ผู้ใช้ |
| `checkRichMenu()` | แสดงรายการ Rich Menu ทั้งหมดที่มีใน OA และเมนูหลักปัจจุบัน (ใน Execution log) |
| `removeRichMenu()` | ลบ Rich Menu ที่ระบบสร้าง (ทั้งสองชื่อ) และยกเลิกเมนูหลัก |

> **หมายเหตุ:** Rich Menu เป็นของ OA (Messaging API channel) ที่ออก `LINE_CHANNEL_ACCESS_TOKEN` — พนักงานจะเห็นเมนูนี้ได้ต้องเพิ่มเพื่อน OA นั้นก่อน (สแกน QR ในหน้า Messaging API) ส่วนลิงก์ `https://liff.line.me/...` ยังใช้เปิดได้แม้ไม่ได้เพิ่มเพื่อน OA

## วิธีนำไปใช้แบบ manual (ผ่าน LINE Official Account Manager)

ถ้าไม่ต้องการรันฟังก์ชันใน Apps Script:

1. เปิด [LINE Official Account Manager](https://manager.line.biz) → เลือก OA → **Rich menus (ริชเมนู) → Create a rich menu**
2. อัปโหลดรูป `rich-menu-employee.png` (ตั้งเป็น default) — กำหนดพื้นที่ 1 ปุ่มเต็มภาพ ชี้ไปที่ `https://liff.line.me/2013451187-vxgnCEvi`
3. สร้างอีกอันด้วยรูป `rich-menu-admin.png` — แบ่ง 2 พื้นที่ซ้าย/ขวาตามพิกัดในตารางด้านบน แล้วกำหนดเป็นเมนูเฉพาะผู้ใช้ (ผู้ดูแล)
4. ตั้งชื่อเมนูและข้อความแถบเมนู (chat bar text) ได้ตามต้องการ

## การแก้ไขรูป

ไฟล์ต้นฉบับสำหรับสร้างรูปอยู่ในโฟลเดอร์ `richmenu/src/`:

- `employee.html`, `admin.html` — หน้า HTML/CSS ของภาพทั้งสอง (ฟอนต์ Sarabun อยู่ในโฟลเดอร์เดียวกัน)
- `render.js` — สคริปต์เปิด Chrome headless (ผ่าน `playwright-core`) เพื่อ capture ขนาด 2500 × 843 px และสร้างภาพ preview ขอบเขตปุ่ม

วิธีใช้: แก้ HTML → ติดตั้ง `npm i playwright-core` (ถ้ายังไม่มี) → ตั้ง Chrome path ถ้าจำเป็น → รัน `node render.js` ในโฟลเดอร์ `src/` จะได้ไฟล์ PNG ใหม่ใน `richmenu/`

หากเปลี่ยนขนาด/พิกัดปุ่มหรือ URL ให้แก้ที่ `gas/Code.gs` ส่วน `RICHMENU_MENUS` ให้ตรงกับรูปใหม่ แล้วรัน `setupRichMenu()` อีกครั้ง
