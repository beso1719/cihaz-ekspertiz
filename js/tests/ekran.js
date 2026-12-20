// Ekran: renk testi (ölü piksel, yanık, sararma) + yenileme hızı
(function(){
  const { el } = UI;

  Tests.add({
    id:"ekran", ad:"Ekran (renk ve piksel)", grup:"Ekran", agirlik:4, kind:["phone","pc"],
    async run(ctx){
      ctx.instr("Ekran sırayla tek renge boyanacak. Her renkte ekranı <b>yakından</b> incele: farklı renkte nokta, gölge, iz, sararma, çizgi var mı? Sonrakine geçmek için <b>ekrana dokun</b>.");
      ctx.instr("İpucu: parlaklığı sonuna kadar aç. Siyahta ışık sızmasına, beyaz ve gride yanık izine (eski klavye, ikon gölgesi) bak.");
      await ctx.button("Renk testini başlat");
      const colors = [
        ["#000000","Siyah: parlayan nokta, kenarlardan ışık sızması"],
        ["#ffffff","Beyaz: siyah/renkli nokta, sararma, leke"],
        ["#ff0000","Kırmızı"],["#00ff00","Yeşil"],["#0000ff","Mavi"],
        ["#808080","Gri: yanık izi, gölgeler, bantlanma"],
        ["linear-gradient(90deg,#000,#fff)","Geçiş: basamaklı/çizgili bantlanma"]
      ];
      await UI.fullscreen(true);
      const o = ctx.overlay();
      const hint = el("div",{class:"hint"}); o.append(hint);
      for(let i=0;i<colors.length;i++){
        o.style.background = colors[i][0];
        hint.style.opacity = 1; hint.textContent = `${i+1}/${colors.length} · ${colors[i][1]} · dokun →`;
        setTimeout(()=>{ hint.style.opacity = 0; }, 1800);
        await new Promise(res=>{ const f = ()=>{ o.removeEventListener("pointerup", f); res(); }; setTimeout(()=>o.addEventListener("pointerup", f), 250); });
      }
      o.remove(); await UI.fullscreen(false);
      const issues = await ctx.multi("Ekranda ne gördün?", [
        {label:"Ölü / takılı piksel (renkli ya da siyah nokta)", value:"piksel"},
        {label:"Yanık / gölge izi (eski görüntü izi)", value:"yanik"},
        {label:"Çizgi (dikey ya da yatay)", value:"cizgi"},
        {label:"Sararma, pembeleşme, renk kayması", value:"renk"},
        {label:"Kenarlarda ışık sızması / leke", value:"sizma"},
        {label:"Dokunmadan titreme / kararma", value:"titreme"}
      ]);
      const ad = {piksel:"ölü piksel", yanik:"yanık izi", cizgi:"çizgi", renk:"renk kayması", sizma:"ışık sızması/leke", titreme:"titreme"};
      if(!issues.length) return { durum:"saglam", olcum:{ sorun:"yok" } };
      const agir = issues.some(x=>["cizgi","yanik","titreme"].includes(x));
      return { durum: agir ? "bozuk" : "supheli", olcum:{ sorunlar: issues.map(x=>ad[x]) }, not: "Görülen: " + issues.map(x=>ad[x]).join(", ") };
    }
  });

  Tests.add({
    id:"yenileme", ad:"Ekran yenileme hızı", grup:"Ekran", agirlik:0, kind:["phone","pc"],
    async run(ctx){
      ctx.instr("Ekranın saniyede kaç kare çizdiği ölçülüyor. Ekrana dokunma…");
      const out = ctx.add(el("div",{class:"big"},"…"));
      const t = [];
      await new Promise(res=>{
        const f = (ts)=>{ t.push(ts); if(t.length<150 && !ctx.aborted) requestAnimationFrame(f); else res(); };
        requestAnimationFrame(f);
      });
      const d = []; for(let i=1;i<t.length;i++) d.push(t[i]-t[i-1]);
      d.sort((a,b)=>a-b);
      const med = d[Math.floor(d.length/2)] || 16.7;
      const hz = Math.round(1000/med);
      out.textContent = hz + " Hz";
      await ctx.sleep(900);
      let not = "";
      if(window.Device.isApple && hz<=62) not = "Safari çoğu sayfayı 60 Hz çizer; ProMotion (120 Hz) ekranlarda da 60 görünmesi normaldir.";
      return { durum:"bilgi", olcum:{ hz }, not };
    }
  });
})();
