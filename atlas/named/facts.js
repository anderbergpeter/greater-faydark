// Facts, lore and loot of the named, for the card in the gallery and in the atlas.
//   const F = new Facts(); await F.load();
//   panel.innerHTML = '…' + F.html('lord-nagafen'); F.wire(panel);
//   for one who keeps a shop: const list = await F.vendors(); … await F.goods(); panel.innerHTML = '…' + F.shop(list[0]); F.wire(panel);
// The numbers come from the P99 wiki, the sentences are our own. The signs beside the loot are drawn here.
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const and = (l, w = 'and') => l.length < 2 ? l.join('') : l.slice(0, -1).join(', ') + ' ' + w + ' ' + l.at(-1);
const wiki = (page) => 'https://wiki.project1999.com/' + encodeURIComponent(page.replace(/ /g, '_')).replace(/%2C/g, ',').replace(/%3A/g, ':');
const SIGN = {
  blade: 'M13.5 2.5 6 10M4 8l4 4M5.5 10.5l-3 3', blunt: 'M9 7l-6.5 6.5M8 3.5 12.5 8l1.6-2.6-3.5-3.5z', bow: 'M4 2c7 1 9.500 5 10 10M4 2l10 10M2.500 13.500l7-7M2.500 10.500v3h3',
  shield: 'M8 2l5 1.500v4c0 3.500-2.200 5.500-5 6.700C5.200 13 3 11 3 7.500v-4z', armor: 'M5 2.500 2 4.500l1.500 3L5 7v6.500h6V7l1.500.5L14 4.500l-3-2C10.300 4 5.700 4 5 2.500z', helm: 'M3 13V8a5 5 0 0 1 10 0v5h-3V9H6v4zM8 3V1.500',
  cloak: 'M6 2.500h4l3 11c-3-1.300-7-1.300-10 0zM6 2.500l2 2 2-2', ring: 'M8 6a4 4 0 1 0 .01 0M6.500 4.500 8 6l1.500-1.500L8.800 2H7.200z', jewel: 'M3 2c0 4 2.500 6 5 6s5-2 5-6M8 8l2 2.500L8 14l-2-3.500z', horn: 'M2 11c5 .5 8-2 9.500-8l2.500 1.500C13 10 9 14 3 13.500z',
  bag: 'M6 5c-2 1.500-3.500 4-3.500 6 0 2 1.500 2.500 5.500 2.500s5.500-.5 5.500-2.500c0-2-1.500-4.500-3.500-6zM5.500 5h5M6 5 5 2.500h6L10 5', book: 'M8 4c-1.500-1.200-3.500-1.500-6-1.500v10c2.500 0 4.500.3 6 1.500 1.500-1.200 3.500-1.500 6-1.500v-10c-2.500 0-4.500.3-6 1.500zM8 4v10',
  spell: 'M4 2.500h8.500v9c0 1.500-.8 2-1.500 2H3.500c1 0 1.500-.8 1.500-2v-9M7 5.500h3.500M7 8h3.500', key: 'M5 8a2.700 2.700 0 1 0 .01 0M7 8.700l6-6M11 4.700l2 2', thing: 'M8 2l5 4.500L8 14 3 6.500zM3 6.500h10'
};
const sign = (k) => `<svg viewBox="0 0 16 16" aria-hidden="true"><path d="${SIGN[k] || SIGN.thing}"/></svg>`;

export class Facts {
  constructor(base = './', v = '') { this.v = v; this.base = new URL(base, import.meta.url).href; this.facts = {}; this.items = {}; }
  /** the data and the looks; the same promise however often it is asked for */
  load() {
    return this.ready ||= (async () => {
      if (!document.querySelector('link[data-nf]')) { const l = document.createElement('link'); l.rel = 'stylesheet'; l.dataset.nf = ''; l.href = new URL('facts.css' + this.v, this.base).href; document.head.append(l); }
      const [r, m] = await Promise.all([fetch(new URL('facts.json' + this.v, this.base)), (async () => { /* a browser never asks again for a module that failed to come once, unless the address is another */ for (let k = 0; ; k++) try { return await import(new URL('item-icons.js' + this.v + (k ? (this.v ? '&' : '?') + 'again=' + k + (this.n = (this.n || 0) + 1) : ''), import.meta.url).href); } catch (e) { if (k > 3) throw e; await new Promise((q) => setTimeout(q, 300 * 2 ** k)); } })()]); this.icon = m.icon; if (!r.ok) throw new Error('facts.json: ' + r.status);
      const j = await r.json(); this.facts = j.facts; this.items = j.items; return this;
    })().catch((e) => { this.ready = null; throw e; });
  }
  has(id) { return id in this.facts; }
  /** those who keep a shop, in the same form as the named; `sells` is what they always have. Read once, however often it is asked for */
  vendors() { return this.keepers ||= this.read('vendors.json').then((j) => { /* many shops share a stock, and it is one list for all of them */ const S = j.stocks.map((l) => l.map((i) => j.goods[i])); return j.vendors.map((e) => Object.assign(e, { shop: true, where: e.where || '', sells: S[e.stock], source: wiki(e.page === '' ? 'Category:Merchants' : e.page || e.name) })); }).catch((e) => { this.keepers = null; throw e; }); }
  /** what the goods cost and what their item windows say; wanted before shop() is drawn */
  goods() { return this.stock ||= Promise.all([this.load(), this.read('goods.json')]).then(([, j]) => { for (const n in j.items) this.items[n] ||= j.items[n]; this.prices = j.prices; this.reckoned = new Set(j.reckoned); return j; }).catch((e) => { this.stock = null; throw e; }); }
  async read(file) { const r = await fetch(new URL(file + this.v, this.base)); if (!r.ok) throw new Error(file + ': ' + r.status); return r.json(); }
  /** copper in the coins of the game */
  coins(c) { const n = [Math.floor(c / 1000), Math.floor(c / 100) % 10, Math.floor(c / 10) % 10, c % 10], w = ['platinum', 'gold', 'silver', 'copper']; return `<span class="nf-price">${n.map((v, i) => v ? `<span title="${v} ${w[i]}">${v}<i class="nf-coin ${w[i]}" aria-hidden="true"></i><span class="nf-sr"> ${w[i]} </span></span>` : '').join('')}</span>`; }
  /** the card of one who keeps a shop: all that is for sale, with prices */
  shop(e) {
    const spell = (n) => this.items[n]?.kind === 'spell', one = (n) => { const i = this.items[n]; if (!i) return ''; const l = spell(n) && / level (\d+)$/.exec(i.lines[0]), c = this.prices[n]; return `<li><a href="${esc(wiki(i.page || n))}" target="_blank" rel="noopener" data-nf-item="${esc(n)}">${sign(i.kind)}<span>${esc(n.replace(/^(Spell|Song): /, ''))}</span></a><small>${l ? `<span class="nf-lv">level ${l[1]}</span>` : ''}${c ? (this.reckoned.has(n) ? 'about ' : '') + this.coins(c) : 'price not known'}</small></li>`; };
    const L = e.sells || [], part = (t, l) => l.length ? `<h3>${t}</h3><ul class="nf-loot nf-shop">${l.map(one).join('')}</ul>` : ''; if (!L.length) return '<div class="nf"><p class="nf-hint">Nothing for sale is known.</p></div>';
    return `<div class="nf"><h3>For sale</h3><p class="nf-hint">Always in stock, at the best price. You pay more with low charisma or bad faction.</p>${part('Songs', L.filter((n) => n.startsWith('Song: ')))}${part('Spells', L.filter((n) => spell(n) && !n.startsWith('Song: ')))}${L.some(spell) ? part('Other goods', L.filter((n) => !spell(n))) : part('', L).replace('<h3></h3>', '')}</div>`;
  }

  html(id) {
    const f = this.facts[id]; if (!f) return '';
    const row = (a, b) => b ? `<dt>${a}</dt><dd>${esc(b)}</dd>` : '';
    const one = (l) => { const i = this.items[l.item]; if (!i) return ''; return `<li><a href="${esc(wiki(i.page || l.item))}" target="_blank" rel="noopener" data-nf-item="${esc(l.item)}">${sign(i.kind)}<span>${esc(l.item)}</span></a>${l.rate ? `<small>${esc(l.rate)}</small>` : ''}${l.gives ? `<ul>${l.gives.map((x) => one({ item: x })).join('')}</ul>` : ''}</li>`; };
    const L = f.loot || [], spell = (l) => this.items[l.item]?.kind === 'spell', part = (t, l) => l.length ? `<h3>${t}</h3><ul class="nf-loot">${l.map(one).join('')}</ul>` : '';
    return `<div class="nf">${f.lore ? `<p class="nf-lore">${esc(f.lore)}</p>` : ''}<dl>${row('HP', f.hp)}${row('AC', f.ac)}${row('Hits for', f.hits)}${row('Returns', f.respawn)}${row('Abilities', f.does?.join(', '))}${row('Casts', f.casts?.join(', '))}${row('Immune to', f.immune && and(f.immune))}${row('Slow', f.slowable && 'Can be slowed')}</dl>`
      + (L.some((l) => l.gives) ? `<h3>Drops</h3><p class="nf-hint">Each tear is part of the quests for what stands under it.</p>` + part('', L).replace('<h3></h3>', '') : part('Drops', L.filter((l) => !spell(l))) + part('Spells', L.filter(spell)))
      + (f.also ? `<p class="nf-hint">${L.length ? 'Also drops' : 'Drops'} ${esc(and(f.also))}.</p>` : L.length ? '' : '<p class="nf-hint">No loot is known.</p>') + '</div>';
  }

  /** the item window: under the mouse or the focus, on a touch screen with a tap */
  wire(root) {
    this.hide(); this.root = root; let touch = false;
    for (const a of root.querySelectorAll('[data-nf-item]')) {
      a.onpointerdown = (e) => { touch = e.pointerType === 'touch'; };
      a.onpointerenter = (e) => { if (e.pointerType !== 'touch') this.show(a); };
      a.onpointerleave = (e) => { if (e.pointerType !== 'touch') this.hide(); };
      a.onfocus = () => { if (a.matches(':focus-visible')) this.show(a); }; a.onblur = () => { if (!this.held) this.hide(); };
      a.onclick = (e) => { if (!touch) return; e.preventDefault(); touch = false; if (this.of === a) this.hide(); else this.show(a, true); };
    }
    if (root.nfScroll) root.removeEventListener('scroll', root.nfScroll); /* a card is written anew many times over */ root.addEventListener('scroll', root.nfScroll = () => { if (performance.now() > (this.calm || 0)) this.hide(); }, { passive: true });
  }
  /** what stands in an item window. As in the game: O and X in the corners, the name in the bar, white lines on black. A line of many numbers breaks between them, never inside one. `href`: a window that stays, with a cross and the way to the wiki */
  face(n, href) {
    const i = this.items[n], row = (l) => `<div>${/  /.test(l) ? l.split(/ {2,}/).map((x) => `<span>${esc(x)}</span>`).join(' ') : esc(l)}</div>`;
    return `<div class="nf-bar"><i aria-hidden="true">O</i><b>${esc(n)}</b>${href ? '<button type="button" aria-label="Close">X</button>' : '<i aria-hidden="true">X</i>'}</div><div class="nf-win">${this.icon(n, i)}${i.lines.map(row).join('')}${href ? `<a href="${esc(href)}" target="_blank" rel="noopener">Open on the P99 wiki</a>` : ''}</div>`;
  }
  /** `html`: something else than an item in the same window, such as a person in the search */
  show(a, held = false, html = '') {
    const n = a.dataset.nfItem, i = this.items[n]; if (!i && !html) return; this.hide(); this.of = a; this.held = held;
    const t = this.tip = document.createElement('div'); t.className = 'nf-tip' + (held ? ' held' : ''); t.setAttribute('role', 'tooltip'); t.id = 'nf-tip'; a.setAttribute('aria-describedby', 'nf-tip');
    t.innerHTML = html || this.face(n, held && a.href); document.body.append(t);
    const x0 = t.querySelector('button'); if (x0) x0.onclick = () => this.hide();
    // beside the whole card, so that the list can still be read; where there is no room, over or under the item
    const r = a.getBoundingClientRect(), c = (this.root?.contains(a) ? this.root : a.closest('aside') || a).getBoundingClientRect(), w = t.offsetWidth, h = t.offsetHeight, side = c.left - w - 10 >= 8 ? c.left - w - 10 : c.right + w + 10 <= innerWidth - 8 ? c.right + 10 : null;
    const x = side ?? Math.max(8, Math.min(innerWidth - w - 8, r.left)), y = side !== null ? r.top + r.height / 2 - h / 2 : r.top - h - 8 >= 8 ? r.top - h - 8 : r.bottom + 8;
    t.style.left = x + 'px'; t.style.top = Math.max(8, Math.min(innerHeight - h - 8, y)) + 'px';
    if (held) { this.off = (e) => { if (!t.contains(e.target) && !a.contains(e.target)) this.hide(); }; addEventListener('pointerdown', this.off, true); }
    this.esc = (e) => { if (e.key === 'Escape') this.hide(); }; addEventListener('keydown', this.esc);
  }
  hide() { this.tip?.remove(); this.of?.removeAttribute('aria-describedby'); if (this.off) removeEventListener('pointerdown', this.off, true); if (this.esc) removeEventListener('keydown', this.esc); this.tip = this.of = this.off = this.esc = null; this.held = false; }
}
