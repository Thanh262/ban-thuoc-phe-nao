// Chạy: npm run check
// Kiểm tra file nội dung tháng và đo độ cân bằng: thử mọi tổ hợp đáp án,
// đếm mỗi phe thắng bao nhiêu phần trăm.
import { existsSync, readFileSync, statSync } from 'node:fs';
import { score, validateContent } from '../src/quiz.js';

const file = new URL('../public/content/current.json', import.meta.url);
const content = JSON.parse(readFileSync(file, 'utf8'));

const errors = validateContent(content);

// Mô hình 3D: phải có file và nhẹ hơn 500 KB (máy yếu tải nhanh).
const MAX_MODEL_KB = 500;
for (const p of content.phe ?? []) {
  if (!p.model) continue;
  const path = new URL(`../public/${p.model}`, import.meta.url);
  if (!existsSync(path)) {
    errors.push(`Phe "${p.id}": không thấy file mô hình public/${p.model}`);
    continue;
  }
  const kb = statSync(path).size / 1024;
  if (kb > MAX_MODEL_KB) errors.push(`Phe "${p.id}": mô hình nặng ${kb.toFixed(0)} KB, quá ${MAX_MODEL_KB} KB`);
}
if (errors.length) {
  console.error('File nội dung có lỗi:');
  for (const e of errors) console.error('  - ' + e);
  process.exit(1);
}

const { questions, phe } = content;
const counts = Object.fromEntries(phe.map((p) => [p.id, 0]));
const picks = new Array(questions.length).fill(0);
let total = 0;

function walk(qi) {
  if (qi === questions.length) {
    counts[score(questions, picks)]++;
    total++;
    return;
  }
  for (let ai = 0; ai < questions[qi].answers.length; ai++) {
    picks[qi] = ai;
    walk(qi + 1);
  }
}
walk(0);

const fair = 100 / phe.length;
console.log(`${content.monthLabel}: ${questions.length} câu, ${phe.length} phe, ${total} tổ hợp đáp án\n`);
for (const p of phe) {
  const pct = (counts[p.id] / total) * 100;
  const bar = '█'.repeat(Math.round(pct / 2));
  const flag = Math.abs(pct - fair) > 5 ? '  ← lệch' : '';
  console.log(`${p.name.padEnd(9)} ${pct.toFixed(1).padStart(5)}%  ${bar}${flag}`);
}
console.log(`\nMức đều lý tưởng: ${fair.toFixed(1)}% mỗi phe (giả sử chọn ngẫu nhiên).`);
