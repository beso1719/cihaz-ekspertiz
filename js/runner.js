// Test kayıt defteri + tek test çalıştırıcı
(function(){
  const { el, sleep } = UI;
  const REG = [];
  const Tests = {
    add(t){ REG.push(t); },
    list(kind, info){ return REG.filter(t => t.kind.includes(kind) && (!t.when || t.when(info, kind))); },
    get(id){ return REG.find(t=>t.id===id); }
  };

  function makeCtx(stage, base){
    const cleanups = [];
    const ctx = Object.assign({
      stage, aborted:false,
      cleanup(fn){ cleanups.push(fn); },
      _runCleanups(){ while(cleanups.length){ try{ cleanups.pop()(); }catch(e){} } },
      sleep: (ms)=> sleep(ms),
      clear(){ stage.innerHTML=""; },
      instr(html){ const p = el("p",{class:"instr",html}); stage.append(p); return p; },
      add(...nodes){ stage.append(...nodes); return nodes[0]; },
      button(label, cls="primary block"){
        return new Promise(res=>{ const b = el("button",{class:"btn "+cls, onclick:()=>{ b.disabled=true; res(true); }}, label); stage.append(el("div",{style:{marginTop:"14px"}}, b)); });
      },
      // Tek seçimli soru
      ask(q, opts, {two=false, into}={}){
        return new Promise(res=>{
          const box = el("div",{class:"card flat"});
          if(q) box.append(el("h3",null,q));
          const grid = el("div",{class:"choices"+(two?" two":"")});
          opts.forEach(o=>{
            const b = el("button",{class:"btn choice "+(o.cls||""), onclick:()=>{ grid.querySelectorAll("button").forEach(x=>x.disabled=true); b.classList.add("sel"); setTimeout(()=>res(o.value),160); }}, o.label);
            grid.append(b);
          });
          box.append(grid); (into||stage).append(box);
          box.scrollIntoView({behavior:"smooth", block:"nearest"});
        });
      },
      yesno(q, yes="Evet", no="Hayır"){
        return ctx.ask(q, [{label:yes, value:true, cls:"ok"},{label:no, value:false, cls:"bad"}], {two:true});
      },
      // Çok seçimli soru: [{label,value}] → seçilen değerler (boş = hiçbiri)
      multi(q, opts, noneLabel="Hiçbiri, sorunsuz"){
        return new Promise(res=>{
          const box = el("div",{class:"card flat"}, el("h3",null,q), el("p",{class:"small"},"Gördüklerinin hepsini işaretle."));
          const sel = new Set();
          const grid = el("div",{class:"choices"});
          opts.forEach(o=>{
            const b = el("button",{class:"btn choice warn", onclick:()=>{ sel.has(o.value)?sel.delete(o.value):sel.add(o.value); b.classList.toggle("sel"); done.textContent = sel.size? `Onayla (${sel.size} sorun)` : noneLabel; }}, o.label);
            grid.append(b);
          });
          const done = el("button",{class:"btn primary block", style:{marginTop:"12px"}, onclick:()=>{ done.disabled=true; res([...sel]); }}, noneLabel);
          box.append(grid, done); stage.append(box);
        });
      },
      overlay(bg="#000"){
        const o = el("div",{class:"overlay", style:{background:bg}});
        document.body.append(o);
        ctx.cleanup(()=>{ o.remove(); UI.fullscreen(false); });
        return o;
      }
    }, base);
    return ctx;
  }

  // Bir testi çalıştır; "Atla" ile kesilebilir. Sonuç dizisi döner.
  async function runOne(test, stage, base, skipSignal){
    const ctx = makeCtx(stage, base);
    stage.innerHTML = "";
    let skipped = false;
    const skipP = skipSignal.then(()=>{ skipped = true; return null; });
    let out;
    try{
      out = await Promise.race([ Promise.resolve().then(()=>test.run(ctx)), skipP ]);
    }catch(e){
      console.error(test.id, e);
      out = { durum:"test_edilemedi", not:"Hata: "+(e && e.message || e) };
    }
    ctx.aborted = true;
    ctx._runCleanups();
    if(skipped || out==null) out = { durum:"test_edilemedi", not:"Atlandı" };
    const arr = Array.isArray(out) ? out : [out];
    return arr.map((r,i)=>Object.assign({
      id: test.id + (i? "_"+i : ""), ad: test.ad, grup: test.grup, agirlik: test.agirlik ?? 1, test: test.id
    }, r));
  }

  window.Tests = Tests;
  window.Runner = { runOne, makeCtx };
})();
