// Jalankan: node --test   (data dummy, tidak mengirim apa pun)
import test from 'node:test';
import assert from 'node:assert/strict';
import { perbarui, ubahStatus, rencanaNotifikasi } from '../lib/alerts/siklus.js';
import { BAWAAN } from '../lib/alerts/konfigurasi.js';

const U = BAWAAN.umum, ID = 'A5:CONTOH A';
const a = (severity = 'warning', o = {}) => ({ id: ID, indikator: 'A5', cabang: 'CONTOH A', severity, skor: 4, dampakRp: -5e6, nama: 'Rugi', picUsulan: 'Kepala Cabang CONTOH A', tenggatUsulan: '2026-12-27', ...o });
const ev = (hariIni, alert, status = 'aman') => ({ hariIni, alert, hasil: alert.length ? alert.map((x) => ({ indikator: x.indikator, cabang: x.cabang, status: 'aktif' })) : [{ indikator: 'A5', cabang: 'CONTOH A', status }] });
const mulai = () => perbarui({}, ev('2026-12-20', [a()]), U);
const oleh = { nama: 'Manajer Uji', peran: 'manajer' };

test('alert baru berstatus New dan tercatat di jejak audit', () => {
  const s = mulai()[ID];
  assert.equal(s.status, 'New'); assert.equal(s.pic, 'Kepala Cabang CONTOH A'); assert.equal(s.audit.length, 1); assert.equal(s.audit[0].oleh, 'sistem');
});
test('evaluasi berulang tidak membuat alert ganda', () => {
  const s = perbarui(mulai(), ev('2026-12-21', [a()]), U);
  assert.equal(Object.keys(s).length, 1); assert.equal(s[ID].audit.length, 1); assert.equal(s[ID].terakhirTerlihat, '2026-12-21');
});
test('kenaikan severity dicatat', () => {
  assert.match(perbarui(mulai(), ev('2026-12-21', [a('critical')]), U)[ID].audit.at(-1).catatan, /warning.*critical/);
});
test('kondisi pulih dua hari evaluasi berbeda baru ditutup', () => {
  let s = perbarui(mulai(), ev('2026-12-21', []), U);
  s = perbarui(s, ev('2026-12-21', []), U); assert.equal(s[ID].status, 'New');
  s = perbarui(s, ev('2026-12-22', []), U); assert.equal(s[ID].status, 'Resolved');
});
test('data gagal atau basi tidak dianggap pulih', () => {
  let s = mulai();
  for (const [d, x] of [['2026-12-21', 'data_basi'], ['2026-12-22', 'gagal'], ['2026-12-23', 'belum_closing']]) s = perbarui(s, ev(d, [], x), U);
  assert.equal(s[ID].status, 'New'); assert.equal(s[ID].evaluasi, 'tertunda');
});
test('selesai wajib memuat tindakan dan bukti', () => {
  assert.throws(() => ubahStatus(mulai()[ID], { status: 'Resolved' }, oleh, '2026-12-21T02:00:00Z'), /tindakan dan bukti/);
  const r = ubahStatus(mulai()[ID], { status: 'Resolved', tindakan: 'Biaya ditinjau', bukti: 'Notulen' }, oleh, '2026-12-21T02:00:00Z');
  assert.equal(r.status, 'Resolved'); assert.deepEqual([r.audit.at(-1).dari, r.audit.at(-1).ke, r.audit.at(-1).oleh], ['New', 'Resolved', 'Manajer Uji']);
});
test('setelah selesai, masih bermasalah sesudah cooldown membuka alert lagi', () => {
  const r = ubahStatus(mulai()[ID], { status: 'Resolved', tindakan: 'x', bukti: 'y' }, oleh, '2026-12-21T02:00:00Z');
  let s = perbarui({ [ID]: r }, ev('2026-12-25', [a()]), U); assert.equal(s[ID].status, 'Resolved');
  s = perbarui(s, ev('2027-01-05', [a()]), U); assert.equal(s[ID].status, 'New'); assert.match(s[ID].audit.at(-1).catatan, /masih/);
});
test('tunda butuh tanggal, dan bangun sendiri saat lewat atau menjadi critical', () => {
  assert.throws(() => ubahStatus(mulai()[ID], { status: 'Snoozed' }, oleh, '2026-12-21T02:00:00Z'), /tanggal/);
  const t = () => ({ [ID]: ubahStatus(mulai()[ID], { status: 'Snoozed', tundaSampai: '2026-12-30' }, oleh, '2026-12-21T02:00:00Z') });
  assert.equal(perbarui(t(), ev('2026-12-25', [a()]), U)[ID].status, 'Snoozed');
  assert.equal(perbarui(t(), ev('2026-12-30', [a()]), U)[ID].status, 'New');
  assert.equal(perbarui(t(), ev('2026-12-25', [a('critical')]), U)[ID].status, 'New');
});
test('perubahan dari layar yang sudah usang ditolak', () => {
  assert.throws(() => ubahStatus(mulai()[ID], { status: 'Acknowledged', versi: 99 }, oleh, '2026-12-21T02:00:00Z'), /sudah diubah/);
});

const banyak = (n, sev) => perbarui({}, ev('2026-12-20', Array.from({ length: n }, (_, i) => a(sev, { id: `A5:C${i}`, cabang: `C${i}`, skor: i }))), U);
test('rencana notifikasi: harian maksimal tiga cabang, watch hanya mingguan, tidak ada yang dikirim', () => {
  const h = rencanaNotifikasi(banyak(5, 'warning'), '2026-12-20T01:00:00Z', U);
  assert.equal(h.harian.length, 3); assert.equal(h.harian[0].cabang, 'C4'); assert.equal(h.kirim, false);
  const w = rencanaNotifikasi(banyak(2, 'watch'), '2026-12-20T01:00:00Z', U);
  assert.deepEqual([w.harian.length, w.mingguan.length], [0, 2]);
});
test('critical langsung ke PIC dan manajer, warning naik ke manajer bila tidak direspons', () => {
  assert.deepEqual(rencanaNotifikasi(banyak(1, 'critical'), '2026-12-20T01:00:00Z', U).langsung[0].tujuan, ['pic', 'manajer']);
  assert.deepEqual(rencanaNotifikasi(banyak(1, 'warning'), '2026-12-20T01:00:00Z', U).harian[0].tujuan, ['pic']);
  assert.deepEqual(rencanaNotifikasi(banyak(1, 'warning'), '2026-12-23T01:00:00Z', U).harian[0].tujuan, ['pic', 'manajer']);
});
test('alert satu cabang digabung dalam satu pesan', () => {
  const s = perbarui({}, ev('2026-12-20', [a(), a('warning', { id: 'A2:CONTOH A', indikator: 'A2' })]), U);
  const h = rencanaNotifikasi(s, '2026-12-20T01:00:00Z', U);
  assert.equal(h.harian.length, 1); assert.equal(h.harian[0].alert.length, 2);
});
test('yang sudah direncanakan tidak diulang sebelum masa jeda', () => {
  const s = banyak(1, 'critical'); s['A5:C0'].notif = { severity: 'critical', pada: '2026-12-20' };
  assert.equal(rencanaNotifikasi(s, '2026-12-22T01:00:00Z', U).langsung.length, 0);
  assert.equal(rencanaNotifikasi(s, '2026-12-28T01:00:00Z', U).langsung.length, 1);
});
