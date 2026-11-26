import { existsSync, readFileSync } from 'node:fs';
import { defineConfig } from 'vite';
import { adminApi } from './scripts/admin-server.mjs';
import { playSeconds } from './src/quiz.js';

// Link đầy đủ của trang (kết thúc bằng /), dùng cho ảnh xem trước khi chia sẻ link.
// Đặt trong file .env:  SITE_URL=https://ten-ban.github.io/ban-thuoc-phe-nao/
function siteUrl(env) {
  const url = (env.SITE_URL || '').trim();
  return url && !url.endsWith('/') ? `${url}/` : url;
}

export default defineConfig(({ command }) => {
  const env = { ...process.env, ...loadEnvFile() };
  const url = siteUrl(env);
  if (command === 'build' && !url) {
    console.warn('\n⚠ Chưa đặt SITE_URL trong .env: link dán vào Zalo/Messenger sẽ không có ảnh xem trước.\n');
  }
  return {
    // base './' để build chạy được ở cả Cloudflare Pages, Netlify lẫn GitHub Pages (thư mục con).
    base: './',
    build: {
      // three.js (~190 KB gzip) được tải lười sau màn đầu, nên chấp nhận chunk lớn.
      chunkSizeWarningLimit: 800,
    },
    plugins: [
      adminApi(), // chỉ chạy với npm run dev
      {
        name: 'site-meta',
        transformIndexHtml: (html) => html.replaceAll('__SITE_URL__', url).replaceAll('__QUIZ_DESC__', quizDescription()),
      },
    ],
  };
});

// Mô tả hiện khi dán link: lấy số câu và tên các phe từ file nội dung tháng.
function quizDescription() {
  try {
    const c = JSON.parse(readFileSync('public/content/current.json', 'utf8'));
    const names = c.phe.map((p) => p.name);
    const who = names.length > 1 ? `${names.slice(0, -1).join(', ')} hay ${names.at(-1)}` : names[0];
    return `${c.questions.length} câu, khoảng ${playSeconds(c)} giây. ${who}? Làm xong gửi thẻ cho hội bạn!`.replace(/"/g, '&quot;');
  } catch {
    return 'Trả lời vài câu, biết ngay bạn thuộc phe nào. Gửi thẻ kết quả cho hội bạn!';
  }
}

// Đọc SITE_URL từ file .env (không cần tiền tố VITE_ vì chỉ dùng lúc build).
function loadEnvFile() {
  if (!existsSync('.env')) return {};
  const out = {};
  for (const line of readFileSync('.env', 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z_]+)\s*=\s*(.*?)\s*$/);
    if (m) out[m[1]] = m[2].replace(/^["']|["']$/g, '');
  }
  return out;
}
