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

  // Arabesque (lantern) mosaic: brick-bond grid whose horizontal grout lines are ogee curves.
  // One canvas = cols x rows tiles; w = tile pitch, h = row pitch, p = how far the pointed top rises.
  function lanternPaths(W, H, cols, rows) {
    const w = W / cols, h = H / rows, p = h * 0.7, out = [];
    // half edge from a low corner (xl, y) to a peak (xh, y - p), same curve wherever it is shared
    const half = (g, xl, y, xh, rev) => {
      const d = Math.sign(xh - xl), c1 = [xl + d * 0.02 * w, y - 0.62 * p], c2 = [xh - d * 0.06 * w, y - 0.52 * p];
      if (!rev) g.bezierCurveTo(c1[0], c1[1], c2[0], c2[1], xh, y - p); else g.bezierCurveTo(c2[0], c2[1], c1[0], c1[1], xl, y);
    };
    for (let r = -1; r <= rows + 1; r++) for (let c = -1; c <= cols; c++) {
      const x = c * w + (r % 2 ? w / 2 : 0), y = r * h, yb = y + h;
      const key = (((r % rows) + rows) % rows) * 97 + ((((c + (r < 0 || r >= rows ? 0 : 0)) % cols) + cols) % cols);
      out.push((g) => {
        g.beginPath(); g.moveTo(x, y);
        half(g, x, y, x + w / 2, false); half(g, x + w, y, x + w / 2, true);           // top: corner, peak, corner
        g.lineTo(x + w, yb - p);                                                         // right side
        // bottom: (x+w, yb-p) is a peak of the next line, (x+w/2, yb) its low point
        half(g, x + w / 2, yb, x + w, true); half(g, x + w / 2, yb, x, false);
        g.closePath();
      });
      out[out.length - 1].key = key;
    }
    return out;
  }
  function lanternCanvas(pal = ["#1f3557", "#23395c", "#1b2f4f", "#284066", "#203a5e", "#1d3253"], edge = "rgba(150,175,205,0.55)", grout = "#f2f3f4", gw = 7) {   // glazed lantern mosaic, 4 x 6 tiles
    const W = 1024, H = 1152, c = document.createElement("canvas"); c.width = W; c.height = H; const g = c.getContext("2d");
    g.fillStyle = grout; g.fillRect(0, 0, W, H);
    const tint = {};
    for (const path of lanternPaths(W, H, 4, 6)) {
      const k = path.key; if (!(k in tint)) tint[k] = pal[Math.floor(Math.random() * pal.length)];
      path(g); g.fillStyle = tint[k]; g.fill();
      g.save(); path(g); g.clip();
      for (let k = 0; k < 40; k++) { g.fillStyle = `rgba(${Math.random() < 0.5 ? "255,255,255,0.05" : "0,0,20,0.08"})`; g.beginPath(); g.arc(rnd(0, W), rnd(0, H), rnd(2, 9), 0, 7); g.fill(); }
      g.restore();
      path(g); g.lineWidth = 15; g.strokeStyle = edge; g.stroke();                       // pale glaze edge
      path(g); g.lineWidth = gw; g.strokeStyle = grout; g.stroke();                    // white grout
    }
    return c;
  }
  // Fluted "pill" tiles: tall matte tiles, each with a recessed capsule. One canvas = 8 x 3 tiles.
  const PILL = { cols: 8, rows: 3 };
  function pillShape(g, x, y, w, h) { const r = w / 2; g.beginPath(); g.moveTo(x, y + r); g.arc(x + r, y + r, r, Math.PI, 0); g.lineTo(x + w, y + h - r); g.arc(x + r, y + h - r, r, 0, Math.PI); g.closePath(); }
  function pillCanvas() {
    const W = 1024, H = 1280, c = document.createElement("canvas"); c.width = W; c.height = H; const g = c.getContext("2d");
    g.fillStyle = "#8a4a33"; g.fillRect(0, 0, W, H);
    const tw = W / PILL.cols, th = H / PILL.rows, gw = 4, pal = ["#c4704f", "#bf6b4b", "#c97653", "#ba6847", "#c27250"];
    for (let i = 0; i < PILL.cols; i++) for (let j = 0; j < PILL.rows; j++) {
      const x = i * tw + gw / 2, y = j * th + gw / 2, w = tw - gw, h = th - gw, col = pal[Math.floor(Math.random() * pal.length)];
      g.fillStyle = col; g.fillRect(x, y, w, h);
      const m = w * 0.13, px = x + m, py = y + m, pw = w - 2 * m, ph = h - 2 * m;
      pillShape(g, px, py, pw, ph);                                                       // recessed capsule: shadow top-left, light bottom-right
      const sh = g.createLinearGradient(px, py, px + pw, py + pw); sh.addColorStop(0, "rgba(60,20,10,0.35)"); sh.addColorStop(0.5, "rgba(0,0,0,0.05)"); sh.addColorStop(1, "rgba(255,200,170,0.25)");
      g.fillStyle = sh; g.fill();
      pillShape(g, px + 5, py + 5, pw - 10, ph - 10); g.fillStyle = col; g.fill();
      pillShape(g, px + 5, py + 5, pw - 10, ph - 10); g.fillStyle = "rgba(255,220,200,0.06)"; g.fill();
      g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip();
      for (let k = 0; k < 400; k++) { g.fillStyle = Math.random() < 0.5 ? "rgba(255,210,180,0.08)" : "rgba(70,30,15,0.08)"; g.fillRect(x + rnd(0, w), y + rnd(0, h), 2, 2); }
      g.restore();
    }
    return c;
  }
  function pillBump() {
    const W = 512, H = 640, c = document.createElement("canvas"); c.width = W; c.height = H; const g = c.getContext("2d");
    g.fillStyle = "#000"; g.fillRect(0, 0, W, H);
    const tw = W / PILL.cols, th = H / PILL.rows;
    for (let i = 0; i < PILL.cols; i++) for (let j = 0; j < PILL.rows; j++) {
      const x = i * tw + 2, y = j * th + 2, w = tw - 4, h = th - 4, m = w * 0.13;
      g.fillStyle = "#b0b0b0"; g.fillRect(x, y, w, h);
      pillShape(g, x + m, y + m, w - 2 * m, h - 2 * m); g.fillStyle = "#606060"; g.fill();
      pillShape(g, x + m + 3, y + m + 3, w - 2 * m - 6, h - 2 * m - 6); g.fillStyle = "#4a4a4a"; g.fill();
    }
    return c;
  }
  function lanternBump() {
    const W = 512, H = 576, c = document.createElement("canvas"); c.width = W; c.height = H; const g = c.getContext("2d");
    g.fillStyle = "#909090"; g.fillRect(0, 0, W, H);
    for (const path of lanternPaths(W, H, 4, 6)) { path(g); g.lineWidth = 10; g.strokeStyle = "#5a5a5a"; g.stroke(); path(g); g.lineWidth = 5; g.strokeStyle = "#000"; g.stroke(); }
    return c;
  }
  function terracottaCanvas() {                                      // 2 x 2 matte terracotta tiles
    const S = 1024, c = document.createElement("canvas"); c.width = c.height = S; const g = c.getContext("2d");
    g.fillStyle = "#8d5e48"; g.fillRect(0, 0, S, S); const t = S / 2, gw = 5;
    const pal = ["#b9714f", "#b46c4b", "#bf7856", "#ae6847"];
    for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) {
      const x = i * t + gw / 2, y = j * t + gw / 2, w = t - gw;
      g.fillStyle = pal[Math.floor(Math.random() * pal.length)]; g.fillRect(x, y, w, w);
      g.save(); g.beginPath(); g.rect(x, y, w, w); g.clip();
      for (let k = 0; k < 60; k++) {
        const cx = x + rnd(0, w), cy = y + rnd(0, w), r = rnd(w * 0.05, w * 0.35), gr = g.createRadialGradient(cx, cy, 0, cx, cy, r), light = Math.random() < 0.5;
        gr.addColorStop(0, light ? "rgba(225,160,120,0.12)" : "rgba(90,40,20,0.045)"); gr.addColorStop(1, "rgba(0,0,0,0)"); g.fillStyle = gr; g.fillRect(x, y, w, w);
      }
      for (let k = 0; k < 2500; k++) { g.fillStyle = Math.random() < 0.5 ? "rgba(255,210,180,0.10)" : "rgba(70,30,15,0.10)"; g.fillRect(x + rnd(0, w), y + rnd(0, w), 2, 2); }
      g.restore();
    }
    return c;
  }

  // Large 600 x 1200 mm beige speckled tile with a grid of mottled blue rectangles. One canvas = 600 x 600 mm.
  function blockCanvas() {
    const S = 1024, c = document.createElement("canvas"); c.width = c.height = S; const g = c.getContext("2d");
    g.fillStyle = "#e3ddd2"; g.fillRect(0, 0, S, S);
    for (let k = 0; k < 9000; k++) { const v = Math.random(); g.fillStyle = v < 0.5 ? "rgba(150,140,125,0.18)" : v < 0.85 ? "rgba(255,255,250,0.25)" : "rgba(110,100,90,0.25)"; g.fillRect(rnd(0, S), rnd(0, S), rnd(1, 3), rnd(1, 3)); }
    const cols = 8, rows = 5, pw = S / cols, ph = S / rows, bw = pw * 0.68, bh = ph * 0.7;
    const pal = ["#3d6f9f", "#386a99", "#4476a6", "#356592", "#4a7cab", "#3b6c9c"];
    for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) {
      const x = i * pw + (pw - bw) / 2 + rnd(-3, 3), y = j * ph + (ph - bh) / 2 + rnd(-3, 3);
      g.fillStyle = pal[Math.floor(Math.random() * pal.length)]; g.fillRect(x, y, bw, bh);
      g.save(); g.beginPath(); g.rect(x, y, bw, bh); g.clip();
      for (let k = 0; k < 14; k++) {                                   // marbled, stone-like mottling
        const cx = x + rnd(0, bw), cy = y + rnd(0, bh), r = rnd(bw * 0.1, bw * 0.6), gr = g.createRadialGradient(cx, cy, 0, cx, cy, r), light = Math.random() < 0.5;
        gr.addColorStop(0, light ? "rgba(140,180,215,0.22)" : "rgba(15,40,75,0.22)"); gr.addColorStop(1, "rgba(0,0,0,0)"); g.fillStyle = gr; g.fillRect(x, y, bw, bh);
      }
      for (let k = 0; k < 6; k++) { g.strokeStyle = "rgba(160,195,225,0.25)"; g.lineWidth = rnd(1, 2.5); g.beginPath(); let px = x + rnd(0, bw), py = y + rnd(0, bh); g.moveTo(px, py); for (let s = 0; s < 5; s++) { px += rnd(-18, 18); py += rnd(-18, 18); g.lineTo(px, py); } g.stroke(); }
      for (let k = 0; k < 500; k++) { g.fillStyle = "rgba(230,240,250,0.10)"; g.fillRect(x + rnd(0, bw), y + rnd(0, bh), 1.5, 1.5); }
      g.restore();
    }
    g.strokeStyle = "rgba(170,160,145,0.8)"; g.lineWidth = 3; g.beginPath(); g.moveTo(0, 0); g.lineTo(S, 0); g.moveTo(0, 0); g.lineTo(0, S); g.stroke();   // joints every 600 mm across
    return c;
  }

  // Sage green 600 x 1200 mm slab with fine vertical streaks. One canvas = one tile.
  function streakCanvas() {
    const W = 512, H = 1024, c = document.createElement("canvas"); c.width = W; c.height = H; const g = c.getContext("2d");
    g.fillStyle = "#b8c2aa"; g.fillRect(0, 0, W, H);
    for (let k = 0; k < 420; k++) {
      const x = rnd(0, W), w = rnd(0.6, 3.5), dark = Math.random() < 0.55, y0 = rnd(-H * 0.3, H * 0.6), len = rnd(H * 0.3, H * 1.2);
      const gr = g.createLinearGradient(0, y0, 0, y0 + len), a = rnd(0.04, 0.14), col = dark ? "118,130,108" : "205,212,195";
      gr.addColorStop(0, `rgba(${col},0)`); gr.addColorStop(0.5, `rgba(${col},${a})`); gr.addColorStop(1, `rgba(${col},0)`);
      g.fillStyle = gr; g.fillRect(x, y0, w, len);
    }
    for (let k = 0; k < 6000; k++) { g.fillStyle = Math.random() < 0.5 ? "rgba(230,232,210,0.12)" : "rgba(90,100,70,0.10)"; g.fillRect(rnd(0, W), rnd(0, H), 1.5, 1.5); }
    g.strokeStyle = "rgba(120,125,105,0.8)"; g.lineWidth = 2; g.strokeRect(0, 0, W, H);           // joints
    return c;
  }

  // Warm cream stone-look 600 x 1200 mm tile: soft mottling, fine speckle, faint pale veins. One canvas = one tile.
  function creamCanvas() {
    const W = 512, H = 1024, c = document.createElement("canvas"); c.width = W; c.height = H; const g = c.getContext("2d");
    g.fillStyle = "#ebe7de"; g.fillRect(0, 0, W, H);
    for (let k = 0; k < 260; k++) {                                // soft clouds
      const x = rnd(0, W), y = rnd(0, H), r = rnd(20, 90), gr = g.createRadialGradient(x, y, 0, x, y, r), dark = Math.random() < 0.5;
      gr.addColorStop(0, dark ? `rgba(205,198,183,${rnd(0.02, 0.05)})` : `rgba(250,248,243,${rnd(0.03, 0.07)})`); gr.addColorStop(1, "rgba(0,0,0,0)");
      g.fillStyle = gr; g.fillRect(x - r, y - r, 2 * r, 2 * r);
    }
    for (let k = 0; k < 14; k++) {                                 // faint branching veins
      let x = rnd(0, W), y = rnd(0, H), a = rnd(0, Math.PI * 2); g.strokeStyle = Math.random() < 0.6 ? "rgba(250,249,245,0.55)" : "rgba(196,188,172,0.35)"; g.lineWidth = rnd(0.6, 1.6);
      g.beginPath(); g.moveTo(x, y); for (let i = 0; i < 40; i++) { a += rnd(-0.6, 0.6); x += Math.cos(a) * 6; y += Math.sin(a) * 6; g.lineTo(x, y); } g.stroke();
    }
    for (let k = 0; k < 9000; k++) { g.fillStyle = Math.random() < 0.5 ? "rgba(255,255,250,0.14)" : "rgba(170,160,140,0.10)"; g.fillRect(rnd(0, W), rnd(0, H), 1.4, 1.4); }
    g.strokeStyle = "rgba(190,182,168,0.9)"; g.lineWidth = 2; g.strokeRect(0, 0, W, H);           // joints
    return c;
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
    bluegrey: { name: "Blue-grey 5\" glossy wavy", kind: "wall", size: 25 / 12, trim: "#5f7d92",
                make: () => ({ map: tileCanvas({ n: 5, palette: ["#6f8ea3", "#66879d", "#7a97aa", "#5e7f96", "#7391a6", "#839fb1", "#5b7a90"], grout: "#c9d0d4", gw: 5, gloss: true }), bump: bumpCanvas(5, 5) }),
                props: { bumpScale: 0.6, roughness: 0.12, clearcoat: 0.9, clearcoatRoughness: 0.1 } },
    rose:     { name: "Rose-mauve 8\" handmade", kind: "wall", size: 2, trim: "#9c5f68",
                make: () => ({ map: tileCanvas({ n: 3, palette: ["#b8707c", "#c27c86", "#ad6874", "#cb8a90", "#b26c78", "#cf9398", "#a8646f"], grout: "#7e4d55", gw: 5 }), bump: bumpCanvas(3, 5) }),
                props: { bumpScale: 0.3, roughness: 0.6 } },
    pill:     { name: "Terracotta fluted pill", kind: "wall", sizeX: 20 / 12, sizeY: 25 / 12, trim: "#b5664a",
                make: () => ({ map: pillCanvas(), bump: pillBump() }), props: { bumpScale: 0.8, roughness: 0.8 } },
    lanternpink: { name: "Pink arabesque mosaic", kind: "wall", sizeX: 10 / 12, sizeY: 11.25 / 12, trim: "#d9a3b4",
                make: () => ({ map: lanternCanvas(["#f8e6ea", "#f6e2e7", "#fae9ed", "#f4dfe4", "#f7e4e9"], "rgba(255,245,247,0.6)"), bump: lanternBump() }), props: { bumpScale: 0.6, roughness: 0.35, clearcoat: 0.4, clearcoatRoughness: 0.25 } },
    lanterngreen: { name: "Green arabesque mosaic", kind: "wall", sizeX: 10 / 12, sizeY: 11.25 / 12, trim: "#3f6e5c",
                make: () => ({ map: lanternCanvas(["#8fb0a3", "#89aa9e", "#95b6a9", "#84a597", "#8daea1"], "rgba(185,215,200,0.55)"), bump: lanternBump() }), props: { bumpScale: 0.6, roughness: 0.3, clearcoat: 0.5, clearcoatRoughness: 0.2 } },
    blueblock: { name: "Beige + blue blocks 60x120 cm", kind: "wall", sizeX: 600 / 304.8, sizeY: 600 / 304.8, trim: "#2f5f8f",
                make: () => ({ map: blockCanvas() }), props: { roughness: 0.7 } },
    lanternwhite: { name: "White arabesque, dark grout", kind: "wall", sizeX: 10 / 12, sizeY: 11.25 / 12, trim: "#e9e9e6",
                make: () => ({ map: lanternCanvas(["#f6f6f3", "#f3f3f0", "#f8f8f6", "#f1f1ee"], "rgba(205,210,215,0.6)", "#2b3346", 5), bump: lanternBump() }), props: { bumpScale: 0.6, roughness: 0.15, clearcoat: 0.8, clearcoatRoughness: 0.12 } },
    sagestreak: { name: "Sage green streaked 60x120 cm", kind: "wall", sizeX: 600 / 304.8, sizeY: 1200 / 304.8, trim: "#959a84",
                make: () => ({ map: streakCanvas() }), props: { roughness: 0.75 } },
    cream:    { name: "Cream stone-look 60x120 cm", kind: "any", sizeX: 600 / 304.8, sizeY: 1200 / 304.8, trim: "#d9d2c4",
                make: () => ({ map: creamCanvas() }), props: { roughness: 0.6 } },
    terrazzo: { name: "Terrazzo", kind: "any", size: 2, trim: "#cfc6ba", make: () => ({ map: terrazzoCanvas() }), props: { roughness: 0.75 } },
    lantern:  { name: "Navy arabesque mosaic", kind: "wall", sizeX: 10 / 12, sizeY: 11.25 / 12, trim: "#2a3f62",
                make: () => ({ map: lanternCanvas(), bump: lanternBump() }), props: { bumpScale: 0.6, roughness: 0.2, clearcoat: 0.7, clearcoatRoughness: 0.15 } },
    terracotta: { name: "Terracotta 16\" matte", kind: "any", size: 32 / 12, trim: "#a8664a", make: () => ({ map: terracottaCanvas() }), props: { roughness: 0.85 } },
    hex:      { name: "White 1\" hex mosaic", kind: "any", size: 1, trim: "#dcd6cd", make: () => ({ map: hexCanvas() }), props: { roughness: 0.8 } },
    plain:    { name: "Plain white (no finish)", kind: "any", color: "#f4f2ef", trim: "#e6e1da", props: { roughness: 0.85 } },
    plainfloor: { name: "Plain grey floor (no finish)", kind: "floor", color: "#e4e1dc", trim: "#d6d1ca", props: { roughness: 0.9 } },
  };

  const FINISHES = {
    pink:     { name: "Dusty pink + terrazzo", wall: "pink", floor: "terrazzo", shower: "terrazzo" },
    blue:     { name: "Aqua + terrazzo", wall: "blue", floor: "terrazzo", shower: "terrazzo" },
    bluehex:  { name: "Aqua + hex mosaic", wall: "blue", floor: "hex", shower: "hex" },
    bluemix:  { name: "Aqua + terrazzo, hex in shower", wall: "blue", floor: "terrazzo", shower: "hex" },
    navyterra: { name: "Navy arabesque + terracotta", wall: "lantern", floor: "terracotta", shower: "terracotta" },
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
      const c = m.make(); base[id] = { map: tex(c.map), sizeX: m.sizeX || m.size, sizeY: m.sizeY || m.size };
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
