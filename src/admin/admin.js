// Trang admin: sửa phe (con vật), câu hỏi và điểm của từng đáp án, xem tỉ lệ ra mỗi phe ngay khi sửa.
// Lưu thẳng vào public/content/current.json qua API của `npm run dev` (scripts/admin-server.mjs).
import './admin.css';
import { balance, validateContent, MIN_ANSWERS, MAX_ANSWERS } from '../quiz.js';

const PALETTE = ['#F4A940', '#4BA3E3', '#B48EDB', '#E8775A', '#6CBF84', '#F06292', '#4DB6AC', '#FFB74D', '#7986CB', '#A1887F'];
const MAX_MODEL_KB = 500;
const root = document.getElementById('admin');

let data; // trạng thái đang sửa (có _key nội bộ để giữ liên kết khi đổi tên/xóa)
let saved = ''; // bản đã lưu gần nhất, để biết có thay đổi chưa lưu
let models = [];
let busy = false;
let seq = 0;
const newKey = () => `k${++seq}`;

const esc = (s) =>
  String(s ?? '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]);
const slug = (s) =>
  String(s ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/gi, 'd')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 30) || 'phe';
const autoLabel = (month) => {
  const [y, m] = String(month ?? '').split('-');
  return y && m ? `Tháng ${Number(m)}/${y}` : '';
};
const pheByKey = (k) => data.phe.find((p) => p._key === k);
const pheLabel = (p) => `${p.emoji || '❔'} ${p.name.trim() || '(chưa đặt tên)'}`;

// ---------------- Chuyển đổi file nội dung ↔ trạng thái sửa ----------------
function fromContent(c) {
  const phe = c.phe.map((p) => ({
    _key: newKey(),
    isNew: false,
    id: p.id,
    name: p.name ?? '',
    emoji: p.emoji ?? '',
    color: p.color ?? '#999999',
    trait: p.trait ?? '',
    roast: p.roast ?? '',
    model: p.model ?? '',
  }));
  const keyOfId = Object.fromEntries(phe.map((p) => [p.id, p._key]));
  const questions = c.questions.map((q) => ({
    _key: newKey(),
    text: q.text ?? '',
    answers: q.answers.map((a) => {
      const ranked = Object.entries(a.points ?? {}).sort((x, y) => y[1] - x[1]);
      return { _key: newKey(), text: a.text ?? '', main: keyOfId[ranked[0]?.[0]] ?? '', sec: keyOfId[ranked[1]?.[0]] ?? '' };
    }),
  }));
  return { month: c.month ?? '', monthLabel: c.monthLabel ?? '', theme: c.theme ?? '', phe, questions };
}

/** Mã phe: phe cũ giữ nguyên (huy hiệu người chơi đã lưu theo mã), phe mới lấy từ tên. */
function idsByKey() {
  const taken = new Set(data.phe.filter((p) => !p.isNew).map((p) => p.id));
  const ids = {};
  for (const p of data.phe) {
    if (!p.isNew) {
      ids[p._key] = p.id;
      continue;
    }
    const base = slug(p.name);
    let id = base;
    for (let n = 2; taken.has(id); n++) id = `${base}-${n}`;
    taken.add(id);
    ids[p._key] = id;
  }
  return ids;
}

function toContent() {
  const ids = idsByKey();
  return {
    month: data.month,
    monthLabel: data.monthLabel.trim(),
    theme: data.theme.trim(),
    phe: data.phe.map((p) => ({
      id: ids[p._key],
      ...(p.model ? { model: p.model } : {}),
      name: p.name.trim(),
      emoji: p.emoji.trim(),
      color: p.color,
      trait: p.trait.trim(),
      roast: p.roast.trim(),
    })),
    questions: data.questions.map((q) => ({
      text: q.text.trim(),
      answers: q.answers.map((a) => {
        const points = {};
        if (a.main) points[ids[a.main]] = 2;
        if (a.sec && a.sec !== a.main) points[ids[a.sec]] = 1;
        return { text: a.text.trim(), points };
      }),
    })),
  };
}

// ---------------- Giao diện ----------------
function pheOptions(selected, emptyLabel) {
  return [`<option value="">${esc(emptyLabel)}</option>`]
    .concat(data.phe.map((p) => `<option value="${p._key}" data-opt="${p._key}" ${p._key === selected ? 'selected' : ''}>${esc(pheLabel(p))}</option>`))
    .join('');
}

function modelOptions(current) {
  const known = models.some((m) => m.path === current);
  return [
    `<option value="">Không dùng 3D (hiện emoji)</option>`,
    ...models.map((m) => `<option value="${esc(m.path)}" ${m.path === current ? 'selected' : ''}>${esc(m.path.replace('models/', ''))} · ${m.kb} KB</option>`),
    ...(current && !known ? [`<option value="${esc(current)}" selected>${esc(current)} (không tìm thấy file!)</option>`] : []),
  ].join('');
}

function pickStyle(key) {
  const p = key && pheByKey(key);
  return p ? `style="--pick:${esc(p.color)}"` : '';
}

function sectionMeta() {
  return `
  <section class="panel">
    <h2>Chủ đề tháng</h2>
    <div class="grid3">
      <label>Tháng <input type="month" data-k="meta:month" value="${esc(data.month)}"></label>
      <label>Hiển thị là <input data-k="meta:monthLabel" value="${esc(data.monthLabel)}" placeholder="Tháng 12/2026"></label>
      <label>Chủ đề <input data-k="meta:theme" value="${esc(data.theme)}" placeholder="Động vật có vú"></label>
    </div>
  </section>`;
}

function pheCard(p) {
  const k = p._key;
  return `
  <article class="phe-card" data-card="${k}" style="--phe:${esc(p.color)}">
    <div class="phe-head">
      <input class="emoji-input" data-k="phe:${k}:emoji" value="${esc(p.emoji)}" aria-label="Emoji" maxlength="8">
      <input class="name-input" data-k="phe:${k}:name" value="${esc(p.name)}" placeholder="Tên phe" aria-label="Tên phe">
      <input type="color" data-k="phe:${k}:color" value="${esc(p.color)}" aria-label="Màu phe">
      <button class="icon danger" data-act="del-phe" data-key="${k}" title="Xóa phe này">✕</button>
    </div>
    <label>Tính cách <input data-k="phe:${k}:trait" value="${esc(p.trait)}" placeholder="Thủ lĩnh, thích dẫn dắt"></label>
    <label>Câu trêu trên thẻ <input data-k="phe:${k}:roast" value="${esc(p.roast)}" placeholder="Bạn là người chốt menu cho cả nhóm"></label>
    <label>Mô hình 3D
      <span class="model-row">
        <select data-k="phe:${k}:model">${modelOptions(p.model)}</select>
        <span class="btn small file">Tải GLB…<input type="file" accept=".glb,model/gltf-binary" data-upload="${k}"></span>
      </span>
    </label>
    <p class="phe-stats" data-stats="${k}"></p>
    <p class="muted tiny">Mã: ${p.isNew ? 'tự đặt theo tên khi lưu' : esc(p.id)}</p>
  </article>`;
}

function sectionPhe() {
  return `
  <section class="panel">
    <div class="section-head">
      <h2>Các phe <span class="count">${data.phe.length}</span></h2>
      <button class="btn small" data-act="add-phe">+ Thêm phe</button>
    </div>
    <div class="phe-list">${data.phe.map(pheCard).join('')}</div>
  </section>`;
}

function answerRow(q, a) {
  const canDelete = q.answers.length > MIN_ANSWERS;
  return `
  <div class="ans-row">
    <input data-k="a:${q._key}:${a._key}:text" value="${esc(a.text)}" placeholder="Nội dung đáp án" aria-label="Đáp án">
    <select class="pick" data-k="a:${q._key}:${a._key}:main" ${pickStyle(a.main)} aria-label="Phe chính">${pheOptions(a.main, '— chọn phe —')}</select>
    <select class="pick sec" data-k="a:${q._key}:${a._key}:sec" ${pickStyle(a.sec)} aria-label="Phe phụ">${pheOptions(a.sec, 'Không')}</select>
    <button class="icon" data-act="del-a" data-q="${q._key}" data-a="${a._key}" ${canDelete ? '' : 'disabled'} title="Xóa đáp án">✕</button>
  </div>`;
}

function questionCard(q, i) {
  const last = data.questions.length - 1;
  return `
  <article class="q-card" data-qcard="${q._key}">
    <div class="q-head">
      <span class="q-num">Câu ${i + 1}${i === last ? ' · <em>câu quyết định khi bằng điểm</em>' : ''}</span>
      <span class="q-tools">
        <button class="icon" data-act="up-q" data-q="${q._key}" ${i === 0 ? 'disabled' : ''} title="Đưa lên">↑</button>
        <button class="icon" data-act="down-q" data-q="${q._key}" ${i === last ? 'disabled' : ''} title="Đưa xuống">↓</button>
        <button class="icon danger" data-act="del-q" data-q="${q._key}" title="Xóa câu hỏi">✕</button>
      </span>
    </div>
    <textarea data-k="q:${q._key}:text" rows="2" placeholder="Nội dung câu hỏi">${esc(q.text)}</textarea>
    <div class="ans-head"><span>Đáp án</span><span>Phe chính +2</span><span>Phe phụ +1</span><span></span></div>
    ${q.answers.map((a) => answerRow(q, a)).join('')}
    ${q.answers.length < MAX_ANSWERS ? `<button class="link" data-act="add-a" data-q="${q._key}">+ Thêm đáp án</button>` : ''}
  </article>`;
}

function sectionQuestions() {
  return `
  <section class="panel">
    <div class="section-head">
      <h2>Câu hỏi <span class="count">${data.questions.length}</span></h2>
      <button class="btn small" data-act="add-q">+ Thêm câu hỏi</button>
    </div>
    <p class="muted small">Mỗi đáp án cộng <b>2 điểm</b> cho phe chính và <b>1 điểm</b> cho phe phụ (không bắt buộc).
      Phe nhiều điểm nhất thắng; bằng điểm thì đáp án ở câu cuối quyết định. Mỗi câu ${MIN_ANSWERS}–${MAX_ANSWERS} đáp án.</p>
    ${data.questions.map(questionCard).join('')}
    <button class="btn small add-bottom" data-act="add-q">+ Thêm câu hỏi</button>
  </section>`;
}

function render() {
  const y = window.scrollY;
  root.innerHTML = `
  <header class="top">
    <div>
      <h1>Quản lý nội dung</h1>
      <p class="muted">Sửa xong bấm <b>Lưu</b>, mở app để chơi thử. Hài lòng thì bấm <b>Đưa lên mạng</b>.</p>
    </div>
    <nav class="links">
      <a href="/" target="_blank" rel="noopener">Mở app ↗</a>
      <a href="/models.html" target="_blank" rel="noopener">Xem mô hình 3D ↗</a>
    </nav>
  </header>
  <div class="layout">
    <div class="editor">${sectionMeta()}${sectionPhe()}${sectionQuestions()}</div>
    <aside class="side">
      <div class="panel sticky">
        <div class="save-row">
          <button class="btn primary" data-act="save">Lưu</button>
          <span class="save-state"></span>
        </div>
        <div class="errors" role="alert"></div>
        <h2>Tỉ lệ ra mỗi phe</h2>
        <div class="balance"></div>
        <p class="muted tiny balance-note"></p>
        <hr>
        <button class="btn" data-act="deploy">Đưa lên mạng</button>
        <p class="muted tiny">Lưu nội dung lên GitHub (repo công khai), làm lại ảnh xem trước link và cập nhật trang cho mọi người. Mất khoảng 1–2 phút.</p>
        <details class="deploy-log" hidden><summary></summary><pre></pre></details>
      </div>
    </aside>
  </div>
  <div class="toast" role="status"></div>`;
  window.scrollTo(0, y);
  refreshStatus();
}

/** Lỗi của file nội dung + lỗi chỉ trang admin thấy được (đáp án thiếu phe chính). */
function allErrors(content) {
  const own = [];
  data.questions.forEach((q, qi) =>
    q.answers.forEach((a, ai) => {
      if (!a.main) own.push(`Câu ${qi + 1}, đáp án ${ai + 1} chưa chọn phe chính`);
    }),
  );
  return [...own, ...validateContent(content).filter((e) => !e.endsWith('chưa chọn phe'))];
}

// ---------------- Trạng thái: lỗi, đã lưu chưa, tỉ lệ ----------------
let statusTimer;
function refreshStatusSoon() {
  clearTimeout(statusTimer);
  statusTimer = setTimeout(refreshStatus, 250);
}

function refreshStatus() {
  const content = toContent();
  const errors = allErrors(content);
  const dirty = JSON.stringify(content) !== saved;

  const state = root.querySelector('.save-state');
  state.textContent = dirty ? 'Có thay đổi chưa lưu' : 'Đã lưu ✓';
  state.classList.toggle('dirty', dirty);
  root.querySelector('[data-act="save"]').disabled = busy || !dirty || errors.length > 0;
  root.querySelector('[data-act="deploy"]').disabled = busy || errors.length > 0;

  const errBox = root.querySelector('.errors');
  errBox.innerHTML = errors.length
    ? `<p><b>Cần sửa trước khi lưu:</b></p><ul>${errors
        .slice(0, 8)
        .map((e) => `<li>${esc(e)}</li>`)
        .join('')}${errors.length > 8 ? `<li>…và ${errors.length - 8} lỗi khác</li>` : ''}</ul>`
    : '';

  // Số đáp án dẫn tới mỗi phe
  const main = {};
  const sec = {};
  for (const q of data.questions) {
    for (const a of q.answers) {
      if (a.main) main[a.main] = (main[a.main] ?? 0) + 1;
      if (a.sec && a.sec !== a.main) sec[a.sec] = (sec[a.sec] ?? 0) + 1;
    }
  }

  // Tỉ lệ thắng (chỉ tính khi mọi đáp án đã chọn phe)
  let b = null;
  const scorable = content.phe.length > 0 && content.questions.length > 0 &&
    content.questions.every((q) => q.answers.length > 0 && q.answers.every((a) => Object.keys(a.points).length));
  if (scorable) b = balance(content);

  const ids = idsByKey();
  root.querySelector('.balance').innerHTML = data.phe
    .map((p) => {
      const pct = b ? b.pct[ids[p._key]] : null;
      const off = b && Math.abs(pct - b.fair) > 5;
      return `
      <div class="bal-row ${off ? 'off' : ''}" style="--phe:${esc(p.color)}">
        <span class="bal-name">${esc(pheLabel(p))}</span>
        <span class="bal-bar" title="Vạch giữa = mức lý tưởng"><span style="width:${pct == null ? 0 : Math.min((pct / (b.fair * 2)) * 100, 100)}%"></span></span>
        <span class="bal-pct">${pct == null ? '–' : `${pct.toFixed(1)}%`}</span>
        <span class="bal-sub">${main[p._key] ?? 0} đáp án chính · ${sec[p._key] ?? 0} phụ${off ? (pct > b.fair ? ' · ra nhiều quá' : ' · ra ít quá') : ''}</span>
      </div>`;
    })
    .join('');
  root.querySelector('.balance-note').textContent = b
    ? `Lý tưởng ${b.fair.toFixed(1)}% mỗi phe. ` +
      (b.exact
        ? `Tính trên đủ ${b.combos.toLocaleString('vi')} cách trả lời.`
        : `Ước lượng từ ${b.runs.toLocaleString('vi')} lượt chơi ngẫu nhiên.`) +
      ' Lệch quá 5% thì đổi phe chính/phụ của vài đáp án.'
    : 'Chọn phe cho mọi đáp án để xem tỉ lệ.';

  for (const p of data.phe) {
    const el = root.querySelector(`[data-stats="${p._key}"]`);
    const pct = b ? b.pct[ids[p._key]] : null;
    if (el) {
      el.textContent = `Dẫn tới từ ${main[p._key] ?? 0} đáp án chính, ${sec[p._key] ?? 0} đáp án phụ` + (pct == null ? '' : ` · ra ${pct.toFixed(1)}%`);
    }
  }
}

// ---------------- Sửa dữ liệu ----------------
function setValue(path, value, el) {
  const [kind, a, b, c] = path.split(':');
  if (kind === 'meta') {
    if (a === 'month' && (data.monthLabel === autoLabel(data.month) || !data.monthLabel)) {
      data.monthLabel = autoLabel(value);
      const label = root.querySelector('[data-k="meta:monthLabel"]');
      if (label) label.value = data.monthLabel;
    }
    data[a] = value;
  } else if (kind === 'phe') {
    const p = pheByKey(a);
    p[b] = value;
    if (b === 'name' || b === 'emoji') {
      root.querySelectorAll(`[data-opt="${a}"]`).forEach((o) => (o.textContent = pheLabel(p)));
    }
    if (b === 'color') {
      root.querySelector(`[data-card="${a}"]`)?.style.setProperty('--phe', value);
      root.querySelectorAll('select.pick').forEach((s) => s.value === a && s.style.setProperty('--pick', value));
    }
  } else if (kind === 'q') {
    data.questions.find((q) => q._key === a).text = value;
  } else if (kind === 'a') {
    const ans = data.questions.find((q) => q._key === a).answers.find((x) => x._key === b);
    ans[c] = value;
    if (c === 'main' || c === 'sec') {
      const p = value && pheByKey(value);
      if (p) el.style.setProperty('--pick', p.color);
      else el.style.removeProperty('--pick');
    }
  }
}

function addPhe() {
  const used = new Set(data.phe.map((p) => p.color.toUpperCase()));
  const color = PALETTE.find((c) => !used.has(c)) ?? PALETTE[data.phe.length % PALETTE.length];
  const p = { _key: newKey(), isNew: true, id: '', name: '', emoji: '🐾', color, trait: '', roast: '', model: '' };
  data.phe.push(p);
  render();
  root.querySelector(`[data-k="phe:${p._key}:name"]`)?.focus();
}

function deletePhe(key) {
  const p = pheByKey(key);
  const uses = data.questions.flatMap((q) => q.answers).filter((a) => a.main === key || a.sec === key).length;
  const msg = `Xóa phe ${pheLabel(p)}?` + (uses ? `\n\n${uses} đáp án đang dẫn tới phe này sẽ bị bỏ chọn, bạn cần chọn lại phe khác cho chúng.` : '');
  if (!confirm(msg)) return;
  data.phe = data.phe.filter((x) => x._key !== key);
  for (const q of data.questions) {
    for (const a of q.answers) {
      if (a.main === key) a.main = '';
      if (a.sec === key) a.sec = '';
    }
  }
  render();
}

function addQuestion() {
  const q = {
    _key: newKey(),
    text: '',
    answers: Array.from({ length: 3 }, () => ({ _key: newKey(), text: '', main: '', sec: '' })),
  };
  data.questions.push(q);
  render();
  const box = root.querySelector(`[data-qcard="${q._key}"]`);
  box?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  box?.querySelector('textarea')?.focus({ preventScroll: true });
}

function moveQuestion(key, dir) {
  const i = data.questions.findIndex((q) => q._key === key);
  const j = i + dir;
  if (j < 0 || j >= data.questions.length) return;
  [data.questions[i], data.questions[j]] = [data.questions[j], data.questions[i]];
  render();
}

function deleteQuestion(key) {
  const i = data.questions.findIndex((q) => q._key === key);
  const q = data.questions[i];
  if ((q.text.trim() || q.answers.some((a) => a.text.trim())) && !confirm(`Xóa câu ${i + 1}?\n\n“${q.text.trim() || '(chưa có nội dung)'}”`)) return;
  data.questions.splice(i, 1);
  render();
}

function addAnswer(qKey) {
  const q = data.questions.find((x) => x._key === qKey);
  if (q.answers.length >= MAX_ANSWERS) return;
  const a = { _key: newKey(), text: '', main: '', sec: '' };
  q.answers.push(a);
  render();
  root.querySelector(`[data-k="a:${qKey}:${a._key}:text"]`)?.focus();
}

function deleteAnswer(qKey, aKey) {
  const q = data.questions.find((x) => x._key === qKey);
  if (q.answers.length <= MIN_ANSWERS) return;
  q.answers = q.answers.filter((a) => a._key !== aKey);
  render();
}

// ---------------- Lưu, tải mô hình, đưa lên mạng ----------------
function toast(message, kind = '') {
  const el = root.querySelector('.toast');
  el.textContent = message;
  el.className = `toast show ${kind}`;
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => (el.className = 'toast'), 3200);
}

async function api(path, options) {
  const res = await fetch(`/__admin${path}`, options);
  const body = await res.json().catch(() => ({ error: `Lỗi ${res.status}` }));
  if (!res.ok) throw Object.assign(new Error(body.error ?? `Lỗi ${res.status}`), { body });
  return body;
}

async function save() {
  const content = toContent();
  if (allErrors(content).length) return false;
  busy = true;
  refreshStatus();
  try {
    await api('/content', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(content) });
    const ids = idsByKey();
    for (const p of data.phe) {
      p.id = ids[p._key];
      p.isNew = false;
    }
    saved = JSON.stringify(toContent());
    busy = false;
    render();
    toast('Đã lưu. Mở app (hoặc tải lại) để chơi thử.', 'ok');
    return true;
  } catch (err) {
    busy = false;
    refreshStatus();
    toast(`Không lưu được: ${err.message}${err.body?.errors ? ` (${err.body.errors[0]})` : ''}`, 'bad');
    return false;
  }
}

async function upload(key, file) {
  const p = pheByKey(key);
  if (!file) return;
  if (file.size > MAX_MODEL_KB * 1024) {
    toast(`File nặng ${Math.round(file.size / 1024)} KB, quá ${MAX_MODEL_KB} KB. Hãy nén lại (ví dụ gltf.report).`, 'bad');
    return;
  }
  const name = `${slug(p.isNew ? p.name : p.id)}.glb`;
  if (models.some((m) => m.path === `models/${name}`) && !confirm(`Thay file models/${name} đang có bằng file mới?`)) return;
  try {
    const out = await api(`/models?name=${encodeURIComponent(name)}`, { method: 'POST', body: file });
    models = await api('/models');
    p.model = out.path;
    render();
    toast(`Đã tải lên ${out.path} (${out.kb} KB). Nhớ bấm Lưu.`, 'ok');
  } catch (err) {
    toast(`Không tải lên được: ${err.message}`, 'bad');
  }
}

async function deploy() {
  if (JSON.stringify(toContent()) !== saved && !(await save())) return;
  if (!confirm('Đưa lên mạng?\n\nNội dung sẽ được lưu lên GitHub (repo công khai) và trang chơi được cập nhật cho mọi người.')) return;
  busy = true;
  refreshStatus();
  const box = root.querySelector('.deploy-log');
  box.hidden = false;
  box.open = false;
  box.querySelector('summary').textContent = 'Đang đưa lên mạng… (khoảng 1–2 phút, đừng đóng trang)';
  box.querySelector('pre').textContent = '';
  try {
    const out = await api('/deploy', { method: 'POST' });
    box.querySelector('summary').textContent = '✓ Xong! Khoảng 1 phút nữa trang sẽ cập nhật. (Bấm để xem chi tiết)';
    box.querySelector('pre').textContent = out.log.join('\n');
    toast('Đã đưa lên mạng', 'ok');
  } catch (err) {
    box.open = true;
    box.querySelector('summary').textContent = `✕ Có lỗi: ${err.message}`;
    box.querySelector('pre').textContent = (err.body?.log ?? []).join('\n');
    toast('Đưa lên mạng bị lỗi, xem chi tiết bên phải', 'bad');
  } finally {
    busy = false;
    refreshStatus();
  }
}

// ---------------- Sự kiện ----------------
root.addEventListener('input', (e) => {
  const path = e.target.dataset?.k;
  if (!path) return;
  setValue(path, e.target.value, e.target);
  refreshStatusSoon();
});

root.addEventListener('change', (e) => {
  if (e.target.dataset?.upload) {
    upload(e.target.dataset.upload, e.target.files[0]);
    e.target.value = '';
  }
});

root.addEventListener('click', (e) => {
  const btn = e.target.closest('[data-act]');
  if (!btn || btn.disabled) return;
  const { act, key, q, a } = { act: btn.dataset.act, key: btn.dataset.key, q: btn.dataset.q, a: btn.dataset.a };
  if (act === 'save') save();
  else if (act === 'deploy') deploy();
  else if (act === 'add-phe') addPhe();
  else if (act === 'del-phe') deletePhe(key);
  else if (act === 'add-q') addQuestion();
  else if (act === 'up-q') moveQuestion(q, -1);
  else if (act === 'down-q') moveQuestion(q, 1);
  else if (act === 'del-q') deleteQuestion(q);
  else if (act === 'add-a') addAnswer(q);
  else if (act === 'del-a') deleteAnswer(q, a);
});

window.addEventListener('keydown', (e) => {
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
    e.preventDefault();
    if (!root.querySelector('[data-act="save"]')?.disabled) save();
  }
});

window.addEventListener('beforeunload', (e) => {
  if (data && JSON.stringify(toContent()) !== saved) e.preventDefault();
});

// ---------------- Khởi động ----------------
try {
  const [content, list] = await Promise.all([api('/content'), api('/models')]);
  models = list;
  data = fromContent(content);
  saved = JSON.stringify(toContent());
  render();
} catch (err) {
  root.innerHTML = `<div class="panel" style="margin:24px"><h1>Không mở được trang admin</h1>
    <p>${esc(err.message)}</p><p class="muted">Trang này chỉ chạy khi <code>npm run dev</code> đang chạy, mở bằng <code>http://localhost:5173/admin.html</code> trên chính máy đó.</p></div>`;
}
