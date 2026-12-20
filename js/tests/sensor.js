// Titreşim, hareket sensörleri, pusula, GPS
(function(){
  const { el } = UI;

  function iosHaptic(){
    // iOS 18+: "switch" onay kutusu değişince Taptic Engine titreşir
    const lab = el("label",{style:{position:"fixed",opacity:"0",pointerEvents:"none"}});
    const inp = el("input",{type:"checkbox", switch:true});
    lab.append(inp); document.body.append(lab);
    lab.click(); setTimeout(()=>lab.remove(), 50);
  }

  Tests.add({
    id:"titresim", ad:"Titreşim motoru", grup:"Sensörler", agirlik:1.5, kind:["phone"],
    async run(ctx){
      ctx.instr("Cihazı elinde tut. Düğmeye basınca birkaç kez titreyecek.");
      await ctx.button("Titret");
      let api = false;
      if(navigator.vibrate){ api = navigator.vibrate([400,180,400,180,400]); await ctx.sleep(1700); }
      else if(Device.isApple){ for(let i=0;i<5;i++){ iosHaptic(); await ctx.sleep(220); } }
      if(!api && !Device.isApple) ctx.instr("Tarayıcı titreşimi desteklemiyor olabilir.");
      if(Device.isApple) ctx.instr("Hiç hissetmediysen: yandaki <b>sessiz anahtarını</b> aç-kapa (ya da Ayarlar > Sesler'de bir zil sesi seç) ve titreşimi öyle dene.");
      const r = await ctx.ask("Titreşimi hissettin mi?", [
        {label:"Evet, güçlü ve temiz", value:"ok", cls:"ok"},
        {label:"Zayıf / tıkırtılı", value:"zayif", cls:"warn"},
        {label:"Hiç titremedi", value:"yok", cls:"bad"}
      ]);
      const map = { ok:"saglam", zayif:"supheli", yok:"bozuk" };
      return { durum: map[r], olcum:{ yontem: navigator.vibrate ? "vibrate" : (Device.isApple ? "ios-haptic" : "yok") }, not: r==="zayif" ? "Titreşim zayıf / sesli" : (r==="yok" ? "Titreşim hissedilmedi" : "") };
    }
  });

  Tests.add({
    id:"sensorler", ad:"Hareket sensörleri ve pusula", grup:"Sensörler", agirlik:1.5, kind:["phone"],
    async run(ctx){
      ctx.instr("İvmeölçer, jiroskop ve pusula ölçülecek. Başlayınca cihazı <b>5 saniye boyunca çevir, eğ, hafifçe salla</b>.");
      await ctx.button("Sensörleri başlat");
      // iOS (ve yeni Chrome) izin ister; Android'de reddedilse bile olaylar gelebilir, ölçüp karar ver
      let izinYok = false;
      for(const E of [window.DeviceMotionEvent, window.DeviceOrientationEvent]){
        if(E && typeof E.requestPermission === "function"){
          try{ const p = await E.requestPermission(); if(p!=="granted") izinYok = true; }
          catch(e){ izinYok = true; }
        }
      }
      ctx.clear();
      const bubble = el("div",{style:{width:"64px",height:"64px",borderRadius:"50%",background:"var(--accent)",border:"3px solid var(--ink)",position:"absolute",left:"50%",top:"50%",margin:"-32px",transition:"transform .05s"}});
      const box = el("div",{style:{position:"relative",height:"220px",border:"2px solid var(--ink)",borderRadius:"50%",width:"220px",margin:"16px auto",background:"#fff"}}, bubble);
      const live = el("p",{class:"mono small", style:{textAlign:"center"}},"bekleniyor…");
      ctx.add(el("h3",null,"Çevir, eğ, salla…"), box, live);
      const acc = [], rot = [], head = [];
      const onM = e=>{
        const g = e.accelerationIncludingGravity;
        if(g && g.x!=null){ acc.push([g.x,g.y,g.z]); bubble.style.transform = `translate(${Math.max(-80,Math.min(80,-g.x*8))}px,${Math.max(-80,Math.min(80,g.y*8))}px)`; }
        const r = e.rotationRate;
        if(r && (r.alpha!=null || r.beta!=null)) rot.push([r.alpha||0, r.beta||0, r.gamma||0]);
      };
      const onO = e=>{
        const h = e.webkitCompassHeading ?? (e.absolute ? 360-e.alpha : null);
        if(h!=null && !isNaN(h)) head.push(h);
      };
      addEventListener("devicemotion", onM); addEventListener("deviceorientation", onO); addEventListener("deviceorientationabsolute", onO);
      ctx.cleanup(()=>{ removeEventListener("devicemotion", onM); removeEventListener("deviceorientation", onO); removeEventListener("deviceorientationabsolute", onO); });
      for(let i=5;i>0 && !ctx.aborted;i--){ live.textContent = `${i} sn · ivme ${acc.length} · jiroskop ${rot.length} · pusula ${head.length}`; await ctx.sleep(1000); }
      const spread = (arr, k)=>{ if(!arr.length) return 0; const v = arr.map(a=>a[k]); return Math.max(...v)-Math.min(...v); };
      const accSpread = Math.max(spread(acc,0), spread(acc,1), spread(acc,2));
      const rotMax = rot.length ? Math.max(...rot.map(r=>Math.hypot(r[0],r[1],r[2]))) : 0;
      const headSpread = head.length ? Math.max(...head)-Math.min(...head) : 0;
      if(!acc.length && !rot.length && !head.length){
        return { id:"ivme", ad:"Hareket sensörleri", durum:"test_edilemedi", not: izinYok ? "Hareket sensörü izni verilmedi (Safari: aA › Web Sitesi Ayarları)." : "Tarayıcı sensör verisi vermedi." };
      }
      const rows = [];
      const accD = !acc.length ? "supheli" : (accSpread>3 ? "saglam" : "supheli");
      rows.push({ id:"ivme", ad:"İvmeölçer", durum: accD, olcum:{ ornek:acc.length, degisim:+accSpread.toFixed(1) }, not: !acc.length ? "Veri gelmedi" : (accSpread<=3 ? "Hareket algılanmadı (cihazı salladın mı?)" : "") });
      const rotD = !rot.length ? "supheli" : (rotMax>20 ? "saglam" : "supheli");
      rows.push({ id:"jiroskop", ad:"Jiroskop", durum: rotD, olcum:{ ornek:rot.length, en_hiz:Math.round(rotMax) }, not: !rot.length ? "Veri gelmedi (bazı ucuz cihazlarda jiroskop yoktur)" : (rotMax<=20 ? "Dönüş algılanmadı" : "") });
      const headD = !head.length ? "test_edilemedi" : (headSpread>15 ? "saglam" : "supheli");
      rows.push({ id:"pusula", ad:"Pusula (manyetometre)", durum: headD, agirlik:.5, olcum:{ ornek:head.length, aralik:Math.round(headSpread) }, not: !head.length ? "Tarayıcı pusula verisi vermedi" : (headSpread<=15 ? "Yön değişimi algılanmadı" : "") });
      return rows;
    }
  });

  Tests.add({
    id:"konum", ad:"GPS / konum", grup:"Sensörler", agirlik:1, kind:["phone"],
    async run(ctx){
      if(!navigator.geolocation) return { durum:"test_edilemedi", not:"Konum desteklenmiyor." };
      ctx.instr("Konum izni istenecek. <b>Yalnız doğruluk değeri</b> rapora yazılır, koordinatın kaydedilmez. Mümkünse pencere kenarına ya da dışarı çık.");
      await ctx.button("Konumu ölç");
      ctx.clear();
      const out = ctx.add(el("p",{class:"big"},"…"));
      ctx.add(el("p",{class:"small"},"20 saniyeye kadar sürebilir."));
      let best = null, err = null;
      await new Promise(res=>{
        const id = navigator.geolocation.watchPosition(p=>{
          const a = Math.round(p.coords.accuracy);
          if(best==null || a<best) best = a;
          out.textContent = "±" + best + " m";
          if(best<=20) done();
        }, e=>{ err = e; done(); }, { enableHighAccuracy:true, timeout:20000, maximumAge:0 });
        const t = setTimeout(done, 20000);
        function done(){ clearTimeout(t); navigator.geolocation.clearWatch(id); res(); }
        ctx.cleanup(done);
      });
      if(best==null){
        if(err && err.code===1) return { durum:"test_edilemedi", not:"Konum izni verilmedi." };
        return { durum:"supheli", not:"Konum alınamadı (GPS kapalı ya da sinyal yok)." };
      }
      const olcum = { dogruluk_m: best };
      if(best<=60) return { durum:"saglam", olcum };
      return { durum:"supheli", olcum, not:`Doğruluk ±${best} m (içeride normal olabilir; dışarıda tekrar dene)` };
    }
  });
})();
