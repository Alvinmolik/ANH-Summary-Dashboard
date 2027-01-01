// Ambang bawaan. Semuanya usulan awal dan bisa ditimpa per indikator atau per cabang lewat susunKonfig().
// Bentuk timpaan: { umum:{}, indikator:{A2:{turunPct:20}}, cabang:{'NAMA CABANG':{A2:{turunPct:25}}} }
export const BAWAAN = {
  umum: {
    tanggalClosing: 15, // laporan bulan lalu dianggap closing mulai tanggal ini
    basiJam: { pesanan: 48, leads: 48, komplain: 168, keuangan: 1080 },
    ramadanBedaHari: 5, // di atas ini perbandingan diberi catatan musiman dan kualitasnya turun
    dampakRp: [3e6, 10e6, 40e6], // batas poin dampak 1, 2, 3; setara laba per bulan
    skorWarning: 3, skorCritical: 6,
    cooldownHari: 14, bersihUntukSelesai: 2, eskalasiJam: 48, ulangIngatHari: 7,
    tenggatHari: { critical: 1, warning: 7, watch: 14 },
  },
  indikator: {
    A1: { aktif: true, turunPct: 20, hari: 28, minBaseline: 12, minSelisih: 4 },
    A2: { aktif: true, turunPct: 15, minRp: 10e6 },
    A3: { aktif: true, turunPct: 20, bulan: 3, minRp: 10e6 },
    A4: { aktif: true, turunPoin: 2, bulan: 3, minRp: 5e6 },
    A5: { aktif: true, minBulan: 2, minRp: 1e6 },
    A6: { aktif: true, naikPct: 10, naikPoinRasio: 1, bulan: 3, minEkor: 30 },
    A7: { aktif: true, bulan: 3, minEkor: 10 },
    A8: { aktif: true, tertinggalPct: 10, minRp: 25e6 },
    B1: { aktif: true, turunPct: 20, hari: 28, minBaseline: 40 },
    B2: { aktif: true, turunPoin: 5, hari: 28, minBaseline: 60 },
    B4: { aktif: true, naikPct: 25, bulan: 3, minPesanan: 15, minRp: 3e6 },
    B6: { aktif: true, turunPct: 30, hari: 28, minBaseline: 8 },
    B8: { aktif: true, turunPoin: 5, hari: 90, minPenerima: 20, z: 1.28 },
    B10: { aktif: true, selisihPoin: 10, hari: 90, minPenerima: 15, z: 1.64 },
    C6: { aktif: false, minKejadian: 3, hari: 28 },
  },
  cabang: {},
};

function timpa(dasar, baru, jalur) {
  const o = { ...dasar };
  for (const [k, v] of Object.entries(baru || {})) {
    if (!Object.hasOwn(dasar, k)) throw new Error(`Pengaturan ${jalur}.${k} tidak dikenal`);
    const d = dasar[k];
    if (Array.isArray(d)) {
      if (!Array.isArray(v) || v.length !== d.length || v.some((x, i) => !(x > 0) || (i && x <= v[i - 1]))) throw new Error(`${jalur}.${k} harus ${d.length} angka menaik`);
      o[k] = v.map(Number);
    } else if (typeof d === 'object') o[k] = timpa(d, v, `${jalur}.${k}`);
    else if (typeof d === 'boolean') {
      if (typeof v !== 'boolean') throw new Error(`${jalur}.${k} harus ya atau tidak`);
      o[k] = v;
    } else {
      if (typeof v !== 'number' || !Number.isFinite(v) || v <= 0 || v > 1e12) throw new Error(`${jalur}.${k} harus angka lebih dari 0`);
      if (/Hari$|^hari$|^bulan$|^minBulan$|^tanggalClosing$/.test(k) && (!Number.isInteger(v) || v > 366)) throw new Error(`${jalur}.${k} harus bilangan bulat yang wajar`);
      if (k === 'tanggalClosing' && v > 28) throw new Error(`${jalur}.${k} maksimal 28`);
      o[k] = v;
    }
  }
  return o;
}

export function susunKonfig(ubah = {}) {
  for (const k of Object.keys(ubah || {})) if (!Object.hasOwn(BAWAAN, k)) throw new Error(`Pengaturan ${k} tidak dikenal`);
  const indikator = timpa(BAWAAN.indikator, ubah?.indikator, 'indikator');
  const cabang = {};
  for (const [c, v] of Object.entries(ubah?.cabang || {})) {
    timpa(indikator, v, c); // hanya memeriksa
    cabang[c] = structuredClone(v);
  }
  return { umum: timpa(BAWAAN.umum, ubah?.umum, 'umum'), indikator, cabang };
}
export const ambang = (k, kode, cab) => ({ ...k.indikator[kode], ...(k.cabang[cab]?.[kode] || {}) });
