'use strict';

const { spawn } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const { Terminal } = require('./term');
const t = require('./theme');
const {
  width,
  pad,
  truncate,
  cutAnsi,
  wrap,
  stripAnsi,
  signed,
} = require('./text');
const data = require('./data');

const STAT_LABELS = {
  hp: 'HP',
  hpregen: 'HP Regen',
  mana: 'Mana',
  manaregen: 'Mana Regen',
  physicalattack: 'Physical Attack',
  magicpower: 'Magic Power',
  physdefense: 'Physical Defense',
  magicdefense: 'Magic Defense',
  movementspeed: 'Movement Speed',
  attackspeed: 'Attack Speed',
  critchance: 'Crit Chance',
  critdamage: 'Crit Damage',
  lifesteal: 'Lifesteal',
  spellvamp: 'Spell Vamp',
  cooldownreduction: 'Cooldown Reduction',
  physicalpenetration: 'Physical Penetration',
  magicpenetration: 'Magic Penetration',
  hpregenrate: 'HP Regen',
};
const SPINNER = ['⠋', '⠙', '⠹', '⠸', '⠼', '⠴', '⠦', '⠧', '⠇', '⠏'];
const DEFAULT_HINTS = [
  ['↑↓', 'pilih'],
  ['↵', 'buka'],
  ['esc', 'kembali'],
  ['/', 'cari'],
  ['?', 'bantuan'],
];
const URL_FILE = path.join(
  process.env.MLBBHUB_CACHE ||
    path.join(process.env.XDG_CACHE_HOME || path.join(os.homedir(), '.cache'), 'mlbbhub'),
  'url-terakhir.txt'
);

const MENU = [
  {
    label: 'Jelajah',
    items: [
      { menu: 'home', label: 'Beranda', view: 'home' },
      { menu: 'heroes', label: 'Hero', view: 'heroes' },
      { menu: 'tiers', label: 'Tier List', view: 'tiers' },
      { menu: 'counters', label: 'Counter', view: 'counters' },
      { menu: 'stats', label: 'Statistik', view: 'stats' },
      { menu: 'matchups', label: 'Matchup', view: 'reader', params: { path: '/matchups', title: 'Matchup' } },
      { menu: 'compare', label: 'Bandingkan', view: 'compare' },
    ],
  },
  {
    label: 'Data',
    items: [
      { menu: 'builds', label: 'Build', view: 'builds' },
      { menu: 'items', label: 'Item', view: 'items' },
      { menu: 'emblems', label: 'Emblem', view: 'emblems' },
      { menu: 'spells', label: 'Battle Spell', view: 'spells' },
      { menu: 'media', label: 'Media', view: 'media' },
    ],
  },
  {
    label: 'Bacaan',
    items: [
      { menu: 'patches', label: 'Patch Notes', view: 'patches' },
      { menu: 'guides', label: 'Panduan', view: 'guides' },
      { menu: 'articles', label: 'Artikel', view: 'articles' },
      { menu: 'lore', label: 'Lore', view: 'lore' },
    ],
  },
  {
    label: 'Kompetisi',
    items: [
      { menu: 'mpl', label: 'MPL Esports', view: 'reader', params: { path: '/mpl', title: 'MPL Esports' } },
      { menu: 'leaderboard', label: 'Leaderboard', view: 'leaderboard' },
    ],
  },
  {
    label: 'Lainnya',
    items: [
      { menu: 'search', label: 'Pencarian', view: 'search' },
      { menu: 'tools', label: 'Alat', view: 'tools' },
      { menu: 'roles', label: 'Role', view: 'reader', params: { path: '/roles', title: 'Role' } },
      { menu: 'map', label: 'Peta', view: 'reader', params: { path: '/map', title: 'Peta' } },
      { menu: 'ranks', label: 'Rank', view: 'reader', params: { path: '/ranks', title: 'Rank' } },
      { menu: 'quiz', label: 'Kuis', view: 'reader', params: { path: '/quiz', title: 'Kuis' } },
      { menu: 'codes', label: 'Redeem Code', view: 'reader', params: { path: '/redeem-codes', title: 'Redeem Code' } },
      { menu: 'settings', label: 'Pengaturan', view: 'settings' },
    ],
  },
  {
    label: 'Info',
    items: [
      { menu: 'about', label: 'Tentang', view: 'reader', params: { path: '/about', title: 'Tentang' } },
      { menu: 'contact', label: 'Kontak', view: 'reader', params: { path: '/contact', title: 'Kontak' } },
      { menu: 'privacy', label: 'Privasi', view: 'reader', params: { path: '/privacy', title: 'Privasi' } },
      { menu: 'terms', label: 'Ketentuan', view: 'reader', params: { path: '/terms', title: 'Ketentuan' } },
      { menu: 'changelog', label: 'Changelog', view: 'reader', params: { path: '/changelog', title: 'Changelog' } },
      { menu: 'network', label: 'Jaringan', view: 'reader', params: { path: '/network', title: 'Jaringan' } },
    ],
  },
];

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function pct(value, digits = 2) {
  const numberValue = Number(value);
  if (!Number.isFinite(numberValue)) return '–';
  return `${numberValue.toFixed(digits)}%`;
}

function tierColor(tier) {
  if (tier === 'S') return t.goldBright;
  if (tier === 'A') return t.green;
  if (tier === 'B') return t.blue;
  if (tier === 'C') return t.muted;
  return t.red;
}

function rateColor(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return t.muted;
  if (n >= 52) return t.green;
  if (n < 48) return t.red;
  return t.text;
}

function bar(value, max, cells = 12) {
  const ratio = Math.max(0, Math.min(1, Number(value) / (Number(max) || 1)));
  const filled = Math.max(0, Math.min(cells, Math.round(ratio * cells)));
  return '█'.repeat(filled) + '░'.repeat(cells - filled);
}

function panel(title, body, size) {
  const inner = Math.max(8, size - 4);
  const heading = ` ${title} `;
  const lines = [];
  lines.push(
    t.gold('╭──') +
      t.goldBright(heading) +
      t.gold('─'.repeat(Math.max(0, size - 4 - width(heading))) + '╮')
  );
  for (const line of body) {
    lines.push(t.gold('│ ') + pad(cutAnsi(line, inner), inner) + t.gold(' │'));
  }
  lines.push(t.gold('╰' + '─'.repeat(Math.max(0, size - 2)) + '╯'));
  return lines;
}

function box(title, body, size) {
  const inner = Math.max(8, size - 4);
  const heading = ` ${title} `;
  const lines = [];
  lines.push(
    t.gold('╭──') +
      t.goldBright(heading) +
      t.gold('─'.repeat(Math.max(0, size - 4 - width(heading))) + '╮')
  );
  for (const line of body) {
    lines.push(t.gold('│ ') + pad(cutAnsi(line, inner), inner) + t.gold(' │'));
  }
  lines.push(t.gold('╰' + '─'.repeat(Math.max(0, size - 2)) + '╯'));
  return lines;
}

function renderBlocks(blocks, size) {
  const lines = [];
  for (const block of blocks) {
    if (!block) continue;
    if (block.type === 'row') {
      const cells = (block.cells || []).map((cell) => String(cell).replace(/\s+/g, ' ').trim());
      if (!cells.some(Boolean)) continue;
      const text = cells.join('   ');
      lines.push(t.muted(cutAnsi(text, size)));
      continue;
    }
    const text = String(block.text || '').trim();
    if (!text) continue;
    if (/^(home|beranda)$/i.test(text)) continue;
    if (block.type === 'h1') {
      lines.push('');
      for (const line of wrap(text, size)) lines.push(t.heading(line));
      lines.push(t.divider('─'.repeat(Math.min(size, 48))));
      continue;
    }
    if (block.type === 'h2') {
      lines.push('');
      for (const line of wrap(text, size)) lines.push(t.goldBright(line.toUpperCase()));
      continue;
    }
    if (block.type === 'h3' || block.type === 'h4' || block.type === 'h5' || block.type === 'h6') {
      lines.push('');
      for (const line of wrap(text, size)) lines.push(t.gold(line));
      continue;
    }
    if (block.type === 'li') {
      const wrapped = wrap(text, Math.max(8, size - 2));
      if (!wrapped.length) continue;
      lines.push(t.gold('  • ') + t.text(wrapped[0]));
      for (let index = 1; index < wrapped.length; index += 1) {
        lines.push('    ' + t.text(wrapped[index]));
      }
      continue;
    }
    if (block.type === 'blockquote') {
      const wrapped = wrap(text, Math.max(8, size - 2));
      for (const line of wrapped) lines.push(t.gold('  │ ') + t.muted(line));
      continue;
    }
    if (block.type === 'pre') {
      for (const line of text.split('\n')) lines.push(t.muted(cutAnsi(line, size)));
      continue;
    }
    const wrapped = wrap(text, size);
    for (const line of wrapped) lines.push(t.text(line));
  }
  return lines;
}

function scrollDoc(view, key, total, pageSize) {
  if (key.name === 'up') {
    view.scroll = clamp(view.scroll - 1, 0, Math.max(0, total - 1));
    return true;
  }
  if (key.name === 'down') {
    view.scroll = clamp(view.scroll + 1, 0, Math.max(0, total - 1));
    return true;
  }
  if (key.name === 'pageup') {
    view.scroll = clamp(view.scroll - pageSize, 0, Math.max(0, total - 1));
    return true;
  }
  if (key.name === 'pagedown') {
    view.scroll = clamp(view.scroll + pageSize, 0, Math.max(0, total - 1));
    return true;
  }
  if (key.name === 'home') {
    view.scroll = 0;
    return true;
  }
  if (key.name === 'end') {
    view.scroll = Math.max(0, total - 1);
    return true;
  }
  return false;
}

function mediaLines(media, size, limit = 6) {
  const lines = [];
  if (!media || !media.length) return lines;
  lines.push('');
  lines.push('  ' + t.heading('MEDIA LANGSUNG') + t.muted('  ·  ' + media.length + ' URL'));
  const shown = media.slice(0, limit);
  for (const url of shown) {
    const pieces = wrap(url, Math.max(12, size - 8));
    pieces.forEach((piece, index) => {
      lines.push((index === 0 ? '    ' : '      ') + t.blue(piece));
    });
  }
  if (media.length > shown.length) {
    lines.push('    ' + t.muted('+' + (media.length - shown.length) + ' URL lagi  ·  m buka semua'));
  }
  return lines;
}

class View {
  constructor(app, params = {}) {
    this.app = app;
    this.params = params;
    this.title = '';
    this.menuId = null;
    this.loading = true;
    this.error = null;
    this.scroll = 0;
    this.sel = 0;
    this.query = '';
    this.media = [];
  }

  async load() {}

  render() {
    return [];
  }

  hints() {
    return DEFAULT_HINTS;
  }

  async key() {
    return false;
  }

  afterLoad() {}

  openPage(path) {
    this.app.openExternal(`${data.ORIGIN}${path}`);
  }
}

class HomeView extends View {
  constructor(app, params) {
    super(app, params);
    this.title = 'Beranda';
  }

  async load() {
    const [list, patch, patches] = await Promise.all([
      data.catalog(this.app.rank),
      data.patchLabel(),
      data.patches(),
    ]);
    this.list = list;
    this.patch = patch;
    this.patches = patches;
    this.app.patch = patch;
    this.app.remember(list);
  }

  render(size) {
    const list = this.list || [];
    const lines = [];
    lines.push(t.goldBright('  LAND OF DAWN, SATU LAYAR'));
    for (const line of wrap(
      'Data live MLBBHub: hero, build, counter, item, patch, lore, dan media langsung.',
      Math.max(12, size - 2)
    )) {
      lines.push('  ' + t.muted(line));
    }
    lines.push('');
    const top = list.slice().sort((a, b) => Number(b.winRate) - Number(a.winRate))[0];
    const banned = list.slice().sort((a, b) => Number(b.banRate) - Number(a.banRate))[0];
    const picked = list.slice().sort((a, b) => Number(b.pickRate) - Number(a.pickRate))[0];
    const rankLabel = (data.RANKS.find((rank) => rank.id === this.app.rank) || data.RANKS[0]).label;
    const meta = [
      t.text(`Patch ${this.patch ? this.patch.version : '–'}  ·  ${rankLabel}  ·  ${list.length} hero`),
      t.muted(`Win tertinggi ${top ? top.name : '–'} ${pct(top ? top.winRate : 0)}`),
      t.muted(`Ban tertinggi ${banned ? banned.name : '–'} ${pct(banned ? banned.banRate : 0)}`),
      t.muted(`Pick tertinggi ${picked ? picked.name : '–'} ${pct(picked ? picked.pickRate : 0)}`),
    ];
    lines.push(...panel('META SEKARANG', meta, size));
    lines.push('');

    const leaders = list
      .slice()
      .sort((a, b) => Number(b.winRate) - Number(a.winRate))
      .slice(0, 5);
    const board = leaders.map((hero, index) => {
      const name = pad(truncate(hero.name, 18), 18);
      const rate = pad(pct(hero.winRate), 7, 'right');
      return (
        t.faint(String(index + 1).padStart(2) + '  ') +
        t.text(name) +
        '  ' +
        rateColor(hero.winRate)(rate) +
        '  ' +
        t.gold(bar(hero.winRate - 45, 15, 10))
      );
    });
    lines.push(...panel('PAPAN ATAS', board, size));
    lines.push('');

    const latest = (this.patches || [])[0];
    if (latest) {
      lines.push(
        '  ' +
          t.gold('PATCH TERBARU  ') +
          t.text(`${latest.server === 'advanced' ? 'Advanced' : 'Original'} ${latest.version}`) +
          t.muted(`  ·  ${latest.date}`)
      );
      lines.push('');
    }

    const shortcuts = [
      `${t.gold('1')} Hero     ${t.gold('2')} Tier List     ${t.gold('3')} Statistik`,
      `${t.gold('4')} Counter  ${t.gold('5')} Item          ${t.gold('6')} Patch Notes`,
      `${t.gold('/')} cari     ${t.gold('?')} bantuan       ${t.gold('tab')} pindah fokus`,
    ];
    for (const line of shortcuts) lines.push('  ' + line);
    return lines;
  }

  hints() {
    return [
      ['1-6', 'pintasan'],
      ['tab', 'menu'],
      ['?', 'bantuan'],
      ['^C', 'keluar'],
    ];
  }

  async key(key) {
    if (key.name === 'char') {
      if (key.char === '/') {
        this.app.open('search', {}, { menuId: 'search' });
        return true;
      }
      const map = { '1': 'heroes', '2': 'tiers', '3': 'stats', '4': 'counters', '5': 'items', '6': 'patches' };
      const target = map[key.char];
      if (target) {
        this.app.open(target, {}, { push: false, menuId: target });
        return true;
      }
    }
    return false;
  }
}

function heroColumns(size) {
  const showRoles = size >= 56;
  const showLane = size >= 96;
  const showPick = size >= 48;
  const showBan = size >= 58;
  const roleWidth = showRoles ? (size >= 78 ? 16 : 11) : 0;
  const laneWidth = showLane ? 12 : 0;
  const fixed =
    2 +
    1 +
    2 +
    1 +
    (showRoles ? 1 + roleWidth : 0) +
    (showLane ? 1 + laneWidth : 0) +
    8 +
    (showPick ? 7 : 0) +
    (showBan ? 7 : 0);
  return {
    showRoles,
    showLane,
    showPick,
    showBan,
    roleWidth,
    laneWidth,
    nameWidth: clamp(size - fixed, 12, size >= 120 ? 34 : 26),
  };
}

function heroHeader(size) {
  const c = heroColumns(size);
  let head = pad('No', 2) + ' ' + pad('T', 2) + ' ' + pad('Nama', c.nameWidth);
  if (c.showRoles) head += ' ' + pad('Peran', c.roleWidth);
  if (c.showLane) head += ' ' + pad('Lane', c.laneWidth);
  head += ' ' + pad('WR', 7, 'right');
  if (c.showPick) head += ' ' + pad('PR', 6, 'right');
  if (c.showBan) head += ' ' + pad('BR', 6, 'right');
  return t.muted(cutAnsi(head, size));
}

function heroLine(hero, size, index, selected) {
  const c = heroColumns(size);
  const tier = hero.tier || '?';
  const roles = (hero.roles || hero.role || []).join(', ');
  const lanes = (hero.lanes || hero.lane || []).join(', ');
  const name = truncate(hero.name, c.nameWidth);
  const plain =
    String(index + 1).padStart(2) +
    ' ' +
    tier.padEnd(2) +
    ' ' +
    name.padEnd(c.nameWidth) +
    (c.showRoles ? ' ' + truncate(roles, c.roleWidth).padEnd(c.roleWidth) : '') +
    (c.showLane ? ' ' + truncate(lanes, c.laneWidth).padEnd(c.laneWidth) : '') +
    ' ' +
    pct(hero.winRate).padStart(7) +
    (c.showPick ? ' ' + pct(hero.pickRate).padStart(6) : '') +
    (c.showBan ? ' ' + pct(hero.banRate).padStart(6) : '');
  if (selected) return t.paint(pad(truncate(plain, size), size), { bg: 'panelAlt', fg: 'goldBright', bold: true });
  const parts = [
    t.faint(String(index + 1).padStart(2)),
    ' ',
    tierColor(tier)(tier.padEnd(2)),
    ' ',
    t.text(pad(name, c.nameWidth)),
  ];
  if (c.showRoles) parts.push(' ', t.muted(pad(truncate(roles, c.roleWidth), c.roleWidth)));
  if (c.showLane) parts.push(' ', t.muted(pad(truncate(lanes, c.laneWidth), c.laneWidth)));
  parts.push(' ', rateColor(hero.winRate)(pct(hero.winRate).padStart(7)));
  if (c.showPick) parts.push(' ', t.muted(pct(hero.pickRate).padStart(6)));
  if (c.showBan) parts.push(' ', t.muted(pct(hero.banRate).padStart(6)));
  return pad(parts.join(''), size);
}

class HeroesView extends View {
  constructor(app, params) {
    super(app, params);
    this.title = 'Hero';
    this.sort = 'wr';
    this.role = 'Semua';
  }

  async load() {
    this.list = await data.catalog(this.app.rank);
    this.app.remember(this.list);
    this.roles = ['Semua', ...new Set(this.list.flatMap((hero) => hero.roles || hero.role || []))].sort();
    if (!this.roles.includes(this.role)) this.role = 'Semua';
  }

  filtered() {
    const query = this.query.trim().toLowerCase();
    let list = this.list || [];
    if (query) {
      list = list.filter((hero) =>
        [hero.name, hero.title, ...(hero.roles || []), ...(hero.lanes || [])]
          .join(' ')
          .toLowerCase()
          .includes(query)
      );
    }
    if (this.role !== 'Semua') {
      list = list.filter((hero) => (hero.roles || hero.role || []).includes(this.role));
    }
    const comparators = {
      wr: (a, b) => Number(b.winRate) - Number(a.winRate),
      pr: (a, b) => Number(b.pickRate) - Number(a.pickRate),
      br: (a, b) => Number(b.banRate) - Number(a.banRate),
      name: (a, b) => String(a.name).localeCompare(String(b.name)),
      tier: (a, b) => data.TIER_ORDER.indexOf(a.tier) - data.TIER_ORDER.indexOf(b.tier) || Number(b.winRate) - Number(a.winRate),
    };
    return list.slice().sort(comparators[this.sort]);
  }

  render(size, height) {
    const list = this.filtered();
    this.sel = clamp(this.sel, 0, Math.max(0, list.length - 1));
    const sortLabel = { wr: 'Win Rate', pr: 'Pick Rate', br: 'Ban Rate', name: 'Nama', tier: 'Tier' }[this.sort];
    const rankLabel = (data.RANKS.find((rank) => rank.id === this.app.rank) || data.RANKS[0]).label;
    const lines = [];
    lines.push(
      '  ' +
        t.heading(`${list.length} HERO`) +
        t.muted(`  ·  ${rankLabel}  ·  urut ${sortLabel}  ·  peran ${this.role}`)
    );
    if (this.query) lines.push('  ' + t.gold('/ ') + t.text(this.query));
    lines.push('  ' + heroHeader(size - 4));
    lines.push('  ' + t.divider('─'.repeat(Math.max(10, size - 4))));
    const visible = Math.max(1, height - 3);
    const start = clamp(this.sel - Math.floor(visible / 2), 0, Math.max(0, list.length - visible));
    for (let index = start; index < Math.min(list.length, start + visible); index += 1) {
      lines.push('  ' + heroLine(list[index], size - 4, index, index === this.sel));
    }
    if (!list.length) lines.push('  ' + t.muted('Tidak ada hero yang cocok.'));
    lines.push('');
    lines.push('  ' + t.muted(`${this.sel + 1} / ${list.length}  ·  tekan ↵ untuk membuka`));
    return lines;
  }

  hints() {
    return [
      ['↑↓', 'pilih'],
      ['↵', 'detail'],
      ['/', 'cari'],
      ['t', 'urut'],
      ['f', 'peran'],
      ['r', 'rank'],
      ['esc', 'menu'],
    ];
  }

  async key(key) {
    const list = this.filtered();
    if (key.name === 'up') {
      this.sel = clamp(this.sel - 1, 0, Math.max(0, list.length - 1));
      return true;
    }
    if (key.name === 'down') {
      this.sel = clamp(this.sel + 1, 0, Math.max(0, list.length - 1));
      return true;
    }
    if (key.name === 'pageup') {
      this.sel = clamp(this.sel - 10, 0, Math.max(0, list.length - 1));
      return true;
    }
    if (key.name === 'pagedown') {
      this.sel = clamp(this.sel + 10, 0, Math.max(0, list.length - 1));
      return true;
    }
    if (key.name === 'enter') {
      const hero = list[this.sel];
      if (hero) this.app.open('hero', { slug: hero.slug });
      return true;
    }
    if (key.name === 'char' && key.char.toLowerCase() === 't') {
      const order = ['wr', 'pr', 'br', 'tier', 'name'];
      this.sort = order[(order.indexOf(this.sort) + 1) % order.length];
      this.sel = 0;
      return true;
    }
    if (key.name === 'char' && key.char.toLowerCase() === 'f') {
      const index = this.roles.indexOf(this.role);
      this.role = this.roles[(index + 1) % this.roles.length];
      this.sel = 0;
      return true;
    }
    if (key.name === 'char' && key.char.toLowerCase() === 'r') {
      this.app.cycleRank();
      return true;
    }
    if (key.name === 'char' && key.char === '/') {
      this.app.ask('Cari hero', this.query, (value) => {
        this.query = value;
        this.sel = 0;
      });
      return true;
    }
    return false;
  }
}

class HeroView extends View {
  constructor(app, params) {
    super(app, params);
    this.title = params.slug ? params.slug.replace(/-/g, ' ') : 'Hero';
  }

  async load() {
    const [detail, cards, list] = await Promise.all([
      data.heroDetail(this.params.slug),
      data.buildsFor(this.params.slug).catch(() => []),
      data.catalog(this.app.rank),
    ]);
    this.detail = detail;
    this.cards = cards;
    this.list = list;
    this.live = (list || []).find((entry) => entry.slug === this.params.slug) || null;
    this.app.remember(list);
    this.media = detail.media || [];
    this.title = detail.hero.name;
  }

  render(size, height) {
    const detail = this.detail;
    const hero = { ...detail.hero, ...(this.live || {}) };
    const names = new Map((this.list || []).map((entry) => [entry.slug, entry]));
    const lines = [];
    lines.push('');
    lines.push(
      '  ' +
        t.goldBright(hero.name) +
        '  ' +
        tierColor(hero.tier)(`[${hero.tier || '?'}]`) +
        t.muted(`  ${hero.title || ''}`)
    );
    lines.push(
      '  ' +
        t.muted(
          `${(hero.roles || []).join(' · ')}  ·  ${(hero.lanes || []).join(' · ')}  ·  rilis ${hero.releaseYear || '–'}  ·  kesulitan ${hero.difficulty || '–'}/10`
        )
    );
    lines.push('');
    const stats = [
      `${t.muted('Win')} ${rateColor(hero.winRate)(pct(hero.winRate))}`,
      `${t.muted('Pick')} ${t.text(pct(hero.pickRate))}`,
      `${t.muted('Ban')} ${t.text(pct(hero.banRate))}`,
      `${t.muted('Tren')} ${Number(hero.winRateDelta) >= 0 ? t.green(signed(hero.winRateDelta)) : t.red(signed(hero.winRateDelta))}`,
    ];
    lines.push('  ' + stats.join('   '));
    lines.push('  ' + t.divider('─'.repeat(Math.max(10, size - 4))));

    const builds = (this.cards || []).length ? this.cards : null;
    if (builds) {
      lines.push('');
      lines.push('  ' + t.heading('BUILD'));
      for (const build of builds) {
        lines.push('');
        lines.push(
          '  ' +
            t.gold('▸ ') +
            t.goldBright(build.title) +
            t.muted(`   ${build.sourceType === 'curated' ? 'Kurasi' : build.sourceType || 'Build'} · ${build.roleContext || '–'} · ${Number(build.totalCost || 0).toLocaleString('id-ID')} gold`)
        );
        const items = (build.items || []).map((item, index) => `${index + 1}. ${item.name}`);
        const itemLines = wrap(items.join('  ›  '), Math.max(10, size - 8));
        lines.push('    ' + t.muted('Item   ') + t.text(itemLines[0]));
        for (let index = 1; index < itemLines.length; index += 1) lines.push('           ' + t.text(itemLines[index]));
        if (build.emblem) {
          lines.push(
            '    ' +
              t.muted('Emblem ') +
              t.text(build.emblem.name) +
              t.muted(' · ') +
              t.text((build.emblem.talents || []).map((talent) => talent.name).join(', '))
          );
        }
        if (build.spell) lines.push('    ' + t.muted('Spell  ') + t.text(build.spell.name));
      }
    } else if (detail.builds.length) {
      lines.push('');
      lines.push('  ' + t.heading('BUILD'));
      for (const build of detail.builds) {
        lines.push('');
        lines.push('  ' + t.gold('▸ ') + t.goldBright(build.name));
        if (build.description) {
          for (const line of wrap(build.description, size - 4)) lines.push('    ' + t.muted(line));
        }
        lines.push('    ' + t.muted('Item   ') + t.text(build.items.join('  ›  ')));
        lines.push('    ' + t.muted('Emblem ') + t.text(build.tools.join('  ·  ')));
      }
    }

    lines.push('');
    lines.push('  ' + t.heading('COUNTER'));
    const strong = detail.counters.strong || [];
    const weak = detail.counters.weak || [];
    lines.push('  ' + t.green('Kuat melawan') + t.muted('  (kamu menang)'));
    if (strong.length) {
      for (const entry of strong) {
        const target = names.get(entry.slug);
        lines.push(
          '    ' +
            t.text(pad(target ? target.name : entry.slug, 20)) +
            ' ' +
            t.green(`+${Number(entry.advantagePp).toFixed(2)} pp`) +
            (target ? t.muted(`   ${pct(target.winRate)} WR`) : '')
        );
      }
    } else {
      lines.push('    ' + t.muted('Belum ada data.'));
    }
    lines.push('  ' + t.red('Lemah melawan') + t.muted('  (mereka menang)'));
    if (weak.length) {
      for (const entry of weak) {
        const target = names.get(entry.slug);
        lines.push(
          '    ' +
            t.text(pad(target ? target.name : entry.slug, 20)) +
            ' ' +
            t.red(`+${Number(entry.advantagePp).toFixed(2)} pp`) +
            (target ? t.muted(`   ${pct(target.winRate)} WR`) : '')
        );
      }
    } else {
      lines.push('    ' + t.muted('Belum ada data.'));
    }

    if (detail.faq.length) {
      lines.push('');
      lines.push('  ' + t.heading('TANYA JAWAB'));
      for (const faq of detail.faq.slice(0, 5)) {
        lines.push('');
        lines.push('  ' + t.gold('Q  ') + t.text(faq.question));
        for (const line of wrap(faq.answer, Math.max(12, size - 8))) lines.push('     ' + t.muted(line));
      }
    }

    if (detail.skins.length) {
      lines.push('');
      lines.push('  ' + t.heading('SKIN') + t.muted(`  ${detail.skins.length} terdaftar`));
      const names = detail.skins.slice(0, 12).map((skin) => `${skin.name} (${skin.tier})`);
      for (const line of wrap(names.join('  ·  '), Math.max(12, size - 8))) lines.push('    ' + t.text(line));
    }

    if (this.media.length) {
      lines.push('');
      lines.push('  ' + t.heading('MEDIA LANGSUNG'));
      for (const url of this.media) {
        lines.push('    ' + t.muted('• ') + t.blue(cutAnsi(url, Math.max(12, size - 8))));
      }
      lines.push('  ' + t.muted('tekan y untuk menyalin URL pertama, m untuk memilih'));
    }

    this.total = lines.length;
    this.scroll = clamp(this.scroll, 0, Math.max(0, this.total - height));
    return lines;
  }

  hints() {
    return [
      ['↑↓', 'gulir'],
      ['m', 'media'],
      ['y', 'salin URL'],
      ['o', 'buka web'],
      ['l', 'lore'],
      ['esc', 'kembali'],
    ];
  }

  async key(key) {
    if (scrollDoc(this, key, this.total || 0, 12)) return true;
    if (key.name === 'char') {
      const char = key.char.toLowerCase();
      if (char === 'm' && this.media.length) {
        this.app.openMediaOverlay(this.media);
        return true;
      }
      if (char === 'y' && this.media.length) {
        this.app.copy(this.media[0]);
        return true;
      }
      if (char === 'o') {
        this.app.openExternal(`${data.ORIGIN}/heroes/${this.params.slug}`);
        return true;
      }
      if (char === 'l' && this.detail.lore) {
        this.app.open('loreDetail', { path: `/lore/heroes/${encodeURIComponent(this.detail.lore.urlName)}`, title: this.detail.lore.name });
        return true;
      }
    }
    return false;
  }
}

class TierView extends View {
  constructor(app, params) {
    super(app, params);
    this.title = 'Tier List';
  }

  async load() {
    this.list = await data.catalog(this.app.rank);
    this.app.remember(this.list);
  }

  render(size, height) {
    const lines = [];
    const rankLabel = (data.RANKS.find((rank) => rank.id === this.app.rank) || data.RANKS[0]).label;
    lines.push('  ' + t.heading('TIER LIST') + t.muted(`  ·  ${rankLabel}`));
    lines.push('');
    for (const tier of data.TIER_ORDER) {
      const heroes = (this.list || []).filter((hero) => hero.tier === tier);
      if (!heroes.length) continue;
      heroes.sort((a, b) => Number(b.winRate) - Number(a.winRate));
      lines.push('  ' + tierColor(tier)(`${tier}  ${heroes.length} hero`));
      for (const hero of heroes) {
        lines.push(
          '    ' +
            t.text(pad(truncate(hero.name, 20), 20)) +
            ' ' +
            rateColor(hero.winRate)(pct(hero.winRate).padStart(7)) +
            t.muted(`  ${(hero.roles || []).join(', ')}`)
        );
      }
      lines.push('');
    }
    this.total = lines.length;
    this.scroll = clamp(this.scroll, 0, Math.max(0, this.total - height));
    return lines;
  }

  hints() {
    return [
      ['↑↓', 'gulir'],
      ['r', 'rank'],
      ['esc', 'menu'],
    ];
  }

  async key(key) {
    if (scrollDoc(this, key, this.total || 0, 15)) return true;
    if (key.name === 'char' && key.char.toLowerCase() === 'r') {
      this.app.cycleRank();
      return true;
    }
    return false;
  }
}

class StatsView extends View {
  constructor(app, params) {
    super(app, params);
    this.title = 'Statistik';
    this.sort = 'wr';
  }

  async load() {
    this.list = await data.catalog(this.app.rank);
    this.app.remember(this.list);
  }

  sorted() {
    const comparators = {
      wr: (a, b) => Number(b.winRate) - Number(a.winRate),
      pr: (a, b) => Number(b.pickRate) - Number(a.pickRate),
      br: (a, b) => Number(b.banRate) - Number(a.banRate),
      delta: (a, b) => Number(b.winRateDelta) - Number(a.winRateDelta),
    };
    return (this.list || []).slice().sort(comparators[this.sort]);
  }

  render(size, height) {
    const list = this.sorted();
    this.sel = clamp(this.sel, 0, Math.max(0, list.length - 1));
    const rankLabel = (data.RANKS.find((rank) => rank.id === this.app.rank) || data.RANKS[0]).label;
    const sortLabel = { wr: 'Win Rate', pr: 'Pick Rate', br: 'Ban Rate', delta: 'Tren' }[this.sort];
    const lines = [];
    lines.push('  ' + t.heading('STATISTIK HERO') + t.muted(`  ·  ${rankLabel}  ·  urut ${sortLabel}`));
    lines.push('  ' + t.muted('No  Hero                 Tier     WR      Tren     PR      BR'));
    lines.push('  ' + t.divider('─'.repeat(Math.max(10, size - 4))));
    const visible = Math.max(1, height - 3);
    const start = clamp(this.sel - Math.floor(visible / 2), 0, Math.max(0, list.length - visible));
    for (let index = start; index < Math.min(list.length, start + visible); index += 1) {
      const hero = list[index];
      const selected = index === this.sel;
      const plain =
        String(index + 1).padStart(3) +
        '  ' +
        truncate(hero.name, 20).padEnd(20) +
        '  ' +
        (hero.tier || '?').padEnd(4) +
        '  ' +
        pct(hero.winRate).padStart(7) +
        '  ' +
        signed(hero.winRateDelta).padStart(7) +
        '  ' +
        pct(hero.pickRate).padStart(6) +
        '  ' +
        pct(hero.banRate).padStart(6);
      if (selected) lines.push('  ' + t.paint(pad(plain, size - 4), { bg: 'panelAlt', fg: 'goldBright', bold: true }));
      else {
        lines.push(
          '  ' +
            t.faint(String(index + 1).padStart(3)) +
            '  ' +
            t.text(pad(truncate(hero.name, 20), 20)) +
            '  ' +
            tierColor(hero.tier)((hero.tier || '?').padEnd(4)) +
            '  ' +
            rateColor(hero.winRate)(pct(hero.winRate).padStart(7)) +
            '  ' +
            (Number(hero.winRateDelta) >= 0 ? t.green(signed(hero.winRateDelta).padStart(7)) : t.red(signed(hero.winRateDelta).padStart(7))) +
            '  ' +
            t.muted(pct(hero.pickRate).padStart(6)) +
            '  ' +
            t.muted(pct(hero.banRate).padStart(6))
        );
      }
    }
    lines.push('');
    lines.push('  ' + t.muted(`${this.sel + 1} / ${list.length}`));
    return lines;
  }

  hints() {
    return [
      ['↑↓', 'pilih'],
      ['↵', 'detail'],
      ['s', 'urut'],
      ['r', 'rank'],
      ['esc', 'menu'],
    ];
  }

  async key(key) {
    const list = this.sorted();
    if (key.name === 'up') {
      this.sel = clamp(this.sel - 1, 0, Math.max(0, list.length - 1));
      return true;
    }
    if (key.name === 'down') {
      this.sel = clamp(this.sel + 1, 0, Math.max(0, list.length - 1));
      return true;
    }
    if (key.name === 'enter') {
      const hero = list[this.sel];
      if (hero) this.app.open('hero', { slug: hero.slug });
      return true;
    }
    if (key.name === 'char' && key.char.toLowerCase() === 's') {
      const order = ['wr', 'pr', 'br', 'delta'];
      this.sort = order[(order.indexOf(this.sort) + 1) % order.length];
      this.sel = 0;
      return true;
    }
    if (key.name === 'char' && key.char.toLowerCase() === 'r') {
      this.app.cycleRank();
      return true;
    }
    return false;
  }
}

class HeroPickerView extends View {
  constructor(app, params, title, mode) {
    super(app, params);
    this.title = title;
    this.mode = mode;
  }

  async load() {
    this.list = await data.catalog(this.app.rank);
    this.app.remember(this.list);
  }

  filtered() {
    const query = this.query.trim().toLowerCase();
    if (!query) return this.list || [];
    return (this.list || []).filter((hero) =>
      [hero.name, hero.title, ...(hero.roles || []), ...(hero.lanes || [])]
        .join(' ')
        .toLowerCase()
        .includes(query)
    );
  }

  render(size, height) {
    const list = this.filtered();
    this.sel = clamp(this.sel, 0, Math.max(0, list.length - 1));
    const lines = [];
    lines.push('  ' + t.heading(list.length + ' HERO') + t.muted(this.query ? '  ·  filter: ' + this.query : ''));
    lines.push('  ' + heroHeader(size - 4));
    lines.push('  ' + t.divider('─'.repeat(Math.max(10, size - 4))));
    const visible = Math.max(1, height - 3);
    const start = clamp(this.sel - Math.floor(visible / 2), 0, Math.max(0, list.length - visible));
    for (let index = start; index < Math.min(list.length, start + visible); index += 1) {
      lines.push('  ' + heroLine(list[index], size - 4, index, index === this.sel));
    }
    lines.push('');
    lines.push('  ' + t.muted(this.mode === 'builds' ? '↵ lihat build hero' : '↵ lihat counter hero'));
    return lines;
  }

  hints() {
    return [
      ['↑↓', 'pilih'],
      ['↵', 'buka'],
      ['/', 'cari'],
      ['r', 'rank'],
      ['esc', 'menu'],
    ];
  }

  async key(key) {
    const list = this.filtered();
    if (key.name === 'up') {
      this.sel = clamp(this.sel - 1, 0, Math.max(0, list.length - 1));
      return true;
    }
    if (key.name === 'down') {
      this.sel = clamp(this.sel + 1, 0, Math.max(0, list.length - 1));
      return true;
    }
    if (key.name === 'enter') {
      const hero = list[this.sel];
      if (hero) {
        if (this.mode === 'builds') this.app.open('buildDetail', { slug: hero.slug, name: hero.name });
        else this.app.open('counterDetail', { slug: hero.slug, name: hero.name });
      }
      return true;
    }
    if (key.name === 'char' && key.char === '/') {
      this.app.ask('Cari hero', this.query, (value) => {
        this.query = value;
        this.sel = 0;
      });
      return true;
    }
    if (key.name === 'char' && key.char.toLowerCase() === 'r') {
      this.app.cycleRank();
      return true;
    }
    return false;
  }
}

class CountersView extends HeroPickerView {
  constructor(app, params) {
    super(app, params, 'Counter', 'counters');
  }
}

class CounterDetailView extends View {
  constructor(app, params) {
    super(app, params);
    this.title = params.name || 'Counter';
  }

  async load() {
    const [mu, list] = await Promise.all([data.matchups(), data.catalog(this.app.rank)]);
    const entry = mu[this.params.slug] || { strong: [], weak: [] };
    this.strong = entry.strong || [];
    this.weak = entry.weak || [];
    this.names = new Map((list || []).map((hero) => [hero.slug, hero]));
    this.entries = [
      ...this.strong.map((item) => ({ ...item, side: 'strong' })),
      ...this.weak.map((item) => ({ ...item, side: 'weak' })),
    ];
    this.app.remember(list);
  }

  render(size, height) {
    const lines = [];
    lines.push('');
    lines.push('  ' + t.goldBright(this.params.name) + t.muted('  ·  matchups live'));
    lines.push('');
    lines.push('  ' + t.green('KUAT MELAWAN') + t.muted('  hero yang kamu kalahkan'));
    if (!this.strong.length) lines.push('    ' + t.muted('Belum ada data.'));
    this.strong.forEach((item, index) => {
      const hero = this.names.get(item.slug);
      lines.push(
        '    ' +
          t.faint(String(index + 1).padStart(2)) +
          '  ' +
          t.text(pad(hero ? hero.name : item.slug, 20)) +
          ' ' +
          t.green('+' + Number(item.advantagePp).toFixed(2) + ' pp') +
          (hero ? t.muted('   ' + pct(hero.winRate) + ' WR') : '')
      );
    });
    lines.push('');
    lines.push('  ' + t.red('LEMAH MELAWAN') + t.muted('  hero yang mengalahkanmu'));
    if (!this.weak.length) lines.push('    ' + t.muted('Belum ada data.'));
    this.weak.forEach((item, index) => {
      const hero = this.names.get(item.slug);
      lines.push(
        '    ' +
          t.faint(String(this.strong.length + index + 1).padStart(2)) +
          '  ' +
          t.text(pad(hero ? hero.name : item.slug, 20)) +
          ' ' +
          t.red('+' + Number(item.advantagePp).toFixed(2) + ' pp') +
          (hero ? t.muted('   ' + pct(hero.winRate) + ' WR') : '')
      );
    });
    lines.push('');
    lines.push('  ' + t.muted('tekan nomor untuk membuka hero, o untuk membuka halaman counter'));
    this.total = lines.length;
    this.scroll = clamp(this.scroll, 0, Math.max(0, this.total - height));
    return lines;
  }

  hints() {
    return [
      ['1-9', 'buka hero'],
      ['↑↓', 'gulir'],
      ['o', 'buka web'],
      ['esc', 'kembali'],
    ];
  }

  async key(key) {
    if (scrollDoc(this, key, this.total || 0, 12)) return true;
    if (key.name === 'char' && /^[1-9]$/.test(key.char)) {
      const entry = this.entries[Number(key.char) - 1];
      if (entry) this.app.open('hero', { slug: entry.slug });
      return true;
    }
    if (key.name === 'char' && key.char.toLowerCase() === 'o') {
      this.app.openExternal(data.ORIGIN + '/counter/' + this.params.slug);
      return true;
    }
    return false;
  }
}

class CompareView extends View {
  constructor(app, params) {
    super(app, params);
    this.title = 'Bandingkan';
    this.picked = [];
  }

  async load() {
    this.list = await data.catalog(this.app.rank);
    this.app.remember(this.list);
  }

  render(size, height) {
    const lines = [];
    const chosen = this.picked.map((slug) => this.list.find((hero) => hero.slug === slug)).filter(Boolean);
    lines.push('  ' + t.heading('BANDINGKAN HERO'));
    if (chosen.length === 2) {
      const [a, b] = chosen;
      const rows = [
        ['Tier', a.tier || '?', b.tier || '?'],
        ['Win Rate', pct(a.winRate), pct(b.winRate)],
        ['Pick Rate', pct(a.pickRate), pct(b.pickRate)],
        ['Ban Rate', pct(a.banRate), pct(b.banRate)],
        ['Tren', signed(a.winRateDelta), signed(b.winRateDelta)],
        ['Role', (a.roles || []).join(', '), (b.roles || []).join(', ')],
        ['Lane', (a.lanes || []).join(', '), (b.lanes || []).join(', ')],
        ['Rilis', String(a.releaseYear || '-'), String(b.releaseYear || '-')],
      ];
      const labelWidth = 12;
      const colWidth = Math.max(12, Math.floor((size - labelWidth - 6) / 2));
      lines.push('  ' + t.muted(pad('', labelWidth)) + t.goldBright(pad(truncate(a.name, colWidth), colWidth)) + '  ' + t.goldBright(truncate(b.name, colWidth)));
      for (const [label, left, right] of rows) {
        lines.push('  ' + t.muted(pad(label, labelWidth)) + t.text(pad(truncate(left, colWidth), colWidth)) + '  ' + t.text(truncate(right, colWidth)));
      }
      lines.push('');
    } else {
      lines.push('  ' + t.muted('Pilih dua hero dengan spasi.') + t.muted('  ' + this.picked.length + '/2'));
      lines.push('  ' + (chosen[0] ? t.text(chosen[0].name) : t.faint('—')) + t.muted('  vs  ') + (chosen[1] ? t.text(chosen[1].name) : t.faint('—')));
      lines.push('');
    }
    lines.push('  ' + t.muted('T   Nama                Peran            WR'));
    lines.push('  ' + t.divider('─'.repeat(Math.max(10, size - 4))));
    const extra = chosen.length === 2 ? 0 : 4;
    const visible = Math.max(1, height - 7 - extra);
    this.sel = clamp(this.sel, 0, Math.max(0, this.list.length - 1));
    const start = clamp(this.sel - Math.floor(visible / 2), 0, Math.max(0, this.list.length - visible));
    for (let index = start; index < Math.min(this.list.length, start + visible); index += 1) {
      const hero = this.list[index];
      const mark = this.picked.includes(hero.slug) ? t.gold('[x]') : t.faint('[ ]');
      const plain =
        '  ' +
        (this.picked.includes(hero.slug) ? '[x] ' : '[ ] ') +
        truncate(hero.name, 20).padEnd(20) +
        '  ' +
        truncate((hero.roles || []).join(', '), 18).padEnd(18) +
        '  ' +
        pct(hero.winRate).padStart(7);
      if (index === this.sel) lines.push(t.paint(pad(plain, size - 2), { bg: 'panelAlt', fg: 'goldBright', bold: true }));
      else lines.push('  ' + mark + ' ' + t.text(pad(truncate(hero.name, 20), 20)) + '  ' + t.muted(pad(truncate((hero.roles || []).join(', '), 18), 18)) + '  ' + rateColor(hero.winRate)(pct(hero.winRate).padStart(7)));
    }
    lines.push('');
    lines.push('  ' + t.muted('spasi pilih · c bersihkan · ↵ buka hero'));
    return lines;
  }

  hints() {
    return [
      ['↑↓', 'pilih'],
      ['spasi', 'pilih hero'],
      ['c', 'bersihkan'],
      ['↵', 'detail'],
      ['esc', 'kembali'],
    ];
  }

  async key(key) {
    const list = this.list || [];
    if (key.name === 'up') {
      this.sel = clamp(this.sel - 1, 0, list.length - 1);
      return true;
    }
    if (key.name === 'down') {
      this.sel = clamp(this.sel + 1, 0, list.length - 1);
      return true;
    }
    if (key.name === 'space' || key.name === 'enter') {
      const hero = list[this.sel];
      if (!hero) return true;
      const at = this.picked.indexOf(hero.slug);
      if (at >= 0) this.picked.splice(at, 1);
      else {
        if (this.picked.length >= 2) this.picked.shift();
        this.picked.push(hero.slug);
      }
      return true;
    }
    if (key.name === 'char' && key.char.toLowerCase() === 'c') {
      this.picked = [];
      return true;
    }
    return false;
  }
}

class BuildsView extends HeroPickerView {
  constructor(app, params) {
    super(app, params, 'Build', 'builds');
  }
}

class BuildDetailView extends View {
  constructor(app, params) {
    super(app, params);
    this.title = params.name || 'Build';
  }

  async load() {
    const [cards, list] = await Promise.all([data.buildsFor(this.params.slug), data.catalog(this.app.rank)]);
    this.cards = cards;
    this.hero = (list || []).find((hero) => hero.slug === this.params.slug) || null;
    this.app.remember(list);
    const urls = new Set();
    if (this.hero && this.hero.portrait) urls.add(this.hero.portrait);
    for (const build of cards || []) {
      for (const item of build.items || []) {
        if (item.slug) urls.add('https://mlbbhub.com/images/items/' + item.slug + '.webp');
      }
    }
    this.media = [...urls];
  }

  render(size, height) {
    const lines = [];
    lines.push('');
    lines.push('  ' + t.goldBright(this.params.name) + t.muted('  ·  ' + (this.cards || []).length + ' build'));
    lines.push('');
    for (const build of this.cards || []) {
      lines.push('  ' + t.gold('▸ ') + t.goldBright(build.title) + t.muted('  ·  ' + (build.roleContext || '-') + ' · ' + Number(build.totalCost || 0).toLocaleString('id-ID') + ' gold'));
      const items = (build.items || []).map((item) => item.name).join('  ›  ');
      for (const line of wrap(items, Math.max(12, size - 8))) lines.push('    ' + t.text(line));
      if (build.emblem) lines.push('    ' + t.muted('Emblem ') + t.text(build.emblem.name) + t.muted(' · ') + t.text((build.emblem.talents || []).map((talent) => talent.name).join(', ')));
      if (build.spell) lines.push('    ' + t.muted('Spell  ') + t.text(build.spell.name));
      const author =
        build.author && typeof build.author === 'object' && build.author.displayName
          ? build.author.displayName
          : build.sourceType === 'curated'
            ? 'MLBBHub'
            : 'Komunitas';
      lines.push('    ' + t.muted('Oleh   ') + t.text(author) + t.muted(' · patch ' + (build.patch || '-')));
      lines.push('');
    }
    if (!(this.cards || []).length) lines.push('  ' + t.muted('Belum ada build untuk hero ini.'));
    this.total = lines.length;
    this.scroll = clamp(this.scroll, 0, Math.max(0, this.total - height));
    return lines;
  }

  hints() {
    return [
      ['↑↓', 'gulir'],
      ['m', 'media'],
      ['y', 'salin URL'],
      ['o', 'buka web'],
      ['esc', 'kembali'],
    ];
  }

  async key(key) {
    if (scrollDoc(this, key, this.total || 0, 12)) return true;
    if (key.name === 'char') {
      const char = key.char.toLowerCase();
      if (char === 'm' && this.media.length) {
        this.app.openMediaOverlay(this.media);
        return true;
      }
      if (char === 'y' && this.media.length) {
        this.app.copy(this.media[0]);
        return true;
      }
      if (char === 'o') {
        this.app.openExternal(data.ORIGIN + '/builds/' + this.params.slug);
        return true;
      }
    }
    return false;
  }
}

class ItemsView extends View {
  constructor(app, params) {
    super(app, params);
    this.title = 'Item';
    this.category = 'Semua';
    this.sort = 'tier';
  }

  async load() {
    this.list = await data.items();
    this.categories = ['Semua', ...new Set(this.list.flatMap((item) => item.categories || []))].sort();
  }

  filtered() {
    const query = this.query.trim().toLowerCase();
    let list = this.list || [];
    if (query) {
      list = list.filter((item) =>
        [item.name, ...(item.categories || []), item.searchText || '']
          .join(' ')
          .toLowerCase()
          .includes(query)
      );
    }
    if (this.category !== 'Semua') {
      list = list.filter((item) => (item.categories || []).includes(this.category));
    }
    const comparators = {
      tier: (a, b) => Number(b.tier) - Number(a.tier) || String(a.name).localeCompare(String(b.name)),
      cost: (a, b) => Number(b.cost) - Number(a.cost),
      name: (a, b) => String(a.name).localeCompare(String(b.name)),
    };
    return list.slice().sort(comparators[this.sort]);
  }

  render(size, height) {
    const list = this.filtered();
    this.sel = clamp(this.sel, 0, Math.max(0, list.length - 1));
    const lines = [];
    lines.push('  ' + t.heading(list.length + ' ITEM') + t.muted('  ·  kategori ' + this.category));
    if (this.query) lines.push('  ' + t.gold('/ ') + t.text(this.query));
    lines.push('  ' + t.muted('T   Nama                      Kategori          Harga'));
    lines.push('  ' + t.divider('─'.repeat(Math.max(10, size - 4))));
    const visible = Math.max(1, height - 3);
    const start = clamp(this.sel - Math.floor(visible / 2), 0, Math.max(0, list.length - visible));
    for (let index = start; index < Math.min(list.length, start + visible); index += 1) {
      const item = list[index];
      const plain =
        'T' + String(item.tier || '-').padEnd(2) +
        ' ' +
        truncate(item.name, 24).padEnd(24) +
        '  ' +
        truncate((item.categories || []).join(', '), 16).padEnd(16) +
        ' ' +
        String(item.cost || 0).padStart(6) + 'g';
      if (index === this.sel) lines.push('  ' + t.paint(pad(plain, size - 4), { bg: 'panelAlt', fg: 'goldBright', bold: true }));
      else lines.push('  ' + t.muted('T' + String(item.tier || '-').padEnd(2)) + ' ' + t.text(pad(truncate(item.name, 24), 24)) + '  ' + t.muted(pad(truncate((item.categories || []).join(', '), 16), 16)) + ' ' + t.gold(String(item.cost || 0).padStart(6) + 'g'));
    }
    lines.push('');
    lines.push('  ' + t.muted(this.sel + 1 + ' / ' + list.length + '  ·  ↵ untuk detail'));
    return lines;
  }

  hints() {
    return [
      ['↑↓', 'pilih'],
      ['↵', 'detail'],
      ['/', 'cari'],
      ['f', 'kategori'],
      ['s', 'urut'],
      ['esc', 'menu'],
    ];
  }

  async key(key) {
    const list = this.filtered();
    if (key.name === 'up') {
      this.sel = clamp(this.sel - 1, 0, Math.max(0, list.length - 1));
      return true;
    }
    if (key.name === 'down') {
      this.sel = clamp(this.sel + 1, 0, Math.max(0, list.length - 1));
      return true;
    }
    if (key.name === 'enter') {
      const item = list[this.sel];
      if (item) this.app.open('item', { slug: item.slug, name: item.name });
      return true;
    }
    if (key.name === 'char' && key.char === '/') {
      this.app.ask('Cari item', this.query, (value) => {
        this.query = value;
        this.sel = 0;
      });
      return true;
    }
    if (key.name === 'char' && key.char.toLowerCase() === 'f') {
      const index = this.categories.indexOf(this.category);
      this.category = this.categories[(index + 1) % this.categories.length];
      this.sel = 0;
      return true;
    }
    if (key.name === 'char' && key.char.toLowerCase() === 's') {
      const order = ['tier', 'cost', 'name'];
      this.sort = order[(order.indexOf(this.sort) + 1) % order.length];
      this.sel = 0;
      return true;
    }
    return false;
  }
}

class ItemDetailView extends View {
  constructor(app, params) {
    super(app, params);
    this.title = params.name || 'Item';
  }

  async load() {
    const [detail, list] = await Promise.all([data.itemDetail(this.params.slug), data.items()]);
    this.detail = detail;
    this.item = (list || []).find((entry) => entry.slug === this.params.slug) || null;
    this.media = detail.media || [];
  }

  render(size, height) {
    const lines = [];
    const item = this.item || {};
    lines.push('');
    lines.push('  ' + t.goldBright(item.name || this.params.name) + t.muted('  ·  ' + (item.categories || []).join(', ') + '  ·  Tier ' + (item.tier || '-')));
    if (item.shortTag) lines.push('  ' + t.muted(item.shortTag));
    lines.push('  ' + t.gold(Number(item.cost || 0).toLocaleString('id-ID') + ' gold'));
    lines.push('');
    if (item.stats && Object.keys(item.stats).length) {
      lines.push('  ' + t.heading('STATISTIK'));
      for (const [key, value] of Object.entries(item.stats)) {
        lines.push('    ' + t.muted(pad(STAT_LABELS[key] || key, 22)) + t.gold(String(value)));
      }
      lines.push('');
    }
    const blocks = this.detail.blocks || [];
    let start = blocks.findIndex((block) => block.type === 'h2' && /passive/i.test(block.text || ''));
    if (start === -1) start = blocks.findIndex((block) => /^passive/i.test(block.text || ''));
    if (start === -1) start = Math.min(9, blocks.length);
    const body = renderBlocks(blocks.slice(start), Math.max(12, size - 4));
    for (const line of body) lines.push(line ? '  ' + line : '');
    if (this.media.length) {
      lines.push('');
      lines.push('  ' + t.heading('MEDIA LANGSUNG'));
      for (const url of this.media) lines.push('    ' + t.blue(cutAnsi(url, Math.max(12, size - 8))));
    }
    this.total = lines.length;
    this.scroll = clamp(this.scroll, 0, Math.max(0, this.total - height));
    return lines;
  }

  hints() {
    return [
      ['↑↓', 'gulir'],
      ['y', 'salin ikon'],
      ['m', 'media'],
      ['o', 'buka web'],
      ['esc', 'kembali'],
    ];
  }

  async key(key) {
    if (scrollDoc(this, key, this.total || 0, 12)) return true;
    if (key.name === 'char') {
      const char = key.char.toLowerCase();
      if (char === 'y' && this.media.length) {
        this.app.copy(this.media[0]);
        return true;
      }
      if (char === 'm' && this.media.length) {
        this.app.openMediaOverlay(this.media);
        return true;
      }
      if (char === 'o') {
        this.app.openExternal(data.ORIGIN + '/items/' + this.params.slug);
        return true;
      }
    }
    return false;
  }
}

class EmblemsView extends View {
  constructor(app, params) {
    super(app, params);
    this.title = 'Emblem';
    this.mode = 'emblem';
  }

  async load() {
    this.list = await data.emblems();
  }

  talents() {
    const map = new Map();
    for (const emblem of this.list || []) {
      for (const talent of [...(emblem.standardTalents || []), ...(emblem.coreTalents || [])]) {
        if (!map.has(talent.slug)) map.set(talent.slug, { ...talent, emblem: emblem.name });
      }
    }
    return [...map.values()];
  }

  render(size, height) {
    const lines = [];
    if (this.mode === 'emblem') {
      this.sel = clamp(this.sel, 0, Math.max(0, (this.list || []).length - 1));
      lines.push('  ' + t.heading('7 EMBLEM'));
      lines.push('  ' + t.muted('Emblem dasar dan talent yang dipakai hero. Tekan t untuk daftar talent.'));
      lines.push('');
      (this.list || []).forEach((emblem, index) => {
        const plain = '  ▸ ' + truncate(emblem.name, 26).padEnd(26) + '  ' + (emblem.attributes || []).map((attr) => attr.label + ' ' + attr.value).join(' · ');
        if (index === this.sel) lines.push(t.paint(pad(plain, size - 2), { bg: 'panelAlt', fg: 'goldBright', bold: true }));
        else lines.push('  ' + t.gold('▸ ') + t.text(pad(truncate(emblem.name, 26), 26)) + '  ' + t.muted((emblem.attributes || []).map((attr) => attr.label + ' ' + attr.value).join(' · ')));
      });
      lines.push('');
      lines.push('  ' + t.muted('↵ detail · t talent'));
    } else {
      const talents = this.talents();
      this.sel = clamp(this.sel, 0, Math.max(0, talents.length - 1));
      lines.push('  ' + t.heading(talents.length + ' TALENT'));
      lines.push('  ' + t.muted('Tekan t untuk kembali ke emblem.'));
      lines.push('');
      const visible = Math.max(1, height - 4);
      const start = clamp(this.sel - Math.floor(visible / 2), 0, Math.max(0, talents.length - visible));
      for (let index = start; index < Math.min(talents.length, start + visible); index += 1) {
        const talent = talents[index];
        const plain = '  ' + truncate(talent.name, 24).padEnd(24) + '  ' + truncate(talent.emblem, 22).padEnd(22) + '  ' + truncate(talent.effect, Math.max(10, size - 58));
        if (index === this.sel) lines.push(t.paint(pad(plain, size - 2), { bg: 'panelAlt', fg: 'goldBright', bold: true }));
        else lines.push('  ' + t.text(pad(truncate(talent.name, 24), 24)) + '  ' + t.muted(pad(truncate(talent.emblem, 22), 22)) + '  ' + t.muted(truncate(talent.effect, Math.max(10, size - 58))));
      }
    }
    return lines;
  }

  hints() {
    return [
      ['↑↓', 'pilih'],
      ['t', this.mode === 'emblem' ? 'talent' : 'emblem'],
      ['↵', 'detail'],
      ['esc', 'menu'],
    ];
  }

  async key(key) {
    const list = this.mode === 'emblem' ? this.list : this.talents();
    if (key.name === 'up') {
      this.sel = clamp(this.sel - 1, 0, Math.max(0, list.length - 1));
      return true;
    }
    if (key.name === 'down') {
      this.sel = clamp(this.sel + 1, 0, Math.max(0, list.length - 1));
      return true;
    }
    if (key.name === 'char' && key.char.toLowerCase() === 't') {
      this.mode = this.mode === 'emblem' ? 'talent' : 'emblem';
      this.sel = 0;
      return true;
    }
    if (key.name === 'enter') {
      if (this.mode === 'emblem') {
        const emblem = list[this.sel];
        if (emblem) this.app.open('emblemDetail', { slug: emblem.slug, name: emblem.name });
      } else {
        const talent = list[this.sel];
        if (talent) this.app.open('talentDetail', { talent });
      }
      return true;
    }
    return false;
  }
}

class EmblemDetailView extends View {
  constructor(app, params) {
    super(app, params);
    this.title = params.name || 'Emblem';
  }

  async load() {
    const [list, detail] = await Promise.all([data.emblems(), data.emblemDetail(this.params.slug)]);
    this.list = list || [];
    this.emblem = this.list.find((entry) => entry.slug === this.params.slug) || null;
    this.detail = detail;
    this.media = [`https://mlbbhub.com/images/emblems/${this.params.slug}.webp`];
    for (const talent of [...(this.emblem.standardTalents || []), ...(this.emblem.coreTalents || [])]) {
      if (talent.iconUrl) this.media.push('https://mlbbhub.com' + talent.iconUrl);
    }
  }

  loadoutNames(emblem) {
    const refs = Array.isArray(emblem.recommendedLoadout) ? emblem.recommendedLoadout : [];
    return refs.map((ref) => {
      const match = /\$\d+:props:emblems:(\d+):(standardTalents|coreTalents):(\d+)/.exec(String(ref));
      if (!match) return null;
      const source = (this.list || [])[Number(match[1])] || emblem;
      const talents = match[2] === 'coreTalents' ? source.coreTalents : source.standardTalents;
      const talent = (talents || [])[Number(match[3])];
      return talent ? talent.name : null;
    }).filter(Boolean);
  }

  render(size, height) {
    const lines = [];
    const emblem = this.emblem || {};
    lines.push('');
    lines.push('  ' + t.goldBright(emblem.name || this.params.name));
    lines.push('');
    if (emblem.attributes) {
      lines.push('  ' + t.heading('ATRIBUT'));
      for (const attr of emblem.attributes) lines.push('    ' + t.muted(pad(attr.label, 24)) + t.gold(attr.value));
      lines.push('');
    }
    const loadout = this.loadoutNames(emblem);
    if (loadout.length) {
      lines.push('  ' + t.heading('LOADOUT DISARANKAN'));
      lines.push('    ' + t.text(loadout.join('  ·  ')));
      if (emblem.loadoutRationale) for (const line of wrap(emblem.loadoutRationale, size - 6)) lines.push('    ' + t.muted(line));
      lines.push('');
    }
    const talentGroup = (label, talents) => {
      if (!talents || !talents.length) return;
      lines.push('  ' + t.heading(label));
      for (const talent of talents) {
        lines.push('    ' + t.gold('• ') + t.text(talent.name) + t.muted('  ·  ' + talent.bucket));
        for (const line of wrap(talent.effect, Math.max(12, size - 10))) lines.push('      ' + t.muted(line));
      }
      lines.push('');
    };
    talentGroup('TALENT STANDAR', emblem.standardTalents || []);
    talentGroup('TALENT INTI', emblem.coreTalents || []);
    if (emblem.whenToPick) {
      lines.push('  ' + t.heading('KAPAN DIPAKAI'));
      for (const line of wrap(emblem.whenToPick, size - 4)) lines.push('    ' + t.text(line));
      lines.push('');
    }
    for (const line of renderBlocks(this.detail.blocks || [], Math.max(12, size - 4))) {
      lines.push(line ? '  ' + line : '');
    }
    if (this.media.length) {
      lines.push('');
      lines.push('  ' + t.heading('MEDIA LANGSUNG'));
      for (const url of this.media) lines.push('    ' + t.blue(cutAnsi(url, Math.max(12, size - 8))));
    }
    this.total = lines.length;
    this.scroll = clamp(this.scroll, 0, Math.max(0, this.total - height));
    return lines;
  }

  hints() {
    return [
      ['↑↓', 'gulir'],
      ['y', 'salin ikon'],
      ['m', 'media'],
      ['o', 'buka web'],
      ['esc', 'kembali'],
    ];
  }

  async key(key) {
    if (scrollDoc(this, key, this.total || 0, 12)) return true;
    if (key.name === 'char') {
      const char = key.char.toLowerCase();
      if (char === 'y' && this.media.length) {
        this.app.copy(this.media[0]);
        return true;
      }
      if (char === 'm' && this.media.length) {
        this.app.openMediaOverlay(this.media);
        return true;
      }
      if (char === 'o') {
        this.app.openExternal(data.ORIGIN + '/emblems/' + this.params.slug);
        return true;
      }
    }
    return false;
  }
}

class TalentDetailView extends View {
  constructor(app, params) {
    super(app, params);
    this.title = params.talent ? params.talent.name : 'Talent';
  }

  render(size, height) {
    const talent = this.params.talent || {};
    const lines = [];
    lines.push('');
    lines.push('  ' + t.goldBright(talent.name || 'Talent') + t.muted('  ·  ' + (talent.emblem || '')));
    lines.push('');
    for (const line of wrap(talent.effect || '', size - 4)) lines.push('  ' + t.text(line));
    lines.push('');
    lines.push('  ' + t.heading('MEDIA LANGSUNG'));
    lines.push('    ' + t.blue('https://mlbbhub.com' + (talent.iconUrl || '')));
    this.total = lines.length;
    this.scroll = clamp(this.scroll, 0, Math.max(0, this.total - height));
    return lines;
  }

  hints() {
    return [
      ['y', 'salin ikon'],
      ['o', 'buka ikon'],
      ['esc', 'kembali'],
    ];
  }

  async key(key) {
    if (scrollDoc(this, key, this.total || 0, 12)) return true;
    if (key.name === 'char' && key.char.toLowerCase() === 'y') {
      this.app.copy('https://mlbbhub.com' + (this.params.talent.iconUrl || ''));
      return true;
    }
    if (key.name === 'char' && key.char.toLowerCase() === 'o') {
      this.app.openExternal('https://mlbbhub.com' + (this.params.talent.iconUrl || ''));
      return true;
    }
    return false;
  }
}

class SpellsView extends View {
  constructor(app, params) {
    super(app, params);
    this.title = 'Battle Spell';
  }

  async load() {
    this.list = await data.spells();
  }

  render(size, height) {
    const lines = [];
    this.sel = clamp(this.sel, 0, Math.max(0, (this.list || []).length - 1));
    lines.push('  ' + t.heading((this.list || []).length + ' BATTLE SPELL'));
    lines.push('');
    (this.list || []).forEach((spell, index) => {
      const plain = '  ' + truncate(spell.name, 18).padEnd(18) + '  ' + truncate('CD ' + spell.cooldown, 8) + '  ' + truncate(spell.effect, Math.max(10, size - 34));
      if (index === this.sel) lines.push(t.paint(pad(plain, size - 2), { bg: 'panelAlt', fg: 'goldBright', bold: true }));
      else lines.push('  ' + t.gold(pad(truncate(spell.name, 18), 18)) + '  ' + t.muted(pad('CD ' + spell.cooldown, 8)) + '  ' + t.muted(truncate(spell.effect, Math.max(10, size - 34))));
    });
    lines.push('');
    lines.push('  ' + t.muted('↵ detail'));
    return lines;
  }

  hints() {
    return [
      ['↑↓', 'pilih'],
      ['↵', 'detail'],
      ['esc', 'menu'],
    ];
  }

  async key(key) {
    const list = this.list || [];
    if (key.name === 'up') {
      this.sel = clamp(this.sel - 1, 0, list.length - 1);
      return true;
    }
    if (key.name === 'down') {
      this.sel = clamp(this.sel + 1, 0, list.length - 1);
      return true;
    }
    if (key.name === 'enter') {
      const spell = list[this.sel];
      if (spell) this.app.open('spellDetail', { spell });
      return true;
    }
    return false;
  }
}

class SpellDetailView extends View {
  constructor(app, params) {
    super(app, params);
    this.title = params.spell ? params.spell.name : 'Spell';
  }

  async load() {
    const spell = this.params.spell || {};
    this.media = ['https://mlbbhub.com' + (spell.iconUrl || '')];
  }

  render(size, height) {
    const spell = this.params.spell || {};
    const lines = [];
    lines.push('');
    lines.push('  ' + t.goldBright(spell.name) + t.muted('  ·  cooldown ' + spell.cooldown + '  ·  buka level ' + spell.unlockLevel));
    lines.push('');
    for (const line of wrap(spell.effectFull || spell.effect || '', size - 4)) lines.push('  ' + t.text(line));
    if (spell.description) {
      lines.push('');
      lines.push('  ' + t.heading('CATATAN'));
      for (const line of wrap(spell.description, size - 4)) lines.push('  ' + t.muted(line));
    }
    lines.push('');
    lines.push('  ' + t.heading('MEDIA LANGSUNG'));
    for (const url of this.media) lines.push('    ' + t.blue(cutAnsi(url, Math.max(12, size - 8))));
    this.total = lines.length;
    this.scroll = clamp(this.scroll, 0, Math.max(0, this.total - height));
    return lines;
  }

  hints() {
    return [
      ['↑↓', 'gulir'],
      ['y', 'salin ikon'],
      ['o', 'buka ikon'],
      ['esc', 'kembali'],
    ];
  }

  async key(key) {
    if (scrollDoc(this, key, this.total || 0, 12)) return true;
    if (key.name === 'char') {
      const char = key.char.toLowerCase();
      if (char === 'y' && this.media.length) {
        this.app.copy(this.media[0]);
        return true;
      }
      if (char === 'o' && this.media.length) {
        this.app.openExternal(this.media[0]);
        return true;
      }
    }
    return false;
  }
}

class MediaView extends View {
  constructor(app, params) {
    super(app, params);
    this.title = 'Media';
    this.categories = [
      { id: 'portrait', label: 'Portrait Hero', desc: 'Gambar transparan siap pakai' },
      { id: 'splash', label: 'Splash Art Hero', desc: 'Artwork penuh dari CDN' },
      { id: 'item', label: 'Ikon Item', desc: '104 ikon WebP' },
      { id: 'emblem', label: 'Ikon Emblem', desc: '7 emblem dasar' },
      { id: 'talent', label: 'Ikon Talent', desc: '26 talent emblem' },
      { id: 'spell', label: 'Ikon Spell', desc: '12 battle spell' },
      { id: 'lore', label: 'Thumbnail Lore', desc: '110 komik dan cerita' },
    ];
  }

  async load() {
    const [heroes, items, emblems, spells, collections, index] = await Promise.all([
      data.catalog(this.app.rank),
      data.items(),
      data.emblems(),
      data.spells(),
      data.loreCollections(),
      data.searchGame(),
    ]);
    this.entries = {
      portrait: heroes.map((hero) => ({ name: hero.name, sub: (hero.roles || []).join(', '), urls: [hero.portrait].filter(Boolean) })),
      splash: heroes.map((hero) => ({ name: hero.name, sub: (hero.roles || []).join(', '), urls: [hero.splashArt].filter(Boolean) })),
      item: items.map((item) => ({ name: item.name, sub: (item.categories || []).join(', '), urls: ['https://mlbbhub.com/images/items/' + item.slug + '.webp'] })),
      emblem: emblems.map((emblem) => ({ name: emblem.name, sub: (emblem.attributes || []).map((attr) => attr.label).join(', '), urls: ['https://mlbbhub.com' + emblem.iconUrl] })),
      talent: (index.talents || []).map((talent) => ({ name: talent.name, sub: (talent.emblemNames || []).join(', '), urls: ['https://mlbbhub.com' + talent.iconUrl] })),
      spell: spells.map((spell) => ({ name: spell.name, sub: 'CD ' + spell.cooldown, urls: ['https://mlbbhub.com' + spell.iconUrl] })),
      lore: collections.map((entry) => ({ name: entry.title, sub: entry.heroName + ' · ' + entry.type, urls: [entry.thumbnail].filter(Boolean) })),
    };
  }

  render(size, height) {
    const lines = [];
    this.sel = clamp(this.sel, 0, this.categories.length - 1);
    lines.push('  ' + t.heading('MEDIA LANGSUNG'));
    lines.push('  ' + t.muted('URL asli dari CDN MLBBHub. Salin dengan y, buka dengan o.'));
    lines.push('');
    this.categories.forEach((category, index) => {
      const count = this.entries[category.id].length;
      const plain = '  ▸ ' + truncate(category.label, 22).padEnd(22) + '  ' + String(count).padStart(4) + ' aset  ' + category.desc;
      if (index === this.sel) lines.push(t.paint(pad(plain, size - 2), { bg: 'panelAlt', fg: 'goldBright', bold: true }));
      else lines.push('  ' + t.gold('▸ ') + t.text(pad(truncate(category.label, 22), 22)) + '  ' + t.muted(String(count).padStart(4) + ' aset') + t.muted('  ' + category.desc));
    });
    lines.push('');
    lines.push('  ' + t.muted('↵ buka daftar aset'));
    return lines;
  }

  hints() {
    return [
      ['↑↓', 'pilih'],
      ['↵', 'daftar aset'],
      ['esc', 'menu'],
    ];
  }

  async key(key) {
    if (key.name === 'up') {
      this.sel = clamp(this.sel - 1, 0, this.categories.length - 1);
      return true;
    }
    if (key.name === 'down') {
      this.sel = clamp(this.sel + 1, 0, this.categories.length - 1);
      return true;
    }
    if (key.name === 'enter') {
      const category = this.categories[this.sel];
      if (category) this.app.open('mediaList', { kind: category.id, title: category.label });
      return true;
    }
    return false;
  }
}

class MediaListView extends View {
  constructor(app, params) {
    super(app, params);
    this.title = params.title || 'Media';
    this.list = [];
  }

  async load() {
    const parent = new MediaView(this.app, {});
    await parent.load();
    this.list = parent.entries[this.params.kind] || [];
    this.sel = 0;
  }

  render(size, height) {
    const lines = [];
    this.sel = clamp(this.sel, 0, Math.max(0, this.list.length - 1));
    lines.push('  ' + t.heading(this.params.title) + t.muted('  ·  ' + this.list.length + ' aset'));
    lines.push('');
    const visible = Math.max(1, height - 3);
    const start = clamp(this.sel - Math.floor(visible / 2), 0, Math.max(0, this.list.length - visible));
    for (let index = start; index < Math.min(this.list.length, start + visible); index += 1) {
      const entry = this.list[index];
      const plain = '  ' + truncate(entry.name, 28).padEnd(28) + '  ' + truncate(entry.sub, Math.max(8, size - 34));
      if (index === this.sel) lines.push(t.paint(pad(plain, size - 2), { bg: 'panelAlt', fg: 'goldBright', bold: true }));
      else lines.push('  ' + t.text(pad(truncate(entry.name, 28), 28)) + '  ' + t.muted(truncate(entry.sub, Math.max(8, size - 34))));
    }
    lines.push('');
    lines.push('  ' + t.muted('↵ lihat URL · esc kembali'));
    return lines;
  }

  hints() {
    return [
      ['↑↓', 'pilih'],
      ['↵', 'URL'],
      ['esc', 'kembali'],
    ];
  }

  async key(key) {
    if (key.name === 'up') {
      this.sel = clamp(this.sel - 1, 0, this.list.length - 1);
      return true;
    }
    if (key.name === 'down') {
      this.sel = clamp(this.sel + 1, 0, this.list.length - 1);
      return true;
    }
    if (key.name === 'enter') {
      const entry = this.list[this.sel];
      if (entry) this.app.open('mediaDetail', { entry });
      return true;
    }
    return false;
  }
}

class MediaDetailView extends View {
  constructor(app, params) {
    super(app, params);
    this.title = params.entry ? params.entry.name : 'Media';
    this.urlIndex = 0;
  }

  render(size, height) {
    const entry = this.params.entry || { urls: [] };
    const lines = [];
    lines.push('');
    lines.push('  ' + t.goldBright(entry.name || 'Aset') + t.muted('  ·  ' + (entry.sub || '')));
    lines.push('');
    lines.push('  ' + t.heading('URL LANGSUNG'));
    entry.urls.forEach((url, index) => {
      const selected = index === this.urlIndex;
      const pieces = wrap(url, Math.max(16, size - 8));
      pieces.forEach((piece, pieceIndex) => {
        const lead = pieceIndex === 0 ? (selected ? t.gold('▸ ') : '  ') : '  ';
        const paint = selected ? t.goldBright : t.blue;
        lines.push('  ' + lead + paint(piece));
      });
    });
    lines.push('');
    lines.push('  ' + t.muted('y salin URL terpilih · o buka di browser · ↑↓ pilih URL'));
    this.total = lines.length;
    return lines;
  }

  hints() {
    return [
      ['↑↓', 'pilih URL'],
      ['y', 'salin'],
      ['o', 'buka'],
      ['esc', 'kembali'],
    ];
  }

  async key(key) {
    const entry = this.params.entry || { urls: [] };
    if (key.name === 'up') {
      this.urlIndex = clamp(this.urlIndex - 1, 0, Math.max(0, entry.urls.length - 1));
      return true;
    }
    if (key.name === 'down') {
      this.urlIndex = clamp(this.urlIndex + 1, 0, Math.max(0, entry.urls.length - 1));
      return true;
    }
    if (key.name === 'char' && key.char.toLowerCase() === 'y') {
      const url = entry.urls[this.urlIndex];
      if (url) this.app.copy(url);
      return true;
    }
    if (key.name === 'char' && key.char.toLowerCase() === 'o') {
      const url = entry.urls[this.urlIndex];
      if (url) this.app.openExternal(url);
      return true;
    }
    return false;
  }
}

class PatchesView extends View {
  constructor(app, params) {
    super(app, params);
    this.title = 'Patch Notes';
    this.server = 'original';
  }

  async load() {
    this.list = await data.patches();
  }

  filtered() {
    const query = this.query.trim().toLowerCase();
    return (this.list || []).filter((patch) => {
      if (patch.server !== this.server) return false;
      if (!query) return true;
      return String(patch.version).toLowerCase().includes(query) || String(patch.date).toLowerCase().includes(query);
    });
  }

  render(size, height) {
    const list = this.filtered();
    this.sel = clamp(this.sel, 0, Math.max(0, list.length - 1));
    const lines = [];
    lines.push('  ' + t.heading('PATCH NOTES') + t.muted('  ·  ' + (this.server === 'original' ? 'Original Server' : 'Advanced Server')));
    lines.push('  ' + t.muted('Tekan s untuk ganti server, / untuk mencari versi.'));
    if (this.query) lines.push('  ' + t.gold('/ ') + t.text(this.query));
    lines.push('');
    const visible = Math.max(1, height - 4);
    const start = clamp(this.sel - Math.floor(visible / 2), 0, Math.max(0, list.length - visible));
    for (let index = start; index < Math.min(list.length, start + visible); index += 1) {
      const patch = list[index];
      const plain = '  ' + truncate(patch.version, 14).padEnd(14) + '  ' + truncate(patch.date, 20).padEnd(20) + '  ' + (patch.server === 'advanced' ? 'Advanced' : 'Original');
      if (index === this.sel) lines.push(t.paint(pad(plain, size - 2), { bg: 'panelAlt', fg: 'goldBright', bold: true }));
      else lines.push('  ' + t.gold(pad(truncate(patch.version, 14), 14)) + '  ' + t.muted(pad(truncate(patch.date, 20), 20)) + '  ' + t.muted(patch.server === 'advanced' ? 'Advanced' : 'Original'));
    }
    lines.push('');
    lines.push('  ' + t.muted(list.length + ' patch  ·  ↵ baca'));
    return lines;
  }

  hints() {
    return [
      ['↑↓', 'pilih'],
      ['↵', 'baca'],
      ['s', 'server'],
      ['/', 'cari'],
      ['esc', 'menu'],
    ];
  }

  async key(key) {
    const list = this.filtered();
    if (key.name === 'up') {
      this.sel = clamp(this.sel - 1, 0, Math.max(0, list.length - 1));
      return true;
    }
    if (key.name === 'down') {
      this.sel = clamp(this.sel + 1, 0, Math.max(0, list.length - 1));
      return true;
    }
    if (key.name === 'enter') {
      const patch = list[this.sel];
      if (patch) this.app.open('patch', { server: patch.server, version: patch.version });
      return true;
    }
    if (key.name === 'char' && key.char.toLowerCase() === 's') {
      this.server = this.server === 'original' ? 'advanced' : 'original';
      this.sel = 0;
      return true;
    }
    if (key.name === 'char' && key.char === '/') {
      this.app.ask('Cari versi patch', this.query, (value) => {
        this.query = value;
        this.sel = 0;
      });
      return true;
    }
    return false;
  }
}

class PatchDetailView extends View {
  constructor(app, params) {
    super(app, params);
    this.title = params.version || 'Patch';
  }

  async load() {
    this.detail = await data.patchDetail(this.params.server, this.params.version);
    this.media = this.detail.media || [];
  }

  render(size, height) {
    const lines = [];
    for (const line of renderBlocks(this.detail.blocks || [], Math.max(12, size - 4))) {
      if (line.trim()) lines.push('  ' + line);
      else lines.push('');
    }
    lines.push(...mediaLines(this.media, size));
    this.total = lines.length;
    this.scroll = clamp(this.scroll, 0, Math.max(0, this.total - height));
    return lines;
  }

  hints() {
    return [
      ['↑↓', 'gulir'],
      ['m', 'media'],
      ['o', 'buka web'],
      ['esc', 'kembali'],
    ];
  }

  async key(key) {
    if (scrollDoc(this, key, this.total || 0, 12)) return true;
    if (key.name === 'char') {
      const char = key.char.toLowerCase();
      if (char === 'm' && this.media.length) {
        this.app.openMediaOverlay(this.media);
        return true;
      }
      if (char === 'o') {
        this.app.openExternal(data.ORIGIN + '/patch-notes/' + this.params.server + '/' + this.params.version);
        return true;
      }
    }
    return false;
  }
}

class GuidesView extends View {
  constructor(app, params) {
    super(app, params);
    this.title = 'Panduan';
  }

  async load() {
    this.list = await data.guides();
  }

  render(size, height) {
    const lines = [];
    this.sel = clamp(this.sel, 0, Math.max(0, (this.list || []).length - 1));
    lines.push('  ' + t.heading('PANDUAN') + t.muted('  ·  ' + (this.list || []).length + ' bacaan'));
    lines.push('');
    const per = 3;
    const visible = Math.max(1, Math.floor((height - 4) / per));
    const start = clamp(this.sel - Math.floor(visible / 2), 0, Math.max(0, (this.list || []).length - visible));
    for (let index = start; index < Math.min((this.list || []).length, start + visible); index += 1) {
      const guide = this.list[index];
      const plain = '  ' + truncate(guide.title, size - 10);
      lines.push(
        index === this.sel
          ? t.paint(pad(plain, size - 2), { bg: 'panelAlt', fg: 'goldBright', bold: true })
          : '  ' + t.text(truncate(guide.title, size - 10))
      );
      const meta = [guide.category, guide.difficulty, guide.readTime].filter(Boolean).join('  ·  ');
      lines.push('    ' + t.muted(meta));
      if (guide.subtitle) lines.push('    ' + t.faint(truncate(guide.subtitle, Math.max(10, size - 10))));
      else lines.push('');
    }
    lines.push('  ' + t.muted('↵ baca panduan  ·  ↑↓ pilih'));
    return lines;
  }

  hints() {
    return [
      ['↑↓', 'pilih'],
      ['↵', 'baca'],
      ['esc', 'menu'],
    ];
  }

  async key(key) {
    if (key.name === 'up') {
      this.sel = clamp(this.sel - 1, 0, Math.max(0, this.list.length - 1));
      return true;
    }
    if (key.name === 'down') {
      this.sel = clamp(this.sel + 1, 0, Math.max(0, this.list.length - 1));
      return true;
    }
    if (key.name === 'enter') {
      const guide = this.list[this.sel];
      if (guide) this.app.open('guide', { slug: guide.slug, title: guide.title });
      return true;
    }
    return false;
  }
}

class GuideDetailView extends View {
  constructor(app, params) {
    super(app, params);
    this.title = params.title || 'Panduan';
  }

  async load() {
    this.detail = await data.guideDetail(this.params.slug);
    this.media = this.detail.media || [];
  }

  render(size, height) {
    const lines = [];
    for (const line of renderBlocks(this.detail.blocks || [], Math.max(12, size - 4))) {
      lines.push(line ? '  ' + line : '');
    }
    lines.push(...mediaLines(this.media, size));
    this.total = lines.length;
    this.scroll = clamp(this.scroll, 0, Math.max(0, this.total - height));
    return lines;
  }

  hints() {
    return [
      ['↑↓', 'gulir'],
      ['m', 'media'],
      ['o', 'buka web'],
      ['esc', 'kembali'],
    ];
  }

  async key(key) {
    if (scrollDoc(this, key, this.total || 0, 12)) return true;
    if (key.name === 'char') {
      const char = key.char.toLowerCase();
      if (char === 'm' && this.media.length) {
        this.app.openMediaOverlay(this.media);
        return true;
      }
      if (char === 'o') {
        this.app.openExternal(data.ORIGIN + '/guides/' + this.params.slug);
        return true;
      }
    }
    return false;
  }
}

class ArticlesView extends View {
  constructor(app, params) {
    super(app, params);
    this.title = 'Artikel';
  }

  async load() {
    this.list = await data.articles();
  }

  render(size, height) {
    const lines = [];
    this.sel = clamp(this.sel, 0, Math.max(0, (this.list || []).length - 1));
    lines.push('  ' + t.heading('ARTIKEL') + t.muted('  ·  ' + (this.list || []).length + ' tulisan'));
    lines.push('  ' + t.muted('Kategori  ·  Tanggal          Judul'));
    lines.push('  ' + t.divider('─'.repeat(Math.max(10, size - 4))));
    const visible = Math.max(1, height - 4);
    const start = clamp(this.sel - Math.floor(visible / 2), 0, Math.max(0, (this.list || []).length - visible));
    for (let index = start; index < Math.min((this.list || []).length, start + visible); index += 1) {
      const article = this.list[index];
      const meta = [article.category, article.date].filter(Boolean).join('  ·  ');
      const header = pad(truncate(meta, 28), 28);
      const title = truncate(article.title, Math.max(10, size - 38));
      const plain = '  ' + header + '  ' + title;
      if (index === this.sel) lines.push(t.paint(pad(plain, size - 2), { bg: 'panelAlt', fg: 'goldBright', bold: true }));
      else lines.push('  ' + t.muted(header) + '  ' + t.text(title));
    }
    lines.push('');
    lines.push('  ' + t.muted('↵ baca artikel  ·  ↑↓ pilih'));
    return lines;
  }

  hints() {
    return [
      ['↑↓', 'pilih'],
      ['↵', 'baca'],
      ['esc', 'menu'],
    ];
  }

  async key(key) {
    if (key.name === 'up') {
      this.sel = clamp(this.sel - 1, 0, Math.max(0, this.list.length - 1));
      return true;
    }
    if (key.name === 'down') {
      this.sel = clamp(this.sel + 1, 0, Math.max(0, this.list.length - 1));
      return true;
    }
    if (key.name === 'enter') {
      const article = this.list[this.sel];
      if (article) this.app.open('reader', { path: article.href, title: article.title });
      return true;
    }
    return false;
  }
}

class LoreHomeView extends View {
  constructor(app, params) {
    super(app, params);
    this.title = 'Lore';
  }

  async load() {
    const [heroes, regions, collections] = await Promise.all([
      data.loreHeroes(),
      data.loreRegions(),
      data.loreCollections(),
    ]);
    this.options = [
      { kind: 'heroes', label: 'Cerita Hero', count: heroes.length, desc: 'Backstory dan asal-usul setiap hero' },
      { kind: 'regions', label: 'Wilayah', count: regions.length, desc: 'Kerajaan dan benua Land of Dawn' },
      { kind: 'collections', label: 'Koleksi', count: collections.length, desc: 'Komik, teaser, dan cerita sampingan' },
    ];
  }

  render(size) {
    const lines = [];
    this.sel = clamp(this.sel, 0, this.options.length - 1);
    lines.push('  ' + t.heading('LORE LAND OF DAWN'));
    lines.push('  ' + t.muted('Dunia cerita Mobile Legends: tiga lapis bacaan.'));
    lines.push('');
    this.options.forEach((option, index) => {
      const plain = '  ▸ ' + truncate(option.label, 20).padEnd(20) + '  ' + String(option.count).padStart(4) + '  ' + option.desc;
      if (index === this.sel) lines.push(t.paint(pad(plain, size - 2), { bg: 'panelAlt', fg: 'goldBright', bold: true }));
      else lines.push('  ' + t.gold('▸ ') + t.text(pad(truncate(option.label, 20), 20)) + '  ' + t.muted(String(option.count).padStart(4)) + '  ' + t.muted(option.desc));
    });
    lines.push('');
    lines.push('  ' + t.muted('↵ buka · esc menu'));
    return lines;
  }

  hints() {
    return [
      ['↑↓', 'pilih'],
      ['↵', 'buka'],
      ['esc', 'menu'],
    ];
  }

  async key(key) {
    if (key.name === 'up') {
      this.sel = clamp(this.sel - 1, 0, this.options.length - 1);
      return true;
    }
    if (key.name === 'down') {
      this.sel = clamp(this.sel + 1, 0, this.options.length - 1);
      return true;
    }
    if (key.name === 'enter') {
      const option = this.options[this.sel];
      if (option) this.app.open('loreList', { kind: option.kind, title: option.label });
      return true;
    }
    return false;
  }
}

const LORE_TITLES = { heroes: 'Cerita Hero', regions: 'Wilayah', collections: 'Koleksi' };

function humanize(value) {
  return String(value || '')
    .replace(/[-_]+/g, ' ')
    .replace(/\b\w/g, (char) => char.toUpperCase());
}

class LoreListView extends View {
  constructor(app, params) {
    super(app, params);
    this.title = params.title || LORE_TITLES[params.kind] || 'Lore';
  }

  async load() {
    if (this.params.kind === 'heroes') this.list = await data.loreHeroes();
    else if (this.params.kind === 'regions') this.list = await data.loreRegions();
    else this.list = await data.loreCollections();
  }

  render(size, height) {
    const lines = [];
    this.sel = clamp(this.sel, 0, Math.max(0, (this.list || []).length - 1));
    const kind = this.params.kind;
    lines.push('  ' + t.heading(this.title) + t.muted('  ·  ' + (this.list || []).length + ' entri'));
    lines.push('');
    const visible = Math.max(1, height - 3);
    const start = clamp(this.sel - Math.floor(visible / 2), 0, Math.max(0, (this.list || []).length - visible));
    const labelWidth = Math.min(44, Math.max(24, size - 24));
    for (let index = start; index < Math.min((this.list || []).length, start + visible); index += 1) {
      const entry = this.list[index];
      let label = '';
      let sub = '';
      if (kind === 'regions') {
        label = humanize(entry.slug || (entry.href || '').split('/').pop());
        sub = entry.name || entry.href || '';
        if (sub.startsWith(label)) sub = sub.slice(label.length).replace(/^\s+/, '');
      } else if (kind === 'collections') {
        label = entry.title || entry.heroName || String(entry.id || '');
        sub = [entry.type, entry.pageCount ? entry.pageCount + ' halaman' : '', entry.heroName || ''].filter(Boolean).join('  ·  ');
      } else {
        label = entry.name || entry.href || '';
        sub = entry.href || '';
      }
      const plain = '  ' + truncate(label, labelWidth).padEnd(labelWidth) + '  ' + truncate(sub, Math.max(8, size - labelWidth - 6));
      if (index === this.sel) lines.push(t.paint(pad(plain, size - 2), { bg: 'panelAlt', fg: 'goldBright', bold: true }));
      else lines.push('  ' + t.text(pad(truncate(label, labelWidth), labelWidth)) + '  ' + t.muted(truncate(sub, Math.max(8, size - labelWidth - 6))));
    }
    lines.push('');
    lines.push('  ' + t.muted('↵ baca'));
    return lines;
  }

  hints() {
    return [
      ['↑↓', 'pilih'],
      ['↵', 'baca'],
      ['esc', 'kembali'],
    ];
  }

  async key(key) {
    if (key.name === 'up') {
      this.sel = clamp(this.sel - 1, 0, Math.max(0, this.list.length - 1));
      return true;
    }
    if (key.name === 'down') {
      this.sel = clamp(this.sel + 1, 0, Math.max(0, this.list.length - 1));
      return true;
    }
    if (key.name === 'enter') {
      const entry = this.list[this.sel];
      if (!entry) return true;
      if (this.params.kind === 'heroes') this.app.open('loreDetail', { path: entry.href, title: entry.name });
      else if (this.params.kind === 'regions') this.app.open('loreDetail', { path: entry.href, title: entry.name });
      else this.app.open('loreDetail', { path: '/lore/collections/' + entry.id, title: entry.title });
      return true;
    }
    return false;
  }
}

class LoreDetailView extends View {
  constructor(app, params) {
    super(app, params);
    this.title = params.title || 'Lore';
  }

  async load() {
    this.detail = await data.loreDetail(this.params.path);
    this.media = this.detail.media || [];
  }

  render(size, height) {
    const lines = [];
    for (const line of renderBlocks(this.detail.blocks || [], Math.max(12, size - 4))) {
      lines.push(line ? '  ' + line : '');
    }
    lines.push(...mediaLines(this.media, size));
    this.total = lines.length;
    this.scroll = clamp(this.scroll, 0, Math.max(0, this.total - height));
    return lines;
  }

  hints() {
    return [
      ['↑↓', 'gulir'],
      ['m', 'media'],
      ['o', 'buka web'],
      ['esc', 'kembali'],
    ];
  }

  async key(key) {
    if (scrollDoc(this, key, this.total || 0, 12)) return true;
    if (key.name === 'char') {
      const char = key.char.toLowerCase();
      if (char === 'm' && this.media.length) {
        this.app.openMediaOverlay(this.media);
        return true;
      }
      if (char === 'o') {
        this.app.openExternal(data.ORIGIN + this.params.path);
        return true;
      }
    }
    return false;
  }
}

class ReaderView extends View {
  constructor(app, params) {
    super(app, params);
    this.title = params.title || 'Halaman';
  }

  async load() {
    this.detail = await data.pageReader(this.params.path);
    this.media = this.detail.media || [];
  }

  render(size, height) {
    const lines = [];
    for (const line of renderBlocks(this.detail.blocks || [], Math.max(12, size - 4))) {
      lines.push(line ? '  ' + line : '');
    }
    lines.push(...mediaLines(this.media, size));
    this.total = lines.length;
    this.scroll = clamp(this.scroll, 0, Math.max(0, this.total - height));
    return lines;
  }

  hints() {
    return [
      ['↑↓', 'gulir'],
      ['m', 'media'],
      ['o', 'buka web'],
      ['esc', 'kembali'],
    ];
  }

  async key(key) {
    if (scrollDoc(this, key, this.total || 0, 12)) return true;
    if (key.name === 'char') {
      const char = key.char.toLowerCase();
      if (char === 'm' && this.media.length) {
        this.app.openMediaOverlay(this.media);
        return true;
      }
      if (char === 'o') {
        this.app.openExternal(data.ORIGIN + this.params.path);
        return true;
      }
    }
    return false;
  }
}

class LeaderboardView extends View {
  constructor(app, params) {
    super(app, params);
    this.title = 'Leaderboard';
  }

  async load() {
    this.board = await data.leaderboard();
  }

  render(size) {
    const lines = [];
    const rows = this.board.rows || [];
    lines.push('  ' + t.heading('GLOBAL TOP 100'));
    if (this.board.updated) lines.push('  ' + t.muted('Diperbarui ' + this.board.updated));
    lines.push('');
    const countryWidth = 16;
    const nameWidth = Math.max(12, size - 50);
    lines.push(
      '  ' +
        t.muted(pad('#', 3, 'right')) +
        '  ' +
        t.muted(pad('Negara', countryWidth)) +
        '  ' +
        t.muted(pad('Pemain', nameWidth)) +
        '  ' +
        t.muted(pad('Bintang', 9, 'right')) +
        '  ' +
        t.muted('Perubahan')
    );
    lines.push('  ' + t.divider('─'.repeat(Math.max(10, size - 4))));
    for (const row of rows) {
      lines.push(
        '  ' +
          t.faint(String(row.rank).padStart(3)) +
          '  ' +
          t.muted(pad(truncate(row.country || '—', countryWidth), countryWidth)) +
          '  ' +
          t.text(pad(truncate(row.name, nameWidth), nameWidth)) +
          '  ' +
          t.gold(pad(row.stars.toLocaleString('id-ID'), 9, 'right')) +
          '  ' +
          (row.change.startsWith('▲') ? t.green(row.change) : row.change.startsWith('▼') ? t.red(row.change) : row.change === 'Baru' ? t.goldBright(row.change) : t.muted(row.change))
      );
    }
    lines.push('');
    lines.push('  ' + t.muted(`${rows.length} pemain  ·  ↑↓ gulir`));
    this.total = lines.length;
    return lines;
  }

  hints() {
    return [
      ['↑↓', 'gulir'],
      ['r', 'muat ulang'],
      ['esc', 'menu'],
    ];
  }

  async key(key) {
    if (scrollDoc(this, key, this.total || 0, 14)) return true;
    if (key.name === 'char' && key.char.toLowerCase() === 'r') {
      this.app.reloadCurrent();
      return true;
    }
    return false;
  }
}

class SearchView extends View {
  constructor(app, params) {
    super(app, params);
    this.title = 'Pencarian';
    this.query = params.query || '';
    this.sel = 0;
  }

  async load() {
    const [game, content] = await Promise.all([data.searchGame(), data.searchContent()]);
    this.game = game;
    this.content = content;
    this.heroNames = new Map((game.heroes || []).map((hero) => [hero.slug, hero.name]));
    if (!this.query) this.ask();
  }

  ask() {
    this.app.ask('Cari di seluruh situs', this.query, (value) => {
      this.query = String(value || '').trim();
      this.sel = 0;
      this.scroll = 0;
    });
  }

  results() {
    const query = this.query.trim().toLowerCase();
    if (!query) return [];
    const out = [];
    const hit = (...values) => values.filter(Boolean).join(' ').toLowerCase().includes(query);
    const add = (kind, label, sub, action) => out.push({ kind, label, sub, action });
    for (const hero of (this.game && this.game.heroes) || []) {
      if (hit(hero.name, hero.title, ...(hero.roles || []), ...(hero.lanes || []), ...(hero.specialties || []))) {
        add('Hero', hero.name, [hero.title, (hero.roles || []).join(', ')].filter(Boolean).join('  ·  '), () =>
          this.app.open('hero', { slug: hero.slug, name: hero.name })
        );
      }
    }
    for (const item of (this.game && this.game.items) || []) {
      if (hit(item.name, ...(item.categories || []), ...(item.aliases || []))) {
        add('Item', item.name, (item.categories || []).join(', '), () =>
          this.app.open('item', { slug: item.slug, name: item.name })
        );
      }
    }
    for (const emblem of (this.game && this.game.emblems) || []) {
      if (hit(emblem.name, 'emblem')) {
        add('Emblem', emblem.name, 'Emblem dasar', () =>
          this.app.open('emblemDetail', { slug: emblem.slug, name: emblem.name })
        );
      }
    }
    for (const talent of (this.game && this.game.talents) || []) {
      if (hit(talent.name, ...(talent.emblemNames || []))) {
        add('Talent', talent.name, (talent.emblemNames || []).join(', '), () =>
          this.app.open('talentDetail', {
            talent: { ...talent, emblem: (talent.emblemNames || []).join(', ') },
          })
        );
      }
    }
    for (const spell of (this.game && this.game.spells) || []) {
      if (hit(spell.name, 'spell', 'battle spell')) {
        add('Spell', spell.name, 'Battle spell', () => this.app.open('spellDetail', { spell }));
      }
    }
    for (const skin of (this.game && this.game.skins) || []) {
      const heroName = this.heroNames.get(skin.heroSlug) || skin.heroSlug;
      if (hit(skin.name, heroName, skin.tier)) {
        add('Skin', skin.name, heroName + '  ·  ' + skin.tier, () =>
          this.app.open('hero', { slug: skin.heroSlug, name: heroName })
        );
      }
    }
    for (const lore of (this.game && this.game.loreHeroes) || []) {
      if (hit(lore.name, lore.title)) {
        add('Lore', lore.name + (lore.title ? ' — ' + lore.title : ''), 'Cerita hero', () =>
          this.app.open('loreDetail', { path: '/lore/heroes/' + lore.urlName, title: lore.name })
        );
      }
    }
    for (const region of (this.game && this.game.loreRegions) || []) {
      if (hit(region.name)) {
        add('Lore', region.name, 'Wilayah', () =>
          this.app.open('loreDetail', { path: '/lore/regions/' + region.slug, title: region.name })
        );
      }
    }
    for (const collection of (this.game && this.game.loreCollections) || []) {
      if (hit(collection.title, collection.heroName, collection.type)) {
        add('Lore', collection.title, [collection.type, collection.heroName].filter(Boolean).join('  ·  '), () =>
          this.app.open('loreDetail', {
            path: '/lore/collections/' + collection.id,
            title: collection.title,
          })
        );
      }
    }
    for (const patch of (this.content && this.content.patches) || []) {
      if (hit(patch.version, patch.server, patch.date)) {
        add('Patch', patch.server + ' ' + patch.version, patch.date, () =>
          this.app.open('patch', { server: patch.server, version: patch.version })
        );
      }
    }
    for (const guide of (this.content && this.content.guides) || []) {
      if (hit(guide.title, guide.subtitle, guide.category)) {
        add('Panduan', guide.title, guide.category, () =>
          this.app.open('guide', { slug: guide.slug, title: guide.title })
        );
      }
    }
    return out;
  }

  render(size, height) {
    const lines = [];
    lines.push('  ' + t.heading('PENCARIAN SELURUH SITUS'));
    lines.push('  ' + t.muted('Indeks hero, item, emblem, talent, spell, skin, lore, patch, dan panduan.'));
    lines.push('');
    if (!this.query) {
      lines.push('  ' + t.gold('/') + t.text('  ketik kata kunci'));
      lines.push('');
      const game = this.game || {};
      const content = this.content || {};
      const counts = [
        ['Hero', (game.heroes || []).length],
        ['Item', (game.items || []).length],
        ['Emblem', (game.emblems || []).length],
        ['Talent', (game.talents || []).length],
        ['Spell', (game.spells || []).length],
        ['Skin', (game.skins || []).length],
        ['Lore', (game.loreHeroes || []).length + (game.loreRegions || []).length + (game.loreCollections || []).length],
        ['Patch', (content.patches || []).length],
        ['Panduan', (content.guides || []).length],
      ];
      for (let index = 0; index < counts.length; index += 2) {
        const left = counts[index];
        const right = counts[index + 1];
        const cell = (pair) => pair ? pad(pair[0], 10) + t.gold(String(pair[1]).padStart(5)) : '';
        lines.push('  ' + t.muted(cell(left)) + '      ' + t.muted(cell(right)));
      }
      return lines;
    }
    const results = this.results();
    this.sel = clamp(this.sel, 0, Math.max(0, results.length - 1));
    lines.push('  ' + t.muted('/ ') + t.text(this.query) + t.muted('  ·  ' + results.length + ' hasil'));
    lines.push('  ' + t.divider('─'.repeat(Math.max(10, size - 4))));
    const visible = Math.max(1, height - 6);
    const start = clamp(this.sel - Math.floor(visible / 2), 0, Math.max(0, results.length - visible));
    for (let index = start; index < Math.min(results.length, start + visible); index += 1) {
      const row = results[index];
      const kind = pad(row.kind, 8);
      const label = truncate(row.label, Math.max(16, Math.floor(size * 0.5)));
      const sub = truncate(row.sub || '', Math.max(8, size - width(kind) - width(label) - 10));
      const plain = '  ' + kind + '  ' + label + (sub ? '  ' + sub : '');
      if (index === this.sel) lines.push(t.paint(pad(plain, size - 2), { bg: 'panelAlt', fg: 'goldBright', bold: true }));
      else lines.push('  ' + t.gold(kind) + '  ' + t.text(pad(label, width(label))) + (sub ? '  ' + t.muted(sub) : ''));
    }
    if (!results.length) lines.push('  ' + t.muted('Tidak ada yang cocok. Coba kata lain.'));
    return lines;
  }

  hints() {
    return [
      ['↑↓', 'pilih'],
      ['↵', 'buka'],
      ['/', 'kata kunci'],
      ['esc', 'kembali'],
    ];
  }

  async key(key) {
    if (key.name === 'char' && key.char === '/') {
      this.ask();
      return true;
    }
    if (!this.query) return false;
    const results = this.results();
    if (key.name === 'up') {
      this.sel = clamp(this.sel - 1, 0, Math.max(0, results.length - 1));
      return true;
    }
    if (key.name === 'down') {
      this.sel = clamp(this.sel + 1, 0, Math.max(0, results.length - 1));
      return true;
    }
    if (key.name === 'enter') {
      const row = results[this.sel];
      if (row) row.action();
      return true;
    }
    return false;
  }
}

const TOOLS = [
  { id: 'draft', label: 'Draft Counter', desc: 'Pilih hero lawan, lihat counter terbaik dari data matchup.', view: 'draft' },
  { id: 'compare', label: 'Bandingkan Hero', desc: 'Dua hero bersebelahan: rate, role, lane, rilis.', view: 'compare' },
  { id: 'build', label: 'Build Simulator', desc: 'Uji build: statistik akhir dan total biaya.', path: '/build-simulator' },
  { id: 'damage', label: 'Damage Calculator', desc: 'Hitung damage setelah defense, langkah demi langkah.', path: '/damage-calculator' },
  { id: 'draftsim', label: 'Draft Simulator', desc: 'Latihan ban dan pick, atau draft melawan AI.', path: '/draft-simulator' },
  { id: 'lineup', label: 'Lineup Maker', desc: 'Periksa sinergi tim, damage, dan crowd control.', path: '/lineup-maker' },
  { id: 'strategy', label: 'Strategy Planner', desc: 'Gambar rencana di peta dan ekspor.', path: '/strategy-planner' },
  { id: 'tiermaker', label: 'Tier List Maker', desc: 'Buat tier list sendiri dan bagikan.', path: '/tier-list-maker' },
  { id: 'retri', label: 'Retribution Simulator', desc: 'Latihan timing Lord dan Turtle.', path: '/retribution-simulator' },
  { id: 'account', label: 'Account Value', desc: 'Perkirakan nilai akun dari koleksi skin.', path: '/account-value' },
  { id: 'winrate', label: 'Win Rate Calculator', desc: 'Hitung kemenangan yang dibutuhkan ke target rate.', path: '/win-rate-calculator' },
  { id: 'servertime', label: 'Server Time', desc: 'Jam reset harian di zona waktumu.', path: '/server-time' },
];

class ToolsView extends View {
  constructor(app, params) {
    super(app, params);
    this.title = 'Alat';
  }

  render(size, height) {
    const lines = [];
    this.sel = clamp(this.sel, 0, TOOLS.length - 1);
    lines.push('  ' + t.heading('ALAT'));
    lines.push('  ' + t.muted('Dua alat berjalan langsung di sini, sisanya dibuka sebagai bacaan.'));
    lines.push('');
    const visible = Math.max(1, height - 4);
    const start = clamp(this.sel - Math.floor(visible / 2), 0, Math.max(0, TOOLS.length - visible));
    for (let index = start; index < Math.min(TOOLS.length, start + visible); index += 1) {
      const tool = TOOLS[index];
      const plain = '  ▸ ' + truncate(tool.label, 24).padEnd(24) + '  ' + truncate(tool.desc, Math.max(8, size - 30));
      if (index === this.sel) lines.push(t.paint(pad(plain, size - 2), { bg: 'panelAlt', fg: 'goldBright', bold: true }));
      else lines.push('  ' + t.gold(pad(truncate(tool.label, 24), 24)) + '  ' + t.muted(truncate(tool.desc, Math.max(8, size - 30))));
    }
    lines.push('');
    lines.push('  ' + t.muted('↵ buka alat'));
    return lines;
  }

  hints() {
    return [
      ['↑↓', 'pilih'],
      ['↵', 'buka'],
      ['esc', 'menu'],
    ];
  }

  async key(key) {
    if (key.name === 'up') {
      this.sel = clamp(this.sel - 1, 0, TOOLS.length - 1);
      return true;
    }
    if (key.name === 'down') {
      this.sel = clamp(this.sel + 1, 0, TOOLS.length - 1);
      return true;
    }
    if (key.name === 'enter') {
      const tool = TOOLS[this.sel];
      if (!tool) return true;
      if (tool.view) this.app.open(tool.view, {});
      else this.app.open('reader', { path: tool.path, title: tool.label });
      return true;
    }
    return false;
  }
}

class DraftView extends View {
  constructor(app, params) {
    super(app, params);
    this.title = 'Draft Counter';
    this.picked = [];
  }

  async load() {
    const [list, mu] = await Promise.all([data.catalog(this.app.rank), data.matchups()]);
    this.list = list;
    this.mu = mu;
    this.app.remember(list);
  }

  filtered() {
    const query = this.query.trim().toLowerCase();
    if (!query) return this.list || [];
    return (this.list || []).filter((hero) => [hero.name, ...(hero.roles || [])].join(' ').toLowerCase().includes(query));
  }

  recommendations() {
    const picked = this.picked;
    if (!picked.length) return [];
    const scored = [];
    for (const hero of this.list || []) {
      if (picked.includes(hero.slug)) continue;
      const entry = this.mu[hero.slug] || {};
      const strong = entry.strong || [];
      let score = 0;
      let hits = 0;
      for (const enemy of picked) {
        const found = strong.find((item) => item.slug === enemy);
        if (found) {
          score += Number(found.advantagePp) || 0;
          hits += 1;
        }
      }
      if (hits) scored.push({ hero, score, hits });
    }
    return scored.sort((a, b) => b.score - a.score || b.hits - a.hits).slice(0, 6);
  }

  render(size, height) {
    const lines = [];
    const recs = this.recommendations();
    lines.push('  ' + t.heading('DRAFT COUNTER'));
    lines.push('  ' + t.muted('Pilih hero lawan dengan spasi. Rekomendasi dihitung dari matchup live.'));
    lines.push('');
    if (!this.picked.length) {
      lines.push('  ' + t.muted('Belum ada hero lawan yang dipilih.'));
    } else {
      const names = this.picked.map((slug) => (this.list.find((hero) => hero.slug === slug) || {}).name || slug);
      lines.push('  ' + t.gold('Lawan  ') + t.text(names.join('  ·  ')));
      lines.push('');
      lines.push('  ' + t.heading('REKOMENDASI COUNTER'));
      if (!recs.length) lines.push('    ' + t.muted('Tidak ada counter yang cocok dari data.'));
      for (const rec of recs) {
        lines.push(
          '    ' +
            t.goldBright(pad(truncate(rec.hero.name, 20), 20)) +
            t.green(' +' + rec.score.toFixed(2) + ' pp') +
            t.muted('   ' + rec.hits + '/' + this.picked.length + ' lawan')
        );
      }
    }
    lines.push('');
    lines.push('  ' + t.muted('Pilih hero lawan:'));
    lines.push('  ' + t.divider('─'.repeat(Math.max(10, size - 4))));
    const list = this.filtered();
    const fixed = lines.length;
    const visible = Math.max(1, height - fixed - 2);
    this.sel = clamp(this.sel, 0, Math.max(0, list.length - 1));
    const start = clamp(this.sel - Math.floor(visible / 2), 0, Math.max(0, list.length - visible));
    for (let index = start; index < Math.min(list.length, start + visible); index += 1) {
      const hero = list[index];
      const checked = this.picked.includes(hero.slug);
      const plain = '  ' + (checked ? '[x] ' : '[ ] ') + truncate(hero.name, 22).padEnd(22) + '  ' + truncate((hero.roles || []).join(', '), 18).padEnd(18) + '  ' + pct(hero.winRate);
      if (index === this.sel) lines.push(t.paint(pad(plain, size - 2), { bg: 'panelAlt', fg: 'goldBright', bold: true }));
      else lines.push('  ' + (checked ? t.gold('[x]') : t.faint('[ ]')) + ' ' + t.text(pad(truncate(hero.name, 22), 22)) + '  ' + t.muted(pad(truncate((hero.roles || []).join(', '), 18), 18)) + '  ' + rateColor(hero.winRate)(pct(hero.winRate)));
    }
    lines.push('');
    lines.push('  ' + t.muted('spasi pilih · c bersihkan · / cari'));
    return lines;
  }

  hints() {
    return [
      ['↑↓', 'pilih'],
      ['spasi', 'lawan'],
      ['c', 'bersihkan'],
      ['/', 'cari'],
      ['esc', 'kembali'],
    ];
  }

  async key(key) {
    const list = this.filtered();
    if (key.name === 'up') {
      this.sel = clamp(this.sel - 1, 0, Math.max(0, list.length - 1));
      return true;
    }
    if (key.name === 'down') {
      this.sel = clamp(this.sel + 1, 0, Math.max(0, list.length - 1));
      return true;
    }
    if (key.name === 'space' || key.name === 'enter') {
      const hero = list[this.sel];
      if (!hero) return true;
      const at = this.picked.indexOf(hero.slug);
      if (at >= 0) this.picked.splice(at, 1);
      else if (this.picked.length < 5) this.picked.push(hero.slug);
      return true;
    }
    if (key.name === 'char' && key.char.toLowerCase() === 'c') {
      this.picked = [];
      return true;
    }
    if (key.name === 'char' && key.char === '/') {
      this.app.ask('Cari hero lawan', this.query, (value) => {
        this.query = value;
        this.sel = 0;
      });
      return true;
    }
    return false;
  }
}

class SettingsView extends View {
  constructor(app, params) {
    super(app, params);
    this.title = 'Pengaturan';
  }

  async load() {
    const net = require('./net');
    this.cache = net.cacheInfo();
  }

  render(size, height) {
    const lines = [];
    const rankLabel = (data.RANKS.find((rank) => rank.id === this.app.rank) || data.RANKS[0]).label;
    const items = [
      { label: 'Rank data', value: rankLabel, hint: '↵ ganti' },
      { label: 'Muat ulang data', value: 'cache 5 menit', hint: '↵ jalankan' },
      { label: 'Bersihkan cache', value: this.cache.count + ' berkas · ' + Math.round(this.cache.bytes / 1024) + ' KB', hint: '↵ hapus' },
      { label: 'Folder cache', value: this.cache.dir, hint: '' },
      { label: 'Tentang', value: 'MLBBHub App', hint: '↵ baca' },
      { label: 'Sumber data', value: 'mlbbhub.com', hint: '↵ buka' },
    ];
    this.sel = clamp(this.sel, 0, items.length - 1);
    lines.push('  ' + t.heading('PENGATURAN'));
    lines.push('');
    items.forEach((item, index) => {
      const plain = '  ' + truncate(item.label, 22).padEnd(22) + '  ' + truncate(item.value, Math.max(8, size - 36)) + (item.hint ? '  ' + item.hint : '');
      if (index === this.sel) lines.push(t.paint(pad(plain, size - 2), { bg: 'panelAlt', fg: 'goldBright', bold: true }));
      else lines.push('  ' + t.text(pad(truncate(item.label, 22), 22)) + '  ' + t.muted(truncate(item.value, Math.max(8, size - 36))) + (item.hint ? t.faint('  ' + item.hint) : ''));
      if (index === 3 && index !== this.sel) lines.push('');
    });
    lines.push('');
    lines.push('  ' + t.muted('esc kembali'));
    return lines;
  }

  hints() {
    return [
      ['↑↓', 'pilih'],
      ['↵', 'jalankan'],
      ['esc', 'menu'],
    ];
  }

  async key(key) {
    if (key.name === 'up') {
      this.sel = clamp(this.sel - 1, 0, 5);
      return true;
    }
    if (key.name === 'down') {
      this.sel = clamp(this.sel + 1, 0, 5);
      return true;
    }
    if (key.name === 'enter') {
      const net = require('./net');
      if (this.sel === 0) {
        this.app.cycleRank();
        this.app.reloadCurrent();
      } else if (this.sel === 1) {
        this.app.reloadCurrent();
      } else if (this.sel === 2) {
        this.app.confirm('Hapus semua cache di ' + this.cache.dir + '?', async () => {
          await net.clearCache();
          this.app.toast('Cache dibersihkan.');
          this.app.reloadCurrent();
        });
      } else if (this.sel === 4) {
        this.app.open('reader', { path: '/about', title: 'Tentang' });
      } else if (this.sel === 5) {
        this.app.openExternal(data.ORIGIN);
      }
      return true;
    }
    return false;
  }
}

const net = require('./net');

const VIEWS = {
  home: HomeView,
  heroes: HeroesView,
  hero: HeroView,
  tiers: TierView,
  stats: StatsView,
  counters: CountersView,
  counterDetail: CounterDetailView,
  compare: CompareView,
  builds: BuildsView,
  buildDetail: BuildDetailView,
  items: ItemsView,
  item: ItemDetailView,
  emblems: EmblemsView,
  emblemDetail: EmblemDetailView,
  talentDetail: TalentDetailView,
  spells: SpellsView,
  spellDetail: SpellDetailView,
  media: MediaView,
  mediaList: MediaListView,
  mediaDetail: MediaDetailView,
  patches: PatchesView,
  patch: PatchDetailView,
  guides: GuidesView,
  guide: GuideDetailView,
  articles: ArticlesView,
  lore: LoreHomeView,
  loreList: LoreListView,
  loreDetail: LoreDetailView,
  search: SearchView,
  reader: ReaderView,
  leaderboard: LeaderboardView,
  tools: ToolsView,
  draft: DraftView,
  settings: SettingsView,
};

const CONFIG_FILE = path.join(net.CACHE_DIR, 'config.json');

function firstSelectable(tokens, from, step) {
  let index = from;
  while (index >= 0 && index < tokens.length) {
    if (!tokens[index].group) return index;
    index += step;
  }
  return null;
}

function nextSelectable(tokens, from, step) {
  let index = from + step;
  while (index >= 0 && index < tokens.length) {
    if (!tokens[index].group) return index;
    index += step;
  }
  return from;
}

function framed(title, body, size) {
  const inner = Math.max(6, size - 4);
  const heading = ` ${title} `;
  const lines = [];
  lines.push(
    t.gold('╭──') +
      t.goldBright(cutAnsi(heading, inner)) +
      t.gold('─'.repeat(Math.max(0, size - 4 - Math.min(inner, width(heading)))) + '╮')
  );
  for (const line of body) {
    lines.push(t.gold('│ ') + pad(cutAnsi(line, inner), inner) + t.gold(' │'));
  }
  lines.push(t.gold('╰' + '─'.repeat(Math.max(0, size - 2)) + '╯'));
  return lines;
}

function tailFit(value, max) {
  const text = String(value);
  if (width(text) <= max) return text;
  let out = '';
  for (let index = text.length - 1; index >= 0; index -= 1) {
    const char = text[index];
    if (width(char + out) > Math.max(0, max - 1)) break;
    out = char + out;
  }
  return '…' + out;
}

function hintLine(hints, cols) {
  const sep = t.faint('  ·  ');
  let out = '';
  for (const [key, label] of hints) {
    const part = t.goldBright(key) + ' ' + t.muted(label);
    const candidate = out ? out + sep + part : part;
    if (width(candidate) > cols) break;
    out = candidate;
  }
  return out;
}

class App {
  constructor(options = {}) {
    this.term = options.term || new Terminal();
    this.demo = Boolean(options.demo);
    this.demoWidth = options.width || 100;
    this.demoHeight = options.height || 30;
    this.plain = Boolean(options.plain);
    this.stack = [];
    this.overlay = null;
    this.toastState = null;
    this.toastTimer = null;
    this.focus = 'menu';
    this.patch = null;
    this.rank = 'all';
    this.menuCursor = 0;
    this.tokens = [];
    this.heroMap = new Map();
    this.spinnerIndex = 0;
    this.loadSeq = 0;
    this.ticker = null;
    this.running = false;
    this.readConfig();
    for (const group of MENU) {
      this.tokens.push({ group: group.label });
      for (const item of group.items) this.tokens.push({ item });
    }
    this.menuCursor = firstSelectable(this.tokens, 0, 1) || 0;
  }

  readConfig() {
    try {
      const parsed = JSON.parse(fs.readFileSync(CONFIG_FILE, 'utf8'));
      if (parsed && data.RANKS.some((rank) => rank.id === parsed.rank)) this.rank = parsed.rank;
    } catch {
    }
  }

  saveConfig() {
    try {
      fs.mkdirSync(path.dirname(CONFIG_FILE), { recursive: true });
      fs.writeFileSync(CONFIG_FILE, JSON.stringify({ rank: this.rank }), 'utf8');
    } catch {
    }
  }

  get current() {
    return this.stack[this.stack.length - 1] || null;
  }

  get rankLabel() {
    return (data.RANKS.find((rank) => rank.id === this.rank) || data.RANKS[0]).label;
  }

  start() {
    this.running = true;
    this.term.onResize = () => this.draw();
    this.term.onKey = (key) => {
      this.handleKey(key).catch((error) => {
        this.toast('Kesalahan: ' + (error && error.message ? error.message : String(error)));
        this.draw();
      });
    };
    this.term.start();
    this.open('home', {}, { menuId: 'home', reset: true, focus: 'menu' });
  }

  dimensions() {
    if (this.demo) return { cols: Math.max(40, this.demoWidth), rows: Math.max(12, this.demoHeight) };
    return { cols: this.term.cols, rows: this.term.rows };
  }

  sidebarWidth(cols) {
    if (cols < 72) return 0;
    if (cols >= 140) return 28;
    if (cols >= 112) return 24;
    return 20;
  }

  contentWidth(cols) {
    const side = this.sidebarWidth(cols);
    return side ? cols - side - 2 : cols - 2;
  }

  currentMenuId() {
    return this.current ? this.current.menuId : null;
  }

  setMenuCursor(menuId) {
    const index = this.tokens.findIndex((token) => token.item && token.item.menu === menuId);
    if (index >= 0) this.menuCursor = index;
  }

  ensureMenuVisible(innerHeight) {
    const tokens = this.tokens;
    let offset = this.menuOffset || 0;
    if (this.menuCursor < offset) offset = this.menuCursor;
    if (this.menuCursor >= offset + innerHeight) offset = this.menuCursor - innerHeight + 1;
    offset = clamp(offset, 0, Math.max(0, tokens.length - innerHeight));
    this.menuOffset = offset;
  }

  open(viewName, params = {}, options = {}) {
    const ViewClass = VIEWS[viewName];
    if (!ViewClass) throw new Error('Layar tidak dikenal: ' + viewName);
    const view = new ViewClass(this, params);
    if (options.menuId) {
      view.menuId = options.menuId;
      this.setMenuCursor(options.menuId);
    } else {
      view.menuId = this.current ? this.current.menuId : null;
    }
    if (options.reset || options.push === false) this.stack = [];
    this.stack.push(view);
    if (options.focus) this.focus = options.focus;
    return this.loadView(view, options);
  }

  loadView(view, options = {}) {
    const token = ++this.loadSeq;
    view.loading = true;
    view.error = null;
    view.loadStart = Date.now();
    view.loadToken = token;
    this.startTicker();
    this.draw();
    const task = Promise.resolve()
      .then(() => view.load())
      .then(() => {
        if (this.stack.includes(view) && view.loadToken === token) {
          view.loading = false;
          if (view.afterLoad) view.afterLoad();
        }
      })
      .catch((error) => {
        if (this.stack.includes(view) && view.loadToken === token) {
          view.loading = false;
          view.error = error && error.message ? error.message : String(error);
        }
      })
      .finally(() => {
        this.draw();
        this.stopTickerIfIdle();
      });
    if (options.silent) return task;
    return task;
  }

  reloadCurrent() {
    const view = this.current;
    if (!view) return;
    const ViewClass = view.constructor;
    const next = new ViewClass(this, view.params);
    next.menuId = view.menuId;
    this.stack[this.stack.length - 1] = next;
    this.loadView(next);
  }

  cycleRank() {
    const index = data.RANKS.findIndex((rank) => rank.id === this.rank);
    this.rank = data.RANKS[(index + 1) % data.RANKS.length].id;
    this.saveConfig();
    data.reset();
    net.resetMemory();
    this.toast('Rank data: ' + this.rankLabel);
    this.reloadCurrent();
  }

  remember(list) {
    for (const hero of list || []) {
      if (hero && hero.slug) this.heroMap.set(hero.slug, hero);
    }
  }

  heroName(slug) {
    const hero = this.heroMap.get(slug);
    return hero ? hero.name : String(slug || '');
  }

  goBack() {
    if (this.stack.length > 1) {
      this.stack.pop();
      this.focus = 'content';
    } else {
      this.focus = 'menu';
    }
    this.draw();
  }

  toast(message, tone = 'green') {
    this.toastState = { message: String(message), tone, until: Date.now() + 3600 };
    this.startTicker();
    this.draw();
  }

  copy(text) {
    const value = String(text || '');
    if (!value) return;
    const base64 = Buffer.from(value, 'utf8').toString('base64');
    try {
      if (this.term.started) this.term.stdout.write(`\x1b]52;c;${base64}\x07`);
    } catch {
    }
    try {
      fs.mkdirSync(path.dirname(URL_FILE), { recursive: true });
      fs.writeFileSync(URL_FILE, value, 'utf8');
    } catch {
    }
    this.toast('URL disalin ke papan klip terminal.');
  }

  openExternal(url) {
    const target = String(url || '');
    if (!target) return;
    const command =
      process.platform === 'darwin' ? 'open' : process.platform === 'win32' ? 'cmd' : 'xdg-open';
    const args = process.platform === 'win32' ? ['/c', 'start', '', target] : [target];
    try {
      const child = spawn(command, args, { detached: true, stdio: 'ignore' });
      child.on('error', () => {
        this.toast('Tidak ada pembuka browser. URL: ' + truncate(target, 48), 'red');
        this.draw();
      });
      child.unref();
      this.toast('Membuka di browser: ' + truncate(target, 52));
    } catch {
      this.toast('Tidak bisa membuka browser.', 'red');
    }
  }

  ask(title, initial, callback) {
    this.overlay = {
      type: 'ask',
      title,
      value: initial || '',
      callback: typeof callback === 'function' ? callback : null,
    };
    this.draw();
  }

  confirm(question, onYes) {
    this.overlay = { type: 'confirm', title: 'Konfirmasi', question, onYes };
    this.draw();
  }

  openMediaOverlay(urls) {
    const list = [...new Set((urls || []).filter(Boolean))];
    if (!list.length) {
      this.toast('Tidak ada media langsung di halaman ini.');
      return;
    }
    this.overlay = { type: 'media', title: 'Media langsung', urls: list, sel: 0, offset: 0 };
    this.draw();
  }

  openHelp() {
    this.overlay = { type: 'help', title: 'Bantuan', offset: 0 };
    this.draw();
  }

  startTicker() {
    if (this.ticker || this.demo) return;
    this.ticker = setInterval(() => this.tick(), 120);
    if (this.ticker.unref) this.ticker.unref();
  }

  stopTickerIfIdle() {
    const busy = this.stack.some((view) => view.loading);
    const toast = this.toastState && this.toastState.until > Date.now();
    if (!busy && !toast && this.ticker) {
      clearInterval(this.ticker);
      this.ticker = null;
    }
  }

  tick() {
    let redraw = false;
    if (this.stack.some((view) => view.loading)) {
      this.spinnerIndex = (this.spinnerIndex + 1) % SPINNER.length;
      redraw = true;
    }
    if (this.toastState && this.toastState.until <= Date.now()) {
      this.toastState = null;
      redraw = true;
    }
    if (redraw) {
      this.draw();
      this.stopTickerIfIdle();
    } else {
      this.stopTickerIfIdle();
    }
  }

  handleMenuKey(key) {
    if (key.name === 'up') {
      this.menuCursor = nextSelectable(this.tokens, this.menuCursor, -1);
      return true;
    }
    if (key.name === 'down') {
      this.menuCursor = nextSelectable(this.tokens, this.menuCursor, 1);
      return true;
    }
    if (key.name === 'home') {
      this.menuCursor = firstSelectable(this.tokens, 0, 1) || 0;
      return true;
    }
    if (key.name === 'end') {
      this.menuCursor = firstSelectable(this.tokens, this.tokens.length - 1, -1) || 0;
      return true;
    }
    if (key.name === 'enter' || key.name === 'right') {
      const token = this.tokens[this.menuCursor];
      if (token && token.item) {
        const item = token.item;
        this.open(item.view, item.params || {}, { menuId: item.menu, reset: true, focus: 'content' });
      }
      return true;
    }
    if (key.name === 'tab') {
      this.focus = 'content';
      return true;
    }
    return false;
  }

  async handleKey(key) {
    if (key.name === 'ctrl-c') {
      this.quit();
      return;
    }
    if (key.name === 'ctrl-l') {
      if (!this.demo) this.term.clear();
      this.draw();
      return;
    }
    if (this.overlay) {
      this.handleOverlayKey(key);
      return;
    }
    if (key.name === 'char' && key.char === '?') {
      this.openHelp();
      return;
    }
    if (key.name === 'tab') {
      this.focus = this.focus === 'menu' ? 'content' : 'menu';
      this.draw();
      return;
    }
    if (this.focus === 'menu') {
      if (this.handleMenuKey(key)) {
        this.draw();
        return;
      }
    }
    if (key.name === 'escape') {
      this.goBack();
      return;
    }
    const view = this.current;
    if (!view) return;
    if (view.error && key.name === 'char' && key.char.toLowerCase() === 'r') {
      this.reloadCurrent();
      return;
    }
    if (view.loading) {
      return;
    }
    const handled = await view.key(key);
    if (!handled) {
      if (key.name === 'left' && this.stack.length > 1) {
        this.goBack();
        return;
      }
    }
    this.draw();
  }

  handleOverlayKey(key) {
    const overlay = this.overlay;
    if (!overlay) return;
    if (key.name === 'escape') {
      this.overlay = null;
      this.draw();
      return;
    }
    if (overlay.type === 'ask') {
      if (key.name === 'enter') {
        const callback = overlay.callback;
        const value = overlay.value;
        this.overlay = null;
        if (callback) callback(value);
        this.draw();
        return;
      }
      if (key.name === 'backspace') {
        overlay.value = overlay.value.slice(0, -1);
        this.draw();
        return;
      }
      if (key.name === 'ctrl-u') {
        overlay.value = '';
        this.draw();
        return;
      }
      if (key.name === 'ctrl-w') {
        overlay.value = overlay.value.replace(/\s+\S*$/, '');
        this.draw();
        return;
      }
      if (key.name === 'space') {
        overlay.value += ' ';
        this.draw();
        return;
      }
      if (key.name === 'char') {
        overlay.value += key.char;
        this.draw();
      }
      return;
    }
    if (overlay.type === 'confirm') {
      if (key.name === 'char' && key.char.toLowerCase() === 'y') {
        const action = overlay.onYes;
        this.overlay = null;
        if (action) action();
        this.draw();
        return;
      }
      if (key.name === 'enter') {
        const action = overlay.onYes;
        this.overlay = null;
        if (action) action();
        this.draw();
        return;
      }
      if (key.name === 'char' && key.char.toLowerCase() === 'n') {
        this.overlay = null;
        this.draw();
      }
      return;
    }
    if (overlay.type === 'media') {
      const total = overlay.urls.length;
      if (key.name === 'up') {
        overlay.sel = clamp(overlay.sel - 1, 0, total - 1);
        this.draw();
        return;
      }
      if (key.name === 'down') {
        overlay.sel = clamp(overlay.sel + 1, 0, total - 1);
        this.draw();
        return;
      }
      if (key.name === 'pageup') {
        overlay.sel = clamp(overlay.sel - 8, 0, total - 1);
        this.draw();
        return;
      }
      if (key.name === 'pagedown') {
        overlay.sel = clamp(overlay.sel + 8, 0, total - 1);
        this.draw();
        return;
      }
      if (key.name === 'home') {
        overlay.sel = 0;
        this.draw();
        return;
      }
      if (key.name === 'end') {
        overlay.sel = total - 1;
        this.draw();
        return;
      }
      if (key.name === 'char') {
        const char = key.char.toLowerCase();
        if (char === 'y' || char === 'enter') {
          this.copy(overlay.urls[overlay.sel]);
          return;
        }
        if (char === 'o') {
          this.openExternal(overlay.urls[overlay.sel]);
          return;
        }
      }
      if (key.name === 'enter') {
        this.copy(overlay.urls[overlay.sel]);
        return;
      }
      return;
    }
    if (overlay.type === 'help') {
      const page = Math.max(4, this.dimensions().rows - 9);
      const total = this.helpRows().length;
      if (key.name === 'up') {
        overlay.offset = clamp(overlay.offset - 1, 0, Math.max(0, total - page));
        this.draw();
        return;
      }
      if (key.name === 'down') {
        overlay.offset = clamp(overlay.offset + 1, 0, Math.max(0, total - page));
        this.draw();
      }
      return;
    }
  }

  helpRows() {
    return [
      ['', 'Navigasi'],
      ['↑ ↓', 'geser pilihan atau gulir bacaan'],
      ['↵', 'buka item atau hero yang dipilih'],
      ['esc', 'kembali satu langkah, atau ke menu'],
      ['tab', 'pindah fokus antara menu dan isi'],
      ['←', 'kembali dari halaman detail'],
      ['', 'Pencarian dan filter'],
      ['/', 'cari di daftar yang sedang terbuka'],
      ['t', 'ganti urutan pada daftar hero'],
      ['f', 'ganti filter peran atau kategori'],
      ['s', 'ganti server patch atau urutan statistik'],
      ['r', 'ganti rank data atau muat ulang'],
      ['', 'Media langsung'],
      ['m', 'buka daftar URL media halaman ini'],
      ['y', 'salin URL terpilih ke papan klip'],
      ['o', 'buka URL atau halaman di browser'],
      ['', 'Lainnya'],
      ['?', 'tutup atau buka bantuan ini'],
      ['^C', 'keluar dari aplikasi'],
    ];
  }

  renderFrame(cols, rows) {
    const sideWidth = this.sidebarWidth(cols);
    const contentWidth = this.contentWidth(cols);
    const bodyHeight = Math.max(1, rows - 3);
    const view = this.current;
    const frame = [];
    const crumb = view ? ` › ${truncate(view.title || '', Math.max(8, Math.floor(cols / 3)))}` : '';
    const left = ' ' + t.goldBright('MLBBHUB') + t.muted(crumb);
    const meta = `Patch ${this.patch ? this.patch.version : '–'}  ·  ${this.rankLabel} `;
    const leftRoom = Math.max(8, cols - width(meta) - 2);
    frame.push(cutAnsi(pad(cutAnsi(left, leftRoom), leftRoom) + t.muted(meta), cols));
    frame.push(t.divider('─'.repeat(cols)));

    const sideLines = sideWidth ? this.renderSidebar(sideWidth, bodyHeight) : null;
    let content = this.renderContent(contentWidth, bodyHeight);
    if (this.overlay) content = this.renderOverlay(contentWidth, bodyHeight);
    else if (!sideWidth && this.focus === 'menu') content = this.renderMenuOverlay(contentWidth, bodyHeight);
    for (let index = 0; index < bodyHeight; index += 1) {
      const side = sideLines ? sideLines[index] || '' : '';
      const body = content[index] || '';
      if (sideWidth) {
        frame.push(cutAnsi(' ' + pad(cutAnsi(side, sideWidth), sideWidth) + ' ' + body, cols));
      } else {
        frame.push(cutAnsi(' ' + body, cols));
      }
    }
    frame.push(this.renderFooter(cols));
    while (frame.length < rows) frame.push('');
    return frame.slice(0, rows);
  }

  renderSidebar(size, height) {
    const innerHeight = Math.max(1, height - 2);
    this.ensureMenuVisible(innerHeight);
    const offset = this.menuOffset || 0;
    const active = this.currentMenuId();
    const body = [];
    for (let index = offset; index < this.tokens.length && body.length < innerHeight; index += 1) {
      const token = this.tokens[index];
      if (token.group) {
        body.push(' ' + t.faint(token.group.toUpperCase()));
        continue;
      }
      const item = token.item;
      const selected = index === this.menuCursor && this.focus === 'menu';
      const isActive = item.menu === active;
      const marker = isActive ? '●' : ' ';
      const label = `${marker} ${item.label}`;
      if (selected) {
        body.push(t.paint(pad(cutAnsi(`  ${label}`, size - 4), size - 4), {
          bg: 'panelAlt',
          fg: 'goldBright',
          bold: true,
        }));
      } else if (isActive) {
        body.push('  ' + t.gold(marker + ' ') + t.text(item.label));
      } else {
        body.push('  ' + t.muted(marker + ' ') + t.muted(item.label));
      }
    }
    const more = (offset > 0 ? '↑' : '') + (offset + innerHeight < this.tokens.length ? '↓' : '');
    return framed(more ? `MENU ${more}` : 'MENU', body, size);
  }

  renderContent(size, height) {
    const view = this.current;
    if (!view) return [''];
    if (view.loading) {
      const elapsed = ((Date.now() - (view.loadStart || Date.now())) / 1000).toFixed(1);
      const lines = [];
      lines.push('');
      lines.push(center(t.goldBright(SPINNER[this.spinnerIndex] + '  Memuat ' + (view.title || 'data')), size));
      lines.push('');
      lines.push(center(t.muted('Mengambil data dari mlbbhub.com  ·  ' + elapsed + ' detik'), size));
      lines.push('');
      lines.push(center(t.faint('Cache lokal dipakai saat jaringan lambat'), size));
      return lines;
    }
    if (view.error) {
      const lines = [];
      lines.push('');
      lines.push('  ' + t.red('Data gagal dimuat.'));
      lines.push('');
      for (const line of wrap(view.error, Math.max(12, size - 6))) lines.push('  ' + t.muted(line));
      lines.push('');
      lines.push('  ' + t.goldBright('r') + t.muted(' coba lagi') + t.faint('  ·  ') + t.goldBright('esc') + t.muted(' kembali'));
      return lines;
    }
    let lines;
    try {
      lines = view.render(size, height) || [];
    } catch (error) {
      lines = ['', '  ' + t.red('Tampilan gagal dibuat.'), ''];
      for (const line of wrap(error && error.message ? error.message : String(error), Math.max(12, size - 6))) {
        lines.push('  ' + t.muted(line));
      }
      return lines;
    }
    const total = lines.length;
    view.total = total;
    const maxScroll = Math.max(0, total - height);
    view.scroll = clamp(view.scroll || 0, 0, maxScroll);
    const window = total <= height ? lines : lines.slice(view.scroll, view.scroll + height);
    return window.map((line) => cutAnsi(line, size));
  }

  renderOverlay(size, height) {
    const overlay = this.overlay;
    if (!overlay) return [];
    let panelWidth = Math.min(size, 78);
    let body = [];
    let title = overlay.title || '';
    if (overlay.type === 'ask') {
      panelWidth = Math.min(size, 66);
      const inner = panelWidth - 4;
      body.push(t.muted('Ketik lalu tekan enter.'));
      body.push('');
      body.push(t.gold('› ') + t.text(tailFit(overlay.value, inner - 2)) + t.goldBright('█'));
      body.push('');
      body.push(t.faint('enter simpan  ·  esc batal'));
    } else if (overlay.type === 'confirm') {
      panelWidth = Math.min(size, 64);
      const inner = panelWidth - 4;
      for (const line of wrap(overlay.question, inner)) body.push(t.text(line));
      body.push('');
      body.push(t.green('y') + t.muted(' atau ') + t.green('enter') + t.muted('  ya') + t.faint('  ·  ') + t.red('n') + t.muted(' atau ') + t.red('esc') + t.muted('  batal'));
    } else if (overlay.type === 'media') {
      const total = overlay.urls.length;
      const inner = panelWidth - 4;
      const listHeight = Math.max(4, Math.min(total, height - 8));
      overlay.offset = clamp(overlay.sel - Math.floor(listHeight / 2), 0, Math.max(0, total - listHeight));
      body.push(t.muted(`${total} URL langsung  ·  ↑↓ pilih`));
      body.push('');
      for (let index = overlay.offset; index < Math.min(total, overlay.offset + listHeight); index += 1) {
        const url = overlay.urls[index];
        const selected = index === overlay.sel;
        const plain = `${String(index + 1).padStart(2)}  ${truncate(url, inner - 4)}`;
        if (selected) body.push(t.paint(pad(plain, inner), { bg: 'panelAlt', fg: 'goldBright', bold: true }));
        else body.push(t.muted(plain));
      }
      body.push('');
      body.push(t.goldBright('y') + t.muted(' salin') + t.faint('  ·  ') + t.goldBright('o') + t.muted(' buka') + t.faint('  ·  ') + t.goldBright('esc') + t.muted(' tutup'));
    } else if (overlay.type === 'help') {
      panelWidth = Math.min(size, 68);
      const inner = panelWidth - 4;
      const all = this.helpRows();
      const page = Math.max(4, height - 6);
      const visible = all.slice(overlay.offset, overlay.offset + page);
      for (const [key, label] of visible) {
        if (!key && label) {
          body.push('');
          body.push(t.gold(label.toUpperCase()));
          continue;
        }
        body.push(t.goldBright(pad(key, 5)) + t.text(label));
      }
      body.push('');
      body.push(t.faint('↑↓ gulir  ·  esc tutup'));
    }
    const lines = framed(title, body, panelWidth);
    const top = Math.max(0, Math.floor((height - lines.length) / 2));
    const leftPad = Math.floor((size - panelWidth) / 2);
    const blank = ' '.repeat(Math.max(0, leftPad));
    const out = [];
    for (let index = 0; index < height; index += 1) {
      const panelLine = lines[index - top];
      out.push(panelLine === undefined ? '' : blank + panelLine);
    }
    return out;
  }

  renderMenuOverlay(size, height) {
    const panelWidth = Math.min(size, 30);
    const innerHeight = Math.max(3, height - 2);
    const innerWidth = panelWidth - 4;
    this.ensureMenuVisible(innerHeight);
    const offset = this.menuOffset || 0;
    const active = this.currentMenuId();
    const body = [];
    for (let index = offset; index < this.tokens.length && body.length < innerHeight; index += 1) {
      const token = this.tokens[index];
      if (token.group) {
        body.push(t.gold(token.group.toUpperCase()));
        continue;
      }
      const item = token.item;
      const selected = index === this.menuCursor && this.focus === 'menu';
      const marker = item.menu === active ? '●' : ' ';
      if (selected) body.push(t.paint(pad(`${marker} ${item.label}`, innerWidth), { bg: 'panelAlt', fg: 'goldBright', bold: true }));
      else body.push(t.muted(`${marker} ${item.label}`));
    }
    const panel = framed('MENU', body, panelWidth);
    const out = [];
    for (let index = 0; index < height; index += 1) {
      out.push(panel[index] === undefined ? '' : panel[index]);
    }
    return out;
  }

  renderFooter(cols) {
    let hints;
    if (this.overlay) {
      hints =
        this.overlay.type === 'ask'
          ? [['enter', 'simpan'], ['esc', 'batal']]
          : this.overlay.type === 'media'
            ? [['↑↓', 'pilih'], ['y', 'salin'], ['o', 'buka'], ['esc', 'tutup']]
            : this.overlay.type === 'confirm'
              ? [['y', 'ya'], ['n', 'batal']]
              : [['↑↓', 'gulir'], ['esc', 'tutup']];
    } else if (this.focus === 'menu') {
      hints = [['↑↓', 'pilih'], ['↵', 'buka'], ['tab', 'konten'], ['?', 'bantuan'], ['^C', 'keluar']];
    } else {
      hints = (this.current && this.current.hints ? this.current.hints() : DEFAULT_HINTS) || DEFAULT_HINTS;
      hints = hints.concat([['tab', 'menu'], ['?', 'bantuan']]);
      if (this.stack.length > 1) hints.push(['esc', 'kembali']);
      const seen = new Set();
      hints = hints.filter(([key, label]) => {
        const id = key + '\u0000' + label;
        if (seen.has(id)) return false;
        seen.add(id);
        return true;
      });
    }
    let left;
    if (this.toastState && this.toastState.until > Date.now()) {
      const tone = this.toastState.tone === 'red' ? t.red : t.green;
      left = ' ' + tone('✓ ' + this.toastState.message);
    } else {
      left = ' ' + hintLine(hints, Math.max(8, cols - 18));
    }
    const right = t.faint(' mlbbhub.com ');
    const room = Math.max(4, cols - width(right) - 1);
    return cutAnsi(pad(cutAnsi(left, room), room) + right, cols);
  }

  draw() {
    if (this.demo) return;
    const { cols, rows } = this.dimensions();
    this.term.draw(this.renderFrame(cols, rows));
  }

  quit() {
    if (this.ticker) clearInterval(this.ticker);
    this.ticker = null;
    this.term.stop();
    process.exit(0);
  }

  async demoRender(viewName, params = {}, options = {}) {
    this.demo = true;
    if (options.width) this.demoWidth = options.width;
    if (options.height) this.demoHeight = options.height;
    this.patch = options.patch || null;
    if (viewName) {
      let targetView = viewName;
      let targetParams = params;
      let menuId = options.menuId || null;
      if (!menuId) {
        for (const group of MENU) {
          const alias = group.items.find((item) => item.menu === viewName);
          if (alias) {
            targetView = alias.view;
            targetParams = { ...(alias.params || {}), ...params };
            menuId = alias.menu;
            break;
          }
        }
      }
      if (!menuId && VIEWS[targetView]) {
        for (const group of MENU) {
          const found = group.items.find((item) => {
            if (item.view !== targetView) return false;
            if (targetView !== 'reader') return true;
            return params.path && item.params && item.params.path === params.path;
          });
          if (found) {
            menuId = found.menu;
            break;
          }
        }
      }
      if (!VIEWS[targetView]) throw new Error('Layar tidak dikenal: ' + viewName);
      await this.open(targetView, targetParams, { menuId, reset: true, focus: 'content', silent: true });
    }
    const { cols, rows } = this.dimensions();
    const frame = this.renderFrame(cols, rows);
    return frame.map((line) => (this.plain ? stripAnsi(line) : line));
  }
}

function center(text, size) {
  const visible = width(text);
  if (visible >= size) return cutAnsi(text, size);
  const left = Math.floor((size - visible) / 2);
  return ' '.repeat(left) + text + ' '.repeat(size - visible - left);
}

module.exports = { App, MENU, VIEWS };
