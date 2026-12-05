# Prompt ChatGPT untuk aset desain

Aset gambar dibuat di ChatGPT (image generation), bukan oleh Claude. Sampai filenya ada, situs memakai ilustrasi SVG bawaan; begitu file ditaruh di `public/art/` lalu di-build ulang, situs otomatis memakainya (`lib/art.ts`).

## Cara pakai

1. Buka **satu** chat baru di ChatGPT. Kirim **Prompt 0 (gaya)** dulu, lalu prompt 1–4 di chat yang sama supaya semua gambar satu gaya.
2. Pilih ukuran persis seperti di tabel (ChatGPT mendukung 1024×1536, 1536×1024, 1024×1024).
3. Download, ganti nama sesuai tabel, taruh di folder yang disebut. PNG atau JPG sama-sama bisa; simpan sebagai JPEG kualitas ~85 supaya file < 500 KB.
4. `bun run build` (atau deploy ulang). Cek di HP: teks putih/emas harus tetap terbaca di atas gambar.

| # | File | Ukuran | Dipakai di |
| --- | --- | --- | --- |
| 1 | `public/art/hero-mobile.png` | 1024×1536 (portrait) | Latar hero beranda di HP |
| 2 | `public/art/hero-desktop.png` | 1536×1024 (landscape) | Latar hero beranda di tablet/laptop |
| 3 | `public/art/village.png` (opsional) | 1536×1024 (landscape) | Pemandangan gereja di bawah kartu. Kalau tidak ada, `hero-desktop` yang dipakai |
| 4 | `app/opengraph-image.jpg` | 1200×630 JPEG (< 300 KB) | Preview WhatsApp/IG. Generate 1536×1024, lalu crop ke 1200×630 dan simpan sebagai JPEG supaya WhatsApp mau menampilkannya |
| – | `public/art/flyer.png` atau `.jpg` | bebas (mis. 1080×1350) | Flyer ibadah dari tim (bukan generate) |

Hanya punya satu hero? Taruh salah satunya saja; dipakai untuk HP dan laptop.

---

## Prompt 0: gaya (kirim pertama, jangan minta gambar dulu)

```
I will ask you for 4 images for a Christmas service registration website. Keep ONE consistent art style across all of them:

- Style: premium semi-realistic digital painting, cinematic, soft and warm, like a high-end Christmas card. Not cartoon, not 3D render, not photo.
- Scene: a small elegant white-and-navy chapel with one tall steeple and a glowing golden cross on top, arched windows glowing warm amber from inside, standing on a snowy hill at night. A tall Christmas tree beside it with warm fairy lights and a golden star. Snow-covered pine trees around. Gentle snowfall.
- Palette (stick to it): night sky deep navy #071225 to #16294d, gold #e5bb63 and light gold #f0cd84, warm window light #ffc861, snow white-blue #dfe8f5. No purple, no red-green clashes, no neon.
- Lighting: moonless starry night, the chapel and tree are the main light sources, soft golden glow around the chapel.
- Absolutely NO text, letters, numbers, logos, watermarks or signatures anywhere. No people.

Reply "OK" and wait for my next message.
```

## Prompt 1: hero HP → `public/art/hero-mobile.png` (1024×1536)

```
Image 1 of 4. Portrait 1024x1536, same style as agreed.
Composition for a mobile website hero with text overlaid on top:
- Top 55% of the image: calm, mostly empty starry navy night sky (#071225 → #16294d) with a few soft stars and light snowfall. Keep it dark and uncluttered, no bright objects there, because white and gold headline text will sit on it.
- Bottom 45%: the glowing chapel centered, the decorated Christmas tree on the left, snowy pine trees on both sides, snowy ground at the very bottom.
- The very bottom edge fades into flat deep navy #071225 so it blends into the page.
No text, no logos, no people.
```

## Prompt 2: hero laptop → `public/art/hero-desktop.png` (1536×1024)

```
Image 2 of 4. Landscape 1536x1024, same style and same chapel and tree as image 1.
Composition for a desktop website hero with centered text overlaid:
- Upper-middle area: dark, calm starry navy sky, empty in the center where white and gold headline text will sit.
- Bottom 40%: the glowing chapel centered, the Christmas tree with fairy lights to the left of the chapel, snowy pine forest stretching to both edges, snowy ground.
- The bottom edge fades into flat deep navy #071225.
No text, no logos, no people.
```

## Prompt 3: pemandangan bawah kartu → `public/art/village.png` (1536×1024)

```
Image 3 of 4. Landscape 1536x1024, same style, same chapel and tree.
This image is shown as a wide, short strip (it gets cropped to roughly 4:1 from the bottom), so:
- Put ALL important content in the bottom 40% of the image: the chapel centered and small, the Christmas tree beside it, pine trees, snowy ground running edge to edge.
- The top 60% is plain dark navy night sky (#0b1a38) with only a few faint stars, fading smoothly so the top edge is solid #0b1a38.
No text, no logos, no people.
```

## Prompt 4: preview WhatsApp → `app/opengraph-image.png` (1536×1024)

```
Image 4 of 4. Landscape 1536x1024, same style, same chapel and tree.
This is the social share preview for the website. This one DOES have text, rendered cleanly and spelled exactly:
- Centered in the sky, elegant gold serif (like Playfair Display): "Merry Christmas"
- Below it, gold flowing script (like Great Vibes): "Rayon 1i"
- Below that, small clean white sans-serif: "Daftar Ibadah Natal · Kamis, 24 Desember 2026"
The chapel, tree and snowy pines in the bottom third. Keep a safe margin of at least 120px from every edge (the preview gets cropped to 1200x630). No other text, no logos, no people.
```

## Kalau hasilnya kurang pas

- Teks susah dibaca: "Make the top half darker and emptier, move the chapel lower."
- Terlalu ramai: "Fewer trees, more empty sky, simpler composition."
- Warna melenceng: "Match the palette exactly: navy #071225, gold #e5bb63, warm light #ffc861. Remove purple tones."
- Muncul tulisan/huruf aneh: "Remove all text and letters from the image."
