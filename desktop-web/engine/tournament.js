/**
 * HAIKYU!! VOBACA!! BREAK — 8-Team Single-Elimination Knockout Tournament Engine
 * Progressive difficulty bracket:
 *   Quarterfinal (Vòng 1): Player vs Tier C Bot
 *   Semifinal    (Vòng 2): Player vs Tier A / B Bot
 *   Final        (Chung kết): Player vs Tier S Championship Boss
 *   Third-Place  (Tranh Hạng Ba): If Player loses Semifinal, plays SF2 loser for 3rd Place!
 */

import { pickRandomBotDeck, getBotDeckById } from './bot-decks.js';

export const TOURNAMENT_STORAGE_KEY = 'vobaca_tournament_v1';

export const TOURNAMENT_PRIZES = {
  1: { place: 1, coins: 800, freePromoPack: true, title: 'VÔ ĐỊCH GIẢI ĐẤU!', badge: '🥇 GIẢI NHẤT' },
  2: { place: 2, coins: 450, freePromoPack: false, title: 'Á QUÂN GIẢI ĐẤU!', badge: '🥈 GIẢI NHÌ' },
  3: { place: 3, coins: 250, freePromoPack: false, title: 'HẠNG BA GIẢI ĐẤU!', badge: '🥉 GIẢI BA' },
  4: { place: 4, coins: 150, freePromoPack: false, title: 'HẠNG TƯ GIẢI ĐẤU', badge: 'TOP 4' },
  8: { place: 8, coins: 80, freePromoPack: false, title: 'DỪNG BƯỚC TỨ KẾT', badge: 'TOP 8' },
};

function makeBotEntry(slotId, deck) {
  return {
    id: slotId,
    isPlayer: false,
    name: deck.name,
    school: deck.school,
    tier: deck.tier,
    deckId: deck.id,
  };
}

function tierWeight(tier) {
  return { C: 1, B: 2.2, A: 3.8, S: 6.0 }[tier] || 1;
}

function simulateBotMatch(a, b) {
  const wa = tierWeight(a.tier);
  const wb = tierWeight(b.tier);
  return Math.random() < wa / (wa + wb) ? a : b;
}

export class TournamentManager {
  constructor(storage = null) {
    this.storage = storage || (typeof localStorage !== 'undefined' ? localStorage : null);
  }

  load() {
    if (!this.storage) return null;
    try {
      const raw = this.storage.getItem(TOURNAMENT_STORAGE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (!parsed || !parsed.qf || parsed.qf.length !== 4) return null;
      return parsed;
    } catch {
      return null;
    }
  }

  save(t) {
    if (!this.storage) return;
    try {
      if (!t) this.storage.removeItem(TOURNAMENT_STORAGE_KEY);
      else this.storage.setItem(TOURNAMENT_STORAGE_KEY, JSON.stringify(t));
    } catch {}
  }

  clear() {
    this.save(null);
  }

  createNew(playerName = 'Bạn') {
    const usedIds = [];
    const pick = (tier) => {
      const d = pickRandomBotDeck({ tier, excludeIds: usedIds });
      usedIds.push(d.id);
      return d;
    };

    const player = { id: 'player', isPlayer: true, name: playerName || 'Bạn', school: 'PLAYER', tier: 'P', deckId: null };

    // 7 distinct bots seeded so difficulty climbs cleanly each round:
    // QF0: Player vs Tier C
    // QF1: Tier B vs Tier A  -> Winner meets Player in SF0 (Tier A or strong Tier B!)
    // QF2: Tier B vs Tier A
    // QF3: Tier C vs Tier S  -> Tier S Boss rises to Final (and SF1 loser meets Player in 3rd-place if needed!)
    const b0 = makeBotEntry('bot_0', pick('C'));
    const b1 = makeBotEntry('bot_1', pick('B'));
    const b2 = makeBotEntry('bot_2', pick('A'));
    const b3 = makeBotEntry('bot_3', pick('B'));
    const b4 = makeBotEntry('bot_4', pick('A'));
    const b5 = makeBotEntry('bot_5', pick('C'));
    const b6 = makeBotEntry('bot_6', pick('S'));

    const t = {
      id: 'tour_' + Date.now().toString(36),
      stage: 'qf', // 'qf' | 'sf' | 'final' | 'third' | 'finished'
      playerName: player.name,
      qf: [
        { a: player, b: b0, winnerId: null },
        { a: b1, b: b2, winnerId: null },
        { a: b3, b: b4, winnerId: null },
        { a: b5, b: b6, winnerId: null },
      ],
      sf: [
        { a: null, b: null, winnerId: null },
        { a: null, b: null, winnerId: null },
      ],
      final: { a: null, b: null, winnerId: null },
      third: { a: null, b: null, winnerId: null },
      placement: null, // 1 | 2 | 3 | 4 | 8
      prizeClaimed: false,
      freePromoPending: false,
    };

    this.save(t);
    return t;
  }

  getStageLabel(stage) {
    return {
      qf: 'TỨ KẾT (VÒNG 1/3)',
      sf: 'BÁN KẾT (VÒNG 2/3)',
      final: 'CHUNG KẾT (VÒNG 3/3)',
      third: 'TRANH HẠNG BA',
      finished: 'KẾT THÚC GIẢI ĐẤU',
    }[stage] || 'ĐẤU GIẢI';
  }

  getCurrentPlayerOpponent(t) {
    if (!t || t.stage === 'finished') return null;
    let match = null;
    if (t.stage === 'qf') match = t.qf[0];
    else if (t.stage === 'sf') match = t.sf[0];
    else if (t.stage === 'final') match = t.final;
    else if (t.stage === 'third') match = t.third;
    if (!match || !match.a || !match.b) return null;
    const opp = match.a.isPlayer ? match.b : match.a;
    const deck = getBotDeckById(opp.deckId);
    return { ...opp, deck };
  }

  recordPlayerResult(t, playerWon) {
    if (!t || t.stage === 'finished') return { tournament: t, prize: null };

    if (t.stage === 'qf') {
      t.qf[0].winnerId = playerWon ? t.qf[0].a.id : t.qf[0].b.id;
      // Simulate QF1, QF2, QF3 (keep Tier S boss strong in QF3 so Final stays epic!)
      const w1 = simulateBotMatch(t.qf[1].a, t.qf[1].b);
      t.qf[1].winnerId = w1.id;
      const w2 = simulateBotMatch(t.qf[2].a, t.qf[2].b);
      t.qf[2].winnerId = w2.id;
      const w3 = t.qf[3].b; // Tier S seed advances cleanly over Tier C
      t.qf[3].winnerId = w3.id;

      t.sf[0].a = playerWon ? t.qf[0].a : t.qf[0].b;
      t.sf[0].b = w1;
      t.sf[1].a = w2;
      t.sf[1].b = w3;

      if (!playerWon) {
        // Player eliminated in QF -> finish remaining bot matches for complete bracket display
        const sf0W = simulateBotMatch(t.sf[0].a, t.sf[0].b);
        const sf1W = simulateBotMatch(t.sf[1].a, t.sf[1].b);
        t.sf[0].winnerId = sf0W.id;
        t.sf[1].winnerId = sf1W.id;
        t.final.a = sf0W;
        t.final.b = sf1W;
        t.final.winnerId = simulateBotMatch(sf0W, sf1W).id;
        t.stage = 'finished';
        t.placement = 8;
        this.save(t);
        return { tournament: t, prize: TOURNAMENT_PRIZES[8] };
      }

      t.stage = 'sf';
      this.save(t);
      return { tournament: t, prize: null };
    }

    if (t.stage === 'sf') {
      t.sf[0].winnerId = playerWon ? t.sf[0].a.id : t.sf[0].b.id;
      const sf0Winner = playerWon ? t.sf[0].a : t.sf[0].b;
      const sf0Loser = playerWon ? t.sf[0].b : t.sf[0].a;

      // In SF1, Tier S boss wins ~85% so the Championship Final feels like a true Boss match
      const sf1Winner = simulateBotMatch(t.sf[1].a, t.sf[1].b);
      const sf1Loser = sf1Winner.id === t.sf[1].a.id ? t.sf[1].b : t.sf[1].a;
      t.sf[1].winnerId = sf1Winner.id;

      t.final.a = sf0Winner;
      t.final.b = sf1Winner;
      t.third.a = sf0Loser;
      t.third.b = sf1Loser;

      if (playerWon) {
        t.stage = 'final';
      } else {
        // Player lost SF -> plays Third-Place Match! Simulate Final for bracket completeness
        t.final.winnerId = simulateBotMatch(t.final.a, t.final.b).id;
        t.stage = 'third';
      }
      this.save(t);
      return { tournament: t, prize: null };
    }

    if (t.stage === 'final') {
      t.final.winnerId = playerWon ? t.final.a.id : t.final.b.id;
      if (t.third.a && t.third.b && !t.third.winnerId) {
        t.third.winnerId = simulateBotMatch(t.third.a, t.third.b).id;
      }
      t.stage = 'finished';
      t.placement = playerWon ? 1 : 2;
      if (playerWon) t.freePromoPending = true;
      this.save(t);
      return { tournament: t, prize: TOURNAMENT_PRIZES[t.placement] };
    }

    if (t.stage === 'third') {
      t.third.winnerId = playerWon ? t.third.a.id : t.third.b.id;
      t.stage = 'finished';
      t.placement = playerWon ? 3 : 4;
      this.save(t);
      return { tournament: t, prize: TOURNAMENT_PRIZES[t.placement] };
    }

    return { tournament: t, prize: null };
  }
}
