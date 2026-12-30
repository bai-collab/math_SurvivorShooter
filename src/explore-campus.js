/*
 * 北園國小校園圖的立體畫法（2.5D）。位置全部由 explore.js 傳進來（建築腳印＝碰撞框、樹的座標、跑道），
 * 這裡只決定長相。共用的工具（斜投影盒子、影子、樹、貼圖）在 explore-art.js。
 */
(function (global) {
  'use strict';

  const PGS = (global.PGS = global.PGS || {});
  let state = null;

  function scene(P) {
    const A = PGS.ExploreArt;
    const SX = A.SHADOW_X, SY = A.SHADOW_Y;
    const LEAN_OF = (z) => A.LEAN * z;
    const { R, rgbOf, hash, noise, mod, block, flat, castRect, castPoly, pt, lit, prism, vault, pyramid, dome, post } = A;
    const T = P.track;
    const B = P.buildings;

    /* ---------- 地面 ---------- */

    // 石板鋪面：比草地高一階，右下緣露出側面
    function paved(s, x0, y0, x1, y1) {
      s.rect(x0 - 0.5, y0 - 0.5, x1 + 0.5, y1 + 2, rgbOf('#6f624c'));
      s.rect(x0, y0 + 0.0, x1, y1 + 1, rgbOf('#9a8c6e'));
      s.rect(x0, y0, x1, y1, (x, y) => {
        const row = Math.floor((y - y0) / 6), u = mod(x - x0 + (row & 1) * 6, 12), v = mod(y - y0, 6);
        if (x - x0 < 1 || y - y0 < 1) return rgbOf('#f4ecd2');
        if (u < 0.5 || v < 0.5) return rgbOf('#b8ab8c');
        const n = hash((x - x0 + (row & 1) * 6) / 12, row, 9);
        return rgbOf(n > 0.66 ? '#ddd2b4' : n > 0.33 ? '#d6caab' : '#cfc3a4');
      });
    }
    // 紅磚地：人字拼
    function brick(s, x0, y0, x1, y1) {
      s.rect(x0 - 0.5, y0 - 0.5, x1 + 0.5, y1 + 2, rgbOf('#5f3c36'));
      s.rect(x0, y0, x1, y1 + 1, rgbOf('#8a5a4c'));
      s.rect(x0, y0, x1, y1, (x, y) => {
        const row = Math.floor((y - y0) / 3), u = mod(x - x0 + (row & 1) * 3.5, 7), v = mod(y - y0, 3);
        if (x - x0 < 1 || y - y0 < 1) return rgbOf('#dcae96');
        if (u < 0.5 || v < 0.5) return rgbOf('#9a6557');
        const n = hash((x - x0 + (row & 1) * 3.5) / 7, row, 21);
        return rgbOf(n > 0.7 ? '#c7937c' : n > 0.3 ? '#bd8772' : '#ad7764');
      });
    }

    // 跑道形（中間直線、兩端半圓）裡的點離邊緣多遠（往內為正）
    function stadium(x, y, inset) {
      const straight = T.rx - T.cap;
      const dx = Math.max(0, Math.abs(x - T.cx) - straight) / (T.cap - inset), dy = (y - T.cy) / (T.ry - inset);
      return dx * dx + dy * dy <= 1;
    }

    function* ground(s) {
      yield* A.grassSteps(s, P.mapW, P.mapH);

      // 校外馬路：人行道比柏油高一階，路緣石看得到側面
      s.rect(0, 322, P.mapW, 333, (x, y) => (mod(x, 9) < 0.5 || mod(y - 322, 5.5) < 0.5 ? rgbOf('#b3aa92') : rgbOf(hash(x / 9, (y - 322) / 5.5, 3) > 0.5 ? '#d3cbb2' : '#cbc2a8')));
      s.rect(0, 333, P.mapW, 336, (x) => rgbOf(mod(x, 14) < 0.6 ? '#4f4a40' : '#8d8470'));
      s.rect(0, 333, P.mapW, 334, rgbOf('#f2ecd6'));
      s.rect(0, 336, P.mapW, 338, rgbOf('#2b2e37'));
      s.rect(0, 338, P.mapW, 350, (x, y, i, j) => rgbOf(hash(i, j, 8) > 0.9 ? '#565b68' : '#4a4e5a'));
      for (let x = 6; x < P.mapW; x += 22) s.rect(x, 343, x + 11, 344.5, rgbOf('#f4f0dc'));

      yield;
      brick(s, 108, 242, 164, 314);
      yield;
      brick(s, P.gate.minX, 314, P.gate.maxX, 322);
      brick(s, 30, 290, 108, 298);
      yield;
      for (const r of [[110, 196, 122, 242], [60, 196, 276, 210], [146, 130, 164, 196], [280, 176, 298, 238], [328, 128, 366, 162],
        [420, 152, 430, 214], [330, 202, 430, 212], [298, 238, 350, 248], [164, 246, 282, 254]]) { paved(s, ...r); yield; }

      yield;
      // 操場（校園最北邊）：跑道有高起的水泥邊，裡面的草皮割出條紋
      const TRACK = rgbOf('#b4563f'), TRACK2 = rgbOf('#a94e39'), LINE = rgbOf('#f1e8d2');
      const inStraight = (x, y) => x >= 22 && x < 352 && y >= 106 && y < 126;
      const trackShape = (x, y, grow) => stadium(x, y, -grow) || (x >= 22 - grow && x < 352 + grow && y >= 106 - grow && y < 126 + grow);
      // 大塊的跑道分橫條畫，中間讓畫面喘口氣
      for (let band = 24; band < 132; band += 12) { s.rect(14, band, 366, band + 12, (x, y) => {
        if (trackShape(x, y, 0)) return null;
        if (trackShape(x, y, 1.6)) return rgbOf('#d9d2c0');
        if (trackShape(x, y - 2.5, 1.6)) return rgbOf('#7a7262'); // 邊緣的側面
        if (trackShape(x - 2, y - 4, 1.6)) return rgbOf('#3f6f36');
        return null;
      }); yield; }
      for (let band = 40; band < 128; band += 8) { s.rect(20, band, 356, band + 8, (x, y, i, j) => {
        if (!trackShape(x, y, 0)) return null;
        if (stadium(x, y, 12)) {
          // 草皮：凹在跑道裡面，上緣有一道影子
          if (!stadium(x, y - 2, 12)) return rgbOf('#3b6c34');
          const c = mod(x, 26) < 13 ? '#67ae4f' : '#5c9f47';
          return rgbOf(hash(i, j >> 1, 5) > 0.95 ? '#79bc5c' : c);
        }
        for (const inset of [0.5, 5, 9]) if (stadium(x, y, inset) && !stadium(x, y, inset + 1)) return LINE;
        if (inStraight(x, y) && !stadium(x, y, 0)) {
          if (mod(y - 106, 5) < 0.7 && y > 108) return LINE;
        }
        return hash(i, j, 13) > 0.8 ? TRACK2 : TRACK;
      }); yield; }
      s.rect(T.cx - 0.5, T.cy - T.ry + 12, T.cx + 0.5, T.cy + T.ry - 12, rgbOf('#d7ead0'));
      s.ellipse(T.cx, T.cy, 11, 8, (x, y) => (((x - T.cx) / 9.8) ** 2 + ((y - T.cy) / 6.8) ** 2 > 1 ? rgbOf('#d7ead0') : null));

      yield;
      // 籃球場
      s.rect(316.5, 56.5, 359.5, 123, rgbOf('#4f5f68'));
      s.rect(318, 58, 358, 120, (x, y, i, j) => rgbOf(hash(i, j, 17) > 0.9 ? '#66b8a4' : '#5fae9b'));
      const frame = (x0, y0, x1, y1) => {
        s.rect(x0, y0, x1, y0 + 1, LINE); s.rect(x0, y1 - 1, x1, y1, LINE);
        s.rect(x0, y0, x0 + 1, y1, LINE); s.rect(x1 - 1, y0, x1, y1, LINE);
      };
      for (const y of [61, 104]) { s.rect(330, y, 346, y + 13, rgbOf('#c4694e')); frame(330, y, 346, y + 13); }
      frame(320, 60, 356, 118);
      s.rect(321, 89, 355, 90, LINE);
      s.ellipse(338, 89, 7, 7, (x, y) => rgbOf(Math.hypot(x - 338, y - 89) > 5.8 ? '#f1e8d2' : '#c4694e'));

      // 益昌樓東側的小球場
      s.rect(291, 205, 333, 230, rgbOf('#3c6b52'));
      s.rect(292, 206, 332, 228, rgbOf('#4f9a72'));
      for (const x of [296, 316]) { s.rect(x, 210, x + 12, 224, rgbOf('#d99a72')); frame(x, 210, x + 12, 224); }
      frame(293, 207, 331, 227);

      // 一畝田：高起的田埂，裡面是凹下去的水田和秧苗
      s.rect(361, 159, 419, 202, rgbOf('#5d4228'));
      s.rect(362, 160, 418, 200, rgbOf('#a9854f'));
      s.rect(362, 160, 418, 198, (x, y, i, j) => rgbOf(hash(i >> 1, j >> 1, 4) > 0.7 ? '#d8bc80' : '#c4a468'));
      s.rect(362, 160, 418, 161, rgbOf('#ecd9a2'));
      s.rect(365, 163, 415, 195, rgbOf('#4f3a26'));
      s.rect(365, 166, 415, 195, (x, y, i, j) => rgbOf(mod(y - 166, 5.5) > 4.5 ? '#9cc9c0' : hash(i >> 2, j, 6) > 0.93 ? '#b8e0d8' : '#6e9f98'));
      for (let y = 170; y < 195; y += 5.5) {
        for (let x = 368 + (Math.round(y / 5.5) & 1 ? 3 : 0); x < 413; x += 6) {
          s.rect(x + 0.5, y, x + 3.5, y + 1, rgbOf('#3f6f6a'));
          s.rect(x, y - 3, x + 1, y, rgbOf('#5f9a2e'));
          s.rect(x + 1, y - 4.5, x + 2, y, rgbOf('#b6e264'));
          s.rect(x + 2, y - 3, x + 3, y, rgbOf('#7fb83a'));
        }
      }

      // 稻穀埕：曬穀蓆和兩堆稻穀
      paved(s, 328, 158, 356, 180);
      for (const x of [330, 345]) {
        s.rect(x, 168, x + 10, 178, rgbOf('#a8863f'));
        s.rect(x + 0.5, 168, x + 9.5, 177, (px, py, i, j) => rgbOf(hash(i, j, 2) > 0.5 ? '#f2cf74' : '#e0b657'));
        s.ellipse(x + 5, 172.5, 3.4, 2.6, (px, py) => rgbOf(py < 172 && px < x + 5.5 ? '#ffe9a0' : '#cf9f45'));
      }

      yield;
      // 停車場
      s.rect(351, 215, 407, 258, rgbOf('#5d5f66'));
      s.rect(352, 216, 406, 256, (x, y, i, j) => rgbOf(hash(i, j, 19) > 0.88 ? '#96989e' : '#8b8d92'));
      for (let y = 218; y <= 254; y += 7) s.rect(381, y, 404, y + 0.8, rgbOf('#e6e6e6'));

      // 調色盤（大門右手邊的草地裝置藝術）
      s.ellipse(184, 285, 13.5, 6.5, rgbOf('#8d877a'));
      s.ellipse(184, 283, 13, 6, (x, y) => rgbOf(y < 280 && x < 188 ? '#fffdf4' : '#ece6d6'));
      for (const [color, ox, oy] of [['#e8483c', -8, 0], ['#f4c23c', -4, 3], ['#5ab85c', 5, 3], ['#4a8ae0', 8, -1]]) s.ellipse(184 + ox, 283 + oy, 2, 1.4, rgbOf(color));

      // 沙坑：邊框高起、沙面凹下
      s.rect(203, 278, 239, 307, rgbOf('#6d5c42'));
      s.rect(204, 279, 238, 304, rgbOf('#c8b48a'));
      s.rect(204, 279, 238, 280, rgbOf('#f0e2bc'));
      s.rect(206, 281, 236, 302, rgbOf('#a9936a'));
      s.rect(207, 283, 236, 302, (x, y, i, j) => rgbOf(hash(i, j, 5) > 0.93 ? '#d8c690' : hash(i, j, 6) > 0.95 ? '#fffbe8' : '#f3ead0'));

      // 天橋在地上的影子
      s.rect(266, 178, 280, 200, (x, y, i, j) => ((i + j) & 1 ? rgbOf('#5c6450') : null));
    }

    /* ---------- 高的東西 ---------- */
    const objects = [];
    const add = (o) => objects.push(o);
    const box = (b) => [b.minX, b.minY, b.maxX, b.maxY];

    // 南棟：二層樓、一樓走廊、屋頂有女兒牆和太陽能板
    function mainBlock(b, { stairwell } = {}) {
      const H = 24;
      const look = { wall: '#f1e6cc', trim: '#c4683c', column: '#f6efdc' };
      const w = b.maxX - b.minX, d = b.maxY - b.minY;
      add({
        base: () => b.maxY,
        shadows: [castRect(...box(b), H)],
        draw(s) {
          block(s, ...box(b), 0, H, {
            front: A.classroomFront(w, H, look),
            side: A.classroomSide(d, H, look),
            top: A.roofTop('#b9bcb6', w, d, 2),
          });
          const panels = Math.floor((w - (stairwell ? 34 : 6)) / 17);
          for (let n = 0; n < panels; n++) A.solarPanel(s, b.minX + 5 + n * 17, b.minY + 6, 14, 13, H);
          if (stairwell) {
            block(s, b.maxX - 30, b.minY + 4, b.maxX - 12, b.minY + 14, H, H + 9, {
              front: (u, z) => (z > H + 7.4 ? R('#c4683c')[3] : u > 3 && u < 8 && z < H + 6 ? rgbOf('#5a4038') : R('#efe3c6')[3]),
              side: flat(R('#efe3c6')[1]),
              top: A.roofTop('#c9cbc4', 18, 10, 1.2),
            });
          }
        },
      });
    }

    mainBlock(B.mainEast, { stairwell: true });
    mainBlock(B.mainWest);

    // 一般教室棟：牆面色、幾層樓、屋頂放幾片太陽能板
    function school(b, H, look, roofHex, rows = 1) {
      const w = b.maxX - b.minX, d = b.maxY - b.minY;
      return (s) => {
        block(s, ...box(b), 0, H, { front: A.classroomFront(w, H, look), side: A.classroomSide(d, H, look), top: A.roofTop(roofHex, w, d, 2) });
        const panels = Math.floor((w - 4) / 15);
        for (let n = 0; n < panels; n++) for (let r = 0; r < rows; r++) A.solarPanel(s, b.minX + 3 + n * 15 + (w - 4 - panels * 15) / 2, b.minY + 4 + r * 10, 12.5, Math.min(12, d - 8), H);
      };
    }

    // 西北棟與側翼
    const grey = { wall: '#dcd8cc', trim: '#6f8f9e', column: '#eeeae0' };
    add({ base: () => B.northWest.maxY, shadows: [castRect(...box(B.northWest), 20)], draw: school(B.northWest, 20, grey, '#a9aeb2') });
    add({ base: () => B.northWestWing.maxY, shadows: [castRect(...box(B.northWestWing), 17)], draw: school(B.northWestWing, 17, grey, '#a9aeb2') });

    // 益昌樓：橘色三層，東端是白色樓梯間
    {
      const b = B.yichang, H = 26, w = 92, d = b.maxY - b.minY;
      const look = { wall: '#ec8448', trim: '#f3e6c8', column: '#f8d0a0' };
      const west = { minX: b.minX, minY: b.minY, maxX: b.minX + w, maxY: b.maxY };
      add({
        base: () => b.maxY,
        shadows: [castRect(...box(b), H)],
        draw(s) {
          school(west, H, look, '#aab0b4')(s);
          const x0 = b.minX + w;
          block(s, x0, b.minY, b.maxX, b.maxY, 0, H + 7, {
            front: (u, z) => {
              const t = R('#eee7d6');
              if (z > H + 5) return R('#d9622c')[3];
              if (u > 9 && u < 21 && z < 12) return u > 14.6 && u < 15.4 ? R('#d9622c')[1] : z > 10.5 ? R('#d9622c')[1] : rgbOf(z > 7 ? '#8fc0e0' : '#7a4a38');
              if (mod(z, 8.5) > 4 && mod(z, 8.5) < 7 && u > 3 && u < b.maxX - x0 - 3 && mod(u, 7) > 2 && z > 12) return rgbOf('#4f7fb0');
              return u < 1.5 ? t[4] : t[3];
            },
            side: (v, z) => (z > H + 5 ? R('#d9622c')[1] : R('#eee7d6')[1]),
            top: A.roofTop('#cfccc0', b.maxX - x0, d, 2),
          });
        },
      });
    }

    // 天橋：二樓高的走道，底下可以走過去
    add({
      base: () => 176,
      shadows: [castRect(266, 172, 274, 200, 6)],
      draw(s) {
        for (const x of [263.5, 273]) post(s, x, 199, 11, '#8b7f74', 1.6);
        block(s, 262, 172, 274, 200, 11, 14, {
          front: flat(R('#8b7f74')[2]), side: flat(R('#8b7f74')[1]),
          top: (u, v) => (u < 1.5 ? R('#8b7f74')[4] : u > 10.5 ? R('#8b7f74')[1] : R('#c2b8a6')[mod(v, 4) < 1 ? 2 : 3]),
        });
      },
    });

    // 圓頂司令台
    {
      const b = B.stage;
      add({
        base: () => b.maxY,
        shadows: [castRect(...box(b), 18)],
        draw(s) {
          block(s, ...box(b), 0, 11, {
            front: (u, z) => (z > 9 ? R('#e4ded0')[4] : mod(u, 4.5) < 1.6 ? R('#c9c4b8')[4] : z < 7 ? rgbOf('#4f4652') : R('#c9c4b8')[3]),
            side: (v, z) => R('#c9c4b8')[z > 9 ? 2 : 1],
            top: flat(R('#d8d4c8')[3]),
          });
          dome(s, 190, 142, 10, 11, '#9aa6b4');
          post(s, 190 - LEAN_OF(21), 142 - 21, 5, '#e6d9a8', 1.6);
        },
      });
    }

    // 體育館：大拱頂，右半邊鋪太陽能板
    {
      const b = B.gym, w = b.maxX - b.minX, d = b.maxY - b.minY;
      const wall = R('#c4cbba'), roof = R('#93a392');
      add({
        base: () => b.maxY,
        shadows: [castRect(...box(b), 24)],
        draw(s) {
          vault(s, ...box(b), 16, 13, {
            front: (u, z, zAt) => {
              if (z > zAt(u) - 3) return wall[2];
              if (u > 27 && u < 45 && z < 13) return u > 35.4 && u < 36.6 ? wall[4] : z > 11 ? wall[1] : rgbOf(z > 7 ? '#8fc0e0' : '#4f6070');
              if (z > 15 && z < 21 && mod(u, 11) > 3) return rgbOf(mod(u + z, 9) < 1.5 ? '#cfeaf8' : '#4f7fb0');
              if (z > 13.6 && z < 15) return wall[4];
              if (mod(u, 12) < 1.5) return wall[4];
              return z < 1.5 ? wall[1] : wall[3];
            },
            side: (v, z) => (z > 14 ? wall[2] : mod(v, 10) > 3 && mod(v, 10) < 7 && z > 5 && z < 12 ? rgbOf('#2c4a6e') : wall[1]),
            roof: (u, v, level) => {
              if (u > w * 0.56 && u < w * 0.92 && v > 5 && v < d - 6) {
                if (mod(v, 9) < 1 || mod(u, 8.5) < 0.8) return rgbOf('#9fb6d2');
                return rgbOf(u > w * 0.76 ? '#244a82' : mod(u + v, 13) < 3 ? '#4a7fc4' : '#2f62a8');
              }
              return roof[mod(v, 8) < 0.9 ? Math.max(0, level - 1) : level];
            },
          });
        },
      });
    }

    // 百年校史牆：紅瓦頂的磚牆，上面七塊年代彩色牌
    {
      const b = B.historyWall, w = b.maxX - b.minX;
      const colors = ['#ed6a5a', '#f4a942', '#f4df5e', '#73c980', '#65bce8', '#b77bdb', '#f28fb0'];
      add({
        base: () => b.maxY,
        shadows: [castRect(...box(b), 13)],
        draw(s) {
          block(s, ...box(b), 0, 12, {
            front: (u, z) => {
              const n = Math.floor((u - 1.5) / 6), bu = mod(u - 1.5, 6);
              if (z > 3 && z < 10 && n >= 0 && n < 7 && bu < 4.6) return R(colors[n])[z > 8.8 ? 4 : z < 4.2 ? 1 : 3];
              return z > 10.5 ? R('#efe2c6')[2] : R('#efe2c6')[z < 1.5 ? 1 : 3];
            },
            side: flat(R('#efe2c6')[1]),
          });
          block(s, b.minX - 1.5, b.minY - 1, b.maxX + 1.5, b.maxY + 1, 12, 14.5, {
            front: flat(R('#a8584a')[2]), side: flat(R('#a8584a')[1]),
            top: (u, v) => (mod(u, 3) < 0.7 ? R('#a8584a')[1] : R('#a8584a')[v < 3 ? 2 : 4]),
          });
        },
      });
    }

    // 車棚：細柱撐起紅色斜屋頂，底下停腳踏車
    {
      const b = B.carShed, red = R('#c05046');
      add({
        base: () => b.maxY,
        shadows: [castRect(...box(b), 10)],
        draw(s) {
          for (let y = b.minY + 5; y < b.maxY - 2; y += 8) {
            for (const x of [b.minX + 2.5, b.maxX - 2.5]) s.ellipse(x, y - 1.5, 2.4, 2.4, (px, py) => (Math.hypot(px - x, py - y + 1.5) > 1.2 ? rgbOf('#2b2f3a') : null));
            s.line(b.minX + 2.5, y - 1.5, b.maxX - 2.5, y - 1.5, 0.9, rgbOf('#e8483c'));
          }
          for (const y of [b.minY + 1, (b.minY + b.maxY) / 2, b.maxY - 1]) { post(s, b.minX + 1, y, 11, '#8b8d92', 1.4); post(s, b.maxX - 1, y, 8, '#8b8d92', 1.4); }
          s.poly([pt(b.minX - 1, b.minY - 1, 13), pt(b.maxX + 1, b.minY - 1, 9), pt(b.maxX + 1, b.maxY + 1, 9), pt(b.minX - 1, b.maxY + 1, 13)],
            (x, y) => red[mod(y, 5) < 1 ? 1 : 3]);
          s.poly([pt(b.minX - 1, b.maxY + 1, 13), pt(b.maxX + 1, b.maxY + 1, 9), pt(b.maxX + 1, b.maxY + 1, 7.5), pt(b.minX - 1, b.maxY + 1, 11.5)], red[1]);
          s.line(b.minX - 1 - LEAN_OF(13), b.minY - 14, b.minX - 1 - LEAN_OF(13), b.maxY - 12, 1, red[4]);
        },
      });
    }

    // 東南斜棟
    {
      const foot = B.southEast.p.slice(0, -1), H = 19;
      const wall = R('#d8d8ce');
      // 這棟是斜的：主角所在的 x 上，前緣的 y 是多少
      const front = (x) => {
        let best = null;
        for (let i = 0; i < foot.length; i++) {
          const a = foot[i], b = foot[(i + 1) % foot.length];
          if (x < Math.min(a[0], b[0]) || x > Math.max(a[0], b[0]) || a[0] === b[0]) continue;
          const y = a[1] + ((b[1] - a[1]) * (x - a[0])) / (b[0] - a[0]);
          if (best === null || y > best) best = y;
        }
        return best === null ? (x < 246 ? 297 : 267) : best;
      };
      add({
        base: front,
        x0: 246, x1: 333,
        shadows: [castPoly(foot, H)],
        draw(s) {
          prism(s, foot, H, {
            wall: (u, z, level, len) => {
              if (z > H - 2.5) return R('#6f8f9e')[level];
              if (z < 1.5) return wall[1];
              const bu = mod(u - 3, 10);
              if (u > 3 && u < len - 3 && bu < 5.5 && ((z > 3.5 && z < 8) || (z > 11 && z < 15))) return rgbOf(level > 1 ? (bu < 1 ? '#cfeaf8' : '#4f7fb0') : '#2c4a6e');
              return wall[z > 8.6 && z < 10 ? Math.min(4, level + 1) : level];
            },
            top: (x, y) => R('#b4b9bc')[hash(x * 2, y * 2, 5) > 0.9 ? 2 : 3],
          });
          const up = (x, y, z) => pt(x, y, H + z);
          for (let k = 0; k < 6; k++) {
            const sx = 300 - k * 8.5, sy = 265 + k * 5.6;
            const a = up(sx, sy, 3), b = up(sx + 15, sy + 5.5, 3), c = up(sx + 12, sy + 9.5, 0.5), d = up(sx - 3, sy + 4, 0.5);
            s.poly([a, b, c, d].map(([x, y]) => [x + 1.5, y + 2]), rgbOf('#6c7078'));
            s.poly([a, b, c, d], (x, y, i, j) => rgbOf(mod(i + j, 14) < 3 ? '#4a7fc4' : '#2c5a9e'));
            s.line(a[0], a[1], b[0], b[1], 1, rgbOf('#d6ecff'));
            s.line(d[0], d[1], c[0], c[1], 1, rgbOf('#1f3350'));
          }
        },
      });
    }

    // 弧頂禮堂
    {
      const b = B.hall, w = b.maxX - b.minX, d = b.maxY - b.minY;
      const wall = R('#f0dfc0'), roof = R('#a3a9ae');
      add({
        base: () => b.maxY,
        shadows: [castRect(...box(b), 20)],
        draw(s) {
          vault(s, ...box(b), 13, 9, {
            front: (u, z, zAt) => {
              if (z > zAt(u) - 2.5) return R('#c4683c')[3];
              if (u > 13 && u < 25 && z < 10) return u > 18.6 && u < 19.4 ? wall[4] : z > 8.6 ? R('#8a4a38')[1] : R('#8a5a40')[3];
              if ((u > 3 && u < 9.5) || (u > 28.5 && u < 35)) if (z > 3 && z < 9) return rgbOf(mod(u + z, 7) < 1.5 ? '#cfeaf8' : '#4f7fb0');
              if (Math.hypot(u - w / 2, z - 16) < 3) return rgbOf(Math.hypot(u - w / 2, z - 16) < 2 ? '#4f7fb0' : '#f8f4e6');
              return wall[z < 1.5 ? 1 : mod(u, 9.5) < 1 ? 4 : 3];
            },
            side: (v, z) => (mod(v, 9) > 3 && mod(v, 9) < 6 && z > 3 && z < 9 ? rgbOf('#2c4a6e') : wall[z > 11 ? 2 : 1]),
            roof: (u, v, level) => {
              if (u > w * 0.28 && u < w * 0.9 && v > 4 && v < d - 6) {
                if (mod(v, 7) < 1 || mod(u, 7.5) < 0.8) return rgbOf('#9fb6d2');
                return rgbOf(u > w * 0.68 ? '#244a82' : '#2f62a8');
              }
              return roof[mod(v, 6) < 0.9 ? Math.max(0, level - 1) : level];
            },
          });
        },
      });
    }

    // 警衛室
    {
      const b = B.guard;
      add({
        base: () => b.maxY,
        shadows: [castRect(...box(b), 18)],
        draw(s) {
          block(s, ...box(b), 0, 12, {
            front: (u, z) => (u > 2 && u < 8 && z < 9 ? rgbOf(z > 5 ? '#8fc0e0' : '#6a4a38') : u > 10 && u < 16 && z > 3.5 && z < 9 ? rgbOf(mod(u + z, 6) < 1.3 ? '#cfeaf8' : '#4f7fb0') : R('#e6c890')[z > 10.5 ? 1 : 3]),
            side: (v, z) => R('#e6c890')[v > 3 && v < 9 && z > 4 && z < 8.5 ? 0 : 1],
          });
          pyramid(s, ...box(b), 12, 8, '#5fa882');
        },
      });
    }

    // 溜滑梯塔＋藍綠旋轉滑道＋磨石滑梯
    {
      const b = B.slideTower;
      add({
        base: () => b.maxY,
        shadows: [castRect(...box(b), 26)],
        draw(s) {
          block(s, ...box(b), 0, 21, {
            front: (u, z) => (u > 3 && u < 9 && z < 9 ? rgbOf('#5a4a50') : mod(z, 7) < 1 ? R('#c9c2b4')[1] : u < 2 ? R('#c9c2b4')[4] : R('#c9c2b4')[3]),
            side: (v, z) => R('#c9c2b4')[mod(z, 7) < 1 ? 0 : 1],
            top: flat(R('#c9c2b4')[2]),
          });
          for (const [x, y] of [[b.minX + 1, b.minY + 1], [b.maxX - 1, b.minY + 1], [b.minX + 1, b.maxY - 1], [b.maxX - 1, b.maxY - 1]]) post(s, x - LEAN_OF(21), y - 21, 8, '#e8b03c', 1.4);
          pyramid(s, ...box(b), 29, 9, '#d8574a', 2);
        },
      });
      // 滑道：從塔上一路繞下來（座標是地面上的投影位置和離地高度）
      const tube = [[238, 266, 19], [230, 263, 16], [225, 269, 13], [228, 276, 10], [233, 281, 7], [226, 286, 4], [218, 287, 2]];
      add({
        base: () => 281,
        shadows: tube.slice(1).map(([x, y], i) => [[tube[i][0] + tube[i][2] * SX, tube[i][1] + tube[i][2] * SY - 2], [x + tube[i + 1][2] * SX, y + tube[i + 1][2] * SY - 2], [x + tube[i + 1][2] * SX, y + tube[i + 1][2] * SY + 2], [tube[i][0] + tube[i][2] * SX, tube[i][1] + tube[i][2] * SY + 2]]),
        draw(s) {
          for (const i of [2, 4]) post(s, tube[i][0], tube[i][1], tube[i][2], '#8b8d92', 1.6);
          for (let i = 0; i + 1 < tube.length; i++) {
            const c = R(i & 1 ? '#35ac9c' : '#5562dc');
            const a = pt(...tube[i]), e = pt(...tube[i + 1]);
            s.line(a[0], a[1] + 1.2, e[0], e[1] + 1.2, 5.6, c[1]);
            s.line(a[0], a[1], e[0], e[1], 4.4, c[3]);
            s.line(a[0], a[1] - 1.2, e[0], e[1] - 1.2, 1.4, c[4]);
            s.ellipse(e[0], e[1], 2.8, 2.8, c[2]);
          }
        },
      });
      add({
        base: () => 290,
        draw(s) {
          const a = pt(245, 276, 15), e = pt(236, 294, 1);
          s.poly([[a[0] - 1, a[1]], [a[0] + 4, a[1]], [e[0] + 5, e[1]], [e[0] - 1, e[1]]], R('#cdc5b4')[3]);
          s.line(a[0] - 1, a[1], e[0] - 1, e[1], 1.2, R('#cdc5b4')[4]);
          s.line(a[0] + 4, a[1], e[0] + 5, e[1], 1.6, R('#8a8478')[2]);
        },
      });
    }

    // 彩虹階梯：越往北越高的六階；階梯可以走上去，所以排在主角後面
    add({
      base: () => 230,
      shadows: [castRect(280, 232, 307, 244, 9)],
      draw(s) {
        const rainbow = ['#ed6a5a', '#f4a942', '#f4df5e', '#73c980', '#65bce8', '#b77bdb'];
        rainbow.forEach((hex, i) => {
          const c = R(hex), y = 232 + i * 3.4, h = (6 - i) * 2;
          block(s, 280, y, 307, y + 3.4, 0, h, { front: (u, z) => c[z > h - 0.8 ? 3 : 1], side: flat(c[0]), top: (u, v) => c[v < 0.8 ? 2 : 4] });
        });
        for (const x of [279, 308]) {
          post(s, x, 233, 19, '#a9aeb8', 1.6);
          post(s, x, 251, 8, '#a9aeb8', 1.6);
          s.line(x - LEAN_OF(19), 214, x - LEAN_OF(8), 243, 1.4, R('#c6ccd6')[x < 290 ? 4 : 2]);
        }
      },
    });

    // 小球場旁的白色遮棚（L 形，柱子撐高）
    add({
      base: () => 228,
      shadows: [castRect(288, 198, 344, 204, 10), castRect(332, 198, 344, 228, 10)],
      draw(s) {
        for (const [x, y] of [[289, 204], [333, 204], [343, 199], [333, 228], [343, 228]]) post(s, x, y, 10, '#8d877a', 1.4);
        const roof = [[288, 198], [344, 190], [344, 230], [332, 228], [332, 204], [288, 204]].map(([x, y]) => pt(x, y, 10));
        s.poly(roof.map(([x, y]) => [x, y + 2]), R('#e9e2d3')[1]);
        s.poly(roof, (x, y) => R('#efe9da')[mod(x + y * 0.3, 7) < 1 ? 2 : 3]);
        s.line(roof[0][0], roof[0][1], roof[1][0], roof[1][1], 1, R('#efe9da')[4]);
      },
    });

    // 稻穀埕棚架
    add({
      base: () => 164,
      shadows: [castRect(327, 156, 357, 164, 12)],
      draw(s) {
        for (const x of [329, 342, 355]) post(s, x, 164, 12, '#94453a', 2);
        const tin = R('#7d8488');
        s.poly([pt(325, 154, 16), pt(359, 154, 16), pt(359, 167, 11), pt(325, 167, 11)], (x, y) => tin[mod(x, 4) < 1 ? 2 : 3]);
        s.poly([pt(325, 167, 11), pt(359, 167, 11), pt(359, 167, 9.5), pt(325, 167, 9.5)], tin[1]);
        const a = pt(325, 154, 16), b = pt(359, 154, 16);
        s.line(a[0], a[1], b[0], b[1], 1, tin[4]);
      },
    });

    // 停車場的車
    ['#f2f2f2', '#d05a50', '#56668a', '#e8c454'].forEach((hex, i) => {
      const y = 221 + i * 9.5, c = R(hex);
      add({
        base: () => y + 5,
        shadows: [castRect(384, y, 401, y + 5, 3)],
        draw(s) {
          for (const x of [387.5, 397.5]) s.ellipse(x, y + 4.4, 2.2, 1.7, rgbOf('#22242c'));
          block(s, 384, y, 401, y + 4.6, 0.8, 2.8, { front: flat(c[2]), side: flat(c[1]), top: (u) => c[u < 1.5 || u > 15.5 ? 2 : 3] });
          block(s, 388, y + 0.6, 396.5, y + 3.8, 2.8, 4.8, { front: flat(rgbOf('#7fb0d4')), side: flat(rgbOf('#31486a')), top: (u) => c[u < 1.5 ? 3 : 4] });
        },
      });
    });

    // 彩色鉛筆
    [['#2fa79a', 178, 280, 17], ['#f4c23c', 182.5, 279, 20], ['#e0566f', 187, 278, 23], ['#5a5a6e', 191.5, 280, 16]].forEach(([hex, x, y, h]) => {
      const c = R(hex);
      add({
        base: () => y + 2,
        shadows: [castRect(x - 1.5, y - 1, x + 1.5, y + 1, h)],
        draw(s) {
          block(s, x - 1.7, y - 1, x + 1.7, y + 1.5, 0, h, { front: (u) => c[u < 1.2 ? 4 : u < 2.4 ? 3 : 2], side: flat(c[1]) });
          const a = pt(x - 1.7, y + 1.5, h), b = pt(x + 1.7, y + 1.5, h), t = pt(x, y + 1.5, h + 5);
          s.poly([a, b, t], rgbOf('#f0d8a8'));
          s.poly([pt(x - 0.7, y + 1.5, h + 3), pt(x + 0.7, y + 1.5, h + 3), t], c[1]);
        },
      });
    });

    // 籃球架
    for (const [y, facing] of [[60, true], [121, false]]) {
      add({
        base: () => y,
        shadows: [castRect(337, y - 1, 339, y + 1, 16)],
        draw(s) {
          post(s, 338, y, 15, '#5b4a6e', 2);
          block(s, 332, y - 0.5, 344, y + 1, 12, 20, {
            front: (u, z) => (u < 1 || u > 11 || z < 13 || z > 19 ? rgbOf('#8a3040') : facing && u > 3.5 && u < 8.5 && z > 13.5 && z < 16.5 && (u < 4.4 || u > 7.6 || z > 15.6) ? rgbOf('#d8483c') : rgbOf(facing ? '#f4f2ea' : '#c9c6bc')),
            side: flat(rgbOf('#8a3040')),
          });
          if (facing) {
            const [x, ry] = pt(338, y + 4, 13);
            s.ellipse(x, ry, 3.6, 2, (px, py) => (((px - x) / 2.4) ** 2 + ((py - ry) / 1.1) ** 2 > 1 ? rgbOf('#f4742c') : null));
          }
        },
      });
    }

    // 圍牆（南側留大門缺口）
    const stone = R('#c3beb0');
    for (const col of P.walls) {
      add({
        base: () => col.maxY,
        x0: col.minX, x1: col.maxX,
        shadows: [castRect(...box(col), 6)],
        draw(s) {
          block(s, ...box(col), 0, 6, {
            front: (u, z) => stone[z > 4.8 ? 4 : mod(u + (z > 2.4 ? 4 : 0), 8) < 0.7 || mod(z, 2.4) < 0.5 ? 1 : 3],
            side: (v, z) => stone[z > 4.8 ? 2 : mod(v, 8) < 0.7 ? 0 : 1],
            top: (u, v) => stone[u < 1 || v < 1 ? 4 : mod(u, 12) < 0.6 || mod(v, 12) < 0.6 ? 2 : 4],
          });
        },
      });
    }

    // 大門門柱（頂上有燈）
    const gate = P.gate;
    for (const [x0, hex] of [[gate.minX - 10, '#d8cdb4'], [gate.maxX, '#4f9ed4']]) {
      const c = R(hex);
      add({
        base: () => 322,
        shadows: [castRect(x0, 310, x0 + 10, 322, 22)],
        draw(s) {
          block(s, x0, 310, x0 + 10, 322, 0, 20, {
            front: (u, z) => c[z > 17 ? 4 : z < 3 ? 1 : mod(z, 5) < 0.6 || u > 8.6 ? 2 : 3],
            side: flat(c[1]),
          });
          block(s, x0 - 1, 309, x0 + 11, 323, 20, 23, { front: flat(c[2]), side: flat(c[1]), top: flat(c[4]) });
          dome(s, x0 + 5, 316, 3.6, 23, '#ffe07a');
        },
      });
    }

    // 校名牌
    add({
      base: () => 316,
      shadows: [castRect(157, 314, 201, 316, 14)],
      draw(s) {
        post(s, 161, 316, 7, '#8a6a48', 2.4);
        post(s, 197, 316, 7, '#8a6a48', 2.4);
        block(s, 157, 313, 201, 316, 6, 19, {
          front: (u, z) => (u < 1 || u > 43 || z < 7 || z > 18 ? rgbOf('#e6d9a8') : rgbOf('#16382f')),
          side: flat(rgbOf('#8a7a4a')),
          top: flat(rgbOf('#fff2c0')),
        });
      },
      label(c) {
        c.font = 'bold 9px sans-serif';
        c.fillStyle = '#ffffff';
        // 牌面往左上斜：文字跟著牌面的位置
        c.fillText('北園國小', 161 - A.LEAN * 12, 307);
      },
    });

    // 旗桿（旗面在動畫層）
    add({
      base: () => P.flag.y + 25,
      shadows: [castRect(P.flag.x, P.flag.y + 22, P.flag.x + 2, P.flag.y + 25, 24)],
      draw(s) {
        block(s, P.flag.x - 4, P.flag.y + 21, P.flag.x + 6, P.flag.y + 27, 0, 3, { front: flat(R('#d6d0c2')[2]), side: flat(R('#d6d0c2')[1]), top: flat(R('#d6d0c2')[4]) });
        s.rect(P.flag.x, P.flag.y - 1, P.flag.x + 1, P.flag.y + 22, R('#c9a878')[4]);
        s.rect(P.flag.x + 1, P.flag.y - 1, P.flag.x + 2, P.flag.y + 22, R('#c9a878')[1]);
        s.ellipse(P.flag.x + 1, P.flag.y - 2, 1.8, 1.8, rgbOf('#ffd23c'));
      },
    });

    const groundLabel = (c) => {
      c.font = 'bold 9px sans-serif';
      c.fillStyle = 'rgba(255,255,255,0.85)';
      c.fillText('操場', T.cx - 9, T.cy + 3);
    };

    return { ground, objects, groundLabel };
  }

  // 每一幀用的圖：主角、同學、樹（整頁只烤一次）
  function* bakeAll(P) {
    const A = PGS.ExploreArt;
    const hero = yield* A.heroSheet(1);
    const kids = yield* A.kidSheets();
    const trees = [];
    for (const [kind, seed, k] of [['green', 1, 0.82], ['deep', 2, 0.76], ['olive', 3, 0.8], ['green', 4, 0.72], ['pink', 5, 0.8]]) {
      trees.push(yield* PGS.SpriteBake.bakeSteps(A.treeModel(kind, seed), { k, dirs: [2] }));
      yield;
    }
    const s = scene(P);
    // 樹的種類照舊畫法的順序挑，偶爾一棵粉紅花樹
    const ordered = P.trees.slice().sort((a, b) => a[1] - b[1]);
    ordered.forEach(([x, y], i) => {
      const variant = (i * 7 + 3) % 11;
      s.objects.push(A.treeObject(trees[variant === 0 ? 4 : variant === 3 ? 2 : (i * 3) % 4 === 2 ? 3 : (i * 3) % 2], x, y));
    });
    const map = yield* A.composeSteps(P.mapW, P.mapH, s.ground, s.objects, s.groundLabel);
    return { map, hero, kids };
  }

  /** 第一次呼叫時開始準備；之後回傳同一個狀態 { ready, failed, scene, ms } */
  function load(P, pace, settled) {
    if (!state) state = PGS.ExploreArt.createLoader(() => bakeAll(P), pace, settled);
    return state;
  }

  // 旗子：三格飄動，各畫一張重複貼
  let flags = null;
  function flagFrames() {
    if (flags) return flags;
    flags = [-1, 0, 1].map((wave) => {
      const c = PGS.ExploreArt.makeCanvas(28, 18);
      const v = c.getContext('2d');
      v.fillStyle = '#18122a';
      v.fillRect(0, 1, 18, 14);
      v.fillRect(16, 3 + wave * 2, 8, 9);
      v.fillStyle = '#e8483c';
      v.fillRect(1, 2, 16, 12);
      v.fillRect(17, 4 + wave * 2, 6, 7);
      v.fillStyle = '#ffffff';
      v.fillRect(3, 4, 6, 5);
      v.fillStyle = '#ff7a68';
      v.fillRect(1, 2, 16, 2);
      return c;
    });
    return flags;
  }

  /** 畫一格。actors：{ hero:{x,y,dir,frame,lift}, kids:[{x,y,dir,frame}], wave }。回傳 ExploreArt.draw 的結果 */
  function draw(ctx, outW, outH, cam, actors, flag) {
    const A = PGS.ExploreArt;
    const { map, hero, kids } = state.scene;
    const list = actors.kids.map((k, i) => ({ ...k, sheet: kids[i] }));
    const cloth = flagFrames()[actors.wave + 1];
    return A.draw(ctx, outW, outH, map, cam, list, { ...actors.hero, sheet: hero }, (put) => put(cloth, (flag.x + 2) * A.ART + 4, flag.y * A.ART - 48));
  }

  PGS.ExploreCampus = { load, draw };
})(window);
