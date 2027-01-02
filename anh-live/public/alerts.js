// Tab Business Alerts. Berdiri sendiri: menambah tombol tab dan isinya, lalu memakai SS() dan gaya dari index.html.
// Data dari /api/alerts (wajib login). Selama belum dipasang, hanya contoh berisi angka karangan yang bisa dibuka.
(function () {
  var BLN = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
  var SEV = { critical: ['Critical', 'br', '#A32D2D'], warning: ['Warning', 'ba', '#BA7517'], watch: ['Watch', 'bb', '#378ADD'] };
  var STAT = { New: 'Baru', Acknowledged: 'Sudah dibaca', 'In Progress': 'Dikerjakan', Resolved: 'Selesai', Snoozed: 'Ditunda' };
  var HASIL = { aktif: 'Alert aktif', aman: 'Aman', sampel_kecil: 'Sampel terlalu kecil', data_kurang: 'Data belum lengkap', belum_closing: 'Belum closing', tidak_tersedia: 'Data belum tersedia', belum_dipasang: 'Belum dipasang', data_basi: 'Data basi', gagal: 'Gagal dibaca', memuat: 'Sedang dimuat', nonaktif: 'Dimatikan' };
  var SIAP = { siap: ['Siap', 'bg'], proksi: ['Perkiraan', 'ba'], sebagian: ['Sebagian', 'ba'], menunggu_kolom: ['Menunggu data', 'bgr'], belum_tersedia: ['Belum tersedia', 'bgr'] };
  var NAMA_ATUR = { aktif: 'Aktif', turunPct: 'Turun minimal (%)', naikPct: 'Naik minimal (%)', turunPoin: 'Turun minimal (poin %)', selisihPoin: 'Selisih minimal (poin %)', naikPoinRasio: 'Rasio HPP naik minimal (poin %)', tertinggalPct: 'Tertinggal minimal (%)', minRp: 'Dampak minimal (Rp)', minBulan: 'Minimal bulan berturut-turut', minBaseline: 'Minimal angka pembanding', minSelisih: 'Minimal selisih', minEkor: 'Minimal ekor', minPesanan: 'Minimal pesanan', minPenerima: 'Minimal penerima tester', minKejadian: 'Minimal kejadian', hari: 'Panjang periode (hari)', bulan: 'Panjang periode (bulan)', z: 'Batas uji statistik (z)' };
  var NAMA_UMUM = { tanggalClosing: 'Tanggal laporan bulan lalu dianggap closing', cooldownHari: 'Jeda sebelum alert selesai dibuka lagi (hari)', bersihUntukSelesai: 'Evaluasi aman berturut-turut untuk menutup alert', eskalasiJam: 'Naik ke manajer bila belum dibaca (jam)', ulangIngatHari: 'Jeda pengingat ulang (hari)', skorWarning: 'Skor minimal Warning', skorCritical: 'Skor minimal Critical' };
  var D = null, saring = { cabang: '', area: '', kategori: '', severity: '', status: 'buka' }, grafik = null;

  function id(x) { return document.getElementById(x); }
  function e(s) { return String(s === null || s === undefined ? '' : s).replace(/[&<>"']/g, function (c) { return '&#' + c.charCodeAt(0) + ';'; }); }
  function des(n, d) { return Number(n).toLocaleString('id', { maximumFractionDigits: d === undefined ? 1 : d }); }
  function rp(n) {
    if (n === null || n === undefined) return 'Belum bisa dihitung';
    var a = Math.abs(n), t = n < 0 ? '-' : '';
    return t + 'Rp' + (a >= 1e9 ? des(a / 1e9, 2) + ' miliar' : a >= 1e6 ? des(a / 1e6, 1) + ' juta' : des(a, 0));
  }
  function nilai(n, s) { return n === undefined || n === null ? 'Tidak ada' : s === 'rupiah' ? rp(n) : s === 'persen' ? des(n, 2) + '%' : des(n) + ' ' + s; }
  function tgl(t) { return t ? Number(t.slice(8, 10)) + ' ' + BLN[Number(t.slice(5, 7)) - 1] + ' ' + t.slice(0, 4) : 'Belum ada'; }
  function bln(b) { return BLN[Number(b.slice(5, 7)) - 1] + ' ' + b.slice(0, 4); }
  function waktu(w) {
    if (!w) return 'Belum ada';
    if (w.length <= 10) return tgl(w);
    var t = new Date(Date.parse(w) + 7 * 3600000).toISOString();
    return tgl(t) + ' ' + t.slice(11, 16).replace(':', '.') + ' WIB';
  }
  function teksBulan(s) { return String(s).replace(/\b20\d\d-(0[1-9]|1[0-2])\b(?!-)/g, bln); }
  function periode(p) { return !p ? '' : typeof p === 'string' ? teksBulan(p) : tgl(p.dari) + ' s.d. ' + tgl(p.sampai); }
  function ubahan(a) {
    if (a.perubahan === undefined) return '';
    var n = a.satuan === 'rupiah' ? rp(a.perubahan) : a.satuan === 'persen' ? des(a.perubahan, 2) + ' poin' : des(a.perubahan);
    return (a.perubahan > 0 ? '+' : '') + n + (a.perubahanPct === null || a.perubahanPct === undefined ? '' : ' (' + (a.perubahanPct > 0 ? '+' : '') + des(a.perubahanPct) + '%)');
  }
  function bdg(t, k) { return '<span class="bdg ' + k + '">' + e(t) + '</span>'; }
  function sev(s) { return bdg(SEV[s][0], SEV[s][1]); }
  function kartu(l, v, s, w) { return '<div class="mc"><div class="ml">' + e(l) + '</div><div class="mv"' + (w ? ' style="color:' + w + '"' : '') + '>' + e(v) + '</div><div class="ms neu">' + e(s) + '</div></div>'; }
  function opsi(l, p, semua) { return '<option value="">' + e(semua) + '</option>' + l.map(function (x) { return '<option value="' + e(x[0]) + '"' + (x[0] === p ? ' selected' : '') + '>' + e(x[1]) + '</option>'; }).join(''); }
  function unik(l) { return Object.keys(l.reduce(function (o, x) { o[x] = 1; return o; }, {})).sort().map(function (x) { return [x, x]; }); }
  function pesan(t, k) { var x = id('alPesan'); x.textContent = t; x.style.display = t ? 'block' : 'none'; x.style.color = k ? '#3B6D11' : '#A32D2D'; }

  function api(isi) {
    return fetch('/api/alerts', isi ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(isi) } : {}).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (j) {
        if (!r.ok) throw Object.assign(new Error(j.error || 'Business Alert belum bisa dibuka'), { http: r.status, kode: j.kode });
        return j;
      });
    });
  }

  function pasang() {
    var g = document.createElement('style');
    g.textContent = '#s-alerts button.ab{font:inherit;font-size:12px;font-weight:600;padding:8px 14px;border-radius:8px;border:1.5px solid #D4C9B0;background:#fff;color:#3B2A13;cursor:pointer}' +
      '#s-alerts button.ab.p,#alDet button.ab.p{background:#3B2A13;color:#fff;border-color:#3B2A13}#s-alerts button:focus-visible,#alDet button:focus-visible{outline:2px solid #BA7517;outline-offset:2px}' +
      '#alDet{margin:auto;border:0;border-radius:14px;padding:0;width:min(760px,calc(100vw - 24px));max-height:calc(100vh - 32px);color:#2C2C2A;font-size:13px;line-height:1.55}#alDet::backdrop{background:rgba(44,44,42,.5)}' +
      '#alDet .isi{padding:16px 18px}#alDet h3{font-size:16px;margin:6px 0 2px}#alDet h4{font-size:12px;margin:14px 0 4px;color:#3B2A13}#alDet button.ab{font:inherit;font-size:12px;font-weight:600;padding:8px 14px;border-radius:8px;border:1.5px solid #D4C9B0;background:#fff;color:#3B2A13;cursor:pointer}' +
      '.agrid{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:8px;margin-top:10px}.agrid div{background:#F9F7F2;border-radius:8px;padding:8px 10px;font-weight:600}.agrid small{display:block;font-size:11px;font-weight:400;color:#6B5E45}' +
      '.af{display:flex;flex-wrap:wrap;gap:8px;align-items:end}.af label{display:block;font-size:11px;color:#6B5E45;font-weight:600}.af input,.af select,.af textarea{display:block;font:inherit;font-size:12px;padding:7px 10px;border:1.5px solid #D4C9B0;border-radius:8px;background:#fff;color:#2C2C2A;margin-top:3px;max-width:100%}' +
      '.atop{display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:10px}.atop button{text-align:left;font:inherit;background:#fff;border:1px solid #E8E4DA;border-radius:10px;padding:12px;cursor:pointer;color:inherit;line-height:1.5}.atop button:hover{background:#F9F7F2}' +
      '#alTabel th.nr{text-align:right}#alTabel tr[data-id]{cursor:pointer}#alTabel .lnk{font:inherit;background:none;border:0;padding:0;text-align:left;color:#3B2A13;font-weight:700;cursor:pointer;text-decoration:underline;text-underline-offset:2px}' +
      '@media(max-width:600px){#alTabel thead{display:none}#alTabel tr{display:block;padding:10px 0;border-bottom:1px solid #E8E4DA}#alTabel td{display:block;border:0;padding:2px 0;white-space:normal;text-align:left}#alTabel td[data-l]:before{content:attr(data-l) ": ";color:#6B5E45}#alBungkus .tbl.w td{white-space:normal}.af label{flex:1 1 45%}.af select,.af input{width:100%}}';
    document.head.appendChild(g);
    var btn = document.createElement('button');
    btn.className = 'nb'; btn.textContent = '🚨 Business Alerts';
    btn.onclick = function () { SS('alerts', btn); if (!D) muat(); else gambar(); };
    document.querySelector('.nav-g').appendChild(btn);
    var sec = document.createElement('div');
    sec.className = 'sec'; sec.id = 's-alerts';
    sec.innerHTML = '<div id="alPesan" role="alert" style="display:none;font-size:13px;margin-bottom:10px"></div><div id="alBungkus"><div class="skel"></div></div>';
    document.querySelector('.app').appendChild(sec);
    var d = document.createElement('dialog'); d.id = 'alDet'; d.setAttribute('aria-labelledby', 'alJudul');
    d.addEventListener('click', function (ev) { if (ev.target === d) d.close(); });
    document.body.appendChild(d);
  }

  function muat() {
    return api().then(function (j) { D = j; pesan(''); gambar(); }).catch(function (x) {
      D = null;
      if (x.http === 401) return formMasuk();
      if (x.kode === 'belum_dipasang' || x.http === 404) {
        id('alBungkus').innerHTML = '<div class="card"><div class="ct">Business Alerts belum tersambung ke data</div><p style="line-height:1.6;margin-bottom:12px;max-width:65ch">Login, penyimpanan status, dan sumber laporan Finance belum dipasang di server, jadi belum ada alert sungguhan. Contoh di bawah memakai cabang dan angka karangan.</p><button class="ab p" id="alContoh">Lihat contoh tampilan</button></div>';
        id('alContoh').onclick = contoh;
        return;
      }
      id('alBungkus').innerHTML = '<div class="card"><div class="ct">Business Alerts gagal dimuat</div><p style="margin-bottom:12px">' + e(x.message) + '. Kondisi cabang tidak diketahui sampai data berhasil dimuat.</p><button class="ab" id="alUlang">Coba lagi</button></div>';
      id('alUlang').onclick = muat;
    });
  }
  function contoh() {
    fetch('alerts-demo.json').then(function (r) { if (!r.ok) throw new Error(); return r.json(); }).then(function (j) { D = j; gambar(); }).catch(function () { pesan('Contoh belum bisa dimuat. Muat ulang halaman.'); });
  }
  function formMasuk() {
    id('alBungkus').innerHTML = '<form class="card" id="alMasuk" style="max-width:360px"><div class="ct">Masuk ke Business Alerts</div><div class="cs">Berisi laba dan margin cabang, jadi perlu akun.</div><div class="af" style="display:block"><label>Nama<input name="nama" autocomplete="username" required style="width:100%"></label><label style="margin-top:8px">Sandi<input name="sandi" type="password" autocomplete="current-password" required style="width:100%"></label></div><button class="ab p" style="margin-top:12px">Masuk</button></form>';
    id('alMasuk').onsubmit = function (ev) {
      ev.preventDefault(); var f = ev.target;
      api({ aksi: 'masuk', nama: f.nama.value, sandi: f.sandi.value }).then(function () { pesan(''); return muat(); }).catch(function (x) { pesan(x.message); });
    };
  }

  function catatan(a) { return (D.catatan || {})[a.id] || { status: 'New', pic: a.picUsulan, tenggat: a.tenggatUsulan, audit: [], versi: 0 }; }
  function gambar() {
    var v = D.evaluasi, B = id('alBungkus');
    if (!v) { B.innerHTML = '<div class="card"><div class="ct">Belum ada hasil evaluasi</div><p>Data belum pernah ditarik. Alert muncul setelah penarikan pertama selesai.</p>' + (D.pengguna.peran === 'manajer' ? '<button class="ab p" id="alTarik" style="margin-top:12px">Tarik data sekarang</button>' : '') + '</div>'; pasangTarik(); return; }
    var r = v.ringkasan, tanpa = v.indikator.filter(function (i) { return i.kesiapan === 'belum_tersedia' || i.kesiapan === 'menunggu_kolom'; }).length, mgr = D.pengguna.peran === 'manajer';
    B.innerHTML = (D.contoh ? '<div class="card" style="background:#FAEEDA;border-color:#EF9F27;color:#6B4A0B"><strong>Contoh tampilan.</strong> Semua cabang dan angka di bawah karangan, bukan kondisi cabang ANH. Perubahan status di sini tidak disimpan.</div>' : '') +
      '<div class="card" style="padding:10px 14px;background:#F9F7F2;font-size:12px;line-height:1.8"><strong>Dihitung ' + e(waktu(v.dihitung)) + '.</strong> Keuangan memakai bulan closing sampai ' + e(bln(v.tutupSampai)) + '.<br>' +
      Object.keys(v.sumber).map(function (k) { var s = v.sumber[k]; return e(s.nama) + ' ' + bdg(s.status === 'ok' ? 'diperbarui ' + waktu(s.diperbarui) : HASIL[s.status] || s.status, s.status === 'ok' ? 'bg' : s.status === 'tidak_tersedia' ? 'bgr' : 'br'); }).join(' &nbsp; ') +
      (D.contoh ? '' : ' &nbsp; ' + e(D.pengguna.nama) + (mgr ? ' <button class="ab" id="alTarik" style="padding:3px 10px">Perbarui data</button>' : '') + ' <button class="ab" id="alKeluar" style="padding:3px 10px">Keluar</button>') + '</div>' +
      '<div class="mr">' + kartu('Critical', r.critical, 'cabang', r.critical ? SEV.critical[2] : '') + kartu('Warning', r.warning, 'cabang', r.warning ? '#854F0B' : '') + kartu('Watch', r.watch, 'cabang') + kartu('Tanpa alert', r.aman, 'dari ' + r.cabang + ' cabang') + kartu('Data belum tersedia', tanpa, 'dari ' + v.indikator.length + ' indikator' + (r.tanpaData ? ', ' + r.tanpaData + ' cabang tanpa data' : '')) + '</div>' +
      '<div class="card"><div class="ct">' + (mgr ? 'Tiga prioritas nasional' : 'Prioritas cabang Anda') + '</div><div class="cs">Satu cabang satu prioritas, diurutkan dari severity lalu dampak setara laba per bulan.</div><div class="atop" id="alTop"></div></div>' +
      '<div class="card"><div class="ct">Daftar alert <span class="cs" id="alJumlah" style="margin:0"></span></div><div class="af" id="alSaring" style="margin-bottom:10px"></div><div style="overflow-x:auto"><table class="tbl" id="alTabel"><thead><tr><th>Cabang dan masalah</th><th>Severity</th><th class="nr">Sekarang</th><th class="nr">Pembanding</th><th class="nr">Dampak</th><th>PIC</th><th>Status</th></tr></thead><tbody></tbody></table></div></div>' +
      '<div class="card"><div class="ct">Riwayat dan tren cabang <select class="fsel" id="alCab" aria-label="Cabang untuk tren"></select></div><div class="cs">Jumlah alert di setiap evaluasi.</div><div style="position:relative;height:190px"><canvas id="alGrafik"></canvas></div><div id="alRiwayat" style="overflow-x:auto;margin-top:10px"></div></div>' +
      '<details class="card"><summary class="ct" style="cursor:pointer;display:list-item">Kesiapan ' + v.indikator.length + ' indikator</summary><div style="overflow-x:auto"><table class="tbl w"><thead><tr><th>Indikator</th><th>Kesiapan</th><th>Cara hitung atau data yang kurang</th><th>Hasil cabang</th></tr></thead><tbody>' + v.indikator.map(barisSiap).join('') + '</tbody></table></div></details>' +
      (mgr ? '<details class="card" id="alAtur"><summary class="ct" style="cursor:pointer;display:list-item">Pengaturan ambang dan notifikasi</summary><div id="alAturIsi"></div></details>' : '');
    gambarTop(); gambarSaring(); gambarTabel(); gambarTren();
    if (mgr) gambarAtur('');
    pasangTarik();
    if (id('alKeluar')) id('alKeluar').onclick = function () { api({ aksi: 'keluar' }).then(function () { D = null; formMasuk(); }); };
  }
  // Riwayat diisi bertahap, jadi tombol mengulang permintaan sampai server bilang selesai.
  function pasangTarik() {
    var t = id('alTarik'); if (!t) return;
    t.onclick = function () {
      t.disabled = true;
      (function lanjut(info) {
        pesan(info + ' Biarkan halaman ini terbuka.', true);
        return api({ aksi: 'tarik' }).then(function (r) {
          if (r.lagi) return lanjut('Riwayat pesanan sampai ' + bln(r.isi.sampai) + ' sudah masuk, melanjutkan.');
          var g = Object.keys(r.sumber).filter(function (k) { return r.sumber[k] === 'gagal'; });
          return muat().then(function () { pesan(g.length ? 'Selesai, tetapi sumber ini gagal dibaca: ' + g.join(', ') + '.' : 'Data sudah diperbarui.', !g.length); });
        });
      })('Menarik data. Pengisian pertama sekitar 10 menit, berikutnya sekitar 2 menit.').catch(function (x) { t.disabled = false; pesan(x.message); });
    };
  }
  function barisSiap(i) {
    var n = {}, s = SIAP[i.kesiapan];
    D.evaluasi.hasil.forEach(function (h) { if (h.indikator === i.kode) n[h.status] = (n[h.status] || 0) + 1; });
    return '<tr><td><strong>' + e(i.kode) + '</strong> ' + e(i.nama) + '</td><td>' + bdg(s[0], s[1]) + '</td><td style="white-space:normal;min-width:260px;max-width:60ch">' + e(i.rumus || '') + (i.kurang ? (i.rumus ? '<br>' : '') + '<span style="color:#854F0B">' + e(i.kurang) + '</span>' : '') + '</td><td style="white-space:normal;min-width:150px">' + (Object.keys(n).map(function (k) { return e(HASIL[k] || k) + ' ' + n[k]; }).join('<br>') || 'Belum dinilai') + '</td></tr>';
  }
  function gambarTop() {
    var m = {}; D.evaluasi.alert.forEach(function (a) { m[a.id] = a; });
    id('alTop').innerHTML = D.evaluasi.top3.map(function (p, i) {
      var a = m[p.utama];
      return '<button data-id="' + e(a.id) + '">' + sev(p.severity) + ' <strong>' + (i + 1) + '. ' + e(p.cabang) + '</strong><br>' + e(a.nama) + ': ' + e(nilai(a.aktual, a.satuan)) + ' dari ' + e(nilai(a.baseline, a.satuan)) + '<br><span class="neu" style="font-size:12px">' + (p.dampakBulanan ? 'Sekitar ' + e(rp(p.dampakBulanan)) + ' per bulan. ' : '') + p.alert.length + ' alert di cabang ini.</span></button>';
    }).join('') || '<p class="neu">Tidak ada cabang berstatus Critical atau Warning dari data yang bisa dinilai.</p>';
    Array.prototype.forEach.call(id('alTop').children, function (b) { if (b.dataset.id) b.onclick = function () { detail(b.dataset.id); }; });
  }
  function gambarSaring() {
    var a = D.evaluasi.alert, f = { cabang: ['Cabang', unik(a.map(function (x) { return x.cabang; })), 'Semua cabang'], area: ['Area', unik(a.map(function (x) { return x.area; })), 'Semua area'], kategori: ['Kategori', unik(a.map(function (x) { return x.kategori; })), 'Semua kategori'],
      severity: ['Severity', Object.keys(SEV).map(function (k) { return [k, SEV[k][0]]; }), 'Semua severity'], status: ['Status', [['buka', 'Belum selesai']].concat(Object.keys(STAT).map(function (k) { return [k, k + ' (' + STAT[k] + ')']; })), 'Semua status'] };
    id('alSaring').innerHTML = Object.keys(f).map(function (k) { return '<label>' + f[k][0] + '<select data-k="' + k + '">' + opsi(f[k][1], saring[k], f[k][2]) + '</select></label>'; }).join('');
    Array.prototype.forEach.call(id('alSaring').querySelectorAll('select'), function (s) { s.onchange = function () { saring[s.dataset.k] = s.value; gambarTabel(); }; });
  }
  function gambarTabel() {
    var l = D.evaluasi.alert.filter(function (a) {
      var s = catatan(a).status;
      return ['cabang', 'area', 'kategori', 'severity'].every(function (k) { return !saring[k] || a[k] === saring[k]; }) && (!saring.status || (saring.status === 'buka' ? s !== 'Resolved' && s !== 'Snoozed' : s === saring.status));
    });
    id('alJumlah').textContent = l.length + ' dari ' + D.evaluasi.alert.length + ' alert';
    var tb = id('alTabel').querySelector('tbody');
    tb.innerHTML = l.map(function (a) {
      var c = catatan(a);
      return '<tr data-id="' + e(a.id) + '"><td><button class="lnk">' + e(a.cabang) + '</button><br>' + e(a.nama) + '</td><td>' + sev(a.severity) + '</td><td class="nr" data-l="Sekarang">' + e(nilai(a.aktual, a.satuan)) + '</td><td class="nr" data-l="Pembanding">' + e(nilai(a.baseline, a.satuan)) + '</td><td class="nr" data-l="Dampak">' + e(rp(a.dampakRp)) + '</td><td data-l="PIC">' + e(c.pic) + '</td><td data-l="Status">' + e(c.status) + '</td></tr>';
    }).join('') || '<tr><td colspan="7">Tidak ada alert yang cocok dengan pilihan ini.</td></tr>';
    Array.prototype.forEach.call(tb.querySelectorAll('tr[data-id]'), function (t) { t.onclick = function () { detail(t.dataset.id); }; });
  }

  function gambarTren() {
    var rw = D.riwayat || {}, hari = Object.keys(rw).sort().slice(-60), sel = id('alCab'), cab = unik(D.evaluasi.hasil.map(function (h) { return h.cabang; }));
    sel.innerHTML = cab.map(function (c) { return '<option>' + e(c[0]) + '</option>'; }).join('');
    sel.value = saring.cabang || (D.evaluasi.prioritas[0] || {}).cabang || (cab[0] || [])[0];
    sel.onchange = lukis; lukis();
    function lukis() {
      if (grafik) grafik.destroy();
      var d = hari.map(function (h) { return rw[h][sel.value] || { c: 0, w: 0, t: 0, d: 0 }; });
      if (window.Chart) grafik = new Chart(id('alGrafik'), { type: 'bar', data: { labels: hari.map(function (h) { return tgl(h).replace(/ \d{4}$/, ''); }), datasets: [['c', 'critical'], ['w', 'warning'], ['t', 'watch']].map(function (x) { return { label: SEV[x[1]][0], data: d.map(function (v) { return v[x[0]]; }), backgroundColor: SEV[x[1]][2], borderColor: '#fff', borderWidth: 1, borderRadius: 3, maxBarThickness: 28 }; }) },
        options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { position: 'bottom', labels: { boxWidth: 10, font: { size: 11 } } } }, scales: { x: { stacked: true, grid: { display: false } }, y: { stacked: true, beginAtZero: true, ticks: { precision: 0 } } } } });
      var c = Object.keys(D.catatan || {}).map(function (k) { return D.catatan[k]; }).filter(function (r) { return r.cabang === sel.value; }).sort(function (a, b) { return a.dibuat < b.dibuat ? 1 : -1; });
      id('alRiwayat').innerHTML = c.length ? '<table class="tbl"><thead><tr><th>Alert</th><th>Muncul</th><th>Terakhir terlihat</th><th>Severity</th><th>Status</th></tr></thead><tbody>' + c.map(function (r) { return '<tr><td>' + e(r.data.nama) + '</td><td>' + e(tgl(r.dibuat)) + '</td><td>' + e(tgl(r.terakhirTerlihat)) + '</td><td>' + sev(r.severity) + '</td><td>' + e(r.status) + (r.evaluasi === 'tertunda' && r.status !== 'Resolved' ? ' (menunggu data)' : '') + '</td></tr>'; }).join('') + '</tbody></table>' : '<p class="neu" style="font-size:12px">Belum pernah ada alert di cabang ini.</p>';
    }
  }

  function detail(kode) {
    var a = D.evaluasi.alert.filter(function (x) { return x.id === kode; })[0], c = catatan(a), mgr = D.pengguna.peran === 'manajer', d = id('alDet');
    var g = [['Sekarang', nilai(a.aktual, a.satuan), periode(a.periode && a.periode.aktual)], ['Pembanding', nilai(a.baseline, a.satuan), periode(a.periode && a.periode.baseline)], ['Perubahan', ubahan(a), a.persistensi > 1 ? 'terjadi ' + a.persistensi + ' periode berturut-turut' : ''], ['Dampak periode ini', rp(a.dampakRp), a.dampakBulanan ? 'setara laba ' + rp(a.dampakBulanan) + ' per bulan' : '']];
    if (a.penyebut !== undefined) g.push(['Pembilang / penyebut', des(a.pembilang) + ' / ' + des(a.penyebut), a.belumGenap ? a.belumGenap + ' orang belum genap 30 hari, tidak dihitung' : '']);
    d.innerHTML = '<div class="isi"><div style="display:flex;justify-content:space-between;gap:8px"><div>' + sev(a.severity) + ' ' + bdg(c.status, 'bgr') + ' <span class="neu" style="font-size:12px">' + e(a.kategori) + (a.area ? ', ' + e(a.area) : '') + '</span></div><button class="ab" id="alTutup" style="padding:4px 12px">Tutup</button></div>' +
      '<h3 id="alJudul">' + e(a.cabang) + ': ' + e(a.nama) + '</h3><div class="agrid">' + g.map(function (x) { return '<div><small>' + e(x[0]) + '</small>' + e(x[1]) + '<small>' + e(x[2]) + '</small></div>'; }).join('') + '</div>' +
      (a.rincian ? '<p style="margin-top:8px">' + e(teksBulan(a.rincian)) + '</p>' : '') +
      '<h4>Mengapa muncul</h4><p>' + e(a.alasan) + '</p>' + (a.catatan || []).map(function (x) { return '<p style="color:#854F0B">' + e(teksBulan(x)) + '</p>'; }).join('') +
      '<h4>Saran langkah</h4><p>' + e(a.rekomendasi) + '</p><h4>Cek dulu</h4><p>' + e(a.verifikasi) + '</p><p class="neu" style="font-size:12px;margin-top:4px">Sudut pandang: ' + e(a.perspektif) + '. Ini indikasi dari data, bukan kesimpulan penyebab.</p>' +
      '<h4>Sumber</h4><p>' + e(a.sumber) + ', data sampai ' + e(a.dataPer && a.dataPer.length === 7 ? bln(a.dataPer) : tgl(a.dataPer)) + '. Kualitas data ' + e(a.kualitas) + '.</p>' +
      (a.sementara ? '<p class="neu">Bulan berjalan ' + e(bln(a.sementara.bulan)) + ' (sementara, belum closing): omzet ' + e(rp(a.sementara.pendapatan)) + '. Tidak dipakai untuk alert ini.</p>' : '') +
      '<h4>Tindak lanjut</h4><p>PIC: <strong>' + e(c.pic) + '</strong>. Tenggat: <strong>' + e(tgl(c.tenggat)) + '</strong>.</p><form id="alForm" class="af" style="margin-top:8px"><label>Status<select name="status">' + Object.keys(STAT).map(function (k) { return '<option value="' + k + '"' + (k === c.status ? ' selected' : '') + '>' + k + ' (' + STAT[k] + ')</option>'; }).join('') + '</select></label>' +
      (mgr ? '<label>PIC<input name="pic" maxlength="80" value="' + e(c.pic) + '"></label><label>Tenggat<input name="tenggat" type="date" value="' + e(c.tenggat) + '"></label>' : '') +
      '<label data-u="Snoozed">Tunda sampai<input name="tundaSampai" type="date"></label><label data-u="Resolved" style="flex:1 1 100%">Tindakan yang dilakukan<textarea name="tindakan" rows="2" maxlength="500" style="width:100%"></textarea></label><label data-u="Resolved" style="flex:1 1 100%">Bukti penyelesaian<textarea name="bukti" rows="2" maxlength="500" style="width:100%"></textarea></label>' +
      '<label style="flex:1 1 100%">Catatan<input name="catatan" maxlength="500" style="width:100%"></label><button class="ab p">Simpan</button><span id="alFormPesan" role="alert" style="color:#A32D2D"></span></form>' +
      '<h4>Jejak perubahan</h4>' + (c.audit.slice().reverse().map(function (x) { return '<p style="font-size:12px"><span class="neu">' + e(waktu(x.pada)) + ', ' + e(x.oleh) + ':</span> ' + e(x.dari && x.dari !== x.ke ? x.dari + ' menjadi ' + x.ke + '. ' : '') + e(x.catatan) + (x.tindakan ? ' Tindakan: ' + e(x.tindakan) + '.' : '') + (x.bukti ? ' Bukti: ' + e(x.bukti) + '.' : '') + '</p>'; }).join('') || '<p class="neu">Belum ada.</p>') + '</div>';
    var f = id('alForm');
    function bagian() { Array.prototype.forEach.call(f.querySelectorAll('[data-u]'), function (x) { x.style.display = x.dataset.u === f.status.value ? 'block' : 'none'; }); }
    f.status.onchange = bagian; bagian();
    id('alTutup').onclick = function () { d.close(); };
    f.onsubmit = function (ev) {
      ev.preventDefault();
      var isi = { versi: c.versi };
      ['status', 'pic', 'tenggat', 'tundaSampai', 'tindakan', 'bukti', 'catatan'].forEach(function (k) { if (f[k] && f[k].value) isi[k] = f[k].value; });
      if (isi.status === 'Resolved' && !(isi.tindakan && isi.bukti)) { id('alFormPesan').textContent = 'Isi tindakan dan bukti penyelesaian.'; return; }
      if (isi.status === 'Snoozed' && !isi.tundaSampai) { id('alFormPesan').textContent = 'Isi tanggal tunda.'; return; }
      var jadi = D.contoh ? Promise.resolve({ catatan: Object.assign({}, c, { status: isi.status, pic: isi.pic || c.pic, tenggat: isi.tenggat || c.tenggat, audit: c.audit.concat([{ pada: new Date().toISOString(), oleh: 'Anda (contoh)', dari: c.status, ke: isi.status, catatan: isi.catatan || '', tindakan: isi.tindakan, bukti: isi.bukti }]) }) }) : api({ aksi: 'status', id: a.id, isi: isi });
      jadi.then(function (j) { D.catatan[a.id] = j.catatan; gambarTabel(); gambarTren(); detail(a.id); }).catch(function (x) { id('alFormPesan').textContent = x.message; });
    };
    if (!d.open) d.showModal();
  }

  function gambarAtur(cab) {
    var k = D.konfig, W = id('alAturIsi'), umum = k.berlaku.umum, nt = D.notifikasi;
    var cabangs = unik(D.evaluasi.hasil.map(function (h) { return h.cabang; }));
    function brl(kode) { return Object.assign({}, k.berlaku.indikator[kode], cab ? (k.berlaku.cabang[cab] || {})[kode] : {}); }
    function isian(jalur, n, v) { return '<label>' + e(n) + (typeof v === 'boolean' ? '<select data-j="' + jalur + '"><option value="1"' + (v ? ' selected' : '') + '>Ya</option><option value="0"' + (v ? '' : ' selected') + '>Tidak</option></select>' : '<input data-j="' + jalur + '" type="number" step="any" min="0" value="' + v + '" style="width:130px">') + '</label>'; }
    W.innerHTML = '<div class="card" style="background:#F9F7F2"><strong>Pengiriman WhatsApp dan email: tidak aktif.</strong> Belum ada kode pengiriman. Kalau aturan ini dipakai hari ini, yang akan diberi tahu: ' + nt.langsung.length + ' cabang Critical langsung, ' + nt.harian.length + ' prioritas harian (maksimal 3), dan ' + nt.mingguan.length + ' cabang Watch mingguan.</div>' +
      '<div class="af" style="margin-bottom:10px"><label>Berlaku untuk<select id="alAturCab">' + opsi(cabangs, cab, 'Semua cabang') + '</select></label></div>' +
      (cab ? '' : '<h4 style="font-size:12px;margin:8px 0">Aturan umum</h4><div class="af">' + Object.keys(NAMA_UMUM).map(function (x) { return isian('umum.' + x, NAMA_UMUM[x], umum[x]); }).join('') + '</div>') +
      D.evaluasi.indikator.filter(function (i) { return k.berlaku.indikator[i.kode]; }).map(function (i) { var b = brl(i.kode); return '<h4 style="font-size:12px;margin:14px 0 6px">' + e(i.kode) + ' ' + e(i.nama) + '</h4><div class="af">' + Object.keys(b).map(function (x) { return isian(i.kode + '.' + x, NAMA_ATUR[x] || x, b[x]); }).join('') + '</div>'; }).join('') +
      '<div style="margin-top:14px"><button class="ab p" id="alSimpan"' + (D.contoh ? ' disabled style="opacity:.5"' : '') + '>Simpan pengaturan</button> <span id="alAturPesan" role="alert">' + (D.contoh ? 'Tidak bisa disimpan di contoh.' : '') + '</span></div>' +
      (k.audit.length ? '<p class="neu" style="font-size:12px;margin-top:8px">Terakhir diubah ' + e(k.audit[k.audit.length - 1].oleh) + ', ' + e(waktu(k.audit[k.audit.length - 1].pada)) + '.</p>' : '');
    id('alAturCab').onchange = function () { gambarAtur(this.value); };
    id('alSimpan').onclick = function () {
      var u = JSON.parse(JSON.stringify(k.ubah || {}));
      Array.prototype.forEach.call(W.querySelectorAll('[data-j]'), function (x) {
        var p = x.dataset.j.split('.'), v = x.tagName === 'SELECT' ? x.value === '1' : Number(x.value), asal = p[0] === 'umum' ? umum[p[1]] : brl(p[0])[p[1]];
        if (v === asal) return;
        var o = p[0] === 'umum' ? (u.umum = u.umum || {}) : cab ? (u.cabang = u.cabang || {}, u.cabang[cab] = u.cabang[cab] || {}) : (u.indikator = u.indikator || {});
        if (p[0] !== 'umum') o = o[p[0]] = o[p[0]] || {};
        o[p[1]] = v;
      });
      api({ aksi: 'konfig', ubah: u }).then(muat).then(function () { pesan('Pengaturan tersimpan dan alert sudah dihitung ulang.', true); }).catch(function (x) { id('alAturPesan').textContent = x.message; });
    };
  }

  pasang();
})();
