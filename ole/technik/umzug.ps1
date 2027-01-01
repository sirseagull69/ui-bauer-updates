# Packt Ole, Valv, alle Apps und Datenbanken in eine Datei für den Server. Auf diesem PC wird nichts gelöscht.
$ErrorActionPreference = 'Continue'
$Host.UI.RawUI.WindowTitle = 'Ole und Valv für den Umzug einpacken'
try { [Console]::OutputEncoding = [Text.Encoding]::UTF8 } catch {}
Set-Location -LiteralPath $PSScriptRoot
function Sag($t){ Write-Host ''; Write-Host "  $t" }
function Ende($t, $c = 1){ Sag $t; Write-Host ''; if (-not $env:OLE_OHNE_FRAGE) { Read-Host '  Drück Enter, um das Fenster zu schließen' | Out-Null }; exit $c }
function Leitung($weg){ & docker exec gnista-leitung node -e "require('http').request({host:'127.0.0.1',port:8080,path:'/umzug/$weg',method:'POST'},r=>{let t='';r.on('data',d=>t+=d);r.on('end',()=>{if(r.statusCode!==200){console.log(JSON.parse(t).fehler);process.exit(1)}})}).on('error',e=>{console.log(e.message);process.exit(1)}).end()" }
$env:Path += ";$env:ProgramFiles\Docker\Docker\resources\bin;$env:LOCALAPPDATA\Programs\DockerDesktop\resources\bin"
Write-Host ''; Write-Host '  Für den Umzug einpacken' -ForegroundColor Yellow
Sag 'Alles kommt in eine Datei: Datenbanken, Logins, Dateien, Apps und Einstellungen.'
Write-Host '  In dieser Datei stehen auch alle Passwörter und Schlüssel. Sie gehört nur auf deine'
Write-Host '  eigenen Geräte. Lösch sie überall, sobald der Umzug fertig ist.'
Write-Host '  Ole, Valv und deine Apps gehen dabei aus. Auf diesem PC wird nichts gelöscht.'
if (-not $env:OLE_OHNE_FRAGE) { Write-Host ''; $a = Read-Host '  Jetzt einpacken? (ja/nein)'; if ($a.Trim().ToLower() -notin 'j', 'ja') { Ende 'In Ordnung, es wurde nichts geändert.' 0 } }
if ((& docker inspect gnista-leitung -f '{{.State.Health.Status}}' 2>$null) -ne 'healthy') { Ende 'Ole und Valv laufen gerade nicht. Klick zuerst auf "Ole und Valv starten" und dann nochmal hier.' }

Sag 'Es wird gesichert und gezählt, was da ist ...'
$r = Leitung 'vorbereiten'
if ($LASTEXITCODE -ne 0) { Ende "Das ging nicht: $r" }
Sag 'Alles wird in Ruhe angehalten ...'
# Zuerst die Leitung, damit sie nichts wieder startet. Datenbanken bekommen eine Minute, um alles aufzuschreiben
& docker stop -t 30 gnista-leitung *> $null
$l = @(& docker ps -q --filter 'name=^smedja-' --filter 'name=^valv-' --filter 'name=^gnista-' --filter 'name=^buildx_buildkit_smedja')
if ($l.Count) { & docker stop -t 60 $l *> $null }

Sag 'Es wird eingepackt. Das kann ein paar Minuten dauern ...'
$paket = (Resolve-Path -LiteralPath (Join-Path $PSScriptRoot '..')).Path
$ziel = Join-Path $paket 'Umzug'; New-Item -ItemType Directory -Force -Path $ziel | Out-Null
$s = Join-Path $paket 'Sicherungen'
if (Test-Path '.env') { $m = Select-String -LiteralPath '.env' -Pattern '^SICHERUNGEN=(.+)$'; if ($m) { $s = [IO.Path]::GetFullPath([IO.Path]::Combine($PSScriptRoot, $m.Matches[0].Groups[1].Value.Trim())) } }
$b = @(& docker volume ls -q | Where-Object { $_ -match '^gnista-(daten|dateien|postgres|postgres-schluessel|pgs?-.+)$' } | ForEach-Object { '-v'; "${_}:/u/volumes/${_}:ro" })
& docker run --rm --network none -e TZ=Europe/Berlin @b -v "${s}:/u/sicherungen:ro" -v "${paket}:/u/paket:ro" -v "${ziel}:/aus" smedja-valv/leitung node umzug-lauf.js packen
if ($LASTEXITCODE -ne 0) { Ende 'Es ist nichts verloren. Ole und Valv sind jetzt aus, ein Klick auf "Ole und Valv starten" bringt alles zurück.' }
Sag 'Die Datei liegt im Ordner "Umzug", daneben eine kleine Datei zum Prüfen. Kopier beide auf den Server.'
Write-Host '  Lass Ole und Valv auf diesem PC jetzt aus. Startest du sie wieder, läuft alles wie vorher,'
Write-Host '  aber was du danach änderst, kommt nicht mit auf den Server.'
if (-not $env:OLE_OHNE_FRAGE) { & "$env:windir\explorer.exe" $ziel }
Ende 'Fertig.' 0
