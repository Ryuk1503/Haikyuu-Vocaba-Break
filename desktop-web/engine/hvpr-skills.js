/**
 * HAIKYU!! VOBACA!! BREAK - Official Structured Auto-Skill Definitions for JP Promo Cards (HV-PR)
 * Covers early JP-exclusive promos (HV-PR-001..002) and Set 3-4 era promos (HV-PR-053..106).
 * Duo name cards are compiled automatically via parseDuoSkill in skill-defs.js.
 */

const HV_PR_DEFS = {
  'HV-PR-001': {
    trigger: { kind: 'enter', areas: ['serve', 'receive', 'set', 'attack', 'block'] },
    conditions: [{ type: 'entered_on_name', name: 'Shoyo Hinata' }],
    costs: [],
    effects: [{ type: 'choose_param_buff', target: 'self', amount: 1 }],
    optional: false,
  },

  'HV-PR-002': {
    trigger: { kind: 'enter', areas: ['serve', 'receive', 'set', 'attack', 'block'] },
    conditions: [{ type: 'entered_on_name', name: 'Tobio Kageyama' }],
    costs: [],
    effects: [{ type: 'choose_param_buff', target: 'self', amount: 1 }],
    optional: false,
  },

  'HV-PR-063': {
    trigger: { kind: 'event', phases: ['draw'], oncePerTurn: true },
    conditions: [],
    costs: [{ type: 'shout', phrase: 'Jump Victory Carnival tuyệt đỉnh!! ✌️' }],
    effects: [
      { type: 'draw', count: 2 },
      { type: 'opp_draw', count: 2 },
    ],
    optional: true,
  },

  'HV-PR-078': {
    trigger: { kind: 'event', phases: ['draw'], oncePerTurn: false },
    playConditions: [{ type: 'hand_eq', count: 5 }],
    conditions: [{ type: 'hand_eq', count: 4 }],
    costs: [],
    effects: [{ type: 'recover_guts', count: 1, grade: '1st-Year', optionalPick: true }],
    optional: false,
  },

  'HV-PR-080': {
    trigger: { kind: 'enter', areas: ['attack'] },
    conditions: [{ type: 'zone_char_name', zone: 'set', names: ['Tobio Kageyama'] }],
    costs: [{ type: 'pay_guts', count: 2, maxCount: 3, scope: 'self' }],
    effects: [
      {
        type: 'buff_stat',
        target: 'self',
        stat: 'attack',
        amount: 3,
        amountFromPaidCount: true,
        conds: [{ type: 'paid_all_name', name: 'Shoyo Hinata' }],
      },
    ],
    optional: true,
  },

  'HV-PR-081': {
    trigger: { kind: 'enter', areas: ['serve', 'attack'] },
    conditions: [{ type: 'all_school', school: 'Youth' }],
    costs: [{ type: 'drop_own_event', count: 1, maxCount: 2, school: 'Youth', cardType: 'event' }],
    effects: [
      { type: 'choose_param_buff', target: 'self', amount: 2 },
      { type: 'buff_stat', target: 'self', stat: 'attack', amount: 1, conds: [{ type: 'paid_count_ge', count: 2 }] },
      { type: 'keyword', keyword: 'block_out', value: 2, conds: [{ type: 'paid_count_ge', count: 2 }] },
    ],
    optional: true,
  },

  'HV-PR-082': {
    trigger: { kind: 'hand_trap', phases: ['attack'], keepInHandForCost: true },
    conditions: [{ type: 'zone_orig_stat', zone: 'attack', stat: 'attack', value: 3, school: 'Nekoma' }],
    costs: [{ type: 'pay_guts', count: 3, scope: ['attack'] }],
    effects: [{ type: 'back_attack', value: 5, fromHand: true }],
    optional: true,
  },

  'HV-PR-083': {
    trigger: { kind: 'enter', areas: ['block'] },
    conditions: [],
    costs: [{ type: 'hand_to_event', count: 1, school: 'Date Tech', cardType: 'event' }],
    effects: [
      { type: 'buff_stat', target: 'self', stat: 'block', amount: 3 },
      { type: 'keyword', keyword: 'stuffed', value: 6 },
    ],
    optional: true,
  },

  'HV-PR-084': {
    trigger: { kind: 'event', phases: ['attack'], oncePerTurn: true },
    conditions: [],
    costs: [],
    effects: [
      { type: 'draw', count: 1 },
      { type: 'buff_stat', target: 'named', cardName: 'Taketora Yamamoto', stat: 'attack', amount: 1 },
      {
        type: 'buff_stat',
        target: 'named',
        cardName: 'Taketora Yamamoto',
        stat: 'attack',
        amount: 1,
        conds: [{ type: 'named_entered_by_skill', name: 'Taketora Yamamoto' }],
      },
    ],
    optional: false,
  },

  'HV-PR-085': {
    trigger: { kind: 'event', phases: ['draw'], oncePerTurn: false },
    conditions: [],
    costs: [{ type: 'pay_guts', count: 9, scope: 'court' }],
    effects: [{ type: 'draw', count: 3 }],
    optional: true,
  },

  'HV-PR-097': {
    trigger: { kind: 'enter', areas: ['set'] },
    conditions: [],
    costs: [
      { type: 'discard_hand', count: 1, school: 'Karasuno' },
      { type: 'pay_guts', count: 2, scope: 'self' },
    ],
    effects: [
      { type: 'buff_stat', target: 'self', stat: 'toss', amount: 2 },
      { type: 'recover_event', count: 1, cardName: 'FOUR SET' },
    ],
    optional: true,
  },

  'HV-PR-098': {
    trigger: { kind: 'watch_enter', selfArea: 'set', watchArea: 'attack', watchName: 'Tsutomu Goshiki' },
    conditions: [],
    costs: [{ type: 'pay_guts', count: 2, scope: 'self' }],
    effects: [
      { type: 'buff_stat', target: 'attack_ally', stat: 'attack', amount: 2 },
      { type: 'peek_top_add', count: 3, school: 'Pseudo-Youth', cardType: 'event' },
    ],
    optional: true,
  },

  'HV-PR-099': {
    trigger: { kind: 'enter', areas: ['attack'] },
    conditions: [{ type: 'all_school', school: 'Pseudo-Youth' }],
    costs: [{ type: 'pay_guts', count: 2, scope: 'self' }],
    effects: [
      { type: 'buff_stat', target: 'self', stat: 'attack', amount: 1, perOwnEvents: 3, perAmount: 1 },
      { type: 'protect_my_offense_next_turn' },
    ],
    optional: true,
  },

  'HV-PR-100': {
    trigger: { kind: 'enter', areas: ['receive', 'attack'] },
    conditions: [],
    costs: [{ type: 'discard_hand', count: 1, school: 'Wakutani South' }],
    effects: [{ type: 'choose_param_buff', target: 'self', amount: 3 }],
    optional: true,
  },

  'HV-PR-101': {
    trigger: { kind: 'event', phases: ['attack'], oncePerTurn: false },
    conditions: [],
    costs: [],
    effects: [
      { type: 'draw', count: 1 },
      { type: 'buff_stat', target: 'named', cardName: 'Tsutomu Goshiki', stat: 'attack', amount: 1 },
      {
        type: 'recover_event',
        count: 1,
        cardType: 'character',
        pos: 'Ball Boy',
        conds: [
          { type: 'all_school', school: 'Pseudo-Youth' },
          { type: 'own_event_ge', count: 8 },
        ],
      },
    ],
    optional: false,
  },

  'HV-PR-106': {
    trigger: { kind: 'enter', areas: ['attack'] },
    conditions: [],
    costs: [{ type: 'discard_hand', count: 1 }],
    effects: [{ type: 'buff_stat', target: 'self', stat: 'attack', amount: 2 }],
    optional: true,
  },
};

export function getHvPrSkillDef(card) {
  const baseNo = String(card?.cardNo || '').replace(/-EN$/, '');
  const def = HV_PR_DEFS[baseNo];
  if (!def) return null;
  return {
    cardId: card.cardId,
    cardNo: card.cardNo,
    ...def,
    conditions: def.conditions || [],
    costs: def.costs || [],
    effects: def.effects || [],
  };
}
