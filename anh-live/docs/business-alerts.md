# Business Alert & Early Warning

Tab **Business Alerts** menilai kondisi cabang dari data yang sudah ada, lalu menampilkan alert dengan pembanding, dampak, saran, PIC, dan status tindak lanjut.

Keadaan sekarang: dashboard saja. **Tidak ada kode pengiriman** WhatsApp atau email, dan penarikan data **belum dijadwalkan**. Selama pengaturan server belum diisi, `/api/alerts` menjawab 503 dan tab hanya menawarkan contoh berisi angka karangan (`public/alerts-demo.json`).

## Alur

1. `api/alerts-refresh.js` menarik sumber (baca saja), menyimpan angka gabungan, lalu menghitung alert.
2. `lib/alerts/mesin.js` menilai semua indikator. Fungsi murni, tanpa jaringan.
3. `lib/alerts/siklus.js` menyimpan status, jejak audit, dan evaluasi ulang.
4. `api/alerts.js` melayani tab. Wajib login; PIC hanya menerima data cabangnya.

Nama dan nomor HP pelanggan hanya dipakai di memori server untuk mencocokkan tester, tidak pernah disimpan atau dikirim ke browser.

## Indikator

| Kode | Indikator | Kesiapan | Sumber | Frekuensi | Rumus | Ambang bawaan | Data yang kurang |
|---|---|---|---|---|---|---|---|
| A1 | Pesanan atau ekor turun | siap | ERP pesanan | Harian | Pesanan aqiqah 28 hari terakhir dan 28 hari sebelumnya, masing-masing dibanding 28 hari yang sama tahun lalu (geser 364 hari). Aktif bila pesanan atau ekor turun melewati ambang di kedua periode. | turunPct 20, hari 28, minBaseline 12, minSelisih 4 |  |
| A2 | Omzet bulanan turun | siap | Laporan Finance | Bulanan, setelah closing | Pendapatan Finance bulan closing terakhir dibanding bulan yang sama tahun lalu. | turunPct 15, minRp 10.000.000 |  |
| A3 | Laba turun | siap | Laporan Finance | Bulanan, setelah closing | Laba Finance 3 bulan closing terakhir dibanding 3 bulan yang sama tahun lalu, dengan batas nominal minimal. | turunPct 20, bulan 3, minRp 10.000.000 |  |
| A4 | Margin laba menurun | siap | Laporan Finance | Bulanan, setelah closing | Laba dibagi pendapatan, 3 bulan closing terakhir dibanding 3 bulan yang sama tahun lalu, selisih dalam poin persentase. Dampak = selisih margin x pendapatan sekarang. | turunPoin 2, bulan 3, minRp 5.000.000 |  |
| A5 | Rugi berturut-turut | siap | Laporan Finance | Bulanan, setelah closing | Jumlah bulan closing berturut-turut dengan laba di bawah nol. Dampak = total rugi selama deret itu. | minBulan 2, minRp 1.000.000 |  |
| A6 | HPP kambing naik (proksi) | proksi | Laporan Finance | Bulanan, setelah closing | HPP kambing per ekor naik melewati ambang DAN rasio HPP terhadap omzet kambing juga naik, 3 bulan dibanding tahun lalu. Syarat kedua menyaring perubahan komposisi kambing. | naikPct 10, naikPoinRasio 1, bulan 3, minEkor 30 | Finance hanya mencatat total HPP kambing, belum per tipe atau paket. Proksi ini paling tinggi berstatus Watch. |
| A7 | Kontribusi per ekor negatif | proksi | Laporan Finance | Bulanan, setelah closing | (Laba kotor - biaya iklan - transport - perawatan kendaraan) dibagi ekor, 3 bulan closing terakhir. | bulan 3, minEkor 10 | HPP dan biaya per pesanan belum ada, jadi hanya rata-rata cabang yang bisa dinilai. |
| A8 | Tertinggal dari target omzet | sebagian | Laporan Finance | Bulanan, setelah closing | Omzet closing sejak Januari dibanding target tahunan x porsi omzet bulan yang sama tahun lalu. | tertinggalPct 10, minRp 25.000.000 | Hanya ada target omzet tahunan 2026. Target pesanan, target laba, dan target 2027 belum ada. |
| B1 | Leads baru turun | siap | Leads Halo AI | Harian | Nomor unik leads 28 hari terakhir dibanding 28 hari sebelumnya. Riwayat belum genap setahun, jadi belum ada pembanding tahun lalu. | turunPct 20, hari 28, minBaseline 40 |  |
| B2 | Closing rate turun | menunggu kolom | Leads Halo AI | Harian | Leads yang pesan dalam 30 hari dibagi leads yang sudah genap 30 hari, dua kelompok 28 hari berurutan. | turunPoin 5, hari 28, minBaseline 60 | Data leads harian belum memuat closing dalam 30 hari (closing30). Closing yang ada tidak dibatasi waktu, sehingga leads lama selalu tampak lebih tinggi. |
| B3 | Hot leads belum di-follow-up | belum tersedia | Belum ada |  |  |  | Waktu balasan keluar terakhir, jadwal follow-up yang dijanjikan, dan SLA resmi belum ada di data yang terhubung. |
| B4 | Biaya iklan per pesanan naik | proksi | Laporan Finance + ERP pesanan | Bulanan, setelah closing | Biaya iklan Finance dibagi pesanan aqiqah di ERP, 3 bulan closing terakhir dibanding tahun lalu. | naikPct 25, bulan 3, minPesanan 15, minRp 3.000.000 | Status lunas dan spend platform per cabang belum tersedia. Dipakai biaya iklan versi Finance dibagi semua pesanan aqiqah, jadi bukan biaya per akuisisi. |
| B5 | Iklan tanpa pesanan | belum tersedia | Belum ada |  |  |  | Spend per kampanye dari Meta Ads dan Google Ads belum bisa dibaca, dan belum ada penghubung kampanye ke pesanan. |
| B6 | Permintaan tester turun | siap | ERP pesanan | Harian | Pesanan tester-only 28 hari terakhir dibanding rata-rata tiga periode 28 hari sebelumnya. | turunPct 30, hari 28, minBaseline 8 |  |
| B7 | Tester diterima belum ditindaklanjuti | belum tersedia | Belum ada |  |  |  | Waktu tester diterima ada di ERP, tetapi catatan follow-up dan jadwal follow-up resmi belum ada. |
| B8 | Konversi tester turun | siap | ERP pesanan | Harian | Penerima tester unik yang pesan aqiqah dalam 30 hari setelah diterima, dibagi penerima yang sudah genap 30 hari. 90 hari terakhir dibanding 90 hari sebelumnya. | turunPoin 5, hari 90, minPenerima 20, z 1,28 |  |
| B9 | Biaya per closing tester naik | belum tersedia | Belum ada |  |  |  | Biaya program tester belum dicatat terpisah. Memo resmi memasukkannya ke biaya marketing cabang. |
| B10 | Banyak tester, closing rendah | siap | ERP pesanan | Harian | Konversi tester cabang (90 hari, sudah genap 30 hari) dibanding gabungan cabang lain, dengan uji beda dua proporsi. | selisihPoin 10, hari 90, minPenerima 15, z 1,64 |  |
| C1 | Chat tidak direspons sesuai SLA | belum tersedia | Belum ada |  |  |  | SLA respons resmi belum ditemukan, dan waktu balas per chat belum masuk data yang terhubung. |
| C2 | Follow-up yang dijanjikan terlewat | belum tersedia | Belum ada |  |  |  | Janji follow-up hanya ada sebagai label bulan (FU), tanpa tanggal janji dan tanpa catatan pengerjaan. |
| C3 | Pelanggaran IK berulang | belum tersedia | Belum ada |  |  |  | Belum ada catatan pelanggaran IK yang terstruktur per cabang. |
| C4 | Tugas prioritas lewat deadline | belum tersedia | Belum ada |  |  |  | Belum ada sistem tugas yang terhubung. |
| C5 | Beban melampaui kapasitas | belum tersedia | Belum ada |  |  |  | Jumlah pesanan ada, tetapi kapasitas dapur dan admin per cabang belum pernah diukur. |
| C6 | Komplain serupa berulang | menunggu kolom | Survei QC | Mingguan | Jumlah komplain dengan kategori sama di satu cabang dalam 28 hari. | minKejadian 3, hari 28 | Log komplain belum punya kolom kategori yang sudah diperiksa. Dimatikan sampai kategorinya diisi. |
| C7 | Beban antar-admin timpang | belum tersedia | Belum ada |  |  |  | Nama admin ada di pesanan, tetapi jam kerja, shift, dan jumlah chat per admin belum ada. |

Ambang bawaan adalah usulan awal. Manajer bisa mengubahnya per indikator dan per cabang dari tab, dan setiap perubahan tercatat.

## Status data

Kondisi selain `aktif` dan `aman` tidak pernah menjadi alert dan tidak dianggap nol: `sampel_kecil`, `data_kurang`, `belum_closing`, `tidak_tersedia`, `data_basi`, `gagal`, `memuat`, `nonaktif`.

- Laporan Finance bulan lalu dianggap closing mulai tanggal 15 (`tanggalClosing`), dan tetap ditolak bila isinya belum lengkap. Bulan berjalan hanya ditampilkan sebagai angka sementara.
- Data basi: pesanan dan leads lebih dari 48 jam, survei 7 hari, Finance 45 hari.
- Pesanan dipisah: aqiqah, kambing lain, tester saja, Tasneem, katering, lainnya. Order ganda dihapus lewat nomor order.
- Konversi tester = penerima unik yang pesan aqiqah dalam 30 hari setelah tester **diterima**, dibagi penerima yang sudah genap 30 hari. Penerima yang belum genap ditampilkan terpisah.
- Pembanding tahun lalu digeser 364 hari supaya harinya sama. Beda jumlah hari Ramadan memberi catatan dan menurunkan kualitas.

## Severity

Skor = dampak (0-3) + lama masalah (0-2) + urgensi indikator (0-2), dikurangi 1 bila kualitas data sedang.

- Dampak disetarakan **laba per bulan** (batas Rp3 juta, Rp10 juta, Rp40 juta). Dampak omzet dikali porsi laba kotor cabang. Dampak yang tidak bisa dirupiahkan bernilai 1.
- Lama: 2 periode = 1, 4 periode atau lebih = 2.
- Warning mulai skor 3. Critical mulai skor 6 dan hanya bila kualitas data tinggi. Kualitas rendah selalu Watch.
- Satu cabang menjadi satu prioritas. Dampak antar-indikator tidak dijumlahkan karena bisa menghitung uang yang sama.

## Status dan aturan pemberitahuan

New, Acknowledged, In Progress, Resolved, Snoozed. Resolved wajib berisi tindakan dan bukti. Sistem menutup sendiri setelah 2 evaluasi aman di hari berbeda; data gagal atau basi menunda penilaian. Alert yang ditutup orang tetapi masih terjadi dibuka lagi setelah 14 hari.

Rencana pemberitahuan (`rencanaNotifikasi`) hanya dihitung, selalu `kirim: false`: Critical langsung ke PIC dan manajer, prioritas harian maksimal 3 cabang, Watch mingguan, naik ke manajer bila 48 jam belum dibaca.

## Pemasangan di server

| Variabel | Isi |
|---|---|
| `ALERTS_SECRET` | Rahasia sesi, minimal 32 karakter |
| `ALERTS_USERS` | JSON daftar akun: `nama`, `peran` (`manajer` atau `pic`), `cabang`, `sandi` (hash) |
| `KV_REST_API_URL`, `KV_REST_API_TOKEN` | Redis lewat REST untuk status dan angka gabungan |
| `ALERTS_STORE=blob`, `ALERTS_BLOB_STORE_ID` | Pengganti Redis: store Vercel Blob **privat** yang disambungkan ke proyek (Storage, Connect Project). Versi uji memakai ini, khusus lingkungan Preview |
| `ALERTS_REFRESH_SECRET` | Rahasia penjadwal, minimal 32 karakter |
| `ALERTS_FINANCE_URL`, `ALERTS_FINANCE_TOKEN` | JSON `{updated, tahunTarget, rows: {"RELEASE 2025": [[...]], "RELEASE 2026": [[...]], "TARGET": [[...]]}}` |
| `ALERTS_LEADS_URL`, `ALERTS_LEADS_TOKEN` | JSON angka leads harian tanpa nama dan nomor |
| `ALERTS_TARGET` | `REALISTIS` (bawaan) atau `OPTIMIS` |

Hash sandi: `node -e "import('./lib/alerts/akses.js').then(m=>console.log(m.hashSandi(process.argv[1])))" 'sandi'`

Pengisian pertama, berurutan dari yang paling lama, sebelum penarikan harian:

```
POST /api/alerts-refresh   Authorization: Bearer <ALERTS_REFRESH_SECRET>
{"dari":"2025-01","sampai":"2025-04"}   lalu 2025-05 s.d. 2025-08, dan seterusnya
```

Di tab Business Alerts, manajer bisa menekan **Tarik data sekarang** atau **Perbarui data**: riwayat diisi bertahap dari Januari dua tahun lalu, lalu alert dihitung. `GET /api/alerts?cek=penyimpanan` (bukan di production) menjawab apakah penyimpanan tersambung.

Setelah itu POST tanpa isi untuk penarikan harian (8 bulan kirim). Untuk uji lokal tanpa Redis: `ALERTS_STORE=memori`, tidak berlaku di production.

## Batasan

- API pesanan tidak memuat status lunas dan batal, jadi pesanan batal yang masih ada di API ikut terhitung.
- Pencocokan tester hanya lewat nomor HP. Tester tanpa waktu terima tidak dihitung.
- Biaya iklan memakai laporan Finance, bukan spend platform, dan tidak membuktikan pesanan berasal dari iklan.
- Leads tanpa kota tidak masuk cabang mana pun.
- Tanggal Ramadan 2027 dan 2028 di `kalender.js` adalah perkiraan.
- Area memakai provinsi (`wilayah.js`), bukan pembagian area resmi.

## Menambah indikator

1. Tulis test dengan data karangan di `test/alerts-mesin.test.js`.
2. Kalau sumbernya baru, tambahkan di `NAMA_SUMBER` (mesin), `SUMBER` (layanan), dan penariknya di `tarik.js`.
3. Tambahkan isi di `indikator.js`: rumus, `nilai(ctx, k)`, dan `kesiapan` yang jujur. Data yang tidak ada mengembalikan status, bukan nol.
4. Tambahkan ambang di `konfigurasi.js` dan saran di `rekomendasi.js`.
5. Jalankan `node --test`, lalu `node scripts/buat-contoh-alert.mjs`.
