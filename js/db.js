// Supabase RPC istemcisi (supabase-js yok, doğrudan fetch) + çevrimdışı kuyruk
(function(){
  const C = window.EK_CONFIG;
  const QKEY = "ek_queue";

  async function rpc(name, args, {retries=2, timeout=15000}={}){
    let lastErr;
    for(let i=0;i<=retries;i++){
      const ctl = new AbortController();
      const t = setTimeout(()=>ctl.abort(), timeout);
      try{
        const r = await fetch(C.SUPABASE_URL + "/rest/v1/rpc/" + name, {
          method:"POST", signal:ctl.signal,
          headers:{ "apikey":C.SUPABASE_KEY, "Content-Type":"application/json" },
          body: JSON.stringify(args||{})
        });
        clearTimeout(t);
        const txt = await r.text();
        let data = null; try{ data = txt ? JSON.parse(txt) : null; }catch(e){ data = txt; }
        if(!r.ok){
          const msg = (data && (data.message||data.hint)) || ("HTTP "+r.status);
          const err = new Error(msg); err.status = r.status;
          if(r.status>=400 && r.status<500) throw err;   // istemci hatası: tekrar deneme
          lastErr = err;
        } else return data;
      }catch(e){
        clearTimeout(t);
        if(e.status>=400 && e.status<500) throw e;
        lastErr = e;
      }
      await new Promise(r=>setTimeout(r, 800*(i+1)));
    }
    throw lastErr || new Error("Bağlantı yok");
  }

  function queue(){ try{ return JSON.parse(localStorage.getItem(QKEY)||"[]"); }catch(e){ return []; } }
  function setQueue(q){ localStorage.setItem(QKEY, JSON.stringify(q.slice(-10))); }

  async function submitReport(report){
    try{
      const res = await rpc("ek_submit_report", { p: report });
      return { ok:true, share_id: res && res.share_id, id: res && res.id };
    }catch(e){
      if(e.status>=400 && e.status<500) return { ok:false, error:e.message };
      const q = queue(); q.push(report); setQueue(q);
      return { ok:false, queued:true, error:e.message };
    }
  }

  async function flush(){
    const q = queue(); if(!q.length) return 0;
    const rest = []; let sent = 0;
    for(const rep of q){
      try{ await rpc("ek_submit_report", { p: rep }, {retries:0}); sent++; }
      catch(e){ if(!(e.status>=400 && e.status<500)) rest.push(rep); }
    }
    setQueue(rest); return sent;
  }

  function noErr(r){ if(r && r.error) { const e = new Error(r.error); e.status = 403; throw e; } return r; }

  window.DB = {
    rpc, submitReport, flush, queued:()=>queue().length,
    getReport: (share)=>rpc("ek_get_report", { p_share: share }),
    getScan: (code)=>rpc("ek_get_scan", { p_code: code }, {retries:0, timeout:8000}),
    adminList: (pin, limit)=>rpc("ek_admin_list", { p_pin: pin, p_limit: limit||300 }).then(noErr),
    adminGet: (pin, id)=>rpc("ek_admin_get", { p_pin: pin, p_id: id }).then(noErr)
  };
  window.addEventListener("online", ()=>flush());
})();
