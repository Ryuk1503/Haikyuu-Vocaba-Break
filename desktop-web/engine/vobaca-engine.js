/**
 * HAIKYU!! VOBACA!! BREAK - Pure Auto-Skill Rule State Machine
 * Zero DOM dependencies: runs identically in Desktop Solo, Bot AI, and Cloudflare Worker!
 */
import { compileAllSkills } from './skill-defs.js';

function uid() {
  return Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-4);
}

export function shuffle(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export const PHASE_VI = {
  coin_toss: 'TUNG ĐỒNG XU',
  mulligan: 'ĐỔI BÀI ĐẦU TRẬN',
  serve: 'GIAO BÓNG',
  start: 'CHỌN CHẶN / ĐỠ',
  block: 'CHẶN BÓNG',
  draw: 'RÚT BÀI',
  receive: 'ĐỠ BÓNG',
  set: 'CHUYỀN BÓNG',
  attack: 'ĐẬP BÓNG',
  match_end: 'KẾT THÚC',
};

export class VobacaEngine {
  constructor(cardList) {
    this.cardMap = new Map();
    for (const c of cardList) this.cardMap.set(c.cardId, c);
    this.skillMap = compileAllSkills(cardList);
  }

  expandDeck(deckCounts) {
    const out = [];
    for (const [cardId, qty] of Object.entries(deckCounts || {})) {
      const base = this.cardMap.get(cardId);
      if (!base) continue;
      const count = Math.max(0, Number(qty) || 0);
      for (let i = 0; i < count; i++) {
        out.push({
          ...base,
          uniqueId: uid(),
          effectiveName: base.name,
          turnBuffs: { serve: 0, block: 0, receive: 0, toss: 0, attack: 0 },
          statOverrides: {},
        });
      }
    }
    return shuffle(out);
  }

  createMatch(deck1, deck2, names = { 1: 'Player 1', 2: 'Player 2' }, firstServer = 1, options = {}) {
    const enableMulligan = options.mulligan !== false;
    const enableCoinToss = Boolean(options.coinToss);
    const coinGuesser = options.coinGuesser === 2 ? 2 : 1;
    const d1 = this.expandDeck(deck1);
    const d2 = this.expandDeck(deck2);
    const h1 = d1.splice(-6);
    const h2 = d2.splice(-6);
    const s1 = d1.splice(-2);
    const s2 = d2.splice(-2);

    const state = {
      phase: enableCoinToss ? 'coin_toss' : (enableMulligan ? 'mulligan' : 'serve'),
      turnNumber: 1,
      turnPlayer: enableCoinToss ? coinGuesser : firstServer,
      servingPlayer: firstServer,
      winner: null,
      playerNames: { ...names },
      sets: { 1: 0, 2: 0 },
      decks: { 1: d1, 2: d2 },
      hands: { 1: h1, 2: h2 },
      scores: { 1: s1, 2: s2 },
      drops: { 1: [], 2: [] },
      events: { 1: [], 2: [] },
      zones: {
        1: { serve: null, receive: null, set: null, attack: null, 'block-left': null, 'block-center': null, 'block-right': null },
        2: { serve: null, receive: null, set: null, attack: null, 'block-left': null, 'block-center': null, 'block-right': null },
      },
      guts: {
        1: { serve: [], receive: [], set: [], attack: [], block: [] },
        2: { serve: [], receive: [], set: [], attack: [], block: [] },
      },
      incoming: null, // { type: 'serve'|'attack'|'block', power, fromPlayer, feint, blockOut }
      rally: {
        lastTouchedName: null,
        playedInCurrentPhase: false,
        blockersPlayedThisTurn: [],
        bonusOffense: 0,
        deflectionTotal: 0,
        stuffedValue: null,
        feintValue: null,
        setterDumpValue: null,
        blockOutValue: null,
        usedTurnOnceEvents: [],
      },
      activeDebuffs: { 1: [], 2: [] }, // active on player 1 or 2 during their current turn
      pendingDebuffs: { 1: [], 2: [] }, // queued to apply on player's next turn
      pendingPrompt: null,
      promptQueue: [],
      lastCoinToss: null,
      lastSkillBanner: null,
      logs: enableCoinToss ? [`Tung đồng xu: ${names[coinGuesser]} chọn Sấp / Ngửa.`] : [`${names[firstServer]} giao bóng trước.`],
    };

    if (enableCoinToss) {
      this.pushPrompt(state, {
        id: uid(),
        kind: 'choice',
        mode: 'coin_toss',
        player: coinGuesser,
        cardName: 'TUNG ĐỒNG XU',
        text: `${names[coinGuesser]} đoán Sấp hoặc Ngửa để quyết định quyền giao bóng trước.`,
        options: [
          { id: 'heads', label: 'NGỬA', desc: 'Đoán mặt Ngửa' },
          { id: 'tails', label: 'SẤP', desc: 'Đoán mặt Sấp' },
        ],
        onResolve: { type: 'opening_coin_toss', guesser: coinGuesser, mulligan: enableMulligan },
      });
    } else if (enableMulligan) {
      this.pushOpeningMulligan(state, firstServer);
    }

    return state;
  }

  pushOpeningMulligan(state, firstPlayer) {
    const second = firstPlayer === 1 ? 2 : 1;
    state.phase = 'mulligan';
    state.turnPlayer = firstPlayer;
    this.pushPrompt(state, {
      id: uid(),
      kind: 'selectCards',
      mode: 'mulligan',
      player: firstPlayer,
      cardName: 'ĐỔI BÀI KHỞI ĐẦU',
      sourceLabel: 'MULLIGAN',
      text: 'Chọn các lá muốn đổi để trả về bộ bài, xáo và rút lại đúng số lá (hoặc giữ nguyên 6 lá).',
      candidates: [...state.hands[firstPlayer]],
      min: 0,
      max: state.hands[firstPlayer].length,
      onResolve: { type: 'mulligan', nextPlayer: second },
    });
  }

  // =========================================================================
  // STAT & RULE CALCULATORS
  // =========================================================================
  getCardName(card) {
    return card?.effectiveName || card?.name || '';
  }

  getDisplayName(card) {
    if (!card) return '';
    if (card.effectiveName && card.effectiveName !== card.name) return card.effectiveName;
    return card.nameVi || card.name || '';
  }

  getCardStat(state, player, card, stat, zone = null) {
    if (!card) return 0;
    if (zone === 'block-center' && this.hasDebuff(state, player, 'nullify_center_blocker') && stat === 'block') {
      return 0;
    }
    const base = card.statOverrides?.[stat] !== undefined ? card.statOverrides[stat] : (Number(card[stat]) || 0);
    const buff = Number(card.turnBuffs?.[stat]) || 0;
    return Math.max(0, base + buff);
  }

  hasDebuff(state, player, type) {
    return (state.activeDebuffs[player] || []).some((d) => d.type === type);
  }

  getMaxBlockers(state, player) {
    let max = 3;
    for (const d of state.activeDebuffs[player] || []) {
      if (d.type === 'max_blockers') max = Math.min(max, d.max);
    }
    return max;
  }

  getCourtCharacters(state, player) {
    return Object.values(state.zones[player]).filter(Boolean);
  }

  getBlockCharacters(state, player) {
    return ['block-left', 'block-center', 'block-right'].map((z) => ({ zone: z, card: state.zones[player][z] })).filter((x) => x.card);
  }

  getActiveBlockCharacters(state, player) {
    const slots = state.rally?.blockersPlayedThisTurn || [];
    return slots.map((z) => ({ zone: z, card: state.zones[player][z] })).filter((x) => x.card);
  }

  getCurrentBlockPower(state, player) {
    let sum = 0;
    for (const { zone, card } of this.getActiveBlockCharacters(state, player)) {
      sum += this.getCardStat(state, player, card, 'block', zone);
    }
    return sum;
  }

  cleanupSideBlockers(state, player) {
    for (const slot of ['block-left', 'block-right']) {
      if (state.zones[player][slot]) {
        state.drops[player].push(state.zones[player][slot]);
        state.zones[player][slot] = null;
      }
    }
  }

  getCurrentOffensePower(state, player) {
    if (state.phase === 'serve') {
      const c = state.zones[player].serve;
      return c ? this.getCardStat(state, player, c, 'serve', 'serve') : 0;
    }
    if (state.rally.setterDumpValue !== null) return state.rally.setterDumpValue;
    if (state.rally.feintValue !== null) return state.rally.feintValue;
    const setC = state.zones[player].set;
    const atkC = state.zones[player].attack;
    const setPts = setC ? this.getCardStat(state, player, setC, 'toss', 'set') : 0;
    const atkPts = atkC ? this.getCardStat(state, player, atkC, 'attack', 'attack') : 0;
    return Math.max(0, setPts + atkPts + (state.rally.bonusOffense || 0));
  }

  getCurrentReceivePower(state, player) {
    const c = state.zones[player].receive;
    return c ? this.getCardStat(state, player, c, 'receive', 'receive') : 0;
  }

  // Determine which hand cards are currently legal to click/play
  getLegalHandActions(state, player) {
    const actions = [];
    if (state.winner || state.pendingPrompt || state.turnPlayer !== player) return actions;

    const hand = state.hands[player] || [];
    const phase = state.phase;
    const debuffs = state.activeDebuffs[player] || [];

    for (const card of hand) {
      const skillDef = this.skillMap.get(card.cardId);

      // 1) Event cards
      // Official Vobaca!! Break Phase Sub-step Rule:
      // Each character phase (Serve/Receive/Set/Attack/Block) has 2 sub-steps:
      //   1. Enter Step: place character(s) into the area first (old card becomes Guts, Enter skills resolve).
      //   2. Free Step: ONLY AFTER placing a character in this phase can Event cards for that phase be played.
      // Draw Phase has no character enter step, so [Draw] Events are immediately playable.
      if (card.type === 'event') {
        const eventPhases = skillDef?.trigger?.phases || [];
        const matchPhase = eventPhases.includes(phase);
        if (!matchPhase) continue;
        if (phase !== 'draw' && !state.rally.playedInCurrentPhase) continue;
        if (debuffs.some((d) => d.type === 'ban_event_phase' && eventPhases.includes(d.phase))) continue;
        if (skillDef?.trigger?.oncePerTurn && state.rally.usedTurnOnceEvents.includes(card.cardNo)) continue;
        if (!this.checkConditions(state, player, skillDef?.playConditions ?? skillDef?.conditions ?? [])) continue;
        actions.push({ kind: 'play_event', cardUniqueId: card.uniqueId, card });
        continue;
      }

      // 2) Hand-trap character abilities ([Receive Phase][Hand] / [Block Phase][Hand])
      if (skillDef?.trigger?.kind === 'hand_trap' && skillDef.trigger.phases.includes(phase)) {
        if (state.rally.playedInCurrentPhase) {
          actions.push({ kind: 'hand_trap', cardUniqueId: card.uniqueId, card });
        }
      }

      // 3) Play Character to active zone
      if (phase === 'serve' && !state.rally.playedInCurrentPhase) {
        if ((Number(card.serve) || 0) > 0 || skillDef) {
          actions.push({ kind: 'play_char', zone: 'serve', cardUniqueId: card.uniqueId, card });
        }
      } else if ((phase === 'draw' || phase === 'receive') && !state.rally.playedInCurrentPhase) {
        if (debuffs.some((d) => d.type === 'ban_orig_receive_ge' && (Number(card.receive) || 0) >= d.value)) continue;
        actions.push({ kind: 'play_char', zone: 'receive', cardUniqueId: card.uniqueId, card });
      } else if (phase === 'set' && !state.rally.playedInCurrentPhase) {
        // Same-Touch rule: cannot use same character name as Receive
        if (state.rally.lastTouchedName && this.getCardName(card) === state.rally.lastTouchedName && skillDef?.kind !== 'duo_name') continue;
        if (debuffs.some((d) => d.type === 'ban_pos_zone' && d.zone === 'set' && card.position === d.pos)) continue;
        actions.push({ kind: 'play_char', zone: 'set', cardUniqueId: card.uniqueId, card });
      } else if (phase === 'attack' && !state.rally.playedInCurrentPhase) {
        // Same-Touch rule: cannot use same character name as Set
        if (state.rally.lastTouchedName && this.getCardName(card) === state.rally.lastTouchedName && skillDef?.kind !== 'duo_name') continue;
        if (debuffs.some((d) => d.type === 'ban_pos_zone' && d.zone === 'attack' && card.position === d.pos)) continue;
        actions.push({ kind: 'play_char', zone: 'attack', cardUniqueId: card.uniqueId, card });
      } else if (phase === 'block') {
        const activeBlockers = this.getActiveBlockCharacters(state, player);
        if (activeBlockers.length >= this.getMaxBlockers(state, player)) continue;
        if (debuffs.some((d) => d.type === 'ban_pos_zone' && d.zone === 'block' && card.position === d.pos)) continue;
        // Cannot duplicate same character name among blockers played this turn
        if (activeBlockers.some((b) => this.getCardName(b.card) === this.getCardName(card)) && skillDef?.kind !== 'duo_name') continue;
        // Official Vobaca!! Break rule: 1st blocker MUST enter Center Blocker (stacking old Center Blocker into Block Guts),
        // then up to 2 Side Blockers can enter alongside it.
        const openSlot = activeBlockers.length === 0
          ? 'block-center'
          : ['block-left', 'block-right'].find((z) => !state.zones[player][z]);
        if (openSlot) {
          actions.push({ kind: 'play_char', zone: openSlot, cardUniqueId: card.uniqueId, card });
        }
      }
    }

    return actions;
  }

  // =========================================================================
  // MAIN ACTION DISPATCHER
  // =========================================================================
  applyAction(state, action) {
    if (state.winner) return state;

    if (action.type === 'resolvePrompt') {
      this.resolvePrompt(state, action);
      return state;
    }

    if (state.pendingPrompt) return state;
    const p = state.turnPlayer;

    switch (action.type) {
      case 'chooseStartBranch': {
        if (state.phase !== 'start') return state;
        if (action.branch === 'block' && state.incoming?.type === 'attack') {
          state.phase = 'block';
          state.rally.playedInCurrentPhase = false;
        } else {
          // Choose Receive -> auto Draw 1 card!
          this.enterDrawPhase(state, p);
        }
        break;
      }
      case 'playCard': {
        this.handlePlayCard(state, p, action.cardUniqueId, action.targetZone);
        break;
      }
      case 'useHandTrap': {
        this.handleHandTrap(state, p, action.cardUniqueId);
        break;
      }
      case 'confirmPhase': {
        this.handleConfirmPhase(state, p);
        break;
      }
      case 'declareLost': {
        this.handleDeclareLost(state, action.player || p);
        break;
      }
    }

    return state;
  }

  enterDrawPhase(state, player) {
    state.phase = 'draw';
    state.rally.playedInCurrentPhase = false;
    this.drawCards(state, player, 1);
    // If player has no [Draw] Event cards, go smoothly to 'receive' (or stay in 'draw' if they do)
    const hasDrawEvents = this.getLegalHandActions(state, player).some((a) => a.kind === 'play_event');
    if (!hasDrawEvents) {
      state.phase = 'receive';
    }
  }

  handlePlayCard(state, player, cardUniqueId, requestedZone = null) {
    const legal = this.getLegalHandActions(state, player);
    const match = legal.find((a) => a.cardUniqueId === cardUniqueId && (a.kind === 'play_event' || a.kind === 'play_char'));
    if (!match) return;

    const handIdx = state.hands[player].findIndex((c) => c.uniqueId === cardUniqueId);
    if (handIdx === -1) return;
    const card = state.hands[player].splice(handIdx, 1)[0];
    card.turnBuffs = { serve: 0, block: 0, receive: 0, toss: 0, attack: 0 };
    card.statOverrides = {};
    card.effectiveName = card.name;

    // Event card! Executes immediately on play (no "Cửa sổ xác nhận skill" prompt)
    if (match.kind === 'play_event') {
      state.events[player].push(card);
      const def = this.skillMap.get(card.cardId);
      if (def?.trigger?.oncePerTurn) state.rally.usedTurnOnceEvents.push(card.cardNo);
      this.log(state, `${state.playerNames[player]} dùng Sự kiện “${this.getDisplayName(card)}”.`);
      if (def) {
        this.emitSkillBanner(state, player, card);
        const hasSubCost = Array.isArray(def.subCostConds) && def.subCostConds.length > 0 && def.costs.length > 0;
        if (hasSubCost) {
          const freeEffects = def.effects.filter((e) => !e.requiresSubCost);
          const paidEffects = def.effects.filter((e) => e.requiresSubCost);
          if (freeEffects.length > 0) this.executeEffects(state, player, card, 'event', freeEffects, false);
          if (
            paidEffects.length > 0 &&
            this.checkConditions(state, player, def.subCostConds, { zone: 'event', card }) &&
            this.canPayCosts(state, player, def.costs, 'event')
          ) {
            this.payCostsAndRun(state, player, card, 'event', { ...def, effects: paidEffects }, 0, [], true);
          }
        } else if (this.canPayCosts(state, player, def.costs, 'event')) {
          this.payCostsAndRun(state, player, card, 'event', def, 0, [], true);
        } else {
          const freeEffects = def.effects.filter((e) => !e.requiresSubCost && (e.type === 'draw' || e.type === 'buff_stat'));
          if (freeEffects.length > 0) this.executeEffects(state, player, card, 'event', freeEffects, false);
        }
      }
      // Check watch_event skills on characters currently on court (e.g. Ryunosuke Tanaka watching "ULTRA-SHARP CUT SHOT!")
      for (const [z, courtCard] of Object.entries(state.zones[player])) {
        if (!courtCard) continue;
        const wDef = this.skillMap.get(courtCard.cardId);
        if (wDef?.trigger?.kind !== 'watch_event') continue;
        const normZ = z.startsWith('block-') ? 'block' : z;
        if (wDef.trigger.selfArea !== normZ) continue;
        if (wDef.trigger.eventName && card.name.toUpperCase() !== wDef.trigger.eventName.toUpperCase()) continue;
        this.queueSkillExecution(state, player, courtCard, z, wDef);
      }
      return;
    }

    // If we were in 'draw' phase and player directly clicked a Receive character, transition seamlessly!
    if (state.phase === 'draw') state.phase = 'receive';

    const targetZone = match.zone === 'block-center'
      ? 'block-center'
      : (requestedZone && state.phase === 'block' && !state.zones[player][requestedZone]
          ? requestedZone
          : match.zone);

    const def = this.skillMap.get(card.cardId);

    // Special Case: Duo card -> Ask player to choose 1 of the 2 names BEFORE resolving placement!
    if (def?.kind === 'duo_name') {
      this.placeCharacterOnCourt(state, player, card, targetZone, true);
      this.pushPrompt(state, {
        id: uid(),
        kind: 'choice',
        player,
        cardName: card.name,
        cardArtwork: card.artwork,
        text: `Thẻ đôi “${card.name}”: Chọn 1 trong 2 tên để dùng trong lượt này.`,
        options: def.names.map((n) => ({ id: n, label: n })),
        onResolve: { type: 'duo_name', cardUniqueId: card.uniqueId, zone: targetZone },
      });
      return;
    }

    this.placeCharacterOnCourt(state, player, card, targetZone, false);
  }

  placeCharacterOnCourt(state, player, card, targetZone, skipTriggers = false, fromHand = true) {
    const existing = state.zones[player][targetZone];
    const coveredCard = existing || null;
    if (existing) {
      if (targetZone === 'block-center') {
        if (!state.guts[player].block) state.guts[player].block = [];
        state.guts[player].block.push(existing);
      } else if (state.guts[player][targetZone]) {
        state.guts[player][targetZone].push(existing);
      } else {
        state.drops[player].push(existing);
      }
    }
    state.zones[player][targetZone] = card;
    state.rally.playedInCurrentPhase = true;
    if (targetZone.startsWith('block-')) {
      if (!Array.isArray(state.rally.blockersPlayedThisTurn)) state.rally.blockersPlayedThisTurn = [];
      if (!state.rally.blockersPlayedThisTurn.includes(targetZone)) {
        state.rally.blockersPlayedThisTurn.push(targetZone);
      }
    }
    if (['receive', 'set', 'attack'].includes(targetZone)) {
      state.rally.lastTouchedName = this.getCardName(card);
    }

    // Apply active enter debuffs (e.g. -2 Set, -2 Receive, -3 Center Blocker)
    const baseZone = targetZone.startsWith('block-') ? 'block' : targetZone;
    for (const d of state.activeDebuffs[player] || []) {
      if (d.type === 'zone_enter_debuff' && d.zone === baseZone) {
        if (d.centerOnly && targetZone !== 'block-center') continue;
        if (d.pos && card.position !== d.pos) continue;
        card.turnBuffs[d.stat] = (card.turnBuffs[d.stat] || 0) - d.amount;
        this.log(state, `Hiệu ứng đối thủ: “${card.name}” bị −${d.amount} điểm.`);
      }
    }

    const zoneShortVi = {
      serve: 'Giao',
      receive: 'Đỡ',
      set: 'Chuyền',
      attack: 'Đập',
      'block-center': 'Chắn giữa',
      'block-left': 'Chắn biên',
      'block-right': 'Chắn biên',
    };
    this.log(state, `${state.playerNames[player]}: ${this.getCardName(card)} -> ${zoneShortVi[targetZone] || targetZone}.`);

    if (skipTriggers) return;

    // Check silence debuff
    const silenced = (state.activeDebuffs[player] || []).some((d) => d.type === 'silence_zones' && d.zones.includes(baseZone));
    if (!silenced) {
      const def = this.skillMap.get(card.cardId);
      if (def && def.trigger?.kind === 'enter' && def.trigger.areas.includes(baseZone)) {
        if (this.checkConditions(state, player, def.conditions, { coveredCard, fromHand, zone: targetZone, card })) {
          this.queueSkillExecution(state, player, card, targetZone, def);
        }
      }
    }

    // Check covered card's on_covered trigger (e.g. Morisuke Yaku, Taketora Yamamoto, Akinori Konoha)
    if (coveredCard) {
      const covDef = this.skillMap.get(coveredCard.cardId);
      if (covDef?.trigger?.kind === 'on_covered' && covDef.trigger.area === baseZone) {
        const trig = covDef.trigger;
        const matchesCover =
          (!trig.coverSchool || card.school === trig.coverSchool) &&
          (!trig.coverExcludeName || this.getCardName(card) !== trig.coverExcludeName) &&
          (!trig.coverName || this.getCardName(card) === trig.coverName);
        if (matchesCover) {
          this.queueSkillExecution(state, player, coveredCard, targetZone, covDef);
        }
      }
    }

    // Check watch_enter triggers on OTHER court characters (e.g. Lev Haiba HV-D02-004, Kenma Kozume, Hisashi Kinoshita, Yuki Shibayama)
    for (const [z, watcher] of Object.entries(state.zones[player])) {
      if (!watcher || watcher.uniqueId === card.uniqueId) continue;
      const wDef = this.skillMap.get(watcher.cardId);
      if (wDef?.trigger?.kind !== 'watch_enter') continue;
      const wTrig = wDef.trigger;
      const normZ = z.startsWith('block-') ? 'block' : z;
      if (wTrig.selfArea !== normZ || wTrig.watchArea !== baseZone) continue;
      if (wTrig.fromHandOnly && !fromHand) continue;
      if (wTrig.minOrigAttack !== undefined && (Number(card.attack) || 0) !== wTrig.minOrigAttack) continue;
      if (wTrig.watchName && this.getCardName(card) !== wTrig.watchName) continue;

      // Guard for Lev Haiba (move_self_to_block): cannot enter Block Area if already named Lev Haiba in Block Area or 3 blockers full
      if (wDef.effects.some((e) => e.type === 'move_self_to_block')) {
        const blkChars = this.getBlockCharacters(state, player);
        const activeCount = this.getActiveBlockCharacters(state, player).length;
        const hasOpenSide = ['block-left', 'block-right'].some((s) => !state.zones[player][s]);
        const dupName = blkChars.some((b) => this.getCardName(b.card) === this.getCardName(watcher));
        if (!hasOpenSide || dupName || activeCount >= this.getMaxBlockers(state, player)) continue;
      }

      // Guard for Kenma (play_guts_to_zone): must have at least 1 eligible Guts card in target zone
      const gutsPlayEff = wDef.effects.find((e) => e.type === 'play_guts_to_zone');
      if (gutsPlayEff) {
        const eligGuts = (state.guts[player][gutsPlayEff.zone] || []).filter(
          (g) => g.type === 'character' && (!gutsPlayEff.school || g.school === gutsPlayEff.school),
        );
        if (eligGuts.length === 0) continue;
      }

      const watcherSilenced = (state.activeDebuffs[player] || []).some((d) => d.type === 'silence_zones' && d.zones.includes(normZ));
      if (!watcherSilenced) {
        this.queueSkillExecution(state, player, watcher, z, wDef);
      }
    }
  }

  handleHandTrap(state, player, cardUniqueId) {
    const idx = state.hands[player].findIndex((c) => c.uniqueId === cardUniqueId);
    if (idx === -1) return;
    const card = state.hands[player].splice(idx, 1)[0];
    state.drops[player].push(card);
    const def = this.skillMap.get(card.cardId);
    this.log(state, `${state.playerNames[player]} bỏ “${card.name}” từ trên tay để kích hoạt kỹ năng!`);
    if (def) this.executeEffects(state, player, card, state.phase, def.effects);
  }

  handleConfirmPhase(state, player) {
    const opp = player === 1 ? 2 : 1;

    if (state.phase === 'draw') {
      state.phase = 'receive';
      return;
    }

    if (state.phase === 'serve') {
      if (!state.rally.playedInCurrentPhase) return;
      const power = this.getCurrentOffensePower(state, player);
      state.incoming = { type: 'serve', power, fromPlayer: player };
      this.log(state, `${state.playerNames[player]} Giao bóng (${power}đ).`);
      this.endTurnToOpponent(state, opp, 'draw');
      return;
    }

    if (state.phase === 'receive') {
      if (!state.rally.playedInCurrentPhase) return;
      const rec = this.getCurrentReceivePower(state, player);
      const needed = state.incoming?.power || 0;
      if (rec < needed) return;
      this.log(state, `${state.playerNames[player]} Đỡ thành công (${rec}/${needed}đ).`);
      state.phase = 'set';
      state.rally.playedInCurrentPhase = false;
      state.rally.undoStack = [];
      return;
    }

    if (state.phase === 'set') {
      if (!state.rally.playedInCurrentPhase) return;
      if (state.rally.setterDumpValue !== null) {
        const dumpPow = state.rally.setterDumpValue;
        state.incoming = { type: 'attack', power: dumpPow, fromPlayer: player };
        this.log(state, `${state.playerNames[player]} Chuyền bỏ nhỏ (${dumpPow}đ)!`);
        this.endTurnToOpponent(state, opp, 'start');
        return;
      }
      state.phase = 'attack';
      state.rally.playedInCurrentPhase = false;
      state.rally.undoStack = [];
      return;
    }

    if (state.phase === 'attack') {
      if (!state.rally.playedInCurrentPhase) return;
      const power = this.getCurrentOffensePower(state, player);
      state.incoming = {
        type: 'attack',
        power,
        fromPlayer: player,
        feint: state.rally.feintValue !== null,
        blockOut: state.rally.blockOutValue || 0,
      };
      this.log(state, `${state.playerNames[player]} Đập bóng (${power}đ).`);
      this.endTurnToOpponent(state, opp, state.rally.feintValue !== null ? 'draw' : 'start');
      return;
    }

    if (state.phase === 'block') {
      const blk = this.getCurrentBlockPower(state, player);
      const needed = state.incoming?.power || 0;
      const minBlockDef = (state.activeDebuffs[player] || []).find((d) => d.type === 'min_block_defense')?.value || 0;

      // Deflection transitions to Draw/Receive with reduced offense!
      if (state.rally.deflectionTotal > 0 && blk < needed) {
        const reduced = Math.max(0, needed - state.rally.deflectionTotal);
        state.incoming = { ...state.incoming, power: reduced };
        this.cleanupSideBlockers(state, player);
        this.log(state, `${state.playerNames[player]} Chạm tay chặn (còn ${reduced}đ).`);
        this.enterDrawPhase(state, player);
        return;
      }

      if (blk < needed || blk < minBlockDef) return;

      this.cleanupSideBlockers(state, player);
      const returnPow = state.rally.stuffedValue !== null ? state.rally.stuffedValue : 0;
      state.incoming = { type: 'block', power: returnPow, fromPlayer: player };
      this.log(state, `${state.playerNames[player]} Chặn thành công (${blk}đ -> bật lại ${returnPow}đ).`);
      this.endTurnToOpponent(state, opp, 'draw');
    }
  }

  endTurnToOpponent(state, nextPlayer, nextPhase) {
    // Rotate debuffs
    state.activeDebuffs[state.turnPlayer] = [];
    state.activeDebuffs[nextPlayer] = [...(state.pendingDebuffs[nextPlayer] || [])];
    state.pendingDebuffs[nextPlayer] = [];

    state.turnNumber += 1;
    state.turnPlayer = nextPlayer;
    state.rally = {
      lastTouchedName: null,
      playedInCurrentPhase: false,
      blockersPlayedThisTurn: [],
      undoStack: [],
      bonusOffense: 0,
      deflectionTotal: 0,
      stuffedValue: null,
      feintValue: null,
      setterDumpValue: null,
      blockOutValue: null,
      usedTurnOnceEvents: [],
    };

    if (nextPhase === 'draw') {
      this.enterDrawPhase(state, nextPlayer);
    } else {
      state.phase = 'start';
    }
  }

  handleDeclareLost(state, loser) {
    const winner = loser === 1 ? 2 : 1;
    state.sets[winner] += 1;
    this.log(state, `${state.playerNames[winner]} ăn set! (${state.sets[1]} - ${state.sets[2]})`);

    // Check victory condition (Opponent's Score Area empty!)
    if (state.scores[loser].length === 0) {
      state.winner = winner;
      state.phase = 'match_end';
      this.log(state, `${state.playerNames[winner]} CHIẾN THẮNG!`);
      return;
    }

    // Official Vobaca!! Break Interval rules:
    // 1) Keep ALL court characters (Serve/Receive/Set/Attack/Center Blocker) AND ALL Guts between sets!
    //    Clean up temporary Side Blockers, reset temporary turn buffs/debuffs, and draw BOTH players up to 6 cards FIRST.
    for (const p of [1, 2]) {
      for (const sideSlot of ['block-left', 'block-right']) {
        if (state.zones[p][sideSlot]) {
          state.drops[p].push(state.zones[p][sideSlot]);
          state.zones[p][sideSlot] = null;
        }
      }
      for (const z of Object.keys(state.zones[p])) {
        const c = state.zones[p][z];
        if (c) {
          c.turnBuffs = { serve: 0, block: 0, receive: 0, toss: 0, attack: 0 };
          c.statOverrides = {};
          c.effectiveName = c.name;
        }
      }
      const need = Math.max(0, 6 - state.hands[p].length);
      if (need > 0) this.drawCards(state, p, need);
      state.activeDebuffs[p] = [];
      state.pendingDebuffs[p] = [];
    }

    // 2) AFTER refilling to 6 cards, the Loser puts 1 card from their Score Area into their hand (starting next set with 7 cards!)
    const scoreCard = state.scores[loser].pop();
    if (scoreCard) state.hands[loser].push(scoreCard);

    state.incoming = null;
    state.servingPlayer = winner;
    state.turnPlayer = winner;
    state.phase = 'serve';
    state.rally = {
      lastTouchedName: null,
      playedInCurrentPhase: false,
      blockersPlayedThisTurn: [],
      undoStack: [],
      bonusOffense: 0,
      deflectionTotal: 0,
      stuffedValue: null,
      feintValue: null,
      setterDumpValue: null,
      blockOutValue: null,
      usedTurnOnceEvents: [],
    };
    this.log(state, `Set mới: ${state.playerNames[winner]} giao bóng.`);
  }

  // =========================================================================
  // CONDITION & COST CHECKING + INTERACTIVE PROMPTS
  // =========================================================================
  checkConditions(state, player, conds, ctx = {}) {
    const opp = player === 1 ? 2 : 1;
    const getSimCourtChars = () => {
      if (!ctx.simPlay) return this.getCourtCharacters(state, player);
      const zonesCopy = { ...state.zones[player], [ctx.simPlay.zone]: ctx.simPlay.card };
      return Object.values(zonesCopy).filter(Boolean);
    };
    const getSimBlockChars = () => {
      if (!ctx.simPlay) return this.getBlockCharacters(state, player);
      const zonesCopy = { ...state.zones[player], [ctx.simPlay.zone]: ctx.simPlay.card };
      return ['block-left', 'block-center', 'block-right'].map((z) => ({ zone: z, card: zonesCopy[z] })).filter((x) => x.card);
    };
    for (const c of conds) {
      switch (c.type) {
        case 'entered_from_hand':
          if (ctx.fromHand === false) return false;
          break;
        case 'entered_by_skill':
          if (!ctx.card?.enteredBySkill || ctx.card.enteredBySkill !== c.sourceName) return false;
          break;
        case 'self_is_side_blocker':
          if (ctx.zone !== 'block-left' && ctx.zone !== 'block-right') return false;
          break;
        case 'phase_is':
          if (state.phase !== c.phase) return false;
          break;
        case 'hand_le':
          if ((state.hands[player].length + (ctx.handDelta || 0)) > c.count) return false;
          break;
        case 'opp_hand_le':
          if (state.hands[opp].length > c.count) return false;
          break;
        case 'opp_hand_ge':
          if (state.hands[opp].length < c.count) return false;
          break;
        case 'all_school': {
          const chars = getSimCourtChars();
          if (chars.length === 0 || chars.some((ch) => ch.school !== c.school)) return false;
          break;
        }
        case 'diff_schools_ge': {
          const chars = getSimCourtChars();
          const schools = new Set(chars.map((ch) => ch.school));
          const allOk = c.orSchool && chars.length > 0 && chars.every((ch) => ch.school === c.orSchool);
          if (!allOk && schools.size < c.count) return false;
          break;
        }
        case 'zone_char_name': {
          const zc = state.zones[player][c.zone];
          if (!zc || !c.names.includes(this.getCardName(zc))) return false;
          break;
        }
        case 'zone_orig_stat': {
          const zc = state.zones[player][c.zone];
          if (!zc || (Number(zc[c.stat]) || 0) !== c.value) return false;
          break;
        }
        case 'opp_zone_orig_stat': {
          const zc = state.zones[opp][c.zone];
          if (!zc || (Number(zc[c.stat]) || 0) !== c.value) return false;
          break;
        }
        case 'zone_stat_le': {
          const zc = state.zones[player][c.zone];
          if (!zc || this.getCardStat(state, player, zc, c.stat) > c.value) return false;
          break;
        }
        case 'any_zone_char_name': {
          const ok = c.zones.some((z) => state.zones[player][z] && c.names.includes(this.getCardName(state.zones[player][z])));
          if (!ok) return false;
          break;
        }
        case 'zone_char_school_pos': {
          const zc = state.zones[player][c.zone];
          if (!zc || zc.school !== c.school || zc.position !== c.pos) return false;
          break;
        }
        case 'court_has_name': {
          const chars = getSimCourtChars();
          if (!chars.some((ch) => this.getCardName(ch) === c.name)) return false;
          break;
        }
        case 'block_has_name': {
          const blk = getSimBlockChars();
          if (!blk.some((x) => this.getCardName(x.card) === c.name)) return false;
          break;
        }
        case 'block_has_school': {
          const blk = getSimBlockChars();
          if (!blk.some((x) => x.card.school === c.school)) return false;
          break;
        }
        case 'odd_guts': {
          const extra = ctx.extraGutsZone === c.zone ? 1 : 0;
          if (((state.guts[player][c.zone]?.length || 0) + extra) % 2 === 0) return false;
          break;
        }
        case 'total_scores_le':
          if (state.scores[1].length + state.scores[2].length > c.count) return false;
          break;
        case 'opp_offense_ge':
          if ((state.incoming?.power || 0) < c.value) return false;
          break;
        case 'opp_offense_le':
          if ((state.incoming?.power || 99) > c.value) return false;
          break;
        case 'drop_unique_school_ge': {
          const names = new Set(state.drops[player].filter((x) => x.type === 'character' && x.school === c.school).map((x) => x.name));
          if (names.size < c.count) return false;
          break;
        }
        case 'block_school_ge': {
          const cnt = getSimBlockChars().filter((x) => x.card.school === c.school).length;
          if (cnt < c.count) return false;
          break;
        }
        case 'own_event_school_ge': {
          const cnt = state.events[player].filter((ev) => ev.school === c.school).length;
          if (cnt < c.count) return false;
          break;
        }
        case 'own_event_phase_ge': {
          const cnt = state.events[player].filter((ev) => {
            if (c.school && ev.school !== c.school) return false;
            const d = this.skillMap.get(ev.cardId);
            return d?.trigger?.phases?.some((ph) => c.phases.includes(ph));
          }).length;
          if (cnt < c.count) return false;
          break;
        }
        case 'own_event_named_le': {
          const cnt = state.events[player].filter((ev) => ev.name.toUpperCase() === c.cardName.toUpperCase()).length;
          if (cnt > c.count) return false;
          break;
        }
        case 'opp_event_ge':
          if (state.events[opp].length < c.count) return false;
          break;
        case 'opp_event_le':
          if (state.events[opp].length > c.count) return false;
          break;
        case 'opp_event_phase_ge': {
          const cnt = state.events[opp].filter((ev) => {
            const d = this.skillMap.get(ev.cardId);
            return d?.trigger?.phases?.some((ph) => c.phases.includes(ph));
          }).length;
          if (cnt < c.count) return false;
          break;
        }
        case 'entered_on_name':
          if (!ctx.coveredCard || this.getCardName(ctx.coveredCard) !== c.name) return false;
          break;
        case 'entered_on_school':
          if (!ctx.coveredCard || ctx.coveredCard.school !== c.school) return false;
          break;
      }
    }
    return true;
  }

  getAvailableGuts(state, player, scope, selfZone) {
    const normSelf = selfZone?.startsWith('block-') ? 'block' : selfZone;
    const zones = scope === 'self'
      ? [normSelf]
      : scope === 'court'
        ? ['serve', 'receive', 'set', 'attack', 'block']
        : scope.map((z) => (z?.startsWith('block-') ? 'block' : z));
    const out = [];
    for (const z of zones) {
      for (const c of state.guts[player][z] || []) {
        out.push({ zone: z, card: c });
      }
    }
    return out;
  }

  canPayCosts(state, player, costs, zone) {
    for (const cost of costs) {
      if (cost.type === 'pay_guts') {
        if (this.getAvailableGuts(state, player, cost.scope, zone).length < cost.count) return false;
      } else if (cost.type === 'discard_hand') {
        const eligible = state.hands[player].filter((c) => {
          if (cost.cardName && c.name !== cost.cardName) return false;
          if (cost.school && c.school !== cost.school) return false;
          if (cost.vanillaOnly && (c.skill || c.skillVi)) return false;
          return true;
        });
        if (eligible.length < cost.count) return false;
      } else if (cost.type === 'send_event_from_hand') {
        const eligible = state.hands[player].filter((c) => c.type === 'event' && (!cost.school || c.school === cost.school));
        if (eligible.length < 1) return false;
      } else if (cost.type === 'mill_top') {
        if (state.decks[player].length < cost.count) return false;
      } else if (cost.type === 'hand_to_deck_bottom') {
        if (state.hands[player].length < cost.count) return false;
      } else if (cost.type === 'send_block_to_drop') {
        const blk = this.getBlockCharacters(state, player).filter((b) => !cost.school || b.card.school === cost.school);
        if (blk.length < 1) return false;
      }
    }
    return true;
  }

  queueSkillExecution(state, player, card, zone, def) {
    // Smart Eligibility: Never prompt if player cannot pay costs!
    if (!this.canPayCosts(state, player, def.costs, zone)) {
      // For events with optional sub-costs (like Draw 1, then optional pay Guts), still run free effects if event
      if (def.trigger.kind === 'event' && def.effects.some((e) => e.type === 'draw' || e.type === 'buff_stat')) {
        const freeEffects = def.effects.filter((e) => e.type === 'draw' || e.type === 'buff_stat');
        this.executeEffects(state, player, card, zone, freeEffects);
      }
      return;
    }

    // Mandatory zero-cost skill with no choices -> auto-execute immediately!
    const needsChoice = def.effects.some((e) => ['choose_branch', 'choose_param_buff', 'peek_top_add', 'recover_drop', 'recover_event', 'recover_guts'].includes(e.type));
    if (!def.optional && def.costs.length === 0 && !needsChoice) {
      this.executeEffects(state, player, card, zone, def.effects);
      return;
    }

    // Optional or Costed skill -> Show sleek confirmation prompt in Left Command Panel!
    const shoutCost = def.costs.find((c) => c.type === 'shout');
    const coinCost = def.costs.find((c) => c.type === 'coin_toss');
    let confirmLabel = 'Kích hoạt';
    if (shoutCost) confirmLabel = `Hô “${shoutCost.phrase}” & Kích hoạt`;
    else if (coinCost) confirmLabel = 'Tung đồng xu';

    this.pushPrompt(state, {
      id: uid(),
      kind: 'confirm',
      player,
      cardName: this.getDisplayName(card),
      cardArtwork: card.artwork,
      text: def.vi || def.en,
      confirmLabel,
      skipLabel: 'Bỏ qua',
      onResolve: { type: 'skill_confirm', cardUniqueId: card.uniqueId, cardId: card.cardId, zone },
    });
  }

  pushPrompt(state, prompt) {
    if (!state.pendingPrompt) state.pendingPrompt = prompt;
    else state.promptQueue.push(prompt);
  }

  advancePromptQueue(state) {
    state.pendingPrompt = state.promptQueue.length > 0 ? state.promptQueue.shift() : null;
  }

  resolvePrompt(state, action) {
    const prompt = state.pendingPrompt;
    if (!prompt) return;
    const p = prompt.player;
    const meta = prompt.onResolve || {};

    // Clear current prompt first so sub-prompts can push cleanly
    state.pendingPrompt = null;

    if (meta.type === 'opening_coin_toss') {
      const guess = action.choice === 'tails' ? 'tails' : 'heads';
      const result = Math.random() < 0.5 ? 'heads' : 'tails';
      const won = guess === result;
      const winner = won ? meta.guesser : (meta.guesser === 1 ? 2 : 1);
      state.servingPlayer = winner;
      state.turnPlayer = winner;
      state.lastCoinToss = { id: uid(), guesser: meta.guesser, guess, result, winner, won };
      this.log(state, `Tung đồng xu: ${result === 'heads' ? 'NGỬA' : 'SẤP'}! ${state.playerNames[winner]} giao bóng trước.`);
      if (meta.mulligan) {
        this.pushOpeningMulligan(state, winner);
      } else {
        state.phase = 'serve';
      }
      if (!state.pendingPrompt) this.advancePromptQueue(state);
      return;
    }

    if (meta.type === 'mulligan') {
      const selectedIds = action.selectedIds || [];
      if (selectedIds.length > 0) {
        const returned = [];
        for (const id of selectedIds) {
          const idx = state.hands[p].findIndex((c) => c.uniqueId === id);
          if (idx !== -1) returned.push(state.hands[p].splice(idx, 1)[0]);
        }
        state.decks[p].push(...returned);
        state.decks[p] = shuffle(state.decks[p]);
        this.drawCards(state, p, returned.length);
        this.log(state, `${state.playerNames[p]} đổi ${returned.length} lá.`);
      }

      if (meta.nextPlayer) {
        const np = meta.nextPlayer;
        state.turnPlayer = np;
        this.pushPrompt(state, {
          id: uid(),
          kind: 'selectCards',
          mode: 'mulligan',
          player: np,
          cardName: 'ĐỔI BÀI KHỞI ĐẦU',
          sourceLabel: 'MULLIGAN',
          text: 'Chọn các lá muốn đổi để trả về bộ bài, xáo và rút lại đúng số lá (hoặc giữ nguyên 6 lá).',
          candidates: [...state.hands[np]],
          min: 0,
          max: state.hands[np].length,
          onResolve: { type: 'mulligan', nextPlayer: null },
        });
      } else {
        state.phase = 'serve';
        state.turnPlayer = state.servingPlayer;
      }
      if (!state.pendingPrompt) this.advancePromptQueue(state);
      return;
    }

    if (meta.type === 'duo_name') {
      const card = this.findCardInZones(state, p, meta.cardUniqueId);
      if (card && action.choice) {
        card.effectiveName = action.choice;
        if (['receive', 'set', 'attack'].includes(meta.zone)) state.rally.lastTouchedName = action.choice;
        this.log(state, `Thẻ đôi “${card.name}” được chọn tên là “${action.choice}” đến hết lượt.`);
      }
      this.advancePromptQueue(state);
      return;
    }

    if (meta.type === 'skill_confirm') {
      if (!action.accepted) {
        this.advancePromptQueue(state);
        return;
      }
      const def = this.skillMap.get(meta.cardId);
      const card = this.findCardAnywhere(state, p, meta.cardUniqueId) || this.cardMap.get(meta.cardId);
      if (def) {
        this.emitSkillBanner(state, p, card);
        this.payCostsAndRun(state, p, card, meta.zone, def, 0, [], true);
      }
      if (!state.pendingPrompt) this.advancePromptQueue(state);
      return;
    }

    if (meta.type === 'pay_cost_select') {
      const selectedIds = action.selectedIds || [];
      this.commitCostSelection(state, p, meta.cost, selectedIds, meta.zone);
      const def = this.skillMap.get(meta.cardId);
      const card = this.findCardAnywhere(state, p, meta.cardUniqueId) || this.cardMap.get(meta.cardId);
      this.payCostsAndRun(state, p, card, meta.zone, def, meta.costIndex + 1, [...(meta.paidCards || []), ...selectedIds], Boolean(meta.bannerEmitted));
      if (!state.pendingPrompt) this.advancePromptQueue(state);
      return;
    }

    if (meta.type === 'choose_branch') {
      if (action.choice && action.choice !== '__none__') {
        const card = this.findCardAnywhere(state, p, meta.cardUniqueId) || this.cardMap.get(meta.cardId);
        const branch = meta.branches.find((b) => b.id === action.choice);
        if (branch && this.checkBranchEligible(state, p, branch)) {
          this.executeEffects(state, p, card, meta.zone, branch.effects, false);
        }
      }
      if (!state.pendingPrompt) this.advancePromptQueue(state);
      return;
    }

    if (meta.type === 'choose_param') {
      const stat = action.choice || 'attack';
      const targetCard = this.findBuffTarget(state, p, meta.cardUniqueId, meta.target, meta.school, meta.cardName);
      if (targetCard) {
        targetCard.turnBuffs[stat] = (targetCard.turnBuffs[stat] || 0) + meta.amount;
        this.log(state, `“${this.getCardName(targetCard)}” nhận +${meta.amount} điểm ${stat.toUpperCase()}.`);
      }
      if (!state.pendingPrompt) this.advancePromptQueue(state);
      return;
    }

    if (meta.type === 'pick_cards_effect') {
      const picked = action.selectedIds || [];
      this.commitEffectCardPick(state, p, meta, picked);
      if (!state.pendingPrompt) this.advancePromptQueue(state);
      return;
    }

    if (!state.pendingPrompt) this.advancePromptQueue(state);
  }

  payCostsAndRun(state, player, card, zone, def, costIndex, paidCards, bannerEmitted = false) {
    while (costIndex < def.costs.length) {
      const cost = def.costs[costIndex];
      if (cost.type === 'pay_guts') {
        const avail = this.getAvailableGuts(state, player, cost.scope, zone);
        if (avail.length === cost.count) {
          this.commitCostSelection(state, player, cost, avail.map((x) => x.card.uniqueId), zone);
          costIndex++;
          continue;
        }
        this.pushPrompt(state, {
          id: uid(),
          kind: 'selectCards',
          player,
          cardName: card.name,
          cardArtwork: card.artwork,
          text: `Chọn ${cost.count} lá Ý chí để trả cho “${card.name}”.`,
          sourceLabel: 'Ý chí hợp lệ',
          candidates: avail.map((x) => x.card),
          min: cost.count,
          max: cost.count,
          onResolve: { type: 'pay_cost_select', cost, costIndex, cardUniqueId: card.uniqueId, cardId: card.cardId, zone, paidCards, bannerEmitted },
        });
        return;
      }
      if (cost.type === 'discard_hand' || cost.type === 'send_event_from_hand' || cost.type === 'hand_to_deck_bottom') {
        const cands = state.hands[player].filter((c) => {
          if (cost.type === 'send_event_from_hand' && c.type !== 'event') return false;
          if (cost.cardName && c.name !== cost.cardName) return false;
          if (cost.school && c.school !== cost.school) return false;
          if (cost.vanillaOnly && (c.skill || c.skillVi)) return false;
          return true;
        });
        const need = cost.count || 1;
        this.pushPrompt(state, {
          id: uid(),
          kind: 'selectCards',
          player,
          cardName: card.name,
          cardArtwork: card.artwork,
          text: cost.type === 'send_event_from_hand'
            ? `Chọn 1 lá Sự kiện trên tay đặt vào Khu Sự kiện.`
            : cost.type === 'hand_to_deck_bottom'
              ? `Chọn 1 lá trên tay đặt xuống đáy Bộ bài.`
              : `Chọn ${need} lá trên tay để bỏ.`,
          sourceLabel: 'Bài trên tay',
          candidates: cands,
          min: need,
          max: need,
          onResolve: { type: 'pay_cost_select', cost, costIndex, cardUniqueId: card.uniqueId, cardId: card.cardId, zone, paidCards, bannerEmitted },
        });
        return;
      }
      if (cost.type === 'mill_top') {
        for (let i = 0; i < cost.count && state.decks[player].length > 0; i++) {
          state.drops[player].push(state.decks[player].pop());
        }
      } else if (cost.type === 'self_to_drop') {
        this.removeCardFromCourt(state, player, card.uniqueId);
        state.drops[player].push(card);
      } else if (cost.type === 'self_to_deck_bottom') {
        this.removeCardFromCourt(state, player, card.uniqueId);
        state.decks[player].unshift(card);
      } else if (cost.type === 'send_block_to_drop') {
        const hit = this.getBlockCharacters(state, player).find((b) => !cost.school || b.card.school === cost.school);
        if (hit) {
          state.zones[player][hit.zone] = null;
          state.drops[player].push(hit.card);
          this.log(state, `Đưa “${this.getCardName(hit.card)}” từ Khu Chặn bóng vào Khu bỏ bài.`);
        }
      } else if (cost.type === 'shout') {
        this.log(state, `${state.playerNames[player]} hô vang: “${cost.phrase}”!`);
      }
      costIndex++;
    }

    // All costs paid -> Execute effects!
    this.executeEffects(state, player, card, zone, def.effects, !bannerEmitted);
  }

  commitCostSelection(state, player, cost, selectedIds, zone) {
    if (cost.type === 'pay_guts') {
      const normZone = zone?.startsWith('block-') ? 'block' : zone;
      const scopes = cost.scope === 'self'
        ? [normZone]
        : cost.scope === 'court'
          ? ['serve', 'receive', 'set', 'attack', 'block']
          : cost.scope.map((z) => (z?.startsWith('block-') ? 'block' : z));
      for (const id of selectedIds) {
        for (const z of scopes) {
          const idx = (state.guts[player][z] || []).findIndex((c) => c.uniqueId === id);
          if (idx !== -1) {
            state.drops[player].push(state.guts[player][z].splice(idx, 1)[0]);
            break;
          }
        }
      }
      this.log(state, `${state.playerNames[player]} trả ${selectedIds.length} Ý chí.`);
    } else if (cost.type === 'discard_hand') {
      for (const id of selectedIds) {
        const idx = state.hands[player].findIndex((c) => c.uniqueId === id);
        if (idx !== -1) state.drops[player].push(state.hands[player].splice(idx, 1)[0]);
      }
    } else if (cost.type === 'send_event_from_hand') {
      for (const id of selectedIds) {
        const idx = state.hands[player].findIndex((c) => c.uniqueId === id);
        if (idx !== -1) state.events[player].push(state.hands[player].splice(idx, 1)[0]);
      }
    } else if (cost.type === 'hand_to_deck_bottom') {
      for (const id of selectedIds) {
        const idx = state.hands[player].findIndex((c) => c.uniqueId === id);
        if (idx !== -1) state.decks[player].unshift(state.hands[player].splice(idx, 1)[0]);
      }
    }
  }

  emitSkillBanner(state, player, card) {
    if (!card) return;
    state.lastSkillBanner = {
      id: uid(),
      player,
      cardId: card.cardId || '',
      cardName: this.getDisplayName(card),
      artwork: card.artwork || '',
      cardType: card.type || 'character',
    };
  }

  executeEffects(state, player, card, zone, effects, emitBanner = true) {
    const opp = player === 1 ? 2 : 1;
    if (emitBanner && card && Array.isArray(effects) && effects.length > 0) {
      this.emitSkillBanner(state, player, card);
    }

    for (const eff of effects) {
      if (eff.onlyInPhase && state.phase !== eff.onlyInPhase) continue;
      if (eff.requireZoneChar) {
        const zc = state.zones[player][eff.requireZoneChar.zone];
        if (!zc || this.getCardName(zc) !== eff.requireZoneChar.name) continue;
      }
      if (Array.isArray(eff.conds) && eff.conds.length > 0) {
        if (!this.checkConditions(state, player, eff.conds, { zone, card })) continue;
      }
      switch (eff.type) {
        case 'coin_toss_tendo': {
          const heads = Math.random() < 0.5;
          if (heads) {
            const target = this.findCardInZones(state, player, card.uniqueId);
            if (target) target.turnBuffs.block += eff.headsBuff;
            this.log(state, `Tung đồng xu: NGỬA! “${card.name}” nhận +${eff.headsBuff} điểm Chặn!`);
          } else {
            for (let i = 0; i < eff.tailsMill && state.decks[player].length > 0; i++) {
              state.drops[player].push(state.decks[player].pop());
            }
            this.log(state, `Tung đồng xu: SẤP! Đưa ${eff.tailsMill} lá trên cùng Bộ bài vào Khu bỏ bài.`);
          }
          break;
        }
        case 'choose_branch': {
          const viLines = String(card.skillVi || '')
            .split('\n')
            .filter((l) => l.trim().startsWith('▶'))
            .map((l) => l.replace(/^\s*▶\s*/, '').trim());
          this.pushPrompt(state, {
            id: uid(),
            kind: 'choice',
            player,
            cardName: this.getDisplayName(card),
            cardArtwork: card.artwork,
            text: '',
            options: eff.branches.map((b, i) => ({
              id: b.id,
              label: `NHÁNH ${i + 1}`,
              desc: viLines[i] || b.en,
              disabled: !this.checkBranchEligible(state, player, b),
            })),
            onResolve: { type: 'choose_branch', branches: eff.branches, cardUniqueId: card.uniqueId, cardId: card.cardId, zone },
          });
          break;
        }
        case 'choose_param_buff': {
          this.pushPrompt(state, {
            id: uid(),
            kind: 'choice',
            player,
            cardName: this.getDisplayName(card),
            cardArtwork: card.artwork,
            text: `Chọn 1 chỉ số để nhận +${eff.amount}:`,
            options: [
              { id: 'serve', label: `GIAO +${eff.amount}` },
              { id: 'block', label: `CHẶN +${eff.amount}` },
              { id: 'receive', label: `ĐỠ +${eff.amount}` },
              { id: 'toss', label: `CHUYỀN +${eff.amount}` },
              { id: 'attack', label: `ĐẬP +${eff.amount}` },
            ],
            onResolve: { type: 'choose_param', ...eff, cardUniqueId: card.uniqueId },
          });
          break;
        }
        case 'draw':
          this.drawCards(state, player, eff.count);
          break;
        case 'draw_until': {
          const need = Math.max(0, eff.targetHand - state.hands[player].length);
          if (need > 0) this.drawCards(state, player, need);
          break;
        }
        case 'discard_after': {
          if (state.hands[player].length > 0) {
            this.pushPrompt(state, {
              id: uid(),
              kind: 'selectCards',
              player,
              cardName: card.name,
              cardArtwork: card.artwork,
              text: `Chọn ${eff.count} lá trên tay để bỏ.`,
              sourceLabel: 'Bài trên tay',
              candidates: [...state.hands[player]],
              min: Math.min(eff.count, state.hands[player].length),
              max: Math.min(eff.count, state.hands[player].length),
              onResolve: { type: 'pick_cards_effect', op: 'discard_hand' },
            });
          }
          break;
        }
        case 'buff_stat':
        case 'buff_stat_conditional': {
          const target = this.findBuffTarget(
            state,
            player,
            card.uniqueId,
            eff.target || 'active_ally',
            eff.school || null,
            eff.cardName || null,
            eff.stat,
            eff.exactStatValue ?? null,
          );
          if (target) {
            target.turnBuffs[eff.stat] = (target.turnBuffs[eff.stat] || 0) + eff.amount;
            this.log(state, `“${this.getCardName(target)}” nhận +${eff.amount} điểm ${eff.stat.toUpperCase()}.`);
          }
          break;
        }
        case 'set_stat': {
          const target = this.findBuffTarget(state, player, card.uniqueId, 'active_ally', null, null, eff.stat);
          if (target) {
            target.statOverrides[eff.stat] = eff.value;
            this.log(state, `Đặt điểm ${eff.stat.toUpperCase()} của “${this.getCardName(target)}” thành ${eff.value}.`);
          }
          break;
        }
        case 'reset_stat_original': {
          const target = state.zones[player][eff.zone];
          if (target) {
            target.turnBuffs[eff.stat] = 0;
            delete target.statOverrides[eff.stat];
            this.log(state, `Khôi phục điểm Đỡ gốc cho “${this.getCardName(target)}”.`);
          }
          break;
        }
        case 'opp_shuffle_draw': {
          while (state.hands[opp].length > 0) state.decks[opp].push(state.hands[opp].pop());
          state.decks[opp] = shuffle(state.decks[opp]);
          this.drawCards(state, opp, eff.count);
          this.log(state, `${state.playerNames[opp]} xáo tay vào bộ bài và rút lại ${eff.count} lá.`);
          break;
        }
        case 'opp_discard': {
          if (state.hands[opp].length > 0) {
            this.pushPrompt(state, {
              id: uid(),
              kind: 'selectCards',
              player: opp,
              cardName: card.name,
              cardArtwork: card.artwork,
              text: `Kỹ năng “${card.name}”: Bạn phải bỏ ${eff.count} lá trên tay.`,
              sourceLabel: 'Bài trên tay',
              candidates: [...state.hands[opp]],
              min: Math.min(eff.count, state.hands[opp].length),
              max: Math.min(eff.count, state.hands[opp].length),
              onResolve: { type: 'pick_cards_effect', op: 'discard_hand' },
            });
          }
          break;
        }
        case 'peek_top_add': {
          const top = state.decks[player].splice(-Math.min(eff.count, state.decks[player].length));
          if (top.length === 0) break;
          state.rally.undoStack = [];
          const eligible = top.filter((c) => {
            if (eff.names?.length > 0 && !eff.names.includes(c.name)) return false;
            if (eff.school && c.school !== eff.school) return false;
            return true;
          });
          this.pushPrompt(state, {
            id: uid(),
            kind: 'selectCards',
            mode: eligible.length > 0 ? 'peek' : 'inspect',
            player,
            cardName: this.getDisplayName(card),
            cardArtwork: card.artwork,
            text: '',
            sourceLabel: 'XEM BỘ BÀI',
            candidates: top,
            eligibleIds: eligible.map((c) => c.uniqueId),
            min: 0,
            max: eligible.length > 0 ? 1 : 0,
            onResolve: { type: 'pick_cards_effect', op: 'peek_top_add', pool: top },
          });
          break;
        }
        case 'reveal_top_inspect': {
          const top = state.decks[player].splice(-Math.min(eff.count || 1, state.decks[player].length));
          if (top.length === 0) break;
          state.rally.undoStack = [];
          this.pushPrompt(state, {
            id: uid(),
            kind: 'selectCards',
            mode: 'inspect',
            player,
            cardName: this.getDisplayName(card),
            cardArtwork: card.artwork,
            text: '',
            sourceLabel: 'LÁ VỪA LẬT',
            candidates: top,
            eligibleIds: [],
            min: 0,
            max: 0,
            onResolve: { type: 'pick_cards_effect', op: 'peek_top_add', pool: top },
          });
          break;
        }
        case 'recover_drop_multi': {
          const allDrop = [...state.drops[player]];
          const cands = allDrop.filter((c) => eff.names.includes(c.name));
          this.pushPrompt(state, {
            id: uid(),
            kind: 'selectCards',
            mode: cands.length > 0 ? 'pick' : 'inspect',
            player,
            cardName: this.getDisplayName(card),
            cardArtwork: card.artwork,
            text: '',
            sourceLabel: 'KHU BỎ BÀI',
            candidates: cands.length > 0 ? cands : allDrop,
            eligibleIds: cands.map((c) => c.uniqueId),
            min: 0,
            max: cands.length > 0 ? Math.min(eff.names.length, cands.length) : 0,
            onResolve: { type: 'pick_cards_effect', op: 'recover_drop' },
          });
          break;
        }
        case 'mill_and_play_date_tech': {
          const milled = [];
          for (let i = 0; i < eff.count && state.decks[player].length > 0; i++) {
            const c = state.decks[player].pop();
            milled.push(c);
            state.drops[player].push(c);
          }
          if (milled.length === eff.count && milled.every((c) => c.school === 'Date Tech')) {
            const vanilla = state.drops[player].find((c) => c.school === 'Date Tech' && c.type === 'character' && !c.skill && !c.skillVi);
            const slot = ['block-left', 'block-right'].find((z) => !state.zones[player][z]);
            if (vanilla && slot) {
              const idx = state.drops[player].findIndex((c) => c.uniqueId === vanilla.uniqueId);
              if (idx !== -1) state.drops[player].splice(idx, 1);
              this.placeCharacterOnCourt(state, player, vanilla, slot, true);
              this.log(state, `Date Tech: đưa “${vanilla.name}” từ Khu bỏ bài vào Chắn biên!`);
            }
          }
          break;
        }
        case 'discard_or_zero': {
          // If player declined or couldn't pay discard 2, zero out stats
          const self = this.findCardInZones(state, player, card.uniqueId);
          if (self && state.hands[player].length < eff.count) {
            self.statOverrides = { serve: 0, block: 0, receive: 0, toss: 0, attack: 0 };
            this.log(state, `“${self.name}” không bỏ đủ ${eff.count} lá nên toàn bộ chỉ số về 0.`);
          }
          break;
        }
        case 'play_guts_to_zone': {
          const z = eff.zone || 'attack';
          const cands = (state.guts[player][z] || []).filter(
            (g) =>
              g.type === 'character' &&
              (!eff.school || g.school === eff.school) &&
              (!eff.cardName || this.getCardName(g) === eff.cardName),
          );
          if (cands.length > 0) {
            this.pushPrompt(state, {
              id: uid(),
              kind: 'selectCards',
              player,
              cardName: this.getDisplayName(card),
              cardArtwork: card.artwork,
              text: `Chọn ${eff.optionalPick ? 'tối đa 1' : '1'} nhân vật từ Ý chí Khu ${z === 'set' ? 'Chuyền' : 'Đập'} bóng đưa lên sân:`,
              sourceLabel: z === 'set' ? 'Ý CHÍ KHU CHUYỀN' : 'Ý CHÍ KHU ĐẬP',
              candidates: cands,
              min: eff.optionalPick ? 0 : 1,
              max: 1,
              onResolve: {
                type: 'pick_cards_effect',
                op: 'play_guts_to_zone',
                targetZone: z,
                sourceCardName: this.getCardName(card),
                buffStat: eff.buffStat || null,
                buffAmount: eff.buffAmount || 0,
              },
            });
          }
          break;
        }
        case 'move_self_to_block': {
          const self = this.findCardInZones(state, player, card.uniqueId);
          const slot = ['block-left', 'block-right'].find((z) => !state.zones[player][z]);
          if (self && slot) {
            this.removeCardFromCourt(state, player, self.uniqueId);
            this.placeCharacterOnCourt(state, player, self, slot, true, false);
          }
          break;
        }
        case 'recover_drop': {
          const allDrop = [...state.drops[player]];
          const cands = allDrop.filter((c) => {
            if (eff.cardName && c.name !== eff.cardName) return false;
            if (eff.school && c.school !== eff.school) return false;
            if (eff.vanillaOnly && (c.skill || c.skillVi)) return false;
            return c.type === 'character' || Boolean(eff.cardName);
          });
          this.pushPrompt(state, {
            id: uid(),
            kind: 'selectCards',
            mode: cands.length > 0 ? 'pick' : 'inspect',
            player,
            cardName: this.getDisplayName(card),
            cardArtwork: card.artwork,
            text: '',
            sourceLabel: 'KHU BỎ BÀI',
            candidates: cands.length > 0 ? cands : allDrop,
            eligibleIds: cands.map((c) => c.uniqueId),
            min: 0,
            max: cands.length > 0 ? Math.min(eff.count, cands.length) : 0,
            onResolve: { type: 'pick_cards_effect', op: 'recover_drop' },
          });
          break;
        }
        case 'recover_event': {
          const cands = state.events[player].filter((c) => (!eff.school || c.school === eff.school) && (!eff.cardName || c.name === eff.cardName));
          if (cands.length > 0) {
            this.pushPrompt(state, {
              id: uid(),
              kind: 'selectCards',
              player,
              cardName: card.name,
              cardArtwork: card.artwork,
              text: `Chọn tối đa 1 lá từ Khu Sự kiện thêm lên tay:`,
              sourceLabel: 'Khu Sự kiện',
              candidates: cands,
              min: 0,
              max: 1,
              onResolve: { type: 'pick_cards_effect', op: 'recover_event' },
            });
          }
          break;
        }
        case 'recover_guts': {
          const avail = this.getAvailableGuts(state, player, 'court', zone)
            .map((x) => x.card)
            .filter((c) => !eff.school || c.school === eff.school);
          if (avail.length > 0) {
            this.pushPrompt(state, {
              id: uid(),
              kind: 'selectCards',
              player,
              cardName: card.name,
              cardArtwork: card.artwork,
              text: `Chọn tối đa ${eff.count} lá Ý chí trên sân thêm lên tay:`,
              sourceLabel: 'Ý chí trên sân',
              candidates: avail,
              min: 0,
              max: Math.min(eff.count, avail.length),
              onResolve: { type: 'pick_cards_effect', op: 'recover_guts' },
            });
          }
          break;
        }
        case 'play_from_drop': {
          const cands = state.drops[player].filter((c) => c.name === eff.cardName);
          if (cands.length > 0) {
            const chosen = cands[0];
            const idx = state.drops[player].findIndex((c) => c.uniqueId === chosen.uniqueId);
            if (idx !== -1) state.drops[player].splice(idx, 1);
            const targetZ = eff.targetZone === 'block'
              ? (['block-left', 'block-right'].find((z) => !state.zones[player][z]) || 'block-left')
              : 'attack';
            this.placeCharacterOnCourt(state, player, chosen, targetZ, false, false);
          }
          break;
        }
        case 'mill_opp_event': {
          for (let i = 0; i < eff.count && state.events[opp].length > 0; i++) {
            state.drops[opp].push(state.events[opp].pop());
          }
          break;
        }
        case 'mill_opp_guts': {
          for (let i = 0; i < eff.count && (state.guts[opp][eff.zone]?.length || 0) > 0; i++) {
            state.drops[opp].push(state.guts[opp][eff.zone].pop());
          }
          break;
        }
        case 'end_block_to_draw': {
          this.cleanupSideBlockers(state, player);
          this.log(state, `Kết thúc ngay Pha Chặn bóng và chuyển sang Pha Rút bài!`);
          this.enterDrawPhase(state, player);
          break;
        }
        case 'reduce_incoming_offense': {
          if (state.incoming) state.incoming.power = Math.max(0, state.incoming.power - eff.amount);
          break;
        }
        case 'apply_opp_debuffs': {
          for (const d of eff.debuffs) {
            state.pendingDebuffs[opp].push(d);
            this.log(state, `Áp hiệu ứng lên lượt sau của đối thủ: ${d.label}.`);
          }
          break;
        }
        case 'keyword': {
          const kw = eff.keyword;
          if (kw === 'stuffed') {
            state.rally.stuffedValue = Math.max(state.rally.stuffedValue || 0, eff.value);
            this.log(state, `Kích hoạt [Chặn đứng (${eff.value})]!`);
          } else if (kw === 'deflection') {
            state.rally.deflectionTotal += eff.value;
            this.log(state, `Kích hoạt [Chạm tay chặn (${eff.value})]!`);
          } else if (kw === 'feint') {
            state.rally.feintValue = eff.value;
            this.log(state, `Kích hoạt [Bỏ nhỏ (${eff.value})] - đối thủ không thể Chặn!`);
          } else if (kw === 'setter_dump') {
            state.rally.setterDumpValue = eff.value;
            this.log(state, `Kích hoạt [Chuyền hai bỏ nhỏ (${eff.value})]!`);
          } else if (kw === 'block_out') {
            state.rally.blockOutValue = eff.value;
            this.log(state, `Kích hoạt [Đập chạm tay ra ngoài (${eff.value})]!`);
          } else if (kw === 'a_pass') {
            state.rally.bonusOffense += eff.value;
            this.log(state, `Kích hoạt [Bước một chuẩn (+${eff.value} Công)]!`);
          }
          break;
        }
      }
    }
  }

  commitEffectCardPick(state, player, meta, pickedIds) {
    if (meta.op === 'discard_hand') {
      for (const id of pickedIds) {
        const idx = state.hands[player].findIndex((c) => c.uniqueId === id);
        if (idx !== -1) state.drops[player].push(state.hands[player].splice(idx, 1)[0]);
      }
    } else if (meta.op === 'peek_top_add') {
      for (const c of meta.pool || []) {
        if (pickedIds.includes(c.uniqueId)) {
          state.hands[player].push(c);
          this.log(state, `${state.playerNames[player]} thêm “${c.name}” lên tay.`);
        } else {
          state.decks[player].unshift(c);
        }
      }
    } else if (meta.op === 'recover_drop') {
      for (const id of pickedIds) {
        const idx = state.drops[player].findIndex((c) => c.uniqueId === id);
        if (idx !== -1) {
          const c = state.drops[player].splice(idx, 1)[0];
          state.hands[player].push(c);
          this.log(state, `Thu hồi “${c.name}” từ Khu bỏ bài lên tay.`);
        }
      }
    } else if (meta.op === 'recover_event') {
      for (const id of pickedIds) {
        const idx = state.events[player].findIndex((c) => c.uniqueId === id);
        if (idx !== -1) state.hands[player].push(state.events[player].splice(idx, 1)[0]);
      }
    } else if (meta.op === 'play_guts_to_zone') {
      const z = meta.targetZone || 'attack';
      const id = pickedIds[0];
      const idx = (state.guts[player][z] || []).findIndex((c) => c.uniqueId === id);
      if (idx !== -1) {
        const chosen = state.guts[player][z].splice(idx, 1)[0];
        chosen.turnBuffs = { serve: 0, block: 0, receive: 0, toss: 0, attack: 0 };
        chosen.statOverrides = {};
        chosen.effectiveName = chosen.name;
        chosen.enteredBySkill = meta.sourceCardName || null;
        this.placeCharacterOnCourt(state, player, chosen, z, false, false);
        if (meta.buffStat && meta.buffAmount) {
          chosen.turnBuffs[meta.buffStat] = (chosen.turnBuffs[meta.buffStat] || 0) + meta.buffAmount;
        }
      }
    } else if (meta.op === 'recover_guts') {
      for (const id of pickedIds) {
        for (const z of ['serve', 'receive', 'set', 'attack', 'block']) {
          const idx = (state.guts[player][z] || []).findIndex((c) => c.uniqueId === id);
          if (idx !== -1) {
            state.hands[player].push(state.guts[player][z].splice(idx, 1)[0]);
            break;
          }
        }
      }
    }
  }

  // =========================================================================
  // HELPERS
  // =========================================================================
  checkBranchEligible(state, player, branch) {
    const en = String(branch?.en || '');
    const phase = state.phase;
    const court = this.getCourtCharacters(state, player);
    const activeBlockers = this.getActiveBlockCharacters(state, player);

    // Phase-locking rule for branches tied to a phase-specific stat buff/set:
    // e.g. during Receive Phase, Block branches MUST be disabled even if a character sits in Block Area
    // from a prior rally; during Block Phase, Receive branches MUST be disabled!
    const statAllowedPhases = {
      block: ['block'],
      receive: ['receive'],
      serve: ['serve'],
      toss: ['set', 'attack'],
      attack: ['attack'],
    };
    const branchEffects = Array.isArray(branch?.effects) ? branch.effects : [];
    let branchPrimaryStat = null;
    for (const eff of branchEffects) {
      if ((eff.type === 'buff_stat' || eff.type === 'buff_stat_conditional' || eff.type === 'set_stat') && eff.stat) {
        const allowed = statAllowedPhases[eff.stat];
        if (allowed && !allowed.includes(phase)) return false;
        branchPrimaryStat = eff.stat;
      }
    }

    // Choose the active pool matching the branch's stat/phase so stale characters from other rallies don't falsely light up a branch
    const activePool = branchPrimaryStat === 'block'
      ? activeBlockers.map((b) => b.card)
      : branchPrimaryStat === 'receive'
        ? (state.zones[player].receive ? [state.zones[player].receive] : [])
        : branchPrimaryStat === 'serve'
          ? (state.zones[player].serve ? [state.zones[player].serve] : [])
          : branchPrimaryStat === 'attack'
            ? (state.zones[player].attack ? [state.zones[player].attack] : [])
            : court;

    // "One of your characters named “Tetsuro Kuroo” in your Block Area..."
    const namedBlock = en.match(/named [“"]([^”"]+)[”"] in your Block Area/i);
    if (namedBlock) {
      if (phase !== 'block') return false;
      return activeBlockers.some((b) => this.getCardName(b.card) === namedBlock[1]);
    }
    // "If one of your Nekoma characters has 5 or more Receive Point..."
    const geStat = en.match(/one of your ([A-Za-z ]+?) characters has (\d+) or more (Serve|Block|Receive|Set|Attack) Point/i);
    if (geStat) {
      const sch = geStat[1].trim();
      const val = Number(geStat[2]);
      const statKey = geStat[3].toLowerCase() === 'set' ? 'toss' : geStat[3].toLowerCase();
      return activePool.some((c) => c.school === sch && this.getCardStat(state, player, c, statKey) >= val);
    }
    // "One of your Date Tech characters with Block Point of 3..."
    const eqStat = en.match(/one of your ([A-Za-z ]+?) characters with (Serve|Block|Receive|Set|Attack) Point of (\d+)/i);
    if (eqStat) {
      const sch = eqStat[1].trim();
      const statKey = eqStat[2].toLowerCase() === 'set' ? 'toss' : eqStat[2].toLowerCase();
      const val = Number(eqStat[3]);
      return activePool.some((c) => c.school === sch && this.getCardStat(state, player, c, statKey) === val);
    }
    // "One of your <School> characters gets..."
    const schoolOnly = en.match(/one of your ([A-Za-z ]+?) characters gets/i);
    if (schoolOnly && !/^characters$/i.test(schoolOnly[1].trim())) {
      const sch = schoolOnly[1].trim();
      return activePool.some((c) => c.school === sch);
    }
    // Generic "One of your characters gets..."
    if (/one of your characters gets/i.test(en)) {
      return activePool.length > 0;
    }
    return true;
  }

  findCardInZones(state, player, uniqueId) {
    for (const z of Object.keys(state.zones[player])) {
      if (state.zones[player][z]?.uniqueId === uniqueId) return state.zones[player][z];
    }
    return null;
  }

  findCardAnywhere(state, player, uniqueId) {
    const inCourt = this.findCardInZones(state, player, uniqueId);
    if (inCourt) return inCourt;
    for (const z of ['serve', 'receive', 'set', 'attack', 'block']) {
      const inGuts = (state.guts[player][z] || []).find((c) => c.uniqueId === uniqueId);
      if (inGuts) return inGuts;
    }
    return (
      state.events[player].find((c) => c.uniqueId === uniqueId) ||
      state.drops[player].find((c) => c.uniqueId === uniqueId) ||
      state.hands[player].find((c) => c.uniqueId === uniqueId) ||
      null
    );
  }

  findBuffTarget(state, player, selfUniqueId, targetMode, school = null, cardName = null, stat = null, exactStatValue = null) {
    if (targetMode === 'self') {
      const self = this.findCardInZones(state, player, selfUniqueId);
      if (self) return self;
    }
    const matches = (c) => (
      c &&
      (!school || c.school === school) &&
      (!cardName || this.getCardName(c) === cardName) &&
      (exactStatValue === null || !stat || this.getCardStat(state, player, c, stat) === exactStatValue)
    );
    if (stat === 'block') {
      const activeBlk = this.getActiveBlockCharacters(state, player).map((b) => b.card);
      const hitActive = activeBlk.find(matches);
      if (hitActive) return hitActive;
      const allBlk = this.getBlockCharacters(state, player).map((b) => b.card);
      const hitAny = allBlk.find(matches);
      if (hitAny) return hitAny;
    }
    const statToZone = { serve: 'serve', receive: 'receive', toss: 'set', attack: 'attack', block: 'block-center' };
    if (stat && statToZone[stat]) {
      const preferred = state.zones[player][statToZone[stat]];
      if (matches(preferred)) return preferred;
    }
    const court = this.getCourtCharacters(state, player);
    return court.find(matches) || court.find((c) => (!school || c.school === school) && (!cardName || this.getCardName(c) === cardName)) || court[0] || null;
  }

  removeCardFromCourt(state, player, uniqueId) {
    for (const z of Object.keys(state.zones[player])) {
      if (state.zones[player][z]?.uniqueId === uniqueId) {
        state.zones[player][z] = null;
        return;
      }
    }
    for (const z of ['serve', 'receive', 'set', 'attack', 'block']) {
      const idx = (state.guts[player][z] || []).findIndex((c) => c.uniqueId === uniqueId);
      if (idx !== -1) {
        state.guts[player][z].splice(idx, 1);
        return;
      }
    }
  }

  drawCards(state, player, count) {
    for (let i = 0; i < count; i++) {
      if (state.decks[player].length === 0) break;
      state.hands[player].push(state.decks[player].pop());
    }
  }

  log(state, text) {
    state.logs.push(text);
    if (state.logs.length > 80) state.logs.shift();
  }
}
