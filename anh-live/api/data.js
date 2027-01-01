// Vercel Serverless Function — proxy ke Google Apps Script
// File ini di-deploy otomatis oleh Vercel sebagai /api/data

import { DEFAULT_APPS_SCRIPT_URL } from '../lib/staticData.js';

const APPS_SCRIPT_URL = process.env.APPS_SCRIPT_URL || DEFAULT_APPS_SCRIPT_URL;

export default async function handler(req, res) {
  // CORS headers agar dashboard bisa fetch
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  res.setHeader('Cache-Control', 's-maxage=21600'); // cache 6 jam (data update harian jam 00:00)

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  const type = req.query.type || 'summary';
  const days = req.query.days || '30';
  // Tahun lalu dibaca lewat ?tahun=2026 (Apps Script v8+; versi lama mengabaikannya)
  const tahun = /^20\d{2}$/.test(req.query.tahun || '') ? `&tahun=${req.query.tahun}` : '';

  try {
    const url = `${APPS_SCRIPT_URL}?type=${type}&days=${days}${tahun}`;
    const response = await fetch(url, {
      method: 'GET',
      headers: { 'Accept': 'application/json' },
      // Follow redirects (Apps Script sering redirect)
      redirect: 'follow',
    });

    if (!response.ok) {
      throw new Error(`Apps Script returned ${response.status}`);
    }

    const data = await response.json();
    return res.status(200).json(data);

  } catch (error) {
    return res.status(500).json({
      ok: false,
      error: error.message,
      type: type
    });
  }
}
