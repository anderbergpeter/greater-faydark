// DOM side of the atlas: side panel, breadcrumbs, search, tooltip, loading overlay.
import { zones, zone, edgesFrom, searchZones, CONTINENTS, EXP_NAMES, TYPE_NAMES } from './data.js';

const $ = (s) => document.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

const TIPS = [
  'Soloing is a lost art. Grouping is a found one.',
  'Camp check? Everything is camped.',
  'Don\'t forget to bind before you take the boat.',
  'If you can\'t see the zone line, keep running.',
  'Bring a torch. Or a gnome.',
  'Sense Heading goes up when you least need it.',
  'The griffon knows where you are.',
  'Train to zone! Sorry!',
];

export class UI {
  constructor(app) {
    this.app = app;
    this.panel = $('#panel'); this.body = $('#panelbody');
    this.tip = $('#tip'); this.crumbs = $('#crumbs');
    this.searchbox = $('#searchbox'); this.results = $('#searchresults');
    this.sel = -1;
    $('#panelclose').onclick = () => this.hidePanel();
    this._wireSearch();
  }

  // ---------- breadcrumbs ----------
  setCrumbs(z) {
    const parts = [`<a data-go="world">Norrath</a>`];
    if (z) {
      parts.push(`<span class="sep">›</span><a data-cont="${z.cont}">${esc(CONTINENTS[z.cont])}</a>`);
      parts.push(`<span class="sep">›</span><span class="cur">${esc(z.long)}</span>`);
    }
    this.crumbs.innerHTML = parts.join('');
    this.crumbs.querySelectorAll('a').forEach((a) => {
      a.onclick = () => a.dataset.go ? this.app.flyWorld() : this.app.flyContinent(a.dataset.cont);
    });
  }

  // ---------- panel ----------
  showZone(z) {
    const edges = edgesFrom(z.short);
    const Z = zones();
    const conn = edges.map((e) => {
      const t = Z[e.b]; if (!t) return '';
      const k = e.kind === 'boat' ? 'Båt' : e.kind === 'portal' ? 'Portal' : 'Zonlinje';
      return `<li data-zone="${t.short}" data-edge="${esc(e.a)}|${esc(e.b)}"><span class="k">${k}</span><span class="arrow">→</span><span>${esc(t.long)}</span></li>`;
    }).join('');
    const pois = (z.pois || []).map((p) => `<li>${esc(p)}</li>`).join('');
    const zem = z.zem ? `${z.zem} (${z.zemPct}%)` : '—';
    const wikiUrl = `https://wiki.project1999.com/${encodeURIComponent(z.wiki.replace(/ /g, '_'))}`;
    this.body.innerHTML = `
      <h2>${esc(z.long)}</h2>
      <div class="sub">${esc(CONTINENTS[z.cont])} · ${esc(TYPE_NAMES[z.type] || z.type)} · <span class="tag exp${z.exp}">${esc(EXP_NAMES[z.exp])}</span></div>
      <table>
        <tr><td>Nivåer</td><td>${esc(z.levels || '—')}</td></tr>
        <tr><td>ZEM</td><td>${esc(zem)}</td></tr>
        <tr><td>/who</td><td>${esc(z.who || z.short)}</td></tr>
        ${z.succor ? `<tr><td>Succor</td><td>${esc(z.succor)}</td></tr>` : ''}
        <tr><td>Kartlinjer</td><td>${z.lines.toLocaleString('sv-SE')} segment</td></tr>
      </table>
      ${z.desc ? `<p>${esc(z.desc)}${z.desc.length >= 395 ? '…' : ''}</p>` : ''}
      <div class="actions">
        <button class="btn" data-act="fly">Flyg dit</button>
        <button class="btn alt" data-act="close">Zooma ner</button>
        <a class="btn alt" href="${wikiUrl}" target="_blank" rel="noopener">P99 Wiki ↗</a>
      </div>
      ${z.level === -1 ? `<p class="srcnote">Underjordisk zon: visas i lagret "Underjord ${z.depth}" (piltangent ner).</p>` : ''}
      <h3>Kopplingar (${edges.length})</h3>
      <ul class="conn">${conn || '<li><span class="k"></span>Inga kända zonlinjer</li>'}</ul>
      ${pois ? `<h3>Platser (från wikins karta)</h3><ul>${pois}</ul>` : ''}
      <div class="srcnote">Källor: Brewalls kartfiler, EQEmu/PEQ zone_points, wiki.project1999.com</div>`;
    this.body.querySelector('[data-act="fly"]')?.addEventListener('click', () => this.app.flyToZone(z.short, 'overview'));
    this.body.querySelector('[data-act="close"]')?.addEventListener('click', () => this.app.flyToZone(z.short, 'close'));
    this.body.querySelectorAll('.conn li[data-zone]').forEach((li) => {
      li.onclick = () => {
        const [a, b] = li.dataset.edge.split('|');
        const e = edgesFrom(a).find((x) => x.b === b);
        this.app.flyToEdge(e);
      };
    });
    this.panel.classList.remove('hidden');
    this.panel.scrollTop = 0;
  }
  hidePanel() { this.panel.classList.add('hidden'); }

  // ---------- tooltip ----------
  showTip(html, x, y) { this.tip.innerHTML = html; this.tip.style.left = x + 'px'; this.tip.style.top = y + 'px'; this.tip.classList.remove('hidden'); }
  hideTip() { this.tip.classList.add('hidden'); }
  zoneTip(z) { return `<b>${esc(z.long)}</b><div class="m">${esc(CONTINENTS[z.cont])} · ${esc(TYPE_NAMES[z.type] || z.type)}${z.levels ? ' · lvl ' + esc(z.levels) : ''}</div>`; }

  // ---------- loading ----------
  async loading(title, sub, work) {
    const el = $('#loading');
    $('#loadtitle').textContent = title;
    $('#loadsub').textContent = sub || TIPS[Math.floor(Math.random() * TIPS.length)];
    el.classList.remove('hidden'); void el.offsetWidth; el.classList.add('on');
    await new Promise((r) => setTimeout(r, 380));
    try { await work(); } finally {
      await new Promise((r) => setTimeout(r, 250));
      el.classList.remove('on');
      setTimeout(() => el.classList.add('hidden'), 400);
    }
  }

  // ---------- search ----------
  _wireSearch() {
    const render = () => {
      const q = this.searchbox.value;
      const hits = searchZones(q);
      this.hits = hits; this.sel = hits.length ? Math.min(Math.max(this.sel, 0), hits.length - 1) : -1;
      this.results.innerHTML = hits.map((z, i) => `<div class="sr${i === this.sel ? ' sel' : ''}" data-z="${z.short}"><span>${esc(z.long)}</span><span class="srm">${esc(CONTINENTS[z.cont])}${z.levels ? ' · ' + esc(z.levels) : ''}</span></div>`).join('');
      this.results.classList.toggle('open', hits.length > 0);
      this.results.querySelectorAll('.sr').forEach((d) => { d.onmousedown = (ev) => { ev.preventDefault(); this._pick(d.dataset.z); }; });
    };
    this.searchbox.addEventListener('input', () => { this.sel = 0; render(); });
    this.searchbox.addEventListener('focus', render);
    this.searchbox.addEventListener('blur', () => setTimeout(() => this.results.classList.remove('open'), 150));
    this.searchbox.addEventListener('keydown', (ev) => {
      if (ev.key === 'ArrowDown') { this.sel = Math.min((this.hits?.length || 1) - 1, this.sel + 1); render(); ev.preventDefault(); }
      else if (ev.key === 'ArrowUp') { this.sel = Math.max(0, this.sel - 1); render(); ev.preventDefault(); }
      else if (ev.key === 'Enter') { const h = this.hits?.[this.sel]; if (h) this._pick(h.short); }
      else if (ev.key === 'Escape') { this.searchbox.blur(); }
      ev.stopPropagation();
    });
  }
  _pick(short) {
    this.searchbox.value = ''; this.results.classList.remove('open'); this.searchbox.blur();
    this.app.selectZone(short, true);
  }

  /** initial build progress on the intro screen */
  progress(done, total, name) {
    const el = document.getElementById('introstatus');
    if (el) el.textContent = `Bygger Norrath… ${done}/${total}  ${name}`;
  }
}
