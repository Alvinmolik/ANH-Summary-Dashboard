// Jalankan: node --test   (data dummy, penyimpanan di memori, tanpa jaringan)
import test from 'node:test';
import assert from 'node:assert/strict';
import { hashSandi, cekSandi, bacaPengguna, buatToken, bacaToken } from '../lib/alerts/akses.js';
import { simpanMemori, simpanRedis, simpanDariEnv } from '../lib/alerts/simpan.js';
import { simpanSumber, bacaSumber, evaluasiDanSimpan, lihat, ubahAlert, ubahKonfig, masuk } from '../lib/alerts/layanan.js';
import { gabungPesanan } from '../lib/alerts/sumberPesanan.js';
import alerts from '../api/alerts.js';
import segar from '../api/alerts-refresh.js';
import { data, bulanKeu, HARI_INI } from './alerts-data.js';

const RAHASIA = 'rahasia-uji-minimal-32-karakter-xx', KINI = HARI_INI + 'T02:00:00.000Z';
const manajer = { nama: 'Manajer Uji', peran: 'manajer', cabang: [] }, picA = { nama: 'PIC A', peran: 'pic', cabang: ['CONTOH A'] };
const cabang = { 'CONTOH A': { area: 'Utara' }, 'CONTOH B': { area: 'Selatan' } };
const turun = (b) => ({ pendapatan: 300e6, margin: b >= '2026-09' ? 0.1 : 0.2 });
async function siapkan() {
  const s = simpanMemori(), d = data({ keuangan: { bulan: { 'CONTOH A': bulanKeu('2025-01', '2026-11', turun), 'CONTOH B': bulanKeu('2025-01', '2026-11', turun) } } });
  for (const n of ['pesanan', 'keuangan', 'leads']) await simpanSumber(s, n, d[n]);
  await evaluasiDanSimpan(s, { hariIni: HARI_INI, cabang, sekarang: KINI });
  return s;
}

test('sandi disimpan sebagai hash dan dicocokkan', () => {
  const h = hashSandi('sandi-uji'); assert.ok(!h.includes('sandi-uji'));
  assert.equal(cekSandi('sandi-uji', h), true); assert.equal(cekSandi('salah', h), false); assert.equal(cekSandi('x', 'rusak'), false);
});
test('token sesi yang diubah, kedaluwarsa, atau beda rahasia ditolak', () => {
  const t = buatToken(picA, RAHASIA, 1000), daftar = [picA];
  assert.equal(bacaToken(t, RAHASIA, daftar, 2000).nama, 'PIC A');
  assert.equal(bacaToken(t, RAHASIA, daftar, 1000 + 13 * 3600e3), null);
  assert.equal(bacaToken(t, RAHASIA + 'y', daftar, 2000), null);
  assert.equal(bacaToken(t.slice(0, -2) + 'aa', RAHASIA, daftar, 2000), null);
  assert.equal(bacaToken(t, RAHASIA, [], 2000), null, 'akun yang dihapus langsung kehilangan akses');
});
test('daftar pengguna yang tidak valid menutup akses', () => {
  assert.equal(bacaPengguna({}), null); assert.equal(bacaPengguna({ ALERTS_SECRET: 'pendek', ALERTS_USERS: '[]' }), null);
  assert.throws(() => bacaPengguna({ ALERTS_SECRET: RAHASIA, ALERTS_USERS: '[{"nama":"X","peran":"raja","sandi":"a"}]' }), /peran/);
});
test('login salah lima kali dikunci sementara', async () => {
  const s = simpanMemori(), u = [{ ...picA, sandi: hashSandi('benar') }];
  assert.equal((await masuk(s, u, 'PIC A', 'benar')).nama, 'PIC A');
  for (let i = 0; i < 5; i++) await assert.rejects(masuk(s, u, 'PIC A', 'salah'), /salah/);
  await assert.rejects(masuk(s, u, 'PIC A', 'benar'), /Terlalu banyak/);
});

test('data sumber utuh setelah disimpan per bulan', async () => {
  const s = simpanMemori(), p = data({ pesanan: { harian: { X: { '2026-10-31': { aqiqah: 1 }, '2026-11-01': { aqiqah: 2 } } }, testerTerima: { X: { '2026-11-02': { penerima: 1, pesan: 0 } } } } }).pesanan;
  await simpanSumber(s, 'pesanan', p);
  assert.deepEqual(await bacaSumber(s, 'pesanan'), p);
});
test('isi ulang periode lama tidak menghapus data yang lebih baru', () => {
  const p = (dari, sampai) => ({ dari, sampai, harian: {}, testerTerima: {} });
  assert.throws(() => gabungPesanan(p('2026-01-01', '2026-12-31'), p('2026-02-01', '2026-03-31')), /lebih lama/);
});
test('manajer melihat semua cabang, PIC hanya cabangnya', async () => {
  const s = await siapkan(), m = await lihat(s, manajer), p = await lihat(s, picA);
  assert.equal(m.evaluasi.ringkasan.cabang, 2); assert.equal(m.evaluasi.prioritas.length, 2);
  assert.equal(p.evaluasi.ringkasan.cabang, 1); assert.ok(p.evaluasi.alert.length);
  assert.ok(!JSON.stringify(p).includes('CONTOH B'));
  assert.equal(p.konfig, undefined); assert.ok(m.konfig);
  assert.equal(m.notifikasi.kirim, false);
});
test('PIC tidak bisa mengubah alert cabang lain, PIC, atau pengaturan', async () => {
  const s = await siapkan();
  await assert.rejects(ubahAlert(s, picA, 'A4:CONTOH B', { status: 'Acknowledged', versi: 1 }, KINI), /akses/);
  await assert.rejects(ubahAlert(s, picA, 'A4:CONTOH A', { status: 'Acknowledged', versi: 1, pic: 'Orang lain' }, KINI), /manajer/);
  await assert.rejects(ubahKonfig(s, picA, {}, KINI, cabang), /manajer/);
});
test('status dan jejak audit tersimpan, perubahan bersamaan ditolak', async () => {
  const s = await siapkan();
  const r = await ubahAlert(s, picA, 'A4:CONTOH A', { status: 'Acknowledged', versi: 1 }, KINI);
  assert.equal(r.status, 'Acknowledged'); assert.equal(r.audit.at(-1).oleh, 'PIC A');
  await assert.rejects(ubahAlert(s, manajer, 'A4:CONTOH A', { status: 'In Progress', versi: 1 }, KINI), /diubah orang lain/);
  await assert.rejects(ubahAlert(s, manajer, 'A4:CONTOH A', { status: 'In Progress' }, KINI), /versi/i);
  await assert.rejects(ubahAlert(s, manajer, 'Z:TIDAK ADA', { status: 'New', versi: 1 }, KINI), /tidak ditemukan/);
});
test('evaluasi ulang mempertahankan status yang sudah diisi orang', async () => {
  const s = await siapkan();
  await ubahAlert(s, picA, 'A4:CONTOH A', { status: 'In Progress', versi: 1 }, KINI);
  await evaluasiDanSimpan(s, { hariIni: '2026-12-21', cabang, sekarang: '2026-12-21T02:00:00Z' });
  const m = await lihat(s, manajer);
  assert.equal(m.catatan['A4:CONTOH A'].status, 'In Progress'); assert.equal(Object.keys(m.riwayat).length, 2);
});
test('ambang baru langsung dipakai, tercatat, dan yang tidak sah ditolak', async () => {
  const s = await siapkan();
  await assert.rejects(ubahKonfig(s, manajer, { indikator: { A4: { turunPoin: -1 } } }, KINI, cabang), /turunPoin/);
  await assert.rejects(ubahKonfig(s, manajer, { cabang: { 'TIDAK ADA': {} } }, KINI, cabang), /TIDAK ADA/);
  await ubahKonfig(s, manajer, { cabang: { 'CONTOH A': { A4: { turunPoin: 50 } } } }, KINI, cabang);
  const m = await lihat(s, manajer);
  assert.ok(!m.evaluasi.alert.some((a) => a.id === 'A4:CONTOH A')); assert.ok(m.evaluasi.alert.some((a) => a.id === 'A4:CONTOH B'));
  assert.equal(m.konfig.audit.at(-1).oleh, 'Manajer Uji');
});
test('sumber yang belum pernah diisi berstatus tidak tersedia', async () => {
  const s = simpanMemori(); await evaluasiDanSimpan(s, { hariIni: HARI_INI, cabang, sekarang: KINI });
  const m = await lihat(s, manajer); assert.equal(m.evaluasi.ringkasan.tanpaData, 2); assert.equal(m.evaluasi.alert.length, 0);
});

test('penyimpanan Redis menolak tulisan bila isinya sudah berubah', async () => {
  const h = {}, f = async (url, o) => {
    assert.match(o.headers.Authorization, /^Bearer tok$/);
    const hasil = JSON.parse(o.body).map(([c, ...x]) => {
      if (c === 'HGET') return { result: h[x[1]] ?? null };
      if (c === 'EVAL') { const [, , , f1, lama, baru] = x; if ((h[f1] ?? '') !== lama) return { result: 0 }; h[f1] = baru; return { result: 1 }; }
      return { error: 'ERR ' + c };
    });
    return { ok: true, json: async () => hasil };
  };
  const s = simpanRedis('https://contoh.invalid', 'tok', f);
  assert.equal(await s.gantiIsi('k', 'a', null, { n: 1 }), true);
  assert.deepEqual(await s.ambilIsi('k', 'a'), { n: 1 });
  assert.equal(await s.gantiIsi('k', 'a', { n: 9 }, { n: 2 }), false);
  assert.equal(await s.gantiIsi('k', 'a', { n: 1 }, { n: 2 }), true);
  await assert.rejects(s.ambil('k'), /Penyimpanan/);
  assert.equal(simpanDariEnv({}), null);
});

async function panggil(h, { method = 'GET', query = {}, body, headers = {} } = {}) {
  const r = { kode: 200, h: {}, setHeader(k, v) { this.h[k] = v; }, status(c) { this.kode = c; return this; }, json(o) { this.isi = o; return this; } };
  await h({ method, query, body, headers: { 'content-type': 'application/json', ...headers } }, r); return r;
}
test('API tertutup selama login dan penyimpanan belum dipasang', async () => {
  for (const k of ['ALERTS_SECRET', 'ALERTS_USERS', 'ALERTS_REFRESH_SECRET']) delete process.env[k];
  const r = await panggil(alerts); assert.equal(r.kode, 503); assert.equal(r.isi.kode, 'belum_dipasang'); assert.equal(r.h['Cache-Control'], 'no-store');
  assert.equal((await panggil(segar, { method: 'POST' })).kode, 503);
});
test('API menolak tanpa login, menerima login, dan cookie aman', async () => {
  process.env.ALERTS_SECRET = RAHASIA; process.env.ALERTS_USERS = JSON.stringify([{ ...manajer, sandi: hashSandi('uji') }]); process.env.ALERTS_STORE = 'memori';
  try {
    assert.equal((await panggil(alerts)).kode, 401);
    assert.equal((await panggil(alerts, { method: 'POST', body: { aksi: 'masuk', nama: 'Manajer Uji', sandi: 'x' } })).kode, 401);
    assert.equal((await panggil(alerts, { method: 'POST', body: { aksi: 'masuk', nama: 'Manajer Uji', sandi: 'uji' }, headers: { 'content-type': 'text/plain' } })).kode, 415);
    const r = await panggil(alerts, { method: 'POST', body: { aksi: 'masuk', nama: 'Manajer Uji', sandi: 'uji' } });
    assert.equal(r.kode, 200); assert.match(r.h['Set-Cookie'], /HttpOnly.*Secure.*SameSite=Strict/);
    const headers = { cookie: r.h['Set-Cookie'].split(';')[0] };
    const g = await panggil(alerts, { headers }); assert.equal(g.kode, 200); assert.equal(g.isi.evaluasi, null);
    assert.equal((await panggil(alerts, { method: 'POST', headers, body: { aksi: 'ngawur' } })).kode, 400);
    process.env.ALERTS_REFRESH_SECRET = RAHASIA;
    assert.equal((await panggil(segar, { method: 'POST', headers: { authorization: 'Bearer salah' } })).kode, 401);
  } finally { for (const k of ['ALERTS_SECRET', 'ALERTS_USERS', 'ALERTS_STORE', 'ALERTS_REFRESH_SECRET']) delete process.env[k]; }
});
