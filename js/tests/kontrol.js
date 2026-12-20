// PC betiği adımı + elle kontrol listeleri
(function(){
  const { el, esc } = UI;

  Tests.add({
    id:"pc-betik", ad:"Donanım taraması (PC betiği)", grup:"Donanım taraması", agirlik:0, kind:["pc"],
    when:(info)=> info.platform==="Windows" || info.platform==="macOS",
    async run(ctx){
      const C = window.EK_CONFIG;
      const win = ctx.info.platform==="Windows";
      const cmd = win
        ? `& ([scriptblock]::Create((irm '${C.SITE}pc/kontrol.ps1'))) -Kod ${ctx.code}`
        : `curl -fsSL ${C.SITE}pc/kontrol.sh | bash -s -- ${ctx.code}`;
      ctx.instr("Tarayıcı disk sağlığını, pil yıpranmasını, seri numarasını ve arızalı aygıtları göremez. Bunları küçük bir betik okur ve bu rapora ekler.");
      const steps = win
        ? `<ol class="small"><li><b>Başlat</b> düğmesine sağ tıkla › <b>Terminal (Yönetici)</b> ya da <b>Windows PowerShell (Yönetici)</b>.</li><li>Aşağıdaki komutu kopyala, pencereye yapıştır (sağ tık), <b>Enter</b>.</li><li>Bitince bu sayfa sonucu kendiliğinden gösterir.</li></ol>`
        : `<ol class="small"><li><b>Terminal</b>'i aç (Spotlight: ⌘ + Boşluk › “Terminal”).</li><li>Aşağıdaki komutu yapıştır, <b>Enter</b>.</li><li>Bitince bu sayfa sonucu kendiliğinden gösterir.</li></ol>`;
      ctx.add(el("div",{html:steps}));
      const pre = el("textarea",{class:"mono", readonly:true, rows:"3", style:{fontSize:"13px"}}); pre.value = cmd;
      const copy = el("button",{class:"btn accent block", onclick:async()=>{ try{ await navigator.clipboard.writeText(cmd); UI.toast("Kopyalandı ✓"); }catch(e){ pre.select(); document.execCommand("copy"); UI.toast("Kopyalandı ✓"); } }}, "Komutu kopyala");
      ctx.add(pre, el("div",{style:{marginTop:"10px"}}, copy));
      ctx.add(el("p",{class:"small"}, "Betik yalnız okur, hiçbir şeyi değiştirmez. Kaynağı: ", el("a",{href:C.SITE+(win?"pc/kontrol.ps1":"pc/kontrol.sh"), target:"_blank"}, win?"kontrol.ps1":"kontrol.sh"), ". Kişisel dosyalara bakmaz."));
      const status = ctx.add(el("p",{class:"mono"}, el("span",{class:"spinner"}), "  Betik bekleniyor · kod ", el("b",null,ctx.code)));
      const skip = el("button",{class:"btn ghost"}, "Betiksiz devam et");
      ctx.add(skip);
      let skipped = false; skip.onclick = ()=>{ skipped = true; };
      let scan = null, fails = 0;
      while(!scan && !skipped && !ctx.aborted){
        try{ scan = await DB.getScan(ctx.code); fails = 0; }catch(e){ fails++; if(fails===5) status.lastChild && (status.innerHTML = "Sunucuya ulaşılamıyor; betik sonucu sonra rapora eklenir."); }
        if(!scan) await ctx.sleep(3000);
      }
      if(!scan) return { durum:"test_edilemedi", not:"PC betiği çalıştırılmadı." };
      ctx.state.scan = scan;
      const rows = Report.scanRows(scan);
      ctx.clear();
      ctx.add(el("h3",null,"Tarama geldi ✓"));
      const list = el("div");
      rows.forEach(r=>list.append(el("div",{class:"ritem"}, el("span",{class:"t"},r.ad), UI.tag(r.durum), r.not ? el("span",{class:"m note"}, r.not) : null)));
      ctx.add(list);
      await ctx.button("Devam");
      return rows;
    }
  });

  // [id, soru, açıklama, kritik?, ağırlık]
  const PHONE = [
    ["kasa","Kasa ve çerçeve sağlam","Ezik, çatlak, eğilme, açılmış yapıştırma (ekran kenarında boşluk) yok.",0,2],
    ["cam","Ön cam ve arka cam sağlam","Çatlak, derin çizik, kılcal kırık yok. Kamera camları çatlak değil.",0,2],
    ["tuslar","Tüm fiziksel tuşlar çalışıyor","Güç, Ses +, Ses −" + "; iPhone'da sessiz anahtarı / Eylem düğmesi; varsa Kamera Denetimi.",0,2],
    ["ahize","Ahize: aramada karşı taraf net duyuluyor","Bir arama yap, telefonu kulağına götür.",0,2],
    ["yakinlik","Yakınlık sensörü","Arama sırasında telefonu kulağına götürünce ekran kararıyor.",0,1],
    ["biyometrik","Face ID / Touch ID / parmak izi çalışıyor","Kilitle ve yüzünle/parmağınla aç. iPhone'da Ayarlar › Face ID ve Parola'da ‘Face ID kullanılamıyor’ uyarısı olmamalı.",0,3],
    ["sim","SIM kart algılanıyor, şebeke ve arama var","Kendi SIM kartını tak, şebeke çubuklarını ve aramayı kontrol et.",0,3],
    ["imei","IMEI kayıtlı ve kutuyla aynı","*#06# ile çıkan IMEI kutu/fatura ile aynı olmalı ve e-Devlet ‘IMEI Sorgulama’da kayıtlı görünmeli.",1,4,"https://www.turkiye.gov.tr/imei-sorgulama"],
    ["hesap","Hesap kilidi yok (iCloud / Google)","iPhone: Ayarlar › en üstte Apple hesabı olmamalı, ‘Bul’ kapalı. Android: hesaplardan Google çıkışı yapılmış (FRP kilidi kalmaz).",1,5],
    ["parca","Orijinal parça (iPhone: Parça ve servis geçmişi)","iPhone: Ayarlar › Genel › Hakkında › ‘Parça ve servis geçmişi’nde ‘Bilinmeyen parça’ yazmamalı. Android: servis kaydı/faturayı sor.",0,3],
    ["su","Su teması belirtisi yok","SIM yuvasındaki sıvı göstergesi kırmızı değil; hoparlör/kamera içinde buğu, pas yok.",0,2],
    ["truetone","Otomatik parlaklık / True Tone çalışıyor","Denetim Merkezi'nde parlaklığa basılı tut; True Tone ve Night Shift görünmeli (ekran değişmiş iPhone'larda kaybolur).",0,1]
  ];
  const PC = [
    ["kasa","Kasa, menteşe ve ekran kapağı sağlam","Menteşe gevşek değil, kapakta çatlak/ezik yok, ekran açılırken titremiyor ya da kararmıyor.",0,2],
    ["portlar","USB / HDMI / kulaklık girişleri çalışıyor","Bir USB bellek ve kulaklık tak; her portu dene.",0,2],
    ["sarj-aleti","Şarj aleti orijinal ve sağlam","Kablosu yıpranmamış, adaptör aşırı ısınmıyor.",0,1],
    ["fan","Fan sesi normal","Açılışta ve yük altında tıkırtı, sürtünme sesi yok.",0,1],
    ["wifi-bt","Wi-Fi ve Bluetooth çalışıyor","Ağları görüyor, bağlanıyor; Bluetooth cihaz buluyor.",0,2],
    ["bios","BIOS / firmware şifresi yok","Açılışta BIOS'a girilebiliyor (F2/Del), şifre sormuyor. Mac: ‘Firmware parolası’ yok.",1,3],
    ["hesap","Hesap/kurum kilidi yok","Windows: işyeri hesabı/BitLocker kurtarma anahtarı sorunu yok. Mac: Apple hesabından çıkış yapılmış, ‘Bul’ kapalı.",1,4],
    ["fatura","Seri no faturadaki/kutudaki ile aynı","Betiğin okuduğu seri numarasını kasa altındaki etiket ve faturayla karşılaştır.",0,1]
  ];

  Tests.add({
    id:"kontrol", ad:"Elle kontrol listesi", grup:"Fiziksel ve hesap", agirlik:0, kind:["phone","pc"],
    async run(ctx){
      const list = ctx.kind==="phone" ? PHONE : PC;
      ctx.instr("Tarayıcının ölçemediği şeyleri sen kontrol et. Her satır için seç: <b>Tamam</b>, <b>Sorun var</b> ya da <b>Bakmadım</b>.");
      const ans = {};
      const ul = el("ul",{class:"cl"});
      list.forEach(([id,q,d,krit,w,link])=>{
        const tri = el("div",{class:"tri"});
        [["y","Tamam"],["n","Sorun var"],["s","Bakmadım"]].forEach(([v,l])=>{
          const b = el("button",{class:v, onclick:()=>{ ans[id]=v; tri.querySelectorAll("button").forEach(x=>x.classList.remove("sel")); b.classList.add("sel"); upd(); }}, l);
          tri.append(b);
        });
        ul.append(el("li",null, el("div",{class:"q"}, q, krit ? el("span",{class:"tag bozuk", style:{marginLeft:"8px"}},"kritik") : null), el("div",{class:"d", html: esc(d) + (link ? ` <a href="${link}" target="_blank" rel="noopener">Sorgula ↗</a>` : "")}), tri));
      });
      ctx.add(ul);
      const left = ctx.add(el("p",{class:"small mono"}));
      const upd = ()=>{ left.textContent = `${Object.keys(ans).length}/${list.length} işaretlendi`; };
      upd();
      await ctx.button("Listeyi tamamla");
      return list.map(([id,q,d,krit,w])=>{
        const a = ans[id] || "s";
        return { id:"kl_"+id, ad:q, agirlik:w, kritik: !!krit, durum: a==="y" ? "saglam" : (a==="n" ? (krit || w>=3 ? "bozuk" : "supheli") : "test_edilemedi"), not: a==="n" ? "Sorun bildirildi" : "" };
      });
    }
  });
})();
