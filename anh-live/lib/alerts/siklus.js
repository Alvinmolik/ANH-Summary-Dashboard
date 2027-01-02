// Daur hidup alert: status, jejak audit, evaluasi ulang, dan rencana notifikasi. Fungsi murni.
// Modul ini TIDAK mengirim apa pun. Pengiriman belum dibuat dan menunggu persetujuan hasil pilot.
import { selisihHari } from './kalender.js';

export const STATUS = ['New', 'Acknowledged', 'In Progress', 'Resolved', 'Snoozed'];
const URUT = { critical: 0, warning: 1, watch: 2 };
const TERBUKA = (r) => r.status !== 'Resolved' && r.status !== 'Snoozed';

function pindah(r, ke, pada, oleh, catatan, x = {}) {
  return { ...r, status: ke, versi: r.versi + 1, audit: [...r.audit, { pada, oleh, dari: r.status, ke, catatan, ...x }] };
}

// `lama` = { id: catatan }. Mengembalikan kumpulan baru setelah satu kali evaluasi.
export function perbarui(lama, ev, umum) {
  const kini = { ...lama }, tgl = ev.hariIni, aktif = new Set();
  for (const a of ev.alert) {
    aktif.add(a.id);
    let r = kini[a.id];
    if (!r) {
      kini[a.id] = { id: a.id, cabang: a.cabang, indikator: a.indikator, status: 'New', severity: a.severity, versi: 1, dibuat: tgl, terakhirTerlihat: tgl, evaluasi: 'aktif', bersih: 0, pic: a.picUsulan, tenggat: a.tenggatUsulan, data: a,
        audit: [{ pada: tgl, oleh: 'sistem', dari: null, ke: 'New', catatan: 'Alert terdeteksi' }] };
      continue;
    }
    const naik = URUT[a.severity] < URUT[r.severity];
    if (r.severity !== a.severity) r = { ...r, versi: r.versi + 1, audit: [...r.audit, { pada: tgl, oleh: 'sistem', dari: r.status, ke: r.status, catatan: `Severity ${r.severity} menjadi ${a.severity}` }] };
    r = { ...r, severity: a.severity, terakhirTerlihat: tgl, evaluasi: 'aktif', bersih: 0, data: a };
    if (r.status === 'Resolved' && selisihHari(r.selesaiPada, tgl) >= umum.cooldownHari) r = { ...pindah(r, 'New', tgl, 'sistem', 'Kondisi masih terdeteksi setelah masa pantau'), dibuat: tgl, tenggat: a.tenggatUsulan };
    else if (r.status === 'Snoozed' && (tgl >= r.tundaSampai || (naik && a.severity === 'critical'))) r = pindah(r, 'New', tgl, 'sistem', naik ? 'Tunda dibatalkan karena menjadi critical' : 'Masa tunda selesai');
    kini[a.id] = r;
  }
  const nilai = new Map(ev.hasil.map((h) => [`${h.indikator}:${h.cabang}`, h.status]));
  for (const id in kini) {
    const r = kini[id];
    if (aktif.has(id) || r.status === 'Resolved') continue;
    // Hanya hasil "aman" yang berarti pulih. Data basi, gagal, atau belum closing menunda penilaian.
    if (nilai.get(id) !== 'aman') { kini[id] = { ...r, evaluasi: 'tertunda' }; continue; }
    const bersih = r.bersihPada === tgl ? r.bersih : r.bersih + 1;
    kini[id] = { ...r, evaluasi: 'membaik', bersih, bersihPada: tgl };
    if (bersih >= umum.bersihUntukSelesai) kini[id] = { ...pindah(kini[id], 'Resolved', tgl, 'sistem', `Kondisi pulih di ${bersih} evaluasi berturut-turut`), selesaiPada: tgl };
  }
  return kini;
}

const pendek = (v, n = 500) => String(v ?? '').trim().slice(0, n);
export function ubahStatus(r, u, oleh, pada) {
  if (!STATUS.includes(u.status)) throw new Error('Status tidak dikenal');
  if (u.versi !== undefined && u.versi !== r.versi) throw new Error('Alert ini sudah diubah orang lain. Muat ulang dulu.');
  const tindakan = pendek(u.tindakan), bukti = pendek(u.bukti), tgl = new Date(Date.parse(pada) + 7 * 3600000).toISOString().slice(0, 10);
  const hari = (v) => /^\d{4}-\d{2}-\d{2}$/.test(v || '') && !Number.isNaN(Date.parse(v));
  if (u.status === 'Resolved' && !(tindakan && bukti)) throw new Error('Isi tindakan dan bukti penyelesaian');
  if (u.status === 'Snoozed' && !(hari(u.tundaSampai) && u.tundaSampai > tgl && selisihHari(tgl, u.tundaSampai) <= 90)) throw new Error('Isi tanggal tunda, paling lama 90 hari');
  if (u.tenggat && !hari(u.tenggat)) throw new Error('Tenggat tidak valid');
  const pic = pendek(u.pic, 80) || r.pic, tenggat = u.tenggat || r.tenggat;
  return { ...pindah(r, u.status, pada, pendek(oleh.nama, 80), pendek(u.catatan), { peran: oleh.peran, tindakan, bukti, pic, tenggat }), pic, tenggat, bersih: 0,
    selesaiPada: u.status === 'Resolved' ? tgl : undefined, tundaSampai: u.status === 'Snoozed' ? u.tundaSampai : undefined };
}

// Siapa akan diberi tahu apa, seandainya pengiriman sudah disetujui. Satu pesan per cabang.
export function rencanaNotifikasi(catatan, sekarang, umum) {
  const hari = new Date(Date.parse(sekarang) + 7 * 3600000).toISOString().slice(0, 10), per = new Map();
  for (const r of Object.values(catatan)) {
    if (!TERBUKA(r) || r.evaluasi === 'membaik') continue;
    const n = r.notif;
    if (n && URUT[r.severity] >= URUT[n.severity] && selisihHari(n.pada, hari) < umum.ulangIngatHari) continue;
    if (!per.has(r.cabang)) per.set(r.cabang, []);
    per.get(r.cabang).push(r);
  }
  const pesan = [...per].map(([cabang, l]) => {
    l.sort((a, b) => URUT[a.severity] - URUT[b.severity] || (b.data.skor || 0) - (a.data.skor || 0));
    const diam = l.some((r) => r.severity !== 'watch' && r.status === 'New' && (Date.parse(sekarang) - Date.parse(r.dibuat + 'T00:00:00+07:00')) / 3600000 >= umum.eskalasiJam);
    return { cabang, severity: l[0].severity, skor: l[0].data.skor || 0, pic: l[0].pic, tujuan: l[0].severity === 'critical' || diam ? ['pic', 'manajer'] : ['pic'], alert: l.map((r) => r.id) };
  }).sort((a, b) => URUT[a.severity] - URUT[b.severity] || b.skor - a.skor);
  return { kirim: false, langsung: pesan.filter((p) => p.severity === 'critical'), harian: pesan.filter((p) => p.severity !== 'watch').slice(0, 3), mingguan: pesan.filter((p) => p.severity === 'watch') };
}
