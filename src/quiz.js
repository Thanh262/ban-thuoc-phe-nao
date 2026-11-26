// Logic chấm điểm, không phụ thuộc DOM để dùng được cả trong trình duyệt lẫn script kiểm tra.

/**
 * Cộng điểm các đáp án đã chọn và trả về id phe thắng.
 * Bằng điểm: đáp án ở câu cuối quyết định; nếu câu cuối không chạm phe nào đang hòa
 * thì lùi dần về các câu trước.
 * @param {Array} questions danh sách câu hỏi trong file nội dung
 * @param {number[]} picks chỉ số đáp án đã chọn cho từng câu
 */
export function score(questions, picks) {
  const totals = {};
  picks.forEach((answerIndex, qi) => {
    const points = questions[qi].answers[answerIndex].points;
    for (const [phe, value] of Object.entries(points)) {
      totals[phe] = (totals[phe] ?? 0) + value;
    }
  });

  const best = Math.max(...Object.values(totals));
  const tied = Object.keys(totals).filter((phe) => totals[phe] === best);
  if (tied.length === 1) return tied[0];

  for (let qi = picks.length - 1; qi >= 0; qi--) {
    const points = questions[qi].answers[picks[qi]].points;
    const hit = tied.filter((phe) => points[phe]).sort((a, b) => points[b] - points[a]);
    if (hit.length) return hit[0];
  }
  return tied[0];
}

/** Ước lượng thời gian chơi (~5 giây mỗi câu), làm tròn tới 10 giây. */
export function playSeconds(content) {
  return Math.max(10, Math.round((content.questions.length * 5) / 10) * 10);
}

export const MIN_ANSWERS = 2;
export const MAX_ANSWERS = 4;

/** Kiểm tra file nội dung tháng, trả về danh sách lỗi (rỗng nếu ổn). */
export function validateContent(content) {
  const errors = [];
  if (!/^\d{4}-\d{2}$/.test(content.month ?? '')) errors.push('Tháng phải có dạng 2026-12');
  if (!Array.isArray(content.phe) || content.phe.length < 2) errors.push('Cần ít nhất 2 phe');
  if (!Array.isArray(content.questions) || content.questions.length === 0) {
    errors.push('Cần ít nhất 1 câu hỏi');
    return errors;
  }

  const ids = new Set();
  for (const p of content.phe ?? []) {
    const label = `Phe "${p.name || p.id || '?'}"`;
    for (const [field, vn] of [['id', 'mã'], ['name', 'tên'], ['emoji', 'emoji'], ['trait', 'tính cách'], ['roast', 'câu trêu']]) {
      if (!String(p[field] ?? '').trim()) errors.push(`${label} thiếu ${vn}`);
    }
    if (!/^#[0-9a-f]{6}$/i.test(p.color ?? '')) errors.push(`${label}: màu phải dạng #RRGGBB`);
    if (ids.has(p.id)) errors.push(`Mã phe "${p.id}" bị trùng`);
    ids.add(p.id);
  }

  const reached = new Set();
  content.questions.forEach((q, qi) => {
    if (!String(q.text ?? '').trim()) errors.push(`Câu ${qi + 1} chưa có nội dung`);
    if (!Array.isArray(q.answers) || q.answers.length < MIN_ANSWERS || q.answers.length > MAX_ANSWERS) {
      errors.push(`Câu ${qi + 1} cần ${MIN_ANSWERS} đến ${MAX_ANSWERS} đáp án`);
      return;
    }
    q.answers.forEach((a, ai) => {
      const label = `Câu ${qi + 1}, đáp án ${ai + 1}`;
      if (!String(a.text ?? '').trim()) errors.push(`${label} chưa có nội dung`);
      const keys = Object.keys(a.points ?? {});
      if (keys.length === 0) errors.push(`${label} chưa chọn phe`);
      for (const k of keys) {
        if (!ids.has(k)) errors.push(`${label} cộng điểm cho phe không tồn tại "${k}"`);
        reached.add(k);
      }
    });
  });
  for (const p of content.phe ?? []) {
    if (p.id && !reached.has(p.id)) errors.push(`Phe "${p.name || p.id}" không có đáp án nào dẫn tới, sẽ không bao giờ ra`);
  }
  return errors;
}

/**
 * Đo độ cân bằng: mỗi phe thắng bao nhiêu % nếu người chơi chọn ngẫu nhiên.
 * Ít tổ hợp thì thử hết (chính xác); nhiều quá thì chơi thử ngẫu nhiên `samples` lượt.
 */
export function balance(content, { maxExact = 150_000, samples = 60_000 } = {}) {
  const { questions, phe } = content;
  const counts = Object.fromEntries(phe.map((p) => [p.id, 0]));
  const total = questions.reduce((n, q) => n * q.answers.length, 1);
  const picks = new Array(questions.length).fill(0);
  const exact = total <= maxExact;
  let runs = 0;
  const tally = () => {
    const id = score(questions, picks);
    if (id in counts) counts[id]++;
    runs++;
  };

  if (exact) {
    (function walk(qi) {
      if (qi === questions.length) return tally();
      for (let ai = 0; ai < questions[qi].answers.length; ai++) {
        picks[qi] = ai;
        walk(qi + 1);
      }
    })(0);
  } else {
    for (let s = 0; s < samples; s++) {
      for (let qi = 0; qi < questions.length; qi++) picks[qi] = Math.floor(Math.random() * questions[qi].answers.length);
      tally();
    }
  }
  const pct = Object.fromEntries(phe.map((p) => [p.id, runs ? (counts[p.id] / runs) * 100 : 0]));
  return { exact, runs, combos: total, pct, fair: 100 / phe.length };
}
