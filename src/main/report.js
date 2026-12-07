'use strict';
/** Pentest report generation: builds Markdown and self-contained HTML. */

const SEV_ORDER = { critical: 0, high: 1, medium: 2, low: 3, info: 4 };
const SEV_COLOR = { critical: '#ff4d6d', high: '#ff7a45', medium: '#ffc53d', low: '#4d7cff', info: '#8aa0c2' };

function esc(s) {
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function sortFindings(findings) {
  return [...findings].sort((a, b) =>
    (SEV_ORDER[(a.severity || 'info').toLowerCase()] ?? 9) -
    (SEV_ORDER[(b.severity || 'info').toLowerCase()] ?? 9));
}

function counts(findings) {
  const c = { critical: 0, high: 0, medium: 0, low: 0, info: 0 };
  for (const f of findings) { const s = (f.severity || 'info').toLowerCase(); if (c[s] != null) c[s]++; }
  return c;
}

function buildMarkdown({ meta, findings, scans }) {
  const f = sortFindings(findings);
  const c = counts(f);
  const L = [];
  L.push(`# ${meta.title || 'Penetration Test Report'}`);
  L.push('');
  L.push(`**Target:** ${meta.target || '—'}  `);
  L.push(`**Assessor:** ${meta.assessor || '—'}  `);
  L.push(`**Date:** ${meta.date || new Date().toISOString().slice(0, 10)}  `);
  L.push(`**Authorization:** ${meta.authorization || 'Testing performed on assets owned by or explicitly authorized to the assessor.'}`);
  L.push('');
  L.push('## Executive Summary');
  L.push('');
  L.push(meta.summary || `This report documents the results of an authorized security assessment of ${meta.target || 'the target'}. A total of ${f.length} finding(s) were identified: ${c.critical} critical, ${c.high} high, ${c.medium} medium, ${c.low} low, and ${c.info} informational.`);
  L.push('');
  L.push('| Severity | Count |');
  L.push('|---|---|');
  for (const s of ['critical', 'high', 'medium', 'low', 'info']) L.push(`| ${s[0].toUpperCase() + s.slice(1)} | ${c[s]} |`);
  L.push('');
  L.push('## Findings');
  L.push('');
  if (!f.length) L.push('_No findings recorded._');
  f.forEach((x, i) => {
    L.push(`### ${i + 1}. ${x.title || 'Untitled finding'} — ${(x.severity || 'info').toUpperCase()}`);
    L.push('');
    if (x.target) L.push(`**Affected:** ${x.target}  `);
    if (x.tool) L.push(`**Discovered with:** ${x.tool}  `);
    L.push('');
    if (x.description) { L.push('**Description**'); L.push(''); L.push(x.description); L.push(''); }
    if (x.evidence) { L.push('**Evidence**'); L.push(''); L.push('```'); L.push(x.evidence); L.push('```'); L.push(''); }
    if (x.remediation) { L.push('**Remediation**'); L.push(''); L.push(x.remediation); L.push(''); }
  });
  if (scans && scans.length) {
    L.push('## Appendix: Scan Log');
    L.push('');
    scans.forEach(s => {
      L.push(`- \`${s.toolName}\` → ${s.target} (${new Date(s.startedAt).toLocaleString()}) — exit ${s.code}`);
    });
  }
  return L.join('\n');
}

function buildHTML({ meta, findings, scans }) {
  const f = sortFindings(findings);
  const c = counts(f);
  const date = meta.date || new Date().toISOString().slice(0, 10);
  const pills = ['critical', 'high', 'medium', 'low', 'info'].map(s =>
    `<div class="pill" style="--sc:${SEV_COLOR[s]}"><span class="n">${c[s]}</span><span class="l">${s}</span></div>`).join('');
  const rows = f.length ? f.map((x, i) => {
    const sev = (x.severity || 'info').toLowerCase();
    return `<section class="finding">
      <div class="fhead">
        <span class="sev" style="background:${SEV_COLOR[sev]}1a;color:${SEV_COLOR[sev]};border-color:${SEV_COLOR[sev]}55">${esc(sev.toUpperCase())}</span>
        <h3>${i + 1}. ${esc(x.title || 'Untitled finding')}</h3>
      </div>
      ${x.target ? `<p class="meta"><strong>Affected:</strong> ${esc(x.target)}</p>` : ''}
      ${x.tool ? `<p class="meta"><strong>Discovered with:</strong> ${esc(x.tool)}</p>` : ''}
      ${x.description ? `<h4>Description</h4><p>${esc(x.description).replace(/\n/g, '<br>')}</p>` : ''}
      ${x.evidence ? `<h4>Evidence</h4><pre>${esc(x.evidence)}</pre>` : ''}
      ${x.remediation ? `<h4>Remediation</h4><p>${esc(x.remediation).replace(/\n/g, '<br>')}</p>` : ''}
    </section>`;
  }).join('') : '<p class="muted">No findings recorded.</p>';

  const log = (scans && scans.length) ? `<h2>Appendix: Scan Log</h2><ul class="log">${
    scans.map(s => `<li><code>${esc(s.toolName)}</code> → ${esc(s.target)} <span class="muted">(${esc(new Date(s.startedAt).toLocaleString())}, exit ${esc(s.code)})</span></li>`).join('')
  }</ul>` : '';

  return `<!DOCTYPE html>
<html><head><meta charset="utf-8"><title>${esc(meta.title || 'Zudo Report')}</title>
<style>
  :root{--bg:#0b0f17;--card:#121826;--ink:#e6edf7;--muted:#8aa0c2;--line:#223049;--accent:#4d7cff}
  *{box-sizing:border-box}
  body{margin:0;background:var(--bg);color:var(--ink);font:14px/1.6 -apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;padding:40px}
  .wrap{max-width:880px;margin:0 auto}
  .brand{display:flex;align-items:center;gap:14px;margin-bottom:8px}
  .brand .logo{width:46px;height:46px;border-radius:12px;background:linear-gradient(135deg,#1b2a4a,#0e1526);display:grid;place-items:center;font-weight:800;color:#8fb3ff;border:1px solid var(--line)}
  h1{font-size:26px;margin:0}
  .sub{color:var(--muted);margin:2px 0 22px}
  .card{background:var(--card);border:1px solid var(--line);border-radius:16px;padding:22px;margin:16px 0}
  .kv{display:grid;grid-template-columns:160px 1fr;gap:6px 14px}
  .kv div:nth-child(odd){color:var(--muted)}
  .pills{display:flex;gap:10px;flex-wrap:wrap;margin-top:6px}
  .pill{border:1px solid var(--sc);background:color-mix(in srgb,var(--sc) 12%,transparent);border-radius:12px;padding:10px 16px;text-align:center;min-width:92px}
  .pill .n{display:block;font-size:22px;font-weight:800;color:var(--sc)}
  .pill .l{font-size:11px;text-transform:uppercase;letter-spacing:.08em;color:var(--muted)}
  h2{font-size:19px;margin:26px 0 8px;border-bottom:1px solid var(--line);padding-bottom:8px}
  .finding{background:var(--card);border:1px solid var(--line);border-left:4px solid var(--accent);border-radius:12px;padding:16px 18px;margin:12px 0}
  .fhead{display:flex;align-items:center;gap:10px}
  .fhead h3{margin:0;font-size:16px}
  .sev{font-size:11px;font-weight:700;letter-spacing:.06em;padding:3px 9px;border-radius:999px;border:1px solid}
  .meta{margin:6px 0;color:var(--muted)}
  h4{margin:12px 0 4px;font-size:12px;text-transform:uppercase;letter-spacing:.07em;color:var(--muted)}
  pre{background:#0a0e17;border:1px solid var(--line);border-radius:8px;padding:12px;overflow:auto;white-space:pre-wrap;word-break:break-word;font:12px ui-monospace,Menlo,Consolas,monospace;color:#cfe0ff}
  .log code{background:#0a0e17;border:1px solid var(--line);border-radius:5px;padding:1px 6px;color:#9ec1ff}
  .muted{color:var(--muted)}
  .foot{margin-top:28px;color:var(--muted);font-size:12px;border-top:1px solid var(--line);padding-top:14px}
  @media print{body{background:#fff;color:#111}.card,.finding{background:#fff;border-color:#ddd}pre{background:#f6f8fc;color:#111}}
</style></head>
<body><div class="wrap">
  <div class="brand"><div class="logo">Z</div><div><h1>${esc(meta.title || 'Penetration Test Report')}</h1></div></div>
  <div class="sub">Generated by Zudo — Penetration Testing Framework</div>
  <div class="card"><div class="kv">
    <div>Target</div><div>${esc(meta.target || '—')}</div>
    <div>Assessor</div><div>${esc(meta.assessor || '—')}</div>
    <div>Date</div><div>${esc(date)}</div>
    <div>Authorization</div><div>${esc(meta.authorization || 'Testing performed on assets owned by or explicitly authorized to the assessor.')}</div>
  </div></div>
  <h2>Executive Summary</h2>
  <p>${esc(meta.summary || `This report documents an authorized security assessment of ${meta.target || 'the target'}. ${f.length} finding(s) were identified.`).replace(/\n/g, '<br>')}</p>
  <div class="pills">${pills}</div>
  <h2>Findings</h2>
  ${rows}
  ${log}
  <div class="foot">Zudo authorized-testing report • ${esc(date)} • Confidential</div>
</div></body></html>`;
}

module.exports = { buildMarkdown, buildHTML };
