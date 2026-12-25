// Lost Focus Studio startup intro (web). About 3.7 seconds, tap or any key skips.
// Usage:
//   import { playLostFocusIntro } from './lostfocus-intro.js';
//   await playLostFocusIntro();          // resolves when the intro is done or skipped
// Needs an import map entry for "three" (see index.html).

import * as THREE from './three.module.min.js';
import { RoomEnvironment } from './RoomEnvironment.js';

const CSS = `
.lfi{position:fixed;inset:0;z-index:99999;background:#050508;overflow:hidden;cursor:pointer;
  -webkit-tap-highlight-color:transparent;transition:opacity .35s ease}
.lfi canvas{position:absolute;inset:0;width:100%;height:100%;display:block}
.lfi .mark{position:absolute;left:0;right:0;top:62%;text-align:center;color:#f4f1ea;pointer-events:none;
  font-family:"Unbounded","Arial Black",system-ui,sans-serif;opacity:0}
.lfi .word{font-weight:700;font-size:clamp(30px,8.4vw,78px);line-height:1;letter-spacing:.32em;
  margin-right:-.32em;text-shadow:0 0 28px rgba(255,90,60,.35)}
.lfi .word b{color:#ff4b2b;font-weight:700}
.lfi .sub{margin-top:.9em;font-weight:400;font-size:clamp(11px,2.6vw,17px);letter-spacing:.9em;margin-right:-.9em;color:#bdb8ad}
.lfi .skip{position:absolute;right:16px;bottom:calc(14px + env(safe-area-inset-bottom));font:12px system-ui,sans-serif;
  color:#6f6b66;letter-spacing:.04em;pointer-events:none}
.lfi .flash{position:absolute;inset:0;background:radial-gradient(circle at 50% 40%,rgba(255,240,220,.9),rgba(255,240,220,0) 55%);
  opacity:0;pointer-events:none;mix-blend-mode:screen}
`;

function addFont() {
  if (document.querySelector('link[data-lfi-font]')) return;
  const l = document.createElement('link');
  l.rel = 'stylesheet';
  l.href = 'https://fonts.googleapis.com/css2?family=Unbounded:wght@400;700&display=swap';
  l.dataset.lfiFont = '1';
  document.head.appendChild(l);
}

const ease = t => t < 0 ? 0 : t > 1 ? 1 : t * t * (3 - 2 * t);
const span = (t, a, b) => ease((t - a) / (b - a));

function bokehTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  // soft disc with a brighter rim, like real lens bokeh
  const r = g.createRadialGradient(64, 64, 0, 64, 64, 62);
  r.addColorStop(0, 'rgba(255,255,255,.35)');
  r.addColorStop(.78, 'rgba(255,255,255,.55)');
  r.addColorStop(.9, 'rgba(255,255,255,.9)');
  r.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = r;
  g.beginPath(); g.arc(64, 64, 62, 0, Math.PI * 2); g.fill();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function buildLens(scene) {
  const lens = new THREE.Group();
  const metal = new THREE.MeshStandardMaterial({ color: 0x1b1b1f, metalness: .9, roughness: .32 });
  const brushed = new THREE.MeshStandardMaterial({ color: 0x3a3a40, metalness: 1, roughness: .22 });
  const red = new THREE.MeshStandardMaterial({ color: 0xff3b1f, metalness: .4, roughness: .3, emissive: 0x330800 });
  const tube = (rOut, rIn, len, mat, z) => {
    const s = new THREE.Shape();
    s.absarc(0, 0, rOut, 0, Math.PI * 2, false);
    const h = new THREE.Path(); h.absarc(0, 0, rIn, 0, Math.PI * 2, true); s.holes.push(h);
    const g = new THREE.ExtrudeGeometry(s, { depth: len, bevelEnabled: true, bevelSize: .015, bevelThickness: .015, bevelSegments: 2, curveSegments: 96 });
    const m = new THREE.Mesh(g, mat); m.position.z = z; lens.add(m); return m;
  };
  tube(1.25, 1.02, .55, metal, -1.3);
  tube(1.32, 1.05, .08, red, -.72);          // the red ring
  tube(1.3, 1.02, .5, metal, -.6);
  // knurled focus ring
  const knurl = new THREE.Group();
  const ridge = new THREE.BoxGeometry(.05, .07, .42);
  for (let i = 0; i < 90; i++) {
    const a = i / 90 * Math.PI * 2;
    const m = new THREE.Mesh(ridge, brushed);
    m.position.set(Math.cos(a) * 1.33, Math.sin(a) * 1.33, -.37);
    m.rotation.z = a;
    knurl.add(m);
  }
  lens.add(knurl);
  tube(1.2, .98, .12, brushed, .05);         // front lip

  // aperture blades
  const blades = new THREE.Group();
  const bladeMat = new THREE.MeshStandardMaterial({ color: 0x0d0d10, metalness: .7, roughness: .45, side: THREE.DoubleSide });
  const N = 9;
  const bs = new THREE.Shape();
  bs.moveTo(0, 0); bs.quadraticCurveTo(.55, .1, 1.05, .62); bs.lineTo(.95, .98); bs.quadraticCurveTo(.4, .45, -.1, .42); bs.lineTo(0, 0);
  const bg = new THREE.ShapeGeometry(bs, 16);
  const bladeList = [];
  for (let i = 0; i < N; i++) {
    const pivot = new THREE.Group();
    pivot.rotation.z = i / N * Math.PI * 2;
    const b = new THREE.Mesh(bg, bladeMat);
    b.position.set(.95, 0, -.25 + i * .004);
    pivot.add(b);
    blades.add(pivot);
    bladeList.push(b);
  }
  lens.add(blades);

  // glass front element with a coated, reflective look
  const glass = new THREE.Mesh(
    new THREE.SphereGeometry(1.6, 64, 32, 0, Math.PI * 2, 0, .67),
    new THREE.MeshPhysicalMaterial({ color: 0x0a1030, metalness: 0, roughness: .03, transmission: 0, transparent: true, opacity: .55,
      clearcoat: 1, clearcoatRoughness: .02, iridescence: 1, iridescenceIOR: 1.6, envMapIntensity: 2.2 })
  );
  glass.rotation.x = Math.PI / 2;
  glass.position.z = -1.33;
  lens.add(glass);

  scene.add(lens);
  return { lens, knurl, bladeList };
}

export function playLostFocusIntro({ container = document.body, onDone } = {}) {
  return new Promise(resolve => {
    addFont();
    if (!document.querySelector('style[data-lfi]')) {
      const st = document.createElement('style'); st.dataset.lfi = '1'; st.textContent = CSS; document.head.appendChild(st);
    }
    const root = document.createElement('div');
    root.className = 'lfi';
    root.setAttribute('role', 'img');
    root.setAttribute('aria-label', 'Lost Focus Studio');
    root.innerHTML = `<div class="flash"></div><div class="mark"><div class="word">LOST F<b>O</b>CUS</div><div class="sub">STUDIO</div></div><div class="skip">Tap to skip</div>`;
    container.appendChild(root);
    const mark = root.querySelector('.mark'), word = root.querySelector('.word'), flash = root.querySelector('.flash');

    let finished = false, raf = 0, renderer = null;
    const finish = () => {
      if (finished) return; finished = true;
      root.style.opacity = '0';
      setTimeout(() => {
        cancelAnimationFrame(raf);
        removeEventListener('keydown', finish);
        if (renderer) { renderer.dispose(); renderer.forceContextLoss?.(); }
        root.remove();
        onDone?.(); resolve();
      }, 360);
    };
    root.addEventListener('pointerdown', finish);
    addEventListener('keydown', finish);

    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    let gl = true;
    try { renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'high-performance' }); }
    catch (e) { gl = false; }

    if (reduced || !gl) {
      mark.style.opacity = '1'; mark.style.top = '44%';
      setTimeout(finish, 1600);
      return;
    }

    const phone = Math.min(innerWidth, innerHeight) < 600;
    renderer.setPixelRatio(Math.min(devicePixelRatio, phone ? 1.75 : 2));
    renderer.setClearColor(0x050508, 1);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    root.prepend(renderer.domElement);

    const scene = new THREE.Scene();
    const pm = new THREE.PMREMGenerator(renderer);
    scene.environment = pm.fromScene(new RoomEnvironment(), .04).texture;
    scene.fog = new THREE.Fog(0x050508, 6, 16);

    const cam = new THREE.PerspectiveCamera(38, 1, .1, 50);
    const key = new THREE.PointLight(0xff5a3c, 30, 12); key.position.set(-2.5, 1.5, 2.5); scene.add(key);
    const rim = new THREE.PointLight(0x3cc8ff, 26, 12); rim.position.set(2.8, -1.2, 1.5); scene.add(rim);
    scene.add(new THREE.AmbientLight(0xffffff, .15));

    const { lens, knurl, bladeList } = buildLens(scene);

    // bokeh field
    const COUNT = phone ? 70 : 120;
    const pos = new Float32Array(COUNT * 3), col = new Float32Array(COUNT * 3), seeds = [];
    const palette = [new THREE.Color(0xff6a3d), new THREE.Color(0xffc46b), new THREE.Color(0x3cc8ff), new THREE.Color(0xff3b8a)];
    for (let i = 0; i < COUNT; i++) {
      const s = { x: (Math.random() - .5) * 12, y: (Math.random() - .5) * 7, z: -2 - Math.random() * 7, v: .15 + Math.random() * .35 };
      seeds.push(s);
      const c = palette[i % palette.length];
      col.set([c.r, c.g, c.b], i * 3);
    }
    const pg = new THREE.BufferGeometry();
    pg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    pg.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const pmat = new THREE.PointsMaterial({ size: 1.4, map: bokehTexture(), vertexColors: true, transparent: true, depthWrite: false,
      blending: THREE.AdditiveBlending, opacity: .8, sizeAttenuation: true });
    const bokeh = new THREE.Points(pg, pmat);
    scene.add(bokeh);

    const resize = () => {
      const w = root.clientWidth, h = root.clientHeight;
      renderer.setSize(w, h, false);
      cam.aspect = w / h;
      cam.fov = w / h < .8 ? 52 : 38;   // tall phone screens see the whole lens
      cam.updateProjectionMatrix();
    };
    resize();
    addEventListener('resize', resize);

    const T = 3.7;
    const t0 = performance.now();
    const canvas = renderer.domElement;
    const frame = now => {
      const t = (now - t0) / 1000;
      // rack focus: the whole scene starts lost in blur and snaps sharp
      const focus = span(t, .15, 1.65);
      canvas.style.filter = `blur(${((1 - focus) * (phone ? 12 : 18)).toFixed(2)}px)`;
      canvas.style.opacity = String(span(t, 0, .35));

      // lens flies in, turns to face us, then rises to sit above the name
      const fly = span(t, 0, 1.9);
      lens.position.set(0, 1.05 * span(t, 1.6, 2.4) - .2 * (1 - fly), -7 + 6.2 * fly);
      lens.rotation.set(.9 * (1 - fly) + .05 * Math.sin(t * 1.3), -1.2 * (1 - fly) + .08 * Math.sin(t * .9), t * .25);
      knurl.rotation.z = -2.2 * span(t, .6, 1.8);           // the focus ring turns as it sharpens
      const iris = span(t, 1.0, 2.0);                         // blades close to a small aperture
      bladeList.forEach(b => { b.position.x = .95 - .72 * iris; b.rotation.z = .5 * iris; });

      cam.position.set(Math.sin(t * .4) * .25, .15, 4.6 - .3 * span(t, 2, T));
      cam.lookAt(0, .35 * span(t, 1.6, 2.4), -1);

      // bokeh drifts and shrinks from fat out-of-focus discs to fine sparkles
      for (let i = 0; i < COUNT; i++) {
        const s = seeds[i];
        pos[i * 3] = s.x + Math.sin(t * s.v + i) * .4;
        pos[i * 3 + 1] = s.y + t * s.v * .3;
        pos[i * 3 + 2] = s.z;
      }
      pg.attributes.position.needsUpdate = true;
      pmat.size = 1.6 - 1.25 * focus;
      pmat.opacity = .85 - .35 * focus;

      // the name pulls into focus after the lens does
      const m = span(t, 1.75, 2.45);
      mark.style.opacity = String(m * (1 - span(t, T - .45, T)));
      word.style.filter = `blur(${((1 - m) * 14).toFixed(2)}px)`;
      word.style.letterSpacing = (.32 + (1 - m) * .3).toFixed(3) + 'em';
      flash.style.opacity = String(Math.max(0, 1 - Math.abs(t - 1.85) / .22) * .9);
      canvas.style.opacity = String(span(t, 0, .35) * (1 - span(t, T - .45, T)));

      renderer.render(scene, cam);
      if (t >= T) { removeEventListener('resize', resize); finish(); return; }
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
  });
}
