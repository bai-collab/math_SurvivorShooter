/*
 * 攻擊和打擊特效的像素圖：原本是一整塊單色方塊，改成看得出是什麼的圖。
 * 圖是白到灰的底稿，畫的時候乘上原本的顏色（renderer.js），所以同一類可以有不同顏色。
 * 形狀一律中間挖空、沒有「圓盤加外框」，才不會蓋住主角和怪，也不會跟危險地形、紅色預警圈混在一起。
 * 只管畫面：傷害、範圍、大小、時間都在 game.js，這裡不讀不改。
 */
(function (global) {
  'use strict';

  const PGS = (global.PGS = global.PGS || {});

  const KINDS = ['boom', 'zap', 'ring', 'swirl', 'frost', 'spark', 'hurt'];
  const TILE = 32;
  const SMALL_RES = 16; // 小特效用粗一倍的格子畫，縮小後線條才不會斷掉
  const SMALL_UNDER = 1.4; // 世界單位：比這小的用粗格子版
  const ROWS = 4; // 大圖第 0、1 張，小圖第 0、1 張
  const TAU = Math.PI * 2;

  const mod = (a, b) => ((a % b) + b) % b;
  const wrapAngle = (a) => mod(a + Math.PI, TAU) - Math.PI;
  // 轉到第 k 個方向的座標：u 往外、v 橫向
  function local(x, y, angle) {
    const c = Math.cos(angle), s = Math.sin(angle);
    return [x * c + y * s, -x * s + y * c];
  }

  /* 每一類的形狀。x, y 是 -16～16（中心為 0），frame 0 是剛出現、1 是散開。
   * 回傳 0 = 空白，1 = 主色，2 = 亮白芯。 */
  const SHAPES = {
    // 爆炸：長短差很多的尖刺火團，芯是亮的，外面有飛出去的碎塊
    boom(x, y, frame) {
      const r = Math.hypot(x, y), a = Math.atan2(y, x);
      const spikes = [15.8, 10.5, 14.5, 9.5, 15.8, 11, 13, 10];
      const n = spikes.length;
      const t = mod(a / TAU, 1) * n;
      const i = Math.floor(t), f = 1 - Math.abs(t - i - 0.5) * 2; // 0 在谷底、1 在尖端
      const outer = 7.5 + (spikes[i] - 7.5) * f * f;
      const inner = frame ? 7 : 3;
      // 短尖刺前面各一塊碎片
      if (i % 2 === 1 && f > 0.55 && r > 13 && r < 15.8) return 1;
      if (r > outer || r < inner) return 0;
      if (frame && mod(a, TAU / 4) < 0.34) return 0; // 散開時裂成幾塊
      return r < inner + 3 ? 2 : 1;
    },
    // 落雷、電光：幾道鋸齒閃電往外竄
    zap(x, y, frame) {
      for (let k = 0; k < 5; k++) {
        const [u, v] = local(x, y, (k / 5) * TAU + (frame ? 0.62 : 0));
        if (u < (frame ? 6 : 3.5) || u > 15.2) continue;
        const wave = Math.abs(mod(u + k * 1.7, 6) - 3) - 1.5; // 鋸齒
        const d = Math.abs(v - wave * 1.5);
        if (d <= (u > 12 ? 1.1 : 1.9)) return d <= 0.7 ? 2 : 1;
      }
      return 0;
    },
    // 震波：斷成一節一節的圈
    ring(x, y, frame) {
      const r = Math.hypot(x, y), a = Math.atan2(y, x);
      const seg = frame ? 12 : 8;
      const phase = mod(a, TAU / seg) / (TAU / seg);
      const tip = 1 - Math.abs(phase - 0.5) * 2; // 每一節中間往外凸一點
      const inner = (frame ? 12.4 : 10.6), outer = (frame ? 14.2 : 13.6) + tip * 1.6;
      if (phase < (frame ? 0.24 : 0.16)) return 0;
      if (r < inner || r > outer) return 0;
      return r < inner + 1.5 ? 2 : 1;
    },
    // 旋渦：四片往內捲的彎臂，沒有外框圓
    swirl(x, y, frame) {
      const r = Math.hypot(x, y), a = Math.atan2(y, x);
      if (r < 4 || r > 15.4) return 0;
      const phase = mod(a - r * 0.19 - (frame ? Math.PI / 4 : 0), TAU / 4);
      const width = 0.72 * (1 - (r - 4) / 22);
      if (phase > width) return 0;
      return phase < width * 0.35 ? 2 : 1;
    },
    // 冰霜：六支往外的冰晶
    frost(x, y, frame) {
      const near = frame ? 8 : 5, far = frame ? 15.6 : 14.6, mid = (near + far) / 2;
      for (let k = 0; k < 6; k++) {
        const [u, v] = local(x, y, (k / 6) * TAU + 0.26);
        if (u < near || u > far) continue;
        const half = 3 * (1 - Math.abs(u - mid) / ((far - near) / 2)) + 0.5;
        if (Math.abs(v) <= half) return Math.abs(v) <= half * 0.4 ? 2 : 1;
      }
      return 0;
    },
    // 閃光（撿到東西、打倒怪）：四道星芒加四個小點
    spark(x, y, frame) {
      const near = frame ? 7 : 3.6, far = 15.6;
      for (let k = 0; k < 4; k++) {
        const [u, v] = local(x, y, (k / 4) * TAU);
        if (u >= near && u <= far) {
          const half = 3.2 * (1 - (u - near) / (far - near)) + 0.5;
          if (Math.abs(v) <= half) return Math.abs(v) <= half * 0.45 ? 2 : 1;
        }
        const d = frame ? 12 : 9.5;
        const [du, dv] = local(x, y, (k / 4) * TAU + Math.PI / 4);
        if (Math.abs(du - d) + Math.abs(dv) <= 2.4) return 1;
      }
      return 0;
    },
    // 受傷：斜向的打擊叉（兩端尖），和撿到東西的直向星芒分得開
    hurt(x, y, frame) {
      const near = frame ? 6 : 0;
      for (let k = 0; k < 4; k++) {
        const [u, v] = local(x, y, (k / 4) * TAU + Math.PI / 4);
        if (u < near || u > 20) continue;
        const half = 2.3 * (u > 14 ? Math.max(0.35, (20 - u) / 6) : 1);
        if (Math.abs(v) <= half) return Math.abs(v) <= 0.9 && u < near + 14 ? 2 : 1;
      }
      return 0;
    },
  };

  // 一張小圖（res × res 格）：0 空白、1 主色、2 亮芯、3 深色外框
  function shapeCells(kind, frame, res) {
    const step = TILE / res;
    const at = (i, j) => (i < 0 || j < 0 || i >= res || j >= res ? 0 : SHAPES[kind]((i + 0.5) * step - 16, (j + 0.5) * step - 16, frame));
    const cells = new Uint8Array(res * res);
    for (let j = 0; j < res; j++) {
      for (let i = 0; i < res; i++) {
        const v = at(i, j);
        if (v) cells[j * res + i] = v;
        else if (at(i - 1, j) || at(i + 1, j) || at(i, j - 1) || at(i, j + 1)) cells[j * res + i] = 3;
      }
    }
    return cells;
  }

  // 圖集：R = 顏色的亮度倍率、G = 往白色混多少
  const TONES = [null, [255, 0], [255, 150], [96, 0]];
  function atlasCanvas() {
    const canvas = document.createElement('canvas');
    canvas.width = TILE * KINDS.length;
    canvas.height = TILE * ROWS;
    const ctx = canvas.getContext('2d');
    KINDS.forEach((kind, col) => {
      for (let row = 0; row < ROWS; row++) {
        const res = row < 2 ? TILE : SMALL_RES, size = TILE / res;
        const cells = shapeCells(kind, row & 1, res);
        for (let j = 0; j < res; j++) {
          for (let i = 0; i < res; i++) {
            const tone = TONES[cells[j * res + i]];
            if (!tone) continue;
            ctx.fillStyle = `rgb(${tone[0]}, ${tone[1]}, 0)`;
            ctx.fillRect(col * TILE + i * size, row * TILE + j * size, size, size);
          }
        }
      }
    });
    return canvas;
  }

  // 這一格要畫多大、用哪一張。減少動態：固定原本大小、固定第一張，不擴散也不閃
  function pose(fx, reduced) {
    const age = 1 - fx.life / fx.maxLife;
    const size = fx.maxSize * (reduced ? 1 : Math.min(1, 0.7 + age * 0.6));
    const frame = !reduced && age > 0.5 ? 1 : 0;
    const tile = KINDS.indexOf(fx.kind) + KINDS.length * ((fx.maxSize < SMALL_UNDER ? 2 : 0) + frame);
    return { size, frame, tile };
  }

  PGS.FxArt = { KINDS, TILE, ROWS, SMALL_UNDER, shapeCells, atlasCanvas, pose, has: (kind) => KINDS.includes(kind) };
})(window);
