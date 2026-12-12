'use strict';

const net = require('./net');
const {
  blocksFromHtml,
  extractMain,
  linksFromHtml,
  imagesFromHtml,
  textFromHtml,
  absolute,
} = require('./htmltext');

const ORIGIN = 'https://mlbbhub.com';
const MINUTE = 60 * 1000;

const RANKS = [
  { id: 'all', label: 'Semua Rank' },
  { id: 'epic', label: 'Epic' },
  { id: 'legend', label: 'Legend' },
  { id: 'mythic', label: 'Mythic' },
  { id: 'mythical_honor', label: 'Mythical Honor' },
  { id: 'mythical_glory', label: 'Mythical Glory' },
];

const TIER_ORDER = ['S', 'A', 'B', 'C', 'D'];

const memoStore = new Map();
const memoInflight = new Map();

function memo(key, ttl, loader) {
  const hit = memoStore.get(key);
  if (hit && hit.expires > Date.now()) return hit.value;
  if (memoInflight.has(key)) return memoInflight.get(key);
  const task = Promise.resolve()
    .then(loader)
    .then((value) => {
      memoStore.set(key, { value, expires: Date.now() + ttl });
      return value;
    })
    .finally(() => memoInflight.delete(key));
  memoInflight.set(key, task);
  return task;
}

function siteUrl(path) {
  if (/^https?:\/\//i.test(path)) return path;
  return ORIGIN + (path.startsWith('/') ? path : `/${path}`);
}

async function page(path, ttl = 30 * MINUTE) {
  return (await net.get(siteUrl(path), { ttl })).body;
}

async function api(path, ttl = 5 * MINUTE) {
  return (await net.getJson(siteUrl(path), { ttl })).data;
}

function decodePayload(html) {
  const fragments = [];
  const pattern = /self\.__next_f\.push\(\[1,"((?:[^"\\]|\\.)*)"\]\)/g;
  let match;
  while ((match = pattern.exec(html)) !== null) fragments.push(match[1]);
  if (!fragments.length) throw new Error('Data halaman tidak ditemukan.');
  return JSON.parse(`"${fragments.join('')}"`);
}

function sliceBalanced(text, start) {
  const opener = text[start];
  if (opener !== '[' && opener !== '{') throw new Error('Data halaman tidak valid.');
  let depth = 0;
  let inString = false;
  let escaped = false;
  for (let index = start; index < text.length; index += 1) {
    const char = text[index];
    if (inString) {
      if (escaped) escaped = false;
      else if (char === '\\') escaped = true;
      else if (char === '"') inString = false;
      continue;
    }
    if (char === '"') inString = true;
    else if (char === '[' || char === '{') depth += 1;
    else if (char === ']' || char === '}') {
      depth -= 1;
      if (depth === 0) return text.slice(start, index + 1);
    }
  }
  throw new Error('Data halaman terpotong.');
}

function embedded(html, marker) {
  const payload = decodePayload(html);
  const at = payload.indexOf(marker);
  if (at === -1) throw new Error('Bagian data tidak ditemukan di halaman.');
  return JSON.parse(sliceBalanced(payload, at + marker.length - 1));
}

function jsonLd(html) {
  const items = [];
  const pattern = /<script[^>]+type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/gi;
  let match;
  while ((match = pattern.exec(html)) !== null) {
    try {
      const parsed = JSON.parse(match[1]);
      if (Array.isArray(parsed)) items.push(...parsed);
      else items.push(parsed);
    } catch {
    }
  }
  return items;
}

function metaImage(html) {
  const match = /<meta[^>]+property="og:image"[^>]+content="([^"]+)"/i.exec(html);
  return match ? absolute(match[1]) : null;
}

function isStale(stale) {
  return Boolean(stale);
}

async function heroes() {
  return memo('heroes', 30 * MINUTE, async () => {
    const html = await page('/heroes', 30 * MINUTE);
    const list = embedded(html, '"heroes":[');
    if (!Array.isArray(list) || list.length < 50) throw new Error('Daftar hero tidak lengkap.');
    return list;
  });
}

async function stats(rank = 'all') {
  return memo(`stats:${rank}`, 4 * MINUTE, () =>
    api(`/api/stats?rank=${encodeURIComponent(rank)}`, 4 * MINUTE)
  );
}

async function matchups() {
  return memo('matchups', 20 * MINUTE, () => api('/api/game-data/stats-matchups', 20 * MINUTE));
}

async function patchLabel() {
  return memo('patch', 30 * MINUTE, () => api('/api/patch-label', 30 * MINUTE));
}

async function searchGame() {
  return memo('search-game', 6 * 60 * MINUTE, () => api('/api/search/game', 6 * 60 * MINUTE));
}

async function searchContent() {
  return memo('search-content', 6 * 60 * MINUTE, () => api('/api/search/content', 6 * 60 * MINUTE));
}

async function catalog(rank = 'all') {
  return memo(`catalog:${rank}`, 4 * MINUTE, async () => {
    const [list, index, live] = await Promise.all([heroes(), searchGame(), stats(rank)]);
    const portraits = new Map((index.heroes || []).map((hero) => [hero.slug, hero.portrait]));
    const profiles = new Map((index.heroes || []).map((hero) => [hero.slug, hero]));
    const liveBySlug = new Map((live.heroes || []).map((hero) => [hero.slug, hero]));
    return list
      .map((hero) => {
        const profile = profiles.get(hero.slug) || {};
        const current = liveBySlug.get(hero.slug) || {};
        return {
          ...hero,
          ...current,
          portrait: portraits.get(hero.slug) || profile.portrait || null,
          roles: profile.roles || hero.role || [],
          lanes: profile.lanes || hero.lane || [],
          specialties: profile.specialties || hero.specialty || [],
        };
      })
      .sort((a, b) => Number(b.winRate || 0) - Number(a.winRate || 0));
  });
}

async function heroDetail(slug) {
  return memo(`hero:${slug}`, 10 * MINUTE, async () => {
    const [html, list, index, mu] = await Promise.all([
      page(`/heroes/${slug}`, 20 * MINUTE),
      heroes(),
      searchGame(),
      matchups(),
    ]);
    const base = list.find((hero) => hero.slug === slug) || { slug, name: slug };
    const profile = (index.heroes || []).find((hero) => hero.slug === slug) || {};
    const cards = (mu || {})[slug] || { strong: [], weak: [] };
    const ld = jsonLd(html);
    const article = ld.find((item) => item['@type'] === 'Article') || null;
    const howtos = ld.filter((item) => item['@type'] === 'HowTo');
    const faq = ld.find((item) => item['@type'] === 'FAQPage') || null;
    const main = extractMain(html);
    const { blocks } = blocksFromHtml(main);
    const media = [];
    for (const url of [profile.portrait, base.splashArt, metaImage(html)]) {
      if (url && !url.includes('/opengraph-image') && !media.includes(url)) media.push(url);
    }
    for (const image of imagesFromHtml(main)) {
      if (image.src.includes('/opengraph-image')) continue;
      if (!media.includes(image.src) && media.length < 12) media.push(image.src);
    }
    const lore = (index.loreHeroes || []).find((entry) => entry.heroSlug === slug) || null;
    return {
      hero: {
        ...base,
        portrait: profile.portrait || null,
        roles: profile.roles || base.role || [],
        lanes: profile.lanes || base.lane || [],
        specialties: profile.specialties || base.specialty || [],
      },
      article,
      builds: howtos.map((howto) => ({
        name: String(howto.name || '').replace(/^How to Build .*?: /, ''),
        description: howto.description || '',
        items: (howto.supply || []).map((item) => item.name),
        tools: (howto.tool || []).map((tool) => tool.name),
        steps: (howto.step || []).map((step) => ({
          name: step.name,
          text: step.text,
        })),
      })),
      faq: faq ? (faq.mainEntity || []).map((entry) => ({
        question: entry.name,
        answer: entry.acceptedAnswer ? entry.acceptedAnswer.text : '',
      })) : [],
      counters: {
        strong: (cards.strong || []).slice(0, 8),
        weak: (cards.weak || []).slice(0, 8),
      },
      blocks,
      media,
      lore,
      skins: (index.skins || []).filter((skin) => skin.heroSlug === slug),
    };
  });
}

async function buildsFor(slug) {
  return memo(`builds:${slug}`, 20 * MINUTE, async () => {
    const html = await page(`/builds/${slug}`, 20 * MINUTE);
    const payload = decodePayload(html);
    const cards = [];
    const seen = new Set();
    const pattern = /"cards":\[/g;
    let match;
    while ((match = pattern.exec(payload)) !== null) {
      try {
        const array = JSON.parse(sliceBalanced(payload, match.index + match[0].length - 1));
        for (const card of array) {
          if (!card || !card.buildId || seen.has(card.buildId)) continue;
          seen.add(card.buildId);
          cards.push(card);
        }
      } catch {
      }
    }
    return cards;
  });
}

async function items() {
  return memo('items', 60 * MINUTE, async () => {
    const html = await page('/items', 60 * MINUTE);
    const list = embedded(html, '"items":[');
    if (!Array.isArray(list)) throw new Error('Daftar item tidak lengkap.');
    return list;
  });
}

async function itemDetail(slug) {
  return memo(`item:${slug}`, 60 * MINUTE, async () => {
    const html = await page(`/items/${slug}`, 60 * MINUTE);
    const ld = jsonLd(html);
    const article = ld.find((item) => item['@type'] === 'Article') || null;
    const main = extractMain(html);
    const parsed = blocksFromHtml(main);
    const blocks = parsed.blocks.map((block) => ({
      ...block,
      text: String(block.text || '')
        .replace(/\bgold\s+g\b/gi, 'gold')
        .replace(/\s+([,.;:!?])/g, '$1')
        .trim(),
    }));
    const media = parsed.media;
    const icon = `https://mlbbhub.com/images/items/${slug}.webp`;
    return {
      article,
      blocks,
      media: [icon, ...media.filter((url) => url !== icon)].slice(0, 12),
      icon,
    };
  });
}

async function emblems() {
  return memo('emblems', 60 * MINUTE, async () => {
    const html = await page('/emblems', 60 * MINUTE);
    const list = embedded(html, '"emblems":[');
    if (!Array.isArray(list)) throw new Error('Daftar emblem tidak lengkap.');
    return list;
  });
}

async function emblemDetail(slug) {
  return memo(`emblem:${slug}`, 60 * MINUTE, async () => {
    const html = await page(`/emblems/${slug}`, 60 * MINUTE);
    const main = extractMain(html);
    const { blocks, media } = blocksFromHtml(main);
    return { blocks, media };
  });
}

async function spells() {
  return memo('spells', 60 * MINUTE, async () => {
    const html = await page('/spells', 60 * MINUTE);
    const list = embedded(html, '"spells":[');
    if (!Array.isArray(list)) throw new Error('Daftar spell tidak lengkap.');
    return list;
  });
}

async function guides() {
  return memo('guides', 60 * MINUTE, async () => {
    const html = await page('/guides', 60 * MINUTE);
    const list = embedded(html, '"guides":[');
    if (!Array.isArray(list)) throw new Error('Daftar panduan tidak lengkap.');
    return list;
  });
}

async function guideDetail(slug) {
  return memo(`guide:${slug}`, 60 * MINUTE, async () => {
    const html = await page(`/guides/${slug}`, 60 * MINUTE);
    const main = extractMain(html);
    const { blocks, media } = blocksFromHtml(main);
    return { blocks, media };
  });
}

async function patches() {
  return memo('patches', 60 * MINUTE, async () => {
    const content = await searchContent();
    return (content.patches || []).slice().sort((a, b) => {
      if (a.server !== b.server) return a.server === 'original' ? -1 : 1;
      return String(b.date).localeCompare(String(a.date));
    });
  });
}

async function patchDetail(server, version) {
  return memo(`patch:${server}:${version}`, 60 * MINUTE, async () => {
    const html = await page(`/patch-notes/${server}/${version}`, 60 * MINUTE);
    const main = extractMain(html);
    const { blocks, media } = blocksFromHtml(main);
    return { blocks, media };
  });
}

async function loreCollections() {
  return memo('lore-collections', 60 * MINUTE, async () => {
    const html = await page('/lore', 60 * MINUTE);
    const list = embedded(html, '"collections":[');
    return Array.isArray(list) ? list : [];
  });
}

async function loreHeroes() {
  return memo('lore-heroes', 60 * MINUTE, async () => {
    const html = await page('/lore/heroes', 60 * MINUTE);
    const seen = new Set();
    return linksFromHtml(extractMain(html))
      .filter((link) => link.href.startsWith('/lore/heroes/'))
      .filter((link) => {
        if (seen.has(link.href)) return false;
        seen.add(link.href);
        return true;
      })
      .map((link) => ({
        href: link.href,
        name: link.text.split('\n')[0].trim(),
        raw: link.text,
      }));
  });
}

async function loreRegions() {
  return memo('lore-regions', 60 * MINUTE, async () => {
    const html = await page('/lore/regions', 60 * MINUTE);
    const seen = new Set();
    return linksFromHtml(extractMain(html))
      .filter((link) => link.href.startsWith('/lore/regions/'))
      .filter((link) => {
        if (seen.has(link.href)) return false;
        seen.add(link.href);
        return true;
      })
      .map((link) => ({ href: link.href, name: link.text, slug: link.href.split('/').pop() }));
  });
}

async function loreDetail(path) {
  return memo(`lore:${path}`, 60 * MINUTE, async () => {
    const html = await page(path, 60 * MINUTE);
    const main = extractMain(html);
    const { blocks, media } = blocksFromHtml(main);
    return { blocks, media };
  });
}

async function leaderboard() {
  return memo('leaderboard', 60 * MINUTE, async () => {
    const html = await page('/leaderboard', 60 * MINUTE);
    const table = /<table\b[^>]*>([\s\S]*?)<\/table>/i.exec(html);
    if (!table) return { rows: [], updated: null };
    const rows = [];
    const rowPattern = /<tr\b[^>]*>([\s\S]*?)<\/tr>/gi;
    let rowMatch;
    while ((rowMatch = rowPattern.exec(table[1])) !== null) {
      const cells = [];
      const cellPattern = /<t[dh]\b[^>]*>([\s\S]*?)<\/t[dh]>/gi;
      let cellMatch;
      while ((cellMatch = cellPattern.exec(rowMatch[1])) !== null) {
        cells.push(cellMatch[1]);
      }
      if (cells.length < 4) continue;
      const rank = Number(textFromHtml(cells[0]).replace(/[^\d]/g, ''));
      if (!rank) continue;
      const country = /(?:aria-label|title)="([^"]+)"/i.exec(cells[1]);
      const nameMatch = /<span[^>]*class="[^"]*truncate[^"]*"[^>]*>([\s\S]*?)<\/span>/i.exec(cells[1]);
      const name = nameMatch ? textFromHtml(nameMatch[1]) : textFromHtml(cells[1]);
      const stars = textFromHtml(cells[2]).replace(/[^\d,]/g, '');
      const changeText = textFromHtml(cells[3]);
      let change = '–';
      if (/new/i.test(changeText)) change = 'Baru';
      else {
        const delta = /([▲▼])\s*(\d+)/.exec(changeText);
        if (delta) change = `${delta[1]} ${delta[2]}`;
      }
      rows.push({
        rank,
        country: country ? country[1] : '',
        name: name.trim(),
        stars: stars ? Number(stars.replace(/,/g, '')) : 0,
        change,
      });
    }
    const updated = /Updated\s+([A-Za-z]+\s+\d+,\s+\d{4})/i.exec(textFromHtml(table[1]));
    return { rows, updated: updated ? updated[1] : null };
  });
}

async function pageReader(path) {
  return memo(`page:${path}`, 30 * MINUTE, async () => {
    const html = await page(path, 30 * MINUTE);
    const main = extractMain(html);
    const { blocks, media } = blocksFromHtml(main);
    return { blocks, media };
  });
}

async function articles() {
  return memo('articles', 60 * MINUTE, async () => {
    const html = await page('/articles', 60 * MINUTE);
    const main = extractMain(html);
    const seen = new Set();
    const list = [];
    const pattern = /<a\b[^>]*href="(\/articles\/[^"]+)"[^>]*>([\s\S]*?)<\/a>/gi;
    let match;
    while ((match = pattern.exec(main)) !== null) {
      const href = match[1];
      if (seen.has(href)) continue;
      seen.add(href);
      const inner = match[2];
      const heading = /<h[23]\b[^>]*>([\s\S]*?)<\/h[23]>/i.exec(inner);
      const time = /<time\b([^>]*)>([\s\S]*?)<\/time>/i.exec(inner);
      const category = /<span[^>]*text-mlbb-gold[^>]*>([\s\S]*?)<\/span>/i.exec(inner);
      const title = heading ? textFromHtml(heading[1]) : textFromHtml(inner).split('\n')[0];
      const date = time ? textFromHtml(time[2]) : '';
      const label = category ? textFromHtml(category[1]) : '';
      if (!title) continue;
      list.push({
        href,
        title,
        slug: href.split('/').pop(),
        date,
        category: label,
      });
    }
    return list;
  });
}

async function mpl() {
  return pageReader('/mpl');
}

async function codes() {
  return pageReader('/redeem-codes');
}

function reset() {
  memoStore.clear();
}

module.exports = {
  ORIGIN,
  RANKS,
  TIER_ORDER,
  heroes,
  stats,
  matchups,
  patchLabel,
  searchGame,
  searchContent,
  catalog,
  heroDetail,
  buildsFor,
  items,
  itemDetail,
  emblems,
  emblemDetail,
  spells,
  guides,
  guideDetail,
  patches,
  patchDetail,
  loreCollections,
  loreHeroes,
  loreRegions,
  loreDetail,
  leaderboard,
  articles,
  pageReader,
  mpl,
  codes,
  isStale,
  reset,
};
