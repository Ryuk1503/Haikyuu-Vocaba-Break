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
  start: 'CHỌN ĐỠ / CHẶN',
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
        usedTurnOnceHandTraps: [],
        turnAuras: [],
        drawOnDropEventIds: [],
        offenseProtected: false,
      },
      activeDebuffs: { 1: [], 2: [] }, // active on player 1 or 2 during their current turn
      pendingDebuffs: { 1: [], 2: [] }, // queued to apply on player's next turn
      matchStats: {
        1: { eventsPlayed: 0, charSkills: 0, gutsPaidCount: 0, atk6Plus: 0, atk8Plus: 0, blocksWon: 0, totalTriggers: 0 },
        2: { eventsPlayed: 0, charSkills: 0, gutsPaidCount: 0, atk6Plus: 0, atk8Plus: 0, blocksWon: 0, totalTriggers: 0 },
      },
      pendingPrompt: null,
      promptQueue: [],
      lastCoinToss: null,
      lastSkillBanner: null,
      logs: enableCoinToss ? [] : [`${names[firstServer]} giao bóng trước.`],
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
    state.phase = 'mulligan';
    state.turnPlayer = firstPlayer;
    this.pushPrompt(state, {
      id: uid(),
      kind: 'selectCards',
      mode: 'mulligan',
      simultaneous: true,
      player: 0,
      pendingPlayers: [1, 2],
      donePlayers: [],
      candidatesByPlayer: {
        1: [...state.hands[1]],
        2: [...state.hands[2]],
      },
      cardName: 'ĐỔI BÀI KHỞI ĐẦU',
      sourceLabel: 'MULLIGAN',
      text: 'Chọn các lá muốn đổi để trả về bộ bài, xáo và rút lại đúng số lá (hoặc giữ nguyên 6 lá).',
      min: 0,
      max: Math.max(state.hands[1].length, state.hands[2].length),
      onResolve: { type: 'mulligan_simultaneous' },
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

  statLabelVi(stat) {
    return ({ serve: 'Giao', block: 'Chặn', receive: 'Đỡ', toss: 'Chuyền', set: 'Chuyền', attack: 'Đập' }[stat] || String(stat || '').toUpperCase());
  }

  zoneLabelVi(zone) {
    return ({ serve: 'Khu Giao bóng', block: 'Khu Chặn bóng', receive: 'Khu Đỡ bóng', set: 'Khu Chuyền bóng', attack: 'Khu Đập bóng', event: 'Khu Sự kiện', drop: 'Khu bỏ bài' }[zone] || `Khu ${zone}`);
  }

  matchesSchool(card, school) {
    if (!card || !school) return true;
    const targets = Array.isArray(school) ? school : [school];
    const cardSchools = Array.isArray(card.schools) && card.schools.length > 0
      ? card.schools
      : (card.school ? [card.school] : []);
    return targets.some((t) => cardSchools.includes(t));
  }

  matchesPos(card, pos) {
    if (!card || !pos) return true;
    const targets = Array.isArray(pos) ? pos : [pos];
    const cardPos = Array.isArray(card.positions) && card.positions.length > 0
      ? card.positions
      : (card.position ? String(card.position).split(',').map((s) => s.trim()) : []);
    return targets.some((t) => cardPos.includes(t));
  }

  matchesGrade(card, grade) {
    if (!card || !grade) return true;
    const targets = Array.isArray(grade) ? grade : [grade];
    const g = String(card.grade || '');
    return targets.some((t) => g.includes(t));
  }

  getCardStat(state, player, card, stat, zone = null) {
    if (!card) return 0;
    if (zone === 'block-center' && this.hasDebuff(state, player, 'nullify_center_blocker') && stat === 'block') {
      return 0;
    }
    const base = card.statOverrides?.[stat] !== undefined ? card.statOverrides[stat] : (Number(card[stat]) || 0);
    const rawBuff = Number(card.turnBuffs?.[stat]) || 0;
    const isProtected = card.protectedStats === 'all' || card.protectedStats === stat;
    const buff = isProtected && rawBuff < 0 ? 0 : rawBuff;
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
    for (const d of state.activeDebuffs[player] || []) {
      if (d.type === 'block_out') sum -= (Number(d.amount) || 0);
    }
    return Math.max(0, sum);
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
  isPureBallBoy(card) {
    if (!card || card.type !== 'character') return false;
    const pos = String(card.position || '').trim();
    return pos === 'Ball Boy'
      && (Number(card.serve) || 0) === 0
      && (Number(card.block) || 0) === 0
      && (Number(card.receive) || 0) === 0
      && (Number(card.toss) || 0) === 0
      && (Number(card.attack) || 0) === 0;
  }

  isPureLibero(card) {
    if (!card || card.type !== 'character') return false;
    const rawPos = Array.isArray(card.positions) && card.positions.length > 0
      ? card.positions
      : String(card.position || '').split(/[\s,/]+/).filter(Boolean);
    return rawPos.length > 0 && rawPos.every((p) => p.toLowerCase() === 'li');
  }

  hasDashStat(card, zone) {
    if (!card || card.type !== 'character') return false;
    if (this.isPureBallBoy(card)) return true;
    const baseZone = String(zone || '').startsWith('block') ? 'block' : zone;
    if (Array.isArray(card.dashStats) && card.dashStats.includes(baseZone)) return true;
    if (this.isPureLibero(card) && (baseZone === 'serve' || baseZone === 'block')) return true;
    return false;
  }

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

      // 2) Hand-trap character abilities ([Draw/Receive/Attack/Block Phase][Hand])
      if (skillDef?.trigger?.kind === 'hand_trap' && skillDef.trigger.phases.includes(phase)) {
        const handTrapSilenced = (state.activeDebuffs[player] || []).some(
          (d) => d.type === 'silence_hand_traps' && (!d.phase || d.phase === phase),
        );
        const allowTiming = skillDef.trigger.allowBeforePlay || phase === 'draw' || state.rally.playedInCurrentPhase;
        const usedOnce = skillDef.trigger.oncePerTurn && (state.rally.usedTurnOnceHandTraps || []).includes(this.getCardName(card));
        const canAfford = !skillDef.trigger.keepInHandForCost || this.canPayCosts(state, player, skillDef.costs || [], phase);
        if (!handTrapSilenced && allowTiming && !usedOnce && canAfford && this.checkConditions(state, player, skillDef.conditions || [], { card })) {
          actions.push({ kind: 'hand_trap', cardUniqueId: card.uniqueId, card });
        }
      }

      // 3) Play Character to active zone (characters with "-" on a stat cannot enter that area)
      if (this.isPureBallBoy(card)) continue;
      if (phase === 'serve' && !state.rally.playedInCurrentPhase) {
        if (!this.hasDashStat(card, 'serve')) {
          actions.push({ kind: 'play_char', zone: 'serve', cardUniqueId: card.uniqueId, card });
        }
      } else if ((phase === 'draw' || phase === 'receive') && !state.rally.playedInCurrentPhase) {
        if (debuffs.some((d) => (d.type === 'ban_orig_receive_ge' && (Number(card.receive) || 0) >= d.value) || (d.type === 'ban_receive_orig_ge' && (Number(card.receive) || 0) >= d.minOrigReceive))) continue;
        if ((state.rally.bannedOwnPlays || []).some((b) => b.zone === 'receive' && b.name === this.getCardName(card))) continue;
        actions.push({ kind: 'play_char', zone: 'receive', cardUniqueId: card.uniqueId, card });
      } else if (phase === 'set' && !state.rally.playedInCurrentPhase) {
        // Same-Touch rule: cannot use same character name as Receive
        if (state.rally.lastTouchedName && this.getCardName(card) === state.rally.lastTouchedName && skillDef?.kind !== 'duo_name') continue;
        if (debuffs.some((d) => d.type === 'ban_pos_zone' && d.zone === 'set' && this.matchesPos(card, d.pos))) continue;
        actions.push({ kind: 'play_char', zone: 'set', cardUniqueId: card.uniqueId, card });
      } else if (phase === 'attack' && !state.rally.playedInCurrentPhase) {
        // Same-Touch rule: cannot use same character name as Set
        if (state.rally.lastTouchedName && this.getCardName(card) === state.rally.lastTouchedName && skillDef?.kind !== 'duo_name') continue;
        if (debuffs.some((d) => d.type === 'ban_pos_zone' && d.zone === 'attack' && this.matchesPos(card, d.pos))) continue;
        actions.push({ kind: 'play_char', zone: 'attack', cardUniqueId: card.uniqueId, card });
      } else if (phase === 'block') {
        if (this.hasDashStat(card, 'block')) continue;
        const activeBlockers = this.getActiveBlockCharacters(state, player);
        if (activeBlockers.length >= this.getMaxBlockers(state, player)) continue;
        if (debuffs.some((d) => d.type === 'ban_pos_zone' && d.zone === 'block' && this.matchesPos(card, d.pos))) continue;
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
    // Keep draw phase open if player has any [Draw] Event or [Draw Phase][Hand] ability
    const hasDrawActions = this.getLegalHandActions(state, player).some((a) => a.kind === 'play_event' || a.kind === 'hand_trap');
    if (!hasDrawActions) {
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
        const freeEffects = def.effects.filter((e) => !e.requiresSubCost);
        const paidEffects = def.effects.filter((e) => e.requiresSubCost);
        if (paidEffects.length > 0 && def.costs.length > 0) {
          // Always execute free base effects FIRST (e.g., Draw 1 card, +1 Receive Point) before prompting optional sub-cost!
          if (freeEffects.length > 0) this.executeEffects(state, player, card, 'event', freeEffects, false);
          const subCondsOk = !Array.isArray(def.subCostConds) || def.subCostConds.length === 0
            || this.checkConditions(state, player, def.subCostConds, { zone: 'event', card });
          if (subCondsOk && this.canPayCosts(state, player, def.costs, 'event')) {
            const subDef = { ...def, effects: paidEffects, optional: true };
            this.queueSkillExecution(state, player, card, 'event', subDef, { bannerAlreadyEmitted: true, customDef: subDef });
          }
        } else if (def.costs.length > 0) {
          if (this.canPayCosts(state, player, def.costs, 'event')) {
            if (def.costs.every((c) => c.type === 'shout')) {
              this.payCostsAndRun(state, player, card, 'event', def, 0, [], true);
            } else {
              const optDef = { ...def, optional: true };
              this.queueSkillExecution(state, player, card, 'event', optDef, { bannerAlreadyEmitted: true, customDef: optDef });
            }
          } else {
            const fallbackFree = freeEffects.filter((e) => e.type === 'draw' || e.type === 'buff_stat');
            if (fallbackFree.length > 0) this.executeEffects(state, player, card, 'event', fallbackFree, false);
          }
        } else if (freeEffects.length > 0) {
          this.executeEffects(state, player, card, 'event', freeEffects, false);
        }
      }
      // Check watch_event skills on characters currently on court
      for (const [z, courtCard] of Object.entries(state.zones[player])) {
        if (!courtCard) continue;
        const wDef = this.skillMap.get(courtCard.cardId);
        if (wDef?.trigger?.kind !== 'watch_event') continue;
        const normZ = z.startsWith('block-') ? 'block' : z;
        if (wDef.trigger.selfArea !== normZ) continue;
        if (wDef.trigger.phase && state.phase !== wDef.trigger.phase) continue;
        if (wDef.trigger.eventSchool && !this.matchesSchool(card, wDef.trigger.eventSchool)) continue;
        if (wDef.trigger.eventName && card.name.toUpperCase() !== wDef.trigger.eventName.toUpperCase()) continue;
        const watcherSilenced = (state.activeDebuffs[player] || []).some((d) => d.type === 'silence_zones' && d.zones.includes(normZ));
        if (!watcherSilenced && this.checkConditions(state, player, wDef.conditions || [], { zone: z, card: courtCard })) {
          this.queueSkillExecution(state, player, courtCard, z, wDef);
        }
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

    // Apply active turn auras (e.g. Hyakuzawa +2 Attack, Komori +1 Back Attack, Chigaya +2 Receive, Kurokawa +2 Receive & protect)
    const baseZone = targetZone.startsWith('block-') ? 'block' : targetZone;
    for (const aura of state.rally.turnAuras || []) {
      if (aura.zone && aura.zone !== baseZone) continue;
      if (aura.byBackAttackOnly && !card.enteredByBackAttack) continue;
      if (aura.cardName && this.getCardName(card) !== aura.cardName) continue;
      if (aura.school && !this.matchesSchool(card, aura.school)) continue;
      if (aura.grades && !this.matchesGrade(card, aura.grades)) continue;
      if (aura.stat && aura.amount) {
        card.turnBuffs[aura.stat] = (card.turnBuffs[aura.stat] || 0) + aura.amount;
      }
      if (aura.chooseParam && aura.amount) {
        const statOpts = [
          { id: 'serve', label: 'Giao bóng' },
          { id: 'block', label: 'Chặn bóng' },
          { id: 'receive', label: 'Đỡ bóng' },
          { id: 'toss', label: 'Chuyền bóng' },
          { id: 'attack', label: 'Đập bóng' },
        ];
        this.pushPrompt(state, {
          id: uid(),
          kind: 'choice',
          player,
          cardName: this.getDisplayName(card),
          cardArtwork: card.artwork,
          text: `Hiệu ứng lượt: chọn 1 chỉ số của “${this.getCardName(card)}” để +${aura.amount}:`,
          options: statOpts,
          onResolve: { type: 'choose_param', cardUniqueId: card.uniqueId, target: 'self', amount: aura.amount },
        });
      }
      if (aura.protectStats) {
        card.protectedStats = 'all';
      }
    }

    // Apply active enter debuffs (e.g. -2 Set, -2 Receive, -3 Center Blocker, Shimada Set=1)
    for (const d of state.activeDebuffs[player] || []) {
      if (d.type === 'zone_enter_debuff' && (d.zone === baseZone || d.zone === 'any')) {
        if (d.centerOnly && targetZone !== 'block-center') continue;
        if (d.fromHandOnly && !fromHand) continue;
        if (d.pos && !this.matchesPos(card, d.pos)) continue;
        if (d.minOrigStat && (Number(card[d.stat]) || 0) < d.minOrigStat) continue;
        if (card.protectedStats === 'all' || card.protectedStats === d.stat) continue;
        card.turnBuffs[d.stat] = (card.turnBuffs[d.stat] || 0) - d.amount;
        this.log(state, `Hiệu ứng đối thủ: “${this.getCardName(card)}” -${d.amount} điểm ${this.statLabelVi(d.stat)}.`);
      } else if (d.type === 'zone_enter_set_stat' && d.zone === baseZone) {
        if (d.fromHandOnly && !fromHand) continue;
        if (d.pos && !this.matchesPos(card, d.pos)) continue;
        if (card.protectedStats === 'all' || card.protectedStats === d.stat) continue;
        card.turnBuffs[d.stat] = 0;
        card.statOverrides[d.stat] = d.value;
        this.log(state, `Hiệu ứng đối thủ: đặt điểm ${this.statLabelVi(d.stat)} của “${card.name}” thành ${d.value}.`);
      } else if (d.type === 'draw_on_opp_block_orig_ge' && baseZone === 'block') {
        if ((Number(card.block) || 0) >= (d.minOrigBlock || 3)) {
          const oppPlayer = player === 1 ? 2 : 1;
          this.drawCards(state, oppPlayer, 1);
          this.log(state, `Hiệu ứng đối thủ: ${state.playerNames[oppPlayer]} rút 1 lá khi Chặn gốc ${d.minOrigBlock}+ ra sân!`);
        }
      }
    }

    const zoneShortVi = {
      serve: 'Khu Giao bóng',
      receive: 'Khu Đỡ bóng',
      set: 'Khu Chuyền bóng',
      attack: 'Khu Đập bóng',
      'block-center': 'Chắn giữa',
      'block-left': 'Chắn biên',
      'block-right': 'Chắn biên',
    };
    this.log(state, `${state.playerNames[player]}: “${this.getCardName(card)}” -> ${zoneShortVi[targetZone] || targetZone}.`);

    if (skipTriggers) return;

    // Check silence debuff
    const silenced = (state.activeDebuffs[player] || []).some(
      (d) => (d.type === 'silence_zones' && d.zones.includes(baseZone)) || (d.type === 'silence_center_blocker' && targetZone === 'block-center'),
    );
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
          (!trig.coverSchool || this.matchesSchool(card, trig.coverSchool)) &&
          (!trig.coverExcludeName || this.getCardName(card) !== trig.coverExcludeName) &&
          (!trig.coverName || this.getCardName(card) === trig.coverName);
        if (matchesCover) {
          this.queueSkillExecution(state, player, coveredCard, targetZone, covDef);
        }
      }
    }

    // Check watch_enter triggers on OTHER court characters
    for (const [z, watcher] of Object.entries(state.zones[player])) {
      if (!watcher || watcher.uniqueId === card.uniqueId) continue;
      const wDef = this.skillMap.get(watcher.cardId);
      if (wDef?.trigger?.kind !== 'watch_enter') continue;
      const wTrig = wDef.trigger;
      const normZ = z.startsWith('block-') ? 'block' : z;
      const watchAreas = Array.isArray(wTrig.watchAreas) ? wTrig.watchAreas : [wTrig.watchArea];
      if (wTrig.selfArea !== normZ || !watchAreas.includes(baseZone)) continue;
      if (wTrig.fromHandOnly && !fromHand) continue;
      if (wTrig.minOrigAttack !== undefined && (Number(card.attack) || 0) !== wTrig.minOrigAttack) continue;
      if (wTrig.watchName && this.getCardName(card) !== wTrig.watchName) continue;
      if (wTrig.watchSchool && !this.matchesSchool(card, wTrig.watchSchool)) continue;
      if (wTrig.excludePos && this.matchesPos(card, wTrig.excludePos)) continue;

      // Guard for move_self_to_block (Lev Haiba, Rintaro Suna)
      if (wDef.effects.some((e) => e.type === 'move_self_to_block')) {
        const blkChars = this.getBlockCharacters(state, player);
        const activeCount = this.getActiveBlockCharacters(state, player).length;
        const hasOpenSide = ['block-left', 'block-right'].some((s) => !state.zones[player][s]);
        const dupName = blkChars.some((b) => this.getCardName(b.card) === this.getCardName(watcher));
        if (!hasOpenSide || dupName || activeCount >= this.getMaxBlockers(state, player)) continue;
      }

      // Guard for play_guts_to_zone
      const gutsPlayEff = wDef.effects.find((e) => e.type === 'play_guts_to_zone');
      if (gutsPlayEff) {
        const eligGuts = (state.guts[player][gutsPlayEff.zone] || []).filter(
          (g) => g.type === 'character' && (!gutsPlayEff.school || this.matchesSchool(g, gutsPlayEff.school)),
        );
        if (eligGuts.length === 0) continue;
      }

      const watcherSilenced = (state.activeDebuffs[player] || []).some((d) => d.type === 'silence_zones' && d.zones.includes(normZ));
      if (!watcherSilenced && this.checkConditions(state, player, wDef.conditions || [], { zone: z, card: watcher })) {
        this.queueSkillExecution(state, player, watcher, z, wDef);
      }
    }
  }

  handleHandTrap(state, player, cardUniqueId) {
    const idx = state.hands[player].findIndex((c) => c.uniqueId === cardUniqueId);
    if (idx === -1) return;
    const card = state.hands[player][idx];
    const def = this.skillMap.get(card.cardId);
    if (def?.trigger?.oncePerTurn) {
      if (!Array.isArray(state.rally.usedTurnOnceHandTraps)) state.rally.usedTurnOnceHandTraps = [];
      state.rally.usedTurnOnceHandTraps.push(this.getCardName(card));
    }
    if (def?.trigger?.keepInHandForCost) {
      this.log(state, `${state.playerNames[player]} kích hoạt kỹ năng trên tay của “${this.getDisplayName(card)}”!`);
      this.emitSkillBanner(state, player, card);
      this.payCostsAndRun(state, player, card, state.phase, def, 0, [], true);
      return;
    }
    state.hands[player].splice(idx, 1);
    if (def?.trigger?.dest === 'event') {
      state.events[player].push(card);
      this.log(state, `${state.playerNames[player]} đặt “${this.getDisplayName(card)}” từ trên tay vào Khu Sự kiện!`);
    } else {
      state.drops[player].push(card);
      this.log(state, `${state.playerNames[player]} bỏ “${this.getDisplayName(card)}” từ trên tay để kích hoạt kỹ năng!`);
    }
    if (def) {
      this.emitSkillBanner(state, player, card);
      this.executeEffects(state, player, card, state.phase, def.effects, false);
    }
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
      this.log(state, `${state.playerNames[player]} Đỡ bóng (${rec}/${needed}đ).`);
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
        this.log(state, `${state.playerNames[player]} [Chuyền hai bỏ nhỏ (${dumpPow})]!`);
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
        noReduce: Boolean(state.rally.offenseProtected),
      };
      if (state.matchStats?.[player]) {
        if (power >= 6) state.matchStats[player].atk6Plus += 1;
        if (power >= 8) state.matchStats[player].atk8Plus += 1;
      }
      this.log(state, `${state.playerNames[player]} Đập bóng (${power}đ).`);
      this.endTurnToOpponent(state, opp, state.rally.feintValue !== null ? 'draw' : 'start');
      return;
    }

    if (state.phase === 'block') {
      const blk = this.getCurrentBlockPower(state, player);
      const needed = state.incoming?.power || 0;
      const minBlockDef = (state.activeDebuffs[player] || []).find((d) => d.type === 'min_block_defense')?.value || 0;

      // Deflection transitions to Draw/Receive with reduced offense (unless offense is protected by noReduce)!
      if (state.rally.deflectionTotal > 0 && blk < needed) {
        const reduced = state.incoming.noReduce ? needed : Math.max(0, needed - state.rally.deflectionTotal);
        state.incoming = { ...state.incoming, power: reduced };
        this.cleanupSideBlockers(state, player);
        this.log(state, state.incoming.noReduce
          ? `${state.playerNames[player]} Chạm tay chặn (điểm Tấn công được bảo vệ, giữ nguyên ${reduced}đ).`
          : `${state.playerNames[player]} Chạm tay chặn (còn ${reduced}đ).`);
        this.enterDrawPhase(state, player);
        return;
      }

      if (blk < needed || blk < minBlockDef) return;

      this.cleanupSideBlockers(state, player);
      const returnPow = state.rally.stuffedValue !== null ? state.rally.stuffedValue : 0;
      state.incoming = { type: 'block', power: returnPow, fromPlayer: player };
      if (state.matchStats?.[player]) state.matchStats[player].blocksWon += 1;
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
      usedTurnOnceHandTraps: [],
      turnAuras: [],
      drawOnDropEventIds: [],
      offenseProtected: false,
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

    // Trigger opponent-lost-set recovery debuffs (e.g. HV-P04-082 THIS IS THE STARTING LINE!!)
    const lostRecoverDebuffs = (state.activeDebuffs[loser] || []).filter((d) => d.type === 'on_opp_lost_recover');
    for (const d of lostRecoverDebuffs) {
      if (d.gutsName) {
        const gIdx = state.drops[winner].findIndex((c) => this.getCardName(c) === d.gutsName);
        if (gIdx !== -1) {
          const gCard = state.drops[winner].splice(gIdx, 1)[0];
          const gz = d.gutsZone || 'set';
          if (state.guts[winner][gz]) state.guts[winner][gz].push(gCard);
          this.log(state, `${state.playerNames[winner]} đặt “${this.getDisplayName(gCard)}” từ Khu bỏ bài làm Ý chí.`);
        }
      }
      if (d.handName) {
        const hIdx = state.drops[winner].findIndex((c) => this.getCardName(c) === d.handName);
        if (hIdx !== -1) {
          const hCard = state.drops[winner].splice(hIdx, 1)[0];
          state.hands[winner].push(hCard);
          this.log(state, `${state.playerNames[winner]} thêm “${this.getDisplayName(hCard)}” từ Khu bỏ bài lên tay.`);
        }
      }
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
          c.protectedStats = null;
          c.enteredByBackAttack = false;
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
      usedTurnOnceHandTraps: [],
      turnAuras: [],
      drawOnDropEventIds: [],
      offenseProtected: false,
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
        case 'entered_by_any_skill':
          if (!ctx.card?.enteredBySkill && ctx.fromHand !== false) return false;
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
        case 'hand_eq':
          if ((state.hands[player].length + (ctx.handDelta || 0)) !== c.count) return false;
          break;
        case 'opp_hand_le':
          if (state.hands[opp].length > c.count) return false;
          break;
        case 'opp_hand_ge':
          if (state.hands[opp].length < c.count) return false;
          break;
        case 'all_school': {
          const chars = getSimCourtChars();
          if (chars.length === 0 || chars.some((ch) => !this.matchesSchool(ch, c.school))) return false;
          break;
        }
        case 'all_school_or': {
          const chars = getSimCourtChars();
          if (chars.length === 0) return false;
          const ok = (c.schools || []).some((sch) => chars.every((ch) => this.matchesSchool(ch, sch)));
          if (!ok) return false;
          break;
        }
        case 'diff_schools_ge': {
          const chars = getSimCourtChars();
          const schools = new Set(chars.map((ch) => ch.school));
          const allOk = c.orSchool && chars.length > 0 && chars.every((ch) => this.matchesSchool(ch, c.orSchool));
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
          if (c.school && !this.matchesSchool(zc, c.school)) return false;
          break;
        }
        case 'opp_zone_orig_stat': {
          const zc = state.zones[opp][c.zone];
          if (!zc || (Number(zc[c.stat]) || 0) !== c.value) return false;
          break;
        }
        case 'opp_zone_orig_stat_le': {
          const zc = state.zones[opp][c.zone];
          if (!zc || (Number(zc[c.stat]) || 0) > c.value) return false;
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
          if (!zc || !this.matchesSchool(zc, c.school) || !this.matchesPos(zc, c.pos)) return false;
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
          if (!blk.some((x) => this.matchesSchool(x.card, c.school))) return false;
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
        case 'opp_serve_le':
          if (state.incoming?.type !== 'serve' || (state.incoming?.power ?? 99) > c.value) return false;
          break;
        case 'opp_serve_ge':
          if (state.incoming?.type !== 'serve' || (state.incoming?.power ?? 0) < c.value) return false;
          break;
        case 'drop_unique_school_ge': {
          const names = new Set(state.drops[player].filter((x) => x.type === 'character' && this.matchesSchool(x, c.school)).map((x) => x.name));
          if (names.size < c.count) return false;
          break;
        }
        case 'block_school_ge': {
          const cnt = getSimBlockChars().filter((x) => this.matchesSchool(x.card, c.school)).length;
          if (cnt < c.count) return false;
          break;
        }
        case 'own_event_ge':
          if (state.events[player].length < c.count) return false;
          break;
        case 'own_event_le':
          if (state.events[player].length > c.count) return false;
          break;
        case 'own_event_only_phase_ge': {
          const cnt = state.events[player].filter((ev) => {
            const d = this.skillMap.get(ev.cardId);
            const phs = d?.trigger?.phases || [];
            return phs.length === 1 && phs[0] === c.phase;
          }).length;
          if (cnt < c.count) return false;
          break;
        }
        case 'own_event_school_ge': {
          const cnt = state.events[player].filter((ev) => this.matchesSchool(ev, c.school)).length;
          if (cnt < c.count) return false;
          break;
        }
        case 'own_event_phase_ge': {
          const cnt = state.events[player].filter((ev) => {
            if (c.school && !this.matchesSchool(ev, c.school)) return false;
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
          if (!ctx.coveredCard || !this.matchesSchool(ctx.coveredCard, c.school)) return false;
          break;
        case 'paid_all_match': {
          const paid = ctx.paidCards || [];
          if (paid.length === 0) return false;
          const ok = paid.every((pc) => (!c.school || this.matchesSchool(pc, c.school)) && (!c.pos || this.matchesPos(pc, c.pos)));
          if (!ok) return false;
          break;
        }
        case 'paid_all_name': {
          const paid = ctx.paidCards || [];
          if (paid.length === 0) return false;
          if (!paid.every((pc) => this.getCardName(pc) === c.name)) return false;
          break;
        }
        case 'paid_count_ge': {
          if ((ctx.paidCards || []).length < c.count) return false;
          break;
        }
        case 'named_entered_by_skill': {
          const chars = getSimCourtChars();
          const hit = chars.find((ch) => this.getCardName(ch) === c.name && Boolean(ch.enteredBySkill));
          if (!hit) return false;
          break;
        }
        case 'entered_by_char_name':
          if (!ctx.card || ctx.card.enteredBySkill !== c.name) return false;
          break;
        case 'entered_on_school_pos':
          if (!ctx.coveredCard || !this.matchesSchool(ctx.coveredCard, c.school) || !this.matchesPos(ctx.coveredCard, c.pos)) return false;
          break;
        case 'opp_has_grade': {
          const oppChars = this.getCourtCharacters(state, opp);
          if (!oppChars.some((ch) => this.matchesGrade(ch, c.grade))) return false;
          break;
        }
        case 'paid_all_school_diff_names': {
          const paid = ctx.paidCards || [];
          if (paid.length === 0) return false;
          const seen = new Set();
          for (const pc of paid) {
            if (c.school && !this.matchesSchool(pc, c.school)) return false;
            if (c.excludeName && this.getCardName(pc) === c.excludeName) return false;
            const nm = this.getCardName(pc);
            if (seen.has(nm)) return false;
            seen.add(nm);
          }
          break;
        }
        case 'paid_all_vanilla_name': {
          const paid = ctx.paidCards || [];
          if (paid.length === 0) return false;
          const ok = paid.every((pc) => this.getCardName(pc) === c.name && !(pc.skill || pc.skillVi));
          if (!ok) return false;
          break;
        }
        case 'drop_unique_char_names_ge': {
          const names = new Set();
          for (const dc of state.drops[player]) {
            if (dc.type === 'character' && (!c.school || this.matchesSchool(dc, c.school))) {
              names.add(dc.name);
            }
          }
          if (names.size < c.count) return false;
          break;
        }
        case 'self_stat_ge': {
          if (!ctx.card) return false;
          const val = this.getCardStat(state, player, ctx.card, c.stat, ctx.zone);
          if (val < c.value) return false;
          break;
        }
        case 'zone_stat_ge': {
          const zc = state.zones[player][c.zone];
          if (!zc || (c.school && !this.matchesSchool(zc, c.school))) return false;
          if (this.getCardStat(state, player, zc, c.stat, c.zone) < c.value) return false;
          break;
        }
        case 'opp_event_phases_ge': {
          const cnt = state.events[opp].filter((ev) => {
            const d = this.skillMap.get(ev.cardId);
            return d?.trigger?.phases?.some((ph) => (c.phases || []).includes(ph));
          }).length;
          if (cnt < c.count) return false;
          break;
        }
        case 'block_has_names': {
          const blkNames = new Set(this.getBlockCharacters(state, player).map((b) => this.getCardName(b.card)));
          if (!(c.names || []).every((n) => blkNames.has(n))) return false;
          break;
        }
        case 'no_side_blockers':
          if (state.zones[player]['block-left'] || state.zones[player]['block-right']) return false;
          break;
        case 'own_event_name_ge': {
          const cnt = state.events[player].filter((ev) => ev.name.toUpperCase() === String(c.name || '').toUpperCase()).length;
          if (cnt < c.count) return false;
          break;
        }
        case 'all_court_and_drop_school': {
          const chars = getSimCourtChars();
          const drops = state.drops[player];
          if (chars.length === 0 || chars.some((ch) => !this.matchesSchool(ch, c.school))) return false;
          if (drops.some((dc) => !this.matchesSchool(dc, c.school))) return false;
          break;
        }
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
        : Array.isArray(scope)
          ? scope.map((z) => (z?.startsWith('block-') ? 'block' : z))
          : [];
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
        const scope = cost.scope === 'areas' ? (cost.areas || []) : cost.scope;
        if (this.getAvailableGuts(state, player, scope, zone).length < cost.count) return false;
      } else if (cost.type === 'pay_guts_each_areas') {
        for (const z of cost.areas || []) {
          if ((state.guts[player][z]?.length || 0) < (cost.perArea || 1)) return false;
        }
      } else if (cost.type === 'drop_own_event') {
        const eligible = state.events[player].filter((ev) => {
          if (cost.cardType && ev.type !== cost.cardType) return false;
          if (cost.school && !this.matchesSchool(ev, cost.school)) return false;
          if (cost.phase) {
            const d = this.skillMap.get(ev.cardId);
            if (!d?.trigger?.phases?.includes(cost.phase)) return false;
          }
          return true;
        });
        if (eligible.length < (cost.count || 1)) return false;
      } else if (cost.type === 'guts_on_top_self') {
        const gList = state.guts[player][cost.zone || 'receive'] || [];
        if (!gList.some((c) => !cost.cardName || this.getCardName(c) === cost.cardName)) return false;
      } else if (cost.type === 'discard_hand') {
        const eligible = state.hands[player].filter((c) => {
          if (cost.cardName && c.name !== cost.cardName) return false;
          if (cost.school && !this.matchesSchool(c, cost.school)) return false;
          if (cost.grade && !this.matchesGrade(c, cost.grade)) return false;
          if (cost.cardType && c.type !== cost.cardType) return false;
          if (cost.vanillaOnly && (c.skill || c.skillVi)) return false;
          return true;
        });
        if (eligible.length < cost.count) return false;
      } else if (cost.type === 'send_event_from_hand' || cost.type === 'hand_to_event') {
        const eligible = state.hands[player].filter((c) => {
          if (cost.cardType && c.type !== cost.cardType) return false;
          if (cost.type === 'send_event_from_hand' && c.type !== 'event') return false;
          if (cost.school && !this.matchesSchool(c, cost.school)) return false;
          if (cost.pos && !this.matchesPos(c, cost.pos)) return false;
          return true;
        });
        if (eligible.length < (cost.count || 1)) return false;
      } else if (cost.type === 'mill_top' || cost.type === 'mill_top_deck') {
        if (state.decks[player].length < 1) return false;
      } else if (cost.type === 'hand_to_deck_bottom') {
        if (state.hands[player].length < cost.count) return false;
      } else if (cost.type === 'send_block_to_drop') {
        const blk = this.getBlockCharacters(state, player).filter((b) => !cost.school || this.matchesSchool(b.card, cost.school));
        if (blk.length < 1) return false;
      }
    }
    return true;
  }

  queueSkillExecution(state, player, card, zone, def, opts = {}) {
    // Smart Eligibility: Never prompt if player cannot pay costs!
    if (!this.canPayCosts(state, player, def.costs, zone)) {
      // For events with optional sub-costs (like Draw 1, then optional pay Guts), still run free effects if event
      if (def.trigger.kind === 'event' && def.effects.some((e) => e.type === 'draw' || e.type === 'buff_stat')) {
        const freeEffects = def.effects.filter((e) => !e.requiresSubCost && (e.type === 'draw' || e.type === 'buff_stat'));
        if (freeEffects.length > 0) this.executeEffects(state, player, card, zone, freeEffects, !opts.bannerAlreadyEmitted);
      }
      return;
    }

    // Mandatory zero-cost skill with no choices -> auto-execute immediately!
    const needsChoice = def.effects.some((e) => ['choose_branch', 'choose_param_buff', 'peek_top_add', 'recover_drop', 'recover_event', 'recover_guts'].includes(e.type));
    if (!def.optional && def.costs.length === 0 && !needsChoice) {
      this.executeEffects(state, player, card, zone, def.effects, !opts.bannerAlreadyEmitted);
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
      text: def.vi || card.skillVi || def.en || card.skill || '',
      confirmLabel,
      skipLabel: 'Bỏ qua',
      onResolve: {
        type: 'skill_confirm',
        cardUniqueId: card.uniqueId,
        cardId: card.cardId,
        zone,
        ...(opts.customDef ? { customDef: opts.customDef } : {}),
        ...(opts.bannerAlreadyEmitted ? { bannerAlreadyEmitted: true } : {}),
      },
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

    if (meta.type === 'mulligan_simultaneous') {
      const pending = Array.isArray(prompt.pendingPlayers) ? [...prompt.pendingPlayers] : [];
      const actor = Number(action.player) || pending[0];
      if (!pending.includes(actor)) {
        // Restore prompt (duplicate / stale submit)
        state.pendingPrompt = prompt;
        return;
      }

      const selectedIds = action.selectedIds || [];
      if (selectedIds.length > 0) {
        const returned = [];
        for (const id of selectedIds) {
          const idx = state.hands[actor].findIndex((c) => c.uniqueId === id);
          if (idx !== -1) returned.push(state.hands[actor].splice(idx, 1)[0]);
        }
        state.decks[actor].push(...returned);
        state.decks[actor] = shuffle(state.decks[actor]);
        this.drawCards(state, actor, returned.length);
        this.log(state, `${state.playerNames[actor]} đổi ${returned.length} lá.`);
      } else {
        this.log(state, `${state.playerNames[actor]} giữ nguyên 6 lá.`);
      }

      prompt.pendingPlayers = pending.filter((pl) => pl !== actor);
      prompt.donePlayers = [...(prompt.donePlayers || []), actor];
      if (prompt.candidatesByPlayer) prompt.candidatesByPlayer[actor] = [];

      if (prompt.pendingPlayers.length > 0) {
        // Keep the SAME prompt instance & id so the other player's UI stays uninterrupted!
        state.pendingPrompt = prompt;
      } else {
        state.phase = 'serve';
        state.turnPlayer = state.servingPlayer;
        if (!state.pendingPrompt) this.advancePromptQueue(state);
      }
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
      const def = meta.customDef || this.skillMap.get(meta.cardId);
      const card = this.findCardAnywhere(state, p, meta.cardUniqueId) || this.cardMap.get(meta.cardId);
      if (def) {
        if (!meta.bannerAlreadyEmitted) this.emitSkillBanner(state, p, card);
        this.payCostsAndRun(state, p, card, meta.zone, def, 0, [], true);
      }
      if (!state.pendingPrompt) this.advancePromptQueue(state);
      return;
    }

    if (meta.type === 'pay_cost_select') {
      const selectedIds = action.selectedIds || [];
      const paidObjs = this.commitCostSelection(state, p, meta.cost, selectedIds, meta.zone);
      const def = meta.customDef || this.skillMap.get(meta.cardId);
      const card = this.findCardAnywhere(state, p, meta.cardUniqueId) || this.cardMap.get(meta.cardId);
      this.payCostsAndRun(state, p, card, meta.zone, def, meta.costIndex + 1, [...(meta.paidCards || []), ...paidObjs], Boolean(meta.bannerEmitted));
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

    if (meta.type === 'choose_param_target') {
      const pickedId = (action.selectedIds || [])[0];
      const targetCard = this.findCardInZones(state, p, pickedId);
      if (targetCard) {
        this.pushPrompt(state, {
          id: uid(),
          kind: 'choice',
          player: p,
          cardName: this.getDisplayName(targetCard),
          cardArtwork: targetCard.artwork,
          text: `Chọn 1 chỉ số của “${this.getCardName(targetCard)}” để nhận +${meta.amount}:`,
          options: [
            { id: 'serve', label: `GIAO +${meta.amount}` },
            { id: 'block', label: `CHẶN +${meta.amount}` },
            { id: 'receive', label: `ĐỠ +${meta.amount}` },
            { id: 'toss', label: `CHUYỀN +${meta.amount}` },
            { id: 'attack', label: `ĐẬP +${meta.amount}` },
          ],
          onResolve: { type: 'choose_param', target: 'self', amount: meta.amount, cardUniqueId: targetCard.uniqueId },
        });
      }
      if (!state.pendingPrompt) this.advancePromptQueue(state);
      return;
    }

    if (meta.type === 'choose_param') {
      const stat = action.choice || 'attack';
      const targetCard = this.findBuffTarget(state, p, meta.cardUniqueId, meta.target, meta.school, meta.cardName || meta.name, stat);
      if (targetCard) {
        targetCard.turnBuffs[stat] = (targetCard.turnBuffs[stat] || 0) + meta.amount;
        this.log(state, `“${this.getCardName(targetCard)}” nhận +${meta.amount} điểm ${this.statLabelVi(stat)}.`);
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
    const customDef = def?.cardId ? null : def;
    while (costIndex < def.costs.length) {
      const cost = def.costs[costIndex];
      if (cost.type === 'pay_guts') {
        const scope = cost.scope === 'areas' ? (cost.areas || []) : cost.scope;
        const avail = this.getAvailableGuts(state, player, scope, zone);
        const minNeed = cost.count || 1;
        const maxNeed = Math.min(cost.maxCount || minNeed, avail.length);
        if (avail.length === minNeed && maxNeed === minNeed) {
          const objs = this.commitCostSelection(state, player, cost, avail.map((x) => x.card.uniqueId), zone);
          paidCards = [...(paidCards || []), ...objs];
          costIndex++;
          continue;
        }
        const zoneLabels = { serve: 'Giao bóng', block: 'Chặn bóng', receive: 'Đỡ bóng', set: 'Chuyền bóng', attack: 'Đập bóng' };
        const multiZones = scope === 'court'
          ? ['serve', 'block', 'receive', 'set', 'attack']
          : (Array.isArray(scope) && scope.length > 1 ? scope.map((z) => (z?.startsWith('block-') ? 'block' : z)) : null);
        const areaTabs = multiZones
          ? multiZones.map((z) => {
            const list = state.guts[player][z] || [];
            return { zone: z, label: zoneLabels[z] || z, cards: list, eligibleIds: list.map((c) => c.uniqueId), hasValid: list.length > 0 };
          })
          : null;
        this.pushPrompt(state, {
          id: uid(),
          kind: 'selectCards',
          player,
          cardName: this.getDisplayName(card),
          cardArtwork: card.artwork,
          text: maxNeed > minNeed
            ? `Chọn từ ${minNeed} đến ${maxNeed} lá Ý chí để trả cho “${this.getDisplayName(card)}”.`
            : `Chọn ${minNeed} lá Ý chí để trả cho “${this.getDisplayName(card)}”.`,
          sourceLabel: areaTabs ? 'Ý chí theo khu vực' : 'Ý chí hợp lệ',
          candidates: avail.map((x) => x.card),
          ...(areaTabs ? { areaTabs, sameArea: false } : {}),
          min: minNeed,
          max: maxNeed,
          onResolve: { type: 'pay_cost_select', cost, costIndex, cardUniqueId: card.uniqueId, cardId: card.cardId, zone, paidCards, bannerEmitted, customDef },
        });
        return;
      }
      if (cost.type === 'pay_guts_each_areas') {
        const areas = cost.areas || [];
        const need = cost.perArea || 2;
        const allExact = areas.every((z) => (state.guts[player][z]?.length || 0) === need);
        if (allExact) {
          const ids = areas.flatMap((z) => (state.guts[player][z] || []).map((c) => c.uniqueId));
          const objs = this.commitCostSelection(state, player, cost, ids, zone);
          paidCards = [...(paidCards || []), ...objs];
          costIndex++;
          continue;
        }
        const zoneLabels = { serve: 'Giao bóng', block: 'Chặn bóng', receive: 'Đỡ bóng', set: 'Chuyền bóng', attack: 'Đập bóng' };
        const areaTabs = areas.map((z) => {
          const list = state.guts[player][z] || [];
          return { zone: z, label: zoneLabels[z] || z, cards: list, eligibleIds: list.map((c) => c.uniqueId), hasValid: list.length >= need };
        });
        const totalNeed = areas.length * need;
        this.pushPrompt(state, {
          id: uid(),
          kind: 'selectCards',
          player,
          cardName: this.getDisplayName(card),
          cardArtwork: card.artwork,
          text: `Chọn ${need} lá Ý chí ở MỖI khu vực để trả cho “${this.getDisplayName(card)}”.`,
          sourceLabel: 'Trả Ý chí từng khu vực',
          candidates: areaTabs.flatMap((t) => t.cards),
          areaTabs,
          sameArea: false,
          eachArea: true,
          perArea: need,
          min: totalNeed,
          max: totalNeed,
          onResolve: { type: 'pay_cost_select', cost, costIndex, cardUniqueId: card.uniqueId, cardId: card.cardId, zone, paidCards, bannerEmitted, customDef },
        });
        return;
      }
      if (cost.type === 'drop_own_event') {
        const cands = state.events[player].filter((ev) => {
          if (cost.cardType && ev.type !== cost.cardType) return false;
          if (cost.school && !this.matchesSchool(ev, cost.school)) return false;
          if (cost.phase) {
            const d = this.skillMap.get(ev.cardId);
            if (!d?.trigger?.phases?.includes(cost.phase)) return false;
          }
          return true;
        });
        const minNeed = cost.count || 1;
        const maxNeed = Math.min(cost.maxCount || minNeed, cands.length);
        if (cands.length === minNeed && maxNeed === minNeed) {
          const objs = this.commitCostSelection(state, player, cost, cands.map((x) => x.uniqueId), zone);
          paidCards = [...(paidCards || []), ...objs];
          costIndex++;
          continue;
        }
        this.pushPrompt(state, {
          id: uid(),
          kind: 'selectCards',
          player,
          cardName: this.getDisplayName(card),
          cardArtwork: card.artwork,
          text: maxNeed > minNeed
            ? `Chọn từ ${minNeed} đến ${maxNeed} lá từ Khu Sự kiện để đưa vào Khu bỏ bài.`
            : `Chọn ${minNeed} lá từ Khu Sự kiện để đưa vào Khu bỏ bài.`,
          sourceLabel: 'Khu Sự kiện',
          candidates: cands,
          min: minNeed,
          max: maxNeed,
          onResolve: { type: 'pay_cost_select', cost, costIndex, cardUniqueId: card.uniqueId, cardId: card.cardId, zone, paidCards, bannerEmitted, customDef },
        });
        return;
      }
      if (cost.type === 'guts_on_top_self') {
        const z = cost.zone || 'receive';
        const list = state.guts[player][z] || [];
        const idx = list.findIndex((c) => !cost.cardName || this.getCardName(c) === cost.cardName);
        if (idx !== -1) {
          const picked = list.splice(idx, 1)[0];
          picked.turnBuffs = { serve: 0, block: 0, receive: 0, toss: 0, attack: 0 };
          picked.statOverrides = {};
          picked.effectiveName = picked.name;
          picked.enteredBySkill = this.getCardName(card);
          this.placeCharacterOnCourt(state, player, picked, z, true, false);
          this.log(state, `Đặt Ý chí “${this.getCardName(picked)}” lên trên “${this.getCardName(card)}”!`);
        }
        costIndex++;
        continue;
      }
      if (cost.type === 'self_event_to_deck_bottom') {
        const idx = state.events[player].findIndex((c) => c.uniqueId === card.uniqueId);
        if (idx !== -1) {
          state.decks[player].unshift(state.events[player].splice(idx, 1)[0]);
          this.log(state, `Đặt “${this.getDisplayName(card)}” xuống đáy bộ bài.`);
        }
        costIndex++;
        continue;
      }
      if (cost.type === 'discard_hand' || cost.type === 'send_event_from_hand' || cost.type === 'hand_to_event' || cost.type === 'hand_to_deck_bottom') {
        const cands = state.hands[player].filter((c) => {
          if (cost.type === 'send_event_from_hand' && c.type !== 'event') return false;
          if (cost.cardType && c.type !== cost.cardType) return false;
          if (cost.cardName && c.name !== cost.cardName) return false;
          if (cost.school && !this.matchesSchool(c, cost.school)) return false;
          if (cost.grade && !this.matchesGrade(c, cost.grade)) return false;
          if (cost.pos && !this.matchesPos(c, cost.pos)) return false;
          if (cost.vanillaOnly && (c.skill || c.skillVi)) return false;
          return true;
        });
        const need = cost.count || 1;
        this.pushPrompt(state, {
          id: uid(),
          kind: 'selectCards',
          player,
          cardName: this.getDisplayName(card),
          cardArtwork: card.artwork,
          text: (cost.type === 'send_event_from_hand' || cost.type === 'hand_to_event')
            ? `Chọn ${need} lá trên tay đặt vào Khu Sự kiện.`
            : cost.type === 'hand_to_deck_bottom'
              ? `Chọn ${need} lá trên tay đặt xuống đáy Bộ bài.`
              : `Chọn ${need} lá trên tay để bỏ.`,
          sourceLabel: 'Bài trên tay',
          candidates: cands,
          min: need,
          max: need,
          onResolve: { type: 'pay_cost_select', cost, costIndex, cardUniqueId: card.uniqueId, cardId: card.cardId, zone, paidCards, bannerEmitted, customDef },
        });
        return;
      }
      if (cost.type === 'mill_top' || cost.type === 'mill_top_deck') {
        const milled = [];
        for (let i = 0; i < (cost.count || 1) && state.decks[player].length > 0; i++) {
          const mc = state.decks[player].pop();
          state.drops[player].push(mc);
          milled.push(mc);
        }
        paidCards = [...(paidCards || []), ...milled];
        this.log(state, `${state.playerNames[player]} bỏ ${milled.length} lá trên cùng bộ bài vào Khu bỏ bài.`);
      } else if (cost.type === 'self_to_drop') {
        this.removeCardFromCourt(state, player, card.uniqueId);
        state.drops[player].push(card);
      } else if (cost.type === 'self_to_deck_bottom') {
        this.removeCardFromCourt(state, player, card.uniqueId);
        state.decks[player].unshift(card);
      } else if (cost.type === 'send_block_to_drop') {
        const hit = this.getBlockCharacters(state, player).find((b) => !cost.school || this.matchesSchool(b.card, cost.school));
        if (hit) {
          this.promoteTopGuts(state, player, hit.zone);
          state.drops[player].push(hit.card);
          this.log(state, `Đưa “${this.getCardName(hit.card)}” từ Khu Chặn bóng vào Khu bỏ bài.`);
        }
      } else if (cost.type === 'shout') {
        this.log(state, `${state.playerNames[player]} hô vang: “${cost.phrase}”!`);
      }
      costIndex++;
    }

    // All costs paid -> Execute effects!
    this.executeEffects(state, player, card, zone, def.effects, !bannerEmitted, { paidCards: paidCards || [] });
  }

  commitCostSelection(state, player, cost, selectedIds, zone) {
    const moved = [];
    if (cost.type === 'pay_guts') {
      const normZone = zone?.startsWith('block-') ? 'block' : zone;
      const scope = cost.scope === 'areas' ? (cost.areas || []) : cost.scope;
      const scopes = scope === 'self'
        ? [normZone]
        : scope === 'court'
          ? ['serve', 'receive', 'set', 'attack', 'block']
          : scope.map((z) => (z?.startsWith('block-') ? 'block' : z));
      for (const id of selectedIds) {
        for (const z of scopes) {
          const idx = (state.guts[player][z] || []).findIndex((c) => c.uniqueId === id);
          if (idx !== -1) {
            const c = state.guts[player][z].splice(idx, 1)[0];
            state.drops[player].push(c);
            moved.push(c);
            break;
          }
        }
      }
      if (state.matchStats?.[player] && moved.length > 0) state.matchStats[player].gutsPaidCount += 1;
    } else if (cost.type === 'pay_guts_each_areas') {
      const areas = cost.areas || [];
      for (const id of selectedIds) {
        for (const z of areas) {
          const idx = (state.guts[player][z] || []).findIndex((c) => c.uniqueId === id);
          if (idx !== -1) {
            const c = state.guts[player][z].splice(idx, 1)[0];
            state.drops[player].push(c);
            moved.push(c);
            break;
          }
        }
      }
      if (state.matchStats?.[player] && moved.length > 0) state.matchStats[player].gutsPaidCount += 1;
    } else if (cost.type === 'drop_own_event') {
      for (const id of selectedIds) {
        const idx = state.events[player].findIndex((c) => c.uniqueId === id);
        if (idx !== -1) {
          const c = state.events[player].splice(idx, 1)[0];
          state.drops[player].push(c);
          moved.push(c);
          if ((state.rally.drawOnDropEventIds || []).includes(c.uniqueId)) {
            this.drawCards(state, player, 1);
            this.log(state, `Hiệu ứng “${this.getDisplayName(c)}”: rút 1 lá khi rời Khu Sự kiện!`);
          }
        }
      }
    } else if (cost.type === 'discard_hand') {
      for (const id of selectedIds) {
        const idx = state.hands[player].findIndex((c) => c.uniqueId === id);
        if (idx !== -1) {
          const c = state.hands[player].splice(idx, 1)[0];
          state.drops[player].push(c);
          moved.push(c);
        }
      }
    } else if (cost.type === 'send_event_from_hand' || cost.type === 'hand_to_event') {
      for (const id of selectedIds) {
        const idx = state.hands[player].findIndex((c) => c.uniqueId === id);
        if (idx !== -1) {
          const c = state.hands[player].splice(idx, 1)[0];
          state.events[player].push(c);
          moved.push(c);
        }
      }
    } else if (cost.type === 'hand_to_deck_bottom') {
      for (const id of selectedIds) {
        const idx = state.hands[player].findIndex((c) => c.uniqueId === id);
        if (idx !== -1) {
          const c = state.hands[player].splice(idx, 1)[0];
          state.decks[player].unshift(c);
          moved.push(c);
        }
      }
    }
    return moved;
  }

  emitSkillBanner(state, player, card) {
    if (!card) return;
    if (state.matchStats?.[player]) {
      state.matchStats[player].totalTriggers += 1;
      if (card.type === 'event') state.matchStats[player].eventsPlayed += 1;
      else state.matchStats[player].charSkills += 1;
    }
    state.lastSkillBanner = {
      id: uid(),
      player,
      cardId: card.cardId || '',
      cardName: this.getDisplayName(card),
      artwork: card.artwork || '',
      cardType: card.type || 'character',
    };
  }

  executeEffects(state, player, card, zone, effects, emitBanner = true, execCtx = {}) {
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
        if (!this.checkConditions(state, player, eff.conds, { zone, card, paidCards: execCtx.paidCards || [] })) continue;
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
          const statOptions = [
            { id: 'serve', label: `GIAO +${eff.amount}` },
            { id: 'block', label: `CHẶN +${eff.amount}` },
            { id: 'receive', label: `ĐỠ +${eff.amount}` },
            { id: 'toss', label: `CHUYỀN +${eff.amount}` },
            { id: 'attack', label: `ĐẬP +${eff.amount}` },
          ];
          if (eff.target === 'self') {
            this.pushPrompt(state, {
              id: uid(),
              kind: 'choice',
              player,
              cardName: this.getDisplayName(card),
              cardArtwork: card.artwork,
              text: `Chọn 1 chỉ số để nhận +${eff.amount}:`,
              options: statOptions,
              onResolve: { ...eff, type: 'choose_param', cardUniqueId: card.uniqueId },
            });
            break;
          }
          const reqName = eff.cardName || eff.name || null;
          const courtCands = [];
          for (const z of ['serve', 'block-left', 'block-center', 'block-right', 'receive', 'set', 'attack']) {
            const c = state.zones[player][z];
            if (!c) continue;
            if (eff.school && !this.matchesSchool(c, eff.school)) continue;
            if (reqName && this.getCardName(c) !== reqName) continue;
            if (eff.grade && !this.matchesGrade(c, eff.grade)) continue;
            courtCands.push(c);
          }
          if (courtCands.length === 0) break;
          if (courtCands.length === 1) {
            const only = courtCands[0];
            this.pushPrompt(state, {
              id: uid(),
              kind: 'choice',
              player,
              cardName: this.getDisplayName(only),
              cardArtwork: only.artwork,
              text: `Chọn 1 chỉ số của “${this.getCardName(only)}” để nhận +${eff.amount}:`,
              options: statOptions,
              onResolve: { type: 'choose_param', target: 'self', amount: eff.amount, cardUniqueId: only.uniqueId },
            });
          } else {
            this.pushPrompt(state, {
              id: uid(),
              kind: 'selectCards',
              player,
              cardName: this.getDisplayName(card),
              cardArtwork: card.artwork,
              text: `Chọn 1 nhân vật trên sân để tăng +${eff.amount} chỉ số:`,
              sourceLabel: 'Nhân vật trên sân',
              candidates: courtCands,
              min: 1,
              max: 1,
              onResolve: { ...eff, type: 'choose_param_target' },
            });
          }
          break;
        }
        case 'draw':
          this.drawCards(state, player, eff.count);
          this.log(state, `“${this.getDisplayName(card)}”: ${state.playerNames[player]} rút ${eff.count} lá.`);
          break;
        case 'draw_until': {
          const need = Math.max(0, eff.targetHand - state.hands[player].length);
          if (need > 0) {
            this.drawCards(state, player, need);
            this.log(state, `“${this.getDisplayName(card)}”: ${state.playerNames[player]} rút ${need} lá.`);
          }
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
            let totalAdd = eff.amount || 0;
            if (eff.amountFromPaidCount) {
              totalAdd += (execCtx.paidCards || []).length;
            }
            if (eff.perOwnEvents) {
              totalAdd += Math.floor((state.events[player]?.length || 0) / eff.perOwnEvents) * (eff.perAmount || 1);
            }
            if (totalAdd !== 0) {
              target.turnBuffs[eff.stat] = (target.turnBuffs[eff.stat] || 0) + totalAdd;
              this.log(state, `“${this.getCardName(target)}” nhận +${totalAdd} điểm ${this.statLabelVi(eff.stat)}.`);
            }
          }
          break;
        }
        case 'buff_stat_capped': {
          const target = this.findBuffTarget(state, player, card.uniqueId, eff.target || 'self', eff.school || null, eff.cardName || null, eff.stat);
          if (target) {
            const cur = this.getCardStat(state, player, target, eff.stat);
            if (cur < (eff.maxStat ?? 99)) {
              const add = Math.min(eff.amount, (eff.maxStat ?? 99) - cur);
              target.turnBuffs[eff.stat] = (target.turnBuffs[eff.stat] || 0) + add;
              this.log(state, `“${this.getCardName(target)}” nhận +${add} điểm ${this.statLabelVi(eff.stat)} (tối đa ${eff.maxStat}).`);
            }
          }
          break;
        }
        case 'set_stat': {
          const target = this.findBuffTarget(state, player, card.uniqueId, 'active_ally', null, null, eff.stat);
          if (target && (!eff.requirePos || this.matchesPos(target, eff.requirePos))) {
            target.turnBuffs[eff.stat] = 0;
            target.statOverrides[eff.stat] = eff.value;
            this.log(state, `Đặt điểm ${this.statLabelVi(eff.stat)} của “${this.getCardName(target)}” thành ${eff.value}.`);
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
            if (eff.cardType && c.type !== eff.cardType) return false;
            if (eff.names?.length > 0 && !eff.names.includes(c.name)) return false;
            if (eff.schools?.length > 0 && !this.matchesSchool(c, eff.schools)) return false;
            if (eff.school && !this.matchesSchool(c, eff.school)) return false;
            return true;
          });
          if (eff.addAll) {
            this.pushPrompt(state, {
              id: uid(),
              kind: 'selectCards',
              mode: 'inspect',
              player,
              cardName: this.getDisplayName(card),
              cardArtwork: card.artwork,
              text: eligible.length > 0
                ? 'Các lá sáng viền sẽ tự động thêm lên tay; các lá còn lại đặt xuống đáy bộ bài.'
                : 'Không có lá phù hợp để thêm lên tay; toàn bộ sẽ đặt xuống đáy bộ bài.',
              sourceLabel: eligible.length > 0 ? 'XEM BỘ BÀI (TỰ THÊM LÊN TAY)' : 'XEM BỘ BÀI',
              candidates: top,
              eligibleIds: eligible.map((c) => c.uniqueId),
              min: 0,
              max: 0,
              onResolve: {
                type: 'pick_cards_effect',
                op: 'peek_top_add',
                pool: top,
                addAll: true,
                eligibleIds: eligible.map((c) => c.uniqueId),
                cardName: this.getDisplayName(card),
                cardArtwork: card.artwork,
              },
            });
            break;
          }
          this.pushPrompt(state, {
            id: uid(),
            kind: 'selectCards',
            mode: eligible.length > 0 ? 'peek' : 'inspect',
            player,
            cardName: this.getDisplayName(card),
            cardArtwork: card.artwork,
            text: eligible.length > 0
              ? 'Chọn tối đa 1 lá sáng viền để thêm lên tay; các lá còn lại đặt xuống đáy bộ bài.'
              : 'Không có lá phù hợp trong các lá vừa xem - bấm ĐÓNG & TIẾP TỤC để đặt xuống đáy bộ bài.',
            sourceLabel: 'XEM BỘ BÀI',
            candidates: top,
            eligibleIds: eligible.map((c) => c.uniqueId),
            min: 0,
            max: eligible.length > 0 ? 1 : 0,
            onResolve: {
              type: 'pick_cards_effect',
              op: 'peek_top_add',
              pool: top,
              returnSelfIfAdded: Boolean(eff.returnSelfIfAdded),
              selfCardUniqueId: card.uniqueId,
            },
          });
          break;
        }
        case 'peek_top_add_chained_ballboy': {
          const top = state.decks[player].splice(-Math.min(eff.count || 5, state.decks[player].length));
          if (top.length === 0) break;
          state.rally.undoStack = [];
          const eligible = top.filter((c) => c.type === 'character' && this.matchesSchool(c, 'Pseudo-Youth') && this.matchesPos(c, ['WS', 'MB', 'S', 'Li']));
          this.pushPrompt(state, {
            id: uid(),
            kind: 'selectCards',
            mode: eligible.length > 0 ? 'peek' : 'inspect',
            player,
            cardName: this.getDisplayName(card),
            cardArtwork: card.artwork,
            text: eligible.length > 0
              ? 'Chọn tối đa 1 nhân vật Tập huấn Miyagi (WS/MB/S/Li) để thêm lên tay.'
              : 'Không có nhân vật Tập huấn Miyagi (WS/MB/S/Li) phù hợp - bấm ĐÓNG & TIẾP TỤC để đặt xuống đáy bộ bài.',
            sourceLabel: 'XEM 5 LÁ (TẬP HUẤN MIYAGI)',
            candidates: top,
            eligibleIds: eligible.map((c) => c.uniqueId),
            min: 0,
            max: eligible.length > 0 ? 1 : 0,
            onResolve: { type: 'pick_cards_effect', op: 'peek_chained_step1', pool: top, cardName: this.getDisplayName(card), cardArtwork: card.artwork },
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
            text: 'Lá bài vừa lật từ đỉnh bộ bài - bấm ĐÓNG & TIẾP TỤC.',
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
              (!eff.school || this.matchesSchool(g, eff.school)) &&
              (!eff.cardName || this.getCardName(g) === eff.cardName),
          );
          if (cands.length > 0) {
            this.pushPrompt(state, {
              id: uid(),
              kind: 'selectCards',
              player,
              cardName: this.getDisplayName(card),
              cardArtwork: card.artwork,
              text: `Chọn ${eff.optionalPick ? 'tối đa 1' : '1'} nhân vật từ Ý chí đưa lên sân:`,
              sourceLabel: z === 'receive' ? 'Ý CHÍ KHU ĐỠ' : (z === 'set' ? 'Ý CHÍ KHU CHUYỀN' : 'Ý CHÍ KHU ĐẬP'),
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
        case 'back_attack': {
          let self = null;
          if (eff.fromHand) {
            const hIdx = state.hands[player].findIndex((c) => c.uniqueId === card.uniqueId);
            if (hIdx !== -1) self = state.hands[player].splice(hIdx, 1)[0];
          } else {
            self = this.findCardInZones(state, player, card.uniqueId);
            if (self) this.removeCardFromCourt(state, player, self.uniqueId);
          }
          if (self) {
            self.turnBuffs = { serve: 0, block: 0, receive: 0, toss: 0, attack: 0 };
            self.statOverrides = { attack: eff.value };
            self.enteredBySkill = 'Back Attack';
            self.enteredByBackAttack = true;
            this.placeCharacterOnCourt(state, player, self, 'attack', true, Boolean(eff.fromHand));
            this.log(state, `Kích hoạt [Đập hàng sau (${eff.value})]: “${this.getCardName(self)}” nhảy vào Khu Đập bóng!`);
          }
          break;
        }
        case 'protect_my_offense_next_turn': {
          state.rally.offenseProtected = true;
          this.log(state, `Điểm Tấn công của bạn không thể bị giảm ở lượt tiếp theo.`);
          break;
        }
        case 'protect_self_stats': {
          const self = this.findCardInZones(state, player, card.uniqueId);
          if (self) self.protectedStats = eff.stat || 'all';
          break;
        }
        case 'enter_self_from_drop': {
          const dIdx = state.drops[player].findIndex((c) => c.uniqueId === card.uniqueId);
          if (dIdx !== -1) {
            const self = state.drops[player].splice(dIdx, 1)[0];
            self.turnBuffs = { serve: 0, block: 0, receive: 0, toss: 0, attack: 0 };
            self.statOverrides = {};
            self.effectiveName = self.name;
            self.enteredBySkill = self.name;
            const z = eff.zone || 'receive';
            if (z === 'receive' && state.phase === 'draw') state.phase = 'receive';
            this.placeCharacterOnCourt(state, player, self, z, false, false);
            if (eff.buffStat && eff.buffAmount) {
              self.turnBuffs[eff.buffStat] = (self.turnBuffs[eff.buffStat] || 0) + eff.buffAmount;
            }
          }
          break;
        }
        case 'bounce_self_to_hand': {
          const self = this.findCardInZones(state, player, card.uniqueId);
          if (self) {
            this.removeCardFromCourt(state, player, self.uniqueId);
            self.turnBuffs = { serve: 0, block: 0, receive: 0, toss: 0, attack: 0 };
            self.statOverrides = {};
            self.effectiveName = self.name;
            state.hands[player].push(self);
            this.log(state, `Đưa “${this.getCardName(self)}” từ sân trở về tay.`);
          }
          break;
        }
        case 'add_turn_aura': {
          if (!Array.isArray(state.rally.turnAuras)) state.rally.turnAuras = [];
          state.rally.turnAuras.push({ ...eff, sourceName: this.getDisplayName(card) });
          break;
        }
        case 'mill_top_if_match': {
          if (state.decks[player].length === 0) break;
          const topCard = state.decks[player].pop();
          state.drops[player].push(topCard);
          this.log(state, `Đưa lá đầu bộ bài “${this.getDisplayName(topCard)}” vào Khu bỏ bài.`);
          const ok = (!eff.school || this.matchesSchool(topCard, eff.school)) && (!eff.cardType || topCard.type === eff.cardType);
          if (ok && Array.isArray(eff.onMatch)) {
            this.executeEffects(state, player, card, zone, eff.onMatch, false);
          }
          break;
        }
        case 'optional_sub_skill': {
          if (this.canPayCosts(state, player, eff.costs || [], zone)) {
            this.pushPrompt(state, {
              id: uid(),
              kind: 'confirm',
              player,
              cardName: this.getDisplayName(card),
              cardArtwork: card.artwork,
              text: eff.promptText || 'Kích hoạt hiệu ứng phụ?',
              confirmLabel: 'Kích hoạt',
              cancelLabel: 'Bỏ qua',
              onResolve: {
                type: 'skill_confirm',
                cardUniqueId: card.uniqueId,
                cardId: card.cardId,
                zone,
                customDef: { costs: eff.costs || [], effects: eff.effects || [] },
              },
            });
          }
          break;
        }
        case 'swap_guts_areas': {
          const gA = state.guts[player][eff.zoneA] || [];
          const gB = state.guts[player][eff.zoneB] || [];
          const idxA = gA.findIndex((c) => !eff.school || this.matchesSchool(c, eff.school));
          const idxB = gB.findIndex((c) => !eff.school || this.matchesSchool(c, eff.school));
          if (idxA !== -1 && idxB !== -1) {
            const tmp = gA[idxA];
            gA[idxA] = gB[idxB];
            gB[idxB] = tmp;
            this.log(state, `Hoán đổi 1 Ý chí giữa Khu Đỡ bóng và Khu Đập bóng.`);
          }
          break;
        }
        case 'recover_guts_same_area_diff_names': {
          const cnt = eff.count || 2;
          const areaDefs = [
            { zone: 'serve', label: 'Giao bóng' },
            { zone: 'block', label: 'Chặn bóng' },
            { zone: 'receive', label: 'Đỡ bóng' },
            { zone: 'set', label: 'Chuyền bóng' },
            { zone: 'attack', label: 'Đập bóng' },
          ];
          const areaTabs = areaDefs.map(({ zone: z, label }) => {
            const list = (state.guts[player][z] || []).filter((c) => !eff.school || this.matchesSchool(c, eff.school));
            const uniqueNames = new Set(list.map((c) => this.getCardName(c)));
            const hasValid = uniqueNames.size >= cnt;
            return { zone: z, label, cards: list, eligibleIds: hasValid ? list.map((c) => c.uniqueId) : [], hasValid };
          });
          const hasAnyValid = areaTabs.some((t) => t.hasValid);
          this.pushPrompt(state, {
            id: uid(),
            kind: 'selectCards',
            mode: hasAnyValid ? 'pick' : 'inspect',
            player,
            cardName: card.name,
            cardArtwork: card.artwork,
            text: hasAnyValid
              ? `Chọn ${cnt} lá Ý chí ${eff.school || ''} khác tên trong cùng 1 khu vực thêm lên tay:`.replace(/\s+/g, ' ')
              : 'Không có khu vực nào đủ Ý chí thỏa điều kiện.',
            sourceLabel: 'Ý chí theo khu vực',
            candidates: areaTabs.flatMap((t) => t.cards),
            areaTabs,
            sameArea: true,
            distinctNames: true,
            min: hasAnyValid ? cnt : 0,
            max: hasAnyValid ? cnt : 0,
            onResolve: {
              type: 'pick_cards_effect',
              op: 'recover_guts',
              dropToDeckBottomSchool: eff.dropToDeckBottomSchool || null,
            },
          });
          break;
        }
        case 'mark_event_draw_on_drop': {
          if (!Array.isArray(state.rally.drawOnDropEventIds)) state.rally.drawOnDropEventIds = [];
          state.rally.drawOnDropEventIds.push(card.uniqueId);
          break;
        }
        case 'mill_opp_event_chars': {
          let dropped = 0;
          const keep = [];
          for (const ev of state.events[opp]) {
            if (ev.type === 'character') {
              state.drops[opp].push(ev);
              dropped++;
            } else {
              keep.push(ev);
            }
          }
          state.events[opp] = keep;
          if (dropped > 0) this.log(state, `Bỏ ${dropped} thẻ nhân vật từ Khu Sự kiện đối thủ vào Khu bỏ bài.`);
          if (dropped >= (eff.bonusBuffIfCountGe || 2)) {
            const target = this.findBuffTarget(state, player, card.uniqueId, 'active_ally', null, null, eff.bonusStat || 'attack');
            if (target) {
              target.turnBuffs[eff.bonusStat || 'attack'] = (target.turnBuffs[eff.bonusStat || 'attack'] || 0) + (eff.bonusAmount || 1);
            }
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
            if (eff.excludeName && c.name === eff.excludeName) return false;
            if (eff.school && !this.matchesSchool(c, eff.school)) return false;
            if (eff.grade && !this.matchesGrade(c, eff.grade)) return false;
            if (eff.vanillaOnly && (c.skill || c.skillVi)) return false;
            if (eff.cardType) return c.type === eff.cardType;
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
            onResolve: {
              type: 'pick_cards_effect',
              op: 'recover_drop',
              distinctNames: Boolean(eff.distinctNames),
              discardAfterIfAdded: eff.discardAfterIfAdded || 0,
              discardAfterCount: eff.discardAfterCount || 0,
              cardName: this.getDisplayName(card),
              cardArtwork: card.artwork,
            },
          });
          break;
        }
        case 'recover_event': {
          const normTitle = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
          const cands = state.events[player].filter((c) => {
            if (eff.cardType && c.type !== eff.cardType) return false;
            if (eff.school && !this.matchesSchool(c, eff.school)) return false;
            if (eff.pos && !this.matchesPos(c, eff.pos)) return false;
            if (eff.cardName && normTitle(c.name) !== normTitle(eff.cardName)) return false;
            if (Array.isArray(eff.names) && eff.names.length > 0 && !eff.names.some((n) => normTitle(c.name) === normTitle(n))) return false;
            if (eff.excludeCardNo && String(c.cardNo || '').replace(/-EN$/, '') === eff.excludeCardNo) return false;
            if (eff.onlyPhase) {
              const d = this.skillMap.get(c.cardId);
              const phs = d?.trigger?.phases || [];
              if (phs.length !== 1 || phs[0] !== eff.onlyPhase) return false;
            }
            return true;
          });
          if (cands.length > 0) {
            const maxPick = Math.min(eff.count || 1, cands.length);
            this.pushPrompt(state, {
              id: uid(),
              kind: 'selectCards',
              player,
              cardName: this.getDisplayName(card),
              cardArtwork: card.artwork,
              text: `Chọn tối đa ${maxPick} lá từ Khu Sự kiện thêm lên tay:`,
              sourceLabel: 'Khu Sự kiện',
              candidates: cands,
              min: 0,
              max: maxPick,
              onResolve: {
                type: 'pick_cards_effect',
                op: 'recover_event',
                bottomAfterIfAdded: eff.bottomAfterIfAdded || 0,
                discardAfterIfAdded: eff.discardAfterIfAdded || 0,
                cardName: this.getDisplayName(card),
                cardArtwork: card.artwork,
              },
            });
          }
          break;
        }
        case 'recover_guts': {
          if (eff.sameArea) {
            const areaDefs = [
              { zone: 'serve', label: 'Giao bóng' },
              { zone: 'block', label: 'Chặn bóng' },
              { zone: 'receive', label: 'Đỡ bóng' },
              { zone: 'set', label: 'Chuyền bóng' },
              { zone: 'attack', label: 'Đập bóng' },
            ];
            const cardSchools = (c) => {
              const list = Array.isArray(c.schools) && c.schools.length > 0 ? c.schools : (c.school ? [c.school] : []);
              return list.filter(Boolean);
            };
            const areaTabs = areaDefs.map(({ zone: z, label }) => {
              const list = (state.guts[player][z] || []).filter((c) => !eff.school || this.matchesSchool(c, eff.school));
              let eligibleIds = list.map((c) => c.uniqueId);
              let hasValid = list.length >= eff.count;
              if (eff.sameSchool) {
                const counts = new Map();
                for (const c of list) {
                  for (const sc of cardSchools(c)) counts.set(sc, (counts.get(sc) || 0) + 1);
                }
                const validSchools = new Set([...counts.entries()].filter(([, n]) => n >= eff.count).map(([sc]) => sc));
                eligibleIds = list.filter((c) => cardSchools(c).some((sc) => validSchools.has(sc))).map((c) => c.uniqueId);
                hasValid = validSchools.size > 0;
              } else if (eff.distinctNames) {
                const uniqueNames = new Set(list.map((c) => this.getCardName(c)));
                hasValid = uniqueNames.size >= eff.count;
                eligibleIds = hasValid ? list.map((c) => c.uniqueId) : [];
              }
              return { zone: z, label, cards: list, eligibleIds, hasValid };
            });
            const hasAnyValid = areaTabs.some((t) => t.hasValid);
            const allCards = areaTabs.flatMap((t) => t.cards);
            this.pushPrompt(state, {
              id: uid(),
              kind: 'selectCards',
              mode: hasAnyValid ? 'pick' : 'inspect',
              player,
              cardName: card.name,
              cardArtwork: card.artwork,
              text: hasAnyValid
                ? (eff.sameSchool
                  ? `Chọn ${eff.count} lá Ý chí cùng trường trong cùng 1 khu vực thêm lên tay:`
                  : eff.distinctNames
                    ? `Chọn ${eff.count} lá Ý chí ${eff.school || ''} khác tên trong cùng 1 khu vực thêm lên tay:`.replace(/\s+/g, ' ')
                    : `Chọn ${eff.count} lá Ý chí trong cùng 1 khu vực thêm lên tay:`)
                : 'Không có khu vực nào đủ Ý chí thỏa điều kiện.',
              sourceLabel: 'Ý chí theo khu vực',
              candidates: allCards,
              areaTabs,
              sameArea: true,
              sameSchool: Boolean(eff.sameSchool),
              distinctNames: Boolean(eff.distinctNames),
              min: hasAnyValid ? eff.count : 0,
              max: hasAnyValid ? eff.count : 0,
              onResolve: { type: 'pick_cards_effect', op: 'recover_guts' },
            });
            break;
          }
          const avail = this.getAvailableGuts(state, player, 'court', zone)
            .map((x) => x.card)
            .filter((c) => (!eff.school || this.matchesSchool(c, eff.school)) && (!eff.grade || this.matchesGrade(c, eff.grade)));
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
          const evs = state.events[opp] || [];
          if (evs.length === 0) break;
          if (evs.length <= eff.count) {
            const removed = evs.splice(0, evs.length);
            state.drops[opp].push(...removed);
            this.log(state, `Bỏ ${removed.length} lá từ Khu Sự kiện của ${state.playerNames[opp]} vào Khu bỏ bài.`);
          } else {
            const hasFollowupLe2 = String(card.cardNo || '').startsWith('HV-P01-066');
            this.pushPrompt(state, {
              id: uid(),
              kind: 'selectCards',
              player,
              cardName: this.getDisplayName(card),
              cardArtwork: card.artwork,
              text: `Chọn tối đa ${eff.count} lá trong Khu Sự kiện của đối thủ để đưa vào Khu bỏ bài:`,
              sourceLabel: 'Khu Sự kiện đối thủ',
              candidates: [...evs],
              min: 0,
              max: eff.count,
              onResolve: {
                type: 'pick_cards_effect',
                op: 'mill_opp_event',
                targetPlayer: opp,
                ...(hasFollowupLe2 ? { bonusCardUniqueId: card.uniqueId, bonusIfOppEventLe: 2 } : {}),
              },
            });
          }
          break;
        }
        case 'mill_opp_guts': {
          const gList = state.guts[opp]?.[eff.zone] || [];
          if (gList.length === 0) break;
          if (gList.length <= eff.count) {
            const removed = gList.splice(0, gList.length);
            state.drops[opp].push(...removed);
            this.log(state, `Bỏ ${removed.length} Ý chí từ ${this.zoneLabelVi(eff.zone)} của ${state.playerNames[opp]} vào Khu bỏ bài.`);
          } else {
            this.pushPrompt(state, {
              id: uid(),
              kind: 'selectCards',
              player,
              cardName: this.getDisplayName(card),
              cardArtwork: card.artwork,
              text: `Chọn tối đa ${eff.count} Ý chí của đối thủ để đưa vào Khu bỏ bài:`,
              sourceLabel: 'Ý chí đối thủ',
              candidates: [...gList],
              min: 0,
              max: eff.count,
              onResolve: { type: 'pick_cards_effect', op: 'mill_opp_guts', targetPlayer: opp, targetZone: eff.zone },
            });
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
          if (state.incoming) {
            if (eff.onlyAttack && state.incoming.type !== 'attack') break;
            if (state.incoming.noReduce) {
              this.log(state, `Điểm Tấn công đang được bảo vệ, không thể bị giảm!`);
              break;
            }
            state.incoming.power = Math.max(0, state.incoming.power - eff.amount);
            this.log(state, `“${this.getDisplayName(card)}”: -${eff.amount} Công (còn ${state.incoming.power}đ).`);
          }
          break;
        }
        case 'apply_opp_debuffs': {
          const srcName = this.getDisplayName(card);
          for (const d of eff.debuffs) {
            state.pendingDebuffs[opp].push({ ...d, sourceName: srcName, fromPlayer: player });
            this.log(state, `“${srcName}” áp hiệu ứng lượt sau: ${d.label}.`);
          }
          break;
        }
        case 'keyword': {
          const kw = eff.keyword;
          const srcName = this.getDisplayName(card);
          if (kw === 'stuffed') {
            if (this.hasDebuff(state, player, 'nullify_stuffed')) {
              this.log(state, `[Chặn đứng] bị vô hiệu hóa trong lượt này!`);
              break;
            }
            state.rally.stuffedValue = Math.max(state.rally.stuffedValue || 0, eff.value);
            this.log(state, `“${srcName}” kích hoạt [Chặn đứng (${eff.value})]!`);
          } else if (kw === 'deflection') {
            if (this.hasDebuff(state, player, 'nullify_deflection')) {
              this.log(state, `[Chạm tay chặn] bị vô hiệu hóa trong lượt này!`);
              break;
            }
            state.rally.deflectionTotal += eff.value;
            this.log(state, `“${srcName}” kích hoạt [Chạm tay chặn (${eff.value})]!`);
          } else if (kw === 'feint') {
            state.rally.feintValue = eff.value;
            this.log(state, `“${srcName}” kích hoạt [Bỏ nhỏ (${eff.value})] - không thể Chặn!`);
          } else if (kw === 'setter_dump') {
            state.rally.setterDumpValue = eff.value;
            this.log(state, `“${srcName}” kích hoạt [Chuyền hai bỏ nhỏ (${eff.value})]!`);
          } else if (kw === 'block_out') {
            state.rally.blockOutValue = eff.value;
            state.pendingDebuffs[opp].push({
              type: 'block_out',
              amount: eff.value,
              label: `[Đập chạm tay ra ngoài (${eff.value})]`,
              sourceName: srcName,
              fromPlayer: player,
            });
            this.log(state, `“${srcName}” kích hoạt [Đập chạm tay ra ngoài (${eff.value})]!`);
          } else if (kw === 'a_pass') {
            state.rally.bonusOffense += eff.value;
            this.log(state, `“${srcName}” kích hoạt [Bước một chuẩn (${eff.value})] (+${eff.value} Công)!`);
          } else if (kw === 'sync_attack') {
            const atk = state.zones[player].attack;
            if (atk) {
              atk.turnBuffs.attack = (atk.turnBuffs.attack || 0) + eff.value;
              this.log(state, `“${srcName}” kích hoạt [Tấn công đồng loạt (${eff.value})]: “${this.getCardName(atk)}” +${eff.value} điểm Đập!`);
            }
          }
          break;
        }
        case 'play_from_drop_to_zone': {
          const cands = state.drops[player].filter((c) => c.type === 'character' && (!eff.name || c.name === eff.name));
          if (cands.length === 0) break;
          const distinctIds = new Set(cands.map((c) => c.cardId));
          const placeDropChar = (ch) => {
            ch.turnBuffs = { serve: 0, block: 0, receive: 0, toss: 0, attack: 0 };
            ch.statOverrides = {};
            ch.effectiveName = ch.name;
            if (eff.enteredByName) ch.enteredBySkill = eff.enteredByName;
            this.placeCharacterOnCourt(state, player, ch, eff.zone || 'attack', true, false);
            if (eff.buffStat && eff.buffAmount) ch.turnBuffs[eff.buffStat] = (ch.turnBuffs[eff.buffStat] || 0) + eff.buffAmount;
            this.log(state, `Đưa “${this.getCardName(ch)}” từ Khu bỏ bài ra sân!`);
          };
          if (distinctIds.size <= 1) {
            const idx = state.drops[player].findIndex((c) => c.uniqueId === cands[0].uniqueId);
            if (idx !== -1) placeDropChar(state.drops[player].splice(idx, 1)[0]);
          } else {
            this.pushPrompt(state, {
              id: uid(),
              kind: 'selectCards',
              player,
              cardName: this.getDisplayName(card),
              cardArtwork: card.artwork,
              text: `Chọn 1 “${eff.name || 'nhân vật'}” từ Khu bỏ bài để đưa ra sân:`,
              sourceLabel: 'Khu bỏ bài',
              candidates: cands,
              min: 0,
              max: 1,
              onResolve: {
                type: 'pick_cards_effect',
                op: 'play_from_drop_to_zone',
                targetZone: eff.zone || 'attack',
                buffStat: eff.buffStat || null,
                buffAmount: eff.buffAmount || 0,
                enteredByName: eff.enteredByName || null,
              },
            });
          }
          break;
        }
        case 'play_from_guts_to_zone': {
          const zones = eff.fromZone === 'any' ? ['serve', 'receive', 'set', 'attack', 'block'] : [eff.fromZone || 'receive'];
          const cands = [];
          for (const gz of zones) {
            for (const c of state.guts[player][gz] || []) {
              if (c.type === 'character' && (!eff.name || c.name === eff.name)) cands.push(c);
            }
          }
          if (cands.length === 0) break;
          const distinctIds = new Set(cands.map((c) => c.cardId));
          if (distinctIds.size <= 1) {
            const pickId = cands[0].uniqueId;
            let found = null;
            for (const gz of zones) {
              const idx = (state.guts[player][gz] || []).findIndex((c) => c.uniqueId === pickId);
              if (idx !== -1) { found = state.guts[player][gz].splice(idx, 1)[0]; break; }
            }
            if (found) {
              found.turnBuffs = { serve: 0, block: 0, receive: 0, toss: 0, attack: 0 };
              found.statOverrides = {};
              found.effectiveName = found.name;
              this.placeCharacterOnCourt(state, player, found, eff.toZone || 'attack', true, false);
              if (eff.buffStat && eff.buffAmount) found.turnBuffs[eff.buffStat] = (found.turnBuffs[eff.buffStat] || 0) + eff.buffAmount;
              if (eff.setStat && eff.setValue !== undefined) found.statOverrides[eff.setStat] = eff.setValue;
              this.log(state, `Đưa Ý chí “${this.getCardName(found)}” ra sân!`);
            }
          } else {
            this.pushPrompt(state, {
              id: uid(),
              kind: 'selectCards',
              player,
              cardName: this.getDisplayName(card),
              cardArtwork: card.artwork,
              text: `Chọn 1 Ý chí “${eff.name || 'nhân vật'}” để đưa ra sân:`,
              sourceLabel: 'Ý chí trên sân',
              candidates: cands,
              min: 0,
              max: 1,
              onResolve: {
                type: 'pick_cards_effect',
                op: 'play_from_guts_to_zone',
                fromZones: zones,
                targetZone: eff.toZone || 'attack',
                buffStat: eff.buffStat || null,
                buffAmount: eff.buffAmount || 0,
                setStat: eff.setStat || null,
                setValue: eff.setValue,
              },
            });
          }
          break;
        }
        case 'play_side_blockers_from_drop': {
          const slots = ['block-left', 'block-right'];
          for (const targetName of eff.names || []) {
            const slot = slots.find((s) => !state.zones[player][s]);
            if (!slot) break;
            const idx = state.drops[player].findIndex((c) => c.type === 'character' && c.name === targetName);
            if (idx !== -1) {
              const ch = state.drops[player].splice(idx, 1)[0];
              ch.turnBuffs = { serve: 0, block: 0, receive: 0, toss: 0, attack: 0 };
              ch.statOverrides = {};
              ch.effectiveName = ch.name;
              if (eff.enteredByName) ch.enteredBySkill = eff.enteredByName;
              this.placeCharacterOnCourt(state, player, ch, slot, true, false);
              if (!state.rally.blockersPlayedThisTurn.includes(slot)) state.rally.blockersPlayedThisTurn.push(slot);
            }
          }
          break;
        }
        case 'buff_by_paid_stat_sum': {
          const target = this.findBuffTarget(state, player, card.uniqueId, eff.target || 'self', null, null, eff.stat);
          const sum = (execCtx.paidCards || []).reduce((acc, pc) => acc + (Number(pc[eff.sourceStat]) || 0), 0);
          if (target && sum > 0) {
            target.turnBuffs[eff.stat] = (target.turnBuffs[eff.stat] || 0) + sum;
            this.log(state, `“${this.getCardName(target)}” nhận +${sum} điểm ${this.statLabelVi(eff.stat)} từ tổng chỉ số Ý chí đã trả!`);
          }
          break;
        }
        case 'opp_discard_hand': {
          if (state.hands[opp].length > 0) {
            const cnt = Math.min(eff.count || 1, state.hands[opp].length);
            this.pushPrompt(state, {
              id: uid(),
              kind: 'selectCards',
              player: opp,
              cardName: this.getDisplayName(card),
              cardArtwork: card.artwork,
              text: `Kỹ năng “${this.getDisplayName(card)}”: Bạn phải bỏ ${cnt} lá trên tay.`,
              sourceLabel: 'Bài trên tay',
              candidates: [...state.hands[opp]],
              min: cnt,
              max: cnt,
              onResolve: { type: 'pick_cards_effect', op: 'discard_hand' },
            });
          }
          break;
        }
        case 'protect_covering_char_stats': {
          const cov = state.zones[player][zone];
          if (cov) cov.protectedStats = 'all';
          break;
        }
        case 'protect_school_stats_turn': {
          for (const ch of this.getCourtCharacters(state, player)) {
            if (!eff.school || this.matchesSchool(ch, eff.school)) ch.protectedStats = 'all';
          }
          break;
        }
        case 'move_self_to_zone': {
          const self = this.findCardInZones(state, player, card.uniqueId);
          if (self) {
            this.removeCardFromCourt(state, player, self.uniqueId);
            this.placeCharacterOnCourt(state, player, self, eff.zone || 'attack', true, false);
            if (eff.buffStat && eff.buffAmount) self.turnBuffs[eff.buffStat] = (self.turnBuffs[eff.buffStat] || 0) + eff.buffAmount;
          }
          break;
        }
        case 'ban_own_play_name_zone': {
          if (!Array.isArray(state.rally.bannedOwnPlays)) state.rally.bannedOwnPlays = [];
          state.rally.bannedOwnPlays.push({ name: eff.name, zone: eff.zone });
          break;
        }
        case 'mill_event_tiers': {
          const evCnt = (execCtx.paidCards || []).filter((c) => c.type === 'event').length;
          let bonus = 0;
          for (const t of eff.tiers || []) {
            if (evCnt >= t.min) bonus += t.amount;
          }
          if (bonus > 0) {
            const target = this.findBuffTarget(state, player, card.uniqueId, eff.target || 'self', eff.school || null, null, eff.stat);
            if (target) {
              target.turnBuffs[eff.stat] = (target.turnBuffs[eff.stat] || 0) + bonus;
              this.log(state, `Bỏ bộ bài gặp ${evCnt} Sự kiện -> “${this.getCardName(target)}” nhận +${bonus} điểm ${this.statLabelVi(eff.stat)}!`);
            }
          }
          if (eff.drawIfGe && evCnt >= eff.drawIfGe) {
            this.drawCards(state, player, eff.drawCount || 1);
          }
          break;
        }
        case 'mill_event_feint': {
          const evCnt = (execCtx.paidCards || []).filter((c) => c.type === 'event').length;
          if (evCnt >= 2) {
            state.rally.feintValue = eff.ge2;
            this.log(state, `Bỏ bộ bài gặp ${evCnt} Sự kiện -> Kích hoạt [Bỏ nhỏ (${eff.ge2})]!`);
          } else if (evCnt === 1) {
            state.rally.feintValue = eff.exact1;
            this.log(state, `Bỏ bộ bài gặp 1 Sự kiện -> Kích hoạt [Bỏ nhỏ (${eff.exact1})]!`);
          }
          break;
        }
        case 'mill_school_keyword': {
          const ok = (execCtx.paidCards || []).some((c) => !eff.school || this.matchesSchool(c, eff.school));
          if (ok) {
            this.executeEffects(state, player, card, zone, [{ type: 'keyword', keyword: eff.keyword, value: eff.value }], false);
          }
          break;
        }
        case 'mill_top_recover': {
          const milled = [];
          for (let i = 0; i < (eff.count || 2) && state.decks[player].length > 0; i++) {
            const mc = state.decks[player].pop();
            state.drops[player].push(mc);
            milled.push(mc);
          }
          const matches = milled.filter((c) => (!eff.school || this.matchesSchool(c, eff.school)) && (!eff.grade || this.matchesGrade(c, eff.grade)));
          if (matches.length === 0) break;
          const distinctIds = new Set(matches.map((c) => c.cardId));
          if (distinctIds.size <= 1) {
            const match = matches[0];
            const dIdx = state.drops[player].findIndex((c) => c.uniqueId === match.uniqueId);
            if (dIdx !== -1 && !this.isDrawPhaseAddBlocked(state, player)) {
              state.hands[player].push(state.drops[player].splice(dIdx, 1)[0]);
              this.onNonDrawCardAdded(state, player);
              this.log(state, `Lấy “${this.getDisplayName(match)}” từ các lá vừa bỏ về tay.`);
            }
          } else {
            this.pushPrompt(state, {
              id: uid(),
              kind: 'selectCards',
              player,
              cardName: this.getDisplayName(card),
              cardArtwork: card.artwork,
              text: 'Chọn tối đa 1 lá vừa đưa vào Khu bỏ bài để thêm lên tay:',
              sourceLabel: 'Bài vừa lật vào Khu bỏ bài',
              candidates: matches,
              min: 0,
              max: 1,
              onResolve: { type: 'pick_cards_effect', op: 'recover_drop' },
            });
          }
          break;
        }
        case 'recover_event_or_drop': {
          const evCands = state.events[player].filter((c) => (!eff.school || this.matchesSchool(c, eff.school)) && (!eff.cardType || c.type === eff.cardType));
          const drCands = state.drops[player].filter((c) => (!eff.school || this.matchesSchool(c, eff.school)) && (!eff.cardType || c.type === eff.cardType));
          const allCands = [...evCands, ...drCands];
          if (allCands.length === 0) break;
          const areaTabs = [
            { zone: 'event', label: 'Khu Sự kiện', cards: evCands, eligibleIds: evCands.map((c) => c.uniqueId), hasValid: evCands.length > 0 },
            { zone: 'drop', label: 'Khu bỏ bài', cards: drCands, eligibleIds: drCands.map((c) => c.uniqueId), hasValid: drCands.length > 0 },
          ];
          this.pushPrompt(state, {
            id: uid(),
            kind: 'selectCards',
            player,
            cardName: this.getDisplayName(card),
            cardArtwork: card.artwork,
            text: 'Chọn tối đa 1 lá từ Khu Sự kiện hoặc Khu bỏ bài để thêm lên tay:',
            sourceLabel: 'Khu Sự kiện / Khu bỏ bài',
            candidates: allCands,
            areaTabs,
            sameArea: false,
            min: 0,
            max: 1,
            onResolve: {
              type: 'pick_cards_effect',
              op: 'recover_event_or_drop',
              discardAfterIfAdded: eff.discardAfterIfAdded || 0,
              cardName: this.getDisplayName(card),
              cardArtwork: card.artwork,
            },
          });
          break;
        }
        case 'swap_hand_with_guts': {
          const gutsArea = eff.gutsArea || 'attack';
          const hCands = state.hands[player].filter((c) => (!eff.school || this.matchesSchool(c, eff.school)) && (!eff.cardType || c.type === eff.cardType));
          const gCands = (state.guts[player][gutsArea] || []).filter((c) => !eff.school || this.matchesSchool(c, eff.school));
          if (hCands.length === 0 || gCands.length === 0) break;
          if (new Set(hCands.map((c) => c.cardId)).size <= 1 && new Set(gCands.map((c) => c.cardId)).size <= 1) {
            const hIdx = state.hands[player].findIndex((c) => c.uniqueId === hCands[0].uniqueId);
            const gList = state.guts[player][gutsArea];
            const gIdx = gList.findIndex((c) => c.uniqueId === gCands[0].uniqueId);
            if (hIdx !== -1 && gIdx !== -1) {
              const hCard = state.hands[player][hIdx];
              const gCard = gList[gIdx];
              state.hands[player][hIdx] = gCard;
              gList[gIdx] = hCard;
              this.log(state, `Hoán đổi “${this.getDisplayName(hCard)}” trên tay với Ý chí “${this.getDisplayName(gCard)}”.`);
            }
          } else if (new Set(hCands.map((c) => c.cardId)).size <= 1) {
            this.pushPrompt(state, {
              id: uid(),
              kind: 'selectCards',
              player,
              cardName: this.getDisplayName(card),
              cardArtwork: card.artwork,
              text: 'Chọn 1 lá Ý chí để đổi lên tay:',
              sourceLabel: 'Ý chí hợp lệ',
              candidates: gCands,
              min: 1,
              max: 1,
              onResolve: { type: 'pick_cards_effect', op: 'swap_hand_guts_step2', handUniqueId: hCands[0].uniqueId, gutsArea },
            });
          } else {
            this.pushPrompt(state, {
              id: uid(),
              kind: 'selectCards',
              player,
              cardName: this.getDisplayName(card),
              cardArtwork: card.artwork,
              text: 'Bước 1/2 - Chọn 1 lá trên tay để đặt vào Ý chí:',
              sourceLabel: 'Bài trên tay',
              candidates: hCands,
              min: 1,
              max: 1,
              onResolve: {
                type: 'pick_cards_effect',
                op: 'swap_hand_guts_step1',
                gutsArea,
                school: eff.school || null,
                cardName: this.getDisplayName(card),
                cardArtwork: card.artwork,
              },
            });
          }
          break;
        }
        case 'drop_to_deck_bottom': {
          const cands = state.drops[player].filter((c) =>
            (!eff.school || this.matchesSchool(c, eff.school))
            && (!eff.cardType || c.type === eff.cardType)
            && (!eff.excludeName || this.getCardName(c) !== eff.excludeName),
          );
          if (cands.length === 0) break;
          if (new Set(cands.map((c) => c.cardId)).size <= 1) {
            const idx = state.drops[player].findIndex((c) => c.uniqueId === cands[0].uniqueId);
            if (idx !== -1) {
              const c = state.drops[player].splice(idx, 1)[0];
              state.decks[player].unshift(c);
              this.log(state, `Đặt “${this.getDisplayName(c)}” từ Khu bỏ bài xuống đáy bộ bài.`);
            }
          } else {
            this.pushPrompt(state, {
              id: uid(),
              kind: 'selectCards',
              player,
              cardName: this.getDisplayName(card),
              cardArtwork: card.artwork,
              text: 'Chọn 1 lá từ Khu bỏ bài để đặt xuống đáy Bộ bài:',
              sourceLabel: 'Khu bỏ bài',
              candidates: cands,
              min: 1,
              max: 1,
              onResolve: { type: 'pick_cards_effect', op: 'drop_to_deck_bottom' },
            });
          }
          break;
        }
        case 'drop_opp_guts_by_name': {
          let dropped = 0;
          for (const gz of ['serve', 'receive', 'set', 'attack', 'block']) {
            const list = state.guts[opp][gz] || [];
            for (let i = list.length - 1; i >= 0 && dropped < (eff.max || 3); i--) {
              if (this.getCardName(list[i]) === eff.name) {
                state.drops[opp].push(list.splice(i, 1)[0]);
                dropped++;
              }
            }
          }
          if (dropped > 0) this.log(state, `Bỏ ${dropped} lá Ý chí “${eff.name}” của đối thủ vào Khu bỏ bài!`);
          break;
        }
        case 'drop_to_event': {
          const cands = state.drops[player].filter((c) => (!eff.school || this.matchesSchool(c, eff.school)) && (!eff.cardType || c.type === eff.cardType));
          if (cands.length === 0) break;
          if (new Set(cands.map((c) => c.cardId)).size <= 1) {
            const idx = state.drops[player].findIndex((c) => c.uniqueId === cands[0].uniqueId);
            if (idx !== -1) {
              const c = state.drops[player].splice(idx, 1)[0];
              state.events[player].push(c);
              this.log(state, `Đặt “${this.getDisplayName(c)}” từ Khu bỏ bài vào Khu Sự kiện.`);
            }
          } else {
            this.pushPrompt(state, {
              id: uid(),
              kind: 'selectCards',
              player,
              cardName: this.getDisplayName(card),
              cardArtwork: card.artwork,
              text: 'Chọn 1 lá từ Khu bỏ bài để đặt vào Khu Sự kiện:',
              sourceLabel: 'Khu bỏ bài',
              candidates: cands,
              min: 1,
              max: 1,
              onResolve: { type: 'pick_cards_effect', op: 'drop_to_event' },
            });
          }
          break;
        }
        case 'swap_setter_from_hand': {
          const curSet = state.zones[player].set;
          if (curSet) {
            state.zones[player].set = null;
            curSet.turnBuffs = { serve: 0, block: 0, receive: 0, toss: 0, attack: 0 };
            curSet.statOverrides = {};
            state.hands[player].push(curSet);
          }
          const hIdx = state.hands[player].findIndex((c) => c.type === 'character' && c.name === eff.playName);
          if (hIdx !== -1) {
            const sub = state.hands[player].splice(hIdx, 1)[0];
            sub.turnBuffs = { serve: 0, block: 0, receive: 0, toss: 0, attack: 0 };
            sub.statOverrides = { toss: eff.setTossValue || 3 };
            sub.effectiveName = sub.name;
            this.placeCharacterOnCourt(state, player, sub, 'set', true, false);
            this.log(state, `Đổi Chuyền hai: đưa “${sub.name}” ra sân với điểm Chuyền = ${eff.setTossValue || 3}!`);
          }
          break;
        }
        case 'return_school_events_drop_to_deck': {
          const keepEv = [];
          for (const c of state.events[player]) {
            if (this.matchesSchool(c, eff.school)) state.decks[player].push(c);
            else keepEv.push(c);
          }
          state.events[player] = keepEv;
          const keepDr = [];
          for (const c of state.drops[player]) {
            if (this.matchesSchool(c, eff.school)) state.decks[player].push(c);
            else keepDr.push(c);
          }
          state.drops[player] = keepDr;
          state.decks[player] = shuffle(state.decks[player]);
          this.log(state, `Trả toàn bộ thẻ ${eff.school} từ Khu Sự kiện và Khu bỏ bài về Bộ bài và xáo lại!`);
          break;
        }
        case 'shuffle_deck': {
          state.decks[player] = shuffle(state.decks[player]);
          this.log(state, `${state.playerNames[player]} xáo lại bộ bài.`);
          break;
        }
        case 'opp_draw': {
          this.drawCards(state, opp, eff.count || 1);
          break;
        }
        case 'self_no_draw_phase_add': {
          state.rally.noDrawPhaseAdd = true;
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
      let addedCount = 0;
      const remaining = [];
      const idsToAdd = meta.addAll ? (meta.eligibleIds || []) : pickedIds;
      for (const c of meta.pool || []) {
        if (idsToAdd.includes(c.uniqueId) && !this.isDrawPhaseAddBlocked(state, player)) {
          state.hands[player].push(c);
          addedCount++;
          this.onNonDrawCardAdded(state, player);
          this.log(state, `${state.playerNames[player]} thêm “${this.getDisplayName(c)}” lên tay.`);
        } else {
          remaining.push(c);
        }
      }
      if (addedCount > 0 && meta.returnSelfIfAdded && meta.selfCardUniqueId && !this.isDrawPhaseAddBlocked(state, player)) {
        const evIdx = state.events[player].findIndex((c) => c.uniqueId === meta.selfCardUniqueId);
        if (evIdx !== -1) {
          const selfEv = state.events[player].splice(evIdx, 1)[0];
          state.hands[player].push(selfEv);
          this.onNonDrawCardAdded(state, player);
          this.log(state, `Trả “${this.getDisplayName(selfEv)}” trở về tay!`);
        }
      }
      this.queueOrderBottomOrPut(state, player, remaining, meta.cardName, meta.cardArtwork);
    } else if (meta.op === 'order_bottom') {
      const pool = meta.pool || [];
      const ordered = [];
      for (const id of pickedIds) {
        const hit = pool.find((c) => c.uniqueId === id);
        if (hit && !ordered.includes(hit)) ordered.push(hit);
      }
      for (const c of pool) {
        if (!ordered.includes(c)) ordered.push(c);
      }
      // ordered[0] = bottom-most card (index 0 of deck), ordered[1] = 2nd from bottom, etc.
      for (let i = ordered.length - 1; i >= 0; i--) {
        state.decks[player].unshift(ordered[i]);
      }
      this.log(state, `${state.playerNames[player]} xếp ${ordered.length} lá xuống đáy bộ bài.`);
    } else if (meta.op === 'peek_chained_step1') {
      const remaining = [];
      let addedFirst = false;
      for (const c of meta.pool || []) {
        if (pickedIds.includes(c.uniqueId) && !this.isDrawPhaseAddBlocked(state, player)) {
          state.hands[player].push(c);
          addedFirst = true;
          this.onNonDrawCardAdded(state, player);
          this.log(state, `${state.playerNames[player]} thêm “${this.getDisplayName(c)}” lên tay.`);
        } else {
          remaining.push(c);
        }
      }
      const ballBoys = addedFirst ? remaining.filter((c) => c.type === 'character' && this.matchesPos(c, 'Ball Boy')) : [];
      if (ballBoys.length > 0) {
        this.pushPrompt(state, {
          id: uid(),
          kind: 'selectCards',
          mode: 'peek',
          player,
          cardName: meta.cardName || 'Nhặt bóng',
          cardArtwork: meta.cardArtwork || '',
          text: '',
          sourceLabel: 'CHỌN NHẶT BÓNG (BALL BOY)',
          candidates: remaining,
          eligibleIds: ballBoys.map((c) => c.uniqueId),
          min: 0,
          max: 1,
          onResolve: { type: 'pick_cards_effect', op: 'peek_top_add', pool: remaining },
        });
      } else {
        this.queueOrderBottomOrPut(state, player, remaining, meta.cardName, meta.cardArtwork);
      }
    } else if (meta.op === 'recover_drop') {
      let addedCount = 0;
      const pickedNames = new Set();
      if (!this.isDrawPhaseAddBlocked(state, player)) {
        for (const id of pickedIds) {
          const idx = state.drops[player].findIndex((c) => c.uniqueId === id);
          if (idx !== -1) {
            const c = state.drops[player][idx];
            if (meta.distinctNames && pickedNames.has(c.name)) continue;
            pickedNames.add(c.name);
            state.drops[player].splice(idx, 1);
            state.hands[player].push(c);
            addedCount++;
            this.onNonDrawCardAdded(state, player);
            this.log(state, `Thu hồi “${this.getDisplayName(c)}” từ Khu bỏ bài lên tay.`);
          }
        }
      }
      const needDiscard = (meta.discardAfterIfAdded && addedCount > 0) ? meta.discardAfterIfAdded : (meta.discardAfterCount || 0);
      if (needDiscard > 0 && state.hands[player].length > 0) {
        const n = Math.min(needDiscard, state.hands[player].length);
        this.pushPrompt(state, {
          id: uid(),
          kind: 'selectCards',
          player,
          cardName: meta.cardName || 'Bỏ bài',
          cardArtwork: meta.cardArtwork || '',
          text: `Chọn ${n} lá trên tay để bỏ.`,
          sourceLabel: 'Bài trên tay',
          candidates: [...state.hands[player]],
          min: n,
          max: n,
          onResolve: { type: 'pick_cards_effect', op: 'discard_hand' },
        });
      }
    } else if (meta.op === 'recover_event') {
      let addedCount = 0;
      if (!this.isDrawPhaseAddBlocked(state, player)) {
        for (const id of pickedIds) {
          const idx = state.events[player].findIndex((c) => c.uniqueId === id);
          if (idx !== -1) {
            state.hands[player].push(state.events[player].splice(idx, 1)[0]);
            addedCount++;
            this.onNonDrawCardAdded(state, player);
          }
        }
      }
      if (addedCount > 0 && meta.bottomAfterIfAdded > 0 && state.hands[player].length > 0) {
        const n = Math.min(meta.bottomAfterIfAdded, state.hands[player].length);
        this.pushPrompt(state, {
          id: uid(),
          kind: 'selectCards',
          player,
          cardName: meta.cardName || 'Đặt xuống đáy Bộ bài',
          cardArtwork: meta.cardArtwork || '',
          text: `Chọn ${n} lá trên tay để đặt xuống đáy Bộ bài:`,
          sourceLabel: 'Bài trên tay',
          candidates: [...state.hands[player]],
          min: n,
          max: n,
          onResolve: { type: 'pick_cards_effect', op: 'hand_to_deck_bottom' },
        });
      }
      if (addedCount > 0 && meta.discardAfterIfAdded > 0 && state.hands[player].length > 0) {
        const n = Math.min(meta.discardAfterIfAdded, state.hands[player].length);
        this.pushPrompt(state, {
          id: uid(),
          kind: 'selectCards',
          player,
          cardName: meta.cardName || 'Bỏ bài trên tay',
          cardArtwork: meta.cardArtwork || '',
          text: `Chọn ${n} lá trên tay để bỏ:`,
          sourceLabel: 'Bài trên tay',
          candidates: [...state.hands[player]],
          min: n,
          max: n,
          onResolve: { type: 'pick_cards_effect', op: 'discard_hand' },
        });
      }
    } else if (meta.op === 'mill_opp_event') {
      const oppP = meta.targetPlayer || (player === 1 ? 2 : 1);
      let removedCount = 0;
      for (const id of pickedIds) {
        const idx = (state.events[oppP] || []).findIndex((c) => c.uniqueId === id);
        if (idx !== -1) {
          state.drops[oppP].push(state.events[oppP].splice(idx, 1)[0]);
          removedCount++;
        }
      }
      if (removedCount > 0) {
        this.log(state, `Bỏ ${removedCount} lá từ Khu Sự kiện của ${state.playerNames[oppP]} vào Khu bỏ bài.`);
      }
      if (meta.bonusCardUniqueId && meta.bonusIfOppEventLe !== undefined && (state.events[oppP]?.length || 0) <= meta.bonusIfOppEventLe) {
        const selfCard = this.findCardInZones(state, player, meta.bonusCardUniqueId);
        if (selfCard) {
          selfCard.turnBuffs.attack = (selfCard.turnBuffs.attack || 0) + 1;
          this.log(state, `Khu Sự kiện đối thủ còn ≤ ${meta.bonusIfOppEventLe} lá: “${this.getCardName(selfCard)}” nhận thêm +1 điểm Đập!`);
        }
      }
    } else if (meta.op === 'mill_opp_guts') {
      const oppP = meta.targetPlayer || (player === 1 ? 2 : 1);
      const gz = meta.targetZone || 'receive';
      let removedCount = 0;
      for (const id of pickedIds) {
        const idx = (state.guts[oppP]?.[gz] || []).findIndex((c) => c.uniqueId === id);
        if (idx !== -1) {
          state.drops[oppP].push(state.guts[oppP][gz].splice(idx, 1)[0]);
          removedCount++;
        }
      }
      if (removedCount > 0) {
        this.log(state, `Bỏ ${removedCount} Ý chí của ${state.playerNames[oppP]} vào Khu bỏ bài.`);
      }
    } else if (meta.op === 'recover_event_or_drop') {
      let addedCount = 0;
      if (!this.isDrawPhaseAddBlocked(state, player)) {
        for (const id of pickedIds) {
          const evIdx = state.events[player].findIndex((c) => c.uniqueId === id);
          if (evIdx !== -1) {
            const c = state.events[player].splice(evIdx, 1)[0];
            state.hands[player].push(c);
            addedCount++;
            this.onNonDrawCardAdded(state, player);
            this.log(state, `Lấy “${this.getDisplayName(c)}” từ Khu Sự kiện về tay.`);
            continue;
          }
          const drIdx = state.drops[player].findIndex((c) => c.uniqueId === id);
          if (drIdx !== -1) {
            const c = state.drops[player].splice(drIdx, 1)[0];
            state.hands[player].push(c);
            addedCount++;
            this.onNonDrawCardAdded(state, player);
            this.log(state, `Lấy “${this.getDisplayName(c)}” từ Khu bỏ bài về tay.`);
          }
        }
      }
      if (addedCount > 0 && meta.discardAfterIfAdded > 0 && state.hands[player].length > 0) {
        const n = Math.min(meta.discardAfterIfAdded, state.hands[player].length);
        this.pushPrompt(state, {
          id: uid(),
          kind: 'selectCards',
          player,
          cardName: meta.cardName || 'Bỏ bài trên tay',
          cardArtwork: meta.cardArtwork || '',
          text: `Chọn ${n} lá trên tay để bỏ.`,
          sourceLabel: 'Bài trên tay',
          candidates: [...state.hands[player]],
          min: n,
          max: n,
          onResolve: { type: 'pick_cards_effect', op: 'discard_hand' },
        });
      }
    } else if (meta.op === 'play_from_drop_to_zone') {
      const id = pickedIds[0];
      const idx = state.drops[player].findIndex((c) => c.uniqueId === id);
      if (idx !== -1) {
        const ch = state.drops[player].splice(idx, 1)[0];
        ch.turnBuffs = { serve: 0, block: 0, receive: 0, toss: 0, attack: 0 };
        ch.statOverrides = {};
        ch.effectiveName = ch.name;
        if (meta.enteredByName) ch.enteredBySkill = meta.enteredByName;
        this.placeCharacterOnCourt(state, player, ch, meta.targetZone || 'attack', true, false);
        if (meta.buffStat && meta.buffAmount) ch.turnBuffs[meta.buffStat] = (ch.turnBuffs[meta.buffStat] || 0) + meta.buffAmount;
        this.log(state, `Đưa “${this.getCardName(ch)}” từ Khu bỏ bài ra sân!`);
      }
    } else if (meta.op === 'play_from_guts_to_zone') {
      const id = pickedIds[0];
      const zones = meta.fromZones || ['serve', 'receive', 'set', 'attack', 'block'];
      let found = null;
      for (const gz of zones) {
        const idx = (state.guts[player][gz] || []).findIndex((c) => c.uniqueId === id);
        if (idx !== -1) { found = state.guts[player][gz].splice(idx, 1)[0]; break; }
      }
      if (found) {
        found.turnBuffs = { serve: 0, block: 0, receive: 0, toss: 0, attack: 0 };
        found.statOverrides = {};
        found.effectiveName = found.name;
        this.placeCharacterOnCourt(state, player, found, meta.targetZone || 'attack', true, false);
        if (meta.buffStat && meta.buffAmount) found.turnBuffs[meta.buffStat] = (found.turnBuffs[meta.buffStat] || 0) + meta.buffAmount;
        if (meta.setStat && meta.setValue !== undefined) found.statOverrides[meta.setStat] = meta.setValue;
        this.log(state, `Đưa Ý chí “${this.getCardName(found)}” ra sân!`);
      }
    } else if (meta.op === 'swap_hand_guts_step1') {
      const hId = pickedIds[0];
      const gList = (state.guts[player][meta.gutsArea || 'attack'] || []).filter((c) => !meta.school || this.matchesSchool(c, meta.school));
      if (hId && gList.length > 0) {
        if (new Set(gList.map((c) => c.cardId)).size <= 1) {
          this.commitEffectCardPick(state, player, { op: 'swap_hand_guts_step2', handUniqueId: hId, gutsArea: meta.gutsArea }, [gList[0].uniqueId]);
        } else {
          this.pushPrompt(state, {
            id: uid(),
            kind: 'selectCards',
            player,
            cardName: meta.cardName || 'Hoán đổi Ý chí',
            cardArtwork: meta.cardArtwork || '',
            text: 'Bước 2/2 - Chọn 1 lá Ý chí để đổi lên tay:',
            sourceLabel: 'Ý chí hợp lệ',
            candidates: gList,
            min: 1,
            max: 1,
            onResolve: { type: 'pick_cards_effect', op: 'swap_hand_guts_step2', handUniqueId: hId, gutsArea: meta.gutsArea },
          });
        }
      }
    } else if (meta.op === 'swap_hand_guts_step2') {
      const gId = pickedIds[0];
      const hIdx = state.hands[player].findIndex((c) => c.uniqueId === meta.handUniqueId);
      const gList = state.guts[player][meta.gutsArea || 'attack'] || [];
      const gIdx = gList.findIndex((c) => c.uniqueId === gId);
      if (hIdx !== -1 && gIdx !== -1) {
        const hCard = state.hands[player][hIdx];
        const gCard = gList[gIdx];
        state.hands[player][hIdx] = gCard;
        gList[gIdx] = hCard;
        this.log(state, `Hoán đổi “${this.getDisplayName(hCard)}” trên tay với Ý chí “${this.getDisplayName(gCard)}”.`);
      }
    } else if (meta.op === 'drop_to_deck_bottom') {
      const idx = state.drops[player].findIndex((c) => c.uniqueId === pickedIds[0]);
      if (idx !== -1) {
        const c = state.drops[player].splice(idx, 1)[0];
        state.decks[player].unshift(c);
        this.log(state, `Đặt “${this.getDisplayName(c)}” từ Khu bỏ bài xuống đáy bộ bài.`);
      }
    } else if (meta.op === 'drop_to_event') {
      const idx = state.drops[player].findIndex((c) => c.uniqueId === pickedIds[0]);
      if (idx !== -1) {
        const c = state.drops[player].splice(idx, 1)[0];
        state.events[player].push(c);
        this.log(state, `Đặt “${this.getDisplayName(c)}” từ Khu bỏ bài vào Khu Sự kiện.`);
      }
    } else if (meta.op === 'hand_to_deck_bottom') {
      for (const id of pickedIds) {
        const idx = state.hands[player].findIndex((c) => c.uniqueId === id);
        if (idx !== -1) {
          const c = state.hands[player].splice(idx, 1)[0];
          state.decks[player].unshift(c);
        }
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
      let addedCount = 0;
      if (!this.isDrawPhaseAddBlocked(state, player)) {
        for (const id of pickedIds) {
          for (const z of ['serve', 'receive', 'set', 'attack', 'block']) {
            const idx = (state.guts[player][z] || []).findIndex((c) => c.uniqueId === id);
            if (idx !== -1) {
              state.hands[player].push(state.guts[player][z].splice(idx, 1)[0]);
              addedCount++;
              this.onNonDrawCardAdded(state, player);
              break;
            }
          }
        }
      }
      if (addedCount > 0 && meta.dropToDeckBottomSchool) {
        const dIdx = state.drops[player].findIndex((c) => c.type === 'character' && this.matchesSchool(c, meta.dropToDeckBottomSchool));
        if (dIdx !== -1) {
          const moved = state.drops[player].splice(dIdx, 1)[0];
          state.decks[player].unshift(moved);
          this.log(state, `Đặt “${this.getDisplayName(moved)}” từ Khu bỏ bài xuống đáy bộ bài.`);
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
    if (branch?.onlyInPhase && phase !== branch.onlyInPhase) return false;
    if (Array.isArray(branch?.conds) && branch.conds.length > 0) {
      if (!this.checkConditions(state, player, branch.conds)) return false;
    }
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
      (!school || this.matchesSchool(c, school)) &&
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

  promoteTopGuts(state, player, zoneKey) {
    if (zoneKey === 'block-left' || zoneKey === 'block-right') {
      state.zones[player][zoneKey] = null;
      return;
    }
    const gutsKey = zoneKey === 'block-center' ? 'block' : zoneKey;
    const pile = state.guts[player]?.[gutsKey];
    if (Array.isArray(pile) && pile.length > 0) {
      const top = pile.pop();
      top.turnBuffs = { serve: 0, block: 0, receive: 0, toss: 0, attack: 0 };
      top.statOverrides = {};
      top.effectiveName = top.name;
      top.protectedStats = null;
      top.enteredByBackAttack = false;
      state.zones[player][zoneKey] = top;
    } else {
      state.zones[player][zoneKey] = null;
    }
  }

  removeCardFromCourt(state, player, uniqueId) {
    for (const z of Object.keys(state.zones[player])) {
      if (state.zones[player][z]?.uniqueId === uniqueId) {
        this.promoteTopGuts(state, player, z);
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

  queueOrderBottomOrPut(state, player, remaining, cardName = '', cardArtwork = '') {
    if (!remaining || remaining.length === 0) return;
    if (remaining.length === 1) {
      state.decks[player].unshift(remaining[0]);
      return;
    }
    this.pushPrompt(state, {
      id: uid(),
      kind: 'selectCards',
      mode: 'order_bottom',
      player,
      cardName: cardName || 'Xếp đáy bộ bài',
      cardArtwork: cardArtwork || '',
      text: 'Chọn lá đặt ở vị trí cuối cùng (đáy bộ bài).',
      sourceLabel: 'Xếp xuống đáy bộ bài',
      candidates: remaining,
      min: remaining.length,
      max: remaining.length,
      onResolve: { type: 'pick_cards_effect', op: 'order_bottom', pool: remaining },
    });
  }

  isDrawPhaseAddBlocked(state, player) {
    if (state.phase !== 'draw') return false;
    if (player === state.turnPlayer && state.rally?.noDrawPhaseAdd) return true;
    return this.hasDebuff(state, player, 'no_draw_phase_add');
  }

  onNonDrawCardAdded(state, player) {
    const opp = player === 1 ? 2 : 1;
    const debuffs = state.activeDebuffs[player] || [];
    for (const d of debuffs) {
      if (d.type === 'mill_on_non_draw_add') {
        const n = d.count || 3;
        let milled = 0;
        for (let i = 0; i < n; i++) {
          if (state.decks[player].length === 0) break;
          state.drops[player].push(state.decks[player].pop());
          milled++;
        }
        if (milled > 0) {
          this.log(state, `${state.playerNames[player]} bị bỏ ${milled} lá trên cùng bộ bài (${d.label || 'Thêm bài ngoài rút'}).`);
        }
      } else if (d.type === 'draw_on_non_draw_add') {
        const n = d.count || 1;
        this.drawCards(state, opp, n);
        this.log(state, `${state.playerNames[opp]} rút ${n} lá (${d.label || 'Thêm bài ngoài rút'}).`);
      } else if (d.type === 'discard_on_non_draw_add' && state.hands[player].length > 0) {
        const n = Math.min(d.count || 1, state.hands[player].length);
        this.pushPrompt(state, {
          id: uid(),
          kind: 'selectCards',
          player,
          cardName: d.label || 'Bỏ bài trên tay',
          cardArtwork: '',
          text: `Hiệu ứng đối thủ: chọn ${n} lá trên tay để bỏ.`,
          sourceLabel: 'Bài trên tay',
          candidates: [...state.hands[player]],
          min: n,
          max: n,
          onResolve: { type: 'pick_cards_effect', op: 'discard_hand' },
        });
      }
    }
  }

  drawCards(state, player, count) {
    if (this.isDrawPhaseAddBlocked(state, player)) {
      this.log(state, `${state.playerNames[player]} không thể thêm bài lên tay trong Pha Rút bài này!`);
      return;
    }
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
