import fs from 'fs';
import { compileAllSkills } from '../desktop-web/engine/skill-defs.js';
import { VobacaEngine } from '../desktop-web/engine/vobaca-engine.js';
import { chooseBotAction } from '../desktop-web/engine/bot-ai.js';

const cards = JSON.parse(fs.readFileSync(new URL('../desktop-web/assets/vobaca-en/cards.json', import.meta.url), 'utf8'));
const skillMap = compileAllSkills(cards);

let withSkills = 0;
let duoCount = 0;
let coinCount = 0;
let branchCount = 0;
let paramCount = 0;
let emptyEffects = [];

for (const c of cards) {
  if (!c.skill) continue;
  withSkills++;
  const def = skillMap.get(c.cardId);
  if (!def) {
    emptyEffects.push(c.cardId);
    continue;
  }
  if (def.kind === 'duo_name') duoCount++;
  else {
    if (def.effects.some((e) => e.type === 'coin_toss_tendo')) coinCount++;
    if (def.effects.some((e) => e.type === 'choose_branch')) branchCount++;
    if (def.effects.some((e) => e.type === 'choose_param_buff')) paramCount++;
    if (def.effects.length === 0) emptyEffects.push(`${c.cardId}: ${c.skill.slice(0, 70)}`);
  }
}

console.log(`Compiled ${skillMap.size}/${withSkills} skilled cards.`);
console.log(`Special handlers -> Duo: ${duoCount}, Coin Toss: ${coinCount}, Choose Branch: ${branchCount}, Choose Param: ${paramCount}`);
console.log(`Zero-effect compiled skills (${emptyEffects.length}):`, emptyEffects.slice(0, 10));

// Unit Test 1: Mulligan & Duo Name Choice Prompt
const engine = new VobacaEngine(cards);
const duoCard = cards.find((c) => c.skill && /treat its card name as/i.test(c.skill));
const testDeck = { [duoCard.cardId]: 4, 'HV-D01-001-EN-D': 4, 'HV-D01-002-EN-D': 4, 'HV-D01-003-EN-D': 4, 'HV-D01-005-EN-D': 4, 'HV-D01-008-EN-D': 4, 'HV-D01-009-EN-D': 4, 'HV-D01-010-EN-D': 4, 'HV-D01-011-EN-D': 4, 'HV-D01-012-EN-D': 4 };
const st = engine.createMatch(testDeck, testDeck, { 1: 'P1', 2: 'P2' }, 1);
if (st.phase !== 'mulligan' || st.pendingPrompt?.mode !== 'mulligan' || !st.pendingPrompt.simultaneous || st.pendingPrompt.pendingPlayers.length !== 2) {
  throw new Error('Opening simultaneous mulligan prompt failed! Got: ' + JSON.stringify(st.pendingPrompt));
}
engine.applyAction(st, { type: 'resolvePrompt', player: 1, selectedIds: [st.hands[1][0].uniqueId, st.hands[1][1].uniqueId] });
if (st.hands[1].length !== 6 || st.phase !== 'mulligan' || st.pendingPrompt?.pendingPlayers.join(',') !== '2') {
  throw new Error('P1 simultaneous mulligan did not redraw to 6 or wait for P2!');
}
// Duplicate submit from P1 must be safely ignored
engine.applyAction(st, { type: 'resolvePrompt', player: 1, selectedIds: [] });
if (st.phase !== 'mulligan' || st.pendingPrompt?.pendingPlayers.join(',') !== '2') {
  throw new Error('Duplicate mulligan submit from P1 was not ignored!');
}
engine.applyAction(st, { type: 'resolvePrompt', player: 2, selectedIds: [] });
if (st.phase !== 'serve' || st.pendingPrompt !== null) {
  throw new Error('Simultaneous mulligan did not transition to serve phase!');
}
console.log('PASS: Simultaneous Mulligan phase (P1 swap 2 -> P2 keep -> serve) passed cleanly!');

const duoInstance = { ...duoCard, uniqueId: 'test-duo-1', effectiveName: duoCard.name, turnBuffs: { serve: 0, block: 0, receive: 0, toss: 0, attack: 0 }, statOverrides: {} };
st.hands[1].push(duoInstance);
engine.applyAction(st, { type: 'playCard', cardUniqueId: 'test-duo-1' });
if (!st.pendingPrompt || st.pendingPrompt.kind !== 'choice' || st.pendingPrompt.options.length !== 2) {
  throw new Error('Duo name choice prompt failed! Got: ' + JSON.stringify(st.pendingPrompt));
}
const chosenName = st.pendingPrompt.options[1].id;
engine.applyAction(st, { type: 'resolvePrompt', choice: chosenName });
if (st.zones[1].serve.effectiveName !== chosenName) {
  throw new Error('Duo effectiveName not updated!');
}
console.log(`PASS: Duo card "${duoCard.name}" prompted [${st.zones[1].serve.effectiveName}] cleanly!`);

// Unit Test 2: Official Block Area Rules (max 3 blockers, Side Blockers -> Drop, Center Blocker -> 1 shared Block Guts cluster)
const blkState = engine.createMatch(testDeck, testDeck, { 1: 'P1', 2: 'P2' }, 1, { mulligan: false });
blkState.phase = 'block';
blkState.turnPlayer = 1;
blkState.incoming = { type: 'attack', power: 4, fromPlayer: 2 };
const mkChar = (id, name, block) => ({ cardId: id, uniqueId: id, name, type: 'character', school: 'Karasuno', serve: 1, block, receive: 1, toss: 1, attack: 1, turnBuffs: { serve: 0, block: 0, receive: 0, toss: 0, attack: 0 }, statOverrides: {} });
blkState.hands[1] = [
  mkChar('b1', 'Blocker A', 2),
  mkChar('b2', 'Blocker B', 1),
  mkChar('b3', 'Blocker C', 2),
  mkChar('b4', 'Blocker D', 2),
];
engine.applyAction(blkState, { type: 'playCard', cardUniqueId: 'b1' });
engine.applyAction(blkState, { type: 'playCard', cardUniqueId: 'b2' });
engine.applyAction(blkState, { type: 'playCard', cardUniqueId: 'b3' });
// 4th blocker must NOT be legal (max 3)
if (engine.getLegalHandActions(blkState, 1).some((a) => a.cardUniqueId === 'b4')) {
  throw new Error('4th blocker should not be legal!');
}
if (engine.getCurrentBlockPower(blkState, 1) !== 5) {
  throw new Error('Expected active block power 5, got ' + engine.getCurrentBlockPower(blkState, 1));
}
engine.applyAction(blkState, { type: 'confirmPhase' });
// After block resolves: Side Blockers (b2, b3) moved to Drop; Center Blocker (b1) stays on court; return Offense = 0 (no Stuffed)
if (blkState.zones[1]['block-center']?.uniqueId !== 'b1' || blkState.zones[1]['block-left'] !== null || blkState.zones[1]['block-right'] !== null) {
  throw new Error('Side blockers were not cleared or center blocker did not stay!');
}
if (blkState.drops[1].length !== 2) {
  throw new Error('Expected 2 side blockers in Drop, got ' + blkState.drops[1].length);
}
if (blkState.incoming.power !== 0) {
  throw new Error('Expected normal block return offense = 0, got ' + blkState.incoming.power);
}
// Next block turn: new Center Blocker covers b1 -> b1 becomes Block Guts (1 shared cluster usable by Center AND Side blockers!)
blkState.phase = 'block';
blkState.turnPlayer = 1;
blkState.rally.blockersPlayedThisTurn = [];
blkState.incoming = { type: 'attack', power: 2, fromPlayer: 2 };
if (engine.getCurrentBlockPower(blkState, 1) !== 0) {
  throw new Error('Old center blocker must not contribute block power on new turn!');
}
engine.applyAction(blkState, { type: 'playCard', cardUniqueId: 'b4' });
if (blkState.zones[1]['block-center']?.uniqueId !== 'b4' || blkState.guts[1].block.length !== 1 || blkState.guts[1].block[0].uniqueId !== 'b1') {
  throw new Error('Old center blocker did not stack into shared Block Guts cluster!');
}
if (engine.getAvailableGuts(blkState, 1, 'self', 'block-left').length !== 1) {
  throw new Error('Side blocker could not access shared Block Area Guts cluster!');
}
console.log('PASS: Block Area rules (max 3, Side Blockers -> Drop, Center Blocker -> shared Block Guts cluster, return 0) passed!');

// Unit Test 3: Interval preserves Guts & Court chars + Always-show Deck Peek + Instant Event execution (no skill_confirm)
const intState = engine.createMatch(testDeck, testDeck, { 1: 'P1', 2: 'P2' }, 1, { mulligan: false });
const cServe1 = mkChar('s1', 'Server A', 1);
const cServe2 = mkChar('s2', 'Server B', 1);
intState.hands[1] = [cServe1, cServe2];
engine.applyAction(intState, { type: 'playCard', cardUniqueId: 's1' });
intState.zones[1].serve = cServe2;
intState.guts[1].serve.push(cServe1);
engine.applyAction(intState, { type: 'declareLost', player: 2 });
if (intState.guts[1].serve.length !== 1 || intState.zones[1].serve?.uniqueId !== 's2') {
  throw new Error('Interval wiped Guts or court characters instead of preserving them!');
}
// Test Peek Top 3 when 0 cards match -> MUST still push inspect prompt showing all 3 cards!
const peekCard = cards.find((c) => c.cardId === 'HV-P01-089-EN-C'); // Takeyuki Yamiji (Look top 3, Fukurodani)
intState.decks[1].push(mkChar('dk1', 'NonMatch1', 1), mkChar('dk2', 'NonMatch2', 1), mkChar('dk3', 'NonMatch3', 1));
engine.executeEffects(intState, 1, peekCard, 'event', [{ type: 'peek_top_add', count: 3, school: 'Fukurodani', names: [] }]);
if (!intState.pendingPrompt || intState.pendingPrompt.mode !== 'inspect' || intState.pendingPrompt.candidates.length !== 3 || intState.pendingPrompt.max !== 0) {
  throw new Error('Peek top 3 with 0 matches did not open inspect dialog with all 3 cards!');
}
engine.applyAction(intState, { type: 'resolvePrompt', selectedIds: [] });
if (!intState.pendingPrompt || intState.pendingPrompt.mode !== 'order_bottom' || intState.pendingPrompt.candidates.length !== 3) {
  throw new Error('Peek top 3 with 0 matches did not open order_bottom prompt for remaining 3 cards!');
}
engine.applyAction(intState, { type: 'resolvePrompt', selectedIds: ['dk2', 'dk3', 'dk1'] });
if (intState.pendingPrompt !== null) throw new Error('Order-bottom dialog did not close cleanly!');
if (intState.decks[1][0]?.uniqueId !== 'dk2' || intState.decks[1][1]?.uniqueId !== 'dk3' || intState.decks[1][2]?.uniqueId !== 'dk1') {
  throw new Error('Order-bottom did not place cards in exact chosen bottom order!');
}

// Test 4: Disabled unmet branch on 2-branch card + Keyword activation ([Stuffed (N)])
const branchCard = cards.find((c) => skillMap.get(c.cardId)?.effects?.some((e) => e.type === 'choose_branch'));
if (branchCard) {
  const bDef = skillMap.get(branchCard.cardId);
  const bEff = bDef.effects.find((e) => e.type === 'choose_branch');
  intState.drops[1] = [];
  intState.guts[1].serve = [];
  intState.guts[1].receive = [];
  intState.guts[1].set = [];
  intState.guts[1].attack = [];
  intState.guts[1].block = [];
  engine.executeEffects(intState, 1, branchCard, 'event', [bEff]);
  if (!intState.pendingPrompt || intState.pendingPrompt.kind !== 'choice' || intState.pendingPrompt.options.length < 2) {
    throw new Error('2-branch card did not push choice prompt!');
  }
  const hasDisabledFlag = intState.pendingPrompt.options.every((o) => typeof o.disabled === 'boolean');
  if (!hasDisabledFlag) throw new Error('Branch options missing disabled boolean flag!');
  intState.pendingPrompt = null;
}
const stuffedCard = cards.find((c) => c.cardId === 'HV-D02-002-EN-D'); // Tetsuro Kuroo [Stuffed (5)]
intState.rally.stuffedValue = null;
engine.executeEffects(intState, 1, stuffedCard, 'block-center', skillMap.get(stuffedCard.cardId).effects);
if (intState.rally.stuffedValue !== 5) {
  throw new Error('Keyword [Stuffed (5)] did not activate! Got: ' + intState.rally.stuffedValue);
}

// Test 5: Bokuto Odd-Guts post-enter check (2 Guts + old char -> enters -> 3 Guts odd -> +5 ATK; 3 Guts + old char -> 4 Guts even -> no trigger)
//         AND Official Event Phase Timing (Events only playable AFTER character enters in Serve/Receive/Set/Attack/Block!)
const bokutoRaw = cards.find((c) => c.cardId === 'HV-P01-043-EN-SR');
const atkEventRaw = cards.find((c) => c.cardId === 'HV-D01-012-EN-D'); // [Attack] event
const fukuChar = (id, name) => ({ cardId: id, uniqueId: id, name, type: 'character', school: 'Fukurodani', serve: 1, block: 1, receive: 1, toss: 1, attack: 1, turnBuffs: { serve: 0, block: 0, receive: 0, toss: 0, attack: 0 }, statOverrides: {} });
const bState = engine.createMatch(testDeck, testDeck, { 1: 'P1', 2: 'P2' }, 1, { mulligan: false });
bState.phase = 'attack';
bState.turnPlayer = 1;
bState.rally.playedInCurrentPhase = false;
bState.zones[1].attack = fukuChar('old-atk', 'Old Attacker');
bState.guts[1].attack = [fukuChar('g1', 'G1'), fukuChar('g2', 'G2')]; // 2 Guts (even) before Bokuto enters!
const bokutoInst = { ...bokutoRaw, uniqueId: 'bok-1', effectiveName: bokutoRaw.name, turnBuffs: { serve: 0, block: 0, receive: 0, toss: 0, attack: 0 }, statOverrides: {} };
const atkEvInst = { ...atkEventRaw, uniqueId: 'ev-atk-1', turnBuffs: { serve: 0, block: 0, receive: 0, toss: 0, attack: 0 }, statOverrides: {} };
bState.hands[1] = [bokutoInst, atkEvInst];
// Before placing a character in Attack Phase, [Attack] Event MUST NOT be legal!
if (engine.getLegalHandActions(bState, 1).some((a) => a.cardUniqueId === 'ev-atk-1')) {
  throw new Error('[Attack] Event must NOT be playable before placing a character in Attack Phase!');
}
// Place Bokuto -> old-atk drops to Guts (2 -> 3, ODD!) -> Bokuto skill triggers!
engine.applyAction(bState, { type: 'playCard', cardUniqueId: 'bok-1' });
if (!bState.pendingPrompt || bState.pendingPrompt.onResolve?.type !== 'skill_confirm') {
  throw new Error('Bokuto odd-Guts skill did not trigger after covering old attacker (2 -> 3 Guts)!');
}
engine.applyAction(bState, { type: 'resolvePrompt', accepted: true });
if (engine.getCardStat(bState, 1, bState.zones[1].attack, 'attack', 'attack') !== 5) {
  throw new Error('Bokuto Attack Point did not become 5 after odd-Guts skill!');
}
// AFTER placing Bokuto in Attack Phase, [Attack] Event MUST now be legal!
if (!engine.getLegalHandActions(bState, 1).some((a) => a.cardUniqueId === 'ev-atk-1')) {
  throw new Error('[Attack] Event should be playable in Free Step AFTER placing a character!');
}
// Now test 3 Guts (odd) before entering -> becomes 4 Guts (even) -> Bokuto MUST NOT trigger!
bState.rally.playedInCurrentPhase = false;
bState.rally.lastTouchedName = null;
const bokutoInst2 = { ...bokutoRaw, uniqueId: 'bok-2', effectiveName: bokutoRaw.name, turnBuffs: { serve: 0, block: 0, receive: 0, toss: 0, attack: 0 }, statOverrides: {} };
bState.hands[1] = [bokutoInst2];
engine.applyAction(bState, { type: 'playCard', cardUniqueId: 'bok-2' });
if (bState.pendingPrompt !== null || engine.getCardStat(bState, 1, bState.zones[1].attack, 'attack', 'attack') !== 0) {
  throw new Error('Bokuto should NOT trigger when Guts becomes 4 (even) after entering!');
}
// Test 6: Opening Coin Toss (Sấp/Ngửa) + Full 2-Player Simultaneous Online Mulligan Sync (out-of-order submit & privacy!)
const sanitizeForPlayer = (state, viewer) => {
  const opp = viewer === 1 ? 2 : 1;
  const copy = JSON.parse(JSON.stringify(state));
  if (Array.isArray(copy.hands?.[opp])) copy.hands[opp] = copy.hands[opp].map(() => ({ hidden: true }));
  if (Array.isArray(copy.decks?.[opp])) copy.decks[opp] = { count: copy.decks[opp].length };
  if (Array.isArray(copy.scores?.[1])) copy.scores[1] = copy.scores[1].map(() => ({ hidden: true }));
  if (Array.isArray(copy.scores?.[2])) copy.scores[2] = copy.scores[2].map(() => ({ hidden: true }));
  if (copy.pendingPrompt) {
    if (copy.pendingPrompt.simultaneous && copy.pendingPrompt.candidatesByPlayer) {
      copy.pendingPrompt.candidatesByPlayer = { [viewer]: copy.pendingPrompt.candidatesByPlayer[viewer] || [] };
    } else if (copy.pendingPrompt.player !== viewer && Array.isArray(copy.pendingPrompt.candidates)) {
      copy.pendingPrompt.candidates = [];
    }
  }
  return copy;
};
const coinState = engine.createMatch(testDeck, testDeck, { 1: 'Ryuk', 2: 'rjku' }, 2, { mulligan: true, coinToss: true, coinGuesser: 2 });
if (coinState.phase !== 'coin_toss' || coinState.pendingPrompt?.mode !== 'coin_toss' || coinState.pendingPrompt.player !== 2) {
  throw new Error('Opening coin toss prompt did not initialize for P2!');
}
// P2 sees real 6 cards & artwork after sanitization
const p2InitView = sanitizeForPlayer(coinState, 2);
if (p2InitView.hands[2].some((c) => c.hidden || !c.artwork) || !p2InitView.hands[1].every((c) => c.hidden)) {
  throw new Error('P2 sanitized initial view corrupted P2 hand or leaked P1 hand!');
}
engine.applyAction(coinState, { type: 'resolvePrompt', choice: 'heads' });
const firstP = coinState.lastCoinToss.winner;
const secondP = firstP === 1 ? 2 : 1;
if (coinState.servingPlayer !== firstP || coinState.phase !== 'mulligan' || !coinState.pendingPrompt?.simultaneous) {
  throw new Error('Opening coin toss did not set winner & advance to simultaneous mulligan!');
}
// BOTH players see their own 6 candidates and NEVER the opponent's!
const pFirstView = sanitizeForPlayer(coinState, firstP);
const pSecondView = sanitizeForPlayer(coinState, secondP);
if (pFirstView.pendingPrompt.candidatesByPlayer[firstP].length !== 6 || pFirstView.pendingPrompt.candidatesByPlayer[secondP] !== undefined) {
  throw new Error('First player simultaneous mulligan view corrupted or leaked opponent hand!');
}
if (pSecondView.pendingPrompt.candidatesByPlayer[secondP].length !== 6 || pSecondView.pendingPrompt.candidatesByPlayer[firstP] !== undefined) {
  throw new Error('Second player simultaneous mulligan view corrupted or leaked opponent hand!');
}
// Second player submits FIRST (out of turn order!) -> firstP keeps exact same prompt.id & 6 candidates!
const origPromptId = coinState.pendingPrompt.id;
engine.applyAction(coinState, { type: 'resolvePrompt', player: secondP, selectedIds: [coinState.hands[secondP][0].uniqueId] });
if (coinState.phase !== 'mulligan' || coinState.pendingPrompt?.id !== origPromptId || coinState.pendingPrompt.pendingPlayers.join(',') !== String(firstP)) {
  throw new Error('Second player submitting first did not keep simultaneous mulligan open for first player!');
}
// First player now swaps 2 cards -> MUST advance cleanly to serve phase with servingPlayer === firstP!
engine.applyAction(coinState, { type: 'resolvePrompt', player: firstP, selectedIds: [coinState.hands[firstP][0].uniqueId, coinState.hands[firstP][1].uniqueId] });
if (coinState.phase !== 'serve' || coinState.pendingPrompt !== null || coinState.turnPlayer !== firstP || coinState.hands[1].length !== 6 || coinState.hands[2].length !== 6) {
  throw new Error('Simultaneous mulligan did not cleanly finish into Serve phase!');
}

// Test 7: Official Interval draw order (draw up to 6 FIRST, THEN loser takes 1 Score -> loser has 7 cards!)
const ivState = engine.createMatch(testDeck, testDeck, { 1: 'P1', 2: 'P2' }, 1, { mulligan: false });
ivState.hands[1] = [ivState.hands[1][0], ivState.hands[1][1]]; // Winner has 2 cards -> draws to 6
ivState.hands[2] = [ivState.hands[2][0], ivState.hands[2][1]]; // Loser has 2 cards -> draws to 6, THEN +1 Score = 7!
engine.applyAction(ivState, { type: 'declareLost', player: 2 });
if (ivState.hands[1].length !== 6 || ivState.hands[2].length !== 7 || ivState.scores[2].length !== 1) {
  throw new Error(`Interval draw order wrong! Winner=${ivState.hands[1].length} (exp 6), Loser=${ivState.hands[2].length} (exp 7)`);
}

// Test 8: Watch-Enter & On-Covered triggers (Lev Haiba HV-D02-004 entering Block Area from Attack Area, Yuki Shibayama HV-PR-023, Morisuke Yaku HV-P01-023)
const levRaw = cards.find((c) => c.cardId === 'HV-D02-004-EN-D');
const yakuRaw = cards.find((c) => c.cardId === 'HV-P01-023-EN-R');
const shibaRaw = cards.find((c) => c.cardId === 'HV-PR-023-EN-P');
const nekomaChar = (id, name, block = 2, rec = 2) => ({ cardId: id, uniqueId: id, name, type: 'character', school: 'Nekoma', serve: 1, block, receive: rec, toss: 1, attack: 2, turnBuffs: { serve: 0, block: 0, receive: 0, toss: 0, attack: 0 }, statOverrides: {} });

// 8a) Lev Haiba HV-D02-004 in Attack Area with 2 Attack Guts watches ally enter Block Area -> moves to Side Blocker & adds Block Point!
const levState = engine.createMatch(testDeck, testDeck, { 1: 'P1', 2: 'P2' }, 1, { mulligan: false });
levState.phase = 'block';
levState.turnPlayer = 1;
levState.incoming = { type: 'attack', power: 4, fromPlayer: 2 };
const levInst = { ...levRaw, uniqueId: 'lev-atk', effectiveName: levRaw.name, turnBuffs: { serve: 0, block: 0, receive: 0, toss: 0, attack: 0 }, statOverrides: {} };
levState.zones[1].attack = levInst;
levState.guts[1].attack = [nekomaChar('ag1', 'G1'), nekomaChar('ag2', 'G2')];
levState.hands[1] = [nekomaChar('kuroo-blk', 'Tetsuro Kuroo', 2)];
engine.applyAction(levState, { type: 'playCard', cardUniqueId: 'kuroo-blk' });
if (!levState.pendingPrompt || levState.pendingPrompt.onResolve?.cardId !== 'HV-D02-004-EN-D') {
  throw new Error('Lev Haiba HV-D02-004 did not trigger when ally entered Block Area!');
}
engine.applyAction(levState, { type: 'resolvePrompt', accepted: true });
if (levState.zones[1].attack !== null || levState.zones[1]['block-left']?.uniqueId !== 'lev-atk' || levState.guts[1].attack.length !== 0) {
  throw new Error('Lev Haiba did not pay 2 Attack Guts and move to Side Blocker!');
}
if (engine.getCurrentBlockPower(levState, 1) !== 2 + Number(levRaw.block)) {
  throw new Error('Lev Haiba block point not counted in active Block Power!');
}

// 8b) Morisuke Yaku HV-P01-023 covered by another Nekoma char in Receive Area -> sends self from Guts to Drop & buffs NEW char +2 Receive!
const yakuState = engine.createMatch(testDeck, testDeck, { 1: 'P1', 2: 'P2' }, 1, { mulligan: false });
yakuState.phase = 'receive';
yakuState.turnPlayer = 1;
yakuState.incoming = { type: 'serve', power: 3, fromPlayer: 2 };
const yakuInst = { ...yakuRaw, uniqueId: 'yaku-1', effectiveName: yakuRaw.name, turnBuffs: { serve: 0, block: 0, receive: 0, toss: 0, attack: 0 }, statOverrides: {} };
yakuState.zones[1].receive = yakuInst;
const kaiRec = nekomaChar('kai-rec', 'Nobuyuki Kai', 1, 2);
yakuState.hands[1] = [kaiRec];
engine.applyAction(yakuState, { type: 'playCard', cardUniqueId: 'kai-rec' });
if (!yakuState.pendingPrompt || yakuState.pendingPrompt.onResolve?.cardId !== 'HV-P01-023-EN-R') {
  throw new Error('Morisuke Yaku on_covered did not trigger when Nekoma ally entered on top!');
}
engine.applyAction(yakuState, { type: 'resolvePrompt', accepted: true });
if (engine.getCardStat(yakuState, 1, yakuState.zones[1].receive, 'receive', 'receive') !== 4 || yakuState.guts[1].receive.length !== 0 || !yakuState.drops[1].some((c) => c.uniqueId === 'yaku-1')) {
  throw new Error('Morisuke Yaku did not move from Guts to Drop and buff covering Nekoma char +2 Receive!');
}

// 8c) Yuki Shibayama HV-PR-023 in Receive Area with 2 Guts watches Lev Haiba enter Attack Area -> buffs Lev Haiba +1 Attack!
const shibaState = engine.createMatch(testDeck, testDeck, { 1: 'P1', 2: 'P2' }, 1, { mulligan: false });
shibaState.phase = 'attack';
shibaState.turnPlayer = 1;
const shibaInst = { ...shibaRaw, uniqueId: 'shiba-1', effectiveName: shibaRaw.name, turnBuffs: { serve: 0, block: 0, receive: 0, toss: 0, attack: 0 }, statOverrides: {} };
shibaState.zones[1].receive = shibaInst;
shibaState.guts[1].receive = [nekomaChar('rg1', 'RG1'), nekomaChar('rg2', 'RG2')];
const levAtk = { ...levRaw, uniqueId: 'lev-2', effectiveName: levRaw.name, turnBuffs: { serve: 0, block: 0, receive: 0, toss: 0, attack: 0 }, statOverrides: {} };
shibaState.hands[1] = [levAtk];
engine.applyAction(shibaState, { type: 'playCard', cardUniqueId: 'lev-2' });
if (!shibaState.pendingPrompt || shibaState.pendingPrompt.onResolve?.cardId !== 'HV-PR-023-EN-P') {
  throw new Error('Yuki Shibayama did not trigger when Lev Haiba entered Attack Area!');
}
engine.applyAction(shibaState, { type: 'resolvePrompt', accepted: true });
if (engine.getCardStat(shibaState, 1, shibaState.zones[1].attack, 'attack', 'attack') !== Number(levRaw.attack) + 1) {
  throw new Error('Yuki Shibayama did not buff Lev Haiba +1 Attack!');
}
console.log('PASS: Interval (6-then-Score-7), Lev Haiba HV-D02-004, Morisuke Yaku on_covered, Yuki Shibayama watch_enter, Coin Toss, and 2-Player Online Mulligan Sync passed!');

// Test 9: Phase-locked multi-branch Events (HV-D02-011 Nekoma, HV-P02-090 Date Tech) + Phase-conditional Events (HV-P01-075 Kiyoko) + Banner emission
const nekEvRaw = cards.find((c) => c.cardId === 'HV-D02-011-EN-D');
const dateEvRaw = cards.find((c) => c.cardId === 'HV-P02-090-EN-C');
const kiyokoRaw = cards.find((c) => c.cardId === 'HV-P01-075-EN-C');

// 9a) HV-D02-011 during Receive Phase with Kuroo sitting in Block Area from a prior rally -> Block branch MUST be disabled, Receive branch enabled!
const br1 = engine.createMatch(testDeck, testDeck, { 1: 'P1', 2: 'P2' }, 1, { mulligan: false });
br1.phase = 'receive';
br1.turnPlayer = 1;
br1.incoming = { type: 'attack', power: 3, fromPlayer: 2 };
br1.zones[1]['block-center'] = nekomaChar('old-kuroo', 'Tetsuro Kuroo', 2, 2); // stale blocker from prior rally
br1.zones[1].receive = nekomaChar('rec-1', 'Nobuyuki Kai', 1, 3);
br1.rally.playedInCurrentPhase = true;
const ev1 = { ...nekEvRaw, uniqueId: 'ev-nek-1', turnBuffs: { serve: 0, block: 0, receive: 0, toss: 0, attack: 0 }, statOverrides: {} };
br1.hands[1] = [ev1];
engine.applyAction(br1, { type: 'playCard', cardUniqueId: 'ev-nek-1' });
if (br1.lastSkillBanner?.cardId !== 'HV-D02-011-EN-D') throw new Error('Event banner not emitted on HV-D02-011!');
const opts1 = br1.pendingPrompt?.options || [];
if (opts1.length !== 2 || !opts1[0].disabled || opts1[1].disabled) {
  throw new Error(`HV-D02-011 Receive phase lock failed! opts=${JSON.stringify(opts1)}`);
}

// 9b) HV-D02-011 during Block Phase with Kuroo as Side Blocker AND an old char in Receive Area -> Block branch enabled (buffs Kuroo!), Receive branch MUST be disabled!
const br2 = engine.createMatch(testDeck, testDeck, { 1: 'P1', 2: 'P2' }, 1, { mulligan: false });
br2.phase = 'block';
br2.turnPlayer = 1;
br2.incoming = { type: 'attack', power: 4, fromPlayer: 2 };
br2.zones[1].receive = nekomaChar('old-rec', 'Nobuyuki Kai', 1, 3);
br2.zones[1]['block-center'] = nekomaChar('blk-center', 'So Inuoka', 2, 1);
br2.zones[1]['block-left'] = nekomaChar('blk-kuroo', 'Tetsuro Kuroo', 2, 1);
br2.rally.blockersPlayedThisTurn = ['block-center', 'block-left'];
br2.rally.playedInCurrentPhase = true;
const ev2 = { ...nekEvRaw, uniqueId: 'ev-nek-2', turnBuffs: { serve: 0, block: 0, receive: 0, toss: 0, attack: 0 }, statOverrides: {} };
br2.hands[1] = [ev2];
engine.applyAction(br2, { type: 'playCard', cardUniqueId: 'ev-nek-2' });
const opts2 = br2.pendingPrompt?.options || [];
if (opts2.length !== 2 || opts2[0].disabled || !opts2[1].disabled) {
  throw new Error(`HV-D02-011 Block phase lock failed! opts=${JSON.stringify(opts2)}`);
}
engine.applyAction(br2, { type: 'resolvePrompt', choice: opts2[0].id });
if (br2.zones[1]['block-left'].turnBuffs.block !== 1 || br2.zones[1]['block-center'].turnBuffs.block !== 0) {
  throw new Error('HV-D02-011 did not buff Side Blocker Tetsuro Kuroo specifically!');
}

// 9c) HV-D02-011 during Block Phase WITHOUT Kuroo -> BOTH branches disabled, __none__ closes cleanly without soft-lock!
const br3 = engine.createMatch(testDeck, testDeck, { 1: 'P1', 2: 'P2' }, 1, { mulligan: false });
br3.phase = 'block';
br3.turnPlayer = 1;
br3.zones[1]['block-center'] = nekomaChar('blk-inu', 'So Inuoka', 2, 1);
br3.rally.blockersPlayedThisTurn = ['block-center'];
br3.rally.playedInCurrentPhase = true;
const ev3 = { ...nekEvRaw, uniqueId: 'ev-nek-3', turnBuffs: { serve: 0, block: 0, receive: 0, toss: 0, attack: 0 }, statOverrides: {} };
br3.hands[1] = [ev3];
engine.applyAction(br3, { type: 'playCard', cardUniqueId: 'ev-nek-3' });
const opts3 = br3.pendingPrompt?.options || [];
if (!opts3[0].disabled || !opts3[1].disabled) {
  throw new Error(`HV-D02-011 Block without Kuroo should disable both branches! opts=${JSON.stringify(opts3)}`);
}
engine.applyAction(br3, { type: 'resolvePrompt', choice: '__none__' });
if (br3.pendingPrompt !== null) throw new Error('__none__ did not close disabled choose_branch cleanly!');

// 9d) HV-P02-090 (Date Tech Takuro Oiwake) phase-lock during Receive Phase when a Date Tech Block-3 char sits in Block Area
const br4 = engine.createMatch(testDeck, testDeck, { 1: 'P1', 2: 'P2' }, 1, { mulligan: false });
br4.phase = 'receive';
br4.turnPlayer = 1;
br4.zones[1]['block-center'] = { ...nekomaChar('dt-blk', 'Takanobu Aone', 3, 1), school: 'Date Tech' };
br4.zones[1].receive = { ...nekomaChar('dt-rec', 'Kenji Futakuchi', 2, 3), school: 'Date Tech' };
br4.rally.playedInCurrentPhase = true;
const ev4 = { ...dateEvRaw, uniqueId: 'ev-dt-1', turnBuffs: { serve: 0, block: 0, receive: 0, toss: 0, attack: 0 }, statOverrides: {} };
br4.hands[1] = [ev4];
engine.applyAction(br4, { type: 'playCard', cardUniqueId: 'ev-dt-1' });
const opts4 = br4.pendingPrompt?.options || [];
if (!opts4[0].disabled || opts4[1].disabled) {
  throw new Error(`HV-P02-090 Receive phase lock failed! opts=${JSON.stringify(opts4)}`);
}

// 9e) HV-P01-075 (Kiyoko Shimizu) during Attack Phase does NOT draw 1 card, during Receive Phase DOES draw 1 card
const kyAtk = engine.createMatch(testDeck, testDeck, { 1: 'P1', 2: 'P2' }, 1, { mulligan: false });
kyAtk.phase = 'attack';
kyAtk.turnPlayer = 1;
kyAtk.zones[1].attack = { ...nekomaChar('k-atk', 'Shoyo Hinata', 1, 1), school: 'Karasuno' };
kyAtk.rally.playedInCurrentPhase = true;
kyAtk.hands[1] = [{ ...kiyokoRaw, uniqueId: 'ev-ky-1', turnBuffs: { serve: 0, block: 0, receive: 0, toss: 0, attack: 0 }, statOverrides: {} }];
engine.applyAction(kyAtk, { type: 'playCard', cardUniqueId: 'ev-ky-1' });
if (kyAtk.hands[1].length !== 0) throw new Error('Kiyoko Shimizu drew a card during Attack Phase!');
const kyRec = engine.createMatch(testDeck, testDeck, { 1: 'P1', 2: 'P2' }, 1, { mulligan: false });
kyRec.phase = 'receive';
kyRec.turnPlayer = 1;
kyRec.zones[1].receive = { ...nekomaChar('k-rec', 'Daichi Sawamura', 1, 4), school: 'Karasuno' };
kyRec.rally.playedInCurrentPhase = true;
kyRec.hands[1] = [{ ...kiyokoRaw, uniqueId: 'ev-ky-2', turnBuffs: { serve: 0, block: 0, receive: 0, toss: 0, attack: 0 }, statOverrides: {} }];
engine.applyAction(kyRec, { type: 'playCard', cardUniqueId: 'ev-ky-2' });
if (kyRec.hands[1].length !== 1) throw new Error('Kiyoko Shimizu did NOT draw 1 card during Receive Phase!');

console.log('PASS: Phase-locked multi-branch Events (HV-D02-011, HV-P02-090), Kiyoko phase-draw, and Cut-in Banner sequencing passed!');

// Test 10: Conditional "If Set=A and Attack=B" & sub-cost gating (SLIDE ATTACK HV-D01-012, HV-PR-051 Iwaizumi, Kei Tsukishima HV-P01-008)
const slideRaw = cards.find((c) => c.cardId === 'HV-D01-012-EN-D');
const iwaEvRaw = cards.find((c) => c.cardId === 'HV-PR-051-EN-P');

// 10a) SLIDE ATTACK with Set=Tobio Kageyama + Attack=Ryunosuke Tanaka (MISMATCH!) -> Draw +1, +1 Attack, NO max_blockers debuff!
const slBad = engine.createMatch(testDeck, testDeck, { 1: 'P1', 2: 'P2' }, 1, { mulligan: false });
slBad.phase = 'attack';
slBad.turnPlayer = 1;
slBad.zones[1].set = { ...nekomaChar('kag-1', 'Tobio Kageyama', 1, 1), school: 'Karasuno' };
slBad.zones[1].attack = { ...nekomaChar('tan-1', 'Ryunosuke Tanaka', 1, 1), school: 'Karasuno' };
slBad.rally.playedInCurrentPhase = true;
slBad.hands[1] = [{ ...slideRaw, uniqueId: 'sl-1', turnBuffs: { serve: 0, block: 0, receive: 0, toss: 0, attack: 0 }, statOverrides: {} }];
engine.applyAction(slBad, { type: 'playCard', cardUniqueId: 'sl-1' });
if (slBad.pendingDebuffs[2].length !== 0 || slBad.zones[1].attack.turnBuffs.attack !== 1) {
  throw new Error('SLIDE ATTACK fired debuff when Attack Area was NOT Shoyo Hinata!');
}

// 10b) SLIDE ATTACK with Set=Tobio Kageyama + Attack=Shoyo Hinata (MATCH!) -> Applies max_blockers=1 debuff!
const slGood = engine.createMatch(testDeck, testDeck, { 1: 'P1', 2: 'P2' }, 1, { mulligan: false });
slGood.phase = 'attack';
slGood.turnPlayer = 1;
slGood.zones[1].set = { ...nekomaChar('kag-2', 'Tobio Kageyama', 1, 1), school: 'Karasuno' };
slGood.zones[1].attack = { ...nekomaChar('hin-2', 'Shoyo Hinata', 1, 1), school: 'Karasuno' };
slGood.rally.playedInCurrentPhase = true;
slGood.hands[1] = [{ ...slideRaw, uniqueId: 'sl-2', turnBuffs: { serve: 0, block: 0, receive: 0, toss: 0, attack: 0 }, statOverrides: {} }];
engine.applyAction(slGood, { type: 'playCard', cardUniqueId: 'sl-2' });
if (!slGood.pendingDebuffs[2].some((d) => d.type === 'max_blockers' && d.max === 1)) {
  throw new Error('SLIDE ATTACK did NOT apply max_blockers=1 when Set=Kageyama and Attack=Hinata!');
}

// 10c) HV-PR-051 when Attack Area is NOT Hajime Iwaizumi -> Draw 1, must NOT pay 2 Attack Guts or buff +2!
const iwBad = engine.createMatch(testDeck, testDeck, { 1: 'P1', 2: 'P2' }, 1, { mulligan: false });
iwBad.phase = 'attack';
iwBad.turnPlayer = 1;
iwBad.zones[1].attack = { ...nekomaChar('oik-1', 'Toru Oikawa', 1, 1), school: 'Aoba Johsai' };
iwBad.guts[1].attack = [nekomaChar('ig1', 'G1'), nekomaChar('ig2', 'G2')];
iwBad.rally.playedInCurrentPhase = true;
iwBad.hands[1] = [{ ...iwaEvRaw, uniqueId: 'iw-1', turnBuffs: { serve: 0, block: 0, receive: 0, toss: 0, attack: 0 }, statOverrides: {} }];
engine.applyAction(iwBad, { type: 'playCard', cardUniqueId: 'iw-1' });
if (iwBad.guts[1].attack.length !== 2 || iwBad.zones[1].attack.turnBuffs.attack !== 0 || iwBad.hands[1].length !== 1) {
  throw new Error('HV-PR-051 paid Guts or buffed when Attack Area was NOT Hajime Iwaizumi!');
}
console.log('PASS: Conditional If/And gating (SLIDE ATTACK, HV-PR-051 sub-cost, per-effect conds) passed!');

// Stress Test: 30 full Bot-vs-Bot matches
const decks = [
  { 'HV-D01-001-EN-D': 4, 'HV-D01-002-EN-D': 4, 'HV-D01-003-EN-D': 4, 'HV-D01-004-EN-D': 3, 'HV-D01-005-EN-D': 3, 'HV-D01-006-EN-D': 3, 'HV-D01-007-EN-D': 2, 'HV-D01-008-EN-D': 3, 'HV-D01-009-EN-D': 3, 'HV-D01-010-EN-D': 3, 'HV-D01-011-EN-D': 4, 'HV-D01-012-EN-D': 4 },
  { 'HV-D02-001-EN-D': 4, 'HV-D02-002-EN-D': 4, 'HV-D02-003-EN-D': 4, 'HV-D02-004-EN-D': 3, 'HV-D02-005-EN-D': 3, 'HV-D02-006-EN-D': 3, 'HV-D02-007-EN-D': 3, 'HV-D02-008-EN-D': 3, 'HV-D02-009-EN-D': 3, 'HV-D02-010-EN-D': 2, 'HV-D02-011-EN-D': 4, 'HV-D02-012-EN-D': 4 },
  { 'HV-D03-001-EN-D': 4, 'HV-D03-002-EN-D': 4, 'HV-D03-003-EN-D': 3, 'HV-D03-004-EN-D': 3, 'HV-D03-005-EN-D': 3, 'HV-D03-006-EN-D': 3, 'HV-D03-007-EN-D': 3, 'HV-D03-008-EN-D': 3, 'HV-D03-009-EN-D': 2, 'HV-D03-010-EN-D': 2, 'HV-D03-011-EN-D': 2, 'HV-D03-012-EN-D': 4, 'HV-D03-013-EN-D': 4 },
];

let completed = 0;
let totalTurns = 0;
for (let m = 0; m < 30; m++) {
  const s = engine.createMatch(decks[m % 3], decks[(m + 1) % 3], { 1: 'Bot A', 2: 'Bot B' }, (m % 2) + 1);
  let steps = 0;
  while (!s.winner && steps < 400) {
    const actor = s.pendingPrompt ? (s.pendingPrompt.simultaneous ? s.pendingPrompt.pendingPlayers[0] : s.pendingPrompt.player) : s.turnPlayer;
    const act = chooseBotAction(engine, s, actor);
    if (!act) throw new Error(`Bot stuck at step ${steps}, phase=${s.phase}, prompt=${JSON.stringify(s.pendingPrompt)}`);
    engine.applyAction(s, act);
    steps++;
  }
  if (!s.winner) throw new Error(`Match ${m} did not finish within 400 steps!`);
  completed++;
  totalTurns += s.turnNumber;
}
console.log(`PASS: ${completed}/30 Bot-vs-Bot matches completed cleanly (avg ${(totalTurns / completed).toFixed(1)} turns/match)!`);

// Test 11: Set 3 (HV-P03) Auto-Skills & Youth/Pseudo-Youth Bot-vs-Bot Matches
const makeP03Inst = (cardId, uid) => {
  const c = cards.find((x) => x.cardId === cardId);
  if (!c) throw new Error('Missing HV-P03 card: ' + cardId);
  return { ...c, uniqueId: uid, effectiveName: c.name, turnBuffs: { serve: 0, block: 0, receive: 0, toss: 0, attack: 0 }, statOverrides: {} };
};

// 11a) HV-P03-001 Shoyo Hinata (Ball Boy): [Attack Phase][Hand][Turn 1] -> place self into Event Area, branch 2 enabled only at 6+ Events
const p03BallBoy = engine.createMatch(testDeck, testDeck, { 1: 'P1', 2: 'P2' }, 1, { mulligan: false });
p03BallBoy.phase = 'attack';
p03BallBoy.turnPlayer = 1;
p03BallBoy.zones[1].attack = makeP03Inst('HV-P03-003-S', 'py-atk'); // Pseudo-Youth char on court
p03BallBoy.zones[1].receive = makeP03Inst('HV-P03-007-I', 'py-rec');
p03BallBoy.rally.playedInCurrentPhase = true;
// Put 5 cards in Event Area first -> placing Hinata into Event Area makes 6 -> branch_1 MUST be enabled!
for (let i = 0; i < 5; i++) p03BallBoy.events[1].push(makeP03Inst('HV-P03-084-N', 'ev-pre-' + i));
p03BallBoy.drops[1].push(makeP03Inst('HV-P03-012-R', 'drop-char-1'));
const hinataBB = makeP03Inst('HV-P03-001-I', 'bb-hinata');
p03BallBoy.hands[1] = [hinataBB];
const legalBB = engine.getLegalHandActions(p03BallBoy, 1);
if (!legalBB.some((a) => a.kind === 'hand_trap' && a.cardUniqueId === 'bb-hinata')) {
  throw new Error('HV-P03-001 Ball Boy hand skill not legal in Attack Phase with all Pseudo-Youth chars!');
}
engine.applyAction(p03BallBoy, { type: 'useHandTrap', cardUniqueId: 'bb-hinata' });
if (!p03BallBoy.events[1].some((c) => c.uniqueId === 'bb-hinata') || p03BallBoy.events[1].length !== 6) {
  throw new Error('HV-P03-001 did not move from hand to Event Area (expected 6 events)!');
}
if (!p03BallBoy.pendingPrompt || p03BallBoy.pendingPrompt.options?.length !== 2 || p03BallBoy.pendingPrompt.options[1].disabled) {
  throw new Error('HV-P03-001 branch_1 should be enabled when Event Area reaches 6!');
}
engine.applyAction(p03BallBoy, { type: 'resolvePrompt', choice: 'branch_1' });
engine.applyAction(p03BallBoy, { type: 'resolvePrompt', selectedIds: ['drop-char-1'] });
if (!p03BallBoy.hands[1].some((c) => c.uniqueId === 'drop-char-1')) {
  throw new Error('HV-P03-001 branch_1 did not recover character from Drop Area to hand!');
}

// 11b) HV-P03-011 Tsutomu Goshiki: [Receive Phase][Hand] official Event-step timing -> illegal BEFORE placing receiver, legal AFTER placing receiver -> enters Receive Area from Drop with +4 Receive!
const p03Goshiki = engine.createMatch(testDeck, testDeck, { 1: 'P1', 2: 'P2' }, 1, { mulligan: false });
p03Goshiki.phase = 'receive';
p03Goshiki.turnPlayer = 1;
p03Goshiki.incoming = { type: 'attack', power: 5, fromPlayer: 2 };
p03Goshiki.rally.playedInCurrentPhase = false;
p03Goshiki.zones[1].serve = makeP03Inst('HV-P03-004-N', 'py-srv');
for (let i = 0; i < 4; i++) p03Goshiki.events[1].push(makeP03Inst('HV-P03-084-N', 'g-ev-' + i));
const goshikiHand = makeP03Inst('HV-P03-011-I', 'goshiki-1');
p03Goshiki.hands[1] = [goshikiHand];
if (engine.getLegalHandActions(p03Goshiki, 1).some((a) => a.kind === 'hand_trap' && a.cardUniqueId === 'goshiki-1')) {
  throw new Error('HV-P03-011 Goshiki hand skill must NOT be legal before playing a Receive character!');
}
p03Goshiki.zones[1].receive = makeP03Inst('HV-P03-007-I', 'py-rec-prev');
p03Goshiki.rally.playedInCurrentPhase = true;
if (!engine.getLegalHandActions(p03Goshiki, 1).some((a) => a.kind === 'hand_trap' && a.cardUniqueId === 'goshiki-1')) {
  throw new Error('HV-P03-011 Goshiki hand skill not legal after playing in Receive Phase!');
}
engine.applyAction(p03Goshiki, { type: 'useHandTrap', cardUniqueId: 'goshiki-1' });
if (p03Goshiki.zones[1].receive?.uniqueId !== 'goshiki-1') {
  throw new Error('HV-P03-011 Goshiki did not enter Receive Area from Drop!');
}
const gRec = engine.getCardStat(p03Goshiki, 1, p03Goshiki.zones[1].receive, 'receive', 'receive');
if (gRec !== Number(goshikiHand.receive) + 4) {
  throw new Error(`HV-P03-011 Goshiki Receive stat wrong! Got ${gRec}, expected ${Number(goshikiHand.receive) + 4}`);
}

// 11c) HV-P03-020 Tobio Kageyama: watch_enter Attack (orig >= 3) -> drop Youth Event -> Back Attack (4) + Offense protection + HV-P03-091 draw-on-drop!
const p03Kag = engine.createMatch(testDeck, testDeck, { 1: 'P1', 2: 'P2' }, 1, { mulligan: false });
p03Kag.phase = 'attack';
p03Kag.turnPlayer = 1;
p03Kag.zones[1].receive = makeP03Inst('HV-P03-020-I', 'kag-rec');
const youthEv83 = makeP03Inst('HV-P03-083-N', 'yev-83');
p03Kag.events[1].push(youthEv83);
p03Kag.rally.drawOnDropEventIds = ['yev-83'];
const hinataAtk3 = makeP03Inst('HV-P03-002-R', 'hosh-atk'); // orig attack = 3
p03Kag.hands[1] = [hinataAtk3];
engine.applyAction(p03Kag, { type: 'playCard', cardUniqueId: 'hosh-atk' });
// Hoshiumi also has an optional enter skill (drop Youth Event) -> resolve/decline until Kageyama watch_enter triggers
let safety = 0;
while (p03Kag.pendingPrompt && safety++ < 6) {
  if (p03Kag.pendingPrompt.onResolve?.cardId === 'HV-P03-020-I') {
    engine.applyAction(p03Kag, { type: 'resolvePrompt', accepted: true });
  } else if (p03Kag.pendingPrompt.onResolve?.type === 'skill_confirm') {
    engine.applyAction(p03Kag, { type: 'resolvePrompt', accepted: false });
  } else if (p03Kag.pendingPrompt.mode === 'select_cards') {
    engine.applyAction(p03Kag, { type: 'resolvePrompt', selectedIds: [p03Kag.pendingPrompt.candidates[0].uniqueId] });
  } else {
    break;
  }
}
if (!p03Kag.zones[1].attack || p03Kag.zones[1].attack.uniqueId !== 'kag-rec') {
  throw new Error('HV-P03-020 Back Attack did not move Kageyama to Attack Area!');
}
if (engine.getCardStat(p03Kag, 1, p03Kag.zones[1].attack, 'attack', 'attack') !== 4) {
  throw new Error('HV-P03-020 Back Attack (4) did not set Attack to 4!');
}
if (!p03Kag.rally.offenseProtected || p03Kag.hands[1].length !== 1) {
  throw new Error(`HV-P03-020 offense protection (${p03Kag.rally.offenseProtected}) or HV-P03-091 draw-on-drop (hand=${p03Kag.hands[1].length}) failed!`);
}

// 11d) HV-P03-099 Event: drops up to 2 opponent Event Area characters -> puts them in opp Drop Area
const p03UshiEv = engine.createMatch(testDeck, testDeck, { 1: 'P1', 2: 'P2' }, 1, { mulligan: false });
p03UshiEv.phase = 'attack';
p03UshiEv.turnPlayer = 1;
p03UshiEv.zones[1].attack = makeP03Inst('HV-P03-067-R', 'ushi-atk');
p03UshiEv.rally.playedInCurrentPhase = true;
p03UshiEv.events[2] = [
  makeP03Inst('HV-P03-001-I', 'opp-bb-1'),
  makeP03Inst('HV-P03-013-N', 'opp-bb-2'),
  makeP03Inst('HV-P03-084-N', 'opp-ev-real'), // event card must stay!
];
p03UshiEv.hands[1] = [makeP03Inst('HV-P03-099-N', 'ev-99')];
engine.applyAction(p03UshiEv, { type: 'playCard', cardUniqueId: 'ev-99' });
if (p03UshiEv.events[2].length !== 1 || p03UshiEv.events[2][0].uniqueId !== 'opp-ev-real' || p03UshiEv.drops[2].length !== 2 || p03UshiEv.zones[1].attack.turnBuffs.attack !== 2) {
  throw new Error('HV-P03-099 did not drop opponent Event Area characters and grant +2 Attack to Wakatoshi Ushijima!');
}

// 11e) 10 Bot-vs-Bot full matches using Set 3 Youth & Pseudo-Youth decks!
const p03YouthDeck = {
  'HV-P03-020-I': 3, 'HV-P03-021-I': 3, 'HV-P03-022-R': 3, 'HV-P03-023-I': 3,
  'HV-P03-024-S': 3, 'HV-P03-025-R': 3, 'HV-P03-026-S': 3, 'HV-P03-027-R': 3,
  'HV-P03-028-S': 3, 'HV-P03-029-R': 3, 'HV-P03-030-R': 2,
  'HV-P03-083-N': 2, 'HV-P03-084-N': 2, 'HV-P03-085-S': 2, 'HV-P03-087-N': 2,
};
const p03PseudoDeck = {
  'HV-P03-001-I': 3, 'HV-P03-002-R': 3, 'HV-P03-003-S': 3, 'HV-P03-004-N': 3,
  'HV-P03-005-S': 3, 'HV-P03-007-I': 3, 'HV-P03-009-S': 3, 'HV-P03-011-I': 3,
  'HV-P03-013-N': 3, 'HV-P03-014-N': 3, 'HV-P03-016-S': 2,
  'HV-P03-078-N': 2, 'HV-P03-079-N': 2, 'HV-P03-081-R': 2, 'HV-P03-082-R': 2,
};
let p03Done = 0;
for (let m = 0; m < 10; m++) {
  const s = engine.createMatch(p03YouthDeck, p03PseudoDeck, { 1: 'Youth Bot', 2: 'Pseudo-Youth Bot' }, (m % 2) + 1);
  let steps = 0;
  while (!s.winner && steps < 450) {
    const actor = s.pendingPrompt ? (s.pendingPrompt.simultaneous ? s.pendingPrompt.pendingPlayers[0] : s.pendingPrompt.player) : s.turnPlayer;
    const act = chooseBotAction(engine, s, actor);
    if (!act) throw new Error(`HV-P03 Bot stuck at step ${steps}, phase=${s.phase}, prompt=${JSON.stringify(s.pendingPrompt)}`);
    engine.applyAction(s, act);
    steps++;
  }
  if (!s.winner) throw new Error(`HV-P03 Match ${m} did not finish within 450 steps!`);
  p03Done++;
}
console.log(`PASS: HV-P03 Auto-Skills (Ball Boy 001, Goshiki 011, Kageyama Back Attack 020 + 091, Ushijima 099) & ${p03Done}/10 Youth vs Pseudo-Youth matches passed cleanly!`);

// Test 12: Set 4 (HV-P04: Talent and Sense) Auto-Skills & Bot-vs-Bot Matches
const makeP04Inst = (cardId, uid) => {
  const c = cards.find((x) => x.cardId === cardId);
  if (!c) throw new Error('Missing HV-P04 card: ' + cardId);
  return { ...c, uniqueId: uid, effectiveName: c.name, turnBuffs: { serve: 0, block: 0, receive: 0, toss: 0, attack: 0 }, statOverrides: {} };
};

// 12a) HV-P04-011 Koshi Sugawara: Synchronized Attack <Karasuno> (3) when non-Li Karasuno Attack char enters from hand & <=5 Events
const p04Suga = engine.createMatch(testDeck, testDeck, { 1: 'P1', 2: 'P2' }, 1, { mulligan: false });
p04Suga.phase = 'attack';
p04Suga.turnPlayer = 1;
p04Suga.zones[1].set = makeP04Inst('HV-P04-011-I', 'suga-set');
p04Suga.hands[1] = [makeP04Inst('HV-P04-003-N', 'tsuki-atk')]; // Karasuno MB orig attack=3
engine.applyAction(p04Suga, { type: 'playCard', cardUniqueId: 'tsuki-atk' });
if (engine.getCardStat(p04Suga, 1, p04Suga.zones[1].attack, 'attack', 'attack') !== 6) {
  throw new Error('HV-P04-011 Sugawara Synchronized Attack (3) did not buff Tsukishima from 3 to 6!');
}

// 12b) HV-P04-039 Yuji Terushima: mill top 3 -> 2 Events among them -> +2 +2 = +4 Attack!
const p04Teru = engine.createMatch(testDeck, testDeck, { 1: 'P1', 2: 'P2' }, 1, { mulligan: false });
p04Teru.phase = 'attack';
p04Teru.turnPlayer = 1;
p04Teru.decks[1].push(makeP04Inst('HV-P04-040-N', 'm-ch'), makeP04Inst('HV-P04-093-R', 'm-ev1'), makeP04Inst('HV-P04-094-N', 'm-ev2'));
p04Teru.hands[1] = [makeP04Inst('HV-P04-039-S', 'teru-atk')];
engine.applyAction(p04Teru, { type: 'playCard', cardUniqueId: 'teru-atk' });
if (!p04Teru.pendingPrompt) throw new Error('HV-P04-039 Terushima did not prompt!');
engine.applyAction(p04Teru, { type: 'resolvePrompt', accepted: true });
if (engine.getCardStat(p04Teru, 1, p04Teru.zones[1].attack, 'attack', 'attack') !== 6) {
  throw new Error('HV-P04-039 Terushima did not gain +4 Attack (2 -> 6) from 2 milled Events!');
}

// 12c) HV-P04-046 Takeru Nakashima: pay 3 Guts -> +1 Attack + Block Out (2) -> opp block power reduced by 2!
const p04Naka = engine.createMatch(testDeck, testDeck, { 1: 'P1', 2: 'P2' }, 1, { mulligan: false });
p04Naka.phase = 'attack';
p04Naka.turnPlayer = 1;
p04Naka.guts[1].attack = [makeP04Inst('HV-P04-047-N', 'ng1'), makeP04Inst('HV-P04-049-R', 'ng2'), makeP04Inst('HV-P04-050-N', 'ng3')];
p04Naka.hands[1] = [makeP04Inst('HV-P04-046-S', 'naka-atk')];
engine.applyAction(p04Naka, { type: 'playCard', cardUniqueId: 'naka-atk' });
engine.applyAction(p04Naka, { type: 'resolvePrompt', accepted: true });
if (!p04Naka.pendingDebuffs[2].some((d) => d.type === 'block_out' && d.amount === 2)) {
  throw new Error('HV-P04-046 Nakashima did not apply Block Out (2) debuff!');
}

// 12d) HV-P04-083 Tactical One-Point Two-Setter: returns Kageyama to hand, plays Sugawara from hand with Set=3!
const p04Swap = engine.createMatch(testDeck, testDeck, { 1: 'P1', 2: 'P2' }, 1, { mulligan: false });
p04Swap.phase = 'set';
p04Swap.turnPlayer = 1;
p04Swap.zones[1].set = makeP04Inst('HV-P04-002-S', 'kag-set');
p04Swap.rally.playedInCurrentPhase = true;
p04Swap.hands[1] = [makeP04Inst('HV-P04-010-H', 'suga-hand'), makeP04Inst('HV-P04-083-N', 'ev-83')];
engine.applyAction(p04Swap, { type: 'playCard', cardUniqueId: 'ev-83' });
if (p04Swap.zones[1].set?.name !== 'Koshi Sugawara' || engine.getCardStat(p04Swap, 1, p04Swap.zones[1].set, 'toss', 'set') !== 3) {
  throw new Error('HV-P04-083 did not swap Kageyama for Sugawara with Set=3!');
}

// 12e) 10 Bot-vs-Bot full matches using Set 4 Aoba Johsai vs Johzenji/Wakutani decks!
const p04AobaDeck = {
  'HV-P04-015-H': 3, 'HV-P04-016-I': 3, 'HV-P04-018-N': 3, 'HV-P04-020-I': 3,
  'HV-P04-021-R': 3, 'HV-P04-022-N': 3, 'HV-P04-023-S': 3, 'HV-P04-025-S': 3,
  'HV-P04-027-R': 3, 'HV-P04-028-N': 3, 'HV-P04-030-N': 2,
  'HV-P04-085-N': 2, 'HV-P04-086-R': 2, 'HV-P04-088-S': 2, 'HV-P04-089-N': 2,
};
const p04JohWakuDeck = {
  'HV-P04-039-S': 3, 'HV-P04-040-N': 3, 'HV-P04-041-R': 3, 'HV-P04-043-N': 3,
  'HV-P04-045-N': 3, 'HV-P04-046-S': 3, 'HV-P04-047-N': 3, 'HV-P04-048-R': 3,
  'HV-P04-049-R': 3, 'HV-P04-050-N': 3, 'HV-P04-051-N': 2,
  'HV-P04-093-R': 2, 'HV-P04-094-N': 2, 'HV-P04-096-R': 2, 'HV-P04-098-N': 2,
};
let p04Done = 0;
for (let m = 0; m < 10; m++) {
  const s = engine.createMatch(p04AobaDeck, p04JohWakuDeck, { 1: 'Aoba P04 Bot', 2: 'Johzenji/Wakunan Bot' }, (m % 2) + 1);
  let steps = 0;
  while (!s.winner && steps < 450) {
    const actor = s.pendingPrompt ? (s.pendingPrompt.simultaneous ? s.pendingPrompt.pendingPlayers[0] : s.pendingPrompt.player) : s.turnPlayer;
    const act = chooseBotAction(engine, s, actor);
    if (!act) throw new Error(`HV-P04 Bot stuck at step ${steps}, phase=${s.phase}, prompt=${JSON.stringify(s.pendingPrompt)}`);
    engine.applyAction(s, act);
    steps++;
  }
  if (!s.winner) throw new Error(`HV-P04 Match ${m} did not finish within 450 steps!`);
  p04Done++;
}
console.log(`PASS: HV-P04 Auto-Skills (Sugawara 011, Terushima 039, Nakashima 046 Block Out, Two-Setter 083) & ${p04Done}/10 Set 4 matches passed cleanly!`);

// 13) New JP Promo Auto-Skills (HV-PR-057..106)
const makePrInst = (cardId, uid) => {
  const base = cards.find((c) => c.cardId === cardId);
  if (!base) throw new Error(`Missing Promo card ${cardId}`);
  return { ...base, uniqueId: uid, effectiveName: base.name, turnBuffs: { serve: 0, block: 0, receive: 0, toss: 0, attack: 0 }, statOverrides: {} };
};

// 13a) Duo Libero dash stats on HV-PR-057 & HV-PR-059
if (!engine.hasDashStat(makePrInst('HV-PR-057-P', 'pr57'), 'serve') || !engine.hasDashStat(makePrInst('HV-PR-059-P', 'pr59'), 'block')) {
  throw new Error('HV-PR-057 / HV-PR-059 Duo Libero dashStats not enforced!');
}

// 13b) HV-PR-080 Shoyo Hinata: Set=Kageyama + pay 3 Shoyo Hinata Guts -> +6 Attack
const pr80 = engine.createMatch(testDeck, testDeck, { 1: 'P1', 2: 'P2' }, 1, { mulligan: false });
pr80.phase = 'attack';
pr80.turnPlayer = 1;
pr80.zones[1].set = makePrInst('HV-PR-054-P', 'kag-set');
pr80.guts[1].attack = [makePrInst('HV-PR-053-P', 'hg1'), makePrInst('HV-PR-053-P', 'hg2'), makePrInst('HV-PR-053-P', 'hg3')];
pr80.hands[1] = [makePrInst('HV-PR-080-P', 'hinata-80')];
engine.applyAction(pr80, { type: 'playCard', cardUniqueId: 'hinata-80' });
engine.applyAction(pr80, { type: 'resolvePrompt', accepted: true });
engine.applyAction(pr80, { type: 'resolvePrompt', selectedIds: ['hg1', 'hg2', 'hg3'] });
if (engine.getCardStat(pr80, 1, pr80.zones[1].attack, 'attack', 'attack') !== 6) {
  throw new Error(`HV-PR-080 Hinata Attack wrong! Got ${engine.getCardStat(pr80, 1, pr80.zones[1].attack, 'attack', 'attack')}, expected 6`);
}

// 13c) HV-PR-082 Taketora Yamamoto Hand Trap (Pay 3 Attack Guts -> Back Attack 5) + HV-PR-084 Event (+2 Attack)
const pr82 = engine.createMatch(testDeck, testDeck, { 1: 'P1', 2: 'P2' }, 1, { mulligan: false });
pr82.phase = 'attack';
pr82.turnPlayer = 1;
pr82.zones[1].attack = makePrInst('HV-PR-058-P', 'nekoma-atk3');
pr82.zones[1].attack.effectiveName = 'Tetsuro Kuroo';
pr82.rally.playedInCurrentPhase = true;
pr82.guts[1].attack = [makePrInst('HV-PR-075-P', 'ng1'), makePrInst('HV-PR-075-P', 'ng2'), makePrInst('HV-PR-075-P', 'ng3')];
pr82.hands[1] = [makePrInst('HV-PR-082-P', 'yama-82'), makePrInst('HV-PR-084-P', 'ev-84')];
if (!engine.getLegalHandActions(pr82, 1).some((a) => a.kind === 'hand_trap' && a.cardUniqueId === 'yama-82')) {
  throw new Error('HV-PR-082 Yamamoto Hand Trap not legal!');
}
engine.applyAction(pr82, { type: 'useHandTrap', cardUniqueId: 'yama-82' });
if (pr82.zones[1].attack?.uniqueId !== 'yama-82' || engine.getCardStat(pr82, 1, pr82.zones[1].attack, 'attack', 'attack') !== 5) {
  throw new Error('HV-PR-082 Yamamoto did not Back Attack (5) from hand!');
}
engine.applyAction(pr82, { type: 'playCard', cardUniqueId: 'ev-84' });
if (engine.getCardStat(pr82, 1, pr82.zones[1].attack, 'attack', 'attack') !== 7) {
  throw new Error(`HV-PR-084 did not grant +2 Attack to skill-entered Yamamoto! Got ${engine.getCardStat(pr82, 1, pr82.zones[1].attack, 'attack', 'attack')}`);
}

// 13d) HV-PR-098 Tsukishima + HV-PR-099 Goshiki (per 3 events +1 Attack + Offense protection) + HV-PR-101 Event (recover Ball Boy)
const pr99 = engine.createMatch(testDeck, testDeck, { 1: 'P1', 2: 'P2' }, 1, { mulligan: false });
pr99.phase = 'attack';
pr99.turnPlayer = 1;
pr99.zones[1].set = makePrInst('HV-PR-098-P', 'tsuki-98');
pr99.guts[1].set = [makePrInst('HV-P03-010-N', 'sg1'), makePrInst('HV-P03-010-N', 'sg2')];
pr99.guts[1].attack = [makePrInst('HV-P03-010-N', 'ag1'), makePrInst('HV-P03-010-N', 'ag2')];
for (let i = 0; i < 6; i++) pr99.events[1].push(makePrInst('HV-P03-081-R', 'ev-' + i));
pr99.events[1].push(makePrInst('HV-P03-001-I', 'bb-ev'));
pr99.hands[1] = [makePrInst('HV-PR-099-P', 'gosh-99'), makePrInst('HV-PR-101-P', 'ev-101')];
engine.applyAction(pr99, { type: 'playCard', cardUniqueId: 'gosh-99' });
// Goshiki enter prompt + Tsukishima watch_enter prompt
engine.applyAction(pr99, { type: 'resolvePrompt', accepted: true });
engine.applyAction(pr99, { type: 'resolvePrompt', accepted: true });
if (pr99.pendingPrompt) engine.applyAction(pr99, { type: 'resolvePrompt', selectedIds: [] });
if (pr99.pendingPrompt?.mode === 'order_bottom') {
  engine.applyAction(pr99, { type: 'resolvePrompt', selectedIds: pr99.pendingPrompt.candidates.map((c) => c.uniqueId) });
}
// Base 2 + Goshiki (+1 + floor(7/3)=2 = +3) + Tsukishima (+2) = 7 Attack + offenseProtected
const g99Atk = engine.getCardStat(pr99, 1, pr99.zones[1].attack, 'attack', 'attack');
if (g99Atk !== 7 || !pr99.rally.offenseProtected) {
  throw new Error(`HV-PR-098/099 combo failed! Attack=${g99Atk} (expected 7), protected=${pr99.rally.offenseProtected}`);
}
// Play HV-PR-101 (8th card in Event Area) -> +1 Attack (total 8) & recover Ball Boy from Event Area!
engine.applyAction(pr99, { type: 'playCard', cardUniqueId: 'ev-101' });
if (!pr99.pendingPrompt || !pr99.pendingPrompt.candidates.some((c) => c.uniqueId === 'bb-ev')) {
  throw new Error('HV-PR-101 did not prompt to recover Ball Boy from Event Area at 8+ events!');
}
engine.applyAction(pr99, { type: 'resolvePrompt', selectedIds: ['bb-ev'] });
if (!pr99.hands[1].some((c) => c.uniqueId === 'bb-ev')) {
  throw new Error('HV-PR-101 did not add Ball Boy to hand!');
}

// 13e) 6 Bot-vs-Bot matches using Set 3-4 Promo-heavy decks!
const prPromoDeckA = {
  'HV-PR-080-P': 3, 'HV-PR-097-P': 3, 'HV-PR-106-P': 3, 'HV-PR-053-P': 4,
  'HV-PR-054-P': 4, 'HV-PR-057-P': 3, 'HV-PR-071-P': 3, 'HV-PR-074-P': 3,
  'HV-PR-096-P': 3, 'HV-PR-102-P': 3, 'HV-PR-063-P': 2, 'HV-PR-078-P': 2,
  'HV-PR-085-PC': 1, 'HV-P01-078-EN-R': 3,
};
const prPromoDeckB = {
  'HV-PR-098-P': 3, 'HV-PR-099-P': 4, 'HV-PR-101-P': 3, 'HV-P03-001-I': 4,
  'HV-P03-003-S': 3, 'HV-P03-007-I': 3, 'HV-P03-009-S': 3, 'HV-P03-010-N': 3,
  'HV-P03-011-I': 3, 'HV-P03-016-S': 3, 'HV-P04-074-S': 3,
  'HV-P03-081-R': 3, 'HV-P03-082-R': 2,
};
let prDone = 0;
for (let m = 0; m < 6; m++) {
  const s = engine.createMatch(prPromoDeckA, prPromoDeckB, { 1: 'Promo Karasuno', 2: 'Promo Pseudo-Youth' }, (m % 2) + 1);
  let steps = 0;
  while (!s.winner && steps < 450) {
    const actor = s.pendingPrompt ? (s.pendingPrompt.simultaneous ? s.pendingPrompt.pendingPlayers[0] : s.pendingPrompt.player) : s.turnPlayer;
    const act = chooseBotAction(engine, s, actor);
    if (!act) throw new Error(`HV-PR Bot stuck at step ${steps}, phase=${s.phase}, prompt=${JSON.stringify(s.pendingPrompt)}`);
    engine.applyAction(s, act);
    steps++;
  }
  if (!s.winner) throw new Error(`HV-PR Match ${m} did not finish within 450 steps!`);
  prDone++;
}
console.log(`PASS: HV-PR Set 3-4 Promo Auto-Skills (080 Hinata, 082/084 Yamamoto, 098/099/101 Pseudo-Youth, Duo Libero dash) & ${prDone}/6 Promo Bot matches passed cleanly!`);
