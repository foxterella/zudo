'use strict';
/**
 * Zudo installer engine.
 *
 * Orchestrates installation of the external CLI tools Zudo drives, using the
 * package managers already on the user's machine (Homebrew, pipx/pip, go, choco,
 * winget, gem, apt). Zudo never bundles the tools — it installs them from their
 * official sources so the user stays in control.
 *
 * Some tools need extra, documented steps to become fully operational (template
 * feeds, wordlists, API keys). Those are surfaced from each tool's own repo so
 * the wizard can show them and, where safe, run them automatically.
 */
const { spawn } = require('child_process');
const os = require('os');
const runner = require('./runner');
const { TOOLS, platformKey } = require('./tools');

// ---- which package managers are available on this machine ----
const MANAGER_BIN = {
  brew: 'brew', pipx: 'pipx', pip: 'pip3', go: 'go',
  choco: 'choco', winget: 'winget', gem: 'gem', apt: 'apt-get', git: 'git'
};
function detectManagers() {
  const found = {};
  for (const [m, bin] of Object.entries(MANAGER_BIN)) {
    found[m] = !!runner.findBinary(bin) || (m === 'pip' && !!runner.findBinary('pip'));
  }
  return found;
}

/**
 * Per-tool install recipes keyed by tool id, then platform.
 * recipe = { manager, pkg } | { manager:'manual', note } ; optional `verify` bin.
 * `extra` describes documented post-install steps to become operational.
 */
const RECIPES = {
  whois: {
    darwin: { manager: 'brew', pkg: 'whois' },
    linux:  { manager: 'apt', pkg: 'whois' },
    win32:  { manager: 'manual', note: 'Built into Windows, or install Sysinternals whois.' }
  },
  dig: {
    darwin: { manager: 'manual', note: 'Preinstalled on macOS (dig). If missing: brew install bind.', brew: 'bind' },
    linux:  { manager: 'apt', pkg: 'dnsutils' },
    win32:  { manager: 'choco', pkg: 'bind-toolsonly' }
  },
  whatweb: {
    darwin: { manager: 'brew', pkg: 'whatweb' },
    linux:  { manager: 'apt', pkg: 'whatweb' },
    win32:  { manager: 'manual', note: 'Run via WSL or Ruby: gem install whatweb.' }
  },
  dnsrecon: {
    darwin: { manager: 'pipx', pkg: 'dnsrecon' },
    linux:  { manager: 'pipx', pkg: 'dnsrecon' },
    win32:  { manager: 'pipx', pkg: 'dnsrecon' }
  },
  subfinder: {
    darwin: { manager: 'brew', pkg: 'subfinder' },
    linux:  { manager: 'go', pkg: 'github.com/projectdiscovery/subfinder/v2/cmd/subfinder@latest', bin: 'subfinder' },
    win32:  { manager: 'go', pkg: 'github.com/projectdiscovery/subfinder/v2/cmd/subfinder@latest', bin: 'subfinder' },
    extra: {
      title: 'Optional: API keys for more passive sources',
      docs: 'https://github.com/projectdiscovery/subfinder#post-installation-instructions',
      steps: ['Subfinder works out of the box. For more sources, add provider API keys to ~/.config/subfinder/provider-config.yaml (see the repo).']
    }
  },
  theharvester: {
    darwin: { manager: 'pipx', pkg: 'theHarvester', bin: 'theHarvester' },
    linux:  { manager: 'apt', pkg: 'theharvester', bin: 'theHarvester' },
    win32:  { manager: 'pipx', pkg: 'theHarvester', bin: 'theHarvester' },
    extra: {
      title: 'Optional: OSINT API keys',
      docs: 'https://github.com/laramies/theHarvester#api-keys',
      steps: ['Basic sources work immediately. For full coverage add API keys to api-keys.yaml (see the repo).']
    }
  },
  'nmap-discovery': {
    darwin: { manager: 'brew', pkg: 'nmap', bin: 'nmap' },
    linux:  { manager: 'apt', pkg: 'nmap', bin: 'nmap' },
    win32:  { manager: 'choco', pkg: 'nmap', bin: 'nmap' }
  },
  nmap: {
    darwin: { manager: 'brew', pkg: 'nmap' },
    linux:  { manager: 'apt', pkg: 'nmap' },
    win32:  { manager: 'choco', pkg: 'nmap' }
  },
  nikto: {
    darwin: { manager: 'brew', pkg: 'nikto' },
    linux:  { manager: 'apt', pkg: 'nikto' },
    win32:  { manager: 'manual', note: 'Run via WSL/Perl, or git clone sullo/nikto.' }
  },
  nuclei: {
    darwin: { manager: 'brew', pkg: 'nuclei' },
    linux:  { manager: 'go', pkg: 'github.com/projectdiscovery/nuclei/v3/cmd/nuclei@latest', bin: 'nuclei' },
    win32:  { manager: 'go', pkg: 'github.com/projectdiscovery/nuclei/v3/cmd/nuclei@latest', bin: 'nuclei' },
    post: [{ label: 'Download vulnerability templates', cmd: 'nuclei', args: ['-update-templates'] }],
    extra: {
      title: 'Template feed (installed automatically)',
      docs: 'https://github.com/projectdiscovery/nuclei#running-nuclei',
      steps: ['Nuclei needs its template feed to detect anything. Zudo runs "nuclei -update-templates" after install.']
    }
  },
  sslscan: {
    darwin: { manager: 'brew', pkg: 'sslscan' },
    linux:  { manager: 'apt', pkg: 'sslscan' },
    win32:  { manager: 'manual', note: 'Download from github.com/rbsec/sslscan releases.' }
  },
  testssl: {
    darwin: { manager: 'brew', pkg: 'testssl', bin: 'testssl.sh' },
    linux:  { manager: 'apt', pkg: 'testssl.sh', bin: 'testssl.sh' },
    win32:  { manager: 'manual', note: 'Run via WSL, or git clone drwetter/testssl.sh.' }
  },
  gobuster: {
    darwin: { manager: 'brew', pkg: 'gobuster' },
    linux:  { manager: 'apt', pkg: 'gobuster' },
    win32:  { manager: 'go', pkg: 'github.com/OJ/gobuster/v3@latest', bin: 'gobuster' },
    extra: {
      title: 'Needs a wordlist',
      docs: 'https://github.com/danielmiessler/SecLists',
      steps: ['Directory brute-forcing needs a wordlist. Install SecLists (macOS: brew install seclists) or point Gobuster at your own list in the run options.']
    }
  },
  ffuf: {
    darwin: { manager: 'brew', pkg: 'ffuf' },
    linux:  { manager: 'apt', pkg: 'ffuf' },
    win32:  { manager: 'go', pkg: 'github.com/ffuf/ffuf/v2@latest', bin: 'ffuf' },
    extra: {
      title: 'Needs a wordlist',
      docs: 'https://github.com/danielmiessler/SecLists',
      steps: ['Content discovery needs a wordlist. Install SecLists (macOS: brew install seclists) or set your own list in the run options.']
    }
  },
  wpscan: {
    darwin: { manager: 'brew', pkg: 'wpscan' },
    linux:  { manager: 'apt', pkg: 'wpscan' },
    win32:  { manager: 'gem', pkg: 'wpscan' },
    extra: {
      title: 'Optional: WPScan API token',
      docs: 'https://github.com/wpscanteam/wpscan#using-the-wordpress-vulnerability-database',
      steps: ['Enumeration works without a token. For vulnerability data, get a free token at wpscan.com and pass it with --api-token in the run options.']
    }
  },
  wafw00f: {
    darwin: { manager: 'pipx', pkg: 'wafw00f' },
    linux:  { manager: 'pipx', pkg: 'wafw00f' },
    win32:  { manager: 'pipx', pkg: 'wafw00f' }
  },
  sqlmap: {
    darwin: { manager: 'brew', pkg: 'sqlmap' },
    linux:  { manager: 'apt', pkg: 'sqlmap' },
    win32:  { manager: 'pip', pkg: 'sqlmap' }
  },
  commix: {
    darwin: { manager: 'pipx', pkg: 'commix' },
    linux:  { manager: 'apt', pkg: 'commix' },
    win32:  { manager: 'manual', note: 'git clone commixproject/commix.' }
  },
  hydra: {
    darwin: { manager: 'brew', pkg: 'hydra' },
    linux:  { manager: 'apt', pkg: 'hydra' },
    win32:  { manager: 'manual', note: 'Run via WSL, or use a Cygwin build.' }
  }
};

function recipeFor(toolId) {
  const r = RECIPES[toolId];
  if (!r) return null;
  const plat = platformKey();
  const base = r[plat] || null;
  return base ? { ...base, extra: r.extra || null, post: r.post || null } : { manager: 'manual', note: 'See the tool docs.', extra: r.extra || null };
}

// ---- build the install command for a recipe on this platform ----
function commandFor(recipe, managers) {
  switch (recipe.manager) {
    case 'brew':  return { cmd: 'brew', args: ['install', recipe.pkg], ok: managers.brew };
    case 'pipx':
      // pipx preferred; if absent we can bootstrap it via brew, or fall back to pip
      if (managers.pipx) return { cmd: 'pipx', args: ['install', recipe.pkg], ok: true };
      if (managers.brew)  return { cmd: 'pipx', args: ['install', recipe.pkg], ok: true, bootstrapPipx: true };
      if (managers.pip)   return { cmd: runner.findBinary('pip3') ? 'pip3' : 'pip', args: ['install', '--user', recipe.pkg], ok: true };
      return { cmd: 'pipx', args: ['install', recipe.pkg], ok: false };
    case 'pip':   return { cmd: runner.findBinary('pip3') ? 'pip3' : 'pip', args: ['install', '--user', recipe.pkg], ok: managers.pip };
    case 'go':    return { cmd: 'go', args: ['install', recipe.pkg], ok: managers.go };
    case 'gem':   return { cmd: 'gem', args: ['install', recipe.pkg], ok: managers.gem };
    case 'choco': return { cmd: 'choco', args: ['install', recipe.pkg, '-y'], ok: managers.choco };
    case 'winget':return { cmd: 'winget', args: ['install', '-e', '--id', recipe.pkg], ok: managers.winget };
    case 'apt':   return { cmd: 'sudo', args: ['-n', 'apt-get', 'install', '-y', recipe.pkg], ok: managers.apt, needsSudo: true };
    default:      return { cmd: null, args: [], ok: false, manual: true };
  }
}

/** Build the plan the wizard shows: every tool, its install method and state. */
function buildPlan() {
  const managers = detectManagers();
  const plan = TOOLS.map(t => {
    const resolved = runner.resolveTool(t);
    const recipe = recipeFor(t.id);
    const cmd = recipe ? commandFor(recipe, managers) : { ok: false, manual: true };
    return {
      id: t.id, name: t.name, category: t.category, risk: t.risk, desc: t.desc,
      docs: t.docs,
      installed: !!resolved,
      manager: recipe ? recipe.manager : 'manual',
      autoInstallable: !!(cmd && cmd.ok && !cmd.manual),
      needsSudo: !!(cmd && cmd.needsSudo),
      manualNote: recipe && recipe.manager === 'manual' ? recipe.note : (cmd && !cmd.ok && !cmd.manual ? `Requires ${recipe.manager} (not found on this machine).` : null),
      extra: recipe ? recipe.extra : null
    };
  });
  return { managers, platform: platformKey(), plan };
}

/** Install one tool, streaming output via onData(text). Returns {ok, installed, skipped, extra, manual}. */
async function installTool(toolId, onData) {
  const tool = TOOLS.find(t => t.id === toolId);
  if (!tool) return { ok: false, error: 'Unknown tool' };

  // already present (e.g. a shared package installed it already)?
  if (runner.resolveTool(tool)) { onData && onData('[zudo] already installed — skipping.\n'); return { ok: true, installed: true, skipped: true }; }

  const recipe = recipeFor(toolId);
  const managers = detectManagers();
  const cmd = recipe ? commandFor(recipe, managers) : null;

  if (!cmd || cmd.manual || !cmd.ok) {
    const note = (recipe && recipe.manager === 'manual' && recipe.note) ||
      (recipe ? `Requires ${recipe.manager}, which was not found. Install it and re-run the wizard.` : 'No installer available.');
    onData && onData('[zudo] manual step needed: ' + note + '\n');
    return { ok: false, manual: true, note, extra: recipe && recipe.extra };
  }

  // bootstrap pipx via brew if a pipx tool was chosen but pipx isn't installed yet
  if (cmd.bootstrapPipx && !runner.findBinary('pipx')) {
    onData && onData('[zudo] pipx not found — installing it first: $ brew install pipx\n');
    await runShell('brew', ['install', 'pipx'], onData);
    if (!runner.findBinary('pipx')) {
      onData && onData('[zudo] could not install pipx automatically.\n');
      return { ok: false, manual: true, note: 'Install pipx first (brew install pipx), then re-run the wizard.', extra: recipe && recipe.extra };
    }
  }

  onData && onData(`[zudo] $ ${cmd.cmd} ${cmd.args.join(' ')}\n`);
  const res = await runShell(cmd.cmd, cmd.args, onData);
  const nowInstalled = !!runner.resolveTool(tool);

  // documented post-install steps (e.g. nuclei templates)
  let postOk = true;
  if (nowInstalled && recipe.post) {
    for (const step of recipe.post) {
      onData && onData(`\n[zudo] ${step.label}: $ ${step.cmd} ${step.args.join(' ')}\n`);
      const pr = await runShell(step.cmd, step.args, onData);
      if (pr.code !== 0) postOk = false;
    }
  }

  if (nowInstalled) return { ok: true, installed: true, postOk, extra: recipe.extra };
  return { ok: false, installed: false, code: res.code, extra: recipe.extra,
    note: cmd.needsSudo ? 'Needs administrator rights. Run the apt command in a terminal.' : 'Install command finished but the binary was not detected.' };
}

// run a command, streaming combined output; never uses a shell string (argv only)
function runShell(cmd, args, onData) {
  return new Promise((resolve) => {
    let child;
    // Resolve the manager (brew/go/pipx/…) to an absolute path and widen PATH so
    // it runs under the packaged app's minimal environment, and so the tools it
    // installs (and the subprocesses it calls, e.g. git) are reachable.
    let exe = cmd;
    if (cmd && !cmd.includes('/') && !cmd.includes('\\')) { const p = runner.findBinary(cmd); if (p) exe = p; }
    try {
      child = spawn(exe, args, {
        cwd: os.homedir(),
        env: runner.augmentedEnv({ HOMEBREW_NO_AUTO_UPDATE: '1', NONINTERACTIVE: '1', PIP_DISABLE_PIP_VERSION_CHECK: '1', GIT_TERMINAL_PROMPT: '0' }),
        windowsHide: true, shell: false
      });
    } catch (err) { onData && onData('[zudo] failed to start: ' + err.message + '\n'); resolve({ code: -1 }); return; }
    child.stdout.on('data', d => onData && onData(d.toString()));
    child.stderr.on('data', d => onData && onData(d.toString()));
    child.on('error', err => onData && onData('[zudo] error: ' + err.message + '\n'));
    child.on('close', code => resolve({ code }));
  });
}

module.exports = { detectManagers, buildPlan, installTool, recipeFor };
