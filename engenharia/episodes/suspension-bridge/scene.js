// EPISODE — How does a suspension bridge hold itself up? (low-poly style, original cast)
// Units: 1 unit ≈ 2.5 m. Bridge axis = x, water surface y = 0, camera usually on +z.
// Main span 300 (towers at x = ±150), side spans to anchorages at x = ±240, deck at y = 16.
import { makeOcean, makeParticles, goldenHour, resetEnv, skyClouds } from '/engine/env.js';
export const style = 'lowpoly';

export async function build(ctx) {
  const { THREE, kit, lowpoly, scene, camera, cut } = ctx;
  const { brush, csg, Label, seg, smooth, easeOut, easeIn, lerp, clamp, path, applyPose, rand } = kit;
  const { lp, facet, makeCharacter, blinkAt, aimSun, tree } = lowpoly;
  const set = p => applyPose(camera, p);
  const P = (pos, look, fov = 40) => ({ pos, look, fov });
  const add = (m, parent = scene) => { m.castShadow = true; m.receiveShadow = true; parent.add(m); return m; };
  const capMat = c => new THREE.MeshStandardMaterial({ color: c, flatShading: true, roughness: 0.8, side: THREE.DoubleSide });
  const clipC = (c, o = {}) => lp.color(c, { clippingPlanes: cut.planes, ...o });
  cut.capSize = 120;

  const TX = 150, H = 56, SAG = 33, AX = 240, DY = 16, CZ = 6;
  const cableY = x => {
    const a = Math.abs(x);
    if (a <= TX) return H - SAG * (1 - (x / TX) ** 2);
    const s = clamp((a - TX) / (AX - TX));
    return lerp(H, 21, s) - 4 * Math.sin(Math.PI * s);
  };
  const ocean = makeOcean(ctx, { size: 3000, segs: 90 });
  const clouds = skyClouds(ctx, { n: 9, y: 150, spread: 1200, scale: 12 });

  // ------------------------------------------------------------------ ground: shores + seabed section
  const grass = 0x6cc04a, rockC = 0x8c8478;
  const shoreMat = clipC(grass), cliffMat = clipC(0xa58d6b);
  [-1, 1].forEach(s => {
    const sh = add(new THREE.Mesh(new THREE.BoxGeometry(1200, 70, 2600), cliffMat)); sh.position.set(s * (205 + 600), 8 - 35, 0);
    const top = add(new THREE.Mesh(new THREE.BoxGeometry(1200, 0.6, 2600), shoreMat)); top.position.set(s * (205 + 600), 8.3, 0);
    for (let i = 0; i < 9; i++) { const r = 40 + rand(i + 20) * 70; const h = add(new THREE.Mesh(facet(new THREE.IcosahedronGeometry(r, 1), r * 0.06, i + 3), lp.color([0x5fae45, 0x76c257, 0x4f9a3c][i % 3]))); h.scale.y = 0.45 + rand(i + 21) * 0.35; h.position.set(s * (330 + rand(i + 22) * 500), 8, -120 - rand(i + 23) * 700 + (i % 4 === 0 ? 520 : 0)); }
    for (let i = 0; i < 26; i++) { const t = tree(i + (s > 0 ? 40 : 0), 5 + rand(i) * 4); t.scale.setScalar(1.5); t.position.set(s * (275 + rand(i + 3) * 200), 8.6, -40 - rand(i + 9) * 250 + (i % 3 === 0 ? 300 : 0)); scene.add(t); }
  });
  const seabed = new THREE.Group(); scene.add(seabed);
  const sed = add(new THREE.Mesh(new THREE.BoxGeometry(420, 8, 400), lp.color(0x9a8660)), seabed); sed.position.set(0, -24, -188);
  const bed = add(new THREE.Mesh(new THREE.BoxGeometry(420, 34, 400), lp.color(0x6d6a66)), seabed); bed.position.set(0, -45, -188);

  // ------------------------------------------------------------------ bridge
  const bridge = new THREE.Group(); scene.add(bridge);
  const towerC = 0xd4553a, steelC = 0x8b949e, concreteC = 0xc9c3b8;
  const towerMat = clipC(towerC, { roughness: 0.6 });
  const towers = [-1, 1].map(s => {
    const g = new THREE.Group(); g.position.x = s * TX; bridge.add(g);
    [-1, 1].forEach(zs => {
      const leg = add(new THREE.Mesh(facet(new THREE.BoxGeometry(3.4, H + 2, 3.4), 0), towerMat), g); leg.position.set(0, (H + 2) / 2, zs * CZ);
      const sad = add(new THREE.Mesh(new THREE.BoxGeometry(4.6, 1.6, 2.6), towerMat), g); sad.position.set(0, H + 2.4, zs * CZ);
    });
    [30, 43, 55].forEach(y => { const st = add(new THREE.Mesh(new THREE.BoxGeometry(2.6, 2.6, 2 * CZ), towerMat), g); st.position.set(0, y, 0); });
    const pier = add(new THREE.Mesh(new THREE.BoxGeometry(14, 6, 2 * CZ + 10), clipC(concreteC)), g); pier.position.y = -1;
    const caisson = add(new THREE.Mesh(new THREE.BoxGeometry(18, 24, 2 * CZ + 14), clipC(0xb8b1a5)), g); caisson.position.y = -16;
    return g;
  });
  // main cables (final, r = 0.55) and spinning-stage cables (thin)
  const pts = []; for (let x = -AX; x <= AX; x += 4) pts.push(x);
  const cableMat = clipC(steelC, { metalness: 0.5, roughness: 0.4 });
  const cableGlow = new THREE.MeshBasicMaterial({ color: 0x37d2ff, transparent: true, opacity: 0, depthWrite: false, toneMapped: false });
  const cables = [-1, 1].map(zs => {
    const curve = new THREE.CatmullRomCurve3(pts.map(x => new THREE.Vector3(x, cableY(x), zs * CZ)));
    const mesh = add(new THREE.Mesh(new THREE.TubeGeometry(curve, 360, 0.55, 10, false), cableMat), bridge);
    cut.add(mesh, capMat(0xb5bcc4));
    const glow = new THREE.Mesh(new THREE.TubeGeometry(curve, 360, 0.75, 10, false), cableGlow); bridge.add(glow);
    return { curve, mesh, glow };
  });
  // suspenders
  const susp = [], suspMat = clipC(0x5b636d), suspGlowMat = new THREE.MeshBasicMaterial({ color: 0x52ff9a, toneMapped: false });
  for (let x = -AX + 8; x <= AX - 8; x += 8) {
    if (Math.abs(Math.abs(x) - TX) < 5) continue;
    const top = cableY(x), len = top - (DY + 0.6);
    if (len < 0.8) continue;
    [-1, 1].forEach(zs => {
      const m = add(new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, len, 5), suspMat), bridge);
      m.position.set(x, DY + 0.6 + len / 2, zs * CZ); m.userData = { x, zs }; susp.push(m);
    });
  }
  // deck + stiffening truss + railings
  const deckG = new THREE.Group(); bridge.add(deckG);
  const deck = add(new THREE.Mesh(new THREE.BoxGeometry(600, 0.8, 2 * CZ + 1.4), clipC(0x4a4f57)), deckG); deck.position.y = DY;
  [-1, 1].forEach(zs => { add(new THREE.Mesh(new THREE.BoxGeometry(600, 0.18, 0.4), clipC(0xf2f2f2)), deckG).position.set(0, DY + 0.45, zs * 3.2); });
  for (let x = -296; x < 300; x += 12) add(new THREE.Mesh(new THREE.BoxGeometry(5, 0.05, 0.25), lp.color(0xf2d16b)), deckG).position.set(x, DY + 0.42, 0);
  const trussMat = clipC(towerC, { roughness: 0.6, emissive: 0x000000 });
  [-1, 1].forEach(zs => {
    [DY - 0.3, DY - 3.4].forEach(y => add(new THREE.Mesh(new THREE.BoxGeometry(600, 0.45, 0.45), trussMat), deckG).position.set(0, y, zs * (CZ + 0.2)));
    add(new THREE.Mesh(new THREE.BoxGeometry(600, 0.6, 0.18), clipC(0xd9d9d9)), deckG).position.set(0, DY + 1.0, zs * (CZ + 0.6));
  });
  const diagGeo = new THREE.BoxGeometry(0.28, Math.hypot(3.1, 4), 0.28);
  const diag = new THREE.InstancedMesh(diagGeo, trussMat, 2 * 150); diag.castShadow = true; deckG.add(diag);
  { const M = new THREE.Matrix4(), Q = new THREE.Quaternion(); let k = 0;
    for (const zs of [-1, 1]) for (let i = 0; i < 150; i++) { const x = -298 + i * 4; Q.setFromEuler(new THREE.Euler(0, 0, (i % 2 ? 1 : -1) * Math.atan2(4, 3.1))); M.compose(new THREE.Vector3(x, DY - 1.85, zs * (CZ + 0.2)), Q, new THREE.Vector3(1, 1, 1)); diag.setMatrixAt(k++, M); } }
  // approach piers on land
  [-1, 1].forEach(s => { for (const x of [262, 285]) add(new THREE.Mesh(new THREE.BoxGeometry(3, 8, 2 * CZ), clipC(concreteC)), bridge).position.set(s * x, 12, 0); });

  // anchorages (concrete) with splayed strands inside
  const anch = [-1, 1].map(s => {
    const g = new THREE.Group(); g.position.x = s * 252; bridge.add(g);
    const block = add(new THREE.Mesh(facet(new THREE.BoxGeometry(32, 22, 2 * CZ + 16), 0), lp.color(concreteC, { transparent: true, opacity: 1 })), g); block.position.y = 13;
    const strands = [];
    for (let k = 0; k < 9; k++) {
      const fy = 6 + k * 1.5, ex = s * 12;
      const c = new THREE.CatmullRomCurve3([new THREE.Vector3(-s * 12, 21.3, CZ), new THREE.Vector3(-s * 6, lerp(19.5, fy + 3, 0.4), CZ), new THREE.Vector3(ex, fy, CZ)]);
      const m = new THREE.Mesh(new THREE.TubeGeometry(c, 20, 0.18, 6, false), lp.metal(0xc8cfd6)); g.add(m); strands.push(m);
      const bar = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.9, 2.2), lp.color(0x3b434c)); bar.position.set(ex + s * 0.6, fy, CZ); g.add(bar); strands.push(bar);
    }
    const plate = new THREE.Mesh(new THREE.BoxGeometry(1.2, 16, 4), lp.color(0x2f3640)); plate.position.set(s * 13.4, 12, CZ); g.add(plate); strands.push(plate);
    return { g, block, strands };
  });

  // cars
  const carCols = [0xe5483e, 0x3f6fd8, 0xf2b632, 0xffffff, 0x3fb36a, 0x7b46c9, 0x222a33];
  const cars = [];
  for (let i = 0; i < 34; i++) {
    const g = new THREE.Group(); scene.add(g);
    const col = carCols[i % carCols.length];
    add(new THREE.Mesh(facet(new THREE.BoxGeometry(2.2, 0.55, 0.95), 0), lp.color(col)), g).position.y = 0.45;
    add(new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.45, 0.85), lp.glass(0xbfe6ff, { opacity: 0.8 })), g).position.set(-0.1, 0.9, 0);
    [[-0.7, -0.45], [0.7, -0.45], [-0.7, 0.45], [0.7, 0.45]].forEach(([x, z]) => add(new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.14, 8).rotateX(Math.PI / 2), lp.color(0x1b1b1b)), g).position.set(x, 0.22, z));
    const lane = [-4.3, -1.6, 1.6, 4.3][i % 4];
    cars.push({ g, lane, dir: lane > 0 ? 1 : -1, x0: rand(i + 3) * 600, v: 16 + rand(i + 5) * 6 });
  }
  function placeCars(t, k = 1) {
    cars.forEach(c => {
      const x = ((c.x0 + c.dir * c.v * t) % 600 + 600) % 600 - 300;
      c.g.position.set(x, DY + 0.4, c.lane); c.g.rotation.y = c.dir > 0 ? 0 : Math.PI; c.g.visible = k > 0;
    });
  }

  const otto = makeCharacter('otto', { scale: 0.7 }); scene.add(otto);
  otto.traverse(o => { if (o.material) { o.material = o.material.clone(); o.material.clippingPlanes = cut.planes; } });

  // ------------------------------------------------------------------ forces
  const arrowsDown = [], arrowsUp = [], tens = [];
  const mkArrow = (c, r) => { const a = kit.parts.arrow(c, r); scene.add(a); a.setOpacity(0); return a; };
  for (let i = 0; i < 6; i++) arrowsDown.push(mkArrow(0xff4d4d, 0.35));
  for (let i = 0; i < 6; i++) arrowsUp.push(mkArrow(0x52ff9a, 0.25));
  for (let i = 0; i < 2; i++) tens.push(mkArrow(0x37d2ff, 0.5));
  const comp = []; for (let i = 0; i < 4; i++) comp.push(mkArrow(0xffc24a, 0.6));
  const anchArrows = [mkArrow(0x37d2ff, 0.5), mkArrow(0xff4d4d, 0.8)];
  const dirArrow = (a, from, dir, len, o) => { a.position.set(...from); a.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(...dir).normalize()); a.setLength(len); a.setOpacity(o); };

  // ------------------------------------------------------------------ S07: cable cross-section macro (far below the scene)
  const macro = new THREE.Group(); macro.position.set(0, -900, 0); scene.add(macro);
  const rs = 1.0, spacing = 2.02;
  const hexes = [];
  for (let q = -4; q <= 4; q++) for (let r = -4; r <= 4; r++) { const s = -q - r; if (Math.max(Math.abs(q), Math.abs(r), Math.abs(s)) <= 4) hexes.push([spacing * (q + r / 2), spacing * r * Math.sqrt(3) / 2]); }
  const strandMats = [];
  const strandGeo = new THREE.CylinderGeometry(rs * 1.12, rs * 1.12, 40, 6).rotateX(Math.PI / 2).rotateZ(Math.PI / 6); strandGeo.translate(0, 0, -20);
  const strandMeshes = hexes.map(([x, y], i) => { const m = new THREE.MeshStandardMaterial({ color: 0x9aa3ad, metalness: 0.6, roughness: 0.35, flatShading: true, emissive: 0x37d2ff, emissiveIntensity: 0 }); strandMats.push(m); const s = add(new THREE.Mesh(strandGeo, m), macro); s.position.set(x, y, 0); return s; });
  const wireGeo = new THREE.CylinderGeometry(0.12, 0.12, 0.6, 6).rotateX(Math.PI / 2);
  const wires = new THREE.InstancedMesh(wireGeo, new THREE.MeshStandardMaterial({ color: 0xdfe5ea, metalness: 0.7, roughness: 0.25 }), hexes.length * 37); macro.add(wires);
  { const M = new THREE.Matrix4(); let k = 0; const wsp = 0.27;
    hexes.forEach(([cx, cy]) => { for (let q = -3; q <= 3; q++) for (let r = -3; r <= 3; r++) { const s = -q - r; if (Math.max(Math.abs(q), Math.abs(r), Math.abs(s)) > 3) continue; M.makeTranslation(cx + wsp * (q + r / 2), cy + wsp * r * Math.sqrt(3) / 2, 0.1); wires.setMatrixAt(k++, M); } }); }
  const RW = 4 * spacing + rs * 1.3;
  const wrapGeo = csg(brush(new THREE.CylinderGeometry(RW + 0.5, RW + 0.5, 40, 48).rotateX(Math.PI / 2)), [['-', brush(new THREE.CylinderGeometry(RW, RW, 42, 48).rotateX(Math.PI / 2))]]);
  wrapGeo.translate(0, 0, -20);
  const wrap = add(new THREE.Mesh(wrapGeo, lp.color(0xbfc6cd, { side: THREE.DoubleSide })), macro);
  const counterCanvas = document.createElement('canvas'); counterCanvas.width = 1024; counterCanvas.height = 300;
  const counterTex = new THREE.CanvasTexture(counterCanvas); counterTex.colorSpace = THREE.SRGBColorSpace;
  const counter = new THREE.Mesh(new THREE.PlaneGeometry(16, 16 * 300 / 1024), new THREE.MeshBasicMaterial({ map: counterTex, transparent: true, toneMapped: false, depthTest: false }));
  counter.renderOrder = 900; macro.add(counter);
  let lastCount = -1;
  function drawCounter(n, o) {
    counter.material.opacity = o; counter.visible = o > 0.01;
    if (n === lastCount) return; lastCount = n;
    const g = counterCanvas.getContext('2d'); g.clearRect(0, 0, 1024, 300);
    g.fillStyle = 'rgba(8,12,18,0.82)'; g.beginPath(); g.roundRect(0, 0, 1024, 300, 40); g.fill();
    g.fillStyle = '#ffffff'; g.font = '800 170px Inter, sans-serif'; g.textAlign = 'center'; g.fillText(n.toLocaleString('en-US'), 512, 180);
    g.fillStyle = '#37d2ff'; g.font = '800 64px Inter, sans-serif'; g.fillText('STEEL WIRES', 512, 265);
    counterTex.needsUpdate = true;
  }

  // ------------------------------------------------------------------ S08: cable spinning (catwalk + wheel + new wire)
  const spinCurve = new THREE.CatmullRomCurve3(pts.map(x => new THREE.Vector3(x, cableY(x) + 0.2, CZ)));
  const thinCable = [-1, 1].map(zs => add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(x => new THREE.Vector3(x, cableY(x), zs * CZ))), 360, 0.28, 8, false), lp.metal(0xa9b3bd)), bridge));
  const catwalks = [-1, 1].map(zs => add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(x => new THREE.Vector3(x, cableY(x) - 1.3, zs * CZ))), 360, 0.5, 4, false), lp.color(0x6b5a45)), bridge));
  const newWireGeo = new THREE.TubeGeometry(spinCurve, 480, 0.12, 6, false);
  const newWire = new THREE.Mesh(newWireGeo, new THREE.MeshBasicMaterial({ color: 0xfff1a8, toneMapped: false })); bridge.add(newWire);
  const wheel = new THREE.Group(); bridge.add(wheel);
  add(new THREE.Mesh(new THREE.TorusGeometry(1.4, 0.18, 8, 24), lp.color(0xffc24a)), wheel);
  for (let i = 0; i < 4; i++) { const sp = add(new THREE.Mesh(new THREE.BoxGeometry(0.12, 2.8, 0.12), lp.color(0x6b7580)), wheel); sp.rotation.z = i * Math.PI / 4; }
  add(new THREE.Mesh(new THREE.BoxGeometry(0.4, 3, 0.4), lp.color(0x3b434c)), wheel).position.y = 1.6;

  // ------------------------------------------------------------------ S09: Tacoma Narrows (1940), stylized
  const tac = new THREE.Group(); scene.add(tac);
  const TT = 130, TH = 46, TSAG = 26, TDY = 14, TCZ = 3.6;
  const tY = x => Math.abs(x) <= TT ? TH - TSAG * (1 - (x / TT) ** 2) : lerp(TH, 18, clamp((Math.abs(x) - TT) / 70));
  const tacMat = lp.color(0x6f8c7c, { roughness: 0.7 });
  [-1, 1].forEach(s => {
    [-1, 1].forEach(zs => add(new THREE.Mesh(new THREE.BoxGeometry(2.4, TH + 2, 2.4), tacMat), tac).position.set(s * TT, (TH + 2) / 2, zs * TCZ));
    [26, 40].forEach(y => add(new THREE.Mesh(new THREE.BoxGeometry(1.8, 1.8, 2 * TCZ), tacMat), tac).position.set(s * TT, y, 0));
    add(new THREE.Mesh(new THREE.BoxGeometry(10, 4, 12), lp.color(concreteC)), tac).position.set(s * TT, -1, 0);
  });
  const tpts = []; for (let x = -200; x <= 200; x += 5) tpts.push(x);
  [-1, 1].forEach(zs => add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(tpts.map(x => new THREE.Vector3(x, tY(x), zs * TCZ))), 200, 0.35, 8, false), lp.metal(0x8b949e)), tac));
  const tseg = [], NS = 52, SEGL = 2 * TT / NS;
  for (let i = 0; i < NS; i++) {
    const x = -TT + SEGL * (i + 0.5);
    const g = new THREE.Group(); g.position.set(x, TDY, 0); tac.add(g);
    add(new THREE.Mesh(new THREE.BoxGeometry(SEGL + 0.05, 0.5, 2 * TCZ + 0.6), lp.color(0x56595e)), g);
    [-1, 1].forEach(zs => add(new THREE.Mesh(new THREE.BoxGeometry(SEGL + 0.05, 1.4, 0.25), tacMat), g).position.set(0, -0.6, zs * TCZ));
    const hs = [-1, 1].map(zs => { const m = add(new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 1, 4), lp.color(0x5b636d)), tac); return { m, zs }; });
    tseg.push({ g, x, hs });
  }
  [-1, 1].forEach(s => add(new THREE.Mesh(new THREE.BoxGeometry(70, 0.5, 2 * TCZ + 0.6), lp.color(0x56595e)), tac).position.set(s * (TT + 35), TDY, 0));
  const splash = makeParticles(ctx, { n: 500, color: 0xffffff, emissive: 0xcfefff, emissiveIntensity: 0.3 });
  const windP = makeParticles(ctx, { n: 260, color: 0xffffff, emissive: 0xffffff, emissiveIntensity: 0.5 });

  // ------------------------------------------------------------------ labels
  const L = {
    towers: new Label(ctx, 'TOWERS', { accent: '#ffc24a' }),
    cables: new Label(ctx, 'MAIN CABLES', { accent: '#37d2ff' }),
    anch: new Label(ctx, 'ANCHORAGE', { accent: '#e2ddd3' }),
    susp: new Label(ctx, 'SUSPENDERS', { accent: '#52ff9a' }),
    weight: new Label(ctx, 'WEIGHT', { accent: '#ff4d4d' }),
    tension: new Label(ctx, 'TENSION', { accent: '#37d2ff', size: 0.04 }),
    compression: new Label(ctx, 'COMPRESSION', { accent: '#ffc24a', size: 0.036 }),
    tons: new Label(ctx, '≈ 60,000 TONS PER TOWER', { accent: '#ffc24a', size: 0.028 }),
    bedrock: new Label(ctx, 'FOUNDATION', { accent: '#e2ddd3' }),
    strands: new Label(ctx, 'STRANDS FAN OUT', { accent: '#37d2ff' }),
    pull: new Label(ctx, 'CABLE PULL', { accent: '#37d2ff' }),
    mass: new Label(ctx, 'CONCRETE WEIGHT', { accent: '#ff4d4d' }),
    sixty: new Label(ctx, '61 STRANDS', { accent: '#37d2ff' }),
    gg: new Label(ctx, 'GOLDEN GATE MAIN CABLE', { accent: '#ffc24a', size: 0.026 }),
    spin: new Label(ctx, 'SPINNING WHEEL', { accent: '#ffc24a' }),
    tacoma: new Label(ctx, 'TACOMA NARROWS · 1940', { accent: '#ff4d4d', size: 0.032 }),
    truss: new Label(ctx, 'STIFFENING TRUSS', { accent: '#ffc24a' }),
  };

  // ------------------------------------------------------------------ state
  const allArrows = [...arrowsDown, ...arrowsUp, ...tens, ...comp, ...anchArrows];
  function reset() {
    cut.setPlane([0, 0, -1], 1e5);
    resetEnv(ctx); ocean.reset(); ocean.mesh.visible = true; ocean.under.visible = true;
    clouds.visible = true; bridge.visible = true; tac.visible = false; macro.visible = false; seabed.visible = false;
    deckG.visible = true; susp.forEach(m => { m.visible = true; m.material = suspMat; });
    cables.forEach(c => { c.mesh.visible = true; c.glow.visible = false; }); cableGlow.opacity = 0;
    thinCable.forEach(m => (m.visible = false)); catwalks.forEach(m => (m.visible = false)); newWire.visible = false; wheel.visible = false;
    anch.forEach(a => { a.strands.forEach(s => (s.visible = false)); a.block.material.opacity = 1; a.block.material.depthWrite = true; });
    trussMat.emissive.set(0x000000); trussMat.emissiveIntensity = 1; towerMat.emissive.set(0x000000);
    allArrows.forEach(a => a.setOpacity(0));
    Object.values(L).forEach(l => l.set(0));
    otto.visible = false; placeCars(0, 1);
    ctx.grade.uniforms.fade.value = 0;
    splash.begin(); windP.begin();
  }
  function finish(t) {
    otto.pose({ blink: blinkAt(t, 2), point: 1, head: [-0.4, 0, 0], mouth: 'smile' });
    splash.end(); windP.end();
  }

  // ------------------------------------------------------------------ scenes
  const scenes = {
    S01(t, d) {
      const u = t / d;
      ocean.waves(t, 0.5); placeCars(t);
      set(path([[0, P([-60, 3, 110], [-60, 10, -40], 50)], [0.45 * d, P([-60, 6, 8], [-60, 13, -60], 52)], [d, P([-150, 70, -190], [10, 24, 0], 42)]], t, x => smooth(clamp(x))));
      aimSun(ctx.studio, [0, 20, 0], 320);
      finish(t);
    },
    S02(t, d) {
      const u = t / d;
      ocean.waves(t, 0.5); placeCars(t);
      set(path([[0, P([320, 48, 64], [60, 30, 0], 52)], [d, P([300, 54, 90], [40, 28, 0], 52)]], t));
      const k1 = seg(u, 0.18, 0.3), k2 = seg(u, 0.42, 0.54), k3 = seg(u, 0.66, 0.78);
      towerMat.emissive.set(0x6a3a00).multiplyScalar(k1 * (1 - k2 * 0.5));
      cables.forEach(c => (c.glow.visible = k2 > 0)); cableGlow.opacity = 0.35 * k2 * (1 - k3 * 0.6);
      L.towers.set(k1, [TX, 45, CZ], [-0.85, 0.55]);
      L.cables.set(k2, [200, cableY(200), CZ], [-0.8, 0.25]);
      L.anch.set(k3, [252, 24, 14], [0.05, -0.3]);
      aimSun(ctx.studio, [80, 20, 0], 320);
      finish(t);
    },
    S03(t, d) {
      const u = t / d;
      ocean.waves(t, 0.5); placeCars(t);
      otto.visible = true; otto.position.set(-31, DY + 0.4, 5.3); otto.rotation.y = 0.6;
      set(path([[0, P([-46, DY + 2.5, 24], [-30, DY + 2, 4], 44)], [d, P([-45, DY + 3, 21], [-28, DY + 9, 4], 48)]], t));
      const k = seg(u, 0.35, 0.5);
      susp.forEach(m => { if (Math.abs(m.userData.x + 30) < 40) m.material = k > 0.5 ? suspGlowMat : suspMat; });
      L.susp.set(k, [-24, DY + 7, CZ], [0.12, 0.45]);
      aimSun(ctx.studio, [-30, 20, 0], 80);
      finish(t);
    },
    S04(t, d) {
      const u = t / d;
      ocean.waves(t, 0.5); placeCars(t);
      set(path([[0, P([4, 26, 112], [0, 26, 0], 44)], [d, P([-4, 25, 96], [0, 25, 0], 44)]], t));
      // weight arrows under six deck points
      const xs = [-36, -22, -8, 8, 22, 36];
      const kd = seg(u, 0.05, 0.2), ku = seg(u, 0.3, 0.45), kt = seg(u, 0.55, 0.7);
      xs.forEach((x, i) => {
        dirArrow(arrowsDown[i], [x, DY - 1, CZ + 1.5], [0, -1, 0], 6 + 0.6 * Math.sin(t * 5 + i), kd);
        const top = cableY(x);
        dirArrow(arrowsUp[i], [x, DY + 1.2, CZ + 1.5], [0, 1, 0], (top - DY - 2.5) * ku, ku);
      });
      [-1, 1].forEach((s, i) => { const x = s * 18, y = cableY(x), dy = 2 * SAG * x / TX ** 2; dirArrow(tens[i], [x, y + 1.5, CZ + 1.5], [s, s * dy, 0], 9 * kt, kt); });
      cables.forEach(c => (c.glow.visible = kt > 0)); cableGlow.opacity = 0.45 * kt * (0.75 + 0.25 * Math.sin(t * 6));
      L.weight.set(kd, [-30, DY - 6, CZ], [-0.8, -0.35]);
      L.susp.set(ku * (1 - kt), [10, DY + 5, CZ], [0.15, 0.1]);
      L.tension.set(kt, [0, cableY(0), CZ], [-0.4, 0.55]);
      aimSun(ctx.studio, [0, 25, 0], 120);
      finish(t);
    },
    S05(t, d) {
      const u = t / d;
      ocean.waves(t, 0.35); placeCars(t);
      seabed.visible = true;
      ocean.seeThrough(lerp(1, 0.22, seg(u, 0.35, 0.6)));
      set(path([[0, P([TX + 30, H + 10, 46], [TX, H, CZ], 40)], [0.4 * d, P([TX + 34, 40, 62], [TX, 30, 0], 42)], [d, P([TX + 44, 10, 92], [TX, -12, 0], 46)]], t));
      const kc = seg(u, 0.08, 0.22);
      [-1, 1].forEach((zs, i) => {
        const run = (t * 0.9 + i * 0.3) % 1;
        dirArrow(comp[i], [TX + 2.6, H + 4 - run * 8, zs * CZ], [0, -1, 0], 10, kc);
        dirArrow(comp[i + 2], [TX + 2.6, 24 - run * 8, zs * CZ], [0, -1, 0], 14, seg(u, 0.4, 0.55));
      });
      cables.forEach(c => (c.glow.visible = true)); cableGlow.opacity = 0.3 * kc * (1 - seg(u, 0.4, 0.5));
      L.compression.set(seg(u, 0.15, 0.25), [TX, H - 6, CZ], [-0.85, 0.5]);
      L.tons.set(seg(u, 0.5, 0.6), [TX, 20, CZ], [-0.85, 0.25]);
      L.bedrock.set(seg(u, 0.72, 0.82), [TX, -24, 10], [-0.8, -0.3]);
      aimSun(ctx.studio, [TX, 10, 0], 120);
      finish(t);
    },
    S06(t, d) {
      const u = t / d;
      ocean.waves(t, 0.5); placeCars(t);
      const ax = 252;
      const kg = seg(u, 0.1, 0.32);
      anch.forEach(a => { a.block.material.opacity = lerp(1, 0.28, kg); a.block.material.depthWrite = kg < 0.5; a.strands.forEach(s => (s.visible = kg > 0.3)); });
      set(path([[0, P([ax - 70, 50, 95], [ax - 4, 16, 0], 42)], [0.45 * d, P([ax - 40, 34, 80], [ax, 15, CZ], 42)], [d, P([ax - 30, 30, 72], [ax + 1, 14, CZ], 42)]], t));
      const kp = seg(u, 0.45, 0.58), km = seg(u, 0.62, 0.74);
      dirArrow(anchArrows[0], [ax - 14, 22.5, CZ + 1], [-1, 0.33, 0], 12 * kp, kp);
      dirArrow(anchArrows[1], [ax + 4, 30, CZ + 1], [0, -1, 0], 12 * km, km);
      L.strands.set(seg(u, 0.32, 0.42), [ax + 6, 12, CZ], [0.15, -0.38]);
      L.pull.set(kp, [ax - 22, 25, CZ], [-0.85, 0.42]);
      L.mass.set(km, [ax + 4, 26, CZ], [0.12, 0.6]);
      aimSun(ctx.studio, [ax, 15, 0], 80);
      finish(t);
    },
    S07(t, d) {
      const u = t / d;
      bridge.visible = false; ocean.mesh.visible = false; ocean.under.visible = false; clouds.visible = false; cars.forEach(c => (c.g.visible = false));
      macro.visible = true;
      scene.background = new THREE.Color(0x0d1620); ctx.studio.sky.visible = false;
      ctx.studio.hemi.intensity = 0.9;
      wrap.position.z = -lerp(0, 34, seg(u, 0.05, 0.35));
      const kc = seg(u, 0.35, 0.8, x => clamp(x));
      strandMats.forEach((m, i) => { const on = clamp(kc * hexes.length - i); m.emissiveIntensity = 0.5 * on * (1 - seg(u, 0.85, 1)); });
      set(path([[0, P([30, 17, 46], [0, 2, -8], 40)], [d, P([20, 11, 34], [0, 2, -6], 40)]], t));
      camera.position.add(macro.position); camera.lookAt(new THREE.Vector3(0, 2, -7).add(macro.position));
      counter.position.set(5, RW + 4.5, 0); counter.quaternion.copy(camera.quaternion);
      drawCounter(Math.round(27572 * kc), seg(u, 0.3, 0.4));
      L.sixty.set(seg(u, 0.45, 0.55), new THREE.Vector3(spacing * 2, -spacing, 0).add(macro.position).toArray(), [0.2, -0.45]);
      L.gg.set(seg(u, 0.15, 0.25), null, [-0.85, -0.52]);
      aimSun(ctx.studio, macro.position.toArray(), 40);
      finish(t);
    },
    S08(t, d) {
      const u = t / d;
      ocean.waves(t, 0.5);
      deckG.visible = false; susp.forEach(m => (m.visible = false)); cars.forEach(c => (c.g.visible = false));
      cables.forEach(c => (c.mesh.visible = false)); thinCable.forEach(m => (m.visible = true)); catwalks.forEach(m => (m.visible = true));
      newWire.visible = true; wheel.visible = true;
      const k = lerp(0.08, 0.6, seg(u, 0, 1, x => clamp(x)));
      const total = newWireGeo.index.count, n = Math.floor(k * total / 36) * 36;
      newWireGeo.setDrawRange(0, n);
      const p = spinCurve.getPointAt(k), tg = spinCurve.getTangentAt(k);
      wheel.position.set(p.x, p.y + 1.0, p.z); wheel.rotation.set(0, 0, Math.atan2(tg.y, tg.x) - t * 6);
      wheel.children[wheel.children.length - 1].rotation.z = 0;
      set(P([p.x + 10, p.y + 4, p.z + 22], [p.x + 3, p.y + 0.5, p.z], 42));
      L.spin.set(seg(u, 0.15, 0.25), [p.x, p.y + 2.5, p.z], [0.15, 0.4]);
      aimSun(ctx.studio, [p.x, p.y, 0], 80);
      finish(t);
    },
    S09(t, d) {
      const u = t / d;
      bridge.visible = false; cars.forEach(c => (c.g.visible = false)); tac.visible = true;
      ocean.waves(t, 1.6);
      scene.background = new THREE.Color(0x8e979c); ctx.studio.sky.visible = false; clouds.visible = false;
      scene.fog = new THREE.Fog(0x8e979c, 150, 700);
      ctx.studio.sun.intensity = 1.2; ctx.studio.hemi.intensity = 1.0;
      const amp = 0.55 * seg(u, 0.05, 0.6) + 0.1;
      const fallT = u > 0.68 ? (u - 0.68) * d : -1;
      tseg.forEach((s, i) => {
        const xr = s.x / TT;
        let rot = amp * Math.sin(Math.PI * xr) * Math.sin(2 * Math.PI * t / 1.7);   // one-node torsion: halves twist opposite ways
        let y = TDY + 0.6 * amp * Math.cos(Math.PI * xr / 2) * Math.sin(2 * Math.PI * t / 2.3);
        const falls = Math.abs(s.x) < 80 && fallT > 0;
        const ft = falls ? Math.max(0, fallT - Math.abs(s.x) / 160) : 0;
        if (ft > 0) { y -= 9.8 * ft * ft * 1.2; rot += ft * 1.5 * (i % 2 ? 1 : -1); }
        s.g.position.y = y; s.g.rotation.x = rot; s.g.visible = y > -3;
        s.hs.forEach(({ m, zs }) => {
          const by = y + zs * TCZ * Math.sin(rot), bz = zs * TCZ * Math.cos(rot), ty = tY(s.x);
          const len = Math.max(0.1, ty - by);
          m.visible = ft === 0; m.position.set(s.x, (ty + by) / 2, (bz + zs * TCZ) / 2); m.scale.y = len; m.rotation.x = Math.atan2(zs * TCZ - bz, len) * 0;
        });
        if (ft > 0 && y < 2) splash.emit(t, 6, { origin: [s.x, 0.5, 0], vel: [0, 9, 0], spread: [SEGL, 0.3, 8], life: 1.0, size: 0.5, gravity: 14, seed: i * 7, minY: 0 });
      });
      for (let i = 0; i < 120; i++) { const x = ((rand(i) * 500 + t * 60) % 500) - 250, y = 4 + rand(i + 1) * 50, z = -40 + rand(i + 2) * 120; windP.put(new THREE.Vector3(x, y, z), 0.08, new THREE.Vector3(4, 0, 0)); }
      const sh = 0.25 * seg(u, 0.6, 0.75) * (1 - seg(u, 0.9, 1));
      set(path([[0, P([-10, 26, 62], [-55, 14, 0], 52)], [d, P([-2, 24, 58], [-40, 11, 0], 52)]], t));
      camera.position.x += sh * Math.sin(t * 40); camera.position.y += sh * Math.sin(t * 33);
      L.tacoma.set(seg(u, 0.05, 0.15), null, [-0.7, 0.66]);
      aimSun(ctx.studio, [0, 15, 0], 200);
      finish(t);
    },
    S10(t, d) {
      const u = t / d;
      ocean.waves(t, 0.5); placeCars(t);
      goldenHour(ctx, 1); ctx.studio.sun.intensity = 2.2;
      const kt = seg(u, 0.12, 0.25) * (1 - seg(u, 0.45, 0.6));
      trussMat.emissive.set(0x8a4a00); trussMat.emissiveIntensity = kt * (0.7 + 0.3 * Math.sin(t * 6));
      set(path([[0, P([-40, DY + 2, 40], [-20, DY - 1, 0], 44)], [0.35 * d, P([-90, 30, 110], [-10, 22, 0], 44)], [d, P([-230, 110, 270], [10, 28, 0], 42)]], t, x => smooth(clamp(x))));
      L.truss.set(kt, [-22, DY - 2, CZ], [-0.75, 0.3]);
      aimSun(ctx.studio, [0, 20, 0], 320);
      ctx.studio.sun.position.set(-150, 60, -200); ctx.studio.sun.target.position.set(0, 20, 0);
      finish(t);
    },
  };
  return { reset, scenes };
}
