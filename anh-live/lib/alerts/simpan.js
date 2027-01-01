// Penyimpanan status alert, jejak audit, pengaturan, dan angka gabungan. Terpisah dari ERP dan spreadsheet.
// Produksi: Redis lewat REST (Upstash/Vercel Marketplace). Memori: hanya untuk test dan uji lokal.
const J = JSON.stringify;

export function simpanMemori() {
  const isi = new Map(), h = (k) => { if (!isi.has(k)) isi.set(k, new Map()); return isi.get(k); }, baca = (v) => (v === undefined ? null : JSON.parse(v));
  return {
    isi,
    async ambil(k) { return baca(isi.get(k)); },
    async simpan(k, v) { isi.set(k, J(v)); },
    async hapus(k) { isi.delete(k); },
    async ambilSemua(k) { return Object.fromEntries([...(isi.get(k) || [])].map(([f, v]) => [f, JSON.parse(v)])); },
    async ambilIsi(k, f) { return baca(h(k).get(f)); },
    async simpanIsi(k, o) { for (const f in o) h(k).set(f, J(o[f])); },
    async gantiIsi(k, f, lama, baru) { if ((h(k).get(f) ?? '') !== (lama === null ? '' : J(lama))) return false; h(k).set(f, J(baru)); return true; },
    async hitung(k) { const n = (baca(isi.get(k)) || 0) + 1; isi.set(k, J(n)); return n; },
    async kunci(k) { if (isi.has(k)) return false; isi.set(k, '1'); return true; },
  };
}

const GANTI = "if (redis.call('HGET',KEYS[1],ARGV[1]) or '') ~= ARGV[2] then return 0 end redis.call('HSET',KEYS[1],ARGV[1],ARGV[3]) return 1";
export function simpanRedis(url, token, fetchFn = fetch) {
  async function kirim(...perintah) {
    const r = await fetchFn(url.replace(/\/$/, '') + '/pipeline', { method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: J(perintah), signal: AbortSignal.timeout(20000) });
    const j = await r.json().catch(() => null);
    if (!r.ok || !Array.isArray(j) || j.some((x) => x.error)) throw new Error('Penyimpanan alert tidak bisa dibaca atau ditulis');
    return j.map((x) => x.result);
  }
  const baca = (v) => (v === null || v === undefined ? null : JSON.parse(v));
  return {
    async ambil(k) { return baca((await kirim(['GET', k]))[0]); },
    async simpan(k, v) { await kirim(['SET', k, J(v)]); },
    async hapus(k) { await kirim(['DEL', k]); },
    async ambilSemua(k) { const [l] = await kirim(['HGETALL', k]), o = {}; for (let i = 0; i < (l || []).length; i += 2) o[l[i]] = JSON.parse(l[i + 1]); return o; },
    async ambilIsi(k, f) { return baca((await kirim(['HGET', k, f]))[0]); },
    // Satu perintah per isi, supaya tidak melewati batas ukuran permintaan.
    async simpanIsi(k, o) { for (const f in o) await kirim(['HSET', k, f, J(o[f])]); },
    async gantiIsi(k, f, lama, baru) { return (await kirim(['EVAL', GANTI, '1', k, f, lama === null ? '' : J(lama), J(baru)]))[0] === 1; },
    async hitung(k, detik) { return (await kirim(['INCR', k], ['EXPIRE', k, String(detik)]))[0]; },
    async kunci(k, detik) { return (await kirim(['SET', k, '1', 'NX', 'EX', String(detik)]))[0] === 'OK'; },
  };
}

let memori;
export function simpanDariEnv(env) {
  const url = env.KV_REST_API_URL || env.UPSTASH_REDIS_REST_URL, token = env.KV_REST_API_TOKEN || env.UPSTASH_REDIS_REST_TOKEN;
  if (url && token) return simpanRedis(url, token);
  return env.ALERTS_STORE === 'memori' && env.VERCEL_ENV !== 'production' ? (memori ||= simpanMemori()) : null;
}
