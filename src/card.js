// Vẽ thẻ kết quả ra ảnh PNG 1080×1350 (tỉ lệ 4:5, vừa khung chat lẫn story) bằng canvas.
// Không cần server: ảnh con vật lấy từ cảnh 3D đang chạy, thiếu 3D thì vẽ emoji.
import { snapshot } from './stage3d.js';

const W = 1080;
const H = 1350;
const FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif';
const INK = '#2B2118';
const MUTED = '#7A6A5C';

function mix(hex, amount, base = '#FFFFFF') {
  const p = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const a = p(hex);
  const b = p(base);
  return `rgb(${a.map((v, i) => Math.round(v * amount + b[i] * (1 - amount))).join(',')})`;
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

function wrapLines(ctx, text, maxWidth) {
  const words = text.split(' ');
  const lines = [];
  let line = '';
  for (const word of words) {
    const test = line ? `${line} ${word}` : word;
    if (ctx.measureText(test).width > maxWidth && line) {
      lines.push(line);
      line = word;
    } else {
      line = test;
    }
  }
  if (line) lines.push(line);
  return lines;
}

/** Trả về Promise<Blob> ảnh PNG của thẻ. */
export async function drawCard({ content, phe, link }) {
  await document.fonts?.ready;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';

  // Nền
  const bg = ctx.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, mix(phe.color, 0.45, '#FFF6EC'));
  bg.addColorStop(1, '#FFF6EC');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  // Thẻ
  const card = { x: 70, y: 90, w: 940, h: 1050 };
  ctx.save();
  ctx.shadowColor = 'rgba(90,50,20,0.18)';
  ctx.shadowBlur = 50;
  ctx.shadowOffsetY = 18;
  roundRect(ctx, card.x, card.y, card.w, card.h, 64);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();
  ctx.restore();
  roundRect(ctx, card.x, card.y, card.w, card.h, 64);
  ctx.lineWidth = 10;
  ctx.strokeStyle = phe.color;
  ctx.stroke();

  // Quầng màu sau con vật
  const cx = W / 2;
  const cy = 470;
  const glow = ctx.createRadialGradient(cx, cy, 0, cx, cy, 330);
  glow.addColorStop(0, mix(phe.color, 0.4));
  glow.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(card.x, card.y, card.w, 720);
  ctx.beginPath();
  ctx.arc(cx, cy, 210, 0, Math.PI * 2);
  ctx.fillStyle = mix(phe.color, 0.22);
  ctx.fill();

  ctx.fillStyle = MUTED;
  ctx.font = `800 34px ${FONT}`;
  if ('letterSpacing' in ctx) ctx.letterSpacing = '4px';
  ctx.fillText('BẠN THUỘC PHE', cx, 200);
  if ('letterSpacing' in ctx) ctx.letterSpacing = '0px';

  // Con vật: ảnh chụp từ cảnh 3D, không có thì dùng emoji.
  // Ảnh chụp có nền trong suốt, vẽ to hơn vòng tròn để con vật nổi bật.
  const size = 680;
  const drew = snapshot(size, (gl) => ctx.drawImage(gl, cx - size / 2, cy - size / 2 + 10, size, size));
  if (!drew) {
    ctx.font = `250px ${FONT}`;
    ctx.textBaseline = 'middle';
    ctx.fillText(phe.emoji, cx, cy + 10);
    ctx.textBaseline = 'alphabetic';
  }

  // Tên phe, tính cách, câu trêu
  ctx.fillStyle = INK;
  ctx.font = `800 120px ${FONT}`;
  ctx.fillText(phe.name, cx, 865);
  ctx.fillStyle = MUTED;
  ctx.font = `600 40px ${FONT}`;
  ctx.fillText(phe.trait, cx, 925);
  ctx.fillStyle = INK;
  ctx.font = `800 50px ${FONT}`;
  const lines = wrapLines(ctx, `“${phe.roast}”`, 800);
  lines.forEach((line, i) => ctx.fillText(line, cx, 1015 + i * 64));

  // Huy hiệu tháng
  ctx.save();
  ctx.translate(890, 220);
  ctx.rotate((10 * Math.PI) / 180);
  ctx.beginPath();
  ctx.arc(0, 0, 88, 0, Math.PI * 2);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();
  ctx.beginPath();
  ctx.arc(0, 0, 78, 0, Math.PI * 2);
  ctx.fillStyle = phe.color;
  ctx.fill();
  ctx.beginPath();
  ctx.arc(0, -14, 40, 0, Math.PI * 2);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();
  ctx.font = `48px ${FONT}`;
  ctx.textBaseline = 'middle';
  ctx.fillText(phe.emoji, 0, -12);
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = '#FFFFFF';
  ctx.font = `800 25px ${FONT}`;
  ctx.fillText(content.month.split('-').reverse().join('/'), 0, 55);
  ctx.restore();

  // Lời mời
  ctx.fillStyle = INK;
  ctx.font = `800 46px ${FONT}`;
  ctx.fillText('Còn bạn thuộc phe nào?', cx, 1230);
  ctx.fillStyle = MUTED;
  ctx.font = `600 34px ${FONT}`;
  ctx.fillText(link, cx, 1285);

  return new Promise((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('Không xuất được ảnh'))), 'image/png'),
  );
}
