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

- **Klik kawasan di 3D**, salah satu dari delapan titik di masterplan, kartu produk, atau baris fasilitas → kamera terbang ke zona dan panel detail terbuka.
- **Drag** untuk memutar, **scroll** untuk zoom (desktop), **pinch** untuk zoom (mobile). Geser vertikal di mobile tetap men-scroll halaman.
- **Siang / Sore** mengubah langit, arah matahari, kabut, dan lampu taman.
- Tombol **+ / − / ↺** untuk zoom dan kembali ke overview.
- Aktivitas kawasan: pejalan kaki, jogger, tukang kebun yang menyiram, anak-anak bermain, ayunan bergerak, burung yang mengitari kawasan, dan mobil yang melintas di jalan.
- Formulir minat otomatis terisi sesuai zona yang sedang dilihat.

## Rasa gerak

- Kamera memakai orbit yang di-damping: input mengisi nilai tujuan, lalu posisi kamera menyusul dengan easing yang sama di 30 maupun 144 fps. Drag, pinch, dan tombol zoom berhenti mulus tanpa lompatan.
- Perpindahan zona dan reset menempuh busur kuadrat yang terangkat, dengan durasi mengikuti jarak. Penerbangan yang diinterupsi menyerahkan pose kamera apa adanya.
- Saat idle, auto-rotate masuk dan keluar perlahan, dan loader menyerahkan layar ke satu sapuan pembuka.
- Langkah kaki dihitung dari jarak tempuh, bukan waktu, sehingga tidak ada kaki yang meluncur. Badan condong saat berbelok, jogger membawa lean ke depan, anak-anak melompat kecil.
- Mobil mengikuti loop jalan dengan sudut membulat, menghadap arah laju, melambat sebelum tikungan, dan bergoyang halus di suspensi.
- Air kolam, danau, dan fountain bergerak pelan; lampu taman berkedip lembut saat sore.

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
src/scene.js            renderer, orbit ter-damping, picking, camera flight, mood
src/style.css           design system + responsive
src/township/data.js    metadata 8 zona
src/township/world.js   pembangun masterplan (geometri, jalan, fasilitas)
src/township/actors.js  aktivitas manusia, burung, dan mobil
```

## Catatan teknis

- Geometri statis digabung per material per zona sehingga draw call turun dari ~1.400 menjadi ~450, dengan sekitar 58 ribu triangle.
- Bayangan diperbarui 30 fps, bukan setiap frame, agar tetap ringan saat aktor bergerak.
- Semua animasi memakai delta time yang dibatasi, jadi tetap stabil saat frame rate turun.
- Menghormati `prefers-reduced-motion`: kamera tidak terbang, sapuan pembuka dilewati, dan auto-rotate dimatikan.
