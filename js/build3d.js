// Builds a 3D room from a floor plan layout file (the JSON the plan editor saves).
// Units are feet. Plan x -> 3D x (east), plan y -> 3D z (south), 3D y is up.
// Every plan item type has a builder below; unknown types become a plain box and are listed in model.unknown.
(function () {
  const RENO = (window.RENO = window.RENO || {});
  const EPS = 0.08;             // how close counts as "against a wall" (ft)
  const DROP = 0.083;           // sunken bathing area: 1"

  // Add-ons: layout.options = { group: { name, sel, choices: { id: label } } }; an item tagged
  // opt: [group, choice] is shown only when that choice is picked. Untagged items always show.
  const optOf = (it) => (Array.isArray(it.opt) ? it.opt : String(it.opt).split("="));
  RENO.addonGroups = function (layout) {
    const groups = {};
    for (const [id, o] of Object.entries(layout.options || {}))
      groups[id] = { id, label: o.name || id, sel: o.sel, needs: o.needs, tab: o.tab, choices: Object.entries(o.choices || {}).map(([c, label]) => ({ id: c, label: label || c })) };
    for (const it of layout.items || []) {            // groups only seen on items still get a picker
      if (!it || !it.opt) continue;
      const [g, cc] = optOf(it), grp = (groups[g] = groups[g] || { id: g, label: g, choices: [] });
      for (const c of cc == null ? [] : String(cc).split("|")) if (!grp.choices.some((x) => x.id === c)) grp.choices.push({ id: c, label: c });
    }
    for (const g of Object.values(groups)) if (!g.choices.some((c) => c.id === g.sel)) g.sel = g.choices[0] && g.choices[0].id;
    return Object.values(groups).filter((g) => g.choices.length);
  };
  // A group may say a choice needs other picks: options.g.needs = { choice: { otherGroup: [allowed choices] } }.
  const basePick = (grp, sel) => (sel && grp.choices.some((c) => c.id === sel[grp.id]) ? sel[grp.id] : grp.sel);
  RENO.addonOk = function (grp, c, sel, groups) {
    const n = grp.needs && grp.needs[c]; if (!n || !groups) return true;
    return Object.entries(n).every(([og, allowed]) => { const o = groups.find((x) => x.id === og); return !o || allowed.includes(basePick(o, sel)); });
  };
  RENO.addonPick = function (grp, sel, groups) {
    const p = basePick(grp, sel); if (!groups || RENO.addonOk(grp, p, sel, groups)) return p;
    if (RENO.addonOk(grp, grp.sel, sel, groups)) return grp.sel;
    const ok = grp.choices.find((c) => RENO.addonOk(grp, c.id, sel, groups)); return ok ? ok.id : p;
  };
  RENO.addonOn = function (it, sel, layout) {
    if (!it.opt) return true;
    const groups = RENO.addonGroups(layout), [g, c] = optOf(it), grp = groups.find((x) => x.id === g);
    return !grp || String(c).split("|").includes(RENO.addonPick(grp, sel, groups));   // "a|b": shown in either choice
  };

  // Fixture options (viewer "Fixtures" panel). First choice of each is the default.
  RENO.FIXTURES = {
    wc:     { name: "WC", only: "wc", choices: { floor: "Floor-standing, with tank", btw: "Floor-standing, concealed tank", wallhung: "Wall-hung, concealed tank" } },
    basin:  { name: "Basin", only: "basin", choices: { pedestal: "Pedestal", wallhung: "Wall-mounted", counter: "On a counter" } },
    bowl:   { name: "Basin shape (on counter)", only: ["vanity", "basincounter"], choices: { under: "Undermount", round: "Round bowl on top", rect: "Rectangular bowl on top", oval: "Oval bowl on top" } },
    metal:  { name: "Fittings metal", choices: { chrome: "Chrome", black: "Matte black", gold: "Brushed gold", gunmetal: "Gunmetal", nickel: "Brushed nickel" } },
    counter:{ name: "Counter", only: ["vanity", "countertop", "basincounter"], choices: { marble: "White marble", grey: "Grey stone", black: "Black granite", beige: "Beige stone", wood: "Wood" } },
    cab:    { name: "Cabinets", only: ["vanity", "cabinet"], choices: { white: "White", sage: "Sage green", navy: "Navy", blush: "Blush pink", wood: "Wood" } },
    mirror: { name: "Mirror", only: "mirror", choices: { plan: "As drawn on the plan", s: "Small 1'6\" x 2'0\"", m: "Medium 2'0\" x 2'6\"", l: "Large 2'6\" x 3'0\"", wide: "Wide 3'6\" x 3'0\"", round: "Round 2'0\"", roundl: "Round 2'6\"" } },
    win:    { name: "Window frame", choices: { white: "White", black: "Black", grey: "Charcoal grey", wood: "Wood", sage: "Sage green" } },
  };
  const FIXCOL = {
    metal: { chrome: ["#d9dde0", 0.15, 0.7], black: ["#1f1f20", 0.45, 0.3], gold: ["#c8a467", 0.3, 0.7], gunmetal: ["#55585c", 0.3, 0.7], nickel: ["#b9b6ae", 0.35, 0.65] },
    counter: { marble: ["#f1ece4", 0.35], grey: ["#a4a39f", 0.45], black: ["#2a2a2b", 0.25], beige: ["#d8c8ae", 0.45], wood: ["#a8784f", 0.6] },
    cab: { white: ["#f4f2ef", 0.6], sage: ["#9fae98", 0.6], navy: ["#2f3e58", 0.5], blush: ["#e8cfcf", 0.6], wood: ["#a8784f", 0.6], oak: ["#a8784f", 0.6], walnut: ["#a8784f", 0.6] },   // one wood everywhere, the shelf's (oak/walnut kept for old links)
    win: { white: ["#f4f2ef", 0.6], black: ["#262626", 0.5], grey: ["#4d5054", 0.5], wood: ["#a8784f", 0.6], sage: ["#8f9f8a", 0.6] },
  };
  // follow:"section" keeps a wall item centred on its stretch of wall, between the room corners and any half wall, glass or bump-out that meets that wall
  RENO.centreSections = function (items, W, L) {
    const ext = (o) => { const sw = +o.r % 180 === 90; const w = sw ? o.h : o.w, h = sw ? o.w : o.h; return { x0: o.cx - w / 2, x1: o.cx + w / 2, y0: o.cy - h / 2, y1: o.cy + h / 2 }; };
    for (const it of items) if (it.follow === "section") {
      const side = +it.r % 180 === 90, e = ext(it), stops = [0, side ? L : W];
      for (const o of items) { if (!["halfwall", "glass", "bump", "wall"].includes(o.t)) continue; const b = ext(o);
        if (side ? (b.x0 <= e.x1 + 0.05 && b.x1 >= e.x0 - 0.05) : (b.y0 <= e.y1 + 0.05 && b.y1 >= e.y0 - 0.05)) stops.push(...(side ? [b.y0, b.y1] : [b.x0, b.x1])); }
      const c = side ? it.cy : it.cx, lo = Math.max(...stops.filter((v) => v <= c + 1e-6)), hi = Math.min(...stops.filter((v) => v >= c - 1e-6));
      if (side) it.cy = (lo + hi) / 2; else it.cx = (lo + hi) / 2;
    }
  };

  RENO.fixPick = (fix, k) => { const v = fix && ({ oak: "wood", walnut: "wood" }[fix[k]] || fix[k]); return v && RENO.FIXTURES[k].choices[v] ? v : Object.keys(RENO.FIXTURES[k].choices)[0]; };   // old oak/walnut links show the one wood

  // opts.fullWalls: walls tiled floor to ceiling in every style, e.g. ["right"] (shower walls always are)
  RENO.buildModel = function (layout, opts = {}) {
    const THREE = window.THREE;
    const W = +layout.room.W, L = +layout.room.L, H = +(layout.room.H || 9.5);
    const items = (layout.items || []).filter(Boolean).filter((it) => RENO.addonOn(it, opts.addons, layout));
    RENO.centreSections(items, W, L);
    const root = new THREE.Group();
    const model = { group: root, W, L, H, tiled: [], toggles: {}, unknown: [], views: {} };
    // Daylight (window glow, sun, soft fill) can be switched off to see the room by its own lights only.
    const day = model.toggles.day = Object.assign(new THREE.Group(), { label: "Daylight" }); root.add(day);
    function toGroup(g, obj, grp) { root.updateMatrixWorld(true); const v = g.localToWorld(obj.position.clone()); root.worldToLocal(v); obj.position.copy(v); obj.quaternion.copy(g.quaternion); grp.add(obj); }

    // ---------- shared materials ----------
    const M = {
      white: new THREE.MeshStandardMaterial({ color: "#f4f2ef", roughness: 0.85 }),
      ceil: new THREE.MeshStandardMaterial({ color: "#f7f5f2", roughness: 0.95 }),
      paint: new THREE.MeshStandardMaterial({ color: "#f7f5f2", roughness: 0.95 }),
      trim: new THREE.MeshStandardMaterial({ color: "#e6e1da", roughness: 0.4 }),
      dark: new THREE.MeshStandardMaterial({ color: "#8d8d8d", roughness: 0.5, metalness: 0.4 }),
      glass: new THREE.MeshPhysicalMaterial({ color: "#d9eef4", roughness: 0.05, transparent: true, opacity: 0.22, side: THREE.DoubleSide, depthWrite: false }),
      night: new THREE.MeshStandardMaterial({ color: "#6a7488", emissive: "#4a5670", emissiveIntensity: 0.55, roughness: 0.9 }),   // frosted glass at dusk: dim, not black
      frost: new THREE.MeshStandardMaterial({ color: "#ffffff", emissive: "#fff6ee", emissiveIntensity: 0.9, roughness: 1 }),
      mirror: new THREE.MeshStandardMaterial({ color: "#dfe9ee", roughness: 0.1, emissive: "#b9c9d1", emissiveIntensity: 0.25 }),
      ceramic: new THREE.MeshPhysicalMaterial({ color: "#fbfbf9", roughness: 0.15, clearcoat: 1, clearcoatRoughness: 0.1 }),
      marble: new THREE.MeshStandardMaterial({ color: "#f1ece4", roughness: 0.35 }),
      fabric: new THREE.MeshStandardMaterial({ color: "#fbfaf7", roughness: 0.95, transparent: true, opacity: 0.92, side: THREE.DoubleSide }),
      coping: new THREE.MeshStandardMaterial({ color: "#efeae3", roughness: 0.6 }),
    };
    const F = (k) => RENO.fixPick(opts.fix, k);
    { const [c, r, m] = FIXCOL.metal[F("metal")]; M.metal = new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: m }); }
    for (const k of ["counter", "cab", "win"]) { const [c, r] = FIXCOL[k][F(k)]; M[k] = new THREE.MeshStandardMaterial({ color: c, roughness: r }); }
    model.materials = M;

    // ---------- small helpers ----------
    const shade = (m) => { m.traverse ? m.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } }) : 0; return m; };
    function mesh(geo, mat, parent = root) { const m = new THREE.Mesh(geo, mat); m.castShadow = true; m.receiveShadow = true; parent.add(m); return m; }
    function lbox(parent, x0, x1, y0, y1, z0, z1, mat = M.white) {
      const m = mesh(new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0), mat, parent);
      m.position.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2); return m;
    }
    const deg = (it) => ((+it.r || 0) % 360 + 360) % 360;
    function bbox(it) {                                         // plan rectangle of an item (rotations of 90 swap w and h)
      const q = deg(it) % 180 === 90, w = q ? it.h : it.w, h = q ? it.w : it.h;
      return { x0: it.cx - w / 2, x1: it.cx + w / 2, z0: it.cy - h / 2, z1: it.cy + h / 2 };
    }
    function placed(it) {                                       // group in the item's own frame: front = +z, width along x
      const g = new THREE.Group(); g.position.set(it.cx, 0, it.cy); g.rotation.y = -deg(it) * Math.PI / 180; root.add(g); return g;
    }
    const inRect = (x, z, r, e = 0) => x >= r.x0 - e && x <= r.x1 + e && z >= r.z0 - e && z <= r.z1 + e;

    // ---------- wet zones (shower area, sunken bathing area) ----------
    const zones = items.filter((it) => it.t === "shower" || it.t === "wetzone").map((it) => {
      const b = bbox(it), z = { ...b, x0: Math.max(0, b.x0), z0: Math.max(0, b.z0), x1: Math.min(W, b.x1), z1: Math.min(L, b.z1), sunken: it.t === "wetzone", drop: +(it.drop) || DROP, it };
      // optional diagonal corner cut: chamfer { corner: "bottom-left" | "bottom-right" | "top-left" | "top-right", x: ft along x, y: ft along the plan's y }
      const c = it.chamfer;
      if (c && +c.x > 0 && +c.y > 0) {
        const k = String(c.corner || "bottom-left");
        z.cut = { px: k.includes("right") ? z.x1 : z.x0, pz: k.includes("top") ? z.z0 : z.z1, a: Math.min(+c.x, z.x1 - z.x0), b: Math.min(+c.y, z.z1 - z.z0), sx: k.includes("right") ? -1 : 1, sz: k.includes("top") ? 1 : -1, round: !!c.round || c.bulge != null, bulge: c.bulge != null ? +c.bulge : null };   // round: a quarter-circle curve instead of the diagonal; bulge: a shallow circular arc, ft out from the diagonal toward the corner
      }
      return z;
    });
    const inCut = (x, z, zn) => { const c = zn.cut; if (!c) return false;
      const u = (x - c.px) * c.sx / c.a, v = (z - c.pz) * c.sz / c.b;   // 0..1 inside the cut box, from the corner
      if (!c.round) return u + v < 1 - 1e-6;
      if (c.bulge != null) { const A = cutArc(c), o = c.arcO; return u >= 0 && v >= 0 && u <= 1 && v <= 1 && u + v < 1 && Math.hypot(x - o[0], z - o[1]) > c.arcR + 1e-6; }
      return u >= 0 && v >= 0 && u <= 1 && v <= 1 && (1 - u) ** 2 + (1 - v) ** 2 > 1 + 1e-6; };
    // points along a rounded cut, from the x-side end to the y-side end
    const cutArc = (c, n = 12) => { const cx = c.px + c.sx * c.a, cz = c.pz + c.sz * c.b, P = [];
      if (c.bulge != null) {                                         // circular arc through both ends, bulging s toward the corner
        const A = [cx, c.pz], B = [c.px, cz], ch = Math.hypot(B[0] - A[0], B[1] - A[1]), s = Math.max(0.01, Math.min(c.bulge, ch / 2));
        const mx = (A[0] + B[0]) / 2, mz = (A[1] + B[1]) / 2; let nx = -(B[1] - A[1]) / ch, nz = (B[0] - A[0]) / ch; if (nx * (c.px - mx) + nz * (c.pz - mz) < 0) { nx = -nx; nz = -nz; }   // normal to the chord, toward the corner
        const R = (ch * ch / 4 + s * s) / (2 * s), o = [mx - nx * (R - s), mz - nz * (R - s)]; c.arcO = o; c.arcR = R;
        let a0 = Math.atan2(A[1] - o[1], A[0] - o[0]), a1 = Math.atan2(B[1] - o[1], B[0] - o[0]); let d = a1 - a0; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI;
        for (let i = 0; i <= n; i++) { const t = a0 + d * i / n; P.push([o[0] + R * Math.cos(t), o[1] + R * Math.sin(t)]); } return P; }
      for (let i = 0; i <= n; i++) { const t = (i / n) * Math.PI / 2; P.push([cx - c.sx * c.a * Math.sin(t), cz - c.sz * c.b * Math.cos(t)]); } return P; };
    const inZone = (x, z, zn, e = 0) => inRect(x, z, zn, e) && !inCut(x, z, zn);
    function zonePoly(zn) {                                          // outline, clockwise from top-left
      const P = [[zn.x0, zn.z0], [zn.x1, zn.z0], [zn.x1, zn.z1], [zn.x0, zn.z1]];
      if (!zn.cut) return P;
      const i = P.findIndex(([x, z]) => Math.abs(x - zn.cut.px) < 1e-6 && Math.abs(z - zn.cut.pz) < 1e-6);
      const { px, pz, a, b, sx, sz } = zn.cut, before = P[(i + 3) % 4], onX = [px + sx * a, pz], onZ = [px, pz + sz * b];
      const first = Math.abs(before[1] - pz) < 1e-6 ? onX : onZ;     // keep the outline in order
      if (zn.cut.round) { const A = cutArc(zn.cut); P.splice(i, 1, ...(first === onX ? A : A.reverse())); return P; }
      P.splice(i, 1, first, first === onX ? onZ : onX); return P;
    }
    // for wall tiling, a shower zone reaches out to the glass / half wall that closes it, so full-height tiles run right up to the glass
    const tileZones = zones.map((z) => {
      const t = { ...z };
      for (const it of items.filter((o) => o.t === "glass" || o.t === "halfwall")) {
        const b = bbox(it);
        if (b.x1 < z.x0 - 0.4 || b.x0 > z.x1 + 0.4 || b.z1 < z.z0 - 0.4 || b.z0 > z.z1 + 0.4) continue;
        t.x0 = Math.max(0, Math.min(t.x0, b.x0)); t.x1 = Math.min(W, Math.max(t.x1, b.x1));
        t.z0 = Math.max(0, Math.min(t.z0, b.z0)); t.z1 = Math.min(L, Math.max(t.z1, b.z1));
      }
      return t;
    });
    const floorY = (x, z) => { const zn = zones.find((zn) => zn.sunken && inZone(x, z, zn, 0.01)); return zn ? -zn.drop : 0; };
    const zoneAt = (x, z) => zones.find((zn) => inRect(x, z, zn, 0.05));
    const bumps = items.filter((it) => it.t === "bump").map(bbox).map((b) => ({ x0: Math.max(0, b.x0), x1: Math.min(W, b.x1), z0: Math.max(0, b.z0), z1: Math.min(L, b.z1) }));

    // ---------- walls ----------
    // a wall runs from p0 along dir for len; n points into the room. segs = visible stretches, holes = door/window
    const walls = [];
    function addWall(id, p0, dir, len, n) { const w = { id, p0, dir, len, n, segs: [[0, len]], holes: [] }; walls.push(w); return w; }
    const WALL = {
      N: addWall("N", [0, 0], [1, 0], W, [0, 1]),
      S: addWall("S", [0, L], [1, 0], W, [0, -1]),
      W: addWall("W", [0, 0], [0, 1], L, [1, 0]),
      E: addWall("E", [W, 0], [0, 1], L, [-1, 0]),
    };
    const fixedCoord = (w) => (w.dir[0] ? w.p0[1] : w.p0[0]);            // z for N/S walls, x for E/W walls
    const along = (w, x, z) => (w.dir[0] ? x - w.p0[0] : z - w.p0[1]);
    function rectInterval(w, r, e = EPS) {                                // part of the wall a rectangle touches
      const f = fixedCoord(w);
      if (w.dir[0]) { if (f < r.z0 - e || f > r.z1 + e) return null; return [r.x0 - w.p0[0], r.x1 - w.p0[0]]; }
      if (f < r.x0 - e || f > r.x1 + e) return null; return [r.z0 - w.p0[1], r.z1 - w.p0[1]];
    }
    function cut(w, a, b) { const out = []; for (const [u0, u1] of w.segs) { if (b <= u0 || a >= u1) out.push([u0, u1]); else { if (a > u0) out.push([u0, a]); if (b < u1) out.push([b, u1]); } } w.segs = out.filter(([a, b]) => b - a > 0.01); }
    // bump-outs hide part of the room walls and add their own faces
    for (const b of bumps) {
      for (const w of Object.values(WALL)) { const iv = rectInterval(w, b, 0.02); if (iv) cut(w, iv[0], iv[1]); }
      if (b.x0 > EPS) addWall("bump", [b.x0, b.z0], [0, 1], b.z1 - b.z0, [-1, 0]);
      if (b.x1 < W - EPS) addWall("bump", [b.x1, b.z0], [0, 1], b.z1 - b.z0, [1, 0]);
      if (b.z0 > EPS) addWall("bump", [b.x0, b.z0], [1, 0], b.x1 - b.x0, [0, -1]);
      if (b.z1 < L - EPS) addWall("bump", [b.x0, b.z1], [1, 0], b.x1 - b.x0, [0, 1]);
    }
    // door and window
    const door = layout.door && +layout.door.w > 0 ? { ...layout.door, wall: ({ top: "N", bottom: "S", left: "W", right: "E", N: "N", S: "S", W: "W", E: "E" })[layout.door.wall] || "S" } : null;
    // walls can be named top/bottom/left/right (plan editor) or N/S/W/E
    const WALLNAME = { top: "N", bottom: "S", left: "W", right: "E", N: "N", S: "S", W: "W", E: "E" };
    const hasExhaust = items.some((it) => it.t === "exhaust");
    const wins = (Array.isArray(layout.windows) ? layout.windows : layout.win ? [layout.win] : []).filter((w) => w && +w.w > 0)
      .map((w) => ({ sill: 4.0, top: 7.3, fan: !hasExhaust, ...w, wall: WALLNAME[w.wall] || "N" }));
    if (door) WALL[door.wall].holes.push({ u0: +door.x, u1: +door.x + +door.w, y0: 0, y1: +(door.height || 7.0) });
    // extra open doorways (room.openings: [{wall,x,w,height}]) are plain holes in the wall
    for (const o of ((layout.room && layout.room.openings) || [])) if (+o.w > 0) { const wid = WALLNAME[o.wall] || "S"; if (WALL[wid]) WALL[wid].holes.push({ u0: +o.x, u1: +o.x + +o.w, y0: 0, y1: +(o.height || (layout.door && layout.door.height) || 7.0) }); }
    for (const wn of wins) WALL[wn.wall].holes.push({ u0: +wn.x, u1: +wn.x + +wn.w, y0: wn.sill, y1: wn.fan ? (wn.fanTop != null ? Math.min(H, +wn.fanTop) : Math.min(H - 0.3, wn.top + 1.5)) : wn.top });

    // recessed niches are real holes in their wall; the niche builder lines the hole
    for (const it of items) if (it.t === "niche" && it.tiled) { const nw = nearestWall(it.cx, it.cy); if (nw) nw.w.holes.push({ u0: nw.u - it.w / 2, u1: nw.u + it.w / 2, y0: +(it.bottom || 3.5), y1: +(it.height || 4.75) }); }

    // tile style -> how high the tiles go on a wall stretch
    const wallGroup = new THREE.Group(); root.add(wallGroup);
    const fullWalls = new Set((opts.fullWalls || []).map((n) => WALLNAME[n] || n));
    function tileTop(style, wet, w) {                            // shower walls are always tiled to the ceiling
      if (style && style.mode === "seven") return 7;               // 7 ft all around, shower included
      if (!style || style.mode === "ceiling" || wet || fullWalls.has(w.id)) return Infinity;
      return +style.height || 4;
    }
    function panel(w, ua, ub, ya, yb, kind, wet) {
      const len = ub - ua, ht = yb - ya; if (len < 0.005 || ht < 0.005) return;
      const th = Math.atan2(w.n[0], w.n[1]);
      const lx = [Math.cos(th), -Math.sin(th)];                      // plane's own +x in plan coordinates
      const um = (ua + ub) / 2, cx = w.p0[0] + w.dir[0] * um, cz = w.p0[1] + w.dir[1] * um;
      const p = new THREE.Mesh(new THREE.PlaneGeometry(len, ht), kind === "tile" ? M.white : M.paint);
      p.position.set(cx, (ya + yb) / 2, cz); p.rotation.y = th; p.receiveShadow = true; p.castShadow = true; wallGroup.add(p);
      if (kind === "tile") {
        const left = [cx - lx[0] * len / 2, cz - lx[1] * len / 2];
        model.tiled.push({ mesh: p, w: len, h: ht, ox: left[0] * lx[0] + left[1] * lx[1], oy: ya, role: wet ? "swall" : "wall", dynamic: true });
      }
    }
    function trim(w, ua, ub, y) {
      const th = Math.atan2(w.n[0], w.n[1]), um = (ua + ub) / 2;
      // a strip that faces into the room only, so it disappears with its wall in the cut-away views
      const m = new THREE.Mesh(new THREE.PlaneGeometry(ub - ua, 0.1), M.trim);
      m.position.set(w.p0[0] + w.dir[0] * um + w.n[0] * 0.012, y, w.p0[1] + w.dir[1] * um + w.n[1] * 0.012); m.rotation.y = th; m.receiveShadow = true; wallGroup.add(m);
    }
    model.buildWalls = function (style) {
      for (const c of [...wallGroup.children]) { wallGroup.remove(c); c.geometry.dispose(); }
      model.tiled = model.tiled.filter((t) => !t.dynamic);
      for (const w of walls) {
        for (const [s0, s1] of w.segs) {
          const cuts = new Set([s0, s1]);
          for (const h of w.holes) { cuts.add(h.u0); cuts.add(h.u1); }
          const wetIv = tileZones.map((z) => rectInterval(w, z)).filter(Boolean);
          for (const iv of wetIv) { cuts.add(iv[0]); cuts.add(iv[1]); }
          const us = [...cuts].filter((u) => u >= s0 && u <= s1).sort((a, b) => a - b);
          for (let i = 0; i < us.length - 1; i++) {
            const ua = us[i], ub = us[i + 1], um = (ua + ub) / 2; if (ub - ua < 0.005) continue;
            const wet = wetIv.some((iv) => um > iv[0] && um < iv[1]);
            const t = tileTop(style, wet, w);
            // vertical stretches between holes
            let spans = [[0, H]];
            for (const h of w.holes) if (um > h.u0 && um < h.u1) spans = spans.flatMap(([a, b]) => (h.y1 <= a || h.y0 >= b ? [[a, b]] : [[a, h.y0], [h.y1, b]].filter(([p, q]) => q - p > 0.005)));
            for (const [ya, yb] of spans) {
              if (t > ya) panel(w, ua, ub, ya, Math.min(yb, t), "tile", wet);
              if (yb > t) panel(w, ua, ub, Math.max(ya, t), yb, "paint");
              if (style && style.mode === "wainscot" && style.border !== false && t > ya + 0.05 && t < yb - 0.05) trim(w, ua, ub, t);
            }
          }
        }
      }
    };

    // ---------- floor (split around wet zones so each part takes its own finish) and ceiling ----------
    {
      const xs = new Set([0, W]), zs = new Set([0, L]);
      for (const z of zones) { xs.add(z.x0); xs.add(z.x1); zs.add(z.z0); zs.add(z.z1); if (z.cut) { xs.add(z.cut.px + z.cut.sx * z.cut.a); zs.add(z.cut.pz + z.cut.sz * z.cut.b); } }
      const X = [...xs].sort((a, b) => a - b), Z = [...zs].sort((a, b) => a - b);
      const addPiece = (geo, x0, x1, z0, z1, zn) => {
        const p = new THREE.Mesh(geo, M.white); p.position.y = zn && zn.sunken ? -zn.drop : 0; p.receiveShadow = true; root.add(p);
        model.tiled.push({ mesh: p, w: x1 - x0, h: z1 - z0, ox: x0, oy: -z1, role: zn ? "shower" : "floor" });
      };
      const tri = (pts, x0, x1, z0, z1) => {                       // flat triangle, UVs laid out like a floor plane
        const g = new THREE.BufferGeometry(), pos = [], uv = [];
        for (const [x, z] of pts) { pos.push(x, 0, z); uv.push((x - x0) / (x1 - x0), (z1 - z) / (z1 - z0)); }
        g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); g.computeVertexNormals();
        if (g.attributes.normal.getY(0) < 0) { g.index = null; const p2 = [pts[0], pts[2], pts[1]]; return tri(p2, x0, x1, z0, z1); }
        return g;
      };
      for (let i = 0; i < X.length - 1; i++) for (let j = 0; j < Z.length - 1; j++) {
        const x0 = X[i], x1 = X[i + 1], z0 = Z[j], z1 = Z[j + 1]; if (x1 - x0 < 0.01 || z1 - z0 < 0.01) continue;
        const mx = (x0 + x1) / 2, mz = (z0 + z1) / 2;
        if (bumps.some((b) => inRect(mx, mz, b))) continue;
        const zr = zones.find((z) => inRect(mx, mz, z));
        if (zr && zr.cut && inRect(mx, mz, { x0: Math.min(zr.cut.px, zr.cut.px + zr.cut.sx * zr.cut.a), x1: Math.max(zr.cut.px, zr.cut.px + zr.cut.sx * zr.cut.a), z0: Math.min(zr.cut.pz, zr.cut.pz + zr.cut.sz * zr.cut.b), z1: Math.max(zr.cut.pz, zr.cut.pz + zr.cut.sz * zr.cut.b) })) {
          // the cut corner cell: the corner half stays room floor, the other half is the zone
          const C = [[x0, z0], [x1, z0], [x1, z1], [x0, z1]];
          const ci = C.findIndex(([x, z]) => Math.abs(x - zr.cut.px) < 1e-6 && Math.abs(z - zr.cut.pz) < 1e-6);
          const corner = C[ci], n1 = C[(ci + 1) % 4], opp = C[(ci + 2) % 4], n3 = C[(ci + 3) % 4];
          if (zr.cut.round) {                                    // curved cut: fan from the corner (room floor) and from the circle centre (zone)
            const A = cutArc(zr.cut);
            for (let k = 0; k < A.length - 1; k++) { addPiece(tri([corner, A[k], A[k + 1]], x0, x1, z0, z1), x0, x1, z0, z1, null); addPiece(tri([opp, A[k], A[k + 1]], x0, x1, z0, z1), x0, x1, z0, z1, zr); }
            continue;
          }
          addPiece(tri([corner, n1, n3], x0, x1, z0, z1), x0, x1, z0, z1, null);
          addPiece(tri([n1, opp, n3], x0, x1, z0, z1), x0, x1, z0, z1, zr);
          continue;
        }
        const zn = zones.find((z) => inZone(mx, mz, z));
        const p = new THREE.PlaneGeometry(x1 - x0, z1 - z0); p.rotateX(-Math.PI / 2); p.translate(mx, 0, mz);
        addPiece(p, x0, x1, z0, z1, zn);
      }
      // marble edge on the open sides of a sunken area (including a diagonal cut)
      for (const z of zones.filter((z) => z.sunken && z.it.edge !== false)) {
        const P = zonePoly(z);
        for (let i = 0; i < P.length; i++) {
          const [ax, az] = P[i], [bx, bz] = P[(i + 1) % P.length];
          const onWall = (Math.abs(ax - bx) < 1e-6 && (ax < EPS || ax > W - EPS)) || (Math.abs(az - bz) < 1e-6 && (az < EPS || az > L - EPS));
          if (onWall) continue;
          const len = Math.hypot(bx - ax, bz - az), dx = (bx - ax) / len, dz = (bz - az) / len, nx = -dz, nz = dx;   // outline runs clockwise on the plan, so (-dz, dx) points into the zone
          const m = mesh(new THREE.BoxGeometry(len + 0.04, z.drop + 0.004, 0.24), M.marble);
          m.position.set((ax + bx) / 2 + nx * 0.1, (-z.drop + 0.004) / 2, (az + bz) / 2 + nz * 0.1); m.rotation.y = -Math.atan2(dz, dx);
        }
      }
      const c = new THREE.Mesh(new THREE.PlaneGeometry(W, L), M.ceil); model.ceiling = c;   // white, or the wall colour when chosen c.rotation.x = Math.PI / 2; c.position.set(W / 2, H, L / 2); root.add(c);
    }

    // ---------- mounting things on the nearest wall ----------
    function nearestWall(x, z) {
      let best = null;
      for (const w of walls) {
        const u = along(w, x, z), d = (x - w.p0[0]) * w.n[0] + (z - w.p0[1]) * w.n[1];
        if (u < -0.3 || u > w.len + 0.3 || d < -0.3) continue;
        if (!best || Math.abs(d) < Math.abs(best.d)) best = { w, u, d };
      }
      return best;
    }
    function onWall(it) {                                       // group on the wall nearest the item: local +z = into the room
      if (it.free) { const g = placed(it); g.dist = 0; return g; }   // mounted on a half wall etc.: the item's own back edge is the surface
      const nw = nearestWall(it.cx, it.cy), g = new THREE.Group(); root.add(g);
      if (!nw) { g.position.set(it.cx, 0, it.cy); g.dist = 0; return g; }
      const { w, u } = nw; g.position.set(w.p0[0] + w.dir[0] * u, 0, w.p0[1] + w.dir[1] * u); g.rotation.y = Math.atan2(w.n[0], w.n[1]);
      g.dist = Math.max(0, nw.d); return g;
    }

    // window(s) and door, built in the wall's own frame
    function wallFrame(wallId, uMid) { const w = WALL[wallId], g = new THREE.Group(); g.position.set(w.p0[0] + w.dir[0] * uMid, 0, w.p0[1] + w.dir[1] * uMid); g.rotation.y = Math.atan2(w.n[0], w.n[1]); root.add(g); return g; }
    for (const wn of wins) {
      const ww = +wn.w, g = wallFrame(wn.wall, +wn.x + ww / 2), x0 = -ww / 2, x1 = ww / 2, R = 0.45, t = 0.14, fz = -R + 0.05;
      const y0 = wn.sill, yTop = wn.top, y1 = wn.fan ? (wn.fanTop != null ? Math.min(H, +wn.fanTop) : Math.min(H - 0.3, wn.top + 1.5)) : wn.top, mid = y0 + (yTop - y0) * 0.49;
      lbox(g, x0, x1, y0 - 0.12, y0, -R, 0); lbox(g, x0 - 0.02, x0, y0, y1, -R, 0); lbox(g, x1, x1 + 0.02, y0, y1, -R, 0); lbox(g, x0, x1, y1, y1 + 0.02, -R, 0);
      lbox(g, x0, x1, y0, y0 + t, fz, fz + 0.12, M.win); lbox(g, x0, x0 + t, y0, yTop, fz, fz + 0.12, M.win); lbox(g, x1 - t, x1, y0, yTop, fz, fz + 0.12, M.win);
      lbox(g, x0, x1, mid, mid + t, fz, fz + 0.12, M.win); lbox(g, x0, x1, yTop - t, yTop, fz, fz + 0.12, M.win);
      for (const [a, b] of [[y0 + t, mid], [mid + t, yTop - t]]) { const p = new THREE.Mesh(new THREE.PlaneGeometry(ww - 2 * t, b - a), M.frost); p.position.set(0, (a + b) / 2, fz + 0.04); toGroup(g, p, day);
        const n = new THREE.Mesh(new THREE.PlaneGeometry(ww - 2 * t, b - a), M.night); n.position.set(0, (a + b) / 2, fz + 0.035); g.add(n); const dusk = new THREE.PointLight("#9fb0cc", 0.35, 6, 1.6); dusk.position.set(0, (a + b) / 2, fz + 0.6); g.add(dusk); }
      if (wn.fan) {
        lbox(g, x0, x1, yTop, y1, -R + 0.02, -R + 0.1);
        const fx = 0.2, fy = (yTop + y1) / 2, fr = Math.min(0.55, (y1 - yTop) / 2 - 0.05);
        lbox(g, fx - fr, fx + fr, fy - fr, fy + fr, -R + 0.1, -R + 0.2);
        const ring = new THREE.Mesh(new THREE.TorusGeometry(fr * 0.73, 0.05, 8, 40), M.dark); ring.position.set(fx, fy, -R + 0.22); g.add(ring);
        for (let i = 0; i < 5; i++) { const b = new THREE.Mesh(new THREE.BoxGeometry(0.1, fr * 0.6, 0.02), M.dark); b.position.set(fx, fy, -R + 0.23); b.rotation.z = i * Math.PI * 2 / 5; b.translateY(fr * 0.33); g.add(b); }
      }
    }
    if (door) {
      const dw = +door.w, dh = +(door.height || 7.0), g = wallFrame(door.wall, +door.x + dw / 2);
      lbox(g, -dw / 2 - 0.1, -dw / 2, 0, dh + 0.1, -0.05, 0.05); lbox(g, dw / 2, dw / 2 + 0.1, 0, dh + 0.1, -0.05, 0.05); lbox(g, -dw / 2 - 0.1, dw / 2 + 0.1, dh, dh + 0.1, -0.05, 0.05);
    }

    // ---------- fixtures ----------
    const BUILD = {
      wc(it) {
        const g = placed(it), k = it.w / 1.25, b = -it.h / 2, type = F("wc");
        if (type === "floor") { lbox(g, -0.62 * k, 0.62 * k, 0, 2.35, b, b + 0.6); lbox(g, -0.64 * k, 0.64 * k, 2.35, 2.42, b, b + 0.62); lbox(g, 0.25 * k, 0.4 * k, 2.42, 2.46, b + 0.2, b + 0.35, M.metal); }
        else lbox(g, -0.33, 0.33, 3.1, 3.55, b, b + 0.03, M.metal);                       // flush plate on the wall, tank hidden in it
        const y = type === "wallhung" ? 0.95 : 0;
        if (type === "wallhung") { const sh = lbox(g, -0.45 * k, 0.45 * k, y, 1.2, b, b + 0.9); }
        else { const ped = mesh(new THREE.CylinderGeometry(0.42, 0.36, 1.1, 32), M.white, g); ped.scale.set(1, 1, 1.25); ped.position.set(0, 0.55, b + 1.05);
          if (type === "btw") lbox(g, -0.5 * k, 0.5 * k, 0, 1.2, b, b + 0.7); }
        const bowl = mesh(new THREE.CylinderGeometry(0.6, 0.5, 0.35, 40), M.white, g); bowl.scale.set(1, 1, 1.35); bowl.position.set(0, 1.2, b + 1.35);
        const seat = mesh(new THREE.CylinderGeometry(0.6, 0.6, 0.07, 40), M.white, g); seat.scale.set(1, 1, 1.35); seat.position.set(0, 1.41, b + 1.35);
      },
      basin(it) {                                                   // stand-alone basin, scaled to the plan's width and depth
        const g = placed(it), k = it.w / 1.9, kd = it.h / 1.4, b = -it.h / 2, rimY = +(it.height || 2.82), type = F("basin");
        if (it.counterTop) {                                       // under-mount sink set into a separate countertop item
          const top = +it.counterTop, wallTap = it.tap === "wall", bw = Math.min(it.w - 0.15, 1.4) / 2, bd = Math.max(0.3, (it.h - (wallTap ? 0.2 : 0.5)) / 2), cz = b + (wallTap ? 0.1 : 0.4) + bd;
          if (it.bowl === "rect") {                                 // rectangular vessel sitting on the counter
            const vw = Math.min(it.w, 2.0), vd = Math.min(it.h - 0.15, 1.4), vh = 0.42, vz = b + 0.1 + vd / 2, t = 0.05;
            lbox(g, -vw / 2, vw / 2, top, top + 0.06, vz - vd / 2, vz + vd / 2, M.ceramic);
            lbox(g, -vw / 2, -vw / 2 + t, top, top + vh, vz - vd / 2, vz + vd / 2, M.ceramic); lbox(g, vw / 2 - t, vw / 2, top, top + vh, vz - vd / 2, vz + vd / 2, M.ceramic);
            lbox(g, -vw / 2, vw / 2, top, top + vh, vz - vd / 2, vz - vd / 2 + t, M.ceramic); lbox(g, -vw / 2, vw / 2, top, top + vh, vz + vd / 2 - t, vz + vd / 2, M.ceramic);
            const fl = mesh(new THREE.PlaneGeometry(vw - 2 * t, vd - 2 * t), new THREE.MeshStandardMaterial({ color: "#e4e6e5", roughness: 0.3 }), g); fl.rotation.x = -Math.PI / 2; fl.position.set(0, top + 0.065, vz);
            const dr = mesh(new THREE.CircleGeometry(0.05, 20), M.metal, g); dr.rotation.x = -Math.PI / 2; dr.position.set(0, top + 0.07, vz);
            const sy = top + vh + 0.3;
            if (wallTap) { lbox(g, -0.12, 0.12, sy - 0.12, sy + 0.28, b, b + 0.02, M.metal); lbox(g, -0.035, 0.035, sy, sy + 0.06, b, b + 0.5, M.metal);
              const h = mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.2, 16), M.metal, g); h.rotation.x = Math.PI / 2; h.position.set(0, sy + 0.18, b + 0.1); }
            else { lbox(g, -0.05, 0.05, top, sy + 0.06, vz + vd / 2 + 0.05, vz + vd / 2 + 0.15, M.metal); }
            return;
          }
          const rim = mesh(new THREE.CircleGeometry(0.5, 48), new THREE.MeshStandardMaterial({ color: "#d9dcdc", roughness: 0.35 }), g); rim.rotation.x = -Math.PI / 2; rim.scale.set(bw / 0.5, bd / 0.5, 1); rim.position.set(0, top + 0.004, cz);
          const inner = mesh(new THREE.CircleGeometry(0.5, 48), new THREE.MeshStandardMaterial({ color: "#b9bfc0", roughness: 0.3 }), g); inner.rotation.x = -Math.PI / 2; inner.scale.set(bw / 0.5 * 0.8, bd / 0.5 * 0.75, 1); inner.position.set(0, top + 0.006, cz);
          const dr = mesh(new THREE.CircleGeometry(0.05, 20), M.metal, g); dr.rotation.x = -Math.PI / 2; dr.position.set(0, top + 0.008, cz);
          if (wallTap) {                                            // spout out of the wall, mixer handle above it
            lbox(g, -0.12, 0.12, top + 0.5, top + 0.9, b, b + 0.02, M.metal);
            lbox(g, -0.035, 0.035, top + 0.62, top + 0.68, b, b + 0.55, M.metal);
            const h = mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.2, 16), M.metal, g); h.rotation.x = Math.PI / 2; h.position.set(0, top + 0.8, b + 0.1);
          } else { lbox(g, -0.05, 0.05, top, top + 0.55, b + 0.05, b + 0.25, M.metal); lbox(g, -0.05, 0.05, top + 0.47, top + 0.55, b + 0.05, cz - 0.15, M.metal); }
          return;
        }
        if (type === "counter") {                                 // wall-mounted slab, open below, basin on top
          const w = Math.max(it.w, 1.6), d = Math.max(it.h, 1.25), top = 2.75, bb = -it.h / 2;
          lbox(g, -w / 2, w / 2, top - 0.12, top, bb, bb + d + 0.03, M.counter);
          BUILD._bowl(g, F("bowl"), top, bb + d / 2 + 0.05, bb, w);
          return;
        }
        const top = mesh(new THREE.CylinderGeometry(0.72, 0.6, 0.55, 48), M.ceramic, g); top.scale.set(1.32 * k, 1, 0.95 * kd); top.position.set(0, rimY - 0.27, b + 0.75 * kd);
        const rim = mesh(new THREE.TorusGeometry(0.66, 0.06, 12, 48), M.ceramic, g); rim.rotation.x = Math.PI / 2; rim.scale.set(1.32 * k, 0.95 * kd, 1); rim.position.set(0, rimY, b + 0.75 * kd);
        const bw = mesh(new THREE.CircleGeometry(0.55, 40), new THREE.MeshStandardMaterial({ color: "#e9e9e6", roughness: 0.3 }), g); bw.rotation.x = -Math.PI / 2; bw.scale.set(1.25 * k, 0.9 * kd, 1); bw.position.set(0, rimY - 0.01, b + 0.8 * kd);
        if (type === "pedestal") { const col = mesh(new THREE.CylinderGeometry(0.22, 0.3, rimY - 0.5, 32), M.ceramic, g); col.scale.set(1.15, 1, 1); col.position.set(0, (rimY - 0.5) / 2, b + 0.5 * kd); }
        else { const tr = mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.9, 16), M.metal, g); tr.position.set(0, rimY - 0.9, b + 0.6 * kd); lbox(g, -0.04, 0.04, rimY - 1.35, rimY - 1.27, b, b + 0.6 * kd, M.metal); }
        lbox(g, -0.05, 0.05, rimY, rimY + 0.48, b + 0.05, b + 0.3, M.metal); lbox(g, -0.05, 0.05, rimY + 0.4, rimY + 0.48, b + 0.05, b + 0.3 + 0.25 * kd, M.metal);
      },
      // basin and tap sitting on a counter top at height top, centred at depth cz; b = back edge
      _bowl(g, type, top, cz, b, w) {
        const bw = Math.min(1.25, w * 0.6), tone = new THREE.MeshStandardMaterial({ color: "#e9e9e6", roughness: 0.3 });
        if (type === "under") {
          const s = mesh(new THREE.CircleGeometry(0.5, 40), tone, g); s.rotation.x = -Math.PI / 2; s.scale.set(Math.min(1.2, w / 2), 0.75, 1); s.position.set(0, top + 0.005, cz);
          lbox(g, -0.05, 0.05, top, top + 0.45, b + 0.05, b + 0.28, M.metal); lbox(g, -0.05, 0.05, top + 0.37, top + 0.45, b + 0.05, b + 0.5, M.metal);
          return;
        }
        const bh = 0.45;
        if (type === "rect") { lbox(g, -bw / 2, bw / 2, top, top + bh, cz - 0.55, cz + 0.55, M.ceramic); lbox(g, -bw / 2 + 0.07, bw / 2 - 0.07, top + bh, top + bh + 0.005, cz - 0.48, cz + 0.48, tone); }
        else { const sx = type === "oval" ? 1.35 : 1; const o = mesh(new THREE.CylinderGeometry(0.62, 0.45, bh, 48), M.ceramic, g); o.scale.set(sx * bw / 1.25, 1, 0.9); o.position.set(0, top + bh / 2, cz);
          const c = mesh(new THREE.CircleGeometry(0.54, 40), tone, g); c.rotation.x = -Math.PI / 2; c.scale.set(sx * bw / 1.25, 0.9, 1); c.position.set(0, top + bh + 0.005, cz); }
        lbox(g, -0.05, 0.05, top, top + bh + 0.55, b + 0.05, b + 0.25, M.metal); lbox(g, -0.05, 0.05, top + bh + 0.47, top + bh + 0.55, b + 0.05, cz - 0.25, M.metal);   // tall tap
      },
      vanity(it) {
        const g = placed(it), w = it.w, d = it.h, b = -d / 2, top = +(it.height || 2.85), type = F("bowl");
        lbox(g, -w / 2 + 0.05, w / 2 - 0.05, 0, 0.35, b, b + d - 0.1, M.dark);
        lbox(g, -w / 2, w / 2, 0.35, top - 0.1, b, b + d, M.cab); lbox(g, -w / 2 - 0.02, w / 2 + 0.02, top - 0.1, top, b, b + d + 0.03, M.counter);
        lbox(g, -0.005, 0.005, 0.45, top - 0.2, b + d, b + d + 0.01, M.dark);
        lbox(g, -0.14, -0.08, top - 0.45, top - 0.3, b + d, b + d + 0.05, M.metal); lbox(g, 0.08, 0.14, top - 0.45, top - 0.3, b + d, b + d + 0.05, M.metal);
        BUILD._bowl(g, type, top, b + d / 2 + 0.05, b, w);
      },
      litter(it) {
        // Covered cat litter box: tray, rounded hood, dark entrance on the front (+z local).
        const g = placed(it), w = it.w, d = it.h, b = -d / 2, ht = +(it.height || 1.33);
        const tray = new THREE.MeshStandardMaterial({ color: "#8f9aa3", roughness: 0.6 });
        const hood = new THREE.MeshStandardMaterial({ color: "#c9d3d8", roughness: 0.5 });
        lbox(g, -w / 2, w / 2, 0, ht * 0.35, b, b + d, tray);
        lbox(g, -w / 2 + 0.03, w / 2 - 0.03, ht * 0.35, ht * 0.9, b + 0.03, b + d - 0.03, hood);
        lbox(g, -w / 2 + 0.12, w / 2 - 0.12, ht * 0.9, ht, b + 0.12, b + d - 0.12, hood);
        const door = mesh(new THREE.CircleGeometry(Math.min(w, ht) * 0.28, 32), M.dark, g); door.position.set(0, ht * 0.55, b + d - 0.025);
      },
      countertop(it) {
        // Wall-supported stone slab, open underneath (e.g. room for a litter box).
        const g = placed(it), w = it.w, d = it.h, b = -d / 2, top = +(it.height || 2.85), c = it.chamfer, th = +(it.thick || 0.12);
        if (c && +c.x > 0 && +c.y > 0) {                          // diagonal corner cut, same convention as wet zones (plan x / plan y)
          const k = String(c.corner || "bottom-left"), a = Math.min(+c.x, w), bb = Math.min(+c.y, d), x0 = -w / 2, x1 = w / 2, z0 = -d / 2, z1 = d / 2;
          const P = [[x0, z0], [x1, z0], [x1, z1], [x0, z1]], ci = k.includes("top") ? (k.includes("right") ? 1 : 0) : (k.includes("right") ? 2 : 3);
          const [px, pz] = P[ci], sx = k.includes("right") ? -1 : 1, sz = k.includes("top") ? 1 : -1, A = [px + sx * a, pz], B = [px, pz + sz * bb];
          P.splice(ci, 1, ...(ci % 2 === 0 ? [B, A] : [A, B]));
          const sh = new THREE.Shape(P.map(([x, z]) => new THREE.Vector2(x, z)));
          const geo = new THREE.ExtrudeGeometry(sh, { depth: th, bevelEnabled: false }); geo.rotateX(Math.PI / 2); geo.translate(0, top, 0);
          mesh(geo, M.counter, g); return;
        }
        lbox(g, -w / 2, w / 2, top - th, top, b, b + d + 0.03, M.counter);
      },
      cabinet(it) {
        const g = placed(it), w = it.w, d = it.h, b = -d / 2, ht = +(it.height || 3.0);
        lbox(g, -w / 2, w / 2, 0, ht, b, b + d, M.cab);
        if (+it.doors === 1) { lbox(g, w / 2 - 0.15, w / 2 - 0.1, ht * 0.63, ht * 0.8, b + d, b + d + 0.06, M.metal); return; }   // single door
        lbox(g, -0.01, 0.01, 0.1, ht - 0.1, b + d, b + d + 0.01, M.dark);
        lbox(g, -0.15, -0.1, ht * 0.63, ht * 0.8, b + d, b + d + 0.06, M.metal); lbox(g, 0.1, 0.15, ht * 0.63, ht * 0.8, b + d, b + d + 0.06, M.metal);
      },
      glass(it) {
        const g = placed(it), w = it.w, top = +(it.height || 7.0), y0 = floorY(it.cx, it.cy);
        const p = new THREE.Mesh(new THREE.BoxGeometry(w, top - y0, 0.04), M.glass); p.position.set(0, (top + y0) / 2, 0); g.add(p);
        lbox(g, -w / 2, w / 2, y0, y0 + 0.05, -0.05, 0.05, M.metal);
      },
      halfwall(it) {
        const g = placed(it), w = it.w, d = it.h, wallH = +(it.wallH || 3.5), top = +(it.height || 7.0);
        const hw = lbox(g, -w / 2, w / 2, 0, wallH, -d / 2, d / 2); model.tiled.push({ mesh: hw, w, h: wallH, ox: 0, oy: 0, role: "wall", box: true });
        lbox(g, -w / 2, w / 2, wallH, wallH + 0.06, -d / 2 - 0.025, d / 2 + 0.025, M.coping);
        if (it.glass === false) return;                              // half wall only, no glass above
        const p = new THREE.Mesh(new THREE.BoxGeometry(w, top - wallH - 0.06, 0.04), M.glass); p.position.set(0, (top + wallH + 0.06) / 2, 0); g.add(p);
      },
      glassdoor(it) {                                              // hinged glass shower door, drawn closed: frameless panel, hinges and a pull handle
        const g = placed(it), w = it.w, top = +(it.height || 7.0), y0 = floorY(it.cx, it.cy) + 0.04, hx = it.hinge === "left" ? -w / 2 : w / 2, k = hx > 0 ? -1 : 1;
        const p = new THREE.Mesh(new THREE.BoxGeometry(w - 0.04, top - y0, 0.03), M.glass); p.position.set(0, (top + y0) / 2, 0); g.add(p);
        for (const z of [y0 + 0.8, top - 0.8]) lbox(g, hx + k * 0.02, hx + k * 0.22, z - 0.12, z + 0.12, -0.04, 0.04, M.metal);
        const px = hx + k * (w - 0.25); lbox(g, px - 0.02, px + 0.02, 3.0, 4.5, -0.12, -0.08, M.metal); lbox(g, px - 0.02, px + 0.02, 3.0, 4.5, 0.08, 0.12, M.metal);
      },
      ledge(it) {                                                   // tiled wall ledge (shower shelf): tiled slab with a stone top; height = top
        const g = onWall(it), w = it.w, d = Math.max(0.25, it.h), top = +(it.height || 4.25), th = +(it.thick || 0.3);
        const b = lbox(g, -w / 2, w / 2, top - th, top, 0, d); model.tiled.push({ mesh: b, w, h: th, ox: 0, oy: 0, role: "swall", box: true });   // top tiled too
      },
      bench(it) {
        // Built-in tiled bench: tiled body with a stone top.
        const g = placed(it), w = it.w, d = it.h, top = +(it.height || 1.5);
        if (it.open) {                                              // floating tiled slab, open underneath (fixed into the wall behind)
          const th = +(it.thick || 0.25), s = lbox(g, -w / 2, w / 2, top - th, top, -d / 2, d / 2);
          model.tiled.push({ mesh: s, w, h: th, ox: 0, oy: 0, role: "swall", box: true }); return;
        }
        const b = lbox(g, -w / 2, w / 2, 0, top - 0.06, -d / 2, d / 2); model.tiled.push({ mesh: b, w, h: top - 0.06, ox: 0, oy: 0, role: "wall", box: true });
        lbox(g, -w / 2, w / 2, top - 0.06, top, -d / 2 - 0.03, d / 2 + 0.03, M.coping);
      },
      geyser(it) {
        const r = Math.min(it.w, it.h) / 2 * 0.92, y = +(it.height || 6.75), h = 1.7;
        const c = mesh(new THREE.CylinderGeometry(r, r, h, 40), M.white); c.position.set(it.cx, y + h / 2, it.cy);
        const cap = mesh(new THREE.SphereGeometry(r, 32, 12, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), M.white); cap.position.set(it.cx, y, it.cy);
      },
      mirror(it) {
        const g = onWall(it), sz = F("mirror"), top = +(it.height || 5.9);
        const S = { s: [1.5, 2], m: [2, 2.5], l: [2.5, 3], wide: [3.5, 3], round: [2, 2], roundl: [2.5, 2.5] }[sz];
        const w = S ? S[0] : it.w, y1 = S ? Math.max(top, 6.2) : top, y0 = S ? y1 - S[1] : +(it.bottom || 3.6);
        if (it.cabinet) {                                           // slim mirrored medicine cabinet: box on the wall, mirror door on its face
          const dep = +it.cabinet, cw = S ? w : it.w;
          lbox(g, -cw / 2, cw / 2, y0, y1, 0, dep, M.cab);
          const p = new THREE.Mesh(new THREE.PlaneGeometry(cw - 0.04, y1 - y0 - 0.04), M.mirror); p.position.set(0, (y0 + y1) / 2, dep + 0.006); g.add(p);
          return;
        }
        if (sz.startsWith("round")) {
          const p = new THREE.Mesh(new THREE.CircleGeometry(w / 2, 48), M.mirror); p.position.set(0, (y0 + y1) / 2, 0.03); g.add(p);
          const r = mesh(new THREE.TorusGeometry(w / 2, 0.025, 8, 64), M.metal, g); r.position.set(0, (y0 + y1) / 2, 0.03);
        } else { const p = new THREE.Mesh(new THREE.PlaneGeometry(w, y1 - y0), M.mirror); p.position.set(0, (y0 + y1) / 2, 0.03); g.add(p); }
      },
      mixer(it) {
        const g = onWall(it), y = +(it.height || 3.6);
        if (it.exposed) {                                           // exposed wall mixer: bar body, two levers, spout below, hose outlet on top
          const bd = mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.62, 20), M.metal, g); bd.rotation.z = Math.PI / 2; bd.position.set(0, y, 0.2);
          for (const x of [-0.25, 0.25]) { lbox(g, x - 0.03, x + 0.03, y - 0.03, y + 0.03, 0, 0.2, M.metal); lbox(g, x - 0.02, x + 0.02, y + 0.05, y + 0.25, 0.17, 0.23, M.metal); }
          lbox(g, -0.05, 0.05, y - 0.06, y + 0.03, 0.2, 0.5, M.metal); lbox(g, -0.05, 0.05, y - 0.16, y - 0.06, 0.42, 0.5, M.metal);
          const up = mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.15, 12), M.metal, g); up.position.set(0.12, y + 0.15, 0.2);
          return;
        }
        const d = mesh(new THREE.CylinderGeometry(0.25, 0.25, 0.04, 32), M.metal, g); d.rotation.x = Math.PI / 2; d.position.set(0, y, 0.02);
        lbox(g, -0.05, 0.05, y - 0.05, y + 0.05, 0.02, 0.25, M.metal);
        if (it.spout) {                                             // low bath spout for filling a bucket (it.spout = height)
          const ys = +it.spout; lbox(g, -0.08, 0.08, ys - 0.05, ys + 0.05, 0, 0.32, M.metal); lbox(g, -0.08, 0.08, ys - 0.1, ys - 0.05, 0.24, 0.32, M.metal);
        }
        const zn = zoneAt(it.cx, it.cy);                             // overhead shower above the mixer, unless the zone has its own rain head
        if (it.head !== false && zn && !items.some((o) => o.t === "rainhead" && inRect(o.cx, o.cy, zn, 0.05))) {
          lbox(g, -0.05, 0.05, 6.95, 7.05, 0, 1.1, M.metal);
          const hd = mesh(new THREE.CylinderGeometry(0.35, 0.35, 0.05, 32), M.metal, g); hd.position.set(0, 6.92, 1.1);
        }
      },
      rainhead(it) {
        const g = onWall(it), d = Math.max(0.5, g.dist), y = +(it.height || 6.92);
        lbox(g, -0.05, 0.05, y + 0.03, y + 0.13, 0, d, M.metal);
        const hd = mesh(new THREE.CylinderGeometry(it.w / 2, it.w / 2, 0.05, 32), M.metal, g); hd.position.set(0, y, d);
      },
      rail(it) {
        const g = onWall(it), y0 = +(it.bottom || 3.0), y1 = +(it.height || 5.6);
        lbox(g, -0.03, 0.03, y0, y1, 0, 0.06, M.metal);
        const hs = mesh(new THREE.CylinderGeometry(0.1, 0.06, 0.45, 16), M.metal, g); hs.position.set(0, y1 - 0.3, 0.09); hs.rotation.z = 0.25;
      },
      hf(it) {
        const g = onWall(it), y = +(it.height || 2.7);
        lbox(g, -0.05, 0.05, y - 0.1, y + 0.1, 0, 0.12, M.metal);
        const n = mesh(new THREE.CylinderGeometry(0.05, 0.06, 0.4, 12), M.metal, g); n.position.set(0, y - 0.15, 0.18);
      },
      plug(it) {
        const g = onWall(it), w = Math.max(0.3, it.w), y = +(it.height || 4.0);
        lbox(g, -w / 2, w / 2, y, y + 0.35, 0, 0.1); lbox(g, -w / 2 + 0.08, w / 2 - 0.08, y + 0.08, y + 0.27, 0.1, 0.11, M.dark);
      },
      shelf(it) {                                                   // plain wall shelf (wood); height = top of the shelf
        const g = placed(it), w = it.w, d = it.h, b = -d / 2, y = +(it.height || 4.0);
        lbox(g, -w / 2, w / 2, y - 0.1, y, b, b + d, new THREE.MeshStandardMaterial({ color: "#a8784f", roughness: 0.6 }));
      },
      rack(it) {
        const g = onWall(it), w = it.w, y = +(it.height || 5.9);
        if (it.hooks) {                                             // row of single robe hooks
          const n = +it.hooks;
          for (let i = 0; i < n; i++) {
            const x = n > 1 ? -w / 2 + 0.1 + i * (w - 0.2) / (n - 1) : 0;
            const p = mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.03, 20), M.metal, g); p.rotation.x = Math.PI / 2; p.position.set(x, y, 0.015);
            const a = mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.16, 12), M.metal, g); a.rotation.x = Math.PI / 2 - 0.5; a.position.set(x, y + 0.035, 0.09);
            const k = mesh(new THREE.SphereGeometry(0.035, 12, 10), M.metal, g); k.position.set(x, y + 0.075, 0.16);
          }
          return;
        }
        if (it.ring) {                                              // towel ring: round wall plate, short arm, ring hanging below
          const p = mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.04, 24), M.metal, g); p.rotation.x = Math.PI / 2; p.position.set(0, y, 0.02);
          const a = mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.14, 12), M.metal, g); a.rotation.x = Math.PI / 2; a.position.set(0, y, 0.1);
          const r = mesh(new THREE.TorusGeometry(0.26, 0.022, 10, 48), M.metal, g); r.position.set(0, y - 0.26, 0.17);
          return;
        }
        if (it.rod) {                                               // single towel rod on two wall posts
          for (const x of [-w / 2 + 0.05, w / 2 - 0.05]) { const p = mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.25, 16), M.metal, g); p.rotation.x = Math.PI / 2; p.position.set(x, y, 0.125); }
          const r = mesh(new THREE.CylinderGeometry(0.035, 0.035, w, 16), M.metal, g); r.rotation.z = Math.PI / 2; r.position.set(0, y, 0.25);
          return;
        }
        lbox(g, -w / 2, -w / 2 + 0.05, y, y + 0.05, 0, 0.32, M.metal); lbox(g, w / 2 - 0.05, w / 2, y, y + 0.05, 0, 0.32, M.metal);
        for (const z of [0.12, 0.2, 0.28]) lbox(g, -w / 2, w / 2, y + 0.05, y + 0.09, z, z + 0.04, M.metal);
      },
      niche(it) {
        const g = onWall(it), w = it.w, y0 = +(it.bottom || 3.5), y1 = +(it.height || 4.75);
        if (it.tiled) {                                             // recessed look, lined with the shower-wall tile: back, sill, head and sides
          const T = (x0, x1, a, b, z0, z1, tw, th) => model.tiled.push({ mesh: lbox(g, x0, x1, a, b, z0, z1), w: tw, h: th, ox: 0, oy: 0, role: "swall", box: true });
          const D = -0.3;                                           // 3.5" deep into the wall
          T(-w / 2, w / 2, y0, y1, D - 0.02, D, w, y1 - y0);
          T(-w / 2, w / 2, y0 - 0.03, y0, D, 0.005, w, 0.3); T(-w / 2, w / 2, y1, y1 + 0.03, D, 0, w, 0.3);
          T(-w / 2 - 0.03, -w / 2, y0, y1, D, 0, 0.3, y1 - y0); T(w / 2, w / 2 + 0.03, y0, y1, D, 0, 0.3, y1 - y0);
          for (let i = 1; i <= (+it.shelves || 0); i++) { const ym = y0 + (y1 - y0) * i / (+it.shelves + 1); T(-w / 2, w / 2, ym - 0.025, ym + 0.025, D, 0, w, 0.3); }   // tiled shelves inside
        } else {
        const p = new THREE.Mesh(new THREE.PlaneGeometry(w, y1 - y0), new THREE.MeshStandardMaterial({ color: "#cfc8bf", roughness: 0.8 })); p.position.set(0, (y0 + y1) / 2, 0.006); g.add(p);
        lbox(g, -w / 2, w / 2, y0 - 0.04, y0, 0, 0.06, M.marble); lbox(g, -w / 2, w / 2, y1, y1 + 0.04, 0, 0.04, M.marble);
        lbox(g, -w / 2 - 0.04, -w / 2, y0, y1, 0, 0.04, M.marble); lbox(g, w / 2, w / 2 + 0.04, y0, y1, 0, 0.04, M.marble);
        }
      },
      drain(it) {
        const d = mesh(new THREE.CylinderGeometry(Math.min(it.w, it.h) / 2, Math.min(it.w, it.h) / 2, 0.02, 24), M.dark); d.position.set(it.cx, floorY(it.cx, it.cy) + 0.01, it.cy);
      },
      linear(it) {
        const g = placed(it), y = floorY(it.cx, it.cy); lbox(g, -it.w / 2, it.w / 2, y, y + 0.012, -it.h / 3, it.h / 3, M.dark);
      },
      curtain(it) {
        const grp = model.toggles.curtain || (model.toggles.curtain = Object.assign(new THREE.Group(), { label: "Curtain" }));
        if (!grp.parent) { root.add(grp); grp.visible = false; }
        if (it.opt) grp.visible = true;                            // a curtain chosen as an add-on is shown straight away
        const g = placed(it); root.remove(g); grp.add(g);
        const y = +(it.height || 7.7);
        const tr = new THREE.Mesh(new THREE.BoxGeometry(it.w, 0.06, 0.06), M.metal); tr.position.set(0, y, 0); g.add(tr);
        const c = new THREE.Mesh(new THREE.PlaneGeometry(it.join ? it.w : it.w - 0.1, y - 0.3), M.fabric); c.position.set(0, (y - 0.3) / 2 + 0.25, 0); g.add(c);   // join: one piece of a curved track, so no gaps between pieces
      },
      exhaust(it) {
        const g = onWall(it), w = Math.max(0.6, it.w), y = +(it.height || 8.0);
        lbox(g, -w / 2, w / 2, y - w / 2, y + w / 2, 0, 0.12);
        const ring = mesh(new THREE.TorusGeometry(w * 0.33, 0.04, 8, 40), M.dark, g); ring.position.set(0, y, 0.13);
        for (let i = 0; i < 5; i++) { const b = new THREE.Mesh(new THREE.BoxGeometry(0.08, w * 0.28, 0.02), M.dark); b.position.set(0, y, 0.14); b.rotation.z = i * Math.PI * 2 / 5; b.translateY(w * 0.15); g.add(b); }
      },
      cshelf(it) {                                                  // corner shelves: triangles in the corner at (cx,cy); it.sx/it.sy = which way the walls run
        const L = it.w, sx = it.sx || 1, sy = it.sy || 1, top = +(it.height || 5.0), n = it.tiers || 3;
        const sh = new THREE.Shape(); sh.moveTo(0, 0); sh.lineTo(L * sx, 0); sh.lineTo(0, L * sy); sh.lineTo(0, 0);
        const geo = new THREE.ExtrudeGeometry(sh, { depth: 0.05, bevelEnabled: false });
        const mat = (M.marble || M.white).clone(); mat.side = THREE.DoubleSide;
        for (let i = 0; i < n; i++) { const m = mesh(geo, mat); m.rotation.x = Math.PI / 2; m.position.set(it.cx, top - i * 1.0, it.cy); }
      },
      caddy(it) {                                                   // wall-mounted metal basket shelves, tiers 1 ft apart; height = top tier
        const g = onWall(it), w = it.w, d = Math.max(0.3, it.h), top = +(it.height || 4.8), n = it.tiers || 2;
        for (let i = 0; i < n; i++) {
          const y = top - i * 1.0;
          lbox(g, -w / 2, w / 2, y, y + 0.03, 0, d, M.metal);
          lbox(g, -w / 2, w / 2, y + 0.03, y + 0.2, d - 0.03, d, M.metal);
          lbox(g, -w / 2, -w / 2 + 0.03, y + 0.03, y + 0.2, 0, d, M.metal); lbox(g, w / 2 - 0.03, w / 2, y + 0.03, y + 0.2, 0, d, M.metal);
        }
      },
      art(it) {                                                     // framed artwork on a wall; height = top of the frame, it.tall = frame height
        const g = onWall(it), w = it.w, y1 = +(it.height || 6.0), hh = +(it.tall || 2.0), y0 = y1 - hh, f = 0.1;
        const fr = new THREE.MeshStandardMaterial({ color: "#3a2c22", roughness: 0.6 });
        lbox(g, -w / 2, w / 2, y0, y0 + f, 0, 0.08, fr); lbox(g, -w / 2, w / 2, y1 - f, y1, 0, 0.08, fr);
        lbox(g, -w / 2, -w / 2 + f, y0, y1, 0, 0.08, fr); lbox(g, w / 2 - f, w / 2, y0, y1, 0, 0.08, fr);
        const cv = document.createElement("canvas"); cv.width = 128; cv.height = 160; const c = cv.getContext("2d");
        c.fillStyle = "#f4ede2"; c.fillRect(0, 0, 128, 160);
        c.fillStyle = "#d98b6a"; c.beginPath(); c.arc(50, 62, 30, 0, 7); c.fill();
        c.fillStyle = "#6f8f86"; c.fillRect(20, 95, 88, 40); c.fillStyle = "#e3b65b"; c.beginPath(); c.arc(88, 108, 16, 0, 7); c.fill();
        const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace;
        const p = new THREE.Mesh(new THREE.PlaneGeometry(w - 2 * f, hh - 2 * f), new THREE.MeshStandardMaterial({ map: t, roughness: 0.8 }));
        p.position.set(0, (y0 + y1) / 2, 0.04); g.add(p);
      },
      paper(it) {                                                   // toilet paper holder
        const g = onWall(it), y = +(it.height || 2.2);
        lbox(g, -0.2, 0.2, y + 0.12, y + 0.16, 0, 0.3, M.metal);
        const r = mesh(new THREE.CylinderGeometry(0.19, 0.19, 0.36, 24), M.white, g); r.rotation.z = Math.PI / 2; r.position.set(0, y, 0.24);
      },
      valve(it) {
        const g = onWall(it), y = +(it.height || 0.6);
        const v = mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.2, 12), M.metal, g); v.rotation.x = Math.PI / 2; v.position.set(0, y, 0.1);
        lbox(g, -0.06, 0.06, y + 0.04, y + 0.08, 0.12, 0.16, M.metal);
      },
      lightbar(it) {                                                // LED light by the mirror; height = centre. it.lamp = option group that switches it (off / neutral / warm)
        const g = onWall(it), y = +(it.height || 6.75), w = it.w, st = lampState(it), dark = it.dark || st === "off", warm = it.warm || st === "warm";
        const z0 = +(it.stand || 0), gm = warm ? WARM : COOL, col = warm ? "#ffd6a0" : "#fff2dc", P = +it.power || 28;
        if (it.halo) {                                              // backlit: light strip hidden behind the edge of the mirror cabinet, washing the wall
          const y0 = +it.bottom, y1 = +it.top, e = 0.05; if (dark) return;
          glow(g, -w / 2 - e, w / 2 + e, y1, y1 + 0.02, 0.005, 0.02, gm); glow(g, -w / 2 - e, w / 2 + e, y0 - 0.02, y0, 0.005, 0.02, gm);
          glow(g, -w / 2 - e, -w / 2, y0, y1, 0.005, 0.02, gm); glow(g, w / 2, w / 2 + e, y0, y1, 0.005, 0.02, gm);
          lampsAlong(g, w, y1 + 0.25, 0.15, col, P * 0.3); lampsAlong(g, w, y0 - 0.25, 0.15, col, P * 0.3);
          for (const sx of [-1, 1]) { const q = new THREE.PointLight(col, P * 0.08, 8, 1.6); q.position.set(sx * (w / 2 + 0.25), (y0 + y1) / 2, 0.2); toRoot(g, q); }
          return;
        }
        if (it.vertical) {                                          // upright strip, it.len = its length
          const w = +it.len || it.w;
          lbox(g, -0.06, 0.06, y - w / 2, y + w / 2, z0, z0 + 0.06, M.metal);
          if (dark) return;
          glow(g, -0.045, 0.045, y - w / 2 + 0.03, y + w / 2 - 0.03, z0 + 0.06, z0 + 0.075, gm);
          for (let i = 0; i < 2; i++) { const q = new THREE.PointLight(col, P * 0.2, 10, 1.6); q.position.set(0, y - w / 4 + i * w / 2, z0 + 0.4); toRoot(g, q); }
          return;
        }
        const d = 0.13;
        lbox(g, -w / 2, w / 2, y - 0.06, y + 0.06, z0, z0 + d, M.metal);
        if (dark) { lbox(g, -w / 2 + 0.03, w / 2 - 0.03, y - 0.07, y - 0.055, z0 + 0.02, z0 + d - 0.01, M.white); return; }   // switched off: plain diffuser
        glow(g, -w / 2 + 0.03, w / 2 - 0.03, y - 0.07, y - 0.055, z0 + 0.02, z0 + d - 0.01, gm);
        lampsAlong(g, w, y - 0.3, z0 + 0.5, col, P);
      },
      ledstrip(it) {                                                // hidden LED strip: under a counter or shelf, in a niche top, or as a toe-kick; height = strip level
        const y = +(it.height || 2.3), w = it.w;
        const g = it.onwall ? onWall(it) : placed(it), z = it.onwall ? -(+it.recess || 0) / 2 - 0.02 : 0;
        glow(g, -w / 2, w / 2, y - 0.015, y, z - 0.03, z + 0.03, WARM);
        lampsAlong(g, w, y - (+it.drop || 0.25), z + (it.onwall ? 0.05 : 0), "#ffc98a", +it.power || 3);
      },
      sconce(it) {                                                  // small warm wall light; height = centre
        const g = onWall(it), y = +(it.height || 5.5);
        lbox(g, -0.12, 0.12, y - 0.2, y + 0.2, 0, 0.03, M.metal);
        const sh = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.5, 24, 1, true, -Math.PI / 2, Math.PI), new THREE.MeshBasicMaterial({ color: "#ffe2b8", side: THREE.DoubleSide }));
        sh.position.set(0, y, 0.03); g.add(sh);
        lampsAlong(g, 0.01, y, 0.3, "#ffc98a", 3.2);
      },
      strip(it) {                                                   // accent tile strip on a wall, floor up to its height
        const g = onWall(it), w = it.w, y1 = +(it.height || 7.0);
        if (!M.strip) { const c = document.createElement("canvas"); c.width = c.height = 256; const x = c.getContext("2d"); x.fillStyle = "#6d6d6d"; x.fillRect(0, 0, 256, 256);
          for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) { const v = 22 + Math.random() * 18; x.fillStyle = `rgb(${v},${v},${v + 2})`; x.fillRect(i * 32 + 1.5, j * 32 + 1.5, 29, 29); }
          const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; M.strip = { tex: t }; }
        const tex = M.strip.tex.clone(); tex.repeat.set(w / (8 / 12), y1 / (8 / 12));          // 1" mosaic, 8 per 8"
        const p = new THREE.Mesh(new THREE.PlaneGeometry(w, y1), new THREE.MeshPhysicalMaterial({ map: tex, roughness: 0.25, clearcoat: 0.6 })); p.position.set(0, y1 / 2, 0.006); p.receiveShadow = true; g.add(p);
      },
      shower() {}, wetzone() {}, bump() {}, label() {},
    };
    // light fittings: the glowing part and its light go in the "Lights" toggle; the fitting body stays
    const WARM = new THREE.MeshBasicMaterial({ color: "#ffdcae" }), COOL = new THREE.MeshBasicMaterial({ color: "#fffaf2" });
    function lampGroup() { return model.toggles.lamps || (model.toggles.lamps = Object.assign(new THREE.Group(), { label: "Lights" })); }
    const LAMP_X = 1.8;                                               // overall brightness of the fittings (Nidhi: brighter)
    function toRoot(g, obj) { if (obj.isPointLight) obj.intensity *= LAMP_X; const lg = lampGroup(); if (!lg.parent) root.add(lg); toGroup(g, obj, lg); }
    function glow(g, x0, x1, y0, y1, z0, z1, mat) { const m = new THREE.Mesh(new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0), mat); m.position.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2); toRoot(g, m); }
    function lampState(it) { if (!it.lamp) return ""; const gs = RENO.addonGroups(layout), gr = gs.find((x) => x.id === it.lamp); return gr ? RENO.addonPick(gr, opts.addons || {}, gs) : ""; }
    function lampsAlong(g, w, y, z, color, power) {
      const n = Math.max(1, Math.round(w / 0.9));
      for (let i = 0; i < n; i++) { const p = new THREE.PointLight(color, power / n, 11, 1.6); p.position.set(-w / 2 + w * (i + 0.5) / n, y, z); toRoot(g, p); }
    }
    for (const it of items) {
      const f = BUILD[it.t];
      if (f) f(it);
      else { model.unknown.push(it.t); const g = placed(it); lbox(g, -it.w / 2, it.w / 2, 0, +(it.height || 2.5), -it.h / 2, it.h / 2); }
    }

    // ---------- lights ----------
    root.add(new THREE.HemisphereLight("#ffffff", "#cfc8bf", 0.12));
    day.add(new THREE.HemisphereLight("#ffffff", "#cfc8bf", 0.69));
    const sun = new THREE.DirectionalLight("#fff4e6", 0.7);
    if (wins[0]) { const w = WALL[wins[0].wall], u = +wins[0].x + +wins[0].w / 2; sun.position.set(w.p0[0] + w.dir[0] * u - w.n[0] * 6, 7.5, w.p0[1] + w.dir[1] * u - w.n[1] * 6); }
    else sun.position.set(W / 2 - 2, 14, L / 2 - 3);
    sun.target.position.set(W / 2, 0, L / 2 + 1); day.add(sun.target);
    sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); Object.assign(sun.shadow.camera, { left: -10, right: 10, top: 10, bottom: -10, near: 0.5, far: 40 }); sun.shadow.bias = -0.0008; sun.shadow.radius = 6;
    day.add(sun);
    const noCeil = layout.room.ceilingLights === false;               // no ceiling fittings: the fill light stays, the discs go
    const nx = Math.max(1, Math.round(W / 3.2)), nz = Math.max(1, Math.round(L / 3.2)), n = nx * nz;
    let k = 0;
    for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
      const x = W * (i + 0.5) / nx + (nz > 1 ? (j % 2 ? 0.4 : -0.4) : 0), z = L * (j + 0.5) / nz;
      const p = new THREE.PointLight("#fff1e0", 18 / n, 14, 1.6); p.position.set(x, H - 0.3, z);
      if (k++ < 3) { p.castShadow = true; p.shadow.mapSize.set(1024, 1024); p.shadow.bias = -0.002; p.shadow.radius = 8; }
      day.add(p);
      if (!noCeil) { const disc = new THREE.Mesh(new THREE.CircleGeometry(0.22, 24), new THREE.MeshBasicMaterial({ color: "#fffaf0" })); disc.rotation.x = Math.PI / 2; disc.position.set(x, H - 0.01, z); root.add(disc); }
    }

    // ---------- camera views generated from the plan ----------
    const s = Math.max(W, L) / 8;
    const V = model.views;
    V.middle = { label: "Stand in the middle (drag to look around)", pos: [W / 2, 5.33, L / 2], look: [W / 2, 4.9, 0], fov: 60, fp: true };
    V.dollhouse = { label: "Overview", pos: [W / 2 - 1.5 * s, 19 * s, L + 6.5 * s], look: [W / 2, 1.5, L / 2 - 0.5], fov: 45 };
    if (door) {
      const w = WALL[door.wall], u = +door.x + +door.w / 2, px = w.p0[0] + w.dir[0] * u + w.n[0] * 0.15, pz = w.p0[1] + w.dir[1] * u + w.n[1] * 0.15;
      const fx = W / 2 + (W / 2 - px) * 0.5, fz = L / 2 + (L / 2 - pz) * 0.85;
      V.door = { label: "From the door", pos: [px, 5.3, pz], look: [fx, 3.2, fz], fov: 78 };
    }
    const far = (x, z, dx, dz) => { let t = 0; while (t < 30 && x + dx * (t + 0.1) > 0.4 && x + dx * (t + 0.1) < W - 0.4 && z + dz * (t + 0.1) > 0.4 && z + dz * (t + 0.1) < L - 0.4) t += 0.1; return [x + dx * t, z + dz * t]; };
    const wc = items.find((it) => it.t === "wc");
    if (wc) { const a = deg(wc) * Math.PI / 180, [x, z] = far(wc.cx, wc.cy, -Math.sin(a), Math.cos(a)); V.wc = { label: "Toward the WC", pos: [x, 5.4, z], look: [wc.cx, 2.0, wc.cy], fov: 75 }; }
    if (zones[0]) {
      const z = zones[0], cx = (z.x0 + z.x1) / 2, cz = (z.z0 + z.z1) / 2;
      const corners = [[0.6, 0.6], [W - 0.6, 0.6], [0.6, L - 0.6], [W - 0.6, L - 0.6]].filter(([x, zz]) => !inRect(x, zz, z) && !bumps.some((b) => inRect(x, zz, b)));
      corners.sort((p, q) => Math.hypot(q[0] - cx, q[1] - cz) - Math.hypot(p[0] - cx, p[1] - cz));
      if (corners[0]) V.shower = { label: "Into the shower", pos: [corners[0][0], 5.4, corners[0][1]], look: [cx, 2.6, cz], fov: 72 };
    }
    V.top = { label: "Top view", pos: [W / 2, 22 * s, L / 2 + 0.01], look: [W / 2, 0, L / 2], fov: 35 };

    model.dispose = function () {
      root.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material) { for (const m of [].concat(o.material)) { if (m.map) m.map.dispose(); if (m.bumpMap) m.bumpMap.dispose(); m.dispose(); } } });
    };
    return model;
  };
})();
