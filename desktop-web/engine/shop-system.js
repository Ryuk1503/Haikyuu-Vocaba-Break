/**
 * HAIKYU!! VOBACA!! BREAK — TCG Collection, VB Coin/Dust Economy, Booster Shop & Craft Engine
 * Grounded in the official 344-card English Vobaca!! Break catalog:
 * - HV-P01-EN: Booster Pack Vol. 1 — The Dumpster Battle (123 cards)
 * - HV-P02-EN: Booster Pack Vol. 2 — The Greatest Contender (132 cards)
 * - HV-PR-EN:  Promo Cards (110 cards — EN Set 1-2 + JP Set 3-4 Promos)
 * - HV-D01/D02/D03-EN: 3 Starter Decks (granted free to every player on first launch)
 */

export const SHOP_STORAGE_KEY = 'vobaca_collection_profile_v1';

export const STARTING_COINS = 1500;
export const STARTING_DUST = 200;

export const DAILY_CHECKIN_REWARDS = [
  { day: 1, coins: 150, dust: 0, promoPack: false, primary: '+150', unit: 'VB COIN', kind: 'coin' },
  { day: 2, coins: 0, dust: 80, promoPack: false, primary: '+80', unit: 'BỤI', kind: 'dust' },
  { day: 3, coins: 200, dust: 0, promoPack: false, primary: '+200', unit: 'VB COIN', kind: 'coin' },
  { day: 4, coins: 0, dust: 120, promoPack: false, primary: '+120', unit: 'BỤI', kind: 'dust' },
  { day: 5, coins: 300, dust: 0, promoPack: false, primary: '+300', unit: 'VB COIN', kind: 'coin' },
  { day: 6, coins: 0, dust: 200, promoPack: false, primary: '+200', unit: 'BỤI', kind: 'dust' },
  { day: 7, coins: 500, dust: 0, promoPack: true, primary: '+500 COIN', unit: '+ 1 PROMO PACK', kind: 'grand' },
];

export function getLocalDateKey(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export const RARITY_ECONOMY = {
  C: { craft: 30, dismantle: 10, tier: 0, rank: 1, label: 'Common' },
  D: { craft: 30, dismantle: 10, tier: 0, rank: 1, label: 'Starter' },
  UC: { craft: 60, dismantle: 20, tier: 0, rank: 2, label: 'Uncommon' },
  CP: { craft: 60, dismantle: 20, tier: 2, rank: 4, label: 'Common Parallel' },
  DP: { craft: 60, dismantle: 20, tier: 2, rank: 4, label: 'Starter Parallel' },
  R: { craft: 120, dismantle: 40, tier: 1, rank: 3, label: 'Rare' },
  UCP: { craft: 120, dismantle: 40, tier: 2, rank: 5, label: 'Uncommon Parallel' },
  P: { craft: 150, dismantle: 50, tier: 2, rank: 5, label: 'Promo' },
  RP: { craft: 220, dismantle: 75, tier: 2, rank: 6, label: 'Rare Parallel' },
  SR: { craft: 320, dismantle: 110, tier: 3, rank: 7, label: 'Super Rare' },
  SRP: { craft: 500, dismantle: 170, tier: 3, rank: 8, label: 'SR Parallel' },
  UT: { craft: 500, dismantle: 170, tier: 4, rank: 9, label: 'Ultimate' },
  UTP: { craft: 800, dismantle: 280, tier: 4, rank: 10, label: 'Ultimate Parallel' },
  SEC: { craft: 800, dismantle: 280, tier: 4, rank: 11, label: 'Secret' },
};

const SR_PLUS_SET = new Set(['SR', 'SRP', 'UT', 'UTP', 'SEC']);
const PARALLEL_SET = new Set(['CP', 'UCP', 'RP', 'SRP', 'UTP', 'SEC', 'DP']);

export const SHOP_CATALOG = [
  {
    id: 'HV-P01-EN',
    code: 'HV-P01',
    title: 'THE DUMPSTER BATTLE',
    subtitle: 'Booster Vol. 1 · 123 thẻ (Karasuno, Nekoma, Aoba Johsai, Fukurodani...)',
    kind: 'booster',
    packPrice: 150,
    packSize: 6,
    boxPrice: 1350,
    boxPacks: 10,
    packImage: 'assets/packs/pack-HV-P01.webp',
    coverCardId: 'HV-P01-002-EN-SR',
    fallbackCoverId: 'HV-P01-003-EN-R',
    accent: '#F47A1F',
  },
  {
    id: 'HV-P02-EN',
    code: 'HV-P02',
    title: 'THE GREATEST CONTENDER',
    subtitle: 'Booster Vol. 2 · 132 thẻ (Inarizaki, Date Tech, Shiratorizawa, Nohebi...)',
    kind: 'booster',
    packPrice: 150,
    packSize: 6,
    boxPrice: 1350,
    boxPacks: 10,
    packImage: 'assets/packs/pack-HV-P02.webp',
    coverCardId: 'HV-P02-016-EN-SR',
    fallbackCoverId: 'HV-P02-046-EN-SR',
    accent: '#38BDF8',
  },
  {
    id: 'HV-P03',
    code: 'HV-P03',
    title: 'YOUTH & SELECTION CAMP',
    subtitle: 'Booster Vol. 3 · 147 thẻ (Youth, Tập huấn Miyagi, Kamomedai, Itachiyama...)',
    kind: 'booster',
    packPrice: 150,
    packSize: 6,
    boxPrice: 1350,
    boxPacks: 10,
    packImage: 'assets/packs/pack-HV-P03.webp',
    coverCardId: 'HV-P03-001-I',
    fallbackCoverId: 'HV-P03-020-I',
    accent: '#22C55E',
  },
  {
    id: 'HV-P04',
    code: 'HV-P04',
    title: 'TALENT AND SENSE',
    subtitle: 'Booster Vol. 4 · 148 thẻ (Aoba Johsai, Karasuno, Kakugawa, Johzenji, Wakutani South...)',
    kind: 'booster',
    packPrice: 150,
    packSize: 6,
    boxPrice: 1350,
    boxPacks: 10,
    packImage: 'assets/packs/pack-HV-P04.webp',
    coverCardId: 'HV-P04-016-I',
    fallbackCoverId: 'HV-P04-001-S',
    accent: '#14B8A6',
  },
  {
    id: 'HV-PR-EN',
    code: 'HV-PR',
    title: 'PROMO COLLECTION',
    subtitle: 'Gói thẻ Promo độc quyền · 110 thẻ đặc biệt (đủ Set 1-4 của tất cả các trường)',
    kind: 'promo',
    packPrice: 200,
    packSize: 3,
    boxPrice: 900,
    boxPacks: 5,
    packImage: 'assets/packs/pack-HV-PR.webp',
    coverCardId: 'HV-PR-022-EN-P',
    fallbackCoverId: 'HV-PR-001-EN-P',
    accent: '#C084FC',
  },
];

export function getRarityInfo(rarity) {
  return RARITY_ECONOMY[rarity] || { craft: 60, dismantle: 20, tier: 0, rank: 1, label: rarity || 'C' };
}

export function isSrPlus(rarity) {
  return SR_PLUS_SET.has(rarity);
}

export function isParallelRarity(rarity) {
  return PARALLEL_SET.has(rarity);
}

function pickRandom(arr, excludeIds = null) {
  if (!arr || arr.length === 0) return null;
  const pool = excludeIds ? arr.filter((c) => !excludeIds.has(c.cardId)) : arr;
  const src = pool.length > 0 ? pool : arr;
  return src[Math.floor(Math.random() * src.length)];
}

export class ShopSystem {
  constructor(cards, starterDecks, storage = null) {
    this.cards = cards || [];
    this.cardMap = new Map(this.cards.map((c) => [c.cardId, c]));
    this.starterDecks = starterDecks || [];
    this.storage = storage || (typeof localStorage !== 'undefined' ? localStorage : null);

    // Pre-index cards by setCode and rarity for fast O(1) pack rolling
    this.poolBySet = new Map();
    for (const c of this.cards) {
      if (!this.poolBySet.has(c.setCode)) {
        this.poolBySet.set(c.setCode, { all: [], byRarity: {} });
      }
      const bucket = this.poolBySet.get(c.setCode);
      bucket.all.push(c);
      const r = c.rarity || 'C';
      if (!bucket.byRarity[r]) bucket.byRarity[r] = [];
      bucket.byRarity[r].push(c);
    }

    this.profile = this.loadProfile();
    this.serverDateOverride = null;
  }

  applyServerProfile(profile, serverDate = null) {
    if (!profile) return;
    const def = this.createDefaultProfile();
    const mergedCol = { ...(profile.collection || {}) };
    for (const [cardId, qty] of Object.entries(def.collection)) {
      if ((mergedCol[cardId] || 0) < qty) mergedCol[cardId] = qty;
    }
    const rawCi = profile.dailyCheckIn || {};
    this.profile = {
      version: 1,
      coins: Number.isFinite(profile.coins) ? Math.max(0, Math.floor(profile.coins)) : 0,
      dust: Number.isFinite(profile.dust) ? Math.max(0, Math.floor(profile.dust)) : 0,
      collection: mergedCol,
      pity: { 'HV-P01-EN': 0, 'HV-P02-EN': 0, 'HV-P03': 0, ...(profile.pity || {}) },
      stats: { packsOpened: 0, boxesOpened: 0, crafted: 0, ...(profile.stats || {}) },
      dailyCheckIn: {
        streak: Number.isFinite(rawCi.streak) ? Math.max(0, Math.min(7, Math.floor(rawCi.streak))) : 0,
        lastClaimDate: typeof rawCi.lastClaimDate === 'string' ? rawCi.lastClaimDate : null,
        cycleCount: Number.isFinite(rawCi.cycleCount) ? Math.max(0, Math.floor(rawCi.cycleCount)) : 0,
      },
    };
    if (typeof serverDate === 'string' && serverDate.length === 10) {
      this.serverDateOverride = serverDate;
    }
    this.saveProfile();
  }

  hydrateServerPackResult(packResult, cost = 0, isFreeReward = false) {
    if (!packResult) return null;
    const product = SHOP_CATALOG.find((p) => p.id === packResult.productId);
    if (!product) return null;
    const results = [];
    const packs = [];
    const packSize = packResult.packSize || product.packSize || 6;
    const pulls = packResult.pulls || [];
    for (let i = 0; i < pulls.length; i++) {
      const p = pulls[i];
      const card = this.cardMap.get(p.cardId);
      if (!card) continue;
      const entry = {
        card,
        isNew: Boolean(p.isNew),
        ownedAfter: Number(p.ownedAfter) || this.getOwnedCount(p.cardId),
        rarityInfo: getRarityInfo(card.rarity),
      };
      results.push(entry);
      const pIdx = Math.floor(i / packSize);
      if (!packs[pIdx]) packs[pIdx] = [];
      packs[pIdx].push(entry);
    }
    const highestTier = results.reduce((m, r) => Math.max(m, r.rarityInfo.tier), 0);
    return {
      ok: true,
      product,
      isBox: Boolean(packResult.isBox),
      isFreeReward,
      cost,
      packCount: packResult.packCount || packs.length || 1,
      packs,
      results,
      highestTier,
    };
  }

  buildStarterCollection() {
    const col = {};
    for (const deck of this.starterDecks) {
      for (const [cardId, qty] of Object.entries(deck.cards || {})) {
        col[cardId] = Math.max(col[cardId] || 0, Number(qty) || 0);
      }
    }
    return col;
  }

  createDefaultProfile() {
    return {
      version: 1,
      coins: STARTING_COINS,
      dust: STARTING_DUST,
      collection: this.buildStarterCollection(),
      pity: { 'HV-P01-EN': 0, 'HV-P02-EN': 0, 'HV-P03': 0 },
      stats: { packsOpened: 0, boxesOpened: 0, crafted: 0 },
      dailyCheckIn: { streak: 0, lastClaimDate: null, cycleCount: 0 },
    };
  }

  loadProfile() {
    const def = this.createDefaultProfile();
    if (!this.storage) return def;
    try {
      const raw = this.storage.getItem(SHOP_STORAGE_KEY);
      if (!raw) {
        this.storage.setItem(SHOP_STORAGE_KEY, JSON.stringify(def));
        return def;
      }
      const parsed = JSON.parse(raw);
      const mergedCol = { ...parsed.collection };
      // Always guarantee player owns at least the Starter Deck copies so starter decks never break
      for (const [cardId, qty] of Object.entries(def.collection)) {
        if ((mergedCol[cardId] || 0) < qty) mergedCol[cardId] = qty;
      }
      const rawCi = parsed.dailyCheckIn || {};
      return {
        version: 1,
        coins: Number.isFinite(parsed.coins) ? Math.max(0, Math.floor(parsed.coins)) : STARTING_COINS,
        dust: Number.isFinite(parsed.dust) ? Math.max(0, Math.floor(parsed.dust)) : STARTING_DUST,
        collection: mergedCol,
        pity: { 'HV-P01-EN': 0, 'HV-P02-EN': 0, 'HV-P03': 0, ...(parsed.pity || {}) },
        stats: { packsOpened: 0, boxesOpened: 0, crafted: 0, ...(parsed.stats || {}) },
        dailyCheckIn: {
          streak: Number.isFinite(rawCi.streak) ? Math.max(0, Math.min(7, Math.floor(rawCi.streak))) : 0,
          lastClaimDate: typeof rawCi.lastClaimDate === 'string' ? rawCi.lastClaimDate : null,
          cycleCount: Number.isFinite(rawCi.cycleCount) ? Math.max(0, Math.floor(rawCi.cycleCount)) : 0,
        },
      };
    } catch {
      return def;
    }
  }

  saveProfile() {
    if (!this.storage) return;
    try {
      this.storage.setItem(SHOP_STORAGE_KEY, JSON.stringify(this.profile));
    } catch {}
  }

  getCoins() {
    return this.profile.coins;
  }

  getDust() {
    return this.profile.dust;
  }

  getOwnedCount(cardId) {
    return Math.max(0, Number(this.profile.collection[cardId]) || 0);
  }

  getPity(setCode) {
    return Number(this.profile.pity?.[setCode]) || 0;
  }

  getCollectionProgress(setCode = null) {
    const scope = setCode ? this.cards.filter((c) => c.setCode === setCode) : this.cards;
    let ownedUnique = 0;
    let totalCopies = 0;
    for (const c of scope) {
      const n = this.getOwnedCount(c.cardId);
      if (n > 0) ownedUnique += 1;
      totalCopies += n;
    }
    return { ownedUnique, totalUnique: scope.length, totalCopies };
  }

  getProductCoverArtwork(product) {
    const primary = this.cardMap.get(product.coverCardId);
    if (primary?.artwork) return primary.artwork;
    const fallback = this.cardMap.get(product.fallbackCoverId);
    if (fallback?.artwork) return fallback.artwork;
    const any = this.poolBySet.get(product.id)?.all?.[0];
    return any?.artwork || '';
  }

  // =========================================================================
  // PACK & BOX ROLLER (Official Vobaca!! Break Set & Rarity Structure + Pity)
  // =========================================================================
  rollHitRarity(setCode, forceSrPlus = false, forceParallel = false) {
    const byR = this.poolBySet.get(setCode)?.byRarity || {};
    const avail = (r) => (byR[r]?.length || 0) > 0;

    if (forceSrPlus) {
      const table = [
        ['SEC', 10],
        ['UTP', 6],
        ['UT', 12],
        ['SRP', 22],
        ['SR', 50],
      ].filter(([r]) => avail(r));
      return this.weightedPick(table) || 'SR';
    }

    if (forceParallel) {
      const table = [
        ['SEC', 6],
        ['UTP', 4],
        ['SRP', 18],
        ['RP', 32],
        ['UCP', 22],
        ['CP', 18],
      ].filter(([r]) => avail(r));
      return this.weightedPick(table) || 'RP';
    }

    const table = [
      ['SEC', 2.5],
      ['UTP', 1.5],
      ['UT', 3.0],
      ['SRP', 5.0],
      ['SR', 14.0],
      ['RP', 10.0],
      ['UCP', 7.0],
      ['CP', 7.0],
      ['R', 50.0],
    ].filter(([r]) => avail(r));
    return this.weightedPick(table) || 'R';
  }

  weightedPick(table) {
    const total = table.reduce((s, [, w]) => s + w, 0);
    if (total <= 0) return null;
    let roll = Math.random() * total;
    for (const [val, w] of table) {
      roll -= w;
      if (roll <= 0) return val;
    }
    return table[table.length - 1][0];
  }

  rollSingleBoosterPack(setCode) {
    const bucket = this.poolBySet.get(setCode);
    if (!bucket) return [];
    const byR = bucket.byRarity;
    const used = new Set();
    const pulls = [];

    const addFrom = (rarityKey) => {
      const pool = byR[rarityKey]?.length ? byR[rarityKey] : bucket.all;
      const picked = pickRandom(pool, used);
      if (picked) {
        used.add(picked.cardId);
        pulls.push(picked);
      }
    };

    // Slots 1-3: 3 Common
    for (let i = 0; i < 3; i++) addFrom('C');

    // Slot 4: Uncommon
    addFrom('UC');

    // Slot 5: Uncommon (12% chance upgrade to CP/UCP Parallel!)
    if (Math.random() < 0.12 && ((byR.CP?.length || 0) + (byR.UCP?.length || 0)) > 0) {
      addFrom(Math.random() < 0.55 && byR.CP?.length ? 'CP' : (byR.UCP?.length ? 'UCP' : 'CP'));
    } else {
      addFrom('UC');
    }

    // Slot 6: Guaranteed Rare+ Hit Slot (Hard Pity at 10 packs -> guaranteed SR+)
    const curPity = this.getPity(setCode);
    const hitRarity = this.rollHitRarity(setCode, curPity >= 9, false);
    addFrom(hitRarity);

    const last = pulls[pulls.length - 1];
    if (last && isSrPlus(last.rarity)) {
      this.profile.pity[setCode] = 0;
    } else {
      this.profile.pity[setCode] = curPity + 1;
    }

    return pulls;
  }

  rollSinglePromoPack(setCode = 'HV-PR-EN', count = 3) {
    const bucket = this.poolBySet.get(setCode);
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

  buyProduct(productId, isBox = false) {
    const product = SHOP_CATALOG.find((p) => p.id === productId);
    if (!product) return { ok: false, error: 'Không tìm thấy gói thẻ.' };

    const cost = isBox ? product.boxPrice : product.packPrice;
    if (this.profile.coins < cost) {
      return { ok: false, error: `Cần ${cost.toLocaleString('vi-VN')} VB Coin (bạn đang có ${this.profile.coins.toLocaleString('vi-VN')}).` };
    }

    this.profile.coins -= cost;
    const packCount = isBox ? product.boxPacks : 1;
    let rawCards = [];

    if (product.kind === 'promo') {
      for (let i = 0; i < packCount; i++) {
        rawCards.push(...this.rollSinglePromoPack(product.id, product.packSize));
      }
    } else {
      for (let i = 0; i < packCount; i++) {
        rawCards.push(...this.rollSingleBoosterPack(product.id));
      }
      // Booster Box Guarantee: at least 1 SR+ AND at least 1 Parallel across the 10-pack Box!
      if (isBox && rawCards.length >= 6) {
        const hasSrPlus = rawCards.some((c) => isSrPlus(c.rarity));
        if (!hasSrPlus) {
          const srRarity = this.rollHitRarity(product.id, true, false);
          const pool = this.poolBySet.get(product.id)?.byRarity?.[srRarity] || [];
          const rep = pickRandom(pool);
          if (rep) {
            rawCards[rawCards.length - 1] = rep;
            this.profile.pity[product.id] = 0;
          }
        }
        const hasParallel = rawCards.some((c) => isParallelRarity(c.rarity));
        if (!hasParallel) {
          const parRarity = this.rollHitRarity(product.id, false, true);
          const pool = this.poolBySet.get(product.id)?.byRarity?.[parRarity] || [];
          const rep = pickRandom(pool);
          if (rep) {
            const idx = Math.max(0, rawCards.length - 7); // 9th pack's hit slot
            rawCards[idx] = rep;
          }
        }
      }
    }

    // Commit pulls into collection and mark first-time NEW flags accurately
    const results = [];
    const packs = [];
    const packSize = product.packSize;
    for (let i = 0; i < rawCards.length; i++) {
      const card = rawCards[i];
      const prev = this.getOwnedCount(card.cardId);
      this.profile.collection[card.cardId] = prev + 1;
      const entry = {
        card,
        isNew: prev === 0,
        ownedAfter: prev + 1,
        rarityInfo: getRarityInfo(card.rarity),
      };
      results.push(entry);
      const pIdx = Math.floor(i / packSize);
      if (!packs[pIdx]) packs[pIdx] = [];
      packs[pIdx].push(entry);
    }

    this.profile.stats.packsOpened += packCount;
    if (isBox) this.profile.stats.boxesOpened += 1;
    this.saveProfile();

    const highestTier = results.reduce((m, r) => Math.max(m, r.rarityInfo.tier), 0);
    return {
      ok: true,
      product,
      isBox,
      cost,
      packCount,
      packs,
      results,
      highestTier,
    };
  }

  // =========================================================================
  // CRAFT & DISMANTLE (VB DUST)
  // =========================================================================
  craftCard(cardId) {
    const card = this.cardMap.get(cardId);
    if (!card) return { ok: false, error: 'Không tìm thấy thẻ.' };
    const { craft } = getRarityInfo(card.rarity);
    if (this.profile.dust < craft) {
      return { ok: false, error: `Cần ${craft} Bụi để chế tạo (bạn đang có ${this.profile.dust}).` };
    }
    this.profile.dust -= craft;
    this.profile.collection[cardId] = this.getOwnedCount(cardId) + 1;
    this.profile.stats.crafted += 1;
    this.saveProfile();
    return { ok: true, card, cost: craft, ownedAfter: this.profile.collection[cardId] };
  }

  dismantleCard(cardId, minKeep = 0) {
    const card = this.cardMap.get(cardId);
    if (!card) return { ok: false, error: 'Không tìm thấy thẻ.' };
    const owned = this.getOwnedCount(cardId);
    if (owned <= minKeep) {
      return { ok: false, error: minKeep > 0 ? `Thẻ này đang dùng ${minKeep} bản trong deck hiện tại.` : 'Bạn không có thẻ này để tách.' };
    }
    const { dismantle } = getRarityInfo(card.rarity);
    this.profile.collection[cardId] = owned - 1;
    if (this.profile.collection[cardId] <= 0) delete this.profile.collection[cardId];
    this.profile.dust += dismantle;
    this.saveProfile();
    return { ok: true, card, dustGained: dismantle, ownedAfter: this.getOwnedCount(cardId) };
  }

  previewExcessDismantle(maxKeep = 4) {
    let cardsCount = 0;
    let dustGained = 0;
    for (const [cardId, qty] of Object.entries(this.profile.collection)) {
      if (qty > maxKeep) {
        const card = this.cardMap.get(cardId);
        if (!card) continue;
        const extra = qty - maxKeep;
        cardsCount += extra;
        dustGained += extra * getRarityInfo(card.rarity).dismantle;
      }
    }
    return { cardsCount, dustGained };
  }

  dismantleAllExcess(maxKeep = 4) {
    let cardsCount = 0;
    let dustGained = 0;
    for (const [cardId, qty] of Object.entries(this.profile.collection)) {
      if (qty > maxKeep) {
        const card = this.cardMap.get(cardId);
        if (!card) continue;
        const extra = qty - maxKeep;
        this.profile.collection[cardId] = maxKeep;
        cardsCount += extra;
        dustGained += extra * getRarityInfo(card.rarity).dismantle;
      }
    }
    if (cardsCount > 0) {
      this.profile.dust += dustGained;
      this.saveProfile();
    }
    return { cardsCount, dustGained };
  }

  // =========================================================================
  // MATCH COIN REWARDS & TOURNAMENT PRIZES
  // =========================================================================
  awardCoins(amount) {
    const add = Math.max(0, Math.floor(Number(amount) || 0));
    this.profile.coins += add;
    this.saveProfile();
    return this.profile.coins;
  }

  openFreePromoPack() {
    const product = SHOP_CATALOG.find((p) => p.id === 'HV-PR-EN');
    if (!product) return { ok: false, error: 'Không tìm thấy Promo Pack.' };
    const rawCards = this.rollSinglePromoPack(product.id, product.packSize);
    const results = [];
    for (const card of rawCards) {
      const prev = this.getOwnedCount(card.cardId);
      this.profile.collection[card.cardId] = prev + 1;
      results.push({
        card,
        isNew: prev === 0,
        ownedAfter: prev + 1,
        rarityInfo: getRarityInfo(card.rarity),
      });
    }
    this.profile.stats.packsOpened += 1;
    this.saveProfile();
    const highestTier = results.reduce((m, r) => Math.max(m, r.rarityInfo.tier), 0);
    return { ok: true, product, isBox: false, isFreeReward: true, cost: 0, packCount: 1, packs: [results], results, highestTier };
  }

  awardMatchCoins({ won, mySets = 0, playMode = 'bot' }) {
    const isOnline = playMode === 'online';
    const base = isOnline ? (won ? 250 : 100) : (won ? 150 : 60);
    const setBonus = Math.max(0, Number(mySets) || 0) * 30;
    const total = base + setBonus;
    this.profile.coins += total;
    this.saveProfile();
    return { base, setBonus, total, isOnline, won, mySets };
  }

  // =========================================================================
  // 7-DAY DAILY CHECK-IN SYSTEM (ONE-TIME 7 DAYS, NO REPEAT)
  // =========================================================================
  getDailyCheckInState(now = new Date()) {
    const today = this.serverDateOverride || getLocalDateKey(now);
    const ci = this.profile.dailyCheckIn || { streak: 0, lastClaimDate: null, cycleCount: 0 };
    const claimedToday = ci.lastClaimDate === today;
    const claimedCount = Math.max(0, Math.min(7, Number(ci.streak) || 0));
    const completed = claimedCount >= 7;
    const canClaim = !completed && !claimedToday;
    const nextDay = canClaim ? claimedCount + 1 : null;
    return {
      today,
      claimedToday,
      claimedCount,
      completed,
      nextDay,
      canClaim,
      rewards: DAILY_CHECKIN_REWARDS,
    };
  }

  claimDailyCheckIn(now = new Date()) {
    const st = this.getDailyCheckInState(now);
    if (st.completed) {
      return { ok: false, error: 'Bạn đã hoàn thành toàn bộ 7 ngày điểm danh!' };
    }
    if (!st.canClaim || !st.nextDay) {
      return { ok: false, error: 'Hôm nay bạn đã điểm danh rồi!' };
    }
    const reward = DAILY_CHECKIN_REWARDS[st.nextDay - 1];
    if (!reward) return { ok: false, error: 'Không tìm thấy mốc thưởng.' };

    if (reward.coins > 0) this.profile.coins += reward.coins;
    if (reward.dust > 0) this.profile.dust += reward.dust;

    this.profile.dailyCheckIn = {
      streak: st.nextDay,
      lastClaimDate: st.today,
      cycleCount: st.nextDay >= 7 ? 1 : 0,
    };
    this.saveProfile();

    let promoPackResult = null;
    if (reward.promoPack) {
      promoPackResult = this.openFreePromoPack();
    }

    return {
      ok: true,
      day: st.nextDay,
      reward,
      promoPackResult,
      state: this.getDailyCheckInState(now),
    };
  }
}
