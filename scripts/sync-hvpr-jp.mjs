/**
 * Merge official Takara Tomy JP HV-PR Promo cards (missing from HV-PR-EN)
 * into desktop-web/assets/vobaca-en/cards.json under setCode 'HV-PR-EN',
 * and regenerate cloudflare-worker/src/card-catalog.js in lockstep.
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

const rawPr = JSON.parse(fs.readFileSync(path.join(ROOT, '.work/hvpr-jp-raw.json'), 'utf8'));
const trans = JSON.parse(fs.readFileSync(path.join(ROOT, 'scripts/hvpr-jp-translations.json'), 'utf8'));
const cardsPath = path.join(ROOT, 'desktop-web/assets/vobaca-en/cards.json');
const catalogPath = path.join(ROOT, 'cloudflare-worker/src/card-catalog.js');
const existing = JSON.parse(fs.readFileSync(cardsPath, 'utf8'));

const SCHOOL_MAP = {
  '烏野': 'Karasuno',
  '音駒': 'Nekoma',
  '音駒中': 'Nekoma Jr. High',
  '稲荷崎': 'Inarizaki',
  '青葉城西': 'Aoba Johsai',
  '北川第一中': 'Kitagawa Daiichi Jr. High',
  '伊達工業': 'Date Tech',
  '白鳥沢': 'Shiratorizawa',
  '白鳥沢中': 'Shiratorizawa Jr. High',
  '梟谷': 'Fukurodani',
  '梟谷2': 'Fukurodani',
  '鴎台': 'Kamomedai',
  '井闥山': 'Itachiyama',
  '角川': 'Kakugawa',
  '白水館': 'Hakusuikan',
  '光仙中': 'Kosen Jr. High',
  '森然': 'Shinzen',
  '生川': 'Ubugawa',
  '椿原': 'Tsubakihara',
  '早流川工業': 'Sarukawa Tech',
  '条善寺': 'Johzenji',
  '和久谷南': 'Wakutani South',
  '常波': 'Tokonami',
  '疑似ユース': 'Pseudo-Youth',
  'ユース': 'Youth',
  '町内会': 'Neighborhood Assoc.',
  '全日本男子代表': 'All-Japan Men',
};

const GRADE_MAP = {
  '1年': '1st-Year',
  '2年': '2nd-Year',
  '3年': '3rd-Year',
};

const POS_MAP = {
  WS: 'WS',
  MB: 'MB',
  S: 'S',
  Li: 'Li',
  OP: 'OP',
  'ボール拾い': 'Ball Boy',
  '監督': 'Head Coach',
  'コーチ': 'Coach',
  'マネージャー': 'Manager',
  '応援団長': 'Cheering Squad',
  '応援団': 'Cheering Squad',
};

function parseStat(val) {
  if (val === undefined || val === null || val === '' || val === '-') return 0;
  const n = Number(val);
  return Number.isNaN(n) ? 0 : n;
}

function parseAffiliation(rawAff) {
  if (!rawAff || rawAff === '-') return { school: 'Other', schools: [], grade: '', affiliation: '' };
  // Fix known Takara Tomy typo: "梟谷·3年/梟谷2·年" -> "梟谷·3年,梟谷·2年"
  const fixed = rawAff.replace(/梟谷2·年/g, '梟谷·2年').replace(/(\d年)\/(\d年)/g, '$1,$2');
  const schools = [];
  const grades = [];
  for (const part of fixed.split(',')) {
    const segs = part.split(/[·・･]/);
    if (segs.length === 1 && GRADE_MAP[segs[0].trim()]) {
      const gm = GRADE_MAP[segs[0].trim()];
      if (!grades.includes(gm)) grades.push(gm);
      continue;
    }
    const [schoolPart, gradePart] = segs;
    if (schoolPart) {
      for (const s of schoolPart.split('/')) {
        const clean = s.trim();
        if (GRADE_MAP[clean]) {
          if (!grades.includes(GRADE_MAP[clean])) grades.push(GRADE_MAP[clean]);
          continue;
        }
        const mapped = SCHOOL_MAP[clean] || clean;
        if (mapped && !schools.includes(mapped)) schools.push(mapped);
      }
    }
    if (gradePart) {
      for (const g of gradePart.split('/')) {
        const gm = GRADE_MAP[g.trim()] || g.trim();
        if (gm && !grades.includes(gm)) grades.push(gm);
      }
    }
  }
  const grade = grades.join(' / ');
  const school = schools[0] || 'Other';
  const affiliation = schools.join(' / ') + (grade ? ` · ${grade}` : '');
  return { school, schools, grade, affiliation };
}

function parsePositions(rawPos) {
  if (!rawPos || rawPos === '-') return { position: '', positions: [] };
  const out = [];
  for (const p of rawPos.split(',')) {
    const m = POS_MAP[p.trim()] || p.trim();
    if (m && !out.includes(m)) out.push(m);
  }
  return { position: out.join(', '), positions: out };
}

// Keep all non-JP-promo cards (including all 46 official HV-PR-EN cards)
const baseCards = existing.filter((c) => !(c.setCode === 'HV-PR-EN' && !c.cardId.includes('-EN-')));
const existingEnPrNums = new Set(
  baseCards.filter((c) => c.setCode === 'HV-PR-EN').map((c) => c.cardNo.replace(/-EN$/, '')),
);

const newPrCards = [];
const seen = new Set();

for (const raw of rawPr) {
  if (existingEnPrNums.has(raw.card_no)) continue;
  const cardId = `${raw.card_no}-${raw.image_end}`;
  if (seen.has(cardId)) continue;
  seen.add(cardId);

  const tr = trans[raw.card_no];
  if (!tr) throw new Error(`Missing translation entry for ${raw.card_no}`);

  const isEvent = (tr.forceCategory || raw.category || '').toUpperCase() === 'EVENT';
  const { school, schools, grade, affiliation } = parseAffiliation(raw.affiliation);
  const { position, positions } = parsePositions(raw.position);
  const hasSkill = Boolean(tr.skillEn && tr.skillEn.trim());
  const filename = `${raw.card_no}-${raw.image_end}.webp`;

  const dashStats = [];
  if (!isEvent) {
    if (raw.serve === '-') dashStats.push('serve');
    if (raw.block === '-') dashStats.push('block');
    if (raw.receive === '-') dashStats.push('receive');
    if (raw.toss === '-') dashStats.push('toss');
    if (raw.attack === '-') dashStats.push('attack');
  }

  newPrCards.push({
    id: `jp_${raw.ID || cardId}`,
    cardId,
    cardNo: raw.card_no,
    name: tr.name,
    ...(tr.nameVi ? { nameVi: tr.nameVi } : {}),
    category: isEvent ? 'EVENT' : 'CHARACTER',
    type: isEvent ? 'event' : 'character',
    rarity: 'P',
    setCode: 'HV-PR-EN',
    setName: 'Promo Card',
    affiliation,
    school,
    schools,
    grade,
    position,
    positions,
    serve: parseStat(raw.serve),
    receive: parseStat(raw.receive),
    toss: parseStat(raw.toss),
    attack: parseStat(raw.attack),
    block: parseStat(raw.block),
    ...(dashStats.length > 0 ? { dashStats } : {}),
    skill: tr.skillEn || '',
    skillVi: tr.skillVi || '',
    annotation: '',
    illustrator: raw.illustrator || '',
    artwork: `assets/vobaca-en/cards/${filename}`,
    remoteArtwork: `https://www.takaratomy.co.jp/products/haikyuvobacabreak/cardlist/card/${filename}`,
    ...(hasSkill ? { cutin: { x: isEvent ? 50 : 56, y: isEvent ? 30 : 26, w: isEvent ? 104 : 120 } } : {}),
  });
}

// Insert new JP promos right after the existing HV-PR-EN block so ordering stays tidy
const lastPrIdx = baseCards.reduce((acc, c, i) => (c.setCode === 'HV-PR-EN' ? i : acc), -1);
const merged = lastPrIdx >= 0
  ? [...baseCards.slice(0, lastPrIdx + 1), ...newPrCards, ...baseCards.slice(lastPrIdx + 1)]
  : [...baseCards, ...newPrCards];

fs.writeFileSync(cardsPath, JSON.stringify(merged, null, 2), 'utf8');

// Regenerate server-side compact catalog in lockstep!
const compact = merged.map((c) => [c.cardId, c.setCode, c.rarity, c.type === 'event' ? 1 : 0]);
const catalogSource = `// Auto-generated compact ${compact.length}-card catalog for server-authoritative economy\nexport const COMPACT_CARDS = ${JSON.stringify(compact)};\n`;
fs.writeFileSync(catalogPath, catalogSource, 'utf8');

console.log('MERGED_HVPR_OK:', {
  previousCount: baseCards.length,
  addedJpPromos: newPrCards.length,
  totalPromosInPack: merged.filter((c) => c.setCode === 'HV-PR-EN').length,
  totalCards: merged.length,
  newPrSkilled: newPrCards.filter((c) => c.skill).length,
  newPrEvents: newPrCards.filter((c) => c.type === 'event').length,
});
