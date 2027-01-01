// Angka gabungan dari API order ERP, per bulan KIRIM, untuk dashboard.
// PRIVASI: baris mentah hanya diproses di memori server. Yang keluar hanya jumlah;
// nama, nomor HP, alamat, nama anak, dan tanggal lahir tidak pernah dikirim ke browser.
import { ERP_API_URL, parseDmy } from './erp.js';

export const BULAN_AWAL = '2026-01';
const CLOSED = ['MAKASSAR', 'MEDAN', 'PALEMBANG', 'PEKALONGAN', 'TEGAL', 'KLATEN'];
const SEHARI = 86400000;
const pad = (n) => String(n).padStart(2, '0');
const iso = (p) => `${p.year}-${pad(p.month)}-${pad(p.day)}`;
const tambah = (o, k, n = 1) => { o[k] = (o[k] || 0) + n; };
const anak = (o, k) => (o[k] ||= {});

export function normSumber(s) {
  const u = String(s || '').toUpperCase();
  const daftar = [['Referensi', /REFERENSI|SDR/], ['Repeat Order', /RE ORDER|REPEAT/], ['Instagram', /INSTAGRAM/],
    ['Website', /WEB/], ['Facebook', /FACEBOOK/], ['Banner', /BANNER/], ['GMB', /GMB|GOOGLE(?! ADS)/],
    ['Brosur', /BROSUR/], ['TikTok', /TIK ?TOK/]];
  const hit = daftar.find(([, re]) => re.test(u));
  return hit ? hit[0] : 'Lainnya';
}

export function normPaket(s) {
  const u = String(s || '').toUpperCase();
  return ['Luxury', 'Nikmat', 'Praktis', 'Hemat'].find((p) => u.includes(p.toUpperCase())) || null;
}

function ekorPerKode(s) {
  const out = {};
  for (const m of String(s || '').toUpperCase().matchAll(/\b([A-Z]+)\s*\/\s*(\d+)/g)) tambah(out, m[1], Number(m[2]));
  return out;
}

function kelompokUsia(h) {
  const batas = [[7, '0-7'], [30, '8-30'], [90, '1-3bln'], [365, '3bln-1thn'], [1825, '1-5thn'], [3650, '5-10thn'], [7300, '10-20thn']];
  if (h < 0) return 'preorder';
  const hit = batas.find(([b]) => h <= b);
  return hit ? hit[1] : '20thn+';
}

// Satu order bisa berisi beberapa anak; dipakai tanggal lahir pertama yang terbaca.
// Isian asal seperti 01-01-0001 dianggap tidak terbaca.
function tglLahir(s) {
  const m = String(s || '').match(/(\d{1,2})[-/](\d{1,2})[-/](\d{4})/);
  return m && +m[3] >= 1920 && +m[2] <= 12 && +m[2] && +m[1] ? Date.UTC(+m[3], +m[2] - 1, +m[1]) : null;
}

// hari & kambing per tanggal pesan, sumber & paket per bulan pesan, kecamatan & karakter per tahun pesan.
// pipeline: jumlah order bulan kirim ini yang dipesan di bulan sebelumnya.
function kosong() {
  return { hari: {}, sumber: {}, paket: {}, kambing: {}, kecamatan: {}, pipeline: 0, karakter: {} };
}

// rows: baris mentah API untuk tanggal kirim di satu bulan
export function gabungkan(rows, bulanKirim) {
  const a = kosong();
  const seen = new Set();
  for (const r of rows) {
    const cab = String(r.cabang || '').trim().toUpperCase();
    const p = parseDmy(r.tgl_pesan);
    if (!cab || CLOSED.includes(cab) || !p) continue;
    const tgl = iso(p), bln = tgl.slice(0, 7), thn = tgl.slice(0, 4);
    const key = r.nomor_order ? `${cab}:${r.nomor_order}` : null;
    if (key && seen.has(key)) continue;
    if (key) seen.add(key);
    if (bulanKirim > bln) a.pipeline++;
    if (bln < BULAN_AWAL) continue;

    tambah(anak(a.hari, tgl), cab);
    tambah(anak(anak(a.sumber, bln), cab), normSumber(r.sumber_info));
    const pk = normPaket(r.tambahan);
    if (pk) tambah(anak(a.paket, bln), pk);
    const ekor = ekorPerKode(r.kode_kambing);
    for (const k in ekor) tambah(anak(a.kambing, tgl), k, ekor[k]);
    const kec = String(r.kecamatan || '').trim().toUpperCase();
    if (kec && kec !== '-') tambah(anak(anak(a.kecamatan, thn), cab), kec);

    const k = (a.karakter[thn] ||= { total_rows: 0, total_with_birth: 0, parse_errors: 0, age_buckets: {}, age_daily: {}, hari_pesan: {}, hari_kirim: {} });
    const pesan = Date.UTC(p.year, p.month - 1, p.day);
    k.total_rows++;
    tambah(k.hari_pesan, new Date(pesan).getUTCDay());
    const kr = parseDmy(r._kirim);
    if (kr) tambah(k.hari_kirim, new Date(Date.UTC(kr.year, kr.month - 1, kr.day)).getUTCDay());
    const adaLahir = String(r.tgl_lahir_anak || '').trim();
    const lahir = tglLahir(adaLahir);
    if (lahir === null) {
      tambah(k.age_buckets, 'unknown');
      if (adaLahir && adaLahir !== '-') k.parse_errors++;
      continue;
    }
    k.total_with_birth++;
    const usia = Math.floor((pesan - lahir) / SEHARI);
    tambah(k.age_buckets, kelompokUsia(usia));
    if (usia >= 0 && usia <= 60) tambah(k.age_daily, usia);
  }
  return a;
}

// Ambil satu tanggal kirim. Jawaban yang tidak utuh dianggap gagal, bukan "0 order".
async function ambilHari(tgl, fetchFn, jeda) {
  let err;
  for (let i = 0; i < 4; i++) {
    if (i) await new Promise((r) => setTimeout(r, jeda * 2 ** i));
    try {
      const res = await fetchFn(ERP_API_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
          Accept: 'application/json',
          'User-Agent': 'Mozilla/5.0 (compatible; ANH-Dashboard/1.0)',
        },
        body: `tgl_kirim=${tgl}`,
        signal: AbortSignal.timeout(30000),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const j = await res.json();
      if (j.success === false || !Array.isArray(j.data) || (j.jumlah_data !== undefined && Number(j.jumlah_data) !== j.data.length)) throw new Error('jawaban tidak utuh');
      return j.data.map((r) => ({ ...r, _kirim: tgl }));
    } catch (e) { err = e; }
  }
  throw new Error(`Order tanggal kirim ${tgl} gagal dibaca: ${err.message}`);
}

// Baris mentah satu bulan kirim (berisi data pelanggan): hanya untuk diolah di server.
export async function ambilBarisBulan(bulan, { fetchFn = fetch, paralel = 8, jeda = 500 } = {}) {
  const [y, m] = bulan.split('-').map(Number);
  const n = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const tanggal = Array.from({ length: n }, (_, i) => `${pad(i + 1)}-${pad(m)}-${y}`);
  const hasil = Array(n);
  let idx = 0;
  await Promise.all(Array.from({ length: paralel }, async () => {
    while (idx < n) { const i = idx++; hasil[i] = await ambilHari(tanggal[i], fetchFn, jeda); }
  }));
  return hasil.flat();
}

export async function ambilBulan(bulan, opsi) {
  return gabungkan(await ambilBarisBulan(bulan, opsi), bulan);
}
