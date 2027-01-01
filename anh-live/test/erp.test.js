// Jalankan: node --test   (data dummy, tidak memanggil API)
import test from 'node:test';
import assert from 'node:assert/strict';
import { ambilBulan, ambilBarisBulan } from '../lib/erpAgg.js';
import handler from '../api/pesanan.js';
import '../public/erp-data.js';

const baris = (o) => ({ cabang: 'SURABAYA', nomor_order: '1', tgl_pesan: '20-12-2026', nama: 'NAMA RAHASIA', hp1: '080000000000',
  alamat: 'ALAMAT RAHASIA', kecamatan: 'RUNGKUT', tgl_lahir_anak: '10-12-2026', kode_kambing: '- B/1\n- JB/2', tambahan: '- PAKET NIKMAT/1',
  sumber_info: 'Instagram Organik', ...o });
const palsu = (isi) => async (_u, opt) => {
  const data = isi[opt.body.replace('tgl_kirim=', '')] || [];
  return { ok: true, json: async () => ({ success: true, jumlah_data: data.length, data }) };
};
const ISI = {
  '05-01-2027': [baris({}), baris({}), baris({ nomor_order: '2', tgl_pesan: '02-01-2027', tgl_lahir_anak: '01-01-0001', sumber_info: 'TIK TOK' }),
    baris({ nomor_order: '3', cabang: 'MEDAN' }), baris({ nomor_order: '4', tgl_pesan: '03-01-2027', tgl_lahir_anak: null })],
};
const res = () => ({ h: {}, setHeader(k, v) { this.h[k] = v; }, status(c) { this.code = c; return this; }, json(b) { this.body = b; return this; } });

test('hanya angka gabungan, tanpa data pelanggan', async () => {
  const a = await ambilBulan('2027-01', { fetchFn: palsu(ISI) });
  assert.doesNotMatch(JSON.stringify(a), /RAHASIA|0800|10-12-2026/);
  assert.deepEqual(a.hari, { '2026-12-20': { SURABAYA: 1 }, '2027-01-02': { SURABAYA: 1 }, '2027-01-03': { SURABAYA: 1 } });
  assert.equal(a.pipeline, 1);
  assert.deepEqual(a.kambing['2026-12-20'], { B: 1, JB: 2 });
  assert.deepEqual(a.paket, { '2026-12': { Nikmat: 1 }, '2027-01': { Nikmat: 2 } });
  assert.equal(a.karakter[2026].age_daily[10], 1);
  assert.equal(a.karakter[2027].parse_errors, 1);
});

test('dipisah per tahun pesan, hari ini ikut dihitung', async () => {
  const B = { '2027-01': await ambilBulan('2027-01', { fetchFn: palsu(ISI) }) };
  const s27 = globalThis.ERP.susun(2027, { y: 2027, m: 1, d: 3 }, B), s26 = globalThis.ERP.susun(2026, { y: 2027, m: 1, d: 3 }, B);
  assert.equal(s27.summary.this_month, 2);
  assert.equal(s27.summary.last_month_same_day, 0);
  assert.equal(globalThis.ERP.susun(2027, { y: 2027, m: 1, d: 20 }, B).summary.last_month_same_day, 1);
  assert.equal(globalThis.ERP.susun(2027, { y: 2027, m: 1, d: 20 }, B).summary.ekor_last_month_same_day, 3);
  assert.equal(s27.summary.ekor_last_month_same_day, 0);
  assert.deepEqual(s27.kambing.this_month, { B: 2, JB: 4 });
  assert.deepEqual(s27.sumber_bulanan, { 1: { TikTok: 1, Instagram: 1 } });
  assert.deepEqual(s27.pipeline.table, [{ bulan_kirim: 1, total_lintas_bulan: 1 }]);
  assert.deepEqual(s26.daily.daily, [{ date: '2026-12-20', count: 1 }]);
  assert.equal(s26.weekly.totals.W53, 2); // 2 dan 3 Jan 2027 masih minggu ISO 53 tahun 2026
});

test('bulan kirim melewati akhir tahun', () => {
  const b = globalThis.ERP.bulanKirim(2026, { y: 2027, m: 1, d: 1 });
  assert.equal(b[0], '2026-01'); assert.equal(b.at(-1), '2027-03');
  assert.deepEqual(globalThis.ERP.bulanKirim(2027, { y: 2027, m: 1, d: 1 }), ['2026-12', '2027-01', '2027-02', '2027-03', '2027-04']);
  assert.deepEqual(globalThis.ERP.bulanKirim(2027, { y: 2027, m: 2, d: 1 })[0], '2027-01');
});

test('jawaban tidak utuh dianggap gagal, bukan nol', async () => {
  const rusak = async () => ({ ok: true, json: async () => ({ success: true, jumlah_data: 5, data: [] }) });
  await assert.rejects(ambilBarisBulan('2027-02', { fetchFn: rusak, paralel: 28, jeda: 1 }), /gagal dibaca/);
});

test('parameter asing dan bulan di luar rentang ditolak tanpa memanggil API', async () => {
  for (const q of [{}, { kirim: '2025-12' }, { kirim: '2099-01' }, { kirim: '2026-13' }, { kirim: '2026-05', x: '1' }]) {
    const r = res(); await handler({ method: 'GET', query: q }, r);
    assert.equal(r.code, 400); assert.equal(r.h['Cache-Control'], 'no-store');
  }
});
