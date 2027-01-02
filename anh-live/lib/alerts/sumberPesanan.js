// Baris order ERP menjadi angka harian per cabang untuk alert.
// PRIVASI: nomor HP hanya dipakai mencocokkan tester di memori server. Yang keluar hanya jumlah.
import { parseDmy, parseEkor, parseRupiah } from '../erp.js';
import { jenis, nomorHp } from '../testerAgg.js';
import { tambahHari } from './kalender.js';

const SAMA = { 'TANGERANG SELATAN': 'TANGSEL', 'TANGERANG PUSAT': 'TANGKOT', 'JAKARTA TIMUR': 'PULOGADUNG' };
export const TUTUP = ['MAKASSAR', 'MEDAN', 'PALEMBANG', 'PEKALONGAN', 'TEGAL', 'KLATEN'];
export const OBSERVASI = 30;
export const namaCabang = (s) => { const u = String(s || '').trim().toUpperCase(); return SAMA[u] || u; };
const iso = (s) => { const p = parseDmy(String(s || '').trim().split(/\s+/)[0]); return p ? `${p.year}-${String(p.month).padStart(2, '0')}-${String(p.day).padStart(2, '0')}` : null; };

export function kategori(r) {
  if (/[A-Z]+\s*\/\s*[1-9]/i.test(r.kode_kambing || '')) return /AQIQAH/i.test(r.akad || '') ? 'aqiqah' : 'kambingLain';
  const j = jenis(r);
  if (j === 'tester') return 'tester';
  if (/TASNEEM/i.test(r.tambahan || '')) return 'tasneem';
  return j === 'order' ? 'katering' : 'lainnya';
}

export function susunPesanan(rows, { dari, sampai }) {
  const seen = new Set(), harian = {}, pesanHp = new Map(), tester = [];
  let tanpaWaktu = 0;
  for (const r of rows) {
    const cab = namaCabang(r.cabang), tgl = iso(r.tgl_pesan);
    if (!cab || TUTUP.includes(cab) || !tgl) continue;
    const key = r.nomor_order ? `${cab}:${r.nomor_order}` : null;
    if (key && seen.has(key)) continue;
    if (key) seen.add(key);
    const k = kategori(r), hp = r.hp || [...new Set([...nomorHp(r.hp1), ...nomorHp(r.hp2)])];
    if (tgl >= dari && tgl <= sampai) {
      const h = ((harian[cab] ||= {})[tgl] ||= {});
      h[k] = (h[k] || 0) + 1;
      if (k === 'aqiqah') { h.ekor = (h.ekor || 0) + parseEkor(r.kode_kambing); h.omzet = (h.omzet || 0) + parseRupiah(r.total_transaksi); }
    }
    if (k === 'aqiqah') for (const x of hp) { if (!pesanHp.has(x)) pesanHp.set(x, []); pesanHp.get(x).push(tgl); }
    if (k === 'tester') {
      const t = iso(r.tgl_jam_ds_menyerahkan_masakan);
      if (t) tester.push({ t, cab, hp }); else if (tgl >= dari && tgl <= sampai) tanpaWaktu++;
    }
  }
  // Satu orang dihitung sekali, di penerimaan pertamanya. Tester tanpa HP tidak bisa dicocokkan, tetapi tetap penerima.
  const orang = new Map(), daftar = [];
  for (const t of tester.sort((a, b) => (a.t < b.t ? -1 : 1))) {
    const o = t.hp.map((h) => orang.get(h)).find(Boolean) || { t: t.t, cab: t.cab, hp: new Set() };
    if (!o.hp.size) daftar.push(o);
    for (const h of t.hp) { o.hp.add(h); orang.set(h, o); }
  }
  const testerTerima = {};
  for (const o of daftar) {
    if (o.t < dari || o.t > sampai) continue;
    const c = ((testerTerima[o.cab] ||= {})[o.t] ||= { penerima: 0, pesan: 0 }), batas = tambahHari(o.t, OBSERVASI);
    c.penerima++;
    if ([...o.hp].some((h) => (pesanHp.get(h) || []).some((d) => d >= o.t && d <= batas))) c.pesan++;
  }
  return { dari, sampai, harian, testerTerima, testerTanpaWaktuTerima: tanpaWaktu };
}

// Hari di dalam rentang `baru` diganti seluruhnya, hari sebelumnya dipertahankan.
export function gabungPesanan(lama, baru) {
  if (!lama) return baru;
  if (baru.sampai < lama.sampai) throw new Error(`Periode ${baru.dari} s.d. ${baru.sampai} lebih lama dari data yang sudah ada`);
  if (tambahHari(lama.sampai, 1) < baru.dari) throw new Error(`Ada celah data pesanan antara ${lama.sampai} dan ${baru.dari}`);
  const o = { ...baru, dari: lama.dari < baru.dari ? lama.dari : baru.dari };
  for (const k of ['harian', 'testerTerima']) {
    o[k] = structuredClone(baru[k]);
    for (const c in lama[k]) for (const d in lama[k][c]) if (d < baru.dari) (o[k][c] ||= {})[d] = lama[k][c][d];
  }
  return o;
}
