// A line that tells of Live and Gear, when somebody has opened a second zone: new visitors did not find them in the menu, and nobody pressed it while it came at once, before they had seen the map. Shown once in a browser, and never again after that.
// Live needs Chrome, Edge or Firefox on a computer. Where it cannot run the line is about Gear alone, so that nobody is sent to something that will not start.
const KEY = 'norrath-tip';
export class Tip {
  /** `did`: what has been done with it, for the figures (js/visit.js): shown, live, gear or close, and nothing else */
  constructor(app) { this.app = app; this.did = []; let seen = '1'; try { seen = localStorage.getItem(KEY); } catch { /* it could not be remembered, and would come back each time: then rather not at all */ } this.first = ''; this.due = false; if (/^zone /.test(seen)) this.first = seen.slice(5); /* the one opened before, on another day perhaps */ else if (seen) this.first = null;
    if (this.first === null || new URLSearchParams(location.search).has('gps')) return;
    const t = setInterval(() => { const u = app.ui, l = u?.live; if (!this.due || !app.ready || app.busy || document.hidden || !document.querySelector('#intro.gone') && document.querySelector('#intro')) return; if (l?.last || l?.on) { clearInterval(t); this.keep(); return; } /* who has used Live needs no telling */
      if (!this.el) this.draw(l?.can); if (!this.el.offsetWidth) return; /* a card lies there just now, or one is on foot */ clearInterval(t); if (this.keep()) this.did.push('shown'); else this.end(); }, 1500); }
  /** the card of a zone was opened */
  zone(s) { if (this.first === null || this.due || s === this.first) return; if (this.first) { this.due = true; return; } this.first = s; try { localStorage.setItem(KEY, 'zone ' + s); } catch { /* then it is known in this page only */ } }
  keep() { try { localStorage.setItem(KEY, '1'); return true; } catch { return false; } }
  draw(live) { const e = this.el = document.createElement('div'); e.id = 'tip'; e.setAttribute('role', 'status'); e.innerHTML = live ? '<p><b>New:</b> Live, a GPS that follows you while you play</p><button class="pill go" data-t="live">Try it</button><button class="pill" data-t="gear">Gear</button><button class="x" data-t="close" aria-label="Close">×</button>' : '<p><b>New:</b> Gear, dress your character and see what to go for next</p><button class="pill go" data-t="gear">Try it</button><button class="x" data-t="close" aria-label="Close">×</button>';
    e.onclick = (x) => { const k = x.target.closest('button')?.dataset.t; if (!k) return; this.did.push(k); this.end(); if (k === 'live') this.app.ui.live.open(); else if (k === 'gear') document.querySelector('#b-gear').click(); }; document.body.append(e);
    // whoever finds the way to Live through the menu needs it no more either
    document.querySelector('#conts .live')?.addEventListener('click', () => this.end()); }
  end() { this.el?.remove(); }
}
