// Area = provinsi letak cabang, dipakai untuk filter. Ganti bila ada pembagian area resmi.
const A = {
  'Jawa Timur': 'SURABAYA,GRESIK,SIDOARJO,MALANG,KEDIRI,MADIUN,TUBAN,BOJONEGORO,BANYUWANGI,JEMBER,PASURUAN,MOJOKERTO,TULUNGAGUNG,JOMBANG,LAMONGAN,BLITAR,PROBOLINGGO',
  'Jawa Tengah & DIY': 'SEMARANG,SOLO,PURWOKERTO,KENDAL,MAGELANG,JEPARA,SRAGEN,SALATIGA,UNGARAN,KUDUS,YOGYAKARTA',
  'Jawa Barat': 'BANDUNG,BANDUNG SELATAN,CIMAHI,CIREBON,KARAWANG,PURWAKARTA,TASIKMALAYA,SUMEDANG,SUKABUMI,GARUT,CIANJUR,SUBANG,INDRAMAYU',
  'Jabodetabek & Banten': 'BEKASI,BOGOR,CIKARANG,DEPOK,TANGKOT,TANGSEL,PULOGADUNG,CILEGON,SERANG',
  Kalimantan: 'BALIKPAPAN,SAMARINDA,BANJARMASIN',
};
export const AREA = Object.fromEntries(Object.entries(A).flatMap(([a, l]) => l.split(',').map((c) => [c, a])));
export const daftarCabang = () => Object.fromEntries(Object.keys(AREA).sort().map((c) => [c, { area: AREA[c] }]));
