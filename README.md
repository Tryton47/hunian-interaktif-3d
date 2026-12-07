# Haven Township — Masterplan 3D Interaktif

Landing page marketing gallery untuk kawasan perumahan premium 42 hektar di BSD, Tangerang. Bagian utamanya adalah masterplan 3D yang bisa diputar, di-zoom, dan diklik per kawasan.

## Isi kawasan

| # | Zona | Kategori |
|---|------|----------|
| 01 | Cozy Kost | Hunian sewa terkelola |
| 02 | Ruko Signature | Komersial |
| 03 | Cluster Aria | Rumah tapak |
| 04 | Cluster Terra | Rumah tapak |
| 05 | Olympic Pool | Fasilitas |
| 06 | Golf Park | Fasilitas |
| 07 | Running Trail | Fasilitas |
| 08 | Playground | Fasilitas |

## Interaksi

- **Klik kawasan di 3D**, marker, chip dock, kartu produk, atau baris fasilitas → kamera terbang ke zona dan panel detail terbuka.
- **Drag** untuk memutar, **scroll** untuk zoom (desktop), **pinch** untuk zoom (mobile). Geser vertikal di mobile tetap men-scroll halaman.
- **Siang / Sore** mengubah langit, arah matahari, kabut, dan lampu taman.
- Tombol **+ / − / ↺** untuk zoom dan kembali ke overview.
- Aktivitas kawasan: pejalan kaki, jogger, tukang kebun yang menyiram, anak-anak bermain, ayunan bergerak, dan mobil yang melintas di boulevard.
- Formulir minat otomatis terisi sesuai zona yang sedang dilihat.

## Stack

- [Vite](https://vite.dev) 6
- [Three.js](https://threejs.org) 0.169
- HTML, CSS, dan JavaScript tanpa framework UI
- Font: Instrument Serif + Inter

## Menjalankan

```bash
npm install
npm run dev      # http://127.0.0.1:5173
npm run build    # output ke dist/
npm run preview
```

## Struktur

```
index.html              markup halaman
src/main.js             kontrol UI, panel, marker, form
src/scene.js            renderer, orbit, picking, camera flight, mood
src/style.css           design system + responsive
src/township/data.js    metadata 8 zona
src/township/world.js   pembangun masterplan (geometri, jalan, fasilitas)
src/township/actors.js  aktivitas manusia dan mobil
```

## Catatan teknis

- Geometri statis digabung per material per zona sehingga draw call turun dari ~1.400 menjadi ~450.
- Bayangan diperbarui 30 fps, bukan setiap frame, agar tetap ringan saat aktor bergerak.
- Menghormati `prefers-reduced-motion`: kamera tidak terbang dan auto-rotate dimatikan.
