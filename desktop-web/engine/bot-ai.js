/**
 * HAIKYU!! VOBACA!! BREAK — Tactical Skill-Aware Bot AI
 * Plans multi-phase rallies:
 * - Evaluates skill triggers & Guts/Hand costs before playing cards
 * - Optimizes Set + Attack pairs (Same-Touch aware + Event/Skill synergy)
 * - Compares Receive vs Block survival paths (including Deflection, Stuffed, Hand Traps, Events)
 * - Manages resources wisely (never wastes a 3rd blocker or discards key pieces unnecessarily)
 */

function estimateSkillBonus(engine, state, botPlayer, card, targetZone, statKey) {
  const def = engine.skillMap.get(card.cardId);
  if (!def || def.kind === 'duo_name') return { bonus: 0, stuffed: 0, deflection: 0, draw: 0, canUse: false };
  const baseZone = targetZone.startsWith('block-') ? 'block' : targetZone;
  if (def.trigger?.kind !== 'enter' || !def.trigger.areas.includes(baseZone)) {
    return { bonus: 0, stuffed: 0, deflection: 0, draw: 0, canUse: false };
  }

  // Simulate post-cover Guts count if placing onto an already-occupied zone!
  const existing = state.zones[botPlayer][targetZone];
  const gutsZone = baseZone;
  const extraGuts = existing && (targetZone === 'block-center' || !targetZone.startsWith('block-')) ? 1 : 0;
  const origGutsArr = state.guts[botPlayer][gutsZone] || [];
  let canPay = true;
  for (const cost of def.costs || []) {
    if (cost.type === 'pay_guts') {
      const scope = cost.scope === 'areas' ? (cost.areas || []) : cost.scope;
      const avail = engine.getAvailableGuts(state, botPlayer, scope, targetZone).length + extraGuts;
      if (avail < cost.count) canPay = false;
    } else if (cost.type === 'pay_guts_each_areas') {
      for (const z of cost.areas || []) {
        const extra = z === gutsZone ? extraGuts : 0;
        if ((state.guts[botPlayer][z]?.length || 0) + extra < (cost.perArea || 1)) canPay = false;
      }
    } else if (cost.type === 'discard_hand') {
      const remHand = state.hands[botPlayer].filter((c) => c.uniqueId !== card.uniqueId);
      const elig = remHand.filter((c) => (!cost.cardName || c.name === cost.cardName) && (!cost.school || c.school === cost.school) && (!cost.vanillaOnly || (!c.skill && !c.skillVi)));
      if (elig.length < cost.count) canPay = false;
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
    } else if (cost.type === 'drop_own_event') {
      const elig = (state.events[botPlayer] || []).filter((ev) => !cost.school || engine.matchesSchool(ev, cost.school));
      if (elig.length < (cost.count || 1)) canPay = false;
    } else if (cost.type === 'guts_on_top_self') {
      const list = state.guts[botPlayer][cost.zone || 'receive'] || [];
      const hasMatch = list.some((c) => !cost.cardName || engine.getCardName(c) === cost.cardName);
      if (!hasMatch) canPay = false;
    } else if (cost.type === 'hand_to_deck_bottom') {
      if (state.hands[botPlayer].length - 1 < cost.count) canPay = false;
    } else if (cost.type === 'mill_top' || cost.type === 'mill_top_deck') {
      if (state.decks[botPlayer].length < (cost.count || 1)) canPay = false;
    }
  }
  if (!canPay) return { bonus: 0, stuffed: 0, deflection: 0, draw: 0, canUse: false };

  // Simulate post-placement board state (old card -> +1 Guts, card leaves hand -> -1 hand, card enters targetZone)
  if (!engine.checkConditions(state, botPlayer, def.conditions || [], {
    coveredCard: existing || null,
    fromHand: true,
    extraGutsZone: extraGuts ? gutsZone : null,
    handDelta: -1,
    simPlay: { zone: targetZone, card },
  })) {
    return { bonus: 0, stuffed: 0, deflection: 0, draw: 0, canUse: false };
  }

  let bonus = 0;
  let stuffed = 0;
  let deflection = 0;
  let draw = 0;
  for (const eff of def.effects || []) {
    if ((eff.type === 'buff_stat' || eff.type === 'buff_stat_conditional') && eff.stat === statKey) bonus += eff.amount;
    else if (eff.type === 'choose_param_buff') bonus += eff.amount;
    else if (eff.type === 'draw') draw += eff.count;
    else if (eff.type === 'keyword' && eff.keyword === 'stuffed') stuffed = Math.max(stuffed, eff.value);
    else if (eff.type === 'keyword' && eff.keyword === 'deflection') deflection += eff.value;
    else if (eff.type === 'keyword' && eff.keyword === 'a_pass') bonus += eff.value;
    else if (eff.type === 'keyword' && (eff.keyword === 'feint' || eff.keyword === 'block_out' || eff.keyword === 'setter_dump')) bonus += 1.5;
    else if (eff.type === 'coin_toss_tendo' && statKey === 'block') bonus += 2;
  }
  // Subtract slight penalty if cost requires discarding from a small hand
  const hasDiscardCost = (def.costs || []).some((c) => c.type === 'discard_hand');
  if (hasDiscardCost && state.hands[botPlayer].length <= 2) {
    return { bonus: 0, stuffed: 0, deflection: 0, draw: 0, canUse: false };
  }
  return { bonus, stuffed, deflection, draw, canUse: true };
}

function getEffectiveStat(engine, state, botPlayer, card, targetZone, statKey) {
  const base = Number(card[statKey]) || 0;
  const sk = estimateSkillBonus(engine, state, botPlayer, card, targetZone, statKey);
  return { total: base + sk.bonus, base, ...sk };
}

function estimateReceiveBuffsInHand(engine, state, botPlayer, excludeId) {
  let extra = 0;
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
      extra += 2;
    }
  }
  return extra;
}

function estimateBestBlockPlan(engine, state, botPlayer) {
  const maxBlk = engine.getMaxBlockers(state, botPlayer);
  const handChars = (state.hands[botPlayer] || []).filter((c) => c.type === 'character');
  // Deduplicate by name, keeping the highest effective blocker per name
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

  // Add [Block] Event buff potential
  let eventBonus = 0;
  for (const c of state.hands[botPlayer] || []) {
    if (c.type !== 'event') continue;
    const def = engine.skillMap.get(c.cardId);
    if ((def?.trigger?.phases || []).includes('block')) eventBonus += 1;
  }

  return { chosen, totalBlock: totalBlock + eventBonus, rawBlock: totalBlock, maxStuffed, totalDeflection };
}

function cardKeepScore(card) {
  if (card.type === 'event') return 3.5;
  return (Number(card.attack) || 0) * 1.15
    + (Number(card.toss) || 0) * 1.05
    + (Number(card.receive) || 0) * 1.0
    + (Number(card.block) || 0) * 0.8
    + (Number(card.serve) || 0) * 0.6
    + (card.skill ? 1.2 : 0);
}

export function chooseBotAction(engine, state, botPlayer) {
  if (state.winner) return null;

  // =========================================================================
  // 1) SMART PROMPT RESOLUTION (Mulligan, Confirm, Choice, SelectCards)
  // =========================================================================
  const prompt = state.pendingPrompt;
  if (prompt) {
    if (prompt.player !== botPlayer) return null;

    if (prompt.kind === 'confirm') {
      const meta = prompt.onResolve || {};
      const def = engine.skillMap.get(meta.cardId);
      const hasDiscardCost = (def?.costs || []).some((c) => c.type === 'discard_hand');
      const needed = state.incoming?.power || 0;

      // Smart conservation: don't discard from a tiny hand if we ALREADY beat the receive/block threshold!
      if (hasDiscardCost && state.hands[botPlayer].length <= 2) {
        if (state.phase === 'receive' && engine.getCurrentReceivePower(state, botPlayer) >= needed) {
          return { type: 'resolvePrompt', accepted: false };
        }
        if (state.phase === 'block' && engine.getCurrentBlockPower(state, botPlayer) >= needed) {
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

      // Choose parameter -> match the current active phase stat (or receive/attack if in draw phase)!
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

      // Choose branch -> prefer set_stat (e.g. Receive = 7) or bigger buff or debuff
      if (rType === 'choose_branch') {
        const best = validOpts.find((o) => /thành 7|đặt điểm|bị -2|\+2/i.test(o.desc || '')) || validOpts[0];
        return { type: 'resolvePrompt', choice: best.id };
      }

      // Duo Name -> pick the name that does NOT collide with remaining hand attackers/setters
      if (rType === 'duo_name') {
        const handNames = new Set((state.hands[botPlayer] || []).map((c) => c.name));
        const nonColliding = validOpts.find((o) => !handNames.has(o.id));
        return { type: 'resolvePrompt', choice: (nonColliding || validOpts[0]).id };
      }

      return { type: 'resolvePrompt', choice: validOpts[0].id };
    }

    if (prompt.kind === 'selectCards') {
      if (prompt.mode === 'mulligan') {
        const hand = prompt.candidates || [];
        const events = hand.filter((c) => c.type === 'event');
        const chars = hand.filter((c) => c.type === 'character');
        const toSwap = [];
        // Keep at most 1 event in opening hand
        if (events.length > 1) {
          for (const ev of events.slice(1)) toSwap.push(ev.uniqueId);
        }
        // Swap duplicate copies of the same name beyond 2
        const nameCount = {};
        for (const c of chars) {
          nameCount[c.name] = (nameCount[c.name] || 0) + 1;
          if (nameCount[c.name] > 2) toSwap.push(c.uniqueId);
        }
        // Ensure good Receive + Set/Attack balance (and Serve if going first)
        const hasGoodServe = chars.some((c) => (Number(c.serve) || 0) >= 2);
        const hasGoodReceive = chars.some((c) => (Number(c.receive) || 0) >= 4);
        if (state.servingPlayer === botPlayer && !hasGoodServe) {
          const weak = chars.filter((c) => (Number(c.serve) || 0) === 0 && (Number(c.receive) || 0) <= 2).slice(0, 2);
          for (const c of weak) toSwap.push(c.uniqueId);
        } else if (!hasGoodReceive) {
          const weak = chars.filter((c) => (Number(c.receive) || 0) <= 2 && (Number(c.attack) || 0) <= 2).slice(0, 2);
          for (const c of weak) toSwap.push(c.uniqueId);
        }
        return { type: 'resolvePrompt', selectedIds: [...new Set(toSwap)] };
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
          picked.push(...(t.cards || []).slice(0, need).map((c) => c.uniqueId));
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

      const eligibleSet = Array.isArray(prompt.eligibleIds) ? new Set(prompt.eligibleIds) : null;
      const pool = eligibleSet
        ? (prompt.candidates || []).filter((c) => eligibleSet.has(c.uniqueId))
        : (prompt.candidates || []);

      const op = prompt.onResolve?.op || prompt.onResolve?.cost?.type || '';
      const isHarmfulCost = op === 'discard_hand' || op === 'hand_to_deck_bottom' || op === 'pay_guts';

      // Discard lowest-value cards; Recover/Peek highest-value cards!
      const sorted = [...pool].sort((a, b) =>
        isHarmfulCost ? (cardKeepScore(a) - cardKeepScore(b)) : (cardKeepScore(b) - cardKeepScore(a)),
      );
      const desired = isHarmfulCost ? prompt.min : prompt.max;
      const pickCount = Math.min(prompt.max, Math.max(prompt.min, Math.min(desired, sorted.length)));
      return { type: 'resolvePrompt', selectedIds: sorted.slice(0, pickCount).map((c) => c.uniqueId) };
    }

    return null;
  }

  if (state.turnPlayer !== botPlayer) return null;

  const legal = engine.getLegalHandActions(state, botPlayer);
  const phase = state.phase;
  const needed = state.incoming?.power || 0;

  // =========================================================================
  // 2) START PHASE: TACTICAL BLOCK VS RECEIVE EVALUATION
  // =========================================================================
  if (phase === 'start') {
    if (state.incoming?.type !== 'attack') {
      return { type: 'chooseStartBranch', branch: 'receive' };
    }

    const blkPlan = estimateBestBlockPlan(engine, state, botPlayer);
    const handChars = (state.hands[botPlayer] || []).filter((c) => c.type === 'character');
    let bestRecPotential = 0;
    for (const c of handChars) {
      const eff = getEffectiveStat(engine, state, botPlayer, c, 'receive', 'receive');
      const withSupport = eff.total + estimateReceiveBuffsInHand(engine, state, botPlayer, c.uniqueId);
      if (withSupport > bestRecPotential) bestRecPotential = withSupport;
    }

    const canBlockCleanly = blkPlan.totalBlock >= needed && blkPlan.chosen.length > 0;
    const canDeflectSurvive = blkPlan.totalDeflection > 0 && bestRecPotential >= Math.max(0, needed - blkPlan.totalDeflection);
    const canReceiveCleanly = bestRecPotential >= needed;

    // 1) If we CANNOT survive Receive, Block (or Deflect) to stay alive!
    if (!canReceiveCleanly && (canBlockCleanly || canDeflectSurvive)) {
      return { type: 'chooseStartBranch', branch: 'block' };
    }
    // 2) If we have a killer [Stuffed (5+)] Block ready and enough blockers, shut them down!
    if (canBlockCleanly && blkPlan.maxStuffed >= 5 && blkPlan.chosen.length <= 2) {
      return { type: 'chooseStartBranch', branch: 'block' };
    }
    // 3) If opponent's attack is massive (>= 7) and we can Deflect + Receive safely, Deflect first!
    if (needed >= 7 && !canReceiveCleanly && canDeflectSurvive) {
      return { type: 'chooseStartBranch', branch: 'block' };
    }
    // 4) If hand is very small (<= 2 chars) so we couldn't finish a Set+Attack rally anyway, Block if possible!
    if (canBlockCleanly && handChars.length <= 2) {
      return { type: 'chooseStartBranch', branch: 'block' };
    }
    return { type: 'chooseStartBranch', branch: 'receive' };
  }

  // =========================================================================
  // 3) DRAW PHASE: PLAY HELPFUL [DRAW] EVENTS FIRST
  // =========================================================================
  if (phase === 'draw') {
    const ev = legal.find((a) => a.kind === 'play_event');
    if (ev) return { type: 'playCard', cardUniqueId: ev.cardUniqueId };
    return { type: 'confirmPhase' };
  }

  // =========================================================================
  // 4) SERVE PHASE: MAXIMIZE SERVE PRESSURE & TRIGGER SERVE SKILLS
  // =========================================================================
  if (phase === 'serve') {
    if (!state.rally.playedInCurrentPhase) {
      const chars = legal.filter((a) => a.kind === 'play_char');
      if (chars.length === 0) return { type: 'declareLost', player: botPlayer };
      chars.sort((a, b) => {
        const ea = getEffectiveStat(engine, state, botPlayer, a.card, 'serve', 'serve');
        const eb = getEffectiveStat(engine, state, botPlayer, b.card, 'serve', 'serve');
        // Prefer high Serve, tiebreak by keeping high Attack/Set cards in hand
        const sa = ea.total * 3 + ea.draw * 1.5 - (Number(a.card.attack) || 0) * 0.25;
        const sb = eb.total * 3 + eb.draw * 1.5 - (Number(b.card.attack) || 0) * 0.25;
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
        // Check if playing this card leaves a good Set character of a DIFFERENT name!
        const hasDiffSetter = remChars.some((c) => c.name !== a.card.name && (Number(c.toss) || 0) >= 1);
        return {
          act: a,
          eff,
          passes: eff.total >= needed,
          passesWithSupport: eff.total + estimateReceiveBuffsInHand(engine, state, botPlayer, a.card.uniqueId) >= needed,
          keepPenalty: (Number(a.card.attack) || 0) * 0.4 + (Number(a.card.toss) || 0) * 0.35 - (hasDiffSetter ? 1.2 : 0),
        };
      });

      const directPass = scored.filter((x) => x.passes).sort((a, b) => {
        // Prefer cheapest passing receiver that preserves our attackers/setters & draws cards
        const sa = (a.eff.total - needed) * 0.6 + a.keepPenalty - a.eff.draw * 1.5;
        const sb = (b.eff.total - needed) * 0.6 + b.keepPenalty - b.eff.draw * 1.5;
        return sa - sb;
      });

      if (directPass.length > 0) {
        return { type: 'playCard', cardUniqueId: directPass[0].act.cardUniqueId };
      }

      // Otherwise pick highest effective Receive so Events/Hand Traps can push us over `needed`!
      const bestChance = scored.sort((a, b) => b.eff.total - a.eff.total);
      return { type: 'playCard', cardUniqueId: bestChance[0].act.cardUniqueId };
    }

    const curRec = engine.getCurrentReceivePower(state, botPlayer);
    if (curRec < needed) {
      // Fight to survive: try [Receive] Event first (often draws +1 too!), then Hand Trap!
      const ev = legal.find((a) => a.kind === 'play_event');
      if (ev) return { type: 'playCard', cardUniqueId: ev.cardUniqueId };
      const trap = legal.find((a) => a.kind === 'hand_trap');
      if (trap) return { type: 'useHandTrap', cardUniqueId: trap.cardUniqueId };
      return { type: 'declareLost', player: botPlayer };
    }
    return { type: 'confirmPhase' };
  }

  // =========================================================================
  // 6) SET PHASE: LOOK-AHEAD PAIR OPTIMIZER FOR MAXIMUM ATTACK POWER!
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
        // Find best legal Attack follow-up (different name from this Setter!)
        const validAttackers = handChars.filter((c) => c.uniqueId !== sAct.card.uniqueId && (c.name !== sAct.card.name || engine.skillMap.get(c.cardId)?.kind === 'duo_name'));
        let bestAtkVal = -5; // Penalty if no attacker left!
        for (const atkC of validAttackers) {
          const aEff = getEffectiveStat(engine, state, botPlayer, atkC, 'attack', 'attack');
          // Bonus for iconic Set + Attack combos!
          let combo = 0;
          if (sAct.card.name === 'Tobio Kageyama' && atkC.name === 'Shoyo Hinata') combo += 2;
          if (sAct.card.name === 'Atsumu Miya' && atkC.name === 'Osamu Miya') combo += 2;
          if (sAct.card.name === 'Keiji Akaashi' && atkC.name === 'Kotaro Bokuto') combo += 2;
          if (aEff.total + combo > bestAtkVal) bestAtkVal = aEff.total + combo;
        }
        const totalScore = sEff.total * 1.1 + bestAtkVal + sEff.draw * 1.4;
        if (totalScore > bestPairScore) {
          bestPairScore = totalScore;
          bestSetAct = sAct;
        }
      }
      return { type: 'playCard', cardUniqueId: bestSetAct.cardUniqueId };
    }

    // Play [Set] Event if available to boost Set Point & draw!
    const ev = legal.find((a) => a.kind === 'play_event');
    if (ev) return { type: 'playCard', cardUniqueId: ev.cardUniqueId };
    return { type: 'confirmPhase' };
  }

  // =========================================================================
  // 7) ATTACK PHASE: MAXIMIZE OFFENSE POINT & UNLEASH ATTACK SKILLS/EVENTS!
  // =========================================================================
  if (phase === 'attack') {
    if (!state.rally.playedInCurrentPhase) {
      const chars = legal.filter((a) => a.kind === 'play_char');
      if (chars.length === 0) return { type: 'declareLost', player: botPlayer };
      chars.sort((a, b) => {
        const ea = getEffectiveStat(engine, state, botPlayer, a.card, 'attack', 'attack');
        const eb = getEffectiveStat(engine, state, botPlayer, b.card, 'attack', 'attack');
        const sa = ea.total * 2 + ea.draw * 1.2 + (ea.canUse ? 0.8 : 0);
        const sb = eb.total * 2 + eb.draw * 1.2 + (eb.canUse ? 0.8 : 0);
        return sb - sa;
      });
      return { type: 'playCard', cardUniqueId: chars[0].cardUniqueId };
    }

    // Play [Attack] Events aggressively when they boost offense or draw!
    const ev = legal.find((a) => a.kind === 'play_event');
    if (ev && state.events[botPlayer].length < 6) {
      return { type: 'playCard', cardUniqueId: ev.cardUniqueId };
    }
    return { type: 'confirmPhase' };
  }

  // =========================================================================
  // 8) BLOCK PHASE: SMART CENTER BLOCKER + MINIMAL SIDE BLOCKERS TO BEAT NEEDED
  // =========================================================================
  if (phase === 'block') {
    const curBlk = engine.getCurrentBlockPower(state, botPlayer);
    const minBlockDef = (state.activeDebuffs[botPlayer] || []).find((d) => d.type === 'min_block_defense')?.value || 0;
    const targetBlk = Math.max(needed, minBlockDef);

    // Stop adding blockers as soon as we cleanly beat targetBlk!
    if (curBlk >= targetBlk && (state.rally?.blockersPlayedThisTurn?.length || 0) > 0) {
      // Optionally fire a [Block] Event if it grants [Stuffed]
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
          // For Center Blocker: love [Stuffed], [Deflection], and high Block
          const sa = ea.total * 2 + (ea.stuffed ? 3 : 0) + (ea.deflection ? 1.5 : 0);
          const sb = eb.total * 2 + (eb.stuffed ? 3 : 0) + (eb.deflection ? 1.5 : 0);
          return sb - sa;
        }
        // For Side Blocker: pick smallest blocker that closes `deficit` cleanly, else highest
        const aCloses = ea.total >= deficit;
        const bCloses = eb.total >= deficit;
        if (aCloses && !bCloses) return -1;
        if (!aCloses && bCloses) return 1;
        if (aCloses && bCloses) return (ea.total + cardKeepScore(a.card) * 0.2) - (eb.total + cardKeepScore(b.card) * 0.2);
        return eb.total - ea.total;
      });
      return { type: 'playCard', cardUniqueId: chars[0].cardUniqueId, targetZone: chars[0].zone };
    }

    // Try [Block] Event or Hand Trap before giving up!
    const ev = legal.find((a) => a.kind === 'play_event');
    if (ev) return { type: 'playCard', cardUniqueId: ev.cardUniqueId };
    const trap = legal.find((a) => a.kind === 'hand_trap');
    if (trap) return { type: 'useHandTrap', cardUniqueId: trap.cardUniqueId };

    // Use Deflection to survive into Receive!
    if (state.rally.deflectionTotal > 0) return { type: 'confirmPhase' };
    return { type: 'declareLost', player: botPlayer };
  }

  return null;
}
