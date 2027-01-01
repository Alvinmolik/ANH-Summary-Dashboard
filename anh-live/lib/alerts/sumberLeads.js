// Angka leads harian tanpa nama dan nomor HP (format dashboard Halo AI) menjadi jumlah per cabang.
// Baris: [tanggal, "CABANG,CABANG", sumber, ads, suhu, closing, bulan_fu, ambil_alih, gender, jumlah, kota_iklan]
import { namaCabang } from './sumberPesanan.js';
import { tambahHari } from './kalender.js';

const BUKAN = ['TANPA KOTA', 'LEADS LAINNYA', ''];

// `tetap` mengisi bulan yang tidak ada di `harianBaru` (bulan yang berasal dari export).
export function susunLeads(harianBaru, tetap = { rows: [] }) {
  const sampai = tambahHari(new Date(Date.parse(harianBaru.updated) + 7 * 3600000).toISOString().slice(0, 10), -1);
  const bulan = new Set(harianBaru.rows.map((r) => r[0].slice(0, 7)));
  const rows = [...harianBaru.rows, ...tetap.rows.filter((r) => !bulan.has(r[0].slice(0, 7)))].filter((r) => r[0] <= sampai);
  const harian = {};
  let tanpaCabang = 0, dari = sampai;
  for (const r of rows) {
    if (r[0] < dari) dari = r[0];
    const cabang = String(r[1] || '').split(',').map(namaCabang).filter((c) => !BUKAN.includes(c));
    if (!cabang.length || r[10]) { tanpaCabang += r[9]; continue; }
    for (const c of cabang) {
      const h = ((harian[c] ||= {})[r[0]] ||= { lead: 0, closing: 0 });
      h.lead += r[9]; h.closing += r[5] ? r[9] : 0;
      // Kolom ke-12 (opsional): 1 bila pesan dalam 30 hari sejak lead masuk.
      if (r[11] !== undefined) h.closing30 = (h.closing30 || 0) + (r[11] ? r[9] : 0);
    }
  }
  return { dari, sampai, diperbarui: harianBaru.updated, harian, tanpaCabang };
}
