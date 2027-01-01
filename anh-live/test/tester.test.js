// Jalankan: node --test   (data dummy, tidak memanggil API)
import test from 'node:test';
import assert from 'node:assert/strict';
import { hitungTester, jenis, nomorHp } from '../lib/testerAgg.js';
import handler, { ambilTester } from '../api/tester.js';

const A = '081200000341', B = '081200000352', C = '081200000363';
let no = 0;
const t = (tgl_pesan, hp1, o) => ({ cabang: 'DUMMY', nomor_order: String(++no), tgl_pesan, hp1, hp2: '', nama_customer: 'NAMA RAHASIA', kode_kambing: null, tambahan: '- TESTER NIKMAT 2 ( +CUP, +BUAH )=1\n- BUMBU SACHET SAMBAL=2', ...o });
const k = (tgl_pesan, hp1, o) => t(tgl_pesan, hp1, { kode_kambing: '- B/1', tambahan: '', ...o });
const satu = (rows) => { const x = hitungTester(rows, '2026-12', '2027-01'); return x.map((b) => [b.permintaan, b.orang, b.pesan]); };

test('jenis pesanan', () => {
  assert.equal(jenis(t('', A)), 'tester');
  assert.equal(jenis(k('', A, { tambahan: '- TESTER HEMAT 1=1' })), 'order');
  assert.equal(jenis(t('', A, { tambahan: '- NIKMAT 2=50\n- TESTER HEMAT 1=1' })), 'order');
  assert.equal(jenis(t('', A, { tambahan: '- BUMBU SACHET SAMBAL=2' })), null);
});
test('format nomor HP disamakan, isian asal dibuang', () => {
  assert.deepEqual(nomorHp('+62 812-0000-0341 / 0812 0000 0352'), ['81200000341', '81200000352']);
  assert.deepEqual(nomorHp('0000000000'), []);
});
test('tester Desember yang pesan di Januari masuk Desember', () => {
  assert.deepEqual(satu([t('30-12-2026', A), k('04-01-2027', A), t('02-01-2027', B)]), [[1, 1, 1], [1, 1, 0]]);
});
test('pesan sebelum tester tidak dihitung, hari yang sama dihitung', () => {
  assert.deepEqual(satu([t('10-12-2026', A), k('09-12-2026', A), t('10-12-2026', B), k('10-12-2026', B)]), [[2, 2, 1], [0, 0, 0]]);
});
test('orang sama lewat HP kedua dihitung sekali, baris ganda diabaikan', () => {
  const g = t('05-12-2026', A, { hp2: B });
  assert.deepEqual(satu([g, g, t('03-01-2027', B), k('20-01-2027', B)]), [[1, 1, 1], [1, 0, 0]]);
});
test('peminta tester sebelum rentang tidak terhitung lagi', () => {
  assert.deepEqual(satu([t('20-10-2026', C), t('05-12-2026', C)]), [[1, 0, 0], [0, 0, 0]]);
});
test('endpoint hanya mengirim angka gabungan', async () => {
  const fetchFn = async (_u, o) => { const d = o.body.endsWith('05-01-2027') ? [t('02-01-2027', A)] : []; return { ok: true, json: async () => ({ success: true, jumlah_data: d.length, data: d }) }; };
  const d = await ambilTester('2027-01-03', { fetchFn });
  assert.deepEqual(d.bulan.map((b) => b.orang), [0, 1]);
  assert.doesNotMatch(JSON.stringify(d), /RAHASIA|0812|8120/);
});
test('parameter asing ditolak', async () => {
  const r = { h: {}, setHeader(a, b) { this.h[a] = b; }, status(c) { this.c = c; return this; }, json() { return this; } };
  await handler({ method: 'GET', query: { x: '1' } }, r);
  assert.equal(r.c, 400); assert.equal(r.h['Cache-Control'], 'no-store');
});
