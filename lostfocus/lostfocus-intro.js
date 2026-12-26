// Lost Focus Studio startup intro (web): a pre-rendered video, the 7 s through-the-lens cut.
// The lens flickers, the shutter clicks, we fly through the glass to the name on a rainy
// window, then a lit shop and TV come into focus behind it. A tap or any key skips it.
//
//   import { playLostFocusIntro } from './lostfocus-intro.js';
//   await playLostFocusIntro();                 // resolves when done or skipped
//   await playLostFocusIntro({ sound: true });  // only after a tap, or browsers block it
//
// The video sits in its square, and the bars around it take the colours of the
// video's own top and bottom edges, so it fills any screen without cropping.

const CSS = `
.lfi{position:fixed;inset:0;z-index:99999;background:#000;display:grid;place-items:center;cursor:pointer;
  -webkit-tap-highlight-color:transparent;transition:opacity .4s ease}
.lfi video{width:100%;height:100%;object-fit:contain;display:block;pointer-events:none}
.lfi .skip{position:absolute;right:16px;bottom:calc(14px + env(safe-area-inset-bottom));font:12px system-ui,sans-serif;
  color:rgba(255,255,255,.45);letter-spacing:.04em;pointer-events:none}
`;

export function playLostFocusIntro({ container = document.body, src, sound = false, onDone } = {}) {
  src = src || new URL('./lostfocus-intro.mp4', import.meta.url).href;
  return new Promise(resolve => {
    if (!document.querySelector('style[data-lfi]')) {
      const st = document.createElement('style'); st.dataset.lfi = '2'; st.textContent = CSS; document.head.appendChild(st);
    }
    const root = document.createElement('div');
    root.className = 'lfi';
    root.setAttribute('role', 'img');
    root.setAttribute('aria-label', 'Lost Focus Studio');
    const v = document.createElement('video');
    v.src = src; v.muted = !sound; v.playsInline = true; v.preload = 'auto';
    v.setAttribute('playsinline', ''); v.setAttribute('webkit-playsinline', '');
    if (!sound) v.setAttribute('muted', '');
    const skip = document.createElement('div'); skip.className = 'skip'; skip.textContent = 'Tap to skip';
    root.append(v, skip);
    container.appendChild(root);

    let finished = false, raf = 0;
    const finish = () => {
      if (finished) return; finished = true;
      cancelAnimationFrame(raf);
      root.style.opacity = '0';
      setTimeout(() => { v.pause(); v.removeAttribute('src'); v.load(); root.remove(); removeEventListener('keydown', finish); onDone?.(); resolve(); }, 420);
    };
    root.addEventListener('pointerdown', finish);
    addEventListener('keydown', finish);
    v.addEventListener('ended', finish);
    v.addEventListener('error', finish);
    // never let the intro hold up the game: if it hasn't started in 4 s, move on
    const stall = setTimeout(() => { if (v.currentTime < 0.05) finish(); }, 4000);

    if (matchMedia('(prefers-reduced-motion: reduce)').matches) { finish(); return; }

    // match the bars to the video's edge colours as it plays
    const c = document.createElement('canvas'); c.width = 1; c.height = 16;
    const g = c.getContext('2d', { willReadFrequently: true });
    const tick = () => {
      try {
        g.drawImage(v, 0, 0, 1, 16);
        const d = g.getImageData(0, 0, 1, 16).data;
        const top = `rgb(${d[0]},${d[1]},${d[2]})`, bot = `rgb(${d[60]},${d[61]},${d[62]})`;
        root.style.background = `linear-gradient(${top},${top} 30%,${bot} 70%,${bot})`;
      } catch (e) { /* canvas not readable: keep black */ }
      if (!finished) raf = requestAnimationFrame(tick);
    };
    v.addEventListener('playing', () => { clearTimeout(stall); tick(); }, { once: true });
    const p = v.play();
    if (p && p.catch) p.catch(() => {
      // sound needs a tap first: fall back to muted, and if even that's blocked, skip
      if (!v.muted) { v.muted = true; v.play().catch(finish); } else finish();
    });
  });
}
