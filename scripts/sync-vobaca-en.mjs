/**
 * Sync official HAIKYU!! VOBACA!! BREAK English card database & assets
 * Source: https://www.takaratomy.co.jp/products/haikyuvobacabreak/english/
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PROJECT_ROOT = path.resolve(__dirname, '..');
const OUT_ROOT = path.join(PROJECT_ROOT, 'desktop-web', 'assets', 'vobaca-en');
const CARDS_DIR = path.join(OUT_ROOT, 'cards');
const OFFICIAL_DIR = path.join(OUT_ROOT, 'official');

const BASE_URL = 'https://www.takaratomy.co.jp/products/haikyuvobacabreak/english/';
const CARDLIST_URL = BASE_URL + 'cardlist/';

fs.mkdirSync(CARDS_DIR, { recursive: true });
fs.mkdirSync(OFFICIAL_DIR, { recursive: true });

function cleanSkillText(raw) {
  if (!raw || raw === '-') return '';
  return raw
    .replace(/\[=([^\]]+)\]/g, '[$1]')
    .replace(/\r\n/g, '\n')
    .trim();
}

function parseStat(val) {
  if (val === undefined || val === null || val === '' || val === '-') return 0;
  const num = Number(val);
  return Number.isNaN(num) ? String(val) : num;
}

function normalizeSchool(affiliation) {
  if (!affiliation || affiliation === '-') return 'Other';
  return affiliation.split(/[·・･]/)[0].trim() || 'Other';
}

function normalizeGrade(affiliation) {
  if (!affiliation || affiliation === '-') return '';
  const parts = affiliation.split(/[·・･]/);
  return parts.length > 1 ? parts.slice(1).join(' · ').trim() : '';
}

async function fetchJson(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
  return res.json();
}

async function downloadFile(url, dest) {
  if (fs.existsSync(dest) && fs.statSync(dest).size > 0) {
    return { status: 'cached', bytes: fs.statSync(dest).size };
  }
  const res = await fetch(url);
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
  const buf = Buffer.from(await res.arrayBuffer());
  fs.writeFileSync(dest, buf);
  return { status: 'downloaded', bytes: buf.length };
}

async function runPool(items, concurrency, worker) {
  const results = [];
  let idx = 0;
  const runners = Array.from({ length: concurrency }, async () => {
    while (idx < items.length) {
      const i = idx++;
      results[i] = await worker(items[i], i);
    }
  });
  await Promise.all(runners);
  return results;
}

async function main() {
  console.log('Fetching official Vobaca!! Break EN master data...');
  const master = await fetchJson(CARDLIST_URL + 'master.php');
  fs.writeFileSync(path.join(OUT_ROOT, 'master.json'), JSON.stringify(master, null, 2), 'utf8');

  // Download official playsheet & logo
  console.log('Downloading official playsheet & logo...');
  await Promise.all([
    downloadFile(BASE_URL + 'beginner/img/playsheet.pdf', path.join(OFFICIAL_DIR, 'playsheet.pdf')).catch(() => {}),
    downloadFile(BASE_URL + 'beginner/img/playsheet.png', path.join(OFFICIAL_DIR, 'playsheet.png')).catch(() => {}),
    downloadFile(BASE_URL + 'assets/img/logo.svg', path.join(OFFICIAL_DIR, 'logo.svg')).catch(() => {}),
  ]);

  // Fetch all pages of cardlist
  const firstPage = await fetchJson(CARDLIST_URL + 'itemsearch.php?p=1');
  const totalCount = Number(firstPage.count) || 0;
  const perPage = firstPage.items?.length || 20;
  const totalPages = Math.ceil(totalCount / perPage);
  console.log(`Found ${totalCount} English cards across ${totalPages} pages.`);

  const allRaw = [...(firstPage.items || [])];
  for (let p = 2; p <= totalPages; p++) {
    const pageData = await fetchJson(`${CARDLIST_URL}itemsearch.php?p=${p}`);
    if (Array.isArray(pageData.items)) {
      allRaw.push(...pageData.items);
    }
  }

  // Normalize cards & deduplicate by cardId (card_no + image_end so parallel/SEC variants stay distinct)
  const seen = new Set();
  const cards = [];
  for (const raw of allRaw) {
    const filename = `${raw.card_no}-${raw.image_end}.webp`;
    const cardId = `${raw.card_no}-${raw.image_end}`;
    if (seen.has(cardId)) continue;
    seen.add(cardId);

    const catUpper = (raw.category || 'CHARACTER').toUpperCase();
    const isEvent = catUpper === 'EVENT' || catUpper === 'ACTION';

    cards.push({
      id: raw.ID || cardId,
      cardId,
      cardNo: raw.card_no,
      name: raw.name || raw.card_no,
      category: catUpper,
      type: isEvent ? 'event' : 'character',
      rarity: raw.vobarity || raw.image_end || '',
      setCode: raw.product_type || '',
      setName: raw.product_name || '',
      affiliation: raw.affiliation && raw.affiliation !== '-' ? raw.affiliation : '',
      school: normalizeSchool(raw.affiliation),
      grade: normalizeGrade(raw.affiliation),
      position: raw.position && raw.position !== '-' ? raw.position : '',
      serve: parseStat(raw.serve),
      receive: parseStat(raw.receive),
      toss: parseStat(raw.toss), // Set Point
      attack: parseStat(raw.attack),
      block: parseStat(raw.block),
      skill: cleanSkillText(raw.skill),
      annotation: cleanSkillText(raw.annotation),
      illustrator: raw.illustrator || '',
      artwork: `assets/vobaca-en/cards/${filename}`,
      remoteArtwork: `${CARDLIST_URL}card/${filename}`
    });
  }

  console.log(`Downloading ${cards.length} official WebP card artworks (concurrency=8)...`);
  let downloaded = 0;
  let cached = 0;
  let failed = [];
  let totalBytes = 0;

  await runPool(cards, 8, async (card) => {
    const filename = path.basename(card.artwork);
    const dest = path.join(CARDS_DIR, filename);
    try {
      const res = await downloadFile(card.remoteArtwork, dest);
      totalBytes += res.bytes;
      if (res.status === 'cached') cached++;
      else downloaded++;
    } catch (err) {
      failed.push({ cardId: card.cardId, url: card.remoteArtwork, error: err.message });
    }
  });

  // Save clean catalog without remoteArtwork clutter if desired (keep remoteArtwork for fallback/CDN)
  fs.writeFileSync(path.join(OUT_ROOT, 'cards.json'), JSON.stringify(cards, null, 2), 'utf8');

  const categories = {};
  const schools = {};
  for (const c of cards) {
    categories[c.category] = (categories[c.category] || 0) + 1;
    schools[c.school] = (schools[c.school] || 0) + 1;
  }

  console.log('\n=== SYNC COMPLETE ===');
  console.log(`Total cards: ${cards.length}`);
  console.log(`Downloaded: ${downloaded}, Cached: ${cached}, Failed: ${failed.length}`);
  console.log(`Total image size: ${(totalBytes / (1024 * 1024)).toFixed(2)} MB`);
  console.log('Categories:', categories);
  console.log('Schools:', schools);
  if (failed.length > 0) {
    console.log('Failed items:', failed.slice(0, 10));
  }
}

main().catch((err) => {
  console.error('Sync failed:', err);
  process.exit(1);
});
