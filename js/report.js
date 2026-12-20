// Puanlama, betik sonuçlarını satırlara çevirme, rapor çizimi
(function(){
  const { el, esc, tag, fmtDate } = UI;
  const VAL = { saglam:1, supheli:.5, bozuk:0 };

  function compute(rows){
    let w=0, s=0; const sum = { saglam:[], supheli:[], bozuk:[], test_edilemedi:[], bilgi:[] };
    let kritik = false;
    rows.forEach(r=>{
      (sum[r.durum]||sum.test_edilemedi).push(r.ad);
      if(r.durum in VAL && (r.agirlik ?? 1) > 0){ w += r.agirlik ?? 1; s += (r.agirlik ?? 1) * VAL[r.durum]; }
      if(r.kritik && r.durum==="bozuk") kritik = true;
    });
    let score = w ? Math.round(s/w*100) : null;
    if(score!=null && kritik) score = Math.min(score, 30);
    // her bozuk parça puanı ayrıca aşağı çeker (tek büyük arıza gözden kaçmasın)
    if(score!=null && sum.bozuk.length) score = Math.min(score, 69 - (sum.bozuk.length-1)*7);
    return { score, kritik, sum, tested: w };
  }

  function verdict(c){
    if(c.score==null) return { t:"Yeterli test yok", c:"var(--na)", d:"Puan için en az birkaç testi tamamla." };
    if(c.kritik) return { t:"ALMA: kritik sorun", c:"var(--bad)", d:"Hesap/IMEI/kilit gibi cihazı kullanılamaz yapabilecek bir sorun var." };
    if(c.score>=88) return c.sum.supheli.length
      ? { t:"Temiz, küçük notlar var", c:"var(--ok)", d:"Ciddi arıza yok; şüpheli maddeleri yerinde bir kez daha kontrol et." }
      : { t:"Temiz görünüyor", c:"var(--ok)", d:"Test edilen parçalarda sorun bulunmadı." };
    if(c.score>=72) return { t:"Küçük kusurlar var", c:"var(--ok)", d:"Şüpheli maddeleri gözden geçir, pazarlıkta kullan." };
    if(c.score>=50) return { t:"Dikkat: arızalı parça", c:"var(--warn)", d:"Tamir masrafını fiyattan düşmeden alma." };
    return { t:"Önerilmez", c:"var(--bad)", d: c.sum.bozuk.length>1 ? "Birden fazla ciddi arıza var." : "Ciddi arıza var; test edilen parçaların çoğu sorunlu." };
  }

  // ---- PC betiği sonucunu rapor satırlarına çevir ----
  function scanRows(sc){
    if(!sc) return [];
    const d = sc.data || sc; const rows = [];
    const G = "Donanım taraması";
    const add = (o)=>rows.push(Object.assign({ grup:G, kaynak:"betik", agirlik:1 }, o));
    const m = d.makine || {};
    const ozet = [m.uretici, m.model].filter(Boolean).join(" ");
    add({ id:"b_ozet", ad:"Donanım özeti", durum:"bilgi", agirlik:0,
      not: [ozet, d.cpu, d.ram && (d.ram.toplam_gb+" GB RAM"+(d.ram.moduller? " ("+d.ram.moduller.length+" modül)":"")), (d.gpu||[]).map(g=>g.ad).join(" + "), m.seri && ("Seri: "+m.seri)].filter(Boolean).join(" · ") });
    (d.diskler||[]).forEach((k,i)=>{
      let durum = "saglam"; const notes = [];
      const h = String(k.saglik||"").toLowerCase();
      if(/unhealthy|failing|fail/.test(h)) { durum = "bozuk"; notes.push("Disk sağlığı: "+k.saglik); }
      else if(/warning/.test(h)) { durum = "supheli"; notes.push("Disk uyarı veriyor"); }
      if(k.smart){ if(/verified/i.test(k.smart)) {} else if(/not supported/i.test(k.smart)) durum = durum==="saglam" ? "bilgi" : durum; else { durum = "bozuk"; notes.push("SMART: "+k.smart); } }
      if(k.asinma!=null){ notes.push(`Aşınma %${k.asinma}`); if(k.asinma>=90) durum = "bozuk"; else if(k.asinma>=70 && durum==="saglam") durum = "supheli"; }
      if(k.okuma_hata>0){ notes.push(`${k.okuma_hata} okuma hatası`); if(durum==="saglam") durum = "supheli"; }
      if(k.sicaklik) notes.push(`${k.sicaklik}°C`);
      if(k.calisma_saat!=null) notes.push(`${k.calisma_saat} saat çalışmış`);
      add({ id:"b_disk"+i, ad:`Disk: ${k.ad||"disk"} ${k.boyut_gb? "("+k.boyut_gb+" GB "+(k.tur||"")+")" : ""}`.trim(), durum, agirlik:3, not:notes.join(" · ") });
    });
    if(d.smart_ariza_tahmini>0) add({ id:"b_smart", ad:"SMART arıza tahmini", durum:"bozuk", agirlik:4, not:`${d.smart_ariza_tahmini} disk yakında arıza verebilir: yedekle, diski değiştir` });
    if(d.pil){
      const p = d.pil; let durum = "bilgi"; const notes = [];
      if(p.saglik_yuzde!=null){ durum = p.saglik_yuzde>=80 ? "saglam" : (p.saglik_yuzde>=60 ? "supheli" : "bozuk"); notes.push(`Kapasite %${p.saglik_yuzde}`); }
      if(p.durum){ notes.push("Durum: "+p.durum); if(/service|replace|poor|değiştir/i.test(p.durum)) durum = "bozuk"; else if(durum==="bilgi" && /normal/i.test(p.durum)) durum = "saglam"; }
      if(p.dongu!=null) notes.push(`${p.dongu} döngü`);
      if(p.tasarim_mwh) notes.push(`${p.tam_mwh}/${p.tasarim_mwh} mWh`);
      add({ id:"b_pil", ad:"Pil yıpranması", durum, agirlik:3, not:notes.join(" · ") });
    }
    if(Array.isArray(d.hatali_aygitlar)){
      const n = d.hatali_aygitlar.length;
      add({ id:"b_aygit", ad:"Aygıt yöneticisi (sürücü/donanım hataları)", durum: n ? "supheli" : "saglam", agirlik:2, not: n ? d.hatali_aygitlar.slice(0,6).map(a=>a.ad+(a.kod?` (kod ${a.kod})`:"")).join(", ") : "" });
    }
    if(d.whea_30g!=null){
      const n = d.whea_30g, k = d.whea_duzeltilen_30g||0;
      const notes = [];
      if(n) notes.push(`${n} donanım HATASI (işlemci/RAM/anakart kaynaklı olabilir)`);
      if(k) notes.push(`${k} düzeltilmiş uyarı (çoğunlukla PCIe güç tasarrufu; genelde zararsız)`);
      add({ id:"b_whea", ad:"Donanım hata kaydı (WHEA, 30 gün)", durum: n>3 ? "bozuk" : (n ? "supheli" : (k>300 ? "supheli" : "saglam")), agirlik:2, not: notes.join(" · ") });
    }
    if(d.beklenmedik_kapanma_30g!=null) add({ id:"b_kapanma", ad:"Beklenmedik kapanma (30 gün)", durum: d.beklenmedik_kapanma_30g>5 ? "supheli" : "bilgi", agirlik:1, not: `${d.beklenmedik_kapanma_30g} kez` });
    if(d.windows) add({ id:"b_lisans", ad:"Windows lisansı", durum: d.windows.aktif ? "saglam" : "supheli", agirlik:1, not: (d.windows.surum||"") + (d.windows.aktif ? " · etkin" : " · ETKİN DEĞİL") });
    if(d.aktivasyon_kilidi!=null){
      const on = /enabled|açık|etkin/i.test(d.aktivasyon_kilidi);
      add({ id:"b_aktivasyon", ad:"Aktivasyon kilidi (Apple hesabı)", durum: on ? "bozuk" : "saglam", kritik:on, agirlik:5, not: on ? "AÇIK: satıcı Apple hesabından çıkmadan ALMA" : "Kapalı" });
    }
    if(d.mdm!=null){
      const on = /yes|evet/i.test(String(d.mdm));
      add({ id:"b_mdm", ad:"Kurumsal yönetim (MDM)", durum: on ? "bozuk" : "saglam", kritik:on, agirlik:4, not: on ? "Cihaz bir şirkete kayıtlı: sıfırlansa da kilitlenebilir" : "" });
    }
    if(d.yonetici===false) add({ id:"b_yetki", ad:"Betik yetkisi", durum:"bilgi", agirlik:0, not:"Yönetici olarak çalıştırılmadığı için disk aşınması/sıcaklığı okunamadı." });
    return rows;
  }

  function platStr(p, v){ if(!v) return p||""; if(p && String(v).startsWith(p)) return v; return [p, v].filter(Boolean).join(" "); }

  function allRows(rep){
    const rows = (rep.results||[]).slice();
    if(rep.scan && !rows.some(r=>r.kaynak==="betik")) rows.push(...scanRows(rep.scan));
    return rows;
  }

  const LBL = { sorun:"sorun", sorunlar:"sorunlar", hz:"yenileme Hz", bip_calinan:"çalınan bip", bip_duyulan:"duyulan bip", stereo:"stereo", ses:"ses",
    sessiz_db:"sessizlik dB", konusma_tepe_db:"konuşma dB", fark_db:"fark dB", mikrofon_sayisi:"mikrofon", kayit:"kayıt",
    cozunurluk:"çözünürlük", parlaklik:"parlaklık", keskinlik:"keskinlik", basilan:"basılan", zorunlu:"tuş", ek:"ek tuş", calismayan:"çalışmayan",
    calisan:"çalışan", toplam:"toplam", imlec:"imleç", algilandi:"algılandı", oynatinca_kesilme:"oynatınca kesilme", elle:"elle",
    seviye:"seviye %", sarjda:"şarjda", saglik:"sağlık %", dongu:"döngü", uyari:"uyarı", test_suresi_dk:"süre dk", dusus:"düşüş %", dakikada:"dakikada %",
    cevrimici:"çevrimiçi", tur:"tür", etkin_tur:"bağlantı", indirme_mbps:"indirme Mbps", wifi:"Wi-Fi",
    tek_cekirdek:"tek çekirdek", cok_cekirdek:"çok çekirdek", cekirdek:"çekirdek", isinma_dusus_yuzde:"ısınma düşüşü %", gpu_fps:"GPU kare/sn", isinma_hissi:"ısınma",
    kare:"kare", boyanan:"boyanan", sure_sn:"süre sn", bos_bolgeler:"boş bölge", en_fazla:"en fazla", desteklenen:"desteklenen",
    ornek:"örnek", degisim:"değişim", en_hiz:"en hız", aralik:"aralık", dogruluk_m:"doğruluk m", otomatik:"otomatik", yontem:"yöntem" };
  function olcumText(o){
    if(!o) return "";
    const skip = new Set(["olcek"]);
    return Object.entries(o).filter(([k,v])=>v!=null && v!=="" && !skip.has(k)).map(([k,v])=>{
      if(Array.isArray(v)) v = v.join(", "); else if(typeof v==="object") v = JSON.stringify(v);
      else if(v===true) v = "evet"; else if(v===false) v = "hayır";
      return `${LBL[k] || k.replace(/_/g," ")}: ${v}`;
    }).join(" · ");
  }

  // container'a raporu çiz. opts: { onRedo(testId), admin }
  function render(container, rep, opts={}){
    const rows = allRows(rep);
    const c = compute(rows);
    const v = verdict(c);
    container.innerHTML = "";
    const dev = rep.device || {};
    const head = el("div",{class:"rep-head"},
      el("div",null,
        el("div",{class:"eyebrow"}, `Ekspertiz raporu · No ${rep.code||"—"}`),
        el("h2",{style:{marginTop:"6px"}}, rep.model || dev.model_tahmin || (rep.kind==="pc"?"Bilgisayar":"Telefon")),
        el("p",{class:"small mono"}, [platStr(rep.platform, dev.os_surum), dev.tarayici].filter(Boolean).join(" · ")),
        el("div",{class:"verdict", style:{color:v.c, marginTop:"8px"}}, v.t),
        el("p",{class:"small"}, v.d)
      ),
      el("div",{class:"stamp", style:{"--c":v.c}}, el("div",null, el("b",null, c.score==null ? "—" : c.score), el("span",null,"/ 100 PUAN")))
    );
    head.querySelector(".stamp").style.setProperty("--c", v.c);
    container.append(head);
    container.append(el("div",{class:"kpis"},
      el("div",null, el("b",{style:{color:"var(--ok)"}}, c.sum.saglam.length), el("small",null,"Sağlam")),
      el("div",null, el("b",{style:{color:"var(--warn)"}}, c.sum.supheli.length), el("small",null,"Şüpheli")),
      el("div",null, el("b",{style:{color:"var(--bad)"}}, c.sum.bozuk.length), el("small",null,"Bozuk")),
      el("div",null, el("b",{style:{color:"var(--na)"}}, c.sum.test_edilemedi.length), el("small",null,"Denenmedi"))
    ));
    if(c.sum.bozuk.length) container.append(el("div",{class:"alert"}, "Bozuk: " + c.sum.bozuk.join(", ")));
    if(c.sum.supheli.length) container.append(el("div",{class:"alert warn"}, "Şüpheli: " + c.sum.supheli.join(", ")));
    if(rep.listing_url || rep.note){
      const box = el("div",{class:"card flat"});
      if(rep.listing_url){ let safe = /^https?:\/\//i.test(rep.listing_url) ? rep.listing_url : null; box.append(el("p",null, el("b",null,"İlan: "), safe ? el("a",{href:safe, target:"_blank", rel:"noopener noreferrer"}, rep.listing_url.slice(0,80)) : rep.listing_url)); }
      if(rep.note) box.append(el("p",null, el("b",null,"Not: "), rep.note));
      container.append(box);
    }
    // gruplar
    const groups = new Map();
    rows.forEach(r=>{ const g = r.grup||"Diğer"; if(!groups.has(g)) groups.set(g, []); groups.get(g).push(r); });
    const order = {bozuk:0, supheli:1, saglam:2, bilgi:3, test_edilemedi:4};
    for(const [g, list] of groups){
      const sec = el("div",{class:"rgroup"}, el("h4",null,g));
      list.sort((a,b)=>(order[a.durum]??5)-(order[b.durum]??5)).forEach(r=>{
        const it = el("div",{class:"ritem"}, el("span",{class:"t"}, r.ad), tag(r.durum));
        if(r.not) it.append(el("span",{class:"m note"}, r.not));
        const ot = olcumText(r.olcum); if(ot) it.append(el("span",{class:"m"}, ot));
        if(opts.onRedo && r.test && r.kaynak!=="betik") it.append(el("button",{class:"btn ghost redo noprint", onclick:()=>opts.onRedo(r.test)}, "↻ Tekrar test et"));
        sec.append(it);
      });
      container.append(sec);
    }
    // cihaz bilgisi
    const spec = el("table",{class:"spec"});
    const tr = (k,v)=>{ if(v!=null && v!=="") spec.append(el("tr",null, el("td",null,k), el("td",null,String(v)))); };
    tr("Platform", platStr(rep.platform, dev.os_surum));
    tr("Model kodu", dev.model_kodu);
    tr("Ekran", dev.ekran && `${dev.ekran.fiziksel} px · ${dev.ekran.css} CSS · DPR ${dev.ekran.dpr}${dev.hdr?" · HDR":""}${dev.genis_renk?" · P3":""}`);
    tr("İşlemci çekirdeği", dev.cekirdek);
    tr("RAM (tarayıcı)", dev.ram_gb && (dev.ram_gb>=8 ? "8 GB ve üstü" : dev.ram_gb+" GB"));
    tr("Grafik", dev.gpu && dev.gpu.ad);
    tr("Biyometrik", dev.biyometrik_kullanilabilir==null ? null : (dev.biyometrik_kullanilabilir ? "kayıtlı / kullanılabilir" : "yok ya da kayıtsız"));
    tr("Tarayıcı", dev.tarayici);
    tr("Test süresi", rep.duration_s && Math.round(rep.duration_s/60)+" dk");
    tr("Tarih", rep.created_at ? fmtDate(rep.created_at) : (rep.finished_at ? fmtDate(rep.finished_at) : null));
    container.append(el("div",{class:"rgroup"}, el("h4",null,"Cihaz bilgisi"), spec));
    container.append(el("p",{class:"small", style:{marginTop:"18px"}}, "Bu rapor tarayıcının ölçebildikleri ve kullanıcının yanıtlarına dayanır; yetkili servis teşhisi yerine geçmez."));
    return c;
  }

  window.Report = { compute, verdict, scanRows, allRows, render };
})();
