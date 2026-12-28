/**
 * HAIKYU!! VOBACA!! BREAK — Complete Structured Auto-Skill Definitions for Set 3 (HV-P03)
 * All 65 unique skilled card numbers (106 total cards including Parallels) with exact
 * triggers, conditions, costs, effects, auras, and next-turn debuffs.
 */

const HVP03_DEFS = {
  'HV-P03-001': {
    trigger: { kind: 'hand_trap', phases: ['attack'], oncePerTurn: true, dest: 'event' },
    conditions: [{ type: 'all_school', school: 'Pseudo-Youth' }],
    costs: [{ type: 'self_to_event' }],
    effects: [
      {
        type: 'choose_branch',
        branches: [
          { id: 'branch_0', en: 'Draw 1 card.', effects: [{ type: 'draw', count: 1 }] },
          {
            id: 'branch_1',
            en: 'If there are 6 or more cards in your Event Area, add up to 1 character card from your Drop Area to your hand.',
            conds: [{ type: 'own_event_ge', count: 6 }],
            effects: [{ type: 'recover_drop', count: 1, cardType: 'character' }],
          },
        ],
      },
    ],
    optional: true,
  },

  'HV-P03-003': {
    trigger: { kind: 'enter', areas: ['attack'] },
    conditions: [
      { type: 'all_school_or', schools: ['Karasuno', 'Pseudo-Youth'] },
      { type: 'own_event_ge', count: 6 },
    ],
    costs: [{ type: 'pay_guts', count: 2, scope: 'self' }],
    effects: [
      { type: 'buff_stat', target: 'self', stat: 'attack', amount: 3 },
      {
        type: 'apply_opp_debuffs',
        debuffs: [{ type: 'zone_enter_debuff', zone: 'block', stat: 'block', amount: 3, centerOnly: true, pos: null, label: 'Chắn giữa -3' }],
      },
    ],
    optional: true,
  },

  'HV-P03-005': {
    trigger: { kind: 'enter', areas: ['attack'] },
    conditions: [{ type: 'own_event_ge', count: 4 }],
    costs: [{ type: 'pay_guts', count: 2, scope: 'self' }],
    effects: [
      { type: 'buff_stat', target: 'self', stat: 'attack', amount: 2 },
      {
        type: 'apply_opp_debuffs',
        debuffs: [{ type: 'zone_enter_debuff', zone: 'any', stat: 'attack', amount: 2, centerOnly: false, pos: null, label: 'Ra sân -2 Đập' }],
      },
    ],
    optional: true,
  },

  'HV-P03-006': {
    trigger: { kind: 'enter', areas: ['block'] },
    conditions: [{ type: 'opp_offense_ge', value: 4 }],
    costs: [],
    effects: [{ type: 'keyword', keyword: 'deflection', value: 2 }],
    optional: true,
  },

  'HV-P03-007': {
    trigger: { kind: 'enter', areas: ['receive'] },
    conditions: [
      { type: 'all_school_or', schools: ['Aoba Johsai', 'Pseudo-Youth'] },
      { type: 'own_event_ge', count: 4 },
    ],
    costs: [{ type: 'pay_guts', count: 3, scope: 'self' }],
    effects: [
      { type: 'draw', count: 1 },
      { type: 'buff_stat', target: 'self', stat: 'receive', amount: 3, conds: [{ type: 'own_event_ge', count: 6 }] },
    ],
    optional: true,
  },

  'HV-P03-009': {
    trigger: { kind: 'enter', areas: ['set'] },
    conditions: [{ type: 'own_event_ge', count: 4 }],
    costs: [{ type: 'pay_guts', count: 2, scope: 'self' }],
    effects: [
      { type: 'buff_stat', target: 'self', stat: 'toss', amount: 2 },
      {
        type: 'apply_opp_debuffs',
        conds: [{ type: 'own_event_ge', count: 6 }],
        debuffs: [{ type: 'nullify_deflection', label: 'Vô hiệu hóa [Chạm tay chặn]' }],
      },
    ],
    optional: true,
  },

  'HV-P03-011': {
    trigger: { kind: 'hand_trap', phases: ['receive'] },
    conditions: [
      { type: 'all_school_or', schools: ['Shiratorizawa', 'Pseudo-Youth'] },
      { type: 'own_event_ge', count: 4 },
    ],
    costs: [{ type: 'discard_self' }],
    effects: [{ type: 'enter_self_from_drop', zone: 'receive', buffStat: 'receive', buffAmount: 4 }],
    optional: true,
  },

  'HV-P03-013': {
    trigger: { kind: 'hand_trap', phases: ['attack'], oncePerTurn: true, dest: 'event' },
    conditions: [{ type: 'all_school', school: 'Pseudo-Youth' }],
    costs: [{ type: 'self_to_event' }],
    effects: [{ type: 'peek_top_add', count: 2, cardType: 'character' }],
    optional: true,
  },

  'HV-P03-014': {
    trigger: { kind: 'hand_trap', phases: ['attack'], oncePerTurn: true, dest: 'event' },
    conditions: [{ type: 'all_school', school: 'Pseudo-Youth' }],
    costs: [{ type: 'self_to_event' }],
    effects: [{ type: 'peek_top_add', count: 3, cardType: 'event', addAll: true }],
    optional: true,
  },

  'HV-P03-016': {
    trigger: { kind: 'watch_enter', watchArea: 'set', selfArea: 'receive' },
    conditions: [{ type: 'all_school_or', schools: ['Kakugawa', 'Pseudo-Youth'] }],
    costs: [{ type: 'pay_guts', count: 1, scope: 'self' }],
    effects: [
      { type: 'bounce_self_to_hand' },
      { type: 'add_turn_aura', cardName: 'Yudai Hyakuzawa', stat: 'attack', amount: 2 },
    ],
    optional: true,
  },

  'HV-P03-020': {
    trigger: { kind: 'watch_enter', watchArea: 'attack', selfArea: 'receive', minOrigAttack: 3 },
    conditions: [],
    costs: [{ type: 'drop_own_event', count: 1, school: 'Youth' }],
    effects: [
      { type: 'back_attack', value: 4 },
      { type: 'protect_my_offense_next_turn' },
    ],
    optional: true,
  },

  'HV-P03-021': {
    trigger: { kind: 'enter', areas: ['set'] },
    conditions: [],
    costs: [{ type: 'pay_guts', count: 3, scope: 'self' }],
    effects: [
      { type: 'buff_stat', target: 'self', stat: 'toss', amount: 2 },
      { type: 'recover_drop', count: 1, school: 'Youth', cardType: 'event', discardAfterIfAdded: 1 },
    ],
    optional: true,
  },

  'HV-P03-023': {
    trigger: { kind: 'enter', areas: ['block', 'receive', 'attack'] },
    conditions: [{ type: 'all_school', school: 'Youth' }],
    costs: [{ type: 'drop_own_event', count: 1, school: 'Youth' }],
    effects: [{ type: 'choose_param_buff', target: 'self', amount: 3 }],
    optional: true,
  },

  'HV-P03-026': {
    trigger: { kind: 'enter', areas: ['block'] },
    conditions: [],
    costs: [{ type: 'drop_own_event', count: 1, school: 'Youth' }],
    effects: [{ type: 'buff_stat', target: 'self', stat: 'block', amount: 2 }],
    optional: true,
  },

  'HV-P03-028': {
    trigger: { kind: 'watch_enter', watchArea: 'set', selfArea: 'receive', watchSchool: 'Youth' },
    conditions: [],
    costs: [{ type: 'guts_on_top_self', zone: 'receive', cardName: 'Tobio Kageyama' }],
    effects: [{ type: 'add_turn_aura', byBackAttackOnly: true, stat: 'attack', amount: 1 }],
    optional: true,
  },

  'HV-P03-030': {
    trigger: { kind: 'enter', areas: ['block'] },
    conditions: [
      { type: 'all_school', school: 'Youth' },
      { type: 'opp_offense_ge', value: 8 },
    ],
    costs: [],
    effects: [
      { type: 'add_turn_aura', zone: 'receive', stat: 'receive', amount: 2 },
      { type: 'end_block_to_draw' },
    ],
    optional: true,
  },

  'HV-P03-031': {
    trigger: { kind: 'enter', areas: ['set'] },
    conditions: [],
    costs: [{ type: 'pay_guts', count: 2, scope: 'self' }],
    effects: [
      {
        type: 'buff_stat',
        target: 'self',
        stat: 'toss',
        amount: 2,
        conds: [{ type: 'paid_all_match', school: 'Nekoma', pos: 'S' }],
      },
      {
        type: 'peek_top_add',
        count: 3,
        schools: ['Nekoma', 'Nekoma Jr. High'],
        cardType: 'event',
        conds: [{ type: 'paid_all_match', school: 'Nekoma', pos: 'S' }],
      },
    ],
    optional: true,
  },

  'HV-P03-033': {
    trigger: { kind: 'watch_enter', watchArea: 'attack', selfArea: 'serve', watchSchool: 'Nekoma' },
    conditions: [],
    costs: [{ type: 'pay_guts', count: 1, scope: 'self' }],
    effects: [{ type: 'back_attack', value: 4 }],
    optional: true,
  },

  'HV-P03-035': {
    trigger: { kind: 'enter', areas: ['receive'] },
    conditions: [],
    costs: [{ type: 'pay_guts', count: 3, scope: 'self' }],
    effects: [
      { type: 'draw', count: 1 },
      { type: 'buff_stat', target: 'self', stat: 'receive', amount: 2 },
    ],
    optional: true,
  },

  'HV-P03-036': {
    trigger: { kind: 'enter', areas: ['block'] },
    conditions: [{ type: 'opp_offense_ge', value: 4 }],
    costs: [],
    effects: [{ type: 'keyword', keyword: 'deflection', value: 2 }],
    optional: true,
  },

  'HV-P03-038': {
    trigger: { kind: 'enter', areas: ['block'] },
    conditions: [],
    costs: [{ type: 'discard_hand', count: 1, school: 'Nekoma' }],
    effects: [
      { type: 'buff_stat', target: 'self', stat: 'block', amount: 3 },
      { type: 'buff_stat', target: 'self', stat: 'block', amount: 2, conds: [{ type: 'opp_hand_le', count: 2 }] },
    ],
    optional: true,
  },

  'HV-P03-039': {
    trigger: { kind: 'watch_event', selfArea: 'serve', phase: 'serve', eventSchool: 'Inarizaki' },
    conditions: [],
    costs: [{ type: 'drop_own_event', count: 2, school: 'Inarizaki', phase: 'serve' }],
    effects: [{ type: 'buff_stat', target: 'self', stat: 'serve', amount: 1 }],
    optional: true,
  },

  'HV-P03-041': {
    trigger: { kind: 'enter', areas: ['attack'] },
    conditions: [
      { type: 'entered_by_any_skill' },
      { type: 'hand_le', count: 3 },
    ],
    costs: [],
    effects: [
      { type: 'buff_stat', target: 'self', stat: 'attack', amount: 2 },
      { type: 'protect_self_stats', stat: 'all' },
    ],
    optional: false,
  },

  'HV-P03-044': {
    trigger: { kind: 'watch_enter', watchArea: 'block', selfArea: 'attack', watchSchool: 'Inarizaki' },
    conditions: [],
    costs: [{ type: 'discard_hand', count: 1 }],
    effects: [{ type: 'move_self_to_block' }],
    optional: true,
  },

  'HV-P03-045': {
    trigger: { kind: 'enter', areas: ['receive', 'attack'] },
    conditions: [],
    costs: [{ type: 'discard_hand', count: 1, school: 'Inarizaki' }],
    effects: [{ type: 'choose_param_buff', target: 'self', amount: 2 }],
    optional: true,
  },

  'HV-P03-046': {
    trigger: { kind: 'enter', areas: ['receive'] },
    conditions: [],
    costs: [],
    effects: [
      { type: 'draw', count: 1, conds: [{ type: 'opp_serve_le', value: 2 }] },
      { type: 'buff_stat', target: 'self', stat: 'receive', amount: 2, conds: [{ type: 'opp_serve_ge', value: 6 }] },
    ],
    optional: false,
  },

  'HV-P03-047': {
    trigger: { kind: 'watch_event', selfArea: 'set', phase: 'attack' },
    conditions: [],
    costs: [],
    effects: [{ type: 'buff_stat_capped', target: 'self', stat: 'toss', amount: 1, maxStat: 3 }],
    optional: false,
  },

  'HV-P03-051': {
    trigger: { kind: 'enter', areas: ['receive'] },
    conditions: [],
    costs: [{ type: 'pay_guts', count: 2, scope: 'self' }],
    effects: [
      { type: 'buff_stat', target: 'self', stat: 'receive', amount: 2, conds: [{ type: 'paid_all_match', school: 'Karasuno' }] },
      {
        type: 'reduce_incoming_offense',
        amount: 3,
        onlyAttack: true,
        conds: [
          { type: 'paid_all_match', school: 'Karasuno' },
          { type: 'opp_zone_orig_stat', zone: 'attack', stat: 'attack', value: 0 },
        ],
      },
    ],
    optional: true,
  },

  'HV-P03-052': {
    trigger: { kind: 'enter', areas: ['serve'] },
    conditions: [],
    costs: [{ type: 'hand_to_deck_bottom', count: 1 }],
    effects: [
      { type: 'draw', count: 1 },
      { type: 'buff_stat', target: 'self', stat: 'serve', amount: 5 },
    ],
    optional: true,
  },

  'HV-P03-053': {
    trigger: { kind: 'enter', areas: ['attack'] },
    conditions: [{ type: 'zone_char_name', zone: 'set', names: ['Tobio Kageyama'] }],
    costs: [{ type: 'pay_guts', count: 3, scope: 'self' }],
    effects: [
      { type: 'buff_stat', target: 'self', stat: 'attack', amount: 3 },
      {
        type: 'apply_opp_debuffs',
        debuffs: [
          { type: 'nullify_stuffed', label: 'Vô hiệu hóa [Chặn đứng]' },
          { type: 'zone_enter_debuff', zone: 'block', stat: 'block', amount: 4, centerOnly: true, pos: null, label: 'Chắn giữa -4' },
        ],
      },
    ],
    optional: true,
  },

  'HV-P03-054': {
    trigger: { kind: 'enter', areas: ['serve'] },
    conditions: [],
    costs: [],
    effects: [
      {
        type: 'apply_opp_debuffs',
        debuffs: [{ type: 'zone_enter_set_stat', zone: 'set', pos: 'S', fromHandOnly: true, stat: 'toss', value: 1, label: 'Chuyền S đối thủ = 1' }],
      },
    ],
    optional: false,
  },

  'HV-P03-056': {
    trigger: { kind: 'hand_trap', phases: ['attack'], oncePerTurn: true },
    conditions: [],
    costs: [{ type: 'discard_self' }],
    effects: [{ type: 'recover_drop', count: 1, school: 'Karasuno', grade: '3rd-Year', cardType: 'character' }],
    optional: true,
  },

  'HV-P03-057': {
    trigger: { kind: 'hand_trap', phases: ['draw'], allowBeforePlay: true },
    conditions: [],
    costs: [{ type: 'discard_self' }],
    effects: [{ type: 'add_turn_aura', school: 'Karasuno', grades: ['2nd-Year', '3rd-Year'], stat: 'receive', amount: 2, protectStats: true }],
    optional: true,
  },

  'HV-P03-061': {
    trigger: { kind: 'enter', areas: ['serve', 'attack'] },
    conditions: [],
    costs: [{ type: 'discard_hand', count: 1, cardName: 'Kotaro Bokuto' }],
    effects: [
      { type: 'draw', count: 1 },
      { type: 'choose_param_buff', target: 'self', amount: 3 },
    ],
    optional: true,
  },

  'HV-P03-063': {
    trigger: { kind: 'enter', areas: ['serve'] },
    conditions: [],
    costs: [],
    effects: [
      {
        type: 'mill_top_if_match',
        school: 'Date Tech',
        cardType: 'character',
        onMatch: [
          { type: 'buff_stat', target: 'self', stat: 'serve', amount: 3 },
          { type: 'apply_opp_debuffs', debuffs: [{ type: 'ban_event_phase', phase: 'attack', label: 'Cấm Sự kiện [Đập]' }] },
        ],
      },
    ],
    optional: false,
  },

  'HV-P03-064': {
    trigger: { kind: 'enter', areas: ['block'] },
    conditions: [],
    costs: [{ type: 'discard_hand', count: 2, school: 'Date Tech' }],
    effects: [
      { type: 'draw', count: 1 },
      { type: 'buff_stat', target: 'self', stat: 'block', amount: 4 },
      { type: 'protect_self_stats', stat: 'block' },
    ],
    optional: true,
  },

  'HV-P03-067': {
    trigger: { kind: 'enter', areas: ['receive'] },
    conditions: [],
    costs: [{ type: 'pay_guts', count: 2, scope: 'self' }],
    effects: [
      { type: 'buff_stat', target: 'self', stat: 'receive', amount: 4 },
      {
        type: 'optional_sub_skill',
        conds: [{ type: 'opp_zone_orig_stat_le', zone: 'attack', stat: 'attack', value: 1 }],
        costs: [{ type: 'send_block_to_drop', school: 'Shiratorizawa' }],
        effects: [{ type: 'reduce_incoming_offense', amount: 2, onlyAttack: true }],
        promptText: 'Bỏ 1 nhân vật Shiratorizawa ở Khu Chặn bóng để giảm -2 điểm Đập bóng của đối thủ?',
      },
    ],
    optional: true,
  },

  'HV-P03-069': {
    trigger: { kind: 'enter', areas: ['set'] },
    conditions: [],
    costs: [{ type: 'pay_guts', count: 2, scope: 'self' }],
    effects: [
      { type: 'draw', count: 1 },
      { type: 'buff_stat', target: 'self', stat: 'toss', amount: 1 },
    ],
    optional: true,
  },

  'HV-P03-071': {
    trigger: { kind: 'enter', areas: ['receive'] },
    conditions: [{ type: 'total_scores_le', count: 1 }],
    costs: [{ type: 'pay_guts', count: 3, scope: 'self' }],
    effects: [
      { type: 'buff_stat', target: 'self', stat: 'receive', amount: 2 },
      { type: 'recover_drop', count: 1, school: 'Shiratorizawa', grade: '3rd-Year', excludeName: 'Hayato Yamagata', cardType: 'character' },
    ],
    optional: true,
  },

  'HV-P03-072': {
    trigger: { kind: 'enter', areas: ['serve'] },
    conditions: [{ type: 'entered_on_school', school: 'Shiratorizawa' }],
    costs: [],
    effects: [
      { type: 'buff_stat', target: 'self', stat: 'serve', amount: 3 },
      {
        type: 'apply_opp_debuffs',
        debuffs: [{ type: 'zone_enter_debuff', zone: 'receive', stat: 'receive', amount: 1, centerOnly: false, pos: 'Li', label: 'Li đối thủ -1 Đỡ' }],
      },
    ],
    optional: false,
  },

  'HV-P03-073': {
    trigger: { kind: 'enter', areas: ['attack'] },
    conditions: [],
    costs: [{ type: 'pay_guts_each_areas', areas: ['receive', 'set', 'attack'], perArea: 2 }],
    effects: [
      { type: 'buff_stat', target: 'self', stat: 'attack', amount: 5 },
      { type: 'apply_opp_debuffs', debuffs: [{ type: 'silence_zones', zones: ['block'], label: 'Vô hiệu hóa kỹ năng Khu Chặn' }] },
    ],
    optional: true,
  },

  'HV-P03-075': {
    trigger: { kind: 'enter', areas: ['receive', 'attack'] },
    conditions: [{ type: 'zone_char_name', zone: 'set', names: ['Sakae Echigo'] }],
    costs: [{ type: 'pay_guts', count: 3, scope: 'self' }],
    effects: [{ type: 'choose_param_buff', target: 'self', amount: 3 }],
    optional: true,
  },

  'HV-P03-077': {
    kind: 'duo_name',
    trigger: 'on_play_pre',
    names: ['Shoyo Hinata', 'Yudai Hyakuzawa'],
  },

  // ========================== EVENTS (HV-P03-078 .. HV-P03-099) ==========================
  'HV-P03-078': {
    trigger: { kind: 'event', phases: ['draw'], oncePerTurn: false },
    conditions: [],
    playConditions: [],
    costs: [],
    effects: [{ type: 'peek_top_add', count: 3, schools: ['Johzenji', 'Pseudo-Youth'], cardType: 'character' }],
    optional: false,
  },

  'HV-P03-079': {
    trigger: { kind: 'event', phases: ['draw'], oncePerTurn: false },
    conditions: [],
    playConditions: [],
    costs: [],
    effects: [{ type: 'peek_top_add_chained_ballboy', count: 5 }],
    optional: false,
  },

  'HV-P03-080': {
    trigger: { kind: 'event', phases: ['draw'], oncePerTurn: false },
    conditions: [],
    playConditions: [],
    costs: [{ type: 'pay_guts_each_areas', areas: ['receive', 'set', 'attack'], perArea: 2 }],
    effects: [{ type: 'recover_event', count: 2, excludeCardNo: 'HV-P03-080' }],
    optional: true,
  },

  'HV-P03-081': {
    trigger: { kind: 'event', phases: ['block', 'receive', 'attack'], oncePerTurn: true },
    conditions: [],
    playConditions: [],
    costs: [],
    effects: [
      { type: 'draw', count: 1 },
      { type: 'choose_param_buff', target: 'active_ally', amount: 1, conds: [{ type: 'all_school', school: 'Pseudo-Youth' }] },
      { type: 'draw', count: 1, conds: [{ type: 'all_school', school: 'Pseudo-Youth' }, { type: 'own_event_ge', count: 8 }] },
    ],
    optional: false,
  },

  'HV-P03-082': {
    trigger: { kind: 'event', phases: ['receive'], oncePerTurn: false },
    conditions: [{ type: 'all_school', school: 'Pseudo-Youth' }],
    playConditions: [{ type: 'all_school', school: 'Pseudo-Youth' }],
    costs: [],
    effects: [
      { type: 'draw', count: 1 },
      { type: 'buff_stat', target: 'active_ally', stat: 'receive', amount: 1 },
      {
        type: 'add_turn_aura',
        cardName: 'Yudai Hyakuzawa',
        school: 'Pseudo-Youth',
        stat: 'attack',
        amount: 1,
        conds: [{ type: 'own_event_ge', count: 4 }],
      },
    ],
    optional: false,
  },

  'HV-P03-083': {
    trigger: { kind: 'event', phases: ['receive'], oncePerTurn: false },
    conditions: [{ type: 'all_school', school: 'Youth' }],
    playConditions: [{ type: 'all_school', school: 'Youth' }],
    costs: [],
    effects: [
      { type: 'draw', count: 1 },
      { type: 'buff_stat', target: 'active_ally', stat: 'receive', amount: 1 },
      { type: 'swap_guts_areas', zoneA: 'receive', zoneB: 'attack', school: 'Youth' },
    ],
    optional: false,
  },

  'HV-P03-084': {
    trigger: { kind: 'event', phases: ['receive'], oncePerTurn: true },
    conditions: [{ type: 'all_school', school: 'Youth' }],
    playConditions: [{ type: 'all_school', school: 'Youth' }],
    costs: [],
    effects: [
      { type: 'draw', count: 1 },
      { type: 'buff_stat', target: 'active_ally', stat: 'receive', amount: 1 },
      { type: 'buff_stat', target: 'active_ally', stat: 'receive', amount: 1, conds: [{ type: 'own_event_le', count: 2 }] },
    ],
    optional: false,
  },

  'HV-P03-085': {
    trigger: { kind: 'event', phases: ['attack'], oncePerTurn: true },
    conditions: [],
    playConditions: [],
    subCostConds: [{ type: 'zone_char_name', zone: 'attack', names: ['Korai Hoshiumi'] }],
    costs: [{ type: 'pay_guts', count: 3, scope: ['attack'] }],
    effects: [
      { type: 'draw', count: 1 },
      { type: 'buff_stat', target: 'active_ally', stat: 'attack', amount: 1, school: 'Youth' },
      { type: 'buff_stat', target: 'active_ally', stat: 'attack', amount: 2, cardName: 'Korai Hoshiumi', requiresSubCost: true },
    ],
    optional: true,
  },

  'HV-P03-086': {
    trigger: { kind: 'event', phases: ['set'], oncePerTurn: false },
    conditions: [],
    playConditions: [],
    subCostConds: [{ type: 'own_event_only_phase_ge', phase: 'attack', count: 1 }],
    costs: [{ type: 'self_event_to_deck_bottom' }],
    effects: [
      { type: 'set_stat', stat: 'toss', value: 2, requirePos: 'S' },
      { type: 'recover_event', count: 1, onlyPhase: 'attack', requiresSubCost: true },
    ],
    optional: true,
  },

  'HV-P03-087': {
    trigger: { kind: 'event', phases: ['receive', 'attack'], oncePerTurn: true },
    conditions: [{ type: 'all_school_or', schools: ['Karasuno', 'Youth'] }],
    playConditions: [{ type: 'all_school_or', schools: ['Karasuno', 'Youth'] }],
    subCostConds: [{ type: 'any_zone_char_name', zones: ['receive', 'attack'], names: ['Tobio Kageyama'] }],
    costs: [{ type: 'pay_guts', count: 6, scope: 'court' }],
    effects: [
      { type: 'draw', count: 1 },
      { type: 'buff_stat', target: 'active_ally', stat: 'attack', amount: 1 },
      { type: 'choose_param_buff', target: 'active_ally', cardName: 'Tobio Kageyama', amount: 2, requiresSubCost: true },
    ],
    optional: true,
  },

  'HV-P03-088': {
    trigger: { kind: 'event', phases: ['draw'], oncePerTurn: false },
    conditions: [{ type: 'hand_le', count: 4 }],
    playConditions: [{ type: 'hand_le', count: 4 }],
    costs: [],
    effects: [{ type: 'recover_guts_same_area_diff_names', count: 2, school: 'Nekoma', dropToDeckBottomSchool: 'Nekoma' }],
    optional: false,
  },

  'HV-P03-089': {
    trigger: { kind: 'event', phases: ['draw', 'receive'], oncePerTurn: false },
    conditions: [],
    playConditions: [],
    costs: [],
    effects: [{ type: 'recover_drop', count: 1, school: 'Nekoma', cardType: 'character' }],
    optional: false,
  },

  'HV-P03-090': {
    trigger: { kind: 'event', phases: ['draw'], oncePerTurn: true },
    conditions: [],
    playConditions: [],
    costs: [],
    effects: [{ type: 'recover_event', count: 1, cardType: 'event', excludeCardNo: 'HV-P03-090' }],
    optional: false,
  },

  'HV-P03-091': {
    trigger: { kind: 'event', phases: ['serve', 'draw'], oncePerTurn: false },
    conditions: [],
    playConditions: [],
    costs: [],
    effects: [
      { type: 'draw', count: 1 },
      {
        type: 'set_stat',
        stat: 'serve',
        value: 6,
        onlyInPhase: 'serve',
        requireZoneChar: { zone: 'serve', name: 'Atsumu Miya' },
      },
      {
        type: 'mark_event_draw_on_drop',
        onlyInPhase: 'serve',
        requireZoneChar: { zone: 'serve', name: 'Atsumu Miya' },
      },
    ],
    optional: false,
  },

  'HV-P03-092': {
    trigger: { kind: 'event', phases: ['attack'], oncePerTurn: false },
    conditions: [],
    playConditions: [],
    subCostConds: [{ type: 'zone_char_name', zone: 'attack', names: ['Rintaro Suna'] }],
    costs: [{ type: 'pay_guts', count: 2, scope: ['attack'] }],
    effects: [
      { type: 'draw', count: 1 },
      {
        type: 'apply_opp_debuffs',
        debuffs: [
          { type: 'nullify_stuffed', label: 'Vô hiệu hóa [Chặn đứng]' },
          { type: 'nullify_deflection', label: 'Vô hiệu hóa [Chạm tay chặn]' },
        ],
      },
      { type: 'buff_stat', target: 'active_ally', stat: 'attack', amount: 2, cardName: 'Rintaro Suna', requiresSubCost: true },
    ],
    optional: true,
  },

  'HV-P03-093': {
    trigger: { kind: 'event', phases: ['receive'], oncePerTurn: false },
    conditions: [],
    playConditions: [],
    costs: [],
    effects: [
      { type: 'draw', count: 1 },
      {
        type: 'choose_branch',
        branches: [
          {
            id: 'branch_0',
            en: '1 of your Inarizaki characters gets +1 Receive Point.',
            effects: [{ type: 'buff_stat', target: 'active_ally', stat: 'receive', amount: 1, school: 'Inarizaki' }],
          },
          {
            id: 'branch_1',
            en: 'Play up to 1 “Shinsuke Kita” from the Guts of your Receive Area into your Receive Area.',
            effects: [{ type: 'play_guts_to_zone', zone: 'receive', cardName: 'Shinsuke Kita', optionalPick: true }],
          },
        ],
      },
    ],
    optional: false,
  },

  'HV-P03-094': {
    trigger: { kind: 'event', phases: ['draw'], oncePerTurn: true },
    conditions: [],
    playConditions: [],
    costs: [],
    effects: [{ type: 'peek_top_add', count: 3, school: 'Karasuno', cardType: 'event', returnSelfIfAdded: true }],
    optional: false,
  },

  'HV-P03-095': {
    trigger: { kind: 'event', phases: ['attack'], oncePerTurn: false },
    conditions: [],
    playConditions: [],
    subCostConds: [{ type: 'all_school', school: 'Karasuno' }],
    costs: [{ type: 'pay_guts', count: 6, scope: 'court' }],
    effects: [
      { type: 'buff_stat', target: 'active_ally', stat: 'attack', amount: 1, school: 'Karasuno' },
      { type: 'draw', count: 2, requiresSubCost: true },
    ],
    optional: true,
  },

  'HV-P03-096': {
    trigger: { kind: 'event', phases: ['block', 'receive', 'attack'], oncePerTurn: true },
    conditions: [],
    playConditions: [],
    costs: [],
    effects: [
      { type: 'draw', count: 1 },
      { type: 'choose_param_buff', target: 'active_ally', cardName: 'Shoyo Hinata', amount: 1 },
    ],
    optional: false,
  },

  'HV-P03-097': {
    trigger: { kind: 'event', phases: ['block'], oncePerTurn: false },
    conditions: [],
    playConditions: [],
    costs: [],
    effects: [{ type: 'recover_drop', count: 2, school: 'Date Tech', cardType: 'character', distinctNames: true, discardAfterCount: 1 }],
    optional: false,
  },

  'HV-P03-098': {
    trigger: { kind: 'event', phases: ['serve', 'block'], oncePerTurn: false },
    conditions: [{ type: 'all_school', school: 'Date Tech' }],
    playConditions: [{ type: 'all_school', school: 'Date Tech' }],
    costs: [],
    effects: [
      { type: 'draw', count: 1 },
      {
        type: 'choose_branch',
        branches: [
          {
            id: 'branch_0',
            en: '1 of your characters gets +1 Block Point.',
            effects: [{ type: 'buff_stat', target: 'active_ally', stat: 'block', amount: 1 }],
          },
          {
            id: 'branch_1',
            en: 'If it is during the Serve Phase, during your opponent next turn, whenever an S character enters their Set Area from hand, it gets -1 Set Point.',
            onlyInPhase: 'serve',
            effects: [
              {
                type: 'apply_opp_debuffs',
                debuffs: [{ type: 'zone_enter_debuff', zone: 'set', pos: 'S', fromHandOnly: true, stat: 'toss', amount: 1, centerOnly: false, label: 'Chuyền S đối thủ -1' }],
              },
            ],
          },
        ],
      },
    ],
    optional: false,
  },

  'HV-P03-099': {
    trigger: { kind: 'event', phases: ['attack'], oncePerTurn: false },
    conditions: [],
    playConditions: [],
    costs: [],
    effects: [
      { type: 'draw', count: 1 },
      { type: 'buff_stat', target: 'active_ally', stat: 'attack', amount: 1, school: 'Shiratorizawa' },
      {
        type: 'mill_opp_event_chars',
        conds: [{ type: 'zone_char_name', zone: 'attack', names: ['Wakatoshi Ushijima'] }],
        bonusBuffIfCountGe: 2,
        bonusStat: 'attack',
        bonusAmount: 1,
      },
    ],
    optional: false,
  },
};

export function getHvP03SkillDef(card) {
  if (!card || !card.cardNo) return null;
  const baseNo = String(card.cardNo).replace(/-EN$/, '');
  const def = HVP03_DEFS[baseNo];
  if (!def) return null;
  if (def.kind === 'duo_name') {
    return {
      cardId: card.cardId,
      ...def,
      vi: card.skillVi || card.skill || '',
      en: card.skillEn || card.skill || '',
    };
  }
  return {
    cardId: card.cardId,
    trigger: def.trigger,
    conditions: def.conditions || [],
    playConditions: def.playConditions ?? def.conditions ?? [],
    subCostConds: def.subCostConds || [],
    costs: def.costs || [],
    effects: def.effects || [],
    optional: Boolean(def.optional),
    vi: card.skillVi || card.skill || '',
    en: card.skillEn || card.skill || '',
  };
}
