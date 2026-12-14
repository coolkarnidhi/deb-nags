// Materials and finishes for the renovation viewer.
// A material is one surface (a wall tile, a floor). A finish is a named set of
// materials for the three slots: walls, main floor and shower floor.
// Uploaded materials (materials/materials.json) are added to the same list at start-up.
(function () {
  const RENO = (window.RENO = window.RENO || {});
  const rnd = (a, b) => a + Math.random() * (b - a);

  // ---------- procedural textures, drawn from the shop samples ----------
  function tileCanvas({ n, palette, grout, gw, gloss }) {          // one canvas = 2 ft x 2 ft of wall
    const S = 1024, c = document.createElement("canvas"); c.width = c.height = S; const g = c.getContext("2d");
    g.fillStyle = grout; g.fillRect(0, 0, S, S); const t = S / n;
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
      const x = i * t + gw / 2, y = j * t + gw / 2, w = t - gw;
      g.fillStyle = palette[Math.floor(Math.random() * palette.length)]; g.fillRect(x, y, w, w);
      for (let k = 0; k < 7; k++) {                                   // handmade mottling
        const cx = x + rnd(0, w), cy = y + rnd(0, w), r = rnd(w * 0.2, w * 0.7);
        const gr = g.createRadialGradient(cx, cy, 0, cx, cy, r); const light = Math.random() < 0.5;
        gr.addColorStop(0, light ? "rgba(255,255,255,0.10)" : "rgba(60,30,30,0.05)"); gr.addColorStop(1, "rgba(0,0,0,0)");
        g.save(); g.beginPath(); g.rect(x, y, w, w); g.clip(); g.fillStyle = gr; g.fillRect(x, y, w, w); g.restore();
      }
      const eg = g.createLinearGradient(x, y, x + w, y + w); eg.addColorStop(0, "rgba(255,255,255,0.06)"); eg.addColorStop(1, "rgba(0,0,0,0.07)");
      g.fillStyle = eg; g.fillRect(x, y, w, w);
      if (gloss) { g.strokeStyle = "rgba(0,0,0,0.10)"; g.lineWidth = 3; g.strokeRect(x + 2, y + 2, w - 4, w - 4); }
    }
    return c;
  }
  function bumpCanvas(n, gw) {                                       // wavy glaze + recessed grout
    const S = 512, c = document.createElement("canvas"); c.width = c.height = S; const g = c.getContext("2d");
    g.fillStyle = "#808080"; g.fillRect(0, 0, S, S); const t = S / n;
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
      const x = i * t, y = j * t;
      for (let k = 0; k < 10; k++) { const cx = x + rnd(0, t), cy = y + rnd(0, t), r = rnd(t * 0.15, t * 0.5); const gr = g.createRadialGradient(cx, cy, 0, cx, cy, r); const v = Math.random() < 0.5 ? 255 : 0; gr.addColorStop(0, `rgba(${v},${v},${v},0.25)`); gr.addColorStop(1, "rgba(128,128,128,0)"); g.fillStyle = gr; g.fillRect(x, y, t, t); }
    }
    g.fillStyle = "#000"; for (let i = 0; i <= n; i++) { g.fillRect(i * t - gw / 2, 0, gw, S); g.fillRect(0, i * t - gw / 2, S, gw); }
    return c;
  }
  function terrazzoCanvas() {                                        // 2 ft x 2 ft slab
    const S = 1024, c = document.createElement("canvas"); c.width = c.height = S; const g = c.getContext("2d");
    g.fillStyle = "#ece6dc"; g.fillRect(0, 0, S, S);
    const cols = [["#a19b95", 5], ["#c6bdb1", 6], ["#8a8681", 2], ["#d6c8b8", 5], ["#c08f86", 1.3], ["#98ada3", 1.3], ["#f4f2ee", 3]];
    const tot = cols.reduce((a, b) => a + b[1], 0);
    for (let k = 0; k < 1500; k++) {
      let r = Math.random() * tot, col = cols[0][0]; for (const [cc, w] of cols) { if ((r -= w) < 0) { col = cc; break; } }
      const x = rnd(0, S), y = rnd(0, S), s = [3, 4, 5, 6, 8, 11][Math.floor(Math.random() * 6)];
      g.fillStyle = col; g.beginPath(); for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3 + rnd(0, 0.8), rr = s * rnd(0.6, 1.2); i ? g.lineTo(x + rr * Math.cos(a), y + rr * Math.sin(a)) : g.moveTo(x + rr * Math.cos(a), y + rr * Math.sin(a)); } g.fill();
    }
    g.strokeStyle = "rgba(150,140,130,0.5)"; g.lineWidth = 2; g.strokeRect(0, 0, S, S);
    return c;
  }
  function hexCanvas() {                                             // 1 ft x ~1 ft of 1" hex mosaic
    const R = 22, hw = Math.sqrt(3) * R, cols = 12, rows = 14;
    const c = document.createElement("canvas"); c.width = Math.round(hw * cols); c.height = Math.round(1.5 * R * rows); const g = c.getContext("2d");
    g.fillStyle = "#cfc9c0"; g.fillRect(0, 0, c.width, c.height);
    for (let row = -1; row <= rows; row++) for (let col = -1; col <= cols; col++) {
      const cx = col * hw + (row % 2 ? hw / 2 : 0), cy = row * 1.5 * R, v = Math.round(rnd(-7, 4));
      g.fillStyle = `rgb(${243 + v},${240 + v},${235 + v})`; g.beginPath();
      for (let i = 0; i < 6; i++) { const a = Math.PI / 6 + i * Math.PI / 3; const px = cx + (R - 2.5) * Math.cos(a), py = cy + (R - 2.5) * Math.sin(a); i ? g.lineTo(px, py) : g.moveTo(px, py); } g.fill();
    }
    return c;
  }

  // ---------- photo materials (uploads): repeat one tile photo at its real size ----------
  // m: { image (data URL or path), tileW, tileH (inches), grout (hex), groutMm, photo: "tile"|"patch", patchW, patchH (inches) }
  function photoCanvas(img, m) {
    if (m.photo === "patch") {                                       // photo already shows many tiles: use it as is
      const c = document.createElement("canvas"); c.width = img.naturalWidth; c.height = img.naturalHeight;
      c.getContext("2d").drawImage(img, 0, 0); return { canvas: c, sizeX: m.patchW / 12, sizeY: m.patchH / 12 };
    }
    const nx = Math.max(1, Math.round(24 / m.tileW)), ny = Math.max(1, Math.round(24 / m.tileH));   // about 2 ft of tiles
    const px = 1024 / (nx * m.tileW);                                  // pixels per inch
    const c = document.createElement("canvas"); c.width = Math.round(nx * m.tileW * px); c.height = Math.round(ny * m.tileH * px);
    const g = c.getContext("2d"); g.fillStyle = m.grout || "#e8e2da"; g.fillRect(0, 0, c.width, c.height);
    const gw = Math.max(1, ((m.groutMm ?? 2) / 25.4) * px);
    const tw = m.tileW * px, th = m.tileH * px;
    for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) {
      g.save(); g.translate(i * tw + gw / 2, j * th + gw / 2);
      const w = tw - gw, h = th - gw;
      if ((i + j) % 2 && m.vary !== false) { g.translate(w, 0); g.scale(-1, 1); }   // mirror every other tile so it looks less repeated
      g.drawImage(img, 0, 0, w, h); g.restore();
      g.fillStyle = `rgba(${Math.random() < 0.5 ? "255,255,255" : "0,0,0"},${rnd(0, 0.05)})`; g.fillRect(i * tw + gw / 2, j * th + gw / 2, tw - gw, th - gw);
    }
    return { canvas: c, sizeX: (nx * m.tileW) / 12, sizeY: (ny * m.tileH) / 12 };
  }

  // ---------- the material list ----------
  // size = feet covered by one texture repeat. kind = where it can go ("wall", "floor" or "any").
  const MATERIALS = {
    pink:     { name: "Dusty pink 4\" handmade", kind: "wall", size: 2, trim: "#b7837e",
                make: () => ({ map: tileCanvas({ n: 6, palette: ["#d2a9a5", "#caa09d", "#dcb6b0", "#c4958f", "#d7aeaa", "#c99a99", "#d9b0a7"], grout: "#d9cfc9", gw: 7 }), bump: bumpCanvas(6, 7) }),
                props: { bumpScale: 0.35, roughness: 0.55 } },
    blue:     { name: "Aqua 6\" glossy wavy", kind: "wall", size: 2, trim: "#86bcc6",
                make: () => ({ map: tileCanvas({ n: 4, palette: ["#bcdde2", "#b1d6dc", "#c6e3e6", "#a9d1d8", "#b7dadf", "#c0dfe2"], grout: "#f1ede6", gw: 8, gloss: true }), bump: bumpCanvas(4, 8) }),
                props: { bumpScale: 0.5, roughness: 0.18, clearcoat: 0.8, clearcoatRoughness: 0.15 } },
    terrazzo: { name: "Terrazzo", kind: "any", size: 2, trim: "#cfc6ba", make: () => ({ map: terrazzoCanvas() }), props: { roughness: 0.75 } },
    hex:      { name: "White 1\" hex mosaic", kind: "any", size: 1, trim: "#dcd6cd", make: () => ({ map: hexCanvas() }), props: { roughness: 0.8 } },
    plain:    { name: "Plain white (no finish)", kind: "any", color: "#f4f2ef", trim: "#e6e1da", props: { roughness: 0.85 } },
    plainfloor: { name: "Plain grey floor (no finish)", kind: "floor", color: "#e4e1dc", trim: "#d6d1ca", props: { roughness: 0.9 } },
  };

  const FINISHES = {
    pink:     { name: "Dusty pink + terrazzo", wall: "pink", floor: "terrazzo", shower: "terrazzo" },
    blue:     { name: "Aqua + terrazzo", wall: "blue", floor: "terrazzo", shower: "terrazzo" },
    bluehex:  { name: "Aqua + hex mosaic", wall: "blue", floor: "hex", shower: "hex" },
    bluemix:  { name: "Aqua + terrazzo, hex in shower", wall: "blue", floor: "terrazzo", shower: "hex" },
    white:    { name: "White model (no finish)", wall: "plain", floor: "plainfloor", shower: "plainfloor" },
  };

  // ---------- turning a material into a three.js material for one surface ----------
  const base = {};            // id -> { map, bump, sizeX, sizeY } (textures shared; each surface gets a clone)
  function loadImage(src) { return new Promise((ok, bad) => { const i = new Image(); i.onload = () => ok(i); i.onerror = bad; i.src = src; }); }
  async function prepare(id) {
    const m = MATERIALS[id]; if (!m || base[id]) return;
    const THREE = window.THREE;
    const tex = (c) => { const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };
    if (m.image) {
      const img = await loadImage(m.image); const p = photoCanvas(img, m);
      base[id] = { map: tex(p.canvas), sizeX: p.sizeX, sizeY: p.sizeY };
    } else if (m.make) {
      const c = m.make(); base[id] = { map: tex(c.map), sizeX: m.size, sizeY: m.size };
      if (c.bump) { base[id].bump = tex(c.bump); base[id].bump.colorSpace = THREE.NoColorSpace; }
    } else base[id] = {};
  }
  // w,h = size of the surface in feet; ox,oy = where it starts, so neighbouring surfaces line up
  function surface(id, w, h, ox = 0, oy = 0) {
    const THREE = window.THREE, m = MATERIALS[id] || MATERIALS.plain, b = base[id] || {};
    const params = { color: m.color || "#ffffff", roughness: 0.6, ...(m.props || {}) };
    if (m.gloss === "glossy") Object.assign(params, { roughness: 0.2, clearcoat: 0.7, clearcoatRoughness: 0.15 });
    if (m.gloss === "matte") params.roughness = 0.75;
    const fit = (t) => { const c = t.clone(); c.repeat.set(w / b.sizeX, h / b.sizeY); c.offset.set(ox / b.sizeX, oy / b.sizeY); return c; };
    if (b.map) params.map = fit(b.map);
    if (b.bump) params.bumpMap = fit(b.bump);
    return params.clearcoat ? new THREE.MeshPhysicalMaterial(params) : new THREE.MeshStandardMaterial(params);
  }

  RENO.MATERIALS = MATERIALS;
  RENO.FINISHES = FINISHES;
  RENO.prepareMaterial = prepare;
  RENO.surfaceMaterial = surface;
  RENO.photoCanvas = photoCanvas;
  RENO.loadImage = loadImage;
})();
