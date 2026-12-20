// Klavye (TR-Q) ve fare/touchpad
(function(){
  const { el } = UI;
  // [code, etiket, genişlik sınıfı, isteğe bağlı mı]
  const ROWS = [
    [["Escape","Esc","",1],["F1","F1","",1],["F2","F2","",1],["F3","F3","",1],["F4","F4","",1],["F5","F5","",1],["F6","F6","",1],["F7","F7","",1],["F8","F8","",1],["F9","F9","",1],["F10","F10","",1],["F11","F11","",1],["F12","F12","",1],["Delete","Del","",1]],
    [["Backquote","\""],["Digit1","1"],["Digit2","2"],["Digit3","3"],["Digit4","4"],["Digit5","5"],["Digit6","6"],["Digit7","7"],["Digit8","8"],["Digit9","9"],["Digit0","0"],["Minus","*"],["Equal","-"],["Backspace","⌫","w2"]],
    [["Tab","Tab","w15"],["KeyQ","Q"],["KeyW","W"],["KeyE","E"],["KeyR","R"],["KeyT","T"],["KeyY","Y"],["KeyU","U"],["KeyI","I"],["KeyO","O"],["KeyP","P"],["BracketLeft","Ğ"],["BracketRight","Ü"],["Enter","Enter","w15"]],
    [["CapsLock","Caps","w2"],["KeyA","A"],["KeyS","S"],["KeyD","D"],["KeyF","F"],["KeyG","G"],["KeyH","H"],["KeyJ","J"],["KeyK","K"],["KeyL","L"],["Semicolon","Ş"],["Quote","İ"],["Backslash",","]],
    [["ShiftLeft","Shift","w15"],["IntlBackslash","<","",1],["KeyZ","Z"],["KeyX","X"],["KeyC","C"],["KeyV","V"],["KeyB","B"],["KeyN","N"],["KeyM","M"],["Comma","Ö"],["Period","Ç"],["Slash","."],["ShiftRight","Shift","w25"]],
    [["ControlLeft","Ctrl","w15"],["MetaLeft","Win/⌘","w15",1],["AltLeft","Alt","w15"],["Space","Boşluk","w6"],["AltRight","AltGr","w15"],["ControlRight","Ctrl","",1],["ArrowLeft","←"],["ArrowUp","↑"],["ArrowDown","↓"],["ArrowRight","→"]]
  ];
  if(navigator.platform && /Mac/.test(navigator.platform)) { ROWS[5][1] = ["MetaLeft","⌘","w15"]; ROWS[5].splice(5,0,["MetaRight","⌘","",1]); }

  Tests.add({
    id:"klavye", ad:"Klavye", grup:"Giriş aygıtları", agirlik:4, kind:["pc"],
    async run(ctx){
      ctx.instr("Klavyedeki <b>tüm tuşlara sırayla bas</b>. Çalışan tuş yeşile döner. Kesik çizgili tuşlar bazı klavyelerde olmayabilir. (Win/⌘ tuşu başlat menüsünü açarsa Esc ile kapat.)");
      const kb = el("div",{class:"kb"});
      const keys = new Map();
      ROWS.forEach(r=>{
        const row = el("div",{class:"r"});
        r.forEach(([code,lab,w,opt])=>{ const k = el("div",{class:"key "+(w||"")+(opt?" opt":"")}, lab); keys.set(code,{el:k,opt:!!opt,lab}); row.append(k); });
        kb.append(row);
      });
      const counter = el("p",{class:"mono small"});
      const typed = el("input",{type:"text", placeholder:"İstersen buraya yazı yazarak da deneyebilirsin", style:{marginTop:"10px"}});
      ctx.add(kb, counter, typed);
      const req = [...keys.values()].filter(k=>!k.opt);
      const extra = new Set();
      const upd = ()=>{ const ok = req.filter(k=>k.el.classList.contains("on")).length; counter.textContent = `${ok}/${req.length} zorunlu tuş · ${extra.size} ek tuş`; };
      upd();
      const down = e=>{
        if(e.target===typed) { const k = keys.get(e.code); if(k){ k.el.classList.add("on"); upd(); } return; }
        e.preventDefault();
        const k = keys.get(e.code);
        if(k){ k.el.classList.add("on","now"); } else if(e.code) extra.add(e.code);
        upd();
      };
      const up = e=>{ const k = keys.get(e.code); if(k) k.el.classList.remove("now"); };
      addEventListener("keydown", down, true); addEventListener("keyup", up, true);
      ctx.cleanup(()=>{ removeEventListener("keydown", down, true); removeEventListener("keyup", up, true); });
      await ctx.button("Bitirdim");
      const missing = req.filter(k=>!k.el.classList.contains("on")).map(k=>k.lab);
      const olcum = { basilan: req.length-missing.length, zorunlu: req.length, ek: extra.size };
      const back = await ctx.ask("Klavye ışığı (varsa) ve tuş hissi nasıl?", [
        {label:"Sorunsuz / ışık yok", value:"ok", cls:"ok"},
        {label:"Takılan, sert ya da ışığı yanmayan tuşlar var", value:"kotu", cls:"warn"}
      ]);
      if(!missing.length) return { durum: back==="ok" ? "saglam" : "supheli", olcum, not: back==="ok" ? "" : "Takılan / sert tuş ya da ışık sorunu" };
      olcum.calismayan = missing;
      const why = await ctx.ask(`${missing.length} tuş yanmadı: ${missing.join(" ")}. Bunlara bastın mı?`, [
        {label:"Bastım, çalışmadı", value:"bozuk", cls:"bad"},
        {label:"Hepsini denemedim", value:"atla", cls:"warn"}
      ]);
      if(why==="bozuk") return { durum:"bozuk", olcum, not:"Çalışmayan tuşlar: " + missing.join(" ") };
      return { durum: missing.length<=3 ? "supheli" : "test_edilemedi", olcum, not:"Denenmeyen tuşlar: " + missing.join(" ") };
    }
  });

  Tests.add({
    id:"fare", ad:"Fare / touchpad", grup:"Giriş aygıtları", agirlik:3, kind:["pc"],
    async run(ctx){
      ctx.instr("Kutuların her birinde istenen hareketi yap. Dizüstüde önce touchpad ile dene (iki parmakla kaydırma dahil).");
      const T = {};
      const mk = (id, lab, sub)=>{ const t = el("div",{class:"target"}, el("span",null,lab), el("small",null,sub)); T[id]=t; return t; };
      const grid = el("div",{class:"targets"},
        mk("sol","Sol tık","bir kez tıkla"),
        mk("sag","Sağ tık","sağ tuşla tıkla"),
        mk("cift","Çift tık","hızlı iki kez"),
        mk("orta","Orta tık","tekerleğe bas (varsa)"),
        mk("yukari","Yukarı kaydır","tekerlek / 2 parmak"),
        mk("asagi","Aşağı kaydır","tekerlek / 2 parmak"),
        mk("surukle","Sürükle","basılı tut ve sürükle")
      );
      ctx.add(grid);
      const on = id=>T[id] && T[id].classList.add("on");
      T.sol.addEventListener("click", e=>{ if(e.button===0) on("sol"); });
      T.sag.addEventListener("contextmenu", e=>{ e.preventDefault(); on("sag"); });
      T.cift.addEventListener("dblclick", ()=>on("cift"));
      T.orta.addEventListener("mousedown", e=>{ if(e.button===1){ e.preventDefault(); on("orta"); } });
      T.orta.addEventListener("auxclick", e=>{ if(e.button===1) on("orta"); });
      grid.addEventListener("contextmenu", e=>e.preventDefault());
      const wheel = e=>{ if(e.deltaY<0) on("yukari"); if(e.deltaY>0) on("asagi"); if(T.yukari.contains(e.target)||T.asagi.contains(e.target)) e.preventDefault(); };
      grid.addEventListener("wheel", wheel, {passive:false});
      let sx=null, sy=null;
      T.surukle.addEventListener("pointerdown", e=>{ sx=e.clientX; sy=e.clientY; T.surukle.setPointerCapture(e.pointerId); });
      T.surukle.addEventListener("pointermove", e=>{ if(sx!=null && Math.hypot(e.clientX-sx, e.clientY-sy)>60) on("surukle"); });
      T.surukle.addEventListener("pointerup", ()=>{ sx=null; });
      const trail = el("canvas",{style:{width:"100%",height:"120px",border:"2px dashed var(--ink)",borderRadius:"6px",marginTop:"12px",background:"#fff",touchAction:"none"}});
      ctx.add(el("p",{class:"small", style:{marginTop:"12px"}},"İmleci aşağıdaki alanda yavaşça gezdir: çizgi kesik kesik ya da zıplıyorsa sensör sorunlu olabilir."), trail);
      const g = trail.getContext("2d"); let last=null;
      setTimeout(()=>{ trail.width = trail.clientWidth; trail.height = trail.clientHeight; g.lineWidth=2; g.strokeStyle="#17140f"; }, 50);
      trail.addEventListener("pointermove", e=>{ const r=trail.getBoundingClientRect(); const p=[e.clientX-r.left,e.clientY-r.top]; if(last){ g.beginPath(); g.moveTo(...last); g.lineTo(...p); g.stroke(); } last=p; });
      trail.addEventListener("pointerleave", ()=>last=null);
      await ctx.button("Bitirdim");
      const all = ["sol","sag","cift","orta","yukari","asagi","surukle"];
      const miss = all.filter(id=>!T[id].classList.contains("on"));
      const names = {sol:"sol tık",sag:"sağ tık",cift:"çift tık",orta:"orta tık",yukari:"yukarı kaydırma",asagi:"aşağı kaydırma",surukle:"sürükleme"};
      const olcum = { calisan: all.length-miss.length, toplam: all.length };
      const imlec = await ctx.ask("İmleç hareketi nasıldı?", [{label:"Akıcı", value:"ok", cls:"ok"},{label:"Zıplıyor / takılıyor", value:"kotu", cls:"warn"}], {two:true});
      if(imlec==="kotu") olcum.imlec = "zıplıyor";
      const realMiss = miss.filter(x=>x!=="orta"); // orta tık touchpadde yok
      if(!realMiss.length) return { durum: imlec==="ok" ? "saglam" : "supheli", olcum, not: imlec==="ok" ? (miss.length?"Orta tık denenmedi":"") : "İmleç zıplıyor / takılıyor" };
      const why = await ctx.ask(`Çalışmayanlar: ${realMiss.map(x=>names[x]).join(", ")}. Denedin mi?`, [{label:"Denedim, çalışmadı", value:"b", cls:"bad"},{label:"Denemedim", value:"s", cls:"warn"}]);
      olcum.calismayan = realMiss.map(x=>names[x]);
      return { durum: why==="b" ? "bozuk" : "test_edilemedi", olcum, not: (why==="b"?"Çalışmayan: ":"Denenmeyen: ") + realMiss.map(x=>names[x]).join(", ") };
    }
  });
})();
