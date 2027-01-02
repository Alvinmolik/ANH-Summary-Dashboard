// Menarik data dan menghitung alert. Hanya untuk penjadwal yang memegang ALERTS_REFRESH_SECRET.
// Belum dijadwalkan di mana pun. Mengisi riwayat: POST {"dari":"2025-01","sampai":"2025-04"}
import { cocokRahasia } from '../lib/alerts/akses.js';
import { simpanDariEnv } from '../lib/alerts/simpan.js';
import { sumberDariEnv, hariIniWib } from '../lib/alerts/sambungan.js';
import { segarkan } from '../lib/alerts/tarik.js';

export const config = { maxDuration: 300 };
const BULAN = /^20\d{2}-(0[1-9]|1[0-2])$/;

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  const env = process.env, s = simpanDariEnv(env), rahasia = env.ALERTS_REFRESH_SECRET;
  if (!s || !rahasia || rahasia.length < 32) return res.status(503).json({ ok: false, kode: 'belum_dipasang', error: 'Penarikan data alert belum dipasang' });
  if (!cocokRahasia((req.headers.authorization || '').replace(/^Bearer /, ''), rahasia)) return res.status(401).json({ ok: false, error: 'Tidak diizinkan' });
  if (req.method !== 'POST') return res.status(405).json({ ok: false, error: 'Gunakan POST' });
  const { dari, sampai } = req.body || {}, hariIni = hariIniWib();
  const isi = dari || sampai ? { dari, sampai } : null;
  if (isi && !(BULAN.test(dari || '') && BULAN.test(sampai || '') && dari <= sampai && sampai <= hariIni.slice(0, 7))) return res.status(400).json({ ok: false, error: 'dari dan sampai harus YYYY-MM' });
  try {
    const r = await segarkan(s, { ...sumberDariEnv(env), isi });
    return res.status(r.dilewati ? 409 : 200).json({ ok: !r.dilewati, ...r });
  } catch (e) {
    console.error('alerts-refresh', e.message);
    return res.status(502).json({ ok: false, error: 'Penarikan data alert gagal' });
  }
}
