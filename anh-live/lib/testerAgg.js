// Jumlah peminta tester per bulan dan berapa yang akhirnya pesan, dari baris order ERP.
// PRIVASI: nomor HP hanya dipakai untuk mencocokkan di memori server. Yang keluar hanya jumlah per bulan.
import { parseDmy } from './erp.js';

const pad = (n) => String(n).padStart(2, '0');
const PELENGKAP = /BUMBU SACHET|^TAS |BIAYA|BONEKA|KARTU|PACKING|KRUPUK|KERUPUK|FREE|PLASTIK|GIFT/i;

export function nomorHp(v) {
  return String(v || '').split(/[/,;&]|\s{2,}/)
    .map((p) => p.replace(/\D/g, '').replace(/^62/, '').replace(/^0+/, ''))
    .filter((d) => d.length >= 9 && d.length <= 12 && new Set(d).size > 3);
}

// 'tester' = ada menu TESTER tanpa kambing dan tanpa makanan lain. 'order' = pesanan biasa.
export function jenis(r) {
  if (/[A-Z]+\s*\/\s*[1-9]/.test(r.kode_kambing || '')) return 'order';
  const baris = String(r.tambahan || '').split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const makanan = baris.some((l) => !/TESTER/i.test(l) && !PELENGKAP.test(l.replace(/^[-\s]+/, '')) && /=\s*[1-9]/.test(l));
  if (makanan) return /TESTER/i.test(r.nama_customer || '') && !baris.some((l) => /TESTER/i.test(l)) ? null : 'order';
  return baris.some((l) => /TESTER/i.test(l)) ? 'tester' : null;
}

// Hasil mulai bulan `dari`. Tiap orang dihitung sekali, di bulan tester pertamanya yang ada di rows.
export function hitungTester(rows, dari, sampai) {
  const seen = new Set(), tester = [], orderPerHp = new Map(), induk = new Map();
  const akar = (x) => { while (induk.get(x) !== x) x = induk.get(x); return x; };
  for (const r of rows) {
    const p = parseDmy(r.tgl_pesan);
    if (!p) continue;
    const key = r.nomor_order ? `${String(r.cabang || '').trim().toUpperCase()}:${r.nomor_order}` : null;
    if (key && seen.has(key)) continue;
    if (key) seen.add(key);
    const tgl = `${p.year}-${pad(p.month)}-${pad(p.day)}`;
    const hp = [...new Set([...nomorHp(r.hp1), ...nomorHp(r.hp2)])];
    const j = jenis(r);
    if (j === 'order') {
      for (const h of hp) if (!(orderPerHp.get(h) >= tgl)) orderPerHp.set(h, tgl); // simpan order terakhir
    } else if (j === 'tester') {
      if (!hp.length) hp.push(`tanpa-hp-${tester.length}`);
      for (const h of hp) if (!induk.has(h)) induk.set(h, h);
      for (const h of hp) induk.set(akar(h), akar(hp[0]));
      tester.push({ tgl, hp });
    }
  }
  const orang = new Map();
  for (const t of tester) {
    const k = akar(t.hp[0]);
    const o = orang.get(k) || { tgl: t.tgl, hp: new Set() };
    if (t.tgl < o.tgl) o.tgl = t.tgl;
    t.hp.forEach((h) => o.hp.add(h));
    orang.set(k, o);
  }
  const out = {};
  for (let b = dari; b <= sampai; b = geser(b, 1)) out[b] = { bulan: b, permintaan: 0, orang: 0, pesan: 0 };
  for (const t of tester) if (out[t.tgl.slice(0, 7)]) out[t.tgl.slice(0, 7)].permintaan++;
  for (const o of orang.values()) {
    const b = out[o.tgl.slice(0, 7)];
    if (!b) continue;
    b.orang++;
    if ([...o.hp].some((h) => orderPerHp.get(h) >= o.tgl)) b.pesan++;
  }
  return Object.values(out);
}

export function geser(bulan, n) {
  const [y, m] = bulan.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1 + n, 1)).toISOString().slice(0, 7);
}
