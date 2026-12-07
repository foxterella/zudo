'use strict';
/**
 * Zudo tool registry.
 *
 * Zudo is an ORCHESTRATION layer over industry-standard, open-source security
 * tools that the user installs themselves. Zudo does not bundle or reimplement
 * these tools; it detects what is installed, builds safe command lines, runs
 * them against targets the user confirms they own/are authorized to test, and
 * stores the output.
 *
 * Risk levels:
 *   passive   - read-only recon, minimal/no traffic to the target
 *   active    - sends probes/scan traffic to the target (normal pentest scanning)
 *   intrusive - attempts to exploit/brute-force; requires extra confirmation
 *
 * Every tool that touches a remote target requires the global authorization
 * gate (ownership confirmation) before it can run. Intrusive tools require an
 * additional explicit confirmation.
 */

const CATEGORIES = [
  { id: 'recon',   name: 'Recon',            icon: 'radar',    blurb: 'Discover hosts, DNS, subdomains and tech stacks.' },
  { id: 'scan',    name: 'Scan',             icon: 'search',   blurb: 'Port, service, web and TLS vulnerability scanning.' },
  { id: 'exploit', name: 'Exploit',          icon: 'bolt',     blurb: 'Validate vulnerabilities on assets you own. Authorized use only.' },
  { id: 'post',    name: 'Post-Exploitation', icon: 'lock',   blurb: 'Guided checklists for what to verify after access.' },
  { id: 'analyse', name: 'Analyse',          icon: 'chart',    blurb: 'Correlate findings and get AI-assisted analysis.' },
  { id: 'report',  name: 'Report',           icon: 'doc',      blurb: 'Generate shareable pentest reports.' }
];

// Helper: split a free-form extra-flags string safely-ish into argv.
function extra(opts) {
  const s = (opts && opts.extraFlags || '').trim();
  if (!s) return [];
  // naive but adequate: respects simple quoting
  const out = []; let cur = ''; let q = null;
  for (const ch of s) {
    if (q) { if (ch === q) q = null; else cur += ch; }
    else if (ch === '"' || ch === "'") q = ch;
    else if (ch === ' ') { if (cur) { out.push(cur); cur = ''; } }
    else cur += ch;
  }
  if (cur) out.push(cur);
  return out;
}

function host(target) {
  // strip scheme + path for tools that want a bare host
  try {
    if (/^https?:\/\//i.test(target)) return new URL(target).hostname;
  } catch (_) {}
  return target.replace(/^[a-z]+:\/\//i, '').split('/')[0];
}

const TOOLS = [
  // ---------------- RECON ----------------
  {
    id: 'whois', name: 'WHOIS', category: 'recon', bin: 'whois', risk: 'passive',
    desc: 'Domain registration and ownership records.',
    docs: 'https://www.man7.org/linux/man-pages/man1/whois.1.html',
    install: { darwin: 'brew install whois', win32: 'Built into Windows (whois.exe from Sysinternals) or use WSL', linux: 'sudo apt install whois' },
    build: (t, o) => ({ cmd: 'whois', args: [host(t), ...extra(o)] })
  },
  {
    id: 'dig', name: 'DNS Lookup (dig)', category: 'recon', bin: 'dig', risk: 'passive',
    desc: 'Query DNS records (A, AAAA, MX, NS, TXT).',
    docs: 'https://linux.die.net/man/1/dig',
    install: { darwin: 'Preinstalled (bind). brew install bind', win32: 'Install BIND tools, or use nslookup', linux: 'sudo apt install dnsutils' },
    build: (t, o) => ({ cmd: 'dig', args: [host(t), (o.record || 'ANY'), '+noall', '+answer', ...extra(o)] }),
    options: [{ key: 'record', label: 'Record type', type: 'select', values: ['ANY','A','AAAA','MX','NS','TXT','CNAME','SOA'], default: 'ANY' }]
  },
  {
    id: 'whatweb', name: 'WhatWeb', category: 'recon', bin: 'whatweb', risk: 'active',
    desc: 'Fingerprint web technologies, CMS, servers and frameworks.',
    docs: 'https://github.com/urbanadventurer/WhatWeb',
    install: { darwin: 'brew install whatweb', win32: 'Run via WSL/Ruby: gem install whatweb', linux: 'sudo apt install whatweb' },
    build: (t, o) => ({ cmd: 'whatweb', args: ['-a', (o.aggression || '1'), t, ...extra(o)] }),
    options: [{ key: 'aggression', label: 'Aggression', type: 'select', values: ['1','3'], default: '1' }]
  },
  {
    id: 'dnsrecon', name: 'DNSRecon', category: 'recon', bin: 'dnsrecon', risk: 'active',
    desc: 'DNS enumeration: records, zone transfers, brute force.',
    docs: 'https://github.com/darkoperator/dnsrecon',
    install: { darwin: 'pipx install dnsrecon', win32: 'pipx install dnsrecon (WSL recommended)', linux: 'sudo apt install dnsrecon' },
    build: (t, o) => ({ cmd: 'dnsrecon', args: ['-d', host(t), ...extra(o)] })
  },
  {
    id: 'subfinder', name: 'Subfinder', category: 'recon', bin: 'subfinder', risk: 'passive',
    desc: 'Fast passive subdomain discovery.',
    docs: 'https://github.com/projectdiscovery/subfinder',
    install: { darwin: 'brew install subfinder', win32: 'go install github.com/projectdiscovery/subfinder/v2/cmd/subfinder@latest', linux: 'go install github.com/projectdiscovery/subfinder/v2/cmd/subfinder@latest' },
    build: (t, o) => ({ cmd: 'subfinder', args: ['-d', host(t), '-silent', ...extra(o)] })
  },
  {
    id: 'theharvester', name: 'theHarvester', category: 'recon', bin: 'theHarvester', aliases: ['theharvester'], risk: 'passive',
    desc: 'Gather emails, subdomains and hosts from public sources (OSINT).',
    docs: 'https://github.com/laramies/theHarvester',
    install: { darwin: 'pipx install theHarvester', win32: 'pipx install theHarvester', linux: 'sudo apt install theharvester' },
    build: (t, o) => ({ cmd: 'theHarvester', args: ['-d', host(t), '-b', (o.source || 'bing'), ...extra(o)] }),
    options: [{ key: 'source', label: 'Source', type: 'select', values: ['bing','duckduckgo','crtsh','otx','hackertarget'], default: 'bing' }]
  },

  // ---------------- SCAN ----------------
  {
    id: 'nmap-discovery', name: 'Host Discovery (nmap)', category: 'recon', bin: 'nmap', risk: 'active',
    desc: 'Ping-sweep a host or range to see what is alive.',
    docs: 'https://nmap.org/book/man-host-discovery.html',
    install: { darwin: 'brew install nmap', win32: 'Download from nmap.org/download', linux: 'sudo apt install nmap' },
    build: (t, o) => ({ cmd: 'nmap', args: ['-sn', host(t), ...extra(o)] })
  },
  {
    id: 'nmap', name: 'Nmap Port/Service Scan', category: 'scan', bin: 'nmap', risk: 'active',
    desc: 'Port scan with service/version detection and default scripts.',
    docs: 'https://nmap.org/book/man.html',
    install: { darwin: 'brew install nmap', win32: 'Download from nmap.org/download', linux: 'sudo apt install nmap' },
    build: (t, o) => {
      const a = [];
      const profile = o.profile || 'default';
      if (profile === 'quick') a.push('-F', '-T4');
      else if (profile === 'full') a.push('-p-', '-T4');
      else a.push('--top-ports', '1000', '-T4');
      if (o.serviceDetection !== false) a.push('-sV');
      if (o.defaultScripts) a.push('-sC');
      if (o.osDetection) a.push('-O');
      a.push(...extra(o), host(t));
      return { cmd: 'nmap', args: a };
    },
    options: [
      { key: 'profile', label: 'Profile', type: 'select', values: ['quick','default','full'], default: 'default' },
      { key: 'serviceDetection', label: 'Service/version detection (-sV)', type: 'bool', default: true },
      { key: 'defaultScripts', label: 'Default NSE scripts (-sC)', type: 'bool', default: false },
      { key: 'osDetection', label: 'OS detection (-O, needs root)', type: 'bool', default: false }
    ]
  },
  {
    id: 'nikto', name: 'Nikto Web Scanner', category: 'scan', bin: 'nikto', risk: 'active',
    desc: 'Scan a web server for known vulnerabilities and misconfigurations.',
    docs: 'https://github.com/sullo/nikto',
    install: { darwin: 'brew install nikto', win32: 'Run via WSL/Perl, or git clone sullo/nikto', linux: 'sudo apt install nikto' },
    build: (t, o) => ({ cmd: 'nikto', args: ['-h', t, ...extra(o)] })
  },
  {
    id: 'nuclei', name: 'Nuclei', category: 'scan', bin: 'nuclei', risk: 'active',
    desc: 'Template-based vulnerability scanner (CVEs, misconfig, exposures).',
    docs: 'https://github.com/projectdiscovery/nuclei',
    install: { darwin: 'brew install nuclei', win32: 'go install github.com/projectdiscovery/nuclei/v3/cmd/nuclei@latest', linux: 'go install github.com/projectdiscovery/nuclei/v3/cmd/nuclei@latest' },
    build: (t, o) => {
      const a = ['-u', t, '-silent'];
      if (o.severity) a.push('-severity', o.severity);
      a.push(...extra(o));
      return { cmd: 'nuclei', args: a };
    },
    options: [{ key: 'severity', label: 'Min severity', type: 'select', values: ['','info','low','medium','high','critical'], default: 'low' }]
  },
  {
    id: 'sslscan', name: 'SSLScan', category: 'scan', bin: 'sslscan', risk: 'active',
    desc: 'Enumerate TLS/SSL ciphers, protocols and certificate details.',
    docs: 'https://github.com/rbsec/sslscan',
    install: { darwin: 'brew install sslscan', win32: 'Download from github.com/rbsec/sslscan releases', linux: 'sudo apt install sslscan' },
    build: (t, o) => ({ cmd: 'sslscan', args: [host(t), ...extra(o)] })
  },
  {
    id: 'testssl', name: 'testssl.sh', category: 'scan', bin: 'testssl.sh', aliases: ['testssl'], risk: 'active',
    desc: 'In-depth TLS/SSL testing incl. known vulnerabilities (Heartbleed, etc.).',
    docs: 'https://github.com/drwetter/testssl.sh',
    install: { darwin: 'brew install testssl', win32: 'Run via WSL/git clone drwetter/testssl.sh', linux: 'sudo apt install testssl.sh' },
    build: (t, o) => ({ cmd: 'testssl.sh', args: [host(t), ...extra(o)] })
  },
  {
    id: 'gobuster', name: 'Gobuster', category: 'scan', bin: 'gobuster', risk: 'active',
    desc: 'Brute-force directories/files on a web server using a wordlist.',
    docs: 'https://github.com/OJ/gobuster',
    install: { darwin: 'brew install gobuster', win32: 'go install github.com/OJ/gobuster/v3@latest', linux: 'sudo apt install gobuster' },
    build: (t, o) => ({ cmd: 'gobuster', args: ['dir', '-u', t, '-w', (o.wordlist || '/usr/share/wordlists/dirb/common.txt'), ...extra(o)] }),
    options: [{ key: 'wordlist', label: 'Wordlist path', type: 'text', default: '/usr/share/wordlists/dirb/common.txt' }]
  },
  {
    id: 'ffuf', name: 'ffuf', category: 'scan', bin: 'ffuf', risk: 'active',
    desc: 'Fast web fuzzer for content discovery and parameter fuzzing.',
    docs: 'https://github.com/ffuf/ffuf',
    install: { darwin: 'brew install ffuf', win32: 'go install github.com/ffuf/ffuf/v2@latest', linux: 'sudo apt install ffuf' },
    build: (t, o) => {
      const url = t.replace(/\/+$/, '') + '/FUZZ';
      return { cmd: 'ffuf', args: ['-u', url, '-w', (o.wordlist || '/usr/share/wordlists/dirb/common.txt'), '-s', ...extra(o)] };
    },
    options: [{ key: 'wordlist', label: 'Wordlist path', type: 'text', default: '/usr/share/wordlists/dirb/common.txt' }]
  },
  {
    id: 'wpscan', name: 'WPScan', category: 'scan', bin: 'wpscan', risk: 'active',
    desc: 'WordPress security scanner (plugins, themes, users, vulns).',
    docs: 'https://github.com/wpscanteam/wpscan',
    install: { darwin: 'brew install wpscan', win32: 'gem install wpscan (WSL recommended)', linux: 'sudo apt install wpscan' },
    build: (t, o) => ({ cmd: 'wpscan', args: ['--url', t, '--no-banner', ...extra(o)] })
  },
  {
    id: 'wafw00f', name: 'wafw00f', category: 'scan', bin: 'wafw00f', risk: 'active',
    desc: 'Detect and fingerprint Web Application Firewalls.',
    docs: 'https://github.com/EnableSecurity/wafw00f',
    install: { darwin: 'pipx install wafw00f', win32: 'pipx install wafw00f', linux: 'sudo apt install wafw00f' },
    build: (t, o) => ({ cmd: 'wafw00f', args: [t, ...extra(o)] })
  },

  // ---------------- EXPLOIT (authorized validation only) ----------------
  {
    id: 'sqlmap', name: 'sqlmap', category: 'exploit', bin: 'sqlmap', risk: 'intrusive',
    desc: 'Detect and validate SQL injection on a parameter you control. Authorized targets only.',
    docs: 'https://github.com/sqlmapproject/sqlmap',
    install: { darwin: 'brew install sqlmap', win32: 'pip install sqlmap, or git clone sqlmapproject/sqlmap', linux: 'sudo apt install sqlmap' },
    build: (t, o) => ({ cmd: 'sqlmap', args: ['-u', t, '--batch', '--level', (o.level || '1'), '--risk', (o.risk || '1'), ...extra(o)] }),
    options: [
      { key: 'level', label: 'Level (1-5)', type: 'select', values: ['1','2','3','4','5'], default: '1' },
      { key: 'risk', label: 'Risk (1-3)', type: 'select', values: ['1','2','3'], default: '1' }
    ]
  },
  {
    id: 'commix', name: 'Commix', category: 'exploit', bin: 'commix', risk: 'intrusive',
    desc: 'Test for command-injection flaws on a target you own. Authorized targets only.',
    docs: 'https://github.com/commixproject/commix',
    install: { darwin: 'pipx install commix', win32: 'git clone commixproject/commix', linux: 'sudo apt install commix' },
    build: (t, o) => ({ cmd: 'commix', args: ['--url', t, '--batch', ...extra(o)] })
  },
  {
    id: 'hydra', name: 'Hydra (login testing)', category: 'exploit', bin: 'hydra', risk: 'intrusive',
    desc: 'Test authentication strength against your own login endpoint. Authorized targets only.',
    docs: 'https://github.com/vanhauser-thc/thc-hydra',
    install: { darwin: 'brew install hydra', win32: 'Use WSL; or Cygwin build', linux: 'sudo apt install hydra' },
    build: (t, o) => {
      // Requires user to supply full module spec via extraFlags, e.g. "-l admin -P pass.txt http-post-form ..."
      return { cmd: 'hydra', args: [...extra(o), host(t)] };
    },
    requiresFlags: true
  }
];

function platformKey() {
  if (process.platform === 'darwin') return 'darwin';
  if (process.platform === 'win32') return 'win32';
  return 'linux';
}

module.exports = { CATEGORIES, TOOLS, platformKey, host };
