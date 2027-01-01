// Angka gabungan pesanan dari API ERP untuk satu bulan kirim: /api/pesanan?kirim=2027-01
// Dipakai public/erp-data.js. Hanya jumlah yang keluar, tidak pernah baris pesanan.
import { ambilBulan, BULAN_AWAL } from '../lib/erpAgg.js';

const DEPAN = 4; // bulan kirim terjauh setelah bulan ini

function geser(bulan, n) {
  const [y, m] = bulan.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1 + n, 1)).toISOString().slice(0, 7);
}

export function bulanJakarta(now = new Date()) {
  return new Date(now.getTime() + 7 * 3600000).toISOString().slice(0, 7);
}

export default async function handler(req, res) {
  const kirim = req.query.kirim;
  const ini = bulanJakarta();
  // Parameter lain ditolak supaya cache tidak bisa dilewati dan API ERP tidak dibanjiri.
  const sah = req.method === 'GET' && Object.keys(req.query).length === 1
    && /^20\d{2}-(0[1-9]|1[0-2])$/.test(kirim || '') && kirim >= BULAN_AWAL && kirim <= geser(ini, DEPAN);
  if (!sah) {
    res.setHeader('Cache-Control', 'no-store');
    return res.status(400).json({ ok: false, error: 'Parameter kirim harus YYYY-MM dalam rentang data' });
  }
  try {
    const data = await ambilBulan(kirim);
    const lama = kirim < geser(ini, -1);
    res.setHeader('Cache-Control', lama
      ? 's-maxage=86400, stale-while-revalidate=2592000'
      : 's-maxage=10800, stale-while-revalidate=604800');
    return res.status(200).json({ ok: true, kirim, data, generated_at: new Date().toISOString() });
  } catch (e) {
    console.error('pesanan', kirim, e.message);
    res.setHeader('Cache-Control', 'no-store');
    return res.status(502).json({ ok: false, error: 'API order belum bisa dibaca' });
  }
}
