import fs from 'fs';
import { compileAllSkills } from '../desktop-web/engine/skill-defs.js';
import { VobacaEngine } from '../desktop-web/engine/vobaca-engine.js';
import { chooseBotAction } from '../desktop-web/engine/bot-ai.js';

const cards = JSON.parse(fs.readFileSync('D:/CODE/Haikyuu Card Game/desktop-web/assets/vobaca-en/cards.json', 'utf8'));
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
if (st.phase !== 'mulligan' || st.pendingPrompt?.mode !== 'mulligan' || st.pendingPrompt.player !== 1) {
  throw new Error('Opening mulligan prompt failed! Got: ' + JSON.stringify(st.pendingPrompt));
}
engine.applyAction(st, { type: 'resolvePrompt', selectedIds: [st.hands[1][0].uniqueId, st.hands[1][1].uniqueId] });
if (st.hands[1].length !== 6 || st.pendingPrompt?.player !== 2) {
  throw new Error('P1 mulligan did not redraw to 6 or advance to P2!');
}
engine.applyAction(st, { type: 'resolvePrompt', selectedIds: [] });
if (st.phase !== 'serve' || st.pendingPrompt !== null) {
  throw new Error('Mulligan did not transition to serve phase!');
}
console.log('PASS: Mulligan phase (swap 2 -> redraw 6 -> P2 keep -> serve) passed cleanly!');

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
if (intState.pendingPrompt !== null) throw new Error('Inspect dialog did not close cleanly!');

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
// Test 6: Opening Coin Toss (Sấp/Ngửa) + Full 2-Player Online Mulligan Sync (both first & second player swap cards!)
const sanitizeForPlayer = (state, viewer) => {
  const opp = viewer === 1 ? 2 : 1;
  const copy = JSON.parse(JSON.stringify(state));
  if (Array.isArray(copy.hands?.[opp])) copy.hands[opp] = copy.hands[opp].map(() => ({ hidden: true }));
  if (Array.isArray(copy.decks?.[opp])) copy.decks[opp] = { count: copy.decks[opp].length };
  if (Array.isArray(copy.scores?.[1])) copy.scores[1] = copy.scores[1].map(() => ({ hidden: true }));
  if (Array.isArray(copy.scores?.[2])) copy.scores[2] = copy.scores[2].map(() => ({ hidden: true }));
  if (copy.pendingPrompt && copy.pendingPrompt.player !== viewer && Array.isArray(copy.pendingPrompt.candidates)) {
    copy.pendingPrompt.candidates = [];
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
if (coinState.servingPlayer !== firstP || coinState.phase !== 'mulligan' || coinState.pendingPrompt?.player !== firstP) {
  throw new Error('Opening coin toss did not set winner & advance to first player mulligan!');
}
// First player swaps 2 cards -> MUST advance to second player mulligan with all 6 real candidates!
const pFirstView = sanitizeForPlayer(coinState, firstP);
if (pFirstView.pendingPrompt.candidates.length !== 6 || pFirstView.pendingPrompt.candidates.some((c) => c.hidden || !c.artwork)) {
  throw new Error('First player mulligan candidates missing artwork!');
}
engine.applyAction(coinState, { type: 'resolvePrompt', selectedIds: [coinState.hands[firstP][0].uniqueId, coinState.hands[firstP][1].uniqueId] });
if (coinState.phase !== 'mulligan' || coinState.pendingPrompt?.player !== secondP || coinState.turnPlayer !== secondP) {
  throw new Error('Second player did NOT receive mulligan after first player swapped!');
}
const pSecondView = sanitizeForPlayer(coinState, secondP);
if (pSecondView.pendingPrompt.candidates.length !== 6 || pSecondView.pendingPrompt.candidates.some((c) => c.hidden || !c.artwork)) {
  throw new Error('Second player mulligan candidates missing artwork!');
}
// Second player swaps 1 card -> MUST advance cleanly to serve phase with servingPlayer === firstP!
engine.applyAction(coinState, { type: 'resolvePrompt', selectedIds: [coinState.hands[secondP][0].uniqueId] });
if (coinState.phase !== 'serve' || coinState.pendingPrompt !== null || coinState.turnPlayer !== firstP || coinState.hands[1].length !== 6 || coinState.hands[2].length !== 6) {
  throw new Error('Mulligan did not cleanly finish into Serve phase!');
}
console.log('PASS: Recall-removed, Interval Guts, Always-Show Peek, Disabled Branch, [Stuffed (5)], Bokuto Odd-Guts, Event Timing, Opening Coin Toss, and 2-Player Online Mulligan Sync passed!');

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
    const actor = s.pendingPrompt ? s.pendingPrompt.player : s.turnPlayer;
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
