import test from 'node:test';
import assert from 'node:assert/strict';
import alerts from '../api/alerts.js';
import { hashSandi } from '../lib/alerts/akses.js';
import { langkahTarik, tarikBertahap } from '../lib/alerts/tarik.js';
import { simpanMemori } from '../lib/alerts/simpan.js';

test('langkah tarik: riwayat diisi dari yang tertua sampai tersambung dengan tarikan harian', () => {
  const h = '2027-01-02', l = (sampai) => langkahTarik({ dari: '2025-01-01', sampai }, h);
  assert.deepEqual(langkahTarik({}, h), { dari: '2025-01', sampai: '2025-04' });
  assert.deepEqual(l('2025-04-30'), { dari: '2025-05', sampai: '2025-08' });
  assert.deepEqual(l('2026-08-31'), { dari: '2026-09', sampai: '2026-10' });
  assert.deepEqual(l('2026-07-15'), { dari: '2026-07', sampai: '2026-10' });
  assert.equal(l('2026-10-31'), null); assert.equal(l('2027-01-01'), null);
});
test('tarik bertahap: isi riwayat dulu, lalu hitung alert, tanpa mengulang yang sudah ada', async () => {
  const s = simpanMemori(), o = { hariIni: '2027-01-02', sekarang: '2027-01-02T01:00:00Z', ambilKeuangan: null, ambilLeads: null,
    ambilBulan: async (b) => [{ cabang: 'SURABAYA', nomor_order: b, tgl_pesan: `05-${b.slice(5)}-${b.slice(0, 4)}`, hp1: '081200000001', hp2: '', kode_kambing: 'A/1', tambahan: '', akad: 'AQIQAH', total_transaksi: '3000000', nama_customer: 'Contoh' }] };
  let n = 0, r;
  do { r = await tarikBertahap(s, o); n++; } while (r.lagi && n < 20);
  assert.equal(n, 7); assert.equal(r.sumber.pesanan, 'ok'); assert.ok(r.ringkasan);
});
test('tarik bertahap: riwayat yang gagal berhenti dengan jelas', async () => {
  const r = await tarikBertahap(simpanMemori(), { hariIni: '2027-01-02', sekarang: '2027-01-02T01:00:00Z', ambilBulan: async () => { throw new Error('mati'); } });
  assert.equal(r.lagi, false); assert.equal(r.sumber.pesanan, 'gagal'); assert.equal(r.ringkasan, undefined);
});

async function panggil({ method = 'GET', query = {}, body, cookie } = {}) {
  const r = { kode: 200, h: {}, setHeader(k, v) { this.h[k] = v; }, status(c) { this.kode = c; return this; }, json(o) { this.isi = o; return this; } };
  await alerts({ method, query, body, headers: { 'content-type': 'application/json', cookie } }, r); return r;
}
test('API: tarik data hanya untuk manajer, cek penyimpanan hanya di luar production', async () => {
  Object.assign(process.env, { ALERTS_SECRET: 'x'.repeat(40), ALERTS_STORE: 'memori', VERCEL_ENV: 'preview',
    ALERTS_USERS: JSON.stringify([{ nama: 'P', peran: 'pic', cabang: ['SURABAYA'], sandi: await hashSandi('sandi-pic-uji') }]) });
  assert.equal((await panggil({ method: 'POST', body: { aksi: 'tarik' } })).kode, 401);
  const c = (await panggil({ method: 'POST', body: { aksi: 'masuk', nama: 'P', sandi: 'sandi-pic-uji' } })).h['Set-Cookie'].split(';')[0];
  assert.equal((await panggil({ method: 'POST', body: { aksi: 'tarik' }, cookie: c })).kode, 403);
  assert.deepEqual((await panggil({ query: { cek: 'penyimpanan' } })).isi, { ok: true, penyimpanan: 'tersambung' });
  process.env.ALERTS_STORE = 'blob'; process.env.VERCEL_ENV = 'production';
  assert.equal((await panggil({ query: { cek: 'penyimpanan' } })).kode, 401);
});
