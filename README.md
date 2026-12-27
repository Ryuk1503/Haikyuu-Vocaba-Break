# HAIKYU!! VOBACA!! BREAK — Desktop & Online Tabletop

Bản làm lại hoàn toàn của **Haikyu!! Card Game** theo đúng luật và bộ thẻ chính thức **HAIKYU!! VOBACA!! BREAK** (344 lá bài, 231 lá có kỹ năng tự động đã Việt hóa đầy đủ), hỗ trợ **chơi với Bot AI**, **đấu Online miễn phí qua Cloudflare Workers** và đóng gói thành **app Windows `.exe`** độc lập bằng Tauri 2.

## Tính năng chính

- **344 lá bài Vobaca!! Break chính thức** (Starter Decks Karasuno, Nekoma, Inarizaki + các bộ Booster HV-P01, HV-P02, Promo).
- **100% Việt hóa kỹ năng & tên Sự kiện**, tô màu trực quan theo từng khu vực/pha, in đậm tên thẻ cụ thể, rút gọn mốc điều kiện (`X-`, `Y+`) và chú giải từ khóa `[Chặn đứng]`, `[Chạm tay chặn]`, `[Bỏ nhỏ]`, `[Chuyền hai bỏ nhỏ]`, `[Đập chạm tay ra ngoài]`, `[Bước một chuẩn]`.
- **Auto-Skill Engine chuẩn luật**:
  - Pha Đổi bài khởi đầu (Mulligan), chọn tên thẻ đôi (Duo), tung đồng xu, chọn chỉ số, chọn nhánh (tự làm tối nhánh không đủ điều kiện), xem & tìm bài trong Bộ bài / Khu bỏ bài.
  - Trình tự 2 bước mỗi pha (đặt nhân vật trước, chơi Sự kiện ở bước tự do sau), luật Khu Chặn gộp tối đa 3 người & 1 cụm Ý chí chung, giữ nguyên sân và Ý chí giữa các set, kéo lại bài về tay trước khi chốt lượt.
- **Bot AI thông minh**: biết tính thưởng kỹ năng & chi phí Ý chí/Bỏ bài, phối hợp cặp Chuyền + Đập, cân nhắc Chặn hay Đỡ để sống sót.
- **Chơi Online miễn phí**: tự động kết nối máy chủ Cloudflare Workers + Durable Objects (`https://haikyuu-vobaca-break.dungcogion21.workers.dev`), tạo/vào phòng theo mã phòng và đồng bộ thời gian thực.
- **Deck Builder**: lọc theo Set, Trường, Loại thẻ, không giới hạn số bản sao cùng 1 lá (40 lá, tối đa 8 Sự kiện), hỗ trợ lưu và xóa cả bộ bài có sẵn.
- **Trải nghiệm mượt mà**: kéo-thả bài 60fps, hiệu ứng bay bóng chuyền & đối đầu chỉ số, âm thanh phản hồi (SFX), phím tắt `1` (Chốt lượt) và `2` (Thua set xác nhận 2 bước).

## Cách chơi

### 1. Chơi trực tiếp trên Windows (`.exe`)
- Tải file **`haikyuu-vobaca-break.exe`** trong mục **Releases** của repo này và chạy trực tiếp (không cần cài đặt).

### 2. Chơi trên trình duyệt (Web / GitHub Pages)
- Nếu bật GitHub Pages cho repo (workflow `.github/workflows/pages.yml`), có thể mở trực tiếp tại:
  `https://ryuk1503.github.io/Haikyuu-Card-Game/`

## Cấu trúc dự án

- `desktop-web/` — Giao diện, engine Auto-Skill (`engine/vobaca-engine.js`, `engine/skill-defs.js`), Bot AI (`engine/bot-ai.js`), âm thanh (`engine/sound-fx.js`) và dữ liệu/hình ảnh 344 lá bài (`assets/vobaca-en/`).
- `src-tauri/` — Mã nguồn đóng gói app Windows `.exe` bằng Tauri 2 (Rust).
- `cloudflare-worker/` — Máy chủ online miễn phí chạy trên Cloudflare Workers + SQLite Durable Objects.
- `scripts/` — Script đồng bộ dữ liệu thẻ, áp dụng bản dịch tiếng Việt và chạy bộ kiểm thử tự động (`scripts/test-engine.mjs`).

## Tự build từ mã nguồn

```powershell
# Kiểm thử engine & 30 trận Bot-vs-Bot
node scripts/test-engine.mjs

# Build file .exe (cần Rust + Cargo)
cd src-tauri
cargo build --release
# File đầu ra: src-tauri/target/release/haikyuu-vobaca-break.exe
```
