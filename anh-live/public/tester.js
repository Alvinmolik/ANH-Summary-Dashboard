// Tab Tester: jumlah peminta tester per bulan dan berapa yang akhirnya pesan.
// Berdiri sendiri: menambah tombol tab dan isinya, lalu memakai SS() dan gaya dari index.html.
// Sumber angka: tester-data.json (bulan lama, tetap) lalu ditimpa /api/tester (Des 2026 ke depan).
// Keduanya hanya jumlah per bulan, tanpa data pelanggan.
(function () {
  var BULAN = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
  var BIRU = '#378ADD', ORANYE = '#BA7517';
  var semua = null, charts = [], dipilih = false, perluMuat = true, SIMPAN = 'tester-terbaru';

  function id(x) { return document.getElementById(x); }
  function angka(n) { return n.toLocaleString('id'); }
  function persen(a, b) { return b > 0 ? (a / b * 100).toFixed(1).replace('.', ',') + '%' : '—'; }
  function namaBulan(k) { return BULAN[Number(k.slice(5)) - 1]; }
  function tanggal(t) { return Number(t.slice(8)) + ' ' + namaBulan(t.slice(0, 7)) + ' ' + t.slice(0, 4); }
  function jumlah(rows, k) { return rows.reduce(function (a, r) { return a + r[k]; }, 0); }
  function kartu(l, v, s) { return '<div class="mc"><div class="ml">' + l + '</div><div class="mv">' + v + '</div><div class="ms neu">' + s + '</div></div>'; }

  function pasang() {
    var btn = document.createElement('button');
    btn.className = 'nb';
    btn.textContent = '🍱 Tester';
    btn.onclick = function () { SS('tester', btn); tampil(); };
    var nav = document.querySelector('.nav-g');
    nav.insertBefore(btn, nav.children[2] || null); // urutan ketiga

    var sec = document.createElement('div');
    sec.className = 'sec';
    sec.id = 's-tester';
    sec.innerHTML =
      '<div class="card" style="padding:10px 14px;background:#F9F7F2"><label style="font-size:12px;font-weight:600;color:#6B5E45">Tahun data tester: ' +
      '<select class="fsel" id="selTester"></select></label> <span class="cs" id="testerInfo"></span></div>' +
      '<div class="mr" id="testerMet"><div class="skel"></div></div>' +
      '<div class="g2">' +
      '<div class="card"><div class="ct">Peminta Tester dan yang Akhirnya Pesan</div>' +
      '<div class="lgd"><span><span class="lsq" style="background:' + BIRU + '"></span>Orang minta tester</span><span><span class="lsq" style="background:' + ORANYE + '"></span>Akhirnya pesan</span></div>' +
      '<div style="position:relative;height:220px"><canvas id="cTesterJml" style="max-height:220px"></canvas></div></div>' +
      '<div class="card"><div class="ct">Persentase yang Akhirnya Pesan</div><div class="cs">Dari semua orang yang minta tester di bulan itu</div>' +
      '<div style="position:relative;height:220px"><canvas id="cTesterPct" style="max-height:220px"></canvas></div></div></div>' +
      '<div class="card"><div class="ct">Tabel per Bulan</div><div style="overflow-x:auto"><table class="tbl"><thead><tr><th>Bulan</th><th class="nr" style="text-align:right">Permintaan tester</th><th class="nr" style="text-align:right">Orang</th><th class="nr" style="text-align:right">Akhirnya pesan</th><th class="nr" style="text-align:right">Persentase</th></tr></thead><tbody id="tTester"></tbody></table></div></div>' +
      '<div class="how-to"><h4>📖 Cara Membaca Tab Tester</h4><ul>' +
      '<li><strong>Akhirnya pesan</strong> = nomor HP yang sama punya pesanan biasa pada atau setelah tanggal minta tester.</li>' +
      '<li>Tiap orang dihitung sekali, di bulan tester pertamanya. Tester yang menempel di pesanan kambing tidak dihitung.</li>' +
      '<li>Persentase bulan terbaru masih bisa naik, karena sebagian orang baru pesan beberapa minggu kemudian.</li></ul></div>';
    document.querySelector('.app').appendChild(sec);
    id('selTester').onchange = function () { dipilih = true; gambar(); };
  }

  function tampil() {
    if (semua) { gambar(); if (perluMuat) ambilTerbaru(); return; }
    fetch('tester-data.json').then(function (r) {
      if (!r.ok) throw new Error(r.status);
      return r.json();
    }).then(function (d) {
      pakai(gabung(d, tersimpan()));
      ambilTerbaru();
    }).catch(function () {
      id('testerMet').innerHTML = '<div class="ms dn">Data tester belum bisa dimuat. Coba muat ulang halaman.</div>';
    });
  }

  function pakai(d) {
    semua = d;
    var th = {}, sel = id('selTester'), lama = sel.value;
    d.bulan.forEach(function (r) { th[r.bulan.slice(0, 4)] = 1; });
    sel.innerHTML = Object.keys(th).sort().reverse().map(function (t) { return '<option>' + t + '</option>'; }).join('');
    if (dipilih) sel.value = lama;
    id('testerInfo').textContent = 'Data pesanan ERP sampai ' + tanggal(d.per_tanggal);
    gambar();
  }

  // Bulan di `baru` menimpa `lama`, kecuali kalau `baru` lebih tua.
  function gabung(lama, baru) {
    if (!baru || baru.per_tanggal < lama.per_tanggal) return lama;
    var m = {};
    lama.bulan.concat(baru.bulan).forEach(function (r) { m[r.bulan] = r; });
    return { per_tanggal: baru.per_tanggal, bulan: Object.keys(m).sort().map(function (k) { return m[k]; }) };
  }

  // Hasil terakhir disimpan di perangkat, supaya kunjungan berikutnya tidak mulai dari angka lama.
  function tersimpan() {
    try { var d = JSON.parse(localStorage.getItem(SIMPAN)); return d && Array.isArray(d.bulan) ? d : null; } catch (e) { return null; }
  }

  // Bisa lebih dari satu menit kalau cache kosong, jadi angka yang tersimpan tampil lebih dulu.
  // Kalau gagal, dicoba lagi saat tab dibuka berikutnya.
  function ambilTerbaru() {
    var info = id('testerInfo'), dasar = 'Data pesanan ERP sampai ' + tanggal(semua.per_tanggal);
    perluMuat = false;
    info.textContent = dasar + ' · memuat data terbaru, bisa 1-2 menit...';
    fetch('/api/tester').then(function (r) { return r.json(); }).then(function (d) {
      if (!d.ok) throw new Error(d.error);
      try { localStorage.setItem(SIMPAN, JSON.stringify(d)); } catch (e) { /* penyimpanan dimatikan */ }
      pakai(gabung(semua, d));
    }).catch(function () { perluMuat = true; info.textContent = dasar + ' · data terbaru belum bisa dimuat'; });
  }

  function gambar() {
    var rows = semua.bulan.filter(function (r) { return r.bulan.slice(0, 4) === id('selTester').value; });
    var org = jumlah(rows, 'orang'), psn = jumlah(rows, 'pesan'), akhir = rows[rows.length - 1];
    id('testerMet').innerHTML =
      kartu('Permintaan tester', angka(jumlah(rows, 'permintaan')), 'sepanjang ' + id('selTester').value) +
      kartu('Orang minta tester', angka(org), 'satu orang dihitung sekali') +
      kartu('Akhirnya pesan', angka(psn), 'dari ' + angka(org) + ' orang') +
      kartu('Persentase', persen(psn, org), 'minta tester lalu pesan') +
      kartu(namaBulan(akhir.bulan), persen(akhir.pesan, akhir.orang), angka(akhir.pesan) + ' dari ' + angka(akhir.orang) + ' orang' + (semua.bulan.indexOf(akhir) >= semua.bulan.length - 2 ? ', masih bisa naik' : ''));
    id('tTester').innerHTML = rows.map(function (r) {
      return '<tr><td>' + namaBulan(r.bulan) + '</td><td class="nr">' + angka(r.permintaan) + '</td><td class="nr">' + angka(r.orang) + '</td><td class="nr">' + angka(r.pesan) + '</td><td class="nr">' + persen(r.pesan, r.orang) + '</td></tr>';
    }).join('');

    charts.forEach(function (c) { c.destroy(); });
    charts = [];
    if (typeof Chart === 'undefined') return;
    var label = rows.map(function (r) { return namaBulan(r.bulan).slice(0, 3); });
    var sumbu = { grid: { color: '#F0EDE5' }, border: { display: false }, beginAtZero: true };
    function opsi(y, tip) {
      return { responsive: true, maintainAspectRatio: false, interaction: { mode: 'index', intersect: false },
        plugins: { legend: { display: false }, tooltip: { callbacks: { label: tip } } },
        scales: { x: { grid: { display: false } }, y: y } };
    }
    function batang(l, k, w) { return { label: l, data: rows.map(function (r) { return r[k]; }), backgroundColor: w, borderRadius: 4, borderWidth: { left: 1, right: 1 }, borderColor: '#fff', maxBarThickness: 22 }; }
    charts.push(new Chart(id('cTesterJml'), { type: 'bar',
      data: { labels: label, datasets: [batang('Orang minta tester', 'orang', BIRU), batang('Akhirnya pesan', 'pesan', ORANYE)] },
      options: opsi(sumbu, function (c) { return c.dataset.label + ': ' + angka(c.raw); }) }));
    charts.push(new Chart(id('cTesterPct'), { type: 'line',
      data: { labels: label, datasets: [{ data: rows.map(function (r) { return r.orang ? r.pesan / r.orang * 100 : null; }), borderColor: ORANYE, backgroundColor: ORANYE, borderWidth: 2, pointRadius: 4 }] },
      options: opsi(Object.assign({ max: 100, ticks: { callback: function (v) { return v + '%'; } } }, sumbu), function (c) { var r = rows[c.dataIndex]; return persen(r.pesan, r.orang) + ' (' + angka(r.pesan) + ' dari ' + angka(r.orang) + ' orang)'; }) }));
  }

  pasang();
})();
