import './style.css';
import { score, validateContent, playSeconds } from './quiz.js';
import { loadHistory, saveResult } from './storage.js';
import { tap, reveal } from './feedback.js';
import { mount, unmount, preload } from './stage3d.js';
import { drawCard } from './card.js';

const app = document.getElementById('app');
const OPENING_MS = 2000;
const ADVANCE_MS = 220;

let content;
let picks = [];
let card = null; // { id, promise } ảnh thẻ đã vẽ sẵn cho phe hiện tại

const esc = (s) =>
  String(s).replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]);

const assetUrl = (path) => `${import.meta.env.BASE_URL}${path}`;
const shareUrl = () => location.origin + location.pathname;

function show(html, className) {
  unmount();
  app.innerHTML = `<main class="screen ${className}">${html}</main>`;
  app.querySelector('h1, h2')?.focus({ preventScroll: true });
}

function pheById(id) {
  return content.phe.find((p) => p.id === id);
}

async function init() {
  try {
    const res = await fetch(`${import.meta.env.BASE_URL}content/current.json`, { cache: 'no-cache' });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    content = await res.json();
  } catch (err) {
    console.error(err);
    show(
      `<h1 tabindex="-1">Không tải được câu hỏi</h1>
       <p class="sub">Kiểm tra mạng rồi thử lại nhé.</p>
       <button class="btn primary" data-action="reload">Thử lại</button>`,
      'error',
    );
    return;
  }
  if (import.meta.env.DEV) {
    const errors = validateContent(content);
    if (errors.length) console.warn('File nội dung có lỗi:', errors);
  }
  renderStart();
}

// ---------- Màn mở đầu ----------
function renderStart() {
  const mine = loadHistory()[content.month];
  show(
    `<p class="eyebrow">${esc(content.monthLabel)} · ${esc(content.theme)}</p>
     <div class="podium" aria-hidden="true">
       <div class="podium-pet">${content.phe.map((p) => `<span>${p.emoji}</span>`).join('')}</div>
       <div class="podium-base"></div>
     </div>
     <h1 class="visually-hidden" tabindex="-1">Bạn thuộc phe nào?</h1>
     <button class="btn primary big" data-action="start">Bạn thuộc phe nào?</button>
     <p class="sub">${content.questions.length} câu · khoảng ${playSeconds(content)} giây · không cần đăng ký</p>
     ${
       mine
         ? `<p class="chip" style="--phe:${esc(mine.color)}">Tháng này bạn là phe ${esc(mine.emoji)} ${esc(mine.name)}</p>`
         : ''
     }`,
    'start',
  );
  mount(app.querySelector('.podium'), 'podium');
}

// ---------- Câu hỏi ----------
function renderQuestion(qi) {
  const q = content.questions[qi];
  const total = content.questions.length;
  show(
    `<div class="progress" role="progressbar" aria-valuemin="0" aria-valuemax="${total}" aria-valuenow="${qi}">
       <div class="progress-bar" style="width:${(qi / total) * 100}%"></div>
     </div>
     <p class="eyebrow">Câu ${qi + 1}/${total}</p>
     <h2 tabindex="-1">${esc(q.text)}</h2>
     <div class="answers">
       ${q.answers
         .map((a, ai) => `<button class="btn answer" data-action="answer" data-q="${qi}" data-a="${ai}">${esc(a.text)}</button>`)
         .join('')}
     </div>`,
    'question',
  );
  // Thanh tiến độ chạy tới vị trí mới sau khi vẽ.
  requestAnimationFrame(() => {
    const bar = app.querySelector('.progress-bar');
    if (bar) bar.style.width = `${((qi + 0.5) / total) * 100}%`;
  });
}

function onAnswer(button) {
  if (app.dataset.locked) return;
  app.dataset.locked = '1';
  const qi = Number(button.dataset.q);
  picks[qi] = Number(button.dataset.a);
  button.classList.add('picked');
  tap(qi);
  setTimeout(() => {
    delete app.dataset.locked;
    if (qi + 1 < content.questions.length) renderQuestion(qi + 1);
    else renderOpening();
  }, ADVANCE_MS);
}

// ---------- Mở hộp quà ----------
function renderOpening() {
  const winner = pheById(score(content.questions, picks));
  saveResult(content, winner);
  card = null;
  if (winner.model) preload(assetUrl(winner.model)); // chỉ tải con trúng, trong lúc mở hộp
  show(
    `<div class="gift" aria-hidden="true">
       <div class="gift-lid"></div>
       <div class="gift-box"></div>
       <div class="gift-burst">${esc(winner.emoji)}</div>
     </div>
     <h2 tabindex="-1">Đang mở phe của bạn…</h2>`,
    'opening',
  );
  setTimeout(() => {
    reveal();
    renderResult(winner);
  }, OPENING_MS);
}

// ---------- Thẻ kết quả ----------
function renderResult(phe) {
  const badges = Object.values(loadHistory());
  show(
    `<article class="card" style="--phe:${esc(phe.color)}">
       <p class="eyebrow">Bạn thuộc phe</p>
       <div class="pet" aria-hidden="true"><span>${esc(phe.emoji)}</span></div>
       <h1 tabindex="-1">${esc(phe.name)}</h1>
       <p class="trait">${esc(phe.trait)}</p>
       <p class="roast">“${esc(phe.roast)}”</p>
       <div class="badge" title="Huy hiệu ${esc(content.monthLabel)}">
         <span class="badge-emoji">${esc(phe.emoji)}</span>
         <span class="badge-label">${esc(content.month.split('-').reverse().join('/'))}</span>
       </div>
     </article>
     <div class="actions">
       <button class="btn primary big" data-action="share">Gửi bạn bè</button>
       <div class="actions-row">
         <button class="btn ghost" data-action="save">Lưu ảnh</button>
         <button class="btn ghost" data-action="restart">Làm lại</button>
       </div>
     </div>
     ${
       badges.length > 1
         ? `<section class="collection">
              <p class="eyebrow">Bộ sưu tập huy hiệu</p>
              <div class="badges">${badges
                .map(
                  (b) =>
                    `<span class="mini-badge" style="--phe:${esc(b.color)}" title="${esc(b.monthLabel)}: ${esc(b.name)}">${esc(b.emoji)}</span>`,
                )
                .join('')}</div>
            </section>`
         : ''
     }
     <div class="toast" role="status"></div>`,
    'result',
  );
  app.dataset.phe = phe.id;
  const pet = app.querySelector('.pet');
  const ready = phe.model ? mount(pet, assetUrl(phe.model)) : Promise.resolve(false);
  // Vẽ sẵn ảnh thẻ khi con vật đã lên hình, để bấm "Gửi" là mở menu chia sẻ ngay
  // (iPhone chặn menu chia sẻ nếu phải chờ lâu sau khi chạm).
  ready.then(() => {
    if (app.dataset.phe === phe.id && pet.isConnected) getCard(phe).catch(() => {});
  });
}

// ---------- Ảnh thẻ & chia sẻ ----------
function getCard(phe) {
  if (card?.id !== phe.id) {
    const link = shareUrl().replace(/^https?:\/\//, '').replace(/\/$/, '');
    card = { id: phe.id, promise: drawCard({ content, phe, link }) };
    card.promise.catch(() => (card = null));
  }
  return card.promise;
}

function download(blob, name) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
}

async function share() {
  const phe = pheById(app.dataset.phe);
  const url = shareUrl();
  const text = `Mình thuộc phe ${phe.emoji} ${phe.name}: “${phe.roast}”. Còn bạn thuộc phe nào?`;
  const blob = await getCard(phe).catch(() => null);
  const file = blob && new File([blob], `phe-${phe.id}.png`, { type: 'image/png' });

  try {
    if (file && navigator.canShare?.({ files: [file] })) {
      // Nhiều app bỏ qua trường url khi có ảnh, nên ghép link vào text.
      await navigator.share({ files: [file], title: 'Bạn thuộc phe nào?', text: `${text} ${url}` });
      return;
    }
    if (navigator.share) {
      await navigator.share({ title: 'Bạn thuộc phe nào?', text, url });
      return;
    }
  } catch (err) {
    if (err.name === 'AbortError') return; // người dùng tự đóng menu chia sẻ
  }

  // Dự phòng: tải ảnh thẻ về + sao chép link.
  if (blob) download(blob, file.name);
  const copied = await copy(`${text} ${url}`);
  if (blob) toast(copied ? 'Đã lưu ảnh thẻ và sao chép link' : 'Đã lưu ảnh thẻ, gửi kèm link app nhé');
  else toast(copied ? 'Đã sao chép, dán vào Zalo hay Messenger là được' : 'Máy không cho sao chép, bạn chụp màn hình gửi nhé');
}

async function save() {
  const phe = pheById(app.dataset.phe);
  try {
    download(await getCard(phe), `phe-${phe.id}.png`);
    toast('Đã lưu ảnh thẻ');
  } catch {
    toast('Không lưu được ảnh, bạn chụp màn hình nhé');
  }
}

async function copy(value) {
  try {
    await navigator.clipboard.writeText(value);
    return true;
  } catch {
    // Trình duyệt cũ hoặc chặn quyền clipboard: thử cách cũ bằng ô text ẩn.
    const area = document.createElement('textarea');
    area.value = value;
    area.setAttribute('readonly', '');
    area.style.cssText = 'position:fixed;opacity:0;top:0;left:0';
    document.body.append(area);
    area.select();
    let ok = false;
    try {
      ok = document.execCommand('copy');
    } catch {
      ok = false;
    }
    area.remove();
    return ok;
  }
}

function toast(message) {
  const el = app.querySelector('.toast');
  if (!el) return;
  el.textContent = message;
  el.classList.add('show');
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => el.classList.remove('show'), 2600);
}

// ---------- Điều hướng ----------
app.addEventListener('click', (e) => {
  const button = e.target.closest('[data-action]');
  if (!button) return;
  switch (button.dataset.action) {
    case 'start':
      tap();
      picks = [];
      renderQuestion(0);
      break;
    case 'answer':
      onAnswer(button);
      break;
    case 'share':
      share();
      break;
    case 'save':
      save();
      break;
    case 'restart':
      tap();
      renderStart();
      break;
    case 'reload':
      location.reload();
      break;
  }
});

init();
