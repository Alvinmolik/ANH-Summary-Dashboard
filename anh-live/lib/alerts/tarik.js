// Menarik angka dari sumber (baca saja), menyimpannya sebagai angka gabungan, lalu menghitung alert.
// Baris pesanan mentah hanya ada di memori server selama proses ini.
import { susunPesanan, gabungPesanan } from './sumberPesanan.js';
import { parseRelease, parseTarget } from './sumberKeuangan.js';
import { susunLeads } from './sumberLeads.js';
import { simpanSumber, bacaSumber, tandaiGagal, evaluasiDanSimpan } from './layanan.js';
import { daftarCabang } from './wilayah.js';
import { tambahHari, geserBulan, awalBulan, akhirBulan } from './kalender.js';

const KUNCI = 'alerts:sedang-menarik';
const KOLOM = ['cabang', 'nomor_order', 'tgl_pesan', 'hp1', 'hp2', 'kode_kambing', 'tambahan', 'akad', 'total_transaksi', 'nama_customer', 'tgl_jam_ds_menyerahkan_masakan'];

// Order dikelompokkan API per tanggal kirim, jadi ditarik juga bulan sebelum dan sesudahnya.
async function tarikPesanan(s, { hariIni, sekarang, ambilBulan, isi }) {
  const ini = hariIni.slice(0, 7), kemarin = tambahHari(hariIni, -1);
  const a = isi ? isi.dari : geserBulan(ini, -2), b = isi ? isi.sampai : ini, akhir = akhirBulan(b), sampai = akhir < kemarin ? akhir : kemarin;
  const batas = geserBulan(ini, 3), ujung = geserBulan(b, 3) < batas ? geserBulan(b, 3) : batas, rows = [];
  for (let x = geserBulan(a, -2); x <= ujung; x = geserBulan(x, 1)) for (const r of await ambilBulan(x)) rows.push(Object.fromEntries(KOLOM.map((k) => [k, r[k]])));
  const baru = susunPesanan(rows, { dari: awalBulan(a), sampai });
  if (!Object.keys(baru.harian).length) throw new Error('Tidak ada pesanan sama sekali, dianggap gagal dibaca');
  const lama = await bacaSumber(s, 'pesanan');
  await simpanSumber(s, 'pesanan', { ...gabungPesanan(lama.dari ? lama : null, baru), status: 'ok', diperbarui: sekarang });
}

async function tarikKeuangan(s, { ambilKeuangan, skenario = 'REALISTIS' }) {
  const j = await ambilKeuangan(), bulan = {};
  let target = {};
  for (const [tab, rows] of Object.entries(j.rows)) {
    const th = tab.match(/^RELEASE (20\d\d)$/)?.[1];
    if (th) for (const [c, b] of Object.entries(parseRelease(rows, Number(th)))) Object.assign((bulan[c] ||= {}), b);
    else if (tab === 'TARGET') target = parseTarget(rows, skenario, Number(j.tahunTarget));
  }
  if (!Object.keys(bulan).length || Number.isNaN(Date.parse(j.updated))) throw new Error('Laporan Finance kosong atau tanpa waktu data');
  await simpanSumber(s, 'keuangan', { status: 'ok', diperbarui: j.updated, bulan, target });
}
async function tarikLeads(s, { ambilLeads }) {
  const d = susunLeads(await ambilLeads());
  if (!Object.keys(d.harian).length) throw new Error('Data leads kosong');
  await simpanSumber(s, 'leads', { status: 'ok', ...d });
}

export async function segarkan(s, o) {
  if (!(await s.kunci(KUNCI, 330))) return { dilewati: true };
  try {
    const sumber = {}, kerja = { pesanan: [tarikPesanan, o.ambilBulan] };
    // Saat mengisi riwayat, hanya pesanan yang ditarik dan alert belum dihitung.
    if (!o.isi) Object.assign(kerja, { keuangan: [tarikKeuangan, o.ambilKeuangan], leads: [tarikLeads, o.ambilLeads] });
    for (const [n, [f, ada]] of Object.entries(kerja)) {
      if (!ada) { sumber[n] = 'belum_dipasang'; continue; }
      try { await f(s, o); sumber[n] = 'ok'; } catch (e) { console.error('alerts', n, e.message); await tandaiGagal(s, n); sumber[n] = 'gagal'; }
    }
    if (o.isi) return { sumber };
    const ev = await evaluasiDanSimpan(s, { hariIni: o.hariIni, cabang: daftarCabang(), sekarang: o.sekarang });
    return { sumber, ringkasan: ev.ringkasan };
  } finally { await s.hapus(KUNCI); }
}

// Bagian riwayat berikutnya yang belum terisi (4 bulan, dari Januari dua tahun lalu), atau null bila tinggal tarikan harian.
export function langkahTarik(pesanan, hariIni) {
  const sambung = geserBulan(hariIni.slice(0, 7), -3);
  const dari = pesanan.sampai ? tambahHari(pesanan.sampai, 1).slice(0, 7) : `${Number(hariIni.slice(0, 4)) - 2}-01`;
  if (dari > sambung) return null;
  const sampai = geserBulan(dari, 3);
  return { dari, sampai: sampai < sambung ? sampai : sambung };
}
export async function tarikBertahap(s, o) {
  const isi = langkahTarik(await bacaSumber(s, 'pesanan'), o.hariIni), r = await segarkan(s, { ...o, isi });
  return { ...r, isi, lagi: !!isi && r.sumber?.pesanan === 'ok' };
}
