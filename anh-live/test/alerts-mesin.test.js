// Jalankan: node --test   (data dummy, tidak memanggil API)
import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluasi } from '../lib/alerts/mesin.js';
import { susunKonfig, BAWAAN } from '../lib/alerts/konfigurasi.js';
import { jendela, lebaranBeda, bulanTutup } from '../lib/alerts/kalender.js';
import { HARI_INI, data, keu, bulanKeu, deretHari, pesananHarian, ambil } from './alerts-data.js';

const A = 'CONTOH A';
const keuangan = (isi, x = {}) => ({ keuangan: { bulan: { [A]: bulanKeu('2025-01', '2026-11', isi) }, ...x } });
const jalan = (o, k) => evaluasi(data(o), susunKonfig(k));
const th = (b) => b.slice(0, 4);

test('jendela 28 hari dan pembanding tahun lalu jatuh di hari yang sama', () => {
  assert.deepEqual(jendela('2026-12-19', 28, 0), { dari: '2026-11-22', sampai: '2026-12-19' });
  const l = jendela('2026-12-19', 28, 364);
  assert.equal(new Date(l.dari).getUTCDay(), new Date('2026-11-22').getUTCDay());
});
test('bulan dianggap closing mulai tanggal 15 bulan berikutnya', () => {
  assert.equal(bulanTutup('2027-01-14', 15), '2026-11');
  assert.equal(bulanTutup('2027-01-15', 15), '2026-12');
});
test('pergeseran Ramadan antar tahun terdeteksi', () => {
  assert.equal(lebaranBeda({ dari: '2026-02-18', sampai: '2026-03-17' }, { dari: '2025-02-19', sampai: '2025-03-18' }) > 5, true);
  assert.equal(lebaranBeda({ dari: '2026-08-01', sampai: '2026-08-28' }, { dari: '2025-08-02', sampai: '2025-08-29' }), 0);
});

test('pesanan turun di dua periode sebanding memicu alert', () => {
  const r = jalan({ pesanan: pesananHarian((d) => ({ aqiqah: d >= '2026-10-25' ? 1 : 2, ekor: d >= '2026-10-25' ? 1 : 2, omzet: d >= '2026-10-25' ? 3e6 : 6e6 })) });
  const h = ambil(r, 'A1');
  assert.equal(h.status, 'aktif');
  assert.deepEqual([h.aktual, h.baseline, h.perubahanPct], [28, 56, -50]);
  assert.equal(h.dampakRp, -84e6);
});
test('pesanan turun hanya di satu periode belum menjadi alert', () => {
  const r = jalan({ pesanan: pesananHarian((d) => { const n = d >= '2026-11-22' ? 1 : 2; return { aqiqah: n, ekor: n, omzet: n * 3e6 }; }) });
  assert.equal(ambil(r, 'A1').status, 'aman');
});
test('cabang kecil yang turun dari 1 ke 0 tidak memicu alert', () => {
  const r = jalan({ pesanan: pesananHarian((d) => (d < '2026-10-01' && d.endsWith('-05') ? { aqiqah: 1, ekor: 1, omzet: 3e6 } : null)) });
  assert.equal(ambil(r, 'A1').status, 'sampel_kecil');
});
test('periode sebelum cakupan data bukan nol, melainkan data kurang', () => {
  const r = jalan({ pesanan: { ...pesananHarian(() => ({ aqiqah: 2, ekor: 2, omzet: 6e6 })), dari: '2026-06-01' } });
  assert.equal(ambil(r, 'A1').status, 'data_kurang');
});

test('omzet bulan closing turun di atas ambang', () => {
  const h = ambil(jalan(keuangan((b) => ({ pendapatan: b === '2026-11' ? 80e6 : 100e6 }))), 'A2');
  assert.equal(h.status, 'aktif'); assert.equal(h.perubahanPct, -20); assert.equal(h.dampakRp, -20e6);
});
test('ambang bisa diatur per cabang tanpa mengubah cabang lain', () => {
  const o = keuangan((b) => ({ pendapatan: b === '2026-11' ? 80e6 : 100e6 }));
  assert.equal(ambil(jalan(o, { cabang: { [A]: { A2: { turunPct: 30 } } } }), 'A2').status, 'aman');
  assert.equal(ambil(jalan(o, { cabang: { LAIN: { A2: { turunPct: 30 } } } }), 'A2').status, 'aktif');
});
test('bulan berjalan yang belum closing tidak dinilai, hanya ditandai sementara', () => {
  const o = keuangan(() => ({})); o.keuangan.bulan[A]['2026-12'] = keu({ pendapatan: 10e6 });
  const h = ambil(jalan(o), 'A2');
  assert.equal(h.status, 'aman'); assert.equal(h.periode.aktual, '2026-11');
  assert.equal(h.sementara.bulan, '2026-12');
});
test('bulan yang sudah lewat tetapi laporannya belum lengkap berstatus belum closing', () => {
  const o = keuangan(() => ({})); o.keuangan.bulan[A]['2026-11'] = keu({ ekor: 0 });
  for (const k of ['A2', 'A3', 'A4', 'A5']) assert.equal(ambil(jalan(o), k).status, 'belum_closing', k);
});
test('bulan kosong bukan nol', () => {
  const o = keuangan(() => ({})); delete o.keuangan.bulan[A]['2025-11'];
  assert.equal(ambil(jalan(o), 'A2').status, 'data_kurang');
});
test('laba turun persentase besar tetapi nominal kecil tidak dinaikkan', () => {
  const o = keuangan((b) => ({ pendapatan: 10e6, margin: th(b) === '2026' ? 0.1 : 0.2 }));
  assert.equal(ambil(jalan(o), 'A3').status, 'sampel_kecil');
});
test('laba dan margin turun memicu alert', () => {
  const r = jalan(keuangan((b) => ({ margin: b >= '2026-09' ? 0.1 : 0.2 })));
  assert.equal(ambil(r, 'A3').perubahanPct, -50);
  const m = ambil(r, 'A4');
  assert.deepEqual([m.status, m.aktual, m.baseline, m.perubahan], ['aktif', 10, 20, -10]);
  assert.equal(m.dampakRp, -30e6);
});
test('rugi dua bulan berturut-turut, bukan satu bulan', () => {
  const rugi = (n) => ambil(jalan(keuangan((b) => ({ margin: b >= n ? -0.05 : 0.2 }))), 'A5');
  assert.equal(rugi('2026-11').status, 'aman');
  const h = rugi('2026-10'); assert.equal(h.status, 'aktif'); assert.equal(h.persistensi, 2); assert.equal(h.dampakRp, -10e6);
});
test('HPP per ekor naik karena komposisi kambing tidak dianggap kenaikan HPP sejenis', () => {
  const baru = (b) => b >= '2026-09';
  const campur = jalan(keuangan((b) => (baru(b) ? { hppKambing: 40e6, omzetKambing: 100e6 } : { hppKambing: 28e6, omzetKambing: 70e6 })));
  assert.equal(ambil(campur, 'A6').status, 'aman');
  const naik = jalan(keuangan((b) => (baru(b) ? { hppKambing: 40e6, omzetKambing: 70e6 } : { hppKambing: 28e6, omzetKambing: 70e6 })));
  assert.equal(ambil(naik, 'A6').status, 'aktif');
  assert.equal(naik.alert.find((a) => a.indikator === 'A6').severity, 'watch');
});
test('kontribusi negatif per ekor', () => {
  const h = ambil(jalan(keuangan((b) => (b >= '2026-09' ? { labaKotor: 1e6 } : {}))), 'A7');
  assert.equal(h.status, 'aktif'); assert.equal(h.aktual, -75000);
});
test('target dibandingkan dengan porsi waktu berjalan, tanpa target tidak dinilai', () => {
  const isi = (b) => ({ pendapatan: th(b) === '2026' ? 80e6 : 100e6 });
  const x = { target: { [A]: { 2026: 1200e6 } } };
  const o = keuangan(isi, x); o.keuangan.bulan[A]['2025-12'] = keu();
  const h = ambil(jalan(o), 'A8');
  assert.equal(h.status, 'aktif'); assert.equal(h.baseline, 1100e6); assert.equal(h.aktual, 880e6);
  assert.equal(ambil(jalan(keuangan(isi)), 'A8').status, 'tidak_tersedia');
});

test('leads turun memicu alert, sampel kecil tidak', () => {
  const l = (n) => ({ leads: { harian: { [A]: deretHari('2026-02-01', '2026-12-19', (d) => ({ lead: d >= '2026-11-22' ? n / 2 : n, closing: 0 })) } } });
  assert.equal(ambil(jalan(l(4)), 'B1').status, 'aktif');
  assert.equal(ambil(jalan(l(0.5)), 'B1').status, 'sampel_kecil');
});
test('closing rate tanpa window observasi yang sama tidak dinilai', () => {
  const l = (isi) => ({ leads: { harian: { [A]: deretHari('2026-02-01', '2026-12-19', isi) } } });
  assert.equal(ambil(jalan(l(() => ({ lead: 10, closing: 1 }))), 'B2').status, 'tidak_tersedia');
  const h = ambil(jalan(l((d) => ({ lead: 10, closing: 2, closing30: d >= '2026-10-23' ? 1 : 2 }))), 'B2');
  assert.equal(h.status, 'aktif'); assert.deepEqual([h.aktual, h.baseline], [10, 20]);
  assert.equal(h.periode.aktual.sampai, '2026-11-19');
});

const terima = (isi) => ({ pesanan: { testerTerima: { [A]: deretHari('2026-01-01', '2026-12-19', isi) } } });
test('konversi tester hanya memakai cohort yang sudah genap 30 hari', () => {
  const h = ambil(jalan(terima((d) => ({ penerima: 1, pesan: d > '2026-11-19' ? 0 : d > '2026-08-21' ? 0.2 : 0.5 }))), 'B8');
  assert.equal(h.status, 'aktif');
  assert.equal(h.periode.aktual.sampai, '2026-11-19');
  assert.equal(h.penyebut, 90); assert.equal(Math.round(h.pembilang), 18); assert.equal(h.belumGenap, 30);
});
test('konversi tester dengan penerima sedikit tidak dinilai', () => {
  assert.equal(ambil(jalan(terima((d) => (d.endsWith('-10') ? { penerima: 1, pesan: 0 } : null))), 'B8').status, 'sampel_kecil');
});
test('cabang dengan banyak tester dan closing rendah dibanding cabang lain', () => {
  const o = terima(() => ({ penerima: 1, pesan: 0.1 }));
  for (const c of ['CONTOH B', 'CONTOH C']) o.pesanan.testerTerima[c] = deretHari('2026-01-01', '2026-12-19', () => ({ penerima: 1, pesan: 0.5 }));
  const r = jalan({ ...o, lain: { cabang: { [A]: {}, 'CONTOH B': {}, 'CONTOH C': {} } } });
  assert.equal(ambil(r, 'B10').status, 'aktif'); assert.equal(ambil(r, 'B10', 'CONTOH B').status, 'aman');
});
test('biaya iklan per pesanan naik karena biaya, bukan karena satu pesanan hilang', () => {
  const p = pesananHarian(() => ({ aqiqah: 1, ekor: 1, omzet: 3e6 }));
  const h = ambil(jalan({ pesanan: p, ...keuangan((b) => ({ iklan: b >= '2026-09' ? 6e6 : 3e6 })) }), 'B4');
  assert.equal(h.status, 'aktif'); assert.equal(h.perubahanPct, 100);
});
test('komplain berulang dengan kategori sama', () => {
  const k = { komplain: { harian: { [A]: { '2026-12-01': { kelengkapan: 2 }, '2026-12-10': { kelengkapan: 1, rasa: 1 } } } } };
  const h = ambil(jalan(k, { indikator: { C6: { aktif: true } } }), 'C6'); assert.equal(h.status, 'aktif'); assert.equal(h.aktual, 3); assert.match(h.rincian, /kelengkapan/i);
});

test('komplain mati secara bawaan sampai kategorinya diperiksa', () => {
  assert.equal(ambil(jalan({}), 'C6').status, 'nonaktif');
});

test('sumber basi, gagal, memuat, atau belum dipasang punya status sendiri dan tidak menjadi alert', () => {
  const buruk = pesananHarian((d) => { const n = d >= '2026-10-25' ? 1 : 2; return { aqiqah: n, ekor: n, omzet: n * 3e6 }; });
  const s = (x) => jalan({ pesanan: { ...buruk, ...x } });
  assert.equal(ambil(s({ diperbarui: '2026-12-15T00:00:00Z' }), 'A1').status, 'data_basi');
  assert.equal(ambil(s({ status: 'gagal' }), 'A1').status, 'gagal');
  assert.equal(ambil(s({ status: 'memuat' }), 'A1').status, 'memuat');
  const r = s({ status: 'belum_dipasang' });
  assert.equal(ambil(r, 'A1').status, 'tidak_tersedia'); assert.equal(r.alert.length, 0);
});
test('indikator tanpa sumber data selalu tidak tersedia beserta alasannya', () => {
  const r = jalan({});
  for (const k of ['B3', 'B5', 'B7', 'B9', 'C1', 'C2', 'C3', 'C4', 'C5', 'C7']) {
    const i = r.indikator.find((x) => x.kode === k);
    assert.equal(i.kesiapan, 'belum_tersedia', k); assert.ok(i.kurang.length > 10, k);
  }
});
test('indikator bisa dimatikan lewat konfigurasi', () => {
  const o = keuangan((b) => ({ pendapatan: b === '2026-11' ? 80e6 : 100e6 }));
  assert.equal(ambil(jalan(o, { indikator: { A2: { aktif: false } } }), 'A2').status, 'nonaktif');
});
test('konfigurasi yang tidak dikenal atau di luar batas ditolak', () => {
  assert.throws(() => susunKonfig({ indikator: { A2: { turunPct: -5 } } }), /turunPct/);
  assert.throws(() => susunKonfig({ indikator: { A2: { ngawur: 1 } } }), /ngawur/);
  assert.throws(() => susunKonfig({ indikator: { Z9: { aktif: true } } }), /Z9/);
  assert.equal(BAWAAN.indikator.A2.turunPct, 15);
});

const sev = (r, k) => r.alert.find((a) => a.indikator === k)?.severity;
test('severity mengikuti dampak dan lamanya masalah, bukan persentase saja', () => {
  const kecil = jalan(keuangan((b) => ({ pendapatan: b === '2026-11' ? 40e6 : 65e6 })));
  const besar = jalan(keuangan((b) => ({ pendapatan: b >= '2026-08' ? 1600e6 : 2000e6 })));
  assert.equal(sev(kecil, 'A2'), 'watch');
  assert.notEqual(sev(besar, 'A2'), 'watch');
});
test('rugi besar yang menetap menjadi critical, rugi kecil tidak', () => {
  assert.equal(sev(jalan(keuangan((b) => ({ pendapatan: 300e6, margin: b >= '2026-08' ? -0.15 : 0.2 }))), 'A5'), 'critical');
  assert.notEqual(sev(jalan(keuangan((b) => ({ pendapatan: 20e6, margin: b >= '2026-10' ? -0.05 : 0.2 }))), 'A5'), 'critical');
});
test('indikator proksi tidak pernah critical', () => {
  const r = jalan(keuangan((b) => (b >= '2026-09' ? { hppKambing: 900e6, omzetKambing: 950e6 } : { hppKambing: 300e6, omzetKambing: 950e6 })));
  assert.equal(sev(r, 'A6'), 'watch');
});
test('alert satu cabang digabung menjadi satu prioritas, maksimal tiga cabang', () => {
  const bulan = {}, cabang = {};
  for (const [i, c] of ['P', 'Q', 'R', 'S'].entries()) { cabang[c] = {}; bulan[c] = bulanKeu('2025-01', '2026-11', (b) => ({ pendapatan: 1000e6 * (i + 1), margin: b >= '2026-08' ? 0.05 : 0.2 })); }
  const r = jalan({ keuangan: { bulan }, lain: { cabang } });
  assert.equal(r.prioritas.length, 4); assert.equal(r.top3.length, 3);
  assert.equal(r.top3[0].cabang, 'S'); assert.ok(r.top3[0].alert.length >= 2);
});
test('setiap alert membawa baseline, sumber, alasan, rekomendasi, dan langkah verifikasi', () => {
  const r = jalan(keuangan((b) => ({ pendapatan: 300e6, margin: b >= '2026-09' ? 0.1 : 0.2 })));
  for (const a of r.alert) for (const k of ['baseline', 'sumber', 'dataPer', 'alasan', 'rekomendasi', 'verifikasi', 'picUsulan', 'tenggatUsulan', 'perspektif']) assert.ok(a[k] !== undefined && a[k] !== '', `${a.indikator}.${k}`);
});
test('ringkasan menghitung cabang, dan cabang tanpa data tidak dihitung aman', () => {
  const r = jalan({ lain: { cabang: { [A]: {}, KOSONG: {} } }, ...keuangan((b) => ({ margin: b >= '2026-09' ? 0.1 : 0.2 })) });
  assert.equal(r.ringkasan.critical + r.ringkasan.warning + r.ringkasan.watch, 1);
  assert.equal(r.ringkasan.tanpaData, 1);
  assert.equal(r.hariIni, HARI_INI);
});
test('sel laporan yang kosong berarti data kurang, bukan nol', () => {
  const o = keuangan(() => ({})); for (const f of ['iklan', 'hppKambing', 'transport', 'laba']) delete o.keuangan.bulan[A]['2026-11'][f];
  const r = jalan({ ...o, pesanan: pesananHarian(() => ({ aqiqah: 1, ekor: 1, omzet: 3e6 })) });
  for (const k of ['A3', 'A4', 'A5', 'A6', 'A7', 'B4']) assert.equal(ambil(r, k).status, 'data_kurang', k);
  assert.match(ambil(r, 'B4').catatan[0], /biaya iklan/i);
});
test('biaya kendaraan yang kosong disebut, tidak membuat angka rusak', () => {
  const o = keuangan(() => ({ labaKotor: 1e6 })); delete o.keuangan.bulan[A]['2026-11'].kendaraan;
  const h = ambil(jalan(o), 'A7');
  assert.equal(h.aktual, -75000); assert.match(h.catatan.join(), /kendaraan 2026-11/);
});
test('dampak disetarakan laba per bulan supaya omzet setahun tidak mengalahkan laba tiga bulan', () => {
  const bulan = {}, cabang = { OMZET: {}, LABA: {} };
  bulan.OMZET = bulanKeu('2025-01', '2026-11', (b) => ({ pendapatan: th(b) === '2026' ? 88e6 : 100e6, labaKotor: th(b) === '2026' ? 30.8e6 : 35e6 }));
  bulan.OMZET['2025-12'] = keu();
  bulan.LABA = bulanKeu('2025-01', '2026-11', (b) => ({ margin: b >= '2026-10' ? 0.03 : 0.2 }));
  const r = jalan({ keuangan: { bulan, target: { OMZET: { 2026: 1200e6 } } }, lain: { cabang } });
  const a8 = r.alert.find((a) => a.id === 'A8:OMZET'), a3 = r.alert.find((a) => a.id === 'A3:LABA');
  assert.ok(a8.dampakRp < a3.dampakRp, 'nominal omzet setahun memang lebih besar');
  assert.equal(a8.dampakBulanan, Math.round((a8.dampakRp / 11) * 0.35));
  assert.equal(a3.dampakBulanan, Math.round(a3.dampakRp / 3));
  assert.equal(r.top3[0].cabang, 'LABA');
  assert.equal(r.top3[0].dampakBulanan, Math.min(...r.alert.filter((a) => a.cabang === 'LABA').map((a) => a.dampakBulanan)));
});
test('rugi kecil yang lama tetap warning dan urutannya di bawah penurunan laba besar', () => {
  const bulan = { KECIL: bulanKeu('2025-01', '2026-11', (b) => ({ pendapatan: 30e6, margin: b >= '2026-06' ? -0.2 : 0.2 })), BESAR: bulanKeu('2025-01', '2026-11', (b) => ({ pendapatan: 1500e6, margin: b >= '2026-09' ? 0.15 : 0.2 })) };
  const r = jalan({ keuangan: { bulan }, lain: { cabang: { KECIL: {}, BESAR: {} } } });
  assert.deepEqual(r.top3.map((p) => [p.cabang, p.severity]), [['BESAR', 'warning'], ['KECIL', 'warning']]);
});
test('ada ekor tetapi omzet hampir nol berarti laporan belum lengkap, bukan omzet anjlok', () => {
  const o = keuangan(() => ({})); Object.assign(o.keuangan.bulan[A]['2026-11'], { pendapatan: 1000, ekor: 2, omzetKambing: 0, biaya: 8e6, laba: -8e6 });
  assert.equal(ambil(jalan(o), 'A2').status, 'belum_closing');
});
