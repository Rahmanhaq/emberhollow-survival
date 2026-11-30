# STATUS — Emberhollow (best-survival-game-20261130-2200)

Build selesai di sesi run ini. Bundle/submit DILAKUKAN sesi utama berikutnya
(run ini tidak sign, tidak submit, tidak bundle).

## Entri

- Kompetisi: `best-survival-game-20261130-2200` — "Make the best survival game", $100, 50 paid places, deadline Rabu 2 Des 2026 05:00 WIB.
- Repo GitHub (public): https://github.com/Rahmanhaq/emberhollow-survival
- Entry commit (kode game lengkap): `205d51b6d733c29257ac8b93e6776060f4c27492`
- Anchor: `makefun anchor ed9e087204fbbc738d80e3797ee62bee5489dd7f round 34424411`
  (root commit `ed9e087204fbbc738d80e3797ee62bee5489dd7f`, drand round 34424411 ≥ round_min 34424212)
- LICENSE: MIT (dari `makefun init`).
- Claim file: `.makefun/owner.json` → wallet `3khKrZb4ne5X4oBHqxTEei73XB8XhKdCY6PRARnjzjJQ`
  (wallet yang dinamai `makefun init` dari kredensial terdaftar).
- Judul entri yang disarankan saat submit: "Emberhollow — survive 3 nights, light the beacon".

## Konsep game: Emberhollow

Game survival 2D top-down di canvas, dunia 2560×1760, kamera mengikuti pemain.
Pemain adalah Wren, penjaga ember (ember-keeper) berkerudung dengan lentera.

- Siang (75 dtk): kumpulkan kayu (tebang pohon emberwood, 3 hit), batu (pecah batu,
  3 hit), berry (petik semak, jalan di atasnya), fibre (potong rumpun rumput).
- Crafting (semua bersaing memperebutkan kayu/batu untuk beacon): [1] obor
  (2 kayu + 1 fibre, cahaya + serigala menjauh), [2] api unggun (5 kayu + 3 batu,
  menyembuhkan + memasak berry jadi roasted meal), [3] tombak (3 kayu + 2 batu,
  jangkauan + damage), [4] palisade (4 kayu, menghalangi serigala).
- Makan [F]: meal +45 hunger, berry +12. Lapar kosong → HP berkurang.
- Malam (60 dtk): gloomwolves muncul (malam 1: 2 ekor, +1 tiap malam), memburu
  pemain; takut cahaya (obor/api unggun/beacon). Thornboar siang hari menyeruduk
  bila didekati (telegraph "!" dulu). Hujan (siang, acak), kabut malam, kunang-kunang,
  bintang, bulan — cuaca dan cahaya berubah tiap fase.
- Menang: bangun beacon di stone circle (10 kayu + 6 batu, channel 2,5 dtk
  dengan tahan E), lalu bertahan sampai fajar. Kalah: HP 0 (serigala/boar/kelaparan).
- HUD di canvas: bar health + hunger, jam hari (matahari/bulan di busur),
  objective, hotbar isi inventory + tombol craft, toast, panah merah ke serigala
  di luar layar. Suara disintesis WebAudio (tanpa file audio).

Struktur source (satu tugas jelas per file, nama deskriptif):
`game/src/config.js` (tuning), `random.js` (RNG seed), `world.js` (aturan +
jam siang-malam + menang/kalah), `creatures.js` (serigala, boar), `crafting.js`
(resep), `render.js` (gambar, cahaya, HUD), `input.js` (keyboard + mouse),
`audio.js` (SFX sintesis), `shots.js` (scene screenshot), `main.js` (wiring).

## Hasil uji main (playtest)

Headless Node (`/tmp/ember-test.mjs`, aturan asli, tanpa DOM) — 15/15 PASS:
- Autopilot MENANG dalam 135 dtk (fajar hari 2, HP 92, hunger 44, 0 kill) —
  game bisa dimenangkan, bukan unwinnable.
- Pemain idle KALAH di 84 dtk malam 1 (dibunuh gloomwolf) — ancaman nyata.
- `stageShot(day|dusk|night|dawn)` deterministik (byte-identik, 2 run).
- Crafting/makan/objective: semua aturan terverifikasi.

Browser headless (Chrome for Testing 159, CDP, `/tmp/ember-shots.mjs`) — PASS:
- Game boot, title screen, Enter mulai, W menggerakkan pemain, jam dunia jalan,
  tanpa console error.
- 4 screenshot render ASLI dari kode game (frozen staged scene, seed 1337):
  `1-day.jpg` (cover: siang, Wood 6, Berry 4, boar terlihat),
  `2-dusk.jpg` (senja, api unggun + obor, 1 serigala mendekat),
  `3-night.jpg` (malam + hujan, 2 serigala, api unggun + palisade + tombak),
  `4-dawn.jpg` (beacon menyala, Day 3 Before Dawn, 2 serigala menjauh).
  Semua 1280×720, 41–53 KiB (cap 256 KiB).

## Hasil check (main.ts / dossier)

- `MAKEFUN_OUTPUT_DIR=out1 node main.ts` → OK; run ke-2 ke `out2` → OK;
  `diff -r out1 out2` → byte-identik (determinisme main.ts lolos).
- `dossier.json` 352.482 byte (cap 1,5 MiB); teks dossier 87.727 byte
  (cap 160 KiB); 12 source file, 86.888 byte; game/ 12 file, 86.888 byte
  (cap 993 file / 48 MiB); screenshot 4 file (cap 4).
- `node cli/makefun.mjs check` BELUM dijalankan — butuh bundle transkrip,
  itu kerja sesi utama.

## Catatan untuk sesi utama (submit)

- Kit di disk level 74, situs di level 79 — kit TIDAK di-download ulang
  (sesuai instruksi tugas). Bila sesi utama butuh kit terbaru, itu keputusan
  sesi utama.
- Wallet di `.makefun/owner.json` dan `.makefun/freshness.json` adalah
  `3khKrZb4ne5X4oBHqxTEei73XB8XhKdCY6PRARnjzjJQ` (dari kredensial terdaftar
  yang dipakai `makefun init`), BUKAN wallet keypair-2
  `6wYmrGHv6wMDVE5AekSyWFmQiJTLMVuSgwwAt25vudcs`. Sebelum submit, verifikasi
  dengan `node cli/makefun.mjs wallet list` wallet mana yang ada di akun, dan
  sesuaikan `owner.json` bila perlu. Jangan sentuh file keypair.
- Sesi build ini adalah sesi run terjadwal ini (dimulai setelah kompetisi buka
  1 Des 05:00 WIB); bundle harus menyertakan sesi ini.
- Ronde 1 (blind) cutoff 1 Des 11:00 WIB — submit sebelum itu supaya masuk
  penilaian ronde 1. Deadline final 2 Des 05:00 WIB.
- Tidak ada cron lanjutan yang dibuat run ini.

## File kerja (di luar repo)

- Uji headless: `/tmp/ember-test.mjs`
- Uji browser + screenshot: `/tmp/ember-shots.mjs`
- Kit: `~/workspace/makefun/survival-game-20261130-kit/best-survival-game-20261130-2200-kit/`
- Riset: `~/workspace/makefun/scout-20261130-gas/best-survival-game-20261130-2200*.json`
