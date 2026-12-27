/**
 * HAIKYU!! VOBACA!! BREAK — 16 Curated Bot Decklists (40 cards each, <= 8 Events)
 * Grounded in the official HV-P01 + HV-P02 + HV-D01..D03 + HV-PR card pool.
 * Organized into 4 progressive strength tiers for Free Play & Knockout Tournament:
 *   Tier C (Starter / Vòng loại) -> Tier B (Tứ kết) -> Tier A (Bán kết) -> Tier S (Chung kết Meta)
 */

export const BOT_TIER_META = {
  C: { label: 'BẬC C · KHỞI ĐỘNG', short: 'C', rank: 1 },
  B: { label: 'BẬC B · NÂNG CAO', short: 'B', rank: 2 },
  A: { label: 'BẬC A · CẬN META', short: 'A', rank: 3 },
  S: { label: 'BẬC S · VÔ ĐỊCH', short: 'S', rank: 4 },
};

export const BOT_DECKS = [
  // =========================================================================
  // TIER C — STARTER & BUDGET (4 DECKS)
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
    id: 'bot_c_nohebi_guests',
    name: 'Liên quân Nohebi & Khách mời',
    school: 'Nohebi',
    tier: 'C',
    style: 'Nohebi kết hợp Tsubakihara, Johzenji & Kakugawa',
    cards: {
      'HV-P01-071-EN-UC': 4, 'HV-P02-073-EN-UC': 4, 'HV-P02-074-EN-C': 4,
      'HV-P02-075-EN-C': 4, 'HV-P01-069-EN-C': 4, 'HV-P02-071-EN-C': 4,
      'HV-P01-061-EN-C': 4, 'HV-P01-060-EN-C': 4, 'HV-P02-099-EN-UC': 4,
      'HV-P01-092-EN-UC': 4,
    },
  },

  // =========================================================================
  // TIER B — ADVANCED ARCHETYPES (4 DECKS)
  // =========================================================================
  {
    id: 'bot_b_date_tech_wall',
    name: 'Date Tech · Bức Tường Sắt',
    school: 'Date Tech',
    tier: 'B',
    style: 'Chuyên Chặn bóng 3 người & Stuffed khóa công',
    cards: {
      'HV-P02-036-EN-SR': 3, 'HV-P02-037-EN-R': 3, 'HV-P02-038-EN-SR': 3,
      'HV-P02-039-EN-R': 3, 'HV-P02-040-EN-UC': 4, 'HV-P02-041-EN-C': 4,
      'HV-P02-042-EN-C': 3, 'HV-P02-043-EN-C': 3, 'HV-P02-044-EN-C': 3,
      'HV-P02-045-EN-C': 3, 'HV-P02-090-EN-C': 4, 'HV-P02-093-EN-UC': 4,
    },
  },
  {
    id: 'bot_b_fukurodani_bokuto',
    name: 'Fukurodani · Ý Chí Lẻ Bokuto',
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
    id: 'bot_b_karasuno_serve_block',
    name: 'Karasuno · Giao & Chặn (Tsukki-Yama)',
    school: 'Karasuno',
    tier: 'B',
    style: 'Tsukishima Stuffed 6 kết hợp Yamaguchi giao phá chuyền',
    cards: {
      'HV-P01-008-EN-R': 4, 'HV-P02-003-EN-SR': 3, 'HV-P01-009-EN-C': 3,
      'HV-P01-010-EN-R': 4, 'HV-P02-004-EN-SR': 3, 'HV-P01-011-EN-UC': 4,
      'HV-P01-014-EN-UC': 3, 'HV-P01-015-EN-C': 4, 'HV-P02-013-EN-UC': 2,
      'HV-P01-012-EN-C': 2, 'HV-P01-079-EN-C': 4, 'HV-PR-050-EN-P': 2,
      'HV-P01-075-EN-C': 2,
    },
  },
  {
    id: 'bot_b_all_stars_mixed',
    name: 'All-Stars · Đa Trường (Hoshiumi & Sakusa)',
    school: 'Kamomedai',
    tier: 'B',
    style: '4+ trường kích hoạt Hoshiumi, Sakusa & Chấp nhận thách đấu',
    cards: {
      'HV-P01-066-EN-R': 4, 'HV-P01-067-EN-UC': 4, 'HV-P01-068-EN-R': 4,
      'HV-P02-069-EN-C': 3, 'HV-P02-070-EN-C': 4, 'HV-P01-069-EN-C': 4,
      'HV-P01-071-EN-UC': 3, 'HV-P01-061-EN-C': 3, 'HV-P01-060-EN-C': 3,
      'HV-P01-092-EN-UC': 4, 'HV-P01-093-EN-UC': 4,
    },
  },

  // =========================================================================
  // TIER A — HIGH-TIER CONTENDERS (4 DECKS)
  // =========================================================================
  {
    id: 'bot_a_aoba_johsai_control',
    name: 'Aoba Johsai · Phá Tay Oikawa',
    school: 'Aoba Johsai',
    tier: 'A',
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
    name: 'Nekoma · Kết Nối Bền Bỉ',
    school: 'Nekoma',
    tier: 'A',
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
    name: 'Inarizaki · 6 Tên Khu Bỏ Bài',
    school: 'Inarizaki',
    tier: 'A',
    style: 'Đẩy nhanh 6 tên Khu bỏ bài kích Suna, Aran & Osamu PR',
    cards: {
      'HV-P02-017-EN-UC': 4, 'HV-P02-018-EN-C': 3, 'HV-PR-048-EN-P': 4,
      'HV-P02-024-EN-R': 3, 'HV-P02-027-EN-R': 4, 'HV-P02-029-EN-UC': 4,
      'HV-P02-030-EN-C': 2, 'HV-P02-032-EN-C': 2, 'HV-P02-033-EN-C': 2,
      'HV-P02-034-EN-C': 4, 'HV-P02-084-EN-C': 4, 'HV-P02-089-EN-R': 4,
    },
  },
  {
    id: 'bot_a_karasuno_tanaka_burst',
    name: 'Karasuno · Pháo Kích Tanaka',
    school: 'Karasuno',
    tier: 'A',
    style: 'Tanaka R + Ultra-Sharp Cut Shot + Nishinoya & Daichi phòng thủ cứng',
    cards: {
      'HV-P02-007-EN-R': 4, 'HV-P02-008-EN-C': 3, 'HV-P01-012-EN-C': 3,
      'HV-P01-006-EN-SR': 4, 'HV-P01-007-EN-UC': 4, 'HV-P01-011-EN-UC': 4,
      'HV-P02-005-EN-R': 3, 'HV-P01-014-EN-UC': 3, 'HV-P02-010-EN-C': 2,
      'HV-P01-003-EN-R': 2, 'HV-P02-082-EN-R': 4, 'HV-P01-077-EN-C': 4,
    },
  },

  // =========================================================================
  // TIER S — CHAMPIONSHIP META BOSSES (4 DECKS)
  // =========================================================================
  {
    id: 'bot_s_karasuno_freak_quick',
    name: 'Karasuno · Freak Quick Vô Địch',
    school: 'Karasuno',
    tier: 'S',
    style: 'Hinata SR/R + Kageyama SR + Slide Attack & Four Set áp đảo',
    cards: {
      'HV-P01-002-EN-SR': 4, 'HV-P01-003-EN-R': 4, 'HV-P01-004-EN-UT': 2,
      'HV-P01-006-EN-SR': 4, 'HV-P01-007-EN-UC': 4, 'HV-P01-011-EN-UC': 4,
      'HV-P01-014-EN-UC': 4, 'HV-P01-008-EN-R': 3, 'HV-P02-003-EN-SR': 3,
      'HV-D01-012-EN-D': 4, 'HV-P01-078-EN-R': 4,
    },
  },
  {
    id: 'bot_s_shiratorizawa_ushijima',
    name: 'Shiratorizawa · Đại Pháo Ushijima',
    school: 'Shiratorizawa',
    tier: 'S',
    style: 'Ushijima SR/R sức công hủy diệt + Tendo Stuffed 8 + Shirabu',
    cards: {
      'HV-P02-046-EN-SR': 4, 'HV-P01-056-EN-R': 4, 'HV-P02-047-EN-UC': 3,
      'HV-P02-050-EN-UC': 4, 'HV-P02-055-EN-C': 4, 'HV-P02-048-EN-R': 3,
      'HV-PR-046-EN-P': 3, 'HV-P02-053-EN-C': 4, 'HV-P02-051-EN-UC': 3,
      'HV-P02-096-EN-UC': 3, 'HV-P02-097-EN-C': 3, 'HV-PR-052-EN-P': 2,
    },
  },
  {
    id: 'bot_s_inarizaki_twins_meta',
    name: 'Inarizaki · Song Sinh PERFECTO!',
    school: 'Inarizaki',
    tier: 'S',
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
    name: 'Nekoma · Tường Mèo Tối Thượng',
    school: 'Nekoma',
    tier: 'S',
    style: 'Kuroo SR + Kenma SR + Lev R/D02 + Yaku & Shibayama phòng ngự toàn diện',
    cards: {
      'HV-P01-018-EN-SR': 4, 'HV-P01-019-EN-UC': 4, 'HV-P01-021-EN-SR': 4,
      'HV-P01-022-EN-R': 3, 'HV-P01-023-EN-R': 4, 'HV-P01-024-EN-C': 3,
      'HV-P01-025-EN-R': 4, 'HV-D02-004-EN-D': 3, 'HV-PR-023-EN-P': 3,
      'HV-P01-082-EN-R': 4, 'HV-D02-011-EN-D': 2, 'HV-PR-030-EN-P': 2,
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
