// Küçük DOM yardımcıları
(function(){
  function el(tag, attrs, ...kids){
    const n = document.createElement(tag);
    if(attrs) for(const [k,v] of Object.entries(attrs)){
      if(v==null || v===false) continue;
      if(k==="class") n.className = v;
      else if(k==="html") n.innerHTML = v;
      else if(k==="style" && typeof v==="object") Object.assign(n.style, v);
      else if(k.startsWith("on") && typeof v==="function") n.addEventListener(k.slice(2), v);
      else n.setAttribute(k, v===true ? "" : v);
    }
    for(const k of kids.flat()){
      if(k==null || k===false) continue;
      n.append(k instanceof Node ? k : document.createTextNode(String(k)));
    }
    return n;
  }
  const esc = s => String(s==null?"":s).replace(/[&<>"']/g, c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  const sleep = ms => new Promise(r=>setTimeout(r, ms));

  let toastEl, toastT;
  function toast(text, ms=1600){
    if(!toastEl){ toastEl = el("div",{class:"toast",role:"status"}); document.body.append(toastEl); }
    toastEl.innerHTML = text;
    toastEl.classList.add("on");
    clearTimeout(toastT); toastT = setTimeout(()=>toastEl.classList.remove("on"), ms);
  }

  const DURUM = {
    saglam:{ad:"Sağlam", c:"var(--ok)"},
    supheli:{ad:"Şüpheli", c:"var(--warn)"},
    bozuk:{ad:"Bozuk", c:"var(--bad)"},
    test_edilemedi:{ad:"Test edilmedi", c:"var(--na)"},
    bilgi:{ad:"Bilgi", c:"var(--info)"}
  };
  const tag = d => el("span",{class:"tag "+d}, (DURUM[d]||DURUM.test_edilemedi).ad);

  function code6(){
    const a = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // karışan harfler yok
    const b = new Uint8Array(6); crypto.getRandomValues(b);
    return Array.from(b, x=>a[x % a.length]).join("");
  }
  function uuid(){
    if(crypto.randomUUID) return crypto.randomUUID();
    const b = new Uint8Array(16); crypto.getRandomValues(b);
    b[6]=(b[6]&15)|64; b[8]=(b[8]&63)|128;
    const h=[...b].map(x=>x.toString(16).padStart(2,"0")).join("");
    return `${h.slice(0,8)}-${h.slice(8,12)}-${h.slice(12,16)}-${h.slice(16,20)}-${h.slice(20)}`;
  }
  function fmtDate(iso){
    try{ return new Date(iso).toLocaleString("tr-TR",{day:"2-digit",month:"short",year:"numeric",hour:"2-digit",minute:"2-digit"}); }
    catch(e){ return iso; }
  }
  async function fullscreen(on){
    try{
      if(on && document.documentElement.requestFullscreen && !document.fullscreenElement) await document.documentElement.requestFullscreen({navigationUI:"hide"});
      if(!on && document.fullscreenElement) await document.exitFullscreen();
    }catch(e){}
  }

  const ICON = {
    phone:'<svg viewBox="0 0 40 40" fill="none" stroke="currentColor" stroke-width="2.4"><rect x="11" y="3" width="18" height="34" rx="4"/><path d="M17 7h6"/><circle cx="20" cy="32" r="1.3" fill="currentColor"/></svg>',
    pc:'<svg viewBox="0 0 40 40" fill="none" stroke="currentColor" stroke-width="2.4"><rect x="6" y="8" width="28" height="18" rx="2"/><path d="M2 31h36l-3 3H5z"/></svg>',
    logo:'<svg viewBox="0 0 32 32" fill="none"><rect x="2" y="2" width="28" height="28" rx="5" fill="#17140f"/><path d="M9 16.5l4.5 4.5L23 11" stroke="#ff5b1f" stroke-width="3.6" stroke-linecap="square"/></svg>'
  };

  window.UI = { el, esc, sleep, toast, tag, DURUM, code6, uuid, fmtDate, fullscreen, ICON };
})();
