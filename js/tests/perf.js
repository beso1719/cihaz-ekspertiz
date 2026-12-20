// Ağ + performans (CPU tek/çok çekirdek, ısınma düşüşü, GPU)
(function(){
  const { el } = UI;

  Tests.add({
    id:"ag", ad:"İnternet / Wi-Fi", grup:"Bağlantı", agirlik:1.5, kind:["phone","pc"],
    async run(ctx){
      ctx.instr("İndirme hızı ölçülüyor (yaklaşık 2 MB)…");
      const out = ctx.add(el("p",{class:"big"},"…"));
      const c = navigator.connection || {};
      const olcum = { cevrimici: navigator.onLine, tur: c.type || null, etkin_tur: c.effectiveType || null };
      let mbps = null;
      try{
        const base = new URL("assets/hiz.bin", location.href.replace(/(rapor|yonetim)\/.*$/,"")).href;
        // ilk istek ısınma, ikincisi ölçüm
        await fetch(base+"?w="+Math.random(), {cache:"no-store"}).then(r=>r.arrayBuffer()).catch(()=>{});
        const t0 = performance.now();
        const r = await fetch(base+"?r="+Math.random(), {cache:"no-store"});
        const buf = await r.arrayBuffer();
        const s = (performance.now()-t0)/1000;
        mbps = +((buf.byteLength*8/1e6)/s).toFixed(1);
        olcum.indirme_mbps = mbps;
        out.textContent = mbps + " Mbps";
      }catch(e){ out.textContent = "ölçülemedi"; }
      const bag = await ctx.ask("Cihaz Wi-Fi ağlarını görüp bağlanabiliyor mu?", [
        {label:"Evet", value:"ok", cls:"ok"},{label:"Hayır / sık kopuyor", value:"no", cls:"bad"},{label:"Bakmadım", value:"skip"}
      ]);
      olcum.wifi = bag;
      const bt = await ctx.ask("Bluetooth açılıyor ve cihaz buluyor mu? (Ayarlar › Bluetooth)", [
        {label:"Evet", value:"ok", cls:"ok"},{label:"Hayır", value:"no", cls:"bad"},{label:"Bakmadım", value:"skip"}
      ]);
      const rows = [];
      const d = bag==="no" ? "bozuk" : ((bag==="ok" || mbps!=null) ? "saglam" : "test_edilemedi");
      rows.push({ ad:"Wi-Fi / internet", durum:d, olcum, not: bag==="no" ? "Wi-Fi bağlanmıyor / kopuyor" : (mbps!=null && mbps<2 ? `Hız düşük (${mbps} Mbps); ağdan kaynaklı olabilir` : "") });
      rows.push({ id:"bluetooth", ad:"Bluetooth", agirlik:1, durum: bt==="ok"?"saglam":(bt==="no"?"bozuk":"test_edilemedi"), not: bt==="no" ? "Bluetooth çalışmıyor" : "" });
      return rows;
    }
  });

  const WORKER = `
    function work(ms){
      const end = Date.now()+ms; let n=0, x=0, a = new Float64Array(2048);
      while(Date.now()<end){
        for(let i=0;i<2048;i++){ x = (x*1103515245 + 12345) & 0x7fffffff; a[i] = Math.sqrt(x) * Math.sin(i); }
        a.sort(); n++;
      }
      return n;
    }
    onmessage = e => {
      const { ms, slices } = e.data;
      const out = [];
      for(let s=0;s<slices;s++) out.push(work(ms));
      postMessage(out);
    };`;

  function runWorkers(count, ms, slices){
    const url = URL.createObjectURL(new Blob([WORKER], {type:"text/javascript"}));
    const ws = Array.from({length:count}, ()=>new Worker(url));
    return Promise.all(ws.map(w=>new Promise(res=>{ w.onmessage = e=>{ w.terminate(); res(e.data); }; w.postMessage({ms, slices}); })))
      .finally(()=>URL.revokeObjectURL(url));
  }

  function gpuBench(ms){
    return new Promise(res=>{
      const c = document.createElement("canvas"); c.width = 512; c.height = 512;
      const gl = c.getContext("webgl");
      if(!gl) return res(null);
      const vs = "attribute vec2 p;void main(){gl_Position=vec4(p,0,1);}";
      const fs = "precision highp float;uniform float t;void main(){vec2 u=gl_FragCoord.xy/512.;float v=0.;for(int i=0;i<160;i++){v+=sin(u.x*float(i)+t)*cos(u.y*float(i)-t);}gl_FragColor=vec4(v,v*.5,1.-v,1);}";
      const sh = (type, src)=>{ const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return s; };
      const pr = gl.createProgram(); gl.attachShader(pr, sh(gl.VERTEX_SHADER, vs)); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, fs)); gl.linkProgram(pr); gl.useProgram(pr);
      const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1,-1,1,-1,-1,1,1,1]), gl.STATIC_DRAW);
      const loc = gl.getAttribLocation(pr, "p"); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
      const tl = gl.getUniformLocation(pr, "t");
      const px = new Uint8Array(4);
      let frames = 0; const t0 = performance.now();
      while(performance.now()-t0 < ms){
        gl.uniform1f(tl, frames*.01); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
        gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,px); frames++;
      }
      const fps = frames / ((performance.now()-t0)/1000);
      const lose = gl.getExtension("WEBGL_lose_context"); if(lose) lose.loseContext();
      res(Math.round(fps));
    });
  }

  Tests.add({
    id:"performans", ad:"İşlemci ve grafik performansı", grup:"Performans", agirlik:2, kind:["phone","pc"],
    async run(ctx){
      const cores = Math.min(navigator.hardwareConcurrency || 4, 16);
      ctx.instr(`İşlemci yaklaşık <b>25 saniye</b> zorlanacak: tek çekirdek, ${cores} çekirdek birlikte ve ısınınca yavaşlıyor mu (termal kısma). Cihaz ısınabilir, normal. Bu sırada ekranı açık tut.`);
      await ctx.button("Testi başlat");
      ctx.clear();
      const step = ctx.add(el("h3",null,"Tek çekirdek…"));
      const bar = ctx.add(el("div",{class:"meter"}, el("i")));
      const log = ctx.add(el("p",{class:"mono small"},""));
      const prog = p=>{ bar.firstChild.style.width = Math.round(p*100)+"%"; };
      let wake = null; try{ if(navigator.wakeLock) wake = await navigator.wakeLock.request("screen"); ctx.cleanup(()=>wake && wake.release()); }catch(e){}

      prog(.02);
      const single = (await runWorkers(1, 2500, 1))[0][0];
      const singleScore = Math.round(single/2.5);
      log.textContent = `Tek çekirdek: ${singleScore}`;
      prog(.15); if(ctx.aborted) return null;

      step.textContent = `Tüm çekirdekler (${cores}) · ısınma testi…`;
      // 8 dilim × 2 sn: ilk ve son dilimi karşılaştır
      const slices = 8, ms = 2000;
      const tick = setInterval(()=>{ const w = parseFloat(bar.firstChild.style.width)/100; prog(Math.min(.85, w+.012)); }, 220);
      const multi = await runWorkers(cores, ms, slices);
      clearInterval(tick);
      const perSlice = Array.from({length:slices}, (_,i)=>multi.reduce((s,w)=>s+w[i],0)/(ms/1000));
      const multiScore = Math.round(perSlice[0]);
      const first = (perSlice[0]+perSlice[1])/2, last = (perSlice[slices-2]+perSlice[slices-1])/2;
      const drop = Math.max(0, Math.round((1 - last/first)*100));
      log.textContent += ` · Çok çekirdek: ${multiScore} · Isınma düşüşü: %${drop}`;
      prog(.88); if(ctx.aborted) return null;

      step.textContent = "Grafik işlemci…";
      const fps = await gpuBench(3000);
      prog(1);
      log.textContent += ` · GPU: ${fps ?? "?"} kare/sn`;
      const olcum = { tek_cekirdek: singleScore, cok_cekirdek: multiScore, cekirdek: cores, isinma_dusus_yuzde: drop, gpu_fps: fps, olcek: "yerel puan (yüksek = hızlı)" };
      await ctx.sleep(600);
      const hot = await ctx.ask("Test sırasında cihaz aşırı ısındı ya da fan çok yüksek sesle döndü mü?", [
        {label:"Normal", value:"ok", cls:"ok"},{label:"Aşırı ısındı / fan çok gürültülü", value:"hot", cls:"warn"}
      ], {two:true});
      olcum.isinma_hissi = hot;
      const notes = [];
      if(drop>=35) notes.push(`Isınınca performans %${drop} düştü (termal kısma: macun/fan/pil kontrol)`);
      if(hot==="hot") notes.push("Aşırı ısınma / fan gürültüsü");
      return { durum: notes.length ? "supheli" : "saglam", olcum, not: notes.join(" · ") };
    }
  });
})();
