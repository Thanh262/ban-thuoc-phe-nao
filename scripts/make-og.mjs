// Chạy: npm run og   (cần `npm run dev` đang chạy ở cổng 5173)
// Mở og.html bằng Chrome/Edge chạy ẩn rồi chụp lại thành public/og.png (1200×630),
// là ảnh hiện ra khi dán link vào Zalo, Messenger, Facebook.
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const candidates = [
  process.env.CHROME_PATH,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
].filter(Boolean);
const browser = candidates.find((p) => existsSync(p));
if (!browser) {
  console.error('Không tìm thấy Chrome/Edge. Đặt biến CHROME_PATH trỏ tới file chạy của trình duyệt.');
  process.exit(1);
}

const port = process.env.PORT || 5173;
const out = fileURLToPath(new URL('../public/og.png', import.meta.url));
const before = existsSync(out) ? statSync(out).mtimeMs : 0;

spawnSync(
  browser,
  [
    '--headless=new',
    '--use-angle=swiftshader',
    '--enable-unsafe-swiftshader',
    '--hide-scrollbars',
    `--user-data-dir=${mkdtempSync(join(tmpdir(), 'og-'))}`,
    '--window-size=1200,630',
    '--virtual-time-budget=15000',
    `--screenshot=${out}`,
    `http://localhost:${port}/og.html`,
  ],
  { stdio: 'ignore' },
);

if (!existsSync(out) || statSync(out).mtimeMs === before) {
  console.error(`Không chụp được. Kiểm tra \`npm run dev\` đang chạy ở cổng ${port}.`);
  process.exit(1);
}
console.log(`Đã lưu public/og.png (${Math.round(statSync(out).size / 1024)} KB)`);
