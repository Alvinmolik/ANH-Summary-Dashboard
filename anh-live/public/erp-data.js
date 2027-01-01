// Mengambil angka gabungan per bulan kirim dari /api/pesanan, lalu menyusunnya per tahun pesan.
(function(g){
  var DEPAN=3,PARALEL=2,BULAN={}; // 'YYYY-MM' → data gabungan
  function p2(n){return(n<10?'0':'')+n;}
  function add(o,src){for(var k in src)o[k]=(o[k]||0)+src[k];return o;}
  function jml(o){var n=0;for(var k in o)n+=o[k];return n;}
  function isoOf(ds){var t=new Date(ds+'T00:00:00Z');t.setUTCDate(t.getUTCDate()+4-(t.getUTCDay()||7));var w=Math.ceil(((t-Date.UTC(t.getUTCFullYear(),0,1))/86400000+1)/7);return{y:t.getUTCFullYear(),k:'W'+p2(w)};}

  // Pesanan tahun y dikirim mulai Januari y sampai beberapa bulan sesudahnya
  function bulanKirim(y,now){
    var akhir=Math.min(12+DEPAN,(now.y-y)*12+now.m+DEPAN);
    // Di Januari, pembanding bulan lalu butuh pesanan Desember tahun sebelumnya
    var r=y===now.y&&now.m===1?[(y-1)+'-12']:[];
    for(var i=1;i<=akhir;i++)r.push((y+Math.floor((i-1)/12))+'-'+p2((i-1)%12+1));
    return r;
  }

  async function ambil(b){
    for(var i=0;;i++){
      try{
        var res=await fetch('/api/pesanan?kirim='+b),j=await res.json();
        if(!res.ok||!j.ok)throw new Error(j.error||'HTTP '+res.status);
        return j.data;
      }catch(e){if(i===1)throw e;}
    }
  }

  // segar=true membaca ulang bulan yang masih bisa berubah
  async function muatTahun(y,now,segar){
    var ini=now.y+'-'+p2(now.m);
    var q=bulanKirim(y,now).filter(function(b){return!BULAN[b]||(segar&&b>=ini);});
    await Promise.all(Array.from({length:PARALEL},async function(){while(q.length){var b=q.shift();BULAN[b]=await ambil(b);}}));
  }

  function susun(y,now,bulan){
    bulan=bulan||BULAN;
    var thn=String(y),per={},lalu=0,ekorLalu=0,blnLalu=now.m===1?(now.y-1)+'-12-':now.y+'-'+p2(now.m-1)+'-',ekor={},paket={},sumB={},sumC={},kec={},wk={by_cabang:{},totals:{}},pip=[];
    var kar={total_rows:0,total_with_birth:0,parse_errors:0,age_buckets:{},age_daily:{},hari_pesan:{},hari_kirim:{}};
    Object.keys(bulan).sort().forEach(function(b){
      var a=bulan[b],k,c;
      for(k in a.hari){
        var n=jml(a.hari[k]),w=isoOf(k);
        if(k.slice(0,4)===thn)per[k]=(per[k]||0)+n;
        if(k.indexOf(blnLalu)===0&&+k.slice(8)<=now.d)lalu+=n;
        if(w.y===y){add(wk.totals,{[w.k]:n});for(c in a.hari[k])add(wk.by_cabang[c]=wk.by_cabang[c]||{},{[w.k]:a.hari[k][c]});}
      }
      for(k in a.kambing){
        if(k.slice(0,4)===thn)add(ekor[k]=ekor[k]||{},a.kambing[k]);
        if(k.indexOf(blnLalu)===0&&+k.slice(8)<=now.d)ekorLalu+=jml(a.kambing[k]);
      }
      for(k in a.paket)if(k.slice(0,4)===thn)add(paket[+k.slice(5)]=paket[+k.slice(5)]||{},a.paket[k]);
      for(k in a.sumber)if(k.slice(0,4)===thn)for(c in a.sumber[k]){add(sumB[+k.slice(5)]=sumB[+k.slice(5)]||{},a.sumber[k][c]);add(sumC[c]=sumC[c]||{},a.sumber[k][c]);}
      for(c in a.kecamatan[thn]||{})add(kec[c]=kec[c]||{},a.kecamatan[thn][c]);
      if(b.slice(0,4)===thn&&a.pipeline)pip.push({bulan_kirim:+b.slice(5),total_lintas_bulan:a.pipeline});
      var kr=a.karakter[thn];
      if(kr)for(k in kar){if(typeof kar[k]==='number')kar[k]+=kr[k];else add(kar[k],kr[k]);}
    });
    wk.weeks=Object.keys(wk.totals).sort();
    var ini=thn+'-'+p2(now.m)+'-',berjalan=y===now.y;
    var tgl=Object.keys(per).sort();
    var bulanan={};
    Object.keys(ekor).forEach(function(d){add(bulanan[+d.slice(5,7)]=bulanan[+d.slice(5,7)]||{},ekor[d]);});
    function urut(o){return Object.keys(o).sort(function(a,b){return o[b]-o[a];});}
    function bln(pre){return tgl.reduce(function(s,d){return d.indexOf(pre)===0?s+per[d]:s;},0);}
    return{
      daily:{daily:tgl.map(function(d){return{date:d,count:per[d]};})},
      summary:berjalan?{this_month:bln(ini),day_of_month:now.d,
        last_month_same_day:lalu,ekor_last_month_same_day:ekorLalu}:null,
      weekly:wk,
      pipeline:{table:pip},
      paket:{monthly_all:paket},
      kambing:{monthly_all:bulanan,this_month:berjalan?bulanan[now.m]||{}:{}},
      sumber_bulanan:sumB,
      sumber_cabang:Object.keys(sumC).map(function(c){var s=sumC[c],t=jml(s),k=urut(s)[0];return{cabang:c,total:t,sumber:s,top_sumber:k,top_pct:Math.round(s[k]/t*100)};}).sort(function(a,b){return b.total-a.total;}),
      kecamatan:Object.keys(kec).map(function(c){return{cabang:c,kecamatan:urut(kec[c]).map(function(k){return{nama:k,count:kec[c][k]};})};}),
      karakteristik:kar
    };
  }
  g.ERP={muatTahun:muatTahun,susun:susun,bulanKirim:bulanKirim};
})(typeof window!=='undefined'?window:globalThis);
