/**
 * HAIKYU!! VOBACA!! BREAK — Complete Structured Auto-Skill Definitions for Set 4 (HV-P04: Talent and Sense)
 * All 78 unique skilled card numbers with exact triggers, conditions, costs, effects, and next-turn debuffs.
 */

const HVP04_DEFS = {
  'HV-P04-001': {
    trigger: { kind: 'enter', areas: ['attack'] },
    conditions: [{ type: 'all_school', school: 'Karasuno' }],
    costs: [{ type: 'discard_hand', count: 2, school: 'Karasuno' }],
    effects: [
      { type: 'buff_stat', target: 'self', stat: 'attack', amount: 3, conds: [{ type: 'entered_by_char_name', name: 'Tobio Kageyama' }] },
      {
        type: 'apply_opp_debuffs',
        conds: [{ type: 'entered_by_char_name', name: 'Tobio Kageyama' }],
        debuffs: [{ type: 'zone_enter_debuff', zone: 'block', stat: 'block', amount: 3, centerOnly: true, pos: null, label: 'Chắn giữa -3' }],
      },
    ],
    optional: true,
  },

  'HV-P04-002': {
    trigger: { kind: 'watch_enter', watchArea: 'attack', selfArea: 'set', watchName: 'Shoyo Hinata', fromHandOnly: true },
    conditions: [],
    costs: [{ type: 'pay_guts_each_areas', areas: ['set', 'attack'], perArea: 2 }],
    effects: [
      { type: 'draw', count: 1 },
      { type: 'play_from_drop_to_zone', zone: 'attack', name: 'Shoyo Hinata', buffStat: 'attack', buffAmount: 2, enteredByName: 'Tobio Kageyama' },
    ],
    optional: true,
  },

  'HV-P04-004': {
    trigger: { kind: 'enter', areas: ['serve'] },
    conditions: [],
    costs: [],
    effects: [
      {
        type: 'apply_opp_debuffs',
        debuffs: [{ type: 'zone_enter_debuff', zone: 'receive', stat: 'receive', amount: 1, centerOnly: false, pos: 'Li', fromHandOnly: true, label: 'Li đối thủ -1 Đỡ' }],
      },
    ],
    optional: false,
  },

  'HV-P04-005': {
    trigger: { kind: 'enter', areas: ['set'] },
    conditions: [{ type: 'entered_on_school_pos', school: 'Karasuno', pos: 'S' }],
    costs: [{ type: 'pay_guts', count: 2, scope: 'self' }],
    effects: [{ type: 'buff_stat', target: 'self', stat: 'toss', amount: 3 }],
    optional: true,
  },

  'HV-P04-006': {
    trigger: { kind: 'enter', areas: ['attack'] },
    conditions: [{ type: 'opp_has_grade', grade: '2nd-Year' }],
    costs: [{ type: 'pay_guts', count: 2, scope: 'self' }],
    effects: [{ type: 'buff_stat', target: 'self', stat: 'attack', amount: 3 }],
    optional: true,
  },

  'HV-P04-007': {
    trigger: { kind: 'enter', areas: ['receive'] },
    conditions: [],
    costs: [{ type: 'pay_guts', count: 3, scope: 'self' }],
    effects: [
      {
        type: 'buff_by_paid_stat_sum',
        target: 'self',
        stat: 'receive',
        sourceStat: 'block',
        conds: [{ type: 'paid_all_school_diff_names', school: 'Karasuno' }],
      },
    ],
    optional: true,
  },

  'HV-P04-009': {
    trigger: { kind: 'enter', areas: ['receive'] },
    conditions: [],
    costs: [{ type: 'discard_hand', count: 2, school: 'Karasuno' }],
    effects: [
      { type: 'draw', count: 1 },
      { type: 'buff_stat', target: 'self', stat: 'receive', amount: 2 },
      { type: 'buff_stat', target: 'self', stat: 'receive', amount: 1, conds: [{ type: 'drop_unique_char_names_ge', school: 'Karasuno', count: 8 }] },
      { type: 'keyword', keyword: 'a_pass', value: 1, conds: [{ type: 'drop_unique_char_names_ge', school: 'Karasuno', count: 8 }] },
    ],
    optional: true,
  },

  'HV-P04-011': {
    trigger: { kind: 'watch_enter', watchArea: 'attack', selfArea: 'set', watchSchool: 'Karasuno', excludePos: 'Li', fromHandOnly: true },
    conditions: [{ type: 'own_event_le', count: 5 }],
    costs: [],
    effects: [{ type: 'keyword', keyword: 'sync_attack', value: 3, target: 'active_ally' }],
    optional: false,
  },

  'HV-P04-013': {
    trigger: { kind: 'enter', areas: ['attack'] },
    conditions: [],
    costs: [{ type: 'discard_hand', count: 1, school: 'Karasuno' }],
    effects: [
      { type: 'buff_stat', target: 'self', stat: 'attack', amount: 2 },
      {
        type: 'apply_opp_debuffs',
        conds: [{ type: 'drop_unique_char_names_ge', school: 'Karasuno', count: 8 }],
        debuffs: [{ type: 'silence_center_blocker', label: 'Vô hiệu hóa kỹ năng Chắn giữa' }],
      },
    ],
    optional: true,
  },

  'HV-P04-014': {
    trigger: { kind: 'enter', areas: ['receive'] },
    conditions: [],
    costs: [{ type: 'discard_hand', count: 1, school: 'Karasuno' }],
    effects: [
      { type: 'play_from_guts_to_zone', fromZone: 'receive', toZone: 'receive', name: 'Daichi Sawamura', buffStat: 'receive', buffAmount: 1 },
    ],
    optional: true,
  },

  'HV-P04-016': {
    trigger: { kind: 'watch_enter', watchArea: 'attack', selfArea: 'set', minOrigAttack: 3, fromHandOnly: true },
    conditions: [],
    costs: [{ type: 'pay_guts', count: 2, scope: 'self' }],
    effects: [
      {
        type: 'play_from_guts_to_zone',
        fromZone: 'any',
        toZone: 'attack',
        name: 'Hajime Iwaizumi',
        setStat: 'attack',
        setValue: 4,
        conds: [{ type: 'all_school', school: 'Aoba Johsai' }],
      },
    ],
    optional: true,
  },

  'HV-P04-018': {
    trigger: { kind: 'enter', areas: ['serve'] },
    conditions: [],
    costs: [{ type: 'pay_guts', count: 2, scope: 'self' }],
    effects: [
      { type: 'buff_stat', target: 'self', stat: 'serve', amount: 1 },
      { type: 'opp_discard_hand', count: 1, conds: [{ type: 'opp_hand_ge', count: 4 }] },
    ],
    optional: true,
  },

  'HV-P04-020': {
    trigger: { kind: 'enter', areas: ['attack'] },
    conditions: [],
    costs: [{ type: 'pay_guts', count: 3, scope: 'self' }],
    effects: [
      { type: 'buff_stat', target: 'self', stat: 'attack', amount: 4 },
      {
        type: 'apply_opp_debuffs',
        conds: [{ type: 'self_stat_ge', stat: 'attack', value: 8 }],
        debuffs: [
          { type: 'max_blockers', max: 1, label: 'Tối đa 1 Chặn' },
          { type: 'silence_hand_traps', phase: 'receive', label: 'Vô hiệu hóa kỹ năng [Pha Đỡ bóng][Trên tay]' },
        ],
      },
    ],
    optional: true,
  },

  'HV-P04-021': {
    trigger: { kind: 'on_covered', area: 'attack', coverSchool: 'Aoba Johsai' },
    conditions: [],
    costs: [],
    effects: [{ type: 'protect_covering_char_stats' }],
    optional: false,
  },

  'HV-P04-022': {
    trigger: { kind: 'watch_enter', watchArea: 'attack', selfArea: 'block', minOrigAttack: 3, fromHandOnly: true },
    conditions: [],
    costs: [{ type: 'discard_hand', count: 1, school: 'Aoba Johsai' }],
    effects: [{ type: 'move_self_to_zone', zone: 'attack', buffStat: 'attack', buffAmount: 3 }],
    optional: true,
  },

  'HV-P04-023': {
    trigger: { kind: 'enter', areas: ['block'] },
    conditions: [],
    costs: [{ type: 'hand_to_event', count: 1, school: 'Aoba Johsai', cardType: 'event' }],
    effects: [
      { type: 'draw', count: 1 },
      { type: 'buff_stat', target: 'self', stat: 'block', amount: 3 },
    ],
    optional: true,
  },

  'HV-P04-025': {
    trigger: { kind: 'enter', areas: ['receive'] },
    conditions: [{ type: 'all_school', school: 'Aoba Johsai' }],
    costs: [{ type: 'pay_guts', count: 3, scope: 'self' }],
    effects: [
      { type: 'buff_stat', target: 'self', stat: 'receive', amount: 3 },
      { type: 'keyword', keyword: 'a_pass', value: 1 },
    ],
    optional: true,
  },

  'HV-P04-028': {
    trigger: { kind: 'watch_enter', watchArea: 'attack', selfArea: 'set', watchName: 'Kentaro Kyotani' },
    conditions: [],
    costs: [{ type: 'pay_guts', count: 2, scope: 'self' }],
    effects: [
      { type: 'draw', count: 1 },
      { type: 'buff_stat', target: 'self', stat: 'toss', amount: 2 },
    ],
    optional: true,
  },

  'HV-P04-030': {
    trigger: { kind: 'enter', areas: ['attack'] },
    conditions: [{ type: 'zone_char_name', zone: 'set', names: ['Shigeru Yahaba'] }],
    costs: [
      { type: 'discard_hand', count: 1, school: 'Aoba Johsai' },
      { type: 'pay_guts', count: 2, scope: 'self' },
    ],
    effects: [{ type: 'buff_stat', target: 'self', stat: 'attack', amount: 4 }],
    optional: true,
  },

  'HV-P04-031': {
    trigger: { kind: 'hand_trap', phases: ['draw'], oncePerTurn: true },
    conditions: [{ type: 'opp_event_phases_ge', phases: ['block', 'draw', 'receive'], count: 5 }],
    costs: [{ type: 'discard_self' }],
    effects: [{ type: 'recover_event', count: 1, school: 'Aoba Johsai' }],
    optional: true,
  },

  'HV-P04-032': {
    trigger: { kind: 'enter', areas: ['attack'] },
    conditions: [{ type: 'all_school', school: 'Kakugawa' }],
    costs: [{ type: 'pay_guts', count: 3, scope: 'areas', areas: ['block', 'attack'] }],
    effects: [
      { type: 'buff_stat', target: 'self', stat: 'attack', amount: 5 },
      { type: 'buff_stat', target: 'self', stat: 'attack', amount: 2, conds: [{ type: 'paid_all_vanilla_name', name: 'Yudai Hyakuzawa' }] },
    ],
    optional: true,
  },

  'HV-P04-034': {
    trigger: { kind: 'watch_enter', watchAreas: ['block', 'attack'], selfArea: 'set', watchName: 'Yudai Hyakuzawa' },
    conditions: [{ type: 'all_school', school: 'Kakugawa' }],
    costs: [{ type: 'pay_guts', count: 2, scope: 'self' }],
    effects: [{ type: 'choose_param_buff', target: 'watched_ally', amount: 2 }],
    optional: true,
  },

  'HV-P04-037': {
    trigger: { kind: 'enter', areas: ['block'] },
    conditions: [],
    costs: [{ type: 'discard_hand', count: 1, school: 'Kakugawa' }],
    effects: [
      { type: 'recover_drop', count: 1, names: ['Yudai Hyakuzawa'] },
      { type: 'keyword', keyword: 'deflection', value: 2 },
      { type: 'ban_own_play_name_zone', name: 'Yudai Hyakuzawa', zone: 'receive' },
    ],
    optional: true,
  },

  'HV-P04-038': {
    trigger: { kind: 'watch_enter', watchArea: 'block', selfArea: 'receive', watchName: 'Yudai Hyakuzawa' },
    conditions: [],
    costs: [{ type: 'pay_guts', count: 2, scope: 'self' }],
    effects: [
      { type: 'move_self_to_block' },
      { type: 'buff_stat', target: 'ally_by_name', name: 'Yudai Hyakuzawa', stat: 'block', amount: 2 },
    ],
    optional: true,
  },

  'HV-P04-039': {
    trigger: { kind: 'enter', areas: ['attack'] },
    conditions: [],
    costs: [{ type: 'mill_top_deck', count: 3 }],
    effects: [{ type: 'mill_event_tiers', stat: 'attack', tiers: [{ min: 1, amount: 2 }, { min: 2, amount: 2 }, { min: 3, amount: 4 }] }],
    optional: true,
  },

  'HV-P04-041': {
    trigger: { kind: 'enter', areas: ['block'] },
    conditions: [{ type: 'opp_offense_ge', value: 4 }],
    costs: [],
    effects: [{ type: 'keyword', keyword: 'deflection', value: 2 }],
    optional: true,
  },

  'HV-P04-043': {
    trigger: { kind: 'enter', areas: ['attack'] },
    conditions: [],
    costs: [{ type: 'mill_top_deck', count: 3 }],
    effects: [{ type: 'mill_event_feint', exact1: 4, ge2: 7 }],
    optional: true,
  },

  'HV-P04-044': {
    trigger: { kind: 'enter', areas: ['receive'] },
    conditions: [],
    costs: [{ type: 'pay_guts_each_areas', areas: ['receive', 'set', 'attack'], perArea: 2 }],
    effects: [
      { type: 'buff_stat', target: 'self', stat: 'receive', amount: 2 },
      { type: 'recover_event_or_drop', count: 1, school: 'Johzenji', cardType: 'event', discardAfterIfAdded: 1 },
    ],
    optional: true,
  },

  'HV-P04-045': {
    trigger: { kind: 'enter', areas: ['receive'] },
    conditions: [],
    costs: [{ type: 'mill_top_deck', count: 3 }],
    effects: [{ type: 'mill_event_tiers', stat: 'receive', tiers: [{ min: 1, amount: 2 }], drawIfGe: 2, drawCount: 1 }],
    optional: true,
  },

  'HV-P04-046': {
    trigger: { kind: 'enter', areas: ['attack'] },
    conditions: [],
    costs: [{ type: 'pay_guts', count: 3, scope: 'self' }],
    effects: [
      { type: 'buff_stat', target: 'self', stat: 'attack', amount: 1 },
      { type: 'keyword', keyword: 'block_out', value: 2 },
      { type: 'draw', count: 1, conds: [{ type: 'all_school', school: 'Wakutani South' }] },
      { type: 'recover_event', count: 1, names: ['TO THE FORMER LITTLE GIANT'], conds: [{ type: 'all_school', school: 'Wakutani South' }] },
    ],
    optional: true,
  },

  'HV-P04-048': {
    trigger: { kind: 'on_covered', area: 'attack', coverSchool: 'Wakutani South', coverExcludeName: 'Shunki Kawatabi' },
    conditions: [],
    costs: [],
    effects: [
      {
        type: 'apply_opp_debuffs',
        debuffs: [{ type: 'draw_on_opp_block_orig_ge', minOrigBlock: 3, label: 'Đỡ đối thủ Chặn gốc 3+ -> rút 1' }],
      },
    ],
    optional: false,
  },

  'HV-P04-049': {
    trigger: { kind: 'enter', areas: ['receive'] },
    conditions: [],
    costs: [{ type: 'pay_guts', count: 3, scope: 'self' }],
    effects: [{ type: 'buff_stat', target: 'self', stat: 'receive', amount: 2 }],
    optional: true,
  },

  'HV-P04-050': {
    trigger: { kind: 'enter', areas: ['set'] },
    conditions: [],
    costs: [{ type: 'pay_guts', count: 3, scope: 'self' }],
    effects: [
      { type: 'buff_stat', target: 'self', stat: 'toss', amount: 1 },
      { type: 'recover_drop', count: 1, school: 'Wakutani South', cardType: 'character' },
    ],
    optional: true,
  },

  'HV-P04-051': {
    trigger: { kind: 'enter', areas: ['block'] },
    conditions: [{ type: 'opp_offense_ge', value: 4 }],
    costs: [{ type: 'mill_top_deck', count: 1 }],
    effects: [{ type: 'mill_school_keyword', school: 'Wakutani South', keyword: 'deflection', value: 3 }],
    optional: true,
  },

  'HV-P04-053': {
    trigger: { kind: 'enter', areas: ['attack'] },
    conditions: [],
    costs: [{ type: 'pay_guts', count: 2, scope: 'self' }],
    effects: [
      {
        type: 'buff_stat',
        target: 'self',
        stat: 'attack',
        amount: 3,
        conds: [
          { type: 'zone_char_name', zone: 'receive', names: ['Morisuke Yaku'] },
          { type: 'zone_char_name', zone: 'set', names: ['Nobuyuki Kai'] },
        ],
      },
    ],
    optional: true,
  },

  'HV-P04-054': {
    trigger: { kind: 'enter', areas: ['receive'] },
    conditions: [{ type: 'opp_offense_le', value: 3 }],
    costs: [],
    effects: [{ type: 'keyword', keyword: 'a_pass', value: 1 }],
    optional: false,
  },

  'HV-P04-055': {
    trigger: { kind: 'enter', areas: ['receive'] },
    conditions: [],
    costs: [{ type: 'pay_guts', count: 2, scope: 'self' }],
    effects: [
      { type: 'buff_stat', target: 'self', stat: 'receive', amount: 1 },
      { type: 'peek_top_add', count: 3, names: ['Tetsuro Kuroo', 'Nobuyuki Kai'] },
    ],
    optional: true,
  },

  'HV-P04-056': {
    trigger: { kind: 'watch_enter', watchArea: 'attack', selfArea: 'set', watchName: 'Tetsuro Kuroo' },
    conditions: [],
    costs: [{ type: 'pay_guts', count: 2, scope: 'self' }],
    effects: [
      { type: 'draw', count: 2 },
      { type: 'hand_to_deck_bottom', count: 1 },
      { type: 'buff_stat', target: 'self', stat: 'toss', amount: 1 },
    ],
    optional: true,
  },

  'HV-P04-057': {
    trigger: { kind: 'enter', areas: ['block'] },
    conditions: [{ type: 'entered_by_char_name', name: 'Kaname Moniwa' }],
    costs: [{ type: 'pay_guts', count: 3, scope: 'self' }],
    effects: [
      {
        type: 'keyword',
        keyword: 'stuffed',
        value: 8,
        conds: [
          { type: 'paid_all_match', school: 'Date Tech' },
          { type: 'block_has_names', names: ['Kaname Moniwa', 'Takehito Sasaya'] },
        ],
      },
    ],
    optional: true,
  },

  'HV-P04-058': {
    trigger: { kind: 'enter', areas: ['block'] },
    conditions: [{ type: 'no_side_blockers' }],
    costs: [{ type: 'discard_hand', count: 2, school: 'Date Tech' }],
    effects: [
      { type: 'play_side_blockers_from_drop', names: ['Yasushi Kamasaki', 'Takehito Sasaya'], enteredByName: 'Kaname Moniwa' },
    ],
    optional: true,
  },

  'HV-P04-060': {
    trigger: { kind: 'enter', areas: ['attack'] },
    conditions: [],
    costs: [
      { type: 'discard_hand', count: 1, school: 'Shiratorizawa' },
      { type: 'pay_guts', count: 2, scope: 'self' },
    ],
    effects: [
      { type: 'buff_stat', target: 'self', stat: 'attack', amount: 2 },
      {
        type: 'buff_stat',
        target: 'self',
        stat: 'attack',
        amount: 2,
        conds: [
          { type: 'zone_char_name', zone: 'receive', names: ['Reon Ohira'] },
          { type: 'zone_char_name', zone: 'set', names: ['Satori Tendo'] },
        ],
      },
    ],
    optional: true,
  },

  'HV-P04-061': {
    trigger: { kind: 'enter', areas: ['set'] },
    conditions: [],
    costs: [
      { type: 'discard_hand', count: 1, school: 'Shiratorizawa' },
      { type: 'pay_guts', count: 2, scope: 'self' },
    ],
    effects: [
      { type: 'recover_drop', count: 1, school: 'Shiratorizawa', grade: '3rd-Year' },
      { type: 'buff_stat', target: 'self', stat: 'toss', amount: 1 },
    ],
    optional: true,
  },

  'HV-P04-062': {
    trigger: { kind: 'enter', areas: ['receive'] },
    conditions: [],
    costs: [
      { type: 'discard_hand', count: 1, school: 'Shiratorizawa' },
      { type: 'pay_guts', count: 2, scope: 'self' },
    ],
    effects: [
      { type: 'buff_stat', target: 'self', stat: 'receive', amount: 2 },
      { type: 'mill_top_recover', count: 2, school: 'Shiratorizawa', grade: '3rd-Year' },
    ],
    optional: true,
  },

  'HV-P04-063': {
    trigger: { kind: 'enter', areas: ['attack'] },
    conditions: [],
    costs: [{ type: 'pay_guts', count: 3, scope: 'self' }],
    effects: [
      {
        type: 'buff_stat',
        target: 'self',
        stat: 'attack',
        amount: 7,
        conds: [{ type: 'paid_all_school_diff_names', school: 'Fukurodani', excludeName: 'Kotaro Bokuto' }],
      },
    ],
    optional: true,
  },

  'HV-P04-064': {
    trigger: { kind: 'enter', areas: ['set'] },
    conditions: [],
    costs: [{ type: 'pay_guts', count: 2, scope: 'self' }],
    effects: [
      { type: 'buff_stat', target: 'self', stat: 'toss', amount: 1 },
      { type: 'swap_hand_with_guts', school: 'Fukurodani', cardType: 'character', gutsArea: 'attack' },
    ],
    optional: true,
  },

  'HV-P04-065': {
    trigger: { kind: 'enter', areas: ['attack'] },
    conditions: [{ type: 'zone_char_name', zone: 'set', names: ['Akinori Konoha'] }],
    costs: [{ type: 'discard_hand', count: 1, school: 'Fukurodani', grade: '3rd-Year' }],
    effects: [{ type: 'buff_stat', target: 'self', stat: 'attack', amount: 4 }],
    optional: true,
  },

  'HV-P04-066': {
    trigger: { kind: 'enter', areas: ['receive'] },
    conditions: [],
    costs: [
      { type: 'discard_hand', count: 1, school: 'Fukurodani', grade: '3rd-Year' },
      { type: 'pay_guts', count: 2, scope: 'self' },
    ],
    effects: [
      { type: 'buff_stat', target: 'self', stat: 'receive', amount: 1 },
      { type: 'recover_drop', count: 1, school: 'Fukurodani', grade: '3rd-Year' },
    ],
    optional: true,
  },

  'HV-P04-067': {
    trigger: { kind: 'enter', areas: ['serve'] },
    conditions: [],
    costs: [
      { type: 'discard_hand', count: 1, school: 'Fukurodani', grade: '3rd-Year' },
      { type: 'pay_guts', count: 1, scope: 'self' },
    ],
    effects: [
      { type: 'draw', count: 2 },
      { type: 'buff_stat', target: 'self', stat: 'serve', amount: 3 },
    ],
    optional: true,
  },

  'HV-P04-068': {
    trigger: { kind: 'enter', areas: ['serve'] },
    conditions: [
      { type: 'all_school', school: 'Inarizaki' },
      { type: 'entered_on_name', name: 'Atsumu Miya' },
    ],
    costs: [],
    effects: [
      { type: 'draw', count: 1 },
      {
        type: 'apply_opp_debuffs',
        debuffs: [{ type: 'zone_enter_debuff', zone: 'set', stat: 'toss', amount: 1, centerOnly: false, pos: 'S', fromHandOnly: true, label: 'S đối thủ -1 Chuyền' }],
      },
    ],
    optional: false,
  },

  'HV-P04-070': {
    trigger: { kind: 'enter', areas: ['receive'] },
    conditions: [{ type: 'own_event_school_ge', school: 'Inarizaki', count: 3 }],
    costs: [{ type: 'discard_hand', count: 1, school: 'Inarizaki' }],
    effects: [
      { type: 'buff_stat', target: 'self', stat: 'receive', amount: 2 },
      { type: 'protect_school_stats_turn', school: 'Inarizaki' },
    ],
    optional: true,
  },

  'HV-P04-072': {
    trigger: { kind: 'hand_trap', phases: ['receive'] },
    conditions: [],
    costs: [{ type: 'discard_self' }],
    effects: [
      { type: 'buff_stat', target: 'active_ally', stat: 'receive', amount: 2, school: 'Pseudo-Youth' },
      { type: 'drop_to_deck_bottom', count: 1, school: 'Pseudo-Youth', cardType: 'character', excludeName: 'Shoyo Hinata' },
    ],
    optional: true,
  },

  'HV-P04-073': {
    trigger: { kind: 'enter', areas: ['block'] },
    conditions: [{ type: 'own_event_ge', count: 4 }],
    costs: [{ type: 'pay_guts', count: 1, scope: 'self' }],
    effects: [
      { type: 'buff_stat', target: 'self', stat: 'block', amount: 2 },
      { type: 'drop_opp_guts_by_name', name: 'Akira Kunimi', max: 3 },
    ],
    optional: true,
  },

  'HV-P04-074': {
    trigger: { kind: 'enter', areas: ['serve', 'attack'] },
    conditions: [],
    costs: [{ type: 'hand_to_event', count: 1, pos: 'Ball Boy', cardType: 'character' }],
    effects: [
      { type: 'draw', count: 1 },
      { type: 'choose_param_buff', target: 'self', amount: 2 },
    ],
    optional: true,
  },

  'HV-P04-076': {
    trigger: { kind: 'enter', areas: ['set'] },
    conditions: [],
    costs: [{ type: 'pay_guts', count: 2, scope: 'self' }],
    effects: [
      { type: 'draw', count: 1, conds: [{ type: 'paid_all_match', school: 'Youth', pos: 'S' }] },
      { type: 'buff_stat', target: 'self', stat: 'toss', amount: 1, conds: [{ type: 'paid_all_match', school: 'Youth', pos: 'S' }] },
      { type: 'drop_to_event', count: 1, school: 'Youth', cardType: 'event', conds: [{ type: 'paid_all_match', school: 'Youth', pos: 'S' }] },
    ],
    optional: true,
  },

  'HV-P04-077': {
    trigger: { kind: 'enter', areas: ['receive', 'attack'] },
    conditions: [],
    costs: [{ type: 'hand_to_event', count: 1, school: 'Youth', cardType: 'event' }],
    effects: [
      { type: 'draw', count: 1 },
      { type: 'choose_param_buff', target: 'self', amount: 3 },
    ],
    optional: true,
  },

  'HV-P04-078': {
    trigger: { kind: 'enter', areas: ['serve'] },
    conditions: [{ type: 'own_event_name_ge', name: 'EVEN OLD GUYS GET SERIOUS', count: 4 }],
    costs: [],
    effects: [
      { type: 'draw', count: 1 },
      {
        type: 'apply_opp_debuffs',
        debuffs: [{ type: 'ban_receive_orig_ge', minOrigReceive: 4, label: 'Cấm Đỡ bóng gốc 4+' }],
      },
    ],
    optional: false,
  },

  'HV-P04-079': {
    trigger: { kind: 'enter', areas: ['receive', 'attack'] },
    conditions: [],
    costs: [{ type: 'pay_guts', count: 3, scope: 'self' }],
    effects: [
      { type: 'choose_param_buff', target: 'self', amount: 3 },
      { type: 'choose_param_buff', target: 'self', amount: 1, conds: [{ type: 'own_event_name_ge', name: 'EVEN OLD GUYS GET SERIOUS', count: 4 }] },
    ],
    optional: true,
  },

  'HV-P04-080': {
    trigger: { kind: 'enter', areas: ['set'] },
    conditions: [],
    costs: [{ type: 'pay_guts', count: 2, scope: 'self' }],
    effects: [
      { type: 'buff_stat', target: 'self', stat: 'toss', amount: 2 },
      { type: 'peek_top_add', count: 3, names: ['EVEN OLD GUYS GET SERIOUS'] },
    ],
    optional: true,
  },

  // ========================== EVENTS (HV-P04-082 .. HV-P04-101) ==========================
  'HV-P04-082': {
    trigger: { kind: 'event', phases: ['attack'], oncePerTurn: true },
    conditions: [],
    playConditions: [],
    costs: [],
    effects: [
      {
        type: 'buff_stat',
        target: 'active_ally',
        stat: 'attack',
        amount: 1,
        conds: [
          { type: 'zone_char_name', zone: 'set', names: ['Tobio Kageyama'] },
          { type: 'zone_char_name', zone: 'attack', names: ['Shoyo Hinata'] },
        ],
      },
      {
        type: 'apply_opp_debuffs',
        conds: [
          { type: 'zone_char_name', zone: 'set', names: ['Tobio Kageyama'] },
          { type: 'zone_char_name', zone: 'attack', names: ['Shoyo Hinata'] },
        ],
        debuffs: [{ type: 'on_opp_lost_recover', gutsName: 'Tobio Kageyama', gutsZone: 'set', handName: 'Shoyo Hinata', label: 'Thắng set hồi Kageyama + Hinata' }],
      },
    ],
    optional: false,
  },

  'HV-P04-083': {
    trigger: { kind: 'event', phases: ['set'], oncePerTurn: false },
    conditions: [{ type: 'zone_char_name', zone: 'set', names: ['Tobio Kageyama'] }],
    playConditions: [{ type: 'zone_char_name', zone: 'set', names: ['Tobio Kageyama'] }],
    costs: [],
    effects: [{ type: 'swap_setter_from_hand', playName: 'Koshi Sugawara', setTossValue: 3 }],
    optional: false,
  },

  'HV-P04-084': {
    trigger: { kind: 'event', phases: ['receive', 'set', 'attack'], oncePerTurn: true },
    conditions: [{ type: 'own_event_le', count: 5 }],
    playConditions: [{ type: 'own_event_le', count: 5 }],
    costs: [],
    effects: [
      { type: 'draw', count: 1 },
      { type: 'buff_stat', target: 'active_ally', stat: 'receive', amount: 1, school: 'Karasuno', grade: '3rd-Year' },
      { type: 'draw', count: 1, conds: [{ type: 'drop_unique_char_names_ge', school: 'Karasuno', count: 8 }] },
      { type: 'choose_param_buff', target: 'active_ally', amount: 2, school: 'Karasuno', grade: '3rd-Year', conds: [{ type: 'drop_unique_char_names_ge', school: 'Karasuno', count: 8 }] },
    ],
    optional: false,
  },

  'HV-P04-085': {
    trigger: { kind: 'event', phases: ['draw', 'receive'], oncePerTurn: false },
    conditions: [],
    playConditions: [],
    costs: [],
    effects: [{ type: 'peek_top_add', count: 3, school: 'Aoba Johsai' }],
    optional: false,
  },

  'HV-P04-086': {
    trigger: { kind: 'event', phases: ['draw'], oncePerTurn: false },
    conditions: [],
    playConditions: [],
    costs: [],
    effects: [
      { type: 'draw', count: 1 },
      { type: 'recover_drop', count: 1, names: ['Kentaro Kyotani'], conds: [{ type: 'hand_le', count: 4 }] },
    ],
    optional: false,
  },

  'HV-P04-087': {
    trigger: { kind: 'event', phases: ['serve', 'draw'], oncePerTurn: false },
    conditions: [],
    playConditions: [],
    costs: [],
    effects: [
      {
        type: 'choose_branch',
        branches: [
          {
            id: 'branch_0',
            en: 'If during Serve Phase, play 1 “Toru Oikawa” from your Drop Area into your Serve Area, and during your opponent\'s next turn, your opponent cannot add cards to their hand during Draw Phase.',
            conds: [{ type: 'phase_is', phase: 'serve' }],
            effects: [
              { type: 'play_from_drop_to_zone', zone: 'serve', name: 'Toru Oikawa' },
              { type: 'apply_opp_debuffs', debuffs: [{ type: 'no_draw_phase_add', label: 'Cấm thêm bài Pha Rút bài' }] },
            ],
          },
          {
            id: 'branch_1',
            en: 'If during Draw Phase, draw 1 card.',
            conds: [{ type: 'phase_is', phase: 'draw' }],
            effects: [{ type: 'draw', count: 1 }],
          },
        ],
      },
    ],
    optional: false,
  },

  'HV-P04-088': {
    trigger: { kind: 'event', phases: ['attack'], oncePerTurn: true },
    conditions: [],
    playConditions: [],
    costs: [],
    effects: [
      { type: 'draw', count: 1 },
      { type: 'buff_stat', target: 'active_ally', stat: 'attack', amount: 1, school: 'Aoba Johsai' },
      {
        type: 'apply_opp_debuffs',
        conds: [{ type: 'zone_stat_ge', zone: 'attack', stat: 'attack', value: 8, school: 'Aoba Johsai' }],
        debuffs: [{ type: 'zone_enter_debuff', zone: 'receive', stat: 'receive', amount: 1, centerOnly: false, pos: null, label: 'Đỡ bóng -1' }],
      },
    ],
    optional: false,
  },

  'HV-P04-089': {
    trigger: { kind: 'event', phases: ['receive'], oncePerTurn: true },
    conditions: [],
    playConditions: [],
    costs: [],
    effects: [
      { type: 'draw', count: 1 },
      { type: 'buff_stat', target: 'active_ally', stat: 'receive', amount: 1, school: 'Aoba Johsai', grade: '3rd-Year' },
      {
        type: 'optional_sub_skill',
        conds: [],
        costs: [{ type: 'discard_hand', count: 1, school: 'Aoba Johsai', grade: '3rd-Year', cardType: 'character' }],
        effects: [{ type: 'buff_stat', target: 'active_ally', stat: 'receive', amount: 2, school: 'Aoba Johsai', grade: '3rd-Year' }],
        promptText: 'Bỏ 1 thẻ nhân vật năm 3 Aoba Johsai trên tay để nhận thêm +2 điểm Đỡ?',
      },
    ],
    optional: false,
  },

  'HV-P04-090': {
    trigger: { kind: 'event', phases: ['attack'], oncePerTurn: false },
    conditions: [],
    playConditions: [],
    costs: [],
    effects: [
      { type: 'draw', count: 1 },
      {
        type: 'apply_opp_debuffs',
        conds: [{ type: 'zone_char_name', zone: 'attack', names: ['Yudai Hyakuzawa'] }],
        debuffs: [
          { type: 'zone_enter_debuff', zone: 'block', stat: 'block', amount: 1, centerOnly: false, pos: null, label: 'Chặn bóng -1' },
          { type: 'zone_enter_debuff', zone: 'receive', stat: 'receive', amount: 1, centerOnly: false, pos: null, label: 'Đỡ bóng -1' },
        ],
      },
    ],
    optional: false,
  },

  'HV-P04-091': {
    trigger: { kind: 'event', phases: ['receive'], oncePerTurn: true },
    conditions: [],
    playConditions: [],
    costs: [],
    effects: [
      { type: 'buff_stat', target: 'active_ally', stat: 'receive', amount: 1, school: 'Kakugawa', grade: '2nd-Year' },
      { type: 'draw', count: 1, conds: [{ type: 'zone_char_name', zone: 'attack', names: ['Yudai Hyakuzawa'] }] },
      { type: 'buff_stat', target: 'active_ally', stat: 'receive', amount: 1, school: 'Kakugawa', grade: '2nd-Year', conds: [{ type: 'zone_char_name', zone: 'attack', names: ['Yudai Hyakuzawa'] }] },
    ],
    optional: false,
  },

  'HV-P04-092': {
    trigger: { kind: 'event', phases: ['block', 'attack'], oncePerTurn: false },
    conditions: [],
    playConditions: [],
    costs: [],
    effects: [
      { type: 'draw', count: 1 },
      { type: 'choose_param_buff', target: 'ally_by_name', name: 'Yudai Hyakuzawa', amount: 1 },
    ],
    optional: false,
  },

  'HV-P04-093': {
    trigger: { kind: 'event', phases: ['serve', 'block', 'receive', 'set', 'attack'], oncePerTurn: true },
    conditions: [],
    playConditions: [],
    costs: [],
    effects: [
      { type: 'draw', count: 1 },
      {
        type: 'return_school_events_drop_to_deck',
        school: 'Johzenji',
        conds: [{ type: 'all_court_and_drop_school', school: 'Johzenji' }],
      },
    ],
    optional: false,
  },

  'HV-P04-094': {
    trigger: { kind: 'event', phases: ['draw', 'receive'], oncePerTurn: true },
    conditions: [],
    playConditions: [],
    costs: [],
    effects: [
      { type: 'draw', count: 1 },
      { type: 'buff_stat', target: 'active_ally', stat: 'receive', amount: 1, school: 'Johzenji' },
      { type: 'shuffle_deck' },
    ],
    optional: false,
  },

  'HV-P04-095': {
    trigger: { kind: 'event', phases: ['receive', 'attack'], oncePerTurn: false },
    conditions: [],
    playConditions: [],
    costs: [],
    effects: [
      { type: 'choose_param_buff', target: 'active_ally', amount: 1, school: 'Johzenji' },
      {
        type: 'optional_sub_skill',
        conds: [],
        costs: [{ type: 'mill_top_deck', count: 3 }],
        effects: [{ type: 'mill_event_tiers', stat: 'receive', tiers: [{ min: 1, amount: 1 }], drawIfGe: 1, drawCount: 1, target: 'active_ally', school: 'Johzenji' }],
        promptText: 'Bỏ 3 lá trên cùng bộ bài để rút 1 lá & +1 điểm Đỡ nếu có lá Sự kiện?',
      },
    ],
    optional: false,
  },

  'HV-P04-096': {
    trigger: { kind: 'event', phases: ['draw'], oncePerTurn: false },
    conditions: [],
    playConditions: [],
    costs: [],
    effects: [
      { type: 'draw', count: 1 },
      { type: 'peek_top_add', count: 3, names: ['Takeru Nakashima', 'TO THE FORMER LITTLE GIANT'] },
    ],
    optional: false,
  },

  'HV-P04-097': {
    trigger: { kind: 'event', phases: ['attack'], oncePerTurn: true },
    conditions: [],
    playConditions: [],
    costs: [],
    effects: [
      {
        type: 'apply_opp_debuffs',
        conds: [{ type: 'all_school', school: 'Wakutani South' }],
        debuffs: [{ type: 'zone_enter_debuff', zone: 'receive', stat: 'receive', amount: 2, minOrigStat: 5, centerOnly: false, pos: null, label: 'Đỡ gốc 5+ bị -2' }],
      },
      {
        type: 'apply_opp_debuffs',
        conds: [
          { type: 'all_school', school: 'Wakutani South' },
          { type: 'zone_char_name', zone: 'attack', names: ['Takeru Nakashima'] },
        ],
        debuffs: [{ type: 'zone_enter_debuff', zone: 'receive', stat: 'receive', amount: 1, minOrigStat: 5, centerOnly: false, pos: null, label: 'Đỡ gốc 5+ thêm -1' }],
      },
    ],
    optional: false,
  },

  'HV-P04-098': {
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
            en: '1 of your Wakutani South characters gets +1 Receive Point.',
            effects: [{ type: 'buff_stat', target: 'active_ally', stat: 'receive', amount: 1, school: 'Wakutani South' }],
          },
          {
            id: 'branch_1',
            en: 'Set the Receive Point of 1 of your Wakutani South characters to 6.',
            effects: [{ type: 'set_stat', target: 'active_ally', stat: 'receive', value: 6, school: 'Wakutani South' }],
          },
        ],
      },
    ],
    optional: false,
  },

  'HV-P04-099': {
    trigger: { kind: 'event', phases: ['set'], oncePerTurn: true },
    conditions: [{ type: 'zone_char_name', zone: 'set', names: ['Atsumu Miya'] }],
    playConditions: [{ type: 'zone_char_name', zone: 'set', names: ['Atsumu Miya'] }],
    costs: [],
    effects: [
      { type: 'draw', count: 1 },
      { type: 'buff_stat', target: 'zone_char', zone: 'set', stat: 'toss', amount: 1 },
      { type: 'peek_top_add', count: 3, names: ['PERFECTO!'] },
    ],
    optional: false,
  },

  'HV-P04-100': {
    trigger: { kind: 'event', phases: ['draw'], oncePerTurn: false },
    conditions: [],
    playConditions: [],
    costs: [],
    effects: [
      { type: 'draw', count: 2 },
      { type: 'opp_draw', count: 2 },
      { type: 'self_no_draw_phase_add' },
    ],
    optional: false,
  },

  'HV-P04-101': {
    trigger: { kind: 'event', phases: ['receive', 'attack'], oncePerTurn: false },
    conditions: [],
    playConditions: [],
    costs: [],
    effects: [
      { type: 'draw', count: 1, conds: [{ type: 'all_school', school: 'Neighborhood Assoc.' }] },
      { type: 'buff_stat', target: 'active_ally', stat: 'receive', amount: 1, conds: [{ type: 'all_school', school: 'Neighborhood Assoc.' }] },
      {
        type: 'buff_stat',
        target: 'active_ally',
        stat: 'attack',
        amount: 1,
        conds: [
          { type: 'all_school', school: 'Neighborhood Assoc.' },
          { type: 'own_event_name_ge', name: 'EVEN OLD GUYS GET SERIOUS', count: 4 },
        ],
      },
    ],
    optional: false,
  },
};

export function getHvP04SkillDef(card) {
  if (!card || !card.cardNo) return null;
  const baseNo = String(card.cardNo).replace(/-EN$/, '');
  const def = HVP04_DEFS[baseNo];
  if (!def) return null;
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
