// Cihaz tanıma ve bilgi toplama
(function(){
  const ua = navigator.userAgent;
  const isIPad = /iPad/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
  const isIOS = /iPhone|iPod/.test(ua) && !isIPad;
  const isAndroid = /Android/.test(ua);
  const uaMobile = navigator.userAgentData ? navigator.userAgentData.mobile : /Mobi/.test(ua);

  function platform(){
    if(isIOS) return "iOS";
    if(isIPad) return "iPadOS";
    if(isAndroid) return "Android";
    if(/CrOS/.test(ua)) return "ChromeOS";
    if(/Windows/.test(ua)) return "Windows";
    if(/Macintosh|Mac OS X/.test(ua)) return "macOS";
    if(/Linux/.test(ua)) return "Linux";
    return "Bilinmiyor";
  }
  function browser(){
    if(/Edg\//.test(ua)) return "Edge";
    if(/OPR\//.test(ua)) return "Opera";
    if(/SamsungBrowser/.test(ua)) return "Samsung Internet";
    if(/CriOS/.test(ua)) return "Chrome (iOS)";
    if(/FxiOS|Firefox/.test(ua)) return "Firefox";
    if(/Chrome\//.test(ua)) return "Chrome";
    if(/Safari\//.test(ua)) return "Safari";
    return "Diğer";
  }

  // iPhone: CSS piksel boyutu + DPR → olası modeller (kullanıcı onaylar)
  const IPHONES = [
    [320,568,2,"iPhone 5s / SE (1. nesil)"],
    [375,667,2,"iPhone 6 / 6s / 7 / 8 / SE (2. ve 3. nesil)"],
    [414,736,3,"iPhone 6 Plus / 6s Plus / 7 Plus / 8 Plus"],
    [375,812,3,"iPhone X / XS / 11 Pro / 12 mini / 13 mini"],
    [414,896,2,"iPhone XR / 11"],
    [414,896,3,"iPhone XS Max / 11 Pro Max"],
    [390,844,3,"iPhone 12 / 12 Pro / 13 / 13 Pro / 14 / 16e"],
    [428,926,3,"iPhone 12 Pro Max / 13 Pro Max / 14 Plus"],
    [393,852,3,"iPhone 14 Pro / 15 / 15 Pro / 16"],
    [430,932,3,"iPhone 14 Pro Max / 15 Plus / 15 Pro Max / 16 Plus"],
    [402,874,3,"iPhone 16 Pro / 17 / 17 Pro"],
    [420,912,3,"iPhone Air"],
    [440,956,3,"iPhone 16 Pro Max / 17 Pro Max"]
  ];
  const IPHONE_MODELS = ["iPhone SE (2. nesil)","iPhone SE (3. nesil)","iPhone 8","iPhone 8 Plus","iPhone X","iPhone XR","iPhone XS","iPhone XS Max",
    "iPhone 11","iPhone 11 Pro","iPhone 11 Pro Max","iPhone 12 mini","iPhone 12","iPhone 12 Pro","iPhone 12 Pro Max",
    "iPhone 13 mini","iPhone 13","iPhone 13 Pro","iPhone 13 Pro Max","iPhone 14","iPhone 14 Plus","iPhone 14 Pro","iPhone 14 Pro Max",
    "iPhone 15","iPhone 15 Plus","iPhone 15 Pro","iPhone 15 Pro Max","iPhone 16e","iPhone 16","iPhone 16 Plus","iPhone 16 Pro","iPhone 16 Pro Max",
    "iPhone 17","iPhone Air","iPhone 17 Pro","iPhone 17 Pro Max"];

  function iphoneGuess(){
    const w = Math.min(screen.width, screen.height), h = Math.max(screen.width, screen.height), d = Math.round(devicePixelRatio);
    const m = IPHONES.find(x=>x[0]===w && x[1]===h && x[2]===d);
    return m ? m[3] : null;
  }

  function gpu(){
    try{
      const c = document.createElement("canvas");
      const gl = c.getContext("webgl2") || c.getContext("webgl");
      if(!gl) return { ad:"WebGL yok" };
      const ext = gl.getExtension("WEBGL_debug_renderer_info");
      const ad = ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER);
      const vendor = ext ? gl.getParameter(ext.UNMASKED_VENDOR_WEBGL) : gl.getParameter(gl.VENDOR);
      let n = String(ad||"").replace(/\s*\(0x[0-9a-f]+\)/ig,"").replace(/^ANGLE \((.*)\)$/,"$1");
      n = n.replace(/\s*(Direct3D|OpenGL|Vulkan|Metal).*$/i,"").replace(/,\s*$/,"");
      const parts = n.split(/,\s*/); if(parts.length>1 && parts[1].toLowerCase().includes(parts[0].toLowerCase().split(" ")[0])) n = parts.slice(1).join(", ");
      const res = { ad: n.trim(), uretici: vendor, webgl2: !!c.getContext("webgl2") };
      const lose = gl.getExtension("WEBGL_lose_context"); if(lose) lose.loseContext();
      return res;
    }catch(e){ return { ad:"okunamadı" }; }
  }

  async function collect(){
    const info = {
      platform: platform(),
      tarayici: browser(),
      ua: ua.slice(0, 400),
      ekran: { css: `${screen.width}×${screen.height}`, dpr: devicePixelRatio, fiziksel: `${Math.round(screen.width*devicePixelRatio)}×${Math.round(screen.height*devicePixelRatio)}`, renk_derinligi: screen.colorDepth },
      cekirdek: navigator.hardwareConcurrency || null,
      ram_gb: navigator.deviceMemory || null,
      dokunma_noktasi: navigator.maxTouchPoints || 0,
      gpu: gpu(),
      dil: navigator.language,
      saat_dilimi: (Intl.DateTimeFormat().resolvedOptions().timeZone)||null,
      hdr: matchMedia("(dynamic-range: high)").matches,
      genis_renk: matchMedia("(color-gamut: p3)").matches,
      biyometrik_kullanilabilir: null,
      model_tahmin: null, model_kodu: null, os_surum: null
    };
    if(navigator.userAgentData && navigator.userAgentData.getHighEntropyValues){
      try{
        const h = await navigator.userAgentData.getHighEntropyValues(["model","platformVersion","architecture","bitness"]);
        if(h.model) info.model_kodu = h.model;
        if(h.platformVersion){
          info.os_surum = h.platformVersion;
          if(info.platform==="Windows"){ const maj = parseInt(h.platformVersion); info.os_surum = maj>=13 ? "Windows 11" : (maj>0 ? "Windows 10" : h.platformVersion); }
        }
        if(h.architecture) info.mimari = h.architecture + (h.bitness? "-"+h.bitness : "");
      }catch(e){}
    }
    if(!info.os_surum){
      const m = ua.match(/OS (\d+[_\d]*) like Mac/) || ua.match(/Android ([\d.]+)/) || ua.match(/Mac OS X ([\d_]+)/);
      if(m) info.os_surum = m[1].replace(/_/g,".");
    }
    if(isIOS) info.model_tahmin = iphoneGuess();
    else if(isIPad) info.model_tahmin = "iPad";
    else if(info.model_kodu) info.model_tahmin = info.model_kodu;
    try{
      if(window.PublicKeyCredential && PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable)
        info.biyometrik_kullanilabilir = await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable();
    }catch(e){}
    try{
      if(navigator.storage && navigator.storage.estimate){
        const s = await navigator.storage.estimate();
        if(s.quota) info.depolama_kota_gb = +(s.quota/1e9).toFixed(1);
      }
    }catch(e){}
    try{
      if(navigator.getBattery){ const b = await navigator.getBattery(); info.pil_baslangic = { seviye: Math.round(b.level*100), sarjda: b.charging, t: Date.now() }; }
    }catch(e){}
    return info;
  }

  window.Device = {
    isIOS, isIPad, isAndroid, isApple: isIOS||isIPad, platform, browser,
    defaultKind: (isIOS||isIPad||isAndroid||uaMobile) ? "phone" : "pc",
    hasTouch: navigator.maxTouchPoints > 0,
    collect, IPHONE_MODELS, iphoneGuess
  };
})();
