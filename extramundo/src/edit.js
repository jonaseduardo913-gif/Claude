// =====================================================================
//  AUREN editor — "Estilo Leonida"
//  Plates (stills / trailer frames) + camera moves, word-by-word captions
//  with colour code, location chips, arrows, rings, transitions, end card.
//  Every frame is a pure function of build/timeline.json and the frame index.
// =====================================================================
let W = 1080, H = 1920, LAND = false;
// EXTRAMUNDO palette (caption colour keys kept: cyan=places, gold=time/numbers, pink=fire/danger)
const C = { yellow: '#FFD60A', white: '#FFFFFF', cyan: '#22D3C5', gold: '#FFC23D', pink: '#FF5A1F', orange: '#FF5A1F', red: '#E8202A', ink: '#07060B' };
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const lerp = (a, b, t) => a + (b - a) * t;
const prog = (t, a, b) => clamp((t - a) / (b - a));
const hash = (i) => { const x = Math.sin(i * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
const E = {
  linear: (x) => x,
  inOutSine: (x) => -(Math.cos(Math.PI * x) - 1) / 2,
  inOutCubic: (x) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2),
  outCubic: (x) => 1 - Math.pow(1 - x, 3),
  outBack: (x, s = 1.7) => (x <= 0 ? 0 : 1 + (s + 1) * Math.pow(x - 1, 3) + s * Math.pow(x - 1, 2)),
  outExpo: (x) => (x >= 1 ? 1 : 1 - Math.pow(2, -10 * x)),
  inExpo: (x) => (x <= 0 ? 0 : Math.pow(2, 10 * x - 10)),
  inCubic: (x) => x * x * x,
};
const spring = (t, f = 2.2, d = 6) => (t <= 0 ? 0 : 1 - Math.exp(-d * t) * Math.cos(f * 2 * Math.PI * t));

let TL, FPS;
const out = document.getElementById('out'); const octx = out.getContext('2d');
const mk = () => { const c = document.createElement('canvas'); c.width = W; c.height = H; return c; };
const buf = mk(), prevBuf = mk(), tmp = mk();

// ---------------- plate cache ----------------
const cache = new Map();
async function loadImg(url) {
  if (cache.has(url)) return cache.get(url);
  const p = (async () => { const im = new Image(); im.src = url; await im.decode(); return im; })();
  cache.set(url, p);
  if (cache.size > 40) cache.delete(cache.keys().next().value);
  return p;
}
function plateURL(shot, t) {
  const s = shot.src;
  if (s.type === 'still') return s.path;
  const i = clamp(Math.floor((t - shot.t0) * FPS * s.speed), 0, s.count - 1);
  return `${s.dir}/${String(i).padStart(4, '0')}.jpg`;
}

// ---------------- camera ----------------
function camRect(shot, t) {
  const s = shot.src, cam = shot.cam;
  const srcW = s.type === 'clip' ? s.srcW : s.w, srcH = s.h;
  const dur = cam.dur || (shot.t1 - shot.t0);
  const p = (E[cam.ease] || E.inOutSine)(prog(t, shot.t0, shot.t0 + dur));
  const cx = lerp(cam.from.cx, cam.to.cx, p), cy = lerp(cam.from.cy, cam.to.cy, p);
  const z = Math.exp(lerp(Math.log(cam.from.z), Math.log(cam.to.z), p));
  const AR = W / H; const vh = Math.min(srcH, srcW / AR) / z, vw = vh * AR;
  let x0 = clamp(cx * srcW - vw / 2, 0, srcW - vw), y0 = clamp(cy * srcH - vh / 2, 0, srcH - vh);
  if (s.type === 'clip') x0 = clamp(x0, s.bx0, s.bx0 + s.w - vw);
  return { x0, y0, vw, vh, srcW, srcH, bx: s.type === 'clip' ? s.bx0 : 0 };
}
const toScreen = (r, nx, ny) => ({ x: (nx * r.srcW - r.x0) / r.vw * W, y: (ny * r.srcH - r.y0) / r.vh * H, k: H / r.vh });

async function drawPlate(ctx, shot, t, opt = {}) {
  if (shot.src.type === 'anim' && shot.src.name === 'map') { await drawGeoMap(ctx, shot, t); return null; }
  if ((shot.src.type === 'still' || shot.src.type === 'clip') && shot.fit === 'blurfill') { await drawBlurFill(ctx, shot, t); return null; }
  if (shot.src.type === 'anim' && shot.src.name === 'lifecycle') { const r = shot.src.range || [0, 1]; drawLifecycle(ctx, lerp(r[0], r[1], prog(t, shot.t0, shot.t1)), t); return null; }
  if (shot.src.type === 'anim' && shot.src.name === 'nemato') { const r = shot.src.range || [0, 1]; drawNemato(ctx, lerp(r[0], r[1], prog(t, shot.t0, shot.t1)), t); return null; }
  if (shot.src.type === 'anim' && shot.src.name === 'dino') { const r = shot.src.range || [0, 1]; drawDino(ctx, lerp(r[0], r[1], prog(t, shot.t0, shot.t1)), t, (shot.t1 - shot.t0) / Math.max(0.01, r[1] - r[0])); return null; }
  if (shot.src.type === 'anim' && (shot.src.name === 'eyesci' || shot.src.name === 'strike' || shot.src.name === 'regen' || shot.src.name === 'frogliver' || shot.src.name === 'barreleye' || shot.src.name === 'hemo' || shot.src.name === 'glass' || shot.src.name === 'descent' || shot.src.name === 'roots')) { const r = shot.src.range || [0, 1]; const pp = lerp(r[0], r[1], prog(t, shot.t0, shot.t1)), DD = (shot.t1 - shot.t0) / Math.max(0.01, r[1] - r[0]);
    shot.src.name === 'eyesci' ? drawEyeSci(ctx, pp, t) : shot.src.name === 'regen' ? drawRegen(ctx, pp, t) : shot.src.name === 'frogliver' ? drawFrogLiver(ctx, pp, t) : shot.src.name === 'barreleye' ? drawBarreleye(ctx, pp, t) : shot.src.name === 'hemo' ? drawHemo(ctx, pp, t) : shot.src.name === 'glass' ? drawGlass(ctx, pp, t) : shot.src.name === 'descent' ? drawDescent(ctx, pp, t) : shot.src.name === 'roots' ? drawRoots(ctx, pp, t) : drawStrike(ctx, pp, t, DD); return null; }
  if (shot.src.type === 'anim' && shot.src.name === 'cycle') { drawCycle(ctx, prog(t, shot.t0, shot.t1), t); return null; }
  if (shot.src.type === 'anim' && shot.src.name === 'cavitation') { drawCavitation(ctx, t - shot.t0, shot.t1 - shot.t0, shot.src.marks || {}); return null; }
  if (shot.src.type === 'anim' && shot.src.name === 'calcify') { drawCalcify(ctx, t - shot.t0, shot.t1 - shot.t0); return null; }
  if (shot.src.type === 'anim') { const cs = (shot.collapseAt || shot.t0) - shot.t0; drawCollapse(ctx, t - shot.t0, shot.t1 - shot.t0, cs); if (shot.filter === 'oldfilm' && t - shot.t0 < cs) oldFilm(ctx, t); return null; }
  if (shot.src.type === 'compare') { await drawCompare(ctx, shot, t); return null; }
  const r = await drawPlateImg(ctx, shot, t, opt);
  if (shot.filter === 'oldfilm') oldFilm(ctx, t);
  return r;
}
async function drawPlateImg(ctx, shot, t, { zoom = 1, blur = 0 } = {}) {
  const img = await loadImg(plateURL(shot, t));
  const r = camRect(shot, t);
  const vw = r.vw / zoom, vh = r.vh / zoom, x0 = r.x0 + (r.vw - vw) / 2, y0 = r.y0 + (r.vh - vh) / 2;
  ctx.save();
  ctx.filter = `saturate(1.14) contrast(1.06)${blur ? ` blur(${blur}px)` : ''}`;
  ctx.drawImage(img, x0 - r.bx, y0, vw, vh, 0, 0, W, H);
  ctx.restore();
  return r;
}

// ---------------- typography ----------------
const font = (size, weight = 900, italic = false) => `${italic ? 'italic ' : ''}${weight} ${size}px "Montserrat"`;
function outlinedText(ctx, text, x, y, { size, color = C.white, stroke = 12, italic = false, weight = 900, align = 'center', shadow = true, track = 0 }) {
  ctx.save();
  ctx.font = font(size, weight, italic); ctx.textAlign = align; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
  if (track) ctx.letterSpacing = `${track}px`;
  if (shadow) { ctx.shadowColor = 'rgba(0,0,0,0.6)'; ctx.shadowBlur = 14; ctx.shadowOffsetY = 8; }
  if (stroke > 0) { ctx.strokeStyle = '#000'; ctx.lineWidth = stroke * 2; ctx.strokeText(text, x, y); }
  ctx.shadowColor = 'transparent';
  ctx.fillStyle = color; ctx.fillText(text, x, y);
  ctx.restore();
}

// caption card: words share a line, each with its own colour
function drawCard(ctx, card, t) {
  if (t < card.t0 || t >= card.t1) return;
  if (LAND) return drawLine(ctx, card, t);
  let size = 104;
  ctx.font = font(size);
  const sp = size * 0.28;
  const widths = () => card.words.map((w) => ctx.measureText(w.text).width);
  let ws = widths(), total = ws.reduce((a, b) => a + b, 0) + sp * (ws.length - 1);
  const maxW = 880;
  if (total > maxW) { size = Math.floor(size * maxW / total); ctx.font = font(size); ws = widths(); total = ws.reduce((a, b) => a + b, 0) + size * 0.28 * (ws.length - 1); }
  const pop = card.pop ? 1 + 0.06 * (1 - prog(t, card.t0, card.t0 + 3 / FPS)) : 1;
  const cx = W / 2, cy = H * 0.70;
  ctx.save(); ctx.translate(cx, cy); ctx.scale(pop, pop);
  let x = -total / 2;
  card.words.forEach((w, i) => {
    outlinedText(ctx, w.text, x + ws[i] / 2, 0, { size, color: C[w.color] || C.white, stroke: Math.round(size * 0.115) });
    x += ws[i] + size * 0.28;
  });
  ctx.restore();
}

// landscape documentary caption: one line, white, keywords yellow
function drawLine(ctx, card, t) {
  let size = 58; ctx.font = font(size, 800);
  const sp = size * 0.27, ws = () => card.words.map((w) => ctx.measureText(w.text).width);
  let wl = ws(), total = wl.reduce((a, b) => a + b, 0) + sp * (wl.length - 1);
  if (total > W * 0.8) { size = Math.floor(size * W * 0.8 / total); ctx.font = font(size, 800); wl = ws(); total = wl.reduce((a, b) => a + b, 0) + size * 0.27 * (wl.length - 1); }
  const a = Math.min(prog(t, card.t0, card.t0 + 3 / FPS), 1);
  ctx.save(); ctx.globalAlpha = a; ctx.translate(W / 2, H * 0.885);
  let x = -total / 2;
  card.words.forEach((w, i) => { outlinedText(ctx, w.text, x + wl[i] / 2, 0, { size, color: w.color ? C.yellow : C.white, stroke: Math.round(size * 0.1), weight: 800 }); x += wl[i] + size * 0.27; });
  ctx.restore();
}
// chapter card: big numeral + place + country
function drawChapter(ctx, o, t, shot) {
  const lt = t - o.t; if (lt < 0) return; const end = o.dur ? o.t + o.dur : shot.t1;
  const a = Math.min(E.outCubic(prog(lt, 0, 0.5)), clamp((end - t) / 0.5)); if (a <= 0) return;
  ctx.save(); ctx.globalAlpha = a;
  const g = ctx.createLinearGradient(0, 0, W * 0.75, 0); g.addColorStop(0, 'rgba(0,0,0,0.72)'); g.addColorStop(1, 'rgba(0,0,0,0)'); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  const x0 = W * 0.075, cy = H * 0.5, sl = lerp(-60, 0, E.outExpo(prog(lt, 0, 0.6)));
  ctx.translate(sl, 0); ctx.textBaseline = 'middle'; ctx.textAlign = 'left';
  ctx.font = font(330, 900); const gg = ctx.createLinearGradient(0, cy - 170, 0, cy + 170); gg.addColorStop(0, '#FFF1B8'); gg.addColorStop(0.5, '#FFC21A'); gg.addColorStop(1, '#C77700');
  ctx.shadowColor = 'rgba(255,190,40,0.55)'; ctx.shadowBlur = 50; ctx.fillStyle = gg; ctx.fillText(o.num, x0, cy + 10); const nw = ctx.measureText(o.num).width; ctx.shadowBlur = 0;
  ctx.font = font(30, 800); ctx.letterSpacing = '8px'; ctx.fillStyle = 'rgba(255,226,138,0.9)'; ctx.fillText(o.label || 'NÚMERO', x0 + 8, cy - 175);
  const tx = x0 + nw + 50; ctx.fillStyle = '#FFC21A'; ctx.fillRect(tx - 24, cy - 95, 8, 190);
  ctx.letterSpacing = '0px'; let ts = 104; ctx.font = font(ts, 900); const tw = ctx.measureText(o.text).width; if (tw > W * 0.82 - tx) { ts = Math.floor(ts * (W * 0.82 - tx) / tw); ctx.font = font(ts, 900); }
  outlinedText(ctx, o.text, tx, cy - 30, { size: ts, color: '#FFFFFF', stroke: 8, align: 'left' });
  ctx.font = font(44, 800); ctx.letterSpacing = '10px'; ctx.fillStyle = '#FFD60A'; ctx.shadowColor = 'rgba(0,0,0,0.8)'; ctx.shadowBlur = 12; ctx.fillText(o.sub || '', tx + 4, cy + 62);
  ctx.restore();
}
// lower-third title (top-left), gold bar
function drawLower(ctx, o, t, shot) {
  const lt = t - o.t; if (lt < 0) return; const end = o.dur ? o.t + o.dur : shot.t1;
  const a = Math.min(E.outCubic(prog(lt, 0, 0.4)), clamp((end - t) / 0.4)); if (a <= 0) return;
  ctx.save(); ctx.globalAlpha = a; const [l1, l2] = o.text.split('|'); const x = W * 0.055, y = H * 0.1;
  const wipe = E.outExpo(prog(lt, 0, 0.7));
  ctx.font = font(64, 900); const w1 = ctx.measureText(l1).width; ctx.font = font(34, 800); ctx.letterSpacing = '5px'; const w2 = l2 ? ctx.measureText(l2).width : 0; ctx.letterSpacing = '0px';
  const bw = (Math.max(w1, w2) + 70) * wipe;
  ctx.fillStyle = 'rgba(0,0,0,0.55)'; ctx.fillRect(x, y - 52, bw, l2 ? 150 : 104); ctx.fillStyle = '#FFC21A'; ctx.fillRect(x, y - 52, 10, l2 ? 150 : 104);
  ctx.save(); ctx.beginPath(); ctx.rect(x, y - 60, bw, 170); ctx.clip();
  outlinedText(ctx, l1, x + 36, y, { size: 64, color: '#FFFFFF', stroke: 6, align: 'left' });
  if (l2) { ctx.font = font(34, 800); ctx.letterSpacing = '5px'; ctx.fillStyle = '#FFD60A'; ctx.textBaseline = 'middle'; ctx.textAlign = 'left'; ctx.fillText(l2, x + 38, y + 62); }
  ctx.restore(); ctx.restore();
}

// ---------------- brand: AUREN sun emblem ----------------
function drawSun(ctx, x, y, r, { stripes = 1 } = {}) {
  ctx.save();
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.clip();
  const g = ctx.createLinearGradient(0, y - r, 0, y + r);
  g.addColorStop(0, C.gold); g.addColorStop(0.5, C.orange); g.addColorStop(1, C.pink);
  ctx.fillStyle = g; ctx.fillRect(x - r, y - r, 2 * r, 2 * r);
  // synthwave cut lines in the lower half
  ctx.globalCompositeOperation = 'destination-out';
  for (let k = 0; k < 4; k++) {
    const yy = y + r * (0.18 + k * 0.22), hh = r * (0.05 + k * 0.035) * stripes;
    ctx.fillRect(x - r, yy, 2 * r, hh);
  }
  ctx.restore();
}
function drawStamp(ctx, t) {
  const st = TL.stamp; if (!st) return; const lt = t - st.t; const dur = 0.8;
  if (lt < 0 || lt > dur) return;
  const s = lt < 2 / FPS ? lerp(2.4, 1, lt * FPS / 2) : 1 - E.inExpo(prog(lt, dur - 0.12, dur));
  const sh = lt < 0.2 ? (hash(Math.floor(t * FPS)) - 0.5) * 18 * (1 - lt / 0.2) : 0;
  ctx.save(); ctx.translate(W / 2 + sh, H * 0.3); ctx.rotate(-0.07); ctx.scale(s, s);
  ctx.fillStyle = 'rgba(11,10,16,0.88)'; roundRect(ctx, -250, -78, 500, 156, 30); ctx.fill();
  ctx.strokeStyle = C.orange; ctx.lineWidth = 6; roundRect(ctx, -250, -78, 500, 156, 30); ctx.stroke();
  drawSun(ctx, -150, 0, 52);
  ctx.font = font(84); ctx.letterSpacing = '6px'; ctx.fillStyle = C.white; ctx.textBaseline = 'middle'; ctx.textAlign = 'left';
  ctx.fillText('AUREN', -80, 4);
  ctx.restore();
}
function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}

// ---------------- overlays ----------------
function drawArrow(ctx, o, r, t, shot) {
  const lt = t - o.t; if (lt < 0) return;
  const p = toScreen(r, o.x, o.y);
  const dirs = { 'up-right': [1, -1], 'up-left': [-1, -1], 'down-right': [1, 1], 'down-left': [-1, 1] };
  const [dx, dy] = dirs[o.from] || [1, -1];
  const bob = 7 * Math.sin(t * Math.PI * 4);
  const tip = { x: p.x - dx * 46, y: p.y - dy * 46 + bob };
  const st = { x: tip.x + dx * 230, y: tip.y + dy * 300 };
  const ctl = { x: tip.x + dx * 250, y: tip.y + dy * 40 };
  const d = E.outCubic(prog(lt, 0, 5 / FPS));
  const q = (u) => ({ x: (1 - u) ** 2 * st.x + 2 * (1 - u) * u * ctl.x + u * u * tip.x, y: (1 - u) ** 2 * st.y + 2 * (1 - u) * u * ctl.y + u * u * tip.y });
  const path = () => { ctx.beginPath(); for (let i = 0; i <= 30; i++) { const pt = q(d * i / 30); i ? ctx.lineTo(pt.x, pt.y) : ctx.moveTo(pt.x, pt.y); } };
  ctx.save(); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  path(); ctx.strokeStyle = '#000'; ctx.lineWidth = 34; ctx.stroke();
  path(); ctx.strokeStyle = C.orange; ctx.lineWidth = 18; ctx.stroke();
  if (d > 0.6) {
    const a = q(d), b = q(d - 0.04); const ang = Math.atan2(a.y - b.y, a.x - b.x); const hs = 46;
    const head = () => { ctx.beginPath(); ctx.moveTo(a.x + Math.cos(ang) * hs * 0.55, a.y + Math.sin(ang) * hs * 0.55); ctx.lineTo(a.x + Math.cos(ang + 2.4) * hs, a.y + Math.sin(ang + 2.4) * hs); ctx.lineTo(a.x + Math.cos(ang - 2.4) * hs, a.y + Math.sin(ang - 2.4) * hs); ctx.closePath(); };
    head(); ctx.strokeStyle = '#000'; ctx.lineWidth = 16; ctx.stroke(); ctx.fillStyle = C.orange; ctx.fill();
  }
  ctx.restore();
}
function drawRing(ctx, o, r, t) {
  const lt = t - o.t; if (lt < 0) return;
  const p = toScreen(r, o.x, o.y); const rad = o.r * r.srcH * p.k;
  const d = E.outCubic(prog(lt, 0, 7 / FPS));
  const ring = () => { ctx.beginPath(); for (let i = 0; i <= 80 * d; i++) { const a = -2.2 + i / 80 * Math.PI * 2.15; const k = 1 + 0.05 * Math.sin(i * 0.3); const x = p.x + Math.cos(a) * rad * k * 1.1, y = p.y + Math.sin(a) * rad * k; i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); } };
  ctx.save(); ctx.lineCap = 'round';
  ring(); ctx.strokeStyle = '#000'; ctx.lineWidth = 26; ctx.stroke();
  ring(); ctx.strokeStyle = C.orange; ctx.lineWidth = 13; ctx.stroke();
  ctx.restore();
}
function drawLoc(ctx, o, t, shot) {
  const lt = t - o.t; if (lt < 0) return;
  const sx = lerp(-520, 0, E.outExpo(prog(lt, 0, 7 / FPS)));
  ctx.save(); ctx.font = font(40, 800); ctx.letterSpacing = '3px';
  const w = ctx.measureText(o.text).width + 112;
  ctx.translate((W - w) / 2 + sx, H * 0.205);
  ctx.shadowColor = 'rgba(0,0,0,0.45)'; ctx.shadowBlur = 16; ctx.shadowOffsetY = 6;
  ctx.fillStyle = '#FFC21A'; roundRect(ctx, 0, -36, w, 72, 36); ctx.fill(); ctx.shadowColor = 'transparent';
  // pin
  ctx.fillStyle = C.ink; ctx.beginPath(); ctx.arc(44, -6, 15, Math.PI, 0); ctx.lineTo(44, 22); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#FFC21A'; ctx.beginPath(); ctx.arc(44, -6, 6, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = C.ink; ctx.textBaseline = 'middle'; ctx.fillText(o.text, 76, 2);
  ctx.restore();
}
function drawMapLabel(ctx, o, r, t) {
  const lt = t - o.t; if (lt < 0) return;
  const p = toScreen(r, o.x, o.y); const s = E.outBack(prog(lt, 0, 6 / FPS), 2.2);
  ctx.save(); ctx.translate(p.x, p.y - 40); ctx.scale(s, s);
  outlinedText(ctx, o.text, 0, 0, { size: 64, color: C.cyan, stroke: 9 });
  ctx.restore();
}
function drawBigTag(ctx, o, t) {
  const lt = t - o.t; if (lt < 0) return;
  const s = lt < 3 / FPS ? lerp(1.5, 1, E.outCubic(lt * FPS / 3)) : 1;
  ctx.save(); ctx.translate(W / 2, H * 0.3); ctx.scale(s, s);
  outlinedText(ctx, o.text, 0, 0, { size: 168, color: C.cyan, stroke: 16, track: 10 });
  ctx.restore();
}
function drawPause(ctx, o, t) {
  const lt = t - o.t; if (lt < 0) return;
  const s = E.outBack(prog(lt, 0, 6 / FPS), 2.4);
  ctx.save(); ctx.translate(W / 2, H * 0.33); ctx.scale(s, s);
  ctx.fillStyle = 'rgba(11,10,16,0.78)'; roundRect(ctx, -190, -70, 380, 140, 36); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = 4; roundRect(ctx, -190, -70, 380, 140, 36); ctx.stroke();
  ctx.fillStyle = C.white; ctx.fillRect(-140, -32, 20, 64); ctx.fillRect(-106, -32, 20, 64);
  ctx.font = font(52, 800); ctx.letterSpacing = '4px'; ctx.textBaseline = 'middle'; ctx.textAlign = 'left'; ctx.fillText('PAUSED', -60, 4);
  ctx.restore();
}
function drawBigText(ctx, o, t) {
  const lt = t - o.t; if (lt < 0 || (o.t1 && t >= o.t1)) return;
  const size = o.size || 150, y = H * (o.y ?? 0.27);
  let s = 1, rot = 0;
  if (o.style === 'slam') { s = lt < 3 / FPS ? lerp(2.6, 1, E.outCubic(lt * FPS / 3)) : 1 + 0.03 * Math.sin(lt * 6); rot = -0.04; }
  else if (o.style === 'fade') s = lerp(1.06, 1, E.outCubic(prog(lt, 0, 1.2)));
  else s = lerp(1.25, 1, E.outCubic(prog(lt, 0, 4 / FPS)));
  const lines = o.text.split('|');
  ctx.save(); if (o.style === 'fade') ctx.globalAlpha = Math.min(prog(lt, 0, 0.7), o.t1 ? clamp((o.t1 - t) / 0.5) : 1); ctx.translate(W / 2, y); ctx.rotate(rot); ctx.scale(s, s);
  ctx.font = font(size); const maxW = Math.max(...lines.map((l) => ctx.measureText(l).width)); const k = Math.min(1, W * 0.87 / maxW);
  ctx.scale(k, k);
  if (o.style === 'slam') { ctx.shadowColor = 'rgba(255,90,31,0.9)'; ctx.shadowBlur = 60; }
  lines.forEach((l, i) => outlinedText(ctx, l, 0, (i - (lines.length - 1) / 2) * size * 1.02, { size, color: C[o.color] || C.white, stroke: Math.round(size * 0.09) }));
  ctx.restore();
}
function drawPin(ctx, o, r, t) {
  const lt = t - o.t; if (lt < 0) return;
  const p = toScreen(r, o.x, o.y);
  for (let k = 0; k < 3; k++) { const ph = ((lt * 1.2 + k / 3) % 1); ctx.beginPath(); ctx.arc(p.x, p.y, 20 + ph * 150, 0, Math.PI * 2); ctx.strokeStyle = `rgba(232,32,42,${(1 - ph) * 0.9})`; ctx.lineWidth = 8 * (1 - ph) + 2; ctx.stroke(); }
  const s = E.outBack(prog(lt, 0, 6 / FPS), 2.5);
  ctx.save(); ctx.translate(p.x, p.y); ctx.scale(s, s);
  ctx.fillStyle = C.red; ctx.strokeStyle = '#fff'; ctx.lineWidth = 7;
  ctx.beginPath(); ctx.arc(0, -70, 34, Math.PI * 0.85, Math.PI * 0.15); ctx.lineTo(0, -6); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(0, -72, 12, 0, Math.PI * 2); ctx.fill();
  if (o.label) { const ls = prog(lt, 0.25, 0.45); ctx.globalAlpha = ls; outlinedText(ctx, o.label, 0, -150, { size: 56, color: C.white, stroke: 8 }); }
  ctx.restore();
}
function drawSpeedo(ctx, o, t) {
  const lt = t - o.t; if (lt < 0) return;
  const cx = W / 2, cy = H * 0.3, R0 = 230;
  const fill = E.outCubic(prog(lt, 0.1, 0.9)), val = Math.round((o.value || 80) * fill);
  ctx.save();
  // motion streaks behind
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 26; i++) { const y = H * (0.12 + hash(i) * 0.5), len = 200 + hash(i * 3) * 500, x = ((hash(i * 7) * W * 2 - lt * 2600 * (0.6 + hash(i))) % (W + len) + W + len) % (W + len) - len;
    ctx.strokeStyle = `rgba(255,220,140,${0.12 + 0.2 * hash(i * 5)})`; ctx.lineWidth = 3 + hash(i * 9) * 5; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + len, y); ctx.stroke(); }
  ctx.globalCompositeOperation = 'source-over';
  const s = E.outBack(prog(lt, 0, 6 / FPS), 2); ctx.translate(cx, cy); ctx.scale(s, s);
  ctx.fillStyle = 'rgba(5,8,14,0.72)'; ctx.beginPath(); ctx.arc(0, 0, R0 + 40, 0, Math.PI * 2); ctx.fill();
  const a0 = Math.PI * 0.8, a1 = Math.PI * 2.2;
  ctx.lineCap = 'round'; ctx.lineWidth = 26; ctx.strokeStyle = 'rgba(255,255,255,0.15)'; ctx.beginPath(); ctx.arc(0, 0, R0, a0, a1); ctx.stroke();
  const g = ctx.createLinearGradient(-R0, 0, R0, 0); g.addColorStop(0, '#FFE28A'); g.addColorStop(0.6, '#FFC21A'); g.addColorStop(1, '#FF5A1F');
  ctx.strokeStyle = g; ctx.shadowColor = 'rgba(255,170,40,0.8)'; ctx.shadowBlur = 30; ctx.beginPath(); ctx.arc(0, 0, R0, a0, a0 + (a1 - a0) * fill * 0.86); ctx.stroke(); ctx.shadowBlur = 0;
  for (let k = 0; k <= 10; k++) { const a = a0 + (a1 - a0) * k / 10 * 0.86 / 0.86 * 0.86; ctx.strokeStyle = 'rgba(255,255,255,0.6)'; ctx.lineWidth = k % 5 ? 3 : 6; ctx.beginPath(); ctx.moveTo(Math.cos(a) * (R0 - 50), Math.sin(a) * (R0 - 50)); ctx.lineTo(Math.cos(a) * (R0 - 30), Math.sin(a) * (R0 - 30)); ctx.stroke(); }
  const na = a0 + (a1 - a0) * fill * 0.86; ctx.strokeStyle = '#fff'; ctx.lineWidth = 8; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(Math.cos(na) * (R0 - 70), Math.sin(na) * (R0 - 70)); ctx.stroke();
  ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(0, 0, 16, 0, Math.PI * 2); ctx.fill();
  outlinedText(ctx, '~' + val, 0, 95, { size: 130, color: '#FFC21A', stroke: 10 });
  outlinedText(ctx, 'KM/H', 0, 185, { size: 54, color: '#fff', stroke: 7 });
  ctx.restore();
}
function drawOverlays(ctx, shot, r, t) {
  for (const o of shot.overlays) {
    if (o.type === 'speedo') drawSpeedo(ctx, o, t);
    if (o.type === 'scale') drawScale(ctx, o, t);
    if (o.type === 'tag') drawTag(ctx, o, t, shot);
    if (o.type === 'chapter') drawChapter(ctx, o, t, shot);
    if (o.type === 'lower') drawLower(ctx, o, t, shot);
    if (o.type === 'brand') drawBrandMark(ctx, o, t, shot);
    if (o.type === 'bigtext') drawBigText(ctx, o, t);
    if (o.type === 'pin' && r) drawPin(ctx, o, r, t);
    if (!r && ['arrow', 'ring', 'maplabel'].includes(o.type)) continue;
    if (o.type === 'arrow') drawArrow(ctx, o, r, t, shot);
    if (o.type === 'ring') drawRing(ctx, o, r, t);
    if (o.type === 'loc') drawLoc(ctx, o, t, shot);
    if (o.type === 'maplabel') drawMapLabel(ctx, o, r, t);
    if (o.type === 'bigtag') drawBigTag(ctx, o, t);
    if (o.type === 'pause') drawPause(ctx, o, t);
  }
}

// ---------------- headline (hook) ----------------
function drawHeadline(ctx, t) {
  const h = TL.headline; if (t >= h.t1) return;
  const out = E.inExpo(prog(t, h.t1 - 5 / FPS, h.t1));
  const g = ctx.createLinearGradient(0, 0, 0, H * 0.34);
  g.addColorStop(0, `rgba(0,0,0,${0.55 * (1 - out)})`); g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H * 0.34);
  h.lines.forEach((line, i) => {
    const lt = t - i * 0.12; if (lt < 0) return;
    let size = 112; ctx.font = font(size, 900, true); const w = ctx.measureText(line).width; if (w > 950) size = Math.floor(size * 950 / w);
    const s = lerp(1.18, 1, E.outCubic(prog(lt, 0, 3 / FPS)));
    ctx.save(); ctx.translate(W / 2, H * 0.105 + i * size * 1.08 - out * 260); ctx.scale(s, s);
    outlinedText(ctx, line, 0, 0, { size, color: i ? C.pink : C.white, stroke: 12, italic: true });
    ctx.restore();
  });
}

// ---------------- transitions ----------------
function zoomStreak(ctx, src, amt) {
  ctx.drawImage(src, 0, 0);
  for (let k = 1; k <= 5; k++) { const z = 1 + amt * k * 0.035; ctx.globalAlpha = 0.22; ctx.drawImage(src, W / 2 - W * z / 2, H / 2 - H * z / 2, W * z, H * z); }
  ctx.globalAlpha = 1;
}
function glitch(ctx, src, f, amt) {
  const t = tmp.getContext('2d'); t.drawImage(src, 0, 0);
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  ctx.fillStyle = '#000'; ctx.globalCompositeOperation = 'source-over'; ctx.fillRect(0, 0, W, H);
  ctx.globalCompositeOperation = 'lighter';
  const d = 26 * amt;
  [['#FF0000', -d], ['#00FF00', 0], ['#0000FF', d]].forEach(([c, dx]) => {
    t.globalCompositeOperation = 'source-over'; t.drawImage(src, 0, 0); t.globalCompositeOperation = 'multiply'; t.fillStyle = c; t.fillRect(0, 0, W, H);
    ctx.drawImage(tmp, dx, 0);
  });
  ctx.restore();
  for (let i = 0; i < 9; i++) {
    const y = hash(f * 7.1 + i) * H, h = 20 + hash(f * 3.3 + i) * 150, dx = (hash(f * 1.7 + i * 5) - 0.5) * 220 * amt;
    ctx.drawImage(src, 0, y, W, h, dx, y, W, h);
    if (hash(f + i * 9) > 0.7) { ctx.fillStyle = [C.cyan, C.pink, C.gold][i % 3]; ctx.globalAlpha = 0.5; ctx.fillRect(hash(i + f) * W, y, 60 + hash(i * 2 + f) * 300, h * 0.25); ctx.globalAlpha = 1; }
  }
}

// ---------------- fire FX ----------------
function embers(ctx, t, amount = 1) {
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  const n = Math.round(70 * amount);
  for (let i = 0; i < n; i++) {
    const sp = 120 + hash(i * 3.1) * 260, life = H / sp;
    const ph = ((t + hash(i) * life) % life) / life;
    const x = hash(i * 7.7) * W + Math.sin(t * (1 + hash(i)) + i) * 40, y = H * (1.05 - ph * 1.1);
    const r = 2 + hash(i * 5.3) * 5;
    ctx.globalAlpha = Math.sin(ph * Math.PI) * (0.5 + 0.5 * hash(i * 9.1));
    const g = ctx.createRadialGradient(x, y, 0, x, y, r * 4); g.addColorStop(0, '#FFE3A0'); g.addColorStop(0.3, '#FF8A2A'); g.addColorStop(1, 'rgba(255,60,0,0)');
    ctx.fillStyle = g; ctx.fillRect(x - r * 4, y - r * 4, r * 8, r * 8);
  }
  ctx.restore();
}
function heatHaze(ctx, src, t, amp = 6) {
  const strip = 16;
  for (let y = 0; y < H; y += strip) { const off = amp * Math.sin(y * 0.03 + t * 9) * (0.5 + 0.5 * Math.sin(y * 0.007 - t * 2)); ctx.drawImage(src, 0, y, W, strip, off, y, W, strip); }
}
function oldFilm(ctx, t) {
  const f = Math.floor(t * FPS);
  ctx.save();
  ctx.globalCompositeOperation = 'saturation'; ctx.fillStyle = '#808080'; ctx.fillRect(0, 0, W, H);
  ctx.globalCompositeOperation = 'multiply'; ctx.fillStyle = '#C9A26B'; ctx.fillRect(0, 0, W, H);
  ctx.globalCompositeOperation = 'source-over';
  ctx.fillStyle = `rgba(0,0,0,${0.08 + 0.08 * hash(f)})`; ctx.fillRect(0, 0, W, H);           // flicker
  ctx.strokeStyle = 'rgba(255,245,220,0.35)'; ctx.lineWidth = 2;
  for (let i = 0; i < 3; i++) if (hash(f * 3 + i) > 0.55) { const x = hash(f * 7 + i) * W; ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x + 6, H); ctx.stroke(); }
  for (let i = 0; i < 40; i++) { ctx.fillStyle = `rgba(20,14,8,${0.4 * hash(f + i * 13)})`; ctx.beginPath(); ctx.arc(hash(f * 11 + i) * W, hash(f * 5 + i * 3) * H, 1 + hash(i + f) * 3, 0, Math.PI * 2); ctx.fill(); }
  const vg = ctx.createRadialGradient(W / 2, H / 2, H * 0.25, W / 2, H / 2, H * 0.65); vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(30,18,6,0.7)');
  ctx.fillStyle = vg; ctx.fillRect(0, 0, W, H);
  ctx.restore();
}
// cross-section: ground cracks, collapses into a crater, gas escapes
function drawCollapse(ctx, lt, dur, cStart = 0) {
  const p = clamp((lt - cStart) / (dur - cStart));
  const g = ctx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#0E0A14'); g.addColorStop(0.45, '#2A1A18'); g.addColorStop(1, '#120B08');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  const gy = H * 0.5;                       // ground surface
  const sink = E.inOutCubic(prog(p, 0.18, 0.55));
  const crater = (x) => { const d = (x - W / 2) / 330; return d * d < 1 ? (1 - d * d) * 420 * sink : 0; };
  const layers = [['#D8B17A', 0], ['#B88A55', 60], ['#8E6238', 150], ['#6A4528', 260], ['#4A2E1C', 380]];
  layers.forEach(([c, dy], i) => {
    ctx.beginPath(); ctx.moveTo(0, H);
    for (let x = 0; x <= W; x += 12) { const sh = i === 0 ? 0 : (hash(i * 31 + x) - 0.5) * 6; ctx.lineTo(x, gy + dy + crater(x) * (1 - i * 0.12) + sh); }
    ctx.lineTo(W, H); ctx.closePath(); ctx.fillStyle = c; ctx.fill();
  });
  // cracks before the collapse
  const cr = prog(p, 0.02, 0.2);
  if (cr > 0 && sink < 0.95) {
    ctx.strokeStyle = '#1A0E08'; ctx.lineWidth = 6; ctx.lineJoin = 'round';
    for (let k = 0; k < 6; k++) { ctx.beginPath(); let x = W / 2 + (k - 2.5) * 95, y = gy + crater(x); ctx.moveTo(x, y);
      for (let j = 1; j < 7 * cr; j++) { x += (hash(k * 13 + j) - 0.5) * 50; y += 40; ctx.lineTo(x, y + crater(x)); } ctx.stroke(); }
  }
  // drilling: string goes down while the rig vibrates
  const rx = W / 2 + 40, fall = E.inCubic(prog(p, 0.3, 0.6));
  if (cStart > 0 && p < 0.35) {
    const dp = clamp(lt / cStart); const depth = 80 + dp * 520;
    ctx.save(); ctx.globalAlpha = 1 - prog(p, 0.25, 0.35);
    ctx.strokeStyle = '#9A9AA2'; ctx.lineWidth = 10; ctx.beginPath(); ctx.moveTo(rx, gy - 20); ctx.lineTo(rx, gy + depth); ctx.stroke();
    ctx.fillStyle = '#C9C9D0'; ctx.beginPath(); ctx.moveTo(rx - 16, gy + depth); ctx.lineTo(rx + 16, gy + depth); ctx.lineTo(rx, gy + depth + 34); ctx.closePath(); ctx.fill();
    for (let i = 0; i < 14; i++) { const ph = (lt * 1.5 + hash(i)) % 1; ctx.fillStyle = `rgba(216,177,122,${0.5 * (1 - ph)})`; ctx.beginPath(); ctx.arc(rx + (hash(i * 3) - 0.5) * 220 * ph, gy - 10 - ph * 120, 10 + ph * 40, 0, Math.PI * 2); ctx.fill(); }
    ctx.restore();
    ctx.globalAlpha = 1 - prog(p, 0.0, 0.08); outlinedText(ctx, 'PERFURAÇÃO SOVIÉTICA', W / 2, H * 0.18, { size: 70, color: '#F2E2C2', stroke: 9 }); ctx.globalAlpha = 1;
  }
  const vib = cStart > 0 && p <= 0 ? Math.sin(lt * 60) * 3 : 0;
  ctx.save(); ctx.translate(rx + vib, gy + fall * 380); ctx.rotate(fall * 0.9); ctx.globalAlpha = 1 - prog(p, 0.55, 0.62);
  ctx.strokeStyle = '#D9C6A5'; ctx.lineWidth = 11; ctx.lineJoin = 'round';
  ctx.beginPath(); ctx.moveTo(-95, 0); ctx.lineTo(0, -430); ctx.lineTo(95, 0); ctx.moveTo(-72, -100); ctx.lineTo(72, -100); ctx.moveTo(-48, -210); ctx.lineTo(48, -210); ctx.moveTo(-26, -320); ctx.lineTo(26, -320); ctx.moveTo(-72, -100); ctx.lineTo(48, -210); ctx.moveTo(72, -100); ctx.lineTo(-48, -210); ctx.stroke();
  ctx.fillStyle = '#FF5A1F'; ctx.beginPath(); ctx.arc(0, -440, 9, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
  // debris
  for (let i = 0; i < 60; i++) { const d = prog(p, 0.25 + hash(i) * 0.2, 0.6 + hash(i) * 0.15); if (d <= 0 || d >= 1) continue;
    const x = W / 2 + (hash(i * 3) - 0.5) * 600 * (1 - d * 0.6), y = gy + d * d * 420 * sink; ctx.fillStyle = '#7A5534'; ctx.fillRect(x, y, 6 + hash(i) * 12, 6 + hash(i * 2) * 12); }
  // gas plumes
  const gas = prog(p, 0.55, 1);
  if (gas > 0) { ctx.save(); ctx.globalCompositeOperation = 'screen';
    for (let i = 0; i < 26; i++) { const ph = (gas * 1.6 + hash(i)) % 1; const x = W / 2 + (hash(i * 5) - 0.5) * 420 + Math.sin(ph * 6 + i) * 40, y = gy + 260 - ph * 760;
      const rr = 60 + ph * 160; const gg = ctx.createRadialGradient(x, y, 0, x, y, rr); gg.addColorStop(0, `rgba(170,220,150,${0.35 * (1 - ph) * gas})`); gg.addColorStop(1, 'rgba(170,220,150,0)');
      ctx.fillStyle = gg; ctx.fillRect(x - rr, y - rr, rr * 2, rr * 2); }
    ctx.restore();
    ctx.globalAlpha = prog(p, 0.62, 0.72); outlinedText(ctx, 'GÁS NATURAL', W / 2, gy - 420, { size: 76, color: '#B8F0A0', stroke: 9 }); ctx.globalAlpha = 1; }
  // labels
  ctx.globalAlpha = 1 - prog(p, 0.25, 0.32); outlinedText(ctx, 'SOLO', W * 0.16, gy + 170, { size: 50, color: '#FFF', stroke: 7 }); ctx.globalAlpha = 1;
  { const a = prog(p, 0.5, 0.6); if (a > 0) { ctx.globalAlpha = a; ctx.strokeStyle = C.gold; ctx.lineWidth = 6; const x0 = W / 2 - 330, x1 = W / 2 + 330, yy = gy - 40;
    ctx.beginPath(); ctx.moveTo(x0, yy); ctx.lineTo(x1, yy); ctx.moveTo(x0, yy - 22); ctx.lineTo(x0, yy + 22); ctx.moveTo(x1, yy - 22); ctx.lineTo(x1, yy + 22); ctx.stroke();
    outlinedText(ctx, '≈ 70 M', W / 2, yy - 52, { size: 58, color: C.gold, stroke: 8 }); ctx.globalAlpha = 1; } }
}
// low-res photo: sharp full-width band over a blurred enlarged copy
async function drawBlurFill(ctx, shot, t) {
  const img = await loadImg(shot.src.type === 'clip' ? plateURL(shot, t) : shot.src.path); const cam = shot.cam;
  const p = (E[cam.ease] || E.inOutSine)(prog(t, shot.t0, shot.t1));
  const z = lerp(cam.from.z, cam.to.z, p), cx = lerp(cam.from.cx, cam.to.cx, p);
  const bs = Math.max(W / img.width, H / img.height) * 1.15;
  ctx.save(); ctx.filter = 'blur(38px) brightness(0.5) saturate(1.3)';
  ctx.drawImage(img, W / 2 - img.width * bs / 2, H / 2 - img.height * bs / 2, img.width * bs, img.height * bs); ctx.restore();
  const fw = W * z, fh = fw * img.height / img.width, fy = H * (shot.bandY ?? 0.45) - fh / 2;
  const fx = W / 2 - fw * clamp(cx, 0.5 / z, 1 - 0.5 / z);
  ctx.save(); ctx.beginPath(); ctx.rect(0, fy, W, fh); ctx.clip();
  ctx.filter = 'saturate(1.18) contrast(1.08)'; ctx.drawImage(img, fx, fy, fw, fh); ctx.restore();
  ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.fillRect(0, fy - 3, W, 3); ctx.fillRect(0, fy + fh, W, 3);
}
// Natural Earth map: zoom from a wide view to a country, gold highlight + pin
let GEO = null;
async function drawGeoMap(ctx, shot, t) {
  if (!GEO) GEO = await (await fetch('input/ne_countries.geojson')).json();
  const m = shot.src.map; const p = E.inOutCubic(prog(t, shot.t0, shot.t0 + (m.dur || (shot.t1 - shot.t0) * 0.8)));
  const lon0 = lerp(m.from.lon, m.to.lon, p), lat0 = lerp(m.from.lat, m.to.lat, p), span = Math.exp(lerp(Math.log(m.from.span), Math.log(m.to.span), p));
  const k = W / span; const X = (lon) => W / 2 + (lon - lon0) * k, Y = (lat) => H * 0.45 - (lat - lat0) * k * 1.04;
  ctx.fillStyle = '#071018'; ctx.fillRect(0, 0, W, H);
  const glow = ctx.createRadialGradient(W / 2, H * 0.45, 50, W / 2, H * 0.45, H * 0.8); glow.addColorStop(0, 'rgba(30,60,90,0.5)'); glow.addColorStop(1, 'rgba(0,0,0,0)'); ctx.fillStyle = glow; ctx.fillRect(0, 0, W, H);
  const poly = (rings) => { for (const ring of rings) { ring.forEach(([lo, la], i) => (i ? ctx.lineTo(X(lo), Y(la)) : ctx.moveTo(X(lo), Y(la)))); ctx.closePath(); } };
  let target = null;
  for (const f of GEO.features) {
    const g = f.geometry; if (!g) continue; const name = f.properties.ADMIN || f.properties.NAME;
    ctx.beginPath(); (g.type === 'Polygon' ? [g.coordinates] : g.coordinates).forEach(poly);
    if (name === m.country) { target = f; continue; }
    ctx.fillStyle = '#1C2630'; ctx.fill(); ctx.strokeStyle = 'rgba(160,190,210,0.35)'; ctx.lineWidth = 1.5; ctx.stroke();
  }
  if (target) {
    const g = target.geometry; ctx.beginPath(); (g.type === 'Polygon' ? [g.coordinates] : g.coordinates).forEach(poly);
    const hl = prog(t, shot.t0 + 0.3, shot.t0 + 1.0);
    ctx.save(); ctx.shadowColor = 'rgba(255,194,26,0.8)'; ctx.shadowBlur = 40 * hl; ctx.fillStyle = `rgba(255,194,26,${0.25 + 0.6 * hl})`; ctx.fill(); ctx.restore();
    ctx.strokeStyle = '#FFE28A'; ctx.lineWidth = 4; ctx.stroke();
  }
  if (m.label) { ctx.globalAlpha = prog(t, shot.t0 + 0.6, shot.t0 + 1.0); outlinedText(ctx, m.label, W / 2, H * 0.2, { size: 110, color: '#FFC21A', stroke: 11 }); ctx.globalAlpha = 1; }
  if (m.pin) {
    const lt = t - shot.t0 - (m.pinAt ?? 1.2); if (lt > 0) {
      const px = X(m.pin[0]), py = Y(m.pin[1]);
      for (let q = 0; q < 3; q++) { const ph = ((lt * 1.2 + q / 3) % 1); ctx.beginPath(); ctx.arc(px, py, 18 + ph * 140, 0, Math.PI * 2); ctx.strokeStyle = `rgba(232,32,42,${(1 - ph) * 0.9})`; ctx.lineWidth = 8 * (1 - ph) + 2; ctx.stroke(); }
      const s = E.outBack(prog(lt, 0, 6 / FPS), 2.5); ctx.save(); ctx.translate(px, py); ctx.scale(s, s);
      ctx.fillStyle = C.red; ctx.strokeStyle = '#fff'; ctx.lineWidth = 7; ctx.beginPath(); ctx.arc(0, -70, 34, Math.PI * 0.85, Math.PI * 0.15); ctx.lineTo(0, -6); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(0, -72, 12, 0, Math.PI * 2); ctx.fill();
      if (m.pinLabel) { ctx.globalAlpha = prog(lt, 0.25, 0.45); outlinedText(ctx, m.pinLabel, 0, -150, { size: 58, color: '#fff', stroke: 8 }); }
      ctx.restore();
    }
  }
}
// ---------------- Turritopsis life cycle (scientific animation) ----------------
function deepSea(ctx, t) {
  const g = ctx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#062B4A'); g.addColorStop(0.55, '#031B30'); g.addColorStop(1, '#010A14'); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 5; i++) { ctx.fillStyle = 'rgba(90,170,230,0.045)'; const x = W * (0.05 + 0.2 * i) + Math.sin(t * 0.3 + i) * 50; ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x + 120, 0); ctx.lineTo(x + 360, H); ctx.lineTo(x + 160, H); ctx.fill(); }
  for (let i = 0; i < 90; i++) { const y = ((hash(i * 7) * H - t * 12 * (0.4 + hash(i))) % H + H) % H; ctx.fillStyle = `rgba(170,220,255,${0.12 + 0.25 * hash(i)})`; ctx.beginPath(); ctx.arc(hash(i * 3) * W + Math.sin(t + i) * 6, y, 1.2 + hash(i * 5) * 2.4, 0, Math.PI * 2); ctx.fill(); }
  ctx.restore();
}
function medusa(ctx, x, y, s, t, { shrink = 0, tent = 1, alpha = 1, pulse = 1 } = {}) {
  // translucent bell with radial canals, red manubrium (typical of Turritopsis) and fine marginal tentacles
  const pz = 1 + 0.06 * Math.sin(t * 5) * pulse * (1 - shrink);
  const bw = 150 * s * (1 - 0.6 * shrink) * pz, bh = 165 * s * (1 - 0.45 * shrink) / pz;
  ctx.save(); ctx.translate(x, y); ctx.globalAlpha *= alpha;
  // tentacles
  const nT = 44, tl = 330 * s * tent * Math.pow(1 - shrink, 1.4);
  if (tl > 4) { ctx.lineWidth = 1.8 * s + 0.4; ctx.lineCap = 'round';
    for (let i = 0; i < nT; i++) { const u = i / (nT - 1) - 0.5, x0 = u * bw * 1.9;
      ctx.strokeStyle = `rgba(200,235,255,${0.35 + 0.25 * hash(i)})`; ctx.beginPath(); ctx.moveTo(x0, 0);
      for (let k = 1; k <= 12; k++) { const f = k / 12; ctx.lineTo(x0 + Math.sin(t * 2.2 + i * 0.7 + f * 5) * 18 * s * f + u * 40 * s * f, f * tl * (0.75 + 0.35 * hash(i * 3))); } ctx.stroke(); } }
  // bell
  const bell = () => { ctx.beginPath(); ctx.moveTo(-bw, 0); ctx.bezierCurveTo(-bw, -bh * 1.25, bw, -bh * 1.25, bw, 0); ctx.quadraticCurveTo(0, bh * 0.18, -bw, 0); ctx.closePath(); };
  const bg = ctx.createRadialGradient(0, -bh * 0.6, 10, 0, -bh * 0.4, bw * 1.3); bg.addColorStop(0, `rgba(${lerp(220, 255, shrink)},${lerp(245, 150, shrink)},${lerp(255, 130, shrink)},${0.38 + 0.4 * shrink})`); bg.addColorStop(1, `rgba(${lerp(120, 210, shrink)},${lerp(190, 70, shrink)},${lerp(240, 80, shrink)},${0.10 + 0.5 * shrink})`);
  bell(); ctx.fillStyle = bg; ctx.fill(); ctx.strokeStyle = 'rgba(210,240,255,0.75)'; ctx.lineWidth = 3 * s + 1; ctx.shadowColor = 'rgba(140,220,255,0.8)'; ctx.shadowBlur = 25 * s; ctx.stroke(); ctx.shadowBlur = 0;
  ctx.strokeStyle = 'rgba(230,250,255,0.35)'; ctx.lineWidth = 2 * s; for (const u of [-0.55, -0.18, 0.18, 0.55]) { ctx.beginPath(); ctx.moveTo(u * bw * 0.3, -bh * 0.9); ctx.quadraticCurveTo(u * bw * 0.8, -bh * 0.5, u * bw * 1.6, -2); ctx.stroke(); }
  // red manubrium / gonads
  const mg = ctx.createRadialGradient(0, -bh * 0.45, 2, 0, -bh * 0.45, bw * 0.45); mg.addColorStop(0, 'rgba(255,90,70,0.95)'); mg.addColorStop(1, 'rgba(200,30,40,0.5)');
  ctx.fillStyle = mg; ctx.beginPath(); ctx.ellipse(0, -bh * 0.42, bw * 0.32, bh * 0.38, 0, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}
function cystShape(ctx, x, y, r, t) {
  const g = ctx.createRadialGradient(x - r * 0.3, y - r * 0.4, r * 0.1, x, y, r); g.addColorStop(0, 'rgba(255,170,140,0.95)'); g.addColorStop(0.6, 'rgba(210,70,70,0.9)'); g.addColorStop(1, 'rgba(120,30,40,0.9)');
  ctx.save(); ctx.shadowColor = 'rgba(255,120,100,0.6)'; ctx.shadowBlur = 30; ctx.fillStyle = g; ctx.beginPath();
  for (let k = 0; k <= 40; k++) { const a = k / 40 * Math.PI * 2; const rr = r * (1 + 0.04 * Math.sin(a * 5 + t * 2)); k ? ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr * 0.85) : ctx.moveTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr * 0.85); }
  ctx.fill(); ctx.restore();
}
function polyp(ctx, x, y, h, open, t, s = 1) {
  // stalk + hydranth with a crown of filiform tentacles
  ctx.save(); ctx.strokeStyle = 'rgba(230,200,170,0.9)'; ctx.lineWidth = 9 * s; ctx.lineCap = 'round';
  const sw = Math.sin(t * 1.3 + x * 0.01) * 10 * s; ctx.beginPath(); ctx.moveTo(x, y); ctx.quadraticCurveTo(x + sw, y - h * 0.5, x + sw * 0.6, y - h); ctx.stroke();
  const hx = x + sw * 0.6, hy = y - h; const hg = ctx.createRadialGradient(hx, hy - 20 * s, 2, hx, hy - 20 * s, 40 * s); hg.addColorStop(0, '#FF9A7A'); hg.addColorStop(1, '#C8384A');
  ctx.fillStyle = hg; ctx.beginPath(); ctx.ellipse(hx, hy - 22 * s, 20 * s, 32 * s, 0, 0, Math.PI * 2); ctx.fill();
  if (open > 0) { ctx.strokeStyle = 'rgba(255,225,205,0.9)'; ctx.lineWidth = 2.5 * s; for (let k = 0; k < 12; k++) { const a = -Math.PI / 2 + (k / 11 - 0.5) * Math.PI * 1.5; const L = 60 * s * open;
    ctx.beginPath(); ctx.moveTo(hx, hy - 40 * s); ctx.quadraticCurveTo(hx + Math.cos(a) * L * 0.6, hy - 40 * s + Math.sin(a) * L * 0.6 - 10 * s, hx + Math.cos(a) * L + Math.sin(t * 2 + k) * 4, hy - 40 * s + Math.sin(a) * L); ctx.stroke(); } }
  ctx.restore();
}
function stageLabel(ctx, txt) {
  ctx.save(); ctx.font = font(34, 800); ctx.letterSpacing = '4px'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  const lw = ctx.measureText(txt).width + 56; ctx.fillStyle = 'rgba(0,0,0,0.5)'; roundRect(ctx, W / 2 - lw / 2, H * 0.17 - 30, lw, 60, 30); ctx.fill();
  ctx.strokeStyle = 'rgba(255,194,26,0.7)'; ctx.lineWidth = 2; roundRect(ctx, W / 2 - lw / 2, H * 0.17 - 30, lw, 60, 30); ctx.stroke();
  ctx.fillStyle = '#FFE28A'; ctx.fillText(txt, W / 2, H * 0.17 + 2);
  ctx.font = font(24, 800); ctx.fillStyle = 'rgba(255,255,255,0.55)'; ctx.fillText('ANIMAÇÃO CIENTÍFICA', W / 2, H * 0.115);
  ctx.restore();
}
function drawLifecycle(ctx, p, t) {
  deepSea(ctx, t);
  const floorY = H * 0.78;
  ctx.fillStyle = '#1B1A1F'; ctx.beginPath(); ctx.moveTo(0, floorY); for (let x = 0; x <= W; x += 30) ctx.lineTo(x, floorY + Math.sin(x * 0.012) * 18 + hash(x) * 6); ctx.lineTo(W, H); ctx.lineTo(0, H); ctx.fill();
  ctx.fillStyle = 'rgba(70,90,110,0.5)'; for (let i = 0; i < 60; i++) { ctx.beginPath(); ctx.arc(hash(i) * W, floorY + 20 + hash(i * 3) * (H - floorY - 20), 3 + hash(i * 5) * 9, 0, Math.PI * 2); ctx.fill(); }
  const cx = W / 2, cystY = floorY - 30;
  if (p < 0.45) {             // adult -> regression, sinking
    const shrink = E.inOutSine(prog(p, 0.2, 0.43));
    const y = lerp(H * 0.42 + Math.sin(t * 1.2) * 20 * (1 - shrink), cystY + 40, E.inOutSine(prog(p, 0.22, 0.45)));
    const fuse = prog(p, 0.39, 0.45);
    medusa(ctx, cx, y, 1.7, t, { shrink, tent: 1, pulse: 1 - shrink, alpha: 1 - fuse });
    if (fuse > 0) { ctx.save(); ctx.globalAlpha = fuse; cystShape(ctx, cx, y - 40, 70, t); ctx.restore(); }
    if (p > 0.2 && p < 0.44) { // arrows showing the body contracting
      ctx.save(); ctx.globalAlpha = Math.sin(Math.PI * prog(p, 0.2, 0.44)) * 0.9; ctx.strokeStyle = '#FFC21A'; ctx.lineWidth = 8; ctx.lineCap = 'round';
      for (const sgn of [-1, 1]) { const ax = cx + sgn * 330, ay = y - 120; ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(ax - sgn * 90, ay); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(ax - sgn * 90, ay); ctx.lineTo(ax - sgn * 60, ay - 22); ctx.moveTo(ax - sgn * 90, ay); ctx.lineTo(ax - sgn * 60, ay + 22); ctx.stroke(); }
      ctx.restore(); }
    stageLabel(ctx, p < 0.2 ? '1 · MEDUSA ADULTA' : '2 · REGRESSÃO DO CORPO');
  } else if (p < 0.55) {      // cyst
    cystShape(ctx, cx, cystY, 70 + 6 * Math.sin(t * 2), t); stageLabel(ctx, '3 · CISTO');
    ctx.save(); ctx.globalAlpha = prog(p, 0.46, 0.5); ctx.strokeStyle = '#FFC21A'; ctx.lineWidth = 6; ctx.setLineDash([14, 10]); ctx.beginPath(); ctx.arc(cx, cystY, 120, 0, Math.PI * 2); ctx.stroke(); ctx.restore();
  } else {                     // stolon + polyps, then medusae budding
    const gr = E.outCubic(prog(p, 0.55, 0.75));
    cystShape(ctx, cx, cystY, 70 * (1 - 0.6 * gr), t);
    ctx.strokeStyle = 'rgba(230,200,170,0.85)'; ctx.lineWidth = 10; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(cx - 380 * gr, cystY + 40); ctx.lineTo(cx + 380 * gr, cystY + 40); ctx.stroke();
    const spots = [-330, -165, 0, 165, 330];
    spots.forEach((dx, i) => { const g2 = E.outBack(prog(p, 0.58 + i * 0.03, 0.72 + i * 0.03), 1.4); if (g2 > 0) polyp(ctx, cx + dx, cystY + 40, (300 + 90 * hash(i)) * g2, prog(p, 0.66 + i * 0.03, 0.76 + i * 0.03), t, 1.6); });
    // new medusae bud from the polyps and swim up
    spots.forEach((dx, i) => { const b = prog(p, 0.8 + i * 0.025, 1); if (b <= 0) return; const sy = cystY + 40 - (300 + 90 * hash(i)) - 100;
      const y = sy - E.inOutSine(prog(b, 0.25, 1)) * (500 + 150 * hash(i * 3)); const x = cx + dx + Math.sin(t * 1.5 + i) * 30 * b;
      medusa(ctx, x, y, 0.5 + 0.2 * b, t + i, { tent: 0.6, pulse: 1 }); });
    stageLabel(ctx, p < 0.8 ? '4 · PÓLIPO' : '5 · NOVAS MEDUSAS');
  }
}

// explainer: Glaucus swallows Physalia stinging cells (nematocysts), carries them intact up a ceras and stores them in the cnidosac at its tip
function cerasPath(ctx, cx, top, base, wb, wt) {
  ctx.beginPath(); ctx.moveTo(cx - wb / 2, base);
  ctx.bezierCurveTo(cx - wb / 2, base - (base - top) * 0.5, cx - wt / 2 - 20, top + wt * 0.9, cx - wt / 2, top + wt / 2);
  ctx.arc(cx, top + wt / 2, wt / 2, Math.PI, 0);
  ctx.bezierCurveTo(cx + wt / 2 + 20, top + wt * 0.9, cx + wb / 2, base - (base - top) * 0.5, cx + wb / 2, base);
  ctx.closePath();
}
function capsule(ctx, x, y, a, glow, rot = 0) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(rot); ctx.globalAlpha *= a;
  ctx.shadowColor = 'rgba(140,240,255,0.9)'; ctx.shadowBlur = 10 + 18 * glow;
  ctx.fillStyle = `rgba(${200 + 55 * glow},250,255,0.92)`; ctx.beginPath(); ctx.ellipse(0, 0, 7, 13, 0, 0, Math.PI * 2); ctx.fill();
  ctx.shadowBlur = 0; ctx.strokeStyle = 'rgba(20,90,140,0.8)'; ctx.lineWidth = 1.4; ctx.beginPath();
  for (let k = 0; k <= 16; k++) { const yy = -9 + k * 1.1, xx = Math.sin(k * 1.4) * 3.2; k ? ctx.lineTo(xx, yy) : ctx.moveTo(xx, yy); } ctx.stroke();
  ctx.restore();
}
// dinoflagellates: water movement triggers blue flashes (scientific animation)
function drawDino(ctx, p, t, D) {
  const bg = ctx.createLinearGradient(0, 0, 0, H); bg.addColorStop(0, '#020a18'); bg.addColorStop(0.6, '#01060f'); bg.addColorStop(1, '#000307');
  ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
  const zs = 1 + 0.12 * p; ctx.save(); ctx.translate(W / 2, H / 2); ctx.scale(zs, zs); ctx.translate(-W / 2, -H / 2);
  // marine snow
  for (let i = 0; i < 260; i++) { const x = (hash(i * 3) * W * 1.2 - 0.1 * W + t * 8 * (hash(i) - 0.5)) , y = (hash(i * 7) * H + t * (6 + 10 * hash(i * 5))) % H;
    ctx.globalAlpha = 0.08 + 0.18 * hash(i * 11); ctx.fillStyle = '#9fc4e8'; ctx.fillRect(x, y, 1.5 + 2 * hash(i), 1.5 + 2 * hash(i)); }
  ctx.globalAlpha = 1;
  const fp = prog(p, 0.12, 0.78), yF = lerp(-0.25 * H, 1.25 * H, E.inOutSine(fp));
  const front = (x) => yF + 110 * Math.sin(x / 190 + t * 0.9) + 50 * Math.sin(x / 77 - t * 1.7);
  // water streaks along the moving front
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  for (let k = 0; k < 46; k++) {
    const off = (hash(k * 13) - 0.7) * 420, a = Math.max(0, 1 - Math.abs(off) / 420) * 0.22 * (fp > 0 && fp < 1 ? 1 : 0);
    if (a <= 0.01) continue; ctx.strokeStyle = `rgba(150,200,255,${a})`; ctx.lineWidth = 1 + 2.5 * hash(k * 17);
    ctx.beginPath(); for (let x = -40; x <= W + 40; x += 30) { const y = front(x) + off + 18 * Math.sin(x / 40 + k + t * 3); x === -40 ? ctx.moveTo(x, y) : ctx.lineTo(x, y); } ctx.stroke();
  }
  ctx.restore();
  const N = 120;
  for (let pass = 0; pass < 2; pass++) for (let i = 0; i < N; i++) {
    const depth = hash(i * 19); if ((depth < 0.45) !== (pass === 0)) continue;   // far layer first
    const r = lerp(7, 40, depth) * (0.8 + 0.4 * hash(i * 23));
    let x = hash(i * 29) * W, y = hash(i * 31) * H;
    x += 24 * Math.sin(t * 0.5 + i) + t * 6 * (hash(i * 37) - 0.5); y += 18 * Math.cos(t * 0.4 + i * 1.3) - t * 4 * depth;
    const dy = y - front(x), near = Math.exp(-(dy * dy) / (2 * 140 * 140));
    x += near * 40 * Math.sin(t * 6 + i); y += near * 24 * Math.cos(t * 5 + i);
    // flash when the disturbed water passes, then fades; some cells re-flash
    const hit = dy < 0 && fp > 0;
    let hp = 0; if (hit) { const yN = (y + 0.25 * H) / (1.5 * H); const hitP = 0.12 + 0.66 * clamp(yN); const dt = Math.max(0, (p - hitP) * D);
      hp = Math.exp(-dt * 1.8) + 0.35 * Math.max(0, Math.sin(t * (2 + 3 * hash(i * 41)) + i)) ** 6 + 0.12; }
    hp = clamp(hp) * (0.45 + 0.55 * depth);
    const base = 0.25 + 0.5 * depth;
    ctx.save(); ctx.translate(x, y); ctx.rotate(hash(i * 43) * 6 + t * 0.2 * (hash(i) - 0.5));
    if (hp > 0.02) { ctx.globalCompositeOperation = 'lighter'; const R = r * (3 + 4 * hp);
      const g = ctx.createRadialGradient(0, 0, 0, 0, 0, R); g.addColorStop(0, `rgba(190,245,255,${0.9 * hp})`); g.addColorStop(0.25, `rgba(40,170,255,${0.55 * hp})`); g.addColorStop(1, 'rgba(0,60,255,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, R, 0, Math.PI * 2); ctx.fill(); ctx.globalCompositeOperation = 'source-over'; }
    const tint = hp > 0.05 ? `rgba(120,220,255,${0.25 + 0.5 * hp})` : `rgba(170,205,235,${0.35 * base})`;
    if (hash(i * 47) < 0.55) {   // Noctiluca-like translucent sphere
      const g = ctx.createRadialGradient(-r * 0.3, -r * 0.3, r * 0.1, 0, 0, r); g.addColorStop(0, `rgba(210,235,255,${0.10 * base + 0.3 * hp})`); g.addColorStop(0.85, `rgba(120,170,220,${0.08 * base + 0.2 * hp})`); g.addColorStop(1, `rgba(200,230,255,${0.30 * base + 0.4 * hp})`);
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.fill(); ctx.strokeStyle = tint; ctx.lineWidth = 1.2; ctx.stroke();
      ctx.fillStyle = tint; ctx.beginPath(); ctx.ellipse(r * 0.15, -r * 0.1, r * 0.22, r * 0.16, 0, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = tint; ctx.lineWidth = 0.8; for (let k = 0; k < 6; k++) { const a = k * 1.05 + 0.3; ctx.beginPath(); ctx.moveTo(r * 0.15, -r * 0.1); ctx.lineTo(Math.cos(a) * r * 0.9, Math.sin(a) * r * 0.9); ctx.stroke(); }
      ctx.lineWidth = 1.4; ctx.beginPath(); ctx.moveTo(r * 0.9, r * 0.3); ctx.quadraticCurveTo(r * 1.4, r * 0.6 + 4 * Math.sin(t * 4 + i), r * 1.6, r * 1.2); ctx.stroke();
    } else {                     // armored dinoflagellate with girdle groove and flagellum
      const rr = r * 0.7; ctx.beginPath(); for (let k = 0; k < 7; k++) { const a = k / 7 * Math.PI * 2; const rk = rr * (k === 0 ? 1.35 : 1) * (0.9 + 0.1 * hash(i + k)); k ? ctx.lineTo(Math.cos(a) * rk, Math.sin(a) * rk * 1.15) : ctx.moveTo(Math.cos(a) * rk, Math.sin(a) * rk * 1.15); } ctx.closePath();
      ctx.fillStyle = `rgba(150,190,220,${0.10 * base + 0.3 * hp})`; ctx.fill(); ctx.strokeStyle = tint; ctx.lineWidth = 1.3; ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-rr, 0); ctx.quadraticCurveTo(0, rr * 0.35, rr, 0); ctx.stroke();
      ctx.lineWidth = 0.9; ctx.beginPath(); ctx.moveTo(0, rr * 1.1); for (let k = 1; k <= 8; k++) ctx.lineTo(4 * Math.sin(t * 9 + k + i), rr * 1.1 + k * rr * 0.18); ctx.stroke();
    }
    ctx.restore();
  }
  ctx.restore();
  // soft vignette
  const v = ctx.createRadialGradient(W / 2, H / 2, H * 0.25, W / 2, H / 2, H * 0.75); v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(0,0,0,0.65)'); ctx.fillStyle = v; ctx.fillRect(0, 0, W, H);
}
// mantis shrimp eye: photoreceptor classes + polarized light (scientific, not literal colours)
function eyeBg(ctx) {
  const bg = ctx.createLinearGradient(0, 0, 0, H); bg.addColorStop(0, '#041a2a'); bg.addColorStop(0.55, '#020d18'); bg.addColorStop(1, '#01060c');
  ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
}
function label(ctx, text, x, y, size, color, a = 1, align = 'center') {
  ctx.save(); ctx.globalAlpha = a; ctx.font = font(size, 800); ctx.letterSpacing = '3px'; ctx.textAlign = align; ctx.textBaseline = 'middle';
  ctx.shadowColor = 'rgba(0,0,0,0.9)'; ctx.shadowBlur = 10; ctx.fillStyle = color; ctx.fillText(text, x, y); ctx.restore();
}
function drawMantisEye(ctx, cx, cy, R, t, glowRows) {
  ctx.save(); ctx.translate(cx, cy); ctx.rotate(-0.25);
  // stalk
  ctx.fillStyle = '#2b8f7a'; ctx.beginPath(); ctx.ellipse(0, R * 1.25, R * 0.32, R * 0.7, 0, 0, Math.PI * 2); ctx.fill();
  // eye body (two hemispheres + midband)
  ctx.beginPath(); ctx.ellipse(0, 0, R * 1.25, R, 0, 0, Math.PI * 2); ctx.save(); ctx.clip();
  const g = ctx.createRadialGradient(-R * 0.4, -R * 0.4, R * 0.1, 0, 0, R * 1.3); g.addColorStop(0, '#d8d2c8'); g.addColorStop(0.6, '#8f8a86'); g.addColorStop(1, '#3d3a3a');
  ctx.fillStyle = g; ctx.fillRect(-R * 1.4, -R * 1.2, R * 2.8, R * 2.4);
  // ommatidia hex texture
  ctx.strokeStyle = 'rgba(40,35,35,0.35)'; ctx.lineWidth = 1;
  for (let y = -R; y < R; y += 16) for (let x = -R * 1.3; x < R * 1.3; x += 18) { ctx.beginPath(); ctx.arc(x + ((y / 16) % 2 ? 9 : 0), y, 7, 0, Math.PI * 2); ctx.stroke(); }
  // midband: 6 rows
  const bh = R * 0.42; ctx.fillStyle = 'rgba(20,24,30,0.85)'; ctx.fillRect(-R * 1.4, -bh / 2, R * 2.8, bh);
  for (let r = 0; r < 6; r++) {
    const y = -bh / 2 + (r + 0.5) * bh / 6, on = glowRows ? glowRows(r) : 0;
    ctx.fillStyle = `rgba(${on ? 120 : 90},${on ? 230 : 110},${on ? 255 : 130},${0.35 + 0.65 * on})`;
    for (let x = -R * 1.3; x < R * 1.3; x += 14) { ctx.beginPath(); ctx.arc(x + (r % 2) * 7, y, 4.2, 0, Math.PI * 2); ctx.fill(); }
    if (on > 0.05) { ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = `rgba(60,200,255,${0.35 * on})`; ctx.fillRect(-R * 1.4, y - bh / 12, R * 2.8, bh / 6); ctx.restore(); }
  }
  // pseudopupil
  ctx.fillStyle = 'rgba(0,0,0,0.55)'; ctx.beginPath(); ctx.ellipse(R * 0.25 + 6 * Math.sin(t * 0.8), 0, R * 0.12, R * 0.5, 0, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
  ctx.strokeStyle = 'rgba(255,255,255,0.25)'; ctx.lineWidth = 3; ctx.beginPath(); ctx.ellipse(0, 0, R * 1.25, R, 0, 0, Math.PI * 2); ctx.stroke();
  ctx.restore();
}
function drawEyeSci(ctx, p, t) {
  eyeBg(ctx);
  for (let i = 0; i < 160; i++) { ctx.globalAlpha = 0.06 + 0.12 * hash(i * 3); ctx.fillStyle = '#9fd3ff'; ctx.fillRect(hash(i) * W, (hash(i * 7) * H + t * 10 * hash(i * 5)) % H, 2, 2); }
  ctx.globalAlpha = 1;
  const A = p < 0.5, lp = A ? p / 0.5 : (p - 0.5) / 0.5;
  const pol = !A ? (r) => (r >= 4 ? clamp(prog(lp, 0.35, 0.55)) * (0.7 + 0.3 * Math.sin(t * 5 + r)) : 0) : null;
  const eyeY = H * 0.17;
  drawMantisEye(ctx, W / 2, eyeY, 190, t, A ? (r) => (lp > 0.35 ? 0.4 + 0.4 * Math.sin(t * 3 + r * 1.1) : 0) * prog(lp, 0.35, 0.5) : pol);
  label(ctx, A ? 'FAIXA CENTRAL DO OLHO' : 'FILEIRAS 5 E 6 DA FAIXA CENTRAL', W / 2, eyeY + 240, 30, '#FFD60A', prog(lp, 0.05, 0.15));
  if (A) {
    // spectral sensitivity chart (schematic)
    const x0 = 110, x1 = W - 110, yb = H * 0.5, hh = 280;
    ctx.save(); ctx.globalAlpha = prog(lp, 0, 0.08);
    ctx.strokeStyle = 'rgba(255,255,255,0.5)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(x0, yb - hh - 20); ctx.lineTo(x0, yb); ctx.lineTo(x1, yb); ctx.stroke();
    const sp = ctx.createLinearGradient(x0, 0, x1, 0); ['#6a00a8', '#3b2bff', '#00a6ff', '#00e07a', '#ffe600', '#ff7a00', '#e60000'].forEach((c, i) => sp.addColorStop(i / 6, c));
    ctx.fillStyle = sp; ctx.fillRect(x0, yb + 10, x1 - x0, 14);
    label(ctx, 'ULTRAVIOLETA', x0, yb + 52, 24, '#cfe8ff', 1, 'left'); label(ctx, 'VERMELHO', x1, yb + 52, 24, '#cfe8ff', 1, 'right');
    label(ctx, 'COMPRIMENTO DE ONDA DA LUZ', W / 2, yb + 92, 22, 'rgba(255,255,255,0.6)');
    ctx.restore();
    const curve = (mu, sig, a, col, lw) => { ctx.save(); ctx.globalAlpha = a; ctx.strokeStyle = col; ctx.lineWidth = lw; ctx.beginPath();
      for (let x = x0; x <= x1; x += 4) { const u = (x - x0) / (x1 - x0), y = yb - hh * Math.exp(-((u - mu) ** 2) / (2 * sig * sig)); x === x0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y); } ctx.stroke(); ctx.restore(); };
    const hA = prog(lp, 0.08, 0.25), mA = prog(lp, 0.3, 0.85), fade = 1 - 0.65 * prog(lp, 0.3, 0.4);
    [[0.38, 0.12], [0.6, 0.12], [0.68, 0.12]].forEach(([m, s], i) => curve(m, s, hA * fade * prog(hA, i / 3, i / 3 + 0.34), '#FFFFFF', 7));
    const nM = 12; for (let k = 0; k < nM; k++) { const m = 0.04 + k * 0.083; curve(m, 0.026, prog(mA, k / nM, k / nM + 0.12), '#5fe3ff', 4); }
    const count = Math.round(16 * mA);
    label(ctx, 'HUMANOS: 3 TIPOS DE CONES', W / 2, yb + 150, 34, '#FFFFFF', hA * fade + 0.0);
    label(ctx, `CAMARÃO-MANTIS: ATÉ ${Math.max(count, 0)} TIPOS`, W / 2, yb + 205, 40, '#5fe3ff', prog(lp, 0.3, 0.38));
    label(ctx, 'ESQUEMA SIMPLIFICADO · NÃO REPRESENTA AS CORES QUE ELE VÊ', W / 2, yb - hh - 45, 20, 'rgba(255,255,255,0.55)', prog(lp, 0.3, 0.4));
  } else {
    // polarized light: linear (several planes) + circular (helix) travelling toward the eye
    const yA = H * 0.40, yB = H * 0.515, xs = 70, xe = W - 70, ph = t * 6;
    const wave = (y, ang, a, circ) => { const xs2 = circ ? xs : xs + 70; ctx.save(); ctx.globalAlpha = a; ctx.lineWidth = 5; ctx.lineCap = 'round';
      for (let x = xs2; x < xe; x += 3) { const k = (x - xs) / 70 - ph, amp = 60, s = Math.sin(k), c = Math.cos(k);
        const dx = circ ? 0 : Math.sin(ang) * s * amp * 0.6, dy = circ ? s * amp : Math.cos(ang) * s * amp, depth = circ ? c : 1;
        ctx.strokeStyle = circ ? `rgba(255,214,10,${0.35 + 0.65 * (depth * 0.5 + 0.5)})` : 'rgba(95,227,255,0.95)';
        ctx.beginPath(); ctx.moveTo(x + dx, y + dy); ctx.lineTo(x + 3 + dx, y + dy); ctx.stroke(); }
      ctx.restore(); };
    const la = prog(lp, 0.02, 0.15), ca = prog(lp, 0.18, 0.3);
    const ang = [0, Math.PI / 4, -Math.PI / 4][Math.floor(t * 0.7) % 3];
    ctx.save(); ctx.globalAlpha = la; ctx.translate(W / 2, yA - 165 + 0); ctx.restore();
    ctx.save(); ctx.globalAlpha = la; ctx.translate(80, yA); ctx.rotate(-ang); ctx.strokeStyle = '#5fe3ff'; ctx.fillStyle = '#5fe3ff'; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(0, -55); ctx.lineTo(0, 55); ctx.stroke(); [[-1], [1]].forEach(([d]) => { ctx.beginPath(); ctx.moveTo(0, 62 * d); ctx.lineTo(-12, 44 * d); ctx.lineTo(12, 44 * d); ctx.fill(); }); ctx.restore();
    wave(yA, ang, la, false); label(ctx, 'LUZ POLARIZADA LINEAR', W / 2, yA - 110, 32, '#5fe3ff', la);
    wave(yB, 0, ca, true); label(ctx, 'LUZ POLARIZADA CIRCULAR', W / 2, yB + 110, 32, '#FFD60A', ca);
    // arrows toward the eye
    ctx.save(); ctx.globalAlpha = prog(lp, 0.3, 0.4); ctx.strokeStyle = 'rgba(255,255,255,0.6)'; ctx.lineWidth = 4; ctx.setLineDash([14, 12]); ctx.lineDashOffset = -t * 60;
    ctx.restore();
    label(ctx, 'O OLHO HUMANO NÃO DISTINGUE', W / 2, H * 0.615, 30, '#FFFFFF', prog(lp, 0.55, 0.65));
    label(ctx, 'ESSAS DIFERENÇAS NATURALMENTE', W / 2, H * 0.64, 30, '#FFFFFF', prog(lp, 0.55, 0.65));
  }
  const v = ctx.createRadialGradient(W / 2, H / 2, H * 0.3, W / 2, H / 2, H * 0.8); v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(0,0,0,0.6)'); ctx.fillStyle = v; ctx.fillRect(0, 0, W, H);
}
// slow-motion strike on a snail shell (scientific animation, side view, natural scale ratio)
function drawStrike(ctx, p, t, D) {
  const imp = 0.36;
  const sh = p > imp ? 14 * Math.exp(-(p - imp) * D * 2.5) : 0;
  ctx.save(); ctx.translate(sh * Math.sin(t * 60), sh * Math.cos(t * 47));
  const bg = ctx.createLinearGradient(0, 0, 0, H); bg.addColorStop(0, '#06364d'); bg.addColorStop(0.55, '#03202f'); bg.addColorStop(1, '#021018');
  ctx.fillStyle = bg; ctx.fillRect(-40, -40, W + 80, H + 80);
  // light rays
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  for (let k = 0; k < 7; k++) { const x = W * (0.1 + 0.13 * k) + 40 * Math.sin(t * 0.3 + k); const g = ctx.createLinearGradient(x, 0, x + 200, H * 0.7); g.addColorStop(0, 'rgba(120,200,230,0.10)'); g.addColorStop(1, 'rgba(120,200,230,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x + 70, 0); ctx.lineTo(x + 260, H * 0.7); ctx.lineTo(x + 160, H * 0.7); ctx.fill(); }
  ctx.restore();
  const zs = 1 + 0.18 * E.inOutSine(p); const gy = H * 0.6, sx = W * 0.62, sy = gy - 95;
  ctx.save(); ctx.translate(sx, sy); ctx.scale(zs, zs); ctx.translate(-sx, -sy);
  // sand + rubble
  const sg = ctx.createLinearGradient(0, gy, 0, H); sg.addColorStop(0, '#b99c6b'); sg.addColorStop(1, '#4b3b25'); ctx.fillStyle = sg;
  ctx.beginPath(); ctx.moveTo(-100, gy); for (let x = -100; x <= W + 100; x += 40) ctx.lineTo(x, gy + 10 * Math.sin(x / 90)); ctx.lineTo(W + 100, H + 100); ctx.lineTo(-100, H + 100); ctx.fill();
  for (let i = 0; i < 40; i++) { ctx.fillStyle = `rgba(${150 + 60 * hash(i)},${120 + 50 * hash(i * 2)},${90},0.8)`; ctx.beginPath(); ctx.ellipse(hash(i * 3) * W, gy + 20 + hash(i * 5) * 300, 8 + 18 * hash(i * 7), 5 + 8 * hash(i), 0, 0, Math.PI * 2); ctx.fill(); }
  // shell (snail) — cracks after impact
  const cr = clamp((p - imp) * 30), broken = p > imp + 0.02;
  ctx.save(); ctx.translate(sx, sy);
  const sR = 95;
  if (!broken) {
    const g = ctx.createRadialGradient(-30, -30, 10, 0, 0, sR * 1.2); g.addColorStop(0, '#f3e2c3'); g.addColorStop(0.6, '#c59a62'); g.addColorStop(1, '#6e4a26');
    ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(0, 0, sR * 1.15, sR, 0.2, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(90,55,25,0.8)'; ctx.lineWidth = 5; ctx.beginPath(); for (let a = 0; a < 14; a += 0.1) { const r = sR * 0.9 * Math.exp(-a * 0.16); const x = Math.cos(a) * r * 1.1, y = Math.sin(a) * r; a ? ctx.lineTo(x, y) : ctx.moveTo(x, y); } ctx.stroke();
    if (cr > 0) { ctx.strokeStyle = '#fff'; ctx.lineWidth = 3; for (let k = 0; k < 7; k++) { ctx.beginPath(); ctx.moveTo(-sR * 0.9, 0); let x = -sR * 0.9, y = 0; for (let s = 0; s < 5; s++) { x += 40 * cr; y += (hash(k * 9 + s) - 0.5) * 60 * cr; ctx.lineTo(x, y); } ctx.stroke(); } }
  } else {
    // remaining base half
    const g = ctx.createRadialGradient(20, 20, 10, 20, 20, sR); g.addColorStop(0, '#e9d3ad'); g.addColorStop(1, '#7a5530'); ctx.fillStyle = g;
    ctx.beginPath(); ctx.moveTo(-10, 10); ctx.lineTo(sR * 1.1, -10); ctx.quadraticCurveTo(sR * 1.1, sR, 10, sR * 0.95); ctx.quadraticCurveTo(-40, sR * 0.6, -10, 10); ctx.fill();
    ctx.fillStyle = 'rgba(70,40,20,0.9)'; ctx.beginPath(); ctx.ellipse(40, 40, 30, 22, 0, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
  // fragments (slow motion)
  if (broken) {
    const dt = (p - imp) * D * 0.35;   // slowed time
    for (let i = 0; i < 70; i++) {
      const a = -Math.PI * (0.15 + 0.85 * hash(i * 3)) + 0.2, v = 140 + 420 * hash(i * 5), s = 6 + 22 * hash(i * 7);
      const x = sx - 60 + Math.cos(a) * v * dt, y = sy + Math.sin(a) * v * dt + 120 * dt * dt;
      if (y > gy + 20) continue;
      ctx.save(); ctx.translate(x, y); ctx.rotate(hash(i) * 6 + dt * (3 + 6 * hash(i * 11)));
      ctx.fillStyle = i % 3 ? '#e2c597' : '#a87a45'; ctx.globalAlpha = 0.95;
      ctx.beginPath(); ctx.moveTo(-s, -s * 0.4); ctx.lineTo(s * 0.6, -s * 0.7); ctx.lineTo(s, s * 0.3); ctx.lineTo(-s * 0.3, s * 0.6); ctx.closePath(); ctx.fill(); ctx.restore();
    }
    for (let i = 0; i < 40; i++) { const r = 4 + 12 * hash(i * 13), x = sx - 80 + (hash(i * 17) - 0.5) * 200 + 10 * Math.sin(t * 3 + i), y = sy - (p - imp) * D * (40 + 80 * hash(i * 19)) + (hash(i) - 0.5) * 60;
      ctx.strokeStyle = 'rgba(220,245,255,0.6)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.stroke(); }
    // sand puff
    const pa = Math.exp(-(p - imp) * D * 0.6) * 0.5; const pg = ctx.createRadialGradient(sx - 40, gy, 0, sx - 40, gy, 300 + (p - imp) * D * 120);
    pg.addColorStop(0, `rgba(210,190,150,${pa})`); pg.addColorStop(1, 'rgba(210,190,150,0)'); ctx.fillStyle = pg; ctx.fillRect(sx - 600, gy - 500, 1200, 800);
  }
  // raptorial appendage (dactyl club) from the left, mantis colours
  const wind = p < 0.28 ? -0.35 * E.outCubic(prog(p, 0, 0.28)) : 0;
  const swing = p < 0.28 ? 0 : E.inCubic(prog(p, 0.28, imp));
  const ang = lerp(-1.25 + wind, 0.0, swing);
  const ax = W * 0.08, ay = gy - 200;
  ctx.save(); ctx.translate(ax, ay);
  // merus (upper segment)
  const L1 = 280, L2 = 230;
  const m1 = -0.45 + 0.2 * swing; ctx.rotate(m1);
  const seg = (L, w, c1, c2) => { const g = ctx.createLinearGradient(0, -w, 0, w); g.addColorStop(0, c1); g.addColorStop(1, c2); ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(0, -w); ctx.lineTo(L, -w * 0.8); ctx.quadraticCurveTo(L + w, 0, L, w * 0.8); ctx.lineTo(0, w); ctx.quadraticCurveTo(-w, 0, 0, -w); ctx.fill();
    for (let k = 0; k < 6; k++) { ctx.fillStyle = 'rgba(255,240,200,0.55)'; ctx.beginPath(); ctx.ellipse(L * (0.15 + 0.13 * k), (hash(k * 3 + L) - 0.5) * w, 9, 6, 0, 0, Math.PI * 2); ctx.fill(); } };
  seg(L1, 42, '#3fc49a', '#1d6f5a');
  ctx.translate(L1, 0); ctx.rotate(ang - m1 + 0.6);
  seg(L2, 34, '#ff8a3d', '#c2452a');
  // club (dactyl heel)
  ctx.translate(L2, 0); const cg = ctx.createRadialGradient(-6, -8, 4, 0, 0, 52); cg.addColorStop(0, '#ffd1e0'); cg.addColorStop(1, '#e0407a');
  ctx.fillStyle = cg; ctx.beginPath(); ctx.ellipse(10, 0, 56, 46, 0, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
  // motion streak during swing
  if (swing > 0 && p < imp + 0.01) { ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.strokeStyle = 'rgba(200,240,255,0.25)'; ctx.lineWidth = 60; ctx.beginPath(); ctx.arc(ax + 240, ay - 100, 330, -1.4, lerp(-1.4, -0.3, swing)); ctx.stroke(); ctx.restore(); }
  ctx.restore();
  // impact flash
  const fl = p > imp ? Math.exp(-(p - imp) * D * 4) : 0;
  if (fl > 0.01) { ctx.save(); ctx.globalCompositeOperation = 'lighter'; const fg = ctx.createRadialGradient(sx - 90, sy, 0, sx - 90, sy, 500); fg.addColorStop(0, `rgba(255,255,240,${fl})`); fg.addColorStop(0.3, `rgba(150,220,255,${0.6 * fl})`); fg.addColorStop(1, 'rgba(0,0,0,0)'); ctx.fillStyle = fg; ctx.fillRect(0, 0, W, H); ctx.restore(); }
  ctx.restore();
  label(ctx, 'CÂMERA LENTA', W / 2, H * 0.115, 30, 'rgba(255,255,255,0.8)', 0.9);
  const v = ctx.createRadialGradient(W / 2, H / 2, H * 0.3, W / 2, H / 2, H * 0.8); v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(0,0,0,0.55)'); ctx.fillStyle = v; ctx.fillRect(0, 0, W, H);
}
// axolotl limb regeneration (scientific, stylised, non-graphic)
function axoBg(ctx, t) {
  const bg = ctx.createLinearGradient(0, 0, 0, H); bg.addColorStop(0, '#0b3140'); bg.addColorStop(0.6, '#06212d'); bg.addColorStop(1, '#03121a');
  ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
  for (let i = 0; i < 140; i++) { ctx.globalAlpha = 0.07 + 0.12 * hash(i * 3); ctx.fillStyle = '#cfefff'; ctx.beginPath(); ctx.arc(hash(i) * W + 10 * Math.sin(t * 0.4 + i), (hash(i * 7) * H - t * 8 * hash(i * 5) + H) % H, 1 + 2 * hash(i * 9), 0, Math.PI * 2); ctx.fill(); }
  ctx.globalAlpha = 1;
}
function axoLeg(ctx, g, t, s = 1) {
  // drawn in local coords: shoulder at (0,0), growing along +x
  const skin = (a) => { const gr = ctx.createLinearGradient(0, -40, 0, 40); gr.addColorStop(0, `rgba(255,214,222,${a})`); gr.addColorStop(1, `rgba(236,150,170,${a})`); return gr; };
  if (g <= 0.02) return;
  if (g < 0.25) {          // blastema: small glowing dome
    const r = 42 * E.outCubic(g / 0.25);
    ctx.fillStyle = skin(1); ctx.beginPath(); ctx.ellipse(0, 0, r * 0.9, r, 0, -Math.PI / 2, Math.PI / 2); ctx.fill();
    ctx.save(); ctx.globalCompositeOperation = 'lighter'; const gg = ctx.createRadialGradient(r * 0.3, 0, 0, r * 0.3, 0, r * 1.6); gg.addColorStop(0, 'rgba(255,190,120,0.55)'); gg.addColorStop(1, 'rgba(255,190,120,0)'); ctx.fillStyle = gg; ctx.beginPath(); ctx.arc(r * 0.3, 0, r * 1.6, 0, Math.PI * 2); ctx.fill(); ctx.restore();
    return;
  }
  const L = lerp(60, 230, E.inOutSine(prog(g, 0.25, 0.75))), wBase = 34, paddle = prog(g, 0.5, 0.75), digits = prog(g, 0.62, 0.95), bend = 0.35 * prog(g, 0.75, 1);
  ctx.fillStyle = skin(1); ctx.strokeStyle = 'rgba(190,100,120,0.6)'; ctx.lineWidth = 2;
  // upper arm
  const L1 = L * 0.48, L2 = L * 0.52;
  ctx.beginPath(); ctx.moveTo(0, -wBase); ctx.lineTo(L1, -wBase * 0.75); ctx.lineTo(L1, wBase * 0.75); ctx.lineTo(0, wBase); ctx.closePath(); ctx.fill();
  ctx.save(); ctx.translate(L1, 0); ctx.rotate(bend);
  ctx.beginPath(); ctx.arc(0, 0, wBase * 0.78, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.moveTo(0, -wBase * 0.72); ctx.lineTo(L2 * 0.75, -wBase * (0.6 + 0.35 * paddle)); ctx.lineTo(L2 * 0.75, wBase * (0.6 + 0.35 * paddle)); ctx.lineTo(0, wBase * 0.72); ctx.closePath(); ctx.fill();
  // hand paddle / digits
  ctx.translate(L2 * 0.75, 0);
  if (digits < 0.05) { ctx.beginPath(); ctx.ellipse(10, 0, 26 + 10 * paddle, wBase * (0.6 + 0.4 * paddle), 0, 0, Math.PI * 2); ctx.fill(); }
  else { ctx.beginPath(); ctx.ellipse(4, 0, 22, wBase * 1.0, 0, 0, Math.PI * 2); ctx.fill();
    for (let k = 0; k < 4; k++) { const a = (-0.55 + k * 0.37), dl = 46 * digits * (k === 1 || k === 2 ? 1 : 0.8);
      ctx.save(); ctx.rotate(a); ctx.beginPath(); ctx.ellipse(16 + dl / 2, 0, dl / 2 + 6, 8, 0, 0, Math.PI * 2); ctx.fill(); ctx.restore(); } }
  ctx.restore();
}
function drawAxoTop(ctx, cx, cy, sc, t, g) {
  ctx.save(); ctx.translate(cx, cy); ctx.scale(sc, sc);
  const sk = ctx.createLinearGradient(-150, 0, 150, 0); sk.addColorStop(0, '#f0aebd'); sk.addColorStop(0.5, '#ffe1e6'); sk.addColorStop(1, '#f0aebd');
  // tail
  ctx.fillStyle = sk; ctx.beginPath(); ctx.moveTo(-60, 260); ctx.quadraticCurveTo(-30 + 30 * Math.sin(t * 1.2), 620, 10 * Math.sin(t * 1.4), 760); ctx.quadraticCurveTo(30 + 30 * Math.sin(t * 1.2), 620, 60, 260); ctx.fill();
  ctx.fillStyle = 'rgba(255,225,232,0.35)'; ctx.beginPath(); ctx.moveTo(-8, 300); ctx.quadraticCurveTo(-90 + 30 * Math.sin(t * 1.2), 600, 10 * Math.sin(t * 1.4), 790); ctx.quadraticCurveTo(90 + 30 * Math.sin(t * 1.2), 600, 8, 300); ctx.fill();
  // legs (left normal, right regrowing)
  ctx.save(); ctx.translate(-92, 120); ctx.scale(-1, 1); ctx.rotate(0.35); axoLeg(ctx, 1, t); ctx.restore();
  ctx.save(); ctx.translate(-80, 330); ctx.scale(-1, 1); ctx.rotate(0.6); axoLeg(ctx, 1, t, 0.8); ctx.restore();
  ctx.save(); ctx.translate(80, 330); ctx.rotate(0.6); axoLeg(ctx, 1, t, 0.8); ctx.restore();
  ctx.save(); ctx.translate(92, 120); ctx.rotate(0.35); axoLeg(ctx, g, t); ctx.restore();
  // body
  ctx.fillStyle = sk; ctx.beginPath(); ctx.ellipse(0, 180, 105, 190, 0, 0, Math.PI * 2); ctx.fill();
  // gills (3 per side) with filaments
  for (const sd of [-1, 1]) for (let k = 0; k < 3; k++) {
    const bx = sd * 120, by = -60 + k * 38, ang = sd * (0.35 + k * 0.35) - Math.PI / 2 * (1 - sd) + (sd < 0 ? Math.PI : 0);
    ctx.save(); ctx.translate(bx, by); ctx.rotate(sd > 0 ? -0.5 + k * 0.4 : Math.PI + 0.5 - k * 0.4); ctx.rotate(0.05 * Math.sin(t * 2 + k));
    ctx.strokeStyle = '#e8576f'; ctx.lineWidth = 12; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(95, 0); ctx.stroke();
    ctx.strokeStyle = '#ff7f95'; ctx.lineWidth = 4; for (let f = 0; f < 9; f++) { const x = 12 + f * 10; ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x + 8, -22 - 4 * Math.sin(t * 3 + f)); ctx.moveTo(x, 0); ctx.lineTo(x + 8, 22 + 4 * Math.sin(t * 3 + f)); ctx.stroke(); }
    ctx.restore();
  }
  // head
  ctx.fillStyle = sk; ctx.beginPath(); ctx.ellipse(0, -40, 138, 112, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#2a1a22'; for (const sd of [-1, 1]) { ctx.beginPath(); ctx.arc(sd * 62, -80, 11, 0, Math.PI * 2); ctx.fill(); }
  ctx.strokeStyle = 'rgba(170,90,110,0.7)'; ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(0, -150, 70, 0.25 * Math.PI, 0.75 * Math.PI); ctx.stroke();
  ctx.restore();
}
function drawRegen(ctx, p, t) {
  axoBg(ctx, t);
  if (p < 0.5) {
    const lp = p / 0.5, g = prog(lp, 0.08, 0.92);
    const z = lerp(1.0, 1.22, E.inOutSine(prog(lp, 0, 1)));
    ctx.save(); ctx.translate(W / 2, H * 0.36); ctx.scale(z, z); ctx.translate(-W / 2 + lerp(0, -70, prog(lp, 0, 1)), -H * 0.36 + lerp(0, 40, prog(lp, 0, 1)));
    drawAxoTop(ctx, W * 0.42, H * 0.2, 0.95, t, g);
    // highlight ring around regrowing leg
    const lx = W * 0.42 + 92 * 0.95 + 90, ly = H * 0.2 + 120 * 0.95 + 40;
    ctx.strokeStyle = `rgba(255,214,10,${0.8 * prog(lp, 0.02, 0.1)})`; ctx.lineWidth = 4; ctx.setLineDash([12, 10]); ctx.beginPath(); ctx.arc(lx, ly, 170, 0, Math.PI * 2); ctx.stroke(); ctx.setLineDash([]);
    ctx.restore();
    const st = g < 0.25 ? 0 : g < 0.5 ? 1 : g < 0.75 ? 2 : 3;
    const names = ['1 · BLASTEMA: CÉLULAS SE REÚNEM', '2 · O BROTO CRESCE', '3 · SURGEM OS DEDOS', '4 · PATA COMPLETA'];
    label(ctx, names[st], W / 2, H * 0.6, 40, '#FFFFFF', prog(lp, 0.05, 0.12));
    // timeline bar
    const bx0 = W * 0.12, bx1 = W * 0.88, by = H * 0.635;
    ctx.fillStyle = 'rgba(255,255,255,0.2)'; ctx.fillRect(bx0, by - 4, bx1 - bx0, 8);
    ctx.fillStyle = '#FFD60A'; ctx.fillRect(bx0, by - 4, (bx1 - bx0) * g, 8);
    for (let k = 0; k < 4; k++) { const x = lerp(bx0, bx1, k / 3); ctx.fillStyle = g >= k / 3 - 0.01 ? '#FFD60A' : 'rgba(255,255,255,0.4)'; ctx.beginPath(); ctx.arc(x, by, 12, 0, Math.PI * 2); ctx.fill(); }
    label(ctx, 'TEMPO (SEMANAS) →', W / 2, by + 40, 24, 'rgba(255,255,255,0.7)', prog(lp, 0.05, 0.12));
  } else {
    // internal view of the regrowing limb
    const lp = (p - 0.5) / 0.5;
    const cx = W * 0.5, top = H * 0.08, bot = H * 0.6, wl = 300;
    const shape = () => { ctx.beginPath(); ctx.moveTo(cx - wl, bot); ctx.bezierCurveTo(cx - wl, top + 300, cx - wl * 0.7, top, cx, top); ctx.bezierCurveTo(cx + wl * 0.7, top, cx + wl, top + 300, cx + wl, bot); ctx.closePath(); };
    ctx.save(); shape(); const sg = ctx.createLinearGradient(cx - wl, 0, cx + wl, 0); sg.addColorStop(0, 'rgba(255,180,195,0.35)'); sg.addColorStop(0.5, 'rgba(255,215,225,0.18)'); sg.addColorStop(1, 'rgba(255,180,195,0.35)');
    ctx.fillStyle = sg; ctx.fill(); ctx.strokeStyle = 'rgba(255,200,215,0.8)'; ctx.lineWidth = 5; ctx.stroke(); ctx.clip();
    // blastema cells, dividing then fading as tissues form
    const ca = 1 - 0.6 * prog(lp, 0.35, 0.7);
    for (let i = 0; i < 90; i++) {
      const x = cx + (hash(i * 3) - 0.5) * wl * 1.7, y = top + 60 + hash(i * 5) * (bot - top - 60), r = 16 + 8 * hash(i * 7);
      const ph = (t * 0.6 + hash(i * 11)) % 1, split = ph > 0.7 ? (ph - 0.7) / 0.3 : 0;
      ctx.globalAlpha = ca * 0.85;
      for (const d of split ? [-1, 1] : [0]) { const ox = d * r * 0.6 * split;
        const g = ctx.createRadialGradient(x + ox, y, 2, x + ox, y, r); g.addColorStop(0, 'rgba(255,240,210,0.9)'); g.addColorStop(0.5, 'rgba(255,190,140,0.5)'); g.addColorStop(1, 'rgba(255,150,120,0.08)');
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x + ox, y, r * (split ? 0.75 : 1), 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = 'rgba(180,90,120,0.8)'; ctx.beginPath(); ctx.arc(x + ox, y, r * 0.28, 0, Math.PI * 2); ctx.fill(); }
    }
    ctx.globalAlpha = 1;
    // cartilage / bone (humerus -> radius+ulna -> digits)
    const bA = prog(lp, 0.25, 0.55);
    const bone = (x0, y0, x1, y1, w, a) => { const k = clamp(a); if (k <= 0) return; ctx.strokeStyle = `rgba(230,245,255,${0.95 * k})`; ctx.lineWidth = w; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(lerp(x0, x1, k), lerp(y0, y1, k)); ctx.stroke(); };
    bone(cx, bot + 20, cx, bot - 300, 46, bA * 3);
    bone(cx - 20, bot - 330, cx - 70, bot - 560, 30, bA * 3 - 1); bone(cx + 20, bot - 330, cx + 70, bot - 560, 30, bA * 3 - 1);
    for (let k = 0; k < 4; k++) { const x0 = cx - 110 + k * 73; bone(x0, bot - 600, x0 + (k - 1.5) * 25, top + 70, 20, bA * 3 - 2); }
    // muscle fibres
    const mA = prog(lp, 0.4, 0.65);
    for (let k = 0; k < 14; k++) { const x = cx + (k < 7 ? -1 : 1) * (70 + (k % 7) * 18); ctx.strokeStyle = `rgba(220,70,90,${0.55 * mA})`; ctx.lineWidth = 9; ctx.beginPath(); ctx.moveTo(x, bot); ctx.quadraticCurveTo(x * 0.98 + cx * 0.02, bot - 200, lerp(x, cx, 0.3), bot - 320 * mA); ctx.stroke(); }
    // nerves (glowing, branching) and vessels
    const nA = prog(lp, 0.5, 0.8), vA = prog(lp, 0.55, 0.85);
    const branch = (x, y, ang, len, depth, col, a, lw) => { if (depth <= 0 || a <= 0) return; const L = len * clamp(a * (4 - depth) ); const x2 = x + Math.cos(ang) * L, y2 = y + Math.sin(ang) * L;
      ctx.strokeStyle = col; ctx.lineWidth = lw; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x2, y2); ctx.stroke();
      branch(x2, y2, ang - 0.35, len * 0.7, depth - 1, col, a, lw * 0.7); branch(x2, y2, ang + 0.35, len * 0.7, depth - 1, col, a, lw * 0.7); };
    ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.shadowColor = '#FFD60A'; ctx.shadowBlur = 18;
    branch(cx - 150, bot, -Math.PI / 2 - 0.1, 210, 4, 'rgba(255,214,10,0.9)', nA, 6); ctx.restore();
    branch(cx + 150, bot, -Math.PI / 2 + 0.1, 210, 4, 'rgba(255,60,70,0.85)', vA, 7);
    ctx.restore();
    // labels with leaders
    const lab = (txt, x, y, tx, ty, col, a) => { if (a <= 0) return; ctx.save(); ctx.globalAlpha = a; ctx.strokeStyle = col; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(tx, ty); ctx.stroke(); ctx.fillStyle = col; ctx.beginPath(); ctx.arc(tx, ty, 7, 0, Math.PI * 2); ctx.fill(); ctx.restore();
      label(ctx, txt, x, y - 22, 28, col, a, x < W / 2 ? 'left' : 'right'); };
    lab('CÉLULAS DO BLASTEMA', 60, H * 0.12, cx - 150, top + 220, '#FFC89A', prog(lp, 0.03, 0.12) * ca);
    lab('CARTILAGEM / OSSO', W - 60, H * 0.2, cx + 40, bot - 450, '#E6F5FF', prog(lp, 0.35, 0.45));
    lab('MÚSCULOS', 60, H * 0.45, cx - 170, bot - 120, '#FF6B81', prog(lp, 0.48, 0.58));
    lab('NERVOS', 60, H * 0.53, cx - 150, bot - 60, '#FFD60A', prog(lp, 0.58, 0.68));
    lab('VASOS SANGUÍNEOS', W - 60, H * 0.53, cx + 150, bot - 60, '#FF4B5C', prog(lp, 0.62, 0.72));
    label(ctx, 'VISTA INTERNA SIMPLIFICADA', W / 2, H * 0.635, 26, 'rgba(255,255,255,0.75)', prog(lp, 0.02, 0.1));
  }
  const v = ctx.createRadialGradient(W / 2, H / 2, H * 0.3, W / 2, H / 2, H * 0.8); v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(0,0,0,0.55)'); ctx.fillStyle = v; ctx.fillRect(0, 0, W, H);
}

// glass frog: red blood cells stored in the liver during rest (Taboada et al. 2022, Science) — simplified ventral view
function frogBg(ctx, t) {
  const bg = ctx.createRadialGradient(W / 2, H * 0.36, 60, W / 2, H * 0.4, H * 0.8); bg.addColorStop(0, '#1d4a1a'); bg.addColorStop(0.5, '#0c2a0d'); bg.addColorStop(1, '#030d04');
  ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
  for (let i = 0; i < 70; i++) { ctx.globalAlpha = 0.05 + 0.08 * hash(i * 3); ctx.fillStyle = '#d8ffd0'; ctx.beginPath(); ctx.arc(hash(i) * W + 8 * Math.sin(t * 0.3 + i), (hash(i * 7) * H + t * 6 * hash(i * 5)) % H, 1 + 2 * hash(i * 9), 0, Math.PI * 2); ctx.fill(); }
  ctx.globalAlpha = 1;
}
const FROG = { cx: 540, cy: 640, s: 1 };
function frogPaths() {
  const c = FROG.cx, y = FROG.cy;
  return [
    [[c, y - 150], [c - 60, y - 260], [c - 40, y - 330], [c, y - 360], [c + 40, y - 330], [c + 60, y - 260], [c, y - 150]],              // head loop
    [[c, y - 150], [c - 120, y - 110], [c - 230, y - 150], [c - 330, y - 230], [c - 230, y - 140], [c - 110, y - 60], [c, y - 150]],     // left arm
    [[c, y - 150], [c + 120, y - 110], [c + 230, y - 150], [c + 330, y - 230], [c + 230, y - 140], [c + 110, y - 60], [c, y - 150]],     // right arm
    [[c, y - 150], [c - 70, y], [c - 120, y + 170], [c - 250, y + 260], [c - 360, y + 380], [c - 260, y + 280], [c - 100, y + 200], [c - 40, y], [c, y - 150]], // left leg
    [[c, y - 150], [c + 70, y], [c + 120, y + 170], [c + 250, y + 260], [c + 360, y + 380], [c + 260, y + 280], [c + 100, y + 200], [c + 40, y], [c, y - 150]], // right leg
    [[c, y - 150], [c - 90, y - 40], [c - 60, y + 120], [c, y + 160], [c + 60, y + 120], [c + 90, y - 40], [c, y - 150]],                // trunk loop
  ];
}
function pathPt(P, u) {
  let L = 0; const seg = []; for (let i = 1; i < P.length; i++) { const d = Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]); seg.push(d); L += d; }
  let k = (u % 1) * L; for (let i = 0; i < seg.length; i++) { if (k <= seg[i]) { const f = k / seg[i]; return [lerp(P[i][0], P[i + 1][0], f), lerp(P[i][1], P[i + 1][1], f)]; } k -= seg[i]; }
  return P[P.length - 1];
}
function frogBody(ctx, alphaTint) {
  const c = FROG.cx, y = FROG.cy;
  ctx.save(); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  const skin = `rgba(200,240,190,0.16)`, edge = 'rgba(190,255,170,0.7)';
  const limb = (pts, w) => { ctx.strokeStyle = 'rgba(190,255,170,0.55)'; ctx.lineWidth = w + 6; ctx.beginPath(); pts.forEach((p, i) => i ? ctx.lineTo(...p) : ctx.moveTo(...p)); ctx.stroke(); ctx.strokeStyle = 'rgba(30,70,30,1)'; ctx.lineWidth = w; ctx.stroke(); ctx.strokeStyle = skin; ctx.stroke(); };
  for (const sd of [-1, 1]) {
    limb([[c + sd * 80, y - 140], [c + sd * 230, y - 150], [c + sd * 330, y - 235]], 44);
    limb([[c + sd * 60, y + 120], [c + sd * 160, y + 220], [c + sd * 250, y + 265], [c + sd * 370, y + 390]], 58);
    for (const [tx, ty, n] of [[c + sd * 340, y - 250, 4], [c + sd * 380, y + 400, 5]]) for (let k = 0; k < n; k++) { const a = -Math.PI / 2 + sd * (0.2 + k * 0.38); const dx = tx + Math.cos(a) * 60 * sd * (sd > 0 ? 1 : -1), dy = ty + Math.sin(a) * 60;
      ctx.strokeStyle = 'rgba(190,255,170,0.5)'; ctx.lineWidth = 10; ctx.beginPath(); ctx.moveTo(tx, ty); ctx.lineTo(dx, dy); ctx.stroke(); ctx.fillStyle = 'rgba(210,255,190,0.6)'; ctx.beginPath(); ctx.arc(dx, dy, 13, 0, Math.PI * 2); ctx.fill(); }
  }
  // trunk + head
  ctx.beginPath(); ctx.ellipse(c, y, 175, 250, 0, 0, Math.PI * 2); ctx.moveTo(c + 170, y - 300); ctx.ellipse(c, y - 290, 170, 120, 0, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(20,60,22,1)'; ctx.fill(); ctx.fillStyle = skin; ctx.fill();
  ctx.fillStyle = `rgba(200,40,50,${alphaTint})`; ctx.fill();
  ctx.strokeStyle = edge; ctx.lineWidth = 4; ctx.beginPath(); ctx.ellipse(c, y, 175, 250, 0, 0, Math.PI * 2); ctx.stroke(); ctx.beginPath(); ctx.ellipse(c, y - 290, 170, 120, 0, 0, Math.PI * 2); ctx.stroke();
  // eyes (seen from below at head edge)
  for (const sd of [-1, 1]) { ctx.fillStyle = 'rgba(220,220,200,0.35)'; ctx.beginPath(); ctx.arc(c + sd * 105, y - 330, 40, 0, Math.PI * 2); ctx.fill(); }
  ctx.restore();
}
function drawFrogLiver(ctx, p, t) {
  frogBg(ctx, t);
  const c = FROG.cx, y = FROG.cy;
  const rest = p < 0.5 ? 0 : E.inOutSine(prog(p, 0.56, 0.86));
  ctx.save(); ctx.translate(540, 780); ctx.scale(1.12, 1.12); ctx.translate(-540, -640);
  frogBody(ctx, 0.22 * (1 - rest));
  // organs: heart, liver (reflective guanine sheath), gut
  ctx.save();
  ctx.fillStyle = 'rgba(240,240,225,0.28)'; ctx.beginPath(); ctx.ellipse(c, y + 80, 95, 95, 0, 0, Math.PI * 2); ctx.fill();               // gut
  const liv = () => { ctx.beginPath(); ctx.moveTo(c - 140, y - 90); ctx.bezierCurveTo(c - 150, y + 10, c - 30, y + 20, c, y - 10); ctx.bezierCurveTo(c + 30, y + 20, c + 150, y + 10, c + 140, y - 90); ctx.bezierCurveTo(c + 60, y - 150, c - 60, y - 150, c - 140, y - 90); ctx.closePath(); };
  liv(); const lg = ctx.createLinearGradient(c - 140, y - 140, c + 140, y + 20); lg.addColorStop(0, 'rgba(235,240,245,0.85)'); lg.addColorStop(0.5, 'rgba(160,170,180,0.8)'); lg.addColorStop(1, 'rgba(230,235,240,0.85)');
  ctx.fillStyle = lg; ctx.fill(); ctx.strokeStyle = 'rgba(255,255,255,0.9)'; ctx.lineWidth = 3; ctx.stroke();
  // shimmer on the reflective sheath
  ctx.save(); liv(); ctx.clip(); const sx = c - 200 + ((t * 120) % 480); const sh = ctx.createLinearGradient(sx - 40, 0, sx + 40, 0); sh.addColorStop(0, 'rgba(255,255,255,0)'); sh.addColorStop(0.5, 'rgba(255,255,255,0.45)'); sh.addColorStop(1, 'rgba(255,255,255,0)'); ctx.fillStyle = sh; ctx.fillRect(c - 200, y - 160, 400, 200); ctx.restore();
  const beat = 1 + 0.08 * Math.max(0, Math.sin(t * (rest ? 5 : 9)));
  ctx.fillStyle = '#d0202e'; ctx.shadowColor = 'rgba(255,40,50,0.8)'; ctx.shadowBlur = 20; ctx.beginPath(); ctx.ellipse(c, y - 165, 34 * beat, 40 * beat, 0, 0, Math.PI * 2); ctx.fill(); ctx.shadowBlur = 0;
  ctx.restore();
  // vessels (fade as blood leaves them)
  const P = frogPaths();
  ctx.save(); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  for (const pts of P) { ctx.strokeStyle = `rgba(200,30,45,${0.5 * (1 - 0.85 * rest)})`; ctx.lineWidth = 8; ctx.beginPath(); pts.forEach((q, i) => i ? ctx.lineTo(...q) : ctx.moveTo(...q)); ctx.stroke(); }
  ctx.restore();
  // red blood cells
  const N = 260;
  for (let i = 0; i < N; i++) {
    const path = P[i % P.length], u = hash(i * 13) + t * (0.12 + 0.06 * hash(i * 17)) * (1 - 0.7 * rest);
    let [x, yy] = pathPt(path, u);
    const stored = hash(i * 29) < 0.89 && rest > 0;      // ~89% of cells move into the liver
    if (stored) {
      const k = clamp(rest * 1.15 - hash(i * 31) * 0.15);
      const lx = c + (hash(i * 37) - 0.5) * 230, ly = y - 70 + (hash(i * 41) - 0.5) * 90;
      x = lerp(x, lx, E.inOutSine(k)); yy = lerp(yy, ly, E.inOutSine(k));
      ctx.globalAlpha = 1 - 0.75 * k;                    // hidden under the reflective sheath
    } else ctx.globalAlpha = 1;
    ctx.fillStyle = '#ff2b3c'; ctx.beginPath(); ctx.ellipse(x, yy, 9, 6, hash(i) * 3, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#9b0f1c'; ctx.beginPath(); ctx.ellipse(x, yy, 3.5, 2.2, hash(i) * 3, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;
  // labels
  const lab = (txt, x, yy, tx, ty, col, a) => { if (a <= 0) return; ctx.save(); ctx.globalAlpha = a; ctx.strokeStyle = col; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(x, yy); ctx.lineTo(tx, ty); ctx.stroke(); ctx.fillStyle = col; ctx.beginPath(); ctx.arc(tx, ty, 7, 0, Math.PI * 2); ctx.fill(); ctx.restore();
    label(ctx, txt, x, yy - 22, 28, col, a, x < W / 2 ? 'left' : 'right'); };
  if (p < 0.5) {
    const lp = p / 0.5;
    lab('CORAÇÃO', 110, y - 330 + 20, c - 30, y - 170, '#FF6B6B', prog(lp, 0.08, 0.2));
    lab('FÍGADO', W - 110, y - 420, c + 100, y - 90, '#E6F0F5', prog(lp, 0.2, 0.32));
    lab('GLÓBULOS VERMELHOS', W - 110, y + 340, c + 250, y + 270, '#FF4B5C', prog(lp, 0.34, 0.46));
    ctx.restore();
    label(ctx, 'ACORDADO: O SANGUE CIRCULA', W / 2, H * 0.085, 44, '#FFFFFF', prog(lp, 0.03, 0.12));
    label(ctx, 'O CORPO FICA MAIS VISÍVEL', W / 2, H * 0.115, 28, 'rgba(255,255,255,0.75)', prog(lp, 0.06, 0.15));
  } else {
    const lp = (p - 0.5) / 0.5;
    lab('FÍGADO ESPELHADO', 110, y + 340, c - 60, y - 40, '#E6F0F5', prog(lp, 0.45, 0.6));
    ctx.restore();
    label(ctx, 'DORMINDO: SANGUE GUARDADO NO FÍGADO', W / 2, H * 0.085, 36, '#FFFFFF', prog(lp, 0.03, 0.12));
    label(ctx, 'O CORPO FICA MAIS TRANSPARENTE', W / 2, H * 0.115, 28, 'rgba(255,255,255,0.75)', prog(lp, 0.06, 0.15));
    // meter: share of red cells in the liver
    const pct = Math.round(89 * rest), bx0 = W * 0.14, bx1 = W * 0.86, by = H * 0.80;
    ctx.fillStyle = 'rgba(255,255,255,0.2)'; ctx.fillRect(bx0, by - 5, bx1 - bx0, 10); ctx.fillStyle = '#FF4B5C'; ctx.fillRect(bx0, by - 5, (bx1 - bx0) * pct / 100, 10);
    label(ctx, `~${pct}% DOS GLÓBULOS VERMELHOS NO FÍGADO`, W / 2, by - 38, 30, '#FFD60A', prog(lp, 0.1, 0.2));
  }
  const v = ctx.createRadialGradient(W / 2, H / 2, H * 0.3, W / 2, H / 2, H * 0.8); v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(0,0,0,0.55)'); ctx.fillStyle = v; ctx.fillRect(0, 0, W, H);
}

// barreleye (Macropinna microstoma): transparent shield, rotating tubular eyes — scientific animation
function barBg(ctx, t, dark = 0) {
  const bg = ctx.createRadialGradient(W / 2, H * 0.3, 40, W / 2, H * 0.4, H * 0.9); bg.addColorStop(0, '#062238'); bg.addColorStop(0.45, '#021120'); bg.addColorStop(1, '#00040a');
  ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
  for (let i = 0; i < 160; i++) { const z = 0.3 + hash(i * 5); ctx.globalAlpha = (0.05 + 0.18 * hash(i * 3)) * (1 - 0.6 * dark); ctx.fillStyle = '#cfe8ff';
    ctx.beginPath(); ctx.arc((hash(i) * W + 14 * Math.sin(t * 0.25 + i)) % W, (hash(i * 7) * H + t * 10 * z) % H, 0.8 + 2.2 * z * hash(i * 9), 0, Math.PI * 2); ctx.fill(); }
  ctx.globalAlpha = 1;
}
function barFish(ctx, t, eyeA, glow = 1) {
  // local coords: snout at +x, body length ~720 units
  ctx.save(); ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  const fw = Math.sin(t * 1.6);
  // pectoral fin (far side, darker)
  const pect = (ox, oy, sc, a) => { ctx.save(); ctx.translate(ox, oy); ctx.rotate(0.15 + 0.08 * fw); ctx.scale(sc, sc);
    ctx.beginPath(); ctx.moveTo(0, 0); for (let k = 0; k <= 16; k++) { const an = Math.PI * (0.55 + 0.5 * k / 16), r = 240 - 20 * Math.abs(k / 16 - 0.5) + 10 * Math.sin(t * 2 + k); ctx.lineTo(Math.cos(an) * r, Math.sin(an) * r); } ctx.closePath();
    ctx.fillStyle = `rgba(70,60,58,${0.32 * a})`; ctx.fill();
    ctx.strokeStyle = `rgba(150,140,135,${0.35 * a})`; ctx.lineWidth = 2; for (let k = 0; k <= 16; k++) { const an = Math.PI * (0.55 + 0.5 * k / 16), r = 235 - 20 * Math.abs(k / 16 - 0.5); ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(Math.cos(an) * r, Math.sin(an) * r); ctx.stroke(); }
    ctx.restore(); };
  pect(150, 40, 0.9, 0.6);
  // caudal, dorsal, anal, pelvic fins
  ctx.fillStyle = 'rgba(55,45,42,0.75)';
  ctx.beginPath(); ctx.moveTo(-330, -12); ctx.quadraticCurveTo(-390, -30, -440, -75 + 6 * fw); ctx.quadraticCurveTo(-410, 0, -440, 75 + 6 * fw); ctx.quadraticCurveTo(-390, 30, -330, 12); ctx.fill();
  ctx.beginPath(); ctx.moveTo(-40, -76); ctx.quadraticCurveTo(-90, -135, -150, -62); ctx.fill();
  ctx.beginPath(); ctx.moveTo(-170, 52); ctx.quadraticCurveTo(-230, 100, -280, 36); ctx.fill();
  ctx.beginPath(); ctx.moveTo(-20, 82); ctx.quadraticCurveTo(-60, 160 + 8 * fw, -120, 74); ctx.fill();
  // body
  const body = () => { ctx.beginPath(); ctx.moveTo(332, 8); ctx.bezierCurveTo(325, -40, 270, -66, 200, -70); ctx.bezierCurveTo(100, -82, -100, -78, -220, -48); ctx.bezierCurveTo(-290, -30, -325, -18, -338, -8);
    ctx.lineTo(-338, 10); ctx.bezierCurveTo(-300, 30, -220, 58, -100, 80); ctx.bezierCurveTo(50, 98, 200, 80, 270, 52); ctx.bezierCurveTo(305, 38, 328, 26, 332, 8); ctx.closePath(); };
  body(); const bg = ctx.createLinearGradient(0, -80, 0, 95); bg.addColorStop(0, '#3a2c26'); bg.addColorStop(0.45, '#1d1512'); bg.addColorStop(1, '#0c0807'); ctx.fillStyle = bg; ctx.fill();
  ctx.save(); body(); ctx.clip();
  ctx.strokeStyle = 'rgba(140,110,95,0.10)'; ctx.lineWidth = 1.5;                      // scales
  for (let x = -330; x < 200; x += 26) for (let y = -80; y < 100; y += 22) { ctx.beginPath(); ctx.arc(x + ((y / 22) % 2) * 13, y, 14, -0.6 * Math.PI, 0.6 * Math.PI); ctx.stroke(); }
  const rim = ctx.createLinearGradient(0, -85, 0, -40); rim.addColorStop(0, 'rgba(120,180,255,0.35)'); rim.addColorStop(1, 'rgba(120,180,255,0)'); ctx.fillStyle = rim; ctx.fillRect(-340, -90, 680, 60);
  ctx.restore();
  // near pectoral
  pect(165, 48, 1, 1);
  // mouth, nares (the "fake eyes")
  ctx.strokeStyle = '#000'; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(331, 10); ctx.lineTo(306, 18); ctx.stroke();
  for (const [nx, ny, r] of [[286, -26, 12], [296, -33, 9]]) { ctx.fillStyle = '#050505'; ctx.beginPath(); ctx.arc(nx, ny, r, 0, Math.PI * 2); ctx.fill(); ctx.fillStyle = 'rgba(200,220,255,0.5)'; ctx.beginPath(); ctx.arc(nx - r * 0.3, ny - r * 0.35, r * 0.25, 0, Math.PI * 2); ctx.fill(); }
  // transparent shield (dome) over the head
  const dome = () => { ctx.beginPath(); ctx.moveTo(95, -74); ctx.bezierCurveTo(95, -200, 300, -215, 318, -95); ctx.bezierCurveTo(322, -60, 300, -48, 270, -62); ctx.closePath(); };
  // brain + inner tissue seen through
  ctx.save(); dome(); ctx.clip();
  const inner = ctx.createLinearGradient(0, -200, 0, -60); inner.addColorStop(0, 'rgba(40,90,130,0.10)'); inner.addColorStop(1, 'rgba(60,110,150,0.25)'); ctx.fillStyle = inner; ctx.fillRect(80, -220, 260, 170);
  ctx.fillStyle = 'rgba(190,150,160,0.35)'; ctx.beginPath(); ctx.ellipse(140, -88, 34, 20, -0.2, 0, Math.PI * 2); ctx.fill();          // brain
  // tubular eyes (far + near) rotating around base
  const eye = (bx, by, a, dim) => { ctx.save(); ctx.translate(bx, by); ctx.rotate(a);
    const L = 104, w = 46; const tg = ctx.createLinearGradient(0, -w / 2, 0, w / 2); tg.addColorStop(0, `rgba(30,70,55,${0.85 * dim})`); tg.addColorStop(0.5, `rgba(70,130,95,${0.75 * dim})`); tg.addColorStop(1, `rgba(20,50,40,${0.9 * dim})`);
    ctx.fillStyle = tg; ctx.beginPath(); ctx.moveTo(0, -w / 2 + 6); ctx.lineTo(L, -w / 2); ctx.lineTo(L, w / 2); ctx.lineTo(0, w / 2 - 6); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = `rgba(160,220,190,${0.4 * dim})`; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = `rgba(10,25,20,${dim})`; ctx.beginPath(); ctx.ellipse(0, 0, 10, w / 2 - 6, 0, 0, Math.PI * 2); ctx.fill();
    const lg = ctx.createRadialGradient(L + 6, -6, 2, L + 2, 0, 28); lg.addColorStop(0, `rgba(230,255,190,${dim})`); lg.addColorStop(0.35, `rgba(90,230,110,${dim})`); lg.addColorStop(1, `rgba(10,90,40,${dim})`);
    ctx.fillStyle = lg; ctx.beginPath(); ctx.ellipse(L + 2, 0, 18, w / 2 + 2, 0, 0, Math.PI * 2); ctx.fill();
    if (glow > 0) { ctx.globalCompositeOperation = 'lighter'; const gg = ctx.createRadialGradient(L + 6, 0, 0, L + 6, 0, 70); gg.addColorStop(0, `rgba(80,255,120,${0.45 * glow * dim})`); gg.addColorStop(1, 'rgba(80,255,120,0)'); ctx.fillStyle = gg; ctx.beginPath(); ctx.arc(L + 6, 0, 70, 0, Math.PI * 2); ctx.fill(); }
    ctx.restore(); };
  eye(212, -58, eyeA, 0.7); eye(200, -64, eyeA, 1);
  ctx.restore();
  // shield surface: faint fill, rim, specular
  dome(); ctx.fillStyle = 'rgba(170,220,255,0.06)'; ctx.fill(); ctx.strokeStyle = 'rgba(200,235,255,0.55)'; ctx.lineWidth = 3; ctx.stroke();
  ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.strokeStyle = 'rgba(255,255,255,0.45)'; ctx.lineWidth = 6; ctx.beginPath(); ctx.arc(200, -95, 92, -2.6, -1.9); ctx.stroke(); ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(200, -95, 98, -1.5, -0.9); ctx.stroke(); ctx.restore();
  ctx.restore();
}
function drawBarreleye(ctx, p, t) {
  let focus = [0, 0], k = 1.2, eyeA = -Math.PI / 2, rot = 0, alpha = 1, fx = W / 2, fy = H * 0.36, dark = 0, glow = 0.6;
  const ph = p < 0.2 ? 0 : p < 0.35 ? 1 : p < 0.5 ? 2 : p < 0.65 ? 3 : p < 0.82 ? 4 : 5;
  const seg = [[0, 0.2], [0.2, 0.35], [0.35, 0.5], [0.5, 0.65], [0.65, 0.82], [0.82, 1]][ph], lp = prog(p, seg[0], seg[1]);
  const swayY = 8 * Math.sin(t * 0.7), swayR = 0.03 * Math.sin(t * 0.5);
  if (ph === 0) { alpha = E.inOutSine(prog(lp, 0, 0.45)); const e = E.inOutSine(prog(lp, 0.3, 1)); k = lerp(1.15, 2.6, e); focus = [lerp(0, 215, e), lerp(0, -90, e)]; dark = 1 - alpha; }
  if (ph === 1) { k = 2.9; focus = [lerp(270, 150, E.inOutSine(lp)), -80]; }
  if (ph === 2) { k = lerp(4.4, 5.2, lp); focus = [235, -100]; glow = 1; }
  if (ph === 3) { k = 3.1; focus = [205, -85]; const c = (lp * 2) % 1, up = Math.floor(lp * 2) % 2 === 0; const e = E.inOutSine(prog(c, 0.15, 0.6)); eyeA = up ? lerp(-Math.PI / 2, -0.05, e) : lerp(-0.05, -Math.PI / 2, e); glow = 0.8; }
  if (ph === 4) { k = 1.45; fy = H * 0.46; focus = [80, -40]; dark = 0.5; const e = E.inOutSine(prog(lp, 0.45, 0.8)); rot = -0.55 * e; eyeA = lerp(-Math.PI / 2, -0.1, E.inOutSine(prog(lp, 0.5, 0.75))); }
  if (ph === 5) { const e = E.inOutSine(lp); k = lerp(1.25, 0.45, e); focus = [lerp(0, 180, e), 0]; fx = W / 2 - 160 * e; fy = H * 0.36; alpha = 1 - 0.85 * prog(lp, 0.45, 1); dark = 0.4 + 0.5 * lp; }
  barBg(ctx, t, dark);
  // prey (copepods) for the hunting phase
  const prey = [];
  if (ph === 4) for (let i = 0; i < 7; i++) { const x = W * (0.25 + 0.5 * hash(i * 3)) + 20 * Math.sin(t + i), y = H * (0.08 + 0.12 * hash(i * 7)) + 10 * Math.cos(t * 0.8 + i); prey.push([x, y]);
    ctx.save(); ctx.translate(x, y); ctx.rotate(hash(i) * 6 + 0.3 * Math.sin(t * 2 + i)); ctx.fillStyle = 'rgba(255,140,80,0.85)'; ctx.beginPath(); ctx.ellipse(0, 0, 13, 6, 0, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = 'rgba(255,170,120,0.7)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(10, -3); ctx.lineTo(30, -16); ctx.moveTo(10, 3); ctx.lineTo(30, 16); ctx.stroke(); ctx.restore(); }
  // fish
  const S = (lx, ly) => { const c = Math.cos(rot + swayR), s2 = Math.sin(rot + swayR), x = (lx - focus[0]) * k, y = (ly - focus[1]) * k; return [fx + x * c - y * s2, fy + swayY + x * s2 + y * c]; };
  ctx.save(); ctx.globalAlpha = alpha; ctx.translate(fx, fy + swayY); ctx.rotate(rot + swayR); ctx.scale(k, k); ctx.translate(-focus[0], -focus[1]);
  // soft key light from ROV / above
  const kl = ctx.createRadialGradient(150, -120, 20, 100, -40, 520); kl.addColorStop(0, 'rgba(90,160,230,0.22)'); kl.addColorStop(1, 'rgba(90,160,230,0)'); ctx.fillStyle = kl; ctx.beginPath(); ctx.arc(100, -40, 520, 0, Math.PI * 2); ctx.fill();
  ctx.filter = `blur(${(0.4 / k).toFixed(2)}px)`; barFish(ctx, t, eyeA, glow); ctx.filter = 'none'; ctx.restore();
  // hunting: vision cone from eyes toward prey
  if (ph === 4) { const [ex, ey] = S(215, -130), a = rot + eyeA; ctx.save(); ctx.globalCompositeOperation = 'lighter';
    const cg = ctx.createRadialGradient(ex, ey, 10, ex, ey, 700); cg.addColorStop(0, 'rgba(120,255,150,0.16)'); cg.addColorStop(1, 'rgba(120,255,150,0)'); ctx.fillStyle = cg;
    ctx.beginPath(); ctx.moveTo(ex, ey); ctx.arc(ex, ey, 700, a - 0.22, a + 0.22); ctx.closePath(); ctx.fill(); ctx.restore();
    label(ctx, 'PEQUENAS PRESAS ACIMA', W / 2, H * 0.045, 38, '#FFB07A', prog(lp, 0.05, 0.15)); }
  // labels with leaders (screen space)
  const lab = (txt, x, y, lx, ly, col, a) => { if (a <= 0) return; const [tx, ty] = S(lx, ly); ctx.save(); ctx.globalAlpha = a; ctx.strokeStyle = col; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(tx, ty); ctx.stroke(); ctx.fillStyle = col; ctx.beginPath(); ctx.arc(tx, ty, 7, 0, Math.PI * 2); ctx.fill(); ctx.restore();
    label(ctx, txt, x, y - 24, 36, col, a, x < W / 2 ? 'left' : 'right'); };
  if (ph === 1) { lab('CABEÇA TRANSPARENTE', 70, H * 0.07, 200, -190, '#BFE6FF', prog(lp, 0.05, 0.15));
    lab('NARINAS (NÃO SÃO OS OLHOS!)', W - 60, H * 0.58, 288, -26, '#FFD60A', prog(lp, 0.2, 0.3));
    lab('OLHOS TUBULARES', W - 60, H * 0.16, 215, -130, '#7CFF9A', prog(lp, 0.4, 0.5)); }
  if (ph === 2) { lab('LENTES VERDES', W - 70, H * 0.08, 212, -170, '#7CFF9A', prog(lp, 0.1, 0.2)); }
  if (ph === 3) { const up = Math.floor(lp * 2) % 2 === 0, c = (lp * 2) % 1;
    label(ctx, c < 0.6 ? (up ? 'OLHANDO PARA CIMA' : 'OLHANDO PARA FRENTE') : (up ? 'OLHANDO PARA FRENTE' : 'OLHANDO PARA CIMA'), W / 2, H * 0.6, 44, '#7CFF9A', prog(lp, 0.02, 0.08));
    // rotation arc indicator
    const [px, py] = S(205, -62); ctx.save(); ctx.strokeStyle = 'rgba(255,214,10,0.8)'; ctx.lineWidth = 4; ctx.setLineDash([10, 9]); ctx.beginPath(); ctx.arc(px, py, 150 * k / 3.1 * 1.25, -Math.PI / 2, 0); ctx.stroke(); ctx.setLineDash([]);
    ctx.fillStyle = 'rgba(255,214,10,0.9)'; for (const an of [-Math.PI / 2, 0]) { const r = 150 * 1.25; ctx.beginPath(); ctx.arc(px + Math.cos(an) * r, py + Math.sin(an) * r, 9, 0, Math.PI * 2); ctx.fill(); } ctx.restore(); }
  // deep-water vignette (darkness = hard to see)
  const vg = ctx.createRadialGradient(W / 2, H * 0.4, H * (0.28 - 0.1 * dark), W / 2, H * 0.45, H * 0.85); vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, `rgba(0,0,0,${0.6 + 0.35 * dark})`); ctx.fillStyle = vg; ctx.fillRect(0, 0, W, H);
  for (let i = 0; i < 900; i++) { ctx.fillStyle = hash(i * 3 + Math.floor(t * 24)) > 0.5 ? 'rgba(255,255,255,0.035)' : 'rgba(0,0,0,0.05)'; ctx.fillRect(hash(i + Math.floor(t * 24) * 7) * W, hash(i * 11 + Math.floor(t * 24)) * H, 3, 3); }
}

// horseshoe crab: blue hemolymph, hemocyanin (Cu + O2), LAL endotoxin test — scientific animation
function labBg(ctx, t, c0 = '#06121f', c1 = '#010409') {
  const bg = ctx.createRadialGradient(W / 2, H * 0.35, 40, W / 2, H * 0.4, H * 0.9); bg.addColorStop(0, c0); bg.addColorStop(1, c1); ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
  for (let i = 0; i < 16; i++) { const r = 40 + 90 * hash(i * 5); ctx.globalAlpha = 0.05 + 0.07 * hash(i * 3); const g = ctx.createRadialGradient(0, 0, 0, 0, 0, r);
    g.addColorStop(0, i % 3 ? 'rgba(90,170,255,1)' : 'rgba(255,200,140,1)'); g.addColorStop(1, 'rgba(0,0,0,0)'); ctx.save(); ctx.translate(hash(i) * W + 20 * Math.sin(t * 0.2 + i), hash(i * 7) * H * 0.9); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.fill(); ctx.restore(); }
  ctx.globalAlpha = 1;
}
function tube(ctx, x, y, w, h, fill, level, gel, tilt) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(tilt);
  const path = () => { ctx.beginPath(); ctx.moveTo(-w / 2, -h / 2); ctx.lineTo(-w / 2, h / 2 - w / 2); ctx.arc(0, h / 2 - w / 2, w / 2, Math.PI, 0, true); ctx.lineTo(w / 2, -h / 2); };
  ctx.save(); path(); ctx.clip();
  if (gel) { ctx.fillStyle = fill; ctx.fillRect(-w, h / 2 - h * level, w * 2, h * level); }   // gel stays at the bottom
  else { ctx.save(); ctx.rotate(-tilt); const lv = h / 2 - h * level; ctx.fillStyle = fill; ctx.fillRect(-h, Math.min(lv, h), h * 2, h * 2); ctx.restore(); }
  ctx.restore();
  path(); ctx.strokeStyle = 'rgba(220,240,255,0.85)'; ctx.lineWidth = 5; ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.18)'; ctx.fillRect(-w / 2 + 8, -h / 2 + 10, 8, h - w);
  ctx.restore();
}
function drawHemo(ctx, p, t) {
  if (p < 0.33) {                       // A: blue hemolymph dripping into a beaker
    const lp = p / 0.33; labBg(ctx, t);
    const z = lerp(1.0, 1.25, E.inOutSine(lp)); ctx.save(); ctx.translate(W / 2, H * 0.42); ctx.scale(z, z); ctx.translate(-W / 2, -H * 0.42);
    const bx = W / 2, by = H * 0.47, bw = 520, bh = 560, lvl = lerp(0.35, 0.55, lp);
    // liquid
    ctx.save(); ctx.beginPath(); ctx.roundRect(bx - bw / 2 + 6, by - bh / 2, bw - 12, bh - 6, [0, 0, 40, 40]); ctx.clip();
    const top = by + bh / 2 - bh * lvl; const lg = ctx.createLinearGradient(0, top, 0, by + bh / 2); lg.addColorStop(0, '#39b6ff'); lg.addColorStop(0.4, '#0d6fd6'); lg.addColorStop(1, '#062a7a');
    ctx.fillStyle = lg; ctx.beginPath(); ctx.moveTo(bx - bw, top); for (let x = -bw; x <= bw; x += 20) ctx.lineTo(bx + x, top + 5 * Math.sin(x * 0.03 + t * 3)); ctx.lineTo(bx + bw, by + bh); ctx.lineTo(bx - bw, by + bh); ctx.fill();
    for (let k = 0; k < 3; k++) { const ph = (t * 0.9 + k / 3) % 1; ctx.strokeStyle = `rgba(200,240,255,${0.5 * (1 - ph)})`; ctx.lineWidth = 3; ctx.beginPath(); ctx.ellipse(bx, top + 4, 30 + 180 * ph, 8 + 30 * ph, 0, 0, Math.PI * 2); ctx.stroke(); }
    ctx.globalCompositeOperation = 'lighter'; const gl = ctx.createRadialGradient(bx, top + 80, 10, bx, top + 80, 300); gl.addColorStop(0, 'rgba(80,190,255,0.35)'); gl.addColorStop(1, 'rgba(80,190,255,0)'); ctx.fillStyle = gl; ctx.fillRect(bx - 300, top - 100, 600, 500);
    ctx.restore();
    // glass
    ctx.strokeStyle = 'rgba(225,240,255,0.85)'; ctx.lineWidth = 7; ctx.beginPath(); ctx.moveTo(bx - bw / 2 - 20, by - bh / 2 - 10); ctx.lineTo(bx - bw / 2, by - bh / 2); ctx.lineTo(bx - bw / 2, by + bh / 2 - 40); ctx.quadraticCurveTo(bx - bw / 2, by + bh / 2, bx - bw / 2 + 40, by + bh / 2); ctx.lineTo(bx + bw / 2 - 40, by + bh / 2); ctx.quadraticCurveTo(bx + bw / 2, by + bh / 2, bx + bw / 2, by + bh / 2 - 40); ctx.lineTo(bx + bw / 2, by - bh / 2); ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.16)'; ctx.fillRect(bx - bw / 2 + 22, by - bh / 2 + 20, 16, bh - 80); ctx.fillRect(bx + bw / 2 - 60, by - bh / 2 + 40, 8, bh - 140);
    for (let k = 1; k <= 4; k++) { ctx.fillStyle = 'rgba(225,240,255,0.6)'; ctx.fillRect(bx + bw / 2 - 90, by + bh / 2 - k * 110, 50, 4); }
    // stream from a pipette tip + drops
    const tipY = H * 0.05; ctx.fillStyle = 'rgba(230,240,250,0.85)'; ctx.beginPath(); ctx.moveTo(bx - 26, 0); ctx.lineTo(bx + 26, 0); ctx.lineTo(bx + 6, tipY); ctx.lineTo(bx - 6, tipY); ctx.fill();
    ctx.strokeStyle = 'rgba(60,170,255,0.9)'; ctx.lineWidth = 7 + 2 * Math.sin(t * 9); ctx.beginPath(); ctx.moveTo(bx, tipY); ctx.lineTo(bx + 2 * Math.sin(t * 5), top); ctx.stroke();
    for (let k = 0; k < 5; k++) { const ph = (t * 1.3 + k / 5) % 1, y = lerp(tipY, top, ph); ctx.fillStyle = 'rgba(120,210,255,0.9)'; ctx.beginPath(); ctx.ellipse(bx + 14 * Math.sin(k * 3), y, 7, 11, 0, 0, Math.PI * 2); ctx.fill(); }
    ctx.restore();
    label(ctx, 'HEMOLINFA (SANGUE) DO CARANGUEJO-FERRADURA', W / 2, H * 0.875, 30, 'rgba(200,235,255,0.9)', prog(lp, 0.1, 0.2));
  } else if (p < 0.66) {                // B: hemocyanin — copper binds O2 -> blue
    const lp = (p - 0.33) / 0.33; labBg(ctx, t, '#071226', '#01030a');
    const ox = lerp(0, 1, E.inOutSine(prog(lp, 0.76, 0.92)));          // oxygenation 0..1
    const cx = W / 2, cy = H * 0.33, z = lerp(1, 1.12, lp);
    ctx.save(); ctx.translate(cx, cy); ctx.scale(z, z); ctx.rotate(t * 0.08);
    // hexamer: 6 subunits, each a cluster of spheres
    for (let s2 = 0; s2 < 6; s2++) { const a = s2 / 6 * Math.PI * 2, sx = Math.cos(a) * 190, sy = Math.sin(a) * 190;
      for (let i = 0; i < 26; i++) { const r = 34 + 14 * hash(s2 * 50 + i), px = sx + (hash(s2 * 50 + i * 3) - 0.5) * 170, py = sy + (hash(s2 * 50 + i * 7) - 0.5) * 150;
        const gg = ctx.createRadialGradient(px - r * 0.3, py - r * 0.3, 2, px, py, r);
        const c1 = [lerp(200, 90, ox), lerp(205, 170, ox), lerp(215, 255, ox)], c2 = [lerp(70, 10, ox), lerp(75, 50, ox), lerp(90, 150, ox)];
        gg.addColorStop(0, `rgb(${c1.map(Math.round).join(',')})`); gg.addColorStop(1, `rgb(${c2.map(Math.round).join(',')})`); ctx.fillStyle = gg; ctx.beginPath(); ctx.arc(px, py, r, 0, Math.PI * 2); ctx.fill(); } }
    // active site in the center: 2 Cu + O2
    const cu = [[-34, 0], [34, 0]];
    if (ox > 0) { ctx.save(); ctx.globalCompositeOperation = 'lighter'; const bg2 = ctx.createRadialGradient(0, 0, 10, 0, 0, 260); bg2.addColorStop(0, `rgba(60,160,255,${0.55 * ox})`); bg2.addColorStop(1, 'rgba(60,160,255,0)'); ctx.fillStyle = bg2; ctx.beginPath(); ctx.arc(0, 0, 260, 0, Math.PI * 2); ctx.fill(); ctx.restore(); }
    ctx.restore();
    // draw Cu / O2 unrotated so labels stay readable
    ctx.save(); ctx.translate(cx, cy); ctx.scale(z, z);
    for (const [x, y] of cu) { const g = ctx.createRadialGradient(x - 8, y - 8, 2, x, y, 30); g.addColorStop(0, '#ffd3a1'); g.addColorStop(0.6, '#c8692b'); g.addColorStop(1, '#6b2f10'); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, 30, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#fff'; ctx.font = font(24, 900); ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('Cu', x, y + 1); }
    const oIn = prog(lp, 0.72, 0.88), oy = lerp(-420, 0, E.outCubic(oIn)), oxx = lerp(260, 0, E.outCubic(oIn));
    if (lp > 0.71) for (const d of [-1, 1]) { const x = oxx + d * 16, y = oy - 46 + (oIn >= 1 ? 0 : 0); const g = ctx.createRadialGradient(x - 6, y - 6, 2, x, y, 24); g.addColorStop(0, '#ffb3b3'); g.addColorStop(1, '#c41f2a'); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, 24, 0, Math.PI * 2); ctx.fill(); }
    if (lp > 0.71) { ctx.fillStyle = '#fff'; ctx.font = font(22, 900); ctx.textAlign = 'center'; ctx.fillText('O₂', oxx, oy - 46); }
    if (oIn >= 1) { ctx.strokeStyle = 'rgba(140,210,255,0.9)'; ctx.lineWidth = 4; ctx.setLineDash([6, 6]); for (const [x, y] of cu) { ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x * 0.45, -46); ctx.stroke(); } ctx.setLineDash([]); }
    ctx.restore();
    label(ctx, 'HEMOCIANINA', W / 2, H * 0.06, 56, '#7CC8FF', prog(lp, 0.46, 0.52));
    label(ctx, 'PROTEÍNA QUE TRANSPORTA OXIGÊNIO', W / 2, H * 0.095, 28, 'rgba(255,255,255,0.8)', prog(lp, 0.5, 0.56));
    label(ctx, '2 ÁTOMOS DE COBRE (Cu)', W / 2, H * 0.565, 38, '#FFB070', prog(lp, 0.7, 0.76));
    label(ctx, '+ OXIGÊNIO (O₂) = COR AZUL', W / 2, H * 0.6, 38, '#7CC8FF', prog(lp, 0.88, 0.94));
    const cmp = prog(lp, 0.22, 0.28) * (1 - prog(lp, 0.62, 0.68));
    label(ctx, 'HUMANOS: HEMOGLOBINA COM FERRO → VERMELHO', W / 2, H * 0.53, 30, '#FF7A7A', cmp);
  } else {                               // C: LAL — amebocytes clot around bacterial endotoxin; tube test
    const lp = (p - 0.66) / 0.34;
    if (lp < 0.5) {
      const q = lp / 0.5; labBg(ctx, t, '#0a1c2e', '#02060c');
      const clot = E.inOutSine(prog(q, 0.45, 0.9)), tox = prog(q, 0.15, 0.3);
      // bacteria + endotoxin
      const bac = [[W * 0.3, H * 0.22], [W * 0.72, H * 0.3], [W * 0.5, H * 0.46]];
      for (const [x, y] of bac) { ctx.save(); ctx.globalAlpha = tox; ctx.translate(x, y); ctx.rotate(0.5); ctx.fillStyle = '#8bd448'; ctx.beginPath(); ctx.roundRect(-46, -18, 92, 36, 18); ctx.fill(); ctx.strokeStyle = '#4c8f1f'; ctx.lineWidth = 3; ctx.stroke(); ctx.restore();
        for (let k = 0; k < 14; k++) { const a = hash(k + x) * 6.28, r = 60 + 140 * ((t * 0.3 + hash(k * 3 + y)) % 1); ctx.globalAlpha = tox * 0.85; ctx.fillStyle = '#d6ff6a'; ctx.beginPath(); ctx.arc(x + Math.cos(a) * r, y + Math.sin(a) * r, 5, 0, Math.PI * 2); ctx.fill(); } }
      ctx.globalAlpha = 1;
      // amebocytes
      const pts = [];
      for (let i = 0; i < 16; i++) { const x = W * (0.1 + 0.8 * hash(i * 13)) + 20 * Math.sin(t * 0.5 + i), y = H * (0.08 + 0.52 * hash(i * 17)) + 16 * Math.cos(t * 0.4 + i); pts.push([x, y]);
        const g = ctx.createRadialGradient(x - 10, y - 10, 4, x, y, 44); g.addColorStop(0, 'rgba(225,240,255,0.95)'); g.addColorStop(1, 'rgba(120,170,220,0.55)'); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, 44 * (1 - 0.25 * clot), 0, Math.PI * 2); ctx.fill();
        for (let k = 0; k < 10; k++) { ctx.fillStyle = 'rgba(70,110,170,0.8)'; ctx.beginPath(); ctx.arc(x + (hash(i * 9 + k) - 0.5) * 50 + clot * (hash(k + i) - 0.5) * 120, y + (hash(i * 7 + k) - 0.5) * 50 + clot * (hash(k * 2 + i) - 0.5) * 120, 4, 0, Math.PI * 2); ctx.fill(); } }
      // gel mesh
      if (clot > 0) { ctx.strokeStyle = `rgba(200,230,255,${0.55 * clot})`; ctx.lineWidth = 3; for (let i = 0; i < pts.length; i++) for (let j = i + 1; j < pts.length; j++) { const d = Math.hypot(pts[i][0] - pts[j][0], pts[i][1] - pts[j][1]); if (d < 360 * clot) { ctx.beginPath(); ctx.moveTo(...pts[i]); ctx.lineTo(...pts[j]); ctx.stroke(); } } }
      label(ctx, 'AMEBÓCITOS (CÉLULAS DO SANGUE)', W / 2, H * 0.63, 34, '#CFE6FF', prog(q, 0.03, 0.12) * (1 - prog(q, 0.4, 0.45)));
      label(ctx, 'ENDOTOXINA DE BACTÉRIAS', W / 2, H * 0.63, 36, '#D6FF6A', prog(q, 0.45, 0.5) * (1 - prog(q, 0.62, 0.66)));
      label(ctx, 'FORMA UM GEL = CONTAMINAÇÃO DETECTADA', W / 2, H * 0.63, 34, '#FFD60A', prog(q, 0.66, 0.72));
    } else {
      const q = (lp - 0.5) / 0.5; labBg(ctx, t, '#0b1826', '#02050a');
      const flip = E.inOutSine(prog(q, 0.3, 0.55)) * Math.PI * 0.92;
      const names = ['MEDICAMENTO', 'VACINA', 'EQUIPAMENTO'], bad = 2;
      for (let i = 0; i < 3; i++) { const x = W * (0.22 + 0.28 * i), y = H * 0.33;
        tube(ctx, x, y, 90, 270, i === bad ? 'rgba(220,235,245,0.85)' : 'rgba(150,200,240,0.55)', 0.32, i === bad, flip);
        label(ctx, names[i], x, H * 0.08, 32, '#FFFFFF', prog(q, 0.05, 0.15));
        const r = prog(q, 0.62, 0.72); label(ctx, i === bad ? '✗ CONTAMINADO' : '✓ SEGURO', x, H * 0.57, 30, i === bad ? '#FF5A5A' : '#5AFF8C', r); }
      label(ctx, 'TESTE LAL', W / 2, H * 0.03 + 10, 40, '#7CC8FF', prog(q, 0.02, 0.1));
      label(ctx, 'O GEL NÃO ESCORRE QUANDO HÁ BACTÉRIAS', W / 2, H * 0.62, 30, '#FFD60A', prog(q, 0.75, 0.85));
    }
  }
  const v = ctx.createRadialGradient(W / 2, H / 2, H * 0.3, W / 2, H / 2, H * 0.8); v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(0,0,0,0.55)'); ctx.fillStyle = v; ctx.fillRect(0, 0, W, H);
}

// HD 189733 b: inside the atmosphere — silicate (glass) droplets blown sideways by ~8,700 km/h winds — scientific animation
let glassTex = null;
function glassTextures() {
  if (glassTex) return glassTex;
  const mkT = (seed, cols, n, sx) => { const c = document.createElement('canvas'); c.width = W * 2; c.height = H; const g = c.getContext('2d');
    for (let i = 0; i < n; i++) { const x = hash(seed + i * 3) * W * 2, y = hash(seed + i * 7) * H, r = 60 + 260 * hash(seed + i * 11), col = cols[i % cols.length];
      g.save(); g.translate(x, y); g.scale(sx, 1); const gr = g.createRadialGradient(0, 0, 0, 0, 0, r); gr.addColorStop(0, col); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.beginPath(); g.arc(0, 0, r, 0, Math.PI * 2); g.fill();
      g.restore(); if (x < r * sx) { g.save(); g.translate(x + W * 2, y); g.scale(sx, 1); g.fillStyle = gr; g.beginPath(); g.arc(0, 0, r, 0, Math.PI * 2); g.fill(); g.restore(); }
      if (x > W * 2 - r * sx) { g.save(); g.translate(x - W * 2, y); g.scale(sx, 1); const gr2 = g.createRadialGradient(0, 0, 0, 0, 0, r); gr2.addColorStop(0, col); gr2.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr2; g.beginPath(); g.arc(0, 0, r, 0, Math.PI * 2); g.fill(); g.restore(); } }
    return c; };
  glassTex = [mkT(11, ['rgba(30,60,190,0.20)', 'rgba(80,40,170,0.16)', 'rgba(5,10,40,0.35)'], 260, 3.5),
              mkT(57, ['rgba(70,130,255,0.14)', 'rgba(120,70,230,0.12)', 'rgba(0,5,25,0.30)'], 200, 4.5),
              mkT(93, ['rgba(150,190,255,0.10)', 'rgba(140,100,255,0.08)', 'rgba(0,0,15,0.25)'], 140, 6)];
  return glassTex;
}
function drawGlass(ctx, p, t) {
  const tex = glassTextures(), hot = E.inOutSine(prog(p, 0.47, 0.53));
  const bg = ctx.createLinearGradient(0, 0, 0, H); bg.addColorStop(0, '#010208'); bg.addColorStop(0.45, '#050a2a'); bg.addColorStop(1, `rgb(${Math.round(lerp(18, 70, hot))},${Math.round(lerp(14, 20, hot))},${Math.round(lerp(60, 70, hot))})`);
  ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
  // parallax cloud decks, moving fast to the left (wind)
  const sp = [420, 900, 1700];
  for (let i = 0; i < 3; i++) { const off = (t * sp[i]) % (W * 2); ctx.globalAlpha = 0.85; ctx.drawImage(tex[i], -off, 0); ctx.drawImage(tex[i], W * 2 - off, 0); }
  ctx.globalAlpha = 1;
  // heat glow from below
  if (hot > 0) { const hg = ctx.createRadialGradient(W / 2, H * 1.05, 50, W / 2, H * 1.05, H * 0.7); hg.addColorStop(0, `rgba(255,110,60,${0.35 * hot})`); hg.addColorStop(1, 'rgba(255,110,60,0)'); ctx.fillStyle = hg; ctx.fillRect(0, 0, W, H); }
  // lightning flashes in the storm phase
  if (hot > 0.5) { const k = Math.floor(t * 1.7), ph = t * 1.7 - k; if (hash(k * 13) > 0.45 && ph < 0.12) { const fx = W * (0.15 + 0.7 * hash(k * 5)), fy = H * (0.2 + 0.5 * hash(k * 9));
      const lg = ctx.createRadialGradient(fx, fy, 10, fx, fy, 600); lg.addColorStop(0, `rgba(210,220,255,${0.55 * (1 - ph / 0.12)})`); lg.addColorStop(1, 'rgba(210,220,255,0)'); ctx.fillStyle = lg; ctx.fillRect(0, 0, W, H); } }
  // glass droplets: streaks blown sideways (right -> left)
  const N = Math.round(lerp(140, 230, hot));
  for (let i = 0; i < N; i++) { const d = 0.25 + 0.75 * hash(i * 17), v = (1400 + 2600 * d) * lerp(1, 1.25, hot), span = W + 900;
    const x = W + 300 - ((hash(i * 3) * span + t * v) % span), y = H * (0.02 + 0.96 * hash(i * 29)) + 60 * d * Math.sin(t * 0.8 + i) + (t * 30 * d) % 40;
    const len = 80 + 420 * d, wdt = 1.2 + 4.5 * d * d;
    const g = ctx.createLinearGradient(x, y, x + len, y + len * 0.06); g.addColorStop(0, `rgba(235,245,255,${0.85 * d})`); g.addColorStop(0.2, `rgba(150,200,255,${0.45 * d})`); g.addColorStop(1, 'rgba(120,160,255,0)');
    ctx.strokeStyle = g; ctx.lineWidth = wdt; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + len, y + len * 0.06); ctx.stroke();
    if (d > 0.6) { ctx.save(); ctx.globalCompositeOperation = 'lighter'; const hg2 = ctx.createRadialGradient(x, y, 0, x, y, wdt * 6); hg2.addColorStop(0, `rgba(170,215,255,${0.5 * d})`); hg2.addColorStop(1, 'rgba(170,215,255,0)'); ctx.fillStyle = hg2; ctx.beginPath(); ctx.arc(x, y, wdt * 6, 0, Math.PI * 2); ctx.fill(); ctx.restore(); ctx.fillStyle = `rgba(255,255,255,${0.9 * d})`; ctx.beginPath(); ctx.ellipse(x, y, wdt * 1.6, wdt * 1.1, 0.06, 0, Math.PI * 2); ctx.fill(); } }
  // foreground haze streaks
  ctx.globalAlpha = 0.35; const off = (t * 2600) % (W * 2); ctx.drawImage(tex[2], -off, H * 0.1, W * 2, H * 0.9); ctx.drawImage(tex[2], W * 2 - off, H * 0.1, W * 2, H * 0.9); ctx.globalAlpha = 1;
  const v = ctx.createRadialGradient(W / 2, H / 2, H * 0.3, W / 2, H / 2, H * 0.8); v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(0,0,0,0.6)'); ctx.fillStyle = v; ctx.fillRect(0, 0, W, H);
  // labels (kept above the caption zone)
  const a1 = prog(p, 0.04, 0.1) * (1 - prog(p, 0.42, 0.47));
  label(ctx, 'GOTAS DE SILICATO (VIDRO)', W / 2, H * 0.14, 58, '#BFE0FF', a1);
  label(ctx, '← A CHUVA CAI DE LADO', W / 2, H * 0.19, 44, '#FFD60A', prog(p, 0.12, 0.18) * (1 - prog(p, 0.42, 0.47)));
  label(ctx, 'ATMOSFERA A MAIS DE 1.000 °C', W / 2, H * 0.14, 54, '#FF9A6A', prog(p, 0.53, 0.58));
  label(ctx, '← VENTOS DE ~8.700 KM/H', W / 2, H * 0.19, 44, '#FFD60A', prog(p, 0.75, 0.8));
}

// deep-ocean descent: from the sunlit surface into the dark (camera sinking, light fading, marine snow rising)
function drawDescent(ctx, p, t) {
  const depth = E.inOutSine(p);
  const top = [lerp(40, 2, depth), lerp(120, 10, depth), lerp(170, 28, depth)], bot = [lerp(6, 0, depth), lerp(40, 3, depth), lerp(80, 10, depth)];
  const g = ctx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, `rgb(${top.map(Math.round)})`); g.addColorStop(1, `rgb(${bot.map(Math.round)})`); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  // surface glow receding upward
  const sy = lerp(H * 0.04, -H * 0.5, Math.min(1, depth * 1.6));
  if (sy > -H * 0.45) { const sa = (1 - Math.min(1, depth * 1.6)) * (0.85 + 0.15 * Math.sin(t * 1.3));
    const sg = ctx.createLinearGradient(0, sy - 200, 0, sy + 380); sg.addColorStop(0, `rgba(185,235,255,${0.75 * sa})`); sg.addColorStop(0.35, `rgba(120,200,240,${0.35 * sa})`); sg.addColorStop(1, 'rgba(120,200,240,0)');
    ctx.fillStyle = sg; ctx.fillRect(0, 0, W, Math.max(0, sy + 380)); }
  // god rays
  const ra = Math.max(0, 1 - depth * 1.4);
  if (ra > 0) { ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.filter = 'blur(22px)';
    for (let i = 0; i < 12; i++) { const x0 = W * (0.05 + 0.9 * hash(i * 11)) + 60 * Math.sin(t * 0.3 + i), spread = 120 + 200 * hash(i * 13), a = ra * (0.05 + 0.08 * hash(i * 17)) * (0.7 + 0.3 * Math.sin(t * 0.9 + i * 2));
      const lg = ctx.createLinearGradient(0, sy, 0, H); lg.addColorStop(0, `rgba(170,230,255,${a})`); lg.addColorStop(1, 'rgba(170,230,255,0)'); ctx.fillStyle = lg;
      ctx.beginPath(); ctx.moveTo(x0 - 20, sy); ctx.lineTo(x0 + 20, sy); ctx.lineTo(x0 + spread + 0.25 * (x0 - W / 2), H); ctx.lineTo(x0 - spread + 0.25 * (x0 - W / 2), H); ctx.fill(); }
    ctx.restore(); }
  // marine snow drifting upward (we sink), with depth-of-field sizes
  for (let i = 0; i < 260; i++) { const d = hash(i * 19), sp = 60 + 260 * d, x = (hash(i * 23) * W + 20 * Math.sin(t * 0.4 + i)) % W, y = H - ((hash(i * 29) * (H + 200) + t * sp) % (H + 200)) + 100;
    const r = 1 + 5 * d * d, a = (0.15 + 0.5 * d) * (0.5 + 0.5 * depth);
    if (d > 0.85) { const gg = ctx.createRadialGradient(x, y, 0, x, y, r * 3); gg.addColorStop(0, `rgba(200,225,235,${a * 0.5})`); gg.addColorStop(1, 'rgba(200,225,235,0)'); ctx.fillStyle = gg; ctx.beginPath(); ctx.arc(x, y, r * 3, 0, Math.PI * 2); ctx.fill(); }
    else { ctx.fillStyle = `rgba(200,225,235,${a})`; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill(); } }
  const v = ctx.createRadialGradient(W / 2, H / 2, H * 0.25, W / 2, H / 2, H * 0.75); v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(0,0,0,0.55)'); ctx.fillStyle = v; ctx.fillRect(0, 0, W, H);
}

// Pando: soil cross-section — one root system feeding every trunk; suckers sprout and grow; a pulse shows it is one organism
let rootNet = null;
function rootNetwork() {
  if (rootNet) return rootNet;
  const GY = 806, trunks = [91, 147, 212, 282, 329, 394, 467, 516, 592, 638, 708, 763, 809, 865, 945];
  const paths = [];
  const wig = (seed, x) => 18 * Math.sin(x * 0.011 + seed) + 9 * Math.sin(x * 0.031 + seed * 2);
  // main laterals
  const mains = [[960, 17, 1], [1090, 14, 2], [1040, 10, 3]];
  for (const [y0, w, sd] of mains) { const pts = []; for (let x = -120; x <= W + 120; x += 12) pts.push([x, y0 + wig(sd, x) + (sd === 3 ? 60 * Math.sin(x * 0.004) : 0)]); paths.push({ pts, w, main: true }); }
  // connectors from laterals up to each trunk base
  for (const tx of trunks) { const m = paths[Math.round(hash(tx) * 2)]; const off = (hash(tx * 3) - 0.5) * 140, ix = Math.min(m.pts.length - 1, Math.max(0, Math.round((tx + off + 120) / 12)));
    const [bx, yb] = m.pts[ix]; const pts = []; for (let k = 0; k <= 24; k++) { const u = k / 24, e = u * u * (3 - 2 * u); pts.push([lerp(bx, tx, e) + 10 * Math.sin(u * 7 + tx) * u * (1 - u) * 4, lerp(yb, GY + 2, Math.sqrt(u))]); }
    paths.push({ pts, w: 9, conn: tx }); }
  // secondary branches + fine rootlets
  for (let i = 0; i < 64; i++) { const m = paths[i % 3]; const j = 4 + Math.floor(hash(i * 7) * (m.pts.length - 8)); let [x, y] = m.pts[j];
    let a = Math.PI * (0.15 + 0.7 * hash(i * 3)) * (hash(i * 5) > 0.5 ? 1 : -1) * 0.5 + Math.PI / 2 * 0.6, len = 120 + 380 * hash(i * 11); const pts = [[x, y]];
    for (let k = 0; k < 14; k++) { a += (hash(i * 13 + k) - 0.5) * 0.6; x += Math.cos(a) * len / 14 * (hash(i) > 0.5 ? 1 : -1); y += Math.abs(Math.sin(a)) * len / 14; pts.push([x, y]); }
    paths.push({ pts, w: 1.5 + 5 * hash(i * 17) ** 1.5 }); }
  // network distance from the centre trunk (for the pulse)
  for (const p of paths) p.nd = p.pts.map(([x, y]) => Math.abs(x - 540) * 0.9 + Math.abs(y - 1000) * 0.6 + (p.conn ? 60 : 0));
  // soil texture
  const c = document.createElement('canvas'); c.width = W; c.height = H - GY; const g = c.getContext('2d');
  const sg = g.createLinearGradient(0, 0, 0, c.height); sg.addColorStop(0, '#3b2a1c'); sg.addColorStop(0.08, '#4a3422'); sg.addColorStop(0.4, '#3a281a'); sg.addColorStop(1, '#1c130c'); g.fillStyle = sg; g.fillRect(0, 0, W, c.height);
  for (let i = 0; i < 9000; i++) { const x = hash(i * 3.1) * W, y = hash(i * 5.7) * c.height, r = 0.6 + 2.2 * hash(i * 9.3) ** 3, l = 25 + 70 * hash(i * 2.2);
    g.fillStyle = `rgba(${l + 30},${l + 15},${l},${0.25 + 0.35 * hash(i)})`; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill(); }
  g.filter = 'blur(30px)'; for (let i = 0; i < 60; i++) { const l = hash(i * 61) > 0.5; g.fillStyle = l ? 'rgba(110,80,50,0.22)' : 'rgba(10,6,3,0.3)'; g.beginPath(); g.ellipse(hash(i * 67) * W, hash(i * 71) * c.height, 80 + 160 * hash(i * 73), 30 + 50 * hash(i * 79), 0, 0, Math.PI * 2); g.fill(); } g.filter = 'none';
  for (let i = 0; i < 38; i++) { const x = hash(i * 31) * W, y = 80 + hash(i * 37) * (c.height - 80), rx = 4 + 16 * hash(i * 41) ** 2, ry = rx * (0.5 + 0.4 * hash(i * 43));
    const gg = g.createRadialGradient(x - rx * 0.3, y - ry * 0.3, 1, x, y, rx); gg.addColorStop(0, 'rgba(120,105,88,0.8)'); gg.addColorStop(1, 'rgba(45,36,28,0.8)'); g.fillStyle = gg; g.beginPath(); g.ellipse(x, y, rx, ry, hash(i) * 3, 0, Math.PI * 2); g.fill(); }
  // topsoil / litter band
  for (let i = 0; i < 1400; i++) { const x = hash(i * 7.7) * W, y = hash(i * 3.3) * 40; g.fillStyle = `rgba(${90 + 60 * hash(i)},${60 + 40 * hash(i * 2)},${20},${0.5})`; g.fillRect(x, y, 3 + 6 * hash(i * 5), 1.5); }
  rootNet = { GY, trunks, paths, soil: c };
  return rootNet;
}
function strokePath(ctx, pts, upto) {
  ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]);
  const n = Math.max(1, Math.floor(upto * (pts.length - 1)));
  for (let k = 1; k <= n; k++) { const [x0, y0] = pts[k - 1], [x1, y1] = pts[k]; ctx.quadraticCurveTo(x0, y0, (x0 + x1) / 2, (y0 + y1) / 2); }
  ctx.stroke();
}
function drawRoots(ctx, p, t) {
  const R = rootNetwork(), GY = R.GY;
  const zoomA = p < 0.5 ? lerp(1.12, 1.0, E.inOutSine(p / 0.5)) : lerp(1.0, 1.05, E.inOutSine((p - 0.5) / 0.5));
  ctx.fillStyle = '#0b0805'; ctx.fillRect(0, 0, W, H);
  ctx.save(); ctx.translate(W / 2, GY); ctx.scale(zoomA, zoomA); ctx.translate(-W / 2, -GY);
  // above ground: real Pando photo (trunks), gentle sway via slow drift
  if (ROOTBG) ctx.drawImage(ROOTBG, 0, 0, W, GY + 2); else { ctx.fillStyle = '#d9a520'; ctx.fillRect(0, 0, W, GY); }
  ctx.drawImage(R.soil, 0, GY);
  // ground edge shadow
  const eg = ctx.createLinearGradient(0, GY - 6, 0, GY + 40); eg.addColorStop(0, 'rgba(0,0,0,0)'); eg.addColorStop(0.3, 'rgba(0,0,0,0.55)'); eg.addColorStop(1, 'rgba(0,0,0,0)'); ctx.fillStyle = eg; ctx.fillRect(0, GY - 6, W, 46);
  // roots (bark: light tan core, dark edge)
  const grow = p < 0.5 ? E.outCubic(prog(p, 0.0, 0.22)) : 1;
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  for (const pass of [0, 1]) for (const P of R.paths) {
    const up = P.main ? grow : P.conn ? prog(grow, 0.4, 1) : prog(grow, 0.3, 1); if (up <= 0) continue;
    ctx.strokeStyle = pass ? '#b89a72' : '#2a1b10'; ctx.lineWidth = pass ? P.w * 0.62 : P.w + 3; strokePath(ctx, P.pts, up);
  }
  // highlight along root tops
  ctx.strokeStyle = 'rgba(235,215,180,0.35)'; for (const P of R.paths) { if (!P.main) continue; ctx.lineWidth = 2; ctx.save(); ctx.translate(0, -P.w * 0.25); strokePath(ctx, P.pts, grow); ctx.restore(); }
  // suckers: new shoots from the lateral root up through the soil, then saplings above ground
  const sprouts = [[175, 0.22], [430, 0.28], [870, 0.34]];
  for (const [sx, s0] of sprouts) {
    const m = R.paths[0], yb = m.pts[Math.round((sx + 120) / 12)][1];
    const q1 = E.inOutSine(prog(p, s0, s0 + 0.12)), q2 = E.outCubic(prog(p, s0 + 0.12, s0 + 0.32));
    if (q1 <= 0) continue;
    const yt = lerp(yb, GY, q1);
    ctx.strokeStyle = '#2a1b10'; ctx.lineWidth = 9; ctx.beginPath(); ctx.moveTo(sx, yb); ctx.quadraticCurveTo(sx + 10, (yb + yt) / 2, sx, yt); ctx.stroke();
    ctx.strokeStyle = '#d8d2b0'; ctx.lineWidth = 5; ctx.beginPath(); ctx.moveTo(sx, yb); ctx.quadraticCurveTo(sx + 10, (yb + yt) / 2, sx, yt); ctx.stroke();
    ctx.fillStyle = '#9fc25a'; ctx.beginPath(); ctx.ellipse(sx, yt - 4, 6, 9, 0, 0, Math.PI * 2); ctx.fill();
    if (q2 > 0) { const h = 30 + 250 * q2, w = 2.5 + 6 * q2;   // sapling: pale bark, small leaves
      const bg = ctx.createLinearGradient(sx - w, 0, sx + w, 0); bg.addColorStop(0, '#bdb8a6'); bg.addColorStop(0.4, '#eeeade'); bg.addColorStop(1, '#a9a493');
      ctx.fillStyle = bg; ctx.beginPath(); ctx.moveTo(sx - w, GY); ctx.lineTo(sx - w * 0.35, GY - h); ctx.lineTo(sx + w * 0.35, GY - h); ctx.lineTo(sx + w, GY); ctx.fill();
      for (let k = 0; k < 6; k++) { const yy = GY - h * (0.3 + 0.12 * k) + 6; ctx.fillStyle = '#2a2520'; ctx.fillRect(sx - w * 0.6, yy, w * 1.1 * (1 - k * 0.1), 2); }
      const nl = Math.round(60 * q2); for (let k = 0; k < nl; k++) { const a = hash(sx + k) * 6.28, r = (6 + 34 * hash(sx * 2 + k)) * q2, lx = sx + Math.cos(a) * r * 1.2, ly = GY - h + 18 + Math.sin(a) * r * 1.3 + 4 * Math.sin(t * 2 + k);
        ctx.fillStyle = `hsl(${40 + 16 * hash(k + sx)},${70 + 20 * hash(k)}%,${32 + 25 * hash(k * 3)}%)`; ctx.beginPath(); ctx.ellipse(lx, ly, 4 * q2 + 1.5, 3 * q2 + 1, a, 0, Math.PI * 2); ctx.fill(); } }
  }
  // the pulse: one organism — warm light flows through the whole root system and up every trunk
  if (p >= 0.5) { const q = (p - 0.5) / 0.5, front = lerp(0, 1300, E.inOutSine(prog(q, 0.05, 0.75)));
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    for (const pass of [0, 1]) for (const P of R.paths) { ctx.filter = pass ? 'none' : 'blur(9px)'; ctx.lineWidth = pass ? P.w * 0.45 + 0.8 : P.w * 1.4 + 5;
      for (let k = 1; k < P.pts.length; k++) { const nd = P.nd[k]; if (nd > front) continue; const near = Math.exp(-(((front - nd) / 150) ** 2)), a = (pass ? 0.12 : 0.05) + (pass ? 0.4 : 0.22) * near;
        ctx.strokeStyle = `rgba(255,${Math.round(190 + 50 * near)},${Math.round(90 + 80 * near)},${a})`; ctx.beginPath(); ctx.moveTo(...P.pts[k - 1]); ctx.lineTo(...P.pts[k]); ctx.stroke(); } }
    ctx.filter = 'blur(10px)';
    for (const tx of R.trunks) { const nd = Math.abs(tx - 540) * 0.9 + 0.6 * Math.abs(GY - 1000) + 120; const up = clamp((front - nd) / 500); if (up <= 0) continue;
      const lg = ctx.createLinearGradient(0, GY, 0, GY - GY * up); lg.addColorStop(0, 'rgba(255,215,130,0.28)'); lg.addColorStop(1, 'rgba(255,215,130,0)'); ctx.fillStyle = lg; ctx.fillRect(tx - 14, GY - GY * up, 28, GY * up); }
    ctx.restore();
    const wash = prog(q, 0.75, 1) * 0.08; if (wash > 0) { ctx.fillStyle = `rgba(255,200,110,${wash})`; ctx.fillRect(0, 0, W, H); } }
  ctx.restore();
  // dust motes in light above ground
  for (let i = 0; i < 40; i++) { const x = (hash(i * 3) * W + t * 12 * (0.5 + hash(i))) % W, y = hash(i * 7) * GY * 0.9 + 10 * Math.sin(t + i); ctx.fillStyle = `rgba(255,240,200,${0.25 * hash(i * 5)})`; ctx.beginPath(); ctx.arc(x, y, 1.5 + 2 * hash(i * 9), 0, Math.PI * 2); ctx.fill(); }
  const v = ctx.createRadialGradient(W / 2, H / 2, H * 0.3, W / 2, H / 2, H * 0.8); v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(0,0,0,0.5)'); ctx.fillStyle = v; ctx.fillRect(0, 0, W, H);
}
function drawNemato(ctx, p, t) {
  deepSea(ctx, t);
  const cx = W / 2, top = H * 0.27, base = H * 0.79, wb = 300, wt = 170, sacY = top + 95, tentY = H * 0.865;
  // physalia tentacle
  ctx.save(); ctx.lineCap = 'round';
  const tent = (w, c) => { ctx.strokeStyle = c; ctx.lineWidth = w; ctx.beginPath(); for (let x = -40; x <= W + 40; x += 20) { const y = tentY + Math.sin(x * 0.012 + t * 1.5) * 16; x < -30 ? ctx.moveTo(x, y) : ctx.lineTo(x, y); } ctx.stroke(); };
  tent(46, 'rgba(120,70,190,0.35)'); tent(26, 'rgba(170,110,230,0.75)'); tent(8, 'rgba(230,200,255,0.6)');
  ctx.restore();
  ctx.save(); ctx.font = font(26, 800); ctx.letterSpacing = '3px'; ctx.textAlign = 'center'; ctx.fillStyle = 'rgba(225,200,255,0.85)'; ctx.fillText('TENTÁCULO DA CARAVELA', W / 2, tentY + 70); ctx.restore();
  // ceras (finger-like appendage), translucent blue with silver rim
  ctx.save(); cerasPath(ctx, cx, top, base, wb, wt);
  const g = ctx.createLinearGradient(cx - wb / 2, 0, cx + wb / 2, 0); g.addColorStop(0, 'rgba(30,110,255,0.55)'); g.addColorStop(0.5, 'rgba(60,150,255,0.28)'); g.addColorStop(1, 'rgba(30,110,255,0.55)');
  ctx.fillStyle = g; ctx.fill(); ctx.strokeStyle = 'rgba(210,230,255,0.85)'; ctx.lineWidth = 5; ctx.shadowColor = 'rgba(80,170,255,0.9)'; ctx.shadowBlur = 24; ctx.stroke();
  ctx.restore();
  // digestive duct + cnidosac
  ctx.save(); ctx.strokeStyle = 'rgba(150,200,255,0.35)'; ctx.lineWidth = 34; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(cx, base + 10); ctx.lineTo(cx, sacY + 40); ctx.stroke();
  const fill = clamp((p - 0.5) / 0.3);
  ctx.fillStyle = `rgba(160,230,255,${0.12 + 0.2 * fill})`; ctx.strokeStyle = 'rgba(200,240,255,0.7)'; ctx.lineWidth = 3; ctx.beginPath(); ctx.ellipse(cx, sacY, 62, 70, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  ctx.restore();
  // capsules travelling tentacle -> base -> duct -> sac
  const N = 26, fire = clamp((p - 0.8) / 0.12);
  for (let i = 0; i < N; i++) {
    const st = 0.05 + i * 0.017, u = clamp((p - st) / 0.32);
    const tx = W * (0.08 + 0.84 * hash(i * 11)), ty = tentY + Math.sin(tx * 0.012 + t * 1.5) * 16;
    const sx = cx + (hash(i * 5) - 0.5) * 80, sy = sacY + (hash(i * 9) - 0.5) * 90;
    let x, y, rot = 0;
    if (u < 0.3) { const k = E.inOutSine(u / 0.3); x = lerp(tx, cx + (hash(i) - 0.5) * 20, k); y = lerp(ty, base, k); }
    else { const k = E.inOutSine((u - 0.3) / 0.7); x = lerp(cx + (hash(i) - 0.5) * 20, sx, k * k); y = lerp(base, sy, k); rot = Math.sin(t * 3 + i) * 0.3; }
    if (u <= 0) { x = tx; y = ty; }
    capsule(ctx, x, y, 1, u > 0 && u < 1 ? 1 : 0.4 + 0.6 * fire, rot);
  }
  // defence: stored capsules discharge their threads through the tip pore
  if (fire > 0) {
    ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.lineCap = 'round';
    for (let k = 0; k < 14; k++) {
      const a = -Math.PI / 2 + (k / 13 - 0.5) * 1.9, L = 60 + 260 * E.outCubic(clamp(fire * 1.3 - hash(k) * 0.3));
      ctx.strokeStyle = `rgba(160,240,255,${0.75 * (1 - 0.4 * fire)})`; ctx.lineWidth = 3; ctx.shadowColor = '#9FF'; ctx.shadowBlur = 14;
      ctx.beginPath(); ctx.moveTo(cx, top + 6); for (let s2 = 0; s2 <= 1.0001; s2 += 0.1) ctx.lineTo(cx + Math.cos(a) * L * s2 + Math.sin(s2 * 14 + k) * 6, top + 6 + Math.sin(a) * L * s2); ctx.stroke();
    }
    const fl = ctx.createRadialGradient(cx, top, 0, cx, top, 160); fl.addColorStop(0, `rgba(200,250,255,${0.6 * (1 - fire) + 0.15})`); fl.addColorStop(1, 'rgba(200,250,255,0)'); ctx.fillStyle = fl; ctx.fillRect(cx - 160, top - 160, 320, 320);
    ctx.restore();
  }
  // callouts
  ctx.save(); ctx.font = font(26, 800); ctx.letterSpacing = '2px'; ctx.textBaseline = 'middle';
  const call = (txt, x0, y0, x1, y1, a) => { if (a <= 0) return; ctx.globalAlpha = a; ctx.strokeStyle = '#FFE28A'; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke(); ctx.fillStyle = '#FFE28A'; ctx.beginPath(); ctx.arc(x0, y0, 6, 0, Math.PI * 2); ctx.fill(); ctx.textAlign = x1 < x0 ? 'right' : 'left'; ctx.fillText(txt, x1 + (x1 < x0 ? -10 : 10), y1); ctx.globalAlpha = 1; };
  const c0x = W * (0.08 + 0.84 * hash(25 * 11));
  call('CÉLULA URTICANTE', c0x, tentY + Math.sin(c0x * 0.012 + t * 1.5) * 16 - 14, c0x < W / 2 ? c0x + 80 : c0x - 80, tentY - 110, clamp(p / 0.06) * (1 - clamp((p - 0.3) / 0.05)));
  call('CNIDOSSACO', cx + 62, sacY, cx + 200, sacY - 90, clamp((p - 0.52) / 0.06));
  call('APÊNDICE (CERATA)', cx - wb / 2 + 30, H * 0.6, cx - 200, H * 0.54, clamp(p / 0.06) * (1 - clamp((p - 0.5) / 0.05)));
  ctx.restore();
  stageLabel(ctx, p < 0.28 ? '1 · ENGOLE AS CÉLULAS URTICANTES' : p < 0.52 ? '2 · TRANSPORTADAS SEM DISPARAR' : p < 0.8 ? '3 · GUARDADAS NAS PONTAS' : '4 · VIRAM ARMA DE DEFESA');
}
function drawCycle(ctx, p, t) {
  deepSea(ctx, t);
  const cx = W / 2, cy = H * 0.47, R0 = 330;
  const nodes = [['MEDUSA', -Math.PI / 2], ['CISTO', 0], ['PÓLIPO', Math.PI / 2], ['NOVA MEDUSA', Math.PI]];
  const spin = E.inOutSine(prog(p, 0.55, 1)) * Math.PI * 0.5;
  // arrows between nodes appear one by one (reverse direction: adult -> cyst -> polyp -> new medusa -> ...)
  ctx.save(); ctx.lineCap = 'round';
  for (let k = 0; k < 4; k++) { const a0 = nodes[k][1] + 0.38 + spin, a1 = nodes[k][1] + Math.PI / 2 - 0.38 + spin; const d = prog(p, 0.08 + k * 0.1, 0.18 + k * 0.1); if (d <= 0) continue;
    const ae = lerp(a0, a1, d); ctx.strokeStyle = '#FFC21A'; ctx.lineWidth = 12; ctx.shadowColor = 'rgba(255,194,26,0.7)'; ctx.shadowBlur = 20; ctx.beginPath(); ctx.arc(cx, cy, R0, a0, ae); ctx.stroke(); ctx.shadowBlur = 0;
    if (d > 0.9) { const hx = cx + Math.cos(ae) * R0, hy = cy + Math.sin(ae) * R0, ta = ae + Math.PI / 2; ctx.fillStyle = '#FFC21A'; ctx.beginPath(); ctx.moveTo(hx + Math.cos(ta) * 30, hy + Math.sin(ta) * 30); ctx.lineTo(hx + Math.cos(ta + 2.5) * 26, hy + Math.sin(ta + 2.5) * 26); ctx.lineTo(hx + Math.cos(ta - 2.5) * 26, hy + Math.sin(ta - 2.5) * 26); ctx.fill(); } }
  ctx.restore();
  nodes.forEach(([name, a], k) => { const aa = a + spin, x = cx + Math.cos(aa) * R0, y = cy + Math.sin(aa) * R0; const s = E.outBack(prog(p, k * 0.1, k * 0.1 + 0.08), 2); if (s <= 0) return;
    ctx.save(); ctx.globalAlpha = Math.min(1, s); ctx.fillStyle = 'rgba(2,20,36,0.85)'; ctx.beginPath(); ctx.arc(x, y, 105 * s, 0, Math.PI * 2); ctx.fill(); ctx.strokeStyle = 'rgba(160,220,255,0.6)'; ctx.lineWidth = 4; ctx.stroke();
    if (k === 0) medusa(ctx, x, y + 10, 0.42 * s, t, {}); if (k === 3) medusa(ctx, x, y + 10, 0.28 * s, t + 2, { tent: 0.6 });
    if (k === 1) cystShape(ctx, x, y, 38 * s, t); if (k === 2) polyp(ctx, x, y + 60, 85 * s, 1, t, 0.6);
    ctx.restore(); outlinedText(ctx, name, x, y + 140 * s, { size: 40, color: '#fff', stroke: 6 }); });
  const lp = prog(p, 0.5, 0.62); if (lp > 0) { ctx.save(); ctx.globalAlpha = lp; ctx.translate(cx, cy); ctx.rotate(t * 0.8); ctx.strokeStyle = 'rgba(255,226,138,0.85)'; ctx.lineWidth = 10; ctx.beginPath(); ctx.arc(0, 0, 70, 0.3, Math.PI * 1.7); ctx.stroke();
    ctx.fillStyle = 'rgba(255,226,138,0.85)'; ctx.beginPath(); ctx.moveTo(70 * Math.cos(0.3) + 20, 70 * Math.sin(0.3) - 6); ctx.lineTo(70 * Math.cos(0.3) - 22, 70 * Math.sin(0.3) - 18); ctx.lineTo(70 * Math.cos(0.3) - 6, 70 * Math.sin(0.3) + 22); ctx.fill(); ctx.restore();
    ctx.globalAlpha = lp; outlinedText(ctx, 'PODE SE REPETIR', cx, cy, { size: 46, color: '#FFE28A', stroke: 7 }); ctx.globalAlpha = 1; }
  ctx.save(); ctx.font = font(24, 800); ctx.letterSpacing = '4px'; ctx.textAlign = 'center'; ctx.fillStyle = 'rgba(255,255,255,0.55)'; ctx.fillText('ANIMAÇÃO CIENTÍFICA', W / 2, H * 0.115); ctx.restore();
}
// scale bar overlay ("régua visual")
// discreet species / source tag under the captions (keeps footage honest)
function drawTag(ctx, o, t, shot) {
  const lt = t - o.t; if (lt < 0) return; const a = Math.min(E.outCubic(prog(lt, 0, 0.35)), clamp((shot.t1 - t) / 0.25));
  ctx.save(); ctx.globalAlpha = a * 0.92; ctx.font = font(30, 700, true); ctx.letterSpacing = '1px';
  const w = ctx.measureText(o.text).width + 48, y = H * (o.y || (LAND ? 0.075 : 0.855)), cx = LAND ? W * 0.955 - w / 2 : W / 2;
  ctx.fillStyle = 'rgba(0,0,0,0.5)'; roundRect(ctx, cx - w / 2, y - 26, w, 52, 26); ctx.fill();
  ctx.fillStyle = '#E8F7FF'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(o.text, cx, y + 1);
  ctx.restore();
}
// small eclipse + wordmark, fades in and out
function drawBrandMark(ctx, o, t, shot) {
  const lt = t - o.t; if (lt < 0) return; const end = o.dur ? o.t + o.dur : shot.t1;
  const a = Math.min(E.outCubic(prog(lt, 0, 0.6)), clamp((end - t) / 0.5)); if (a <= 0) return;
  ctx.save(); ctx.globalAlpha = a * 0.85; const y = H * (o.y || 0.115);
  ctx.font = font(40, 900); ctx.letterSpacing = '6px'; const tw = ctx.measureText('EXTRAMUNDO').width, r = 20, total = r * 2 + 22 + tw, x0 = (W - total) / 2;
  eclipse(ctx, x0 + r, y, r, 1, t);
  const g = ctx.createLinearGradient(0, y - 20, 0, y + 20); g.addColorStop(0, '#FFF1B8'); g.addColorStop(0.5, '#FFC21A'); g.addColorStop(1, '#C77700');
  ctx.shadowColor = 'rgba(0,0,0,0.7)'; ctx.shadowBlur = 12; ctx.fillStyle = g; ctx.textBaseline = 'middle'; ctx.fillText('EXTRAMUNDO', x0 + r * 2 + 22, y + 2);
  ctx.restore();
}
function drawScale(ctx, o, t) {
  const lt = t - o.t; if (lt < 0) return; const d = E.outCubic(prog(lt, 0, 0.5));
  const x0 = W / 2 - 260, y = H * 0.62, L = 520 * d;
  ctx.save(); ctx.strokeStyle = '#fff'; ctx.lineWidth = 6; ctx.shadowColor = 'rgba(0,0,0,0.8)'; ctx.shadowBlur = 10;
  ctx.beginPath(); ctx.moveTo(x0, y); ctx.lineTo(x0 + L, y); ctx.stroke();
  for (let k = 0; k <= 10; k++) { const x = x0 + 52 * k; if (x > x0 + L) break; ctx.beginPath(); ctx.moveTo(x, y - (k % 5 ? 14 : 26)); ctx.lineTo(x, y); ctx.stroke(); }
  ctx.restore(); if (d > 0.9) outlinedText(ctx, o.text || '≈ 4,5 mm', W / 2, y + 60, { size: 62, color: '#FFE28A', stroke: 8 });
}
// explainer: club strikes a shell, cavitation bubble forms, collapses, shock wave
function drawCavitation(ctx, lt, dur, marks) {
  // marks: fractions of the shot where bubble forms / collapses (default 0.3 / 0.55)
  const pb = marks.bubble ?? 0.3, pc = marks.collapse ?? 0.55; const p = clamp(lt / dur);
  const g = ctx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#04263A'); g.addColorStop(0.6, '#021624'); g.addColorStop(1, '#010A12'); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  // light rays + drifting particles
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 6; i++) { ctx.fillStyle = 'rgba(80,180,220,0.05)'; ctx.beginPath(); const x = W * (0.1 + 0.16 * i) + Math.sin(lt * 0.4 + i) * 40; ctx.moveTo(x, 0); ctx.lineTo(x + 90, 0); ctx.lineTo(x + 300, H); ctx.lineTo(x + 140, H); ctx.fill(); }
  for (let i = 0; i < 70; i++) { ctx.fillStyle = `rgba(180,230,255,${0.15 + 0.25 * hash(i)})`; ctx.beginPath(); ctx.arc(hash(i * 3) * W, (hash(i * 7) * H - lt * 20 * (0.5 + hash(i))) % H + H * (hash(i * 7) * H - lt * 20 < 0 ? 1 : 0), 1.5 + hash(i * 5) * 2.5, 0, Math.PI * 2); ctx.fill(); }
  ctx.restore();
  // sand floor
  ctx.fillStyle = '#2B2418'; ctx.beginPath(); ctx.moveTo(0, H * 0.74); for (let x = 0; x <= W; x += 40) ctx.lineTo(x, H * 0.74 + Math.sin(x * 0.01) * 14); ctx.lineTo(W, H); ctx.lineTo(0, H); ctx.fill();
  const sx = W * 0.64, sy = H * 0.62;   // shell / impact point
  // snail shell
  const crack = prog(p, pc, pc + 0.15);
  ctx.save(); ctx.translate(sx, sy);
  const sg = ctx.createRadialGradient(-30, -30, 10, 0, 0, 160); sg.addColorStop(0, '#F3D9B1'); sg.addColorStop(1, '#9A6A3A');
  ctx.fillStyle = sg; ctx.beginPath(); ctx.ellipse(40, 0, 150, 120, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#6E4522'; ctx.lineWidth = 7; for (let k = 1; k < 4; k++) { ctx.beginPath(); ctx.arc(40 - k * 10, 0, 120 - k * 30, -2.2, 2.4); ctx.stroke(); }
  if (crack > 0) { ctx.strokeStyle = '#1A0E06'; ctx.lineWidth = 6; for (let k = 0; k < 6; k++) { ctx.beginPath(); let x = -100, y = (k - 2.5) * 18; ctx.moveTo(x, y); for (let j = 0; j < 6 * crack; j++) { x += 30; y += (hash(k * 11 + j) - 0.5) * 40; ctx.lineTo(x, y); } ctx.stroke(); } }
  ctx.restore();
  // the club (raptorial appendage) swings in: slow-motion approach, contact at pb
  const sw = E.inCubic(prog(p, 0.05, pb)); const ang = lerp(-1.2, 0.05, sw) + (p > pb ? -0.08 * prog(p, pb, pb + 0.1) : 0);
  ctx.save(); ctx.translate(W * 0.18, H * 0.66); ctx.rotate(ang);
  const cg = ctx.createLinearGradient(0, -40, 0, 40); cg.addColorStop(0, '#5BD6B4'); cg.addColorStop(1, '#1F7F6A');
  ctx.fillStyle = cg; ctx.beginPath(); ctx.roundRect ? ctx.roundRect(0, -32, 420, 64, 30) : ctx.rect(0, -32, 420, 64); ctx.fill();
  ctx.fillStyle = '#F05A7E'; ctx.beginPath(); ctx.ellipse(440, 0, 70, 58, 0, 0, Math.PI * 2); ctx.fill();                  // dactyl club
  ctx.fillStyle = 'rgba(255,255,255,0.35)'; ctx.beginPath(); ctx.ellipse(425, -22, 30, 14, -0.3, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
  if (p < pb) { // speed streaks while swinging
    ctx.save(); ctx.globalAlpha = 0.5 * sw; ctx.strokeStyle = '#BFF3FF'; ctx.lineWidth = 6; for (let k = 0; k < 7; k++) { ctx.beginPath(); ctx.arc(W * 0.18, H * 0.66, 380 + k * 22, ang - 0.5, ang - 0.05); ctx.stroke(); } ctx.restore(); }
  // bubble: grows after contact, collapses at pc
  const ix = sx - 110, iy = sy;
  if (p >= pb && p < pc) {
    const gr = E.outCubic(prog(p, pb, pb + (pc - pb) * 0.6)); const shrink = E.inCubic(prog(p, pb + (pc - pb) * 0.7, pc));
    const br = 20 + 110 * gr * (1 - shrink);
    const bg = ctx.createRadialGradient(ix - br * 0.3, iy - br * 0.3, br * 0.1, ix, iy, br); bg.addColorStop(0, 'rgba(255,255,255,0.9)'); bg.addColorStop(0.6, 'rgba(190,240,255,0.35)'); bg.addColorStop(1, 'rgba(255,255,255,0.8)');
    ctx.fillStyle = bg; ctx.beginPath(); ctx.arc(ix, iy, br, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.9)'; ctx.lineWidth = 4; ctx.stroke();
    ctx.globalAlpha = prog(p, pb, pb + 0.05); outlinedText(ctx, 'BOLHA DE CAVITAÇÃO', W / 2, H * 0.4, { size: 66, color: '#BFF3FF', stroke: 9 }); ctx.globalAlpha = 1;
    // arrow to the bubble
    ctx.strokeStyle = '#FFC21A'; ctx.lineWidth = 10; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(W / 2, H * 0.43); ctx.quadraticCurveTo(W / 2 - 60, H * 0.5, ix - 10, iy - br - 20); ctx.stroke();
  }
  if (p >= pc) {
    const q = prog(p, pc, 1);
    const fl = Math.exp(-q * 30); if (fl > 0.01) { ctx.fillStyle = `rgba(255,255,255,${fl})`; ctx.fillRect(0, 0, W, H); }
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    const lg = ctx.createRadialGradient(ix, iy, 0, ix, iy, 120); lg.addColorStop(0, `rgba(200,240,255,${Math.exp(-q * 12)})`); lg.addColorStop(1, 'rgba(200,240,255,0)'); ctx.fillStyle = lg; ctx.fillRect(ix - 120, iy - 120, 240, 240);
    ctx.restore();
    for (let k = 0; k < 4; k++) { const rq = prog(q, k * 0.08, k * 0.08 + 0.6); if (rq <= 0 || rq >= 1) continue;
      ctx.strokeStyle = `rgba(190,240,255,${1 - rq})`; ctx.lineWidth = 16 * (1 - rq) + 2; ctx.beginPath(); ctx.arc(ix, iy, 30 + rq * 900, 0, Math.PI * 2); ctx.stroke(); }
    ctx.globalAlpha = prog(q, 0.05, 0.15); outlinedText(ctx, 'ONDA DE CHOQUE', W / 2, H * 0.4, { size: 80, color: '#FFC21A', stroke: 10 }); ctx.globalAlpha = 1;
  }
  // step labels
  ctx.save(); ctx.font = font(30, 800); ctx.letterSpacing = '4px'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  const step = p < pb ? '1 · O GOLPE' : p < pc ? '2 · A BOLHA SE FORMA' : '3 · A BOLHA COLAPSA';
  const lw = ctx.measureText(step).width + 48; ctx.fillStyle = 'rgba(0,0,0,0.55)'; roundRect(ctx, W / 2 - lw / 2, H * 0.085 - 26, lw, 52, 26); ctx.fill();
  ctx.fillStyle = '#F5DC9A'; ctx.fillText(step, W / 2, H * 0.085 + 2); ctx.restore();
}
// illustration: a flamingo on the soda crust gets covered by mineral crystals until it looks like stone
const CAL = {};
function flamingoPath(ctx) {
  // side view, standing; coordinates in a 1080x1920 frame
  ctx.beginPath();
  ctx.moveTo(380, 1060);                                   // tail
  ctx.bezierCurveTo(420, 960, 600, 930, 700, 990);         // back
  ctx.bezierCurveTo(735, 1010, 740, 1060, 700, 1090);      // chest
  ctx.bezierCurveTo(620, 1150, 470, 1140, 380, 1060);      // belly
  ctx.closePath();
  ctx.moveTo(690, 1000);                                   // neck (S-curve) as a thick band
  ctx.bezierCurveTo(800, 900, 560, 800, 600, 690);
  ctx.bezierCurveTo(612, 655, 660, 640, 690, 662);
  ctx.bezierCurveTo(665, 670, 640, 690, 640, 720);
  ctx.bezierCurveTo(630, 800, 860, 900, 722, 1030);
  ctx.closePath();
}
function drawCalcify(ctx, lt, dur) {
  const p = clamp(lt / dur);
  if (!CAL.crust) {      // crust texture: polygon plates
    const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d');
    const sky = g.createLinearGradient(0, 0, 0, H * 0.45); sky.addColorStop(0, '#1A0E14'); sky.addColorStop(1, '#5A2A2A'); g.fillStyle = sky; g.fillRect(0, 0, W, H * 0.45);
    const water = g.createLinearGradient(0, H * 0.38, 0, H * 0.5); water.addColorStop(0, '#7A1E1E'); water.addColorStop(1, '#B4473A'); g.fillStyle = water; g.fillRect(0, H * 0.38, W, H * 0.14);
    g.fillStyle = '#D9C9BE'; g.fillRect(0, H * 0.5, W, H * 0.5);
    for (let i = 0; i < 260; i++) { const x = hash(i) * W, y = H * 0.5 + hash(i * 3) ** 0.8 * H * 0.5, r = 30 + hash(i * 7) * 90 * (y / H);
      const wv = 222 + hash(i * 5) * 26; g.fillStyle = hash(i * 13) > 0.9 ? `rgba(${150 + hash(i) * 40},${55 + hash(i * 2) * 25},${45 + hash(i * 4) * 20},0.85)` : `rgba(${wv},${wv - 12 - hash(i * 9) * 14},${wv - 22 - hash(i * 11) * 16},0.95)`; g.beginPath();
      for (let k = 0; k < 6; k++) { const a = k / 6 * Math.PI * 2 + hash(i + k); g.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r * 0.45); } g.closePath(); g.fill();
      g.strokeStyle = 'rgba(90,60,50,0.45)'; g.lineWidth = 3; g.stroke(); }
    for (let i = 0; i < 4000; i++) { g.fillStyle = `rgba(80,60,50,${0.08 * hash(i * 3)})`; g.fillRect(hash(i) * W, H * 0.5 + hash(i * 7) * H * 0.5, 2, 2); }
    const vg = g.createRadialGradient(W / 2, H * 0.55, H * 0.2, W / 2, H * 0.55, H * 0.7); vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(20,8,6,0.65)'); g.fillStyle = vg; g.fillRect(0, 0, W, H);
    CAL.crust = c;
  }
  // slow push-in toward the head in the last third
  const z = 1 + 0.9 * E.inOutCubic(prog(p, 0.6, 1));
  ctx.save(); ctx.translate(W / 2, H / 2); ctx.scale(z, z); ctx.translate(-W / 2 - (630 - W / 2) * (z - 1) / 0.9 * 0.9, -H / 2 - (760 - H / 2) * (z - 1) / 0.9 * 0.9);
  ctx.drawImage(CAL.crust, 0, 0);
  // legs
  const legCol = `rgb(${lerp(232, 205, p)},${lerp(110, 198, p)},${lerp(140, 190, p)})`;
  ctx.strokeStyle = legCol; ctx.lineWidth = 12; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(560, 1120); ctx.lineTo(575, 1300); ctx.lineTo(560, 1480); ctx.moveTo(520, 1115); ctx.lineTo(500, 1290); ctx.lineTo(530, 1470); ctx.stroke();
  // body: pink -> stone
  const calc = E.inOutSine(prog(p, 0.12, 0.7));
  flamingoPath(ctx);
  const body = ctx.createLinearGradient(380, 650, 740, 1150);
  body.addColorStop(0, `rgb(${lerp(250, 222, calc)},${lerp(150, 214, calc)},${lerp(170, 204, calc)})`); body.addColorStop(1, `rgb(${lerp(226, 176, calc)},${lerp(92, 168, calc)},${lerp(122, 160, calc)})`);
  ctx.fillStyle = body; ctx.fill();
  // wing
  ctx.beginPath(); ctx.moveTo(450, 1010); ctx.bezierCurveTo(540, 960, 650, 970, 690, 1020); ctx.bezierCurveTo(600, 1060, 520, 1070, 450, 1010);
  ctx.fillStyle = `rgba(${lerp(200, 150, calc)},${lerp(60, 140, calc)},${lerp(90, 132, calc)},0.55)`; ctx.fill();
  // beak
  ctx.beginPath(); ctx.moveTo(686, 660); ctx.quadraticCurveTo(735, 670, 720, 735); ctx.quadraticCurveTo(705, 700, 672, 690); ctx.closePath();
  ctx.fillStyle = calc > 0.6 ? '#9C928A' : '#1A1012'; ctx.fill();
  ctx.fillStyle = '#111'; ctx.beginPath(); ctx.arc(652, 676, 5, 0, Math.PI * 2); ctx.fill();
  // crystals grow over the body (clipped to the silhouette)
  ctx.save(); flamingoPath(ctx); ctx.clip();
  const n = Math.floor(900 * prog(p, 0.08, 0.75));
  for (let i = 0; i < n; i++) {
    const x = 370 + hash(i * 1.3) * 400, y = 640 + hash(i * 2.7) * 520, r = 3 + hash(i * 4.1) * 12;
    const sv = hash(i * 9) > 0.55 ? 205 + hash(i) * 40 : 120 + hash(i) * 50; ctx.fillStyle = `rgba(${sv},${sv - 6},${sv - 12},${0.45 + 0.45 * hash(i * 7)})`;
    ctx.beginPath(); for (let k = 0; k < 5; k++) { const a = k / 5 * Math.PI * 2 + hash(i + k); ctx.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r); } ctx.closePath(); ctx.fill();
  }
  ctx.restore();
  // crust creeping up the legs
  ctx.strokeStyle = `rgba(236,230,222,${calc})`; ctx.lineWidth = 16; ctx.beginPath(); ctx.moveTo(560, 1480); ctx.lineTo(575, 1480 - 360 * calc); ctx.moveTo(530, 1470); ctx.lineTo(505, 1470 - 350 * calc); ctx.stroke();
  ctx.restore();
  // honesty label
  ctx.save(); ctx.font = font(30, 800); ctx.letterSpacing = '4px'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  const lw = ctx.measureText('ILUSTRAÇÃO').width + 48; ctx.fillStyle = 'rgba(0,0,0,0.55)'; roundRect(ctx, W / 2 - lw / 2, H * 0.085 - 26, lw, 52, 26); ctx.fill();
  ctx.fillStyle = '#F5DC9A'; ctx.fillText('ILUSTRAÇÃO', W / 2, H * 0.085 + 2); ctx.restore();
}
async function drawCompare(ctx, shot, t) {
  const s = shot.src, lt = t - shot.t0;
  const half = async (path, y0, label, k) => {
    const img = await loadImg(path); const vh = H / 2, vw = W;
    const z = 1 + 0.06 * lt; const ih = img.height, iw = ih * (vw / vh); const sw = Math.min(img.width, iw) / z, sh = sw * vh / vw;
    ctx.save(); ctx.beginPath(); ctx.rect(0, y0, W, vh); ctx.clip();
    ctx.filter = 'saturate(1.14) contrast(1.06)'; ctx.drawImage(img, (img.width - sw) / 2, (ih - sh) / 2, sw, sh, 0, y0, vw, vh); ctx.filter = 'none';
    const a = E.outCubic(prog(lt, 0.15 + k * 0.25, 0.4 + k * 0.25));
    ctx.font = font(64); const lw = Math.max(300, ctx.measureText(label).width + 70);
    ctx.translate(lerp(-lw - 60, 0, a), 0); ctx.fillStyle = k ? C.cyan : C.pink; roundRect(ctx, 50, y0 + 44, lw, 96, 18); ctx.fill();
    ctx.fillStyle = C.ink; ctx.textBaseline = 'middle'; ctx.textAlign = 'center'; ctx.fillText(label, 50 + lw / 2, y0 + 94);
    ctx.restore();
  };
  await half(s.a, 0, s.la, 0); await half(s.b, H / 2, s.lb, 1);
  ctx.fillStyle = '#000'; ctx.fillRect(0, H / 2 - 5, W, 10);
}

// ---------------- end card ----------------
let MARK = null, COVER = null, ROOTBG = null;
const GOLD = { hi: '#FFF1B8', mid: '#FFC21A', deep: '#C77700', glow: 'rgba(255,190,40,' };
function eclipse(ctx, cx, cy, r, on, t) {
  // dark planet with a lit golden rim and a flare breaking over the top
  ctx.save();
  const halo = ctx.createRadialGradient(cx, cy, r * 0.9, cx, cy, r * 1.9);
  halo.addColorStop(0, GOLD.glow + (0.55 * on) + ')'); halo.addColorStop(0.35, GOLD.glow + (0.18 * on) + ')'); halo.addColorStop(1, 'rgba(255,190,40,0)');
  ctx.fillStyle = halo; ctx.fillRect(cx - r * 2, cy - r * 2, r * 4, r * 4);
  ctx.fillStyle = '#000'; ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill();
  // light leaking inward from the rim, strongest at the top (like the channel avatar)
  ctx.save(); ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.clip();
  const inner = ctx.createRadialGradient(cx, cy, r * 0.72, cx, cy, r);
  inner.addColorStop(0, 'rgba(255,190,40,0)'); inner.addColorStop(1, GOLD.glow + (0.55 * on) + ')');
  ctx.fillStyle = inner; ctx.fillRect(cx - r, cy - r, 2 * r, 2 * r);
  const top = ctx.createLinearGradient(0, cy - r, 0, cy - r * 0.25);
  top.addColorStop(0, GOLD.glow + (0.45 * on) + ')'); top.addColorStop(1, 'rgba(255,190,40,0)');
  ctx.fillStyle = top; ctx.fillRect(cx - r, cy - r, 2 * r, r);
  // faint surface texture
  for (let i = 0; i < 40; i++) { ctx.fillStyle = `rgba(255,200,80,${0.05 * on * hash(i * 3)})`; ctx.beginPath(); ctx.arc(cx + (hash(i) - 0.5) * 1.8 * r, cy + (hash(i * 7) - 0.8) * r, 10 + hash(i * 5) * 40, 0, Math.PI * 2); ctx.fill(); }
  ctx.restore();
  // rim lights up sweeping from the top both ways
  const sweep = Math.PI * E.outCubic(clamp(on * 1.15));
  ctx.lineCap = 'round';
  for (const [w, a, blur] of [[26, 0.35, 40], [12, 0.8, 18], [5, 1, 0]]) {
    ctx.shadowColor = GOLD.mid; ctx.shadowBlur = blur; ctx.strokeStyle = `rgba(255,${200 + (w < 8 ? 40 : 0)},${w < 8 ? 150 : 40},${a})`; ctx.lineWidth = w;
    ctx.beginPath(); ctx.arc(cx, cy, r, -Math.PI / 2 - sweep, -Math.PI / 2 + sweep); ctx.stroke();
  }
  ctx.shadowBlur = 0;
  // flare at the top
  const fl = on * (0.88 + 0.12 * Math.sin(t * 5));
  ctx.globalCompositeOperation = 'lighter';
  for (const [rad, a] of [[r * 0.9, 0.35], [r * 0.45, 0.7], [r * 0.18, 1]]) {
    const fg = ctx.createRadialGradient(cx, cy - r + 6, 0, cx, cy - r + 6, rad);
    fg.addColorStop(0, `rgba(255,248,220,${a * fl})`); fg.addColorStop(0.4, `rgba(255,200,60,${a * 0.6 * fl})`); fg.addColorStop(1, 'rgba(255,180,30,0)');
    ctx.fillStyle = fg; ctx.fillRect(cx - rad, cy - r + 6 - rad, rad * 2, rad * 2);
  }
  ctx.restore();
}
function drawEnd(ctx, t) {
  const lt = t - TL.end.t0;
  ctx.fillStyle = '#030201'; ctx.fillRect(0, 0, W, H);
  // golden star dust drifting
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 220; i++) {
    const x = (hash(i) * W + lt * (6 + hash(i * 3) * 14)) % W, y = hash(i * 7) * H;
    ctx.globalAlpha = (0.15 + 0.6 * hash(i * 5)) * (0.7 + 0.3 * Math.sin(t * 3 + i));
    ctx.fillStyle = i % 4 ? '#FFC94A' : '#FFF2C8'; ctx.beginPath(); ctx.arc(x, y, 0.8 + hash(i * 11) * 2.4, 0, Math.PI * 2); ctx.fill();
  }
  for (let k = 0; k < 5; k++) { const nx = W * (0.15 + 0.7 * hash(k * 13)), ny = H * (0.12 + 0.75 * hash(k * 17)); const ng = ctx.createRadialGradient(nx, ny, 0, nx, ny, 320);
    ng.addColorStop(0, 'rgba(200,140,20,0.10)'); ng.addColorStop(1, 'rgba(200,140,20,0)'); ctx.globalAlpha = 1; ctx.fillStyle = ng; ctx.fillRect(nx - 320, ny - 320, 640, 640); }
  ctx.restore();
  const on = prog(lt, 0.05, 1.0);
  const r = (LAND ? 190 : 250) * (1 + 0.03 * Math.sin(lt * 1.2));
  eclipse(ctx, W / 2, H * (LAND ? 0.34 : 0.4), r, on, t);
  // wordmark in gold
  const word = 'EXTRAMUNDO'; const size = 112; ctx.font = font(size);
  const ws = [...word].map((c) => ctx.measureText(c).width); const tr = 4; const tot = ws.reduce((a, b) => a + b, 0) + tr * (ws.length - 1);
  let x = W / 2 - tot / 2; const y = H * (LAND ? 0.66 : 0.66);
  const grad = ctx.createLinearGradient(0, y - size * 0.5, 0, y + size * 0.45); grad.addColorStop(0, GOLD.hi); grad.addColorStop(0.5, GOLD.mid); grad.addColorStop(1, GOLD.deep);
  [...word].forEach((c, i) => {
    const p = spring(lt - 0.6 - i * 0.04, 2.2, 6);
    if (p > 0) { ctx.save(); ctx.translate(x + ws[i] / 2, y + 80 * (1 - p)); ctx.globalAlpha = clamp(p * 2);
      ctx.font = font(size); ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
      ctx.shadowColor = 'rgba(255,190,40,0.55)'; ctx.shadowBlur = 30; ctx.fillStyle = grad; ctx.fillText(c, 0, 0); ctx.restore(); }
    x += ws[i] + tr;
  });
  const tg = prog(lt, 1.2, 1.7);
  ctx.save(); ctx.globalAlpha = tg; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = '#F5DC9A'; ctx.font = font(38, 800); ctx.letterSpacing = '6px';
  const tag = TL.end.tagline || ['O EXTRAORDINÁRIO ESTÁ MAIS PERTO', 'DO QUE VOCÊ IMAGINA'];
  tag.forEach((l, i) => ctx.fillText(l, W / 2, y + (LAND ? 115 : 130) + i * 54));
  ctx.restore();
}

// ---------------- frame ----------------
const shotAt = (t) => { let k = TL.shots.findIndex((s) => t >= s.t0 && t < s.t1); return k < 0 ? TL.shots.length - 1 : k; };
async function renderFrame(f) {
  const t = f / FPS;
  const b = buf.getContext('2d');
  b.setTransform(1, 0, 0, 1, 0, 0); b.globalAlpha = 1; b.filter = 'none'; b.globalCompositeOperation = 'source-over';
  let shakeAmt = 0;
  if (f === 0 && COVER && !TL.clean) { b.drawImage(COVER, 0, 0, W, H); }   // first frame = thumbnail cover
  else if (t < TL.shots[0].t0) { b.fillStyle = '#000'; b.fillRect(0, 0, W, H); }
  else if (t >= TL.end.t0) {
    if (TL.end.trans === 'black') { b.fillStyle = '#000'; b.fillRect(0, 0, W, H); } else drawEnd(b, t);
    const fl = 1 - prog(t, TL.end.t0, TL.end.t0 + (TL.end.trans === 'flash' ? 6 / FPS : 1.0));
    if (fl > 0) { b.fillStyle = TL.end.trans === 'flash' ? `rgba(255,255,255,${fl})` : `rgba(0,0,0,${fl})`; b.fillRect(0, 0, W, H); }
  } else {
    const k = shotAt(t), shot = TL.shots[k], next = TL.shots[k + 1], prev = TL.shots[k - 1];
    const fIn = Math.round((t - shot.t0) * FPS), fOut = next ? Math.round((next.t0 - t) * FPS) : 99;
    let zoom = 1, blur = 0;
    // zoom-blur: last 3 frames out / first 4 frames in
    if (next && next.trans === 'zoomblur' && fOut <= 3) zoom = 1 + (4 - fOut) * 0.09;
    if (shot.trans === 'zoomblur' && fIn < 4) zoom = 1 + (4 - fIn) * 0.08;
    if (shot.trans === 'dip' && fIn < 8) blur = (8 - fIn) * 2.2;
    const r = await drawPlate(b, shot, t, { zoom, blur });
    if (shot.fx.includes('heat')) { prevBuf.getContext('2d').drawImage(buf, 0, 0); heatHaze(b, prevBuf, t, 5); }
    if (shot.fx.includes('embers')) embers(b, t, 1);
    if (shot.fx.includes('flicker')) { b.fillStyle = `rgba(255,120,30,${0.06 + 0.06 * Math.sin(t * 23) * Math.sin(t * 7.3)})`; b.globalCompositeOperation = 'overlay'; b.fillRect(0, 0, W, H); b.globalCompositeOperation = 'source-over'; }
    drawOverlays(b, shot, r, t);
    for (const o of shot.overlays) if (o.style === 'slam' && t >= o.t) shakeAmt += 34 * Math.exp(-(t - o.t) * 7);
    if (shot.fx.includes('shake')) shakeAmt += 6;
    if ((next && next.trans === 'zoomblur' && fOut <= 3) || (shot.trans === 'zoomblur' && fIn < 4)) {
      const amt = next && fOut <= 3 ? (4 - fOut) / 3 : (4 - fIn) / 4;
      prevBuf.getContext('2d').drawImage(buf, 0, 0); b.clearRect(0, 0, W, H); zoomStreak(b, prevBuf, amt * 1.6);
    }
    if ((next && next.trans === 'glitch' && fOut <= 2) || (shot.trans === 'glitch' && fIn < 3)) {
      prevBuf.getContext('2d').drawImage(buf, 0, 0); glitch(b, prevBuf, f, 1);
    }
    if (next && next.trans === 'dip' && fOut <= 4) { b.fillStyle = `rgba(0,0,0,${(5 - fOut) / 5})`; b.fillRect(0, 0, W, H); }
    if (shot.trans === 'dip' && fIn < 8) { b.fillStyle = `rgba(0,0,0,${1 - fIn / 8})`; b.fillRect(0, 0, W, H); }
    const XF = shot.trans === 'dissolve' ? 20 : 10;
    if ((shot.trans === 'xfade' || shot.trans === 'dissolve') && fIn < XF && prev) {
      const p = prevBuf.getContext('2d'); p.filter = 'none';
      const pr = await drawPlate(p, prev, t); drawOverlays(p, prev, pr, t);
      b.save(); b.globalAlpha = 1 - fIn / XF; b.drawImage(prevBuf, 0, 0); b.restore();
    }
    if (TL.end.trans === 'flash' && !next) { const fl = prog(t, TL.end.t0 - 4 / FPS, TL.end.t0); if (fl > 0) { b.fillStyle = `rgba(255,255,255,${fl})`; b.fillRect(0, 0, W, H); } }
    if ((TL.end.trans === 'fade' || TL.end.trans === 'black') && !next) { const fl = prog(t, TL.end.t0 - 0.8, TL.end.t0); if (fl > 0) { b.fillStyle = `rgba(0,0,0,${fl})`; b.fillRect(0, 0, W, H); } }
    // brand + hook + captions on top
    drawHeadline(b, t);
    drawStamp(b, t);
    const chOn = LAND && TL.shots.some((s) => s.overlays.some((o) => o.type === 'chapter' && t >= o.t - 0.1 && t < (o.t1 || s.t1)));
    if (!chOn) for (const c of TL.cards) drawCard(b, c, t);
  }
  if (TL.end.fade && t > TL.duration - TL.end.fade) { b.fillStyle = `rgba(0,0,0,${clamp((t - (TL.duration - TL.end.fade)) / TL.end.fade)})`; b.fillRect(0, 0, W, H); }
  // post: vignette + light grain
  octx.setTransform(1, 0, 0, 1, 0, 0);
  if (shakeAmt > 0.5) { const sx = shakeAmt * Math.sin(t * 91.7), sy = shakeAmt * Math.sin(t * 77.3 + 1); octx.fillStyle = '#000'; octx.fillRect(0, 0, W, H); octx.drawImage(buf, -20 + sx, -36 + sy, W + 40, H + 72); }
  else octx.drawImage(buf, 0, 0);
  const vg = octx.createRadialGradient(W / 2, H / 2, H * 0.32, W / 2, H / 2, H * 0.72);
  vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,0.32)');
  octx.fillStyle = vg; octx.fillRect(0, 0, W, H);
}

window.__ready = (async () => {
  await Promise.all([document.fonts.load('900 100px "Montserrat"'), document.fonts.load('italic 900 100px "Montserrat"'), document.fonts.load('800 100px "Montserrat"')]);
  TL = await (await fetch('build/timeline.json')).json(); FPS = TL.fps;
  if (TL.width) { W = TL.width; H = TL.height; LAND = W > H; for (const c of [out, buf, prevBuf, tmp]) { c.width = W; c.height = H; } }
  try { ROOTBG = await loadImg('input/media/hd/rootbg.jpg'); } catch (err) { ROOTBG = null; }
  try { COVER = await loadImg(LAND ? 'output/capa-1280x720.jpg' : 'output/capa-shorts-1080x1920.jpg'); } catch (err) { COVER = null; }
  window.FRAMES = Math.round(TL.duration * FPS);
  window.renderFrame = async (f, q = 0.93) => { await renderFrame(f); return out.toDataURL('image/jpeg', q); };
  return true;
})();
