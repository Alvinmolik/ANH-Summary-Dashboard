// Tanggal memakai teks YYYY-MM-DD dan bulan YYYY-MM, tanpa jam, supaya tidak terpengaruh zona waktu server.
const SEHARI = 86400000;
// Awal dan akhir Ramadan di Indonesia. 2027 dan 2028 perkiraan; perbarui setelah sidang isbat.
const RAMADAN = [['2024-03-12', '2024-04-09'], ['2025-03-01', '2025-03-30'], ['2026-02-19', '2026-03-20'], ['2027-02-08', '2027-03-09'], ['2028-01-28', '2028-02-26']];

export const tambahHari = (d, n) => new Date(Date.parse(d) + n * SEHARI).toISOString().slice(0, 10);
export const selisihHari = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / SEHARI);
export function geserBulan(b, n) {
  const [y, m] = b.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1 + n, 1)).toISOString().slice(0, 7);
}
export const awalBulan = (b) => b + '-01';
export const akhirBulan = (b) => tambahHari(awalBulan(geserBulan(b, 1)), -1);
export const deretBulan = (akhir, n) => Array.from({ length: n }, (_, i) => geserBulan(akhir, i - n + 1));

// Rentang `panjang` hari yang berakhir `mundur` hari sebelum `akhir`. Mundur 364 = tahun lalu di hari yang sama.
export function jendela(akhir, panjang, mundur = 0) {
  const sampai = tambahHari(akhir, -mundur);
  return { dari: tambahHari(sampai, 1 - panjang), sampai };
}
export function bulanTutup(hariIni, tanggalClosing) {
  return geserBulan(hariIni.slice(0, 7), Number(hariIni.slice(8)) >= tanggalClosing ? -1 : -2);
}
const irisan = (w) => RAMADAN.reduce((n, [a, b]) => {
  const x = w.dari > a ? w.dari : a, y = w.sampai < b ? w.sampai : b;
  return x <= y ? n + selisihHari(x, y) + 1 : n;
}, 0);
// Selisih jumlah hari Ramadan di dua periode. Besar = perbandingan terganggu musim.
export const lebaranBeda = (a, b) => Math.abs(irisan(a) - irisan(b));
