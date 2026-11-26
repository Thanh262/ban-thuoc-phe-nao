// API cho trang admin (admin.html). Chỉ chạy cùng `npm run dev`, không có trong bản build.
// Chỉ nhận yêu cầu từ chính máy này: người khác trong cùng wifi không sửa được nội dung.
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { validateContent } from '../src/quiz.js';

const CONTENT = 'public/content/current.json';
const MODELS = 'public/models';
const MAX_MODEL_BYTES = 500 * 1024;
const LOCAL_HOST = /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/;

/** Ghi JSON dễ đọc, gom "points" về một dòng như các file cũ. */
export function formatContent(content) {
  const json = JSON.stringify(content, null, 2).replace(
    /"points": \{\s+([^}]*?)\s+\}/g,
    (_, inner) => `"points": { ${inner.replace(/\s*\n\s*/g, ' ')} }`,
  );
  return `${json}\n`;
}

function isLocalRequest(req) {
  const ip = req.socket.remoteAddress ?? '';
  const loopback = ip === '127.0.0.1' || ip === '::1' || ip === '::ffff:127.0.0.1';
  const host = req.headers.host ?? '';
  const origin = req.headers.origin;
  const originOk = !origin || LOCAL_HOST.test(origin.replace(/^https?:\/\//, ''));
  return loopback && LOCAL_HOST.test(host) && originOk;
}

function readBody(req, limit) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', (c) => {
      size += c.length;
      if (size > limit) {
        reject(Object.assign(new Error(`File quá lớn (giới hạn ${Math.round(limit / 1024)} KB)`), { status: 413 }));
        req.destroy();
      } else chunks.push(c);
    });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

function send(res, status, data) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(data));
}

function listModels() {
  if (!existsSync(MODELS)) return [];
  return readdirSync(MODELS)
    .filter((f) => f.toLowerCase().endsWith('.glb'))
    .map((f) => ({ path: `models/${f}`, kb: Math.round(statSync(`${MODELS}/${f}`).size / 1024) }));
}

function runStep(cmd, log, env) {
  return new Promise((resolve) => {
    log.push(`$ ${cmd}`);
    const child = spawn(cmd, { shell: true, env: { ...process.env, ...env } });
    const collect = (d) => log.push(...String(d).replace(/\x1b\[[0-9;]*m/g, '').split(/\r?\n/).filter(Boolean));
    child.stdout.on('data', collect);
    child.stderr.on('data', collect);
    child.on('close', (code) => resolve(code));
  });
}

let deploying = false;

async function deploy(port) {
  const log = [];
  const paths = 'public/content public/models public/og.png';
  const steps = [
    ['npm run check --silent'],
    ['npm run og --silent', { PORT: String(port) }],
    [`git add ${paths}`],
  ];
  for (const [cmd, env] of steps) {
    if ((await runStep(cmd, log, env)) !== 0) return { ok: false, log };
  }
  // Chỉ commit nội dung + mô hình + ảnh xem trước, không đụng tới code đang sửa dở.
  const changed = (await runStep(`git diff --cached --quiet -- ${paths}`, log)) !== 0;
  if (changed) {
    const msg = `Cập nhật nội dung từ trang admin (${new Date().toLocaleString('vi-VN')})`;
    if ((await runStep(`git commit -q -m "${msg}" -- ${paths}`, log)) !== 0) return { ok: false, log };
    if ((await runStep('git push -q', log)) !== 0) return { ok: false, log };
  } else {
    log.push('(Nội dung không đổi so với lần commit trước)');
  }
  const ok = (await runStep('npm run deploy --silent', log)) === 0;
  return { ok, log };
}

export function adminApi() {
  return {
    name: 'admin-api',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use('/__admin', async (req, res) => {
        if (!isLocalRequest(req)) return send(res, 403, { error: 'Trang admin chỉ dùng được trên chính máy chạy npm run dev' });
        const url = new URL(req.url, 'http://localhost');
        try {
          if (url.pathname === '/content' && req.method === 'GET') {
            return send(res, 200, JSON.parse(readFileSync(CONTENT, 'utf8')));
          }
          if (url.pathname === '/content' && req.method === 'PUT') {
            const content = JSON.parse((await readBody(req, 1024 * 1024)).toString('utf8'));
            const errors = validateContent(content);
            if (errors.length) return send(res, 400, { error: 'Nội dung còn lỗi', errors });
            writeFileSync(CONTENT, formatContent(content));
            return send(res, 200, { ok: true });
          }
          if (url.pathname === '/models' && req.method === 'GET') {
            return send(res, 200, listModels());
          }
          if (url.pathname === '/models' && req.method === 'POST') {
            const name = (url.searchParams.get('name') ?? '').toLowerCase();
            if (!/^[a-z0-9][a-z0-9-]{0,40}\.glb$/.test(name)) {
              return send(res, 400, { error: 'Tên file chỉ gồm chữ thường không dấu, số, gạch ngang, đuôi .glb' });
            }
            const data = await readBody(req, MAX_MODEL_BYTES);
            if (data.subarray(0, 4).toString('latin1') !== 'glTF') return send(res, 400, { error: 'Không phải file GLB hợp lệ' });
            mkdirSync(MODELS, { recursive: true });
            writeFileSync(`${MODELS}/${name}`, data);
            return send(res, 200, { path: `models/${name}`, kb: Math.round(data.length / 1024) });
          }
          if (url.pathname === '/deploy' && req.method === 'POST') {
            if (deploying) return send(res, 409, { error: 'Đang đưa lên mạng, chờ chút nhé' });
            deploying = true;
            try {
              const port = server.httpServer?.address()?.port ?? 5173;
              const result = await deploy(port);
              return send(res, result.ok ? 200 : 500, result);
            } finally {
              deploying = false;
            }
          }
          return send(res, 404, { error: 'Không có' });
        } catch (err) {
          return send(res, err.status ?? 500, { error: err.message });
        }
      });
    },
  };
}
