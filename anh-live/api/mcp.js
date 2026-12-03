// Remote MCP Server (Streamable HTTP) — Dashboard Marketing Aqiqah Nurul Hayat (ANH)
// Endpoint: https://anhdashboardfinal.vercel.app/api/mcp
// Kompatibel dengan ChatGPT Connectors (MCP), Claude, Antigravity, Gemini CLI, dan MCP Inspector.

import {
  DEFAULT_APPS_SCRIPT_URL,
  HM_STATIC,
  EKOR_HIST,
  EKOR_2026_H1,
  SRC26,
  SRC_YR,
  CABANG_DISPLAY,
  KB26_NUM,
  PAKET26,
  PIPELINE26,
  SRC_CAB26,
  KEC26_DATA,
  KARAK_H1,
  WK_HIST,
  WK26_H1,
  FC_DATES,
  FC_M,
  MNS,
  YRS,
  YR_TOT,
} from '../lib/staticData.js';

const APPS_SCRIPT_URL = process.env.APPS_SCRIPT_URL || DEFAULT_APPS_SCRIPT_URL;
const SUPPORTED_PROTOCOLS = ['2025-11-25', '2025-06-18', '2025-03-26', '2024-11-05'];
const MONTH_NAMES_FULL = [
  'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
  'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember',
];
const HARI_NAMES = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
const KAMBING_LABELS = {
  E: 'Ekonomis (Betina)',
  JE: 'Ekonomis (Jantan)',
  H: 'Hemat (Betina)',
  JH: 'Hemat (Jantan)',
  B: 'Puas (Betina)',
  JB: 'Puas (Jantan)',
  A: 'Super (Betina)',
  JA: 'Super (Jantan)',
  S: 'Istimewa (Betina)',
  JS: 'Istimewa (Jantan)',
  P: 'Platinum (Betina)',
  JP: 'Platinum (Jantan)',
};

// Warm in-memory cache per endpoint type (10 menit)
const CACHE_TTL_MS = 10 * 60 * 1000;
const apiCache = new Map();

async function fetchAppsScript(type, extraParams = {}) {
  const cacheKey = `${type}:${JSON.stringify(extraParams)}`;
  const now = Date.now();
  const hit = apiCache.get(cacheKey);
  if (hit && now - hit.ts < CACHE_TTL_MS) {
    return hit.data;
  }
  const qs = new URLSearchParams({ type, ...extraParams });
  const res = await fetch(`${APPS_SCRIPT_URL}?${qs.toString()}`, {
    method: 'GET',
    headers: { Accept: 'application/json' },
    redirect: 'follow',
  });
  if (!res.ok) {
    throw new Error(`Apps Script (${type}) HTTP ${res.status}`);
  }
  const json = await res.json();
  if (!json.ok) {
    throw new Error(json.error || `Apps Script (${type}) returned ok=false`);
  }
  apiCache.set(cacheKey, { ts: now, data: json.data });
  return json.data;
}

function getJakartaNow() {
  // Gunakan zona waktu Asia/Jakarta (WIB) agar konsisten dengan operasional ANH
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date());
  const y = Number(parts.find((p) => p.type === 'year').value);
  const m = Number(parts.find((p) => p.type === 'month').value);
  const d = Number(parts.find((p) => p.type === 'day').value);
  return { year: y, month: m, day: d, dateObj: new Date(Date.UTC(y, m - 1, d)) };
}

function getIsoWeekKey(utcDate) {
  const tmp = new Date(Date.UTC(utcDate.getUTCFullYear(), utcDate.getUTCMonth(), utcDate.getUTCDate()));
  const dayNum = tmp.getUTCDay() || 7;
  tmp.setUTCDate(tmp.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(tmp.getUTCFullYear(), 0, 1));
  const wk = Math.ceil(((tmp - yearStart) / 86400000 + 1) / 7);
  return 'W' + (wk < 10 ? '0' + wk : wk);
}

function pctChange(oldVal, newVal) {
  if (!oldVal) return null;
  return Number((((newVal - oldVal) / oldVal) * 100).toFixed(1));
}

function buildHMAndEkor2026(summary, dailyData, kambingData) {
  const hm2026 = HM_STATIC[2026].slice();
  if (dailyData && Array.isArray(dailyData.daily)) {
    const monthly = Array(12).fill(0);
    for (const d of dailyData.daily) {
      if (d.date && d.date.startsWith('2026')) {
        const mIdx = parseInt(d.date.slice(5, 7), 10) - 1;
        if (mIdx >= 0 && mIdx < 12) monthly[mIdx] += d.count || 0;
      }
    }
    for (let i = 6; i < 12; i++) {
      if (monthly[i] > 0) hm2026[i] = monthly[i];
    }
  }
  const { year, month } = getJakartaNow();
  if (summary && year === 2026 && month >= 7) {
    hm2026[month - 1] = summary.this_month;
  }

  const ekor2026 = [...EKOR_2026_H1, 0, 0, 0, 0, 0, 0];
  if (kambingData && kambingData.monthly_all) {
    for (let mL = 7; mL <= 12; mL++) {
      const kd = kambingData.monthly_all[String(mL)] || kambingData.monthly_all[mL];
      if (kd) {
        ekor2026[mL - 1] = Object.values(kd).reduce((a, b) => a + b, 0);
      }
    }
  }
  return { hm2026, ekor2026 };
}

function normalizeCabangQuery(q) {
  if (!q) return '';
  const u = q.trim().toUpperCase();
  if (u === 'TANGSEL') return 'TANGERANG SELATAN';
  if (u === 'TANGKOT' || u === 'TANGERANG KOTA') return 'TANGERANG PUSAT';
  if (u === 'JAKTIM') return 'JAKARTA TIMUR';
  if (u === 'BANDUNG SELATAN' || u === 'BANSEL') return 'BANDUNG SELATAN';
  return u;
}

// ── Tool Implementations ─────────────────────────────────────────────────────

async function toolExecutiveSummary(args = {}) {
  const [summary, dailyData, kambingData] = await Promise.all([
    fetchAppsScript('summary'),
    fetchAppsScript('daily', { days: '365' }),
    fetchAppsScript('kambing'),
  ]);
  const { hm2026, ekor2026 } = buildHMAndEkor2026(summary, dailyData, kambingData);
  const now = getJakartaNow();
  const targetMonth = args.bulan ? Math.min(12, Math.max(1, Number(args.bulan))) : now.month;

  const monthly2026 = MONTH_NAMES_FULL.map((nama, idx) => {
    const pes26 = hm2026[idx] || 0;
    const pes25 = HM_STATIC[2025][idx] || 0;
    const ek26 = ekor2026[idx] || 0;
    const ek25 = EKOR_HIST[2025][idx] || 0;
    const isOngoing = now.year === 2026 && idx + 1 === now.month;
    return {
      bulan: idx + 1,
      nama_bulan: nama,
      status: isOngoing ? `bulan_berjalan_sd_tgl_${summary.day_of_month}` : (pes26 > 0 ? 'penuh' : 'belum_ada_data'),
      pesanan_2026: pes26,
      pesanan_2025: pes25,
      yoy_pesanan_pct: isOngoing ? null : pctChange(pes25, pes26),
      progress_vs_2025_pct: isOngoing && pes25 > 0 ? Number(((pes26 / pes25) * 100).toFixed(1)) : undefined,
      ekor_2026: ek26,
      ekor_2025: ek25,
      yoy_ekor_pct: isOngoing ? null : pctChange(ek25, ek26),
      ratio_ekor_per_pesanan_2026: pes26 > 0 ? Number((ek26 / pes26).toFixed(2)) : null,
    };
  });

  const ytdPes26 = hm2026.slice(0, targetMonth).reduce((a, b) => a + b, 0);
  const ytdPes25 = HM_STATIC[2025].slice(0, targetMonth).reduce((a, b) => a + b, 0);
  const ytdEkor26 = ekor2026.slice(0, targetMonth).reduce((a, b) => a + b, 0);
  const ytdEkor25 = EKOR_HIST[2025].slice(0, targetMonth).reduce((a, b) => a + b, 0);

  const annualSummary = YRS.map((y) => {
    const p = HM_STATIC[y].reduce((a, b) => a + b, 0);
    const e = EKOR_HIST[y].reduce((a, b) => a + b, 0);
    return { tahun: String(y), pesanan: p, ekor: e, ratio_ekor_per_pesanan: Number((e / p).toFixed(2)) };
  });
  const fullPes26 = hm2026.reduce((a, b) => a + b, 0);
  const fullEkor26 = ekor2026.reduce((a, b) => a + b, 0);
  annualSummary.push({
    tahun: '2026_YTD',
    pesanan: fullPes26,
    ekor: fullEkor26,
    ratio_ekor_per_pesanan: fullPes26 > 0 ? Number((fullEkor26 / fullPes26).toFixed(2)) : null,
  });

  return {
    as_of: summary.as_of,
    cabang_aktif: 53,
    live_bulan_berjalan: {
      bulan: MONTH_NAMES_FULL[now.month - 1] + ' ' + now.year,
      hari_ke: summary.day_of_month,
      pesanan_hari_ini: summary.today,
      pesanan_kemarin: summary.yesterday,
      pesanan_bulan_ini_sd_kemarin: summary.this_month,
      pesanan_bulan_lalu_periode_sama_tgl_1_sd_hari_ke: summary.last_month_same_day,
      mom_same_day_pct: summary.mom_pct,
      pesanan_bulan_lalu_penuh: summary.last_month_full,
      ekor_bulan_ini: ekor2026[now.month - 1] || 0,
    },
    fokus_bulan: monthly2026[targetMonth - 1],
    ytd_sd_bulan_fokus: {
      sampai_bulan: MONTH_NAMES_FULL[targetMonth - 1],
      pesanan_2026: ytdPes26,
      pesanan_2025: ytdPes25,
      selisih_pesanan_pct: pctChange(ytdPes25, ytdPes26),
      ekor_2026: ytdEkor26,
      ekor_2025: ytdEkor25,
      selisih_ekor_pct: pctChange(ytdEkor25, ytdEkor26),
    },
    bulanan_2026: monthly2026,
    tren_tahunan_2020_2026: annualSummary,
  };
}

async function toolHistoricalTrends(args = {}) {
  const granularity = args.granularity || 'monthly';
  const [summary, dailyData, kambingData, weeklyData] = await Promise.all([
    fetchAppsScript('summary'),
    fetchAppsScript('daily', { days: '365' }),
    fetchAppsScript('kambing'),
    granularity !== 'monthly' ? fetchAppsScript('weekly') : Promise.resolve(null),
  ]);
  const { hm2026, ekor2026 } = buildHMAndEkor2026(summary, dailyData, kambingData);
  const allYears = [...YRS, 2026];
  const filterYear = args.tahun ? Number(args.tahun) : null;

  const monthlyByYear = {};
  for (const y of allYears) {
    if (filterYear && y !== filterYear) continue;
    const pes = y === 2026 ? hm2026 : HM_STATIC[y];
    const ek = y === 2026 ? ekor2026 : EKOR_HIST[y];
    monthlyByYear[y] = {
      total_pesanan: pes.reduce((a, b) => a + b, 0),
      total_ekor: ek.reduce((a, b) => a + b, 0),
      per_bulan: MNS.map((m, i) => ({ bulan: m, pesanan: pes[i], ekor: ek[i] })),
    };
  }

  // Rata-rata musiman 2020–2025 per bulan
  const seasonalIndex = MNS.map((m, i) => {
    const avgPes = Math.round(YRS.reduce((s, y) => s + HM_STATIC[y][i], 0) / YRS.length);
    const avgEkor = Math.round(YRS.reduce((s, y) => s + EKOR_HIST[y][i], 0) / YRS.length);
    return { bulan: m, rata_rata_pesanan_2020_2025: avgPes, rata_rata_ekor_2020_2025: avgEkor };
  });

  const result = {
    catatan: 'Semua angka berdasarkan Tanggal Pesan customer (53 cabang). Tahun 2026 adalah YTD live.',
    pola_musiman_historis: seasonalIndex,
    data_bulanan: monthlyByYear,
  };

  if (granularity === 'weekly' || granularity === 'both') {
    const curWkKey = getIsoWeekKey(getJakartaNow().dateObj);
    const h2Weeks = weeklyData && weeklyData.weeks ? weeklyData.weeks : [];
    const wk2026 = {};
    WK26_H1.forEach((v, idx) => {
      wk2026['W' + String(idx + 1).padStart(2, '0')] = v;
    });
    for (const wk of h2Weeks) {
      wk2026[wk] = weeklyData.totals[wk] || 0;
    }
    result.minggu_berjalan_belum_penuh = curWkKey;
    result.data_mingguan = filterYear
      ? { [filterYear]: filterYear === 2026 ? wk2026 : WK_HIST[filterYear] }
      : { ...WK_HIST, 2026: wk2026 };
  }
  return result;
}

async function toolBranchAnalytics(args = {}) {
  const qCabang = normalizeCabangQuery(args.cabang);
  const needDetail = Boolean(qCabang);
  const [wkData, srcCabLive, kecLive] = await Promise.all([
    fetchAppsScript('weekly'),
    needDetail ? fetchAppsScript('sumber_cabang') : Promise.resolve(null),
    needDetail ? fetchAppsScript('kecamatan') : Promise.resolve(null),
  ]);

  const byCabang = wkData.by_cabang || {};
  const rawWeeks = wkData.weeks || [];
  const curWkKey = getIsoWeekKey(getJakartaNow().dateObj);
  const ongoingWeek = rawWeeks[rawWeeks.length - 1] === curWkKey ? curWkKey : null;
  const fullWeeks = ongoingWeek && rawWeeks.length > 1 ? rawWeeks.slice(0, -1) : rawWeeks;

  const cabs = Object.keys(byCabang);
  const getVals = (c) => fullWeeks.map((w) => (byCabang[c] && byCabang[c][w]) || 0);
  const getW = (c, offset) => {
    const v = getVals(c);
    return v[v.length - 1 + offset] || 0;
  };
  const mxLast = Math.max(1, ...cabs.map((c) => getW(c, 0)));

  const branchRows = cabs.map((c) => {
    const v = getVals(c);
    const last = getW(c, 0);
    const prev = getW(c, -1);
    const prev2 = getW(c, -2);
    const wowPct = prev > 0 ? Math.round(((last - prev) / prev) * 100) : 0;

    // Composite Score (0-100) sama persis dengan dashboard
    const curComp = (last / mxLast) * 100;
    const gComp = Math.min(100, Math.max(0, wowPct + 50));
    const nz = v.filter((x) => x > 0);
    const mean = nz.length ? nz.reduce((a, b) => a + b, 0) / nz.length : 0;
    const cv = mean > 0 ? Math.sqrt(nz.reduce((a, b) => a + (b - mean) ** 2, 0) / nz.length) / mean : 1;
    const score = Math.round(curComp * 0.4 + gComp * 0.35 + Math.max(0, 100 - cv * 100) * 0.25);

    // EWS
    let ews = 'Aman';
    if (last <= 1 || (last < prev * 0.55 && prev < prev2 * 0.55)) ews = 'Kritis';
    else if (last <= 3 || last < prev * 0.7) ews = 'Perhatian';
    else if (last < prev * 0.9) ews = 'Waspada';

    // Streaks
    let streakNaik = 0;
    for (let i = v.length - 1; i > 0; i--) {
      if (v[i] > v[i - 1]) streakNaik++;
      else break;
    }
    let streakTurun = 0;
    for (let i = v.length - 1; i > 0; i--) {
      if (v[i] < v[i - 1]) streakTurun++;
      else break;
    }

    // Risk Score (0-100)
    const cf = (v.filter((x) => x <= 1).length / Math.max(v.length, 1)) * 100;
    const gn = v[0] > 0 && v[v.length - 1] < v[0] ? Math.min(100, ((v[0] - v[v.length - 1]) / v[0]) * 100) : 0;
    let un = 0;
    for (let i = 2; i < v.length; i++) {
      if (v[i - 2] > 0 && v[i - 1] < v[i - 2] * 0.8 && v[i] < v[i - 1] * 0.8) un = 50;
    }
    const riskScore = Math.round(
      cf * 0.4 + Math.min(100, (streakTurun / Math.max(v.length, 1)) * 100) * 0.3 + gn * 0.2 + un * 0.1
    );

    const frekZonaKritis = v.filter((x) => x <= 2).length;
    return {
      cabang: c,
      nama_tampil: CABANG_DISPLAY[c] || c,
      minggu_sebelumnya: prev,
      minggu_penuh_terakhir: last,
      minggu_berjalan_parsial: ongoingWeek ? (byCabang[c] && byCabang[c][ongoingWeek]) || 0 : undefined,
      wow_pct: wowPct,
      score,
      ews_status: ews,
      risk_score: riskScore,
      streak_naik_minggu: streakNaik,
      streak_turun_minggu: streakTurun,
      frekuensi_kritis_le_2: frekZonaKritis,
      total_h2_2026: Object.values(byCabang[c] || {}).reduce((a, b) => a + b, 0),
      tren_6_minggu_penuh_terakhir: v.slice(-6),
    };
  });

  branchRows.sort((a, b) => b.score - a.score);
  branchRows.forEach((r, idx) => {
    r.ranking_nasional = idx + 1;
  });

  if (qCabang) {
    const match = branchRows.find(
      (r) => r.cabang === qCabang || r.cabang.includes(qCabang) || r.nama_tampil.includes(qCabang)
    );
    if (!match) {
      return {
        found: false,
        pesan: `Cabang "${args.cabang}" tidak ditemukan.`,
        daftar_cabang_tersedia: cabs.sort(),
      };
    }
    const cabKey = match.cabang;
    const weeklyHistory = {};
    for (const w of rawWeeks) {
      weeklyHistory[w + (w === ongoingWeek ? ' (parsial)' : '')] = (byCabang[cabKey] && byCabang[cabKey][w]) || 0;
    }

    const srcH2 = (srcCabLive || []).find((d) => d.cabang === cabKey);
    const kecH1 = KEC26_DATA[cabKey] || {};
    const kecH2Obj = (kecLive || []).find((d) => d.cabang === cabKey);
    const mergedKec = { ...kecH1 };
    if (kecH2Obj && Array.isArray(kecH2Obj.kecamatan)) {
      for (const k of kecH2Obj.kecamatan) {
        mergedKec[k.nama] = (mergedKec[k.nama] || 0) + k.count;
      }
    }
    const topKec = Object.entries(mergedKec)
      .map(([nama, count]) => ({ nama, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 15);

    return {
      found: true,
      periode_evaluasi_minggu_penuh: `${fullWeeks[0]} s.d. ${fullWeeks[fullWeeks.length - 1]}`,
      minggu_berjalan_parsial: ongoingWeek,
      profil_performa: match,
      riwayat_mingguan_h2_2026: weeklyHistory,
      sumber_pesanan_h2_live: srcH2 ? srcH2.sumber : {},
      sumber_pesanan_h1_statis: SRC_CAB26[cabKey] || {},
      top_15_kecamatan_gabungan: topKec,
    };
  }

  const filter = args.filter || 'all';
  let filtered = branchRows;
  if (filter === 'top10') filtered = branchRows.slice(0, 10);
  else if (filter === 'bottom10') filtered = branchRows.slice(-10).reverse();
  else if (filter === 'kritis') {
    filtered = branchRows
      .filter((r) => r.tren_6_minggu_penuh_terakhir.slice(-4).some((x) => x <= 2))
      .sort((a, b) => b.frekuensi_kritis_le_2 - a.frekuensi_kritis_le_2);
  } else if (filter === 'recovery') {
    filtered = branchRows.filter((r) => r.wow_pct > 0 && r.minggu_penuh_terakhir > 0).sort((a, b) => b.wow_pct - a.wow_pct);
  } else if (filter === 'high_risk') {
    filtered = branchRows.filter((r) => r.risk_score >= 30).sort((a, b) => b.risk_score - a.risk_score);
  }

  return {
    total_cabang: branchRows.length,
    minggu_penuh_dievaluasi: `${fullWeeks[0]} (${fullWeeks.length} minggu penuh s.d. ${fullWeeks[fullWeeks.length - 1]})`,
    minggu_berjalan_parsial_dikecualikan_dari_skor: ongoingWeek,
    ringkasan_ews: {
      aman: branchRows.filter((r) => r.ews_status === 'Aman').length,
      waspada: branchRows.filter((r) => r.ews_status === 'Waspada').length,
      perhatian: branchRows.filter((r) => r.ews_status === 'Perhatian').length,
      kritis: branchRows.filter((r) => r.ews_status === 'Kritis').length,
    },
    filter_aktif: filter,
    cabang: filtered,
  };
}

async function toolMarketingSources(args = {}) {
  const [sumberLive, sumberCabLive] = await Promise.all([
    fetchAppsScript('sumber'),
    fetchAppsScript('sumber_cabang'),
  ]);

  const srcKeys = Object.keys(SRC_YR);
  const h1JanMeiTarget = HM_STATIC[2026].slice(0, 5).reduce((a, b) => a + b, 0);
  let h1Sum = 0;
  const yr2026 = {};
  for (const k of srcKeys) {
    let janMei = 0;
    for (let mo = 1; mo <= 5; mo++) janMei += (SRC26[mo] && SRC26[mo][k]) || 0;
    h1Sum += janMei;
    yr2026[k] = janMei;
  }
  if (h1JanMeiTarget > h1Sum) {
    yr2026.Lainnya = (yr2026.Lainnya || 0) + (h1JanMeiTarget - h1Sum);
  }
  for (const cab of sumberCabLive || []) {
    for (const [s, count] of Object.entries(cab.sumber || {})) {
      const key = yr2026[s] !== undefined ? s : 'Lainnya';
      yr2026[key] += count;
    }
  }
  const tot2026 = Object.values(yr2026).reduce((a, b) => a + b, 0);

  const trenTahunan = srcKeys.map((k) => {
    const perTahun = {};
    YRS.forEach((y, idx) => {
      const v = SRC_YR[k][idx];
      const t = YR_TOT[idx];
      perTahun[y] = { pesanan: v, share_pct: Number(((v / t) * 100).toFixed(1)) };
    });
    perTahun['2026_YTD'] = {
      pesanan: yr2026[k],
      share_pct: tot2026 > 0 ? Number(((yr2026[k] / tot2026) * 100).toFixed(1)) : 0,
    };
    return { sumber: k, per_tahun: perTahun };
  });

  const now = getJakartaNow();
  const bulanan2026 = {};
  for (let m = 1; m <= 6; m++) bulanan2026[MONTH_NAMES_FULL[m - 1]] = SRC26[m];
  if (Array.isArray(sumberLive)) {
    if (now.month - 1 > 6) {
      const lm = {};
      sumberLive.forEach((r) => { lm[r.sumber] = r.last_month; });
      bulanan2026[MONTH_NAMES_FULL[now.month - 2]] = lm;
    }
    if (now.month > 6) {
      const tm = {};
      sumberLive.forEach((r) => { tm[r.sumber] = r.this_month; });
      bulanan2026[MONTH_NAMES_FULL[now.month - 1] + ' (berjalan)'] = tm;
    }
  }

  if (args.cabang) {
    const q = normalizeCabangQuery(args.cabang);
    const liveCab = (sumberCabLive || []).find((d) => d.cabang === q || d.cabang.includes(q));
    const h1Cab = SRC_CAB26[liveCab ? liveCab.cabang : q] || null;
    return {
      cabang: liveCab ? liveCab.cabang : q,
      h2_jun_des_live: liveCab || null,
      h1_jan_jun_statis: h1Cab,
      tren_nasional_2020_2026: trenTahunan,
    };
  }

  const cabangDominan50Pct = (sumberCabLive || [])
    .filter((d) => d.top_pct >= 50)
    .sort((a, b) => b.top_pct - a.top_pct);

  return {
    total_sampel_2026_ytd: tot2026,
    catatan_2026: 'Jan–Mei statis (8.205) + Jun–Des live H2 penuh tanpa double-count Juni.',
    tren_tahunan_2020_2026: trenTahunan,
    bulanan_2026_tersedia: args.bulan
      ? { [MONTH_NAMES_FULL[args.bulan - 1] || args.bulan]: SRC26[args.bulan] || bulanan2026[MONTH_NAMES_FULL[args.bulan - 1]] || 'Gunakan rekap tahunan (bulan Jul–Okt belum dipecah per bulan di endpoint sumber)' }
      : bulanan2026,
    cabang_ketergantungan_tinggi_ge_50pct_h2: cabangDominan50Pct,
  };
}

async function toolProductMix(args = {}) {
  const [kambingLive, paketLive] = await Promise.all([
    fetchAppsScript('kambing'),
    fetchAppsScript('paket'),
  ]);

  const months = args.bulan ? [Math.min(12, Math.max(1, Number(args.bulan)))] : [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];
  const perBulan = months.map((m) => {
    const kd =
      m >= 6 && kambingLive && kambingLive.monthly_all && kambingLive.monthly_all[m]
        ? kambingLive.monthly_all[m]
        : KB26_NUM[m] || {};
    const pk =
      m >= 6 && paketLive && paketLive.monthly_all && paketLive.monthly_all[m]
        ? paketLive.monthly_all[m]
        : PAKET26[m] || {};

    let jantan = 0;
    let betina = 0;
    let totalEkor = 0;
    const detailKode = {};
    for (const [code, val] of Object.entries(kd)) {
      totalEkor += val;
      if (code.startsWith('J')) jantan += val;
      else betina += val;
      detailKode[code] = {
        label: KAMBING_LABELS[code] || `Kode Khusus (${code})`,
        ekor: val,
      };
    }
    const totalPaket = Object.values(pk).reduce((a, b) => a + b, 0);

    return {
      bulan: m,
      nama_bulan: MONTH_NAMES_FULL[m - 1],
      total_ekor: totalEkor,
      jantan_vs_betina: {
        jantan,
        betina,
        jantan_pct: totalEkor > 0 ? Number(((jantan / totalEkor) * 100).toFixed(1)) : 0,
        betina_pct: totalEkor > 0 ? Number(((betina / totalEkor) * 100).toFixed(1)) : 0,
      },
      tipe_kambing: detailKode,
      paket_masakan: pk,
      total_paket_tercatat: totalPaket,
    };
  });

  return {
    catatan: 'Mulai koreksi regex terbaru, semua kode /N dihitung penuh (termasuk H/JH Hemat dan kode cabang khusus). Kode diawali huruf J menandakan kambing Jantan.',
    data_per_bulan_2026: perBulan,
    rekap_h2_jun_des_live: {
      total_kambing_per_kode: kambingLive ? kambingLive.total_ytd : {},
      total_paket: paketLive ? paketLive.total_ytd : {},
    },
  };
}

async function toolKecamatanDemographics(args = {}) {
  const [kecLive, karakLive] = await Promise.all([
    fetchAppsScript('kecamatan'),
    fetchAppsScript('karakteristik'),
  ]);

  // Merge Karakteristik H1 (Jan–Mei) + H2 (Jun–Des live)
  const liveOk = karakLive && !karakLive.error;
  const bucketKeys = ['preorder', '0-7', '8-30', '1-3bln', '3bln-1thn', '1-5thn', '5-10thn', '10-20thn', '20thn+', 'unknown'];
  const ageBuckets = {};
  for (const k of bucketKeys) {
    ageBuckets[k] = (KARAK_H1.age_buckets[k] || 0) + (liveOk && karakLive.age_buckets ? karakLive.age_buckets[k] || 0 : 0);
  }
  const totalRows = KARAK_H1.total_rows + (liveOk ? karakLive.total_rows || 0 : 0);
  const totalWithBirth = KARAK_H1.total_with_birth + (liveOk ? karakLive.total_with_birth || 0 : 0);

  const hariPesan = {};
  const hariKirim = {};
  for (let i = 0; i < 7; i++) {
    const k = String(i);
    hariPesan[HARI_NAMES[i]] = (KARAK_H1.hari_pesan[k] || 0) + (liveOk && karakLive.hari_pesan ? karakLive.hari_pesan[k] || 0 : 0);
    hariKirim[HARI_NAMES[i]] = (KARAK_H1.hari_kirim[k] || 0) + (liveOk && karakLive.hari_kirim ? karakLive.hari_kirim[k] || 0 : 0);
  }

  const ageDailyPeak = [];
  for (let day = 0; day <= 60; day++) {
    const k = String(day);
    const cnt = (KARAK_H1.age_daily[k] || 0) + (liveOk && karakLive.age_daily ? karakLive.age_daily[k] || 0 : 0);
    ageDailyPeak.push({ usia_hari: day, pesanan: cnt });
  }
  const top10UsiaHari = ageDailyPeak.slice().sort((a, b) => b.pesanan - a.pesanan).slice(0, 10);

  // Merge Kecamatan
  const mergedCab = {};
  for (const [cab, kecs] of Object.entries(KEC26_DATA)) {
    mergedCab[cab] = { ...kecs };
  }
  for (const d of kecLive || []) {
    if (!mergedCab[d.cabang]) mergedCab[d.cabang] = {};
    for (const k of d.kecamatan || []) {
      mergedCab[d.cabang][k.nama] = (mergedCab[d.cabang][k.nama] || 0) + k.count;
    }
  }

  const nasionalKec = {};
  const cabSummaries = Object.entries(mergedCab).map(([cab, kecs]) => {
    const list = Object.entries(kecs)
      .map(([nama, count]) => {
        nasionalKec[nama] = (nasionalKec[nama] || 0) + count;
        return { nama, count };
      })
      .sort((a, b) => b.count - a.count);
    const total = list.reduce((s, x) => s + x.count, 0);
    return {
      cabang: cab,
      total_customer: total,
      jumlah_kecamatan_unik: list.length,
      top_kecamatan: list[0] ? list[0].nama : null,
      top_kecamatan_share_pct: list[0] && total > 0 ? Math.round((list[0].count / total) * 100) : 0,
      list,
    };
  });

  const top20KecNasional = Object.entries(nasionalKec)
    .map(([nama, count]) => ({ nama, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 20);

  let detailCabang = undefined;
  if (args.cabang) {
    const q = normalizeCabangQuery(args.cabang);
    const found = cabSummaries.find((c) => c.cabang === q || c.cabang.includes(q));
    detailCabang = found
      ? {
          cabang: found.cabang,
          total_customer: found.total_customer,
          jumlah_kecamatan_unik: found.jumlah_kecamatan_unik,
          top_30_kecamatan: found.list.slice(0, 30),
        }
      : { pesan: `Cabang "${args.cabang}" tidak ditemukan.` };
  }

  return {
    karakteristik_pelanggan_2026: {
      cakupan: 'Jan–Mei statis (H1) + Jun–Des live (H2) tanpa double-count Juni',
      total_pesanan: totalRows,
      ada_data_tanggal_lahir: totalWithBirth,
      coverage_pct: totalRows > 0 ? Number(((totalWithBirth / totalRows) * 100).toFixed(1)) : 0,
      distribusi_usia_saat_pesan: ageBuckets,
      top_10_hari_usia_pertama_0_sd_60: top10UsiaHari,
      distribusi_hari_pesan: hariPesan,
      distribusi_hari_kirim: hariKirim,
    },
    geografi_kecamatan: {
      total_kecamatan_unik_nasional: Object.keys(nasionalKec).length,
      top_20_kecamatan_nasional: top20KecNasional,
      cabang_konsentrasi_tinggi_ge_30pct: cabSummaries
        .filter((c) => c.top_kecamatan_share_pct >= 30 && c.total_customer >= 20)
        .sort((a, b) => b.top_kecamatan_share_pct - a.top_kecamatan_share_pct)
        .map(({ list, ...rest }) => rest),
      detail_cabang: detailCabang,
    },
  };
}

async function toolPipelineAndForecast(args = {}) {
  const [pipLive, summary, dailyData] = await Promise.all([
    fetchAppsScript('pipeline'),
    fetchAppsScript('summary'),
    fetchAppsScript('daily', { days: '365' }),
  ]);
  const { hm2026 } = buildHMAndEkor2026(summary, dailyData, null);
  const now = getJakartaNow();
  const curM = now.month;

  // Pipeline merge
  const mergedPip = [];
  const seen = new Set();
  for (let m = 2; m <= 12; m++) {
    if (PIPELINE26[m] !== undefined && m < curM) {
      mergedPip.push({ bulan_kirim: m, nama_bulan: MONTH_NAMES_FULL[m - 1], customer_lintas_bulan: PIPELINE26[m] });
      seen.add(m);
    }
  }
  if (pipLive && Array.isArray(pipLive.table)) {
    for (const r of pipLive.table) {
      if (!seen.has(r.bulan_kirim)) {
        mergedPip.push({
          bulan_kirim: r.bulan_kirim,
          nama_bulan: MONTH_NAMES_FULL[r.bulan_kirim - 1] || r.bulan_kirim_nama,
          customer_lintas_bulan: r.total_lintas_bulan,
          detail_bulan_pesan: r.detail,
        });
        seen.add(r.bulan_kirim);
      }
    }
  }
  mergedPip.sort((a, b) => a.bulan_kirim - b.bulan_kirim);
  const histPip = mergedPip.filter((r) => r.bulan_kirim < curM);
  const avgPip = histPip.length
    ? Math.round(histPip.reduce((s, r) => s + r.customer_lintas_bulan, 0) / histPip.length)
    : 416;

  // Forecast models
  const fcEns = FC_DATES.map((_, i) => Math.round((FC_M.hw.fc[i] + FC_M.sarima.fc[i] + FC_M.prophet.fc[i]) / 3));
  const fcLo = FC_DATES.map((_, i) => Math.min(FC_M.hw.lo[i], FC_M.sarima.lo[i], FC_M.prophet.lo[i]));
  const fcHi = FC_DATES.map((_, i) => Math.max(FC_M.hw.hi[i], FC_M.sarima.hi[i], FC_M.prophet.hi[i]));

  const calcProj2026 = (mfc) => {
    let sum = 0;
    for (let mi = 0; mi < 12; mi++) {
      const isCompleted = (now.year > 2026 || mi < now.month - 1) && hm2026[mi] > 0;
      if (isCompleted) sum += hm2026[mi];
      else if (mi >= 7) sum += mfc[mi - 7] || 0;
      else sum += hm2026[mi] || 0;
    }
    return sum;
  };

  const modelSummaries = [
    { key: 'prophet', nama: 'Prophet (Meta)', rmse: FC_M.prophet.rmse, fc: FC_M.prophet.fc },
    { key: 'hw', nama: 'Holt-Winters ETS', rmse: FC_M.hw.rmse, fc: FC_M.hw.fc },
    { key: 'sarima', nama: 'SARIMA', rmse: FC_M.sarima.rmse, fc: FC_M.sarima.fc },
    { key: 'ensemble', nama: 'Ensemble (Rata-rata 3 Model)', rmse: 412, fc: fcEns },
  ].map((m) => {
    const p26 = calcProj2026(m.fc);
    const p27 = m.fc.slice(5).reduce((a, b) => a + b, 0);
    return {
      model: m.key,
      nama: m.nama,
      rmse: m.rmse,
      proyeksi_full_2026: p26,
      yoy_2026_vs_2025_pct: pctChange(19219, p26),
      proyeksi_full_2027: p27,
      yoy_2027_vs_2026_pct: pctChange(p26, p27),
    };
  });

  const detailBulananForecast = FC_DATES.map((ym, i) => {
    const is2026 = ym.startsWith('2026-');
    const mIdx = parseInt(ym.slice(5, 7), 10) - 1;
    const isCompleted2026 = is2026 && (now.year > 2026 || mIdx < now.month - 1);
    return {
      bulan: ym,
      aktual_2026: isCompleted2026 ? hm2026[mIdx] : null,
      prophet: FC_M.prophet.fc[i],
      holt_winters: FC_M.hw.fc[i],
      sarima: FC_M.sarima.fc[i],
      ensemble: fcEns[i],
      ci_bawah: fcLo[i],
      ci_atas: fcHi[i],
    };
  });

  return {
    pipeline_lintas_bulan_2026: {
      rata_rata_historis_2026: avgPip,
      tabel_bulanan: mergedPip,
      catatan: 'Customer yang memesan di bulan sebelumnya untuk jadwal pengiriman di bulan tersebut.',
    },
    forecast_2026_2027: {
      model_dipilih: args.model || 'ensemble',
      perbandingan_model: modelSummaries,
      detail_per_bulan_agu2026_sd_des2027: detailBulananForecast,
    },
  };
}

// ── MCP Tool Definitions ─────────────────────────────────────────────────────

const TOOLS = [
  {
    name: 'get_executive_summary',
    description:
      'Ambil ringkasan eksekutif bisnis Aqiqah Nurul Hayat (53 cabang): performa live hari ini/kemarin/bulan berjalan vs bulan lalu (MoM), tabel lengkap pesanan & ekor kambing bulanan 2026 (Jan–Des), YTD 2026 vs 2025, serta tren tahunan 2020–2026.',
    inputSchema: {
      type: 'object',
      properties: {
        bulan: {
          type: 'integer',
          minimum: 1,
          maximum: 12,
          description: 'Opsional: nomor bulan fokus 2026 (1=Jan s.d. 12=Des). Default: bulan berjalan.',
        },
      },
      additionalProperties: false,
    },
    annotations: {
      title: 'Ringkasan Eksekutif & Bulanan ANH',
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: false,
    },
    handler: toolExecutiveSummary,
  },
  {
    name: 'get_historical_trends',
    description:
      'Ambil data historis pesanan & ekor kambing Aqiqah Nurul Hayat tahun 2020–2026 (bulanan dan/atau mingguan) beserta indeks pola musiman tahunan.',
    inputSchema: {
      type: 'object',
      properties: {
        granularity: {
          type: 'string',
          enum: ['monthly', 'weekly', 'both'],
          description: 'Tingkat detail waktu: "monthly" (default), "weekly" (360+ minggu), atau "both".',
        },
        tahun: {
          type: 'integer',
          minimum: 2020,
          maximum: 2026,
          description: 'Opsional: filter satu tahun spesifik (2020–2026).',
        },
      },
      additionalProperties: false,
    },
    annotations: {
      title: 'Tren Historis & Musiman 2020–2026',
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: false,
    },
    handler: toolHistoricalTrends,
  },
  {
    name: 'get_branch_analytics',
    description:
      'Evaluasi performa 53 cabang Aqiqah Nurul Hayat: ranking nasional, pertumbuhan WoW (minggu penuh terakhir), Early Warning System (Aman/Waspada/Perhatian/Kritis), Zona Kritis (<=2 order/minggu), Recovery, Risk Score, atau analisa mendalam 1 cabang (riwayat mingguan, sumber marketing, & top kecamatan).',
    inputSchema: {
      type: 'object',
      properties: {
        cabang: {
          type: 'string',
          description:
            'Opsional: nama cabang untuk deep-dive spesifik (contoh: "SURABAYA", "MALANG", "BEKASI", "TANGSEL", "SIDOARJO"). Kosongkan untuk daftar ranking nasional.',
        },
        filter: {
          type: 'string',
          enum: ['all', 'top10', 'bottom10', 'kritis', 'recovery', 'high_risk'],
          description: 'Opsional: filter daftar cabang jika parameter cabang kosong. Default: "all".',
        },
      },
      additionalProperties: false,
    },
    annotations: {
      title: 'Analisa & EWS 53 Cabang',
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: false,
    },
    handler: toolBranchAnalytics,
  },
  {
    name: 'get_marketing_sources',
    description:
      'Analisa channel/sumber pesanan marketing (Referensi, Instagram, Repeat Order, Website, Banner, Facebook, GMB, Brosur, TikTok, Lainnya): tren share 2020–2026 penuh, data bulanan 2026, serta ketergantungan channel per cabang.',
    inputSchema: {
      type: 'object',
      properties: {
        bulan: {
          type: 'integer',
          minimum: 1,
          maximum: 12,
          description: 'Opsional: filter bulan tertentu di 2026 (1–12).',
        },
        cabang: {
          type: 'string',
          description: 'Opsional: nama cabang untuk melihat komposisi channel marketing cabang tersebut.',
        },
      },
      additionalProperties: false,
    },
    annotations: {
      title: 'Sumber Pesanan & Channel Marketing',
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: false,
    },
    handler: toolMarketingSources,
  },
  {
    name: 'get_product_mix_kambing_paket',
    description:
      'Ambil komposisi produk yang dipesan customer: rincian ekor berdasarkan kode tipe kambing (Ekonomis, Hemat, Puas, Super, Istimewa, Platinum), proporsi Jantan vs Betina, serta Paket Masakan (Nikmat, Luxury, Hemat, Praktis) per bulan di 2026.',
    inputSchema: {
      type: 'object',
      properties: {
        bulan: {
          type: 'integer',
          minimum: 1,
          maximum: 12,
          description: 'Opsional: nomor bulan 2026 (1–12). Kosongkan untuk mengambil seluruh bulan Jan–Des.',
        },
      },
      additionalProperties: false,
    },
    annotations: {
      title: 'Komposisi Tipe Kambing & Paket Aqiqah',
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: false,
    },
    handler: toolProductMix,
  },
  {
    name: 'get_kecamatan_demographics',
    description:
      'Ambil data karakteristik pelanggan & demografi wilayah 2026: distribusi usia anak saat diaqiqahi (pre-order, sunnah 0–7 hari, 8–30 hari, balita, dewasa), pola hari pesan vs hari kirim, top kecamatan nasional, dan penetrasi kecamatan per cabang.',
    inputSchema: {
      type: 'object',
      properties: {
        cabang: {
          type: 'string',
          description: 'Opsional: nama cabang untuk melihat daftar lengkap distribusi kecamatan di cabang tersebut.',
        },
      },
      additionalProperties: false,
    },
    annotations: {
      title: 'Karakteristik Usia Aqiqah & Sebaran Kecamatan',
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: false,
    },
    handler: toolKecamatanDemographics,
  },
  {
    name: 'get_pipeline_and_forecast',
    description:
      'Ambil data pipeline pesanan lintas bulan 2026 serta proyeksi/forecast pesanan bulanan & tahunan s.d. Desember 2027 dari 3 model statistik (Prophet, Holt-Winters, SARIMA, dan Ensemble) lengkap dengan perbandingan realisasi aktual 2026.',
    inputSchema: {
      type: 'object',
      properties: {
        model: {
          type: 'string',
          enum: ['ensemble', 'prophet', 'hw', 'sarima'],
          description: 'Opsional: model referensi utama ("ensemble" default, "prophet" RMSE terbaik).',
        },
      },
      additionalProperties: false,
    },
    annotations: {
      title: 'Pipeline Kiriman & Forecast 2026–2027',
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: false,
    },
    handler: toolPipelineAndForecast,
  },
];

const PROMPTS = [
  {
    name: 'briefing-eksekutif-mingguan',
    description: 'Ringkasan eksekutif kondisi pesanan aqiqah terkini, tren ekor, cabang zona kritis, dan rekomendasi aksi.',
    arguments: [],
  },
  {
    name: 'bedah-cabang',
    description: 'Analisa mendalam satu cabang ANH (tren mingguan, channel marketing dominan, penetrasi kecamatan, dan strategi tumbuh).',
    arguments: [
      { name: 'cabang', description: 'Nama cabang (misal: SURABAYA, MALANG, SIDOARJO)', required: true },
    ],
  },
];

// ── JSON-RPC 2.0 Dispatcher ──────────────────────────────────────────────────

async function handleRpcMessage(msg) {
  if (!msg || typeof msg !== 'object' || msg.jsonrpc !== '2.0') {
    return {
      jsonrpc: '2.0',
      id: msg && msg.id !== undefined ? msg.id : null,
      error: { code: -32600, message: 'Invalid JSON-RPC 2.0 Request' },
    };
  }

  // Notifications (tidak punya id) tidak mengembalikan response JSON-RPC
  if (msg.id === undefined) {
    return null;
  }

  const { id, method, params = {} } = msg;

  try {
    if (method === 'initialize') {
      const requested = params.protocolVersion;
      const protocolVersion = SUPPORTED_PROTOCOLS.includes(requested) ? requested : '2025-03-26';
      return {
        jsonrpc: '2.0',
        id,
        result: {
          protocolVersion,
          capabilities: {
            tools: { listChanged: false },
            prompts: { listChanged: false },
            resources: { listChanged: false },
          },
          serverInfo: {
            name: 'anh-aqiqah-dashboard-mcp',
            version: '1.0.0',
          },
          instructions:
            'Gunakan tools server MCP ini untuk menganalisis data bisnis Aqiqah Nurul Hayat (ANH) secara akurat (53 cabang, historis 2020–2025, data live 2026 dari Google Sheets, tipe kambing/ekor, sumber marketing, karakteristik pelanggan, dan forecast 2027). Selalu sebutkan angka konkret dan insight bisnis yang tajam.',
        },
      };
    }

    if (method === 'ping') {
      return { jsonrpc: '2.0', id, result: {} };
    }

    if (method === 'tools/list') {
      return {
        jsonrpc: '2.0',
        id,
        result: {
          tools: TOOLS.map(({ handler: _h, ...schema }) => schema),
        },
      };
    }

    if (method === 'tools/call') {
      const toolName = params.name;
      const tool = TOOLS.find((t) => t.name === toolName);
      if (!tool) {
        return {
          jsonrpc: '2.0',
          id,
          error: { code: -32602, message: `Tool tidak dikenal: ${toolName}` },
        };
      }
      try {
        const data = await tool.handler(params.arguments || {});
        return {
          jsonrpc: '2.0',
          id,
          result: {
            content: [{ type: 'text', text: JSON.stringify(data, null, 2) }],
            isError: false,
          },
        };
      } catch (toolErr) {
        return {
          jsonrpc: '2.0',
          id,
          result: {
            content: [{ type: 'text', text: `Gagal mengambil data (${toolName}): ${toolErr.message}` }],
            isError: true,
          },
        };
      }
    }

    if (method === 'prompts/list') {
      return { jsonrpc: '2.0', id, result: { prompts: PROMPTS } };
    }

    if (method === 'prompts/get') {
      if (params.name === 'briefing-eksekutif-mingguan') {
        return {
          jsonrpc: '2.0',
          id,
          result: {
            description: PROMPTS[0].description,
            messages: [
              {
                role: 'user',
                content: {
                  type: 'text',
                  text: 'Tolong panggil get_executive_summary, get_branch_analytics (filter="kritis" & "top10"), dan get_pipeline_and_forecast, lalu berikan briefing eksekutif kondisi pesanan Aqiqah Nurul Hayat saat ini beserta 3 rekomendasi tindakan prioritas.',
                },
              },
            ],
          },
        };
      }
      if (params.name === 'bedah-cabang') {
        const cab = (params.arguments && params.arguments.cabang) || 'SURABAYA';
        return {
          jsonrpc: '2.0',
          id,
          result: {
            description: PROMPTS[1].description,
            messages: [
              {
                role: 'user',
                content: {
                  type: 'text',
                  text: `Tolong bedah performa cabang ${cab} secara menyeluruh menggunakan get_branch_analytics(cabang="${cab}"): tren mingguan, posisi ranking nasional, channel marketing utama, konsentrasi kecamatan, dan strategi menaikkan ordernya.`,
                },
              },
            ],
          },
        };
      }
      return { jsonrpc: '2.0', id, error: { code: -32602, message: `Prompt tidak ditemukan: ${params.name}` } };
    }

    if (method === 'resources/list') {
      return {
        jsonrpc: '2.0',
        id,
        result: {
          resources: [
            {
              uri: 'anh://dashboard/overview',
              name: 'Arsitektur & Definisi Metrik Dashboard ANH',
              description: 'Penjelasan sumber data H1/H2, kode kambing, EWS cabang, dan aturan perhitungan ANH.',
              mimeType: 'text/markdown',
            },
          ],
        },
      };
    }

    if (method === 'resources/read') {
      return {
        jsonrpc: '2.0',
        id,
        result: {
          contents: [
            {
              uri: params.uri || 'anh://dashboard/overview',
              mimeType: 'text/markdown',
              text: [
                '# Dashboard Marketing Aqiqah Nurul Hayat (ANH)',
                '- **Cakupan**: 53 cabang aktif nasional.',
                '- **Basis Tanggal**: Seluruh metrik utama berbasis **Tanggal Pesan** (kecuali Pipeline & Hari Kirim berbasis **Tanggal Kirim**).',
                '- **Sumber Data**: Historis 2020–Mei 2026 statis terverifikasi + Live Jun–Des 2026 real-time dari Google Sheets.',
                '- **Kode Kambing**: E/JE (Ekonomis), H/JH (Hemat), B/JB (Puas), A/JA (Super), S/JS (Istimewa), P/JP (Platinum). Awalan J = Jantan, tanpa J = Betina.',
                '- **EWS Cabang (Mingguan)**: Kritis (<=1 order atau turun tajam 2 minggu), Perhatian (<=3 order atau turun >30%), Waspada (turun >10%), Aman.',
              ].join('\n'),
            },
          ],
        },
      };
    }

    return {
      jsonrpc: '2.0',
      id,
      error: { code: -32601, message: `Method tidak didukung: ${method}` },
    };
  } catch (err) {
    return {
      jsonrpc: '2.0',
      id,
      error: { code: -32603, message: err.message || 'Internal MCP error' },
    };
  }
}

async function readJsonBody(req) {
  if (req.body !== undefined && req.body !== null) {
    if (typeof req.body === 'string') {
      return req.body.trim() ? JSON.parse(req.body) : null;
    }
    if (Buffer.isBuffer(req.body)) {
      const s = req.body.toString('utf8').trim();
      return s ? JSON.parse(s) : null;
    }
    return req.body;
  }
  const chunks = [];
  for await (const chunk of req) {
    chunks.push(typeof chunk === 'string' ? Buffer.from(chunk) : chunk);
  }
  const raw = Buffer.concat(chunks).toString('utf8').trim();
  return raw ? JSON.parse(raw) : null;
}

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, DELETE, OPTIONS');
  res.setHeader(
    'Access-Control-Allow-Headers',
    'Content-Type, Accept, Authorization, Mcp-Session-Id, MCP-Protocol-Version, Last-Event-ID'
  );
  res.setHeader('Access-Control-Expose-Headers', 'Mcp-Session-Id, MCP-Protocol-Version');
  res.setHeader('Cache-Control', 'no-store');

  if (req.method === 'OPTIONS') {
    return res.status(204).end();
  }

  if (req.method === 'DELETE') {
    return res.status(200).json({ ok: true });
  }

  if (req.method === 'GET') {
    const accept = String((req.headers && req.headers.accept) || '');
    // Sesuai spesifikasi MCP Streamable HTTP: jika client meminta SSE stream standalone pada server stateless, balas 405
    if (accept.includes('text/event-stream') && !accept.includes('text/html')) {
      return res.status(405).json({
        jsonrpc: '2.0',
        error: { code: -32000, message: 'Server menggunakan stateless Streamable HTTP; kirim request melalui HTTP POST.' },
        id: null,
      });
    }
    return res.status(200).json({
      ok: true,
      name: 'anh-aqiqah-dashboard-mcp',
      version: '1.0.0',
      transport: 'MCP Streamable HTTP (JSON-RPC 2.0 via POST)',
      endpoint: 'https://anhdashboardfinal.vercel.app/api/mcp',
      tools: TOOLS.map((t) => ({ name: t.name, description: t.description })),
    });
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method Not Allowed' });
  }

  let body;
  try {
    body = await readJsonBody(req);
  } catch (parseErr) {
    return res.status(400).json({
      jsonrpc: '2.0',
      id: null,
      error: { code: -32700, message: `Parse error: ${parseErr.message}` },
    });
  }

  if (Array.isArray(body)) {
    const responses = (await Promise.all(body.map((m) => handleRpcMessage(m)))).filter(Boolean);
    if (responses.length === 0) {
      return res.status(202).end();
    }
    return res.status(200).json(responses);
  }

  const rpcRes = await handleRpcMessage(body);
  if (rpcRes === null) {
    return res.status(202).end();
  }
  return res.status(200).json(rpcRes);
}
