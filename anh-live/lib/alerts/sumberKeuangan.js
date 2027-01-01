// Membaca isi lembar laporan Finance bulanan (array baris x kolom) menjadi angka per cabang per bulan.
import { namaCabang, TUTUP } from './sumberPesanan.js';

const BAGIAN = [[/NILAI KEUANGAN/, 'pendapatan'], [/^BIAYA AQIQ/, 'biaya'], [/^LABA AQIQ/, 'laba'], [/^PEROLEHAN EKOR/, 'ekor'], [/^OMZET KAMBING/, 'omzetKambing'], [/^HPP KAMBING/, 'hppKambing'],
  [/^LABA KOTOR/, 'labaKotor'], [/^BIAYA IKLAN/, 'iklan'], [/^BIAYA TRANSPORT/, 'transport'], [/^BIAYA PERAWATAN KENDARAAN/, 'kendaraan']];

export function angka(v) {
  if (typeof v === 'number') return Number.isFinite(v) ? v : null;
  const s = String(v ?? '').replace(/Rp|\s/gi, '');
  if (!/^-?\d{1,3}(\.\d{3})*(,\d+)?$|^-?\d+(,\d+)?$/.test(s)) return null;
  return Number(s.replace(/\./g, '').replace(',', '.'));
}
const teks = (v) => (typeof v === 'string' ? v.trim().toUpperCase() : '');

export function parseRelease(rows, tahun) {
  const out = {};
  let kunci = null, kol = 0;
  rows.forEach((r, i) => {
    const j = (r || []).findIndex((v) => teks(v) === 'JANUARI');
    if (j > 0) {
      const judul = [r[j - 1], rows[i - 1]?.[j - 1], rows[i - 2]?.[j - 1]].map(teks).find(Boolean) || '';
      kunci = BAGIAN.find(([re]) => re.test(judul))?.[1] || null; kol = j;
      return;
    }
    const nama = kunci && namaCabang(teks(r?.[kol - 1]));
    if (!nama || /^(TOTAL|RATA2|CEK|JUMLAH)/.test(nama) || TUTUP.includes(nama)) return;
    for (let m = 0; m < 12; m++) {
      const v = angka(r[kol + m]);
      if (v !== null) ((out[nama] ||= {})[`${tahun}-${String(m + 1).padStart(2, '0')}`] ||= {})[kunci] = v;
    }
  });
  return out;
}

export function parseTarget(rows, skenario, tahun) {
  const out = {};
  let aktif = false;
  for (const r of rows) {
    const n = teks(r?.[1]);
    if (n.startsWith('TARGET')) { aktif = n.includes(skenario); continue; }
    if (!aktif || !n || n === 'CABANG' || n === 'TOTAL') continue;
    const v = angka(r[4]);
    if (v > 0) out[namaCabang(n)] = { [tahun]: v };
  }
  return out;
}
