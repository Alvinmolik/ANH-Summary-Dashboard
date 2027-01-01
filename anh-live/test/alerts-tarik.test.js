// Jalankan: node --test   (sumber tiruan, tidak memanggil API)
import test from 'node:test';
import assert from 'node:assert/strict';
import { simpanMemori } from '../lib/alerts/simpan.js';
import { bacaSumber } from '../lib/alerts/layanan.js';
import { segarkan } from '../lib/alerts/tarik.js';

const baris = (b) => [{ cabang: 'SURABAYA', nomor_order: b, tgl_pesan: `05-${b.slice(5)}-${b.slice(0, 4)}`, hp1: '081200000001', hp2: '', kode_kambing: 'A/1', tambahan: '', akad: 'AQIQAH', total_transaksi: '3000000', nama_customer: 'Contoh' }];
const opsi = (x = {}) => ({ hariIni: '2026-12-20', sekarang: '2026-12-20T02:00:00Z', ambilBulan: async (b) => baris(b), ambilKeuangan: null, ambilLeads: null, ...x });

test('penarikan harian mengganti hanya jendela baru dan tidak menyimpan data pelanggan', async () => {
  const s = simpanMemori(), diminta = [];
  const o = opsi({ ambilBulan: async (b) => { diminta.push(b); return baris(b); } });
  await segarkan(s, { ...o, isi: { dari: '2026-07', sampai: '2026-09' } });
  assert.deepEqual([diminta[0], diminta.at(-1)], ['2026-05', '2026-12']);
  const r = await segarkan(s, o);
  const p = await bacaSumber(s, 'pesanan');
  assert.deepEqual([p.dari, p.sampai], ['2026-07-01', '2026-12-19']);
  assert.equal(p.harian.SURABAYA['2026-07-05'].aqiqah, 1); assert.equal(p.harian.SURABAYA['2026-12-05'].aqiqah, 1);
  assert.ok(!JSON.stringify([...s.isi.entries()].map(([k, v]) => [k, v instanceof Map ? [...v] : v])).includes('0812'));
  assert.equal(r.sumber.keuangan, 'belum_dipasang');
});
test('satu sumber gagal tidak menghapus data lama dan ditandai gagal', async () => {
  const s = simpanMemori(); await segarkan(s, opsi());
  const r = await segarkan(s, opsi({ ambilBulan: async () => { throw new Error('HTTP 500'); } }));
  assert.equal(r.sumber.pesanan, 'gagal');
  const p = await bacaSumber(s, 'pesanan'); assert.equal(p.status, 'gagal'); assert.ok(p.harian.SURABAYA);
});
test('jawaban pesanan kosong dianggap gagal, bukan nol pesanan', async () => {
  const s = simpanMemori(), r = await segarkan(s, opsi({ ambilBulan: async () => [] }));
  assert.equal(r.sumber.pesanan, 'gagal');
});
test('dua penarikan bersamaan tidak berjalan ganda', async () => {
  const s = simpanMemori(); let n = 0;
  const o = opsi({ ambilBulan: async (b) => { n++; await new Promise((r) => setTimeout(r, 1)); return baris(b); } });
  const r = await Promise.all([segarkan(s, o), segarkan(s, o)]);
  assert.equal(r.filter((x) => x.dilewati).length, 1); assert.ok(n <= 8);
});
