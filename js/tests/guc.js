// Pil sağlığı + şarj girişi
(function(){
  const { el } = UI;

  const NEREDE = {
    iOS: "Ayarlar › Pil › <b>Pil Sağlığı</b> (iPhone 15 ve sonrası: Pil Sağlığı ekranında ayrıca <b>döngü sayısı</b>; ya da Ayarlar › Genel › Hakkında).",
    iPadOS: "Ayarlar › Pil › <b>Pil Sağlığı</b> (yalnız yeni iPad'lerde var).",
    Android: "Samsung: <b>Samsung Members › Destek › Telefon tanılama › Pil durumu</b>. Pixel: Ayarlar › Pil › <b>Pil sağlığı</b>. Xiaomi/Redmi/POCO: Ayarlar › Pil (bazı sürümlerde ‘Pil sağlığı’). Diğerleri: Ayarlar › Pil / Cihaz bakımı."
  };

  Tests.add({
    id:"pil", ad:"Pil sağlığı", grup:"Güç", agirlik:4, kind:["phone","pc"],
    async run(ctx){
      const info = ctx.info || {};
      let b = null;
      try{ if(navigator.getBattery) b = await navigator.getBattery(); }catch(e){}
      const olcum = {};
      if(b){
        olcum.seviye = Math.round(b.level*100); olcum.sarjda = b.charging;
        const st = info.pil_baslangic;
        if(st && !st.sarjda && !b.charging){
          const dk = (Date.now()-st.t)/60000;
          if(dk>=4){ olcum.test_suresi_dk = Math.round(dk); olcum.dusus = st.seviye - olcum.seviye; olcum.dakikada = +((st.seviye-olcum.seviye)/dk).toFixed(2); }
        }
        ctx.add(el("p",{class:"mono"},`Şu an %${olcum.seviye} ${b.charging?"(şarjda)":""}`));
      }
      if(ctx.kind==="pc"){
        // Bilgisayarda gerçek sağlık PC betiğinden gelir
        if(!b) return { durum:"bilgi", olcum, not:"Pil sağlığı PC betiği ile okunur." };
        return { durum:"bilgi", olcum, not:"Tarayıcı pil yıpranmasını göremez; PC betiği okur (Donanım taraması bölümü)." };
      }
      ctx.instr("Pil sağlığı yüzdesini cihazın ayarlarından okuyup yaz:");
      ctx.add(el("div",{class:"card flat small", html: NEREDE[info.platform] || NEREDE.Android}));
      const inp = el("input",{type:"number", inputmode:"numeric", min:"1", max:"100", placeholder:"ör. 87"});
      const cyc = el("input",{type:"number", inputmode:"numeric", min:"0", placeholder:"varsa döngü sayısı"});
      ctx.add(el("label",{class:"f"},"Pil sağlığı (%)"), inp, el("label",{class:"f"},"Döngü sayısı ", el("span",null,"(biliniyorsa)")), cyc);
      const warn = await ctx.ask(Device.isApple ? "Pil ekranında “Servis”, “Önemli pil mesajı” ya da “Bilinmeyen parça” uyarısı var mı?" : "Pil ekranında “zayıf / değiştirin / kötü” gibi bir uyarı var mı?", [
        {label:"Uyarı yok", value:"yok", cls:"ok"},
        {label:"Evet, uyarı var", value:"var", cls:"bad"}
      ]);
      const pct = parseInt(inp.value,10);
      const dongu = parseInt(cyc.value,10);
      if(!isNaN(pct)) olcum.saglik = pct;
      if(!isNaN(dongu)) olcum.dongu = dongu;
      olcum.uyari = warn==="var";
      const notes = [];
      if(warn==="var") notes.push(Device.isApple ? "Servis / orijinal olmayan pil uyarısı" : "Pil uyarısı");
      if(olcum.dakikada && olcum.dakikada > 1) notes.push(`Test sırasında hızlı boşaldı (dakikada %${olcum.dakikada})`);
      if(olcum.dongu > 800) notes.push(`Döngü sayısı yüksek (${olcum.dongu})`);
      let durum;
      if(isNaN(pct)) durum = warn==="var" ? "bozuk" : "test_edilemedi";
      else if(pct>=85) durum = "saglam";
      else if(pct>=80) durum = "supheli";
      else durum = "bozuk";
      if(!isNaN(pct) && pct<80) notes.unshift(`Sağlık %${pct}: değişim gerekebilir`);
      else if(!isNaN(pct) && pct<85) notes.unshift(`Sağlık %${pct}: yıpranmaya başlamış`);
      if(warn==="var") durum = "bozuk";
      else if(notes.length && durum==="saglam") durum = "supheli";
      return { durum, olcum, not: notes.join(" · ") };
    }
  });

  Tests.add({
    id:"sarj", ad:"Şarj girişi", grup:"Güç", agirlik:3, kind:["phone","pc"],
    when:(info, kind)=> kind==="phone" || !!navigator.getBattery,
    async run(ctx){
      let b = null;
      try{ if(navigator.getBattery) b = await navigator.getBattery(); }catch(e){}
      if(ctx.kind==="pc" && b && b.charging && b.level===1 && b.chargingTime===0){
        const lap = await ctx.ask("Bu bir dizüstü mü?", [{label:"Evet, dizüstü", value:true},{label:"Hayır, masaüstü", value:false}]);
        if(!lap) return { durum:"bilgi", not:"Masaüstü bilgisayar (pil yok)." };
      }
      const olcum = {};
      if(b){
        ctx.instr("Şarj kablosunu <b>tak</b>. Takılıysa önce çıkar, sonra tak.");
        const st = ctx.add(el("p",{class:"big"}, b.charging ? "⚡ şarjda" : "🔌 bekleniyor"));
        const waitFor = (want, ms)=> new Promise(res=>{
          if(b.charging===want) return res(true);
          const f = ()=>{ if(b.charging===want){ b.removeEventListener("chargingchange", f); clearTimeout(t); res(true); } };
          b.addEventListener("chargingchange", f);
          const t = setTimeout(()=>{ b.removeEventListener("chargingchange", f); res(false); }, ms);
          ctx.cleanup(()=>{ b.removeEventListener("chargingchange", f); clearTimeout(t); });
        });
        if(b.charging){ ctx.instr("Şu an şarjda. Kabloyu <b>çıkar</b>…"); await waitFor(false, 45000); st.textContent = "çıkarıldı, şimdi tak"; }
        const plugged = await waitFor(true, 60000);
        st.textContent = plugged ? "⚡ şarj algılandı" : "algılanmadı";
        olcum.algilandi = plugged;
        if(plugged){
          ctx.instr("Şimdi kabloyu fişin dibinden <b>hafifçe oynat</b> (5 sn). Şarj kesilirse yakalanacak.");
          let drops = 0; const f = ()=>{ if(!b.charging) drops++; };
          b.addEventListener("chargingchange", f); ctx.cleanup(()=>b.removeEventListener("chargingchange", f));
          await ctx.sleep(6000); b.removeEventListener("chargingchange", f);
          olcum.oynatinca_kesilme = drops;
          if(drops) return { durum:"supheli", olcum, not:`Kablo oynatınca şarj ${drops} kez kesildi (gevşek giriş).` };
          return { durum:"saglam", olcum };
        }
        const r = await ctx.ask("Şarj algılanmadı. Cihazın ekranında şarj simgesi çıktı mı?", [
          {label:"Çıktı, tarayıcı görmedi", value:"ok", cls:"ok"},
          {label:"Hayır, şarj olmuyor", value:"no", cls:"bad"},
          {label:"Kablo yanımda yok", value:"skip"}
        ]);
        if(r==="skip") return { durum:"test_edilemedi", olcum };
        return { durum: r==="ok" ? "saglam" : "bozuk", olcum, not: r==="no" ? "Şarj olmuyor" : "" };
      }
      // iPhone vb: Battery API yok → elle
      ctx.instr("Tarayıcı şarj durumunu göremiyor. Kabloyu tak: ekranda <b>şimşek / şarj sesi</b> geliyor mu? Sonra kabloyu girişte hafifçe oynat: şarj kesilip tekrar başlıyor mu?");
      const r = await ctx.ask("Sonuç?", [
        {label:"Şarj oluyor, oynatınca kesilmiyor", value:"ok", cls:"ok"},
        {label:"Oynatınca kesiliyor / gevşek", value:"gevsek", cls:"warn"},
        {label:"Hiç şarj olmuyor", value:"no", cls:"bad"},
        {label:"Kablo yanımda yok", value:"skip"}
      ]);
      const m = { ok:["saglam",""], gevsek:["supheli","Şarj girişi gevşek"], no:["bozuk","Şarj olmuyor"], skip:["test_edilemedi",""] };
      return { durum:m[r][0], olcum:{ elle:true }, not:m[r][1] };
    }
  });
})();
