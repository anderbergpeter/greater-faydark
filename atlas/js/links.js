// The ways out of the page, each in this one place.
export const CODE = 'https://github.com/anderbergpeter/eq-atlas', LIVE = CODE + '/blob/HEAD/atlas/js/follow.js';
/** the film on YouTube. Empty: no button. It opens in a tab of its own and is never put into the page, since a player of theirs sets cookies and the site promises none */
export const FILM = '';
/** is the licence in the repository? Not before that may the page say that it is open source */
export const LICENSED = false;
const out = (u, t, c) => `<a class="${c}" href="${u}" target="_blank" rel="noopener noreferrer">${t}</a>`;
/** the corner of the map over About: the film while the whole world is shown, and that the code is there for anybody to read */
export function corner() { const f = /^https:\/\/(www\.youtube\.com|youtu\.be)\//.test(FILM), e = document.createElement('div'); e.id = 'out'; e.innerHTML = (f ? out(FILM, 'See what it can do', 'pill go film') : '') + (LICENSED ? `<p>Free and open source. ${out(CODE, 'See the code on GitHub', '')}</p>` : ''); if (e.innerHTML) document.body.insertBefore(e, document.querySelector('#about')); }
