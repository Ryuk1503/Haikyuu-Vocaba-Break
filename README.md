# HAIKYU!! VOBACA!! BREAK

Game thẻ bài bóng chuyền **HAIKYU!! VOBACA!! BREAK** đầy đủ **491 lá bài chính thức** (Set 1 `HV-P01`, Set 2 `HV-P02`, Set 3 `HV-P03`, Starter & Promo), **100% Việt hóa kỹ năng & Sự kiện**, hệ thống **Auto-Skill** chuẩn luật, **Cửa hàng bóc Pack/Box**, **Đấu giải Bot AI** và **đấu Online miễn phí**.

---

## Chơi ngay (2 cách)

### Cách 1: Chơi trực tiếp trên trình duyệt (không cần tải)
- Mở link: **https://ryuk1503.github.io/Haikyuu-Vocaba-Break/**
- Hỗ trợ chơi với Bot AI và chơi Online chung phòng với người dùng bản `.exe`, đồng bộ tài khoản & bộ sưu tập trực tiếp trên server.

### Cách 2: Tải ứng dụng Windows (`.exe`)
- Tải bản mới nhất tại trang **Releases**: **https://github.com/Ryuk1503/Haikyuu-Vocaba-Break/releases/latest**
- Link tải nhanh bản `v2.0.0`: **https://github.com/Ryuk1503/Haikyuu-Vocaba-Break/releases/download/v2.0.0/Haikyuu.Vocaba.Break.exe**
- Chạy thẳng không cần cài đặt, có sẵn tính năng **Kiểm tra & tự cập nhật** ngay khi mở game. Nếu Windows SmartScreen hiện cảnh báo lần đầu, chọn **More info → Run anyway**.

---

## Hướng dẫn cách chơi

### 1. Mục tiêu trận đấu
- Mỗi người chơi bắt đầu với **Bộ bài 40 lá** (tối đa 8 lá Sự kiện, không giới hạn số bản sao cùng 1 lá), **6 lá trên tay** và **2 lá Điểm số (Score)** úp mặt.
- Đầu trận sẽ **Tung đồng xu (đoán Sấp / Ngửa)** để quyết định người giao bóng trước (đấu Bot thì bạn đoán, đấu Online chọn ngẫu nhiên 1 người đoán), sau đó hai bên **Đổi bài khởi đầu (Mulligan)** 1 lần: chọn các lá muốn đổi để trả về bộ bài, xáo lại và rút đủ 6 lá (hoặc bấm giữ nguyên).
- Ai giành đủ **3 Set** (hoặc rút hết bài Điểm số của mình theo luật set) sẽ thắng trận.
- Giữa các set (**Interval**), toàn bộ nhân vật trên sân và các lá **Ý chí** đều được **giữ nguyên**.

### 2. Ý chí (Guts) là gì?
- Khi bạn đặt một nhân vật mới **đè lên** nhân vật đang đứng ở cùng một khu vực (Giao / Đỡ / Chuyền / Đập / Chặn giữa), nhân vật cũ sẽ chuyển xuống dưới làm **Ý chí** của khu vực đó.
- Số tròn ở góc trên bên phải mỗi ô hiển thị số **Ý chí** hiện có — bấm vào số đó để mở bảng xem các lá Ý chí (rê chuột vào từng lá để xem chi tiết bên phải).
- Nhiều kỹ năng mạnh yêu cầu **trả N Ý chí** (đưa lá Ý chí vào **Khu bỏ bài**) để kích hoạt.

### 3. Trình tự một lượt đấu & 7 pha trên thanh trạng thái
| Pha | Màu | Diễn biến |
|---|---|---|
| **GIAO** | Vàng | Người có quyền giao bóng đặt 1 nhân vật vào **Khu Giao bóng** để tạo điểm Tấn công mở màn. |
| **CHẶN** | Tím | Khi đối thủ **Đập bóng**, bạn được chọn **Chặn** hoặc **Đỡ**. Nếu chọn Chặn, có thể đặt tối đa **3 nhân vật** khác tên (1 Chắn giữa + tối đa 2 Chắn biên) sao cho tổng điểm Chặn `>=` điểm Đập. Chặn thành công trả về `0` điểm công (hoặc giá trị `[Chặn đứng (N)]` nếu có). |
| **RÚT** | Xanh ngọc | Khi chọn **Đỡ** (hoặc đón cú Giao bóng), bạn tự động rút 1 lá và có thể dùng lá Sự kiện `[Rút bài]`. |
| **ĐỠ** | Xanh dương | Đặt 1 nhân vật vào **Khu Đỡ bóng** sao cho điểm Đỡ `>=` điểm Tấn công của đối thủ. |
| **CHUYỀN** | Xanh lá | Đặt 1 nhân vật (khác tên nhân vật vừa Đỡ — luật *Chạm liên tiếp / Same-Touch*) vào **Khu Chuyền bóng**. |
| **ĐẬP** | Đỏ | Đặt 1 nhân vật (khác tên nhân vật vừa Chuyền) vào **Khu Đập bóng**. Tổng điểm Tấn công = **điểm Chuyền + điểm Đập** (+ thưởng kỹ năng). |
| **KẾT** | Cam | Kết thúc lượt và chuyển bóng sang sân đối thủ. |

> **Lưu ý quan trọng về lá Sự kiện (Event):**
> Trong các pha **Giao / Đỡ / Chuyền / Đập / Chặn**, mỗi pha gồm 2 bước: **đặt nhân vật lên sân trước** (kỹ năng `[Ra sân]` kích hoạt), sau đó ở bước tự do **mới dùng lá Sự kiện** của pha đó. Riêng pha **Rút bài** có thể dùng `[Rút bài]` ngay.

### 4. Thao tác & Phím tắt
- **Đánh bài**: kéo-thả lá bài từ tay lên khu vực tương ứng trên sân (hoặc bấm trực tiếp vào lá bài sáng viền).
- **Thao tác mượt**: đánh bài bằng click hoặc kéo-thả; thẻ Sự kiện kích hoạt ngay khi đánh xuống kèm hiệu ứng **Banner Cut-in** chạy ngang sân.
- **Xem chi tiết thẻ**: rê chuột vào bất kỳ lá nào trên tay, trên sân, trong Ý chí, Khu bỏ bài hoặc hộp thoại chọn bài để xem ảnh lớn và kỹ năng Việt hóa ở cột bên phải.
- **Phím tắt**:
  - `1`: **Chốt pha** (Chốt Giao / Đỡ / Chuyền / Đập / Chặn) hoặc chọn ô số 1 trong hộp thoại giữa sân.
  - `2`: **Thua set** (xác nhận 2 bước: bấm lần 1 hiện nút đỏ **Bấm lại để chốt thua**, bấm lần 2 mới chốt) hoặc chọn ô số 2 trong hộp thoại giữa sân.
  - `Enter`: Xác nhận trong hộp thoại chọn bài.
  - `Esc`: Đóng bảng xem khu vực / tạm ẩn hộp thoại để nhìn sân.

### 5. Chơi Online cùng bạn bè
1. Từ Menu chính, chọn **PLAY → CHƠI ONLINE** để mở cửa sổ **Phòng đấu Online** (tự kết nối sẵn máy chủ Cloudflare miễn phí).
2. **Người tạo phòng**: đặt tên phòng, chọn **Công khai / Riêng tư**, đặt mật khẩu (nếu muốn) rồi bấm **+ TẠO PHÒNG**, gửi **mã phòng** cho bạn bè.
3. **Người vào phòng**: tìm phòng công khai hoặc nhập mã phòng (+ mật khẩu nếu có) để vào, đổi bộ bài nếu cần, bấm **Sẵn sàng** và trò chuyện trực tiếp trong khung chat phòng chờ trước khi chủ phòng bấm **Bắt đầu trận đấu**.

### 6. Xây dựng bộ bài (Deck Builder)
- Vào **XÂY DỰNG BỘ BÀI** từ Menu chính để lọc thẻ theo **Set**, **Trường**, **Loại thẻ** hoặc tìm theo tên/kỹ năng.
- Quy tắc bộ bài: đủ **40 lá**, tối đa **8 lá Sự kiện**, **không giới hạn** số bản sao cùng 1 lá.
- Hỗ trợ tạo mới, chỉnh sửa, lưu nhiều bộ bài và xóa cả bộ bài có sẵn.

---

## Cấu trúc mã nguồn & Tự build

- `desktop-web/` — Giao diện, Auto-Skill Engine (`engine/vobaca-engine.js`, `engine/skill-defs.js`), Bot AI (`engine/bot-ai.js`), SFX (`engine/sound-fx.js`) và dữ liệu 344 thẻ bài (`assets/vobaca-en/`).
- `src-tauri/` — Mã nguồn đóng gói app Windows `.exe` (Tauri 2 / Rust).
- `cloudflare-worker/` — Máy chủ Online miễn phí trên Cloudflare Workers + SQLite Durable Objects.
- `scripts/` — Script đồng bộ thẻ, Việt hóa và kiểm thử tự động (`scripts/test-engine.mjs`).

```powershell
# Chạy kiểm thử engine & 30 trận Bot-vs-Bot
node scripts/test-engine.mjs

# Tự build bản Windows .exe (yêu cầu Rust + Cargo)
cd src-tauri
cargo build --release
```
