/**
 * HAIKYU!! VOBACA!! BREAK — 21 Curated Bot Decklists (40 cards each, <= 8 Events)
 * Rebalanced for the 4-Pack Meta (HV-P01 + HV-P02 + HV-P03 + HV-P04 + HV-D01..D03 + HV-PR).
 * Legacy Set 1-2 powerhouses are downgraded to match Set 3-4 power creep; outdated filler decks removed.
 *   Tier C (5 decks: Starter & Legacy) -> Tier B (6 decks) -> Tier A (6 decks) -> Tier S (4 Set 3-4 Meta Bosses)
 */

export const BOT_TIER_META = {
  C: { label: 'BẬC C · KHỞI ĐỘNG', short: 'C', rank: 1 },
  B: { label: 'BẬC B · NÂNG CAO', short: 'B', rank: 2 },
  A: { label: 'BẬC A · CẬN META', short: 'A', rank: 3 },
  S: { label: 'BẬC S · META MÙA 4', short: 'S', rank: 4 },
};

export const BOT_DECKS = [
  // =========================================================================
  // TIER C — STARTER & LEGACY SET 1-2 (5 DECKS)
  // =========================================================================
  {
    id: 'bot_c_karasuno_starter',
    name: 'Karasuno Starter (HV-D01)',
    school: 'Karasuno',
    tier: 'C',
    style: 'Bộ khởi đầu Karasuno cân bằng',
    cards: {
      'HV-D01-001-EN-D': 4, 'HV-D01-002-EN-D': 4, 'HV-D01-003-EN-D': 4,
      'HV-D01-004-EN-D': 3, 'HV-D01-005-EN-D': 3, 'HV-D01-006-EN-D': 3,
      'HV-D01-007-EN-D': 2, 'HV-D01-008-EN-D': 3, 'HV-D01-009-EN-D': 3,
      'HV-D01-010-EN-D': 3, 'HV-D01-011-EN-D': 4, 'HV-D01-012-EN-D': 4,
    },
  },
  {
    id: 'bot_c_nekoma_starter',
    name: 'Nekoma Starter (HV-D02)',
    school: 'Nekoma',
    tier: 'C',
    style: 'Bộ khởi đầu Nekoma phòng thủ chắc',
    cards: {
      'HV-D02-001-EN-D': 4, 'HV-D02-002-EN-D': 4, 'HV-D02-003-EN-D': 4,
      'HV-D02-004-EN-D': 3, 'HV-D02-005-EN-D': 3, 'HV-D02-006-EN-D': 3,
      'HV-D02-007-EN-D': 3, 'HV-D02-008-EN-D': 3, 'HV-D02-009-EN-D': 3,
      'HV-D02-010-EN-D': 2, 'HV-D02-011-EN-D': 4, 'HV-D02-012-EN-D': 4,
    },
  },
  {
    id: 'bot_c_inarizaki_starter',
    name: 'Inarizaki Starter (HV-D03)',
    school: 'Inarizaki',
    tier: 'C',
    style: 'Bộ khởi đầu Inarizaki song sinh Miya',
    cards: {
      'HV-D03-001-EN-D': 4, 'HV-D03-002-EN-D': 4, 'HV-D03-003-EN-D': 3,
      'HV-D03-004-EN-D': 3, 'HV-D03-005-EN-D': 3, 'HV-D03-006-EN-D': 3,
      'HV-D03-007-EN-D': 3, 'HV-D03-008-EN-D': 3, 'HV-D03-009-EN-D': 2,
      'HV-D03-010-EN-D': 2, 'HV-D03-011-EN-D': 2, 'HV-D03-012-EN-D': 4,
      'HV-D03-013-EN-D': 4,
    },
  },
  {
    id: 'bot_b_date_tech_wall',
    name: 'Date Tech · Bức Tường Sắt (HV-P02)',
    school: 'Date Tech',
    tier: 'C',
    style: 'Chuyên Chặn bóng 3 người & Chặn đứng mùa cũ',
    cards: {
      'HV-P02-036-EN-SR': 3, 'HV-P02-037-EN-R': 3, 'HV-P02-038-EN-SR': 3,
      'HV-P02-039-EN-R': 3, 'HV-P02-040-EN-UC': 4, 'HV-P02-041-EN-C': 4,
      'HV-P02-042-EN-C': 3, 'HV-P02-043-EN-C': 3, 'HV-P02-044-EN-C': 3,
      'HV-P02-045-EN-C': 3, 'HV-P02-090-EN-C': 4, 'HV-P02-093-EN-UC': 4,
    },
  },
  {
    id: 'bot_b_karasuno_serve_block',
    name: 'Karasuno · Giao & Chặn (HV-P01/02)',
    school: 'Karasuno',
    tier: 'C',
    style: 'Tsukishima Chặn đứng 6 kết hợp Yamaguchi giao phá chuyền',
    cards: {
      'HV-P01-008-EN-R': 4, 'HV-P02-003-EN-SR': 3, 'HV-P01-009-EN-C': 3,
      'HV-P01-010-EN-R': 4, 'HV-P02-004-EN-SR': 3, 'HV-P01-011-EN-UC': 4,
      'HV-P01-014-EN-UC': 3, 'HV-P01-015-EN-C': 4, 'HV-P02-013-EN-UC': 2,
      'HV-P01-012-EN-C': 2, 'HV-P01-079-EN-C': 4, 'HV-PR-050-EN-P': 2,
      'HV-P01-075-EN-C': 2,
    },
  },

  // =========================================================================
  // TIER B — ADVANCED ARCHETYPES & DOWNGRADED SET 1-2 (6 DECKS)
  // =========================================================================
  {
    id: 'bot_b_fukurodani_bokuto',
    name: 'Fukurodani · Ý Chí Lẻ Bokuto (HV-P01)',
    school: 'Fukurodani',
    tier: 'B',
    style: 'Tích Ý chí lẻ kích Bokuto SR +5 Công bùng nổ',
    cards: {
      'HV-P01-043-EN-SR': 4, 'HV-P01-044-EN-UC': 3, 'HV-P02-065-EN-C': 3,
      'HV-P01-045-EN-R': 4, 'HV-P01-046-EN-UC': 4, 'HV-P01-047-EN-UC': 3,
      'HV-P01-048-EN-C': 3, 'HV-P01-050-EN-C': 4, 'HV-P01-051-EN-C': 2,
      'HV-P01-052-EN-C': 2, 'HV-P01-089-EN-C': 2, 'HV-P01-091-EN-C': 3,
      'HV-PR-031-EN-P': 3,
    },
  },
  {
    id: 'bot_a_aoba_johsai_control',
    name: 'Aoba Johsai · Phá Tay Oikawa (HV-P01/02)',
    school: 'Aoba Johsai',
    tier: 'B',
    style: 'Oikawa SR + Kyotani ép bỏ bài, đè nhịp đối thủ',
    cards: {
      'HV-P01-033-EN-SR': 4, 'HV-P01-034-EN-UC': 3, 'HV-P02-056-EN-R': 3,
      'HV-P01-035-EN-R': 4, 'HV-P02-057-EN-UC': 2, 'HV-P01-038-EN-C': 4,
      'HV-P01-039-EN-C': 4, 'HV-P01-041-EN-UC': 2, 'HV-P01-042-EN-UC': 3,
      'HV-PR-025-EN-P': 3, 'HV-P01-087-EN-C': 4, 'HV-P01-088-EN-C': 2,
      'HV-PR-051-EN-P': 2,
    },
  },
  {
    id: 'bot_a_nekoma_connected',
    name: 'Nekoma · Kết Nối Bền Bỉ (HV-P01)',
    school: 'Nekoma',
    tier: 'B',
    style: 'Kenma gọi Lev từ Ý chí, Yaku & Staying Connected đỡ 7 điểm',
    cards: {
      'HV-P01-018-EN-SR': 3, 'HV-P01-019-EN-UC': 4, 'HV-P01-021-EN-SR': 3,
      'HV-P01-022-EN-R': 3, 'HV-P01-023-EN-R': 4, 'HV-P01-024-EN-C': 3,
      'HV-P01-025-EN-R': 4, 'HV-P01-026-EN-C': 3, 'HV-P01-027-EN-UC': 3,
      'HV-P01-029-EN-UC': 2, 'HV-P01-082-EN-R': 4, 'HV-P01-084-EN-C': 4,
    },
  },
  {
    id: 'bot_a_inarizaki_drop6',
    name: 'Inarizaki · 6 Tên Khu Bỏ Bài (HV-P02)',
    school: 'Inarizaki',
    tier: 'B',
    style: 'Đẩy nhanh 6 tên Khu bỏ bài kích Suna, Aran & Osamu PR',
    cards: {
      'HV-P02-017-EN-UC': 4, 'HV-P02-018-EN-C': 3, 'HV-PR-048-EN-P': 4,
      'HV-P02-024-EN-R': 3, 'HV-P02-027-EN-R': 4, 'HV-P02-029-EN-UC': 4,
      'HV-P02-030-EN-C': 2, 'HV-P02-032-EN-C': 2, 'HV-P02-033-EN-C': 2,
      'HV-P02-034-EN-C': 4, 'HV-P02-084-EN-C': 4, 'HV-P02-089-EN-R': 4,
    },
  },
  {
    id: 'bot_b_kakugawa_hyakuzawa',
    name: 'Kakugawa · Gã Khổng Lồ 2m (HV-P04)',
    school: 'Kakugawa',
    tier: 'B',
    style: 'Trả Ý chí Hyakuzawa không kỹ năng để nổ +7 Đập cùng Komaki & Makado',
    cards: {
      'HV-P04-032-S': 4, 'HV-P04-033-N': 8, 'HV-P04-034-R': 6,
      'HV-P04-035-R': 4, 'HV-P04-036-N': 4, 'HV-P04-037-N': 3,
      'HV-P04-038-N': 3, 'HV-P04-090-R': 3, 'HV-P04-091-N': 3,
      'HV-P04-092-N': 2,
    },
  },
  {
    id: 'bot_b_johzenji_playground',
    name: 'Johzenji · Bóng Chuyền Tự Do (HV-P04)',
    school: 'Johzenji',
    tier: 'B',
    style: 'Terushima & Higashiyama xả đỉnh bộ bài kích Đập +8 / Bỏ nhỏ 7, Hana tái chế deck',
    cards: {
      'HV-P04-039-S': 4, 'HV-P04-040-N': 4, 'HV-P04-041-R': 4,
      'HV-P04-042-R': 6, 'HV-P04-043-N': 4, 'HV-P04-044-N': 5,
      'HV-P04-045-N': 5, 'HV-P04-093-R': 2, 'HV-P04-094-N': 3,
      'HV-P04-095-N': 3,
    },
  },

  // =========================================================================
  // TIER A — HIGH-TIER CONTENDERS & FORMER SET 1-2 KINGS (6 DECKS)
  // =========================================================================
  {
    id: 'bot_s_karasuno_freak_quick',
    name: 'Karasuno · Freak Quick (HV-P01)',
    school: 'Karasuno',
    tier: 'A',
    style: 'Hinata SR/R + Kageyama SR + Slide Attack & Four Set',
    cards: {
      'HV-P01-002-EN-SR': 4, 'HV-P01-003-EN-R': 4, 'HV-P01-004-EN-UT': 2,
      'HV-P01-006-EN-SR': 4, 'HV-P01-007-EN-UC': 4, 'HV-P01-011-EN-UC': 4,
      'HV-P01-014-EN-UC': 4, 'HV-P01-008-EN-R': 3, 'HV-P02-003-EN-SR': 3,
      'HV-D01-012-EN-D': 4, 'HV-P01-078-EN-R': 4,
    },
  },
  {
    id: 'bot_s_shiratorizawa_ushijima',
    name: 'Shiratorizawa · Đại Pháo Ushijima (HV-P02)',
    school: 'Shiratorizawa',
    tier: 'A',
    style: 'Ushijima SR/R sức công hủy diệt + Tendo Chặn đứng 8 + Shirabu',
    cards: {
      'HV-P02-046-EN-SR': 4, 'HV-P01-056-EN-R': 4, 'HV-P02-047-EN-UC': 3,
      'HV-P02-050-EN-UC': 4, 'HV-P02-055-EN-C': 4, 'HV-P02-048-EN-R': 3,
      'HV-PR-046-EN-P': 3, 'HV-P02-053-EN-C': 4, 'HV-P02-051-EN-UC': 3,
      'HV-P02-096-EN-UC': 3, 'HV-P02-097-EN-C': 3, 'HV-PR-052-EN-P': 2,
    },
  },
  {
    id: 'bot_s_inarizaki_twins_meta',
    name: 'Inarizaki · Song Sinh PERFECTO! (HV-P02)',
    school: 'Inarizaki',
    tier: 'A',
    style: 'Atsumu SR + Osamu SR + PERFECTO! & Reverse!! cấm Event Chặn',
    cards: {
      'HV-P02-016-EN-SR': 4, 'HV-P01-063-EN-C': 4, 'HV-P02-020-EN-SR': 4,
      'HV-P02-021-EN-UC': 3, 'HV-P02-077-EN-UT': 3, 'HV-P02-024-EN-R': 4,
      'HV-P02-027-EN-R': 3, 'HV-P02-034-EN-C': 4, 'HV-P02-030-EN-C': 3,
      'HV-P02-087-EN-R': 4, 'HV-P02-088-EN-C': 4,
    },
  },
  {
    id: 'bot_s_nekoma_iron_cat',
    name: 'Nekoma · Tường Mèo Tối Thượng (HV-P01)',
    school: 'Nekoma',
    tier: 'A',
    style: 'Kuroo SR + Kenma SR + Lev R/D02 + Yaku & Shibayama phòng ngự toàn diện',
    cards: {
      'HV-P01-018-EN-SR': 4, 'HV-P01-019-EN-UC': 4, 'HV-P01-021-EN-SR': 4,
      'HV-P01-022-EN-R': 3, 'HV-P01-023-EN-R': 4, 'HV-P01-024-EN-C': 3,
      'HV-P01-025-EN-R': 4, 'HV-D02-004-EN-D': 3, 'HV-PR-023-EN-P': 3,
      'HV-P01-082-EN-R': 4, 'HV-D02-011-EN-D': 2, 'HV-PR-030-EN-P': 2,
    },
  },
  {
    id: 'bot_a_wakutani_little_giant',
    name: 'Wakutani South · Người Khổng Lồ Tí Hon (HV-P04)',
    school: 'Wakutani South',
    tier: 'A',
    style: 'Takeru Nakashima Đập chạm tay ra ngoài + Ý chí Wakunan đỡ cứng 6 điểm',
    cards: {
      'HV-P04-046-S': 4, 'HV-P04-047-N': 4, 'HV-P04-048-R': 4,
      'HV-P04-049-R': 4, 'HV-P04-050-N': 8, 'HV-P04-051-N': 4,
      'HV-P04-052-N': 4, 'HV-P04-096-R': 2, 'HV-P04-097-N': 3,
      'HV-P04-098-N': 3,
    },
  },
  {
    id: 'bot_a_miyagi_pseudo_youth',
    name: 'Tập Huấn Miyagi · Pseudo-Youth (HV-P03/04)',
    school: 'Pseudo-Youth',
    tier: 'A',
    style: 'Hinata Nhặt bóng nạp Khu Sự kiện 6-8 lá kích Tsukishima, Goshiki & Hyakuzawa',
    cards: {
      'HV-P03-001-I': 4, 'HV-P03-003-S': 3, 'HV-P03-005-S': 2,
      'HV-P03-007-I': 3, 'HV-P03-009-S': 4, 'HV-P03-010-N': 4,
      'HV-P03-011-I': 3, 'HV-P03-016-S': 4, 'HV-P03-017-N': 2,
      'HV-P04-074-S': 3, 'HV-P03-079-N': 2, 'HV-P03-081-R': 3,
      'HV-P03-082-R': 3,
    },
  },

  // =========================================================================
  // TIER S — SEASON 4 CHAMPIONSHIP META BOSSES (4 DECKS)
  // =========================================================================
  {
    id: 'bot_s_youth_national',
    name: 'Youth · Tuyển Quốc Gia (HV-P03/04)',
    school: 'Youth',
    tier: 'S',
    style: 'Hoshiumi + BOOM! 10đ, Kageyama & Komori Đập hàng sau 9đ bất tử, Sakusa nạp Sự kiện',
    cards: {
      'HV-P03-023-I': 4, 'HV-P03-024-S': 4, 'HV-P04-076-R': 3,
      'HV-P03-020-I': 4, 'HV-P04-075-R': 4, 'HV-P03-021-I': 3,
      'HV-P04-077-S': 4, 'HV-P03-027-R': 2, 'HV-P03-028-S': 2,
      'HV-P03-030-R': 2, 'HV-P03-085-S': 3, 'HV-P03-083-N': 3,
      'HV-P03-084-N': 2,
    },
  },
  {
    id: 'bot_s_karasuno_sync_attack',
    name: 'Karasuno · Tấn Công Đồng Loạt (HV-P04)',
    school: 'Karasuno',
    tier: 'S',
    style: 'Sugawara Tấn công đồng loạt +3, Hai Chuyền hai & Kageyama gọi Hinata từ Khu bỏ bài',
    cards: {
      'HV-P04-001-S': 4, 'HV-P04-002-S': 4, 'HV-P04-075-R': 2,
      'HV-P04-011-I': 4, 'HV-P04-010-H': 2, 'HV-P04-009-I': 4,
      'HV-P04-013-I': 3, 'HV-P04-005-R': 3, 'HV-P04-006-N': 3,
      'HV-P04-003-N': 3, 'HV-P04-082-S': 3, 'HV-P04-083-N': 2,
      'HV-P04-084-R': 3,
    },
  },
  {
    id: 'bot_s_aoba_johsai_sense',
    name: 'Aoba Johsai · Tài Năng & Cảm Quan (HV-P04)',
    school: 'Aoba Johsai',
    tier: 'S',
    style: 'Oikawa kéo Iwaizumi từ Ý chí + khóa Chặn 1 người 8+ Đập & Hanamaki Bước một chuẩn',
    cards: {
      'HV-P04-016-I': 4, 'HV-P04-018-N': 4, 'HV-P04-015-H': 2,
      'HV-P04-020-I': 4, 'HV-P04-021-R': 4, 'HV-P04-022-N': 3,
      'HV-P04-023-S': 3, 'HV-P04-025-S': 4, 'HV-P04-029-R': 4,
      'HV-P04-085-N': 2, 'HV-P04-087-S': 2, 'HV-P04-088-S': 2,
      'HV-P04-089-N': 2,
    },
  },
  {
    id: 'bot_s_inarizaki_spot_on',
    name: 'Inarizaki · Đúng Vị Trí, Đúng Góc Độ (HV-P03/04)',
    school: 'Inarizaki',
    tier: 'S',
    style: 'Atsumu Giao 6 + Đúng vị trí tìm PERFECTO!, Kita khiên chống giảm & Suna chắn biên',
    cards: {
      'HV-P03-039-S': 3, 'HV-P04-068-S': 3, 'HV-P03-040-R': 4,
      'HV-P03-041-S': 4, 'HV-P04-069-N': 3, 'HV-P03-044-R': 4,
      'HV-P04-070-I': 4, 'HV-P03-045-S': 4, 'HV-P03-046-N': 3,
      'HV-P04-099-S': 3, 'HV-P02-087-EN-R': 3, 'HV-P03-091-S': 2,
    },
  },
];

export function getBotDeckById(id) {
  return BOT_DECKS.find((d) => d.id === id) || null;
}

export function getBotDecksByTier(tier) {
  return BOT_DECKS.filter((d) => d.tier === tier);
}

export function pickRandomBotDeck({ tier = null, excludeIds = [], excludeSchool = null } = {}) {
  const exSet = new Set(excludeIds);
  let pool = BOT_DECKS.filter((d) => (!tier || d.tier === tier) && !exSet.has(d.id));
  if (excludeSchool) {
    const diffSchool = pool.filter((d) => d.school !== excludeSchool);
    if (diffSchool.length > 0) pool = diffSchool;
  }
  if (pool.length === 0) {
    pool = tier ? getBotDecksByTier(tier) : BOT_DECKS;
  }
  return pool[Math.floor(Math.random() * pool.length)];
}
