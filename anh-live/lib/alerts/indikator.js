// Definisi indikator. Tiap `nilai(ctx)` mengembalikan status plus angka pembandingnya untuk satu cabang.
// Status: aktif, aman, sampel_kecil, data_kurang, belum_closing, tidak_tersedia (data_basi, gagal, memuat, nonaktif diisi mesin).
// Cara menambah indikator: docs/business-alerts.md
import { OBSERVASI } from './sumberPesanan.js';
import { jendela, tambahHari, geserBulan, deretBulan, awalBulan, akhirBulan, lebaranBeda } from './kalender.js';

const bulat = (n, d = 1) => Number(n.toFixed(d));
const pct = (a, b) => bulat(((a - b) / b) * 100);
const lewat = (status, catatan) => ({ status, catatan: [catatan] });

// ---------- deret harian ----------
function jumlahHari(harian, w, k) {
  let n = 0;
  for (const d in harian || {}) if (d >= w.dari && d <= w.sampai) n += harian[d][k] || 0;
  return n;
}
const tercakup = (s, w) => s.dari <= w.dari && s.sampai >= w.sampai;

// ---------- bulan keuangan ----------
const ada = (r) => r && (r.pendapatan || r.biaya || r.ekor);
// Omzet kambing ada tetapi ekor kosong, ada ekor tetapi omzetnya hampir nol, atau biaya jauh di bawah omzet, berarti laporannya belum selesai diisi.
const lengkap = (r) => !(r.omzetKambing > 0 && !r.ekor) && !(r.ekor > 0 && r.pendapatan < 100000 * r.ekor) && !(r.biaya < 0.5 * r.pendapatan);
const KOLOM = { pendapatan: 'pendapatan', laba: 'laba', ekor: 'ekor', omzetKambing: 'omzet kambing', hppKambing: 'HPP kambing', labaKotor: 'laba kotor', iklan: 'biaya iklan', transport: 'biaya transport' };
function periksa({ keu, cab }, daftar, perlu = []) {
  const b = keu.bulan[cab] || {};
  const kosong = daftar.find((x) => !ada(b[x]));
  if (kosong) return lewat('data_kurang', `Laporan Finance ${kosong} belum ada`);
  const belum = daftar.find((x) => !lengkap(b[x]));
  if (belum) return lewat('belum_closing', `Laporan Finance ${belum} belum lengkap`);
  // Sel kosong tidak dianggap nol.
  for (const x of daftar) for (const f of perlu) if (!Number.isFinite(b[x][f])) return lewat('data_kurang', `Kolom ${KOLOM[f]} ${x} masih kosong di laporan Finance`);
  return null;
}
const jml = ({ keu, cab }, daftar, f) => daftar.reduce((a, x) => a + (typeof f === 'string' ? keu.bulan[cab][x][f] || 0 : f(keu.bulan[cab][x])), 0);
const label = (d) => (d.length > 1 ? `${d[0]} s.d. ${d.at(-1)}` : d[0]);
const lalu = (d) => d.map((x) => geserBulan(x, -12));
const rentang = (d) => ({ dari: awalBulan(d[0]), sampai: akhirBulan(d.at(-1)) });
function musim(ctx, a, b) {
  return lebaranBeda(a, b) > ctx.umum.ramadanBedaHari
    ? { kualitas: 'sedang', catatan: ['Jumlah hari Ramadan di kedua periode berbeda, jadi sebagian perubahan bisa karena musim.'] } : { catatan: [] };
}
// Berapa bulan berturut-turut (mundur dari bulan closing terakhir) kondisi `f` terpenuhi.
function beruntun(ctx, f, maks = 12) {
  let n = 0;
  while (n < maks && f(geserBulan(ctx.tutup, -n))) n++;
  return n;
}
function banding(ctx, n, perlu, f, nilai) {
  const kini = deretBulan(ctx.tutup, n), dulu = lalu(kini), x = periksa(ctx, [...kini, ...dulu], perlu);
  if (x) return { x };
  const h = { periode: { aktual: label(kini), baseline: label(dulu) }, aktual: nilai(kini), baseline: nilai(dulu), bulanDampak: n, ...musim(ctx, rentang(kini), rentang(dulu)) };
  h.persistensi = beruntun(ctx, (b) => { const k = deretBulan(b, n), d = lalu(k); return !periksa(ctx, [...k, ...d], perlu) && f(nilai(k), nilai(d)); });
  return { h, kini, dulu };
}

// ---------- perbandingan dua proporsi ----------
function z(a, n, b, m) {
  const p = (a + b) / (n + m), se = Math.sqrt(p * (1 - p) * (1 / n + 1 / m));
  return se ? (b / m - a / n) / se : 0;
}
function cohort(ctx, cab, w) {
  const t = ctx.psn.testerTerima?.[cab];
  return { n: jumlahHari(t, w, 'penerima'), x: jumlahHari(t, w, 'pesan') };
}

const RP = 'rupiah', PSN = 'pesanan', KEU = 'keuangan', LD = 'leads';
const siap = (kode, nama, kategori, sumber, satuan, urgensi, o) => ({ kode, nama, kategori, sumber, satuan, urgensi, kesiapan: 'siap', ...o });
const belum = (kode, nama, kategori, kurang) => ({ kode, nama, kategori, kesiapan: 'belum_tersedia', kurang });
const BISNIS = 'Kesehatan bisnis', MKT = 'Marketing & tester', TIM = 'Disiplin & kapasitas';

export const INDIKATOR = [
  siap('A1', 'Pesanan atau ekor turun', BISNIS, PSN, 'pesanan', 1, { dampakOmzet: true,
    rumus: 'Pesanan aqiqah 28 hari terakhir dan 28 hari sebelumnya, masing-masing dibanding 28 hari yang sama tahun lalu (geser 364 hari). Aktif bila pesanan atau ekor turun melewati ambang di kedua periode.',
    nilai(ctx, k) {
      const H = ctx.psn.harian[ctx.cab], w = [0, 1].map((i) => jendela(ctx.psn.sampai, k.hari, i * k.hari)), l = [0, 1].map((i) => jendela(ctx.psn.sampai, k.hari, i * k.hari + 364));
      if (!tercakup(ctx.psn, l[1])) return lewat('data_kurang', 'Pesanan tahun lalu belum tercakup');
      const n = (x, f) => jumlahHari(H, x, f);
      const h = { aktual: n(w[0], 'aqiqah'), baseline: n(l[0], 'aqiqah'), periode: { aktual: w[0], baseline: l[0] }, ...musim(ctx, { dari: w[1].dari, sampai: w[0].sampai }, { dari: l[1].dari, sampai: l[0].sampai }) };
      if (Math.min(h.baseline, n(l[1], 'aqiqah')) < k.minBaseline) return { ...h, status: 'sampel_kecil', catatan: [`Pembanding di bawah ${k.minBaseline} pesanan per 28 hari`] };
      const turun = (f) => [0, 1].every((i) => { const a = n(w[i], f), b = n(l[i], f); return b - a >= k.minSelisih && pct(a, b) <= -k.turunPct; });
      const e = [n(w[0], 'ekor'), n(l[0], 'ekor')];
      return { ...h, status: turun('aqiqah') || turun('ekor') ? 'aktif' : 'aman', persistensi: 2, rincian: `Ekor ${e[0]} dari ${e[1]}; periode sebelumnya ${n(w[1], 'aqiqah')} dari ${n(l[1], 'aqiqah')} pesanan`,
        dampakRp: Math.min(0, n(w[0], 'omzet') - n(l[0], 'omzet')) };
    },
  }),
  siap('A2', 'Omzet bulanan turun', BISNIS, KEU, RP, 0, { dampakOmzet: true,
    rumus: 'Pendapatan Finance bulan closing terakhir dibanding bulan yang sama tahun lalu.',
    nilai(ctx, k) {
      const uji = (a, b) => b > 0 && pct(a, b) <= -k.turunPct;
      const { x, h } = banding(ctx, 1, ['pendapatan'], uji, (d) => jml(ctx, d, 'pendapatan'));
      if (x) return x;
      h.dampakRp = h.aktual - h.baseline;
      return { ...h, status: !uji(h.aktual, h.baseline) ? 'aman' : -h.dampakRp >= k.minRp ? 'aktif' : 'sampel_kecil' };
    },
  }),
  siap('A3', 'Laba turun', BISNIS, KEU, RP, 1, {
    rumus: 'Laba Finance 3 bulan closing terakhir dibanding 3 bulan yang sama tahun lalu, dengan batas nominal minimal.',
    nilai(ctx, k) {
      const uji = (a, b) => b > 0 && pct(a, b) <= -k.turunPct;
      const { x, h } = banding(ctx, k.bulan, ['laba'], uji, (d) => jml(ctx, d, 'laba'));
      if (x) return x;
      if (h.baseline <= 0) return { ...h, status: 'sampel_kecil', catatan: ['Laba pembanding nol atau rugi, jadi persentase tidak bermakna. Lihat indikator rugi.'] };
      h.dampakRp = h.aktual - h.baseline;
      return { ...h, status: !uji(h.aktual, h.baseline) ? 'aman' : -h.dampakRp >= k.minRp ? 'aktif' : 'sampel_kecil' };
    },
  }),
  siap('A4', 'Margin laba menurun', BISNIS, KEU, 'persen', 0, {
    rumus: 'Laba dibagi pendapatan, 3 bulan closing terakhir dibanding 3 bulan yang sama tahun lalu, selisih dalam poin persentase. Dampak = selisih margin x pendapatan sekarang.',
    nilai(ctx, k) {
      const m = (d) => { const p = jml(ctx, d, 'pendapatan'); return p > 0 ? bulat((jml(ctx, d, 'laba') / p) * 100, 2) : 0; };
      const uji = (a, b) => bulat(b - a, 2) >= k.turunPoin;
      const { x, h, kini } = banding(ctx, k.bulan, ['laba', 'pendapatan'], uji, m);
      if (x) return x;
      h.dampakRp = Math.min(0, Math.round(((h.aktual - h.baseline) / 100) * jml(ctx, kini, 'pendapatan')));
      return { ...h, status: !uji(h.aktual, h.baseline) ? 'aman' : -h.dampakRp >= k.minRp ? 'aktif' : 'sampel_kecil' };
    },
  }),
  siap('A5', 'Rugi berturut-turut', BISNIS, KEU, RP, 2, {
    rumus: 'Jumlah bulan closing berturut-turut dengan laba di bawah nol. Dampak = total rugi selama deret itu.',
    nilai(ctx, k) {
      const x = periksa(ctx, deretBulan(ctx.tutup, k.minBulan), ['laba']);
      if (x) return x;
      const n = beruntun(ctx, (b) => !periksa(ctx, [b], ['laba']) && ctx.keu.bulan[ctx.cab][b].laba < 0, 24), d = deretBulan(ctx.tutup, Math.max(n, k.minBulan)), total = jml(ctx, d, 'laba');
      return { aktual: ctx.keu.bulan[ctx.cab][ctx.tutup].laba, baseline: 0, periode: { aktual: ctx.tutup, baseline: 'titik impas' }, persistensi: n, bulanDampak: d.length, rincian: n ? `Rugi ${n} bulan berturut-turut` : '', dampakRp: n ? total : 0, catatan: [],
        status: n < k.minBulan ? 'aman' : -total >= k.minRp ? 'aktif' : 'sampel_kecil' };
    },
  }),
  siap('A6', 'HPP kambing naik (proksi)', BISNIS, KEU, RP, 0, {
    kesiapan: 'proksi', kurang: 'Finance hanya mencatat total HPP kambing, belum per tipe atau paket. Proksi ini paling tinggi berstatus Watch.',
    rumus: 'HPP kambing per ekor naik melewati ambang DAN rasio HPP terhadap omzet kambing juga naik, 3 bulan dibanding tahun lalu. Syarat kedua menyaring perubahan komposisi kambing.',
    nilai(ctx, k) {
      const e = (d) => jml(ctx, d, 'ekor'), per = (d) => Math.round(jml(ctx, d, 'hppKambing') / (e(d) || 1)), rasio = (d) => (jml(ctx, d, 'hppKambing') / (jml(ctx, d, 'omzetKambing') || 1)) * 100;
      const { x, h, kini, dulu } = banding(ctx, k.bulan, ['hppKambing', 'omzetKambing', 'ekor'], (a, b) => b > 0 && pct(a, b) >= k.naikPct, per);
      if (x) return x;
      if (!h.baseline) return lewat('data_kurang', 'HPP kambing tahun lalu tidak tercatat');
      if (Math.min(e(kini), e(dulu)) < k.minEkor) return { ...h, status: 'sampel_kecil', catatan: [`Di bawah ${k.minEkor} ekor`] };
      const r = [rasio(kini), rasio(dulu)];
      return { ...h, kualitas: 'rendah', rincian: `Rasio HPP terhadap omzet kambing ${bulat(r[0])}% dari ${bulat(r[1])}%`, dampakRp: -Math.max(0, (h.aktual - h.baseline) * e(kini)),
        status: pct(h.aktual, h.baseline) >= k.naikPct && r[0] - r[1] >= k.naikPoinRasio ? 'aktif' : 'aman' };
    },
  }),
  siap('A7', 'Kontribusi per ekor negatif', BISNIS, KEU, RP, 2, {
    kesiapan: 'proksi', kurang: 'HPP dan biaya per pesanan belum ada, jadi hanya rata-rata cabang yang bisa dinilai.',
    rumus: '(Laba kotor - biaya iklan - transport - perawatan kendaraan) dibagi ekor, 3 bulan closing terakhir.',
    nilai(ctx, k) {
      const d = deretBulan(ctx.tutup, k.bulan), x = periksa(ctx, d, ['labaKotor', 'iklan', 'transport', 'ekor']);
      if (x) return x;
      const e = jml(ctx, d, 'ekor'), t = jml(ctx, d, (r) => r.labaKotor - r.iklan - r.transport - (r.kendaraan || 0)), kosong = d.filter((b) => ctx.keu.bulan[ctx.cab][b].kendaraan === undefined), h = { aktual: Math.round(t / (e || 1)), baseline: 0, periode: { aktual: label(d), baseline: 'nol' }, dampakRp: Math.min(0, t), bulanDampak: k.bulan, persistensi: 1, kualitas: 'sedang', catatan: kosong.length ? [`Biaya kendaraan ${kosong.join(', ')} kosong di laporan, jadi belum ikut dihitung.`] : [] };
      return e < k.minEkor ? { ...h, status: 'sampel_kecil' } : { ...h, status: t < 0 ? 'aktif' : 'aman' };
    },
  }),
  siap('A8', 'Tertinggal dari target omzet', BISNIS, KEU, RP, 0, { dampakOmzet: true,
    kesiapan: 'sebagian', kurang: 'Hanya ada target omzet tahunan 2026. Target pesanan, target laba, dan target 2027 belum ada.',
    rumus: 'Omzet closing sejak Januari dibanding target tahunan x porsi omzet bulan yang sama tahun lalu.',
    nilai(ctx, k) {
      const y = ctx.tutup.slice(0, 4), t = ctx.keu.target?.[ctx.cab]?.[y];
      if (!t) return lewat('tidak_tersedia', `Target omzet ${y} belum ada`);
      const d = deretBulan(ctx.tutup, Number(ctx.tutup.slice(5))), penuh = deretBulan(`${y - 1}-12`, 12), x = periksa(ctx, [...d, ...penuh], ['pendapatan']);
      if (x) return x;
      const aktual = jml(ctx, d, 'pendapatan'), baseline = Math.round((t * jml(ctx, lalu(d), 'pendapatan')) / jml(ctx, penuh, 'pendapatan')), gap = aktual - baseline;
      return { aktual, baseline, periode: { aktual: label(d), baseline: `target ${y} sesuai waktu berjalan` }, dampakRp: Math.min(0, gap), bulanDampak: d.length, persistensi: 1, catatan: [],
        status: pct(aktual, baseline) <= -k.tertinggalPct && -gap >= k.minRp ? 'aktif' : 'aman' };
    },
  }),

  siap('B1', 'Leads baru turun', MKT, LD, 'leads', 0, {
    rumus: 'Nomor unik leads 28 hari terakhir dibanding 28 hari sebelumnya. Riwayat belum genap setahun, jadi belum ada pembanding tahun lalu.',
    nilai(ctx, k) {
      const w = [0, 1, 2].map((i) => jendela(ctx.leads.sampai, k.hari, i * k.hari)), n = w.map((x) => jumlahHari(ctx.leads.harian[ctx.cab], x, 'lead'));
      if (!tercakup(ctx.leads, w[1])) return lewat('data_kurang', 'Riwayat leads belum cukup');
      const h = { aktual: n[0], baseline: n[1], periode: { aktual: w[0], baseline: w[1] }, persistensi: n[2] && pct(n[1], n[2]) <= -k.turunPct ? 2 : 1, dampakRp: null, kualitas: 'sedang',
        catatan: ['Leads tanpa kota tidak masuk hitungan cabang.', ...(lebaranBeda(w[0], w[1]) > ctx.umum.ramadanBedaHari ? ['Jumlah hari Ramadan di kedua periode berbeda.'] : [])] };
      return n[1] < k.minBaseline ? { ...h, status: 'sampel_kecil' } : { ...h, status: pct(n[0], n[1]) <= -k.turunPct ? 'aktif' : 'aman' };
    },
  }),
  siap('B2', 'Closing rate turun', MKT, LD, 'persen', 1, {
    kesiapan: 'menunggu_kolom', kurang: 'Data leads harian belum memuat closing dalam 30 hari (closing30). Closing yang ada tidak dibatasi waktu, sehingga leads lama selalu tampak lebih tinggi.',
    rumus: 'Leads yang pesan dalam 30 hari dibagi leads yang sudah genap 30 hari, dua kelompok 28 hari berurutan.',
    nilai(ctx, k) {
      const akhir = tambahHari(ctx.leads.sampai, -OBSERVASI), w = [0, 1].map((i) => jendela(akhir, k.hari, i * k.hari)), H = ctx.leads.harian[ctx.cab] || {};
      const isi = Object.entries(H).filter(([d, v]) => d >= w[1].dari && d <= akhir && v.lead);
      if (!isi.length || isi.some(([, v]) => v.closing30 === undefined)) return lewat('tidak_tersedia', 'Closing dalam 30 hari belum tersedia di data leads');
      const n = w.map((x) => jumlahHari(H, x, 'lead')), c = w.map((x) => jumlahHari(H, x, 'closing30'));
      const h = { aktual: bulat((c[0] / (n[0] || 1)) * 100), baseline: bulat((c[1] / (n[1] || 1)) * 100), pembilang: c[0], penyebut: n[0], periode: { aktual: w[0], baseline: w[1] }, persistensi: 1, dampakRp: null, kualitas: 'sedang', catatan: [] };
      return Math.min(...n) < k.minBaseline ? { ...h, status: 'sampel_kecil' } : { ...h, status: h.baseline - h.aktual >= k.turunPoin ? 'aktif' : 'aman' };
    },
  }),
  belum('B3', 'Hot leads belum di-follow-up', MKT, 'Waktu balasan keluar terakhir, jadwal follow-up yang dijanjikan, dan SLA resmi belum ada di data yang terhubung.'),
  siap('B4', 'Biaya iklan per pesanan naik', MKT, KEU, RP, 0, {
    kesiapan: 'proksi', kurang: 'Status lunas dan spend platform per cabang belum tersedia. Dipakai biaya iklan versi Finance dibagi semua pesanan aqiqah, jadi bukan biaya per akuisisi.',
    rumus: 'Biaya iklan Finance dibagi pesanan aqiqah di ERP, 3 bulan closing terakhir dibanding tahun lalu.', sumberTambahan: [PSN],
    nilai(ctx, k) {
      const kini = deretBulan(ctx.tutup, k.bulan), dulu = lalu(kini), x = periksa(ctx, [...kini, ...dulu], ['iklan']);
      if (x) return x;
      if (!tercakup(ctx.psn, rentang(dulu)) || !tercakup(ctx.psn, rentang(kini))) return lewat('data_kurang', 'Pesanan ERP untuk bulan pembanding belum tercakup');
      const n = [kini, dulu].map((d) => jumlahHari(ctx.psn.harian[ctx.cab], rentang(d), 'aqiqah')), b = [kini, dulu].map((d) => jml(ctx, d, 'iklan'));
      const h = { aktual: Math.round(b[0] / (n[0] || 1)), baseline: Math.round(b[1] / (n[1] || 1)), periode: { aktual: label(kini), baseline: label(dulu) }, bulanDampak: k.bulan, persistensi: 1, kualitas: 'sedang', rincian: `${n[0]} pesanan dari ${n[1]}`, catatan: ['Biaya versi Finance, bukan spend platform.'] };
      h.dampakRp = -Math.max(0, (h.aktual - h.baseline) * n[0]);
      if (Math.min(...n) < k.minPesanan || !b[1]) return { ...h, status: 'sampel_kecil' };
      return { ...h, status: pct(h.aktual, h.baseline) >= k.naikPct && -h.dampakRp >= k.minRp ? 'aktif' : 'aman' };
    },
  }),
  belum('B5', 'Iklan tanpa pesanan', MKT, 'Spend per kampanye dari Meta Ads dan Google Ads belum bisa dibaca, dan belum ada penghubung kampanye ke pesanan.'),
  siap('B6', 'Permintaan tester turun', MKT, PSN, 'permintaan', 0, {
    rumus: 'Pesanan tester-only 28 hari terakhir dibanding rata-rata tiga periode 28 hari sebelumnya.',
    nilai(ctx, k) {
      const w = [0, 1, 2, 3].map((i) => jendela(ctx.psn.sampai, k.hari, i * k.hari)), n = w.map((x) => jumlahHari(ctx.psn.harian[ctx.cab], x, 'tester')), baseline = bulat((n[1] + n[2] + n[3]) / 3);
      if (!tercakup(ctx.psn, w[3])) return lewat('data_kurang', 'Riwayat pesanan belum cukup');
      const h = { aktual: n[0], baseline, periode: { aktual: w[0], baseline: { dari: w[3].dari, sampai: w[1].sampai } }, persistensi: 1, dampakRp: null, kualitas: 'sedang', catatan: [] };
      return baseline < k.minBaseline ? { ...h, status: 'sampel_kecil' } : { ...h, status: pct(n[0], baseline) <= -k.turunPct ? 'aktif' : 'aman' };
    },
  }),
  belum('B7', 'Tester diterima belum ditindaklanjuti', MKT, 'Waktu tester diterima ada di ERP, tetapi catatan follow-up dan jadwal follow-up resmi belum ada.'),
  siap('B8', 'Konversi tester turun', MKT, PSN, 'persen', 1, {
    rumus: 'Penerima tester unik yang pesan aqiqah dalam 30 hari setelah diterima, dibagi penerima yang sudah genap 30 hari. 90 hari terakhir dibanding 90 hari sebelumnya.',
    nilai(ctx, k) {
      const akhir = tambahHari(ctx.psn.sampai, -OBSERVASI), w = [0, 1].map((i) => jendela(akhir, k.hari, i * k.hari)), [a, b] = w.map((x) => cohort(ctx, ctx.cab, x));
      const muda = cohort(ctx, ctx.cab, { dari: tambahHari(akhir, 1), sampai: ctx.psn.sampai });
      const h = { aktual: bulat((a.x / (a.n || 1)) * 100), baseline: bulat((b.x / (b.n || 1)) * 100), pembilang: a.x, penyebut: a.n, pembilangBaseline: b.x, penyebutBaseline: b.n, belumGenap: muda.n, periode: { aktual: w[0], baseline: w[1] }, persistensi: 1, dampakRp: null,
        catatan: ['Pencocokan lewat nomor HP. Pesanan dengan nomor lain tidak terbaca.'] };
      if (Math.min(a.n, b.n) < k.minPenerima) return { ...h, status: 'sampel_kecil' };
      return { ...h, status: h.baseline - h.aktual >= k.turunPoin && z(a.x, a.n, b.x, b.n) >= k.z ? 'aktif' : 'aman' };
    },
  }),
  belum('B9', 'Biaya per closing tester naik', MKT, 'Biaya program tester belum dicatat terpisah. Memo resmi memasukkannya ke biaya marketing cabang.'),
  siap('B10', 'Banyak tester, closing rendah', MKT, PSN, 'persen', 1, {
    rumus: 'Konversi tester cabang (90 hari, sudah genap 30 hari) dibanding gabungan cabang lain, dengan uji beda dua proporsi.',
    nilai(ctx, k) {
      const w = jendela(tambahHari(ctx.psn.sampai, -OBSERVASI), k.hari), a = cohort(ctx, ctx.cab, w), b = { n: 0, x: 0 };
      for (const c in ctx.psn.testerTerima || {}) if (c !== ctx.cab) { const q = cohort(ctx, c, w); b.n += q.n; b.x += q.x; }
      const h = { aktual: bulat((a.x / (a.n || 1)) * 100), baseline: bulat((b.x / (b.n || 1)) * 100), pembilang: a.x, penyebut: a.n, periode: { aktual: w, baseline: 'gabungan cabang lain, periode sama' }, persistensi: 1, dampakRp: null, catatan: ['Pencocokan lewat nomor HP. Pesanan dengan nomor lain tidak terbaca.'] };
      if (a.n < k.minPenerima || b.n < k.minPenerima) return { ...h, status: 'sampel_kecil' };
      return { ...h, status: h.baseline - h.aktual >= k.selisihPoin && z(a.x, a.n, b.x, b.n) >= k.z ? 'aktif' : 'aman' };
    },
  }),

  belum('C1', 'Chat tidak direspons sesuai SLA', TIM, 'SLA respons resmi belum ditemukan, dan waktu balas per chat belum masuk data yang terhubung.'),
  belum('C2', 'Follow-up yang dijanjikan terlewat', TIM, 'Janji follow-up hanya ada sebagai label bulan (FU), tanpa tanggal janji dan tanpa catatan pengerjaan.'),
  belum('C3', 'Pelanggaran IK berulang', TIM, 'Belum ada catatan pelanggaran IK yang terstruktur per cabang.'),
  belum('C4', 'Tugas prioritas lewat deadline', TIM, 'Belum ada sistem tugas yang terhubung.'),
  belum('C5', 'Beban melampaui kapasitas', TIM, 'Jumlah pesanan ada, tetapi kapasitas dapur dan admin per cabang belum pernah diukur.'),
  siap('C6', 'Komplain serupa berulang', TIM, 'komplain', 'komplain', 1, {
    kesiapan: 'menunggu_kolom', kurang: 'Log komplain ada, tetapi sebagian baris berlabel KOMPLAIN berisi pujian dan kolom kategori belum ada. Dimatikan sampai QC mengisi kategori.',
    rumus: 'Jumlah komplain dengan kategori sama di satu cabang dalam 28 hari.',
    nilai(ctx, k) {
      const w = [0, 1].map((i) => jendela(ctx.kom.sampai, k.hari, i * k.hari)), H = ctx.kom.harian[ctx.cab];
      if (!H || !tercakup(ctx.kom, w[0])) return lewat('data_kurang', 'Belum ada data survei untuk cabang ini');
      const t = {};
      for (const d in H) if (d >= w[0].dari && d <= w[0].sampai) for (const q in H[d]) t[q] = (t[q] || 0) + H[d][q];
      const top = Object.keys(t).sort((a, b) => t[b] - t[a])[0], aktual = top ? t[top] : 0;
      return { aktual, baseline: top ? jumlahHari(H, w[1], top) : 0, periode: { aktual: w[0], baseline: w[1] }, rincian: top ? `Kategori ${top}` : '', persistensi: 1, dampakRp: null, kualitas: 'rendah', catatan: [], status: aktual >= k.minKejadian ? 'aktif' : 'aman' };
    },
  }),
  belum('C7', 'Beban antar-admin timpang', TIM, 'Nama admin ada di pesanan, tetapi jam kerja, shift, dan jumlah chat per admin belum ada.'),
];
