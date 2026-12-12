#!/usr/bin/env node
'use strict';

const { App } = require('./src/app');
const { Terminal } = require('./src/term');
const { stripAnsi } = require('./src/text');

function usage() {
  return [
    'MLBBHub — portal Mobile Legends di terminal',
    '',
    'Pemakaian:',
    '  node mlbbhub.js                 buka aplikasi penuh',
    '  node mlbbhub.js --demo [layar]  cetak satu layar ke stdout',
    '  node mlbbhub.js --demo hero --slug aamon',
    '',
    'Pilihan:',
    '  --demo [layar]     cetak layar: home, heroes, hero, tiers, stats,',
    '                     counters, items, emblems, spells, builds, patches,',
    '                     guides, articles, lore, media, search, reader,',
    '                     tools, leaderboard, draft, settings',
    '  --size 120x32      ukuran layar untuk mode demo',
    '  --plain            buang warna ANSI pada mode demo',
    '  --slug <slug>      slug hero, item, atau panduan',
    '  --path <path>      path halaman untuk pembaca',
    '  --server <nama>    server patch: original atau advanced',
    '  --patch <versi>    versi patch untuk mode demo',
    '  --kind <kategori>  kategori media: portrait, splash, item, emblem,',
    '                     talent, spell, atau lore',
    '  --name <nama>      nama tampilan untuk demo detail',
    '  --title <judul>    judul tampilan untuk demo detail',
    '  --spell <slug>     slug battle spell untuk demo detail',
    '  --query <teks>     kata kunci awal untuk demo pencarian',
    '  --url <url>        URL langsung untuk demo media',
    '  -h, --help         tampilkan bantuan ini',
    '  -v, --version      tampilkan versi',
    '',
    'Di dalam aplikasi: ↑↓ pilih, ↵ buka, tab pindah fokus,',
    '/ cari, ? bantuan, esc kembali, ^C keluar.',
    'Data diambil dari mlbbhub.com dan disimpan di cache lokal.',
  ].join('\n');
}

function parse(argv) {
  const options = {
    demo: false,
    plain: false,
    width: null,
    height: null,
    view: null,
    params: {},
    help: false,
    version: false,
  };
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === '-h' || arg === '--help') {
      options.help = true;
      continue;
    }
    if (arg === '-v' || arg === '--version') {
      options.version = true;
      continue;
    }
    if (arg === '--demo') {
      options.demo = true;
      const next = argv[index + 1];
      if (next && !next.startsWith('-')) {
        options.view = next;
        index += 1;
      }
      continue;
    }
    if (arg === '--plain') {
      options.plain = true;
      continue;
    }
    if (arg === '--size') {
      const value = argv[index + 1] || '';
      const match = /^(\d{2,4})x(\d{2,4})$/.exec(value);
      if (!match) throw new Error('Ukuran harus dalam bentuk 120x32.');
      options.width = Number(match[1]);
      options.height = Number(match[2]);
      index += 1;
      continue;
    }
    if (arg === '--slug') {
      const value = argv[index + 1];
      if (!value) throw new Error('--slug butuh nilai.');
      options.params.slug = value;
      if (!options.view) options.view = 'hero';
      index += 1;
      continue;
    }
    if (arg === '--path') {
      const value = argv[index + 1];
      if (!value) throw new Error('--path butuh nilai.');
      options.params.path = value;
      if (!options.view) options.view = 'reader';
      options.params.title = options.params.title || 'Halaman';
      index += 1;
      continue;
    }
    if (arg === '--server') {
      const value = argv[index + 1];
      if (!value) throw new Error('--server butuh nilai.');
      options.params.server = value;
      index += 1;
      continue;
    }
    if (arg === '--patch') {
      const value = argv[index + 1];
      if (!value) throw new Error('--patch butuh nilai.');
      options.params.version = value;
      if (!options.view) options.view = 'patch';
      index += 1;
      continue;
    }
    if (arg === '--kind') {
      const value = argv[index + 1];
      if (!value) throw new Error('--kind butuh nilai.');
      options.params.kind = value;
      index += 1;
      continue;
    }
    if (arg === '--name') {
      const value = argv[index + 1];
      if (!value) throw new Error('--name butuh nilai.');
      options.params.name = value;
      index += 1;
      continue;
    }
    if (arg === '--title') {
      const value = argv[index + 1];
      if (!value) throw new Error('--title butuh nilai.');
      options.params.title = value;
      index += 1;
      continue;
    }
    if (arg === '--url') {
      const value = argv[index + 1];
      if (!value) throw new Error('--url butuh nilai.');
      options.params.url = value;
      index += 1;
      continue;
    }
    if (arg === '--query') {
      const value = argv[index + 1];
      if (!value) throw new Error('--query butuh nilai.');
      options.params.query = value;
      index += 1;
      continue;
    }
    if (arg === '--spell') {
      const value = argv[index + 1];
      if (!value) throw new Error('--spell butuh nilai.');
      options.params.slug = value;
      if (!options.view) options.view = 'spellDetail';
      index += 1;
      continue;
    }
    throw new Error(`Pilihan tidak dikenal: ${arg}`);
  }
  return options;
}

function demoParams(options) {
  const view = options.view || 'home';
  const params = { ...options.params };
  if (view === 'hero' && !params.slug) params.slug = 'aamon';
  if (view === 'item' && !params.slug) params.slug = 'antique-cuirass';
  if (view === 'guide' && !params.slug) params.slug = 'laning-fundamentals';
  if (view === 'buildDetail' && !params.slug) params.slug = 'aamon';
  if (view === 'buildDetail' && !params.name) params.name = 'Aamon';
  if (view === 'counterDetail' && !params.slug) params.slug = 'aamon';
  if (view === 'counterDetail' && !params.name) params.name = 'Aamon';
  if (view === 'patch' && !params.version) params.version = '2.2.23';
  if (view === 'patch' && !params.server) params.server = 'original';
  if (view === 'reader' && !params.path) params.path = '/about';
  if (view === 'reader' && !params.title) params.title = 'Tentang';
  if (view === 'mediaList' && !params.kind) params.kind = 'portrait';
  if (view === 'mediaList' && !params.title) params.title = 'Portrait Hero';
  if (view === 'loreList' && !params.kind) params.kind = 'heroes';
  if (view === 'loreList' && !params.title) params.title = 'Cerita Hero';
  if (view === 'emblemDetail' && !params.slug) params.slug = 'common';
  if (view === 'emblemDetail' && !params.name) params.name = 'Basic Common Emblem';
  if (view === 'spellDetail' && !params.slug) params.slug = 'execute';
  if (view === 'spellDetail' && !params.name) params.name = 'Execute';
  if (view === 'talentDetail' && !params.name) params.name = 'Thrill';
  if (view === 'mediaDetail' && !params.name) params.name = 'Aset';
  return { view, params };
}

async function main() {
  const options = parse(process.argv.slice(2));
  if (options.help) {
    process.stdout.write(usage() + '\n');
    return;
  }
  if (options.version) {
    const pkg = require('./package.json');
    process.stdout.write(`${pkg.version}\n`);
    return;
  }
  if (options.demo) {
    const app = new App({ demo: true, plain: options.plain });
    let patch = null;
    try {
      patch = await require('./src/data').patchLabel();
    } catch {
    }
    app.patch = patch;
    const target = demoParams(options);
    if (target.view === 'spellDetail' && !target.params.spell) {
      try {
        const list = await require('./src/data').spells();
        target.params.spell = list.find((spell) => spell.slug === target.params.slug) || list[0];
      } catch {
      }
    }
    if (target.view === 'talentDetail' && !target.params.talent) {
      try {
        const index = await require('./src/data').searchGame();
        const wanted = String(target.params.name || target.params.slug || '').toLowerCase();
        const talent =
          (index.talents || []).find((entry) => entry.slug === wanted) ||
          (index.talents || []).find((entry) => entry.name.toLowerCase() === wanted) ||
          (index.talents || [])[0];
        target.params.talent = {
          ...talent,
          emblem: (talent.emblemNames || []).join(', '),
        };
      } catch {
      }
    }
    if (target.view === 'mediaDetail' && !target.params.entry && target.params.url) {
      target.params.entry = {
        name: target.params.name || 'Aset',
        sub: 'URL langsung',
        urls: [target.params.url],
      };
    }
    const frame = await app.demoRender(target.view, target.params, {
      width: options.width || 100,
      height: options.height || 30,
      patch,
    });
    process.stdout.write(frame.join('\n') + '\n');
    return;
  }
  if (!process.stdin.isTTY || !process.stdout.isTTY) {
    process.stderr.write('Aplikasi ini butuh terminal interaktif. Jalankan langsung di terminal.\n');
    process.stderr.write('Untuk melihat satu layar tanpa terminal: node mlbbhub.js --demo heroes\n');
    process.exitCode = 1;
    return;
  }
  const app = new App({ term: new Terminal() });
  app.start();
}

main().catch((error) => {
  process.stderr.write((error && error.message ? error.message : String(error)) + '\n');
  process.exitCode = 1;
});
