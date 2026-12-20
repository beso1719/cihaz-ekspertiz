// Akış: giriş → cihaz kartı → testler → gözden geçir → gönder → rapor
(function(){
  const { el, esc, toast } = UI;
  const app = document.getElementById("app");
  const segsEl = document.getElementById("segs");
  const fisEl = document.getElementById("fisno");
  const SKEY = "ek_session";

  let S = null;           // oturum
  let plan = [];          // çalıştırılacak testler

  const save = ()=>{ try{ sessionStorage.setItem(SKEY, JSON.stringify(S)); localStorage.setItem(SKEY, JSON.stringify(S)); }catch(e){} };
  const load = ()=>{ try{ return JSON.parse(sessionStorage.getItem(SKEY) || localStorage.getItem(SKEY) || "null"); }catch(e){ return null; } };
  const drop = ()=>{ sessionStorage.removeItem(SKEY); localStorage.removeItem(SKEY); };
  function deviceId(){ let d = localStorage.getItem("ek_device"); if(!d){ d = UI.uuid(); localStorage.setItem("ek_device", d); } return d; }

  function setFis(code){ fisEl.innerHTML = code ? `FİŞ NO<b>${code}</b>` : `<b>v${EK_CONFIG.VERSION}</b>`; }
  function segs(curIdx){
    segsEl.innerHTML = "";
    if(!plan.length){ segsEl.hidden = true; return; }
    segsEl.hidden = false;
    plan.forEach((t,i)=>{
      const rs = (S.results||[]).filter(r=>r.test===t.id);
      const rank = {bozuk:4, supheli:3, saglam:2, bilgi:1, test_edilemedi:0};
      const d = rs.length ? rs.reduce((w,r)=>(rank[r.durum]>rank[w]?r.durum:w), rs[0].durum) : "";
      segsEl.append(el("div",{class:"seg "+(i===curIdx?"cur":d), title:t.ad}));
    });
  }
  const scrollTop = ()=>window.scrollTo({top:0, behavior:"instant" in window ? "instant" : "auto"});

  // ---------------- 1. giriş ----------------
  function welcome(){
    plan = []; segs(); setFis(null); scrollTop();
    const prev = load();
    let kind = Device.defaultKind;
    const kindBtn = (k, title, sub)=>{
      const b = el("button",{class:"kind"+(k===kind?" sel":""), onclick:()=>{ kind = k; app.querySelectorAll(".kind").forEach(x=>x.classList.toggle("sel", x===b)); }});
      b.innerHTML = UI.ICON[k]; b.append(el("b",null,title), el("small",null,sub)); return b;
    };
    const agree = el("input",{type:"checkbox", id:"agree"});
    const go = el("button",{class:"btn primary block", disabled:true, onclick:()=>startSession(kind)}, "Teste başla →");
    agree.onchange = ()=>{ go.disabled = !agree.checked; };
    app.innerHTML = "";
    app.append(...[
      el("section",{class:"hero"},
        el("div",{class:"eyebrow reveal"},"İkinci el alırken · 10 dakikada"),
        el("h1",{class:"reveal", html:'Almadan önce <span class="hl">test et.</span>'}),
        el("p",{class:"lead reveal"},"Telefonu ya da bilgisayarı satıcının yanında bu sayfada aç. Ekran, dokunmatik, hoparlör, mikrofon, kameralar, sensörler, pil, şarj, klavye, disk… tek tek denenir, sonunda parça parça ayrıntılı bir rapor çıkar.")
      ),
      el("div",{class:"kinds reveal"},
        kindBtn("phone","Telefon / tablet","iPhone, Android, iPad"),
        kindBtn("pc","Bilgisayar","Windows dizüstü/masaüstü, MacBook")
      ),
      el("div",{class:"features reveal"},
        ...[["EKRAN","Ölü piksel, yanık, dokunmatik"],["SES","Hoparlör, mikrofon"],["KAMERA","Tüm lensler, fener"],["SENSÖR","Jiroskop, pusula, GPS"],["GÜÇ","Pil sağlığı, şarj girişi"],["PC","Klavye, disk SMART, pil yıpranması"]].map(([a,b])=>el("div",null, el("b",null,a), b))
      ),
      prev && prev.code && !prev.sent && (Date.now()-prev.started_at < 3*3600e3) ? el("div",{class:"card reveal"},
        el("h3",null,"Yarım kalan test var"),
        el("p",{class:"small"}, `${prev.model||""} · fiş ${prev.code} · ${prev.results.length} sonuç`),
        el("div",{class:"row"}, el("button",{class:"btn primary", onclick:()=>{ S = prev; buildPlan(); runFrom(S.idx||0); }},"Kaldığın yerden devam"), el("button",{class:"btn ghost", onclick:()=>{ drop(); welcome(); }},"Sil"))
      ) : null,
      el("div",{class:"card flat reveal"},
        el("label",{class:"check", for:"agree"}, agree, el("span",{html:"Test sonuçları (cihaz modeli, test yanıtları, ölçümler) rapor oluşturmak için <b>anonim olarak uygulamanın geliştiricisine gönderilir</b>. Ad, numara, konum koordinatı, fotoğraf ya da ses kaydı gönderilmez."}))
      ),
      go,
      el("p",{class:"small", style:{marginTop:"14px", textAlign:"center"}}, "İpucu: telefonda ", el("b",null,"Paylaş › Ana Ekrana Ekle"), " ile uygulama gibi kullanabilirsin.")
    ].filter(Boolean));
  }

  // ---------------- 2. cihaz kartı ----------------
  async function startSession(kind){
    app.innerHTML = ""; app.append(el("p",null, el("span",{class:"spinner"}), " Cihaz tanınıyor…"));
    const info = await Device.collect();
    S = { v:1, code: UI.code6(), kind, platform: info.platform, info, results:[], idx:0, started_at: Date.now(), device_id: deviceId(), state:{} };
    setFis(S.code); save();
    deviceCard();
  }

  function deviceCard(){
    scrollTop();
    const info = S.info;
    app.innerHTML = "";
    app.append(el("div",{class:"eyebrow"},"Adım 1 · Cihaz kartı"), el("h2",{style:{margin:"6px 0 10px"}},"Bu cihaz ne?"));
    let modelInput;
    if(Device.isIOS){
      modelInput = el("select",null, el("option",{value:""},"— Modeli seç —"), ...Device.IPHONE_MODELS.map(m=>el("option",{value:m},m)));
      const g = info.model_tahmin;
      app.append(el("p",{class:"small"}, g ? `Ekran boyutuna göre olasılar: ${g}. ` : "", "Kesin model: Ayarlar › Genel › Hakkında › Model Adı."));
    } else {
      modelInput = el("input",{type:"text", placeholder: S.kind==="pc" ? "ör. Lenovo IdeaPad 5 / MacBook Air M1" : "ör. Samsung Galaxy S21", value: info.model_tahmin || ""});
      if(info.model_kodu) app.append(el("p",{class:"small"}, `Algılanan model kodu: ${info.model_kodu}`));
    }
    const url = el("input",{type:"url", placeholder:"https://www.sahibinden.com/ilan/…"});
    const price = el("input",{type:"text", inputmode:"numeric", placeholder:"ör. 18.500"});
    const note = el("textarea",{placeholder:"Satıcının söyledikleri, görünür kusurlar…"});
    const spec = el("table",{class:"spec"});
    const tr = (k,v)=>{ if(v!=null && v!=="") spec.append(el("tr",null, el("td",null,k), el("td",null,String(v)))); };
    tr("Platform", info.os_surum && String(info.os_surum).startsWith(info.platform) ? info.os_surum : [info.platform, info.os_surum].filter(Boolean).join(" "));
    tr("Ekran", `${info.ekran.fiziksel} px · DPR ${info.ekran.dpr}`);
    tr("Çekirdek", info.cekirdek);
    tr("RAM", info.ram_gb && (info.ram_gb>=8 ? "≥ 8 GB" : info.ram_gb+" GB"));
    tr("Grafik", info.gpu && info.gpu.ad);
    tr("Tarayıcı", info.tarayici);
    app.append(
      el("label",{class:"f"},"Model"), modelInput,
      el("label",{class:"f"},"İlan linki ", el("span",null,"(isteğe bağlı)")), url,
      el("label",{class:"f"},"İstenen fiyat ", el("span",null,"(isteğe bağlı, ₺)")), price,
      el("label",{class:"f"},"Not ", el("span",null,"(isteğe bağlı)")), note,
      el("div",{class:"card flat"}, el("h3",{style:{marginBottom:"6px"}},"Tarayıcının gördüğü"), spec)
    );
    if(S.kind==="phone" && !Device.isIOS && !Device.isAndroid && !Device.isIPad) app.append(el("div",{class:"alert warn"},"Bu cihaz telefon gibi görünmüyor. Testi, kontrol ettiğin telefonun kendisinde açmalısın."));
    if(S.kind==="pc" && Device.defaultKind==="phone") app.append(el("div",{class:"alert warn"},"Şu an bir telefondasın. Bilgisayarı test etmek için bu sayfayı o bilgisayarda aç."));
    const go = el("button",{class:"btn primary block", style:{marginTop:"16px"}, onclick:()=>{
      S.model = (modelInput.value||"").trim() || info.model_tahmin || "";
      S.listing_url = url.value.trim().slice(0,500);
      S.price = price.value.trim().slice(0,30);
      S.note = note.value.trim().slice(0,1000);
      buildPlan(); save(); runFrom(0);
    }}, "Testlere geç →");
    app.append(go);
  }

  function buildPlan(){ plan = Tests.list(S.kind, S.info); }

  // ---------------- 3. testler ----------------
  async function runFrom(i){
    S.idx = i; save();
    if(i>=plan.length) return review();
    const t = plan[i];
    segs(i); scrollTop();
    app.innerHTML = "";
    let skipRes; const skipSignal = new Promise(r=>skipRes = r);
    const head = el("div",{class:"testhead"},
      el("div",null, el("div",{class:"n"}, `${i+1}/${plan.length} · ${t.grup}`), el("h2",null,t.ad)),
      el("button",{class:"btn ghost", onclick:()=>skipRes()}, "Atla")
    );
    const stage = el("div",{class:"stage"});
    app.append(head, stage);
    const out = await Runner.runOne(t, stage, { info:S.info, kind:S.kind, code:S.code, state:S.state }, skipSignal);
    S.results = S.results.filter(r=>r.test!==t.id).concat(out);
    save();
    const worst = out.find(r=>r.durum==="bozuk") || out.find(r=>r.durum==="supheli") || out[0];
    toast(`${esc(t.ad)} · <b>${UI.DURUM[worst.durum]?.ad||""}</b>`);
    if(S.redoOnly){ S.redoOnly = false; return review(); }
    runFrom(i+1);
  }

  // ---------------- 4. gözden geçir ----------------
  function review(){
    segs(-1); scrollTop();
    S.idx = plan.length; save();
    app.innerHTML = "";
    app.append(
      el("div",{class:"eyebrow"},"Son adım · Gözden geçir"),
      el("h2",{style:{margin:"6px 0"}},"Testler bitti."),
      el("p",{class:"lead"},"Yanlış yaptığın bir test varsa altından tekrarla. Hazırsan raporu oluştur.")
    );
    const box = el("div");
    app.append(box);
    Report.render(box, preview(), { onRedo: id=>{ const k = plan.findIndex(t=>t.id===id); if(k>=0){ S.redoOnly = true; runFrom(k); } } });
    app.append(el("button",{class:"btn primary block", style:{marginTop:"18px"}, onclick:submit}, "Raporu oluştur ve gönder"));
  }

  function preview(){
    return {
      v:1, code:S.code, kind:S.kind, platform:S.platform, model:S.model, device:S.info,
      listing_url:S.listing_url, price:S.price, note:S.note, results:S.results, scan:S.state.scan||null,
      started_at:new Date(S.started_at).toISOString(), finished_at:new Date().toISOString(),
      duration_s: Math.round((Date.now()-S.started_at)/1000)
    };
  }

  // ---------------- 5. gönder + rapor ----------------
  async function submit(){
    scrollTop();
    const rep = preview();
    const c = Report.compute(Report.allRows(rep));
    rep.score = c.score;
    rep.summary = { bozuk:c.sum.bozuk, supheli:c.sum.supheli, denenmedi:c.sum.test_edilemedi.length, kritik:c.kritik };
    rep.device_id = S.device_id;
    // gereksiz büyük alanları kırp
    rep.device = Object.assign({}, rep.device);
    delete rep.device.pil_baslangic;
    app.innerHTML = ""; app.append(el("p",null, el("span",{class:"spinner"}), " Rapor gönderiliyor…"));
    const res = await DB.submitReport(rep);
    S.sent = true; S.share_id = res.share_id || null; save();
    showFinal(rep, res);
  }

  function showFinal(rep, res){
    segs(-1);
    app.innerHTML = "";
    const share = res.share_id ? EK_CONFIG.SITE + "rapor/?id=" + res.share_id : null;
    const bar = el("div",{class:"card noprint"});
    if(share){
      bar.append(el("h3",null,"Rapor hazır ✓"), el("p",{class:"small"},"Bu linki kaydet ya da satıcıyla paylaş."));
      const inp = el("input",{type:"text", readonly:true, value:share, class:"mono", style:{fontSize:"13px"}});
      bar.append(inp, el("div",{class:"row", style:{marginTop:"10px"}},
        el("button",{class:"btn primary", onclick:async()=>{ if(navigator.share){ try{ await navigator.share({title:"Cihaz ekspertiz raporu", url:share}); }catch(e){} } else { try{ await navigator.clipboard.writeText(share); toast("Link kopyalandı ✓"); }catch(e){ inp.select(); } } }}, "Paylaş"),
        el("button",{class:"btn", onclick:()=>print()}, "PDF / Yazdır"),
        el("button",{class:"btn ghost", onclick:()=>{ drop(); welcome(); }}, "Yeni test")
      ));
    } else {
      bar.append(el("h3",null, res.queued ? "Rapor cihazda bekliyor" : "Rapor gönderilemedi"),
        el("p",{class:"small"}, res.queued ? "İnternet gelince otomatik gönderilecek. Raporu aşağıda görebilir, yazdırabilirsin." : ("Hata: "+(res.error||"bilinmiyor"))),
        el("div",{class:"row"}, el("button",{class:"btn", onclick:()=>print()}, "PDF / Yazdır"), el("button",{class:"btn ghost", onclick:()=>{ drop(); welcome(); }}, "Yeni test")));
    }
    const box = el("div");
    app.append(bar, box);
    Report.render(box, Object.assign({ created_at:new Date().toISOString() }, rep));
  }

  // ---------------- başlat ----------------
  window.addEventListener("load", ()=>{ DB.flush().then(n=>{ if(n) toast(`${n} bekleyen rapor gönderildi ✓`); }).catch(()=>{}); });
  if("serviceWorker" in navigator && location.protocol==="https:") navigator.serviceWorker.register("sw.js").catch(()=>{});
  document.querySelector(".brand").addEventListener("click", e=>{ e.preventDefault(); if(!S || S.sent || confirmLeave()) welcome(); });
  function confirmLeave(){ return !plan.length || window.confirm("Test yarıda kalacak. Ana sayfaya dönülsün mü? (Kaldığın yerden devam edebilirsin.)"); }
  welcome();
})();
