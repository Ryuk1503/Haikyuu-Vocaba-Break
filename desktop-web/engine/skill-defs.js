/**
 * HAIKYU!! VOBACA!! BREAK - Complete 179-Skill Compiler & Structured Definitions
 * Parses every official English card skill (all 344 cards / 179 unique skills) into
 * executable, interactive Auto-Skill steps (confirmations, duo name choices, coin toss,
 * card pickers, parameter choices, stat buffs, keywords, and next-turn restrictions).
 */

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
    return { kind: 'on_covered', area };
  }
  if (/when a character with original Attack Point of 3 enters your Attack Area/i.test(en)) {
    return { kind: 'watch_enter', watchArea: 'attack', selfArea: 'set', minOrigAttack: 3 };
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

function parseConditions(en) {
  const conds = [];

  // Hand count
  const handLe = en.match(/you have (\d+) or fewer cards in your hand/i);
  if (handLe) conds.push({ type: 'hand_le', count: Number(handLe[1]) });
  const oppHandLe = en.match(/opponent has (\d+) or fewer cards in their hand/i);
  if (oppHandLe) conds.push({ type: 'opp_hand_le', count: Number(oppHandLe[1]) });
  const oppHandGe = en.match(/opponent has (\d+) or more cards in their hand/i);
  if (oppHandGe) conds.push({ type: 'opp_hand_ge', count: Number(oppHandGe[1]) });

  // All characters belong to school
  const allSchool = en.match(/all of your characters are ([A-Za-z ]+?)(?: characters?| character|,|\.| and )/i);
  if (allSchool) conds.push({ type: 'all_school', school: allSchool[1].trim() });

  // 4+ different affiliations
  if (/4 or more characters with different affiliations/i.test(en)) {
    conds.push({ type: 'diff_schools_ge', count: 4, orSchool: /all of your characters are Kamomedai/i.test(en) ? 'Kamomedai' : null });
  }

  // Character in Set Area / Attack Area / Serve Area
  const setChar = en.match(/character in your Set Area is [“"]([^”"]+)[”"]/i);
  if (setChar) {
    const names = [cleanQuote(setChar[1])];
    const orName = en.match(/character in your Set Area is [“"][^”"]+[”"] or [“"]([^”"]+)[”"]/i);
    if (orName) names.push(cleanQuote(orName[1]));
    conds.push({ type: 'zone_char_name', zone: 'set', names });
  }
  const setSchoolS = en.match(/character in your Set Area is an? (?:[“"]S[”"] from ([A-Za-z ]+)|([A-Za-z ]+) S)/i);
  if (setSchoolS) {
    conds.push({ type: 'zone_char_school_pos', zone: 'set', school: (setSchoolS[1] || setSchoolS[2]).trim(), pos: 'S' });
  }
  const serveOrSet = en.match(/character in your Serve Area or Set Area is [“"]([^”"]+)[”"]/i);
  if (serveOrSet) conds.push({ type: 'any_zone_char_name', zones: ['serve', 'set'], names: [cleanQuote(serveOrSet[1])] });

  // Entered from hand check (e.g. Bokuto SR, Hinata R)
  if (/this character entered from your hand/i.test(en)) conds.push({ type: 'entered_from_hand' });

  // Odd guts in attack area
  if (/odd number of Guts in your Attack Area/i.test(en)) conds.push({ type: 'odd_guts', zone: 'attack' });

  // Score cards total <= 1
  if (/total (?:number )?of (?:1 or fewer Score|Score cards between both players is 1 or fewer)/i.test(en)) {
    conds.push({ type: 'total_scores_le', count: 1 });
  }

  // Opponent Offense Point >= N or <= N
  const offGe = en.match(/opponent[’']s Offense Point is (\d+) or more/i);
  if (offGe) conds.push({ type: 'opp_offense_ge', value: Number(offGe[1]) });
  const offLe = en.match(/opponent[’']s (?:Serve Offense Point or Attack Offense Point|Serve Offense Point|Offense Point) is (\d+) or less/i);
  if (offLe) conds.push({ type: 'opp_offense_le', value: Number(offLe[1]) });

  // Drop area 6+ different named Inarizaki
  if (/6 or more Inarizaki [Cc]harac?a?ter [Cc]ards with different names in your Drop Area/i.test(en)) {
    conds.push({ type: 'drop_unique_school_ge', school: 'Inarizaki', count: 6 });
  }

  // 3 Date Tech in Block Area
  if (/3 Date Tech characters in your Block Area/i.test(en)) {
    conds.push({ type: 'block_school_ge', school: 'Date Tech', count: 3 });
  }

  // Opponent Event Area counts
  const oppEvPhase = en.match(/(\d+) or more cards in your opponent[’']s Event Area that can be played as \[([^\]]+)\](?: or \[([^\]]+)\])?/i);
  if (oppEvPhase) {
    conds.push({
      type: 'opp_event_phase_ge',
      count: Number(oppEvPhase[1]),
      phases: [oppEvPhase[2].toLowerCase(), oppEvPhase[3]?.toLowerCase()].filter(Boolean),
    });
  } else {
    const oppEvAny = en.match(/(\d+) or more cards in your opponent[’']s Event Area/i);
    if (oppEvAny) conds.push({ type: 'opp_event_ge', count: Number(oppEvAny[1]) });
  }

  // Entered on top of specific character/school
  const onTopName = en.match(/entered (?:from your hand )?on top of (?:a )?character named [“"]([^”"]+)[”"]/i);
  if (onTopName) conds.push({ type: 'entered_on_name', name: cleanQuote(onTopName[1]) });
  if (/entered on top of a Karasuno character/i.test(en)) conds.push({ type: 'entered_on_school', school: 'Karasuno' });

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
  const paySelf = en.match(/may pay (\d+) Guts/i);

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
  const discSchool = en.match(/may discard (\d+) ([A-Za-z ]+?) card/i);
  const discNamed = en.match(/may discard (\d+) [“"]([^”"]+)[”"] from your hand/i);
  const discAny = en.match(/may discard (\d+) cards?(?: from your hand)?/i);
  if (discNamed) {
    costs.push({ type: 'discard_hand', count: Number(discNamed[1]), cardName: cleanQuote(discNamed[2]) });
  } else if (discSchool && !/^(card|cards)$/i.test(discSchool[2].trim())) {
    const schoolTxt = discSchool[2].trim();
    if (/without an ability/i.test(en)) {
      costs.push({ type: 'discard_hand', count: Number(discSchool[1]), school: schoolTxt.replace(/ character/i, '').trim(), vanillaOnly: true });
    } else {
      costs.push({ type: 'discard_hand', count: Number(discSchool[1]), school: schoolTxt.replace(/ character/i, '').trim() });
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
  const millCost = en.match(/may send the top (\d+|card) (?:cards? )?of your deck (?:in)?to (?:your )?Drop Area/i);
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

function parseEffects(en) {
  const effects = [];

  // Branch choice (Choose one of the following)
  if (/choose one of the following/i.test(en)) {
    const bullets = en.split(/▶/).slice(1).map((s) => s.trim());
    if (bullets.length >= 2) {
      effects.push({
        type: 'choose_branch',
        branches: bullets.map((b, idx) => ({
          id: `branch_${idx}`,
          en: b,
          effects: parseSimpleEffects(b),
        })),
      });
      // Also parse prefix before "Choose one of the following" (like Draw 1 card)
      const prefix = en.split(/choose one of the following/i)[0];
      const preEff = parseSimpleEffects(prefix);
      return [...preEff, ...effects];
    }
  }

  return parseSimpleEffects(en);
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
    const drawM = en.match(/\bDraw (?:up to )?(\d+) cards?/i);
    if (drawM) effects.push({ type: 'draw', count: Number(drawM[1]) });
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

  // Direct stat buffs (+N Serve/Block/Receive/Set/Attack Point)
  const statMatches = [...en.matchAll(/(?:gets?(?: an additional)? \+(\d+) (Serve|Block|Receive|Set|Attack) Point)/gi)];
  for (const m of statMatches) {
    const amount = Number(m[1]);
    const stat = STAT_MAP[m[2].charAt(0).toUpperCase() + m[2].slice(1).toLowerCase()];
    const isAdditional = /additional/i.test(m[0]);
    if (!isAdditional) {
      effects.push({ type: 'buff_stat', stat, amount, target: /this character/i.test(en) ? 'self' : 'active_ally' });
    } else {
      effects.push({ type: 'buff_stat_conditional', stat, amount });
    }
  }

  // Set stat to fixed value (e.g. set Receive Point to 7, set Serve Point to 6)
  const setStat = en.match(/set (?:its|that character[’']s) (Serve|Block|Receive|Set|Attack) Point to (\d+)/i);
  if (setStat) {
    const stat = STAT_MAP[setStat[1].charAt(0).toUpperCase() + setStat[1].slice(1).toLowerCase()];
    effects.push({ type: 'set_stat', stat, value: Number(setStat[2]) });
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

  // Opponent mills 3 when adding card except by drawing (HV-PR-027)
  if (/whenever they add a card to their hand except by drawing, they send the top 3 cards/i.test(en)) {
    effects.push({ type: 'apply_opp_debuffs', debuffs: [{ type: 'mill_on_non_draw_add', count: 3, label: 'Thêm bài ngoài rút: Mill 3' }] });
  }

  // Recover from Event Area to Hand
  const evRec = en.match(/add up to 1 (?:([A-Za-z ]+?) )?card(?: named [“"]([^”"]+)[”"])? from your Event Area to your hand/i);
  if (evRec) {
    effects.push({ type: 'recover_event', count: 1, school: evRec[1]?.trim() || null, cardName: cleanQuote(evRec[2] || '') });
  }

  // Recover from Guts to Hand
  const gutsRec = en.match(/add (\d+|up to 1) (?:([A-Za-z ]+?) )?(?:cards with different names from the Guts|Guts)/i);
  if (gutsRec) {
    const cnt = /up to 1/i.test(gutsRec[1]) ? 1 : Number(gutsRec[1]);
    effects.push({ type: 'recover_guts', count: cnt, school: gutsRec[2]?.trim() || null });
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
    debuffs.push({ type: 'ban_event_phase', phase: 'block', label: 'Cấm Event [Chặn]' });
  }
  if (/cannot play Event cards that can be played as \[Set\] or \[Attack\]/i.test(en)) {
    debuffs.push({ type: 'ban_event_phase', phase: 'set', label: 'Cấm Event [Chuyền/Đập]' });
    debuffs.push({ type: 'ban_event_phase', phase: 'attack', label: 'Cấm Event [Chuyền/Đập]' });
  }
  if (/characters in their Receive Area and in their Set Area cannot use their abilities/i.test(en)) {
    debuffs.push({ type: 'silence_zones', zones: ['receive', 'set'], label: 'Khóa skill Đỡ & Chuyền' });
  }
  if (/character in their Receive Area cannot use its ability/i.test(en)) {
    debuffs.push({ type: 'silence_zones', zones: ['receive'], label: 'Khóa skill Khu Đỡ' });
  }
  if (/treat your opponent[’']s Center Blocker[’']s Block Point as if it doesn[’']t exist/i.test(en)) {
    debuffs.push({ type: 'nullify_center_blocker', label: 'Vô hiệu điểm Chắn giữa' });
  }
  if (/if their Block Defense Point is 6 or less, they fail to block/i.test(en)) {
    debuffs.push({ type: 'min_block_defense', value: 7, label: 'Chặn ≤ 6 thất bại' });
  }

  const nextStatDebuff = en.match(/whenever (?:a|their|your opponent[’']s) (?:(S) )?character(?: without an ability)? enters their (Receive|Set|Attack|Block) Area(?: as (?:the )?Center Blocker)?, that character gets [\u2212\u2013-](\d+) (Receive|Set|Attack|Block) Point/i);
  if (nextStatDebuff) {
    const stat = STAT_MAP[nextStatDebuff[4].charAt(0).toUpperCase() + nextStatDebuff[4].slice(1).toLowerCase()];
    const zone = nextStatDebuff[2].toLowerCase();
    const amount = Number(nextStatDebuff[3]);
    debuffs.push({
      type: 'zone_enter_debuff',
      zone,
      stat,
      amount,
      centerOnly: /Center Blocker/i.test(nextStatDebuff[0]),
      pos: nextStatDebuff[1] || null,
      label: `Khu ${zone.toUpperCase()} -${amount}`,
    });
  }

  if (debuffs.length > 0) {
    effects.push({ type: 'apply_opp_debuffs', debuffs });
  }

  // Keywords (Stuffed / Deflection / Feint / Block Out / Setter Dump / A Pass)
  const kws = parseKeywords(en);
  for (const kw of kws) {
    effects.push({ type: 'keyword', ...kw });
  }

  return effects;
}

export function compileCardSkill(card) {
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
  const conditions = parseConditions(en);
  // For Event cards, only block playing the Event when the very first sentence after [Phase]
  // is a gate ("If ..." or "You may use this skill if ..."). Events that start with "Draw 1 card."
  // are ALWAYS playable in their phase's Free Step even if their later bonus "If ..." isn't met!
  let playConditions = conditions;
  if (card.type === 'event') {
    const body = en.split('\n').slice(1).join(' ').replace(/^\[Turn\s*1\]\s*/i, '').trim();
    const startsWithGate = /^(?:If\b|You may use this skill if\b)/i.test(body);
    playConditions = startsWithGate ? conditions : [];
  }
  const costs = parseCosts(en, trigger.kind);
  const effects = parseEffects(en);
  const optional = /\bmay\b/i.test(en) || costs.length > 0 || effects.some((e) => ['choose_branch', 'choose_param_buff', 'coin_toss_tendo'].includes(e.type));

  return {
    cardId: card.cardId,
    trigger,
    conditions,
    playConditions,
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
