/**
 * สร้างรูป Rich Menu (2500 × 843 px) จากไฟล์ HTML/CSS ในโฟลเดอร์นี้
 * ต้องมี: Chrome/Chromium + playwright-core
 *   npm i playwright-core
 * รัน: node render.js
 * (ตั้ง CHROME_PATH ได้ถ้า Chrome ไม่ได้อยู่ที่ตำแหน่งเริ่มต้น)
 */
const path = require('path');
const fs = require('fs');
const { chromium } = require('playwright-core');

const OUT_DIR = path.join(__dirname, '..');
const CHROME_PATH = process.env.CHROME_PATH || 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';

const jobs = [
  { html: 'employee.html', out: 'rich-menu-employee.png', overlay: null },
  { html: 'admin.html', out: 'rich-menu-admin.png', overlay: null },
  {
    html: 'admin.html', out: 'admin-areas-preview.png',
    overlay: [
      { x: 0, y: 0, w: 1250, h: 843, label: 'ADMIN 0,0 1250x843' },
      { x: 1250, y: 0, w: 1250, h: 843, label: 'CHECK-IN 1250,0 1250x843' }
    ]
  },
  {
    html: 'employee.html', out: 'employee-areas-preview.png',
    overlay: [{ x: 0, y: 0, w: 2500, h: 843, label: 'CHECK-IN 0,0 2500x843' }]
  }
];

(async () => {
  const launchOptions = { headless: true };
  if (CHROME_PATH && fs.existsSync(CHROME_PATH)) launchOptions.executablePath = CHROME_PATH;
  const browser = await chromium.launch(launchOptions);
  const page = await browser.newPage({ viewport: { width: 2500, height: 843 }, deviceScaleFactor: 1 });
  for (const job of jobs) {
    await page.goto('file:///' + path.join(__dirname, job.html).replace(/\\/g, '/'));
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(300);
    if (job.overlay) {
      await page.evaluate((areas) => {
        const wrap = document.createElement('div');
        wrap.style.cssText = 'position:absolute;inset:0;z-index:99;pointer-events:none;';
        areas.forEach(a => {
          const d = document.createElement('div');
          d.style.cssText = `position:absolute;left:${a.x}px;top:${a.y}px;width:${a.w}px;height:${a.h}px;border:6px dashed rgba(220,0,0,.85);box-sizing:border-box;`;
          const s = document.createElement('div');
          s.textContent = a.label;
          s.style.cssText = 'position:absolute;left:14px;top:12px;background:rgba(220,0,0,.88);color:#fff;font:700 34px Sarabun,sans-serif;padding:6px 16px;border-radius:10px;';
          d.appendChild(s); wrap.appendChild(d);
        });
        document.body.appendChild(wrap);
      }, job.overlay);
    }
    await page.screenshot({ path: path.join(OUT_DIR, job.out), clip: { x: 0, y: 0, width: 2500, height: 843 } });
    console.log('rendered', job.out);
  }
  await browser.close();
})().catch(err => { console.error(err); process.exit(1); });
