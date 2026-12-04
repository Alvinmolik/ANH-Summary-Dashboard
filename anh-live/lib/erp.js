// Konektor API ERP Aqiqah (sim.itnh.systems) untuk MCP Server.
// PRIVASI: modul ini hanya mengembalikan data agregat / operasional.
// Nama customer, nomor HP, alamat, nama anak, dan tanggal lahir TIDAK PERNAH dikirim ke AI.

export const ERP_API_URL = process.env.ERP_API_URL || 'https://sim.itnh.systems/api/api_data.php';

const ERP_CACHE_TTL_MS = 10 * 60 * 1000;
const erpDayCache = new Map();

export function fmtDmy(dateUtc) {
  const dd = String(dateUtc.getUTCDate()).padStart(2, '0');
  const mm = String(dateUtc.getUTCMonth() + 1).padStart(2, '0');
  return `${dd}-${mm}-${dateUtc.getUTCFullYear()}`;
}

export function parseEkor(kodeKambing) {
  if (!kodeKambing) return 0;
  const matches = [...String(kodeKambing).matchAll(/[A-Z]+\s*\/\s*(\d+)/gi)];
  return matches.reduce((sum, m) => sum + Number(m[1]), 0);
}

export function parseKodeList(kodeKambing) {
  if (!kodeKambing) return {};
  const out = {};
  for (const m of String(kodeKambing).matchAll(/([A-Z]+)\s*\/\s*(\d+)/gi)) {
    const code = m[1].toUpperCase();
    out[code] = (out[code] || 0) + Number(m[2]);
  }
  return out;
}

export function parseRupiah(str) {
  if (str === null || str === undefined) return 0;
  const digits = String(str).replace(/[^\d]/g, '');
  return digits ? Number(digits) : 0;
}

export function parseDmy(dmy) {
  if (!dmy || typeof dmy !== 'string') return null;
  const [dd, mm, yyyy] = dmy.trim().split('-').map(Number);
  if (!yyyy || !mm || !dd) return null;
  return { year: yyyy, month: mm, day: dd };
}

export function parseDateTimeDmy(dtStr) {
  if (!dtStr || typeof dtStr !== 'string') return null;
  const [datePart, timePart] = dtStr.trim().split(/\s+/);
  if (!datePart || !timePart) return null;
  const [dd, mm, yyyy] = datePart.split('-').map(Number);
  const [hh, mi, ss] = timePart.split(':').map(Number);
  if (!yyyy || !mm || !dd) return null;
  return Date.UTC(yyyy, mm - 1, dd, hh || 0, mi || 0, ss || 0);
}

export async function fetchErpDay(tglKirim) {
  const now = Date.now();
  const hit = erpDayCache.get(tglKirim);
  if (hit && now - hit.ts < ERP_CACHE_TTL_MS) return hit.rows;
  let rows = [];
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const res = await fetch(ERP_API_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
          Accept: 'application/json, text/plain, */*',
          'User-Agent': 'Mozilla/5.0 (compatible; ANH-Dashboard-MCP/1.0)',
        },
        body: `tgl_kirim=${encodeURIComponent(tglKirim)}`,
      });
      if (!res.ok) throw new Error(`ERP HTTP ${res.status}`);
      const json = await res.json();
      rows = Array.isArray(json.data) ? json.data : [];
      break;
    } catch (e) {
      if (attempt === 2) throw new Error(`Gagal ambil ERP tgl_kirim ${tglKirim}: ${e.message}`);
      await new Promise((r) => setTimeout(r, 300 * (attempt + 1)));
    }
  }
  erpDayCache.set(tglKirim, { ts: now, rows });
  return rows;
}

export async function fetchErpRange(startUtc, endUtc, concurrency = 12) {
  const dates = [];
  for (let d = new Date(startUtc); d <= endUtc; d.setUTCDate(d.getUTCDate() + 1)) {
    dates.push(fmtDmy(d));
  }
  const all = [];
  let idx = 0;
  async function worker() {
    while (idx < dates.length) {
      const cur = idx++;
      const rows = await fetchErpDay(dates[cur]);
      all.push(...rows);
    }
  }
  await Promise.all(Array.from({ length: Math.min(concurrency, dates.length) }, () => worker()));
  // Dedup berdasarkan cabang + nomor_order
  const seen = new Set();
  return all.filter((r) => {
    const key = r.nomor_order ? `${r.cabang}:${r.nomor_order}` : null;
    if (!key) return true;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

export function makeBucket() {
  return {
    total_rows: 0,
    with_kambing_rows: 0,
    zero_ekor_rows: 0,
    tester_rows: 0,
    total_ekor: 0,
    total_kotakan: 0,
    omzet_rp: 0,
    omzet_kambing_rp: 0,
    aqiqah_L: { total: 0, ekor_1: 0, ekor_2: 0, ekor_3plus: 0, sum_ekor: 0 },
    aqiqah_P: { total: 0, ekor_1: 0, ekor_2: 0, ekor_3plus: 0, sum_ekor: 0 },
    all_L: { total: 0, ekor_1: 0, ekor_2: 0, ekor_3plus: 0, sum_ekor: 0 },
    all_P: { total: 0, ekor_1: 0, ekor_2: 0, ekor_3plus: 0, sum_ekor: 0 },
    by_akad: {},
    sla_kirim_checked: 0,
    sla_kirim_ontime: 0,
    sla_masak_checked: 0,
    sla_masak_ontime: 0,
  };
}

export function addRec(b, r) {
  const ekor = parseEkor(r.kode_kambing);
  const rp = parseRupiah(r.total_transaksi);
  b.total_rows++;
  b.total_ekor += ekor;
  b.total_kotakan += Number(r.jumlah_kotakan || 0);
  b.omzet_rp += rp;

  const tTargetKirim = parseDateTimeDmy(r.target_tgl_jam_kirim);
  const tRealKirim = parseDateTimeDmy(r.tgl_jam_ds_menyerahkan_masakan);
  if (tTargetKirim && tRealKirim) {
    b.sla_kirim_checked++;
    if (tRealKirim <= tTargetKirim) b.sla_kirim_ontime++;
  }
  const tTargetMasak = parseDateTimeDmy(r.target_tgl_jam_selesai_masak);
  const tRealMasak = parseDateTimeDmy(r.tgl_jam_realisasi_selesai_masak);
  if (tTargetMasak && tRealMasak) {
    b.sla_masak_checked++;
    if (tRealMasak <= tTargetMasak) b.sla_masak_ontime++;
  }

  if (ekor === 0) {
    b.zero_ekor_rows++;
    if (String(r.tambahan || '').toUpperCase().includes('TESTER')) b.tester_rows++;
    return;
  }
  b.with_kambing_rows++;
  b.omzet_kambing_rp += rp;

  const akad = (r.akad || 'TANPA_AKAD').trim().toUpperCase();
  if (!b.by_akad[akad]) b.by_akad[akad] = { rows: 0, ekor: 0, omzet_rp: 0 };
  b.by_akad[akad].rows++;
  b.by_akad[akad].ekor += ekor;
  b.by_akad[akad].omzet_rp += rp;

  const g = (r.gender_anak || '').trim().toUpperCase();
  if (g === 'L' || g === 'P') {
    const tAll = g === 'L' ? b.all_L : b.all_P;
    tAll.total++;
    tAll.sum_ekor += ekor;
    if (ekor === 1) tAll.ekor_1++;
    else if (ekor === 2) tAll.ekor_2++;
    else tAll.ekor_3plus++;
    if (akad === 'AQIQAH') {
      const tAq = g === 'L' ? b.aqiqah_L : b.aqiqah_P;
      tAq.total++;
      tAq.sum_ekor += ekor;
      if (ekor === 1) tAq.ekor_1++;
      else if (ekor === 2) tAq.ekor_2++;
      else tAq.ekor_3plus++;
    }
  }
}

export function mergeBuckets(list) {
  const out = makeBucket();
  for (const b of list) {
    if (!b) continue;
    for (const k of ['total_rows', 'with_kambing_rows', 'zero_ekor_rows', 'tester_rows', 'total_ekor', 'total_kotakan', 'omzet_rp', 'omzet_kambing_rp', 'sla_kirim_checked', 'sla_kirim_ontime', 'sla_masak_checked', 'sla_masak_ontime']) {
      out[k] += b[k] || 0;
    }
    for (const g of ['aqiqah_L', 'aqiqah_P', 'all_L', 'all_P']) {
      for (const k of ['total', 'ekor_1', 'ekor_2', 'ekor_3plus', 'sum_ekor']) {
        out[g][k] += (b[g] && b[g][k]) || 0;
      }
    }
    for (const [akad, v] of Object.entries(b.by_akad || {})) {
      if (!out.by_akad[akad]) out.by_akad[akad] = { rows: 0, ekor: 0, omzet_rp: 0 };
      out.by_akad[akad].rows += v.rows;
      out.by_akad[akad].ekor += v.ekor;
      out.by_akad[akad].omzet_rp += v.omzet_rp || 0;
    }
  }
  return out;
}

const pct = (a, b) => (b > 0 ? Number(((a / b) * 100).toFixed(2)) : null);
const ratio = (a, b) => (b > 0 ? Number((a / b).toFixed(3)) : null);

// Ubah bucket mentah jadi ringkasan yang mudah dibaca AI
export function summarizeBucket(b) {
  const gStat = (g) => ({
    total_pesanan: g.total,
    pesan_1_ekor: g.ekor_1,
    pesan_1_ekor_pct: pct(g.ekor_1, g.total),
    pesan_2_ekor: g.ekor_2,
    pesan_2_ekor_pct: pct(g.ekor_2, g.total),
    pesan_3plus_ekor: g.ekor_3plus,
    rata_rata_ekor: ratio(g.sum_ekor, g.total),
  });
  return {
    total_baris_order: b.total_rows,
    order_dengan_kambing: b.with_kambing_rows,
    order_tanpa_kambing_0_ekor: b.zero_ekor_rows,
    order_tanpa_kambing_pct: pct(b.zero_ekor_rows, b.total_rows),
    order_tester: b.tester_rows,
    total_ekor: b.total_ekor,
    rasio_ekor_per_semua_order: ratio(b.total_ekor, b.total_rows),
    rasio_ekor_per_order_berkambing: ratio(b.total_ekor, b.with_kambing_rows),
    total_nasi_kotak: b.total_kotakan,
    omzet_total_rp: b.omzet_rp,
    omzet_order_kambing_rp: b.omzet_kambing_rp,
    rata_rata_transaksi_order_kambing_rp: b.with_kambing_rows > 0 ? Math.round(b.omzet_kambing_rp / b.with_kambing_rows) : null,
    sla_kirim_tepat_waktu_pct: pct(b.sla_kirim_ontime, b.sla_kirim_checked),
    sla_kirim_sampel: b.sla_kirim_checked,
    sla_masak_tepat_waktu_pct: pct(b.sla_masak_ontime, b.sla_masak_checked),
    sla_masak_sampel: b.sla_masak_checked,
    aqiqah_anak_laki_laki: gStat(b.aqiqah_L),
    aqiqah_anak_perempuan: gStat(b.aqiqah_P),
    semua_akad_laki_laki: gStat(b.all_L),
    semua_akad_perempuan: gStat(b.all_P),
    per_akad: Object.fromEntries(
      Object.entries(b.by_akad).map(([k, v]) => [k, { order: v.rows, ekor: v.ekor, omzet_rp: v.omzet_rp }])
    ),
  };
}

// Bentuk aman (tanpa PII) satu baris pengiriman untuk keperluan operasional
export function sanitizeDelivery(r) {
  const tTargetKirim = parseDateTimeDmy(r.target_tgl_jam_kirim);
  const tRealKirim = parseDateTimeDmy(r.tgl_jam_ds_menyerahkan_masakan);
  const tTargetMasak = parseDateTimeDmy(r.target_tgl_jam_selesai_masak);
  const tRealMasak = parseDateTimeDmy(r.tgl_jam_realisasi_selesai_masak);
  return {
    cabang: r.cabang,
    nomor_order: r.nomor_order,
    tgl_pesan: r.tgl_pesan,
    akad: r.akad,
    gender_anak: r.gender_anak,
    kecamatan: r.kecamatan,
    kode_kambing: r.kode_kambing ? String(r.kode_kambing).replace(/^-\s*/gm, '').trim() : null,
    jumlah_ekor: parseEkor(r.kode_kambing),
    jumlah_kotakan: r.jumlah_kotakan,
    sumber_info: r.sumber_info,
    admin_cs: r.admin,
    kurir_ds: r.nama_ds,
    dapur_masak: r.dapur_masak,
    supplier: r.nama_suplier,
    target_kirim: r.target_tgl_jam_kirim,
    realisasi_serah_terima: r.tgl_jam_ds_menyerahkan_masakan,
    telat_kirim_menit: tTargetKirim && tRealKirim ? Math.round((tRealKirim - tTargetKirim) / 60000) : null,
    target_selesai_masak: r.target_tgl_jam_selesai_masak,
    realisasi_selesai_masak: r.tgl_jam_realisasi_selesai_masak,
    telat_masak_menit: tTargetMasak && tRealMasak ? Math.round((tRealMasak - tTargetMasak) / 60000) : null,
    ada_foto_masak: Boolean(r.foto_masak),
    ada_video_terima: Boolean(r.video_terima),
    total_transaksi_rp: parseRupiah(r.total_transaksi),
  };
}
