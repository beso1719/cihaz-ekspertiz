// Hoparlör (bip sayma + stereo + tarama) ve mikrofon
(function(){
  const { el } = UI;
  let AC;
  function ac(){
    if(navigator.audioSession){ try{ navigator.audioSession.type = "playback"; }catch(e){} } // iPhone sessiz anahtarını aş
    if(!AC) AC = new (window.AudioContext||window.webkitAudioContext)();
    if(AC.state==="suspended") AC.resume();
    return AC;
  }
  function tone(freq, start, dur, {pan=0, gain=.35, type="sine", to}={}){
    const a = ac(), o = a.createOscillator(), g = a.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, start);
    if(to) o.frequency.exponentialRampToValueAtTime(to, start+dur);
    g.gain.setValueAtTime(0, start); g.gain.linearRampToValueAtTime(gain, start+.02);
    g.gain.setValueAtTime(gain, start+dur-.04); g.gain.linearRampToValueAtTime(0, start+dur);
    let node = g;
    if(pan && a.createStereoPanner){ const p = a.createStereoPanner(); p.pan.value = pan; g.connect(p); node = p; }
    o.connect(g); node.connect(a.destination);
    o.start(start); o.stop(start+dur+.02);
  }

  Tests.add({
    id:"hoparlor", ad:"Hoparlör", grup:"Ses", agirlik:3, kind:["phone","pc"],
    async run(ctx){
      ctx.instr("Sesi <b>sonuna kadar aç</b>, kulaklık takılıysa çıkar." + (Device.isIOS ? " iPhone'da yan sessiz anahtarı kapalı olsun." : ""));
      ctx.instr("1. adım: Birkaç kez <b>bip</b> sesi çalacak. Kaç tane duyduğunu say.");
      await ctx.button("Bipleri çal");
      const n = 2 + Math.floor(Math.random()*4); // 2-5
      const a = ac(); let t = a.currentTime + .25;
      for(let i=0;i<n;i++){ tone(880, t, .22); t += .5; }
      await ctx.sleep(n*500 + 500);
      const heard = await ctx.ask("Kaç bip duydun?", [2,3,4,5].map(x=>({label:String(x), value:x})).concat([{label:"Hiç duymadım", value:0, cls:"bad"}]), {two:true});
      const countOk = heard===n;

      ctx.clear();
      ctx.instr("2. adım: Önce <b>sol</b>, sonra <b>sağ</b> kanaldan ses gelecek. Telefonda alt hoparlör ve ahize ayrı ayrı ses verir; cihazı iki ucundan dinle.");
      await ctx.button("Sol / sağ çal");
      const b = ac().currentTime + .2;
      tone(523, b, .8, {pan:-1}); tone(659, b+1.1, .8, {pan:1});
      await ctx.sleep(2300);
      const stereo = await ctx.ask("İki taraftan da ses geldi mi?", [
        {label:"Evet, iki taraftan da", value:"iki", cls:"ok"},
        {label:"Yalnız bir taraftan", value:"tek", cls:"warn"},
        {label:"Cihaz tek hoparlörlü / emin değilim", value:"bilinmez"}
      ]);

      ctx.clear();
      ctx.instr("3. adım: Kalından inceye doğru kayan bir ses çalacak. <b>Cızırtı, tıkırtı, titreme</b> var mı dinle.");
      await ctx.button("Taramayı çal");
      const c = ac().currentTime + .2;
      tone(120, c, 3.5, {to:9000, gain:.3, type:"sine"});
      await ctx.sleep(3900);
      const clean = await ctx.ask("Ses nasıldı?", [
        {label:"Temiz", value:"temiz", cls:"ok"},
        {label:"Cızırtılı / boğuk / titreşimli", value:"cizirti", cls:"bad"},
        {label:"Çok kısık", value:"kisik", cls:"warn"}
      ]);

      const olcum = { bip_calinan:n, bip_duyulan:heard, stereo, ses:clean };
      if(heard===0) return { durum:"bozuk", olcum, not:"Hoparlörden ses gelmedi." };
      const notes = [];
      if(!countOk) notes.push(`${n} bip çalındı, ${heard} duyuldu`);
      if(stereo==="tek") notes.push("yalnız bir kanal");
      if(clean==="cizirti") notes.push("cızırtı / bozulma");
      if(clean==="kisik") notes.push("ses kısık");
      if(clean==="cizirti") return { durum:"bozuk", olcum, not:notes.join(", ") };
      return { durum: notes.length ? "supheli" : "saglam", olcum, not: notes.join(", ") };
    }
  });

  Tests.add({
    id:"mikrofon", ad:"Mikrofon", grup:"Ses", agirlik:3, kind:["phone","pc"],
    async run(ctx){
      if(!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) return { durum:"test_edilemedi", not:"Tarayıcı mikrofona erişim vermiyor." };
      ctx.instr("Mikrofon izni istenecek. Önce 2 saniye <b>sessiz</b> kal, sonra ekrandaki cümleyi <b>normal sesle</b> oku.");
      await ctx.button("Mikrofonu aç");
      let stream;
      try{
        stream = await navigator.mediaDevices.getUserMedia({ audio:{ echoCancellation:false, noiseSuppression:false, autoGainControl:false } });
      }catch(e){
        return { durum:"test_edilemedi", not: e.name==="NotAllowedError" ? "Mikrofon izni verilmedi." : "Mikrofon açılamadı: "+e.name };
      }
      ctx.cleanup(()=>stream.getTracks().forEach(t=>t.stop()));
      const a = ac();
      const src = a.createMediaStreamSource(stream);
      const an = a.createAnalyser(); an.fftSize = 2048; src.connect(an);
      const buf = new Float32Array(an.fftSize);
      const level = ()=>{ an.getFloatTimeDomainData(buf); let s=0; for(const v of buf) s+=v*v; const rms=Math.sqrt(s/buf.length); return Math.max(-100, 20*Math.log10(rms+1e-9)); };

      ctx.clear();
      const title = ctx.add(el("h3",null,"Sessiz kal…"));
      const meter = ctx.add(el("div",{class:"meter bands"}, el("i")));
      const db = ctx.add(el("p",{class:"mono small"},""));
      let rec, chunks = [];
      try{ rec = new MediaRecorder(stream); rec.ondataavailable = e=>{ if(e.data.size) chunks.push(e.data); }; }catch(e){ rec = null; }
      const sample = async (ms)=>{
        const vals = []; const end = performance.now()+ms;
        while(performance.now()<end && !ctx.aborted){
          const v = level(); vals.push(v);
          meter.firstChild.style.width = Math.max(0, Math.min(100, (v+70)*1.6)) + "%";
          db.textContent = v.toFixed(1)+" dBFS";
          await new Promise(r=>requestAnimationFrame(r));
        }
        vals.sort((x,y)=>x-y);
        return { med: vals[Math.floor(vals.length/2)] ?? -100, peak: vals[Math.floor(vals.length*0.95)] ?? -100 };
      };
      await ctx.sleep(300);
      const quiet = await sample(2000);
      title.innerHTML = "Şimdi oku: <span class='hl'>“Bu cihazı satın almadan önce test ediyorum, bir iki üç.”</span>";
      if(rec) rec.start();
      const speak = await sample(4000);
      if(rec && rec.state!=="inactive"){ await new Promise(r=>{ rec.onstop = r; rec.stop(); }); }
      const devices = (await navigator.mediaDevices.enumerateDevices()).filter(d=>d.kind==="audioinput");
      const diff = speak.peak - quiet.med;
      const olcum = { sessiz_db:+quiet.med.toFixed(1), konusma_tepe_db:+speak.peak.toFixed(1), fark_db:+diff.toFixed(1), mikrofon_sayisi:devices.length };

      ctx.clear();
      ctx.add(el("p",{class:"mono"},`Sessizlik ${quiet.med.toFixed(0)} dB · konuşma tepe ${speak.peak.toFixed(0)} dB · fark ${diff.toFixed(0)} dB`));
      if(speak.peak < -75) return { durum:"bozuk", olcum, not:"Mikrofon hiç ses almıyor." };
      let replay = null;
      if(rec && chunks.length){
        const url = URL.createObjectURL(new Blob(chunks, {type: chunks[0].type || "audio/mp4"}));
        ctx.cleanup(()=>URL.revokeObjectURL(url));
        const au = el("audio",{src:url, controls:true, playsinline:true, style:{width:"100%"}});
        ctx.instr("Kaydını dinle:");
        ctx.add(au);
        try{ await au.play(); }catch(e){}
        replay = await ctx.ask("Kendi sesin net duyuluyor mu?", [
          {label:"Net", value:"net", cls:"ok"},
          {label:"Cızırtılı / boğuk / kesik", value:"kotu", cls:"bad"},
          {label:"Hiç ses yok", value:"yok", cls:"bad"}
        ]);
        olcum.kayit = replay;
      }
      if(replay==="yok") return { durum:"bozuk", olcum, not:"Kayıtta ses yok." };
      if(replay==="kotu") return { durum:"supheli", olcum, not:"Kayıt cızırtılı / boğuk." };
      if(diff < 12) return { durum:"supheli", olcum, not:"Konuşma sesi zayıf alındı (sessizlikle farkı az)." };
      return { durum:"saglam", olcum };
    }
  });

  window.SesAC = ac;
})();
