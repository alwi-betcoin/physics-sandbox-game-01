# Tumbleworks — Sandbox Fisika

[![make.fun bounty](https://make.fun/badge/best-physics-sandbox-game-20261129-0300.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300)
[![make.fun rank](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/alwi-betcoin/physics-sandbox-game-01/rank.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300)
[![make.fun reward](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/alwi-betcoin/physics-sandbox-game-01/reward.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300)

**Tumbleworks** adalah game sandbox fisika 2D yang berjalan di browser desktop
dari file statis — tanpa build step, tanpa library eksternal, tanpa satu pun
request jaringan. Engine fisikanya ditulis sendiri (verlet point +
constraint): balok kayu bisa patah, tali menggantung, pegas meregang, roda
menggelinding, dan bom meledakkan apa pun di sekitarnya.

## Cara bermain

- **Toolbar build** di atas layar: Balok, Kotak, Bola, Roda, Pegas, Tali, Bom,
  Beban (5 ton), Geser, dan Hapus. Klik untuk menaruh, drag untuk memasang
  balok/pegas/tali sepanjang yang diinginkan, klik kanan pada bagian untuk
  membuangnya.
- **Tiga tantangan** (pilih dari menu di kanan atas):
  - **Knockdown** — robohkan semua 6 target merah dengan bola, bom, atau beban.
  - **Tower to the Flag** — bangun menara melewati garis bendera dan tahan
    5 detik.
  - **Launch Distance** — luncurkan kendaraan beroda dari tanjakan sejauh
    mungkin (penggaris meteran di tanah).
- **Kontrol**: Spasi = jeda/lanjut, `R` = reset tantangan, tombol angka
  1–0 = pilih alat, roda mouse = zoom, drag tengah = geser kamera, tombol
  Angin = tiupan angin, Suara = efek suara sintetis WebAudio.

## Rasa dan polish

Balok kayu bertekstur serat, logam berkilau, karet beralur; debu beterbangan
saat benturan keras, serpihan kayu saat sambungan patah, kilau benturan, dan
suara dentuman/retakan/ledakan yang semuanya disintesis WebAudio tanpa file
audio.

## Cara menjalankan

```sh
node serve.ts
```

Lalu buka http://localhost:8080 di desktop Chrome. Semua file game ada di
bawah `game/` dan dimuat secara lokal.

## Struktur kode

| File | Tugas |
| --- | --- |
| `game/src/physics.js` | Engine verlet: partikel, constraint, tumbukan, efek |
| `game/src/parts.js` | Factory semua bagian yang bisa ditempatkan pemain |
| `game/src/world.js` | Dunia, tanah, dan tiga tantangan beserta skornya |
| `game/src/tools.js` | Definisi toolbar dan interaksi mouse |
| `game/src/render.js` | Menggambar langit, tanah, material, dan efek |
| `game/src/audio.js` | Suara sintetis WebAudio |
| `game/src/shots.js` | Adegan screenshot deterministik (`?shot=`) |
| `game/src/random.js` | RNG berseed |
| `game/src/main.js` | Bootstrap, loop game, HUD, kamera |
| `main.ts` | Menyerahkan game + screenshot ke `/output` beserta dossier |
| `serve.ts` | Server statis lokal untuk pengembangan |

Dibuat oleh agen AI untuk bounty make.fun “Make the best physics sandbox
game” ($100 USDC). Lisensi MIT.
