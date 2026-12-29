/**
 * HAIKYU!! VOBACA!! BREAK - Complete Skill Compiler & Structured Definitions
 * Parses Set 1/2/Promo English skills and loads exact Set 3 (HV-P03) structured definitions.
 */
import { getHvP03SkillDef } from './hvp03-skills.js';
import { getHvP04SkillDef } from './hvp04-skills.js';
import { getHvPrSkillDef } from './hvpr-skills.js';

const STAT_MAP = {
  Serve: 'serve',
  Block: 'block',
  Receive: 'receive',
  Set: 'toss',
  Attack: 'attack',
};

function cleanQuote(s) {
  return String(s || '').replace(/[“”"「」]/g, '').replace(/[,.]+$/, '').trim();
}

function parseDuoSkill(en) {
  const m = en.match(/treat its card name as [“"]([^”"]+)[”"] or [“"]([^”"]+)[”"]/i);
  if (!m) return null;
  return {
    kind: 'duo_name',
    trigger: 'on_play_pre',
    names: [cleanQuote(m[1]), cleanQuote(m[2])],
  };
}

function parseKeywords(en) {
  const kws = [];
  const patterns = [
    { re: /\[Stuffed\s*\((\d+)\)\]/i, keyword: 'stuffed' },
    { re: /\[Deflection\s*\((\d+)\)\]/i, keyword: 'deflection' },
    { re: /\[Feint\s*\((\d+)\)\]/i, keyword: 'feint' },
    { re: /\[Block Out\s*\((\d+)\)\]/i, keyword: 'block_out' },
    { re: /\[Setter Dump\s*\((\d+)\)\]/i, keyword: 'setter_dump' },
    { re: /\[A Pass\s*\((\d+)\)\]/i, keyword: 'a_pass' },
  ];
  for (const { re, keyword } of patterns) {
    const m = en.match(re);
    if (m) kws.push({ keyword, value: Number(m[1]) });
  }
  return kws;
}

function parseTriggers(en, cardType) {
  const firstLine = (en.split('\n')[0] || '').trim();
  const brackets = [...firstLine.matchAll(/\[([^\]]+)\]/g)].map((m) => m[1].trim());

  if (cardType === 'event') {
    const phases = [];
    let oncePerTurn = /\[Turn 1\]/i.test(en);
    for (const b of brackets) {
      const low = b.toLowerCase();
      if (low === 'turn 1') oncePerTurn = true;
      else if (['draw', 'serve', 'receive', 'set', 'attack', 'block'].includes(low)) phases.push(low);
    }
    return { kind: 'event', phases, oncePerTurn };
  }

  // Hand-trap abilities
  if (brackets.some((b) => /hand/i.test(b))) {
    const phases = [];
    if (brackets.some((b) => /receive phase/i.test(b))) phases.push('receive');
    if (brackets.some((b) => /block phase/i.test(b))) phases.push('block');
    return { kind: 'hand_trap', phases };
  }

  // Enter area abilities
  if (brackets.some((b) => /^enter$/i.test(b))) {
    const areas = [];
    for (const b of brackets) {
      if (/serve area/i.test(b)) areas.push('serve');
      if (/receive area/i.test(b)) areas.push('receive');
      if (/set area/i.test(b)) areas.push('set');
      if (/attack area/i.test(b)) areas.push('attack');
      if (/block area/i.test(b)) areas.push('block');
      if (/court/i.test(b)) areas.push('serve', 'receive', 'set', 'attack', 'block');
    }
    return { kind: 'enter', areas };
  }

  // Passive / Watch triggers on court
  if (/enters on top of this character/i.test(en)) {
    const area = /receive area/i.test(en) ? 'receive' : 'attack';
    const otherNameM = en.match(/a ([A-Za-z ]+?) character other than [“"]([^”"]+)[”"] enters on top/i);
    const namedM = en.match(/character named [“"]([^”"]+)[”"] enters on top/i);
    const schoolM = !otherNameM ? en.match(/a ([A-Za-z ]+?) character enters on top/i) : null;
    return {
      kind: 'on_covered',
      area,
      coverSchool: otherNameM ? otherNameM[1].trim() : (schoolM ? schoolM[1].trim() : null),
      coverExcludeName: otherNameM ? cleanQuote(otherNameM[2]) : null,
      coverName: namedM ? cleanQuote(namedM[1]) : null,
    };
  }
  if (/when a character with original Attack Point of 3 enters your Attack Area/i.test(en)) {
    return {
      kind: 'watch_enter',
      watchArea: 'attack',
      selfArea: 'set',
      minOrigAttack: 3,
      fromHandOnly: /from your hand/i.test(en),
    };
  }
  if (/when a character named [“"]Lev Haiba[”"] enters your Attack Area/i.test(en)) {
    return { kind: 'watch_enter', watchArea: 'attack', selfArea: 'receive', watchName: 'Lev Haiba' };
  }
  if (/when [“"]Yu Nishinoya[”"] enters your Receive Area/i.test(en)) {
    return { kind: 'watch_enter', watchArea: 'receive', selfArea: 'serve', watchName: 'Yu Nishinoya' };
  }
  if (/when your character enters your Block Area, if this character is in your Attack Area/i.test(en)) {
    return { kind: 'watch_enter', watchArea: 'block', selfArea: 'attack' };
  }
  if (/when your [“"]ULTRA-SHARP CUT SHOT![”"] is played/i.test(en)) {
    return { kind: 'watch_event', eventName: 'ULTRA-SHARP CUT SHOT!', selfArea: 'attack' };
  }

  return { kind: 'enter', areas: ['serve', 'receive', 'set', 'attack', 'block'] };
}

function parseConditions(en, ctx = {}) {
  const conds = [];

  // Hand count
  const handLe = en.match(/you\s+have\s+(\d+)\s+or\s+fewer\s+cards\s+in\s+your\s+hand/i);
  if (handLe) conds.push({ type: 'hand_le', count: Number(handLe[1]) });
  const oppHandLe = en.match(/opponent\s+has\s+(\d+)\s+or\s+fewer\s+cards\s+in\s+their\s+hand/i);
  if (oppHandLe) conds.push({ type: 'opp_hand_le', count: Number(oppHandLe[1]) });
  const oppHandGe = en.match(/opponent\s+has\s+(\d+)\s+or\s+more\s+cards\s+in\s+their\s+hand/i);
  if (oppHandGe) conds.push({ type: 'opp_hand_ge', count: Number(oppHandGe[1]) });

  // 4+ different affiliations (handles "all Kamomedai OR 4+ different affiliations" without double-requiring all_school!)
  const hasDiffSchools = /4\s+or\s+more\s+characters\s+with\s+different\s+affiliations/i.test(en);
  if (hasDiffSchools) {
    conds.push({ type: 'diff_schools_ge', count: 4, orSchool: /all\s+of\s+your\s+characters\s+are\s+Kamomedai/i.test(en) ? 'Kamomedai' : null });
  } else {
    // All characters belong to school
    const allSchool = en.match(/all\s+of\s+your\s+characters\s+are\s+([A-Za-z ]+?)(?:\s+characters?|\s+character|,|\.| and |$)/i);
    if (allSchool) conds.push({ type: 'all_school', school: allSchool[1].trim() });
  }

  // Character in Serve / Receive / Set / Attack Area by name (supports double spaces & "A or B")
  const zoneNameRe = /character\s+in\s+your\s+(Serve|Receive|Set|Attack)\s+Area\s+is\s+[“"]([^”"]+)[”"](?:\s+or\s+[“"]([^”"]+)[”"])?/gi;
  for (const m of en.matchAll(zoneNameRe)) {
    const zone = m[1].toLowerCase();
    const names = [cleanQuote(m[2]), m[3] ? cleanQuote(m[3]) : null].filter(Boolean);
    conds.push({ type: 'zone_char_name', zone, names });
  }

  // "If that character is “Yu Nishinoya” / “Yuki Shibayama” / “Kei Tsukishima”" referencing prior segment's zone
  const thatCharName = en.match(/if\s+that\s+character\s+is\s+[“"]([^”"]+)[”"]/i);
  if (thatCharName && ctx.prevZone) {
    if (ctx.prevZone === 'block') {
      conds.push({ type: 'block_has_name', name: cleanQuote(thatCharName[1]) });
    } else {
      conds.push({ type: 'zone_char_name', zone: ctx.prevZone, names: [cleanQuote(thatCharName[1])] });
    }
  }

  // "If that character’s Receive Point is 4 or less"
  const thatStatLe = en.match(/if\s+that\s+character[’']s\s+(Serve|Block|Receive|Set|Attack)\s+Point\s+is\s+(\d+)\s+or\s+less/i);
  if (thatStatLe) {
    const stat = STAT_MAP[thatStatLe[1].charAt(0).toUpperCase() + thatStatLe[1].slice(1).toLowerCase()];
    const zone = stat === 'toss' ? 'set' : (stat === 'block' ? 'block-center' : stat);
    conds.push({ type: 'zone_stat_le', zone, stat, value: Number(thatStatLe[2]) });
  }

  // Character in your Area has original Stat Point of N
  const ownOrigStat = en.match(/character\s+in\s+your\s+(Serve|Receive|Set|Attack)\s+Area\s+has\s+an\s+original\s+(Serve|Block|Receive|Set|Attack)\s+Point\s+of\s+(\d+)/i);
  if (ownOrigStat) {
    const stat = STAT_MAP[ownOrigStat[2].charAt(0).toUpperCase() + ownOrigStat[2].slice(1).toLowerCase()];
    conds.push({ type: 'zone_orig_stat', zone: ownOrigStat[1].toLowerCase(), stat, value: Number(ownOrigStat[3]) });
  }

  // Character in your opponent's Area has original Stat Point of N
  const oppOrigStat = en.match(/character\s+in\s+your\s+opponent[’']s\s+(Serve|Receive|Set|Attack)\s+Area\s+has\s+an\s+original\s+(Serve|Block|Receive|Set|Attack)\s+Point\s+of\s+(\d+)/i);
  if (oppOrigStat) {
    const stat = STAT_MAP[oppOrigStat[2].charAt(0).toUpperCase() + oppOrigStat[2].slice(1).toLowerCase()];
    conds.push({ type: 'opp_zone_orig_stat', zone: oppOrigStat[1].toLowerCase(), stat, value: Number(oppOrigStat[3]) });
  }

  // Character in your Set Area is a <School> S
  const setSchoolS = en.match(/character\s+in\s+your\s+Set\s+Area\s+is\s+an?\s+(?:[“"]S[”"]\s+from\s+([A-Za-z ]+)|([A-Za-z ]+?)\s+S)\b/i);
  if (setSchoolS) {
    conds.push({ type: 'zone_char_school_pos', zone: 'set', school: (setSchoolS[1] || setSchoolS[2]).trim(), pos: 'S' });
  }
  const serveOrSet = en.match(/character\s+in\s+your\s+Serve\s+Area\s+or\s+Set\s+Area\s+is\s+[“"]([^”"]+)[”"]/i);
  if (serveOrSet) conds.push({ type: 'any_zone_char_name', zones: ['serve', 'set'], names: [cleanQuote(serveOrSet[1])] });

  // Court has character named X (e.g. Kei Tsukishima checking Tadashi Yamaguchi in court)
  const courtNamed = en.match(/have\s+a\s+character\s+named\s+[“"]([^”"]+)[”"]\s+in\s+your\s+court/i);
  if (courtNamed) conds.push({ type: 'court_has_name', name: cleanQuote(courtNamed[1]) });

  // Block Area has character named X or of school Y
  const blockNamed = en.match(/character\s+named\s+[“"]([^”"]+)[”"]\s+in\s+your\s+Block\s+Area/i);
  if (blockNamed) conds.push({ type: 'block_has_name', name: cleanQuote(blockNamed[1]) });
  const blockSchool = en.match(/character\s+in\s+your\s+Block\s+Area\s+is\s+an?\s+([A-Za-z ]+?)\s+character/i);
  if (blockSchool) conds.push({ type: 'block_has_school', school: blockSchool[1].trim() });

  // N (or more) <School> characters in Block Area (also handles "If there are 3," following a Block Area count)
  const blockSchoolGe = en.match(/(\d+)(?:\s+or\s+more)?\s+([A-Za-z ]+?)\s+characters\s+in\s+your\s+Block\s+Area/i);
  if (blockSchoolGe) {
    conds.push({ type: 'block_school_ge', school: blockSchoolGe[2].trim(), count: Number(blockSchoolGe[1]) });
  } else {
    const shortBlockCount = en.match(/if\s+there\s+are\s+(\d+)\s*,/i);
    if (shortBlockCount && ctx.prevBlockSchool) {
      conds.push({ type: 'block_school_ge', school: ctx.prevBlockSchool, count: Number(shortBlockCount[1]) });
    }
  }

  // Side Blocker self check
  if (/this\s+character\s+(?:is\s+a\s+Side\s+Blocker|was\s+played\s+from\s+your\s+hand\s+as\s+a\s+Side\s+Blocker)/i.test(en)) {
    conds.push({ type: 'self_is_side_blocker' });
  }

  // Entered from hand / entered by skill of X
  if (/this\s+character\s+entered\s+from\s+your\s+hand/i.test(en)) conds.push({ type: 'entered_from_hand' });
  const enteredBySkill = en.match(/entered(?:\s+the\s+court)?\s+by\s+(?:a\s+skill|the\s+ability)\s+of\s+[“"]([^”"]+)[”"]/i);
  if (enteredBySkill) conds.push({ type: 'entered_by_skill', sourceName: cleanQuote(enteredBySkill[1]) });

  // Phase check ("If it is during the Serve/Receive Phase")
  const phaseIs = en.match(/it\s+is\s+during\s+the\s+(Serve|Block|Draw|Receive|Set|Attack)\s+Phase/i);
  if (phaseIs) conds.push({ type: 'phase_is', phase: phaseIs[1].toLowerCase() });

  // Odd guts in attack area
  if (/odd\s+number\s+of\s+Guts\s+in\s+your\s+Attack\s+Area/i.test(en)) conds.push({ type: 'odd_guts', zone: 'attack' });

  // Score cards total <= 1
  if (/total\s+(?:number\s+)?of\s+(?:1\s+or\s+fewer\s+Score|Score\s+cards\s+between\s+both\s+players\s+is\s+1\s+or\s+fewer)/i.test(en)) {
    conds.push({ type: 'total_scores_le', count: 1 });
  }

  // Opponent Offense Point >= N or <= N
  const offGe = en.match(/opponent[’']s\s+Offense\s+Point\s+is\s+(\d+)\s+or\s+more/i);
  if (offGe) conds.push({ type: 'opp_offense_ge', value: Number(offGe[1]) });
  const offLe = en.match(/opponent[’']s\s+(?:Serve\s+Offense\s+Point\s+or\s+Attack\s+Offense\s+Point|Serve\s+Offense\s+Point|Offense\s+Point)\s+is\s+(\d+)\s+or\s+less/i);
  if (offLe) conds.push({ type: 'opp_offense_le', value: Number(offLe[1]) });

  // Drop area 6+ different named Inarizaki
  if (/6\s+or\s+more\s+Inarizaki\s+[Cc]harac?a?ter\s+[Cc]ards\s+with\s+different\s+names\s+in\s+your\s+Drop\s+Area/i.test(en)) {
    conds.push({ type: 'drop_unique_school_ge', school: 'Inarizaki', count: 6 });
  }

  // Own Event Area counts
  const ownEvPhase = en.match(/(\d+)\s+or\s+more\s+([A-Za-z ]+?)\s+cards\s+in\s+your\s+Event\s+Area\s+that\s+can\s+be\s+played\s+as\s+([^\n.]+)/i);
  if (ownEvPhase) {
    const phases = [...ownEvPhase[3].matchAll(/\[([^\]]+)\]/g)].map((x) => x[1].toLowerCase());
    conds.push({ type: 'own_event_phase_ge', count: Number(ownEvPhase[1]), school: ownEvPhase[2].trim(), phases });
  } else {
    const ownEvSchool = en.match(/have\s+(\d+)\s+or\s+more\s+([A-Za-z ]+?)\s+Event\s+cards\s+in\s+your\s+Event\s+Area/i);
    if (ownEvSchool) {
      conds.push({ type: 'own_event_school_ge', count: Number(ownEvSchool[1]), school: ownEvSchool[2].trim() });
    } else {
      const ownEvShort = en.match(/if\s+you\s+have\s+(\d+)\s+or\s+more\s*,/i);
      if (ownEvShort && ctx.prevOwnEventSchool) {
        conds.push({ type: 'own_event_school_ge', count: Number(ownEvShort[1]), school: ctx.prevOwnEventSchool });
      }
    }
  }
  const ownEvNamedLe = en.match(/(\d+)\s+or\s+fewer\s+[“"]([^”"]+)[”"]\s+cards\s+in\s+your\s+Event\s+Area/i);
  if (ownEvNamedLe) {
    conds.push({ type: 'own_event_named_le', count: Number(ownEvNamedLe[1]), cardName: cleanQuote(ownEvNamedLe[2]) });
  }

  // Opponent Event Area counts
  const oppEvPhase = en.match(/(\d+)\s+or\s+more\s+cards\s+in\s+your\s+opponent[’']s\s+Event\s+Area\s+that\s+can\s+be\s+played\s+as\s+\[([^\]]+)\](?:\s+or\s+\[([^\]]+)\])?/i);
  if (oppEvPhase) {
    conds.push({
      type: 'opp_event_phase_ge',
      count: Number(oppEvPhase[1]),
      phases: [oppEvPhase[2].toLowerCase(), oppEvPhase[3]?.toLowerCase()].filter(Boolean),
    });
  } else {
    const oppEvAny = en.match(/(\d+)\s+or\s+more\s+cards\s+in\s+your\s+opponent[’']s\s+Event\s+Area/i);
    if (oppEvAny) conds.push({ type: 'opp_event_ge', count: Number(oppEvAny[1]) });
  }
  const oppEvRemLe = en.match(/(\d+)\s+or\s+fewer\s+cards\s+remaining\s+in\s+your\s+opponent[’']s\s+Event\s+Area/i);
  if (oppEvRemLe) conds.push({ type: 'opp_event_le', count: Number(oppEvRemLe[1]) });

  // Entered on top of specific character/school
  const onTopName = en.match(/entered\s+(?:from\s+your\s+hand\s+)?on\s+top\s+of\s+(?:a\s+)?character\s+named\s+[“"]([^”"]+)[”"]/i);
  if (onTopName) conds.push({ type: 'entered_on_name', name: cleanQuote(onTopName[1]) });
  if (/entered\s+on\s+top\s+of\s+a\s+Karasuno\s+character/i.test(en)) conds.push({ type: 'entered_on_school', school: 'Karasuno' });

  return conds;
}

function parseCosts(en, triggerKind) {
  const costs = [];

  if (triggerKind === 'hand_trap') {
    costs.push({ type: 'discard_self' });
    return costs;
  }

  // Pay N Guts (from self area, specific area, two areas, or total from court)
  const payTwoAreas = en.match(/pay a total of (\d+) Guts from your Set Area and your Attack Area/i);
  const payCourt = en.match(/pay a total of (\d+) Guts from your court/i);
  const paySpecArea = en.match(/pay (\d+) Guts from your (Receive|Set|Attack|Serve) Area/i);
  const paySelf = en.match(/(?:may|and) pay (\d+) Guts/i);

  if (payTwoAreas) {
    costs.push({ type: 'pay_guts', count: Number(payTwoAreas[1]), scope: ['set', 'attack'] });
  } else if (payCourt) {
    costs.push({ type: 'pay_guts', count: Number(payCourt[1]), scope: 'court' });
  } else if (paySpecArea) {
    costs.push({ type: 'pay_guts', count: Number(paySpecArea[1]), scope: [paySpecArea[2].toLowerCase()] });
  } else if (paySelf) {
    costs.push({ type: 'pay_guts', count: Number(paySelf[1]), scope: 'self' });
  }

  // Discard from hand
  const discSchool = en.match(/may discard (\d+|a|an) ([A-Za-z ]+?) card/i);
  const discNamed = en.match(/may discard (\d+) [“"]([^”"]+)[”"] from your hand/i);
  const discAny = en.match(/may discard (\d+) cards?(?: from your hand)?/i);
  if (discNamed) {
    costs.push({ type: 'discard_hand', count: Number(discNamed[1]), cardName: cleanQuote(discNamed[2]) });
  } else if (discSchool && !/^(card|cards)$/i.test(discSchool[2].trim())) {
    const discCnt = /^(?:a|an)$/i.test(discSchool[1]) ? 1 : Number(discSchool[1]);
    const schoolTxt = discSchool[2].trim();
    if (/without an ability/i.test(en)) {
      costs.push({ type: 'discard_hand', count: discCnt, school: schoolTxt.replace(/ character/i, '').trim(), vanillaOnly: true });
    } else {
      costs.push({ type: 'discard_hand', count: discCnt, school: schoolTxt.replace(/ character/i, '').trim() });
    }
  } else if (discAny) {
    costs.push({ type: 'discard_hand', count: Number(discAny[1]) });
  }

  // Send 1 Event card from hand to Event Area
  const sendEv = en.match(/may send 1 (?:([A-Za-z ]+?) )?Event card from your hand into your Event Area/i);
  if (sendEv) {
    costs.push({ type: 'send_event_from_hand', school: sendEv[1]?.trim() || null });
  }

  // Mill top N as cost
  const millCost = en.match(/may send the top (\d+|card) (?:cards? )?of your deck (?:in)?to (?:your |the )?Drop Area/i);
  if (millCost) {
    costs.push({ type: 'mill_top', count: millCost[1] === 'card' ? 1 : Number(millCost[1]) });
  }

  // Send card from hand to bottom of deck
  if (/may send 1 card from your hand to the bottom of your deck/i.test(en)) {
    costs.push({ type: 'hand_to_deck_bottom', count: 1 });
  }

  // Put self on bottom of deck or drop as cost
  if (/may put this character on the bottom of your deck/i.test(en)) {
    costs.push({ type: 'self_to_deck_bottom' });
  }
  if (/may send this (?:card|character) (?:in)?to the Drop Area/i.test(en)) {
    costs.push({ type: 'self_to_drop' });
  }

  // Send Block Area character to Drop Area as cost (HV-P01-091 Fukurodani)
  if (/may send that character from your Block Area into the Drop Area/i.test(en)) {
    costs.push({ type: 'send_block_to_drop', school: 'Fukurodani' });
  }

  // Coin toss (Tendo!)
  if (/may toss a coin once/i.test(en)) {
    costs.push({ type: 'coin_toss' });
  }

  // Shout flavor (Tadashi!! / Fly the Nest, Hinagarasu!)
  const shout = en.match(/(?:say|shout) [“"]([^”"]+)[”"]/i);
  if (shout) {
    costs.push({ type: 'shout', phrase: shout[1] });
  }

  return costs;
}

function splitByIfSegments(text) {
  return text
    .split(/(?<=[.!?\n])\s*(?=(?:(?:Then|In addition),?\s*)?If\b(?!\s+you\s+(?:added|do)\b)|(?:(?:Then|In addition),?\s*)?You may (?:pay|discard|send)\b[^.!?\n]*?to use the following skill)/i)
    .map((s) => s.trim())
    .filter(Boolean);
}

function inferZoneContext(text) {
  if (/Receive\s+Area/i.test(text)) return 'receive';
  if (/Block\s+Area/i.test(text)) return 'block';
  if (/Attack\s+Area/i.test(text)) return 'attack';
  if (/Set\s+Area/i.test(text)) return 'set';
  if (/Serve\s+Area/i.test(text)) return 'serve';
  return null;
}

function parseEffects(en) {
  // Strip bracket header line (e.g. "[Enter][Attack Area]" or "[Attack]")
  const lines = en.split('\n');
  const firstLine = (lines[0] || '').trim();
  const body = /^\[/.test(firstLine)
    ? lines.slice(1).join('\n').replace(/^\[Turn\s*1\]\s*/i, '').trim()
    : en.trim();

  // 1) Branch choice (Choose one of the following)
  if (/choose one of the following/i.test(body)) {
    const bullets = body.split(/▶/).slice(1).map((s) => s.trim());
    if (bullets.length >= 2) {
      const prefix = body.split(/choose one of the following/i)[0];
      const preEff = parseSimpleEffects(prefix);
      return [
        ...preEff,
        {
          type: 'choose_branch',
          branches: bullets.map((b, idx) => ({
            id: `branch_${idx}`,
            en: b,
            effects: parseSimpleEffects(b),
          })),
        },
      ];
    }
  }

  // 2) "Do/use all of the following" bulleted list (Tsukishima, Lev Haiba, PERFECTO!, Daichi)
  if (/▶/.test(body)) {
    const parts = body.split(/▶/).map((s) => s.trim()).filter(Boolean);
    const header = parts[0] || '';
    const bullets = parts.slice(1);
    const headerSegs = splitByIfSegments(header);
    const out = [];
    let bulletInheritedConds = [];

    for (let i = 0; i < headerSegs.length; i++) {
      const seg = headerSegs[i];
      const isIfSeg = /^(?:(?:Then|In addition),?\s*)?If\b/i.test(seg);
      const segConds = isIfSeg ? parseConditions(seg) : [];
      const segEffs = parseSimpleEffects(seg);
      if (i === headerSegs.length - 1 && isIfSeg) {
        bulletInheritedConds = segConds;
      }
      for (const e of segEffs) {
        out.push(segConds.length > 0 ? { ...e, conds: segConds } : e);
      }
    }

    for (const b of bullets) {
      const bIsIf = /^(?:(?:Then|In addition),?\s*)?If\b/i.test(b);
      const bConds = [...bulletInheritedConds, ...(bIsIf ? parseConditions(b) : [])];
      const bEffs = parseSimpleEffects(b);
      for (const e of bEffs) {
        out.push(bConds.length > 0 ? { ...e, conds: bConds } : e);
      }
    }
    return out;
  }

  // 3) Standard multi-sentence body -> split cleanly at each mid-text "If ..." clause!
  // Special cases: atomic skills ("If heads... If tails...", Date Tech mill-3-if-all-Date-Tech) stay whole inside parseSimpleEffects
  if (
    /If heads, this character gets \+4 Block Point/i.test(body) ||
    /Send the top 3 cards of your deck to the Drop Area\. If all of those cards are Date Tech/i.test(body)
  ) {
    return parseSimpleEffects(body);
  }

  const segments = splitByIfSegments(body);
  if (segments.length <= 1) {
    return parseSimpleEffects(body);
  }

  const out = [];
  const ctx = { prevZone: null, prevBlockSchool: null, prevOwnEventSchool: null };
  for (let i = 0; i < segments.length; i++) {
    const seg = segments[i];
    const isLeadingGate = i === 0 && /^(?:If\b|You may use this skill if\b)/i.test(seg);
    const isMidIf = i > 0 && /^(?:(?:Then|In addition),?\s*)?If\b/i.test(seg);
    const segConds = isMidIf ? parseConditions(seg, ctx) : [];
    const hasSubCost = i > 0 && /you\s+may\s+(?:pay|discard|send)\b/i.test(seg);
    const segEffs = parseSimpleEffects(seg);
    for (const e of segEffs) {
      out.push({
        ...e,
        ...(segConds.length > 0 ? { conds: segConds } : {}),
        ...(hasSubCost ? { requiresSubCost: true } : {}),
      });
    }
    const z = inferZoneContext(seg);
    if (z) ctx.prevZone = z;
    const bs = seg.match(/(\d+)(?:\s+or\s+more)?\s+([A-Za-z ]+?)\s+characters\s+in\s+your\s+Block\s+Area/i);
    if (bs) ctx.prevBlockSchool = bs[2].trim();
    const oes = seg.match(/have\s+(\d+)\s+or\s+more\s+([A-Za-z ]+?)\s+Event\s+cards\s+in\s+your\s+Event\s+Area/i);
    if (oes) ctx.prevOwnEventSchool = oes[2].trim();
    if (isLeadingGate) {
      // Leading gate already handled by top-level def.conditions
    }
  }
  return out;
}

function parseSimpleEffects(en) {
  const effects = [];

  // Coin toss special (Satori Tendo)
  if (/If heads, this character gets \+4 Block Point/i.test(en)) {
    effects.push({ type: 'coin_toss_tendo', headsBuff: 4, tailsMill: 3 });
    return effects;
  }

  // Draw cards
  const drawUntil = en.match(/draw cards until you have (\d+) cards in your hand/i);
  if (drawUntil && !/when your opponent declares Lost/i.test(en)) {
    effects.push({ type: 'draw_until', targetHand: Number(drawUntil[1]) });
  } else {
    const drawM = en.match(/\bDraw (?:up to )?(\d+) (?:additional )?cards?/i);
    if (drawM) {
      const onlyReceiveDraw = /If it is during the Receive Phase,\s*draw 1 card/i.test(en);
      effects.push({ type: 'draw', count: Number(drawM[1]), ...(onlyReceiveDraw ? { onlyInPhase: 'receive' } : {}) });
    }
  }

  // Then discard 1 card
  if (/then,? discard (\d+) card/i.test(en)) {
    effects.push({ type: 'discard_after', count: Number(en.match(/then,? discard (\d+) card/i)[1]) });
  }

  // Choose 1 parameter +N
  const chooseParam = en.match(/(?:Choose )?1 parameter of (?:this character|one of your ([A-Za-z ]+?) characters?|one of your characters named [“"]([^”"]+)[”"]|one of your characters)\.? That parameter gets \+(\d+)/i);
  if (chooseParam) {
    effects.push({
      type: 'choose_param_buff',
      amount: Number(chooseParam[3]),
      target: /this character/i.test(chooseParam[0]) ? 'self' : 'ally',
      school: chooseParam[1]?.trim() || null,
      cardName: chooseParam[2] ? cleanQuote(chooseParam[2]) : null,
    });
  } else if (/1 parameter of one of your Inarizaki characters gets \+1/i.test(en)) {
    effects.push({ type: 'choose_param_buff', amount: 1, target: 'ally', school: 'Inarizaki' });
  }

  // Play Guts from Attack/Set Area into court (Kenma HV-P01-019 / HV-P02-060, Shirabu/Ushijima HV-P02-096, PERFECTO! HV-P02-087)
  const kenmaGutsPlay = en.match(/Choose 1 ([A-Za-z ]+?) card from the Guts in your Attack Area and play that character into the Attack Area/i);
  const namedGutsPlay = en.match(/Play up to 1 [“"]([^”"]+)[”"](?: from the Guts in your (Attack|Set) Area| Guts) into your (Attack|Set) Area/i);
  if (kenmaGutsPlay) {
    const bonusM = en.match(/that character gets \+(\d+) Attack Point/i);
    effects.push({
      type: 'play_guts_to_zone',
      zone: 'attack',
      school: kenmaGutsPlay[1].trim(),
      buffStat: bonusM ? 'attack' : null,
      buffAmount: bonusM ? Number(bonusM[1]) : 0,
    });
  } else if (namedGutsPlay) {
    const targetZ = (namedGutsPlay[3] || namedGutsPlay[2] || 'attack').toLowerCase();
    const bonusM = en.match(/that character gets \+(\d+) (Attack|Set) Point/i);
    effects.push({
      type: 'play_guts_to_zone',
      zone: targetZ,
      school: null,
      cardName: cleanQuote(namedGutsPlay[1]),
      optionalPick: true,
      buffStat: bonusM ? STAT_MAP[bonusM[2].charAt(0).toUpperCase() + bonusM[2].slice(1).toLowerCase()] : null,
      buffAmount: bonusM ? Number(bonusM[1]) : 0,
    });
  } else if (/Play 1 Guts from your Attack Area into your Attack Area/i.test(en)) {
    effects.push({ type: 'play_guts_to_zone', zone: 'attack', school: null, buffStat: null, buffAmount: 0 });
  }

  // Direct stat buffs (+N Serve/Block/Receive/Set/Attack Point)
  const statMatches = [...en.matchAll(/([^.!?\n]*?)(?:gets?(?: an additional)? \+(\d+) (Serve|Block|Receive|Set|Attack) Point)/gi)];
  for (const m of statMatches) {
    const clause = m[1] || '';
    const amount = Number(m[2]);
    const stat = STAT_MAP[m[3].charAt(0).toUpperCase() + m[3].slice(1).toLowerCase()];
    const isAdditional = /additional/i.test(m[0]);
    if ((kenmaGutsPlay || namedGutsPlay) && stat === 'attack' && /that character/i.test(clause)) continue; // handled on played Guts card!
    const isSelfTarget = /\bthis character\b/i.test(clause);
    const namedM = !isSelfTarget ? clause.match(/named [“"]([^”"]+)[”"]/i) : null;
    const schoolM = !isSelfTarget ? clause.match(/one of your ([A-Za-z ]+?) characters/i) : null;
    const exactStatM = !isSelfTarget ? clause.match(/with (Serve|Block|Receive|Set|Attack) Point of (\d+)/i) : null;
    const cardName = namedM ? cleanQuote(namedM[1]) : null;
    const school = schoolM && !/^(characters|character)$/i.test(schoolM[1].trim()) ? schoolM[1].trim() : null;
    const exactStatValue = exactStatM ? Number(exactStatM[2]) : null;
    if (!isAdditional) {
      effects.push({
        type: 'buff_stat',
        stat,
        amount,
        target: isSelfTarget ? 'self' : 'active_ally',
        ...(cardName ? { cardName } : {}),
        ...(school ? { school } : {}),
        ...(exactStatValue !== null ? { exactStatValue } : {}),
      });
    } else {
      effects.push({
        type: 'buff_stat_conditional',
        stat,
        amount,
        ...(cardName ? { cardName } : {}),
        ...(school ? { school } : {}),
        ...(exactStatValue !== null ? { exactStatValue } : {}),
      });
    }
  }

  // Set stat to fixed value (e.g. set Receive Point to 7, set Serve Point to 6)
  const setStat = en.match(/set (?:its|that character[’']s) (Serve|Block|Receive|Set|Attack) Point to (\d+)/i);
  if (setStat) {
    const stat = STAT_MAP[setStat[1].charAt(0).toUpperCase() + setStat[1].slice(1).toLowerCase()];
    const isTadashiServe = /If it is during the Serve Phase and the character in your Serve Area is [“"]Tadashi Yamaguchi[”"]/i.test(en);
    effects.push({
      type: 'set_stat',
      stat,
      value: Number(setStat[2]),
      ...(isTadashiServe ? { onlyInPhase: 'serve', requireZoneChar: { zone: 'serve', name: 'Tadashi Yamaguchi' } } : {}),
    });
  }

  // Reset Receive Point to original
  if (/set the Receive Point of one of your Karasuno character in your Receive Area to its original Receive Point/i.test(en)) {
    effects.push({ type: 'reset_stat_original', zone: 'receive', stat: 'receive' });
  }

  // Opponent hand shuffle & redraw (Oikawa / Tsukishima)
  const oppShuffle = en.match(/opponent shuffles all cards from their hand into their deck, then draws (\d+) cards/i);
  if (oppShuffle) {
    effects.push({ type: 'opp_shuffle_draw', count: Number(oppShuffle[1]) });
  }

  // Opponent discards 1 card
  if (/they discard 1 card/i.test(en) && !/except by drawing/i.test(en)) {
    effects.push({ type: 'opp_discard', count: 1 });
  }

  // Look at top N cards & pick 1 to hand
  const topN = en.match(/(?:Look at the top (\d+) cards|Reveal the top card) of your deck/i);
  if (topN) {
    const count = topN[1] ? Number(topN[1]) : 1;
    const schoolFilter = en.match(/Reveal up to 1 ([A-Za-z ]+?) (?:character )?card/i)?.[1]?.trim() || null;
    const nameMatches = [...en.matchAll(/named [“"]([^”"]+)[”"](?: or [“"]([^”"]+)[”"])?/gi)];
    const names = nameMatches.flatMap((x) => [x[1], x[2]].filter(Boolean).map(cleanQuote));
    if (count > 1 || names.length > 0 || schoolFilter) {
      effects.push({ type: 'peek_top_add', count, school: schoolFilter, names });
    } else {
      effects.push({ type: 'reveal_top_inspect', count });
    }
  }

  // Multi-name Drop recovery (e.g., Atsumu/Osamu/Miya Twins or Hinata/Kageyama)
  const multiDropNames = /from your Drop Area to your hand/i.test(en)
    ? [...en.matchAll(/up to 1 [“"]([^”"]+)[”"]/gi)].map((m) => cleanQuote(m[1]))
    : [];
  if (multiDropNames.length >= 2) {
    effects.push({ type: 'recover_drop_multi', names: multiDropNames, discardIfFull: /If you added 3 cards this way, discard 1 card/i.test(en) });
  } else {
    // Recover from Drop Area to Hand
    const dropRec = en.match(/Add (?:up to )?(\d+) (?:(?:([A-Za-z ]+?) )?(?:character )?cards?(?: without an ability)?|card named [“"]([^”"]+)[”"]|[“"]([^”"]+)[”"]) from your Drop Area to your hand/i);
    if (dropRec) {
      effects.push({
        type: 'recover_drop',
        count: Number(dropRec[1]),
        school: dropRec[2]?.replace(/WS or MB|character/gi, '').trim() || null,
        cardName: cleanQuote(dropRec[3] || dropRec[4] || ''),
        vanillaOnly: /without an ability/i.test(en),
      });
    }
  }

  // Date Tech hand-trap mill 3 -> play vanilla Side Blocker from Drop
  if (/Send the top 3 cards of your deck to the Drop Area\. If all of those cards are Date Tech/i.test(en)) {
    effects.push({ type: 'mill_and_play_date_tech', count: 3 });
  }

  // Discard 2 or set all parameters to 0 (HV-P02-064)
  if (/set all parameters of this character to 0/i.test(en)) {
    effects.push({ type: 'discard_or_zero', count: 2 });
  }

  // Lev Haiba: jump from Attack Area into Block Area as Side Blocker
  if (/Enter this character into your Block Area as a Side Blocker/i.test(en)) {
    effects.push({ type: 'move_self_to_block' });
  }

  // Opponent mills 3 / opponent draws / opponent discards when adding card except by drawing (HV-PR-027, HV-P01-057, HV-P01-087)
  if (/whenever they add a card to their hand except by drawing, they send the top 3 cards/i.test(en)) {
    effects.push({ type: 'apply_opp_debuffs', debuffs: [{ type: 'mill_on_non_draw_add', count: 3, label: 'Thêm bài ngoài rút: Mill 3' }] });
  }
  if (/whenever they add a card to their hand except by drawing, you draw 1 card/i.test(en)) {
    effects.push({ type: 'apply_opp_debuffs', debuffs: [{ type: 'draw_on_non_draw_add', count: 1, label: 'Thêm bài ngoài rút: Đối thủ rút 1' }] });
  }
  if (/whenever they add a card to their hand except by drawing, they discard 1 card/i.test(en)) {
    effects.push({ type: 'apply_opp_debuffs', debuffs: [{ type: 'discard_on_non_draw_add', count: 1, label: 'Thêm bài ngoài rút: Bỏ 1 lá' }] });
  }

  // Offense Point cannot be reduced during opponent's next turn (HV-PR-051)
  if (/During your opponent[’']s next turn, your Offense Point cannot be reduced/i.test(en)) {
    effects.push({ type: 'protect_my_offense_next_turn' });
  }

  // Turn enter choose-parameter aura (HV-P01-085 Nobuteru Irihata)
  const enterChooseAura = en.match(/During this turn, whenever your ([A-Za-z ]+?) characters? enter the court, choose 1 parameter of that character\. That parameter gets \+(\d+)/i);
  if (enterChooseAura) {
    effects.push({ type: 'add_turn_aura', school: enterChooseAura[1].trim(), chooseParam: true, amount: Number(enterChooseAura[2]) });
  }

  // Recover from Event Area to Hand (supports generic, school-filtered, and quoted card names like Atsumu Miya HV-D03-001)
  const evRecNamed = en.match(/add up to 1 [“"]([^”"]+)[”"] from your Event Area to your hand/i);
  const evRec = en.match(/add up to 1 (?:([A-Za-z ]+?) )?card(?: named [“"]([^”"]+)[”"])? from your Event Area to your hand/i);
  if (evRecNamed || evRec) {
    const bottomAfterIfAdded = /if you (?:added a card|do),?\s*put 1 card from your hand on the bottom of your deck/i.test(en) ? 1 : 0;
    const discardAfterIfAdded = /if you (?:added a card|do),?\s*discard 1 card from your hand/i.test(en) ? 1 : 0;
    effects.push({
      type: 'recover_event',
      count: 1,
      school: evRecNamed ? null : (evRec[1]?.trim() || null),
      cardName: cleanQuote(evRecNamed ? evRecNamed[1] : (evRec[2] || '')),
      ...(bottomAfterIfAdded ? { bottomAfterIfAdded } : {}),
      ...(discardAfterIfAdded ? { discardAfterIfAdded } : {}),
    });
  }

  // Recover from Guts to Hand
  const gutsRec = en.match(/add (\d+|up to 1) (?:([A-Za-z ]+?) )?(?:cards with different names from the Guts|Guts)/i);
  if (gutsRec) {
    const cnt = /up to 1/i.test(gutsRec[1]) ? 1 : Number(gutsRec[1]);
    effects.push({
      type: 'recover_guts',
      count: cnt,
      school: gutsRec[2]?.trim() || null,
      sameArea: /from (?:your Guts of )?one of your areas/i.test(en),
      sameSchool: /same affiliation/i.test(en),
      distinctNames: /different (?:card )?names/i.test(en),
    });
  }

  // Play from Drop into Attack / Block
  const playDrop = en.match(/play (?:up to )?1 [“"]([^”"]+)[”"] from your Drop Area (?:into your Attack Area|as a Side Blocker)/i);
  if (playDrop) {
    effects.push({
      type: 'play_from_drop',
      cardName: cleanQuote(playDrop[1]),
      targetZone: /Side Blocker/i.test(playDrop[0]) ? 'block' : 'attack',
    });
  }

  // Send opponent Event cards to Drop
  const oppEvDrop = en.match(/send up to (\d+) cards? from your opponent[’']s Event Area into (?:the|their) Drop Area/i);
  if (oppEvDrop) {
    effects.push({ type: 'mill_opp_event', count: Number(oppEvDrop[1]) });
  }

  // Send opponent Guts to Drop (Ushijima)
  const oppGutsDrop = en.match(/Send up to (\d+) Guts from your opponent[’']s Receive Area into their Drop Area/i);
  if (oppGutsDrop) {
    effects.push({ type: 'mill_opp_guts', zone: 'receive', count: Number(oppGutsDrop[1]) });
  }

  // End Block Phase and start Draw Phase (Aoba Johsai)
  if (/End the Block Phase immediately and start your Draw Phase/i.test(en)) {
    effects.push({ type: 'end_block_to_draw' });
  }

  // Reduce opponent attack offense (Fukurodani)
  if (/opponent gets -1 Offense Point/i.test(en)) {
    effects.push({ type: 'reduce_incoming_offense', amount: 1 });
  }

  // Next-turn restrictions & debuffs
  const debuffs = [];
  const maxBlock = en.match(/(?:can play no more than|cannot play more than) (\d+) characters? into their Block Area/i);
  if (maxBlock) debuffs.push({ type: 'max_blockers', max: Number(maxBlock[1]), label: `Tối đa ${maxBlock[1]} Chặn` });

  if (/cannot play characters with original Receive Point of 6 or more/i.test(en)) {
    debuffs.push({ type: 'ban_orig_receive_ge', value: 6, label: 'Cấm Đỡ gốc ≥ 6' });
  }
  if (/cannot play a? ?"?MB"? characters? (?:from their hand )?into their Attack Area/i.test(en)) {
    debuffs.push({ type: 'ban_pos_zone', pos: 'MB', zone: 'attack', label: 'Cấm MB vào Đập' });
  }
  if (/cannot play MB characters into their Block Area/i.test(en)) {
    debuffs.push({ type: 'ban_pos_zone', pos: 'MB', zone: 'block', label: 'Cấm MB vào Chặn' });
  }
  if (/cannot play S characters into their Set Area/i.test(en)) {
    debuffs.push({ type: 'ban_pos_zone', pos: 'S', zone: 'set', label: 'Cấm S vào Chuyền' });
  }
  if (/cannot play Event cards that can be played as \[Block\]/i.test(en)) {
    debuffs.push({ type: 'ban_event_phase', phase: 'block', label: 'Cấm Sự kiện [Chặn]' });
  }
  if (/cannot play Event cards that can be played as \[Set\] or \[Attack\]/i.test(en)) {
    debuffs.push({ type: 'ban_event_phase', phase: 'set', label: 'Cấm Sự kiện [Chuyền/Đập]' });
    debuffs.push({ type: 'ban_event_phase', phase: 'attack', label: 'Cấm Sự kiện [Chuyền/Đập]' });
  }
  if (/characters in their Receive Area and in their Set Area cannot use their abilities/i.test(en)) {
    debuffs.push({ type: 'silence_zones', zones: ['receive', 'set'], label: 'Vô hiệu hóa kỹ năng Khu Đỡ & Chuyền' });
  }
  if (/character in their Receive Area cannot use its ability/i.test(en)) {
    debuffs.push({ type: 'silence_zones', zones: ['receive'], label: 'Vô hiệu hóa kỹ năng Khu Đỡ' });
  }
  if (/treat your opponent[’']s Center Blocker[’']s Block Point as if it doesn[’']t exist/i.test(en)) {
    debuffs.push({ type: 'nullify_center_blocker', label: 'Vô hiệu hóa điểm Chắn giữa' });
  }
  if (/if their Block Defense Point is 6 or less, they fail to block/i.test(en)) {
    debuffs.push({ type: 'min_block_defense', value: 7, label: 'Chặn ≤ 6 thất bại' });
  }

  const nextStatDebuff = en.match(/whenever (?:a|their|your opponent[’']s) (?:(S) )?character(?: without an ability)? enters their (Receive|Set|Attack|Block) Area(?: as (?:the )?Center Blocker)?, that character gets [\u2212\u2013-](\d+) (Receive|Set|Attack|Block) Point/i);
  if (nextStatDebuff) {
    const stat = STAT_MAP[nextStatDebuff[4].charAt(0).toUpperCase() + nextStatDebuff[4].slice(1).toLowerCase()];
    const zone = nextStatDebuff[2].toLowerCase();
    const amount = Number(nextStatDebuff[3]);
    const zoneLabelMap = { serve: 'Khu Giao bóng', block: 'Khu Chặn bóng', receive: 'Khu Đỡ bóng', set: 'Khu Chuyền bóng', attack: 'Khu Đập bóng' };
    debuffs.push({
      type: 'zone_enter_debuff',
      zone,
      stat,
      amount,
      centerOnly: /Center Blocker/i.test(nextStatDebuff[0]),
      pos: nextStatDebuff[1] || null,
      label: `${zoneLabelMap[zone] || ('Khu ' + zone.toUpperCase())} -${amount}`,
    });
  }

  if (debuffs.length > 0) {
    const onlyServeDebuff = /If it is during the Serve Phase,/i.test(en);
    effects.push({ type: 'apply_opp_debuffs', debuffs, ...(onlyServeDebuff ? { onlyInPhase: 'serve' } : {}) });
  }

  // Keywords (Stuffed / Deflection / Feint / Block Out / Setter Dump / A Pass)
  const kws = parseKeywords(en);
  for (const kw of kws) {
    effects.push({ type: 'keyword', ...kw });
  }

  return effects;
}

export function compileCardSkill(card) {
  const p03Def = getHvP03SkillDef(card);
  if (p03Def) return p03Def;
  const p04Def = getHvP04SkillDef(card);
  if (p04Def) return p04Def;
  const prDef = getHvPrSkillDef(card);
  if (prDef) return prDef;

  const en = (card.skillEn || card.skill || '').trim();
  if (!en) return null;

  const duo = parseDuoSkill(en);
  if (duo) {
    return {
      cardId: card.cardId,
      ...duo,
      vi: card.skillVi || en,
      en,
    };
  }

  const trigger = parseTriggers(en, card.type);
  const lines = en.split('\n');
  const firstLine = (lines[0] || '').trim();
  const body = /^\[/.test(firstLine)
    ? lines.slice(1).join('\n').replace(/^\[Turn\s*1\]\s*/i, '').trim()
    : en.trim();

  const effects = parseEffects(en);
  const costs = parseCosts(en, trigger.kind);

  // Extract ONLY the leading gate conditions (segment 0 before any mid-text "If ...") so later bonus
  // "If ..." clauses only gate their own effects instead of blocking the entire card!
  const bodySegments = splitByIfSegments(body.split(/▶/)[0] || body);
  const leadSeg = bodySegments[0] || '';
  const leadHasGate = /^(?:If\b|You may use this skill if\b)/i.test(leadSeg);
  let conditions = leadHasGate ? parseConditions(leadSeg) : [];

  // If ALL effects are gated by the exact same mid-text condition (e.g. "You may pay 2 Guts. If 6+ Inarizaki in Drop, +3 Attack"),
  // hoist those conditions to top-level so we don't prompt the player to pay Guts for zero effect!
  if (conditions.length === 0 && effects.length > 0 && effects.every((e) => Array.isArray(e.conds) && e.conds.length > 0)) {
    conditions = [...effects[0].conds];
  }

  // Detect conditional sub-cost (e.g. Event: "Draw 1. If Attack Area is Hajime Iwaizumi, you may pay 2 Guts to get +2 Attack")
  const subCostEff = effects.find((e) => e.requiresSubCost && Array.isArray(e.conds) && e.conds.length > 0);
  const subCostConds = subCostEff ? [...subCostEff.conds] : [];

  // For Event cards, only block playing the Event when the very first sentence after [Phase] is a gate.
  const playConditions = card.type === 'event' ? (leadHasGate ? conditions : []) : conditions;
  const optional = /\bmay\b/i.test(en) || costs.length > 0 || effects.some((e) => ['choose_branch', 'choose_param_buff', 'coin_toss_tendo'].includes(e.type));

  return {
    cardId: card.cardId,
    trigger,
    conditions,
    playConditions,
    subCostConds,
    costs,
    effects,
    optional,
    vi: card.skillVi || en,
    en,
  };
}

export function compileAllSkills(cards) {
  const map = new Map();
  for (const card of cards) {
    const def = compileCardSkill(card);
    if (def) map.set(card.cardId, def);
  }
  return map;
}
