#!/bin/bash
# Cihaz Ekspertiz - macOS donanim taramasi
# Yalnizca OKUR, hicbir ayari ya da dosyayi degistirmez. Kisisel dosyalara bakmaz.
# Kullanim (Terminal):
#   curl -fsSL https://beso1719.github.io/cihaz-ekspertiz/pc/kontrol.sh | bash -s -- ABC123

KOD=$(printf '%s' "${1:-}" | tr '[:lower:]' '[:upper:]' | tr -cd 'A-Z0-9' | cut -c1-6)
if [ ${#KOD} -ne 6 ]; then
  KOD=$(LC_ALL=C tr -dc 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789' </dev/urandom | head -c 6)
fi
URL='https://yvmumwftjceolgsmreeu.supabase.co/rest/v1/rpc/ek_attach_scan'
KEY='sb_publishable_ratbNabofJ1Fi66UwYwTcA_LgV6JAcV'

echo ""
echo "  CIHAZ EKSPERTIZ - donanim taramasi (yalnizca okur)"
echo ""

je() { printf '%s' "$1" | sed -e 's/\\/\\\\/g' -e 's/"/\\"/g' | tr -d '\n\r\t'; }
js() { if [ -z "$1" ]; then printf 'null'; else printf '"%s"' "$(je "$1")"; fi; }
jn() { if printf '%s' "$1" | grep -Eq '^[0-9]+$'; then printf '%s' "$1"; else printf 'null'; fi; }
val() { printf '%s\n' "$2" | grep -m1 "^ *$1:" | sed 's/^[^:]*: *//'; }

echo "  [1/4] Makine bilgisi..."
HW=$(system_profiler SPHardwareDataType 2>/dev/null)
MODEL=$(val "Model Name" "$HW")
KIMLIK=$(val "Model Identifier" "$HW")
CIP=$(val "Chip" "$HW"); [ -z "$CIP" ] && CIP=$(val "Processor Name" "$HW")
CEKIRDEK=$(val "Total Number of Cores" "$HW")
RAM=$(val "Memory" "$HW")
SERI=$(val "Serial Number (system)" "$HW")
AKTIV=$(val "Activation Lock Status" "$HW")
SURUM=$(sw_vers -productVersion 2>/dev/null)
GPU=$(system_profiler SPDisplaysDataType 2>/dev/null | grep -m1 "Chipset Model:" | sed 's/^[^:]*: *//')
RAMGB=$(printf '%s' "$RAM" | grep -Eo '^[0-9]+')

echo "  [2/4] Pil..."
PW=$(system_profiler SPPowerDataType 2>/dev/null)
DONGU=$(val "Cycle Count" "$PW")
DURUM=$(val "Condition" "$PW")
MAKS=$(val "Maximum Capacity" "$PW" | tr -cd '0-9')
if [ -z "$MAKS" ]; then
  DES=$(ioreg -r -c AppleSmartBattery 2>/dev/null | grep -m1 '"DesignCapacity"' | grep -Eo '[0-9]+$')
  FUL=$(ioreg -r -c AppleSmartBattery 2>/dev/null | grep -m1 '"AppleRawMaxCapacity"' | grep -Eo '[0-9]+$')
  [ -z "$FUL" ] && FUL=$(ioreg -r -c AppleSmartBattery 2>/dev/null | grep -m1 '"MaxCapacity"' | grep -Eo '[0-9]+$')
  if [ -n "$DES" ] && [ -n "$FUL" ] && [ "$DES" -gt 0 ] && [ "$FUL" -gt 100 ]; then MAKS=$(( FUL * 100 / DES )); fi
fi

echo "  [3/4] Disk..."
DISKLER=""
for d in $(diskutil list physical 2>/dev/null | grep -Eo '^/dev/disk[0-9]+' ); do
  INFO=$(diskutil info "$d" 2>/dev/null)
  AD=$(val "Device / Media Name" "$INFO")
  SMART=$(val "SMART Status" "$INFO")
  BOYUT=$(val "Disk Size" "$INFO" | grep -Eo '^[0-9.]+ [GT]B')
  SSD=$(val "Solid State" "$INFO")
  GB=$(printf '%s' "$BOYUT" | awk '{ if ($2=="TB") printf "%d", $1*1000; else printf "%d", $1 }')
  TUR="HDD"; [ "$SSD" = "Yes" ] && TUR="SSD"
  [ -n "$DISKLER" ] && DISKLER="$DISKLER,"
  DISKLER="$DISKLER{\"ad\":$(js "$AD"),\"tur\":\"$TUR\",\"boyut_gb\":$(jn "$GB"),\"smart\":$(js "$SMART")}"
done

echo "  [4/4] Kilit ve yonetim..."
MDM=$(profiles status -type enrollment 2>/dev/null | grep -m1 "MDM enrollment" | sed 's/^[^:]*: *//' | cut -d' ' -f1)

OZET="\"$(je "Apple $MODEL ($KIMLIK) - seri $SERI")\",\"$(je "$CIP, $RAM RAM, $GPU")\""
[ -n "$MAKS$DURUM" ] && OZET="$OZET,\"$(je "Pil: %$MAKS kapasite, $DONGU dongu, durum $DURUM")\""
for d in $(diskutil list physical 2>/dev/null | grep -Eo '^/dev/disk[0-9]+'); do
  S=$(val "SMART Status" "$(diskutil info "$d" 2>/dev/null)"); OZET="$OZET,\"$(je "Disk $d SMART: $S")\""
done
[ -n "$AKTIV" ] && OZET="$OZET,\"$(je "Aktivasyon kilidi: $AKTIV")\""
[ -n "$MDM" ] && OZET="$OZET,\"$(je "MDM kaydi: $MDM")\""

PIL="null"
if [ -n "$MAKS$DONGU$DURUM" ]; then
  PIL="{\"saglik_yuzde\":$(jn "$MAKS"),\"dongu\":$(jn "$DONGU"),\"durum\":$(js "$DURUM")}"
fi

DATA="{\"os\":\"macOS\",\"surum\":1,\"makine\":{\"uretici\":\"Apple\",\"model\":$(js "$MODEL ($KIMLIK)"),\"seri\":$(js "$SERI"),\"macos\":$(js "$SURUM")},\"cpu\":$(js "$CIP${CEKIRDEK:+ ($CEKIRDEK cekirdek)}"),\"ram\":{\"toplam_gb\":$(jn "$RAMGB")},\"gpu\":[{\"ad\":$(js "$GPU")}],\"diskler\":[$DISKLER],\"pil\":$PIL,\"aktivasyon_kilidi\":$(js "$AKTIV"),\"mdm\":$(js "$MDM"),\"ozet\":[$OZET]}"

echo ""
printf '%s\n' "$DATA" | tr ',' '\n' | grep -E '"(model|seri|saglik_yuzde|dongu|durum|smart|aktivasyon_kilidi|mdm)"' | sed 's/^/  /'
echo ""

if curl -fsS -m 30 -X POST "$URL" -H "apikey: $KEY" -H "Content-Type: application/json" --data-binary "{\"p_code\":\"$KOD\",\"p_data\":$DATA}" >/dev/null; then
  echo "  TAMAM. Sonuc gonderildi (kod $KOD). Tarayicidaki sayfaya donebilirsin."
else
  echo "  Gonderilemedi. Internet baglantisini kontrol edip tekrar calistir."
fi
echo ""
