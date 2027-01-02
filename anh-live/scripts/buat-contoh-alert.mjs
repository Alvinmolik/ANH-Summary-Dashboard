// Membuat public/alerts-demo.json dari data KARANGAN, lewat mesin yang sama dengan server.
// Jalankan: node scripts/buat-contoh-alert.mjs
import { writeFileSync } from 'node:fs';
import { simpanMemori } from '../lib/alerts/simpan.js';
import { simpanSumber, evaluasiDanSimpan, lihat, ubahAlert } from '../lib/alerts/layanan.js';
import { tambahHari } from '../lib/alerts/kalender.js';
import { bulanKeu, deretHari } from '../test/alerts-data.js';

const AKHIR = '2026-12-20', N = (x) => `CABANG UJI ${x}`;
const area = { A: 'Area Utara', B: 'Area Utara', C: 'Area Timur', D: 'Area Timur', E: 'Area Selatan', F: 'Area Selatan', G: 'Area Barat', H: 'Area Barat' };
const cabang = Object.fromEntries(Object.entries(area).map(([k, v]) => [N(k), { area: v }]));
// Pola naik turun kecil yang selalu sama, supaya berkasnya tidak berubah tiap dibuat ulang.
const goyang = (d, n) => [0, 1, 0, -1, 1, 0, -1][(Date.parse(d) / 864e5 + n) % 7];
const keuangan = {
  A: (b) => ({ pendapatan: b >= '2026-08' ? 760e6 : 800e6, margin: b >= '2026-08' ? 0.15 : 0.21, ekor: 230 }),
  B: (b) => ({ pendapatan: b >= '2026-07' ? 120e6 : 170e6, margin: b >= '2026-07' ? -0.12 : 0.12, ekor: b >= '2026-07' ? 32 : 48 }),
  C: (b) => ({ pendapatan: b >= '2026-10' ? 210e6 : 300e6, margin: 0.19, ekor: b >= '2026-10' ? 60 : 88 }),
  D: () => ({ pendapatan: 260e6, margin: 0.2, ekor: 75 }), E: () => ({ pendapatan: 400e6, margin: 0.22, ekor: 120 }),
  F: () => ({ pendapatan: 180e6, margin: 0.18, ekor: 52 }), G: () => ({ pendapatan: 28e6, margin: 0.1, ekor: 8 }),
  H: (b) => ({ pendapatan: 240e6, margin: 0.19, ekor: 70, iklan: b >= '2026-09' ? 11e6 : 5e6 }),
};
const pesan = { A: [7, 7], B: [2, 1], C: [4, 2], D: [3, 3], E: [5, 5], F: [3, 3], G: [0, 0], H: [3, 3] };
const bulan = {}, harian = {}, testerTerima = {}, leads = {}, target = {};
for (const k in area) {
  bulan[N(k)] = bulanKeu('2025-01', '2026-11', keuangan[k]);
  target[N(k)] = { 2026: 12 * keuangan[k]('2026-01').pendapatan };
  harian[N(k)] = deretHari('2025-01-01', AKHIR, (d) => { const n = Math.max(0, pesan[k][d >= '2026-10-10' ? 1 : 0] + (pesan[k][0] > 2 ? goyang(d, 1) : 0)); return { aqiqah: n, ekor: n, omzet: n * 3e6, tester: k === 'G' ? 0 : 1 }; });
  testerTerima[N(k)] = deretHari('2026-01-01', AKHIR, (d) => (k === 'G' ? null : { penerima: 1, pesan: (Date.parse(d) / 864e5) % (k === 'D' && d >= '2026-08-20' ? 6 : 2) === 0 ? 1 : 0 }));
  leads[N(k)] = deretHari('2026-02-01', AKHIR, (d) => ({ lead: k === 'G' ? 0 : Math.max(0, pesan[k][0] * 2 - (k === 'C' && d >= '2026-11-22' ? 4 : 0) + goyang(d, 3)), closing: 1 }));
}
bulan[N('F')]['2026-11'].ekor = 0; // contoh laporan yang belum lengkap

const s = simpanMemori();
await simpanSumber(s, 'keuangan', { status: 'ok', diperbarui: '2026-12-14T02:00:00Z', bulan, target });
const mgr = { nama: 'Manajer (contoh)', peran: 'manajer' };
for (let d = '2026-10-18'; d <= AKHIR; d = tambahHari(d, 7)) {
  const sampai = tambahHari(d, -1), kini = d + 'T01:00:00.000Z';
  await simpanSumber(s, 'keuangan', { status: 'ok', diperbarui: tambahHari(d, -5) + 'T02:00:00Z', bulan, target });
  await simpanSumber(s, 'pesanan', { status: 'ok', diperbarui: kini, dari: '2025-01-01', sampai, harian, testerTerima });
  await simpanSumber(s, 'leads', { status: 'ok', diperbarui: kini, dari: '2026-02-01', sampai, harian: leads });
  const ev = await evaluasiDanSimpan(s, { hariIni: d, cabang, sekarang: kini });
  if (d === '2026-11-22') {
    const c = (await lihat(s, mgr)).catatan, id = ev.alert.find((a) => a.cabang === N('A')).id;
    await ubahAlert(s, { nama: 'Kepala cabang (contoh)', peran: 'manajer' }, id, { status: 'In Progress', versi: c[id].versi, catatan: 'Rincian biaya sedang dicek' }, '2026-11-23T03:00:00.000Z');
  }
}
const isi = { contoh: true, ...(await lihat(s, mgr)) };
if (!JSON.stringify(isi).includes('CABANG UJI')) throw new Error('data contoh tidak terbentuk');
writeFileSync(new URL('../public/alerts-demo.json', import.meta.url), JSON.stringify(isi));
console.log(isi.evaluasi.ringkasan, isi.evaluasi.alert.map((a) => `${a.id}/${a.severity}`).join(' '));
