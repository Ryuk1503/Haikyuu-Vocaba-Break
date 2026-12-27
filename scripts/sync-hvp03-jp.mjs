/**
 * Merge official Takara Tomy JP HV-P03 (Youth & Selection Training Camp, 147 cards)
 * into desktop-web/assets/vobaca-en/cards.json with verified EN/VI translations,
 * multi-school/multi-position tags, and mapped rarities.
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

const rawP03 = JSON.parse(fs.readFileSync(path.join(ROOT, '.work/hvp03-raw.json'), 'utf8'));
const trans = JSON.parse(fs.readFileSync(path.join(ROOT, 'scripts/hvp03-translations.json'), 'utf8'));
const cardsPath = path.join(ROOT, 'desktop-web/assets/vobaca-en/cards.json');
const existing = JSON.parse(fs.readFileSync(cardsPath, 'utf8'));

const RARITY_MAP = {
  N: 'C',
  NP: 'CP',
  NA: 'CP',
  R: 'UC',
  RP: 'UCP',
  RA: 'UCP',
  S: 'R',
  SP: 'RP',
  SA: 'RP',
  '頂': 'SR',
  '頂P': 'SRP',
  '頂A': 'SRP',
  '極': 'UT',
  '極P': 'UTP',
  '秘': 'SEC',
};

const SCHOOL_MAP = {
  '烏野': 'Karasuno',
  '音駒': 'Nekoma',
  '音駒中': 'Nekoma Jr. High',
  '稲荷崎': 'Inarizaki',
  '青葉城西': 'Aoba Johsai',
  '伊達工業': 'Date Tech',
  '白鳥沢': 'Shiratorizawa',
  '白鳥沢中': 'Shiratorizawa Jr. High',
  '梟谷': 'Fukurodani',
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
  const schools = [];
  const grades = [];
  for (const part of rawAff.split(',')) {
    const [schoolPart, gradePart] = part.split(/[·・･]/);
    if (schoolPart) {
      for (const s of schoolPart.split('/')) {
        const mapped = SCHOOL_MAP[s.trim()] || s.trim();
        if (mapped && !schools.includes(mapped)) schools.push(mapped);
      }
    }
    if (gradePart) {
      const gm = GRADE_MAP[gradePart.trim()] || gradePart.trim();
      if (gm && !grades.includes(gm)) grades.push(gm);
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

const p03Cards = [];
const seen = new Set();

for (const raw of rawP03) {
  const cardId = `${raw.card_no}-${raw.image_end}`;
  if (seen.has(cardId)) continue;
  seen.add(cardId);

  const tr = trans[raw.card_no];
  if (!tr) throw new Error(`Missing translation entry for ${raw.card_no}`);

  const isEvent = (raw.category || '').toUpperCase() === 'EVENT';
  const rarity = RARITY_MAP[raw.vobarity] || 'C';
  const { school, schools, grade, affiliation } = parseAffiliation(raw.affiliation);
  const { position, positions } = parsePositions(raw.position);
  const hasSkill = Boolean(tr.skillEn && tr.skillEn.trim());
  const filename = `${raw.card_no}-${raw.image_end}.webp`;

  p03Cards.push({
    id: `jp_${raw.ID || cardId}`,
    cardId,
    cardNo: raw.card_no,
    name: tr.name,
    ...(tr.nameVi ? { nameVi: tr.nameVi } : {}),
    category: isEvent ? 'EVENT' : 'CHARACTER',
    type: isEvent ? 'event' : 'character',
    rarity,
    setCode: 'HV-P03',
    setName: 'Booster Pack Vol. 3 - Youth & Selection Training Camp',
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
    skill: tr.skillEn || '',
    skillVi: tr.skillVi || '',
    annotation: '',
    illustrator: raw.illustrator || '',
    artwork: `assets/vobaca-en/cards/${filename}`,
    remoteArtwork: `https://www.takaratomy.co.jp/products/haikyuvobacabreak/cardlist/card/${filename}`,
    ...(hasSkill ? { cutin: { x: 50, y: 34, w: 68 } } : {}),
  });
}

// Keep all non-HV-P03 cards untouched, append sorted HV-P03 cards
const kept = existing.filter((c) => c.setCode !== 'HV-P03');
const merged = [...kept, ...p03Cards];
fs.writeFileSync(cardsPath, JSON.stringify(merged, null, 2), 'utf8');

console.log('MERGED_OK:', {
  previousCount: kept.length,
  addedP03: p03Cards.length,
  totalCards: merged.length,
  p03Skilled: p03Cards.filter((c) => c.skill).length,
  p03Events: p03Cards.filter((c) => c.type === 'event').length,
});
