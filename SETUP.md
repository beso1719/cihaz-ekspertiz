# Cihaz Ekspertiz

İkinci el telefon / bilgisayar test uygulaması (PWA). Canlı: https://beso1719.github.io/cihaz-ekspertiz/
Yönetim paneli: https://beso1719.github.io/cihaz-ekspertiz/yonetim/

## Yapı
- Build yok, düz HTML/CSS/JS. `index.html` → `js/app.js` akışı; testler `js/tests/*.js` içinde `Tests.add({...})` ile kayıtlı (sıra = dosya + kayıt sırası).
- Test sonucu: `{durum: saglam|supheli|bozuk|test_edilemedi|bilgi, olcum, not, agirlik, kritik}`; dizi dönerse her biri raporda ayrı satır.
- Puan ve rapor çizimi `js/report.js` (PC betiği verisi `scanRows` ile satıra çevrilir).
- Sunucu: Supabase `yvmumwftjceolgsmreeu`, yalnız RPC'ler (`ek_*`), tablolar RLS ile kapalı. Telegram bildirimi veritabanı tetikleyicisinden (pg_net).
- PC betikleri: `pc/kontrol.ps1` (Windows), `pc/kontrol.sh` (macOS). Rapor ekranındaki 6 haneli fiş kodu ile rapora bağlanır.

## Kurulum (bir kez)
1. Supabase panelinde proje duraklamışsa **Restore**.
2. SQL Editor: `supabase/schema.sql` çalıştır, sonra `supabase/secrets.sql` (git'te yok: Telegram token, chat id, yönetici şifresi hash'i).

## Güncelleme
`git add -A; git commit -m "..."; git push` → ~1 dk içinde yayında. Önbellek için `sw.js` içindeki `CACHE` sürümünü artır.

## Yerel deneme
`python -m http.server 8765` → http://localhost:8765 (kamera/mikrofon localhost'ta da çalışır).
