/*
 * 第 2、3 關自己的立體像素形狀：障礙物、地面小物、頭目。造型和配色沿用 stage-art.js、pixel-art.js 的平面圖。
 * 座標和寫法同 sprite-models.js：x 畫面右邊、y 正前方、z 往上；後面的零件蓋掉前面的。
 */
(function (global) {
  'use strict';

  const PGS = (global.PGS = global.PGS || {});
  const { Parts, C, ramp, hash, SWING, LIFT } = PGS.SpriteKit;
  const abs = Math.abs;
  const rgb = (r, g, b, opt) => C([r, g, b], opt);
  // 一圈圓盤或圓錐：radius(z) 回傳這個高度的半徑
  const round = (m, maxR, z0, z1, radius, col) => m.fn([-maxR, maxR, -maxR, maxR, z0, z1], (x, y, z) =>
    z >= z0 && z <= z1 && Math.hypot(x, y) <= radius(z) ? (typeof col === 'function' ? col(x, y, z) : col) : null);

  /* ================= 第 2 關 ================= */
  const stoneR = ramp(168, 162, 156), bronzeR = ramp(176, 124, 58), woodR = ramp(130, 92, 54);
  const R = {
    stone0: C(stoneR[0]), stone1: C(stoneR[1]), stone2: C(stoneR[2]), stone3: C(stoneR[3]), stone4: C(stoneR[4]),
    red: rgb(200, 52, 52), gold: rgb(240, 190, 70, { pri: true }), eye: rgb(30, 20, 24, { glow: true, pri: true }),
    bronze1: C(bronzeR[1]), bronze2: C(bronzeR[2]), bronze3: C(bronzeR[3]), bronze4: C(bronzeR[4]),
    ash: rgb(188, 178, 172), stick: rgb(150, 60, 40), ember: rgb(255, 150, 60, { glow: true, pri: true }), smoke: rgb(220, 215, 225, { glow: true }),
    wood1: C(woodR[1]), wood2: C(woodR[2]),
    lampLit: rgb(240, 110, 90), lampRed: rgb(210, 54, 48), lampDark: rgb(150, 30, 36), lampGlow: rgb(255, 208, 110, { glow: true }),
  };

  // 石獅：高台座上的廟口石雕。整尊同一種青灰石、前腳踩繡球、眼睛是刻出來的（不發光），
  // 和會走動、有顏色、戴金冠的石獅王分得開。
  function stoneLion() {
    const m = Parts();
    const g = ramp(150, 166, 158).map((c) => C(c));
    const moss = rgb(104, 132, 78);
    // 三層台座：底板、刻框的台身、頂板
    m.box(-16, 16, -15, 15, 0, 4, g[1]);
    m.box(-12, 12, -11, 11, 4, 15, g[2]);
    m.box(-9, 9, 10.6, 11.8, 6, 13, g[0]);
    m.box(-5, 5, 11, 12.2, 7.6, 11.4, g[3]);
    m.box(-15, 15, -14, 14, 15, 19, g[4]);
    for (const [x, y, z] of [[-12.4, 12.8, 3], [12, 12.6, 4], [-9, 11.6, 4.4], [9, 12.4, 17.4], [-11.4, 11, 17.4]]) m.ball([x, y, z], [3.4, 2, 1.6], moss);
    // 後半身、翹起的尾巴
    m.ball([0, -5, 26], [8.6, 7.6, 7], g[2], 2.4);
    m.cap([0, -10, 21], [0, -12, 30], 2.2, g[2]);
    m.ball([0, -12, 32], [3.6, 3, 4], g[1]);
    for (const side of [-1, 1]) m.ball([8 * side, -2, 23], [4, 6.6, 4.4], g[3], 2.4);
    // 胸口、兩條直前腳；右前腳踩在繡球上
    m.ball([0, 1, 28], [6, 5.4, 8], g[1], 2.4);
    for (const side of [-1, 1]) m.cap([5.6 * side, 8, side > 0 ? 27 : 21], [5 * side, 4, 32], 2.6, g[3]);
    m.ball([-5.6, 10, 20.6], [3.4, 4, 2.2], g[4], 2.6);
    m.ball([6.4, 10, 23], [4.6, 4.4, 4.4], g[1]);
    m.box(5.6, 7.2, 13.6, 15, 19, 27, g[3]);
    m.ball([6, 10, 27.6], [3.4, 3.8, 2], g[4], 2.6);
    // 鬃毛捲、臉
    m.ball([0, 2, 39], [10, 7.4, 9], g[1], 2.2);
    for (let k = 0; k < 10; k++) {
      const a = (k / 10) * Math.PI * 2 + 0.3;
      m.ball([Math.cos(a) * 9.2, 4.6, 39 + Math.sin(a) * 8.4], [3.1, 3.1, 3.1], k % 2 ? g[2] : g[0]);
    }
    m.ball([0, 7, 39], [7.4, 6.6, 7], g[3], 2.6);
    m.ball([0, 13, 36], [4.8, 3, 3.2], g[4], 2.4);
    m.box(-1.6, 1.6, 15, 16.6, 37, 38.8, g[0]);
    m.box(-3.4, 3.4, 14.6, 16.2, 33.8, 35, g[0]);
    for (const side of [-1, 1]) {
      m.box(3.3 * side - 1.6, 3.3 * side + 1.6, 12, 14, 40, 42.6, g[0]);
      m.box(3.3 * side - 2.2, 3.3 * side + 2.2, 11.6, 13.8, 43, 44.6, g[1]);
      m.ball([6.4 * side, 3.6, 46], [2.6, 2.2, 2.8], g[3]);
    }
    return m.list;
  }

  // 香爐：三腳銅爐、兩只爐耳、三炷香
  function incenseBurner() {
    const m = Parts();
    for (const [x, y] of [[-13, 7], [13, 7], [0, -13]]) m.cap([x, y, 1], [x * 0.7, y * 0.7, 15], 3.8, R.bronze1);
    round(m, 22, 11, 32, (z) => 21 * Math.sqrt(Math.max(0, 1 - ((z - 30) / 20) ** 2)), (x, y, z) => (z > 20 && z < 23.6 ? R.bronze4 : x < -8 ? R.bronze3 : R.bronze2));
    round(m, 23, 30, 35, () => 22.5, R.bronze4);
    m.fn([-18, 18, -18, 18, 32, 36], (x, y, z) => z >= 32 && Math.hypot(x, y) <= 17 ? R.ash : null);
    for (const side of [-1, 1]) {
      m.box(Math.min(20 * side, 26 * side), Math.max(20 * side, 26 * side), -3, 3, 27, 43, R.bronze3);
      m.erase(Math.min(21.5 * side, 23.5 * side), Math.max(21.5 * side, 23.5 * side), -4, 4, 34, 40);
    }
    for (const [x, y, h] of [[-7, 2, 52], [0, -3, 60], [8, 2, 49]]) {
      m.cap([x, y, 34], [x, y, h], 0.9, R.stick);
      m.ball([x, y, h + 1], [1.7, 1.7, 1.9], R.ember);
    }
    for (const [x, y, z, r] of [[-4, 1, 59, 2], [2, -3, 66, 2.6], [6, 0, 57, 1.6]]) m.ball([x, y, z], [r, r, r], R.smoke);
    return m.list;
  }

  // 紅燈籠柱：石墩、木柱、一顆大紅燈籠
  function lanternPost() {
    const m = Parts();
    round(m, 13, 0, 7, (z) => (z < 3 ? 13 : 10), (x, y, z) => (z < 3 ? R.stone2 : R.stone4));
    m.cap([0, 0, 6], [0, 0, 30], 3.2, R.wood2);
    m.box(-4, 4, -4, 4, 14, 17, R.wood1);
    m.fn([-16, 16, -16, 16, 31, 57], (x, y, z) => {
      if ((abs(x) / 16) ** 2.2 + (abs(y) / 16) ** 2.2 + (abs(z - 44) / 13.5) ** 2.2 > 1) return null;
      if (abs(z - 44) < 3.4) return R.lampGlow;
      const rib = Math.floor((Math.atan2(y, x) / Math.PI) * 8 + 16) & 1;
      return x < -6 ? R.lampLit : rib ? R.lampDark : R.lampRed;
    });
    round(m, 10, 30, 33.5, () => 9.5, R.gold);
    round(m, 7, 55, 58, () => 6.2, R.gold);
    m.cap([0, 0, 57], [0, 0, 63], 1.6, R.gold);
    m.cap([0, 9, 30], [0, 10, 22], 1.8, R.lampRed);
    return m.list;
  }

  // 鞭炮紙屑、碎磚、香腳
  const BITS = {
    red: rgb(214, 55, 64, { pri: true }), gold: rgb(255, 214, 92, { pri: true }),
    brick1: rgb(150, 110, 98), brick2: rgb(118, 84, 78), brick3: rgb(182, 144, 128),
    stick: rgb(150, 96, 60), base: rgb(92, 80, 80),
  };
  function firecracker() {
    const m = Parts();
    for (const [x, y, w, col] of [[-7, -1, 3, BITS.red], [-1, -4, 2.4, BITS.gold], [2, 2, 3.4, BITS.red], [7, -2, 2.2, BITS.gold], [-3, 4, 2, BITS.red]]) {
      m.box(x - w / 2, x + w / 2, y - 1.4, y + 1.4, 0, 1.6, col);
    }
    m.cap([1, -1, 1.8], [6, 1, 1.8], 1.7, BITS.red);
    m.cap([6, 1, 2], [9, 2, 3.6], 0.6, BITS.gold);
    return m.list;
  }
  function brickRubble() {
    const m = Parts();
    m.box(-7, 0, -3, 2, 0, 4.4, BITS.brick1);
    m.box(-6.4, -1, -2.6, 0.4, 3.2, 5, BITS.brick3);
    m.box(1.4, 7, -1, 3.4, 0, 3.2, BITS.brick2);
    m.box(-2, 2.4, 3.4, 6, 0, 2.2, BITS.brick1);
    return m.list;
  }
  function jossSticks() {
    const m = Parts();
    m.box(-5.5, 5.5, -2.4, 2.4, 0, 2.2, BITS.base);
    for (const [x, h] of [[-3.4, 11], [0, 14], [3.4, 10]]) {
      m.cap([x, 0, 2], [x, 0, h], 0.6, BITS.stick);
      m.ball([x, 0, h + 1], [1.1, 1.1, 1.3], R.ember);
    }
    return m.list;
  }

  /* ---------- 廟埕石獅王：戴金冠、石鬃毛的大獅子 ---------- */
  const L = {
    body: rgb(140, 104, 72), body2: rgb(118, 86, 60), mane: rgb(126, 128, 142), mane2: rgb(152, 152, 160), face: rgb(174, 168, 166),
    eye: rgb(236, 228, 190, { glow: true, pri: true }), pupil: rgb(50, 26, 30, { glow: true, pri: true }), mouth: rgb(74, 48, 56, { pri: true }),
    fang: rgb(248, 244, 232, { pri: true }), red: rgb(164, 68, 58), foot: rgb(92, 90, 106), crown: rgb(255, 214, 92, { pri: true }), gem: rgb(214, 55, 64, { glow: true, pri: true }),
  };
  function bossRuins(f) {
    const m = Parts();
    const s = SWING[f], bob = LIFT[f] !== 0 ? 1.6 : 0;
    for (const side of [-1, 1]) {
      for (const [y, front] of [[11, 1], [-17, -1]]) {
        const fy = s * side * front * 6, up = LIFT[f] * side * front > 0 ? 3.5 : 0;
        m.cap([13 * side, y, 28], [15 * side, y + fy, 7 + up], 6.2, front > 0 ? L.body : L.body2);
        m.ball([15 * side, y + fy + 3, 5 + up], [7.6, 9.4, 5.2], L.foot, 2.8);
      }
    }
    m.ball([0, -6, 32 + bob], [18, 22, 15], L.body, 2.6);
    m.cap([0, -26, 36 + bob], [s * 4, -34, 58 + bob], 3.8, L.body2);
    m.ball([s * 4, -34, 63 + bob], [7, 6, 8], L.mane2, 2.2);
    for (const side of [-1, 1]) m.ball([19 * side, 6, 40 + bob], [6.4, 7, 7], L.red);
    // 一大圈石鬃毛
    m.ball([0, 10, 54 + bob], [24, 13, 22], L.mane, 2.2);
    for (let k = 0; k < 12; k++) {
      const a = (k / 12) * Math.PI * 2 + 0.26;
      m.ball([Math.cos(a) * 23, 14, 54 + bob + Math.sin(a) * 21], [6.6, 6, 6.6], k % 2 ? L.mane2 : L.mane);
    }
    m.ball([0, 20, 53 + bob], [16, 11, 14.6], L.face, 2.6);
    for (const side of [-1, 1]) {
      m.box(7 * side - 3.8, 7 * side + 3.8, 28.4, 31.4, 55 + bob, 61 + bob, L.eye);
      m.box(7 * side - 1.6, 7 * side + 1.6, 30.4, 32.4, 56 + bob, 59.6 + bob, L.pupil);
      m.box(7 * side - 4.6, 7 * side + 4.6, 28, 32, 61.4 + bob, 64.4 + bob, L.mouth);
      m.ball([14.5 * side, 12, 73 + bob], [5.4, 4, 6], L.mane2);
    }
    m.ball([0, 31, 46 + bob], [10.4, 6, 7], L.mane2, 2.4);
    m.box(-3.6, 3.6, 35.4, 38, 48.6 + bob, 52.4 + bob, L.mouth);
    m.box(-7, 7, 34, 37.6, 40.4 + bob, 45 + bob, L.mouth);
    for (const side of [-1, 1]) m.box(4.6 * side - 1.3, 4.6 * side + 1.3, 35.6, 38.4, 41 + bob, 45.6 + bob, L.fang);
    // 紅項圈和金鈴
    m.fn([-20, 20, 4, 30, 30, 36], (x, y, z) => z >= 31 + bob && z <= 35 + bob && (x / 18) ** 2 + ((y - 14) / 14) ** 2 <= 1 ? L.red : null);
    m.ball([0, 29, 30 + bob], [5, 3.6, 5.4], L.crown);
    // 金冠
    round(m, 12, 72, 82, (z) => (z >= 74 + bob && z <= 79 + bob ? 11 : 0), (x, y, z) => L.crown);
    for (const [x, y] of [[-9, 0], [0, 9], [9, 0], [0, -9], [0, 0]]) m.cap([x, y, 78 + bob], [x * 1.25, y * 1.25, (x || y ? 87 : 91) + bob], 2, L.crown);
    m.ball([0, 11.4, 77 + bob], [2.6, 2, 2.6], L.gem);
    return m.list;
  }

  /* ================= 第 3 關 ================= */
  const frostR = ramp(150, 170, 200), rockR = ramp(98, 116, 150), iceR = ramp(126, 200, 235);
  const T = {
    frost1: C(frostR[1]), frost2: C(frostR[2]), frost3: C(frostR[3]), frost4: C(frostR[4]),
    rock1: C(rockR[1]), rock2: C(rockR[2]), rock3: C(rockR[3]), rock4: C(rockR[4]),
    ice1: C(iceR[1]), ice2: C(iceR[2]), ice3: C(iceR[3]), ice4: C(iceR[4]),
    snow: rgb(236, 248, 255), window: rgb(255, 214, 120, { glow: true }), flame: rgb(255, 240, 170, { glow: true, pri: true }),
  };

  // 石燈籠：積雪的屋頂、亮著黃光的燈室
  function stoneLamp() {
    const m = Parts();
    round(m, 17, 0, 7, (z) => (z < 4 ? 17 : 13), (x, y, z) => (z < 4 ? T.frost2 : T.frost3));
    m.box(-5.5, 5.5, -5.5, 5.5, 6, 27, T.frost3);
    round(m, 15, 25, 30, () => 15, T.frost4);
    m.box(-11, 11, -11, 11, 29, 45, T.frost2);
    m.box(-8, 8, 10, 11.8, 31.4, 43, T.window);
    m.box(-4.4, 4.4, 11, 12.4, 33, 41, T.flame);
    for (const side of [-1, 1]) m.box(Math.min(10 * side, 11.8 * side), Math.max(10 * side, 11.8 * side), -8, 8, 31.4, 43, T.window);
    // 八角屋簷：下緣深色，上面積一層雪
    m.fn([-21, 21, -21, 21, 43, 55], (x, y, z) => {
      const half = 20 - (z - 43) * 1.55;
      if (z < 43 || z > 55 || abs(x) > half || abs(y) > half || abs(x) + abs(y) > half * 1.42) return null;
      return z > 49.5 ? T.snow : z > 45.4 ? T.frost2 : T.frost1;
    });
    m.ball([0, 0, 57], [2.8, 2.8, 3.4], T.frost4);
    m.ball([0, 0, 60], [2.4, 2.4, 1.8], T.snow);
    return m.list;
  }

  // 霜岩：蓋著雪的大石頭，插著兩根冰晶
  function frostRock() {
    const m = Parts();
    const boulder = (cx, cy, cz, rx, ry, rz) => m.fn([cx - rx, cx + rx, cy - ry, cy + ry, 0, cz + rz], (x, y, z) => {
      if ((abs(x - cx) / rx) ** 2.4 + (abs(y - cy) / ry) ** 2.4 + (abs(z - cz) / rz) ** 2.4 > 1 + (hash(x / 7 + 40, y / 7 + 40, Math.floor(z / 6)) - 0.5) * 0.55) return null;
      if (z > cz + rz * 0.6 + (hash(x / 4, y / 4, 61) - 0.5) * 7) return T.snow;
      const n = hash(x / 6, y / 6, Math.floor(z / 7));
      return n > 0.66 ? T.rock4 : n > 0.3 ? T.rock3 : T.rock2;
    });
    boulder(-2, -1, 15, 21, 18, 19);
    boulder(14, 9, 7, 10, 9, 11);
    boulder(-16, 9, 4, 7, 6, 7);
    for (const [a, b, r] of [[[9, -6, 26], [17, -8, 52], 3.4], [[-13, 1, 22], [-20, 3, 41], 2.8]]) {
      m.cap(a, b, r, T.ice3);
      m.cap(b, [b[0] + (b[0] - a[0]) * 0.18, b[1], b[2] + 6], r * 0.45, T.snow);
    }
    return m.list;
  }

  // 冰晶柱：一高兩矮的三根尖晶
  function icePillar() {
    const m = Parts();
    round(m, 22, 0, 5, (z) => 22 - z * 1.6, T.frost2);
    const shard = (cx, cy, top, half, leanX) => m.fn([cx - half - abs(leanX) * top, cx + half + abs(leanX) * top, cy - half, cy + half, 0, top], (x, y, z) => {
      const dx = x - cx - leanX * z, dy = y - cy;
      const h = Math.min(half, (top - z) * 0.55 + 0.8);
      // 切成菱形角柱，看起來才像晶體
      if (z > top || abs(dx) + abs(dy) > h * 1.35 || abs(dx) > h || abs(dy) > h) return null;
      return dx < -h * 0.35 ? T.ice4 : dx < h * 0.2 ? T.ice3 : dy > 0 ? T.ice2 : T.ice1;
    });
    shard(-14, 4, 42, 7, -0.12);
    shard(13, 6, 36, 6.5, 0.14);
    shard(0, -1, 68, 10, 0.02);
    m.cap([-4, 8, 30], [-3.4, 8.4, 52], 1.2, T.snow);
    return m.list;
  }

  // 蘆葦、帶藍光的小石頭、睡蓮
  const W = {
    stem: rgb(82, 168, 168), tip: rgb(150, 220, 210), head: rgb(196, 236, 224),
    rock1: rgb(88, 100, 140), rock2: rgb(120, 136, 176), glint: rgb(140, 240, 255, { glow: true, pri: true }),
    pad: rgb(60, 130, 96), pad2: rgb(96, 170, 120), white: rgb(250, 240, 250, { pri: true }), pink: rgb(255, 190, 210, { pri: true }), heart: rgb(255, 222, 110, { glow: true, pri: true }),
  };
  function reeds() {
    const m = Parts();
    [[-5, 0, -7, 0, 14], [-1.5, 1, -2, 2, 20], [2, -1, 4, -1, 16], [5, 1, 8, 2, 11], [0, -2, 1, -3, 12]].forEach(([x, y, tx, ty, h], i) => {
      m.cap([x, y, 0], [tx, ty, h], 0.75, W.stem);
      if (i % 2) m.cap([tx, ty, h - 3], [tx, ty, h + 1], 1.3, W.head);
      else m.ball([tx, ty, h + 0.6], [0.9, 0.9, 1.4], W.tip);
    });
    return m.list;
  }
  function glintRock() {
    const m = Parts();
    m.ball([-1.4, 0, 1.8], [6.4, 4.8, 4.6], W.rock1, 2.4);
    m.ball([-2.2, 0.4, 4.2], [3.6, 3, 2.2], W.rock2, 2.4);
    m.ball([5, 2, 1.2], [3.2, 2.8, 2.6], W.rock2, 2.4);
    m.box(0.4, 3, 3.4, 5.2, 2.6, 5, W.glint);
    return m.list;
  }
  function lilyPad() {
    const m = Parts();
    m.fn([-10, 10, -8, 8, 0, 1.6], (x, y, z) => {
      if (z > 1.6 || (x / 10) ** 2 + (y / 8) ** 2 > 1 || (y > 1 && abs(x - 1) < (y - 1) * 0.55)) return null;
      return (x / 6) ** 2 + (y / 4.8) ** 2 < 1 ? W.pad2 : W.pad;
    });
    for (let k = 0; k < 5; k++) {
      const a = (k / 5) * Math.PI * 2;
      m.ball([-3 + Math.cos(a) * 2.4, -1 + Math.sin(a) * 2.2, 3], [1.8, 1.8, 1.4], k % 2 ? W.white : W.pink);
    }
    m.ball([-3, -1, 4], [1.2, 1.2, 1.2], W.heart);
    return m.list;
  }

  /* ---------- 水圳巨龍：盤著身子的長龍，頭抬高、腳邊有水花 ---------- */
  const N = {
    body: rgb(54, 166, 190), back: rgb(44, 133, 176), leg: rgb(34, 104, 164), scale: rgb(177, 248, 255), horn: rgb(118, 232, 255, { pri: true }),
    eye: rgb(255, 230, 120, { glow: true, pri: true }), pupil: rgb(34, 40, 70, { glow: true, pri: true }), mouth: rgb(40, 56, 100, { pri: true }),
    fang: rgb(246, 252, 255, { pri: true }), water: rgb(85, 217, 255), foam: rgb(200, 244, 255),
  };
  function bossTemple(f) {
    const m = Parts();
    const phase = f ? ((f - 1) * Math.PI) / 2 : 0;
    const sway = f ? Math.sin(phase) : 0;
    // 身體：從尾巴一路盤到脖子
    // 往左右盤、中段拱起來：正面看得到身子，不會整條躲在頭後面
    const spine = (t) => [Math.sin(t * Math.PI * 2.4 + phase * 0.5) * 24 * (1 - t * t * 0.85), -38 + t * 46,
      9 + Math.max(0, Math.sin(t * Math.PI * 2.6 - 0.2)) * 17 + Math.sin(t * Math.PI * 2 + phase) * 2.2 + Math.max(0, t - 0.6) * 58];
    const STEPS = 28;
    for (let i = 0; i < STEPS; i++) {
      const t = i / (STEPS - 1);
      const [x, y, z] = spine(t);
      const r = 3.6 + Math.min(1, t * 1.7) * 5.4;
      m.ball([x, y, z], [r, r * 1.1, r], i % 3 === 0 ? N.back : N.body);
      if (i % 3 === 1) m.ball([x, y - 1, z + r * 0.9], [2, 2.4, 3], N.leg);
      if (i % 3 === 2 && t > 0.55) m.ball([x, y + r * 0.85, z - 1], [r * 0.5, 2, r * 0.45], N.scale);
      // 背鰭：一路排到脖子，側面看得出是龍
      if (i % 3 === 0 && i > 2) m.cap([x, y, z + r * 0.8], [x, y - 4, z + r + 4.6], 1.5, N.scale);
    }
    const tail = spine(0);
    m.ball([tail[0], tail[1] - 3, tail[2] + 2], [6, 3, 4.4], N.horn);
    for (const t of [0.3, 0.66]) {
      const [x, y, z] = spine(t);
      for (const side of [-1, 1]) {
        const step = sway * side * (t > 0.5 ? 3 : -3);
        m.cap([x + 6 * side, y, z], [x + 13 * side, y + 3 + step, 4], 3.2, N.leg);
        m.ball([x + 13.6 * side, y + 5 + step, 3], [4.6, 5, 3], N.leg);
      }
    }
    // 頭
    const hz = 38 + (f ? Math.abs(Math.cos(phase)) * 2 : 0);
    m.ball([0, 12, hz], [13, 12, 11], N.body, 2.6);
    m.ball([0, 23, hz - 3], [9, 9, 6.4], N.body, 2.4);
    m.box(-6.4, 6.4, 27, 31.6, hz - 8, hz - 5, N.mouth);
    for (const side of [-1, 1]) {
      m.box(4 * side - 1, 4 * side + 1, 29.6, 32.4, hz - 8.6, hz - 5.6, N.fang);
      m.ball([7 * side, 22.4, hz + 4.5], [3.2, 2.2, 2.8], N.eye);
      m.box(7 * side - 1, 7 * side + 1, 23, 25, hz + 3, hz + 6, N.pupil);
      m.box(3.4 * side - 1.2, 3.4 * side + 1.2, 30, 32.4, hz - 0.6, hz + 1.6, N.mouth);
      m.cap([7 * side, 8, hz + 8], [13 * side, 0, hz + 21], 2.2, N.horn);
      m.cap([11 * side, 2.6, hz + 17], [17 * side, 1, hz + 20], 1.5, N.horn);
      m.cap([8 * side, 28, hz - 2], [18 * side, 25 + sway * 2, hz + 4], 1, N.scale);
      m.ball([13.4 * side, 8, hz + 1], [3, 6, 7], N.leg, 2.2);
    }
    m.box(-2, 2, 4, 18, hz + 9.6, hz + 12.4, N.scale);
    return m.list;
  }

  Object.assign(PGS.SpriteModels, {
    stone_lion: { name: '石獅', size: 0.8, frames: 1, obstacle: 0, build: stoneLion },
    incense_burner: { name: '香爐', size: 0.64, frames: 1, obstacle: 1, build: incenseBurner },
    lantern_post: { name: '紅燈籠柱', size: 0.76, frames: 1, obstacle: 2, build: lanternPost },
    firecracker: { name: '鞭炮紙屑', size: 0.59, frames: 1, decor: true, build: firecracker },
    brick_rubble: { name: '碎磚', size: 0.59, frames: 1, decor: true, outline: true, build: brickRubble },
    joss_sticks: { name: '香腳', size: 0.59, frames: 1, decor: true, build: jossSticks },
    boss_ruins: { name: '廟埕石獅王', size: 0.82, frames: 5, build: bossRuins },
    stone_lamp: { name: '石燈籠', size: 0.76, frames: 1, obstacle: 0, build: stoneLamp },
    frost_rock: { name: '霜岩', size: 0.7, frames: 1, obstacle: 1, build: frostRock },
    ice_pillar: { name: '冰晶柱', size: 0.66, frames: 1, obstacle: 2, build: icePillar },
    reeds: { name: '蘆葦', size: 0.59, frames: 1, decor: true, build: reeds },
    glint_rock: { name: '藍光石', size: 0.59, frames: 1, decor: true, outline: true, build: glintRock },
    lily_pad: { name: '睡蓮', size: 0.59, frames: 1, decor: true, build: lilyPad },
    boss_temple: { name: '水圳巨龍', size: 0.86, frames: 5, build: bossTemple },
  });
})(window);
