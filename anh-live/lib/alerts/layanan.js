// Menghubungkan mesin alert dengan penyimpanan dan hak akses. Tidak mengirim pemberitahuan apa pun.
import { evaluasi } from './mesin.js';
import { susunKonfig } from './konfigurasi.js';
import { perbarui, ubahStatus, rencanaNotifikasi } from './siklus.js';
import { cekSandi, bolehCabang, hashSandi } from './akses.js';

const K = { catatan: 'alerts:catatan', evaluasi: 'alerts:evaluasi', riwayat: 'alerts:riwayat', konfig: 'alerts:konfig', meta: 'alerts:meta' };
const galat = (pesan, kode) => Object.assign(new Error(pesan), { kode });
const SUMBER = ['pesanan', 'keuangan', 'leads', 'komplain'];
const DERET = { pesanan: ['harian', 'testerTerima'], leads: ['harian'], komplain: ['harian'] };

// Deret harian dipecah per bulan supaya tiap tulisan tetap kecil.
export async function simpanSumber(s, nama, d) {
  const meta = { ...d }, bulan = {};
  for (const k of DERET[nama] || []) {
    meta[k] = undefined;
    for (const c in d[k]) for (const t in d[k][c]) (((bulan[t.slice(0, 7)] ||= {})[k] ||= {})[c] ||= {})[t] = d[k][c][t];
  }
  if (DERET[nama]) await s.simpanIsi(`alerts:data:${nama}`, bulan);
  await s.simpanIsi(K.meta, { [nama]: meta });
}
export async function bacaSumber(s, nama) {
  const d = await s.ambilIsi(K.meta, nama);
  if (!d) return { status: 'belum_dipasang' };
  for (const k of DERET[nama] || []) d[k] = {};
  if (DERET[nama]) {
    const bulan = await s.ambilSemua(`alerts:data:${nama}`);
    for (const b in bulan) for (const k in bulan[b]) for (const c in bulan[b][k]) Object.assign((d[k][c] ||= {}), bulan[b][k][c]);
  }
  return d;
}
export async function tandaiGagal(s, nama) {
  const d = await s.ambilIsi(K.meta, nama);
  await s.simpanIsi(K.meta, { [nama]: { ...(d || {}), status: 'gagal' } });
}

const konfigTersimpan = async (s) => (await s.ambil(K.konfig)) || { ubah: {}, versi: 0, audit: [] };

export async function evaluasiDanSimpan(s, { hariIni, cabang, sekarang }) {
  const kf = await konfigTersimpan(s), konfig = susunKonfig(kf.ubah), data = { hariIni, cabang };
  for (const n of SUMBER) data[n] = await bacaSumber(s, n);
  const ev = { ...evaluasi(data, konfig), dihitung: sekarang };
  // Orang bisa mengubah status saat evaluasi berjalan. Catatan yang berubah dihitung ulang dari isi terbaru.
  let sisa = null;
  for (let i = 0; i < 4; i++) {
    const lama = await s.ambilSemua(K.catatan), baru = perbarui(lama, ev, konfig.umum), gagal = [];
    for (const id in baru) if ((!sisa || sisa.includes(id)) && baru[id] !== lama[id] && !(await s.gantiIsi(K.catatan, id, lama[id] || null, baru[id]))) gagal.push(id);
    sisa = gagal;
    if (!gagal.length) break;
  }
  if (sisa.length) throw new Error('Sebagian status alert sedang diubah, evaluasi perlu diulang');
  await s.simpan(K.evaluasi, ev);
  await s.simpanIsi(K.riwayat, { [hariIni]: Object.fromEntries(ev.prioritas.map((p) => {
    const n = (v) => ev.alert.filter((a) => a.cabang === p.cabang && a.severity === v).length;
    return [p.cabang, { s: p.severity, c: n('critical'), w: n('warning'), t: n('watch'), d: p.dampakBulanan }];
  })) });
  return ev;
}

function batasi(ev, u) {
  const b = (x) => bolehCabang(u, x.cabang), hasil = ev.hasil.filter(b), prioritas = ev.prioritas.filter(b), semua = new Set(hasil.map((h) => h.cabang)), ada = new Set(prioritas.map((p) => p.cabang));
  const r = { cabang: semua.size, critical: 0, warning: 0, watch: 0, tanpaData: 0, aman: 0 };
  for (const p of prioritas) r[p.severity]++;
  for (const c of semua) if (!ada.has(c)) r[hasil.some((h) => h.cabang === c && (h.status === 'aman' || h.status === 'aktif')) ? 'aman' : 'tanpaData']++;
  return { ...ev, hasil, alert: ev.alert.filter(b), prioritas, top3: prioritas.filter((p) => p.severity !== 'watch').slice(0, 3), ringkasan: r };
}

export async function lihat(s, u) {
  const [ev, catatan, riwayat, kf] = await Promise.all([s.ambil(K.evaluasi), s.ambilSemua(K.catatan), s.ambilSemua(K.riwayat), konfigTersimpan(s)]);
  const aku = { nama: u.nama, peran: u.peran, cabang: u.cabang || [] }, konfig = susunKonfig(kf.ubah);
  if (!ev) return { pengguna: aku, evaluasi: null };
  const boleh = Object.fromEntries(Object.entries(catatan).filter(([, r]) => bolehCabang(u, r.cabang)));
  const rw = Object.fromEntries(Object.entries(riwayat).map(([t, c]) => [t, Object.fromEntries(Object.entries(c).filter(([x]) => bolehCabang(u, x)))]));
  const o = { pengguna: aku, evaluasi: u.peran === 'manajer' ? ev : batasi(ev, u), catatan: boleh, riwayat: rw };
  if (u.peran === 'manajer') Object.assign(o, { notifikasi: rencanaNotifikasi(catatan, ev.dihitung, konfig.umum), konfig: { ...kf, berlaku: konfig } });
  return o;
}

export async function ubahAlert(s, u, id, isi, kini) {
  const r = await s.ambilIsi(K.catatan, String(id));
  if (!r) throw galat('Alert tidak ditemukan', 404);
  if (!bolehCabang(u, r.cabang)) throw galat('Anda tidak punya akses ke cabang ini', 403);
  if (!Number.isInteger(isi.versi)) throw galat('Versi alert wajib dikirim', 400);
  if (u.peran !== 'manajer' && ((isi.pic && isi.pic !== r.pic) || (isi.tenggat && isi.tenggat !== r.tenggat))) throw galat('PIC dan tenggat hanya bisa diubah manajer', 403);
  let baru;
  try { baru = ubahStatus(r, isi, u, kini); } catch (e) { throw galat(e.message, /orang lain/.test(e.message) ? 409 : 400); }
  if (!(await s.gantiIsi(K.catatan, r.id, r, baru))) throw galat('Alert ini sudah diubah orang lain. Muat ulang dulu.', 409);
  return baru;
}

export async function ubahKonfig(s, u, ubah, kini, cabang) {
  if (u.peran !== 'manajer') throw galat('Pengaturan hanya untuk manajer', 403);
  for (const c in ubah?.cabang || {}) if (!Object.hasOwn(cabang, c)) throw galat(`Cabang ${c} tidak dikenal`, 400);
  try { susunKonfig(ubah); } catch (e) { throw galat(e.message, 400); }
  const lama = await konfigTersimpan(s);
  await s.simpan(K.konfig, { ubah, versi: lama.versi + 1, audit: [...lama.audit, { pada: kini, oleh: u.nama, sebelum: lama.ubah }].slice(-100) });
  const ev = await s.ambil(K.evaluasi);
  if (ev) await evaluasiDanSimpan(s, { hariIni: ev.hariIni, cabang, sekarang: kini });
}

const PALSU = hashSandi('bukan-sandi');
export async function masuk(s, daftar, nama, sandi) {
  const n = String(nama || '').slice(0, 80), kunci = `alerts:gagal:${n.toLowerCase()}`;
  if (((await s.ambil(kunci)) || 0) >= 5) throw galat('Terlalu banyak percobaan. Coba lagi 15 menit lagi.', 429);
  const u = daftar.find((x) => x.nama === n), ok = cekSandi(String(sandi || '').slice(0, 200), u ? u.sandi : PALSU);
  if (!u || !ok) { await s.hitung(kunci, 900); throw galat('Nama atau sandi salah', 401); }
  await s.hapus(kunci);
  return u;
}
