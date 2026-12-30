/*
 * 第 1 關各物件的立體像素形狀，用幾何零件堆出來。配色沿用 pixel-art.js、stage-art.js 現有的角色顏色。
 * 座標：x 角色面向鏡頭時的畫面右邊、y 正前方、z 往上；後面的零件蓋掉前面的。
 * 玩家、刀怪、矛怪、障礙物、花草改自 workspace 的 v2 小樣；其餘怪物和頭目是照原本平面圖的特徵新做的。
 */
(function (global) {
  'use strict';

  const PGS = (global.PGS = global.PGS || {});
  const S = PGS.SpriteBake;
  const C = (rgb, opt) => S.color(rgb[0], rgb[1], rgb[2], opt);
  const abs = Math.abs;
  const hash = (a, b, c) => {
    let n = (Math.imul(Math.floor(a) + 101, 374761393) + Math.imul(Math.floor(b) + 57, 668265263) + Math.imul(Math.floor(c) + 13, 1440662683)) | 0;
    n = Math.imul(n ^ (n >>> 13), 1274126177);
    return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
  };

  /* ---------- 零件 ---------- */
  function Parts() {
    const list = [];
    const api = {
      list,
      add(box, test, erase) { list.push({ box, test, erase }); return api; },
      // 圓角體：p=2 是橢球，越大越方
      ball(c, r, col, p = 2) {
        return api.add([c[0] - r[0], c[0] + r[0], c[1] - r[1], c[1] + r[1], c[2] - r[2], c[2] + r[2]], (x, y, z, t) =>
          (abs(x - c[0]) / Math.max(r[0], t)) ** p + (abs(y - c[1]) / Math.max(r[1], t)) ** p + (abs(z - c[2]) / Math.max(r[2], t)) ** p <= 1 ? col : null);
      },
      box(x0, x1, y0, y1, z0, z1, col) {
        const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, cz = (z0 + z1) / 2, hx = (x1 - x0) / 2, hy = (y1 - y0) / 2, hz = (z1 - z0) / 2;
        return api.add([x0, x1, y0, y1, z0, z1], (x, y, z, t) => abs(x - cx) <= Math.max(hx, t) && abs(y - cy) <= Math.max(hy, t) && abs(z - cz) <= Math.max(hz, t) ? col : null);
      },
      // 兩頭圓的棒子
      cap(a, b, r, col) {
        const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
        const len = d[0] * d[0] + d[1] * d[1] + d[2] * d[2] || 1;
        return api.add([0, 1, 2].flatMap((i) => [Math.min(a[i], b[i]) - r, Math.max(a[i], b[i]) + r]), (x, y, z, t) => {
          const k = Math.max(0, Math.min(1, ((x - a[0]) * d[0] + (y - a[1]) * d[1] + (z - a[2]) * d[2]) / len));
          return Math.hypot(x - a[0] - d[0] * k, y - a[1] - d[1] * k, z - a[2] - d[2] * k) <= Math.max(r, t * 1.2) ? col : null;
        });
      },
      fn(box, test) { return api.add(box, test); },
      erase(x0, x1, y0, y1, z0, z1) { return api.add([x0, x1, y0, y1, z0, z1], (x, y, z) => x >= x0 && x <= x1 && y >= y0 && y <= y1 && z >= z0 && z <= z1, true); },
    };
    return api;
  }

  const ramp = (r, g, b) => S.rampOf([r, g, b]);
  const SWING = [0, 1, 0, -1, 0]; // 第 0 格站著；1～4 一個走路循環
  const LIFT = [0, 0, 1, 0, -1];

  /* ---------- 玩家 ---------- */
  const coatR = ramp(66, 132, 184), skinR = ramp(236, 194, 158), visorR = ramp(112, 236, 255), steelR = ramp(140, 152, 168);
  const packR = ramp(176, 112, 56); // 背包用暖棕色，從背面、側面一眼分得出身體和裝備
  const P = {
    coat1: C(coatR[1]), coat2: C(coatR[2]), coat3: C(coatR[3]), coat4: C(coatR[4]),
    scarf: C(skinR[3]), scarf2: C(skinR[2]), skin: C(skinR[3]),
    visor: C(visorR[4], { glow: true, pri: true }), visor2: C(visorR[2], { glow: true, pri: true }), shine: C([246, 255, 255], { glow: true, pri: true }),
    leg: C(steelR[2]), boot: C(steelR[0]), sole: C([44, 40, 58]), gun: C(steelR[3]), gun2: C(steelR[1]), buckle: C([255, 214, 92], { pri: true }),
    pack1: C(packR[1]), pack2: C(packR[3]), pack3: C(packR[4]), seam: C([36, 30, 52]), stripe: C([240, 248, 255], { pri: true }),
  };

  function playerParts(m, f) {
    const ox = 0, oy = 0, oz = 0;
    const s = SWING[f], lf = LIFT[f];
    const b = (c, r, col, p) => m.ball([c[0] + ox, c[1] + oy, c[2] + oz], r, col, p);
    const x = (x0, x1, y0, y1, z0, z1, col) => m.box(x0 + ox, x1 + ox, y0 + oy, y1 + oy, z0 + oz, z1 + oz, col);
    const c = (a, d, r, col) => m.cap([a[0] + ox, a[1] + oy, a[2] + oz], [d[0] + ox, d[1] + oy, d[2] + oz], r, col);
    {
      for (const side of [-1, 1]) {
        const fy = s * side * 5.5, up = lf * side > 0 ? 2.5 : 0;
        c([4.4 * side, 0, 14], [4.8 * side, fy, 5 + up], 2.9, P.leg);
        b([5 * side, fy + 1.4, 3 + up], [3.3, 4.8, 3], P.boot, 4);
        x(5 * side - 3.3, 5 * side + 3.3, fy - 3, fy + 6, up, 1.4 + up, P.sole);
      }
      b([0, 0, 15], [8.6, 7, 3.4], P.coat2, 4);
    }
    b([0, 0, 23], [8.2, 6.8, 8.6], P.coat3, 4);
    x(-6, -1, 4.8, 7.1, 21, 27, P.coat4);
    x(-0.6, 0.6, 5.2, 7.2, 18, 29, P.coat1);
    x(2.2, 6.4, 4.8, 7.1, 19, 21, P.coat1);
    x(-8.4, 8.4, -7, 7, 16.4, 18, P.coat1);
    x(-1.6, 1.6, 6.2, 7.6, 16.2, 18.2, P.buckle);
    // 背包：暖棕色、上蓋較亮、中間深色束帶和兩顆能量格，背面與側面一看就知道是背包
    b([0, -9.4, 22.6], [6.6, 4.4, 6.8], P.pack2, 5);
    b([0, -9.8, 27.4], [6.2, 4.4, 2.6], P.pack3, 4);
    x(-6.8, 6.8, -14, -9, 23.8, 25, P.seam);
    for (const side of [-1, 1]) x(2.6 * side - 1.3, 2.6 * side + 1.3, -14.4, -12.6, 18.2, 22.4, P.visor2);
    x(-6.8, 6.8, -14, -8, 15.8, 17.4, P.pack1);
    for (const side of [-1, 1]) b([9 * side, 0, 28], [3.4, 3.8, 3], P.coat4);
    {
      for (const side of [-1, 1]) {
        const hy = -s * side * 5.5;
        c([10 * side, 0, 27], [11.3 * side, hy, 19], 2.5, P.coat2);
        b([11.4 * side, hy, 17], [2.8, 2.8, 2.8], P.skin);
      }
      // 右手的光束槍（角色右手 = 畫面左邊）
      const hy = s * 5.5;
      x(-13.4, -10.2, hy - 1, hy + 9, 15.6, 19, P.gun);
      x(-12.8, -10.8, hy + 9, hy + 11.5, 16.4, 18.4, P.visor);
      x(-12.6, -11, hy - 0.5, hy + 2, 12.4, 16, P.gun2);
    }
    // 圍巾
    b([0, 0.2, 31], [7.2, 6, 1.9], P.scarf, 3);
    c([3.5, -5.5, 31], [5.5, -9.5, 23], 1.7, P.scarf2);
    // 頭盔：比第一版小，寬度比身體窄
    b([0, 0.4, 38], [7.4, 6.8, 6.6], P.coat3, 2.8);
    b([0, 0.2, 42], [6, 5.6, 2.8], P.coat4, 2.6);
    m.fn([-7.6 + ox, 7.6 + ox, -6.6 + oy, 7.4 + oy, 32.4 + oz, 33.8 + oz], (px, py, pz) => (abs(px - ox) / 7.4) ** 2.8 + (abs(py - oy - 0.4) / 6.8) ** 2.8 <= 1 && pz - oz >= 32.4 && pz - oz <= 33.8 ? P.coat1 : null);
    const shell = (rx, ry, y0, z0, z1, half, col) => m.fn([ox - half, ox + half, oy + y0, oy + 8.6, z0 + oz, z1 + oz], (px, py, pz) => {
      const X = px - ox, Y = py - oy - 0.4, Z = pz - oz - 38;
      return py - oy >= y0 && abs(X) <= half && pz - oz >= z0 && pz - oz <= z1 && (abs(X) / rx) ** 2.8 + (abs(Y) / ry) ** 2.8 + (abs(Z) / 7) ** 2.8 <= 1 ? col : null;
    });
    shell(7.9, 7.4, 2.4, 34.4, 41, 7.2, P.coat1);
    shell(8, 7.6, 3.2, 35.2, 40.2, 6, P.visor);
    shell(8.1, 7.7, 3.2, 35.2, 36.8, 6, P.visor2);
    shell(8.2, 7.8, 3.2, 38.2, 39.6, 3.6, P.visor);
    m.fn([ox + 1, ox + 4.6, oy + 4, oy + 8.8, 37.6 + oz, 39.6 + oz], (px, py, pz) => px - ox > 1 && px - ox < 4.4 && py - oy > 5.6 && py - oy < 8.4 && pz - oz > 37.8 && pz - oz < 39.4 && (abs(px - ox) / 8.2) ** 2.8 + (abs(py - oy - 0.4) / 7.9) ** 2.8 < 1 ? P.shine : null);
    for (const side of [-1, 1]) {
      b([7.6 * side, -0.4, 37], [1.6, 2.8, 2.8], P.coat1, 3);
      b([8.6 * side, -0.4, 37], [0.9, 1.3, 1.3], P.scarf2, 2);
    }
    x(-1.3, 1.3, -6, 4, 43.6, 45.4, P.coat4);
    // 後腦：下緣一道深色（頭和背分開）、中段一道白色反光帶、右後方一根天線
    x(-6.6, 6.6, -7.2, -4, 32.6, 34.2, P.seam);
    x(-4.6, 4.6, -7.6, -5.6, 38.2, 39.8, P.stripe);
    c([5.6, -4.6, 42], [7.2, -6.4, 48], 0.9, P.gun2);
    b([7.3, -6.5, 48.6], [1.5, 1.5, 1.5], P.visor);
  }

  function player(f) { const m = Parts(); playerParts(m, f); return m.list; }

  /* ---------- 刀怪：駝背、頭往前、下顎突出、刀舉在身體前方 ---------- */
  const B = {
    head: C([168, 70, 68]), body: C([126, 50, 54]), leg: C([82, 34, 38]), chest: C([190, 92, 80]),
    eye: C([255, 196, 120], { glow: true, pri: true }), tooth: C([244, 232, 205], { pri: true }), horn: C([226, 205, 170]),
    steel: C([215, 222, 232]), steelDark: C([150, 160, 182]), edge: C([250, 252, 255], { glow: true }), hilt: C([145, 95, 50]), guard: C([214, 170, 80]),
  };

  function blade(f) {
    const m = Parts();
    const s = SWING[f], bob = LIFT[f] !== 0 ? 1 : 0;
    for (const side of [-1, 1]) {
      const fy = s * side * 5, up = LIFT[f] * side > 0 ? 2.2 : 0;
      m.cap([4.8 * side, -1, 12], [5.6 * side, fy, 4.5 + up], 3.1, B.leg);
      m.ball([5.8 * side, fy + 2.2, 2.6 + up], [3.6, 5.2, 2.6], B.leg, 4);
      for (const t of [-1.8, 1.8]) m.ball([5.8 * side + t, fy + 7.2, 1.6 + up], [0.9, 1.2, 1.1], B.horn);
    }
    m.ball([0, -0.5, 18 + bob], [9.4, 6.4, 8], B.body, 3);
    m.ball([0, -4.6, 22 + bob], [7.4, 4.6, 5.4], B.leg, 2.4);
    m.ball([0, 3.6, 19 + bob], [5.6, 3.4, 4.6], B.chest, 3);
    m.box(-8.6, 8.6, -6, 6.6, 12.4 + bob, 14.4 + bob, B.hilt);
    m.box(-3.4, 3.4, 4.4, 7, 8.6 + bob, 13 + bob, B.leg);
    for (const side of [-1, 1]) m.ball([10 * side, -0.5, 24.5 + bob], [3.9, 4.2, 3.6], B.head);
    // 頭：往前伸
    m.ball([0, 3.6, 30.5 + bob], [7, 6.2, 6.4], B.head, 2.6);
    m.ball([0, 8.8, 27.6 + bob], [4.8, 3.4, 2.8], B.leg, 3);
    m.box(-6.2, 6.2, 8, 10.8, 33 + bob, 35 + bob, B.leg);
    for (const side of [-1, 1]) {
      m.box(2 * side - 1.1, 2 * side + 1.1, 9, 11.2, 30.4 + bob, 32.8 + bob, B.eye);
      m.cap([2.8 * side, 11.4, 27.6 + bob], [3.4 * side, 12, 30.2 + bob], 0.9, B.tooth);
      m.cap([4.6 * side, 2.6, 35.4 + bob], [8.4 * side, 3, 39 + bob], 1.8, B.horn);
      m.cap([8.4 * side, 3, 39 + bob], [8.6 * side, 4.6, 42 + bob], 1, B.horn);
    }
    // 拿刀的手（畫面右邊）：刀扛在右肩後方、刀尖朝後上，側面看也不橫在身體上
    m.cap([10.4, 0, 23.5 + bob], [15, -6, 22 + bob], 2.7, B.body);
    m.ball([15.2, -6.6, 22.4 + bob], [3, 3, 3], B.head);
    m.cap([15.2, -5, 19 + bob], [15.2, -8.6, 28 + bob], 1.3, B.hilt);
    m.box(14, 16.4, -13, -5, 27.4 + bob, 29.4 + bob, B.guard);
    const bladeAt = (z) => -10 - (z - 29 - bob) * 0.6;
    const inBlade = (y, z) => z >= 29 + bob && z <= 47 + bob && abs(y - bladeAt(z)) <= 4.2 - Math.max(0, z - 40 - bob) * 0.55;
    m.fn([14.2, 16.2, -26, -5, 29 + bob, 47 + bob], (x, y, z, t) => abs(x - 15.2) <= Math.max(1, t) && inBlade(y, z) ? (y - bladeAt(z) < -1.8 ? B.edge : y - bladeAt(z) > 1.4 ? B.steelDark : B.steel) : null);
    // 另一隻手
    m.cap([-10.4, 0, 23.5 + bob], [-12.6, -s * 5, 14 + bob], 2.8, B.body);
    m.ball([-12.8, -s * 5, 12.4 + bob], [3.2, 3.2, 3], B.head);
    return m.list;
  }

  /* ---------- 矛怪：藍色、尖頭盔、長矛往前 ---------- */
  const Q = {
    head: C([96, 140, 214]), body: C([62, 96, 164]), dark: C([44, 66, 118]), helm: C([140, 176, 236]), rim: C([214, 170, 80]),
    eye: C([255, 235, 150], { glow: true, pri: true }), shaft: C([150, 98, 52]), tip: C([235, 90, 90]), tip2: C([255, 170, 160], { glow: true }),
  };

  function spear(f) {
    const m = Parts();
    const s = SWING[f], bob = LIFT[f] !== 0 ? 1 : 0;
    for (const side of [-1, 1]) {
      const fy = s * side * 5, up = LIFT[f] * side > 0 ? 2.2 : 0;
      m.cap([3.6 * side, 0, 12], [4 * side, fy, 4 + up], 2.3, Q.dark);
      m.ball([4.2 * side, fy + 1.6, 2.2 + up], [2.8, 4.2, 2.4], Q.dark, 4);
    }
    m.fn([-9, 9, -7, 7, 9 + bob, 25 + bob], (x, y, z) => {
      const k = (z - 9 - bob) / 16, rx = 8.6 - k * 2.6, ry = 6.4 - k * 2;
      return z >= 9 + bob && z <= 25 + bob && (abs(x) / rx) ** 3 + (abs(y) / ry) ** 3 <= 1 ? (z < 11 + bob ? Q.rim : abs(x) < 1.2 && y > 0 ? Q.helm : Q.body) : null;
    });
    m.box(-7.6, 7.6, -5.6, 5.6, 16.6 + bob, 18.4 + bob, Q.dark);
    for (const side of [-1, 1]) m.ball([8 * side, 0, 23 + bob], [2.8, 3.2, 2.6], Q.helm);
    m.ball([0, 0.6, 29 + bob], [6, 5.6, 5.4], Q.head, 2.6);
    m.fn([-7, 7, -7, 7.6, 32 + bob, 43 + bob], (x, y, z) => {
      const r = z < 33.6 + bob ? 7 : 6.2 - (z - 33.6 - bob) * 0.66;
      return z >= 32 + bob && Math.hypot(x, y - 0.4) <= r ? (z < 33.6 + bob ? Q.rim : Q.helm) : null;
    });
    m.cap([0, 0.4, 41 + bob], [0, 0.4, 44 + bob], 1.1, Q.tip);
    m.box(-4.4, 4.4, 4.8, 6.6, 26.4 + bob, 28 + bob, Q.dark);
    for (const side of [-1, 1]) m.box(2.6 * side - 1.1, 2.6 * side + 1.1, 5, 6.8, 29 + bob, 31.4 + bob, Q.eye);
    // 持矛的手
    m.cap([9, 0, 22.5 + bob], [11.6, 3, 18 + bob], 2.2, Q.body);
    m.ball([11.8, 3.6, 18 + bob], [2.6, 2.6, 2.6], Q.head);
    m.cap([12.4, -15, 15 + bob], [12.4, 20, 23 + bob], 1.15, Q.shaft);
    m.fn([11, 14, 18, 30, 18 + bob, 29 + bob], (x, y, z, t) => {
      const k = y - 19.5, mid = 23 + bob + (y - 20) * 0.23;
      return k >= 0 && k <= 9 && abs(x - 12.4) <= Math.max(1.1, t) && abs(z - mid) <= Math.max(t, 3.4 * (1 - abs(k - 3) / 7)) ? (k > 6 ? Q.tip2 : Q.tip) : null;
    });
    m.ball([12.4, 17.6, 22 + bob], [1.8, 1.6, 2.6], Q.tip);
    m.cap([-9, 0, 22.5 + bob], [-11, -s * 5, 14 + bob], 2.2, Q.body);
    m.ball([-11.2, -s * 5, 12.8 + bob], [2.6, 2.6, 2.6], Q.head);
    return m.list;
  }

  /* ---------- 障礙物 ---------- */
  const woodR = ramp(130, 92, 54), strawR = ramp(214, 176, 86), bambooR = ramp(100, 170, 84);
  const O = {
    wood1: C(woodR[1]), wood2: C(woodR[2]), wood3: C(woodR[3]),
    red: C([200, 70, 60]), cream: C([240, 220, 190]), face: C([230, 190, 150]), patch: C([200, 154, 112]),
    eye: C([36, 24, 28], { glow: true, pri: true }), mouth: C([150, 70, 60], { pri: true }),
    straw1: C(strawR[1]), straw2: C(strawR[2]), straw3: C(strawR[3]), straw4: C(strawR[4]), rope: C([140, 86, 52]),
    grass: C([86, 124, 60]), grass2: C([120, 162, 76]),
    cane1: C(bambooR[2]), cane2: C(bambooR[3]), cane3: C(bambooR[4]), node: C(bambooR[0]), leaf: C([92, 156, 76]), leaf2: C([132, 190, 92]),
  };

  const tuft = (m, rx, ry, h, seed) => m.fn([-rx, rx, -ry, ry, 0, h], (x, y, z) =>
    (x / rx) ** 2 + (y / ry) ** 2 <= 1 && (z < 1.6 || hash(x / 2, y / 2, seed) * h > z) ? (hash(x, y, seed + 1) > 0.6 ? O.grass2 : O.grass) : null);

  function scarecrow() {
    const m = Parts();
    tuft(m, 13, 9, 6, 7);
    m.box(-1.8, 1.8, -1.8, 1.8, 0, 46, O.wood2);
    m.cap([-20, -0.5, 36], [20, -0.5, 36], 1.7, O.wood3);
    const check = (x, y, z) => ((Math.floor((x + 40) / 4) + Math.floor(z / 4) + Math.floor((y + 40) / 6)) & 1 ? O.red : O.cream);
    m.fn([-11, 11, -6.5, 6.5, 19, 39], (x, y, z) => z >= 19 && z <= 39 && (abs(x) / (9 + (39 - z) * 0.1)) ** 4 + (y / 6.4) ** 4 <= 1 ? check(x, y, z) : null);
    m.fn([-19, 19, -4, 4, 31, 40], (x, y, z) => abs(x) >= 8 && abs(x) <= 18.5 && Math.hypot(y, z - 35.6) <= 4 ? check(x, y, z) : null);
    m.box(-10.6, 10.6, -6.8, 6.8, 22, 24.4, O.rope);
    m.fn([-11, 11, -8, 8, 13, 22], (x, y, z) => z <= 22 && z >= 13 && (x / 10) ** 2 + (y / 6.4) ** 2 <= 1 && (z > 19 || hash(x / 2, y / 2, 3) > (19 - z) / 7) ? (hash(x / 2, y / 2, 4) > 0.5 ? O.straw3 : O.straw2) : null);
    for (const side of [-1, 1]) {
      m.fn([Math.min(18 * side, 26 * side), Math.max(18 * side, 26 * side), -4.5, 4.5, 30, 42], (x, y, z) =>
        abs(x) > 18 && abs(x) < 26 && Math.hypot(y, z - 36) < 2.4 + (abs(x) - 18) * 0.6 && (abs(x) < 21 || hash(y / 2, z / 2, side + 5) > (abs(x) - 21) / 6) ? (z > 36 ? O.straw4 : O.straw2) : null);
    }
    m.ball([0, 0, 47], [8.6, 7.6, 8], O.face, 2.8);
    m.box(3, 8.4, 4, 8, 41.6, 45, O.patch);
    for (const side of [-1, 1]) for (let n = -1; n <= 1; n++) {
      m.box(3.6 * side + n - 0.7, 3.6 * side + n + 0.7, 6.6, 8.4, 48.6 + n - 0.7, 48.6 + n + 0.7, O.eye);
      m.box(3.6 * side + n - 0.7, 3.6 * side + n + 0.7, 6.6, 8.4, 48.6 - n - 0.7, 48.6 - n + 0.7, O.eye);
    }
    for (let n = -4; n <= 4; n++) m.box(n - 0.5, n + 0.5, 6.4, 8.2, n % 2 ? 43 : 42, n % 2 ? 44.4 : 43.4, O.mouth);
    m.ball([0, -2, 54.4], [14.5, 10, 1.5], O.straw3, 2.4);
    m.ball([0, -2.2, 57], [8, 6.8, 5], O.straw4, 2.6);
    m.fn([-9, 9, -10, 6, 54.6, 57], (x, y, z) => z >= 55 && z <= 56.6 && (abs(x) / 8.3) ** 2.6 + (abs(y + 2.2) / 7.1) ** 2.6 <= 1 ? O.red : null);
    return m.list;
  }

  function haystack() {
    const m = Parts();
    tuft(m, 24, 20, 4, 11);
    m.fn([-23, 23, -21, 21, 0, 45], (x, y, z) => {
      const a = Math.atan2(y, x), strand = hash(a * 11, z / 5 + hash(a * 11, 1, 1) * 2, 2);
      const r = 21 * Math.sqrt(Math.max(0, 1 - z / 45)) + (strand - 0.5) * 2.4 + (z < 3 ? 1.5 : 0);
      if (Math.hypot(x, y * 1.08) > r) return null;
      if ((z > 12 && z < 15) || (z > 28 && z < 30.6)) return O.rope;
      return strand > 0.72 ? O.straw4 : strand > 0.36 ? O.straw3 : strand > 0.12 ? O.straw2 : O.straw1;
    });
    m.cap([0, 0, 42], [0, 0, 50], 1.8, O.wood2);
    for (const [dx, dy] of [[5, 2], [-5, 1], [1, -5], [-2, 5]]) m.cap([0, 0, 43], [dx, dy, 48], 1.3, O.straw4);
    return m.list;
  }

  function bamboo() {
    const m = Parts();
    tuft(m, 21, 16, 8, 23);
    const stalks = [[-13, 3, 46, 2.8], [-6, -7, 60, 3], [2, 5, 52, 3.2], [9, -4, 64, 2.8], [15, 6, 40, 2.6]];
    stalks.forEach(([x, y, h, r], i) => {
      m.fn([x - r - 1, x + r + 1, y - r - 1, y + r + 1, 0, h], (px, py, pz) => {
        const node = (pz + i * 4) % 12 < 2;
        if (pz > h || Math.hypot(px - x, py - y) > r + (node ? 0.7 : 0)) return null;
        return node ? O.node : px - x < -r * 0.35 ? O.cane3 : px - x > r * 0.45 ? O.cane1 : O.cane2;
      });
      const side = i % 2 ? 1 : -1;
      [[h - 1, side], [h - 13, -side]].forEach(([z, d], n) => {
        m.cap([x, y, z - 2], [x + d * 6, y + 2, z], 0.9, O.cane1);
        m.ball([x + d * 9, y + 2, z + 0.5], [5.4, 2.6, 1.3], n ? O.leaf : O.leaf2);
        m.ball([x + d * 7, y + 5, z - 2], [3.6, 3.4, 1.1], O.leaf);
      });
      m.ball([x, y - 2, h + 2], [2.4, 4.4, 2], O.leaf2);
    });
    return m.list;
  }

  /* ---------- 短刀怪：矮小的綠色小鬼，大頭、尖耳、短劍 ---------- */
  const D = {
    head: C([82, 168, 128]), body: C([58, 122, 94]), leg: C([42, 86, 68]), belly: C([104, 188, 146]),
    eye: C([255, 240, 150], { glow: true, pri: true }), tooth: C([244, 232, 205], { pri: true }),
    steel: C([210, 224, 240]), edge: C([250, 252, 255], { glow: true }), hilt: C([140, 96, 54]),
  };

  function dagger(f) {
    const m = Parts();
    const s = SWING[f], bob = LIFT[f] !== 0 ? 1 : 0;
    for (const side of [-1, 1]) {
      const fy = s * side * 5, up = LIFT[f] * side > 0 ? 2.2 : 0;
      m.cap([3.6 * side, 0, 11], [4.2 * side, fy, 4 + up], 2.4, D.leg);
      m.ball([4.4 * side, fy + 2, 2.2 + up], [2.8, 4.4, 2.2], D.leg, 4);
    }
    m.ball([0, 0, 15 + bob], [7, 5.2, 6.6], D.body, 2.8);
    m.ball([0, 3, 14.5 + bob], [4.4, 3, 4], D.belly, 2.4);
    m.box(-6.6, 6.6, -5, 5, 10.6 + bob, 12.4 + bob, D.hilt);
    // 大頭
    m.ball([0, 1, 27 + bob], [8, 7, 6.8], D.head, 2.4);
    for (const side of [-1, 1]) {
      m.cap([7 * side, 0, 28 + bob], [11 * side, -1.5, 31 + bob], 1.9, D.head);
      m.cap([11 * side, -1.5, 31 + bob], [14 * side, -3, 34 + bob], 1, D.head);
      m.box(3 * side - 1.5, 3 * side + 1.5, 6.4, 8.8, 26.6 + bob, 29.6 + bob, D.eye);
      m.box(2 * side - 0.7, 2 * side + 0.7, 6.6, 8.2, 21.8 + bob, 23.6 + bob, D.tooth);
    }
    m.ball([0, 8.2, 25 + bob], [1.6, 1.8, 1.4], D.body);
    // 右手短劍，斜舉在身體前方
    m.cap([7.4, 0, 18 + bob], [10.6, 3, 13.6 + bob], 2.2, D.body);
    m.ball([10.8, 3.6, 13.4 + bob], [2.6, 2.6, 2.6], D.head);
    m.box(9, 12.6, 4.6, 6.4, 13 + bob, 16.4 + bob, D.hilt);
    m.cap([10.8, 7, 15.4 + bob], [10.8, 14, 22 + bob], 1.3, D.steel);
    m.cap([10.8, 11, 19.4 + bob], [10.8, 15.5, 23.5 + bob], 0.7, D.edge);
    m.cap([-7.4, 0, 18 + bob], [-9.6, -s * 5, 11 + bob], 2.2, D.body);
    m.ball([-9.8, -s * 5, 10 + bob], [2.5, 2.5, 2.5], D.head);
    return m.list;
  }

  /* ---------- 弓手：綠兜帽、背箭筒、大弓 ---------- */
  const H = {
    hood: C([64, 146, 78]), tunic: C([48, 112, 62]), dark: C([34, 80, 46]), leg: C([74, 56, 40]), skin: C([218, 184, 142]),
    eye: C([40, 40, 48], { glow: true, pri: true }), bow: C([172, 118, 58]), string: C([236, 236, 230], { glow: true }),
    quiver: C([132, 82, 48]), feather: C([240, 236, 224]),
  };

  function archer(f) {
    const m = Parts();
    const s = SWING[f], bob = LIFT[f] !== 0 ? 1 : 0;
    for (const side of [-1, 1]) {
      const fy = s * side * 5, up = LIFT[f] * side > 0 ? 2.2 : 0;
      m.cap([3.4 * side, 0, 13], [4 * side, fy, 4 + up], 2.3, H.leg);
      m.ball([4.2 * side, fy + 1.6, 2.2 + up], [2.8, 4.2, 2.3], H.dark, 4);
    }
    m.ball([0, 0, 19 + bob], [6.8, 5.2, 8.4], H.tunic, 3.2);
    m.box(-6.6, 6.6, -5, 5.4, 14 + bob, 15.8 + bob, H.leg);
    // 箭筒
    m.cap([-2, -6.6, 15 + bob], [4, -7.4, 28 + bob], 2.6, H.quiver);
    for (const dx of [2.6, 4.6, 6]) m.cap([dx - 1, -7.4, 28 + bob], [dx, -7.6, 33 + bob], 0.9, H.feather);
    m.ball([0, 0.6, 31 + bob], [5.6, 5.2, 5], H.skin, 2.6);
    m.fn([-8, 8, -8, 8, 27 + bob, 40 + bob], (x, y, z) => {
      const r = (x / 6.9) ** 2 + ((y + 0.6) / 6.6) ** 2 + ((z - 32 - bob) / 6.6) ** 2;
      return r <= 1 && z >= 27 + bob && (y < 2.4 || z > 33.6 + bob) ? H.hood : null;
    });
    m.cap([0, -4, 36 + bob], [0, -8, 32 + bob], 1.6, H.hood);
    for (const side of [-1, 1]) m.box(2.2 * side - 1, 2.2 * side + 1, 4.8, 6.6, 29.8 + bob, 32 + bob, H.eye);
    // 右手持弓
    m.cap([7, 0, 24 + bob], [11.4, 4, 20 + bob], 2.1, H.tunic);
    m.ball([11.8, 4.6, 20 + bob], [2.4, 2.4, 2.4], H.skin);
    m.fn([10.4, 13.4, 1, 13, 7, 35], (x, y, z, t) => {
      const k = (z - 21 - bob) / 13;
      return Math.abs(k) <= 1 && Math.abs(x - 11.8) <= Math.max(1.1, t) && Math.abs(y - (3.4 + 7 * (1 - k * k))) <= Math.max(1.3, t) ? H.bow : null;
    });
    m.cap([11.8, 3.4, 8 + bob], [11.8, 3.4, 34 + bob], 0.5, H.string);
    m.cap([-7, 0, 24 + bob], [-9.4, -s * 5, 15 + bob], 2.1, H.tunic);
    m.ball([-9.6, -s * 5, 14 + bob], [2.4, 2.4, 2.4], H.skin);
    return m.list;
  }

  /* ---------- 投石怪：土黃色、寬身、雙手抱著大石頭 ---------- */
  const J = {
    head: C([186, 138, 72]), body: C([142, 102, 54]), leg: C([98, 68, 38]), band: C([196, 70, 56]),
    eye: C([255, 232, 170], { glow: true, pri: true }), stone: C([155, 162, 172]), stone2: C([190, 198, 210]), sling: C([92, 60, 40]),
  };

  function slinger(f) {
    const m = Parts();
    const s = SWING[f], bob = LIFT[f] !== 0 ? 1 : 0;
    for (const side of [-1, 1]) {
      const fy = s * side * 4.5, up = LIFT[f] * side > 0 ? 2.2 : 0;
      m.cap([4.4 * side, 0, 11], [5 * side, fy, 4 + up], 2.7, J.leg);
      m.ball([5.2 * side, fy + 1.8, 2.4 + up], [3.2, 4.6, 2.5], J.leg, 4);
    }
    m.ball([0, 0, 17 + bob], [8.8, 8.6, 8], J.body, 3);
    m.cap([-6, 8, 23 + bob], [6, 8, 12 + bob], 1.2, J.sling);
    m.ball([0, 0.8, 28.6 + bob], [6.6, 7.2, 5.8], J.head, 2.8);
    m.fn([-7.4, 7.4, -7, 8.6, 30 + bob, 33 + bob], (x, y, z) =>
      z >= 30.6 + bob && z <= 32.8 + bob && (x / 7) ** 2 + ((y - 0.8) / 7.6) ** 2 <= 1 ? J.band : null);
    m.cap([-2, -5.4, 31.6 + bob], [-5, -10, 27 + bob], 1.2, J.band);
    for (const side of [-1, 1]) m.box(2.6 * side - 1.2, 2.6 * side + 1.2, 6.6, 8.6, 27 + bob, 29.4 + bob, J.eye);
    // 右手舉石頭（擲石姿勢）
    m.cap([8.6, 0, 22 + bob], [13, 1, 25 + bob], 2.5, J.body);
    m.ball([13.2, 1.4, 26.4 + bob], [2.8, 2.8, 2.8], J.head);
    m.ball([13.4, 1.6, 33 + bob], [5.4, 5.2, 5], J.stone, 2.3);
    m.ball([12.2, 3, 35 + bob], [2.6, 2.4, 2.2], J.stone2);
    m.cap([-8.6, 0, 22 + bob], [-11, -s * 5, 13 + bob], 2.5, J.body);
    m.ball([-11.2, -s * 5, 12 + bob], [2.8, 2.8, 2.8], J.head);
    return m.list;
  }

  /* ---------- 法師：長袍、大尖帽、帽影裡兩點亮眼、法杖寶珠。三種顏色共用形狀 ---------- */
  const mageColors = (robe, dark, orb, eye) => ({
    robe: C(robe), dark: C(dark), orb: C(orb, { glow: true, pri: true }), eye: C(eye, { glow: true, pri: true }),
    face: C([36, 30, 48]), staff: C([138, 92, 52]), trim: C([214, 170, 80]),
  });
  const MAGE = {
    fire: mageColors([224, 78, 52], [156, 42, 34], [255, 212, 84], [255, 212, 84]),
    ice: mageColors([76, 178, 235], [44, 114, 172], [186, 245, 255], [210, 250, 255]),
    thunder: mageColors([142, 92, 224], [88, 52, 154], [255, 236, 92], [255, 236, 92]),
  };

  function mage(c, f) {
    const m = Parts();
    const s = SWING[f], bob = LIFT[f] !== 0 ? 1 : 0;
    for (const side of [-1, 1]) m.ball([3.6 * side, s * side * 3.5 + 1, 1.8], [2.8, 4, 2], c.dark, 4);
    // 長袍：下寬上窄，走路時下襬前後擺
    m.fn([-11, 11, -13, 13, 2, 27 + bob], (x, y, z) => {
      const k = Math.max(0, Math.min(1, (z - 2) / 25)), rx = 10 - k * 4, ry = 8 - k * 3, sway = s * (1 - k) * 2 * (x >= 0 ? 1 : -1);
      if (z < 2 || z > 27 + bob || (x / rx) ** 2 + ((y - sway) / ry) ** 2 > 1) return null;
      return z < 4.4 ? c.trim : Math.abs(x) < 1.3 && y > 0 ? c.trim : z > 14 ? c.robe : c.dark;
    });
    m.ball([0, 0, 26 + bob], [7.6, 5.8, 3], c.dark, 2.4);
    m.ball([0, 1, 31 + bob], [5.6, 5, 5], c.face, 2.6);
    for (const side of [-1, 1]) m.box(2.2 * side - 1.2, 2.2 * side + 1.2, 4.8, 6.8, 30.2 + bob, 32.8 + bob, c.eye);
    m.ball([0, -0.4, 35.4 + bob], [10.5, 9.4, 1.4], c.dark, 2.2);
    m.fn([-8, 8, -12, 7, 35 + bob, 50 + bob], (x, y, z) => {
      const k = (z - 35.6 - bob) / 13, r = 7 * (1 - k) + 0.9;
      return k >= 0 && k <= 1 && Math.hypot(x, y + k * k * 6) <= r ? (k < 0.14 ? c.trim : c.robe) : null;
    });
    // 右手法杖
    m.cap([6.6, 0, 23 + bob], [11.4, 2.4, 19 + bob], 2.3, c.robe);
    m.ball([11.8, 3, 19 + bob], [2.4, 2.4, 2.4], c.face);
    m.cap([12.2, 3, 2 + bob], [12.2, 3, 37 + bob], 1.2, c.staff);
    m.ball([12.2, 3, 41 + bob], [4, 4, 4], c.orb);
    m.box(10.6, 13.8, 1.4, 4.6, 35.4 + bob, 37.4 + bob, c.trim);
    m.cap([-6.6, 0, 23 + bob], [-9.8, -s * 4, 15 + bob], 2.3, c.robe);
    m.ball([-10, -s * 4, 14 + bob], [2.4, 2.4, 2.4], c.face);
    return m.list;
  }

  /* ---------- 菁英怪：高大的紅甲魔將、金冠、金肩甲、胸口寶石 ---------- */
  const E = {
    gold: C([230, 176, 64]), goldHi: C([255, 214, 92], { pri: true }), body: C([168, 48, 76]), chest: C([214, 78, 102]), leg: C([96, 30, 52]),
    head: C([140, 40, 66]), gem: C([255, 238, 140], { glow: true, pri: true }), eye: C([255, 238, 140], { glow: true, pri: true }), tooth: C([244, 232, 205], { pri: true }),
    cape: C([74, 26, 70]),
  };

  function elite(f) {
    const m = Parts();
    const s = SWING[f], bob = LIFT[f] !== 0 ? 1 : 0;
    for (const side of [-1, 1]) {
      const fy = s * side * 6, up = LIFT[f] * side > 0 ? 3 : 0;
      m.cap([6 * side, 0, 17], [7 * side, fy, 6 + up], 4.2, E.leg);
      m.ball([7.4 * side, fy + 2.4, 3.4 + up], [4.8, 6.4, 3.4], E.gold, 4);
    }
    m.fn([-13, 13, -15, -6, 6, 38 + bob], (x, y, z) => z >= 6 && z <= 38 + bob && Math.abs(x) <= 12 - (z - 6) * 0.14 && y >= -14.6 + (z - 6) * 0.1 && y <= -9.4 + (z - 6) * 0.05 ? E.cape : null);
    m.ball([0, 0, 27 + bob], [13, 12, 11], E.body, 3);
    m.ball([0, 7, 29 + bob], [8, 5.6, 7], E.chest, 3);
    m.box(-2.6, 2.6, 11.6, 14, 27 + bob, 32 + bob, E.gem);
    m.box(-12, 12, -11, 11.8, 17.6 + bob, 21 + bob, E.gold);
    for (const side of [-1, 1]) {
      m.ball([14.4 * side, 0, 35 + bob], [6, 9.4, 5], E.gold, 2.6);
      m.cap([16 * side, 0, 38 + bob], [19 * side, 0, 43 + bob], 1.6, E.goldHi);
    }
    m.ball([0, 2.4, 44 + bob], [8.4, 9.4, 7.6], E.head, 2.6);
    for (const side of [-1, 1]) {
      m.box(3.4 * side - 1.8, 3.4 * side + 1.8, 10.2, 12.8, 43.4 + bob, 46.8 + bob, E.eye);
      m.cap([3 * side, 11.6, 39 + bob], [3.6 * side, 12.8, 42 + bob], 1.1, E.tooth);
    }
    m.fn([-9, 9, -6, 11, 49 + bob, 54 + bob], (x, y, z) => {
      const r = Math.hypot(x, y - 2.4);
      return z >= 49.6 + bob && z <= 52.6 + bob && r <= 8 && r > 4.8 ? E.gold : null;
    });
    for (const [x, y, h] of [[0, 8.6, 62], [-6.4, 5.4, 59], [6.4, 5.4, 59], [-5.4, -2, 58], [5.4, -2, 58]]) m.cap([x, y, 52 + bob], [x, y, h + bob], 1.5, E.goldHi);
    for (const side of [-1, 1]) {
      const hy = -s * side * 5;
      m.cap([15 * side, 0, 32 + bob], [17.4 * side, hy, 20 + bob], 3.8, E.body);
      m.ball([17.8 * side, hy, 17.4 + bob], [4.6, 4.6, 4.4], E.gold);
    }
    return m.list;
  }

  /* ---------- 稻草人大王：寬草帽、麻布臉、綠田衣、稻草手臂、手拿大鐮刀 ---------- */
  const K = {
    gold: C([255, 214, 92], { pri: true }), brim: C([186, 128, 56]), sack: C([232, 194, 112]), straw: C([222, 176, 84]), straw2: C([184, 132, 66]),
    coat: C([75, 126, 58]), coat2: C([104, 156, 70]), patch: C([200, 70, 60]), rope: C([140, 86, 52]), pole: C([130, 92, 54]),
    eye: C([255, 238, 140], { glow: true, pri: true }), dark: C([60, 34, 30]), mouth: C([60, 34, 30], { pri: true }),
    steel: C([215, 222, 232]), edge: C([250, 252, 255], { glow: true }),
  };

  function bossMeadow(f) {
    const m = Parts();
    const s = SWING[f], bob = LIFT[f] !== 0 ? 1.5 : 0;
    for (const side of [-1, 1]) {
      const fy = s * side * 7, up = LIFT[f] * side > 0 ? 3.5 : 0;
      m.cap([6 * side, 0, 24], [8 * side, fy, 7 + up], 3.6, K.pole);
      m.ball([8.4 * side, fy + 2, 4 + up], [5.6, 7.4, 4], K.straw2, 3);
      m.fn([8 * side - 6, 8 * side + 6, fy - 6, fy + 6, 7 + up, 14 + up], (x, y, z) =>
        Math.hypot(x - 8 * side, y - fy) <= 5.6 - (z - 7 - up) * 0.4 && z >= 7 + up && (z < 10 + up || hash(x, y, 9) > (z - 10 - up) / 4) ? K.straw : null);
    }
    // 田衣：下寬上窄、有補丁
    m.fn([-20, 20, -14, 14, 20, 52 + bob], (x, y, z) => {
      const k = (z - 20) / (32 + bob), rx = 18 - k * 4, ry = 12 - k * 2.6;
      if (z < 20 || z > 52 + bob || (x / rx) ** 4 + (y / ry) ** 4 > 1) return null;
      if (z < 23 && hash(x / 2.4, y / 2.4, 5) > 0.55) return null;
      if (x > 4 && x < 12 && y > 0 && z > 27 && z < 35) return K.patch;
      return ((Math.floor((x + 60) / 7) + Math.floor(z / 7)) & 1) ? K.coat2 : K.coat;
    });
    m.box(-17, 17, -11.6, 11.8, 33 + bob, 36.4 + bob, K.rope);
    m.box(-3, 3, 10, 13, 32 + bob, 37.6 + bob, K.gold);
    // 稻草肩膀和手臂
    for (const side of [-1, 1]) {
      m.ball([17 * side, 0, 49 + bob], [9, 9, 7], K.straw, 2.4);
      m.fn([Math.min(16 * side, 30 * side), Math.max(16 * side, 30 * side), -8, 8, 34 + bob, 58 + bob], (x, y, z) =>
        Math.abs(x) > 16 && Math.abs(x) < 29 && Math.hypot(y, z - 46 - bob) < 3.4 + (Math.abs(x) - 16) * 0.34 && (Math.abs(x) < 25 || hash(y / 2, z / 2, side + 7) > (Math.abs(x) - 25) / 5) ? (hash(y, z, 3) > 0.5 ? K.straw : K.straw2) : null);
    }
    // 麻布大臉
    m.ball([0, 1, 63 + bob], [13, 11.6, 12], K.sack, 2.8);
    m.box(-11, 11, -9, 12.8, 51.4 + bob, 54 + bob, K.rope);
    for (const side of [-1, 1]) {
      m.box(5.4 * side - 3.2, 5.4 * side + 3.2, 11, 14, 63.4 + bob, 69 + bob, K.dark);
      m.box(5.4 * side - 1.8, 5.4 * side + 1.8, 12.4, 15, 64.4 + bob, 67.8 + bob, K.eye);
      m.cap([2 * side, 13, 70.4 + bob], [9 * side, 12, 73 + bob], 1.3, K.dark);
    }
    for (let n = -6; n <= 6; n += 2) m.box(n - 1.1, n + 1.1, 11.2, 13.8, (n % 4 ? 56.6 : 58.2) + bob, (n % 4 ? 59 : 60.6) + bob, K.mouth);
    // 寬草帽加金邊
    m.ball([0, -1.4, 74 + bob], [24, 19, 2.6], K.brim, 2.4);
    m.ball([0, -2, 79 + bob], [12.6, 11, 7.6], K.straw, 2.6);
    m.fn([-14, 14, -15, 11, 75 + bob, 79 + bob], (x, y, z) => z >= 75.6 + bob && z <= 78.4 + bob && (Math.abs(x) / 13) ** 2.6 + (Math.abs(y + 2) / 11.4) ** 2.6 <= 1 ? K.gold : null);
    for (const x of [-8, 0, 8]) m.cap([x, 4, 83 + bob], [x * 1.3, 5, 90 + bob], 1.6, K.gold);
    // 右手大鐮刀
    m.cap([24, 2, 20 + bob], [28, 2, 68 + bob], 1.8, K.pole);
    m.fn([26.6, 30, 0, 24, 58, 80], (x, y, z, t) => {
      const d = Math.hypot(y - 2, z - 50 - bob), inner = Math.hypot(y - 2, z - 45 - bob);
      return Math.abs(x - 28.2) <= Math.max(1.4, t) && y >= 2 && d <= 24 && inner >= 23 ? (inner < 24.6 ? K.edge : K.steel) : null;
    });
    return m.list;
  }

  /* ---------- 地面上的小東西 ---------- */
  const G = {
    g1: C([74, 130, 62]), g2: C([104, 166, 76]), g3: C([142, 196, 92]), stem: C([62, 112, 56]),
    white: C([252, 248, 236], { pri: true }), pink: C([242, 132, 134], { pri: true }), gold: C([248, 212, 92], { pri: true }), purple: C([201, 162, 232], { pri: true }),
    stone: C([146, 146, 156]), stone2: C([118, 118, 130]), stone3: C([176, 176, 184]),
    rice: C([126, 164, 74]), rice2: C([164, 192, 88]), ear: C([232, 202, 100]),
  };

  function grass() {
    const m = Parts();
    [[-4, 0, -6, 1, 6, G.g2], [-1, 1, -1, 2, 9, G.g3], [2, -1, 4, 0, 7, G.g2], [4, 1, 7, 2, 5, G.g1], [0, -2, 1, -3, 6, G.g1]].forEach(([x, y, tx, ty, h, c]) => m.cap([x, y, 0], [tx, ty, h], 0.9, c));
    m.ball([0, 0, 0.6], [5.6, 3, 1.4], G.g1);
    return m.list;
  }

  function flowers() {
    const m = Parts();
    m.ball([0, 0, 0.6], [6.4, 4, 1.6], G.g1);
    [[-4, 1, 5, G.white], [1, -2, 7, G.pink], [4, 2, 4.4, G.gold]].forEach(([x, y, h, c]) => {
      m.cap([x, y, 0], [x, y, h], 0.7, G.stem);
      m.ball([x, y, h + 1], [2.1, 2.1, 1.3], c);
      m.ball([x, y, h + 2], [0.8, 0.8, 0.8], G.gold);
    });
    return m.list;
  }

  function stone() {
    const m = Parts();
    m.ball([-1.6, 0, 1.6], [6, 4.6, 4.4], G.stone, 2.4);
    m.ball([-2.4, 0.4, 4], [3.4, 2.8, 2], G.stone3, 2.4);
    m.ball([5, 2, 1], [3.4, 2.8, 2.6], G.stone2, 2.4);
    return m.list;
  }

  function rice(f) {
    const m = Parts();
    const sway = f ? 1.2 : 0;
    [[-3, 0, -5, 0, 8], [0, 1, 0, 2, 11], [3, -1, 5, -1, 9]].forEach(([x, y, tx, ty, h]) => {
      m.cap([x, y, 0], [tx + sway, ty, h], 0.9, G.rice);
      m.cap([(x + tx) / 2, (y + ty) / 2, h * 0.6], [tx + sway + 1, ty, h + 1], 0.8, G.rice2);
      m.ball([tx + sway, ty, h + 1.4], [1.4, 1.4, 1.8], G.ear);
    });
    m.ball([0, 0, 0.5], [4.6, 2.6, 1.2], G.rice);
    return m.list;
  }

  /*
   * size：烤圖倍率（一個零件座標單位是幾個像素），照原本平面圖在畫面上的大小抓，角色大小不變。
   * 障礙物的 size 是碰撞半徑 1.7 時的倍率（畫面大小跟著碰撞半徑等比例）。
   */
  PGS.SpriteKit = { Parts, C, ramp, hash, SWING, LIFT };
  PGS.SpriteModels = {
    player: { name: '玩家', size: 0.59, frames: 5, build: player },
    dagger: { name: '短刀怪', size: 0.55, frames: 5, build: dagger },
    blade: { name: '刀怪', size: 0.59, frames: 5, build: blade },
    spear: { name: '矛怪', size: 0.55, frames: 5, build: spear },
    archer: { name: '弓手', size: 0.6, frames: 5, build: archer },
    slinger: { name: '投石怪', size: 0.6, frames: 5, build: slinger },
    mage_fire: { name: '火法師', size: 0.6, frames: 5, build: (f) => mage(MAGE.fire, f) },
    mage_ice: { name: '冰法師', size: 0.6, frames: 5, build: (f) => mage(MAGE.ice, f) },
    mage_thunder: { name: '雷法師', size: 0.6, frames: 5, build: (f) => mage(MAGE.thunder, f) },
    elite: { name: '菁英怪', size: 0.62, frames: 5, margin: 3, build: elite },
    boss_meadow: { name: '稻草人大王', size: 0.82, frames: 5, build: bossMeadow },
    haystack: { name: '稻草堆', size: 0.67, frames: 1, obstacle: 0, build: haystack },
    bamboo: { name: '竹叢', size: 0.61, frames: 1, obstacle: 1, build: bamboo },
    scarecrow: { name: '稻草人', size: 0.68, frames: 1, obstacle: 2, build: scarecrow },
    grass: { name: '草', size: 0.59, frames: 1, decor: true, build: grass },
    flowers: { name: '花', size: 0.59, frames: 1, decor: true, build: flowers },
    stone: { name: '石頭', size: 0.59, frames: 1, decor: true, outline: true, build: stone },
    rice: { name: '稻株', size: 0.59, frames: 2, decor: true, build: rice },
  };
})(window);
