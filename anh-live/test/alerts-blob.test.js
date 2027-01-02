import test from 'node:test';
import assert from 'node:assert/strict';
import { simpanBlob, klienBlob, simpanDariEnv } from '../lib/alerts/simpan.js';

// Gudang tiruan dengan aturan yang sama: tulis hanya berhasil bila etag masih cocok (null = belum ada).
function gudang() {
  const isi = new Map(); let n = 0;
  const g = { isi, sebelumTulis: null, async baca(p) { return isi.has(p) ? { ...isi.get(p) } : null; },
    async tulis(p, teks, etag) {
      const f = g.sebelumTulis; g.sebelumTulis = null; if (f) await f();
      if ((isi.get(p)?.etag ?? null) !== etag) return false;
      isi.set(p, { teks, etag: 'e' + ++n }); return true;
    }, async hapus(p) { isi.delete(p); } };
  return g;
}

test('Blob: isi tersimpan, terbaca, dan terhapus', async () => {
  const s = simpanBlob(gudang());
  assert.equal(await s.ambil('a:b'), null); assert.deepEqual(await s.ambilSemua('h'), {}); assert.equal(await s.ambilIsi('h', 'x'), null);
  await s.simpan('a:b', { n: 1 }); await s.simpan('a:b', { n: 2 }); assert.deepEqual(await s.ambil('a:b'), { n: 2 });
  await s.simpanIsi('h', { x: 1, y: [2] }); await s.simpanIsi('h', { x: 3 }); assert.deepEqual(await s.ambilSemua('h'), { x: 3, y: [2] });
  await s.hapus('a:b'); assert.equal(await s.ambil('a:b'), null);
});
test('Blob: dua penulis bersamaan tidak saling menghapus', async () => {
  const g = gudang(), s = simpanBlob(g); await s.simpanIsi('h', { x: 1 });
  g.sebelumTulis = () => s.simpanIsi('h', { y: 2 });
  await s.simpanIsi('h', { z: 3 });
  assert.deepEqual(await s.ambilSemua('h'), { x: 1, y: 2, z: 3 });
});
test('Blob: gantiIsi menolak bila isinya berubah di tengah jalan', async () => {
  const g = gudang(), s = simpanBlob(g);
  assert.equal(await s.gantiIsi('h', 'x', null, { n: 1 }), true);
  assert.equal(await s.gantiIsi('h', 'x', { n: 9 }, { n: 2 }), false);
  g.sebelumTulis = () => s.simpanIsi('h', { x: { n: 5 } });
  assert.equal(await s.gantiIsi('h', 'x', { n: 1 }, { n: 2 }), false);
  assert.deepEqual(await s.ambilIsi('h', 'x'), { n: 5 });
});
test('Blob: kunci dan hitungan berlaku sampai waktunya habis', async () => {
  let t = 0; const g = gudang(), s = simpanBlob(g, () => t);
  assert.equal(await s.kunci('k', 10), true); assert.equal(await s.kunci('k', 10), false); t = 11000; assert.equal(await s.kunci('k', 10), true);
  g.sebelumTulis = () => s.kunci('b', 10); assert.equal(await s.kunci('b', 10), false);
  assert.equal(await s.hitung('c', 10), 1); assert.equal(await s.hitung('c', 10), 2); t = 30000; assert.equal(await s.hitung('c', 10), 1);
});
test('Blob: klien memakai akses privat tanpa cache dan membedakan bentrok dari gangguan', async () => {
  class Bentrok extends Error {} const catat = [];
  const sdk = { BlobPreconditionFailedError: Bentrok,
    async get(p, o) { catat.push(['get', p, o]); return p.endsWith('ada.json') ? { statusCode: 200, stream: new Response('{"a":1}').body, blob: { etag: '"e1"' } } : null; },
    async put(p, b, o) { catat.push(['put', p, o]); if (o.ifMatch === 'lama') throw new Bentrok(); if (o.ifMatch === 'rusak' || (!o.ifMatch)) throw new Error('gagal'); return {}; } };
  const k = klienBlob('store_x', async () => sdk);
  assert.deepEqual(await k.baca('ada.json'), { teks: '{"a":1}', etag: '"e1"' }); assert.equal(await k.baca('tidak.json'), null);
  assert.equal(await k.tulis('x.json', '1', 'e1'), true); assert.equal(await k.tulis('x.json', '1', 'lama'), false);
  await assert.rejects(k.tulis('x.json', '1', 'rusak'), /Penyimpanan/); await assert.rejects(k.tulis('baru.json', '1', null), /Penyimpanan/);
  assert.equal(await k.tulis('ada.json', '1', null), false);
  for (const [j, , o] of catat) { assert.equal(o.access, 'private'); assert.equal(o.storeId, 'store_x'); if (j === 'get') assert.equal(o.useCache, false); else { assert.equal(o.addRandomSuffix, false); assert.equal(o.allowOverwrite, !!o.ifMatch); } }
});
test('Blob dipakai hanya bila dipilih lewat ALERTS_STORE', () => {
  assert.equal(simpanDariEnv({ BLOB_STORE_ID: 'x', BLOB_READ_WRITE_TOKEN: 'x' }), null);
  assert.ok(simpanDariEnv({ ALERTS_STORE: 'blob' }));
});
