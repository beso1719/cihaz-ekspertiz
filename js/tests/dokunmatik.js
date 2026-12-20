// Dokunmatik: ızgara boyama (ölü bölge) + çoklu dokunuş
(function(){
  const { el } = UI;

  Tests.add({
    id:"dokunmatik", ad:"Dokunmatik ekran (ölü bölge)", grup:"Ekran", agirlik:4, kind:["phone","pc"],
    when:(info, kind)=> kind==="phone" || navigator.maxTouchPoints>0,
    async run(ctx){
      ctx.instr("Ekran karelere bölünecek. Parmağını <b>kaldırmadan</b> sürükleyerek tüm kareleri yeşile boya. Boyanmayan bir yer kalırsa orada dokunmatik ölü olabilir.");
      ctx.instr("Kenarlara ve köşelere özellikle dikkat et. Çıkmak için sağ üstteki düğme.");
      await ctx.button("Izgarayı aç");
      await UI.fullscreen(true);
      const o = ctx.overlay("#fff");
      const W = innerWidth, H = innerHeight;
      const cols = Math.max(6, Math.round(W/46)), rows = Math.max(8, Math.round(H/46));
      const grid = el("div",{class:"grid-touch", style:{gridTemplateColumns:`repeat(${cols},1fr)`, gridTemplateRows:`repeat(${rows},1fr)`}});
      const cells = [];
      for(let i=0;i<cols*rows;i++){ const c = el("div"); cells.push(c); grid.append(c); }
      const left = el("button",{class:"corner"},"");
      o.append(grid, left);
      let done = 0; const total = cells.length;
      const upd = ()=>{ left.textContent = done>=total ? "Tamam ✓" : `Kalan ${total-done} · Bitir`; };
      upd();
      const paint = (x,y)=>{
        const c = Math.floor(x / (W/cols)), r = Math.floor(y / (H/rows));
        if(c<0||r<0||c>=cols||r>=rows) return;
        const cell = cells[r*cols+c];
        if(!cell.classList.contains("on")){ cell.classList.add("on"); done++; upd(); if(done>=total) finish(); }
      };
      let finish;
      const finished = new Promise(res=>{ finish = res; });
      const mv = e=>{
        if(e.target===left) return;
        e.preventDefault();
        const evs = e.getCoalescedEvents ? e.getCoalescedEvents() : [e];
        (evs.length?evs:[e]).forEach(p=>paint(p.clientX, p.clientY));
      };
      o.addEventListener("pointerdown", mv);
      o.addEventListener("pointermove", e=>{ if(e.buttons||e.pointerType==="touch") mv(e); });
      left.addEventListener("click", ()=>finish());
      const t0 = Date.now();
      await finished;
      const missing = [];
      cells.forEach((c,i)=>{ if(!c.classList.contains("on")) missing.push(i); });
      o.remove(); await UI.fullscreen(false);
      const olcum = { kare: total, boyanan: done, sure_sn: Math.round((Date.now()-t0)/1000) };
      if(!missing.length) return { durum:"saglam", olcum };
      // boyanmayan bölgeleri tarif et
      const zone = i=>{ const r=Math.floor(i/cols), c=i%cols; return (r<rows/3?"üst":r<2*rows/3?"orta":"alt")+"-"+(c<cols/3?"sol":c<2*cols/3?"orta":"sağ"); };
      const zones = [...new Set(missing.map(zone))];
      olcum.bos_bolgeler = zones;
      ctx.clear();
      ctx.instr(`<b>${missing.length}</b> kare boyanmadı (${zones.join(", ")}).`);
      const why = await ctx.ask("Neden boyanmadı?", [
        {label:"Dokundum ama tepki vermedi", value:"olu", cls:"bad"},
        {label:"Atladım / tam deneyemedim", value:"atla", cls:"warn"}
      ]);
      if(why==="atla") return { durum: missing.length < total*0.05 ? "saglam" : "test_edilemedi", olcum, not:"Izgara tam boyanmadı (kullanıcı atladı)." };
      return { durum:"bozuk", olcum, not:"Tepki vermeyen bölge: " + zones.join(", ") };
    }
  });

  Tests.add({
    id:"coklu", ad:"Çoklu dokunuş", grup:"Ekran", agirlik:1, kind:["phone"],
    async run(ctx){
      ctx.instr("Ekrana <b>aynı anda 4-5 parmağını</b> koy. Her parmak için bir halka çıkmalı.");
      await ctx.button("Başla");
      const o = ctx.overlay("#f2eee4");
      const hint = el("div",{class:"hint"},"Parmakları koy · en fazla: 0"); o.append(hint);
      const btn = el("button",{class:"corner"},"Bitir"); o.append(btn);
      let max = 0; const dots = new Map();
      const sync = e=>{
        e.preventDefault();
        const ids = new Set();
        for(const t of e.touches){
          ids.add(t.identifier);
          let d = dots.get(t.identifier);
          if(!d){ d = el("div",{class:"dot"}); o.append(d); dots.set(t.identifier, d); }
          d.style.left = t.clientX+"px"; d.style.top = t.clientY+"px";
        }
        for(const [id,d] of dots) if(!ids.has(id)){ d.remove(); dots.delete(id); }
        max = Math.max(max, e.touches.length);
        hint.textContent = `Şu an: ${e.touches.length} · en fazla: ${max}`;
        hint.style.opacity = 1;
      };
      ["touchstart","touchmove","touchend","touchcancel"].forEach(t=>o.addEventListener(t, sync, {passive:false}));
      await new Promise(res=>{ btn.addEventListener("click", res); btn.addEventListener("touchend", e=>{ e.stopPropagation(); res(); }); });
      o.remove();
      const olcum = { en_fazla: max, desteklenen: navigator.maxTouchPoints };
      if(max>=4) return { durum:"saglam", olcum };
      if(max>=2) return { durum:"supheli", olcum, not:`Aynı anda yalnız ${max} dokunuş algılandı.` };
      return { durum:"bozuk", olcum, not:"Çoklu dokunuş algılanmadı." };
    }
  });
})();
