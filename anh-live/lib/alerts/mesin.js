// Menilai semua indikator untuk semua cabang. Fungsi murni: data masuk, hasil keluar, tanpa jaringan.
import { INDIKATOR } from './indikator.js';
import { ambang } from './konfigurasi.js';
import { saran } from './rekomendasi.js';
import { bulanTutup, tambahHari } from './kalender.js';

const URUT = { critical: 0, warning: 1, watch: 2 };
const NAMA_SUMBER = { pesanan: 'ERP pesanan', keuangan: 'Laporan Finance', leads: 'Halo AI dan ERP', komplain: 'Survei pelanggan (QC)' };

// Status sumber yang menghalangi penilaian, atau null kalau sumbernya layak dipakai.
export function statusSumber(s, nama, umum, hariIni) {
  if (!s || s.status === 'belum_dipasang') return 'tidak_tersedia';
  if (s.status !== 'ok') return s.status;
  const umur = (Date.parse(hariIni + 'T23:59:59+07:00') - Date.parse(s.diperbarui)) / 3600000;
  return !(umur <= umum.basiJam[nama]) ? 'data_basi' : null;
}

export function severity(h, ind, umum) {
  if (h.kualitas === 'rendah') return { severity: 'watch', skor: null };
  const d = h.dampakBulanan === null || h.dampakBulanan === undefined ? 1 : umum.dampakRp.filter((b) => Math.abs(h.dampakBulanan) >= b).length;
  const p = h.persistensi >= 4 ? 2 : h.persistensi >= 2 ? 1 : 0;
  const skor = d + p + ind.urgensi - (h.kualitas === 'sedang' ? 1 : 0);
  const s = skor >= umum.skorCritical && h.kualitas === 'tinggi' ? 'critical' : skor >= umum.skorWarning ? 'warning' : 'watch';
  return { severity: s, skor };
}

const selisih = (h, ind) => (h.aktual === undefined ? {} : {
  perubahan: Number((h.aktual - h.baseline).toFixed(2)),
  perubahanPct: ind.satuan === 'persen' || !(h.baseline > 0) ? null : Number((((h.aktual - h.baseline) / h.baseline) * 100).toFixed(1)),
});

// Bagian laba kotor dari omzet, 12 bulan closing terakhir yang terisi. Kalau cabang itu belum punya, pakai gabungan semua cabang.
function rasioLabaKotor(bulan = {}, tutup) {
  const t = [0, 0], per = {};
  for (const c in bulan) {
    const l = Object.keys(bulan[c]).filter((b) => b <= tutup && bulan[c][b].pendapatan > 0 && bulan[c][b].labaKotor > 0).sort().slice(-12);
    const [l1, p1] = l.reduce(([a, b], x) => [a + bulan[c][x].labaKotor, b + bulan[c][x].pendapatan], [0, 0]);
    if (p1) per[c] = l1 / p1;
    t[0] += l1; t[1] += p1;
  }
  return (cab) => per[cab] ?? (t[1] ? t[0] / t[1] : null);
}
// Dampak tiap indikator memakai rentang dan jenis uang berbeda. Supaya bisa diurutkan, disetarakan laba per bulan.
function setara(h, ind, rasio) {
  if (h.dampakRp === null || h.dampakRp === undefined) return null;
  const r = ind.dampakOmzet ? rasio : 1;
  return r === null ? null : Math.round((h.dampakRp / (h.bulanDampak || 1)) * r);
}

export function evaluasi(data, konfig) {
  const { hariIni } = data, umum = konfig.umum, tutup = bulanTutup(hariIni, umum.tanggalClosing);
  const sumber = {}, hasil = [], alert = [];
  for (const n in NAMA_SUMBER) sumber[n] = { nama: NAMA_SUMBER[n], status: statusSumber(data[n], n, umum, hariIni) || 'ok', diperbarui: data[n]?.diperbarui || null, sampai: n === 'keuangan' ? tutup : data[n]?.sampai || null };
  const rasio = rasioLabaKotor(data.keuangan?.bulan, tutup);
  for (const cab of Object.keys(data.cabang).sort()) {
    const ctx = { cab, tutup, umum, psn: data.pesanan, keu: data.keuangan, leads: data.leads, kom: data.komplain };
    for (const ind of INDIKATOR) {
      if (!ind.nilai) continue;
      const k = ambang(konfig, ind.kode, cab), dasar = { indikator: ind.kode, cabang: cab };
      if (!k.aktif) { hasil.push({ ...dasar, status: 'nonaktif' }); continue; }
      const buruk = [ind.sumber, ...(ind.sumberTambahan || [])].map((n) => sumber[n].status).find((s) => s !== 'ok');
      if (buruk) { hasil.push({ ...dasar, status: buruk }); continue; }
      const n = ind.nilai(ctx, k), h = { ...dasar, kualitas: 'tinggi', ...n, ...selisih(n, ind), satuan: ind.satuan };
      h.dampakBulanan = setara(h, ind, rasio(cab));
      if (ind.sumber === 'keuangan') {
        const b = Object.keys(data.keuangan.bulan[cab] || {}).filter((x) => x > tutup).sort().at(-1);
        const r = b && data.keuangan.bulan[cab][b];
        if (r?.pendapatan) h.sementara = { bulan: b, pendapatan: r.pendapatan, laba: r.laba };
      }
      hasil.push(h);
      if (h.status !== 'aktif') continue;
      const s = severity(h, ind, umum);
      alert.push({ id: `${ind.kode}:${cab}`, ...h, nama: ind.nama, kategori: ind.kategori, area: data.cabang[cab].area || '', ...s,
        sumber: [ind.sumber, ...(ind.sumberTambahan || [])].map((x) => NAMA_SUMBER[x]).join(' + '), dataPer: ind.sumber === 'keuangan' ? tutup : data[ind.sumber].sampai, ambang: k, alasan: ind.rumus, ...saran(ind.kode),
        picUsulan: data.cabang[cab].pic || `Kepala Cabang ${cab}`, tenggatUsulan: tambahHari(hariIni, umum.tenggatHari[s.severity]) });
    }
  }
  const bobot = (a) => [URUT[a.severity], a.dampakBulanan || 0, -(a.skor || 0)];
  const banding = (a, b) => { const x = bobot(a), y = bobot(b); return x[0] - y[0] || x[1] - y[1] || x[2] - y[2]; };
  alert.sort(banding);
  // Semua sinyal satu cabang menjadi satu prioritas, supaya tidak ada pemberitahuan beruntun untuk masalah yang sama.
  const per = new Map();
  for (const a of alert) { if (!per.has(a.cabang)) per.set(a.cabang, []); per.get(a.cabang).push(a); }
  // Dampak tidak dijumlahkan antar indikator karena omzet, laba, dan margin menghitung uang yang sama.
  const prioritas = [...per].map(([cabang, l]) => ({ cabang, area: l[0].area, severity: l[0].severity, skor: l[0].skor, utama: l[0].id, alert: l.map((a) => a.id), dampakBulanan: Math.min(0, ...l.map((a) => a.dampakBulanan || 0)) })).sort(banding);
  const dinilai = new Set(hasil.filter((h) => h.status === 'aktif' || h.status === 'aman').map((h) => h.cabang));
  const ringkasan = { cabang: Object.keys(data.cabang).length, critical: 0, warning: 0, watch: 0, tanpaData: 0, aman: 0 };
  for (const p of prioritas) ringkasan[p.severity]++;
  for (const c of Object.keys(data.cabang)) if (!per.has(c)) ringkasan[dinilai.has(c) ? 'aman' : 'tanpaData']++;
  const indikator = INDIKATOR.map(({ nilai, ...i }) => i);
  return { hariIni, tutupSampai: tutup, sumber, indikator, hasil, alert, prioritas, top3: prioritas.filter((p) => p.severity !== 'watch').slice(0, 3), ringkasan };
}
