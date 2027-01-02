// Pembuat data dummy untuk test alert. Semua cabang dan angka karangan.
import { tambahHari, geserBulan } from '../lib/alerts/kalender.js';

export const HARI_INI = '2026-12-20';

export function deretHari(dari, sampai, isi) {
  const o = {};
  for (let d = dari; d <= sampai; d = tambahHari(d, 1)) { const v = isi(d); if (v) o[d] = v; }
  return o;
}
export function bulanKeu(dari, sampai, isi) {
  const o = {};
  for (let b = dari; b <= sampai; b = geserBulan(b, 1)) o[b] = keu(isi(b));
  return o;
}
export function keu({ pendapatan = 100e6, margin = 0.2, ekor = 40, ...x } = {}) {
  const laba = Math.round(pendapatan * margin);
  return { pendapatan, laba, biaya: pendapatan - laba, ekor, omzetKambing: pendapatan * 0.65, hppKambing: pendapatan * 0.28,
    labaKotor: pendapatan * 0.35, iklan: 2e6, transport: 2e6, kendaraan: 0, ...x };
}
const jam = HARI_INI + 'T01:00:00Z';
export function data(o = {}) {
  const sampai = tambahHari(HARI_INI, -1);
  return {
    hariIni: HARI_INI,
    cabang: { 'CONTOH A': { area: 'Area Uji' } },
    pesanan: { status: 'ok', diperbarui: jam, dari: '2025-01-01', sampai, harian: {}, testerTerima: {}, ...o.pesanan },
    keuangan: { status: 'ok', diperbarui: jam, bulan: {}, target: {}, ...o.keuangan },
    leads: { status: 'ok', diperbarui: jam, dari: '2026-02-01', sampai, harian: {}, ...o.leads },
    komplain: { status: 'ok', diperbarui: jam, dari: '2026-08-01', sampai, harian: {}, ...o.komplain },
    ...o.lain,
  };
}
export const pesananHarian = (isi) => ({ harian: { 'CONTOH A': deretHari('2025-01-01', '2026-12-19', isi) } });
export const ambil = (r, kode, cab = 'CONTOH A') => r.hasil.find((h) => h.indikator === kode && h.cabang === cab);
