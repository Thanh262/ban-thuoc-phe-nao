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

/** Kiểm tra file nội dung tháng, trả về danh sách lỗi (rỗng nếu ổn). */
export function validateContent(content) {
  const errors = [];
  if (!content.month) errors.push('Thiếu "month"');
  if (!Array.isArray(content.phe) || content.phe.length === 0) errors.push('Thiếu danh sách "phe"');
  if (!Array.isArray(content.questions) || content.questions.length === 0) {
    errors.push('Thiếu danh sách "questions"');
    return errors;
  }

  const ids = new Set((content.phe ?? []).map((p) => p.id));
  for (const p of content.phe ?? []) {
    for (const field of ['id', 'name', 'emoji', 'color', 'trait', 'roast']) {
      if (!p[field]) errors.push(`Phe "${p.id ?? '?'}" thiếu "${field}"`);
    }
  }
  content.questions.forEach((q, qi) => {
    if (!q.text) errors.push(`Câu ${qi + 1} thiếu "text"`);
    if (!Array.isArray(q.answers) || q.answers.length < 2 || q.answers.length > 3) {
      errors.push(`Câu ${qi + 1} cần 2 đến 3 đáp án`);
      return;
    }
    q.answers.forEach((a, ai) => {
      const label = `Câu ${qi + 1}, đáp án ${ai + 1}`;
      if (!a.text) errors.push(`${label} thiếu "text"`);
      const keys = Object.keys(a.points ?? {});
      if (keys.length === 0) errors.push(`${label} không cộng điểm cho phe nào`);
      for (const k of keys) if (!ids.has(k)) errors.push(`${label} cộng điểm cho phe lạ "${k}"`);
    });
  });
  return errors;
}
