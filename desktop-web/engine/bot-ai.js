/**
 * HAIKYU!! VOBACA!! BREAK — Tactical Skill-Aware Bot AI (v2)
 * Plans multi-phase rallies across all 4 Sets (HV-P01..P04 + HV-D01..D03 + HV-PR):
 * - Full cost & effect simulator (buffs, set_stat, keywords, draw, recover, peek, debuffs, watch_enter combos)
 * - Smart resource conservation (never wastes Guts/Hand on overkill receive/block; saves Guts for combos)
 * - Set + Attack pair optimizer aware of Same-Touch, Back Attack (Kageyama/Kuroo), Sync Attack (Sugawara),
 *   Komori-Kageyama, Oikawa-Iwaizumi, and iconic duos
 * - Full Hand-Trap support across ALL phases (Draw, Receive, Block, Attack)
 * - Smart Block vs Receive evaluation (respects noReduce, min_block_defense, Stuffed, Deflection, lethal pressure)
 * - Context-aware Mulligan, Branch Choice, Parameter Choice, Guts Payment, and Discard selection
 */

function estimateSkillBonus(engine, state, botPlayer, card, targetZone, statKey) {
  const def = engine.skillMap.get(card.cardId);
  if (!def || def.kind === 'duo_name') {
    return { bonus: 0, setVal: null, stuffed: 0, deflection: 0, draw: 0, value: 0, canUse: false };
  }
  const baseZone = targetZone.startsWith('block-') ? 'block' : targetZone;
  if (def.trigger?.kind !== 'enter' || !def.trigger.areas.includes(baseZone)) {
    return { bonus: 0, setVal: null, stuffed: 0, deflection: 0, draw: 0, value: 0, canUse: false };
  }

  // Simulate post-cover Guts count if placing onto an already-occupied zone
  const existing = state.zones[botPlayer][targetZone];
  const gutsZone = baseZone;
  const extraGuts = existing && (targetZone === 'block-center' || !targetZone.startsWith('block-')) ? 1 : 0;

  let canPay = true;
  let costWeight = 0;
  for (const cost of def.costs || []) {
    if (cost.type === 'pay_guts') {
      const scope = cost.scope === 'areas' ? (cost.areas || []) : cost.scope;
      const avail = engine.getAvailableGuts(state, botPlayer, scope, targetZone).length + extraGuts;
      if (avail < cost.count) canPay = false;
      costWeight += (cost.count || 1) * 0.2;
    } else if (cost.type === 'pay_guts_each_areas') {
      for (const z of cost.areas || []) {
        const extra = z === gutsZone ? extraGuts : 0;
        if ((state.guts[botPlayer][z]?.length || 0) + extra < (cost.perArea || 1)) canPay = false;
      }
      costWeight += 0.8;
    } else if (cost.type === 'discard_hand') {
      const remHand = state.hands[botPlayer].filter((c) => c.uniqueId !== card.uniqueId);
      const elig = remHand.filter((c) =>
        (!cost.cardName || c.name === cost.cardName) &&
        (!cost.school || engine.matchesSchool(c, cost.school)) &&
        (!cost.vanillaOnly || (!c.skill && !c.skillVi)),
      );
      if (elig.length < cost.count) canPay = false;
      costWeight += (cost.count || 1) * 0.9;
    } else if (cost.type === 'send_event_from_hand' || cost.type === 'hand_to_event') {
      const remHand = state.hands[botPlayer].filter((c) => {
        if (c.uniqueId === card.uniqueId) return false;
        if (cost.type === 'send_event_from_hand' && c.type !== 'event') return false;
        if (cost.cardType && c.type !== cost.cardType) return false;
        if (cost.school && !engine.matchesSchool(c, cost.school)) return false;
        if (cost.pos && !engine.matchesPos(c, cost.pos)) return false;
        return true;
      });
      if (remHand.length < (cost.count || 1)) canPay = false;
      costWeight += 0.5;
    } else if (cost.type === 'drop_own_event') {
      const elig = (state.events[botPlayer] || []).filter((ev) => !cost.school || engine.matchesSchool(ev, cost.school));
      if (elig.length < (cost.count || 1)) canPay = false;
      costWeight += 0.3;
    } else if (cost.type === 'guts_on_top_self') {
      const list = state.guts[botPlayer][cost.zone || 'receive'] || [];
      const hasMatch = list.some((c) => !cost.cardName || engine.getCardName(c) === cost.cardName);
      if (!hasMatch) canPay = false;
    } else if (cost.type === 'hand_to_deck_bottom') {
      if (state.hands[botPlayer].length - 1 < (cost.count || 1)) canPay = false;
      costWeight += 0.6;
    } else if (cost.type === 'mill_top' || cost.type === 'mill_top_deck') {
      if (state.decks[botPlayer].length < (cost.count || 1)) canPay = false;
      costWeight += 0.1;
    }
  }
  if (!canPay) {
    return { bonus: 0, setVal: null, stuffed: 0, deflection: 0, draw: 0, value: 0, canUse: false };
  }

  // Simulate post-placement board state
  const simCtx = {
    coveredCard: existing || null,
    fromHand: true,
    extraGutsZone: extraGuts ? gutsZone : null,
    handDelta: -1,
    simPlay: { zone: targetZone, card },
  };
  if (!engine.checkConditions(state, botPlayer, def.conditions || [], simCtx)) {
    return { bonus: 0, setVal: null, stuffed: 0, deflection: 0, draw: 0, value: 0, canUse: false };
  }

  let bonus = 0;
  let setVal = null;
  let stuffed = 0;
  let deflection = 0;
  let draw = 0;
  let value = 0;

  for (const eff of def.effects || []) {
    if (Array.isArray(eff.conds) && eff.conds.length > 0 && !engine.checkConditions(state, botPlayer, eff.conds, simCtx)) {
      continue;
    }
    if ((eff.type === 'buff_stat' || eff.type === 'buff_stat_conditional') && eff.stat === statKey) {
      bonus += eff.amount;
    } else if (eff.type === 'set_stat' && eff.stat === statKey) {
      setVal = Math.max(setVal ?? 0, eff.value);
    } else if (eff.type === 'choose_param_buff') {
      bonus += eff.amount;
    } else if (eff.type === 'draw') {
      draw += eff.count;
      value += eff.count * 1.4;
    } else if (eff.type === 'draw_until') {
      const gained = Math.max(0, eff.targetHand - Math.max(0, state.hands[botPlayer].length - 1));
      draw += gained;
      value += gained * 1.4;
    } else if (eff.type === 'recover_drop' || eff.type === 'recover_event' || eff.type === 'recover_guts' || eff.type === 'recover_event_or_drop' || eff.type === 'peek_top_add') {
      value += 1.5;
    } else if (eff.type === 'apply_opp_debuffs' || eff.type === 'opp_discard' || eff.type === 'mill_opp_event' || eff.type === 'mill_opp_guts') {
      value += 1.3;
    } else if (eff.type === 'play_guts_to_zone' || eff.type === 'play_from_drop_to_zone' || eff.type === 'play_from_guts_to_zone') {
      bonus += (eff.buffAmount || 1) + 1;
      value += 1.5;
    } else if (eff.type === 'mill_event_tiers' && eff.stat === statKey) {
      bonus += 1.5;
    } else if (eff.type === 'mill_event_feint') {
      bonus += 2;
      value += 1.5;
    } else if (eff.type === 'keyword' && eff.keyword === 'stuffed') {
      stuffed = Math.max(stuffed, eff.value);
    } else if (eff.type === 'keyword' && eff.keyword === 'deflection') {
      deflection += eff.value;
    } else if (eff.type === 'keyword' && eff.keyword === 'a_pass') {
      bonus += eff.value;
    } else if (eff.type === 'keyword' && (eff.keyword === 'feint' || eff.keyword === 'block_out' || eff.keyword === 'setter_dump')) {
      bonus += 1.8;
    } else if (eff.type === 'coin_toss_tendo' && statKey === 'block') {
      bonus += 2;
    } else if (eff.type === 'choose_branch') {
      // Estimate best branch
      let bestBranchVal = 0;
      for (const b of eff.branches || []) {
        let bv = 0;
        for (const be of b.effects || []) {
          if (be.type === 'buff_stat' && be.stat === statKey) bv += be.amount;
          else if (be.type === 'set_stat' && be.stat === statKey) bv += Math.max(0, be.value - (Number(card[statKey]) || 0));
          else if (be.type === 'draw') bv += be.count * 1.3;
          else if (be.type === 'apply_opp_debuffs') bv += 1.2;
        }
        if (bv > bestBranchVal) bestBranchVal = bv;
      }
      bonus += bestBranchVal * 0.85;
    }
  }

  // Conserve tiny hands against expensive discard costs
  const hasDiscardCost = (def.costs || []).some((c) => c.type === 'discard_hand');
  if (hasDiscardCost && state.hands[botPlayer].length <= 2 && draw === 0) {
    return { bonus: 0, setVal: null, stuffed: 0, deflection: 0, draw: 0, value: 0, canUse: false };
  }

  return { bonus, setVal, stuffed, deflection, draw, value: value - costWeight, canUse: true };
}

function getEffectiveStat(engine, state, botPlayer, card, targetZone, statKey) {
  const base = Number(card[statKey]) || 0;
  const sk = estimateSkillBonus(engine, state, botPlayer, card, targetZone, statKey);
  const effectiveBase = sk.setVal !== null ? Math.max(base, sk.setVal) : base;
  return { total: effectiveBase + sk.bonus, base, ...sk };
}

/**
 * Estimate extra attack/set synergy from court watchers (watch_enter) when `card` enters `targetZone`!
 * Covers Back Attack (Kageyama HV-P03-020, Kuroo HV-P03-033), Sync Attack (Sugawara HV-P04-011),
 * Komori -> Kageyama (HV-P03-028), Oikawa -> Iwaizumi (HV-P04-016), Kindaichi (HV-P04-022).
 */
function estimateWatcherComboBonus(engine, state, botPlayer, card, targetZone) {
  let bonus = 0;
  const baseZone = targetZone.startsWith('block-') ? 'block' : targetZone;
  for (const [z, watcher] of Object.entries(state.zones[botPlayer] || {})) {
    if (!watcher) continue;
    const wDef = engine.skillMap.get(watcher.cardId);
    if (wDef?.trigger?.kind !== 'watch_enter') continue;
    const wt = wDef.trigger;
    const normZ = z.startsWith('block-') ? 'block' : z;
    const watchAreas = Array.isArray(wt.watchAreas) ? wt.watchAreas : [wt.watchArea];
    if (wt.selfArea !== normZ || !watchAreas.includes(baseZone)) continue;
    if (wt.minOrigAttack !== undefined && (Number(card.attack) || 0) !== wt.minOrigAttack) continue;
    if (wt.watchName && engine.getCardName(card) !== wt.watchName) continue;
    if (wt.watchSchool && !engine.matchesSchool(card, wt.watchSchool)) continue;
    if (wt.excludePos && engine.matchesPos(card, wt.excludePos)) continue;
    if (!engine.checkConditions(state, botPlayer, wDef.conditions || [], { zone: z, card: watcher })) continue;
    if (!engine.canPayCosts(state, botPlayer, wDef.costs || [], z)) continue;

    for (const eff of wDef.effects || []) {
      if (eff.type === 'back_attack') {
        const gain = Math.max(1, eff.value - (Number(card.attack) || 0)) + 2.0;
        bonus += gain;
      } else if (eff.type === 'keyword' && eff.keyword === 'sync_attack') {
        bonus += eff.value || 3;
      } else if (eff.type === 'add_turn_aura' && eff.byBackAttackOnly) {
        bonus += 3.5; // Komori setting up Kageyama Back Attack!
      } else if (eff.type === 'play_from_guts_to_zone') {
        bonus += 2.5; // Oikawa pulling Iwaizumi (4 Attack)
      } else if (eff.type === 'move_self_to_zone' && eff.zone === 'attack') {
        bonus += 2.0; // Kindaichi jumping into Attack
      } else if (eff.type === 'draw') {
        bonus += (eff.count || 1) * 1.2;
      } else if (eff.type === 'buff_stat') {
        bonus += eff.amount || 1;
      }
    }
  }
  return bonus;
}

function estimateReceiveBuffsInHand(engine, state, botPlayer, excludeId, baseRec = 0) {
  let extra = 0;
  let bestReplaceGain = 0;
  for (const c of state.hands[botPlayer] || []) {
    if (c.uniqueId === excludeId) continue;
    const def = engine.skillMap.get(c.cardId);
    if (!def) continue;
    if (c.type === 'event' && (def.trigger?.phases || []).includes('receive')) {
      for (const eff of def.effects || []) {
        if ((eff.type === 'buff_stat' || eff.type === 'buff_stat_conditional') && eff.stat === 'receive') extra += eff.amount;
        if (eff.type === 'choose_param_buff') extra += eff.amount;
      }
    } else if (def.trigger?.kind === 'hand_trap' && (def.trigger.phases || []).includes('receive')) {
      if (engine.checkConditions(state, botPlayer, def.conditions || [], { card: c })) {
        const enterEff = (def.effects || []).find((e) => e.type === 'enter_self_from_drop');
        if (enterEff) {
          const targetRec = (Number(c.receive) || 0) + (enterEff.buffAmount || 0);
          bestReplaceGain = Math.max(bestReplaceGain, targetRec - baseRec);
        } else {
          extra += 2;
        }
      }
    }
  }
  return extra + bestReplaceGain;
}

function estimateBestBlockPlan(engine, state, botPlayer) {
  const maxBlk = engine.getMaxBlockers(state, botPlayer);
  const handChars = (state.hands[botPlayer] || []).filter((c) => c.type === 'character' && !engine.hasDashStat(c, 'block'));
  const bestByName = new Map();
  for (const c of handChars) {
    const info = getEffectiveStat(engine, state, botPlayer, c, 'block-center', 'block');
    const prev = bestByName.get(c.name);
    if (!prev || info.total > prev.total || (info.total === prev.total && info.stuffed > prev.stuffed)) {
      bestByName.set(c.name, { card: c, ...info });
    }
  }
  const ranked = [...bestByName.values()].sort((a, b) => (b.total + (b.stuffed ? 1.5 : 0)) - (a.total + (a.stuffed ? 1.5 : 0)));
  const chosen = ranked.slice(0, maxBlk);
  const totalBlock = chosen.reduce((s, x) => s + x.total, 0);
  const maxStuffed = Math.max(0, ...chosen.map((x) => x.stuffed));
  const totalDeflection = chosen.reduce((s, x) => s + x.deflection, 0);

  let eventBonus = 0;
  for (const c of state.hands[botPlayer] || []) {
    if (c.type !== 'event') continue;
    const def = engine.skillMap.get(c.cardId);
    if ((def?.trigger?.phases || []).includes('block')) eventBonus += 1;
  }

  return { chosen, totalBlock: totalBlock + eventBonus, rawBlock: totalBlock, maxStuffed, totalDeflection };
}

/**
 * Context-aware card value score: protects pieces needed in the NEXT phase of the current turn!
 */
function cardKeepScore(card, phase = '') {
  if (card.type === 'event') return 3.6;
  const atk = Number(card.attack) || 0;
  const set = Number(card.toss) || 0;
  const rec = Number(card.receive) || 0;
  const blk = Number(card.block) || 0;
  const srv = Number(card.serve) || 0;
  const sk = card.skill ? 1.2 : 0;

  if (phase === 'receive') {
    // Next up: Set & Attack! Protect Setters and Attackers.
    return set * 1.45 + atk * 1.45 + rec * 0.7 + blk * 0.5 + srv * 0.3 + sk;
  }
  if (phase === 'set') {
    // Next up: Attack! Protect highest Attackers.
    return atk * 1.8 + rec * 0.9 + blk * 0.7 + set * 0.5 + srv * 0.3 + sk;
  }
  if (phase === 'attack' || phase === 'serve') {
    // Next turn we defend! Protect Receivers and Blockers.
    return rec * 1.5 + blk * 1.1 + atk * 0.9 + set * 0.9 + srv * 0.4 + sk;
  }
  return atk * 1.15 + set * 1.05 + rec * 1.05 + blk * 0.8 + srv * 0.6 + sk;
}

/**
 * Check if a skill gives non-stat strategic value (draw, recover, peek, debuff, back_attack, stuffed, etc.)
 * so Bot doesn't skip valuable utility skills even when current phase stat is already sufficient.
 */
function skillHasUtilityValue(def) {
  if (!def?.effects) return false;
  return def.effects.some((e) => [
    'draw', 'draw_until', 'recover_drop', 'recover_event', 'recover_guts', 'recover_event_or_drop',
    'peek_top_add', 'peek_chained', 'apply_opp_debuffs', 'opp_discard', 'mill_opp_event', 'mill_opp_guts',
    'back_attack', 'protect_my_offense_next_turn', 'add_turn_aura', 'play_guts_to_zone',
    'play_from_drop_to_zone', 'play_from_guts_to_zone', 'move_self_to_block', 'move_self_to_zone',
    'enter_self_from_drop', 'end_block_to_draw',
  ].includes(e.type) || (e.type === 'keyword' && ['stuffed', 'a_pass', 'feint', 'block_out', 'sync_attack', 'setter_dump'].includes(e.keyword)));
}

function chooseBestBranch(engine, state, botPlayer, prompt, validOpts) {
  const branches = prompt.onResolve?.branches || [];
  const phase = state.phase;
  const needed = state.incoming?.power || 0;
  let bestOpt = validOpts[0];
  let bestScore = -999;

  for (const opt of validOpts) {
    const b = branches.find((x) => x.id === opt.id);
    let score = 0;
    for (const eff of b?.effects || []) {
      if (eff.type === 'set_stat') {
        if ((phase === 'receive' && eff.stat === 'receive' && engine.getCurrentReceivePower(state, botPlayer) < needed) ||
            (phase === 'serve' && eff.stat === 'serve')) {
          score += eff.value * 1.5;
        } else {
          score += eff.value * 0.6;
        }
      } else if (eff.type === 'buff_stat') {
        const matchesPhase =
          (phase === 'receive' && eff.stat === 'receive') ||
          (phase === 'set' && eff.stat === 'toss') ||
          (phase === 'attack' && eff.stat === 'attack') ||
          (phase === 'block' && eff.stat === 'block') ||
          (phase === 'serve' && eff.stat === 'serve');
        score += (eff.amount || 1) * (matchesPhase ? 2.2 : 0.4);
      } else if (eff.type === 'recover_drop' || eff.type === 'recover_event' || eff.type === 'recover_guts') {
        const dropHasChar = (state.drops[botPlayer] || []).some((c) => c.type === 'character');
        score += dropHasChar ? 3.8 : 0.2;
      } else if (eff.type === 'draw') {
        score += (eff.count || 1) * 2.5;
      } else if (eff.type === 'apply_opp_debuffs' || eff.type === 'opp_discard') {
        score += 2.6;
      } else if (eff.type === 'keyword' && eff.keyword === 'stuffed') {
        score += 4.0;
      } else {
        score += 1.0;
      }
    }
    if (score > bestScore) {
      bestScore = score;
      bestOpt = opt;
    }
  }
  return bestOpt;
}

export function chooseBotAction(engine, state, botPlayer) {
  if (state.winner) return null;

  // =========================================================================
  // 1) SMART PROMPT RESOLUTION (Mulligan, Confirm, Choice, SelectCards)
  // =========================================================================
  const prompt = state.pendingPrompt;
  if (prompt) {
    if (prompt.simultaneous && prompt.mode === 'mulligan') {
      if (!prompt.pendingPlayers?.includes(botPlayer)) return null;
    } else if (prompt.player !== botPlayer) {
      return null;
    }

    if (prompt.kind === 'confirm') {
      const meta = prompt.onResolve || {};
      const def = meta.customDef || engine.skillMap.get(meta.cardId);
      const costs = def?.costs || [];
      const hasDiscardCost = costs.some((c) => c.type === 'discard_hand' || c.type === 'hand_to_deck_bottom');
      const hasGutsCost = costs.some((c) => c.type === 'pay_guts' || c.type === 'pay_guts_each_areas');
      const hasEventDropCost = costs.some((c) => c.type === 'drop_own_event');
      const hasUtility = skillHasUtilityValue(def);
      const needed = state.incoming?.power || 0;

      // Never waste Guts / Hand / Events on pure stat overkill when we ALREADY beat the receive/block threshold!
      if ((hasDiscardCost || hasGutsCost || hasEventDropCost) && !hasUtility) {
        if (state.phase === 'receive' && engine.getCurrentReceivePower(state, botPlayer) >= needed) {
          return { type: 'resolvePrompt', accepted: false };
        }
        if (state.phase === 'block') {
          const minBlockDef = (state.activeDebuffs[botPlayer] || []).find((d) => d.type === 'min_block_defense')?.value || 0;
          if (engine.getCurrentBlockPower(state, botPlayer) >= Math.max(needed, minBlockDef)) {
            return { type: 'resolvePrompt', accepted: false };
          }
        }
      }

      // Don't discard from a tiny hand (<= 2 cards) unless it saves us from losing or draws >= 1
      if (hasDiscardCost && state.hands[botPlayer].length <= 2) {
        const draws = (def?.effects || []).some((e) => e.type === 'draw' || e.type === 'draw_until' || e.type === 'recover_drop' || e.type === 'recover_event');
        const desperateSave = (state.phase === 'receive' && engine.getCurrentReceivePower(state, botPlayer) < needed) ||
          (state.phase === 'block' && engine.getCurrentBlockPower(state, botPlayer) < needed);
        if (!draws && !desperateSave) {
          return { type: 'resolvePrompt', accepted: false };
        }
      }

      return { type: 'resolvePrompt', accepted: true };
    }

    if (prompt.kind === 'choice') {
      const validOpts = (prompt.options || []).filter((o) => !o.disabled);
      if (validOpts.length === 0) {
        return { type: 'resolvePrompt', choice: '__none__' };
      }
      const rType = prompt.onResolve?.type;

      if (rType === 'choose_param') {
        let phaseStat = { serve: 'serve', receive: 'receive', set: 'toss', attack: 'attack', block: 'block' }[state.phase];
        if (!phaseStat) {
          phaseStat = state.incoming ? 'receive' : (state.zones[botPlayer].attack ? 'attack' : (state.zones[botPlayer].set ? 'toss' : 'serve'));
        }
        const match = validOpts.find((o) => o.id === phaseStat);
        return { type: 'resolvePrompt', choice: (match || validOpts[0]).id };
      }

      if (rType === 'opening_coin_toss') {
        return { type: 'resolvePrompt', choice: Math.random() < 0.5 ? 'heads' : 'tails' };
      }

      if (rType === 'choose_branch') {
        const best = chooseBestBranch(engine, state, botPlayer, prompt, validOpts);
        return { type: 'resolvePrompt', choice: best.id };
      }

      if (rType === 'duo_name') {
        const handNames = new Set((state.hands[botPlayer] || []).map((c) => c.name));
        const nonColliding = validOpts.find((o) => !handNames.has(o.id));
        return { type: 'resolvePrompt', choice: (nonColliding || validOpts[0]).id };
      }

      return { type: 'resolvePrompt', choice: validOpts[0].id };
    }

    if (prompt.kind === 'selectCards') {
      if (prompt.mode === 'mulligan') {
        const hand = (prompt.simultaneous ? prompt.candidatesByPlayer?.[botPlayer] : prompt.candidates) || state.hands[botPlayer] || [];
        const events = hand.filter((c) => c.type === 'event');
        const chars = hand.filter((c) => c.type === 'character');
        const toSwap = [];
        if (events.length > 1) {
          for (const ev of events.slice(1)) toSwap.push(ev.uniqueId);
        }
        const nameCount = {};
        for (const c of chars) {
          nameCount[c.name] = (nameCount[c.name] || 0) + 1;
          if (nameCount[c.name] > 2) toSwap.push(c.uniqueId);
        }
        const hasGoodServe = chars.some((c) => (Number(c.serve) || 0) >= 2);
        const hasGoodReceive = chars.some((c) => (Number(c.receive) || 0) >= 4);
        const hasGoodSet = chars.some((c) => (Number(c.toss) || 0) >= 2);
        if (state.servingPlayer === botPlayer && !hasGoodServe) {
          const weak = chars.filter((c) => (Number(c.serve) || 0) === 0 && (Number(c.receive) || 0) <= 2).slice(0, 2);
          for (const c of weak) toSwap.push(c.uniqueId);
        } else if (!hasGoodReceive) {
          const weak = chars.filter((c) => (Number(c.receive) || 0) <= 2 && (Number(c.attack) || 0) <= 2).slice(0, 2);
          for (const c of weak) toSwap.push(c.uniqueId);
        } else if (!hasGoodSet) {
          const weak = chars.filter((c) => (Number(c.toss) || 0) === 0 && (Number(c.receive) || 0) <= 2 && (Number(c.attack) || 0) <= 2).slice(0, 1);
          for (const c of weak) toSwap.push(c.uniqueId);
        }
        return { type: 'resolvePrompt', player: botPlayer, selectedIds: [...new Set(toSwap)] };
      }

      if (prompt.max === 0 || prompt.mode === 'inspect') {
        return { type: 'resolvePrompt', selectedIds: [] };
      }
      if (prompt.mode === 'order_bottom') {
        return { type: 'resolvePrompt', selectedIds: (prompt.candidates || []).map((c) => c.uniqueId) };
      }

      if (Array.isArray(prompt.areaTabs) && prompt.eachArea) {
        const need = prompt.perArea || 2;
        const picked = [];
        for (const t of prompt.areaTabs) {
          // Prefer spending non-combo Guts first (e.g., protect Kageyama under Komori, Iwaizumi under Oikawa)
          const sortedTab = [...(t.cards || [])].sort((a, b) => {
            const pa = (a.name === 'Tobio Kageyama' || a.name === 'Hajime Iwaizumi' || a.name === 'Wakatoshi Ushijima') ? 1 : 0;
            const pb = (b.name === 'Tobio Kageyama' || b.name === 'Hajime Iwaizumi' || b.name === 'Wakatoshi Ushijima') ? 1 : 0;
            return pa - pb;
          });
          picked.push(...sortedTab.slice(0, need).map((c) => c.uniqueId));
        }
        return { type: 'resolvePrompt', selectedIds: picked };
      }

      if (Array.isArray(prompt.areaTabs) && prompt.sameArea) {
        const validTab = prompt.areaTabs.find((t) => t.hasValid);
        if (!validTab) return { type: 'resolvePrompt', selectedIds: [] };
        const cardsInTab = validTab.cards || [];
        if (prompt.sameSchool) {
          const bySchool = new Map();
          for (const c of cardsInTab) {
            const scs = Array.isArray(c.schools) && c.schools.length ? c.schools : (c.school ? [c.school] : []);
            for (const sc of scs) {
              if (!bySchool.has(sc)) bySchool.set(sc, []);
              bySchool.get(sc).push(c);
            }
          }
          for (const [, list] of bySchool) {
            if (list.length >= prompt.max) {
              return { type: 'resolvePrompt', selectedIds: list.slice(0, prompt.max).map((c) => c.uniqueId) };
            }
          }
          return { type: 'resolvePrompt', selectedIds: [] };
        }
        if (prompt.distinctNames) {
          const picked = [];
          const usedNames = new Set();
          for (const c of cardsInTab) {
            if (!usedNames.has(c.name)) {
              usedNames.add(c.name);
              picked.push(c.uniqueId);
              if (picked.length >= prompt.max) break;
            }
          }
          return { type: 'resolvePrompt', selectedIds: picked.length >= prompt.min ? picked : [] };
        }
        return { type: 'resolvePrompt', selectedIds: cardsInTab.slice(0, prompt.max).map((c) => c.uniqueId) };
      }

      if (prompt.onResolve?.type === 'choose_param_target') {
        const cands = prompt.candidates || [];
        const zoneByPhase = { serve: ['serve'], receive: ['receive'], set: ['set'], attack: ['attack', 'set'], block: ['block-center', 'block-left', 'block-right'] };
        const prefZones = zoneByPhase[state.phase] || ['attack', 'receive', 'set', 'serve'];
        let chosen = null;
        for (const z of prefZones) {
          const zc = state.zones[botPlayer][z];
          if (zc && cands.some((c) => c.uniqueId === zc.uniqueId)) {
            chosen = zc;
            break;
          }
        }
        if (!chosen) chosen = cands[0];
        return { type: 'resolvePrompt', selectedIds: chosen ? [chosen.uniqueId] : [] };
      }

      const eligibleSet = Array.isArray(prompt.eligibleIds) ? new Set(prompt.eligibleIds) : null;
      const pool = eligibleSet
        ? (prompt.candidates || []).filter((c) => eligibleSet.has(c.uniqueId))
        : (prompt.candidates || []);

      const op = prompt.onResolve?.op || prompt.onResolve?.cost?.type || '';
      const isHarmfulCost = op === 'discard_hand' || op === 'hand_to_deck_bottom' || op === 'pay_guts' || op === 'drop_own_event' || op === 'swap_hand_guts_step1';
      const costCardId = String(prompt.onResolve?.cardId || '');

      // Special smart cost choice for HV-PR-080 Shoyo Hinata (pay 2-3 Shoyo Hinata Guts for +5/+6 Attack)
      if (op === 'pay_guts' && costCardId.startsWith('HV-PR-080')) {
        const hinatas = pool.filter((c) => c.name === 'Shoyo Hinata');
        if (hinatas.length >= prompt.min) {
          const take = Math.min(prompt.max, hinatas.length);
          return { type: 'resolvePrompt', selectedIds: hinatas.slice(0, take).map((c) => c.uniqueId) };
        }
      }

      const sorted = [...pool].sort((a, b) => {
        if (op === 'pay_guts') {
          // Protect key Guts combo pieces (Kageyama for Komori, Iwaizumi for Oikawa, Ushijima for Shirabu)
          const pa = (a.name === 'Tobio Kageyama' || a.name === 'Hajime Iwaizumi' || a.name === 'Wakatoshi Ushijima') ? 10 : 0;
          const pb = (b.name === 'Tobio Kageyama' || b.name === 'Hajime Iwaizumi' || b.name === 'Wakatoshi Ushijima') ? 10 : 0;
          if (pa !== pb) return pa - pb;
        }
        const sa = cardKeepScore(a, state.phase);
        const sb = cardKeepScore(b, state.phase);
        return isHarmfulCost ? (sa - sb) : (sb - sa);
      });
      const preferMaxCost = op === 'drop_own_event' && costCardId.startsWith('HV-PR-081') && state.phase === 'attack' && pool.length >= prompt.max;
      const desired = (isHarmfulCost && !preferMaxCost) ? prompt.min : prompt.max;
      const pickCount = Math.min(prompt.max, Math.max(prompt.min, Math.min(desired, sorted.length)));
      return { type: 'resolvePrompt', selectedIds: sorted.slice(0, pickCount).map((c) => c.uniqueId) };
    }

    return null;
  }

  if (state.turnPlayer !== botPlayer) return null;

  const legal = engine.getLegalHandActions(state, botPlayer);
  const phase = state.phase;
  const needed = state.incoming?.power || 0;
  const opp = botPlayer === 1 ? 2 : 1;

  // =========================================================================
  // 2) START PHASE: TACTICAL BLOCK VS RECEIVE EVALUATION
  // =========================================================================
  if (phase === 'start') {
    if (state.incoming?.type !== 'attack' || state.incoming?.feint) {
      return { type: 'chooseStartBranch', branch: 'receive' };
    }

    const blkPlan = estimateBestBlockPlan(engine, state, botPlayer);
    const minBlockDef = (state.activeDebuffs[botPlayer] || []).find((d) => d.type === 'min_block_defense')?.value || 0;
    const targetBlk = Math.max(needed, minBlockDef);
    const handChars = (state.hands[botPlayer] || []).filter((c) => c.type === 'character');
    let bestRecPotential = 0;
    for (const c of handChars) {
      const eff = getEffectiveStat(engine, state, botPlayer, c, 'receive', 'receive');
      const withSupport = eff.total + estimateReceiveBuffsInHand(engine, state, botPlayer, c.uniqueId, eff.total);
      if (withSupport > bestRecPotential) bestRecPotential = withSupport;
    }

    const canBlockCleanly = blkPlan.totalBlock >= targetBlk && blkPlan.chosen.length > 0;
    const effectiveDeflect = state.incoming?.noReduce ? 0 : blkPlan.totalDeflection;
    const canDeflectSurvive = effectiveDeflect > 0 && bestRecPotential >= Math.max(0, needed - effectiveDeflect);
    const canReceiveCleanly = bestRecPotential >= needed;

    // 1) If we CANNOT survive Receive, Block (or Deflect if offense isn't noReduce) to stay alive!
    if (!canReceiveCleanly && (canBlockCleanly || canDeflectSurvive)) {
      return { type: 'chooseStartBranch', branch: 'block' };
    }
    // 2) Killer [Stuffed (5+)] Block with <= 2 blockers -> shut down & punish opponent!
    if (canBlockCleanly && blkPlan.maxStuffed >= 5 && blkPlan.chosen.length <= 2) {
      return { type: 'chooseStartBranch', branch: 'block' };
    }
    // 3) If opponent is on match point (0 scores left) or we have <= 2 chars in hand (can't counter-attack), Block cleanly if possible
    if (canBlockCleanly && handChars.length <= 2) {
      return { type: 'chooseStartBranch', branch: 'block' };
    }
    // 4) If we can easily Receive AND have >= 3 chars to counter-attack, prefer Receive to pressure opponent!
    return { type: 'chooseStartBranch', branch: 'receive' };
  }

  // =========================================================================
  // 3) DRAW PHASE: PLAY [DRAW] EVENTS AND [DRAW PHASE][HAND] HAND TRAPS!
  // =========================================================================
  if (phase === 'draw') {
    const ev = legal.find((a) => a.kind === 'play_event');
    if (ev) return { type: 'playCard', cardUniqueId: ev.cardUniqueId };
    const trap = legal.find((a) => a.kind === 'hand_trap');
    if (trap) return { type: 'useHandTrap', cardUniqueId: trap.cardUniqueId };
    return { type: 'confirmPhase' };
  }

  // =========================================================================
  // 4) SERVE PHASE: MAXIMIZE SERVE PRESSURE & TRIGGER SERVE SKILLS/EVENTS
  // =========================================================================
  if (phase === 'serve') {
    if (!state.rally.playedInCurrentPhase) {
      const chars = legal.filter((a) => a.kind === 'play_char');
      if (chars.length === 0) return { type: 'declareLost', player: botPlayer };
      chars.sort((a, b) => {
        const ea = getEffectiveStat(engine, state, botPlayer, a.card, 'serve', 'serve');
        const eb = getEffectiveStat(engine, state, botPlayer, b.card, 'serve', 'serve');
        const sa = ea.total * 3 + ea.value * 1.4 - (Number(a.card.attack) || 0) * 0.25;
        const sb = eb.total * 3 + eb.value * 1.4 - (Number(b.card.attack) || 0) * 0.25;
        return sb - sa;
      });
      return { type: 'playCard', cardUniqueId: chars[0].cardUniqueId };
    }
    const ev = legal.find((a) => a.kind === 'play_event');
    if (ev) return { type: 'playCard', cardUniqueId: ev.cardUniqueId };
    return { type: 'confirmPhase' };
  }

  // =========================================================================
  // 5) RECEIVE PHASE: SURVIVE EFFICIENTLY, SAVE BEST SET/ATTACK CARDS!
  // =========================================================================
  if (phase === 'receive') {
    if (!state.rally.playedInCurrentPhase) {
      const chars = legal.filter((a) => a.kind === 'play_char');
      if (chars.length === 0) return { type: 'declareLost', player: botPlayer };

      const scored = chars.map((a) => {
        const eff = getEffectiveStat(engine, state, botPlayer, a.card, 'receive', 'receive');
        const remChars = (state.hands[botPlayer] || []).filter((c) => c.type === 'character' && c.uniqueId !== a.card.uniqueId);
        const hasDiffSetter = remChars.some((c) => c.name !== a.card.name && (Number(c.toss) || 0) >= 1);
        const wBonus = estimateWatcherComboBonus(engine, state, botPlayer, a.card, 'receive');
        return {
          act: a,
          eff,
          wBonus,
          passes: eff.total >= needed,
          keepPenalty: (Number(a.card.attack) || 0) * 0.45 + (Number(a.card.toss) || 0) * 0.4 - (hasDiffSetter ? 1.4 : 0),
        };
      });

      const directPass = scored.filter((x) => x.passes).sort((a, b) => {
        const sa = (a.eff.total - needed) * 0.55 + a.keepPenalty - a.eff.value * 1.2 - a.wBonus;
        const sb = (b.eff.total - needed) * 0.55 + b.keepPenalty - b.eff.value * 1.2 - b.wBonus;
        return sa - sb;
      });

      if (directPass.length > 0) {
        return { type: 'playCard', cardUniqueId: directPass[0].act.cardUniqueId };
      }

      const bestChance = scored.sort((a, b) => (b.eff.total + b.wBonus) - (a.eff.total + a.wBonus));
      return { type: 'playCard', cardUniqueId: bestChance[0].act.cardUniqueId };
    }

    const curRec = engine.getCurrentReceivePower(state, botPlayer);
    if (curRec < needed) {
      const deficit = needed - curRec;
      const evs = legal.filter((a) => a.kind === 'play_event');
      const traps = legal.filter((a) => a.kind === 'hand_trap');
      // Estimate max boost from hand so we don't pointlessly burn non-draw cards on an impossible deficit
      const maxBoost = estimateReceiveBuffsInHand(engine, state, botPlayer, null, curRec);
      if (maxBoost >= deficit || evs.some((a) => (engine.skillMap.get(a.card.cardId)?.effects || []).some((e) => e.type === 'draw'))) {
        // Trigger replacement hand-traps (e.g. Goshiki enter_self_from_drop) BEFORE burning Receive buff events on the old receiver!
        const replaceTrap = traps.find((a) => {
          const eff = (engine.skillMap.get(a.card.cardId)?.effects || []).find((e) => e.type === 'enter_self_from_drop');
          return eff && ((Number(a.card.receive) || 0) + (eff.buffAmount || 0)) > curRec;
        });
        if (replaceTrap) return { type: 'useHandTrap', cardUniqueId: replaceTrap.cardUniqueId };
        if (evs.length > 0) return { type: 'playCard', cardUniqueId: evs[0].cardUniqueId };
        const nonReplaceTrap = traps.find((a) => !(engine.skillMap.get(a.card.cardId)?.effects || []).some((e) => e.type === 'enter_self_from_drop'));
        if (nonReplaceTrap) return { type: 'useHandTrap', cardUniqueId: nonReplaceTrap.cardUniqueId };
      }
      return { type: 'declareLost', player: botPlayer };
    }

    // Even after surviving Receive, play free Draw/Utility [Receive] Events if hand is small!
    const utilityEv = legal.find((a) => {
      if (a.kind !== 'play_event') return false;
      const def = engine.skillMap.get(a.card.cardId);
      return (def?.effects || []).some((e) => !e.requiresSubCost && (e.type === 'draw' || e.type === 'recover_drop' || e.type === 'recover_event'));
    });
    if (utilityEv && state.hands[botPlayer].length <= 4) {
      return { type: 'playCard', cardUniqueId: utilityEv.cardUniqueId };
    }
    return { type: 'confirmPhase' };
  }

  // =========================================================================
  // 6) SET PHASE: LOOK-AHEAD PAIR + WATCHER COMBO OPTIMIZER!
  // =========================================================================
  if (phase === 'set') {
    if (!state.rally.playedInCurrentPhase) {
      const chars = legal.filter((a) => a.kind === 'play_char');
      if (chars.length === 0) return { type: 'declareLost', player: botPlayer };

      const handChars = (state.hands[botPlayer] || []).filter((c) => c.type === 'character');
      let bestSetAct = chars[0];
      let bestPairScore = -999;

      for (const sAct of chars) {
        const sEff = getEffectiveStat(engine, state, botPlayer, sAct.card, 'set', 'toss');
        const sWatchBonus = estimateWatcherComboBonus(engine, state, botPlayer, sAct.card, 'set');
        const validAttackers = handChars.filter((c) =>
          c.uniqueId !== sAct.card.uniqueId &&
          (c.name !== sAct.card.name || engine.skillMap.get(c.cardId)?.kind === 'duo_name'),
        );
        let bestAtkVal = -5;
        for (const atkC of validAttackers) {
          const aEff = getEffectiveStat(engine, state, botPlayer, atkC, 'attack', 'attack');
          const aWatchBonus = estimateWatcherComboBonus(engine, state, botPlayer, atkC, 'attack');
          let combo = 0;
          if (sAct.card.name === 'Tobio Kageyama' && atkC.name === 'Shoyo Hinata') combo += 2;
          if (sAct.card.name === 'Atsumu Miya' && atkC.name === 'Osamu Miya') combo += 2;
          if (sAct.card.name === 'Keiji Akaashi' && atkC.name === 'Kotaro Bokuto') combo += 2;
          // Sugawara P04-011 Sync Attack (+3 to non-Li Karasuno)
          if (sAct.card.cardId.startsWith('HV-P04-011') && engine.matchesSchool(atkC, 'Karasuno') && !engine.matchesPos(atkC, 'Li')) combo += 3;
          // Oikawa P04-016 pulling Iwaizumi on orig Attack 3
          if (sAct.card.cardId.startsWith('HV-P04-016') && (Number(atkC.attack) || 0) === 3) combo += 2.5;
          const pairAtk = aEff.total + aEff.value * 0.7 + aWatchBonus + combo;
          if (pairAtk > bestAtkVal) bestAtkVal = pairAtk;
        }
        const totalScore = sEff.total * 1.15 + sEff.value * 1.1 + sWatchBonus + bestAtkVal;
        if (totalScore > bestPairScore) {
          bestPairScore = totalScore;
          bestSetAct = sAct;
        }
      }
      return { type: 'playCard', cardUniqueId: bestSetAct.cardUniqueId };
    }

    const ev = legal.find((a) => a.kind === 'play_event');
    if (ev) return { type: 'playCard', cardUniqueId: ev.cardUniqueId };
    return { type: 'confirmPhase' };
  }

  // =========================================================================
  // 7) ATTACK PHASE: MAXIMIZE OFFENSE, TRIGGER COMBOS, EVENTS & HAND TRAPS!
  // =========================================================================
  if (phase === 'attack') {
    if (!state.rally.playedInCurrentPhase) {
      const chars = legal.filter((a) => a.kind === 'play_char');
      if (chars.length === 0) return { type: 'declareLost', player: botPlayer };
      chars.sort((a, b) => {
        const ea = getEffectiveStat(engine, state, botPlayer, a.card, 'attack', 'attack');
        const eb = getEffectiveStat(engine, state, botPlayer, b.card, 'attack', 'attack');
        const wa = estimateWatcherComboBonus(engine, state, botPlayer, a.card, 'attack');
        const wb = estimateWatcherComboBonus(engine, state, botPlayer, b.card, 'attack');
        const sa = ea.total * 2.1 + ea.value * 1.3 + wa * 1.8 + (ea.canUse ? 0.6 : 0);
        const sb = eb.total * 2.1 + eb.value * 1.3 + wb * 1.8 + (eb.canUse ? 0.6 : 0);
        return sb - sa;
      });
      return { type: 'playCard', cardUniqueId: chars[0].cardUniqueId };
    }

    // Play [Attack Phase][Hand] Hand Traps (e.g., Ball Boy Hinata, Sagae, Akakura, Tashiro)!
    const trap = legal.find((a) => a.kind === 'hand_trap');
    if (trap) return { type: 'useHandTrap', cardUniqueId: trap.cardUniqueId };

    // Play [Attack] Events aggressively (no artificial 6-event cap!)
    const ev = legal.find((a) => a.kind === 'play_event');
    if (ev) return { type: 'playCard', cardUniqueId: ev.cardUniqueId };

    return { type: 'confirmPhase' };
  }

  // =========================================================================
  // 8) BLOCK PHASE: SMART CENTER BLOCKER + MINIMAL SIDE BLOCKERS TO BEAT NEEDED
  // =========================================================================
  if (phase === 'block') {
    const curBlk = engine.getCurrentBlockPower(state, botPlayer);
    const minBlockDef = (state.activeDebuffs[botPlayer] || []).find((d) => d.type === 'min_block_defense')?.value || 0;
    const targetBlk = Math.max(needed, minBlockDef);

    if (curBlk >= targetBlk && (state.rally?.blockersPlayedThisTurn?.length || 0) > 0) {
      const stuffedEv = legal.find((a) => a.kind === 'play_event' && /stuffed/i.test(a.card.skill || ''));
      if (stuffedEv) return { type: 'playCard', cardUniqueId: stuffedEv.cardUniqueId };
      return { type: 'confirmPhase' };
    }

    const chars = legal.filter((a) => a.kind === 'play_char');
    if (chars.length > 0) {
      const isCenter = (state.rally?.blockersPlayedThisTurn?.length || 0) === 0;
      const deficit = Math.max(0, targetBlk - curBlk);
      chars.sort((a, b) => {
        const ea = getEffectiveStat(engine, state, botPlayer, a.card, a.zone, 'block');
        const eb = getEffectiveStat(engine, state, botPlayer, b.card, b.zone, 'block');
        if (isCenter) {
          const sa = ea.total * 2 + ea.value * 1.1 + (ea.stuffed ? 3 : 0) + (ea.deflection && !state.incoming?.noReduce ? 1.5 : 0);
          const sb = eb.total * 2 + eb.value * 1.1 + (eb.stuffed ? 3 : 0) + (eb.deflection && !state.incoming?.noReduce ? 1.5 : 0);
          return sb - sa;
        }
        const aCloses = ea.total >= deficit;
        const bCloses = eb.total >= deficit;
        if (aCloses && !bCloses) return -1;
        if (!aCloses && bCloses) return 1;
        if (aCloses && bCloses) return (ea.total + cardKeepScore(a.card, 'block') * 0.25) - (eb.total + cardKeepScore(b.card, 'block') * 0.25);
        return eb.total - ea.total;
      });
      return { type: 'playCard', cardUniqueId: chars[0].cardUniqueId, targetZone: chars[0].zone };
    }

    const ev = legal.find((a) => a.kind === 'play_event');
    if (ev) return { type: 'playCard', cardUniqueId: ev.cardUniqueId };
    const trap = legal.find((a) => a.kind === 'hand_trap');
    if (trap) return { type: 'useHandTrap', cardUniqueId: trap.cardUniqueId };

    if (state.rally.deflectionTotal > 0) return { type: 'confirmPhase' };
    return { type: 'declareLost', player: botPlayer };
  }

  return null;
}
