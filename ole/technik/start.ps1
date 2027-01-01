# Startet Ole und Valv und öffnet beide im Browser.
param([switch]$Anhalten)
$ErrorActionPreference = 'Continue'
# So heißt das Programm und so fängt seine Adresse an. Muss zu NAME in leitung/lager.js passen
$Ole = 'Ole'; $Ort = 'ole'
$Host.UI.RawUI.WindowTitle = "$Ole und Valv"
try { [Console]::OutputEncoding = [Text.Encoding]::UTF8 } catch {}
Set-Location -LiteralPath $PSScriptRoot
function Sag($t){ Write-Host ''; Write-Host "  $t" }
function Ende($t){ Sag $t; Write-Host ''; Read-Host '  Drück Enter, um das Fenster zu schließen' | Out-Null; exit 1 }
function DockerWeg {
  if (Get-Command docker.exe -ErrorAction SilentlyContinue) { return 'docker' }
  foreach ($p in "$env:ProgramFiles\Docker\Docker\resources\bin\docker.exe", "$env:LOCALAPPDATA\Programs\DockerDesktop\resources\bin\docker.exe") { if (Test-Path $p) { $env:Path = (Split-Path $p) + ';' + $env:Path; return $p } }
}
function DockerDa { & docker info *> $null; return $LASTEXITCODE -eq 0 }
function DesktopWeg { foreach ($p in "$env:ProgramFiles\Docker\Docker\Docker Desktop.exe", "$env:LOCALAPPDATA\Programs\DockerDesktop\Docker Desktop.exe") { if (Test-Path $p) { return $p } } }

if ($Anhalten) {
  if (-not (DockerWeg) -or -not (DockerDa)) { Sag 'Es läuft gerade nichts.'; Start-Sleep 3; exit 0 }
  Sag "$Ole, Valv und deine Apps werden angehalten ..."
  # Zuerst die Leitung, damit sie nichts wieder startet
  & docker stop gnista-leitung *> $null
  $l = @(& docker ps -q --filter 'name=^smedja-' --filter 'name=^valv-' --filter 'name=^gnista-' --filter 'name=^buildx_buildkit_smedja')
  if ($l.Count) { & docker stop -t 60 $l *> $null }
  Sag 'Alles aus. Deine Daten bleiben da.'; Start-Sleep 4; exit 0
}

Write-Host ''; Write-Host "  $Ole und Valv" -ForegroundColor Yellow
if (-not (DockerWeg)) {
  Sag 'Auf diesem PC fehlt noch Docker Desktop. Das ist ein kostenloses Programm,'
  Write-Host "  in dem $Ole, Valv und deine Apps abgeschlossen vom Rest des PCs laufen."
  Write-Host '  Mit "ja" lädt Windows es herunter (gut 600 MB) und fragt dich um Erlaubnis.'
  Write-Host '  Du stimmst dabei auch den Nutzungsbedingungen von Docker zu:'
  Write-Host '  https://www.docker.com/legal/docker-subscription-service-agreement'
  Write-Host ''
  $a = Read-Host '  Docker Desktop jetzt installieren? (ja/nein)'
  if ($a.Trim().ToLower() -notin 'j', 'ja') { Ende 'In Ordnung, es wurde nichts geändert.' }
  & winget install --id Docker.DockerDesktop -e --source winget --accept-package-agreements --accept-source-agreements
  if ($LASTEXITCODE -ne 0 -and -not (DesktopWeg)) { Ende 'Die Installation hat nicht geklappt. Du kannst Docker Desktop auch selbst von https://www.docker.com/products/docker-desktop holen und danach wieder hier starten.' }
  Ende "Docker Desktop ist da. Starte jetzt den PC einmal neu und klick danach wieder auf `"$Ole und Valv starten`"."
}
if (-not (DockerDa)) {
  $d = DesktopWeg
  if ($d) { Sag 'Docker Desktop wird gestartet. Das dauert beim ersten Mal ein paar Minuten.'; Write-Host '  Fragt es nach einem Konto, kannst du das überspringen.'
    # Über den Explorer, damit Docker Desktop weiterläuft, wenn das Programm endet, aus dem dieses Fenster gestartet wurde
    & "$env:windir\explorer.exe" $d
    $n = 0; while (-not (Get-Process 'Docker Desktop' -ErrorAction SilentlyContinue) -and $n -lt 20) { Start-Sleep 1; $n++ }
    if ($n -ge 20) { Start-Process $d }
  }
  else { Sag 'Bitte öffne Docker Desktop.' }
  $n = 0; while (-not (DockerDa)) { Start-Sleep 3; $n += 3; Write-Host -NoNewline '.'; if ($n -ge 420) { Ende 'Docker Desktop ist noch nicht bereit. Schau in sein Fenster, ob es etwas von dir möchte, und starte dann nochmal.' } }
  Write-Host ''
}

# Eine freie Tür suchen. Einmal gewählt, bleibt sie, damit deine Adressen gleich bleiben
$datei = Join-Path $PSScriptRoot '.env'
$port = 0
if (Test-Path $datei) { $m = Select-String -LiteralPath $datei -Pattern '^PORT_AUSSEN=(\d+)'; if ($m) { $port = [int]$m.Matches[0].Groups[1].Value } }
$laeuft = @(& docker ps -q --filter 'name=^gnista-tor$').Count -gt 0
function Frei($p) { $s = $null; try { $s = [Net.Sockets.TcpListener]::new([Net.IPAddress]::Loopback, $p); $s.ExclusiveAddressUse = $true; $s.Start(); return $true } catch { return $false } finally { if ($s) { $s.Stop() } } }
if (-not $port) {
  foreach ($p in 80, 8180, 8280, 8380) { if ($laeuft -or (Frei $p)) { $port = $p; break } }
  if (-not $port) { Ende "Alle Türen, die $Ole nehmen könnte, sind von anderen Programmen belegt." }
  Set-Content -LiteralPath $datei -Value "PORT_AUSSEN=$port" -Encoding ascii
} elseif (-not $laeuft -and -not (Frei $port)) { Ende "Ein anderes Programm sitzt gerade auf dem Platz von $Ole (Nummer $port). Beende es und starte dann nochmal." }

New-Item -ItemType Directory -Force -Path (Join-Path $PSScriptRoot '..\Sicherungen') | Out-Null
Sag "$Ole und Valv werden gestartet."
$da = @(& docker image ls -q smedja-valv/leitung).Count -gt 0
if (-not $da) { Write-Host '  Beim ersten Mal werden etwa 2 GB geladen. Das dauert je nach Internet 5 bis 20 Minuten.' }
& docker compose up -d --build
# Direkt nach dem Start hat Docker manchmal noch kein Internet, deshalb ein zweiter Versuch
if ($LASTEXITCODE -ne 0) { Sag 'Das hat noch nicht geklappt. Ein zweiter Versuch in 20 Sekunden.'; Start-Sleep 20; & docker compose up -d --build }
if ($LASTEXITCODE -ne 0) {
  # Ohne Internet geht es mit dem weiter, was schon da ist
  if ($da) { Sag 'Neu bauen ging nicht, vielleicht fehlt das Internet. Es geht mit dem letzten Stand weiter.'; & docker compose up -d --no-build }
  if ($LASTEXITCODE -ne 0) { Ende 'Das Starten ging nicht. Mach ein Foto von diesem Fenster und schick es Claude.' }
}
$n = 0; while ((& docker inspect gnista-leitung -f '{{.State.Health.Status}}' 2>$null) -ne 'healthy') { Start-Sleep 1; $n++; if ($n -ge 120) { Ende "$Ole antwortet nicht. Mach ein Foto von diesem Fenster und schick es Claude." } }
$h = ''; if ($port -ne 80) { $h = ":$port" }
# Die Tür geht kurz nach der Leitung auf
$n = 0; do { $offen = $false; try { $r = [Net.HttpWebRequest]::Create("http://127.0.0.1$h/"); $r.Host = "$Ort.localhost$h"; $r.Timeout = 3000; $r.GetResponse().Close(); $offen = $true } catch { $x = $_.Exception; while ($x -and -not ($x -is [Net.WebException])) { $x = $x.InnerException }; if ($x -and $x.Response) { $offen = [int]$x.Response.StatusCode -eq 401 -or [int]$x.Response.StatusCode -eq 200 } }; if (-not $offen) { Start-Sleep 1; $n++ } } until ($offen -or $n -ge 60)
foreach ($p in $Ort, 'valv') {
  $k = (& docker exec gnista-leitung node karte.js | Out-String).Trim()
  if ($k) { Start-Process "http://$p.localhost$h/eintritt?karte=$k"; Start-Sleep 1 }
}
Sag 'Fertig. Beide Seiten sind jetzt in deinem Browser offen.'
Write-Host '  Dieses Fenster kannst du schließen, alles läuft weiter.'
Start-Sleep 6
