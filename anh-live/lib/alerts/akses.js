// Login khusus Business Alert. Tertutup bila rahasianya belum dipasang.
// ALERTS_USERS = [{"nama":"...","peran":"manajer"|"pic","cabang":["SURABAYA"],"sandi":"<hasil hashSandi>"}]
import { createHmac, randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';

const UMUR = 12 * 3600e3;
const sama = (a, b) => { const x = Buffer.from(a), y = Buffer.from(b); return x.length === y.length && timingSafeEqual(x, y); };
const cap = (s, rahasia) => createHmac('sha256', rahasia).update(s).digest('base64url');

export function hashSandi(sandi) {
  const garam = randomBytes(16).toString('base64url');
  return `scrypt$${garam}$${scryptSync(sandi, garam, 32).toString('base64url')}`;
}
export function cekSandi(sandi, hash) {
  const [j, garam, h] = String(hash || '').split('$');
  return j === 'scrypt' && !!garam && !!h && sama(scryptSync(String(sandi), garam, 32).toString('base64url'), h);
}
export function bacaPengguna(env) {
  if (!env.ALERTS_SECRET || env.ALERTS_SECRET.length < 32 || !env.ALERTS_USERS) return null;
  const daftar = JSON.parse(env.ALERTS_USERS);
  for (const u of daftar) {
    if (!['manajer', 'pic'].includes(u.peran)) throw new Error('ALERTS_USERS: peran harus manajer atau pic');
    if (!u.nama || !String(u.sandi).startsWith('scrypt$')) throw new Error('ALERTS_USERS: nama dan hash sandi wajib ada');
    if (u.peran === 'pic' && !u.cabang?.length) throw new Error('ALERTS_USERS: cabang wajib ada untuk pic');
  }
  return daftar.length ? daftar : null;
}
export function buatToken(u, rahasia, kini = Date.now()) {
  const isi = Buffer.from(JSON.stringify({ n: u.nama, s: kini + UMUR })).toString('base64url');
  return `${isi}.${cap(isi, rahasia)}`;
}
// Peran dan cabang selalu dibaca dari daftar terkini, bukan dari token.
export function bacaToken(t, rahasia, daftar, kini = Date.now()) {
  const [isi, c] = String(t || '').split('.');
  if (!isi || !c || !sama(c, cap(isi, rahasia))) return null;
  const { n, s } = JSON.parse(Buffer.from(isi, 'base64url').toString());
  return s > kini ? daftar.find((u) => u.nama === n) || null : null;
}
export const cocokRahasia = (diberi, asli) => sama(cap(String(diberi || ''), asli), cap(asli, asli));
export const bolehCabang = (u, cab) => u.peran === 'manajer' || (u.cabang || []).includes(cab);
