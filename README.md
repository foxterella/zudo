<div align="center">
  <img src="src/assets/dragon-128.png" width="92" alt="Zudo" />
  <h1>Zudo — Penetration Testing Framework</h1>
  <p><em>Discover · Exploit · Secure</em></p>
  <p>A cross-platform desktop app for <strong>authorized</strong> security testing of your own websites and software.</p>
</div>

---

## What Zudo is

Zudo is an **orchestration dashboard** over the industry-standard, open-source security
tools you already know (nmap, nikto, nuclei, sqlmap, sslscan, gobuster, ffuf, …). It gives
you an AAA, beginner-friendly UI to:

- **Detect** which security tools are installed on your machine and show their status.
- **Run** recon, scans and authorized validation against targets **you confirm you own**.
- **Stream** live tool output into a clean console and **store** every result.
- **Analyse** findings with a built-in **Claude AI assistant** that explains results, rates
  severity and suggests fixes in plain language.
- **Report** — compile findings into a professional pentest report and export to
  **PDF / HTML / Markdown**.

> ⚠️ **Authorized testing only.** Zudo is built for testing assets you own or are explicitly
> authorized to test. Every scan requires you to confirm ownership of the target first.
> Unauthorized scanning or attacking of systems is illegal. See `LICENSE`.

Zudo does **not** bundle the underlying tools or reimplement attacks. It detects, configures
and runs the real tools you install, and it deliberately omits mass-targeting,
denial-of-service and detection-evasion features.

## Screens

- **Dashboard** — tool readiness, recent scans, quick start.
- **Recon / Scan / Exploit** — tool cards per phase; configure a target + options and run.
- **Post-Exploitation** — a guided verification checklist (not automated attacks).
- **Analyse** — review any scan's output and get an AI breakdown.
- **Report** — finding editor + exec summary + export.
- **AI Assistant** — chat with Claude about your results.
- **Settings** — Anthropic API key (stored encrypted), model choice, re-check tools.

## Quick start (run from source)

```bash
npm install
npm start
```

Then:
1. Click **Set target**, add a host/URL you own, and confirm authorization.
2. Open **Scan**, pick an installed tool (e.g. Nmap), press **Run**.
3. Add your Anthropic API key in **Settings** to enable the AI assistant.

## Tools Zudo orchestrates

| Phase | Tools |
|---|---|
| Recon | whois, dig, whatweb, dnsrecon, subfinder, theHarvester, nmap host discovery |
| Scan | nmap, nikto, nuclei, sslscan, testssl.sh, gobuster, ffuf, wpscan, wafw00f |
| Exploit (authorized) | sqlmap, commix, hydra |

Install the ones you want, then use **Settings → Re-check installed tools**. Each tool card
shows an install hint for your OS. Tools not installed are clearly marked and can't be run.

## AI assistant

The assistant uses the official Anthropic SDK (`@anthropic-ai/sdk`) and **your own API key**,
which is stored encrypted on your device via Electron `safeStorage`. Default model is
`claude-opus-5-5`; you can switch to Sonnet or Haiku in Settings. Get a key at
[console.anthropic.com](https://console.anthropic.com/settings/keys).

## Building installers

See **[BUILD.md](BUILD.md)** for producing the Windows `.exe` and macOS `.dmg`.

## Project layout

```
zudo/
├─ build/            app icons (icon.ico / icon.icns / icon.png)
├─ src/
│  ├─ main/          Electron main process
│  │  ├─ main.js     window + IPC + PDF export + encrypted key store
│  │  ├─ tools.js    tool registry (commands, risk, install hints)
│  │  ├─ runner.js   binary detection + spawn/stream
│  │  ├─ store.js    JSON persistence (scans, findings, targets, settings)
│  │  ├─ report.js   Markdown/HTML report builders
│  │  └─ ai.js       Claude assistant (Anthropic SDK)
│  ├─ renderer/      UI (index.html, styles.css, app.js)
│  └─ assets/        logo + in-app branding
└─ package.json      electron-builder config for win/mac/linux
```

## Safety & scope

Zudo is a defensive, authorized-testing tool. It will not help with attacking third parties,
indiscriminate/mass targeting, denial-of-service, or evading detection. The AI assistant is
instructed to decline such requests and redirect to authorized testing of your own systems.
