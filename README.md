# Bạn thuộc phe nào?

Quiz 6 câu trên điện thoại: trả lời, ra phe, gửi thẻ cho bạn bè. Web tĩnh, không server.

## Chạy

```
npm install
npm run dev      # mở http://localhost:5173 (thêm --host sẵn để thử trên điện thoại cùng wifi)
npm run build    # xuất ra dist/, đẩy thư mục này lên Cloudflare Pages / Netlify / GitHub Pages
npm run check    # kiểm tra file nội dung + xem các phe có ra đều không
```

## Đưa lên mạng

Trang chạy ở https://thanh262.github.io/ban-thuoc-phe-nao/ (GitHub Pages, nhánh `gh-pages`).

```
npm run deploy   # kiểm tra nội dung → build → đẩy dist/ lên nhánh gh-pages
```

Khoảng 1 phút sau là trang cập nhật. Nhớ commit + push `main` để giữ mã nguồn.
Sau khi đổi nội dung tháng, chạy `npm run og` (khi `npm run dev` đang chạy) để làm lại ảnh xem trước link.

Danh sách thử trên điện thoại: [KIEM-TRA-DIEN-THOAI.md](KIEM-TRA-DIEN-THOAI.md).

## Trang admin

```
npm run dev      # rồi mở http://localhost:5173/admin.html trên chính máy này
```

- **Các phe**: thêm/xóa con vật, đổi tên, emoji, màu, tính cách, câu trêu; chọn mô hình 3D có sẵn hoặc tải file GLB lên (≤ 500 KB). Phe không có mô hình thì hiện emoji.
- **Câu hỏi**: thêm/xóa/đổi thứ tự; mỗi câu 2–4 đáp án; mỗi đáp án chọn phe chính (+2) và phe phụ (+1, không bắt buộc).
- **Tỉ lệ ra mỗi phe**: cập nhật ngay khi sửa — mỗi phe có bao nhiêu đáp án dẫn tới và ra bao nhiêu %. Lệch quá 5% sẽ tô đỏ.
- **Lưu** (hoặc Ctrl+S) ghi vào `public/content/current.json`; mở app để chơi thử.
- **Đưa lên mạng**: kiểm tra → làm lại ảnh xem trước → commit + push nội dung lên GitHub → deploy.

Trang admin chỉ chạy cùng `npm run dev` và chỉ nhận yêu cầu từ chính máy đó; nó không có trong bản build trên mạng.
Mã phe (`id`) của phe cũ không đổi khi sửa tên, vì huy hiệu người chơi đã lưu theo mã này.

## Đổi chủ đề mỗi tháng

Dùng trang admin, hoặc sửa tay `public/content/current.json` (không cần sửa code):

- `month` (dạng `2027-01`) là khóa lưu huy hiệu; đổi tháng thì huy hiệu tháng cũ vẫn giữ trong bộ sưu tập.
- `phe`: mỗi phe có `id`, `name`, `emoji`, `color`, `trait`, `roast`.
- `questions`: mỗi câu 2–4 đáp án; `points` cộng điểm cho phe, ví dụ `{ "cat": 2, "lion": 1 }`.
  Phe nhiều điểm nhất thắng; bằng điểm thì đáp án câu cuối quyết định.

Sau khi sửa, chạy `npm run check`. Phe nào bị đánh dấu "lệch" thì chỉnh lại `points`.

## Mô hình 3D

- Mỗi phe có `"model": "models/<id>.glb"`. Chỉ con trúng kết quả mới được tải (trong lúc mở hộp quà).
- `npm run models` dựng lại 5 con vật low-poly bằng code (`scripts/build-models.mjs`), không cần giấy phép.
- Muốn dùng mô hình CC0 tải về: đặt file GLB vào `public/models/` rồi sửa `model` trong file nội dung.
  `npm run check` báo lỗi nếu thiếu file hoặc file nặng hơn 500 KB.
- Xem thử từng mô hình: chạy `npm run dev` rồi mở `/models.html`.
- Máy không có WebGL, bật tiết kiệm dữ liệu hoặc vẽ dưới ~20 fps sẽ tự dùng emoji 2D. Thêm `?2d` vào link để thử chế độ này.

## Chia sẻ

"Gửi bạn bè" vẽ thẻ ra ảnh PNG 1080×1350 rồi mở menu chia sẻ của điện thoại (kèm ảnh + link).
Máy không hỗ trợ chia sẻ ảnh thì tải ảnh về và sao chép link.
