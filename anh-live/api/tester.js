// Angka tester per bulan dari API ERP: /api/tester (tanpa parameter).
// Bulan sebelum MULAI_HITUNG sudah tetap di public/tester-data.json.
import { ambilBarisBulan } from '../lib/erpAgg.js';
import { hitungTester, geser } from '../lib/testerAgg.js';

export const config = { maxDuration: 300 };
const MULAI_KIRIM = '2026-10'; // lebih awal, supaya peminta tester Okt-Nov tidak terhitung lagi
const MULAI_HITUNG = '2026-12';
const DEPAN = 4; // bulan kirim terjauh setelah bulan ini

const KOLOM = ['cabang', 'nomor_order', 'tgl_pesan', 'hp1', 'hp2', 'kode_kambing', 'tambahan', 'nama_customer'];

export async function ambilTester(hariIni, opsi) {
  const ini = hariIni.slice(0, 7), rows = [];
  // Satu bulan demi satu bulan, supaya API ERP tidak dibanjiri.
  for (let b = MULAI_KIRIM; b <= geser(ini, DEPAN); b = geser(b, 1)) {
    for (const r of await ambilBarisBulan(b, opsi)) rows.push(Object.fromEntries(KOLOM.map((k) => [k, r[k]])));
  }
  return { per_tanggal: hariIni, bulan: hitungTester(rows, MULAI_HITUNG, ini) };
}

export default async function handler(req, res) {
  // Parameter ditolak supaya cache tidak bisa dilewati.
  if (req.method !== 'GET' || Object.keys(req.query).length) {
    res.setHeader('Cache-Control', 'no-store');
    return res.status(400).json({ ok: false, error: 'Endpoint ini tanpa parameter' });
  }
  try {
    const hariIni = new Date(Date.now() + 7 * 3600000).toISOString().slice(0, 10);
    const data = await ambilTester(hariIni);
    res.setHeader('Cache-Control', 's-maxage=21600, stale-while-revalidate=604800');
    return res.status(200).json({ ok: true, ...data });
  } catch (e) {
    console.error('tester', e.message);
    res.setHeader('Cache-Control', 'no-store');
    return res.status(502).json({ ok: false, error: 'API order belum bisa dibaca' });
  }
}
