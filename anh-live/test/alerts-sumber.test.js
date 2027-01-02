// Jalankan: node --test   (data dummy, tidak memanggil API)
import test from 'node:test';
import assert from 'node:assert/strict';
import { kategori, susunPesanan, namaCabang, gabungPesanan } from '../lib/alerts/sumberPesanan.js';
import { parseRelease, parseTarget, angka } from '../lib/alerts/sumberKeuangan.js';
import { susunLeads } from '../lib/alerts/sumberLeads.js';

let no = 0;
const A = '081200000341', B = '081200000352';
const r = (o) => ({ cabang: 'CONTOH A', nomor_order: String(++no), tgl_pesan: '01-12-2026', hp1: A, hp2: '', nama_customer: 'NAMA RAHASIA', kode_kambing: null, tambahan: '', akad: null, total_transaksi: 'Rp 3.000.000', tgl_jam_ds_menyerahkan_masakan: null, ...o });
const kmb = (o) => r({ kode_kambing: '- B/1', akad: 'AQIQAH', ...o });
const tes = (o) => r({ tambahan: '- TESTER NIKMAT 2=1', total_transaksi: 'Rp 0', tgl_jam_ds_menyerahkan_masakan: '03-12-2026 10:00:00', ...o });
const rentang = { dari: '2026-11-01', sampai: '2027-01-31' };

test('kategori pesanan dipisah, tanpa kambing tidak otomatis tester', () => {
  assert.equal(kategori(kmb()), 'aqiqah');
  assert.equal(kategori(kmb({ akad: 'AQIQAH, TASYAKURAN' })), 'aqiqah');
  assert.equal(kategori(kmb({ akad: 'QURBAN' })), 'kambingLain');
  assert.equal(kategori(tes()), 'tester');
  assert.equal(kategori(r({ tambahan: '- TASNEEM A=10' })), 'tasneem');
  assert.equal(kategori(r({ tambahan: '- NASI KOTAK MATABACA=50' })), 'katering');
  assert.equal(kategori(r({ tambahan: '- BUMBU SACHET SAMBAL=2' })), 'lainnya');
});
test('nama cabang ERP, Finance, dan Halo AI disamakan', () => {
  assert.equal(namaCabang(' Tangerang Selatan '), 'TANGSEL'); assert.equal(namaCabang('JAKARTA TIMUR'), 'PULOGADUNG'); assert.equal(namaCabang('TANGKOT'), 'TANGKOT');
});
test('pesanan ganda dihitung sekali dan hasil tidak memuat data pelanggan', () => {
  const x = kmb({ kode_kambing: '- B/2' }), p = susunPesanan([x, { ...x }], rentang);
  assert.deepEqual(p.harian['CONTOH A']['2026-12-01'], { aqiqah: 1, ekor: 2, omzet: 3000000 });
  assert.doesNotMatch(JSON.stringify(p), /RAHASIA|81200000/);
});
test('tester dihitung sejak diterima, bukan sejak dipesan', () => {
  const p = susunPesanan([tes({ tgl_pesan: '30-11-2026' }), kmb({ tgl_pesan: '02-12-2026' })], rentang);
  assert.deepEqual(p.testerTerima['CONTOH A'], { '2026-12-03': { penerima: 1, pesan: 0 } });
});
test('pesan di hari ke-30 dihitung, hari ke-31 tidak', () => {
  const pesan = (t) => susunPesanan([tes(), kmb({ tgl_pesan: t })], rentang).testerTerima['CONTOH A']['2026-12-03'].pesan;
  assert.equal(pesan('02-01-2027'), 1); assert.equal(pesan('03-01-2027'), 0);
});
test('penerima sama lewat HP kedua dihitung sekali, di penerimaan pertama', () => {
  const p = susunPesanan([tes({ hp2: B }), tes({ hp1: B, tgl_jam_ds_menyerahkan_masakan: '10-12-2026 10:00:00' })], rentang);
  assert.deepEqual(p.testerTerima['CONTOH A'], { '2026-12-03': { penerima: 1, pesan: 0 } });
});
test('tester tanpa waktu terima tidak masuk penyebut, tetapi dilaporkan', () => {
  const p = susunPesanan([tes({ tgl_jam_ds_menyerahkan_masakan: '-' })], rentang);
  assert.deepEqual(p.testerTerima, {}); assert.equal(p.testerTanpaWaktuTerima, 1);
});
test('pesanan Tasneem tidak dihitung sebagai konversi tester', () => {
  const p = susunPesanan([tes(), r({ tgl_pesan: '05-12-2026', tambahan: '- TASNEEM A=10' })], rentang);
  assert.equal(p.testerTerima['CONTOH A']['2026-12-03'].pesan, 0);
});
test('tarikan baru menimpa hari yang dicakupnya dan mempertahankan hari lama', () => {
  const lama = { dari: '2026-01-01', sampai: '2026-12-10', harian: { X: { '2026-05-01': { aqiqah: 1 }, '2026-12-05': { aqiqah: 9 } } }, testerTerima: {} };
  const baru = { dari: '2026-12-01', sampai: '2026-12-19', harian: { X: { '2026-12-06': { aqiqah: 2 } } }, testerTerima: {} };
  const g = gabungPesanan(lama, baru);
  assert.deepEqual(g.harian.X, { '2026-05-01': { aqiqah: 1 }, '2026-12-06': { aqiqah: 2 } });
  assert.deepEqual([g.dari, g.sampai], ['2026-01-01', '2026-12-19']);
  assert.throws(() => gabungPesanan({ ...lama, sampai: '2026-11-01' }, baru), /celah/);
});

test('angka format Indonesia, kosong tetap kosong', () => {
  assert.equal(angka('-6.860.435'), -6860435); assert.equal(angka('1.234,5'), 1234.5); assert.equal(angka(12.5), 12.5); assert.equal(angka(''), null); assert.equal(angka(null), null);
});
test('lembar release dibaca per bagian', () => {
  const B12 = (x) => [x, ...Array(11).fill(null)];
  const rows = [[null, 'DARI RELEASE NILAI KEUANGAN 2026'], [null, null, ...B12('JANUARI')], [null, 'TOTAL', ...B12(5)], [null, 'CONTOH A', ...B12('1.000')], [],
    [null, 'LABA AQIQOH 2026', ...B12('JANUARI')], [null, 'CONTOH A', ...B12(-200)], [], [null, 'PEROLEHAN EKOR 2024', ...B12('JANUARI')], [null, 'CONTOH A', ...B12(3)]];
  assert.deepEqual(parseRelease(rows, 2026), { 'CONTOH A': { '2026-01': { pendapatan: 1000, laba: -200, ekor: 3 } } });
});
test('target dipilih sesuai skenario', () => {
  const rows = [[null, 'TARGET OPTIMIS'], [null, 'CABANG'], [null, 'Contoh A', 'A', 90, 120], [], [null, 'TARGET REALISTIS'], [null, 'CABANG'], [null, 'Contoh A', 'A', 90, 100], [null, 'TOTAL', null, 1, 1]];
  assert.deepEqual(parseTarget(rows, 'REALISTIS', 2026), { 'CONTOH A': { 2026: 100 } });
});
test('leads: lead berkota iklan saja dan tanpa kota tidak masuk cabang', () => {
  const l = (d, c, x, n, iklan) => [d, c, 'IG', '', 'Hot', x, '', 0, '', n, ...(iklan ? [1] : [])];
  const s = susunLeads({ updated: '2026-12-31T18:47:38Z', rows: [l('2026-12-01', 'CONTOH A', 1, 2), l('2026-12-01', 'CONTOH A', 0, 3), l('2026-12-01', 'CONTOH A', 0, 9, 1), l('2026-12-01', 'Tanpa Kota', 0, 9), l('2027-01-01', 'CONTOH A', 0, 1)] }, { rows: [l('2026-10-01', 'CONTOH A', 0, 4), l('2026-12-01', 'CONTOH A', 0, 99)] });
  assert.deepEqual(s.harian, { 'CONTOH A': { '2026-12-01': { lead: 5, closing: 2 }, '2026-10-01': { lead: 4, closing: 0 } } });
  assert.equal(s.sampai, '2026-12-31'); assert.equal(s.tanpaCabang, 18);
});
