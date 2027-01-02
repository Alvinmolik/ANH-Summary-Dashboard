// Business Alert: lihat hasil, ubah status, dan atur ambang. Wajib login; PIC hanya cabangnya.
// Belum ada pengiriman pemberitahuan. Panduan: docs/business-alerts.md
import { bacaPengguna, bacaToken, buatToken } from '../lib/alerts/akses.js';
import { simpanDariEnv } from '../lib/alerts/simpan.js';
import { lihat, masuk, ubahAlert, ubahKonfig } from '../lib/alerts/layanan.js';
import { sumberDariEnv } from '../lib/alerts/sambungan.js';
import { tarikBertahap } from '../lib/alerts/tarik.js';
import { daftarCabang } from '../lib/alerts/wilayah.js';

export const config = { maxDuration: 300 };
const COOKIE = 'anh_alerts', SIFAT = 'Path=/api/alerts; HttpOnly; Secure; SameSite=Strict';

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  const tolak = (kode, error, x = {}) => res.status(kode).json({ ok: false, error, ...x });
  try {
    const env = process.env, daftar = bacaPengguna(env), s = simpanDariEnv(env);
    if (!daftar || !s) return tolak(503, 'Business Alert belum dipasang di server', { kode: 'belum_dipasang' });
    if (!['GET', 'POST'].includes(req.method)) return tolak(405, 'Metode tidak didukung');
    // Pemeriksaan pemasangan di versi uji: hanya menjawab tersambung atau tidak, tanpa isi.
    if (req.query?.cek === 'penyimpanan' && env.VERCEL_ENV !== 'production') {
      const ok = await s.ambil('alerts:konfig').then(() => true, () => false);
      return res.status(200).json({ ok: true, penyimpanan: ok ? 'tersambung' : 'gagal' });
    }
    const b = req.method === 'POST' ? req.body : null;
    // Hanya JSON, supaya formulir dari situs lain tidak bisa mengirim perubahan.
    if (b !== null && !/^application\/json/i.test(req.headers['content-type'] || '')) return tolak(415, 'Kirim sebagai JSON');
    if (b?.aksi === 'masuk') {
      const u = await masuk(s, daftar, b.nama, b.sandi);
      res.setHeader('Set-Cookie', `${COOKIE}=${buatToken(u, env.ALERTS_SECRET)}; ${SIFAT}; Max-Age=43200`);
      return res.status(200).json({ ok: true });
    }
    if (b?.aksi === 'keluar') { res.setHeader('Set-Cookie', `${COOKIE}=; ${SIFAT}; Max-Age=0`); return res.status(200).json({ ok: true }); }
    const t = (req.headers.cookie || '').split(/;\s*/).find((x) => x.startsWith(COOKIE + '='))?.slice(COOKIE.length + 1);
    const u = bacaToken(t, env.ALERTS_SECRET, daftar);
    if (!u) return tolak(401, 'Silakan masuk dulu', { kode: 'perlu_masuk' });
    const kini = new Date().toISOString();
    if (!b) return res.status(200).json({ ok: true, ...(await lihat(s, u)) });
    if (b.aksi === 'status') return res.status(200).json({ ok: true, catatan: await ubahAlert(s, u, b.id, b.isi || {}, kini) });
    if (b.aksi === 'konfig') { await ubahKonfig(s, u, b.ubah || {}, kini, daftarCabang()); return res.status(200).json({ ok: true }); }
    if (b.aksi === 'tarik') {
      if (u.peran !== 'manajer') return tolak(403, 'Hanya manajer yang bisa memperbarui data');
      const r = await tarikBertahap(s, sumberDariEnv(env));
      if (r.dilewati) return tolak(409, 'Data sedang diperbarui. Tunggu beberapa menit lalu coba lagi');
      if (r.isi && !r.lagi) return tolak(502, 'Riwayat pesanan gagal ditarik. Coba lagi');
      return res.status(200).json({ ok: true, ...r });
    }
    return tolak(400, 'Aksi tidak dikenal');
  } catch (e) {
    if (e.kode) return tolak(e.kode, e.message);
    console.error('alerts', e.message);
    return tolak(500, 'Business Alert sedang bermasalah');
  }
}
