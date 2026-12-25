@echo off
rem Makes Ratovista start when you log in to Windows. Run it again to switch that off.
set "HERE=%~dp0"
powershell -NoProfile -Command "$f = Join-Path ([Environment]::GetFolderPath('Startup')) 'Ratovista.lnk'; if (Test-Path -LiteralPath $f) { Remove-Item -LiteralPath $f; 'Ratovista no longer starts with Windows.' } else { $s = (New-Object -ComObject WScript.Shell).CreateShortcut($f); $s.TargetPath = $env:HERE + 'Start Ratovista.cmd'; $s.Arguments = '--quiet'; $s.WindowStyle = 7; $s.Save(); 'Ratovista now starts when you log in to Windows, in a small window in the taskbar.' }"
pause
