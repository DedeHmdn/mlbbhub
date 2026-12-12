# MLBBHub

Portal Mobile Legends: Bang Bang yang berjalan penuh di terminal. Semua data diambil langsung dari [mlbbhub.com](https://mlbbhub.com/) — hero, build, counter, statistik, item, emblem, battle spell, patch notes, panduan, artikel, lore, media, sampai leaderboard dan MPL.

Tanpa dependensi. Cukup Node.js 18 atau lebih baru.

## Menjalankan

```bash
git clone https://github.com/DedeHmdn/mlbbhub.git mlbbhub
cd mlbbhub
node mlbbhub.js
```

Atau:

```bash
npm start
```

Aplikasi memakai layar penuh (alternate screen), navigasi panah, dan warna truecolor. Kalau terminal tidak mendukung warna, jalankan dengan `NO_COLOR=1`.

## Layar demo

Mencetak satu layar ke stdout tanpa membuka antarmuka penuh — berguna untuk tangkapan layar atau memeriksa data.

```bash
node mlbbhub.js --demo heroes
node mlbbhub.js --demo hero --slug aamon
node mlbbhub.js --demo items --size 120x32
node mlbbhub.js --demo mediaList --kind splash
```

Daftar layar: `home`, `heroes`, `hero`, `tiers`, `stats`, `counters`, `counterDetail`, `compare`, `builds`, `buildDetail`, `items`, `item`, `emblems`, `emblemDetail`, `talentDetail`, `spells`, `spellDetail`, `media`, `mediaList`, `mediaDetail`, `patches`, `patch`, `guides`, `guide`, `articles`, `lore`, `loreList`, `loreDetail`, `search`, `reader`, `leaderboard`, `tools`, `draft`, `settings`.

Opsi demo: `--size WxH`, `--plain`, `--slug`, `--path`, `--server`, `--patch`, `--kind`, `--name`, `--title`, `--spell`, `--query`, dan `--url`.

## Isi

**Jelajah** — Beranda dengan ringkasan meta, daftar 133 hero (tier, peran, lane, win/pick/ban), tier list per rank, counter dan matchup per hero, statistik lengkap yang bisa diurutkan, bandingkan dua hero.

**Data** — Build per hero (item, emblem, spell), katalog 104 item dengan statistik dan efek pasif, 7 emblem beserta pohon talent, 12 battle spell, dan penjelajah media dengan tujuh kategori aset.

**Bacaan** — 178 patch notes dari server original dan advanced, panduan strategi, artikel berita, serta lore hero, region, dan koleksi.

**Kompetisi** — Leaderboard 100 pemain teratas dengan negara dan skor, MPL esports, kode redeem, peran, peta, rank, kuis, dan halaman informasi situs.

**Lainnya** — Pembaca halaman bebas, alat bantu draft, dan pengaturan rank/server.

## Media langsung

Setiap detail hero, item, emblem, spell, lore, patch, panduan, dan artikel menampilkan URL asetnya. URL bisa disalin atau dibuka langsung:

- `y` menyalin URL terpilih (OSC 52 ke papan klip terminal, sekaligus menulis `url-terakhir.txt` di folder cache)
- `o` membuka URL di peramban lewat `xdg-open`
- `m` membuka lapisan media berisi semua URL pada layar tersebut

Pola URL aset:

| Aset | Pola |
| --- | --- |
| Ikon item | `https://mlbbhub.com/images/items/<slug>.webp` |
| Ikon emblem | `https://mlbbhub.com/images/emblems/<slug>.webp` |
| Ikon talent | `https://mlbbhub.com/images/talents/<slug>.webp` |
| Ikon battle spell | `https://mlbbhub.com/images/spells/<slug>.webp` |
| Portrait hero | nilai `portrait` pada `/api/search/game` — CDN `akmweb.youngjoygame.com`, path berubah tiap patch |
| Splash art hero | nilai `splashArt` pada data `"heroes"` di `/heroes` — CDN `akmweb.youngjoygame.com` |
| Thumbnail lore | nilai `thumbnail` pada data `"collections"` di `/lore` — CDN `akmweb.youngjoygame.com`, berakhiran `?w=...` |
| Gambar di halaman | `<img>` dan `<source>` di `<main>`; URL `wsrv.nl` atau `/_next/image` dibuka ke alamat aslinya lewat parameter `url` |

Kategori browser media: portrait, splash art, ikon item, ikon emblem, ikon talent, ikon spell, dan thumbnail lore. Gambar `opengraph-image` dan aset sponsor dilewati. Indeks skin hanya memuat `heroSlug`, `name`, dan `tier`; situs tidak menyediakan URL gambar skin di indeksnya. Contoh URL asli dari CDN:

```text
https://akmweb.youngjoygame.com/web/svnres/img/test/homepage_2_2_16_1235_1/100_b3a7602fe7ffd1e54bf8ea79ceadfa72.png
https://akmweb.youngjoygame.com/web/svnres/file/mlbb/homepage/100_26b1c0ec95ad9e98f81b07d6838a8652.jpg
https://akmweb.youngjoygame.com/web/admin/image/8a6050410ca62dfe93ddaf513e3daa25.jpg?w=690-388-fcef7d
```

## API dan endpoint

Aplikasi memanggil `https://mlbbhub.com` langsung tanpa server perantara. Semua respons situs di-cache di disk dan memori; saat jaringan gagal, versi lama dipakai lagi. Tabel di bawah memuat seluruh endpoint yang dipakai aplikasi; kolom parameter mencantumkan nilai yang didukung endpoint, termasuk yang dibiarkan pada nilai bawaan.

### API JSON

| Endpoint | Parameter | Isi respons | Dipakai di |
| --- | --- | --- | --- |
| `GET /api/stats` | `rank=all\|epic\|legend\|mythic\|mythical_honor\|mythical_glory` (bawaan `all`), `period=1\|3\|7\|15\|30` (bawaan `7`), `role=<Assassin\|Fighter\|Mage\|Marksman\|Support\|Tank>`, `sort=winRate\|pickRate\|banRate`, `limit=<1-500>` | `heroes[]` berisi `slug`, `winRate`, `pickRate`, `banRate`, `tier`, `winRateDelta`; ditambah `rank`, `period`, `requestedPeriod`, `available`, `lastUpdated`, `source`, `stale`, `total` | Beranda, Hero, Tier List, Statistik, Counter, Bandingkan, Build, Draft, Media |
| `GET /api/game-data/stats-matchups` | — | Objek dengan kunci slug hero; tiap nilai `{ strong: [{ slug, advantagePp }], weak: [{ slug, advantagePp }] }`. `strong` = hero yang dikalahkan hero ini, `weak` = hero yang mengalahkannya. `advantagePp` dalam poin persentase | Detail hero, Counter, Draft |
| `GET /api/patch-label` | — | `{ version, date }` patch yang sedang ditampilkan situs | Header aplikasi, Beranda |
| `GET /api/search/game` | — | `version` dan indeks `heroes`, `items`, `emblems`, `talents`, `spells`, `skins`, `loreHeroes`, `loreRegions`, `loreCollections` (rincian di bawah) | Pencarian, portrait hero, indeks skin, lore, nama item dan talent |
| `GET /api/search/content` | — | `version`, `guides[]` (`slug`, `title`, `subtitle`, `category`), `patches[]` (`server`, `version`, `date`) | Daftar patch, daftar panduan, pencarian |

Isi `/api/search/game` per Desember 2026: 133 hero, 104 item, 7 emblem, 26 talent, 12 spell, 1.080 skin, 94 cerita hero, 5 wilayah, dan 110 koleksi lore. Field tiap larik:

| Larik | Field |
| --- | --- |
| `heroes` | `slug`, `name`, `title`, `roles[]`, `lanes[]`, `specialties[]`, `portrait` |
| `items` | `slug`, `name`, `categories[]`, `cost`, `aliases[]` |
| `emblems` | `slug`, `name`, `iconUrl` |
| `talents` | `slug`, `name`, `iconUrl`, `emblemSlug`, `emblemNames[]` |
| `spells` | `slug`, `name`, `iconUrl` |
| `skins` | `heroSlug`, `name`, `tier` (tanpa URL gambar) |
| `loreHeroes` | `urlName`, `name`, `title`, `heroSlug` |
| `loreRegions` | `slug`, `name` |
| `loreCollections` | `id`, `title`, `heroName`, `type` |

`/api/search/content` memuat 8 panduan dan 178 patch pada tanggal yang sama. Nilai `patches[].server` adalah `original` atau `advanced`.

### Halaman data

Halaman di bawah diambil sebagai HTML. Data utama dibaca dari payload React Server Components (`self.__next_f.push`), JSON-LD, atau `<main>`, lalu diubah menjadi blok teks dan URL media.

| Endpoint | Data yang diambil | Dipakai di |
| --- | --- | --- |
| `GET /heroes` | Larik `"heroes":[` berisi `id`, `slug`, `name`, `title`, `role[]`, `tier`, `releaseYear`, `winRate`, `pickRate`, `banRate`, `splashArt`, `lane[]`, `difficulty`, `specialty[]` | Daftar hero, Tier List, Statistik, Counter, Bandingkan, Build, Draft, Media |
| `GET /heroes/<slug>` | JSON-LD `Article`, `HowTo`, `FAQPage`; blok `<main>`; gambar halaman. Counter diambil dari API matchup, skin dari indeks pencarian | Detail hero |
| `GET /builds/<slug>` | Larik `"cards":[` berulang berisi kartu build | Detail build |
| `GET /items` | Larik `"items":[` berisi `slug`, `name`, `categories[]`, `tier`, `shortTag`, `cost`, `stats`, `ability`, `searchText` | Katalog item |
| `GET /items/<slug>` | JSON-LD, blok `<main>`, gambar; ikon dari pola `images/items` | Detail item |
| `GET /emblems` | Larik `"emblems":[` berisi `slug`, `name`, `iconUrl`, `attributes[]`, `standardTalents[]`, `coreTalents[]`, `recommendedLoadout`, `recommendedFor`, `whenToPick`, `intro` | Daftar emblem dan talent |
| `GET /emblems/<slug>` | Blok `<main>` dan gambar | Detail emblem |
| `GET /spells` | Larik `"spells":[` berisi `slug`, `name`, `iconUrl`, `cooldown`, `cooldownSeconds`, `unlockLevel`, `effect`, `effectFull`, `description`, `recommendedRoles[]` | Daftar dan detail spell |
| `GET /guides` | Larik `"guides":[` berisi `slug`, `title`, `subtitle`, `category`, `difficulty`, `readTime`, `sectionCount`, `tipCount` | Daftar panduan |
| `GET /guides/<slug>` | Blok `<main>` dan gambar | Isi panduan |
| `GET /articles` | Anchor `/articles/<slug>`, `<time>`, dan label kategori | Daftar artikel |
| `GET /articles/<slug>` | Blok `<main>` dan gambar | Isi artikel |
| `GET /lore` | Larik `"collections":[` berisi `id`, `type`, `title`, `heroName`, `thumbnail`, `pageCount` | Beranda lore, browser media lore |
| `GET /lore/heroes` | Anchor `/lore/heroes/<urlName>` | Daftar cerita hero |
| `GET /lore/heroes/<urlName>` | Blok `<main>` dan gambar | Cerita hero |
| `GET /lore/regions` | Anchor `/lore/regions/<slug>` | Daftar wilayah |
| `GET /lore/regions/<slug>` | Blok `<main>` dan gambar | Isi wilayah |
| `GET /lore/collections/<id>` | Blok `<main>` dan gambar, termasuk panel komik | Koleksi lore |
| `GET /patch-notes/<server>/<version>` | Blok `<main>` dan gambar; `server` = `original` atau `advanced` | Detail patch |
| `GET /leaderboard` | Tabel HTML: peringkat, negara, nama pemain, bintang, perubahan | Leaderboard |
| `GET /counter/<slug>` | Halaman counter situs; dibuka di peramban lewat `o`, bukan diambil | Handoff peramban |

Catatan rute: `/spells/<slug>` tidak ada (404); detail spell dibentuk dari objek di `/spells`. `/skins` dan `/heroes/<slug>/skins` juga 404; daftar skin diambil dari `/api/search/game`. Semua rute di atas memakai locale default situs; varian `/id`, `/th`, `/ph`, `/pt`, `/es`, `/ru`, `/tr`, dan `/zh` tidak dipakai.

### Halaman bacaan dan alat

Halaman berikut diambil lewat pembaca umum (`pageReader`), diubah dari `<main>` menjadi blok teks, dan menampilkan media langsung bila ada:

- `/matchups` — matchup dan counter hero
- `/mpl` — jadwal dan informasi MPL Esports
- `/roles` — penjelasan peran hero
- `/map` — peta Land of Dawn
- `/ranks` — daftar rank dan aturan bintang
- `/quiz` — kuis Mobile Legends
- `/redeem-codes` — kode redeem aktif
- `/about`, `/contact`, `/privacy`, `/terms`, `/changelog`, `/network` — halaman informasi situs

Alat yang dibuka sebagai bacaan: `/build-simulator`, `/damage-calculator`, `/draft-simulator`, `/lineup-maker`, `/strategy-planner`, `/tier-list-maker`, `/retribution-simulator`, `/account-value`, `/win-rate-calculator`, dan `/server-time`.

### Cache dan masa berlaku

| Sumber | Masa berlaku |
| --- | --- |
| `/api/stats` | 4 menit |
| `/api/game-data/stats-matchups` | 20 menit |
| `/api/patch-label` | 30 menit |
| `/api/search/game`, `/api/search/content` | 6 jam |
| `/heroes` | 30 menit |
| `/heroes/<slug>`, `/builds/<slug>` | 20 menit |
| `/items`, `/items/<slug>`, `/emblems`, `/emblems/<slug>`, `/spells`, `/guides`, `/guides/<slug>`, `/patch-notes/...`, `/lore...`, `/leaderboard`, `/articles` | 60 menit |
| Halaman bacaan dan alat | 30 menit |

Respons kedaluwarsa tetap dipakai saat permintaan baru gagal.

## Pintasan

| Tombol | Fungsi |
| --- | --- |
| `↑` `↓` | pindah baris |
| `←` `→` | pindah kolom atau halaman |
| `↵` | buka |
| `tab` | pindah fokus menu ↔ konten |
| `1`–`6` | lompat ke grup menu |
| `/` | cari |
| `?` | bantuan |
| `esc` | kembali |
| `^C` | keluar |

Pencarian memakai indeks situs: hero, item, emblem, talent, spell, skin, lore, dan patch.

## Cache

Data disimpan di `~/.cache/mlbbhub` (bisa diubah lewat `MLBBHUB_CACHE`). Pengaturan rank dan preferensi ada di `config.json` pada folder yang sama. Masa berlaku tiap sumber tercantum di bagian API dan endpoint.

Hapus folder cache untuk memuat ulang seluruh data dari awal.

## Struktur

```
mlbbhub.js        titik masuk dan pemroses argumen
src/app.js        seluruh layar, menu, dan tata letak
src/data.js       pengambil dan pengurai data mlbbhub.com
src/net.js        permintaan HTTP dengan cache disk dan memori
src/htmltext.js   pengubah HTML menjadi blok teks dan media
src/term.js       siklus layar terminal dan tombol
src/text.js       bantuan lebar, bungkus, dan potong teks
src/theme.js      palet warna dan pewarnaan
```

Data milik mlbbhub.com dan Moonton. Proyek ini hanya antarmuka terminal untuk konten publik mereka.
