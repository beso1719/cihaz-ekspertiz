// Kameralar (tümü) + fener
(function(){
  const { el } = UI;

  function analyse(video){
    const w = 240, h = Math.round(240 * (video.videoHeight||3) / (video.videoWidth||4));
    const c = document.createElement("canvas"); c.width=w; c.height=h;
    const g = c.getContext("2d", {willReadFrequently:true});
    g.drawImage(video, 0, 0, w, h);
    const d = g.getImageData(0,0,w,h).data;
    const gray = new Float32Array(w*h);
    let sum = 0;
    for(let i=0;i<w*h;i++){ const v = .299*d[i*4]+.587*d[i*4+1]+.114*d[i*4+2]; gray[i]=v; sum+=v; }
    const mean = sum/(w*h);
    // Laplace varyansı = keskinlik
    let ls=0, ls2=0, n=0;
    for(let y=1;y<h-1;y++) for(let x=1;x<w-1;x++){
      const i=y*w+x; const l = 4*gray[i]-gray[i-1]-gray[i+1]-gray[i-w]-gray[i+w];
      ls+=l; ls2+=l*l; n++;
    }
    const varL = ls2/n - (ls/n)**2;
    return { parlaklik: Math.round(mean), keskinlik: Math.round(varL) };
  }

  async function listCams(){
    const all = await navigator.mediaDevices.enumerateDevices();
    return all.filter(d=>d.kind==="videoinput");
  }

  Tests.add({
    id:"kamera", ad:"Kameralar", grup:"Kamera", agirlik:4, kind:["phone","pc"],
    async run(ctx){
      if(!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) return { durum:"test_edilemedi", not:"Tarayıcı kameraya erişim vermiyor." };
      ctx.instr("Tüm kameralar sırayla açılacak. Her birini <b>detaylı bir yere</b> (yazı, desen) tut, sonra <b>10 cm yakına</b> getirip netleşiyor mu bak. Lensleri parmakla kapatma.");
      await ctx.button("Kamera iznini ver");
      let first;
      try{ first = await navigator.mediaDevices.getUserMedia({ video:true }); }
      catch(e){ return { durum:"test_edilemedi", not: e.name==="NotAllowedError" ? "Kamera izni verilmedi." : (e.name==="NotFoundError" ? "Kamera bulunamadı." : "Kamera açılamadı: "+e.name) }; }
      first.getTracks().forEach(t=>t.stop());
      let cams = await listCams();
      // aynı lensin tekrarı olan sanal "dual/triple" kameraları ele
      const virt = /(Dual|Triple|Çift|Üçlü|Desk View|Masa)/i;
      const real = cams.filter(c=>!virt.test(c.label));
      if(real.length) cams = real;
      if(!cams.length) return { durum:"bozuk", not:"Hiç kamera bulunamadı." };

      const results = [];
      for(let i=0;i<cams.length;i++){
        if(ctx.aborted) break;
        const cam = cams[i];
        const label = cam.label || `Kamera ${i+1}`;
        ctx.clear();
        ctx.add(el("p",{class:"eyebrow"},`Kamera ${i+1}/${cams.length}`), el("h3",null,label));
        const v = el("video",{class:"video", autoplay:true, muted:true, playsinline:true});
        v.muted = true; v.setAttribute("playsinline","");
        ctx.add(v);
        const meta = ctx.add(el("p",{class:"mono small"},"açılıyor…"));
        let s;
        try{
          s = await navigator.mediaDevices.getUserMedia({ video:{ deviceId:{exact:cam.deviceId}, width:{ideal:1920}, height:{ideal:1080} } });
        }catch(e){
          results.push({ ad:label, durum:"bozuk", not:"Açılamadı ("+e.name+")" });
          meta.textContent = "Açılamadı: "+e.name; await ctx.sleep(1200); continue;
        }
        ctx.cleanup(()=>s.getTracks().forEach(t=>t.stop()));
        v.srcObject = s;
        try{ await v.play(); }catch(e){}
        await new Promise(r=>{ if(v.videoWidth) r(); else { v.onloadedmetadata = r; setTimeout(r, 3000); } });
        await ctx.sleep(1500);
        const st = s.getVideoTracks()[0].getSettings();
        const an = v.videoWidth ? analyse(v) : { parlaklik:0, keskinlik:0 };
        meta.textContent = `${st.width||v.videoWidth}×${st.height||v.videoHeight} · ${st.frameRate? Math.round(st.frameRate)+" fps · ":""}parlaklık ${an.parlaklik} · keskinlik ${an.keskinlik}`;
        const ans = await ctx.ask("Bu kamera nasıl?", [
          {label:"Net, yakında da odaklanıyor", value:"net", cls:"ok"},
          {label:"Bulanık / odaklamıyor", value:"bulanik", cls:"warn"},
          {label:"Leke, toz, çatlak ya da çizgi var", value:"leke", cls:"warn"},
          {label:"Görüntü yok / siyah / donuk", value:"yok", cls:"bad"}
        ]);
        s.getTracks().forEach(t=>t.stop());
        const durum = ans==="net" ? (an.parlaklik<6 ? "supheli" : "saglam") : (ans==="yok" ? "bozuk" : "supheli");
        const notMap = { net: an.parlaklik<6 ? "Görüntü çok karanlık ölçüldü" : "", bulanik:"Bulanık / odak sorunu", leke:"Lens/sensörde leke veya çizgi", yok:"Görüntü yok" };
        results.push({ ad:label, durum, cozunurluk:`${st.width||v.videoWidth}×${st.height||v.videoHeight}`, parlaklik:an.parlaklik, keskinlik:an.keskinlik, not:notMap[ans] });
      }
      if(!results.length) return { durum:"test_edilemedi" };
      // her kamera raporda ayrı satır
      return results.map(r=>({
        ad: r.ad, durum: r.durum, agirlik: 2.5, not: r.not || "",
        olcum: r.cozunurluk ? { cozunurluk:r.cozunurluk, parlaklik:r.parlaklik, keskinlik:r.keskinlik } : {}
      }));
    }
  });

  Tests.add({
    id:"fener", ad:"Fener / flaş", grup:"Kamera", agirlik:1, kind:["phone"],
    async run(ctx){
      let auto = false;
      if(!Device.isApple && navigator.mediaDevices){
        try{
          const s = await navigator.mediaDevices.getUserMedia({ video:{ facingMode:{ideal:"environment"} } });
          ctx.cleanup(()=>s.getTracks().forEach(t=>t.stop()));
          const tr = s.getVideoTracks()[0];
          const cap = tr.getCapabilities ? tr.getCapabilities() : {};
          if(cap.torch){
            auto = true;
            ctx.instr("Arka fener 3 kez yanıp sönecek. Cihazın arkasına bak.");
            await ctx.button("Feneri yak");
            for(let i=0;i<3;i++){ await tr.applyConstraints({advanced:[{torch:true}]}); await ctx.sleep(600); await tr.applyConstraints({advanced:[{torch:false}]}); await ctx.sleep(400); }
          }
          if(!auto) s.getTracks().forEach(t=>t.stop());
        }catch(e){}
      }
      if(!auto){
        ctx.instr(Device.isApple
          ? "Tarayıcı iPhone feneri yakamıyor. <b>Denetim Merkezi</b>'ni aç (sağ üst köşeden aşağı kaydır), fener simgesine dokun."
          : "Bu tarayıcı feneri yakamıyor. Bildirim panelinden feneri aç.");
      }
      const ok = await ctx.ask("Fener yandı mı?", [
        {label:"Evet, yandı", value:"ok", cls:"ok"},
        {label:"Hayır, yanmadı", value:"no", cls:"bad"},
        {label:"Kontrol etmedim", value:"skip"}
      ]);
      if(ok==="skip") return { durum:"test_edilemedi" };
      return { durum: ok==="ok" ? "saglam" : "bozuk", olcum:{ otomatik: auto }, not: ok==="no" ? "Fener yanmıyor" : "" };
    }
  });
})();
