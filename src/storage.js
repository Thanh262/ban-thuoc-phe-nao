// Lưu phe đã ra theo từng tháng ngay trên máy người dùng (không cần tài khoản).
// Lưu kèm tên + emoji để huy hiệu tháng cũ vẫn hiện được sau khi đổi file nội dung.
const KEY = 'phe.history.v1';

export function loadHistory() {
  try {
    return JSON.parse(localStorage.getItem(KEY)) ?? {};
  } catch {
    return {};
  }
}

export function saveResult(content, phe) {
  const history = loadHistory();
  history[content.month] = {
    id: phe.id,
    name: phe.name,
    emoji: phe.emoji,
    color: phe.color,
    monthLabel: content.monthLabel,
  };
  try {
    localStorage.setItem(KEY, JSON.stringify(history));
  } catch {
    // Chế độ ẩn danh hoặc bộ nhớ bị chặn: vẫn chơi được, chỉ không lưu huy hiệu.
  }
  return history;
}
