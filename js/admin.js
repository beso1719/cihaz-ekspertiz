// Yönetici paneli: PIN → liste (20 sn'de bir yenilenir) → ayrıntılı rapor
(function(){
  const { el, esc, fmtDate, toast } = UI;
  const app = document.getElementById("app");
  const PKEY = "ek_admin_pin";
  let pin = sessionStorage.getItem(PKEY) || localStorage.getItem(PKEY);
  let data = { reports:[], scans:[] }, seen = new Set(), timer = null;
  const F = { q:"", kind:"", sort:"new" };

  const color = s => s==null ? "var(--na)" : s>=88 ? "var(--ok)" : s>=72 ? "var(--ok)" : s>=50 ? "var(--warn)" : "var(--bad)";

  function login(err){
    clearInterval(timer);
    app.innerHTML = "";
    const inp = el("input",{type:"password", placeholder:"Yönetici şifresi", autocomplete:"current-password"});
    const keep = el("input",{type:"checkbox"});
    const go = async ()=>{
      pin = inp.value.trim(); if(!pin) return;
      (keep.checked ? localStorage : sessionStorage).setItem(PKEY, pin);
      start();
    };
    inp.addEventListener("keydown", e=>{ if(e.key==="Enter") go(); });
    app.append(...[el("div",{class:"eyebrow"},"Yönetim"), el("h2",{style:{margin:"6px 0 14px"}},"Giriş"),
      err ? el("div",{class:"alert"}, err) : null,
      inp, el("label",{class:"check", style:{marginTop:"12px"}}, keep, el("span",null,"Bu cihazda hatırla")),
      el("button",{class:"btn primary block", style:{marginTop:"14px"}, onclick:go}, "Gir")].filter(Boolean));
    inp.focus();
  }

  async function fetchList(){
    const res = await DB.adminList(pin, 400);
    return res || { reports:[], scans:[] };
  }

  async function start(){
    app.innerHTML = ""; app.append(el("p",null, el("span",{class:"spinner"}), " Yükleniyor…"));
    try{ data = await fetchList(); }
    catch(e){ sessionStorage.removeItem(PKEY); localStorage.removeItem(PKEY); return login(e.status===403 ? e.message : "Hata: "+e.message); }
    data.reports.forEach(r=>seen.add(r.id));
    route();
    clearInterval(timer);
    timer = setInterval(refresh, 20000);
    addEventListener("hashchange", route);
  }

  async function refresh(){
    if(location.hash) return;
    try{
      const d = await fetchList();
      const fresh = d.reports.filter(r=>!seen.has(r.id));
      data = d;
      if(fresh.length){ toast(`${fresh.length} yeni test geldi`); list(fresh.map(r=>r.id)); fresh.forEach(r=>seen.add(r.id)); }
    }catch(e){}
  }

  function route(){
    const m = location.hash.match(/^#r(\d+)$/);
    if(m) detail(+m[1]); else list();
  }

  function stats(){
    const now = Date.now(), day = 864e5;
    const rs = data.reports;
    const today = rs.filter(r=>now-new Date(r.created_at)<day).length;
    const week = rs.filter(r=>now-new Date(r.created_at)<7*day).length;
    const devices = new Set(rs.map(r=>r.device)).size;
    const sc = rs.filter(r=>r.score!=null);
    const avg = sc.length ? Math.round(sc.reduce((s,r)=>s+r.score,0)/sc.length) : "—";
    return el("div",{class:"kpis"},
      el("div",null, el("b",null,rs.length), el("small",null,"Toplam test")),
      el("div",null, el("b",null,today), el("small",null,"Son 24 sa")),
      el("div",null, el("b",null,devices), el("small",null,"Farklı cihaz")),
      el("div",null, el("b",null,avg), el("small",null,"Ort. puan")));
  }

  function list(newIds=[]){
    app.innerHTML = "";
    const q = el("input",{type:"text", placeholder:"Ara: model, fiş no, platform, ilan…", value:F.q});
    const kind = el("select",null, ...[["","Tümü"],["phone","Telefon"],["pc","Bilgisayar"]].map(([v,l])=>el("option",{value:v, selected:F.kind===v},l)));
    const sort = el("select",null, ...[["new","En yeni"],["low","Puan ↑"],["high","Puan ↓"]].map(([v,l])=>el("option",{value:v, selected:F.sort===v},l)));
    const box = el("div",{class:"adm-list"});
    const draw = ()=>{
      F.q = q.value.trim().toLowerCase(); F.kind = kind.value; F.sort = sort.value;
      let rs = data.reports.filter(r=>(!F.kind || r.kind===F.kind) && (!F.q || [r.model,r.code,r.platform,r.listing_url,r.os_surum].join(" ").toLowerCase().includes(F.q)));
      if(F.sort==="low") rs.sort((a,b)=>(a.score??999)-(b.score??999));
      if(F.sort==="high") rs.sort((a,b)=>(b.score??-1)-(a.score??-1));
      box.innerHTML = "";
      if(!rs.length) box.append(el("p",{class:"small"},"Henüz test yok."));
      const counts = {}; data.reports.forEach(r=>counts[r.device]=(counts[r.device]||0)+1);
      rs.forEach(r=>{
        const s = r.summary || {};
        const b = el("button",{class:"adm-item"+(newIds.includes(r.id)?" new":""), onclick:()=>{ location.hash = "r"+r.id; }},
          el("div",{class:"adm-score", style:{"--c":color(r.score)}}, r.score ?? "—"),
          el("div",null,
            el("div",{style:{fontWeight:800}}, (r.kind==="pc"?"💻 ":"📱 ") + (r.model || "Model girilmemiş")),
            el("div",{class:"adm-meta"}, [fmtDate(r.created_at), r.platform, "fiş "+r.code, r.price ? r.price+" ₺" : null, counts[r.device]>1 ? `bu cihazdan ${counts[r.device]}. test` : null, r.has_scan ? "betik ✓" : null].filter(Boolean).join(" · ")),
            (s.bozuk && s.bozuk.length) ? el("div",{class:"adm-meta", style:{color:"var(--bad)"}}, "Bozuk: "+s.bozuk.join(", ")) : null,
            (s.supheli && s.supheli.length) ? el("div",{class:"adm-meta", style:{color:"var(--warn)"}}, "Şüpheli: "+s.supheli.join(", ")) : null
          ),
          el("span",{style:{fontSize:"22px"}},"›")
        );
        b.querySelector(".adm-score").style.setProperty("--c", color(r.score));
        box.append(b);
      });
    };
    [q,kind,sort].forEach(x=>x.addEventListener("input", draw));
    app.append(
      el("div",{class:"row", style:{justifyContent:"space-between"}}, el("div",null, el("div",{class:"eyebrow"},"Yönetim"), el("h2",null,"Gelen testler")),
        el("button",{class:"btn ghost", onclick:()=>{ sessionStorage.removeItem(PKEY); localStorage.removeItem(PKEY); pin=null; login(); }},"Çıkış")),
      stats(),
      el("div",{class:"filters"}, q, kind, sort),
      el("div",{style:{height:"12px"}}), box
    );
    const orphan = (data.scans||[]).filter(s=>!s.report_id);
    if(orphan.length){
      app.append(el("div",{class:"rgroup"}, el("h4",null,"Rapora bağlanmamış PC taramaları"),
        ...orphan.map(s=>el("div",{class:"ritem"}, el("span",{class:"t"}, (s.model||s.os||"PC")+" · kod "+s.code), el("span",{class:"tag bilgi"}, s.os||"betik"), el("span",{class:"m"}, fmtDate(s.created_at))))));
    }
    app.append(el("p",{class:"small", style:{marginTop:"16px"}}, "Liste 20 saniyede bir kendiliğinden yenilenir. Yeni test gelince Telegram'a da bildirim düşer."));
    draw();
  }

  async function detail(id){
    app.innerHTML = ""; app.append(el("p",null, el("span",{class:"spinner"}), " Açılıyor…"));
    try{
      const rep = await DB.adminGet(pin, id);
      app.innerHTML = "";
      app.append(el("button",{class:"btn ghost noprint", onclick:()=>{ location.hash = ""; }}, "‹ Listeye dön"));
      const box = el("div"); app.append(box);
      Report.render(box, rep);
      const share = rep.share_id ? EK_CONFIG.SITE + "rapor/?id=" + rep.share_id : null;
      app.append(el("div",{class:"rgroup"}, el("h4",null,"Yönetici ayrıntıları"),
        el("table",{class:"spec"},
          el("tr",null, el("td",null,"Kayıt no"), el("td",null,String(rep.id))),
          el("tr",null, el("td",null,"Cihaz kimliği"), el("td",{class:"mono"}, rep.device_id || "—")),
          el("tr",null, el("td",null,"User agent"), el("td",{class:"mono", style:{fontSize:"12px"}}, (rep.device && rep.device.ua) || "—")),
          share ? el("tr",null, el("td",null,"Paylaşım linki"), el("td",null, el("a",{href:share, target:"_blank"}, "Aç ↗"))) : null
        ),
        el("details",{style:{marginTop:"10px"}}, el("summary",null,"Ham veri (JSON)"), el("pre",{class:"mono", style:{fontSize:"11px", whiteSpace:"pre-wrap", wordBreak:"break-all"}}, JSON.stringify(rep, null, 1)))
      ));
    }catch(e){
      app.innerHTML = ""; app.append(el("div",{class:"alert"}, "Açılamadı: "+e.message), el("button",{class:"btn", onclick:()=>{ location.hash=""; }}, "Listeye dön"));
    }
  }

  document.getElementById("fisno").innerHTML = "<b>YÖNETİM</b>";
  if(pin) start(); else login();
})();
