# HAIKYU!! VOBACA!! BREAK — Architecture & Dependency Map

> **BẮT BUỘC ĐỌC TRƯỚC KHI SỬA CODE.**
> File này mô tả cấu trúc hệ thống, luồng dữ liệu, các bất biến quan trọng và **bảng liên đới** (sửa A → phải kiểm tra B, C) để tránh sinh lỗi dây chuyền.

---

## 1. Bản đồ Module & File

### Frontend (`desktop-web/`) — dùng chung cho Web (GitHub Pages) và Desktop (Tauri `.exe`)
| File | Vai trò chính |
| :--- | :--- |
| `desktop-web/index.html` | Toàn bộ khung DOM: Main Menu, Match Court, Full-screen Screens (Cửa hàng + Mở Pack, Túi đồ), Modals (Auth, Bot Setup + Tournament, Deck Builder, Events Hub: 7-Day Check-In + Daily Quests + Sự kiện Đặc biệt Đôi Cánh Quạ 2 tab chéo, Online Room, Settings, Update Check). |
| `desktop-web/styles.css` | Giao diện anime tối/cam (`#ff6a00`). **Quy ước UI**: không dùng `border-left` trang trí kiểu gạch dọc. |
| `desktop-web/app.js` | Controller trung tâm (`VobacaDesktopApp`): auth/session, sync account D1, lobby, deck builder/import, shop/craft/dismantle, events/daily quests, tournament UI, match rendering, prompt UI, online WebSocket client. |
| `desktop-web/assets/vobaca-en/cards.json` | **Nguồn dữ liệu thẻ duy nhất của client** (639 lá: `HV-D01..D03`, `HV-P01..P04`, `HV-PR`). Mỗi lá có `cardId`, `cardNo`, `name`, `school`, `grade`, `pos`, `serve/block/receive/toss/attack`, `skill`, `skillVi`, `artwork` (WebP). |

### Game Engine & AI (`desktop-web/engine/`)
| File | Vai trò chính |
| :--- | :--- |
| `vobaca-engine.js` | State machine luật chơi chuẩn Takara Tomy (`VobacaEngine`): mulligan, các pha (`serve / block / receive / set / attack / draw`), tính điểm, đẩy Ý chí (`promoteTopGuts`), `checkConditions`, `canPayCosts`, `payCostsAndRun`, `commitCostSelection`, `executeEffects`, `commitEffectCardPick`, `activeDebuffs`, `turnAuras`, `matchStats`. |
| `skill-defs.js` | Bộ biên dịch kỹ năng từ text tiếng Anh (`HV-P01`, `HV-P02`, `HV-D01..D03`, `HV-PR`) → cấu trúc `{ trigger, conditions, playConditions, subCostConds, costs, effects, optional }`. Ghép thêm bản dịch tay cho Set 3 & Set 4. |
| `hvp03-skills.js` | Định nghĩa kỹ năng thủ công cho Set 3 (`HV-P03`). |
| `hvp04-skills.js` | Định nghĩa kỹ năng thủ công cho Set 4 (`HV-P04`). |
| `bot-ai.js` | AI điều khiển Bot (`chooseBotAction`, `estimateSkillBonus`). Đọc `engine.skillMap`, đánh giá chi phí & xử lý mọi loại `pendingPrompt` (`confirm`, `choice`, `selectCards` với `sameArea / eachArea / order_bottom`). |
| `bot-decks.js` | Pool 21 bộ bài Bot chuẩn Meta Mùa 4 (`C: 5, B: 6, A: 6, S: 4`), mỗi bộ đúng 40 lá, ≤ 8 Sự kiện. |
| `tournament.js` | Quản lý giải đấu 8 đội (`TournamentManager`): lưu/đọc localStorage, tạo nhánh C→B/A→S, cập nhật kết quả (`qf → sf → final / third → finished`). |
| `shop-system.js` | Định nghĩa các Pack (`HV-P01..P04`, `HV-PR`), tỷ lệ rơi/bụi/giá, mở pack animation data, lịch điểm danh 7 ngày, hydrate kết quả pack từ server. |
| `sound-fx.js` | Hiệu ứng âm thanh Web Audio API (click, lật bài, xé pack, thắng/thua). |

### Backend Server (`cloudflare-worker/src/`) — Cloudflare Workers + D1 + Durable Objects
| File | Vai trò chính |
| :--- | :--- |
| `index.js` | Entrypoint Worker: CORS, routing `/api/*` sang `account-api.js`, WebSocket phòng đấu Online (`/ws/:roomId`, Durable Object `GameRoom`). |
| `account-api.js` | Toàn bộ API server-authoritative: `/api/auth/*`, `/api/account/me`, `/api/account/profile`, `/api/account/checkin`, `/api/account/match-reward`, `/api/account/daily-quest/*`, `/api/account/event/*`, `/api/account/inventory/open`, `/api/shop/*`, `/api/admin/*`. D1 DB `haikyuu-vobaca-db`. |
| `card-catalog.js` | Danh mục 639 thẻ phía server (dùng để roll pack, tính bụi chế tạo/tách, chống hack F12). **Phải đồng bộ 100% `cardId` với `cards.json`.** |

### Desktop Wrapper (`src-tauri/`) & Test (`scripts/`)
| Đường dẫn | Vai trò chính |
| :--- | :--- |
| `src-tauri/` | Tauri 2 wrapper đóng gói `desktop-web/` thành 1 file duy nhất `D:\01_Work\01_Code\01_Projects\Haikyuu Card Game\Haikyuu Vocaba Break!.exe`. |
| `scripts/test-engine.mjs` | Bộ test tự động kiểm tra biên dịch 457 kỹ năng, luật chơi cốt lõi, Set 3–4 auto-skills và 50 trận giả lập Bot-vs-Bot. |

---

## 2. Ma trận Liên đới (Sửa A → PHẢI kiểm tra B, C)

| Khi bạn sửa... | BẮT BUỘC kiểm tra & đồng bộ | Lỗi thường gặp nếu bỏ sót |
| :--- | :--- | :--- |
| **Thêm / sửa loại `cost.type` mới** trong `skill-defs.js` / `hvp03` / `hvp04` | 1. `vobaca-engine.js`: `canPayCosts`, `payCostsAndRun`, `commitCostSelection`<br>2. `bot-ai.js`: `estimateSkillBonus` & bộ xử lý prompt `selectCards` | Crash như `scope.map is not a function`, hoặc Bot đánh giá sai / kẹt prompt. |
| **Thêm / sửa loại `effect.type`, `cond.type`, `debuff.type`** | 1. `vobaca-engine.js`: `executeEffects` / `checkConditions` / `commitEffectCardPick` / `onNonDrawCardAdded`<br>2. `scripts/test-engine.mjs` | Thẻ biên dịch ra effect nhưng engine bỏ qua âm thầm. |
| **Sửa Event có hiệu ứng miễn phí + kỹ năng phụ trả phí** (`requiresSubCost`) | 1. `skill-defs.js`: `splitByIfSegments` phải tách mệnh đề `"you may ... to use the following skill"`<br>2. `vobaca-engine.js`: nhánh `play_event` chạy `freeEffects` **TRƯỚC**, rồi hỏi `confirm` cho `paidEffects` | Mất rút lá thứ 2, hoặc ép trả phí trước khi rút lá đầu. |
| **Sửa prompt mới trong `vobaca-engine.js`** (`kind` / `op` / `areaTabs` / `eachArea` / `order_bottom`) | 1. `app.js`: render UI prompt tương ứng<br>2. `bot-ai.js`: `chooseBotAction` xử lý prompt tương ứng | Người chơi bấm được nhưng Bot bị treo vô hạn. |
| **Sửa / thêm / xóa Deck Bot** trong `bot-decks.js` | 1. `tournament.js` (không hardcode `deckId`, đủ deck cho 4 bậc C/B/A/S)<br>2. `app.js` (nhãn dropdown số lượng deck)<br>3. Chạy giả lập Bot-vs-Bot từng deck mới | Deck thừa/thiếu 40 lá, >8 Event, hoặc đụng lỗi AI của lá mới. |
| **Sửa state Account / Meta (`customDecks`, `tournament`, `selectedDeckId`, `deletedPresets`)** trong `app.js` | 1. Mọi lời gọi `syncAccountMetaToServer()` phải đi qua `_metaSyncInFlight`<br>2. Mọi API trả về `r.account` gọi `applyServerAccount(r.account)` phải tôn trọng `_metaSyncInFlight` (hoặc chain sau `syncAccountMetaToServer()`) | **Race condition rollback**: đánh xong Tứ kết bị đá ngược lại Tứ kết, hoặc vừa lưu deck bị hoàn tác. |
| **Sửa tài nguyên / Shop / Nhiệm vụ / Điểm danh / Phần thưởng** | 1. `cloudflare-worker/src/account-api.js` (logic thật ở server)<br>2. `desktop-web/engine/shop-system.js` + `app.js` (UI hiển thị)<br>3. Deploy Cloudflare Worker trước hoặc cùng lúc với client | Client và Server lệch coin/bụi/nhiệm vụ. |
| **Thêm Set thẻ mới hoặc sửa `cardId` / `rarity` / `pack`** | 1. `desktop-web/assets/vobaca-en/cards.json`<br>2. `cloudflare-worker/src/card-catalog.js` (đồng bộ + deploy Worker)<br>3. `desktop-web/engine/shop-system.js` + `skill-defs.js` | Server báo thẻ không tồn tại khi chế tạo/mở pack. |
| **Xóa / đổi tên ID HTML** trong `index.html` | Tìm toàn bộ `getElementById` / `querySelector` liên quan trong `app.js` | Null-ref hoặc nút mất tác dụng. |

---

## 3. Các Bất biến Hệ thống (Invariants — Không được phá vỡ)

1. **Server-Authoritative Economy**: Coin, Bụi, Bộ sưu tập, Điểm danh 7 ngày, Nhiệm vụ hằng ngày & Pack bí ẩn đều được tính và xác thực trên Cloudflare Worker + D1. Client chỉ render và gửi action, không tự cộng tài nguyên.
2. **Chống Rollback Meta (`_metaSyncInFlight`)**:
   - `syncAccountMetaToServer()` luôn trả về Promise và tăng/giảm `this._metaSyncInFlight`.
   - `applyServerAccount(account, { forceMeta = false })` **không ghi đè** `customDecks / deletedPresetIds / selectedDeckId / activeTournament` khi `!forceMeta && this._metaSyncInFlight > 0`. Chỉ truyền `forceMeta: true` khi đăng nhập / khởi động (`/api/account/me`, `/api/auth/login`, `/api/auth/register`).
   - Khi kết thúc trận Giải đấu (`showMatchResultModal`), **luôn chờ** `syncAccountMetaToServer()` hoàn tất rồi mới gọi `/api/account/match-reward`.
3. **Thứ tự giải quyết Sự kiện có Sub-Cost**: Luôn thực thi `freeEffects` trước (Rút bài, +điểm...) → kiểm tra `subCostConds` + `canPayCosts` → hiện bảng `confirm` tùy chọn cho `paidEffects` (truyền `customDef` để không chạy lặp lại `freeEffects`).
4. **Luật Đẩy Ý chí (`promoteTopGuts`)**: Khi nhân vật đang đứng trên sân rời khu vực (Back Attack, về tay, vào Khu bỏ bài), lá Ý chí trên cùng bên dưới tự trồi lên làm nhân vật đang đứng **nhưng KHÔNG kích hoạt `[Ra sân]`** và không kế thừa buff cũ.
5. **Quy ước ngôn ngữ & đóng gói**:
   - Giữ nguyên thuật ngữ `Youth` (không dịch thành Tuyển Trẻ).
   - Chuẩn thuật ngữ Việt: `[Chạm tay chặn]`, `[Đập chạm tay ra ngoài]`, `[Bước một chuẩn]`, `có thể dùng ở pha [...]`, `trên cùng bộ bài`.
   - Chỉ giữ 1 file thực thi ở thư mục gốc dự án: `D:\01_Work\01_Code\01_Projects\Haikyuu Card Game\Haikyuu Vocaba Break!.exe`.

---

## 4. Quy trình Kiểm chứng & Triển khai

### Kiểm tra sau khi sửa code
```powershell
cd "D:\01_Work\01_Code\01_Projects\Haikyuu Card Game"
node --check desktop-web/app.js
node --check desktop-web/engine/vobaca-engine.js
node --check desktop-web/engine/skill-defs.js
node --check desktop-web/engine/bot-ai.js
node scripts/test-engine.mjs
```

### Build Desktop `.exe` (chỉ khi cần cập nhật bản cài đặt / Release)
```powershell
cd "D:\01_Work\01_Code\01_Projects\Haikyuu Card Game\src-tauri"
cargo build --release
Copy-Item -Force "target\release\haikyuu-vobaca-break.exe" "D:\01_Work\01_Code\01_Projects\Haikyuu Card Game\Haikyuu Vocaba Break!.exe"
```

### Deploy Backend Cloudflare Worker (khi có sửa trong `cloudflare-worker/src/`)
- Bundle `src/index.js` bằng `esbuild` (`--external:cloudflare:workers --external:./card-catalog.js`) và upload lên Worker `haikyuu-vobaca-break` (Account `c32ebef0a7f58886d8af6d43db045551`), giữ nguyên hoặc cập nhật kèm module `card-catalog.js`.
