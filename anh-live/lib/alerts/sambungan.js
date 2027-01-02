// Sumber data nyata untuk penarikan, dari variabel lingkungan. Semua baca saja.
import { ambilBarisBulan } from '../erpAgg.js';

async function json(url, token) {
  const r = await fetch(url, { headers: token ? { Authorization: `Bearer ${token}` } : {}, signal: AbortSignal.timeout(60000) });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return r.json();
}

export const hariIniWib = () => new Date(Date.now() + 7 * 3600000).toISOString().slice(0, 10);
export const sumberDariEnv = (env) => ({
  hariIni: hariIniWib(), sekarang: new Date().toISOString(), ambilBulan: ambilBarisBulan, skenario: env.ALERTS_TARGET || undefined,
  ambilKeuangan: env.ALERTS_FINANCE_URL ? () => json(env.ALERTS_FINANCE_URL, env.ALERTS_FINANCE_TOKEN) : null,
  ambilLeads: env.ALERTS_LEADS_URL ? () => json(env.ALERTS_LEADS_URL, env.ALERTS_LEADS_TOKEN) : null,
});
