// Rekomendasi berbasis aturan. Kalimatnya indikasi dan langkah cek, bukan vonis penyebab.
export const PERSPEKTIF = {
  isi: 'Isi jaring: kualitas leads, follow-up, closing', jaring: 'Jaring: channel dan proses konversi',
  mutu: 'Mutu hasil: layanan dan komplain', kapal: 'Kapal: profitabilitas dan struktur biaya',
  awak: 'Awak: disiplin, skill, kapasitas tim', lokasi: 'Lokasi: kondisi pasar dan peluang lokal',
};
const R = {
  A1: ['lokasi', 'Bandingkan sumber pesanan yang turun (referensi, repeat, iklan), lalu hubungi pelanggan lama dan mitra di kecamatan yang turun paling dalam.', 'Cek dulu apakah jumlah leads ikut turun. Kalau leads tetap, periksa closing dan stok jadwal; kalau leads turun, periksa channel.'],
  A2: ['kapal', 'Pecah penurunan omzet menjadi jumlah ekor, harga rata-rata, dan kotakan, lalu kerjakan bagian yang turunnya paling besar.', 'Cek apakah ada pesanan besar di periode pembanding yang membuat bulan itu tidak biasa.'],
  A3: ['kapal', 'Urutkan pos biaya yang naik paling besar terhadap omzet dan tunda pengeluaran yang belum mendesak sampai sebabnya jelas.', 'Cek apakah laba turun karena volume, harga jual bersih, HPP, atau biaya operasional. Jangan langsung menambah iklan.'],
  A4: ['kapal', 'Audit harga jual bersih, HPP, komposisi paket, promo, dan biaya operasional.', 'Bandingkan perubahan margin dengan perubahan volume. Kalau volume tetap, masalahnya lebih mungkin di harga atau biaya. Jangan langsung menambah iklan.'],
  A5: ['kapal', 'Hitung titik impas cabang (ekor per bulan) dan susun rencana pemulihan atau efisiensi biaya tetap dengan batas waktu.', 'Cek apakah ada biaya sekali bayar atau pencatatan yang masuk di bulan rugi.'],
  A6: ['kapal', 'Minta rincian harga beli kambing per tipe dari pemasok dan bandingkan dengan cabang terdekat.', 'HPP per tipe belum tersedia, jadi pastikan kenaikan ini bukan karena pelanggan memilih kambing yang lebih besar.'],
  A7: ['kapal', 'Tinjau biaya iklan dan biaya kirim cabang, dan batasi promo sampai kontribusi kembali positif.', 'Ini rata-rata cabang. Cek pesanan dengan jarak kirim jauh atau diskon besar satu per satu.'],
  A8: ['lokasi', 'Hitung ulang kebutuhan pesanan per minggu untuk menutup selisih, lalu sepakati target mingguan yang realistis.', 'Cek apakah target dan pola musim tahun lalu masih cocok untuk cabang ini.'],
  B1: ['jaring', 'Cek channel yang leads-nya turun paling besar dan pastikan iklan, nomor WA, dan tautan masih berfungsi.', 'Cek perubahan label atau kanal chat, karena leads tanpa kota tidak masuk hitungan cabang.'],
  B2: ['isi', 'Dengarkan ulang contoh chat yang tidak jadi pesan, lalu perbaiki respons harga dan follow-up.', 'Cek mutu leads per sumber sebelum menilai kemampuan tim.'],
  B4: ['jaring', 'Tahan kenaikan anggaran, lalu bandingkan biaya dan hasil per channel.', 'Biaya ini dari Finance dan dibagi semua pesanan, bukan hanya pesanan dari iklan. Jangan dipakai sebagai biaya per akuisisi.'],
  B6: ['jaring', 'Ingatkan tim menawarkan tester ke leads yang masih ragu, terutama Hot dan Warm.', 'Cek apakah tester tercatat dengan menu TESTER di ERP atau ada perubahan cara input.'],
  B8: ['isi', 'Jadwalkan follow-up setelah tester diterima dan catat alasan yang belum jadi pesan.', 'Cek mutu rasa dan ketepatan kirim tester, serta apakah penerimanya memang calon pelanggan aqiqah.'],
  B10: ['isi', 'Pelajari cara follow-up tester dari cabang dengan konversi lebih tinggi dan seleksi penerima tester.', 'Cek apakah pesanan lanjutan memakai nomor HP lain, sehingga tidak cocok di sistem.'],
  C6: ['mutu', 'Buka komplain satu per satu, cari titik proses yang sama, dan tetapkan satu perbaikan.', 'Pastikan isinya benar komplain sebelum menindaklanjuti tim.'],
};
export function saran(kode) {
  const [p, rekomendasi, verifikasi] = R[kode];
  return { perspektif: PERSPEKTIF[p], rekomendasi, verifikasi };
}
