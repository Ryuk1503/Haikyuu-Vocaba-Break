/**
 * HAIKYU!! VOBACA!! BREAK — Server-Authoritative Account, Economy & Admin API (Cloudflare D1)
 * - Username + Password auth (PBKDF2-SHA256 + 16-byte random salt + 30-day session tokens)
 * - Server-authoritative Coins, Dust, Collection, Pack/Box Rolling, Crafting, Dismantling,
 *   One-Time 7-Day Daily Check-In (Vietnam UTC+7 server date), Decks & Tournament sync
 * - Admin Management API (role === 'admin', managed strictly in D1 / Admin API)
 */
import { COMPACT_CARDS } from './card-catalog.js';

export const STARTING_COINS = 1500;
export const STARTING_DUST = 200;

export const RARITY_ECONOMY = {
  C: { craft: 30, dismantle: 10, tier: 0, rank: 1 },
  D: { craft: 30, dismantle: 10, tier: 0, rank: 1 },
  UC: { craft: 60, dismantle: 20, tier: 0, rank: 2 },
  CP: { craft: 60, dismantle: 20, tier: 2, rank: 4 },
  DP: { craft: 60, dismantle: 20, tier: 2, rank: 4 },
  R: { craft: 120, dismantle: 40, tier: 1, rank: 3 },
  UCP: { craft: 120, dismantle: 40, tier: 2, rank: 5 },
  P: { craft: 150, dismantle: 50, tier: 2, rank: 5 },
  RP: { craft: 220, dismantle: 75, tier: 2, rank: 6 },
  SR: { craft: 320, dismantle: 110, tier: 3, rank: 7 },
  SRP: { craft: 500, dismantle: 170, tier: 3, rank: 8 },
  UT: { craft: 500, dismantle: 170, tier: 4, rank: 9 },
  UTP: { craft: 800, dismantle: 280, tier: 4, rank: 10 },
  SEC: { craft: 800, dismantle: 280, tier: 4, rank: 11 },
};

const SR_PLUS_SET = new Set(['SR', 'SRP', 'UT', 'UTP', 'SEC']);
const PARALLEL_SET = new Set(['CP', 'UCP', 'RP', 'SRP', 'UTP', 'SEC', 'DP']);

const PRODUCTS = {
  'HV-P01-EN': { id: 'HV-P01-EN', kind: 'booster', packPrice: 150, packSize: 6, boxPrice: 1350, boxPacks: 10 },
  'HV-P02-EN': { id: 'HV-P02-EN', kind: 'booster', packPrice: 150, packSize: 6, boxPrice: 1350, boxPacks: 10 },
  'HV-P03': { id: 'HV-P03', kind: 'booster', packPrice: 150, packSize: 6, boxPrice: 1350, boxPacks: 10 },
  'HV-P04': { id: 'HV-P04', kind: 'booster', packPrice: 150, packSize: 6, boxPrice: 1350, boxPacks: 10 },
  'HV-PR-EN': { id: 'HV-PR-EN', kind: 'promo', packPrice: 200, packSize: 3, boxPrice: 900, boxPacks: 5 },
};

const DAILY_CHECKIN_REWARDS = [
  { day: 1, coins: 150, dust: 0, promoPack: false },
  { day: 2, coins: 0, dust: 80, promoPack: false },
  { day: 3, coins: 200, dust: 0, promoPack: false },
  { day: 4, coins: 0, dust: 120, promoPack: false },
  { day: 5, coins: 300, dust: 0, promoPack: false },
  { day: 6, coins: 0, dust: 200, promoPack: false },
  { day: 7, coins: 500, dust: 0, promoPack: true },
];

const STARTER_COLLECTION = {
  'HV-D01-001-EN-D': 4, 'HV-D01-002-EN-D': 4, 'HV-D01-003-EN-D': 4,
  'HV-D01-004-EN-D': 3, 'HV-D01-005-EN-D': 3, 'HV-D01-006-EN-D': 3,
  'HV-D01-007-EN-D': 2, 'HV-D01-008-EN-D': 3, 'HV-D01-009-EN-D': 3,
  'HV-D01-010-EN-D': 3, 'HV-D01-011-EN-D': 4, 'HV-D01-012-EN-D': 4,
  'HV-D02-001-EN-D': 4, 'HV-D02-002-EN-D': 4, 'HV-D02-003-EN-D': 4,
  'HV-D02-004-EN-D': 3, 'HV-D02-005-EN-D': 3, 'HV-D02-006-EN-D': 3,
  'HV-D02-007-EN-D': 3, 'HV-D02-008-EN-D': 3, 'HV-D02-009-EN-D': 3,
  'HV-D02-010-EN-D': 2, 'HV-D02-011-EN-D': 4, 'HV-D02-012-EN-D': 4,
  'HV-D03-001-EN-D': 4, 'HV-D03-002-EN-D': 4, 'HV-D03-003-EN-D': 3,
  'HV-D03-004-EN-D': 3, 'HV-D03-005-EN-D': 3, 'HV-D03-006-EN-D': 3,
  'HV-D03-007-EN-D': 3, 'HV-D03-008-EN-D': 3, 'HV-D03-009-EN-D': 2,
  'HV-D03-010-EN-D': 2, 'HV-D03-011-EN-D': 2, 'HV-D03-012-EN-D': 4,
  'HV-D03-013-EN-D': 4,
};

// Build fast O(1) catalog indexes once per isolate
const CARD_MAP = new Map();
const POOL_BY_SET = new Map();
for (const [cardId, setCode, rarity, isEvent] of COMPACT_CARDS) {
  const c = { cardId, setCode, rarity, isEvent: Boolean(isEvent) };
  CARD_MAP.set(cardId, c);
  if (!POOL_BY_SET.has(setCode)) POOL_BY_SET.set(setCode, { all: [], byRarity: {} });
  const bucket = POOL_BY_SET.get(setCode);
  bucket.all.push(c);
  if (!bucket.byRarity[rarity]) bucket.byRarity[rarity] = [];
  bucket.byRarity[rarity].push(c);
}

function getRarityInfo(r) {
  return RARITY_ECONOMY[r] || { craft: 60, dismantle: 20, tier: 0, rank: 1 };
}

function ensureStarterCards(col) {
  const out = { ...(col || {}) };
  for (const [cid, qty] of Object.entries(STARTER_COLLECTION)) {
    if ((Number(out[cid]) || 0) < qty) out[cid] = qty;
  }
  return out;
}

function getVietnamDateKey(nowMs = Date.now()) {
  const vn = new Date(nowMs + 7 * 60 * 60 * 1000);
  const y = vn.getUTCFullYear();
  const m = String(vn.getUTCMonth() + 1).padStart(2, '0');
  const d = String(vn.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function randomInt(max) {
  if (max <= 1) return 0;
  const arr = new Uint32Array(1);
  crypto.getRandomValues(arr);
  return arr[0] % max;
}

function randomFloat() {
  const arr = new Uint32Array(1);
  crypto.getRandomValues(arr);
  return arr[0] / 4294967296;
}

function pickRandom(arr, excludeIds = null) {
  if (!arr || arr.length === 0) return null;
  const pool = excludeIds ? arr.filter((c) => !excludeIds.has(c.cardId)) : arr;
  const src = pool.length > 0 ? pool : arr;
  return src[randomInt(src.length)];
}

function weightedPick(table) {
  const total = table.reduce((s, [, w]) => s + w, 0);
  if (total <= 0) return null;
  let roll = randomFloat() * total;
  for (const [val, w] of table) {
    roll -= w;
    if (roll <= 0) return val;
  }
  return table[table.length - 1][0];
}

function rollHitRarity(setCode, forceSrPlus = false, forceParallel = false) {
  const byR = POOL_BY_SET.get(setCode)?.byRarity || {};
  const avail = (r) => (byR[r]?.length || 0) > 0;
  if (forceSrPlus) {
    const t = [['SEC', 10], ['UTP', 6], ['UT', 12], ['SRP', 22], ['SR', 50]].filter(([r]) => avail(r));
    return weightedPick(t) || 'SR';
  }
  if (forceParallel) {
    const t = [['SEC', 6], ['UTP', 4], ['SRP', 18], ['RP', 32], ['UCP', 22], ['CP', 18]].filter(([r]) => avail(r));
    return weightedPick(t) || 'RP';
  }
  const t = [['SEC', 2.5], ['UTP', 1.5], ['UT', 3.0], ['SRP', 5.0], ['SR', 14.0], ['RP', 10.0], ['UCP', 7.0], ['CP', 7.0], ['R', 50.0]].filter(([r]) => avail(r));
  return weightedPick(t) || 'R';
}

function rollSingleBoosterPack(setCode, pityObj) {
  const bucket = POOL_BY_SET.get(setCode);
  if (!bucket) return [];
  const byR = bucket.byRarity;
  const used = new Set();
  const pulls = [];
  const addFrom = (rKey) => {
    const pool = byR[rKey]?.length ? byR[rKey] : bucket.all;
    const picked = pickRandom(pool, used);
    if (picked) {
      used.add(picked.cardId);
      pulls.push(picked);
    }
  };
  for (let i = 0; i < 3; i++) addFrom('C');
  addFrom('UC');
  if (randomFloat() < 0.12 && ((byR.CP?.length || 0) + (byR.UCP?.length || 0)) > 0) {
    addFrom(randomFloat() < 0.55 && byR.CP?.length ? 'CP' : (byR.UCP?.length ? 'UCP' : 'CP'));
  } else {
    addFrom('UC');
  }
  const curPity = Number(pityObj[setCode]) || 0;
  const hitRarity = rollHitRarity(setCode, curPity >= 9, false);
  addFrom(hitRarity);
  const last = pulls[pulls.length - 1];
  pityObj[setCode] = (last && SR_PLUS_SET.has(last.rarity)) ? 0 : curPity + 1;
  return pulls;
}

function rollSinglePromoPack(setCode = 'HV-PR-EN', count = 3) {
  const bucket = POOL_BY_SET.get(setCode);
  if (!bucket) return [];
  const used = new Set();
  const pulls = [];
  for (let i = 0; i < count; i++) {
    const c = pickRandom(bucket.all, used);
    if (c) {
      used.add(c.cardId);
      pulls.push(c);
    }
  }
  return pulls;
}

function toHex(bytes) {
  return [...new Uint8Array(bytes)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

function fromHex(hex) {
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i++) out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  return out;
}

async function hashPassword(password, saltHex = null) {
  const salt = saltHex ? fromHex(saltHex) : crypto.getRandomValues(new Uint8Array(16));
  const keyMat = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', salt, iterations: 100000, hash: 'SHA-256' }, keyMat, 256);
  return { hashHex: toHex(bits), saltHex: toHex(salt) };
}

function generateToken() {
  return toHex(crypto.getRandomValues(new Uint8Array(32)));
}

function parseJsonSafe(str, fallback) {
  try {
    return str ? JSON.parse(str) : fallback;
  } catch {
    return fallback;
  }
}

function hydrateUserRow(row) {
  if (!row) return null;
  const collection = ensureStarterCards(parseJsonSafe(row.collection_json, {}));
  const pity = { 'HV-P01-EN': 0, 'HV-P02-EN': 0, 'HV-P03': 0, 'HV-P04': 0, ...parseJsonSafe(row.pity_json, {}) };
  const stats = { packsOpened: 0, boxesOpened: 0, crafted: 0, ...parseJsonSafe(row.stats_json, {}) };
  const dailyCheckIn = { streak: 0, lastClaimDate: null, cycleCount: 0, ...parseJsonSafe(row.checkin_json, {}) };
  const customDecks = parseJsonSafe(row.custom_decks_json, []);
  const deletedPresets = parseJsonSafe(row.deleted_presets_json, []);
  const tournament = parseJsonSafe(row.tournament_json, null);
  return {
    id: row.id,
    username: row.username,
    displayName: row.display_name,
    role: row.role || 'player',
    coins: Math.max(0, Number(row.coins) || 0),
    dust: Math.max(0, Number(row.dust) || 0),
    collection,
    pity,
    stats,
    dailyCheckIn,
    customDecks: Array.isArray(customDecks) ? customDecks : [],
    deletedPresets: Array.isArray(deletedPresets) ? deletedPresets : [],
    selectedDeckId: row.selected_deck_id || 'preset_karasuno',
    tournament,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

const DAILY_MYSTERY_PACK_POOL = ['HV-P01-EN', 'HV-P02-EN', 'HV-P03', 'HV-P04', 'HV-PR-EN'];

export function timingSafeEqualHex(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length || a.length === 0) return false;
  const enc = new TextEncoder();
  const ba = enc.encode(a);
  const bb = enc.encode(b);
  if (ba.byteLength !== bb.byteLength) return false;
  if (typeof crypto?.subtle?.timingSafeEqual === 'function') {
    return crypto.subtle.timingSafeEqual(ba, bb);
  }
  let diff = 0;
  for (let i = 0; i < ba.length; i++) diff |= ba[i] ^ bb[i];
  return diff === 0;
}

function getPromoCodes(env) {
  // Promo codes are NEVER hardcoded in public source; configure via Cloudflare Worker secret `PROMO_CODES_JSON` when needed.
  if (!env?.PROMO_CODES_JSON) return {};
  const parsed = parseJsonSafe(env.PROMO_CODES_JSON, {});
  return (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) ? parsed : {};
}

function sanitizeCustomDecks(rawDecks) {
  if (!Array.isArray(rawDecks)) return [];
  const out = [];
  for (const d of rawDecks.slice(0, 30)) {
    if (!d || typeof d !== 'object') continue;
    const cleanCards = {};
    if (d.cards && typeof d.cards === 'object') {
      let keys = 0;
      for (const [cid, qty] of Object.entries(d.cards)) {
        if (keys >= 60) break;
        const n = Math.floor(Number(qty) || 0);
        if (n > 0 && n <= 40 && CARD_MAP.has(cid)) {
          cleanCards[cid] = n;
          keys++;
        }
      }
    }
    out.push({
      id: String(d.id || '').slice(0, 48),
      name: String(d.name || 'Deck').trim().slice(0, 40) || 'Deck',
      preset: false,
      cards: cleanCards,
    });
  }
  return out;
}

function ensureMailbox(user) {
  if (!user.stats || typeof user.stats !== 'object') user.stats = {};
  if (!Array.isArray(user.stats.mailbox)) user.stats.mailbox = [];
  if (!user.stats.redeemedCodes || typeof user.stats.redeemedCodes !== 'object') user.stats.redeemedCodes = {};
  return user.stats.mailbox;
}

const DAILY_QUEST_EASY = {
  id: 'q_easy', tier: 'easy', tierLabel: 'DỄ',
  title: 'Chơi 1 trận bất kỳ', desc: 'Hoàn thành 1 trận Bot, Đấu giải hoặc Online',
  target: 1, coins: 50, dust: 0, statKey: 'matches',
};

const DAILY_QUEST_MEDIUM_POOL = [
  { id: 'q_med_events', tier: 'medium', tierLabel: 'VỪA', title: 'Dùng 3 lá Sự kiện', desc: 'Chơi tổng 3 lá Sự kiện trong trận', target: 3, coins: 100, dust: 0, statKey: 'eventsPlayed' },
  { id: 'q_med_skills', tier: 'medium', tierLabel: 'VỪA', title: 'Kích kỹ năng nhân vật 5 lần', desc: 'Kích hoạt kỹ năng nhân vật 5 lần', target: 5, coins: 100, dust: 0, statKey: 'charSkills' },
  { id: 'q_med_guts', tier: 'medium', tierLabel: 'VỪA', title: 'Trả Ý chí kích kỹ năng 3 lần', desc: 'Sử dụng kỹ năng trả Ý chí 3 lần', target: 3, coins: 100, dust: 0, statKey: 'gutsPaidCount' },
  { id: 'q_med_atk6', tier: 'medium', tierLabel: 'VỪA', title: 'Đập bóng đạt 6+ điểm (3 lần)', desc: 'Tung cú Đập bóng đạt từ 6 điểm trở lên', target: 3, coins: 100, dust: 0, statKey: 'atk6Plus' },
];

const DAILY_QUEST_HARD_POOL = [
  { id: 'q_hard_atk8', tier: 'hard', tierLabel: 'KHÓ', title: 'Tung cú Đập đạt 8+ điểm', desc: 'Đạt từ 8 điểm Đập trong 1 pha tấn công', target: 1, coins: 0, dust: 120, statKey: 'atk8Plus' },
  { id: 'q_hard_block', tier: 'hard', tierLabel: 'KHÓ', title: 'Chặn bóng thành công 2 lần', desc: 'Chặn đứng cú tấn công của đối thủ 2 lần', target: 2, coins: 0, dust: 120, statKey: 'blocksWon' },
  { id: 'q_hard_sweep', tier: 'hard', tierLabel: 'KHÓ', title: 'Thắng trắng 1 trận', desc: 'Thắng 1 trận mà không để thua set nào', target: 1, coins: 0, dust: 120, statKey: 'sweepWin' },
  { id: 'q_hard_burst', tier: 'hard', tierLabel: 'KHÓ', title: 'Kích 8 kỹ năng/Sự kiện trong 1 trận', desc: 'Kích hoạt ít nhất 8 lần trong cùng 1 trận đấu', target: 1, coins: 0, dust: 120, statKey: 'burst8' },
];

function fnv1aHash(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function getDailyMysteryPackId(dateKey) {
  return DAILY_MYSTERY_PACK_POOL[fnv1aHash(`vobaca-mystery-${dateKey}`) % DAILY_MYSTERY_PACK_POOL.length];
}

function getDailyQuestDefs(dateKey) {
  const med = DAILY_QUEST_MEDIUM_POOL[fnv1aHash(`vobaca-q-med-${dateKey}`) % DAILY_QUEST_MEDIUM_POOL.length];
  const hard = DAILY_QUEST_HARD_POOL[fnv1aHash(`vobaca-q-hard-${dateKey}`) % DAILY_QUEST_HARD_POOL.length];
  return [DAILY_QUEST_EASY, med, hard];
}

function ensureDailyQuests(user, today = getVietnamDateKey()) {
  if (!user.dailyCheckIn || typeof user.dailyCheckIn !== 'object') {
    user.dailyCheckIn = { streak: 0, lastClaimDate: null, cycleCount: 0 };
  }
  const defs = getDailyQuestDefs(today);
  const existing = user.dailyCheckIn.quests;
  const sameIds = existing && existing.date === today && defs.every((d) => d.id in (existing.progress || {}));
  if (!sameIds) {
    const progress = {};
    const claimed = {};
    for (const d of defs) {
      progress[d.id] = 0;
      claimed[d.id] = false;
    }
    user.dailyCheckIn.quests = {
      date: today,
      progress,
      claimed,
      packClaimed: false,
    };
  }
  return user.dailyCheckIn.quests;
}

function serializeDailyQuests(user) {
  const today = getVietnamDateKey();
  const defs = getDailyQuestDefs(today);
  const q = ensureDailyQuests(user, today);
  const items = defs.map((def) => {
    const progress = Math.min(def.target, Math.max(0, Number(q.progress?.[def.id]) || 0));
    return {
      id: def.id,
      tier: def.tier,
      tierLabel: def.tierLabel,
      title: def.title,
      desc: def.desc,
      target: def.target,
      progress,
      coins: def.coins,
      dust: def.dust,
      done: progress >= def.target,
      claimed: Boolean(q.claimed?.[def.id]),
    };
  });
  const completedCount = items.filter((it) => it.done).length;
  return {
    date: today,
    mysteryPackId: getDailyMysteryPackId(today),
    completedCount,
    packReady: completedCount >= defs.length && !q.packClaimed,
    packClaimed: Boolean(q.packClaimed),
    items,
  };
}

function ensureInventory(user) {
  if (!user.dailyCheckIn || typeof user.dailyCheckIn !== 'object') {
    user.dailyCheckIn = { streak: 0, lastClaimDate: null, cycleCount: 0 };
  }
  if (!user.dailyCheckIn.inventory || typeof user.dailyCheckIn.inventory !== 'object' || Array.isArray(user.dailyCheckIn.inventory)) {
    user.dailyCheckIn.inventory = {};
  }
  const clean = {};
  for (const [k, v] of Object.entries(user.dailyCheckIn.inventory)) {
    const n = Math.floor(Number(v) || 0);
    if (n > 0) clean[k] = n;
  }
  user.dailyCheckIn.inventory = clean;
  return clean;
}

function addInventoryItem(user, itemId, qty = 1) {
  const n = Math.max(0, Math.floor(Number(qty) || 0));
  if (!itemId || n <= 0) return;
  const inv = ensureInventory(user);
  inv[itemId] = (inv[itemId] || 0) + n;
}

function consumeInventoryItem(user, itemId, qty = 1) {
  const n = Math.max(1, Math.floor(Number(qty) || 1));
  const inv = ensureInventory(user);
  if ((inv[itemId] || 0) < n) return false;
  inv[itemId] -= n;
  if (inv[itemId] <= 0) delete inv[itemId];
  return true;
}

const SPECIAL_INVENTORY_ITEMS = {
  SR_CHEST: { id: 'SR_CHEST', kind: 'sr_chest', maxBatch: 1 },
  COIN_BAG_400: { id: 'COIN_BAG_400', kind: 'currency', coins: 400, dust: 0, maxBatch: 10 },
  DUST_BAG_200: { id: 'DUST_BAG_200', kind: 'currency', coins: 0, dust: 200, maxBatch: 10 },
};

// =========================================================================
// SEASONAL CAMPAIGN EVENT: "ĐÔI CÁNH QUẠ" (DEDICATED CURRENCY + 2 TABS)
// =========================================================================
const CAMPAIGN_EVENT_ID = 'crow_wings_s1';
const CAMPAIGN_QUESTS = [
  { id: 'cw_matches_3', title: 'Đấu 3 trận bất kỳ', desc: 'Hoàn thành 3 trận Bot, Đấu giải hoặc Online', target: 3, rewardTokens: 80, statKey: 'matches' },
  { id: 'cw_wins_3', title: 'Chiến thắng 3 trận đấu', desc: 'Giành chiến thắng 3 trận bất kỳ', target: 3, rewardTokens: 120, statKey: 'wins' },
  { id: 'cw_events_10', title: 'Chơi 10 lá Sự kiện', desc: 'Sử dụng tổng 10 lá Sự kiện trong trận', target: 10, rewardTokens: 120, statKey: 'eventsPlayed' },
  { id: 'cw_skills_15', title: 'Kích kỹ năng nhân vật 15 lần', desc: 'Kích hoạt kỹ năng nhân vật tổng 15 lần', target: 15, rewardTokens: 150, statKey: 'charSkills' },
  { id: 'cw_atk6_8', title: 'Đập bóng đạt 6+ điểm (8 lần)', desc: 'Tung cú Đập bóng từ 6 điểm trở lên 8 lần', target: 8, rewardTokens: 180, statKey: 'atk6Plus' },
  { id: 'cw_block_5', title: 'Chặn bóng thành công 5 lần', desc: 'Chặn đứng cú tấn công của đối thủ 5 lần', target: 5, rewardTokens: 220, statKey: 'blocksWon' },
];

const CAMPAIGN_SHOP_ITEMS = [
  { id: 'cw_sr_chest', itemId: 'SR_CHEST', qty: 1, price: 350, limit: 1, title: 'Rương Thẻ SR+', tag: 'GIỚI HẠN' },
  { id: 'cw_pack_p04', itemId: 'HV-P04', qty: 1, price: 120, limit: 3, title: 'Pack Set 4 (HV-P04)', tag: 'GÓI THẺ' },
  { id: 'cw_pack_p03', itemId: 'HV-P03', qty: 1, price: 120, limit: 3, title: 'Pack Set 3 (HV-P03)', tag: 'GÓI THẺ' },
  { id: 'cw_pack_pr', itemId: 'HV-PR-EN', qty: 1, price: 160, limit: 2, title: 'Promo Pack (HV-PR)', tag: 'HIẾM' },
  { id: 'cw_coin_bag', itemId: 'COIN_BAG_400', qty: 1, price: 100, limit: 3, title: '400 Coin', tag: 'TÀI NGUYÊN' },
  { id: 'cw_dust_bag', itemId: 'DUST_BAG_200', qty: 1, price: 110, limit: 3, title: '200 Bụi', tag: 'TÀI NGUYÊN' },
];

function ensureCampaignEvent(user) {
  if (!user.dailyCheckIn || typeof user.dailyCheckIn !== 'object') {
    user.dailyCheckIn = { streak: 0, lastClaimDate: null, cycleCount: 0 };
  }
  const cur = user.dailyCheckIn.campaign;
  if (!cur || typeof cur !== 'object' || cur.id !== CAMPAIGN_EVENT_ID) {
    user.dailyCheckIn.campaign = {
      id: CAMPAIGN_EVENT_ID,
      tokens: 0,
      progress: {},
      claimed: {},
      bought: {},
      questResetsUsed: 0,
      shopResetsUsed: 0,
    };
  }
  const c = user.dailyCheckIn.campaign;
  c.tokens = Math.max(0, Math.floor(Number(c.tokens) || 0));
  if (!c.progress || typeof c.progress !== 'object') c.progress = {};
  if (!c.claimed || typeof c.claimed !== 'object') c.claimed = {};
  if (!c.bought || typeof c.bought !== 'object') c.bought = {};
  c.questResetsUsed = Math.max(0, Math.min(2, Math.floor(Number(c.questResetsUsed) || 0)));
  c.shopResetsUsed = Math.max(0, Math.min(2, Math.floor(Number(c.shopResetsUsed) || 0)));
  return c;
}

const CAMPAIGN_MAX_RESETS = 2;

function serializeCampaignEvent(user) {
  const c = ensureCampaignEvent(user);
  const quests = CAMPAIGN_QUESTS.map((def) => {
    const progress = Math.min(def.target, Math.max(0, Number(c.progress?.[def.id]) || 0));
    const done = progress >= def.target;
    const claimed = Boolean(c.claimed?.[def.id]);
    return {
      id: def.id,
      title: def.title,
      desc: def.desc,
      target: def.target,
      progress,
      rewardTokens: def.rewardTokens,
      done,
      claimed,
    };
  });
  const shop = CAMPAIGN_SHOP_ITEMS.map((item) => {
    const bought = Math.max(0, Math.floor(Number(c.bought?.[item.id]) || 0));
    return {
      id: item.id,
      itemId: item.itemId,
      qty: item.qty,
      price: item.price,
      limit: item.limit,
      bought,
      remaining: Math.max(0, item.limit - bought),
      title: item.title,
      tag: item.tag,
    };
  });
  const completedCount = quests.filter((q) => q.done).length;
  const claimableCount = quests.filter((q) => q.done && !q.claimed).length;
  const allQuestsClaimed = quests.length > 0 && quests.every((q) => q.claimed);
  const allShopSoldOut = shop.length > 0 && shop.every((it) => it.remaining <= 0);
  const questResetsLeft = Math.max(0, CAMPAIGN_MAX_RESETS - c.questResetsUsed);
  const shopResetsLeft = Math.max(0, CAMPAIGN_MAX_RESETS - c.shopResetsUsed);
  return {
    id: CAMPAIGN_EVENT_ID,
    name: 'ĐÔI CÁNH QUẠ',
    currencyName: 'LÔNG QUẠ',
    tokens: c.tokens,
    completedCount,
    totalQuests: quests.length,
    claimableCount,
    allQuestsClaimed,
    allShopSoldOut,
    questResetsLeft,
    shopResetsLeft,
    maxResets: CAMPAIGN_MAX_RESETS,
    canResetQuests: allQuestsClaimed && questResetsLeft > 0,
    canResetShop: allShopSoldOut && shopResetsLeft > 0,
    quests,
    shop,
  };
}

function serializeClientAccount(user) {
  return {
    id: user.id,
    username: user.username,
    displayName: user.displayName,
    role: user.role,
    serverDate: getVietnamDateKey(),
    profile: {
      version: 1,
      coins: user.coins,
      dust: user.dust,
      collection: user.collection,
      pity: user.pity,
      stats: user.stats,
      dailyCheckIn: user.dailyCheckIn,
      dailyQuests: serializeDailyQuests(user),
      campaignEvent: serializeCampaignEvent(user),
      inventory: { ...ensureInventory(user) },
      mailbox: ensureMailbox(user),
    },
    customDecks: user.customDecks,
    deletedPresets: user.deletedPresets,
    selectedDeckId: user.selectedDeckId,
    tournament: user.tournament,
  };
}

async function saveUserState(db, user) {
  const now = Date.now();
  await db.prepare(
    `UPDATE users SET
      display_name = ?, coins = ?, dust = ?, collection_json = ?, pity_json = ?,
      stats_json = ?, checkin_json = ?, custom_decks_json = ?, deleted_presets_json = ?,
      selected_deck_id = ?, tournament_json = ?, updated_at = ?
     WHERE id = ?`
  ).bind(
    user.displayName,
    Math.max(0, Math.floor(user.coins)),
    Math.max(0, Math.floor(user.dust)),
    JSON.stringify(ensureStarterCards(user.collection)),
    JSON.stringify(user.pity),
    JSON.stringify(user.stats),
    JSON.stringify(user.dailyCheckIn),
    JSON.stringify(user.customDecks || []),
    JSON.stringify(user.deletedPresets || []),
    user.selectedDeckId || 'preset_karasuno',
    user.tournament ? JSON.stringify(user.tournament) : null,
    now,
    user.id
  ).run();
}

export async function getAuthUserByToken(token, env) {
  if (!token || !/^[a-f0-9]{64}$/i.test(String(token)) || !env?.DB) return null;
  const now = Date.now();
  const row = await env.DB.prepare(
    `SELECT u.* FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token = ? AND s.expires_at > ?`
  ).bind(String(token), now).first();
  if (!row) return null;
  return { user: hydrateUserRow(row), token: String(token) };
}

export async function getAuthUser(request, env) {
  const auth = request.headers.get('Authorization') || '';
  const m = auth.match(/^Bearer\s+([a-f0-9]{64})$/i);
  if (!m) return null;
  return getAuthUserByToken(m[1], env);
}

export async function checkRateLimit(db, key, maxHits, windowMs) {
  const now = Date.now();
  try {
    const row = await db.prepare('SELECT count, reset_at FROM rate_limits WHERE key = ?').bind(key).first();
    if (!row || Number(row.reset_at) <= now) {
      await db.prepare('INSERT OR REPLACE INTO rate_limits (key, count, reset_at) VALUES (?, 1, ?)')
        .bind(key, now + windowMs).run();
      return { allowed: true, remaining: maxHits - 1 };
    }
    const nextCount = Number(row.count) + 1;
    if (nextCount > maxHits) {
      return { allowed: false, retryAfterSec: Math.max(1, Math.ceil((Number(row.reset_at) - now) / 1000)) };
    }
    await db.prepare('UPDATE rate_limits SET count = ? WHERE key = ?').bind(nextCount, key).run();
    return { allowed: true, remaining: maxHits - nextCount };
  } catch {
    return { allowed: true, remaining: maxHits };
  }
}

function commitRollToUser(user, productId, rawCards, packCount, isBox) {
  const product = PRODUCTS[productId];
  const pulls = [];
  for (const c of rawCards) {
    const prev = Math.max(0, Number(user.collection[c.cardId]) || 0);
    user.collection[c.cardId] = prev + 1;
    pulls.push({ cardId: c.cardId, isNew: prev === 0, ownedAfter: prev + 1 });
  }
  user.stats.packsOpened = (Number(user.stats.packsOpened) || 0) + packCount;
  if (isBox) user.stats.boxesOpened = (Number(user.stats.boxesOpened) || 0) + 1;
  return { productId, isBox, packCount, packSize: product.packSize, pulls };
}

export async function getForceUpdateCheckAt(db) {
  if (!db) return 0;
  try {
    const row = await db.prepare("SELECT value FROM app_config WHERE key = 'force_update_check_at'").first();
    return Number(row?.value) || 0;
  } catch {
    return 0;
  }
}

export async function handleAccountRequest(request, env, jsonResponse) {
  if (!env.DB) {
    return jsonResponse({ ok: false, error: 'Database chưa được cấu hình.' }, 500);
  }
  const url = new URL(request.url);
  const path = url.pathname;
  const method = request.method;

  // =========================================================================
  // AUTH: REGISTER / LOGIN / LOGOUT / ME
  // =========================================================================
  if (path === '/api/auth/register' && method === 'POST') {
    const ip = request.headers.get('CF-Connecting-IP') || 'unknown';
    const rl = await checkRateLimit(env.DB, `reg:${ip}`, 5, 60 * 60 * 1000);
    if (!rl.allowed) {
      return jsonResponse({ ok: false, error: 'Bạn đã tạo quá nhiều tài khoản. Vui lòng thử lại sau.' }, 429);
    }
    const body = await request.json().catch(() => ({}));
    const rawUser = String(body.username || '').trim();
    const password = String(body.password || '');
    const displayName = String(body.displayName || rawUser).trim().slice(0, 24) || rawUser;

    if (!/^[a-zA-Z0-9_.-]{3,20}$/.test(rawUser)) {
      return jsonResponse({ ok: false, error: 'Tên đăng nhập 3-20 ký tự (chữ, số, _ . -).' }, 400);
    }
    if (password.length < 6 || password.length > 64) {
      return jsonResponse({ ok: false, error: 'Mật khẩu phải từ 6 đến 64 ký tự.' }, 400);
    }

    const exists = await env.DB.prepare('SELECT id FROM users WHERE username = ?').bind(rawUser).first();
    if (exists) {
      return jsonResponse({ ok: false, error: 'Tên đăng nhập đã tồn tại.' }, 409);
    }

    const { hashHex, saltHex } = await hashPassword(password);
    // Never auto-grant admin by username on public registration; admin role is assigned strictly in D1 / Admin API.
    const role = 'player';
    const now = Date.now();
    const starterJson = JSON.stringify(STARTER_COLLECTION);

    const ins = await env.DB.prepare(
      `INSERT INTO users (username, display_name, password_hash, password_salt, role, coins, dust, collection_json, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).bind(rawUser, displayName, hashHex, saltHex, role, STARTING_COINS, STARTING_DUST, starterJson, now, now).run();

    const userId = ins.meta.last_row_id;
    const token = generateToken();
    const expiresAt = now + 30 * 24 * 60 * 60 * 1000;
    await env.DB.prepare('INSERT INTO sessions (token, user_id, expires_at, created_at) VALUES (?, ?, ?, ?)')
      .bind(token, userId, expiresAt, now).run();

    const row = await env.DB.prepare('SELECT * FROM users WHERE id = ?').bind(userId).first();
    const user = hydrateUserRow(row);
    return jsonResponse({ ok: true, token, account: serializeClientAccount(user) });
  }

  if (path === '/api/auth/login' && method === 'POST') {
    const ip = request.headers.get('CF-Connecting-IP') || 'unknown';
    const rl = await checkRateLimit(env.DB, `login:${ip}`, 15, 15 * 60 * 1000);
    if (!rl.allowed) {
      return jsonResponse({ ok: false, error: 'Thử đăng nhập quá nhiều lần. Vui lòng chờ vài phút.' }, 429);
    }
    const body = await request.json().catch(() => ({}));
    const rawUser = String(body.username || '').trim();
    const password = String(body.password || '');
    if (!rawUser || !password) {
      return jsonResponse({ ok: false, error: 'Vui lòng nhập đủ tên đăng nhập và mật khẩu.' }, 400);
    }

    const row = await env.DB.prepare('SELECT * FROM users WHERE username = ?').bind(rawUser).first();
    if (!row) {
      return jsonResponse({ ok: false, error: 'Sai tên đăng nhập hoặc mật khẩu.' }, 401);
    }
    const { hashHex } = await hashPassword(password, row.password_salt);
    if (!timingSafeEqualHex(hashHex, row.password_hash)) {
      return jsonResponse({ ok: false, error: 'Sai tên đăng nhập hoặc mật khẩu.' }, 401);
    }

    const now = Date.now();
    // Periodically prune expired sessions & rate_limits to keep D1 lean
    try {
      await env.DB.prepare('DELETE FROM sessions WHERE expires_at <= ?').bind(now).run();
      await env.DB.prepare('DELETE FROM rate_limits WHERE reset_at <= ?').bind(now).run();
    } catch {}
    const token = generateToken();
    const expiresAt = now + 30 * 24 * 60 * 60 * 1000;
    await env.DB.prepare('INSERT INTO sessions (token, user_id, expires_at, created_at) VALUES (?, ?, ?, ?)')
      .bind(token, row.id, expiresAt, now).run();

    const user = hydrateUserRow(row);
    return jsonResponse({ ok: true, token, account: serializeClientAccount(user) });
  }

  if (path === '/api/auth/logout' && method === 'POST') {
    const auth = await getAuthUser(request, env);
    if (auth) {
      await env.DB.prepare('DELETE FROM sessions WHERE token = ?').bind(auth.token).run();
    }
    return jsonResponse({ ok: true });
  }

  // Require auth for all remaining routes
  const auth = await getAuthUser(request, env);
  if (!auth) {
    return jsonResponse({ ok: false, error: 'Phiên đăng nhập hết hạn. Vui lòng đăng nhập lại.' }, 401);
  }
  const { user } = auth;

  if (path === '/api/account/me' && method === 'GET') {
    return jsonResponse({ ok: true, account: serializeClientAccount(user) });
  }

  if (path === '/api/account/profile' && method === 'POST') {
    const rawText = await request.text().catch(() => '');
    if (rawText.length > 65536) {
      return jsonResponse({ ok: false, error: 'Dữ liệu hồ sơ vượt quá giới hạn cho phép (64 KB).' }, 413);
    }
    const body = parseJsonSafe(rawText, {});
    if (typeof body.displayName === 'string' && body.displayName.trim()) {
      user.displayName = body.displayName.trim().slice(0, 24);
    }
    if (Array.isArray(body.customDecks)) {
      user.customDecks = sanitizeCustomDecks(body.customDecks);
    }
    if (Array.isArray(body.deletedPresets)) {
      user.deletedPresets = body.deletedPresets
        .filter((x) => typeof x === 'string')
        .map((x) => x.slice(0, 48))
        .slice(0, 10);
    }
    if (typeof body.selectedDeckId === 'string') {
      user.selectedDeckId = body.selectedDeckId.slice(0, 64);
    }
    if (body.tournament !== undefined) {
      // Never let client self-grant freePromoPending; preserve server's flag
      const prevFreePromo = Boolean(user.tournament?.freePromoPending);
      if (body.tournament && typeof body.tournament === 'object') {
        user.tournament = { ...body.tournament, freePromoPending: prevFreePromo };
      } else {
        user.tournament = null;
      }
    }
    await saveUserState(env.DB, user);
    return jsonResponse({ ok: true, account: serializeClientAccount(user) });
  }

  // =========================================================================
  // DAILY CHECK-IN (SERVER UTC+7 DATE, ONE-TIME 7 DAYS)
  // =========================================================================
  if (path === '/api/account/checkin' && method === 'POST') {
    const today = getVietnamDateKey();
    const ci = user.dailyCheckIn || { streak: 0, lastClaimDate: null, cycleCount: 0 };
    const claimedCount = Math.max(0, Math.min(7, Number(ci.streak) || 0));
    if (claimedCount >= 7) {
      return jsonResponse({ ok: false, error: 'Bạn đã hoàn thành toàn bộ 7 ngày điểm danh!' }, 400);
    }
    if (ci.lastClaimDate === today) {
      return jsonResponse({ ok: false, error: 'Hôm nay bạn đã điểm danh rồi!' }, 400);
    }
    const nextDay = claimedCount + 1;
    const reward = DAILY_CHECKIN_REWARDS[nextDay - 1];
    if (reward.coins > 0) user.coins += reward.coins;
    if (reward.dust > 0) user.dust += reward.dust;

    user.dailyCheckIn = {
      ...ci,
      streak: nextDay,
      lastClaimDate: today,
      cycleCount: nextDay >= 7 ? 1 : 0,
    };

    let addedToInventory = null;
    if (reward.promoPack) {
      addInventoryItem(user, 'HV-PR-EN', 1);
      addedToInventory = { itemId: 'HV-PR-EN', count: 1 };
    }

    await saveUserState(env.DB, user);
    return jsonResponse({
      ok: true,
      day: nextDay,
      reward,
      addedToInventory,
      account: serializeClientAccount(user),
    });
  }

  // =========================================================================
  // SHOP: BUY PACK / BOX, CRAFT, CRAFT MISSING, DISMANTLE
  // =========================================================================
  if (path === '/api/shop/buy' && method === 'POST') {
    const body = await request.json().catch(() => ({}));
    const product = PRODUCTS[body.productId];
    const isBox = Boolean(body.isBox);
    if (!product) return jsonResponse({ ok: false, error: 'Không tìm thấy gói thẻ.' }, 400);

    const cost = isBox ? product.boxPrice : product.packPrice;
    if (user.coins < cost) {
      return jsonResponse({ ok: false, error: `Cần ${cost.toLocaleString('vi-VN')} VB Coin (bạn đang có ${user.coins.toLocaleString('vi-VN')}).` }, 400);
    }

    user.coins -= cost;
    const packCount = isBox ? product.boxPacks : 1;
    const rawCards = [];

    if (product.kind === 'promo') {
      for (let i = 0; i < packCount; i++) rawCards.push(...rollSinglePromoPack(product.id, product.packSize));
    } else {
      for (let i = 0; i < packCount; i++) rawCards.push(...rollSingleBoosterPack(product.id, user.pity));
      if (isBox && rawCards.length >= 6) {
        if (!rawCards.some((c) => SR_PLUS_SET.has(c.rarity))) {
          const srR = rollHitRarity(product.id, true, false);
          const rep = pickRandom(POOL_BY_SET.get(product.id)?.byRarity?.[srR] || []);
          if (rep) {
            rawCards[rawCards.length - 1] = rep;
            user.pity[product.id] = 0;
          }
        }
        if (!rawCards.some((c) => PARALLEL_SET.has(c.rarity))) {
          const pR = rollHitRarity(product.id, false, true);
          const rep = pickRandom(POOL_BY_SET.get(product.id)?.byRarity?.[pR] || []);
          if (rep) rawCards[Math.max(0, rawCards.length - 7)] = rep;
        }
      }
    }

    const packResult = commitRollToUser(user, product.id, rawCards, packCount, isBox);
    await saveUserState(env.DB, user);
    return jsonResponse({ ok: true, cost, packResult, account: serializeClientAccount(user) });
  }

  if (path === '/api/shop/free-promo' && method === 'POST') {
    // Only allow if player's active tournament actually has freePromoPending = true
    if (!user.tournament || !user.tournament.freePromoPending) {
      return jsonResponse({ ok: false, error: 'Bạn không có gói Promo miễn phí nào chờ nhận.' }, 400);
    }
    user.tournament.freePromoPending = false;
    const rawCards = rollSinglePromoPack('HV-PR-EN', 3);
    const packResult = commitRollToUser(user, 'HV-PR-EN', rawCards, 1, false);
    await saveUserState(env.DB, user);
    return jsonResponse({ ok: true, packResult, account: serializeClientAccount(user) });
  }

  if (path === '/api/shop/craft' && method === 'POST') {
    const body = await request.json().catch(() => ({}));
    const items = Array.isArray(body.items)
      ? body.items
      : (body.cardId ? [{ cardId: body.cardId, count: 1 }] : []);
    if (items.length === 0) return jsonResponse({ ok: false, error: 'Không có thẻ cần chế tạo.' }, 400);

    let totalCost = 0;
    let totalCards = 0;
    const validated = [];
    for (const it of items) {
      const card = CARD_MAP.get(it.cardId);
      const count = Math.max(1, Math.min(40, Math.floor(Number(it.count) || 1)));
      if (!card) return jsonResponse({ ok: false, error: `Không tìm thấy thẻ ${it.cardId}.` }, 400);
      const unit = getRarityInfo(card.rarity).craft;
      totalCost += unit * count;
      totalCards += count;
      validated.push({ cardId: card.cardId, count });
    }
    if (user.dust < totalCost) {
      return jsonResponse({ ok: false, error: `Cần ${totalCost} Bụi (bạn đang có ${user.dust}).` }, 400);
    }

    user.dust -= totalCost;
    for (const v of validated) {
      user.collection[v.cardId] = (Number(user.collection[v.cardId]) || 0) + v.count;
    }
    user.stats.crafted = (Number(user.stats.crafted) || 0) + totalCards;
    await saveUserState(env.DB, user);
    return jsonResponse({ ok: true, totalCost, totalCards, account: serializeClientAccount(user) });
  }

  if (path === '/api/shop/dismantle' && method === 'POST') {
    const body = await request.json().catch(() => ({}));
    const card = CARD_MAP.get(body.cardId);
    if (!card) return jsonResponse({ ok: false, error: 'Không tìm thấy thẻ.' }, 400);
    const minKeep = Math.max(0, Math.floor(Number(body.minKeep) || 0));
    const owned = Math.max(0, Number(user.collection[card.cardId]) || 0);
    const starterMin = STARTER_COLLECTION[card.cardId] || 0;
    const floor = Math.max(minKeep, starterMin);
    if (owned <= floor) {
      const msg = owned <= minKeep && minKeep > 0
        ? `Thẻ đang dùng ${minKeep} bản trong bộ bài.`
        : (owned <= starterMin ? 'Không thể tách bản gốc của Starter Deck.' : 'Bạn không có thẻ này để tách.');
      return jsonResponse({ ok: false, error: msg }, 400);
    }
    const dustGained = getRarityInfo(card.rarity).dismantle;
    user.collection[card.cardId] = owned - 1;
    if (user.collection[card.cardId] <= 0) delete user.collection[card.cardId];
    user.dust += dustGained;
    await saveUserState(env.DB, user);
    return jsonResponse({ ok: true, dustGained, account: serializeClientAccount(user) });
  }

  // =========================================================================
  // MATCH START TOKEN + MATCH REWARD (SERVER-VERIFIED & COOLDOWN-PROTECTED)
  // =========================================================================
  if (path === '/api/account/match-start' && method === 'POST') {
    const body = await request.json().catch(() => ({}));
    const playMode = body.playMode === 'online' ? 'online' : 'bot';
    const isTournament = Boolean(body.isTournament) && playMode === 'bot';
    const matchToken = generateToken().slice(0, 32);
    user.stats.activeMatch = {
      token: matchToken,
      playMode,
      isTournament,
      startedAt: Date.now(),
    };
    await saveUserState(env.DB, user);
    return jsonResponse({ ok: true, matchToken });
  }

  if (path === '/api/account/match-reward' && method === 'POST') {
    const body = await request.json().catch(() => ({}));
    const now = Date.now();
    const activeMatch = user.stats.activeMatch;
    const reqToken = String(body.matchToken || '').trim();
    if (!activeMatch || !reqToken || !timingSafeEqualHex(reqToken, String(activeMatch.token || ''))) {
      return jsonResponse({ ok: false, error: 'Phiên trận đấu không hợp lệ hoặc đã nhận thưởng.' }, 400);
    }
    const elapsedMs = now - (Number(activeMatch.startedAt) || 0);
    if (elapsedMs < 10000) {
      return jsonResponse({ ok: false, error: 'Trận đấu kết thúc quá nhanh để ghi nhận thưởng.' }, 429);
    }
    const lastRewardAt = Number(user.stats.lastMatchRewardAt) || 0;
    if (now - lastRewardAt < 20000) {
      return jsonResponse({ ok: false, error: 'Vui lòng chờ trước khi nhận thưởng trận mới.' }, 429);
    }
    const today = getVietnamDateKey(now);
    const dr = user.stats.dailyRewards?.date === today
      ? { ...user.stats.dailyRewards }
      : { date: today, count: 0, tourCount: 0, tourChampCount: 0 };
    if (dr.count >= 40) {
      return jsonResponse({ ok: false, error: 'Bạn đã đạt giới hạn nhận thưởng trận hôm nay (40 trận/ngày).' }, 429);
    }
    // Consume single-use match token immediately
    const playMode = activeMatch.playMode === 'online' ? 'online' : 'bot';
    const isTournament = Boolean(activeMatch.isTournament);
    user.stats.activeMatch = null;

    const won = Boolean(body.won);
    const rawSets = Math.floor(Number(body.mySets) || 0);
    const mySets = won ? Math.max(0, Math.min(3, rawSets)) : Math.max(0, Math.min(2, rawSets));

    // Validate tournament prize strictly against server-known tournament state & allowed prize tiers
    // Place 1: 800, Place 2: 450, Place 3: 250, Place 4: 150, Top 8 / round advance: 80
    const ALLOWED_TOUR_PRIZES = new Set([80, 150, 250, 450, 800]);
    const rawTourCoins = Math.floor(Number(body.tourCoins) || 0);
    const validTourCoins = isTournament && dr.tourCount < 15 && ALLOWED_TOUR_PRIZES.has(rawTourCoins) ? rawTourCoins : 0;
    const canClaimChamp = isTournament && won && Boolean(body.tourChampion) && dr.tourChampCount < 5
      && user.tournament?.stage === 'finished' && Number(user.tournament?.placement) === 1;

    let total = 0;
    let tourPromoAdded = false;
    if (validTourCoins > 0) {
      total = validTourCoins + mySets * 30;
      dr.tourCount += 1;
      if (canClaimChamp) {
        dr.tourChampCount += 1;
        addInventoryItem(user, 'HV-PR-EN', 1);
        tourPromoAdded = true;
        if (user.tournament && typeof user.tournament === 'object') {
          user.tournament.freePromoPending = false;
        }
      }
    } else {
      const base = playMode === 'online' ? (won ? 250 : 100) : (won ? 150 : 60);
      total = base + mySets * 30;
    }
    // Update rotating Daily Quests progress automatically on match completion
    const defs = getDailyQuestDefs(today);
    const dq = ensureDailyQuests(user, today);
    const qs = (body.questStats && typeof body.questStats === 'object') ? body.questStats : {};
    const clampInt = (v, hi) => Math.max(0, Math.min(hi, Math.floor(Number(v) || 0)));
    const totalTrigs = clampInt(qs.totalTriggers ?? body.skillsUsed, 30);
    const increments = {
      matches: 1,
      wins: won ? 1 : 0,
      eventsPlayed: clampInt(qs.eventsPlayed, 15),
      charSkills: clampInt(qs.charSkills, 20),
      gutsPaidCount: clampInt(qs.gutsPaidCount, 15),
      atk6Plus: clampInt(qs.atk6Plus, 15),
      atk8Plus: clampInt(qs.atk8Plus, 10),
      blocksWon: clampInt(qs.blocksWon, 10),
      sweepWin: (won && Boolean(qs.sweepWin)) ? 1 : 0,
      burst8: totalTrigs >= 8 ? 1 : 0,
    };
    for (const def of defs) {
      const add = increments[def.statKey] || 0;
      if (add > 0) {
        dq.progress[def.id] = Math.min(def.target, (Number(dq.progress?.[def.id]) || 0) + add);
      }
    }

    // Update Seasonal Campaign Event ("ĐÔI CÁNH QUẠ"): match token drop + milestone progress
    const camp = ensureCampaignEvent(user);
    const eventTokensGained = playMode === 'online' ? (won ? 45 : 20) : (won ? 30 : 15);
    camp.tokens += eventTokensGained;
    for (const def of CAMPAIGN_QUESTS) {
      const add = increments[def.statKey] || 0;
      if (add > 0) {
        camp.progress[def.id] = Math.min(def.target, (Number(camp.progress?.[def.id]) || 0) + add);
      }
    }

    dr.count += 1;
    user.coins += total;
    user.stats.lastMatchRewardAt = now;
    user.stats.dailyRewards = dr;
    await saveUserState(env.DB, user);
    return jsonResponse({ ok: true, total, eventTokensGained, tourPromoAdded, account: serializeClientAccount(user) });
  }

  // =========================================================================
  // PROMO CODES -> MAILBOX (THÔNG BÁO) -> CLAIM REWARDS
  // =========================================================================
  if (path === '/api/account/promo/redeem' && method === 'POST') {
    const rl = await checkRateLimit(env.DB, `promo:${user.id}`, 10, 15 * 60 * 1000);
    if (!rl.allowed) {
      return jsonResponse({ ok: false, error: 'Bạn đã thử quá nhiều mã. Vui lòng thử lại sau ít phút.' }, 429);
    }
    const body = await request.json().catch(() => ({}));
    const rawCode = String(body.code || '').trim().toUpperCase().replace(/\s+/g, '');
    if (!rawCode || rawCode.length > 32) return jsonResponse({ ok: false, error: 'Vui lòng nhập mã Promo Code.' }, 400);
    const promoCatalog = getPromoCodes(env);
    const def = promoCatalog[rawCode];
    if (!def) return jsonResponse({ ok: false, error: 'Mã Promo Code không tồn tại hoặc đã hết hạn.' }, 404);
    const mailbox = ensureMailbox(user);
    if (user.stats.redeemedCodes[rawCode]) {
      return jsonResponse({ ok: false, error: 'Bạn đã sử dụng mã Promo Code này rồi.' }, 400);
    }
    const now = Date.now();
    user.stats.redeemedCodes[rawCode] = now;
    const mail = {
      id: `mail_${rawCode}_${now}`,
      code: rawCode,
      title: def.title,
      body: def.body,
      rewards: def.rewards,
      createdAt: now,
      claimed: false,
      claimedAt: null,
    };
    mailbox.unshift(mail);
    if (mailbox.length > 40) mailbox.length = 40;
    await saveUserState(env.DB, user);
    return jsonResponse({ ok: true, mail, account: serializeClientAccount(user) });
  }

  if (path === '/api/account/mail/claim' && method === 'POST') {
    const body = await request.json().catch(() => ({}));
    const mailId = String(body.mailId || '').trim();
    const mailbox = ensureMailbox(user);
    const mail = mailbox.find((m) => m.id === mailId);
    if (!mail) return jsonResponse({ ok: false, error: 'Không tìm thấy thư thông báo.' }, 404);
    if (mail.claimed) return jsonResponse({ ok: false, error: 'Quà này đã được nhận trước đó.' }, 400);
    mail.claimed = true;
    mail.claimedAt = Date.now();
    const rw = mail.rewards || {};
    if ((Number(rw.coins) || 0) > 0) user.coins += Number(rw.coins);
    if ((Number(rw.dust) || 0) > 0) user.dust += Number(rw.dust);
    for (const it of rw.items || []) {
      if (it?.itemId && (Number(it.qty) || 0) > 0) {
        addInventoryItem(user, it.itemId, Number(it.qty));
      }
    }
    await saveUserState(env.DB, user);
    return jsonResponse({ ok: true, mail, account: serializeClientAccount(user) });
  }

  // =========================================================================
  // DAILY QUESTS: CLAIM INDIVIDUAL QUEST & CLAIM DAILY SERVER MYSTERY PACK
  // =========================================================================
  if (path === '/api/account/daily-quest/claim' && method === 'POST') {
    const body = await request.json().catch(() => ({}));
    const today = getVietnamDateKey();
    const defs = getDailyQuestDefs(today);
    const def = defs.find((d) => d.id === body.questId);
    if (!def) return jsonResponse({ ok: false, error: 'Không tìm thấy nhiệm vụ.' }, 400);
    const dq = ensureDailyQuests(user, today);
    const prog = Math.min(def.target, Math.max(0, Number(dq.progress?.[def.id]) || 0));
    if (prog < def.target) {
      return jsonResponse({ ok: false, error: 'Bạn chưa hoàn thành nhiệm vụ này.' }, 400);
    }
    if (dq.claimed?.[def.id]) {
      return jsonResponse({ ok: false, error: 'Bạn đã nhận thưởng nhiệm vụ này hôm nay rồi.' }, 400);
    }
    dq.claimed[def.id] = true;
    if (def.coins > 0) user.coins += def.coins;
    if (def.dust > 0) user.dust += def.dust;
    await saveUserState(env.DB, user);
    return jsonResponse({
      ok: true,
      questId: def.id,
      reward: { coins: def.coins, dust: def.dust },
      account: serializeClientAccount(user),
    });
  }

  if (path === '/api/account/daily-quest/claim-pack' && method === 'POST') {
    const today = getVietnamDateKey();
    const defs = getDailyQuestDefs(today);
    const dq = ensureDailyQuests(user, today);
    const allDone = defs.every((def) => (Number(dq.progress?.[def.id]) || 0) >= def.target);
    if (!allDone) {
      return jsonResponse({ ok: false, error: 'Hãy hoàn thành đủ 3/3 nhiệm vụ hôm nay để mở Pack Bí Ẩn!' }, 400);
    }
    if (dq.packClaimed) {
      return jsonResponse({ ok: false, error: 'Bạn đã mở Pack Bí Ẩn của hôm nay rồi!' }, 400);
    }
    const packId = getDailyMysteryPackId(today);
    const product = PRODUCTS[packId] || PRODUCTS['HV-P01-EN'];
    addInventoryItem(user, product.id, 1);
    dq.packClaimed = true;
    await saveUserState(env.DB, user);
    return jsonResponse({
      ok: true,
      packId: product.id,
      addedToInventory: { itemId: product.id, count: 1 },
      account: serializeClientAccount(user),
    });
  }

  // =========================================================================
  // SEASONAL CAMPAIGN EVENT: CLAIM QUEST & BUY FROM EVENT SHOP
  // =========================================================================
  if (path === '/api/account/event/claim-quest' && method === 'POST') {
    const body = await request.json().catch(() => ({}));
    const def = CAMPAIGN_QUESTS.find((q) => q.id === body.questId);
    if (!def) return jsonResponse({ ok: false, error: 'Không tìm thấy nhiệm vụ sự kiện.' }, 400);
    const camp = ensureCampaignEvent(user);
    const prog = Math.min(def.target, Math.max(0, Number(camp.progress?.[def.id]) || 0));
    if (prog < def.target) {
      return jsonResponse({ ok: false, error: 'Bạn chưa hoàn thành nhiệm vụ này.' }, 400);
    }
    if (camp.claimed?.[def.id]) {
      return jsonResponse({ ok: false, error: 'Bạn đã nhận thưởng nhiệm vụ này rồi.' }, 400);
    }
    camp.claimed[def.id] = true;
    camp.tokens += def.rewardTokens;
    await saveUserState(env.DB, user);
    return jsonResponse({
      ok: true,
      questId: def.id,
      tokensGained: def.rewardTokens,
      account: serializeClientAccount(user),
    });
  }

  if (path === '/api/account/event/buy' && method === 'POST') {
    const body = await request.json().catch(() => ({}));
    const item = CAMPAIGN_SHOP_ITEMS.find((it) => it.id === body.shopItemId);
    if (!item) return jsonResponse({ ok: false, error: 'Không tìm thấy vật phẩm sự kiện.' }, 400);
    const camp = ensureCampaignEvent(user);
    const bought = Math.max(0, Math.floor(Number(camp.bought?.[item.id]) || 0));
    if (bought >= item.limit) {
      return jsonResponse({ ok: false, error: 'Vật phẩm này đã hết lượt đổi.' }, 400);
    }
    if (camp.tokens < item.price) {
      return jsonResponse({ ok: false, error: `Cần ${item.price} Lông Quạ (bạn đang có ${camp.tokens}).` }, 400);
    }
    camp.tokens -= item.price;
    camp.bought[item.id] = bought + 1;
    addInventoryItem(user, item.itemId, item.qty);
    await saveUserState(env.DB, user);
    return jsonResponse({
      ok: true,
      shopItemId: item.id,
      price: item.price,
      addedToInventory: { itemId: item.itemId, count: item.qty, title: item.title },
      account: serializeClientAccount(user),
    });
  }

  if (path === '/api/account/event/reset-quests' && method === 'POST') {
    const camp = ensureCampaignEvent(user);
    const allClaimed = CAMPAIGN_QUESTS.every((q) => Boolean(camp.claimed?.[q.id]));
    if (!allClaimed) {
      return jsonResponse({ ok: false, error: 'Hãy hoàn thành và nhận đủ 6/6 nhiệm vụ trước khi Reroll.' }, 400);
    }
    if (camp.questResetsUsed >= CAMPAIGN_MAX_RESETS) {
      return jsonResponse({ ok: false, error: 'Bạn đã dùng hết 2 lượt Reroll nhiệm vụ.' }, 400);
    }
    camp.questResetsUsed += 1;
    camp.progress = {};
    camp.claimed = {};
    await saveUserState(env.DB, user);
    return jsonResponse({
      ok: true,
      questResetsLeft: Math.max(0, CAMPAIGN_MAX_RESETS - camp.questResetsUsed),
      account: serializeClientAccount(user),
    });
  }

  if (path === '/api/account/event/reset-shop' && method === 'POST') {
    const camp = ensureCampaignEvent(user);
    const allSoldOut = CAMPAIGN_SHOP_ITEMS.every((it) => Math.max(0, Math.floor(Number(camp.bought?.[it.id]) || 0)) >= it.limit);
    if (!allSoldOut) {
      return jsonResponse({ ok: false, error: 'Hãy đổi hết toàn bộ vật phẩm trong Cửa hàng Sự kiện trước khi Reset.' }, 400);
    }
    if (camp.shopResetsUsed >= CAMPAIGN_MAX_RESETS) {
      return jsonResponse({ ok: false, error: 'Bạn đã dùng hết 2 lượt Reset cửa hàng sự kiện.' }, 400);
    }
    camp.shopResetsUsed += 1;
    camp.bought = {};
    await saveUserState(env.DB, user);
    return jsonResponse({
      ok: true,
      shopResetsLeft: Math.max(0, CAMPAIGN_MAX_RESETS - camp.shopResetsUsed),
      account: serializeClientAccount(user),
    });
  }

  // =========================================================================
  // INVENTORY: OPEN PACKS OR USE STORED ITEMS (EXTENSIBLE FOR FUTURE ITEMS)
  // =========================================================================
  if (path === '/api/account/inventory/open' && method === 'POST') {
    const body = await request.json().catch(() => ({}));
    const itemId = String(body.itemId || '').trim();
    const reqCount = Math.max(1, Math.min(10, Math.floor(Number(body.count) || 1)));
    const inv = ensureInventory(user);
    const owned = inv[itemId] || 0;
    if (owned < reqCount) {
      return jsonResponse({ ok: false, error: 'Không đủ vật phẩm trong Túi đồ.' }, 400);
    }

    const product = PRODUCTS[itemId];
    if (product) {
      consumeInventoryItem(user, itemId, reqCount);
      const rawCards = [];
      if (product.kind === 'promo') {
        for (let i = 0; i < reqCount; i++) rawCards.push(...rollSinglePromoPack(product.id, product.packSize));
      } else {
        for (let i = 0; i < reqCount; i++) rawCards.push(...rollSingleBoosterPack(product.id, user.pity));
      }
      const packResult = commitRollToUser(user, product.id, rawCards, reqCount, reqCount > 1);
      await saveUserState(env.DB, user);
      return jsonResponse({
        ok: true,
        itemId,
        count: reqCount,
        packResult,
        account: serializeClientAccount(user),
      });
    }

    const spec = SPECIAL_INVENTORY_ITEMS[itemId];
    if (spec?.kind === 'sr_chest') {
      consumeInventoryItem(user, itemId, 1);
      const allHigh = [];
      for (const c of CARD_MAP.values()) {
        if (SR_PLUS_SET.has(c.rarity)) allHigh.push(c);
      }
      const unowned = allHigh.filter((c) => (Number(user.collection[c.cardId]) || 0) === 0);
      const picked = pickRandom(unowned.length > 0 ? unowned : allHigh);
      if (!picked) return jsonResponse({ ok: false, error: 'Không thể mở rương.' }, 500);
      const prev = Math.max(0, Number(user.collection[picked.cardId]) || 0);
      user.collection[picked.cardId] = prev + 1;
      const packResult = {
        productId: picked.setCode || 'HV-P04',
        isBox: false,
        packCount: 1,
        packSize: 1,
        pulls: [{ cardId: picked.cardId, isNew: prev === 0, ownedAfter: prev + 1 }],
      };
      await saveUserState(env.DB, user);
      return jsonResponse({ ok: true, itemId, count: 1, packResult, account: serializeClientAccount(user) });
    }

    if (spec?.kind === 'currency') {
      const useCnt = Math.min(reqCount, spec.maxBatch || 10);
      consumeInventoryItem(user, itemId, useCnt);
      const coins = (spec.coins || 0) * useCnt;
      const dust = (spec.dust || 0) * useCnt;
      user.coins += coins;
      user.dust += dust;
      await saveUserState(env.DB, user);
      return jsonResponse({
        ok: true,
        itemId,
        count: useCnt,
        reward: { coins, dust },
        account: serializeClientAccount(user),
      });
    }

    return jsonResponse({ ok: false, error: 'Vật phẩm chưa được hỗ trợ.' }, 400);
  }

  // =========================================================================
  // ADMIN PANEL API (STRICT SERVER ROLE CHECK)
  // =========================================================================
  if (path.startsWith('/api/admin/')) {
    if (user.role !== 'admin') {
      return jsonResponse({ ok: false, error: 'Không có quyền quản trị.' }, 403);
    }

    if (path === '/api/admin/users' && method === 'GET') {
      const now = Date.now();
      const todayKey = getVietnamDateKey(now);
      const { results } = await env.DB.prepare(
        `SELECT id, username, display_name, role, coins, dust, collection_json, stats_json, checkin_json, custom_decks_json, selected_deck_id, created_at, updated_at
         FROM users ORDER BY id ASC LIMIT 200`
      ).all();
      const { results: sessRows } = await env.DB.prepare(
        'SELECT user_id, COUNT(*) AS cnt FROM sessions WHERE expires_at > ? GROUP BY user_id'
      ).bind(now).all();
      const sessMap = new Map();
      let totalActiveSessions = 0;
      for (const s of sessRows || []) {
        const c = Number(s.cnt) || 0;
        sessMap.set(Number(s.user_id), c);
        totalActiveSessions += c;
      }
      let newToday = 0;
      const list = (results || []).map((r) => {
        const col = parseJsonSafe(r.collection_json, {});
        const st = parseJsonSafe(r.stats_json, {});
        const ci = parseJsonSafe(r.checkin_json, {});
        const decks = parseJsonSafe(r.custom_decks_json, []);
        const totalCards = Object.values(col).reduce((acc, v) => acc + Math.max(0, Number(v) || 0), 0);
        const inv = (ci && typeof ci.inventory === 'object' && !Array.isArray(ci.inventory)) ? ci.inventory : {};
        const inventoryCount = Object.values(inv).reduce((acc, v) => acc + Math.max(0, Number(v) || 0), 0);
        const redeemedCodes = (st && typeof st.redeemedCodes === 'object' && !Array.isArray(st.redeemedCodes))
          ? Object.keys(st.redeemedCodes)
          : [];
        const customDecks = Array.isArray(decks)
          ? decks.map((d) => ({
              name: String(d?.name || 'Deck'),
              count: Object.values(d?.cards || {}).reduce((acc, v) => acc + Math.max(0, Number(v) || 0), 0),
            }))
          : [];
        if (r.created_at && getVietnamDateKey(Number(r.created_at)) === todayKey) newToday += 1;
        return {
          id: r.id,
          username: r.username,
          displayName: r.display_name,
          role: r.role,
          coins: r.coins,
          dust: r.dust,
          uniqueCards: Object.keys(col).length,
          totalCards,
          checkinStreak: Number(ci.streak) || 0,
          packsOpened: Number(st.packsOpened) || 0,
          boxesOpened: Number(st.boxesOpened) || 0,
          crafted: Number(st.crafted) || 0,
          matchesToday: st.dailyRewards?.date === todayKey ? (Number(st.dailyRewards.count) || 0) : 0,
          eventTokens: Number(ci.campaign?.tokens) || 0,
          inventoryCount,
          redeemedCodes,
          customDecks,
          selectedDeckId: r.selected_deck_id || '',
          activeSessions: sessMap.get(Number(r.id)) || 0,
          createdAt: r.created_at,
          updatedAt: r.updated_at,
        };
      });
      return jsonResponse({
        ok: true,
        summary: {
          totalUsers: list.length,
          activeSessions: totalActiveSessions,
          newToday,
        },
        users: list,
      });
    }

    if (path === '/api/admin/force-update-check' && method === 'POST') {
      const now = Date.now();
      await env.DB.prepare(
        'CREATE TABLE IF NOT EXISTS app_config (key TEXT PRIMARY KEY, value TEXT NOT NULL, updated_at INTEGER NOT NULL)'
      ).run();
      await env.DB.prepare(
        "INSERT OR REPLACE INTO app_config (key, value, updated_at) VALUES ('force_update_check_at', ?, ?)"
      ).bind(String(now), now).run();
      return jsonResponse({ ok: true, forceUpdateCheckAt: now });
    }

    const userMatch = path.match(/^\/api\/admin\/users\/(\d+)$/);
    if (userMatch && method === 'POST') {
      const targetId = Number(userMatch[1]);
      const row = await env.DB.prepare('SELECT * FROM users WHERE id = ?').bind(targetId).first();
      if (!row) return jsonResponse({ ok: false, error: 'Không tìm thấy tài khoản.' }, 404);
      const target = hydrateUserRow(row);
      const body = await request.json().catch(() => ({}));

      if (body.action === 'set_currency') {
        if (Number.isFinite(Number(body.coins))) target.coins = Math.max(0, Math.floor(Number(body.coins)));
        if (Number.isFinite(Number(body.dust))) target.dust = Math.max(0, Math.floor(Number(body.dust)));
      } else if (body.action === 'add_currency') {
        target.coins = Math.max(0, target.coins + Math.floor(Number(body.coins) || 0));
        target.dust = Math.max(0, target.dust + Math.floor(Number(body.dust) || 0));
      } else if (body.action === 'reset_zero') {
        target.coins = 0;
        target.dust = 0;
        target.collection = { ...STARTER_COLLECTION };
        target.pity = { 'HV-P01-EN': 0, 'HV-P02-EN': 0, 'HV-P03': 0, 'HV-P04': 0 };
        target.stats = { packsOpened: 0, boxesOpened: 0, crafted: 0 };
        target.dailyCheckIn = { streak: 0, lastClaimDate: null, cycleCount: 0 };
        target.customDecks = [];
        target.deletedPresets = [];
        target.selectedDeckId = 'preset_karasuno';
        target.tournament = null;
      } else if (body.action === 'reset_day1') {
        target.coins = 150;
        target.dust = 0;
        target.collection = { ...STARTER_COLLECTION };
        target.pity = { 'HV-P01-EN': 0, 'HV-P02-EN': 0, 'HV-P03': 0, 'HV-P04': 0 };
        target.stats = { packsOpened: 0, boxesOpened: 0, crafted: 0 };
        target.dailyCheckIn = { streak: 1, lastClaimDate: getVietnamDateKey(), cycleCount: 0 };
        target.customDecks = [];
        target.deletedPresets = [];
        target.selectedDeckId = 'preset_karasuno';
        target.tournament = null;
      } else if (body.action === 'set_role' && (body.role === 'admin' || body.role === 'player')) {
        if (target.id === user.id && body.role !== 'admin') {
          return jsonResponse({ ok: false, error: 'Không thể tự hạ quyền của chính mình.' }, 400);
        }
        await env.DB.prepare('UPDATE users SET role = ? WHERE id = ?').bind(body.role, target.id).run();
        target.role = body.role;
      } else if (body.action === 'reset_password' && typeof body.newPassword === 'string' && body.newPassword.length >= 4) {
        const { hashHex, saltHex } = await hashPassword(body.newPassword);
        await env.DB.prepare('UPDATE users SET password_hash = ?, password_salt = ? WHERE id = ?')
          .bind(hashHex, saltHex, target.id).run();
        await env.DB.prepare('DELETE FROM sessions WHERE user_id = ?').bind(target.id).run();
      } else {
        return jsonResponse({ ok: false, error: 'Thao tác admin không hợp lệ.' }, 400);
      }

      await saveUserState(env.DB, target);
      return jsonResponse({
        ok: true,
        target: {
          id: target.id,
          username: target.username,
          displayName: target.displayName,
          role: target.role,
          coins: target.coins,
          dust: target.dust,
          uniqueCards: Object.keys(target.collection).length,
          checkinStreak: Number(target.dailyCheckIn?.streak) || 0,
        },
        selfAccount: target.id === user.id ? serializeClientAccount(target) : null,
      });
    }

    if (userMatch && method === 'DELETE') {
      const targetId = Number(userMatch[1]);
      if (targetId === user.id) {
        return jsonResponse({ ok: false, error: 'Không thể tự xóa tài khoản của chính mình.' }, 400);
      }
      await env.DB.prepare('DELETE FROM sessions WHERE user_id = ?').bind(targetId).run();
      await env.DB.prepare('DELETE FROM users WHERE id = ?').bind(targetId).run();
      return jsonResponse({ ok: true, deletedId: targetId });
    }
  }

  return jsonResponse({ ok: false, error: 'Endpoint không tồn tại.' }, 404);
}
