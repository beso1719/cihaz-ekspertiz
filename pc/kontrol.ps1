# Cihaz Ekspertiz - Windows donanim taramasi
# Yalnizca OKUR, hicbir ayari ya da dosyayi degistirmez. Kisisel dosyalara bakmaz.
# Kullanim (Yonetici PowerShell):
#   & ([scriptblock]::Create((irm 'https://beso1719.github.io/cihaz-ekspertiz/pc/kontrol.ps1'))) -Kod ABC123
param([string]$Kod = "", [switch]$Gonderme)

$ErrorActionPreference = 'SilentlyContinue'
try { [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12 } catch {}
$URL = 'https://yvmumwftjceolgsmreeu.supabase.co/rest/v1/rpc/ek_attach_scan'
$KEY = 'sb_publishable_ratbNabofJ1Fi66UwYwTcA_LgV6JAcV'

function Yaz([string]$m, [string]$c = 'Gray') { Write-Host $m -ForegroundColor $c }
function Str($v) { if ($null -eq $v) { return $null }; $s = "$v".Trim(); if ($s -eq '') { return $null }; return $s }

Yaz ""
Yaz "  CIHAZ EKSPERTIZ - donanim taramasi" Cyan
Yaz "  (yalnizca okur, hicbir seyi degistirmez)" DarkGray
Yaz ""

if (-not $Kod) {
  $ch = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
  $Kod = -join (1..6 | ForEach-Object { $ch[(Get-Random -Maximum $ch.Length)] })
}
$Kod = $Kod.ToUpper().Trim()

$admin = ([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)
if (-not $admin) { Yaz "  ! Yonetici olarak calismiyor: disk asinmasi ve sicakligi okunamayabilir." Yellow }

Yaz "  [1/7] Makine bilgisi..."
$cs   = Get-CimInstance Win32_ComputerSystem
$bios = Get-CimInstance Win32_BIOS
$prod = Get-CimInstance Win32_ComputerSystemProduct
$os   = Get-CimInstance Win32_OperatingSystem
$cpu  = Get-CimInstance Win32_Processor | Select-Object -First 1
$encl = Get-CimInstance Win32_SystemEnclosure | Select-Object -First 1

$model = Str $cs.Model
$ver = Str $prod.Version
if ($ver -and $ver -notmatch '^(None|System Version|To be filled|Default string|0+|1\.0)$' -and ("$($cs.Manufacturer)" -match 'LENOVO')) { $model = "$ver ($model)" }
$tip = 'Masaustu'
if ($encl.ChassisTypes) { if (@(8,9,10,11,12,14,18,21,30,31,32) -contains [int]$encl.ChassisTypes[0]) { $tip = 'Dizustu' } }

$makine = [ordered]@{
  uretici = Str $cs.Manufacturer
  model   = $model
  tip     = $tip
  seri    = Str $bios.SerialNumber
  bios    = Str $bios.SMBIOSBIOSVersion
}
$cpuAd = "$(Str $cpu.Name) ($($cpu.NumberOfCores) cekirdek / $($cpu.NumberOfLogicalProcessors) is parcacigi)"

Yaz "  [2/7] Bellek ve ekran karti..."
$mem = @(Get-CimInstance Win32_PhysicalMemory)
$modlar = @()
foreach ($m in $mem) {
  $hz = $m.ConfiguredClockSpeed; if (-not $hz) { $hz = $m.Speed }
  $modlar += [ordered]@{ gb = [math]::Round($m.Capacity / 1GB); hiz_mhz = $hz; uretici = Str $m.Manufacturer; yuva = Str $m.DeviceLocator; parca = Str $m.PartNumber }
}
$ramTop = [math]::Round((($mem | Measure-Object Capacity -Sum).Sum) / 1GB)
if (-not $ramTop) { $ramTop = [math]::Round($cs.TotalPhysicalMemory / 1GB) }

$vram = @{}
Get-ItemProperty 'HKLM:\SYSTEM\ControlSet001\Control\Class\{4d36e968-e325-11ce-bfc1-08002be10318}\0*' | ForEach-Object {
  $q = $_.'HardwareInformation.qwMemorySize'
  if ($q -and $_.DriverDesc) { $vram[$_.DriverDesc] = [math]::Round([double]$q / 1GB, 1) }
}
$gpular = @()
$vc = @(Get-CimInstance Win32_VideoController)
$pci = @($vc | Where-Object { "$($_.PNPDeviceID)" -like 'PCI\*' })
if ($pci.Count) { $vc = $pci }
foreach ($g in $vc) {
  $v = $vram[$g.Name]; if (-not $v -and $g.AdapterRAM) { $v = [math]::Round($g.AdapterRAM / 1GB, 1) }
  $gpular += [ordered]@{ ad = Str $g.Name; vram_gb = $v; surucu = Str $g.DriverVersion; durum = Str $g.Status }
}

Yaz "  [3/7] Disk sagligi..."
$diskler = @()
foreach ($d in @(Get-PhysicalDisk)) {
  $rc = $null; try { $rc = $d | Get-StorageReliabilityCounter -ErrorAction Stop } catch {}
  $diskler += [ordered]@{
    ad = Str $d.FriendlyName
    tur = Str "$($d.MediaType)"
    baglanti = Str "$($d.BusType)"
    boyut_gb = [math]::Round($d.Size / 1GB)
    saglik = Str "$($d.HealthStatus)"
    durum = Str "$($d.OperationalStatus)"
    asinma = $rc.Wear
    sicaklik = $rc.Temperature
    calisma_saat = $rc.PowerOnHours
    okuma_hata = $rc.ReadErrorsUncorrected
    yazma_hata = $rc.WriteErrorsUncorrected
  }
}
$smartAriza = @(Get-CimInstance -Namespace root\wmi -ClassName MSStorageDriver_FailurePredictStatus | Where-Object { $_.PredictFailure }).Count

Yaz "  [4/7] Pil..."
$pil = $null
if (Get-CimInstance Win32_Battery) {
  $xmlYol = Join-Path $env:TEMP ("ek_pil_" + $Kod + ".xml")
  powercfg /batteryreport /xml /output "$xmlYol" | Out-Null
  if (Test-Path $xmlYol) {
    try {
      [xml]$x = Get-Content $xmlYol -Raw
      $b = @($x.BatteryReport.Batteries.Battery)[0]
      $tas = [double]$b.DesignCapacity; $tam = [double]$b.FullChargeCapacity
      $pil = [ordered]@{ tasarim_mwh = $tas; tam_mwh = $tam; dongu = $(if ("$($b.CycleCount)" -match '^[1-9]\d*$') { [int]$b.CycleCount } else { $null }); uretici = Str $b.Manufacturer; kimlik = Str $b.Id }
      if ($tas -gt 0) { $pil.saglik_yuzde = [math]::Round($tam / $tas * 100) }
    } catch {}
    Remove-Item $xmlYol -Force
  }
  if (-not $pil) {
    $bs = Get-CimInstance -Namespace root\wmi -ClassName BatteryStaticData | Select-Object -First 1
    $bf = Get-CimInstance -Namespace root\wmi -ClassName BatteryFullChargedCapacity | Select-Object -First 1
    $bc = Get-CimInstance -Namespace root\wmi -ClassName BatteryCycleCount | Select-Object -First 1
    if ($bs.DesignedCapacity -and $bf.FullChargedCapacity) {
      $pil = [ordered]@{ tasarim_mwh = $bs.DesignedCapacity; tam_mwh = $bf.FullChargedCapacity; dongu = $bc.CycleCount; saglik_yuzde = [math]::Round($bf.FullChargedCapacity / $bs.DesignedCapacity * 100) }
    }
  }
}

Yaz "  [5/7] Windows lisansi..."
$lis = Get-CimInstance SoftwareLicensingProduct -Filter "PartialProductKey IS NOT NULL AND Name LIKE 'Windows%'" | Where-Object { $_.LicenseStatus -eq 1 } | Select-Object -First 1
$windows = [ordered]@{ surum = "$(Str $os.Caption) (derleme $($os.BuildNumber))"; aktif = [bool]$lis; kurulum = $(if ($os.InstallDate) { $os.InstallDate.ToString('yyyy-MM-dd') } else { $null }) }

Yaz "  [6/7] Aygit yoneticisi..."
$hatali = @()
foreach ($p in @(Get-CimInstance Win32_PnPEntity | Where-Object { $_.ConfigManagerErrorCode -and @(0,22,45) -notcontains [int]$_.ConfigManagerErrorCode })) {
  $hatali += [ordered]@{ ad = Str $p.Name; kod = [int]$p.ConfigManagerErrorCode; sinif = Str $p.PNPClass }
}

Yaz "  [7/7] Donanim hata kayitlari (30 gun)..."
$bas = (Get-Date).AddDays(-30)
$wev = @(Get-WinEvent -FilterHashtable @{ LogName = 'System'; ProviderName = 'Microsoft-Windows-WHEA-Logger'; StartTime = $bas } -MaxEvents 1000)
$whea = @($wev | Where-Object { $_.Level -le 2 }).Count          # kritik / hata (makine denetimi, duzeltilemeyen)
$wheaDuz = @($wev | Where-Object { $_.Level -ge 3 }).Count       # duzeltilmis uyarilar (cogu zararsiz PCIe)
$kapanma = @(Get-WinEvent -FilterHashtable @{ LogName = 'System'; ProviderName = 'Microsoft-Windows-Kernel-Power'; Id = 41; StartTime = $bas } -MaxEvents 500).Count

# ---- ozet (Telegram ve konsol icin) ----
$ozet = @()
$ozet += "$($makine.uretici) $($makine.model) - $tip - seri $($makine.seri)"
$ozet += "$cpuAd, $ramTop GB RAM, " + (($gpular | ForEach-Object { $_.ad }) -join ' + ')
foreach ($d in $diskler) {
  $s = "Disk $($d.ad) $($d.boyut_gb) GB: $($d.saglik)"
  if ($null -ne $d.asinma) { $s += ", asinma %$($d.asinma)" }
  if ($null -ne $d.calisma_saat) { $s += ", $($d.calisma_saat) saat" }
  $ozet += $s
}
if ($smartAriza -gt 0) { $ozet += "SMART ARIZA TAHMINI: $smartAriza disk" }
if ($pil) { $ozet += "Pil: %$($pil.saglik_yuzde) kapasite" + $(if ($null -ne $pil.dongu) { ", $($pil.dongu) dongu" } else { '' }) } elseif ($tip -eq 'Dizustu') { $ozet += "Pil okunamadi / yok" }
$ozet += "Windows: " + $(if ($windows.aktif) { 'etkin' } else { 'ETKIN DEGIL' })
if ($hatali.Count) { $ozet += "Hatali aygit: " + (($hatali | Select-Object -First 4 | ForEach-Object { $_.ad }) -join ', ') }
if ($whea) { $ozet += "WHEA donanim HATASI: $whea" }
if ($wheaDuz) { $ozet += "Duzeltilmis donanim uyarisi (PCIe vb.): $wheaDuz" }
if ($kapanma) { $ozet += "Beklenmedik kapanma: $kapanma" }

$data = [ordered]@{
  os = 'Windows'
  surum = 1
  makine = $makine
  cpu = $cpuAd
  ram = [ordered]@{ toplam_gb = $ramTop; moduller = $modlar }
  gpu = $gpular
  diskler = $diskler
  smart_ariza_tahmini = $smartAriza
  pil = $pil
  windows = $windows
  hatali_aygitlar = $hatali
  whea_30g = $whea
  whea_duzeltilen_30g = $wheaDuz
  beklenmedik_kapanma_30g = $kapanma
  yonetici = $admin
  tarih = (Get-Date).ToString('s')
  ozet = $ozet
}

Yaz ""
foreach ($l in $ozet) { Yaz "  - $l" White }
Yaz ""

if ($Gonderme) { $data | ConvertTo-Json -Depth 8; return }

$body = @{ p_code = $Kod; p_data = $data } | ConvertTo-Json -Depth 8 -Compress
try {
  $r = Invoke-RestMethod -Method Post -Uri $URL -Headers @{ apikey = $KEY } -ContentType 'application/json; charset=utf-8' -Body ([Text.Encoding]::UTF8.GetBytes($body)) -TimeoutSec 30
  Yaz "  TAMAM. Sonuc gonderildi (kod $Kod). Tarayicidaki sayfaya donebilirsin." Green
} catch {
  Yaz "  Gonderilemedi: $($_.Exception.Message)" Red
  Yaz "  Internet baglantisini kontrol edip komutu tekrar calistir." Yellow
}
Yaz ""
