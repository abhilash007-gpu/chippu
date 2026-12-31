# chippu

A minimalist, always-on-top pixel-art Pomodoro timer desktop app that logs sessions straight to Markdown or your Obsidian vault.

## Features
- Frameless, transparent, non-resizable `266×348` px always-on-top window (resizable 65%–200%)
- Pixel-art octopus mascot + 21 extra pixel buddies (22 total)
- Wall-clock accurate timer with a clockwise elapsed tan wedge (`#c38a42`)
- 4 states: Setup, Timer (`Ctrl+C` to abandon), Alarm (flashing pit + 880 Hz beep + 2s shake), Log prompt (`Enter` logs, `Escape` skips)
- Local-first Markdown logging to your Obsidian vault, a new separate folder, or any `.md` file

## Development
```bash
npm install
npm start
npm test
```

## Build Windows Installer
```bash
npm run build:win
```
Outputs `dist/chippu-Setup.exe`.
