(function (global) {
  'use strict';

  const PGS = (global.PGS = global.PGS || {});

  const SAVE_KEY = 'pgs_save_v1';
  const ARENA_LIMIT = 108;
  // 答案踏板的圓台半徑；踏板圓心加半徑必須都在場地內
  const ANSWER_PAD_RADIUS = 1.15;
  const PAD_MOVE_SECONDS = 0.35; // 答錯後剩下的踏板移到新位置的動畫長度
  const PAD_PATH_MARGIN = 0.2; // 找重排位置時，走法和別的踏板至少再多留這麼寬
  const PAD_MAX_COVER = 0.1; // 踏板圓盤最多可被一個障礙物的圖蓋住的比例；取低一點，兩三個一起蓋也看得到
  const BOSS_RESUME_DELAY = 1; // 頭目題答完後，頭目最快隔這麼久才出手
  const BOSS_MAX_COVER = 0.25; // 停著的頭目最多可蓋住踏板圓盤的比例（要求是三成以內，留一點取樣誤差）
  // 戰鬥中同一題第二次答錯會引爆、傷到玩家（時間到不算；探索地圖的題目沒有戰鬥血量，不適用）
  const WRONG_BLAST_HP_RATIO = 0.2; // 扣最大血量的比例，不受護甲、無敵時間、難度影響
  const WRONG_BLAST_MIN_HP = 1; // 最少留這麼多血，答錯不會直接死亡
  const WRONG_BLAST_SECONDS = 0.9; // 先讓玩家看到爆炸和扣血，之後才出解說畫面
  // 數字稻穀牌的間距：牌寬 2.7、高 1.8，前後距離在斜俯視畫面上只剩約 0.63 倍，所以前後要隔得比牌高還遠
  const GRAIN_GAP_X = 2.9;
  const GRAIN_GAP_Z = 3;
  // 解說剛出現的這段時間不接受「繼續」，避免學生還在按答案就把解說跳掉
  const CONTINUE_DELAY = 0.6;
  // 減少動態時敵人受擊改用溫和換色，停久一點才看得出來
  const SOFT_HIT_SECONDS = 0.2;

  let reducedMotionQuery = null;
  // MediaQueryList 的 matches 是即時值，遊戲中途改系統設定也讀得到
  function prefersReducedMotion() {
    if (!reducedMotionQuery && global.matchMedia) reducedMotionQuery = global.matchMedia('(prefers-reduced-motion: reduce)');
    return reducedMotionQuery?.matches === true;
  }

  const ENEMY_ARCHETYPES = {
    crawler: { hp: 28, speed: 3.1, radius: 0.55, halfH: 0.62, shadowScale: 0.85, damage: 8, atkCd: 0.7, xp: 10, goldChance: 0.08, runeChance: 0.025, gearChance: 0.018, cardChance: 0.05 },
    runner: { hp: 22, speed: 5.2, radius: 0.55, halfH: 0.72, shadowScale: 0.9, damage: 11, atkCd: 0.5, xp: 14, goldChance: 0.12, runeChance: 0.035, gearChance: 0.022, cardChance: 0.06 },
    tank: { hp: 115, speed: 2.1, radius: 0.88, halfH: 0.95, shadowScale: 1.35, damage: 16, atkCd: 1.0, xp: 32, goldChance: 0.28, runeChance: 0.08, gearChance: 0.06, cardChance: 0.14 },
    elite: { hp: 420, speed: 2.75, radius: 1.05, halfH: 1.15, shadowScale: 1.6, damage: 24, atkCd: 0.8, xp: 120, goldChance: 1.0, runeChance: 0.5, gearChance: 0.45, cardChance: 1.0 },
    // 1. 進戰類 - 基礎怪物
    dagger: { hp: 24, speed: 5.0, radius: 0.55, halfH: 0.72, shadowScale: 0.85, damage: 6, atkCd: 0.42, xp: 11, goldChance: 0.09, runeChance: 0.025, gearChance: 0.02, cardChance: 0.05 },
    blade: { hp: 58, speed: 3.1, radius: 0.7, halfH: 0.82, shadowScale: 1.1, damage: 14, atkCd: 0.9, xp: 18, goldChance: 0.14, runeChance: 0.04, gearChance: 0.03, cardChance: 0.08 },
    spear: { hp: 32, speed: 4.6, radius: 0.58, halfH: 0.72, shadowScale: 0.9, damage: 7, atkCd: 0.48, onHitStatus: 'bleed', xp: 14, goldChance: 0.12, runeChance: 0.035, gearChance: 0.025, cardChance: 0.06 },
    // 2. 中程類 - 每 200 隻出現 1 隻
    archer: { hp: 95, speed: 2.0, radius: 0.65, halfH: 0.82, shadowScale: 1.0, damage: 24, atkCd: 2.4, range: 12, projSprite: 'e_arrow', projSpeed: 12.5, xp: 85, goldChance: 0.8, runeChance: 0.25, gearChance: 0.25, cardChance: 0.7 },
    slinger: { hp: 80, speed: 3.2, radius: 0.65, halfH: 0.82, shadowScale: 1.0, damage: 8, atkCd: 1.5, range: 10, projSprite: 'e_stone', projSpeed: 9.5, onHitStatus: 'stun', xp: 85, goldChance: 0.8, runeChance: 0.25, gearChance: 0.25, cardChance: 0.7 },
    // 3. 遠程魔法類 - 每 1000 隻出現 1 隻
    mage_fire: { hp: 190, speed: 2.3, radius: 0.72, halfH: 0.9, shadowScale: 1.15, damage: 14, atkCd: 2.0, range: 15, projSprite: 'e_fire', projSpeed: 9.0, onHitStatus: 'burn', xp: 240, goldChance: 1.0, runeChance: 0.7, gearChance: 0.75, cardChance: 1.0 },
    mage_ice: { hp: 190, speed: 2.3, radius: 0.72, halfH: 0.9, shadowScale: 1.15, damage: 12, atkCd: 2.0, range: 15, projSprite: 'e_ice', projSpeed: 9.0, onHitStatus: 'chill', xp: 240, goldChance: 1.0, runeChance: 0.7, gearChance: 0.75, cardChance: 1.0 },
    mage_thunder: { hp: 190, speed: 2.3, radius: 0.72, halfH: 0.9, shadowScale: 1.15, damage: 15, atkCd: 2.2, range: 15, projSprite: 'e_thunder', projSpeed: 10.5, onHitStatus: 'paralyze', xp: 240, goldChance: 1.0, runeChance: 0.7, gearChance: 0.75, cardChance: 1.0 },
    boss_meadow: { hp: 1000, speed: 1.9, radius: 1.7, halfH: 2.35, shadowScale: 2.8, damage: 28, atkCd: 5.2, xp: 600, goldChance: 0, runeChance: 0, gearChance: 0, cardChance: 0 },
    boss_ruins: { hp: 1000, speed: 2.0, radius: 1.75, halfH: 2.4, shadowScale: 2.9, damage: 32, atkCd: 5.0, xp: 750, goldChance: 0, runeChance: 0, gearChance: 0, cardChance: 0 },
    boss_temple: { hp: 1000, speed: 2.15, radius: 1.8, halfH: 2.45, shadowScale: 3.0, damage: 36, atkCd: 4.8, xp: 900, goldChance: 0, runeChance: 0, gearChance: 0, cardChance: 0 },
  };

  const BOSS_DEFS = {
    meadow: { name: '稻草人大王', type: 'boss_meadow', hpScale: 1 },
    ruins: { name: '廟埕石獅王', type: 'boss_ruins', hpScale: 1.12 },
    temple: { name: '水圳巨龍', type: 'boss_temple', hpScale: 1.25 },
  };

  // ── 頭目血量（用法見 getBossMaxHp）──
  // 係數是用模擬定的（workspace/pixel-gun-survivors/boss-balance/v2）：
  // SECONDS：起點搭配「剛開始玩、混合打法、升 17 次」改版前的血量 ÷ 新算法的火力，讓起點的打倒時間不變。
  // KNEE：起點搭配的火力。比它弱的照火力等比例給血，新手不會變難。
  // POWER：火力超過 KNEE 之後血量只照這個次方長，練得越強才會打得越快。取 1 時只練手槍仍會越練越慢。
  const BOSS_HP_SECONDS = 31.3;
  const BOSS_HP_KNEE = 325;
  const BOSS_HP_POWER = 0.75;
  const BOSS_HP_MIN = 1200;
  // 裝備的固定攻擊和爆擊讓傷害變成幾倍（剛開始玩約 1.1、玩一陣子約 1.7、全滿約 3）。
  // 超過這個倍數，頭目血量才照比例加多，避免全滿的人答一題就打倒（用 boss-balance/v3 的模擬定的）。
  const BOSS_HP_GEAR_FREE = 2;
  const CRIT_MULT = 1.75; // 和 fireWeapon 的爆擊倍率一致
  // 遊戲每畫一格才檢查一次能不能開火，任何等待都會進位到整數格；這裡用 60Hz 螢幕的 1/60 秒估算
  const FIRE_STEP = 1 / 60;
  const fireSteps = (seconds) => Math.max(1, Math.ceil(seconds / FIRE_STEP - 1e-6));

  // 一把武器連續開火一輪：打到頭目幾發（shots）、花幾格（steps）。步驟要和 updateWeapons 一致：
  // 換彈、過熱、連發中射擊間隔不倒數；射速加成只縮短射擊間隔，不縮短換彈、過熱、連發間隔和蓄力。
  function weaponFireCycle(weapon, globalRate) {
    const def = weapon.def || {};
    const eff = weapon.eff || {};
    const rate = (Number(weapon.rateMult) || 1) * Math.max(0.3, 1 + (Number(eff.ratePct) || 0) * 0.01) * globalRate;
    const cooldown = Number(def.cooldown) || 0.6;
    const interval = (cd) => fireSteps(cd / rate);

    // 蓄力雷射：站著等滿格才發射，射速再快也不會比蓄力時間快
    if (def.stationaryCharge) {
      const charge = fireSteps((def.maxCharge || 3) * (def.chargeInterval || 0.72));
      return { shots: 1, steps: Math.max(interval(cooldown), charge) };
    }

    // 過熱：打到熱度滿為止（熱度越高間隔越短），再停火降溫
    if (def.heatPerShot) {
      let heat = 0;
      let shots = 0;
      let steps = fireSteps(def.overheatLock);
      while (heat < 100) {
        heat = Math.min(100, heat + def.heatPerShot);
        shots++;
        steps += interval(cooldown - (cooldown - (def.minCooldown || cooldown)) * (heat / 100));
      }
      return { shots, steps };
    }

    const burst = def.burstCount || 1;
    // 雙持每次扣兩發彈藥，但第二發打旁邊的另一個目標，對頭目只算一發
    const shots = burst;
    const ammo = def.dualTarget ? 2 : burst;
    const steps = interval(cooldown) + (burst - 1) * fireSteps(def.burstInterval || 0.075);
    if (!def.magSize) return { shots, steps };
    const triggers = (Number(eff.magSize) || def.magSize) / ammo;
    return { shots: triggers * shots, steps: triggers * steps + fireSteps(def.reloadTime) };
  }

  // 怪物被擊倒時的像素碎片主色（對應各怪精靈圖的主色）
  const ENEMY_SHARD_COLORS = {
    crawler: 0x68c45c, runner: 0xd65648, tank: 0x7a74a0, elite: 0xe6b040, dagger: 0x52a880, blade: 0x9c4242,
    spear: 0x4e76c6, archer: 0x40924e, slinger: 0xba8a48, mage_fire: 0xe04e34, mage_ice: 0x4cb2eb, mage_thunder: 0x8e5ce0,
    boss_meadow: 0xd5b85e, boss_ruins: 0xaaa7a0, boss_temple: 0x58d8e8,
  };

  // ── 算式閘門：依「玩家選到的錯誤選項」給專屬提示（不直接說出正解）──
  // 題目資料只提供 misconceptionTags（迷思標籤）、沒有「選項→迷思」的對應，
  // 所以先用題型與題幹數字推斷這個錯誤選項最像哪一種迷思；推不出來才改用標籤（依錯誤選項順序）給提示。
  // 提示文字刻意少用阿拉伯數字，避免剛好和正確答案撞在一起。
  const MISCONCEPTION_HINTS = {
    '忘記進位': '個位相加滿十時，有沒有向十位進一？',
    '十位與個位混算': '十位和個位要分開算，最後再合起來。',
    '少算或多算一個十': '再檢查十位：是不是多算或少算了一個十？',
    '忘記退位': '個位不夠減時，要向十位借一個十，十位也要跟著少一。',
    '個位大減小': '個位不夠減時，不能直接用大的減小的。',
    '看錯比較方向': '符號的開口要朝向比較大的那個數。',
    '比較符號用反': '符號的開口要朝向比較大的那個數。',
    '只看個位': '先比十位，十位一樣大時才比個位。',
    '多跳或少跳一格': '數一數：從最後一個數再往前跳，要跳幾次？',
    '把間距看錯': '先看相鄰兩個數差多少，那就是每次跳的間距。',
    '把長針和短針看反': '長針看幾分，短針看幾點，再讀一次。',
    '半點讀成整點': '長針指向六是半點，指向十二才是整點。',
    '把乘法當成加法': '乘法是「幾組、每組幾個」，不是把兩個數相加。',
    '九九乘法表記錯': '用九九乘法表或連加，再核對一次。',
    '餘數大於除數': '餘數一定要比除數小。',
    '商多算或少算一個': '用「除數 × 商 + 餘數」檢查，看有沒有剛好等於總數。',
    '只算第一步': '這題有兩個步驟，第一步算完後，還要接著算第二步喔。',
    '運算順序錯': '先想清楚哪一步先算，把第一步的答案拿去做第二步。',
    '加減方向看反': '想一想：第二步是變多了，還是變少了？',
    '忘記把兩邊合起來': '右邊算出來之後，別忘了再和左邊合起來。',
    '把多出來的數加錯': '「多幾隻」是在左邊的數量上再加上去。',
    '把因數和倍數弄反':'因數是能整除的數，倍數是乘出來的數。',
    '忘記檢查能否整除': '用除法檢查：沒有餘數才算整除。',
    '把分母當成大小方向': '分母相同時，只要比較分子。',
    '分子分母一起相加': '分母相同時，分母不變，只算分子。',
    '分母也跟著運算': '分母相同時，分母不變，只算分子。',
    '面積和周長公式混淆': '面積是裡面有多大，周長是繞一圈有多長，算法不一樣。',
    '忘記周長要算兩組長寬': '長方形有四個邊：兩個長、兩個寬，都要算進去。',
    '把公斤當成 100 公克': '一公斤是一千公克，先換成相同單位。',
    '忘記換單位再相加': '單位要先換成一樣，再相加。',
    '把公因數和公倍數弄混': '公因數是能同時整除兩數的數，公倍數是兩數都能乘出來的數。',
    '直接相加或相乘': '最大公因數、最小公倍數不是把兩個數直接相加或相乘。',
    '把 1 當成質數': '質數必須剛好有兩個不同的因數，想想看一有幾個因數。',
    '只檢查奇偶數': '奇數不一定是質數，要檢查有沒有其他因數。',
    '分子分母各自相加': '分母不同時，不能分子分母各自相加，要先通分。',
    '忘記先通分': '分母不同時，先通分成相同分母再算。',
    '答案沒有約分': '算完後，看看分子分母能不能一起約分。',
    '小數點位數點錯': '數一數兩個因數共有幾位小數，積也要有一樣多位。',
    '忘記百分率要除以 100': '百分率是每一百份取幾份，別忘了除以一百。',
    '把剩下的量當成答案': '題目問的是取出的那一部分，不是剩下的。',
    '把比例方向看反': '看清楚比的順序：誰在前、誰在後。',
    '沒有先算每一份': '先算出「每一份」是多少，再乘上份數。',
    '把距離和速率弄混': '距離、速率、時間三者的關係：距離 ＝ 速率 × 時間。',
    '忘記乘上或除以時間': '別忘了時間：速率要乘時間，距離要除以時間。',
  };

  function leadingNumber(text) {
    const m = String(text).match(/^-?\d+(?:\.\d+)?/);
    return m ? Number(m[0]) : NaN;
  }

  // 依題型與題幹數字，判斷「玩家選的這個錯誤選項」最像哪種迷思；判斷不出來回傳 null。
  function targetedMisconceptionHint(question, text) {
    const prompt = String(question.prompt || '');
    const answer = String(question.choices[question.answerIndex]);
    const c = leadingNumber(text);
    const a = leadingNumber(answer);
    let m;
    switch (question.topic) {
      case 'add-subtract': {
        if (!(m = prompt.match(/(\d+) ([+−]) (\d+)/))) return null;
        const x = Number(m[1]);
        const y = Number(m[3]);
        if (m[2] === '+') {
          const ones = (x % 10) + (y % 10);
          if (ones >= 10 && c === (Math.floor(x / 10) + Math.floor(y / 10)) * 10 + (ones % 10)) return MISCONCEPTION_HINTS['忘記進位'];
        } else if ((x % 10) < (y % 10) && c === (Math.floor(x / 10) - Math.floor(y / 10)) * 10 + ((y % 10) - (x % 10))) {
          return MISCONCEPTION_HINTS['忘記退位'];
        }
        if (Math.abs(c - a) === 10) return MISCONCEPTION_HINTS['少算或多算一個十'];
        if (Math.abs(c - a) <= 2) return '十位都對了，再把個位算一次，差一點點喔。';
        return null;
      }
      case 'compare':
        if (/=/.test(text)) return '兩個數字不一樣大，中間不會是等號。';
        return MISCONCEPTION_HINTS['看錯比較方向'];
      case 'number-line': {
        if (!(m = prompt.match(/往前跳 (\d+) 格：(\d+)、(\d+)/))) return null;
        const start = Number(m[2]);
        const second = Number(m[3]);
        if (c === start || c === second) return '問的是「接下來」，答案要比最後一個數更大。';
        return MISCONCEPTION_HINTS['多跳或少跳一格'];
      }
      case 'clock': {
        const minute = String(text).split(':')[1];
        const answerMinute = answer.split(':')[1];
        if (minute !== answerMinute) return MISCONCEPTION_HINTS['半點讀成整點'];
        return '分鐘讀對了，再看短針指在哪個數字附近。';
      }
      case 'multiplication': {
        if (!(m = prompt.match(/(\d+) × (\d+)/))) return null;
        if (c === Number(m[1]) + Number(m[2])) return MISCONCEPTION_HINTS['把乘法當成加法'];
        return MISCONCEPTION_HINTS['九九乘法表記錯'];
      }
      case 'division-remainder': {
        if (!(m = prompt.match(/平均分給 (\d+) 個籃子/))) return null;
        const r = String(text).match(/餘 (\d+)/);
        if (r && Number(r[1]) >= Number(m[1])) return MISCONCEPTION_HINTS['餘數大於除數'];
        return MISCONCEPTION_HINTS['商多算或少算一個'];
      }
      case 'two-step': {
        // 解說固定寫「第一步：…＝X；第二步：…」，選到 X 就是只算了第一步。
        const first = String(question.explanation || '').match(/第一步：[^；]*?= (\d+)/);
        if (first && c === Number(first[1])) return MISCONCEPTION_HINTS['只算第一步'];
        return '把題目分成兩步：先算第一步的結果，再用它算第二步。';
      }
      case 'factors-multiples': {
        if ((m = prompt.match(/哪個數是 (\d+) 的因數/))) {
          return '因數要能把題目那個數整除；用題目的數除以你選的數，有沒有餘數？';
        }
        if ((m = prompt.match(/(\d+) 的下一個倍數/))) {
          return '倍數是題目那個數乘上整數；你選的數能被題目的數整除嗎？';
        }
        return null;
      }
      case 'same-denominator-fractions': {
        if (/比較/.test(prompt)) return MISCONCEPTION_HINTS['把分母當成大小方向'];
        if (!(m = prompt.match(/(\d+)\/(\d+) [+−] (\d+)\/(\d+)/))) return null;
        const den = String(text).split('/')[1];
        if (den !== m[2]) return MISCONCEPTION_HINTS['分母也跟著運算'];
        return '分母不變是對的；再檢查分子是加還是減、算對了沒有。';
      }
      case 'rectangle': {
        if (!(m = prompt.match(/長 (\d+) 公分、寬 (\d+) 公分的長方形，(面積|周長)/))) return null;
        const l = Number(m[1]);
        const w = Number(m[2]);
        if (m[3] === '周長') {
          if (c === l * w) return '你算的是面積；周長要把四個邊的長度加起來。';
          if (c === l + w || c === l * w + l + w) return MISCONCEPTION_HINTS['忘記周長要算兩組長寬'];
          return '周長是繞一圈的長度，把四個邊加起來再檢查一次。';
        }
        if (c === 2 * (l + w)) return '你算的是周長；面積是長 × 寬。';
        if (c === l + w) return '面積不是把長和寬相加，而是長 × 寬。';
        return '面積用長 × 寬，再核對一次乘法。';
      }
      case 'kg-gram': {
        if (!(m = prompt.match(/(\d+) 公斤 (\d+) 公克/))) return null;
        if (c === Number(m[1]) * 100 + Number(m[2])) return MISCONCEPTION_HINTS['把公斤當成 100 公克'];
        if (c === Number(m[1]) + Number(m[2])) return MISCONCEPTION_HINTS['忘記換單位再相加'];
        return '先把公斤換成公克，再和剩下的公克相加。';
      }
      case 'gcd-lcm': {
        if (!(m = prompt.match(/(\d+) 和 (\d+) 的(最大公因數|最小公倍數)/))) return null;
        const x = Number(m[1]);
        const y = Number(m[2]);
        const g = PGS.MathQuest ? PGS.MathQuest.gcd(x, y) : 1;
        const lcm = (x * y) / g;
        if (m[3] === '最大公因數' && c === lcm) return '你找的是公倍數；最大公因數是「能同時整除兩數」的最大數。';
        if (m[3] === '最小公倍數' && c === g) return '你找的是公因數；最小公倍數是「兩數都能乘出來」的最小數。';
        if (c === x + y || c === x * y) return MISCONCEPTION_HINTS['直接相加或相乘'];
        return null;
      }
      case 'prime-composite': {
        if (!(m = prompt.match(/數字 (\d+) 是/))) return null;
        if (Number(m[1]) === 1) return MISCONCEPTION_HINTS['把 1 當成質數'];
        return '列出題目那個數的所有因數，看看除了一和自己，還有沒有別的。';
      }
      case 'unlike-fractions': {
        if (!(m = prompt.match(/(\d+)\/(\d+) [+−] (\d+)\/(\d+)/))) return null;
        const den = Number(String(text).split('/')[1]);
        if (den === Number(m[2]) + Number(m[4])) return MISCONCEPTION_HINTS['分子分母各自相加'];
        return '先通分成相同的分母，再算分子，最後看能不能約分。';
      }
      case 'decimal-multiplication': {
        if (!(m = prompt.match(/(\d+\.\d) × (\d+\.\d)/))) return null;
        if (Math.abs(c - (Number(m[1]) + Number(m[2]))) < 1e-9) return '這題是乘法，不是把兩個小數相加。';
        return MISCONCEPTION_HINTS['小數點位數點錯'];
      }
      case 'percentage': {
        if (!(m = prompt.match(/(\d+) 公斤稻穀的 (\d+)%/))) return null;
        if (c === Number(m[1]) * Number(m[2])) return MISCONCEPTION_HINTS['忘記百分率要除以 100'];
        if (c === Number(m[1]) - a) return MISCONCEPTION_HINTS['把剩下的量當成答案'];
        return '百分率是每一百份取幾份，用「全部 × 百分率 ÷ 一百」再算一次。';
      }
      case 'ratio': {
        if (!(m = prompt.match(/數量比是 (\d+)：(\d+)，藍色有 (\d+) 把/))) return null;
        const red = Number(m[1]);
        const blue = Number(m[2]);
        const blueCount = Number(m[3]);
        if (c === blueCount) return '紅色和藍色的份數不同，數量不會一樣多。';
        if (c === blueCount + red - blue || c === blueCount - red) return '比例不能用「差多少」來算，要用「每一份」是多少。';
        return MISCONCEPTION_HINTS['沒有先算每一份'];
      }
      case 'speed-time': {
        if (!(m = prompt.match(/(\d+) 公里要騎 (\d+) 小時|每小時 (\d+) 公里的速度騎 (\d+) 小時/))) return null;
        if (m[1]) {
          if (c === Number(m[1])) return '這是總距離；平均每小時要把距離除以時間。';
          return MISCONCEPTION_HINTS['忘記乘上或除以時間'];
        }
        if (c === Number(m[3]) + Number(m[4])) return '速率和時間不能相加，距離是速率 × 時間。';
        if (c === Number(m[3])) return '這只是一小時騎的距離；要騎好幾個小時。';
        return MISCONCEPTION_HINTS['忘記乘上或除以時間'];
      }
      default:
        return null;
    }
  }

  // 依「玩家選到的錯誤選項」回傳專屬迷思提示；推不出來時改用 misconceptionTags（依錯誤選項的順序對應）。
  // 回傳 null 代表題目資料不足，由呼叫端退回題型通用提示。
  function getMisconceptionHint(question, choiceIndex) {
    if (!question || !Array.isArray(question.choices) || choiceIndex === question.answerIndex) return null;
    const text = question.choices[choiceIndex];
    if (text == null) return null;
    let hint = null;
    try {
      hint = targetedMisconceptionHint(question, String(text));
    } catch (error) {
      hint = null;
    }
    if (!hint) {
      const tags = (question.misconceptionTags || []).filter((tag) => MISCONCEPTION_HINTS[tag]);
      if (!tags.length) return null;
      let rank = 0;
      for (let i = 0; i < choiceIndex; i++) if (i !== question.answerIndex) rank++;
      hint = MISCONCEPTION_HINTS[tags[rank % tags.length]];
    }
    return `提示：${hint}`;
  }

  const DEFAULT_UNLOCKED_WEAPONS = ['pistol', 'revolver', 'dual_smg', 'venom_pistol'];
  const DEFAULT_UNLOCKED_RUNES = ['fire', 'thunder'];

  function createDefaultSave() {
    const g1 = PGS.Gear.createGearItem('weapon', 1, 'basic');
    const g2 = PGS.Gear.createGearItem('shield', 2, 'basic');
    return {
      gold: 0,
      bestTime: 0,
      bestKills: 0,
      nextUid: 10,
      upgrades: { might: 0, vitality: 0, haste: 0 },
      equipped: { weapon: 1, shield: 2, glove1: null, glove2: null, boot1: null, boot2: null },
      gearBag: [g1, g2],
      unlockedWeapons: DEFAULT_UNLOCKED_WEAPONS.slice(),
      unlockedRunes: DEFAULT_UNLOCKED_RUNES.slice(),
      showDamageNumbers: true,
      audioVolume: 1,
      screenShake: null, // null 代表沒改過，跟著系統的「減少動態」
      freeExplores: 1,
      communityAtlas: { collected: [], rewardsClaimed: [], title: '' },
      stageClears: [],
      mathSettings: { band: 'middle', frequency: 'standard', pauseOnAnswer: false, pauseTouched: false },
      mathStats: { questions: 0, firstTryCorrect: 0, byTopic: {} },
      weaponCards: {},
      runeCards: {},
      cards: [
        { uid: 3, kind: 'num', val: 2 },
        { uid: 4, kind: 'num', val: 5 },
        { uid: 5, kind: 'op', val: '+' },
        { uid: 6, kind: 'op', val: '-' },
      ],
    };
  }

  function loadSave() {
    const def = createDefaultSave();
    try {
      const raw = global.localStorage.getItem(SAVE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        const savedMathSettings = parsed.mathSettings && typeof parsed.mathSettings === 'object' ? parsed.mathSettings : {};
        const mathBand = ['low', 'middle', 'high'].includes(savedMathSettings.band) ? savedMathSettings.band : def.mathSettings.band;
        const mathSettings = {
          band: mathBand,
          frequency: ['low', 'standard', 'high'].includes(savedMathSettings.frequency) ? savedMathSettings.frequency : def.mathSettings.frequency,
          pauseOnAnswer: typeof savedMathSettings.pauseOnAnswer === 'boolean' ? savedMathSettings.pauseOnAnswer : mathBand === 'low',
          pauseTouched: savedMathSettings.pauseTouched === true,
        };
        const savedMathStats = parsed.mathStats && typeof parsed.mathStats === 'object' ? parsed.mathStats : {};
        const savedAtlas = parsed.communityAtlas && typeof parsed.communityAtlas === 'object' ? parsed.communityAtlas : {};
        const savedTopics = savedMathStats.byTopic && typeof savedMathStats.byTopic === 'object' ? savedMathStats.byTopic : {};
        const byTopic = Object.fromEntries(Object.entries(savedTopics).map(([topic, row]) => {
          const stats = row && typeof row === 'object' ? row : {};
          return [topic, {
            attempts: Math.max(0, Number(stats.attempts) || 0),
            questions: Math.max(0, Number(stats.questions) || 0),
            firstTryCorrect: Math.max(0, Number(stats.firstTryCorrect) || 0),
            lastAnsweredAt: Math.max(0, Number(stats.lastAnsweredAt) || 0),
          }];
        }));
        const validStageIds = new Set((PGS.Gear.STAGES || []).map((stage) => stage.id));
        return {
          gold: parsed.gold || 0,
          bestTime: parsed.bestTime || 0,
          bestKills: parsed.bestKills || 0,
          nextUid: parsed.nextUid || def.nextUid,
          upgrades: {
            might: parsed.upgrades?.might || 0,
            vitality: parsed.upgrades?.vitality || 0,
            haste: parsed.upgrades?.haste || 0,
          },
          equipped: parsed.equipped || def.equipped,
          gearBag: Array.isArray(parsed.gearBag) ? parsed.gearBag.map((g) => PGS.Gear.normalizeGearItem(g)) : def.gearBag,
          unlockedWeapons: Array.isArray(parsed.unlockedWeapons) && parsed.unlockedWeapons.length ? parsed.unlockedWeapons : def.unlockedWeapons,
          unlockedRunes: Array.isArray(parsed.unlockedRunes) && parsed.unlockedRunes.length ? parsed.unlockedRunes : def.unlockedRunes,
          showDamageNumbers: parsed.showDamageNumbers !== false,
          audioVolume: typeof parsed.audioVolume === 'number' && parsed.audioVolume >= 0 && parsed.audioVolume <= 1 ? parsed.audioVolume : 1,
          screenShake: typeof parsed.screenShake === 'boolean' ? parsed.screenShake : null,
          freeExplores: typeof parsed.freeExplores === 'number' ? Math.max(0, parsed.freeExplores) : 1,
          communityAtlas: {
            collected: Array.isArray(savedAtlas.collected) ? [...new Set(savedAtlas.collected.filter((id) => typeof id === 'string'))] : [],
            rewardsClaimed: Array.isArray(savedAtlas.rewardsClaimed)
              ? [...new Set(savedAtlas.rewardsClaimed.map(String).filter((key) => ['6', '12', '18'].includes(key)))]
              : [],
            title: typeof savedAtlas.title === 'string' ? savedAtlas.title : '',
          },
          stageClears: Array.isArray(parsed.stageClears)
            ? [...new Set(parsed.stageClears.filter((id) => typeof id === 'string' && validStageIds.has(id)))]
            : [],
          mathSettings,
          mathStats: {
            questions: Math.max(0, Number(savedMathStats.questions) || 0),
            firstTryCorrect: Math.max(0, Number(savedMathStats.firstTryCorrect) || 0),
            byTopic,
          },
          weaponCards: parsed.weaponCards && typeof parsed.weaponCards === 'object' ? parsed.weaponCards : {},
          runeCards: parsed.runeCards && typeof parsed.runeCards === 'object' ? parsed.runeCards : {},
          cards: Array.isArray(parsed.cards) ? parsed.cards : def.cards,
        };
      }
    } catch (_) {}
    return def;
  }

  function writeSave(save) {
    try {
      global.localStorage.setItem(SAVE_KEY, JSON.stringify(save));
    } catch (_) {}
  }

  // 從原點走向 (tx, tz)：直走、走偏 10 度再修正、八方向鍵的幾種按法
  function padWalkPaths(tx, tz) {
    const distance = Math.hypot(tx, tz);
    const bearing = Math.atan2(tz, tx);
    const lean = [-1, 1].map((side) => {
      const a = bearing + (side * Math.PI) / 18;
      const reach = distance * Math.cos(Math.PI / 18);
      return [Math.cos(a) * reach, Math.sin(a) * reach];
    });
    const m = Math.min(Math.abs(tx), Math.abs(tz));
    const qx = Math.sign(tx) * m, qz = Math.sign(tz) * m;
    return [[], ...lean.map((point) => [point]), [[qx, qz]], [[tx - qx, tz - qz]], [[tx, 0]], [[0, tz]]]
      .map((turns) => [[0, 0], ...turns, [tx, tz]]);
  }

  function pointToSegment(x, z, ax, az, bx, bz) {
    const dx = bx - ax, dz = bz - az;
    const length = dx * dx + dz * dz;
    const k = length ? Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / length)) : 0;
    return Math.hypot(x - ax - dx * k, z - az - dz * k);
  }

  // 走向 target 的任何走法都不會先踩到 other
  function padPathClear(target, other, margin = PAD_PATH_MARGIN) {
    const keep = ANSWER_PAD_RADIUS + margin;
    return padWalkPaths(target[0], target[1]).every((path) => path.slice(1).every(([bx, bz], i) => pointToSegment(other[0], other[1], path[i][0], path[i][1], bx, bz) > keep));
  }

  // 離踏板太近的怪物會被挪到哪裡（連同推開的方向）；不用挪回傳 null
  function pushedFromPads(enemy, pads) {
    for (const pad of pads) {
      const dx = enemy.x - pad.x;
      const dz = enemy.z - pad.z;
      const d = Math.hypot(dx, dz);
      if (d > 0 && d < 3) {
        const nx = dx / d;
        const nz = dz / d;
        return { x: pad.x + nx * 3.2, z: pad.z + nz * 3.2, nx, nz };
      }
    }
    return null;
  }

  class SurvivorGame {
    constructor(renderer, audio, ui) {
      this.renderer = renderer;
      this.audio = audio;
      this.ui = ui;

      this.save = loadSave();
      this.stateName = 'menu'; // menu | playing | levelup | gameover | stageclear
      this.selectedStarter = 'pistol';
      this.selectedStarterRune = null;
      this.selectedStageId = PGS.Gear.STAGES[0].id;
      this.showDamageNumbers = this.save.showDamageNumbers !== false;
      this.audio.setVolume?.(this.save.audioVolume);

      this.keys = {};
      this.joyVec = { x: 0, z: 0 };
      this.gamepad = new PGS.GamepadController();
      this.gamepad.onPauseToggle = () => this.togglePause();

      this.nextEnemyId = 1;
      this.resetRunState();
      this._bindInputs();
    }

    isScreenShakeOn() {
      return this.save?.screenShake ?? !prefersReducedMotion();
    }

    _bindInputs() {
      global.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && !e.repeat && (this.stateName === 'playing' || this.stateName === 'paused') && this.mathMode !== 'paused-question' && this.mathMode !== 'feedback') {
          e.preventDefault();
          this.togglePause();
          return;
        }
        const k = e.key.toLowerCase();
        this.keys[k] = true;
        if (this.stateName === 'playing' && this.mathMode === 'feedback' && (k === 'enter' || k === ' ')) {
          // 擋掉瀏覽器對目前焦點按鈕的預設點擊；長按的重複事件不算「繼續」
          e.preventDefault();
          if (!e.repeat) this.continueAfterExplanation();
          return;
        }
        if (!e.repeat && this.stateName === 'playing' && this.mathMode === 'paused-question' && /^[1-4]$/.test(k)) {
          e.preventDefault();
          this.answerMathChoice(Number(k) - 1);
          return;
        }
        if (!e.repeat && this.stateName === 'playing' && this.mathMode === 'reward' && /^[1-3]$/.test(k)) {
          e.preventDefault();
          this.chooseMathReward(Number(k) - 1);
          return;
        }
        if (this.stateName === 'levelup') {
          if (k === '1') this.ui.pickChoice(0);
          else if (k === '2') this.ui.pickChoice(1);
          else if (k === '3') this.ui.pickChoice(2);
        }
      });
      global.addEventListener('keyup', (e) => {
        this.keys[e.key.toLowerCase()] = false;
      });
    }

    getStage() {
      return PGS.Gear.STAGES.find((s) => s.id === this.selectedStageId) || PGS.Gear.STAGES[0];
    }

    getQuizInterval() {
      const frequency = this.save.mathSettings?.frequency || 'standard';
      const range = frequency === 'low' ? [60, 80] : frequency === 'high' ? [35, 50] : [45, 70];
      return range[0] + Math.random() * (range[1] - range[0]);
    }

    getBossDefinition() {
      return BOSS_DEFS[this.getStage().id] || BOSS_DEFS.meadow;
    }

    // 目前全部武器「理論上」每秒打得出的傷害，換彈、過熱、連發間隔、蓄力的停火時間已扣掉。
    // 不算升級多出的彈丸、持續傷害、爆炸和彈跳。withGear 為真時，加算裝備的固定攻擊和爆擊。
    getBossFirepower(withGear = false) {
      const flatAtk = withGear ? Number(this.player?.flatAtk) || 0 : 0;
      const critRate = withGear ? (Number(this.player?.critChance) || 0) * 0.01 : 0;
      const globalRate = Number(this.player?.globalRateMult) || 1;
      const perSecond = (this.weapons || []).reduce((sum, weapon) => {
        const def = weapon.def || {};
        // 水槍和蓄力雷射不會爆擊
        const crit = def.waterCannon || def.stationaryCharge ? 1 : 1 + critRate * (CRIT_MULT - 1);
        const damage = ((Number(weapon.eff?.damage ?? def.damage) || 1) + flatAtk) * crit;
        const pellets = Math.max(1, Number(def.pellets) || 1);
        // 蓄力雷射滿格那一發有倍率
        const charge = def.stationaryCharge ? Number(weapon.eff?.chargeDamageMult ?? def.chargeDamageMult) || 1 : 1;
        const { shots, steps } = weaponFireCycle(weapon, globalRate);
        return sum + damage * pellets * charge * (Number(weapon.damageMult) || 1) * shots / (steps * FIRE_STEP);
      }, 0);
      return perSecond * (Number(this.player?.globalDamageMult) || 1);
    }

    // 裝備夠強時頭目多出的血量倍數；沒有武器或裝備普通時是 1
    getBossGearScale() {
      const bare = this.getBossFirepower();
      return bare > 0 ? Math.max(1, this.getBossFirepower(true) / bare / BOSS_HP_GEAR_FREE) : 1;
    }

    getBossMaxHp() {
      const stageScale = this.getBossDefinition().hpScale;
      const fire = this.getBossFirepower();
      const counted = fire <= BOSS_HP_KNEE ? fire : BOSS_HP_KNEE * Math.pow(fire / BOSS_HP_KNEE, BOSS_HP_POWER);
      return Math.max(BOSS_HP_MIN, Math.round(BOSS_HP_SECONDS * counted * stageScale * this.getBossGearScale()));
    }

    getComboBonusForStreak(streak) {
      if (streak < 3) return 0;
      if (streak < 5) return 0.1;
      if (streak < 10) return 0.2;
      return 0.3;
    }

    registerMathCombo() {
      this.mathCombo = (this.mathCombo || 0) + 1;
      this.mathRun.highestCombo = Math.max(Number(this.mathRun.highestCombo) || 0, this.mathCombo);
      const nextBonus = this.getComboBonusForStreak(this.mathCombo);
      const currentBonus = Number(this.comboDamageBonus) || 0;
      // 升階與金幣袋可能同一題發生（連擊 5、10）：合併成一則提示，避免後一則立刻蓋掉前一則
      const toastParts = [];
      if (nextBonus > currentBonus) {
        this.player.globalDamageMult *= (1 + nextBonus) / (1 + currentBonus);
        this.comboDamageBonus = nextBonus;
        toastParts.push(`本局攻擊加成 +${Math.round(nextBonus * 100)}%`);
      }
      if (this.mathCombo >= 5 && this.mathCombo % 5 === 0) {
        this.pickups.push({
          kind: 'coin', bag: true, value: 10,
          x: this.player.x + (this.player.facing || 1) * 2.2,
          z: this.player.z + 0.8,
          bobPhase: 0,
        });
        toastParts.push('金幣袋 +10 已掉落');
      }
      if (toastParts.length) this.ui.showMathToast(`連擊 ${this.mathCombo}！${toastParts.join('，')}。`);
      this.ui.updateHud(this);
    }

    resetMathCombo() {
      if (!this.mathCombo) return;
      this.mathCombo = 0;
      this.ui.updateHud(this);
    }

    updateBossSchedule(dt) {
      if (!this.bossSpawned && !this.bossDefeated) {
        if (this.elapsed < 297 || this.mathMode !== 'none' || this.mathHarvest?.active) return;
        if (!this.bossWarningActive) {
          this.bossWarningActive = true;
          this.bossWarningTimer = 3;
          this.ui.showBossWarning(this.getBossDefinition().name, this.bossWarningTimer);
          return;
        }
        this.bossWarningTimer = Math.max(0, this.bossWarningTimer - dt);
        this.ui.updateBossWarning(this.bossWarningTimer);
        if (this.bossWarningTimer <= 0) {
          this.bossWarningActive = false;
          this.bossSpawned = true;
          this.ui.hideBossWarning();
          this.spawnBoss();
        }
        return;
      }

      const boss = this.bossEnemy;
      if (!this.bossEncounterActive || !boss || boss.hp <= 0 || boss.shielded) return;
      boss.shieldTimer = Math.max(0, boss.shieldTimer - dt);
      if (this.boss) this.boss.shieldTimer = boss.shieldTimer;
      if (boss.shieldTimer <= 0) {
        boss.shielded = true;
        if (this.boss) this.boss.shielded = true;
        this.ui.showMathToast('頭目的算式護盾恢復了，請完成新題目。');
        this.startMathQuiz('boss');
      }
    }

    spawnBoss() {
      const def = this.getBossDefinition();
      const hp = this.getBossMaxHp();
      const enemy = this.spawnEnemy(def.type, { hp, isBoss: true });
      this.bossSpawned = true;
      this.bossWarningActive = false;
      enemy.bossName = def.name;
      enemy.shielded = true;
      enemy.shieldTimer = 0;
      enemy.attackCount = 0;
      this.bossEnemy = enemy;
      this.boss = { name: def.name, enemy, shielded: true, shieldTimer: 0 };
      this.bossEncounterActive = true;
      this.ui.updateBossHud(this);
      this.ui.showMathToast(`${def.name} 出現了！先答對算式，才能打破護盾。`);
      this.startMathQuiz('boss');
      return enemy;
    }

    getMathInputState() {
      if (this.mathMode === 'paused-question') return 'math-question';
      if (this.mathMode === 'reward') return 'math-reward';
      if (this.mathMode === 'feedback') return 'math-feedback';
      return this.stateName;
    }

    updateMathEvents(dt) {
      if (!PGS.MathQuest || this.stateName !== 'playing') return;
      if (this.bossWarningActive) return;
      if (this.mathMode === 'world-question') {
        this.mathCurrent.timeLeft = Math.max(0, this.mathCurrent.timeLeft - dt);
        this.ui.updateMathTimer(this.mathCurrent.timeLeft);
        if (this.mathCurrent.timeLeft <= 0) this.failMathQuestion('time');
        return;
      }
      if (this.bossEncounterActive) return;
      if (this.mathMode !== 'none') return;

      if (this.mathHarvest.active) {
        this.mathHarvest.timer = Math.max(0, this.mathHarvest.timer - dt);
        this.ui.updateHarvestTask(this.mathHarvest);
        if (this.mathHarvest.timer <= 0) this.finishHarvestTask();
        return;
      }

      if (this.elapsed >= this.nextHarvestAt) {
        this.startHarvestTask();
        this.nextHarvestAt = this.elapsed + 90 + Math.random() * 8;
        return;
      }

      if (this.elapsed >= this.nextQuizAt) {
        if (this.nextHarvestAt - this.elapsed < 30) {
          this.nextQuizAt = this.nextHarvestAt + 32;
          return;
        }
        this.startMathQuiz();
      }
    }

    startMathQuiz(kind = 'normal') {
      if (this.stateName !== 'playing' || this.mathMode === 'reward') return null;
      if (this.bossWarningActive || (this.bossEncounterActive && kind !== 'boss')) return null;
      const band = this.save.mathSettings?.band || 'middle';
      const selectedTopic = PGS.MathQuest.pickTopic(band, this.save.mathStats, Math.random);
      const question = PGS.MathQuest.makeQuestion(band, Math.random, selectedTopic);
      this.padMove = null;
      const halfViewWidth = this.renderer?.camera?.right || 20;
      const atTightCorner = halfViewWidth < 8 && Math.abs(this.player.x) > 96 && Math.abs(this.player.z) > 96;
      const tooNarrowForPads = halfViewWidth < 3.1;
      // 窄螢幕踏板只排在玩家下方；貼近南側或東西邊界放不下時改暫停作答
      const narrowCannotFit = halfViewWidth < 8 && !this.narrowPadsFit(question.choices.length);
      let paused = this.save.mathSettings?.pauseOnAnswer === true || atTightCorner || tooNarrowForPads || narrowCannotFit;
      let pads = paused ? [] : this.createAnswerPads(question.choices, kind === 'boss' ? this.bossEnemy : null);
      // 踏板實際擺出後再確認：圓台要整個在場地內，且標籤與踏板在目前視窗放得下、不被題目橫幅蓋住；否則改走暫停作答
      if (!paused && !this.answerPadsUsable(pads)) {
        paused = true;
        pads = [];
      }
      this.mathCurrent = { question, kind, attempts: 0, timeLeft: band === 'low' ? 20 : 15, paused, completed: false, wrongChoices: [] };
      this.mathMode = paused ? 'paused-question' : 'world-question';
      this.answerPads = pads;
      const runTopic = this.mathRun.topics[question.topic] || (this.mathRun.topics[question.topic] = {
        label: question.topicLabel, questions: 0, attempts: 0, firstTryCorrect: 0,
      });
      runTopic.questions++;
      this.mathRun.questions++;
      this.pushEnemiesAwayFromPads();
      if (kind === 'boss') {
        this.holdBoss();
        this.pushBossOffPads(this.answerPads);
      }
      this.ui.showMathQuestion(question, paused, this.mathCurrent.timeLeft, kind);
      return question;
    }

    // 頭目題還沒答完（含答錯一次等第二次、引爆、看解說）時，頭目停手
    isBossHeld() {
      return this.mathCurrent?.kind === 'boss' && this.mathMode !== 'none';
    }

    // 頭目題開始：收掉頭目已經放出的預警圈；出手倒數在作答中不走，答完後至少再隔 BOSS_RESUME_DELAY
    holdBoss() {
      this.telegraphs = (this.telegraphs || []).filter((tg) => !tg.fromBoss);
      const boss = this.bossEnemy;
      if (boss) boss.atkTimer = Math.max(boss.atkTimer || 0, BOSS_RESUME_DELAY);
    }

    // 窄螢幕（半視野 < 8）答案踏板全排在玩家下方：外側左右各一、較下方靠中間兩個（三選項時正下方一個），距離玩家 7～9.5。
    // 只排下方的原因：z 為負（畫面上方）的踏板，標籤會落在 DOM 題目橫幅底下被整個蓋住。
    // 外側踏板比內側踏板偏外也偏上，走向任一個都不會先經過另一個（直走、八方向走都是）。
    // 下方放不下時（玩家太靠南側或東西邊界）由 startMathQuiz 改走暫停作答，見 narrowPadsFit。
    // 窄螢幕外側踏板的左右間距：夾在 1.2～4.25 之間，讓標籤與踏板都留在半視野內
    narrowPadXOffset(halfViewWidth) {
      const compactSize = 1.5;
      return Math.min(4.25, Math.max(1.2, halfViewWidth - compactSize - 0.05));
    }

    narrowPadSlots(count, xOffset) {
      const px = this.player.x;
      const pz = this.player.z;
      const rowOneZ = Math.sqrt(Math.max(0, 7 * 7 - xOffset * xOffset));
      const slots = [{ x: xOffset, z: rowOneZ }, { x: -xOffset, z: rowOneZ }];
      if (count === 3) slots.push({ x: 0, z: rowOneZ + 2.85 });
      else {
        // 外側踏板往內縮時，內側那排跟著往下移，兩者中心仍隔 3.8 以上
        const rowTwoZ = rowOneZ + Math.max(3, Math.sqrt(Math.max(0, 3.8 * 3.8 - (xOffset - 1.9) ** 2)));
        slots.push({ x: 1.9, z: rowTwoZ }, { x: -1.9, z: rowTwoZ });
      }
      return slots.slice(0, count).map((slot) => ({ x: px + slot.x, z: pz + slot.z }));
    }

    // 畫面要寬到窄螢幕的踏板拉得開，不然走向內側踏板會擦到外側的
    narrowPadsSpread(count, xOffset) {
      return xOffset >= (count <= 3 ? 2.6 : 3.7);
    }

    // 窄螢幕的踏板是否放得下：拉得開，而且用實際會擺出的位置，圓心加踏板半徑都要在場地內
    narrowPadsFit(count = 4) {
      const halfViewWidth = this.renderer?.camera?.right || 20;
      const xOffset = this.narrowPadXOffset(halfViewWidth);
      if (!this.narrowPadsSpread(count, xOffset)) return false;
      return this.narrowPadSlots(count, xOffset).every((slot) => this.padInsideArena(slot.x, slot.z));
    }

    // 寬螢幕踏板的排法，每組是相對玩家的 [左右, 上下]（上下為正是畫面下方），順序由右到左。
    // 同一組裡任一個踏板都不落在「玩家到另一個踏板」的矩形範圍附近，所以直走、八方向走、稍微走偏都不會先踩到別的。
    // 由前到後挑：左右對稱的三組（越後面越扁，給靠近南側邊界時用），
    // 再來是偏向一側的排法和它的鏡像（靠近東西邊界或角落時用）。compact 左右不超過 6.9，給直向平板這類較窄的畫面。
    // lastResort 更扁、走偏的餘裕較小，只在其他都放不下時用。
    widePadLayouts(count, halfViewWidth) {
      const out = Math.min(7.5, halfViewWidth - 1.25);
      const mirror = (slots) => slots.map(([x, z]) => [-x, z]).reverse();
      const bothSides = (slots) => [slots, mirror(slots)];
      // 剩兩個（四選項或三選項答錯後重排）：一左一右；偏一側時一高一低
      if (count === 2) {
        return {
          preferred: [
            [[out, 3], [-out, 3]], [[8.8, 1.4], [-8.8, 1.4]], [[8.8, 0.7], [-8.8, 0.7]],
            ...bothSides([[-1.2, 7.9], [-8.6, 1.2]]), [[6.9, 1.4], [-6.9, 1.4]], ...bothSides([[0, 8], [-6.9, 1.4]]),
          ],
          lastResort: [[[9.9, 0.7], [-9.9, 0.7]], ...bothSides([[-1.2, 7.9], [-9.2, 1.2]])],
        };
      }
      const four = count === 4;
      const centred = four ? [
        [[out, 3], [2.8, 7.6], [-2.8, 7.6], [-out, 3]],
        [[8.8, 1.4], [5.3, 4.6], [-5.3, 4.6], [-8.8, 1.4]],
        [[8.8, 0.7], [5.9, 3.8], [-5.9, 3.8], [-8.8, 0.7]],
      ] : [
        [[out, 3], [0, 7.8], [-out, 3]],
        [[8.8, 1.4], [5.3, 4.6], [-7.4, 1.8]],
        [[8.8, 0.7], [5.9, 3.8], [-7.4, 0.9]],
      ];
      const aside = four ? [
        [[2.8, 7.6], [-2.8, 7.6], [-6.4, 5], [-8.6, 1.6]],
        [[-1.1, 9.6], [-4.4, 7.6], [-6.8, 4.6], [-8.6, 1.2]],
      ] : [
        [[-1.2, 7.9], [-6.2, 5], [-8.6, 1.2]],
      ];
      const compact = four ? [[[6.9, 1.4], [5, 4.9], [-5, 4.9], [-6.9, 1.4]]] : [[[6.9, 1.4], [5, 4.9], [-6.9, 1.4]]];
      const compactAside = four ? [[2.8, 7.8], [-2, 8.2], [-5.4, 5], [-6.9, 1.4]] : [[0, 8], [-5.4, 5], [-6.9, 1.4]];
      const lastResort = four ? [
        [[9.9, 0.7], [6.5, 3], [-6.5, 3], [-9.9, 0.7]],
        ...bothSides([[2.8, 7.6], [-2.8, 7.6], [-7, 4.6], [-9.5, 1.2]]),
        ...bothSides([[-1.5, 9.6], [-4.9, 7.7], [-7.2, 4.6], [-9.1, 1.2]]),
      ] : [
        [[9.9, 0.7], [6.5, 3], [-7.4, 0.9]],
        ...bothSides([[-1.2, 7.9], [-6.2, 5], [-9.2, 1.2]]),
      ];
      return {
        preferred: [...centred, ...aside.flatMap(bothSides), ...compact, ...bothSides(compactAside)],
        lastResort,
      };
    }

    // 踏板圓心加半徑是否整個在場地內
    padInsideArena(x, z) {
      const limit = ARENA_LIMIT - ANSWER_PAD_RADIUS;
      return Math.abs(x) <= limit && Math.abs(z) <= limit;
    }

    // 踏板是否都能用：圓台在場地內，且 renderer（若有提供）確認標籤與踏板在目前視窗放得下
    answerPadsUsable(pads) {
      if (!pads.every((pad) => this.padInsideArena(pad.x, pad.z))) return false;
      return this.renderer?.answerPadsFitView?.(pads) !== false;
    }

    createAnswerPads(choices, boss = null) {
      const halfViewWidth = this.renderer?.camera?.right || 20;
      const narrow = halfViewWidth < 8;
      const compactSize = narrow ? 1.5 : 2.35;
      const compactLabelSize = narrow ? 1.65 : 2.2;
      // 障礙物推到離踏板中心多遠：寬螢幕推到不蓋住踏板；窄螢幕沒有別的排法可挑，推太遠反而常擋住走道
      const clearance = narrow ? 0.6 : ANSWER_PAD_RADIUS;
      const blank = choices.map((label, i) => ({ index: i, label, x: 0, z: 0, radius: ANSWER_PAD_RADIUS, clearance, visualSize: compactSize, labelSize: compactLabelSize, broken: false }));
      let pads = this.answerPadLayout(blank);
      if (pads && boss) pads = this.layoutClearOfBoss(boss, blank, pads, false);
      // 都放不下時照第一組交回去，startMathQuiz 檢查不過會改走暫停作答
      if (!pads) {
        const slots = narrow
          ? this.narrowPadSlots(blank.length, this.narrowPadXOffset(halfViewWidth))
          : this.widePadLayouts(blank.length, halfViewWidth).preferred[0].map(([x, z]) => ({ x: this.player.x + x, z: this.player.z + z }));
        pads = blank.map((pad, i) => ({ ...pad, x: slots[i].x, z: slots[i].z }));
      }
      // 踏板位置固定不挪，擋住的障礙物推開
      this.clearObstaclesAroundPads(pads);
      return pads;
    }

    // 把這些踏板排在玩家目前位置周圍，回傳排好的複本；目前的畫面與場地放不下時回傳 null。
    // allowAbove：下方放不下時可以上下翻過來排到玩家上方（重排用；翻面後「不會先踩到別的」一樣成立）。
    // accept：另外的條件，不符合的排法跳過
    answerPadLayout(pads, allowAbove = false, accept = () => true) {
      const halfViewWidth = this.renderer?.camera?.right || 20;
      const { x: px, z: pz } = this.player;
      const sides = allowAbove ? [1, -1] : [1];
      const at = (slots) => pads.map((pad, i) => ({ ...pad, x: slots[i].x, z: slots[i].z }));
      if (halfViewWidth < 8) {
        const xOffset = this.narrowPadXOffset(halfViewWidth);
        if (!this.narrowPadsSpread(pads.length, xOffset)) return null;
        const slots = this.narrowPadSlots(pads.length, xOffset);
        for (const side of sides) {
          const placed = at(slots.map((slot) => ({ x: slot.x, z: pz + side * (slot.z - pz) })));
          if (this.answerPadsUsable(placed) && accept(placed)) return placed;
        }
        return null;
      }
      const layouts = this.widePadLayouts(pads.length, halfViewWidth);
      for (const side of sides) {
        const place = (slots) => at(slots.map(([x, z]) => ({ x: px + x, z: pz + side * z })));
        const fits = (slots) => slots.every(([x]) => Math.abs(x) <= halfViewWidth - 1.25) && this.answerPadsUsable(place(slots)) && accept(place(slots));
        const chosen = layouts.preferred.find(fits) || layouts.lastResort.find(fits);
        if (chosen) return place(chosen);
      }
      return null;
    }

    // 固定排法都放不下時（靠近場地邊緣：一邊出界、另一邊被題目框擋住）：在玩家周圍找一組
    // 走向任一個都不會先踩到別的、彼此至少隔 1.5、放得進畫面的位置。找不到回傳 null。
    searchPadLayout(pads, accept = () => true) {
      const halfViewWidth = this.renderer?.camera?.right || 20;
      const { x: px, z: pz } = this.player;
      const maxSide = halfViewWidth < 8 ? this.narrowPadXOffset(halfViewWidth) : halfViewWidth - 1.25;
      const spots = [];
      for (const reach of [9.6, 8.4, 7.2]) {
        for (let k = 0; k < 32; k++) {
          const angle = (k / 32) * Math.PI * 2;
          const dx = Math.cos(angle) * reach, dz = Math.sin(angle) * reach;
          if (Math.abs(dx) > maxSide || !this.padInsideArena(px + dx, pz + dz)) continue;
          if (this.renderer?.answerPadsFitView?.([{ ...pads[0], x: px + dx, z: pz + dz }]) === false) continue;
          if (!accept([{ ...pads[0], x: px + dx, z: pz + dz }])) continue;
          spots.push([dx, dz]);
        }
      }
      const apart = ANSWER_PAD_RADIUS * 2 + 1.5;
      const chosen = [];
      let checks = 0;
      let found = null;
      const pick = (from) => {
        if (chosen.length === pads.length) {
          // 和固定排法一樣由右到左對應選項順序
          const slots = chosen.slice().sort((a, b) => b[0] - a[0]);
          const placed = pads.map((pad, i) => ({ ...pad, x: px + slots[i][0], z: pz + slots[i][1] }));
          if (this.answerPadsUsable(placed) && accept(placed)) found = placed;
          return !!found || ++checks >= 40; // 標籤排不下的組合試太多次就放棄
        }
        for (let i = from; i < spots.length; i++) {
          const spot = spots[i];
          const ok = chosen.every((other) => Math.hypot(spot[0] - other[0], spot[1] - other[1]) >= apart
            && padPathClear(spot, other) && padPathClear(other, spot));
          if (!ok) continue;
          chosen.push(spot);
          const done = pick(i + 1);
          chosen.pop();
          if (done) return true;
        }
        return false;
      };
      pick(0);
      return found;
    }

    // 停著的頭目站在 (x, z) 時，它的圖有沒有蓋住任何一個踏板太多
    bossCovers(boss, x, z, pads) {
      return pads.some((pad) => this.renderer?.bossCoverRatio?.(boss, x, z, pad, this.player) > BOSS_MAX_COVER);
    }

    // 頭目作答時不動，擋在踏板前面會一直蓋著：chosen 這組會被蓋住時，先換踏板位置（固定排法、再另外找）；
    // 換不到就照原本的，之後由 pushBossOffPads 挪頭目。只換位置，不影響要不要改暫停作答。
    layoutClearOfBoss(boss, pads, chosen, allowAbove) {
      const accept = (placed) => {
        const at = pushedFromPads(boss, placed) || boss; // 太近會先被 pushEnemiesAwayFromPads 挪開
        return !this.bossCovers(boss, at.x, at.z, placed);
      };
      if (accept(chosen)) return chosen;
      return this.answerPadLayout(pads, allowAbove, accept) || this.searchPadLayout(pads, accept) || chosen;
    }

    // 踏板換不出位置時把停著的頭目挪開一次，挪到最近的合格位置：場內、不在障礙物裡、不壓到主角、不蓋踏板。
    // 找不到就維持原狀。
    pushBossOffPads(pads) {
      const boss = this.bossEnemy;
      if (this.mathCurrent?.kind !== 'boss' || !boss || !this.bossCovers(boss, boss.x, boss.z, pads)) return;
      const player = this.player;
      const withPlayer = [...pads, { x: player.x, z: player.z, visualSize: 1.5 }];
      const ok = (x, z) => Math.abs(x) <= ARENA_LIMIT && Math.abs(z) <= ARENA_LIMIT
        && Math.hypot(x - player.x, z - player.z) >= boss.radius + 0.55
        && pads.every((pad) => Math.hypot(x - pad.x, z - pad.z) >= 3)
        && this.terrainZones.every((zone) => zone.kind !== 'obstacle' || Math.hypot(x - zone.x, z - zone.z) >= zone.radius + boss.radius)
        && !this.bossCovers(boss, x, z, withPlayer);
      for (let step = 1; step <= 40; step++) {
        for (let turn = 0; turn < 32; turn++) {
          const a = (turn * Math.PI) / 16;
          const x = boss.x + Math.cos(a) * step * 0.5;
          const z = boss.z + Math.sin(a) * step * 0.5;
          if (!ok(x, z)) continue;
          boss.x = x;
          boss.z = z;
          return;
        }
      }
    }

    // 從玩家目前位置走向任一個踏板，都不會先經過另一個
    padsClearFromPlayer(pads) {
      const { x, z } = this.player;
      const at = pads.map((pad) => [pad.x - x, pad.z - z]);
      return at.every((target) => at.every((other) => target === other || padPathClear(target, other, 0)));
    }

    // 踏板真的排不出來：這一題改用暫停作答（選項視窗），剩下的作答時間照舊
    switchToPausedQuestion() {
      const current = this.mathCurrent;
      if (!current) return;
      current.paused = true;
      this.mathMode = 'paused-question';
      this.answerPads = [];
      this.padMove = null;
      this.ui.showMathQuestion(current.question, true, current.timeLeft, current.kind);
      // 答錯後才改暫停作答（踏板移到一半才發現擋路）：提示照樣顯示、答錯的選項不能再按
      if (current.hint) this.ui.showMathHint(current.hint, true, current.wrongChoices[0]);
    }

    // 答錯一次後玩家站在答錯的踏板上，從這裡走向原本的踏板可能先踩到第三個，所以把剩下的踏板重新排到玩家周圍。
    // 固定排法放不下就另外找；真的找不到改暫停作答。陣列仍照選項編號排列，只改位置。
    relayoutAnswerPads(retried = false) {
      const remaining = this.answerPads.filter((pad) => !pad.broken);
      if (!remaining.length) return false;
      let placed = this.answerPadLayout(remaining, true) || this.searchPadLayout(remaining);
      if (!placed) {
        this.switchToPausedQuestion();
        return false;
      }
      if (this.mathCurrent?.kind === 'boss' && this.bossEnemy) placed = this.layoutClearOfBoss(this.bossEnemy, remaining, placed, true);
      this.padMove = {
        retried,
        t: 0,
        duration: prefersReducedMotion() ? 0 : PAD_MOVE_SECONDS,
        x: this.player.x,
        z: this.player.z,
        items: remaining.map((pad, i) => ({ pad, fromX: pad.x, fromZ: pad.z, toX: placed[i].x, toZ: placed[i].z })),
      };
      this.clearObstaclesAroundPads(placed);
      this.pushEnemiesAwayFromPads(placed);
      this.stepPadMove(0);
      return true;
    }

    // 動畫期間玩家還在走，整組目的地跟著他平移（到場地邊界為止），移完時踏板正好排在他周圍
    stepPadMove(dt) {
      const move = this.padMove;
      if (!move) return;
      move.t += dt;
      const k = move.duration > 0 ? Math.min(1, move.t / move.duration) : 1;
      const ease = k * k * (3 - 2 * k);
      const limit = ARENA_LIMIT - ANSWER_PAD_RADIUS;
      let shiftX = this.player.x - move.x;
      let shiftZ = this.player.z - move.z;
      for (const item of move.items) {
        shiftX = Math.max(-limit - item.toX, Math.min(limit - item.toX, shiftX));
        shiftZ = Math.max(-limit - item.toZ, Math.min(limit - item.toZ, shiftZ));
      }
      const held = Math.hypot(shiftX - (this.player.x - move.x), shiftZ - (this.player.z - move.z)) > 1e-6;
      for (const item of move.items) {
        const toX = item.toX + shiftX;
        const toZ = item.toZ + shiftZ;
        item.pad.x = k < 1 ? item.fromX + (toX - item.fromX) * ease : toX;
        item.pad.z = k < 1 ? item.fromZ + (toZ - item.fromZ) * ease : toZ;
      }
      if (k < 1) return;
      this.padMove = null;
      const moved = move.items.map((item) => item.pad);
      this.clearObstaclesAroundPads(moved);
      // 移動途中玩家往場地外緣走，整組被邊界擋住沒跟上，可能又擋到路、跑出畫面或被題目框蓋住：
      // 再排一次（只一次），仍不行改暫停作答
      if (this.padsClearFromPlayer(moved) && (!held || this.answerPadsUsable(moved))) {
        this.pushBossOffPads(moved);
        return;
      }
      if (move.retried) this.switchToPausedQuestion();
      else this.relayoutAnswerPads(true);
    }

    // 障礙物不能擋住踏板（推到踏板旁留出可站立的空間），它的圖也不能蓋住踏板；不合的挪到最近的合格位置。
    // 障礙物本來就會緩慢移動、也會定期重新生成，挪動不影響關卡；碰撞大小不變。
    clearObstaclesAroundPads(pads) {
      const renderer = this.renderer;
      const player = this.player;
      for (const zone of this.terrainZones) {
        if (zone.kind !== 'obstacle') continue;
        const ok = (x, z) => pads.every((pad) => Math.hypot(x - pad.x, z - pad.z) >= zone.radius + pad.clearance - 1e-6
          && !(renderer?.obstacleCoverRatio?.(zone, x, z, pad) > PAD_MAX_COVER));
        if (ok(zone.x, zone.z)) continue;
        // 原本沒壓到玩家的，挪完也不能壓到
        const body = zone.radius + 0.55;
        const keepOff = Math.hypot(zone.x - player.x, zone.z - player.z) >= body;
        const clamp = (v) => Math.max(-ARENA_LIMIT, Math.min(ARENA_LIMIT, v));
        // 最近的合格位置；reach 步之內有不擋到「玩家走向踏板」那條路的就用它
        const nearest = (reach, accept) => {
          for (let step = 1; step <= reach; step++) {
            for (let turn = 0; turn < 32; turn++) {
              const a = (turn * Math.PI) / 16;
              const x = clamp(zone.x + Math.cos(a) * step * 0.25);
              const z = clamp(zone.z + Math.sin(a) * step * 0.25);
              if ((keepOff && Math.hypot(x - player.x, z - player.z) < body) || !accept(x, z)) continue;
              return { x, z };
            }
          }
          return null;
        };
        // 直走，和先直後橫、先橫後直的兩條折線都不擋到
        const clear = (x, z, ax, az, bx, bz) => {
          const dx = bx - ax, dz = bz - az;
          const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
          return Math.hypot(x - ax - dx * t, z - az - dz * t) >= body;
        };
        const offPaths = (x, z) => pads.every((pad) => clear(x, z, player.x, player.z, pad.x, pad.z)
          && clear(x, z, player.x, player.z, player.x, pad.z) && clear(x, z, player.x, pad.z, pad.x, pad.z)
          && clear(x, z, player.x, player.z, pad.x, player.z) && clear(x, z, pad.x, player.z, pad.x, pad.z));
        const spot = nearest(32, (x, z) => ok(x, z) && offPaths(x, z)) || nearest(64, ok);
        if (spot) Object.assign(zone, spot);
      }
    }

    pushEnemiesAwayFromPads(pads = this.answerPads) {
      for (const enemy of this.enemies) {
        const to = pushedFromPads(enemy, pads);
        if (!to) continue;
        enemy.x = to.x;
        enemy.z = to.z;
        enemy.kx += to.nx * 5;
        enemy.kz += to.nz * 5;
      }
    }

    updateMathWorldInteractions(dt = 0) {
      if (this.mathMode !== 'world-question') return;
      // 踏板移動途中碰到不算作答
      if (this.padMove) {
        this.stepPadMove(dt);
        return;
      }
      for (const pad of this.answerPads) {
        if (!pad.broken && Math.hypot(this.player.x - pad.x, this.player.z - pad.z) <= pad.radius) {
          this.answerMathChoice(pad.index);
          return;
        }
      }
    }

    answerMathChoice(index) {
      if (!this.mathCurrent || (this.mathMode !== 'world-question' && this.mathMode !== 'paused-question')) return;
      const question = this.mathCurrent.question;
      if (!Number.isInteger(index) || index < 0 || index >= question.choices.length) return;
      if (this.mathMode === 'world-question' && this.answerPads[index]?.broken) return;
      // 同一個錯誤選項不可重複計次：暫停作答時鍵盤／手把重按同一個錯誤答案，不能直接判第二次失敗。
      if (!Array.isArray(this.mathCurrent.wrongChoices)) this.mathCurrent.wrongChoices = [];
      if (this.mathCurrent.wrongChoices.includes(index)) return;

      this.mathCurrent.attempts++;
      this.mathCurrent.lastChoice = question.choices[index];
      const runTopic = this.mathRun.topics[question.topic];
      runTopic.attempts++;
      const savedTopic = this.save.mathStats.byTopic[question.topic] || (this.save.mathStats.byTopic[question.topic] = {
        attempts: 0, questions: 0, firstTryCorrect: 0, lastAnsweredAt: 0,
      });
      savedTopic.attempts++;
      writeSave(this.save);

      if (index === question.answerIndex) {
        this.mathCurrent.firstTryCorrect = this.mathCurrent.attempts === 1;
        this.completeMathQuestion(true);
        if (this.mathCurrent.kind === 'boss') {
          const boss = this.bossEnemy;
          if (boss && boss.hp > 0) {
            boss.shielded = false;
            boss.shieldTimer = 12;
            if (this.boss) {
              this.boss.shielded = false;
              this.boss.shieldTimer = 12;
            }
          }
          this.mathMode = 'none';
          this.mathCurrent = null;
          this.answerPads = [];
          this.ui.hideMathAction();
          this.ui.hideMathBanner();
          this.ui.updateBossHud(this);
          this.ui.showMathToast('答對了！頭目護盾破裂 12 秒，快攻擊！');
          this.audio.playCorrect?.();
          return;
        }
        this.mathMode = 'reward';
        this.answerPads = [];
        this.ui.showMathReward(question);
        this.audio.playCorrect?.();
        return;
      }

      this.mathCurrent.wrongChoices.push(index);
      this.resetMathCombo();
      if (this.mathMode === 'world-question' && this.answerPads[index]) this.answerPads[index].broken = true;
      if (this.mathCurrent.attempts < 2) {
        this.audio.playWrong?.();
        const hint = getMisconceptionHint(question, index) || this.getMathHint(question.topic);
        this.mathCurrent.hint = hint;
        if (this.mathMode === 'world-question') this.relayoutAnswerPads();
        this.ui.showMathHint(hint, this.mathMode === 'paused-question', index);
      } else {
        this.failMathQuestion('wrong');
      }
    }

    getMathHint(topic) {
      const hints = {
        'add-subtract': '想一想：個位滿十時要進位，個位不夠減時要退位。',
        compare: '提示：先比十位，十位相同時再比個位。',
        'number-line': '提示：找出每次增加幾，再往前跳一次。',
        clock: '提示：長針指向 6 是半小時，指向 12 是整點。',
        multiplication: '提示：可以用九九乘法表，或把每一組加起來。',
        'division-remainder': '提示：除數 × 商 + 餘數要等於題目的總數，餘數要比除數小。',
        'two-step': '提示：先算第一步，再用第一步的答案算第二步。',
        'factors-multiples': '提示：因數可以整除；倍數是原數乘上整數。',
        'same-denominator-fractions': '提示：分母相同時，先比較或運算分子。',
        rectangle: '提示：面積用長 × 寬；周長要把四邊都算進去。',
        'kg-gram': '提示：1 公斤是 1000 公克，先換成相同單位。',
        'gcd-lcm': '提示：公因數看能同時整除的數；公倍數看兩邊都能乘出的數。',
        'prime-composite': '提示：檢查除了 1 和自己，還能不能被其他數整除。',
        'unlike-fractions': '提示：分母不同時，先找共同分母再計算。',
        'decimal-multiplication': '提示：先把小數當整數乘，再數兩個因數的小數位數。',
        percentage: '提示：百分率表示每 100 份取幾份。',
        ratio: '提示：先算每一份是多少，再乘上另一邊的份數。',
        'speed-time': '提示：距離、速率和時間要用乘法或除法配對。',
      };
      return hints[topic] || '提示：再讀一次題目，找出數字之間的關係。';
    }

    failMathQuestion(reason) {
      if (!this.mathCurrent || this.mathCurrent.completed) return;
      // 走踏板作答時，爆炸從剛踩到的那個踏板冒出來
      const pad = this.mathMode === 'world-question' ? this.answerPads[this.mathCurrent.wrongChoices?.at(-1)] : null;
      this.mathCurrent.completed = true;
      this.completeMathQuestion(false, reason);
      this.answerPads = [];
      this.padMove = null;
      this.audio?.playWrong?.();
      if (reason === 'wrong') this.startWrongBlast(pad);
      else this.showMathFailure(reason);
    }

    showMathFailure(reason, note) {
      this.mathMode = 'feedback';
      this.mathFeedbackTimer = CONTINUE_DELAY;
      this.ui.showMathExplanation(this.mathCurrent.question, reason, note);
    }

    // 爆炸期間（mathMode 'blast'）世界停住：怪打不到玩家，也不能再作答
    startWrongBlast(pad) {
      const player = this.player;
      const before = Math.ceil(player.hp);
      const floor = Math.min(player.hp, WRONG_BLAST_MIN_HP);
      player.hp = Math.max(floor, player.hp - Math.round(player.maxHp * WRONG_BLAST_HP_RATIO));
      // 血量可能有小數，顯示的扣血量照血條（無條件進位）的前後差
      const shown = before - Math.ceil(player.hp);
      const cause = pad ? '答錯兩次，踏板爆炸' : '答錯兩次，引爆了';
      // 爆炸圖和扣血大字由 renderer 依這些資料畫（爆在 x, z）
      this.mathBlast = {
        timer: WRONG_BLAST_SECONDS,
        duration: WRONG_BLAST_SECONDS,
        x: pad ? pad.x : player.x,
        z: pad ? pad.z : player.z,
        padIndex: pad ? pad.index : null,
        damage: shown,
        reduced: prefersReducedMotion(),
        note: shown > 0 ? `${cause}，扣了 ${shown} 點血。` : `${cause}；血量只剩一點點，沒有再扣。`,
      };
      this.mathMode = 'blast';
      this.ui.hideMathAction?.();
      this.ui.hideMathBanner?.();
      this.spawnWrongBlast(this.mathBlast.x, this.mathBlast.z);
      if (shown > 0) this.ui.markHpHit?.(); // 沒有扣到血就不框血條
      this.audio?.playExplosion?.();
      this.ui.updateHud?.(this);
    }

    // 爆炸圖和裂開的踏板由 renderer 畫；這裡只加震動和飛散的碎片。減少動態時不震、不飛，只顯示靜態爆炸圖
    spawnWrongBlast(x, z) {
      if (prefersReducedMotion() || !this.effects) return;
      const colors = [0xff5a3c, 0xff9848, 0xffe86e, 0xfff6d8];
      if (this.effects.length > 200) this.effects.length = 200; // 場上特效很多時碎片也要畫得出來
      this.renderer?.addShake?.(0.45, 0.3);
      for (let i = 0; i < 40; i++) {
        const a = (i / 40) * Math.PI * 2 + Math.random() * 0.4;
        const speed = 4 + Math.random() * 7;
        this.spawnShard(x, z, colors[i % 4], 0.28 + Math.random() * 0.28, 0.42 + Math.random() * 0.2, Math.cos(a) * speed, Math.sin(a) * speed, 3 + Math.random() * 5, 0.7);
      }
    }

    updateMathBlast(dt) {
      this.mathBlast.timer -= dt;
      this.updateEffects(dt);
      if (this.mathBlast.timer <= 1e-9) this.showMathFailure('wrong', this.mathBlast.note);
    }

    completeMathQuestion(correct, reason) {
      const current = this.mathCurrent;
      if (!current || current.recorded) return;
      current.recorded = true;
      const answeredAt = Date.now();
      const stats = this.save.mathStats;
      const savedTopic = stats.byTopic[current.question.topic] || (stats.byTopic[current.question.topic] = {
        attempts: 0, questions: 0, firstTryCorrect: 0, lastAnsweredAt: 0,
      });
      stats.questions++;
      savedTopic.questions++;
      savedTopic.lastAnsweredAt = answeredAt;
      if (correct && current.firstTryCorrect) {
        stats.firstTryCorrect++;
        savedTopic.firstTryCorrect++;
        this.mathRun.firstTryCorrect++;
        this.mathRun.topics[current.question.topic].firstTryCorrect++;
      }
      if (!correct || current.attempts > 1) {
        this.mathRun.mistakes.push({
          prompt: current.question.prompt,
          answer: current.question.choices[current.question.answerIndex],
          explanation: current.question.explanation,
          topicLabel: current.question.topicLabel,
          reason: correct ? 'recovered' : reason || 'wrong',
        });
      }
      if (correct && current.firstTryCorrect) this.registerMathCombo();
      else this.resetMathCombo();
      writeSave(this.save);
      this.ui.updateMathGrowth(this);
    }

    updateMathOverlayTimer(dt) {
      if (this.mathMode === 'paused-question' && this.mathCurrent) {
        this.mathCurrent.timeLeft = Math.max(0, this.mathCurrent.timeLeft - dt);
        this.ui.updateMathTimer(this.mathCurrent.timeLeft);
        if (this.mathCurrent.timeLeft <= 0) this.failMathQuestion('time');
      } else if (this.mathMode === 'feedback') {
        this.mathFeedbackTimer = Math.max(0, this.mathFeedbackTimer - dt);
      }
    }

    // 解說畫面的「繼續」：按鈕、Enter、空白鍵、手把 A 都走這裡
    continueAfterExplanation() {
      if (this.stateName !== 'playing' || this.mathMode !== 'feedback' || this.mathFeedbackTimer > 1e-6) return false;
      const retryBossGate = this.mathCurrent?.kind === 'boss' && this.bossEncounterActive && this.bossEnemy?.hp > 0;
      this.ui.hideMathAction();
      this.ui.hideMathBanner();
      this.mathMode = 'none';
      this.mathCurrent = null;
      if (retryBossGate) this.startMathQuiz('boss');
      else if (!this.bossEncounterActive) this.nextQuizAt = this.elapsed + this.getQuizInterval();
      return true;
    }

    chooseMathReward(index) {
      if (this.mathMode !== 'reward' || !this.mathCurrent || ![0, 1, 2].includes(index)) return;
      if (index === 0) this.player.hp = Math.min(this.player.maxHp, this.player.hp + this.player.maxHp * 0.3);
      else if (index === 1) this.runGold += 10;
      else this.mathBuffTimer = 20;
      this.ui.hideMathAction();
      this.ui.hideMathBanner();
      this.mathMode = 'none';
      this.mathCurrent = null;
      this.answerPads = [];
      this.nextQuizAt = this.elapsed + this.getQuizInterval();
      this.ui.updateHud(this);
    }

    startHarvestTask() {
      if (this.mathHarvest.active || !PGS.MathQuest) return;
      const band = this.save.mathSettings?.band || 'middle';
      this.mathHarvest = { active: true, rule: PGS.MathQuest.makeHarvestRule(band, Math.random), timer: 25, collected: 0 };
      this.ui.showHarvestTask(this.mathHarvest);
    }

    // 清掉場上沒撿的數字稻穀。可能在 updatePickups 迴圈中途被呼叫（撿到第 5 顆觸發稻浪），
    // 所以先標記 removed，讓迴圈跳過已清掉的項目，再換成過濾後的陣列。
    clearMathGrains() {
      for (const pk of this.pickups) if (pk.kind === 'math-grain') pk.removed = true;
      this.pickups = this.pickups.filter((pk) => pk.kind !== 'math-grain');
    }

    finishHarvestTask() {
      if (!this.mathHarvest.active) return;
      const collected = this.mathHarvest.collected;
      this.mathHarvest.active = false;
      this.clearMathGrains();
      this.ui.hideHarvestTask();
      this.ui.showMathToast(`稻穀豐收結束：收集到 ${collected} / 5 個符合的數字。`);
    }

    // 附近已經有數字牌就不再掉，免得後期怪物多時牌疊成一堆、看不到數字
    hasGrainNear(x, z) {
      return this.pickups.some((pk) => pk.kind === 'math-grain' && Math.abs(pk.x - x) < GRAIN_GAP_X && Math.abs(pk.z - z) < GRAIN_GAP_Z);
    }

    collectMathGrain(pickup) {
      if (!this.mathHarvest.active) return;
      const n = pickup.value;
      if (!this.mathHarvest.rule.test(n)) {
        // 撿錯的輕微代價：扣 1 點豐收進度（最低 0），並說明為什麼不符合。
        const lost = this.mathHarvest.collected > 0;
        if (lost) {
          this.mathHarvest.collected--;
          this.ui.updateHarvestTask(this.mathHarvest);
        }
        this.ui.showMathToast(`${PGS.MathQuest.explainHarvestMismatch(this.mathHarvest.rule, n)}${lost ? '豐收進度 −1。' : '再找找符合規則的數字吧。'}`);
        return;
      }
      this.mathHarvest.collected++;
      this.spawnFx(this.player.x, this.player.z, 0xb9e96f, 0.85, 0.18, 0.9, false, 'spark');
      this.audio.playGem();
      this.ui.updateHarvestTask(this.mathHarvest);
      if (this.mathHarvest.collected >= 5) this.triggerHarvestWave();
    }

    triggerHarvestWave() {
      const x = this.player.x;
      const z = this.player.z;
      this.mathHarvest.active = false;
      this.clearMathGrains();
      this.ui.hideHarvestTask();
      this.mathHarvestWave ={ x, z, timer: 0.9, duration: 0.9, radius: 30 };
      this.renderer.addShake(0.9, 0.35);
      this.audio.playExplosion();
      for (const enemy of this.enemies.slice()) {
        const dx = enemy.x - x;
        const dz = enemy.z - z;
        const d = Math.hypot(dx, dz);
        if (d > this.mathHarvestWave.radius) continue;
        const angle = d < 0.01 ? Math.random() * Math.PI * 2 : Math.atan2(dz, dx);
        const damage = Math.max(35, enemy.hp * 0.35);
        this.damageEnemy(enemy, damage, Math.cos(angle) * 16, Math.sin(angle) * 16);
      }
      for (let i = 0; i < 18; i++) {
        const angle = Math.random() * Math.PI * 2;
        const distance = Math.random() * 15;
        this.spawnFx(x + Math.cos(angle) * distance, z + Math.sin(angle) * distance, 0xffd058, 0.7 + Math.random(), 0.25, 0.7, false, 'spark');
      }
      this.ui.showMathToast('稻浪衝出去了！附近怪物受到傷害並被擊退。');
    }

    resetRunState() {
      const vitBonus = this.save.upgrades.vitality * 20;
      const hasteBonus = 1 + this.save.upgrades.haste * 0.08;
      const mightBonus = 1 + this.save.upgrades.might * 0.1;
      const gearStats = PGS.Gear.computeTotalStats(this.save);
      const stage = this.getStage();
      this.renderer.setStageTint(stage.groundTint, stage.id);
      if (this.renderer.clearTransient) this.renderer.clearTransient();
      const totalHp = Math.max(20, 100 + vitBonus + gearStats.hp);

      this.player = {
        x: 0,
        z: 0,
        facing: 1,
        moving: false,
        walkTimer: 0,
        hp: totalHp,
        maxHp: totalHp,
        speed: Math.max(2.5, 6.6 * hasteBonus * (1 + gearStats.mspd * 0.01)),
        magnet: 3.4,
        globalDamageMult: mightBonus,
        flatAtk: gearStats.atk,
        critChance: Math.max(0, Math.min(85, gearStats.crit)),
        def: gearStats.def,
        dr: Math.max(-75, Math.min(100, gearStats.dr)),
        globalRateMult: Math.max(0.3, 1 + gearStats.aspd * 0.01),
        invuln: 0,
        paralyzeTimer: 0,
        stunTimer: 0,
        bleedTimer: 0,
        bleedTick: 0,
        burnTimer: 0,
        burnTick: 0,
        chillTimer: 0,
        poisonTick: 0,
        inSwamp: false,
        inPoison: false,
        inIce: false,
        level: 1,
        xp: 0,
        nextXp: 50,
      };

      // 進場時確定本局掉落機率：吸血約 1/500，其餘符文約 1/50~1/200，局外裝備約 1/200，卡牌約 1/35~1/50
      this.vampireRuneRate = 1 / 500;
      this.runNormalRuneInterval = 50 + Math.floor(Math.random() * 151);
      this.runNormalRuneRate = 1 / this.runNormalRuneInterval;
      this.gearDropRate = 1 / 200;
      this.runCardInterval = 35 + Math.floor(Math.random() * 16);
      this.cardDropRate = 1 / this.runCardInterval;

      if (!this.isWeaponUnlocked(this.selectedStarter)) {
        this.selectedStarter = this.save.unlockedWeapons[0] || 'pistol';
      }
      if (this.selectedStarterRune && !this.isRuneUnlocked(this.selectedStarterRune)) {
        this.selectedStarterRune = null;
      }

      this.weapons = [this._makeWeaponInstance(this.selectedStarter)];
      if (this.selectedStarterRune) {
        this.applyRuneToWeapon(this.weapons[0], this.selectedStarterRune);
      }
      this.enemies = [];
      this.projectiles = [];
      this.enemyProjectiles = [];
      this.telegraphs = [];
      this.pickups = [];
      this.effects = [];
      this.vortexes = [];
      this.waterPuddles = [];
      this.terrainZones = [];
      this.initTerrainZones(stage);

      this.elapsed = 0;
      this.kills = 0;
      this.runGold = 0;
      this.totalSpawned = 0;
      this.spawnTimer = 0.4;
      this.eliteTimer = 45;
      this.mathMode = 'none';
      this.mathCurrent = null;
      this.answerPads = [];
      this.nextMathPickupId = 1;
      // 第一個算式閘門提早到 18～25 秒，讓短局也一定遇得到數學題；之後依頻率設定間隔。
      this.nextQuizAt = 18 + Math.random() * 7;
      this.nextHarvestAt = 90 + Math.random() * 10;
      this.mathHarvest = { active: false, rule: null, timer: 0, collected: 0 };
      this.mathBuffTimer = 0;
      this.mathHarvestWave = { x: 0, z: 0, timer: 0, duration: 0.8, radius: 22 };
      this.mathCombo = 0;
      this.comboDamageBonus = 0;
      this.bossSpawned = false;
      this.bossDefeated = false;
      this.bossWarningActive = false;
      this.bossWarningTimer = 0;
      this.bossEncounterActive = false;
      this.boss = null;
      this.bossEnemy = null;
      this.mathRun = { questions: 0, firstTryCorrect: 0, highestCombo: 0, topics: {}, mistakes: [] };
    }

    startRun(starterId) {
      if (starterId) this.selectedStarter = starterId;
      this.audio.unlock();
      this.resetRunState();
      this.stateName = 'playing';
      this.ui.hideBossWarning?.();
      this.ui.updateBossHud?.(this);
      this.ui.syncAll(this);
    }

    buyMetaUpgrade(key) {
      const cur = this.save.upgrades[key] || 0;
      const cost = 30 + cur * 25;
      if (cur >= 5 || this.save.gold < cost) return false;
      this.save.gold -= cost;
      this.save.upgrades[key] = cur + 1;
      writeSave(this.save);
      this.audio.playLevelUp();
      return true;
    }

    equipGear(slotId, gearUid) {
      const gear = this.save.gearBag.find((g) => g.uid === gearUid);
      const slot = PGS.Gear.SLOTS.find((s) => s.id === slotId);
      if (!gear || !slot || gear.type !== slot.type) return false;
      for (const s of PGS.Gear.SLOTS) {
        if (this.save.equipped[s.id] === gearUid) {
          this.save.equipped[s.id] = null;
        }
      }
      this.save.equipped[slotId] = gearUid;
      writeSave(this.save);
      return true;
    }

    unequipSlot(slotId) {
      if (!this.save.equipped[slotId]) return false;
      this.save.equipped[slotId] = null;
      writeSave(this.save);
      return true;
    }

    isWeaponUnlocked(id) {
      return this.save.unlockedWeapons.includes(id);
    }

    persistSave() {
      writeSave(this.save);
      return true;
    }

    isRuneUnlocked(id) {
      return this.save.unlockedRunes.includes(id);
    }

    unlockWeapon(id) {
      if (!PGS.Weapons.DEFS[id] || this.isWeaponUnlocked(id)) return false;
      this.save.unlockedWeapons.push(id);
      writeSave(this.save);
      return true;
    }

    unlockRune(id) {
      if (!PGS.Runes.DEFS[id] || this.isRuneUnlocked(id)) return false;
      this.save.unlockedRunes.push(id);
      writeSave(this.save);
      return true;
    }

    unlockAllContent() {
      this.save.unlockedWeapons = PGS.Weapons.ALL_IDS.slice();
      this.save.unlockedRunes = PGS.Runes.ALL_IDS.slice();
      writeSave(this.save);
      if (this.ui && typeof this.ui.renderMenu === 'function') this.ui.renderMenu(this);
      return { weapons: this.save.unlockedWeapons.slice(), runes: this.save.unlockedRunes.slice() };
    }

    getExploreCost() {
      return 50;
    }

    canStartExploreMiniGame() {
      return (this.save.freeExplores || 0) > 0 || this.save.gold >= this.getExploreCost();
    }

    consumeExploreCost() {
      if ((this.save.freeExplores || 0) > 0) {
        this.save.freeExplores -= 1;
        writeSave(this.save);
        return 'free';
      }
      const cost = this.getExploreCost();
      if (this.save.gold >= cost) {
        this.save.gold -= cost;
        writeSave(this.save);
        return 'gold';
      }
      return null;
    }

    // 小遊戲還沒開始玩就離開：扣什麼退什麼
    refundExploreCost(paidType) {
      if (paidType === 'free') this.save.freeExplores = (this.save.freeExplores || 0) + 1;
      else if (paidType === 'gold') this.save.gold += this.getExploreCost();
      else return false;
      writeSave(this.save);
      return true;
    }

    grantExploreBonus() {
      const bonusGold = 30;
      this.save.gold += bonusGold;
      const uid = this.save.nextUid++;
      const card = Math.random() < 0.65
        ? { uid, kind: 'num', val: 1 + Math.floor(Math.random() * 6) }
        : { uid, kind: 'op', val: ['+', '-', '×'][Math.floor(Math.random() * 3)] };
      this.save.cards.push(card);
      writeSave(this.save);
      return { bonusGold, card };
    }

    grantExploreSupply(supplyType) {
      const bonusGold = 35;
      this.save.gold += bonusGold;
      if (supplyType === 'gear') {
        const types = ['weapon', 'shield', 'glove', 'boot'];
        const t = types[Math.floor(Math.random() * types.length)];
        const tiers = ['basic', 'fine', 'fine'];
        const tier = tiers[Math.floor(Math.random() * tiers.length)];
        const gear = PGS.Gear.createGearItem(t, this.save.nextUid++, tier);
        this.save.gearBag.push(gear);
        writeSave(this.save);
        return { bonusGold, gear };
      }
      const uid = this.save.nextUid++;
      const card = supplyType === 'op_card'
        ? { uid, kind: 'op', val: ['+', '-', '×'][Math.floor(Math.random() * 3)] }
        : supplyType === 'num_card'
          ? { uid, kind: 'num', val: 2 + Math.floor(Math.random() * 8) }
          : (Math.random() < 0.5
            ? { uid, kind: 'num', val: 2 + Math.floor(Math.random() * 8) }
            : { uid, kind: 'op', val: ['+', '-', '×'][Math.floor(Math.random() * 3)] });
      this.save.cards.push(card);
      writeSave(this.save);
      return { bonusGold, card };
    }

    _evalSlotStat(statDef, cards) {
      const res = PGS.Gear.evalCardFormula(cards || []);
      let val = statDef.base + (res.valid ? res.value : 0);
      if (statDef.min != null) val = Math.max(statDef.min, val);
      if (statDef.max != null) val = Math.min(statDef.max, val);
      if (statDef.round) val = Math.round(val);
      return val;
    }

    getWeaponEffectiveStats(weaponId) {
      const def = PGS.Weapons.DEFS[weaponId];
      const out = {
        damage: def.damage,
        pellets: def.pellets,
        pierce: def.pierce,
        bounces: def.bounces,
        chainCount: def.chainCount || 0,
        magSize: def.magSize || 0,
        splashRadius: def.splashRadius || 0,
        ratePct: 0,
      };
      const slotDefs = PGS.Weapons.getCardStats(def);
      const map = this.save.weaponCards[weaponId] || {};
      for (const s of slotDefs) {
        out[s.key] = this._evalSlotStat(s, map[s.key]);
      }
      return out;
    }

    getRuneEffectiveStats(runeId) {
      const def = PGS.Runes.DEFS[runeId];
      const out = {};
      if (!def || !def.cardStats) return out;
      const map = this.save.runeCards[runeId] || {};
      for (const s of def.cardStats) {
        out[s.key] = this._evalSlotStat(s, map[s.key]);
      }
      return out;
    }

    _makeWeaponInstance(id) {
      const inst = PGS.Weapons.createInstance(id);
      const eff = this.getWeaponEffectiveStats(id);
      inst.eff = eff;
      if (eff.magSize > 0) inst.ammo = eff.magSize;
      return inst;
    }

    insertCardToCollection(group, targetId, statKey, cardUid) {
      const bag = group === 'weapon' ? this.save.weaponCards : this.save.runeCards;
      const cardIdx = this.save.cards.findIndex((c) => c.uid === cardUid);
      if (cardIdx === -1) return false;
      if (!bag[targetId]) bag[targetId] = {};
      const list = bag[targetId][statKey] || [];
      if (list.length >= PGS.Gear.MAX_CARDS_PER_STAT) return false;
      const [card] = this.save.cards.splice(cardIdx, 1);
      list.push(card);
      bag[targetId][statKey] = list;
      writeSave(this.save);
      return true;
    }

    removeCardFromCollection(group, targetId, statKey, cardIdx) {
      const bag = group === 'weapon' ? this.save.weaponCards : this.save.runeCards;
      const map = bag[targetId];
      if (!map) return false;
      const list = map[statKey] || [];
      if (cardIdx < 0 || cardIdx >= list.length) return false;
      const [card] = list.splice(cardIdx, 1);
      this.save.cards.push(card);
      writeSave(this.save);
      return true;
    }

    sellCard(cardUid) {
      const idx = this.save.cards.findIndex((c) => c.uid === cardUid);
      if (idx === -1) return false;
      this.save.cards.splice(idx, 1);
      this.save.gold += 5;
      writeSave(this.save);
      this.audio.playGem();
      return true;
    }

    insertCardToStat(gearUid, statKey, cardUid) {
      const gear = this.save.gearBag.find((g) => g.uid === gearUid);
      const cardIdx = this.save.cards.findIndex((c) => c.uid === cardUid);
      if (!gear || cardIdx === -1) return false;
      const list = gear.statCards[statKey] || [];
      if (list.length >= PGS.Gear.MAX_CARDS_PER_STAT) return false;
      const [card] = this.save.cards.splice(cardIdx, 1);
      list.push(card);
      gear.statCards[statKey] = list;
      writeSave(this.save);
      return true;
    }

    removeCardFromStat(gearUid, statKey, cardIdx) {
      const gear = this.save.gearBag.find((g) => g.uid === gearUid);
      if (!gear) return false;
      const list = gear.statCards[statKey] || [];
      if (cardIdx < 0 || cardIdx >= list.length) return false;
      const [card] = list.splice(cardIdx, 1);
      this.save.cards.push(card);
      writeSave(this.save);
      return true;
    }

    // kind 只決定畫面畫成哪一類像素圖（fx-art.js）；沒給就是原本的小方塊（槍口火花、碎片、光束）
    spawnFx(x, z, color, size, life, y = 0.55, flat = false, kind = undefined) {
      if (this.effects.length > 320) return null;
      const fx = { x, z, y, color, size, maxSize: size, life, maxLife: life, flat };
      if (kind) fx.kind = kind;
      this.effects.push(fx);
      return fx;
    }

    // 帶速度與重力的像素碎片（擊倒碎片、槍口火花、金幣閃光）；總量受 effects 上限約束
    spawnShard(x, z, color, size, life, vx, vz, vy, y = 0.5) {
      if (this.effects.length > 260) return;
      this.effects.push({ x, z, y, color, size, maxSize: size, life, maxLife: life, flat: false, vx, vz, vy });
    }

    // 傷害數字：同一隻怪在 0.09 秒內的多次命中合併成一個數字（避免連發槍洗版）
    spawnDamageNumber(e, dmg, critical, killed) {
      // 稻穀豐收期間不跳傷害數字，免得和地上的數字稻穀混在一起
      if (this.mathHarvest?.active || !this.showDamageNumbers || !this.renderer.spawnDamageNumber) return;
      e.dmgAcc = (e.dmgAcc || 0) + dmg;
      e.dmgCrit = e.dmgCrit || critical;
      if (!killed && this.elapsed < (e.dmgNextAt || 0)) return;
      e.dmgNextAt = this.elapsed + 0.09;
      const kind = e.dmgCrit ? 'crit' : killed ? 'kill' : 'normal';
      this.renderer.spawnDamageNumber(e.x, e.z, e.dmgAcc, kind);
      e.dmgAcc = 0;
      e.dmgCrit = false;
    }

    spawnEnemy(type, options = {}) {
      const arch = ENEMY_ARCHETYPES[type];
      const angle = Math.random() * Math.PI * 2;
      const dist = 16 + Math.random() * 6;
      const stage = this.getStage();
      const waveScale = type.startsWith('boss_') ? 1 : (1 + Math.floor(this.elapsed / 35) * 0.22) * stage.hpMult;
      const hp = Math.max(1, Math.round(Number(options.hp) || arch.hp * waveScale));

      const enemy = {
        id: this.nextEnemyId++,
        type,
        x: Math.max(-ARENA_LIMIT, Math.min(ARENA_LIMIT, this.player.x + Math.cos(angle) * dist)),
        z: Math.max(-ARENA_LIMIT, Math.min(ARENA_LIMIT, this.player.z + Math.sin(angle) * dist)),
        vx: 0,
        vz: 0,
        kx: 0,
        kz: 0,
        hp,
        maxHp: hp,
        speed: arch.speed * stage.speedMult,
        radius: arch.radius,
        halfH: arch.halfH,
        shadowScale: arch.shadowScale,
        damage: arch.damage,
        atkCd: arch.atkCd || 0.65,
        atkTimer: 0,
        range: arch.range || 0,
        projSprite: arch.projSprite || null,
        projSpeed: arch.projSpeed || 0,
        onHitStatus: arch.onHitStatus || null,
        xp: arch.xp,
        goldChance: arch.goldChance,
        runeChance: arch.runeChance,
        gearChance: arch.gearChance,
        cardChance: arch.cardChance,
        walkPhase: Math.random() * 6,
        hitFlash: 0,
        slowTimer: 0,
        slowFactor: 1,
        freezeTimer: 0,
        chillCount: 0,
        poisonTimer: 0,
        poisonDps: 0,
        burnTimer: 0,
        burnDps: 0,
        blindTimer: 0,
        blindAngle: 0,
        isBoss: options.isBoss === true,
      };
      this.enemies.push(enemy);
      return enemy;
    }

    update(dt) {
      this.gamepad.update(dt, this.getMathInputState());

      if (this.stateName !== 'playing') {
        this.renderer.renderFrame(this.getRenderState(), dt);
        return;
      }

      const clampedDt = Math.min(dt, 0.05);
      if (this.mathMode === 'blast') {
        this.updateMathBlast(clampedDt);
        this.renderer.renderFrame(this.getRenderState(), clampedDt);
        this.ui.updateHud(this);
        return;
      }
      if (this.mathMode === 'paused-question' || this.mathMode === 'feedback') {
        this.updateMathOverlayTimer(clampedDt);
        this.renderer.renderFrame(this.getRenderState(), 0);
        this.ui.updateHud(this);
        return;
      }

      const worldDt = this.mathMode === 'reward' ? clampedDt * 0.28 : clampedDt;
      this.elapsed += worldDt;
      this.updateBossSchedule(worldDt);
      this.updateMathEvents(worldDt);
      if (this.mathMode === 'paused-question' || this.mathMode === 'feedback') {
        this.renderer.renderFrame(this.getRenderState(), 0);
        this.ui.updateHud(this);
        return;
      }

      this.updateTerrains(worldDt);
      if (this.stateName !== 'playing') return;
      this.updatePlayerStatuses(worldDt);
      if (this.stateName !== 'playing') return;
      this.updatePlayer(worldDt);
      this.updateMathWorldInteractions(worldDt);
      if (this.mathMode === 'feedback' || this.mathMode === 'paused-question' || this.mathMode === 'blast') {
        this.renderer.renderFrame(this.getRenderState(), 0);
        this.ui.updateHud(this);
        return;
      }
      this.updateSpawner(worldDt);
      const weaponRateScale = (this.player.inIce ? 0.6 : 1) * (this.player.chillTimer > 0 ? 0.55 : 1);
      this.updateWeapons(worldDt * weaponRateScale);
      this.updateProjectiles(worldDt);
      this.updateWaterPuddles(worldDt);
      this.updateEnemyProjectiles(worldDt);
      this.updateTelegraphs(worldDt);
      if (this.stateName !== 'playing') return;
      this.updateVortexes(worldDt);
      this.updateEnemies(worldDt);
      this.updatePickups(worldDt);
      this.updateEffects(worldDt);
      this.mathHarvestWave.timer = Math.max(0, this.mathHarvestWave.timer - worldDt);
      this.mathBuffTimer = Math.max(0, this.mathBuffTimer - worldDt);

      this.renderer.renderFrame(this.getRenderState(), worldDt);
      this.ui.updateHud(this);
    }

    getRenderState() {
      return {
        player: this.player,
        enemies: this.enemies,
        projectiles: this.projectiles,
        enemyProjectiles: this.enemyProjectiles,
        telegraphs: this.telegraphs,
        pickups: this.pickups,
        effects: this.effects,
        terrainZones: this.terrainZones,
        waterPuddles: this.waterPuddles,
        answerPads: this.answerPads,
        mathHarvestWave: this.mathHarvestWave,
        mathMode: this.mathMode,
        mathBlast: this.mathBlast,
        shakeEnabled: this.isScreenShakeOn(),
        reducedMotion: prefersReducedMotion(),
      };
    }

    updatePlayer(dt) {
      if (this.player.invuln > 0) this.player.invuln = Math.max(0, this.player.invuln - dt);
      if (this.player.paralyzeTimer > 0 || this.player.stunTimer > 0) {
        this.player.moving = false;
        this.resolveObstacleCollision(this.player, 0.55);
        return;
      }

      let mx = this.joyVec.x + this.gamepad.moveX;
      let mz = this.joyVec.z + this.gamepad.moveZ;
      if (this.keys['w'] || this.keys['arrowup']) mz -= 1;
      if (this.keys['s'] || this.keys['arrowdown']) mz += 1;
      if (this.keys['a'] || this.keys['arrowleft']) mx -= 1;
      if (this.keys['d'] || this.keys['arrowright']) mx += 1;

      const len = Math.hypot(mx, mz);
      if (len > 0.05) {
        const nx = mx / Math.max(1, len);
        const nz = mz / Math.max(1, len);
        const spd = this.player.speed * (this.player.inSwamp ? 0.55 : 1) * (this.mathBuffTimer > 0 ? 1.2 : 1);
        this.player.x = Math.max(-ARENA_LIMIT, Math.min(ARENA_LIMIT, this.player.x + nx * spd * dt));
        this.player.z = Math.max(-ARENA_LIMIT, Math.min(ARENA_LIMIT, this.player.z + nz * spd * dt));
        if (Math.abs(nx) > 0.1) this.player.facing = nx > 0 ? 1 : -1;
        this.player.faceX = nx; // 畫面用：角色面向移動方向，站住時保留
        this.player.faceZ = nz;
        this.player.moving = true;
        this.player.walkTimer += dt;
      } else {
        this.player.moving = false;
      }

      this.resolveObstacleCollision(this.player, 0.55);
    }

    updateSpawner(dt) {
      if (this.bossWarningActive || this.bossEncounterActive) return;
      this.spawnTimer -= dt;
      if (this.spawnTimer <= 0 && this.enemies.length < 320) {
        const mins = this.elapsed / 60;
        const batch = 1 + Math.floor(mins * 1.8);
        for (let i = 0; i < batch; i++) {
          const r = Math.random();
          if (r < 0.36) this.spawnEnemy('dagger');
          else if (r < 0.68) this.spawnEnemy('blade');
          else this.spawnEnemy('spear');

          this.totalSpawned++;
          if (this.totalSpawned % 200 === 0) {
            this.spawnEnemy(Math.random() < 0.5 ? 'archer' : 'slinger');
          }
          if (this.totalSpawned % 1000 === 0) {
            const mages = ['mage_fire', 'mage_ice', 'mage_thunder'];
            this.spawnEnemy(mages[Math.floor(Math.random() * mages.length)]);
          }
        }
        this.spawnTimer = Math.max(0.28, 1.05 - mins * 0.35);
      }

      this.eliteTimer -= dt;
      if (this.eliteTimer <= 0) {
        this.spawnEnemy('elite');
        this.eliteTimer = 40;
      }
    }

    updateWeapons(dt) {
      for (let i = 0; i < this.weapons.length; i++) {
        const w = this.weapons[i];
        const def = w.def;

        // 太陽光電雷射：靜止時逐段蓄能，移動時以目前能量射擊。
        if (def.stationaryCharge) {
          const eff = w.eff || this.getWeaponEffectiveStats(w.id);
          const maxCharge = def.maxCharge || 3;
          if (!this.player.moving) {
            w.solarCharge = Math.min(maxCharge, (w.solarCharge || 0) + dt / (def.chargeInterval || 0.72));
          }
          w.timer -= dt;
          if (w.timer <= 0 && this.enemies.length > 0) {
            const target = PGS.Weapons.findTarget(this.player, this.enemies, def.targeting, def.range);
            if (target && (this.player.moving || w.solarCharge >= maxCharge)) {
              this.fireSolarLaser(w, target, eff, w.solarCharge);
              w.solarCharge = 0;
              const effRate = Math.max(0.3, 1 + (eff.ratePct || 0) * 0.01) * (this.mathBuffTimer > 0 ? 1.2 : 1);
              w.timer = def.cooldown / (w.rateMult * effRate * this.player.globalRateMult);
            }
          }
          continue;
        }

        // 換彈機制（如標準手槍震波、散彈、左輪）
        if (w.reloading > 0) {
          w.reloading -= dt;
          if (w.reloading <= 0) {
            w.reloading = 0;
            w.ammo = (w.eff && w.eff.magSize) || def.magSize;
            this.audio.playReload();
          }
          continue;
        }

        // 過熱機制（轉輪機槍）
        if (def.heatPerShot) {
          if (w.overheated > 0) {
            w.overheated -= dt;
            w.heat = Math.max(0, (w.overheated / def.overheatLock) * 100);
            if (w.overheated <= 0) {
              w.overheated = 0;
              w.heat = 0;
            }
            continue;
          }
        }

        // 連發點射處理（如脈衝突擊步槍）
        if (w.burstLeft > 0) {
          w.burstTimer -= dt;
          if (w.burstTimer <= 0) {
            const bt =
              w.burstTarget && this.enemies.includes(w.burstTarget)
                ? w.burstTarget
                : PGS.Weapons.findTarget(this.player, this.enemies, def.targeting, def.range);
            if (bt) {
              const isFinal = w.burstLeft === 1;
              this.fireWeapon(w, bt, isFinal ? def.burstFinalMult || 1 : 1);
            }
            w.burstLeft--;
            w.burstTimer = def.burstInterval || 0.075;
          }
          continue;
        }

        w.timer -= dt;
        const target = PGS.Weapons.findTarget(this.player, this.enemies, def.targeting, def.range);

        if (!target) {
          if (def.heatPerShot && w.heat > 0) {
            w.heat = Math.max(0, w.heat - def.coolPerSec * dt);
          }
          continue;
        }

        if (w.timer > 0) continue;

        if (def.burstCount && def.burstCount > 1) {
          this.fireWeapon(w, target, 1);
          w.burstLeft = def.burstCount - 1;
          w.burstTimer = def.burstInterval || 0.075;
          w.burstTarget = target;
        } else if (def.dualTarget) {
          this.fireWeapon(w, target, 1);
          const second = PGS.Weapons.findTarget(this.player, this.enemies, 'nearest', def.range, target.id);
          if (second) this.fireWeapon(w, second, 1);
        } else {
          this.fireWeapon(w, target, 1);
        }

        // 計算下次射擊間隔
        let cd = def.cooldown;
        if (def.minCooldown && def.heatPerShot) {
          const heatRatio = Math.min(1, w.heat / 100);
          cd = def.cooldown - (def.cooldown - def.minCooldown) * heatRatio;
        }
        const effRate = Math.max(0.3, 1 + ((w.eff && w.eff.ratePct) || 0) * 0.01) * (this.mathBuffTimer > 0 ? 1.2 : 1);
        w.timer = cd / (w.rateMult * effRate * this.player.globalRateMult);
      }
    }

    fireWeapon(w, target, dmgBonus = 1) {
      const def = w.def;
      const eff = w.eff || this.getWeaponEffectiveStats(w.id);
      const baseAngle = Math.atan2(target.z - this.player.z, target.x - this.player.x);
      if (def.waterCannon) {
        this.fireWaterStream(w, target, eff, dmgBonus, baseAngle);
        this.audio.playShot(def.sound);
        return;
      }
      const count = eff.pellets + w.bonusPellets;
      const shotIndex = def.primeRifle ? (w.shotCount = (w.shotCount || 0) + 1) : 0;
      const primeCrit = def.primeRifle && PGS.Weapons.isPrime(shotIndex);
      const isCrit = primeCrit || Math.random() * 100 < this.player.critChance;
      const baseDmg = (eff.damage + this.player.flatAtk) * w.damageMult * this.player.globalDamageMult * dmgBonus;
      const dmg = Math.max(1, baseDmg * (primeCrit ? (eff.primeCritMult || def.primeCritMult || 1.75) : isCrit ? 1.75 : 1));
      // 拋物線武器：飛行時間依目標距離計算，讓彈頭落在目標上，而不是固定飛滿 speed×life 後越過近距離的怪。
      let shotLife = def.life;
      if (def.arc && def.speed > 0) {
        const targetDist = Math.hypot(target.x - this.player.x, target.z - this.player.z);
        const maxLife = Math.max(def.life, (def.range || 0) / def.speed);
        shotLife = Math.min(maxLife, Math.max(0.25, (targetDist - 0.5) / def.speed));
      }

      for (let p = 0; p < count; p++) {
        const offset =
          count > 1
            ? (p / (count - 1) - 0.5) * def.spread + (Math.random() - 0.5) * 0.06
            : (Math.random() - 0.5) * def.spread;
        const ang = baseAngle + offset;

        this.projectiles.push({
          x: this.player.x + Math.cos(ang) * 0.5,
          z: this.player.z + Math.sin(ang) * 0.5,
          vx: Math.cos(ang) * def.speed,
          vz: Math.sin(ang) * def.speed,
          angle: -ang,
          sprite: def.sprite,
          color: primeCrit ? 0x88f8ff : def.color,
          critical: isCrit,
          damage: dmg,
          knockback: def.knockback,
          life: shotLife,
          maxLife: shotLife,
          pierce: eff.pierce + w.bonusPierce,
          bounces: eff.bounces + w.bonusBounces,
          bounceRange: def.bounceRange || 7,
          arc: !!def.arc,
          splashRadius: eff.splashRadius || 0,
          slowDuration: def.slowDuration || 0,
          poisonDps: def.poisonDps || 0,
          poisonDuration: def.poisonDuration || 0,
          burnDps: def.burnDps || 0,
          burnDuration: def.burnDuration || 0,
          chillStacks: def.chillStacks || 0,
          growingWave: !!def.growingWave,
          homing: def.homing || 0,
          boomerang: !!def.boomerang,
          turnedAround: false,
          chainCount: eff.chainCount || 0,
          chainRange: def.chainRange || 5.5,
          vortexRadius: def.vortexRadius || 0,
          vortexDuration: def.vortexDuration || 0,
          clusterCount: eff.clusterCount || def.clusterCount || 0,
          firecracker: !!def.firecracker,
          fractionSplit: !!def.fractionSplit,
          splitDepth: eff.splitDepth || def.splitDepth || 0,
          splitLevel: 0,
          fractionLabel: '',
          primeShot: primeCrit,
          egretHoming: !!def.egretHoming,
          returnStrikesLeft: eff.returnStrikes ?? def.returnStrikes ?? 0,
          returnReach: def.returnReach || 1,
          returning: false,
          weaponRef: w,
          runes: w.runes.slice(),
          scale: 1,
          height: 0.65,
          hitIds: new Set(),
        });
      }

      // 槍口火光：白熱核心＋武器色外焰＋兩顆向前飛散的火花
      const muzzleX = this.player.x + Math.cos(baseAngle) * 0.85;
      const muzzleZ = this.player.z + Math.sin(baseAngle) * 0.85;
      this.spawnFx(muzzleX, muzzleZ, def.color, 0.56, 0.08, 0.72);
      this.spawnFx(muzzleX, muzzleZ, 0xfff6d8, 0.3, 0.06, 0.74);
      for (let i = 0; i < 2; i++) {
        const sa = baseAngle + (Math.random() - 0.5) * 0.9;
        const sp = 5 + Math.random() * 3;
        this.spawnShard(muzzleX, muzzleZ, def.color, 0.14, 0.18, Math.cos(sa) * sp, Math.sin(sa) * sp, 0.6, 0.72);
      }
      this.audio.playShot(def.sound);
      if (def.id === 'shotgun' || def.id === 'railgun') {
        this.renderer.addShake(0.14, 0.08);
      }

      // 彈匣消耗與換彈震波
      if (def.magSize) {
        w.ammo--;
        if (w.ammo <= 0) {
          w.reloading = def.reloadTime;
          if (def.reloadShockwave) {
            this.triggerShockwave(def.reloadShockwave);
          }
        }
      }

      // 過熱累積
      if (def.heatPerShot) {
        w.heat = Math.min(100, w.heat + def.heatPerShot);
        if (w.heat >= 100) {
          w.overheated = def.overheatLock;
        }
      }
    }

    fireWaterStream(w, target, eff, dmgBonus, angle) {
      const def = w.def;
      const length = Math.min(def.range, Math.hypot(target.x - this.player.x, target.z - this.player.z) + 0.7);
      const dirX = Math.cos(angle);
      const dirZ = Math.sin(angle);
      const endX = this.player.x + dirX * length;
      const endZ = this.player.z + dirZ * length;
      const damage = Math.max(1, (eff.damage + this.player.flatAtk) * w.damageMult * this.player.globalDamageMult * dmgBonus);
      this.projectiles.push({
        x: this.player.x + dirX * length * 0.5,
        z: this.player.z + dirZ * length * 0.5,
        vx: 0,
        vz: 0,
        angle: -angle,
        sprite: 'water',
        color: def.color,
        damage,
        knockback: def.knockback,
        life: def.life,
        maxLife: def.life,
        waterStream: true,
        originX: this.player.x,
        originZ: this.player.z,
        dirX,
        dirZ,
        range: length,
        endX,
        endZ,
        coneWidth: def.spread,
        tick: def.streamTick || 0.18,
        hitTimers: new Map(),
        puddleDuration: eff.puddleDuration || def.puddleDuration,
        puddleRadius: def.puddleRadius,
        slowPct: eff.slowPct || def.slowPct,
        runes: w.runes.slice(),
        weaponRef: w,
        scaleX: Math.max(1.2, length * 0.9),
        scaleY: 0.46,
        height: 0.58,
      });
      this.spawnFx(this.player.x + dirX * 0.7, this.player.z + dirZ * 0.7, 0x9beeff, 0.48, 0.08, 0.6);
    }

    fireSolarLaser(w, target, eff, charge) {
      const def = w.def;
      const angle = Math.atan2(target.z - this.player.z, target.x - this.player.x);
      const dirX = Math.cos(angle);
      const dirZ = Math.sin(angle);
      const fullyCharged = charge >= (def.maxCharge || 3);
      const multiplier = fullyCharged ? (eff.chargeDamageMult || def.chargeDamageMult) : (def.lowChargeMult || 0.45);
      const damage = Math.max(1, (eff.damage + this.player.flatAtk) * w.damageMult * this.player.globalDamageMult * multiplier);
      const range = fullyCharged ? def.range : Math.min(def.range, 10 + charge * 3);
      const hits = [];
      const rayLimit = fullyCharged ? (eff.pierce || def.pierce) : 1;
      for (const enemy of this.enemies.slice()) {
        const dx = enemy.x - this.player.x;
        const dz = enemy.z - this.player.z;
        const along = dx * dirX + dz * dirZ;
        const across = Math.abs(dx * dirZ - dz * dirX);
        if (along < 0 || along > range || across > enemy.radius + 0.42) continue;
        hits.push({ enemy, along });
      }
      hits.sort((a, b) => a.along - b.along);
      const source = { damage, knockback: def.knockback, runes: w.runes.slice(), weaponRef: w };
      for (const { enemy } of hits.slice(0, rayLimit)) {
        this.applyStatusOnHit(enemy, source);
        this.damageEnemy(enemy, damage, dirX * def.knockback, dirZ * def.knockback, source);
        if (fullyCharged && source.runes.includes('solar') && this.getWeaponResonances(w).some((r) => r.id === 'noon-sun')) {
          enemy.blindTimer = Math.max(enemy.blindTimer || 0, 0.6);
        }
      }
      this.spawnBeamFx(
        this.player.x + dirX * range * 0.5,
        this.player.z + dirZ * range * 0.5,
        -angle,
        range,
        fullyCharged ? 0.46 : 0.28,
        def.color,
        fullyCharged ? 0.2 : 0.12
      );
      this.spawnFx(this.player.x + dirX * 0.85, this.player.z + dirZ * 0.85, def.color, 0.75, 0.1, 0.72, false, 'spark');
      this.audio.playShot(def.sound);
      this.renderer.addShake(fullyCharged ? 0.22 : 0.1, fullyCharged ? 0.12 : 0.06);
    }

    spawnBeamFx(x, z, angle, length, width, color, life) {
      // spawnFx 在特效數量達上限時回傳 null；此時不可去改別的特效。
      const beam = this.spawnFx(x, z, color, length, life, 0.62);
      if (!beam) return;
      beam.angle = angle;
      beam.scaleX = beam.maxScaleX = length;
      beam.scaleY = beam.maxScaleY = width;
    }

    triggerShockwave(sw) {
      this.spawnFx(this.player.x, this.player.z, 0xffe86e, sw.radius * 1.4, 0.22, 0.08, true, 'ring');
      this.renderer.addShake(0.16, 0.1);
      const r2 = sw.radius * sw.radius;
      for (let i = 0; i < this.enemies.length; i++) {
        const e = this.enemies[i];
        const dx = e.x - this.player.x;
        const dz = e.z - this.player.z;
        const d2 = dx * dx + dz * dz;
        if (d2 <= r2 && d2 > 0.0001) {
          const d = Math.sqrt(d2);
          this.damageEnemy(e, sw.damage, (dx / d) * sw.knockback, (dz / d) * sw.knockback);
        }
      }
    }

    updateProjectiles(dt) {
      for (let i = this.projectiles.length - 1; i >= 0; i--) {
        const p = this.projectiles[i];
        p.life -= dt;

        if (p.waterStream) {
          this.updateWaterStream(p, dt);
          if (p.life <= 0) {
            this.createWaterPuddle(p.endX, p.endZ, {
              life: p.puddleDuration,
              radius: p.puddleRadius,
              slowPct: p.slowPct,
              conductive: p.runes.includes('thunder'),
            });
            this.projectiles.splice(i, 1);
          }
          continue;
        }

        // 白鷺箭在追敵與折返玩家間切換；一般追蹤飛彈仍沿用原邏輯。
        if (p.egretHoming && this.enemies.length > 0) {
          const tgt = p.returning ? null : this.findNearestFromPoint(p.x, p.z, p.hitIds);
          const desired = p.returning
            ? Math.atan2(this.player.z - p.z, this.player.x - p.x)
            : tgt ? Math.atan2(tgt.z - p.z, tgt.x - p.x) : Math.atan2(p.vz, p.vx);
          const cur = Math.atan2(p.vz, p.vx);
          let diff = desired - cur;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          const turn = Math.max(-p.homing * dt, Math.min(p.homing * dt, diff));
          const nextAng = cur + turn;
          const spd = Math.hypot(p.vx, p.vz);
          p.vx = Math.cos(nextAng) * spd;
          p.vz = Math.sin(nextAng) * spd;
          p.angle = -nextAng;
        } else if (p.homing > 0 && this.enemies.length > 0) {
          const tgt = this.findNearestFromPoint(p.x, p.z);
          if (tgt) {
            const desired = Math.atan2(tgt.z - p.z, tgt.x - p.x);
            const cur = Math.atan2(p.vz, p.vx);
            let diff = desired - cur;
            while (diff > Math.PI) diff -= Math.PI * 2;
            while (diff < -Math.PI) diff += Math.PI * 2;
            const turn = Math.max(-p.homing * dt, Math.min(p.homing * dt, diff));
            const nextAng = cur + turn;
            const spd = Math.hypot(p.vx, p.vz);
            p.vx = Math.cos(nextAng) * spd;
            p.vz = Math.sin(nextAng) * spd;
            p.angle = -nextAng;
          }
        }

        // 迴旋圓鋸（飛到一半折返回玩家）
        if (p.boomerang) {
          p.angle += 14 * dt;
          if (!p.turnedAround && p.life <= p.maxLife * 0.5) {
            p.turnedAround = true;
            p.hitIds.clear();
          }
          if (p.turnedAround) {
            const ang = Math.atan2(this.player.z - p.z, this.player.x - p.x);
            const spd = Math.hypot(p.vx, p.vz);
            p.vx = Math.cos(ang) * spd;
            p.vz = Math.sin(ang) * spd;
            if (Math.hypot(this.player.x - p.x, this.player.z - p.z) < 0.9) {
              this.projectiles.splice(i, 1);
              continue;
            }
          }
        }

        // 擴張音波
        if (p.growingWave) {
          const progress = 1 - Math.max(0, p.life / p.maxLife);
          p.scale = 1 + progress * 2.1;
        }

        p.x += p.vx * dt;
        p.z += p.vz * dt;

        if (p.egretHoming && p.returning && Math.hypot(this.player.x - p.x, this.player.z - p.z) <= p.returnReach) {
          p.returning = false;
          const nextTarget = this.findNearestFromPoint(p.x, p.z, p.hitIds);
          if (nextTarget) {
            const nextAngle = Math.atan2(nextTarget.z - p.z, nextTarget.x - p.x);
            const speed = Math.hypot(p.vx, p.vz);
            p.vx = Math.cos(nextAngle) * speed;
            p.vz = Math.sin(nextAngle) * speed;
            p.angle = -nextAngle;
          } else {
            p.life = 0;
          }
        }

        if (p.arc) {
          const t = 1 - Math.max(0, p.life / p.maxLife);
          p.height = 0.65 + Math.sin(t * Math.PI) * 2.4;
          if (p.life <= 0) {
            this.explodeGrenade(p);
            this.projectiles.splice(i, 1);
            continue;
          }
          if (t < 0.72) continue;
        }

        if (p.life <= 0) {
          if (p.vortexRadius > 0) {
            this.spawnVortex(p.x, p.z, p.vortexRadius, p.vortexDuration, p.damage);
          }
          this.projectiles.splice(i, 1);
          continue;
        }

        let removed = false;
        const extraHit = p.growingWave ? (p.scale - 1) * 0.65 : 0;
        for (let j = this.enemies.length - 1; j >= 0; j--) {
          const e = this.enemies[j];
          if (!e) continue; // 共鳴爆炸可能在同一瞬間打倒好幾隻，這一格已經空了
          if (p.hitIds.has(e.id)) continue;
          const dx = e.x - p.x;
          const dz = e.z - p.z;
          const hitR = e.radius + 0.35 + extraHit;
          if (dx * dx + dz * dz > hitR * hitR) continue;

          if (p.arc) {
            this.explodeGrenade(p);
            removed = true;
            break;
          }

          if (p.vortexRadius > 0) {
            this.spawnVortex(p.x, p.z, p.vortexRadius, p.vortexDuration, p.damage);
            removed = true;
            break;
          }

          p.hitIds.add(e.id);
          const vLen = Math.hypot(p.vx, p.vz) || 1;
          this.applyStatusOnHit(e, p);
          this.damageEnemy(e, p.damage, (p.vx / vLen) * p.knockback, (p.vz / vLen) * p.knockback, p);
          this.spawnFx(p.x, p.z, p.color, 0.42, 0.09);

          if (p.runes && p.runes.includes('thunder') && this.isEnemyInWater(e)) {
            this.damageEnemy(e, p.damage * 0.35, 0, 0, p);
            this.spawnFx(e.x, e.z, 0xffe45e, 0.58, 0.12);
          }

          if (p.splashRadius > 0) {
            this.explodeGrenade(p);
            removed = true;
            break;
          }

          if (p.chainCount > 0) {
            this.triggerChainLightning(e, p);
          } else if (p.runes && p.runes.includes('thunder')) {
            const rs = this.getRuneEffectiveStats('thunder');
            this.triggerChainLightning(e, {
              chainCount: rs.chains || 3,
              chainRange: 5.5,
              damage: p.damage * ((rs.dmgPct || 65) * 0.01),
              sourceProjectile: p,
            });
          }

          if (p.runes && p.runes.includes('quake')) {
            const rs = this.getRuneEffectiveStats('quake');
            this.triggerImpactShockwave(e.x, e.z, rs.radius || 2.6, p.damage * ((rs.dmgPct || 45) * 0.01), 6.2);
          }

          if (p.fractionSplit && p.splitLevel < p.splitDepth) {
            this.spawnFractionChildren(p);
            removed = true;
            break;
          }

          if (p.egretHoming) {
            if (p.returning) {
              // 折返途中順手撞到別的怪：只算普通命中，不消耗「回身再擊」次數，也不改變折返方向。
              continue;
            }
            if (p.returnStrikesLeft > 0) {
              p.returnStrikesLeft--;
              p.returning = true;
              p.life = Math.max(p.life, 1.6);
              p.pierce = 1;
              const returnAngle = Math.atan2(this.player.z - p.z, this.player.x - p.x);
              const speed = Math.hypot(p.vx, p.vz);
              p.vx = Math.cos(returnAngle) * speed;
              p.vz = Math.sin(returnAngle) * speed;
              p.angle = -returnAngle;
            } else {
              removed = true;
            }
            break;
          }

          if (p.bounces > 0) {
            const nextTarget = this.findBounceTarget(p, e.id);
            if (nextTarget) {
              p.bounces--;
              const ang = Math.atan2(nextTarget.z - p.z, nextTarget.x - p.x);
              const spd = Math.hypot(p.vx, p.vz);
              p.vx = Math.cos(ang) * spd;
              p.vz = Math.sin(ang) * spd;
              p.angle = -ang;
              p.life = Math.max(p.life, 0.35);
              break;
            }
          }

          p.pierce--;
          if (p.pierce <= 0) {
            removed = true;
            break;
          }
        }

        if (removed) {
          this.projectiles.splice(i, 1);
        }
      }
    }

    findNearestFromPoint(x, z, excludeIds = null) {
      let best = null;
      let bestD2 = 144;
      for (let i = 0; i < this.enemies.length; i++) {
        const e = this.enemies[i];
        if (excludeIds && excludeIds.has(e.id)) continue;
        const dx = e.x - x;
        const dz = e.z - z;
        const d2 = dx * dx + dz * dz;
        if (d2 < bestD2) {
          bestD2 = d2;
          best = e;
        }
      }
      return best;
    }

    updateWaterStream(p, dt) {
      for (const enemy of this.enemies) {
        const dx = enemy.x - p.originX;
        const dz = enemy.z - p.originZ;
        const along = dx * p.dirX + dz * p.dirZ;
        if (along < 0.45 || along > p.range) continue;
        const across = Math.abs(dx * p.dirZ - dz * p.dirX);
        const halfWidth = 0.32 + along * p.coneWidth * 0.2 + enemy.radius * 0.35;
        if (across > halfWidth) continue;

        const timeLeft = (p.hitTimers.get(enemy.id) || 0) - dt;
        if (timeLeft > 0) {
          p.hitTimers.set(enemy.id, timeLeft);
          continue;
        }
        p.hitTimers.set(enemy.id, p.tick);
        this.applyStatusOnHit(enemy, p);
        this.damageEnemy(
          enemy,
          p.damage,
          p.dirX * p.knockback,
          p.dirZ * p.knockback,
          p
        );
        enemy.slowTimer = Math.max(enemy.slowTimer || 0, 0.2);
        enemy.slowFactor = Math.min(enemy.slowFactor || 1, 0.5);
      }
    }

    spawnFractionChildren(parent) {
      const nextLevel = parent.splitLevel + 1;
      const angle = -parent.angle;
      const childSprite = nextLevel === 1 ? 'fraction_half' : 'fraction_quarter';
      const childLabel = nextLevel === 1 ? '1/2' : '1/4';
      for (const direction of [-1, 1]) {
        const childAngle = angle + direction * 0.16;
        const speed = Math.hypot(parent.vx, parent.vz);
        this.projectiles.push({
          x: parent.x,
          z: parent.z,
          vx: Math.cos(childAngle) * speed,
          vz: Math.sin(childAngle) * speed,
          angle: -childAngle,
          sprite: childSprite,
          color: parent.color,
          damage: parent.damage * 0.5,
          knockback: parent.knockback,
          life: Math.min(parent.maxLife, Math.max(0.34, parent.life)),
          maxLife: parent.maxLife,
          pierce: 1,
          bounces: 0,
          bounceRange: 0,
          arc: false,
          splashRadius: 0,
          slowDuration: 0,
          chainCount: 0,
          chainRange: 0,
          clusterCount: 0,
          fractionSplit: true,
          splitDepth: parent.splitDepth,
          splitLevel: nextLevel,
          fractionLabel: childLabel,
          runes: parent.runes.slice(),
          weaponRef: parent.weaponRef,
          scale: 0.9,
          height: 0.62,
          // 繼承父彈已命中的目標：分裂是「平分」傷害，不能回頭再打同一隻怪。
          hitIds: new Set(parent.hitIds),
        });
      }
    }

    applyStatusOnHit(e, p) {
      if (p.slowDuration > 0) {
        e.slowTimer = Math.max(e.slowTimer, p.slowDuration);
        e.slowFactor = Math.min(e.slowFactor || 1, 0.45);
      }
      if (p.poisonDps > 0) {
        e.poisonDps = Math.max(e.poisonDps, p.poisonDps);
        e.poisonTimer = Math.max(e.poisonTimer, p.poisonDuration);
      }
      if (p.burnDps > 0) {
        e.burnDps = Math.max(e.burnDps, p.burnDps);
        e.burnTimer = Math.max(e.burnTimer, p.burnDuration);
      }
      if (p.chillStacks > 0) {
        e.chillCount += p.chillStacks;
        if (e.chillCount >= 3) {
          e.chillCount = 0;
          e.freezeTimer = Math.max(e.freezeTimer, 1.35);
          this.spawnFx(e.x, e.z, 0xb8f8ff, 1.05, 0.25, undefined, false, 'frost');
        }
      }

      // 符文效果（火 / 冰 / 光 / 吸血）
      if (p.runes && p.runes.length > 0) {
        if (p.runes.includes('fire')) {
          const rs = this.getRuneEffectiveStats('fire');
          e.burnDps = Math.max(e.burnDps, rs.burnDps || 14);
          e.burnTimer = Math.max(e.burnTimer, rs.burnSec || 2.8);
        }
        if (p.runes.includes('ice')) {
          const rs = this.getRuneEffectiveStats('ice');
          e.slowTimer = Math.max(e.slowTimer, rs.slowSec || 2.0);
          e.slowFactor = Math.min(e.slowFactor || 1, 0.45);
          if ((rs.freezeChance || 0) > 0 && Math.random() * 100 < rs.freezeChance) {
            e.freezeTimer = Math.max(e.freezeTimer, 1.0);
          }
        }
        if (p.runes.includes('light')) {
          const rs = this.getRuneEffectiveStats('light');
          e.blindTimer = Math.max(e.blindTimer, rs.blindSec || 2.2);
          e.blindAngle = Math.random() * Math.PI * 2;
          if ((rs.dmgBonus || 0) > 0) e.hp -= rs.dmgBonus;
          this.spawnFx(e.x, e.z, 0xfff6b8, 0.72, 0.16, undefined, false, 'spark');
        }
        if (p.runes.includes('vampire') && this.player.hp < this.player.maxHp) {
          const rs = this.getRuneEffectiveStats('vampire');
          if (Math.random() * 100 < (rs.chance ?? 100)) {
            this.player.hp = Math.min(this.player.maxHp, this.player.hp + (rs.heal || 1.5));
            this.spawnFx(this.player.x, this.player.z, 0xff5478, 0.45, 0.12, 1.1);
          }
        }
        if (p.runes.includes('water')) {
          const rs = this.getRuneEffectiveStats('water');
          this.createWaterPuddle(e.x, e.z, {
            life: rs.puddleSec || 3,
            radius: 1.9,
            slowPct: rs.slowPct || 35,
          });
        }
        if (p.runes.includes('rice')) {
          const rs = this.getRuneEffectiveStats('rice');
          e.riceHarvest = {
            chance: (rs.dropChance || 22) * 0.01,
            heal: rs.heal || 12,
            xp: 5,
            bonus: false,
          };
        }
        if (p.runes.includes('solar') && p.weaponRef) {
          this.chargeSolarRune(p.weaponRef);
        }
        this.applyRuneResonances(e, p);
      }
    }

    triggerImpactShockwave(x, z, radius, damage, knockback) {
      this.spawnFx(x, z, 0xd29bff, radius * 1.2, 0.18, 0.1, true, 'ring');
      const r2 = radius * radius;
      for (let i = this.enemies.length - 1; i >= 0; i--) {
        const e = this.enemies[i];
        const dx = e.x - x;
        const dz = e.z - z;
        const d2 = dx * dx + dz * dz;
        if (d2 <= r2 && d2 > 0.0001) {
          const d = Math.sqrt(d2);
          this.damageEnemy(e, damage, (dx / d) * knockback, (dz / d) * knockback);
        }
      }
    }

    applyRuneToWeapon(weapon, runeId) {
      if (!weapon || !runeId) return false;
      if (weapon.runes.length >= PGS.Runes.MAX_PER_WEAPON) return false;
      if (weapon.runes.includes(runeId)) return false;
      weapon.runes.push(runeId);
      return true;
    }

    // 共鳴只由符文組合決定：依組合快取結果，避免戰鬥中每幀為每把武器重新建立 Set 與陣列。
    getWeaponResonances(weapon) {
      const runes = weapon && weapon.runes ? weapon.runes : [];
      const key = runes.join('|');
      if (!this._resonanceCache) this._resonanceCache = new Map();
      let list = this._resonanceCache.get(key);
      if (!list) {
        list = PGS.Runes.getResonances(runes);
        this._resonanceCache.set(key, list);
      }
      return list;
    }

    getActiveResonances() {
      const active = new Map();
      for (const weapon of this.weapons || []) {
        for (const resonance of this.getWeaponResonances(weapon)) active.set(resonance.id, resonance);
      }
      return Array.from(active.values());
    }

    createWaterPuddle(x, z, options = {}) {
      if (!Array.isArray(this.waterPuddles)) this.waterPuddles = [];
      const zone = {
        x,
        z,
        life: options.life || 3,
        maxLife: options.life || 3,
        radius: options.radius || 1.9,
        slowPct: options.slowPct || 35,
        conductive: !!options.conductive,
        frozen: !!options.frozen,
        enteredEnemies: new Set(),
      };
      const nearby = this.waterPuddles.find((old) => Math.hypot(old.x - x, old.z - z) < Math.min(old.radius, zone.radius) * 0.75);
      if (nearby) {
        nearby.life = Math.max(nearby.life, zone.life);
        nearby.maxLife = Math.max(nearby.maxLife || 0, zone.maxLife);
        nearby.radius = Math.max(nearby.radius, zone.radius);
        nearby.slowPct = Math.max(nearby.slowPct, zone.slowPct);
        nearby.conductive = nearby.conductive || zone.conductive;
        nearby.frozen = nearby.frozen || zone.frozen;
        // 水槍每個 tick 都會打到同一片水窪：只延長時間，水波特效最多每 0.25 秒補一次，避免洗版。
        const now = this.elapsed || 0;
        if (!(nearby.fxAt > now - 0.25)) {
          nearby.fxAt = now;
          this.spawnFx(x, z, zone.frozen ? 0x9beeff : 0x55d9ff, zone.radius * 1.1, 0.16, 0.04, true, 'ring');
        }
        return nearby;
      }
      zone.fxAt = this.elapsed || 0;
      this.waterPuddles.push(zone);
      if (this.waterPuddles.length > 16) this.waterPuddles.shift();
      this.spawnFx(x, z, zone.frozen ? 0x9beeff : 0x55d9ff, zone.radius * 1.1, 0.16, 0.04, true, 'ring');
      return zone;
    }

    isEnemyInWater(enemy) {
      return (this.waterPuddles || []).some((zone) => {
        const dx = enemy.x - zone.x;
        const dz = enemy.z - zone.z;
        return dx * dx + dz * dz <= zone.radius * zone.radius;
      });
    }

    updateWaterPuddles(dt) {
      if (!Array.isArray(this.waterPuddles)) return;
      for (let i = this.waterPuddles.length - 1; i >= 0; i--) {
        const zone = this.waterPuddles[i];
        zone.life -= dt;
        if (zone.life <= 0) {
          this.waterPuddles.splice(i, 1);
          continue;
        }
        const r2 = zone.radius * zone.radius;
        for (const enemy of this.enemies) {
          const dx = enemy.x - zone.x;
          const dz = enemy.z - zone.z;
          if (dx * dx + dz * dz > r2) continue;
          enemy.slowTimer = Math.max(enemy.slowTimer || 0, dt + 0.12);
          enemy.slowFactor = Math.min(enemy.slowFactor || 1, 1 - zone.slowPct * 0.01);
          if (zone.frozen && !zone.enteredEnemies.has(enemy.id)) {
            zone.enteredEnemies.add(enemy.id);
            enemy.freezeTimer = Math.max(enemy.freezeTimer || 0, 0.75);
            const dist = Math.hypot(dx, dz) || 1;
            enemy.kx += (dx / dist) * 3.4;
            enemy.kz += (dz / dist) * 3.4;
            this.spawnFx(enemy.x, enemy.z, 0xb8f8ff, 0.82, 0.18, undefined, false, 'spark');
          }
        }
      }
    }

    chargeSolarRune(weapon) {
      if (!weapon) return;
      const stats = this.getRuneEffectiveStats('solar');
      weapon.solarRuneEnergy = (weapon.solarRuneEnergy || 0) + (stats.energyPerHit || 20);
      while (weapon.solarRuneEnergy >= 100) {
        weapon.solarRuneEnergy -= 100;
        this.triggerSolarRunePulse(weapon, stats);
      }
    }

    triggerSolarRunePulse(weapon, stats) {
      const resonance = this.getWeaponResonances(weapon).some((item) => item.id === 'noon-sun');
      const radius = resonance ? 6.2 : 4.2;
      const damage = (stats.pulseDamage || 42) * this.player.globalDamageMult;
      this.spawnFx(this.player.x, this.player.z, 0xfff0a0, radius * 2, 0.24, 0.08, true, 'ring');
      for (const enemy of this.enemies.slice()) {
        const dx = enemy.x - this.player.x;
        const dz = enemy.z - this.player.z;
        if (dx * dx + dz * dz > radius * radius) continue;
        const dist = Math.hypot(dx, dz) || 1;
        const source = { runes: weapon.runes.slice(), weaponRef: weapon, damage };
        this.damageEnemy(enemy, damage, (dx / dist) * 3.8, (dz / dist) * 3.8, source);
        if (resonance) enemy.blindTimer = Math.max(enemy.blindTimer || 0, 1.2);
      }
    }

    applyRuneResonances(e, p) {
      if (!p.weaponRef) return;
      const ids = new Set(this.getWeaponResonances(p.weaponRef).map((item) => item.id));
      if (ids.has('overload')) {
        this.triggerImpactShockwave(e.x, e.z, 1.9, p.damage * 0.22, 2.8);
        this.spawnFx(e.x, e.z, 0xffa45c, 0.78, 0.14, undefined, false, 'boom');
      }
      if (ids.has('frozen-water')) {
        this.createWaterPuddle(e.x, e.z, { life: 3, radius: 2.2, slowPct: 45, frozen: true });
      }
      if (ids.has('conductive-net')) {
        this.createWaterPuddle(e.x, e.z, { life: 3.2, radius: 2.5, slowPct: 40, conductive: true });
      }
      if (ids.has('harvest-return') && e.riceHarvest) {
        e.riceHarvest.bonus = true;
      }
    }

    triggerChainLightning(originEnemy, p) {
      let curX = originEnemy.x;
      let curZ = originEnemy.z;
      const visited = new Set([originEnemy.id]);
      const source = p.sourceProjectile || p;
      const hasConductiveNet = source.weaponRef && this.getWeaponResonances(source.weaponRef).some((item) => item.id === 'conductive-net');
      const chainRange = (p.chainRange || 5.5) + (hasConductiveNet ? 1.5 : 0);
      const r2 = chainRange * chainRange;
      const chainCount = (p.chainCount || 0) + (hasConductiveNet ? 1 : 0);

      for (let step = 0; step < chainCount; step++) {
        let next = null;
        let bestD2 = r2;
        for (let i = 0; i < this.enemies.length; i++) {
          const cand = this.enemies[i];
          if (visited.has(cand.id)) continue;
          const dx = cand.x - curX;
          const dz = cand.z - curZ;
          const d2 = dx * dx + dz * dz;
          if (d2 < bestD2) {
            bestD2 = d2;
            next = cand;
          }
        }
        if (!next) break;
        visited.add(next.id);
        this.spawnFx((curX + next.x) * 0.5, (curZ + next.z) * 0.5, 0xfff49c, 0.55, 0.14);
        this.spawnFx(next.x, next.z, 0xdca0ff, 0.65, 0.16, undefined, false, 'zap');
        curX = next.x;
        curZ = next.z;
        const conductiveBonus = this.isEnemyInWater(next) ? 1.35 : 1;
        this.damageEnemy(next, p.damage * 0.78 * conductiveBonus, 0, 0, source);
      }
    }

    spawnVortex(x, z, radius, duration, damage) {
      this.vortexes.push({ x, z, radius, life: duration, damage, fxTimer: 0 });
    }

    updateVortexes(dt) {
      for (let i = this.vortexes.length - 1; i >= 0; i--) {
        const v = this.vortexes[i];
        v.life -= dt;
        v.fxTimer -= dt;
        if (v.fxTimer <= 0) {
          v.fxTimer = 0.12;
          this.spawnFx(v.x, v.z, 0xd28cff, v.radius * 0.75, 0.16, 0.15, true, 'swirl');
        }

        const r2 = v.radius * v.radius;
        for (let j = 0; j < this.enemies.length; j++) {
          const e = this.enemies[j];
          if (e.isBoss && this.isBossHeld()) continue;
          const dx = v.x - e.x;
          const dz = v.z - e.z;
          const d2 = dx * dx + dz * dz;
          if (d2 <= r2 && d2 > 0.05) {
            const d = Math.sqrt(d2);
            e.x += (dx / d) * 6.5 * dt;
            e.z += (dz / d) * 6.5 * dt;
          }
        }

        if (v.life <= 0) {
          this.spawnFx(v.x, v.z, 0xd28cff, v.radius * 1.2, 0.25, 0.3, true, 'swirl');
          this.audio.playExplosion();
          for (let j = this.enemies.length - 1; j >= 0; j--) {
            const e = this.enemies[j];
            const dx = e.x - v.x;
            const dz = e.z - v.z;
            if (dx * dx + dz * dz <= r2) {
              this.damageEnemy(e, v.damage, 0, 0);
            }
          }
          this.vortexes.splice(i, 1);
        }
      }
    }

    findBounceTarget(proj, excludeId) {
      let best = null;
      let bestD2 = proj.bounceRange * proj.bounceRange;
      for (let i = 0; i < this.enemies.length; i++) {
        const e = this.enemies[i];
        if (e.id === excludeId || proj.hitIds.has(e.id)) continue;
        const dx = e.x - proj.x;
        const dz = e.z - proj.z;
        const d2 = dx * dx + dz * dz;
        if (d2 < bestD2) {
          bestD2 = d2;
          best = e;
        }
      }
      return best;
    }

    explodeGrenade(p) {
      this.spawnFx(p.x, p.z, 0xff9848, p.splashRadius * 1.15, 0.22, 0.2, true, 'boom');
      this.spawnFx(p.x, p.z, 0xffe86e, 1.3, 0.16, 0.6, false, 'boom');
      this.renderer.addShake(0.22, 0.12);
      this.audio.playExplosion();

      const r2 = p.splashRadius * p.splashRadius;
      // 共鳴爆炸會在途中打倒別的怪、讓陣列往前補位：先抄一份名單，每隻最多被這顆榴彈打一次，已倒下的跳過
      for (const e of this.enemies.slice().reverse()) {
        if (!this.enemies.includes(e)) continue;
        const dx = e.x - p.x;
        const dz = e.z - p.z;
        const d2 = dx * dx + dz * dz;
        if (d2 <= r2) {
          const d = Math.max(0.1, Math.sqrt(d2));
          if (p.slowDuration > 0) {
            // 敵人移動用 slowFactor 決定減速幅度；只設 slowTimer 不會真的變慢。
            e.slowTimer = Math.max(e.slowTimer || 0, p.slowDuration);
            e.slowFactor = Math.min(e.slowFactor || 1, 0.45);
          }
          if (p.runes && p.runes.length > 0) this.applyStatusOnHit(e, p);
          this.damageEnemy(e, p.damage, (dx / d) * p.knockback, (dz / d) * p.knockback, p);
        }
      }

      // 集束迫擊砲：分裂出子炸彈
      if (p.clusterCount > 0) {
        for (let c = 0; c < p.clusterCount; c++) {
          const ang = (c / p.clusterCount) * Math.PI * 2 + Math.random() * 0.4;
          this.projectiles.push({
            x: p.x,
            z: p.z,
            // 鞭炮的後續小炮落在主爆點周圍約 2 格，跟主爆範圍重疊形成連環爆；集束迫擊砲維持較遠的散布。
            vx: Math.cos(ang) * (p.firecracker ? 5.5 : 7.5),
            vz: Math.sin(ang) * (p.firecracker ? 5.5 : 7.5),
            angle: -ang,
            sprite: p.firecracker ? 'firecracker' : 'pellet',
            color: 0xffd65c,
            damage: p.damage * (p.firecracker ? 0.6 : 0.55),
            knockback: 2.5,
            life: 0.38,
            maxLife: 0.38,
            pierce: 1,
            bounces: 0,
            bounceRange: 0,
            arc: true,
            splashRadius: p.firecracker ? 1.6 : 2.0,
            slowDuration: 0.4,
            clusterCount: 0,
            firecracker: !!p.firecracker,
            runes: p.runes ? p.runes.slice() : [],
            weaponRef: p.weaponRef || null,
            scale: 1.1,
            height: 0.65,
            hitIds: new Set(),
          });
        }
      }
    }

    damageEnemy(e, dmg, kx, kz, source = null) {
      if (e.isBoss && e.shielded) {
        if (!this.mathHarvest?.active && this.elapsed >= (e.shieldTextAt || 0)) {
          this.renderer?.spawnDamageNumber?.(e.x, e.z, '護盾', 'shield');
          e.shieldTextAt = this.elapsed + 0.65;
        }
        e.hitFlash = prefersReducedMotion() ? SOFT_HIT_SECONDS : 0.04;
        return;
      }
      e.hp -= dmg;
      e.hitFlash = prefersReducedMotion() ? SOFT_HIT_SECONDS : 0.06;
      e.kx += kx;
      e.kz += kz;
      if (source || dmg > 1) this.spawnDamageNumber(e, dmg, !!(source && source.critical), e.hp <= 0);
      if (e.hp <= 0) {
        const idx = this.enemies.indexOf(e);
        if (idx !== -1) {
          this.enemies.splice(idx, 1);
          this.kills++;
          if (e.isBoss) {
            this.spawnFx(e.x, e.z, 0xffd058, 4.2, 0.34, 0.18, true, 'boom');
            const shardColor = ENEMY_SHARD_COLORS[e.type] || 0xffd058;
            for (let i = 0; i < 16; i++) {
              const angle = (i / 16) * Math.PI * 2 + Math.random() * 0.3;
              const speed = 3 + Math.random() * 2.5;
              this.spawnShard(e.x, e.z, i % 3 === 0 ? 0xfff0c8 : shardColor, 0.24, 0.8, Math.cos(angle) * speed, Math.sin(angle) * speed, 5, 0.6);
            }
            this.finishStageClear();
            return;
          }
          this.spawnFx(e.x, e.z, 0xff6e6e, 0.85, 0.16, undefined, false, 'spark');
          // 擊倒像素碎片：沿各方向彈出、受重力落下
          const shardColor = ENEMY_SHARD_COLORS[e.type] || 0xff6e6e;
          const shardCount = e.type === 'elite' ? 10 : 5;
          for (let i = 0; i < shardCount; i++) {
            const a = (i / shardCount) * Math.PI * 2 + Math.random() * 0.6;
            const sp = 2.2 + Math.random() * 2.4;
            this.spawnShard(e.x, e.z, i % 3 === 0 ? 0xfff0c8 : shardColor, 0.2 + Math.random() * 0.12, 0.45 + Math.random() * 0.25, Math.cos(a) * sp, Math.sin(a) * sp, 3 + Math.random() * 2.5, 0.5);
          }
          // 毒液死亡擴散
          if (e.poisonTimer > 0) {
            const mist = this.spawnFx(e.x, e.z, 0x82eb58, 2.8, 0.25, 0.15, true);
            // 畫成毒霧爆開的像素圖（大小、時間不變）；減少動態時只顯示一張、不擴散
            if (mist) Object.assign(mist, { kind: 'venom', still: prefersReducedMotion() });
            for (let j = this.enemies.length - 1; j >= 0; j--) {
              const other = this.enemies[j];
              const dx = other.x - e.x;
              const dz = other.z - e.z;
              if (dx * dx + dz * dz <= 7.8) {
                other.poisonDps = Math.max(other.poisonDps, e.poisonDps);
                other.poisonTimer = Math.max(other.poisonTimer, 2.2);
              }
            }
          }
          this.pickups.push({ kind: 'gem', x: e.x, z: e.z, value: e.xp, bobPhase: Math.random() * 6 });
          if (e.riceHarvest) {
            const chance = Math.min(0.85, e.riceHarvest.chance * (e.riceHarvest.bonus ? 1.35 : 1));
            if (Math.random() < chance) {
              this.pickups.push({
                kind: 'rice',
                x: e.x + 0.25,
                z: e.z + 0.2,
                heal: e.riceHarvest.heal * (e.riceHarvest.bonus ? 1.5 : 1),
                xp: e.riceHarvest.xp + (e.riceHarvest.bonus ? 2 : 0),
                bobPhase: Math.random() * 6,
              });
            }
          }
          if (Math.random() < e.goldChance) {
            this.pickups.push({ kind: 'coin', x: e.x + 0.3, z: e.z, value: e.type === 'elite' ? 12 : 2, bobPhase: 0 });
            this.spawnFx(e.x + 0.3, e.z, 0xffed83, 0.62, 0.2, 0.7, false, 'spark');
            this.spawnShard(e.x + 0.3, e.z, 0xfff6b0, 0.14, 0.4, 0.6, -0.4, 4.6, 0.4);
          }
          if (Math.random() < this.vampireRuneRate && this.isRuneUnlocked('vampire')) {
            this.pickups.push({ kind: 'rune', runeId: 'vampire', x: e.x - 0.3, z: e.z, bobPhase: Math.random() * 6 });
          } else if (Math.random() < this.runNormalRuneRate) {
            const normalRunes = this.save.unlockedRunes.filter((r) => r !== 'vampire');
            if (normalRunes.length > 0) {
              const rId = normalRunes[Math.floor(Math.random() * normalRunes.length)];
              this.pickups.push({ kind: 'rune', runeId: rId, x: e.x - 0.3, z: e.z, bobPhase: Math.random() * 6 });
            }
          }
          if (Math.random() < this.gearDropRate) {
            const types = ['weapon', 'shield', 'glove', 'boot'];
            const gearType = types[Math.floor(Math.random() * types.length)];
            this.pickups.push({ kind: 'gear', gearType, x: e.x, z: e.z + 0.3, bobPhase: Math.random() * 6 });
          }
          if (Math.random() < this.cardDropRate) {
            const stage = this.getStage();
            const isNum = Math.random() < 0.65;
            const card = isNum
              ? { kind: 'num', val: stage.numbers[Math.floor(Math.random() * stage.numbers.length)] }
              : { kind: 'op', val: stage.ops[Math.floor(Math.random() * stage.ops.length)] };
            this.pickups.push({ kind: 'card', card, x: e.x, z: e.z - 0.3, bobPhase: Math.random() * 6 });
          }
          if (this.mathHarvest.active && Math.random() < 0.55 && !this.hasGrainNear(e.x + 0.2, e.z - 0.2)) {
            const band = this.save.mathSettings?.band || 'middle';
            const max = band === 'low' ? 20 : band === 'middle' ? 60 : 99;
            this.pickups.push({
              kind: 'math-grain', id: this.nextMathPickupId++, value: this.mathHarvest.rule.pickValue(max, Math.random),
              x: e.x + 0.2, z: e.z - 0.2, bobPhase: Math.random() * 6,
            });
          }
        }
      }
    }

    updateEnemies(dt) {
      const waiting = this.isBossHeld() ? this.enemies.find((e) => e.isBoss) : null;
      const waitingX = waiting?.x, waitingZ = waiting?.z;
      for (let i = this.enemies.length - 1; i >= 0; i--) {
        const e = this.enemies[i];
        if (e.hitFlash > 0) e.hitFlash = Math.max(0, e.hitFlash - dt);
        if (e.slowTimer > 0) e.slowTimer = Math.max(0, e.slowTimer - dt);
        if (e.slowTimer <= 0) e.slowFactor = 1;
        if (e.freezeTimer > 0) e.freezeTimer = Math.max(0, e.freezeTimer - dt);
        if (e.atkTimer > 0 && e !== waiting) e.atkTimer = Math.max(0, e.atkTimer - dt);

        // 中毒與燃燒持續傷害
        let dotDmg = 0;
        if (e.poisonTimer > 0) {
          e.poisonTimer = Math.max(0, e.poisonTimer - dt);
          dotDmg += e.poisonDps * dt;
        }
        if (e.burnTimer > 0) {
          e.burnTimer = Math.max(0, e.burnTimer - dt);
          dotDmg += e.burnDps * dt;
        }
        if (dotDmg > 0 && !(e.isBoss && e.shielded)) {
          e.hp -= dotDmg;
          if (e.hp <= 0) {
            this.damageEnemy(e, 1, 0, 0);
            continue;
          }
        }

        // 等玩家作答的頭目：原地站好，不走、不出手、碰到也不扣血
        if (e === waiting) {
          e.vx = e.vz = e.kx = e.kz = 0;
          e.walkPhase = 0;
          continue;
        }

        const dx = this.player.x - e.x;
        const dz = this.player.z - e.z;
        const dist = Math.hypot(dx, dz) || 1;
        const spd = e.freezeTimer > 0 ? 0 : e.speed * (e.slowTimer > 0 ? e.slowFactor || 0.45 : 1);

        if (e.isBoss) {
          if (e.blindTimer > 0) {
            e.blindTimer = Math.max(0, e.blindTimer - dt);
            e.blindAngle += (Math.random() - 0.5) * 4 * dt;
            e.vx = Math.cos(e.blindAngle) * spd * 0.5;
            e.vz = Math.sin(e.blindAngle) * spd * 0.5;
          } else {
            e.vx = dist > 5.5 ? (dx / dist) * spd : 0;
            e.vz = dist > 5.5 ? (dz / dist) * spd : 0;
            if (e.atkTimer <= 0 && e.freezeTimer <= 0) {
              const warnDur = 2.1;
              e.atkTimer = warnDur + e.atkCd;
              this.spawnBossAttack(e, warnDur);
            }
          }
        } else if (e.blindTimer > 0) {
          e.blindTimer = Math.max(0, e.blindTimer - dt);
          e.blindAngle += (Math.random() - 0.5) * 4 * dt;
          e.vx = Math.cos(e.blindAngle) * spd * 0.75;
          e.vz = Math.sin(e.blindAngle) * spd * 0.75;
        } else if (e.range > 0 && dist <= e.range) {
          e.vx = 0;
          e.vz = 0;
          if (e.atkTimer <= 0 && e.freezeTimer <= 0) {
            const warnDur = 3.0 + Math.random() * 1.5; // 3～4.5 秒紅色落點預告
            e.atkTimer = warnDur + e.atkCd;
            this.spawnAttackTelegraph(e, warnDur);
          }
        } else {
          e.vx = (dx / dist) * spd;
          e.vz = (dz / dist) * spd;
          if (e.type === 'elite' && dist <= 7.5 && e.atkTimer <= 0 && e.freezeTimer <= 0) {
            const warnDur = 3.2;
            e.atkTimer = warnDur + 3.5;
            this.spawnAttackTelegraph(e, warnDur);
          }
        }

        // 擊退衰減
        e.x += (e.vx + e.kx) * dt;
        e.z += (e.vz + e.kz) * dt;
        e.kx *= Math.pow(0.02, dt);
        e.kz *= Math.pow(0.02, dt);
        e.walkPhase += dt * 10;
        this.resolveObstacleCollision(e, e.radius);

        // 與玩家碰撞扣血（依個別怪物 atkCd 觸發，套用防禦與減傷）
        if (dist < e.radius + 0.45 && e.atkTimer <= 0 && this.player.invuln <= 0) {
          e.atkTimer = e.atkCd;
          this.applyDamageToPlayer(e.damage, e.onHitStatus);
          if (this.stateName !== 'playing') return;
        }
      }

      // 簡易怪物互推分離，避免完全重疊成一團
      const n = this.enemies.length;
      for (let i = 0; i < n; i++) {
        const a = this.enemies[i];
        for (let j = i + 1; j < Math.min(n, i + 14); j++) {
          const b = this.enemies[j];
          const dx = b.x - a.x;
          const dz = b.z - a.z;
          const minD = a.radius + b.radius;
          const d2 = dx * dx + dz * dz;
          if (d2 > 0.0001 && d2 < minD * minD) {
            const d = Math.sqrt(d2);
            const push = (minD - d) * 0.35;
            const nx = (dx / d) * push;
            const nz = (dz / d) * push;
            a.x -= nx;
            a.z -= nz;
            b.x += nx;
            b.z += nz;
          }
        }
      }
      if (waiting) {
        waiting.x = waitingX;
        waiting.z = waitingZ;
      }
    }

    updatePickups(dt) {
      const mag2 = this.player.magnet * this.player.magnet;
      // 走這一幀開始時的副本：撿取的副作用（例如稻浪清掉稻穀、擊倒怪物掉落新物品）可能在迴圈中途改寫 this.pickups，
      // 直接用索引會讀到已移除的位置而當機（bobPhase of undefined）。
      const list = this.pickups.slice();
      for (let i = list.length - 1; i >= 0; i--) {
        const pk = list[i];
        if (!pk || pk.removed) continue;
        pk.bobPhase += dt * 5;
        const dx = this.player.x - pk.x;
        const dz = this.player.z - pk.z;
        const d2 = dx * dx + dz * dz;

        // 數字稻穀必須由玩家自己走過去挑選，不受磁鐵吸引；否則「只收符合規則的數字」形同虛設。
        if (d2 < mag2 && pk.kind !== 'math-grain') {
          const d = Math.max(0.1, Math.sqrt(d2));
          pk.x += (dx / d) * 14 * dt;
          pk.z += (dz / d) * 14 * dt;
        }

        if (d2 < 0.7) {
          const idx = this.pickups.indexOf(pk);
          if (idx < 0) continue;
          this.pickups.splice(idx, 1);
          pk.removed = true;
          if (pk.kind === 'math-grain') {
            this.collectMathGrain(pk);
          } else if (pk.kind === 'gem') {
            this.audio.playGem();
            this.gainXp(pk.value);
          } else if (pk.kind === 'coin') {
            this.runGold += pk.value;
            this.audio.playGem();
          } else if (pk.kind === 'rice') {
            const healed = Math.min(this.player.maxHp, this.player.hp + pk.heal) - this.player.hp;
            this.player.hp += healed;
            this.gainXp(pk.xp);
            this.audio.playGem();
            this.spawnFx(this.player.x, this.player.z, 0xb9e96f, 0.62, 0.16, 1.0, false, 'spark');
          } else if (pk.kind === 'rune') {
            this.openRunePick(pk.runeId);
            return;
          } else if (pk.kind === 'gear') {
            const item = PGS.Gear.createGearItem(pk.gearType, this.save.nextUid++);
            this.save.gearBag.push(item);
            writeSave(this.save);
            this.audio.playLevelUp();
            this.spawnFx(this.player.x, this.player.z, 0x4ce0c0, 0.9, 0.22, 1.0, false, 'spark');
          } else if (pk.kind === 'card') {
            const c = { uid: this.save.nextUid++, kind: pk.card.kind, val: pk.card.val };
            this.save.cards.push(c);
            writeSave(this.save);
            this.audio.playGem();
            this.spawnFx(this.player.x, this.player.z, 0xfff2c4, 0.75, 0.2, 1.0, false, 'spark');
          }
        }
      }
    }

    gainXp(amount) {
      this.player.xp += amount;
      if (this.player.xp >= this.player.nextXp) {
        this.player.xp -= this.player.nextXp;
        this.player.level++;
        this.player.nextXp = Math.round(this.player.nextXp * 1.32 + 25);
        this.openLevelUp();
      }
    }

    openRunePick(runeId) {
      const canSocketAny = this.weapons.some(
        (w) => w.runes.length < PGS.Runes.MAX_PER_WEAPON && !w.runes.includes(runeId)
      );
      if (!canSocketAny) {
        this.runGold += 10;
        this.audio.playGem();
        this.spawnFx(this.player.x, this.player.z, 0xffd058, 0.7, 0.2, 1.0, false, 'spark');
        return;
      }

      this.stateName = 'rune_pick';
      this.audio.playLevelUp();
      this.ui.showRunePick(
        runeId,
        this.weapons,
        (weapon) => {
          this.applyRuneToWeapon(weapon, runeId);
          this.stateName = 'playing';
          this.ui.hideRunePick();
          this.ui.syncAll(this);
        },
        () => {
          this.runGold += 10;
          this.stateName = 'playing';
          this.ui.hideRunePick();
          this.ui.syncAll(this);
        }
      );
    }

    openLevelUp() {
      this.stateName = 'levelup';
      this.audio.playLevelUp();

      const choices = [];
      const ownedIds = new Set(this.weapons.map((w) => w.id));
      const unowned = this.save.unlockedWeapons.filter((id) => !ownedIds.has(id));

      // 優先提供 1 個已解鎖的新武器選項（若尚未集滿 6 把）
      if (unowned.length > 0 && this.weapons.length < 6) {
        const pick = unowned[Math.floor(Math.random() * unowned.length)];
        const def = PGS.Weapons.DEFS[pick];
        choices.push({
          title: `裝備新武器：${def.name}`,
          tag: def.tag,
          desc: def.desc,
          iconId: pick,
          apply: () => {
            this.weapons.push(this._makeWeaponInstance(pick));
          },
        });
      }

      // 現有武器強化
      for (let i = 0; i < this.weapons.length && choices.length < 2; i++) {
        const w = this.weapons[Math.floor(Math.random() * this.weapons.length)];
        if (choices.some((c) => c.weaponId === w.id)) continue;
        choices.push({
          weaponId: w.id,
          title: `強化 ${w.def.name} Lv.${w.level + 1}`,
          tag: '武器升級',
          desc: '傷害 +22%、射速 +12%，並提升特殊彈道數量或貫穿能力。',
          iconId: w.id,
          apply: () => {
            w.level++;
            w.damageMult *= 1.22;
            w.rateMult *= 1.12;
            if (w.id === 'shotgun') w.bonusPellets += 2;
            if (w.id === 'railgun') w.bonusPierce += 2;
            if (w.id === 'revolver') w.bonusBounces += 1;
          },
        });
      }

      // 被動天賦補足 3 選 1
      const passives = [
        {
          title: '戰術補給箱',
          tag: '回復與生命',
          desc: '最大生命 +25 並立即回復 40 點生命值。',
          apply: () => {
            this.player.maxHp += 25;
            this.player.hp = Math.min(this.player.maxHp, this.player.hp + 40);
          },
        },
        {
          title: '輕量化戰靴',
          tag: '走位強化',
          desc: '移動速度 +12%、經驗磁鐵吸附範圍 +25%。',
          apply: () => {
            this.player.speed *= 1.12;
            this.player.magnet *= 1.25;
          },
        },
        {
          title: '高能彈藥改造',
          tag: '全武器強化',
          desc: '所有裝備武器的傷害 +15%、攻速 +8%。',
          apply: () => {
            this.player.globalDamageMult *= 1.15;
            this.player.globalRateMult *= 1.08;
          },
        },
      ];

      while (choices.length < 3) {
        // 隨機抽、不重複。以前固定從第一項拿，補給箱每次都出現，高能彈藥永遠輪不到。
        choices.push(passives.splice(Math.floor(Math.random() * passives.length), 1)[0]);
      }

      this.ui.showLevelUp(choices, (choice) => {
        choice.apply();
        this.stateName = 'playing';
        this.ui.hideLevelUp();
        this.ui.syncAll(this);
      });
    }

    spawnTerrainZone(stage, forcedKind, minDist = 6.5) {
      const pool = (stage.terrains && stage.terrains.length) ? stage.terrains : ['swamp'];
      const kind = forcedKind || pool[Math.floor(Math.random() * pool.length)];
      const ang = Math.random() * Math.PI * 2;
      const dist = minDist + Math.random() * 18;
      const x = Math.max(-ARENA_LIMIT + 5, Math.min(ARENA_LIMIT - 5, this.player.x + Math.cos(ang) * dist));
      const z = Math.max(-ARENA_LIMIT + 5, Math.min(ARENA_LIMIT - 5, this.player.z + Math.sin(ang) * dist));
      const isObs = kind === 'obstacle';
      const speed = isObs ? 0.55 + Math.random() * 0.45 : 1.1 + Math.random() * 1.1;
      const moveAng = Math.random() * Math.PI * 2;
      const life = 12 + Math.random() * 9;
      return {
        kind,
        variant: Math.floor(Math.random() * 3),
        x,
        z,
        radius: isObs ? 1.55 + Math.random() * 0.65 : 3.8 + Math.random() * 1.4,
        vx: Math.cos(moveAng) * speed,
        vz: Math.sin(moveAng) * speed,
        life,
        maxLife: life,
        strikeTimer: 1.6 + Math.random() * 1.2,
      };
    }

    initTerrainZones(stage) {
      this.terrainZones = [];
      const terrains = (stage.terrains && stage.terrains.length) ? stage.terrains : ['swamp'];
      // 先確保每種關卡地形至少出現 1 個，再補足至 6 個局部區域
      for (let i = 0; i < terrains.length; i++) {
        this.terrainZones.push(this.spawnTerrainZone(stage, terrains[i], 7.5));
      }
      while (this.terrainZones.length < 6) {
        this.terrainZones.push(this.spawnTerrainZone(stage, null, 7.5));
      }
    }

    resolveObstacleCollision(entity, entRadius) {
      for (let i = 0; i < this.terrainZones.length; i++) {
        const z = this.terrainZones[i];
        if (z.kind !== 'obstacle') continue;
        const dx = entity.x - z.x;
        const dz = entity.z - z.z;
        const dist = Math.hypot(dx, dz);
        const minDist = z.radius + entRadius;
        if (dist < minDist) {
          const nx = dist > 0.001 ? dx / dist : 1;
          const nz = dist > 0.001 ? dz / dist : 0;
          entity.x = Math.max(-ARENA_LIMIT, Math.min(ARENA_LIMIT, z.x + nx * minDist));
          entity.z = Math.max(-ARENA_LIMIT, Math.min(ARENA_LIMIT, z.z + nz * minDist));
        }
      }
    }

    updateTerrains(dt) {
      const stage = this.getStage();
      this.player.inSwamp = false;
      this.player.inPoison = false;
      this.player.inIce = false;

      for (let i = 0; i < this.terrainZones.length; i++) {
        const z = this.terrainZones[i];
        // 答題踏板存在期間，障礙物先停住、也不換位置，避免漂到踏板上把它卡住。
        const holdObstacle = z.kind === 'obstacle' && this.mathMode === 'world-question';
        if (!holdObstacle) {
          z.x += z.vx * dt;
          z.z += z.vz * dt;
          if (z.x < -ARENA_LIMIT + 3 || z.x > ARENA_LIMIT - 3) z.vx *= -1;
          if (z.z < -ARENA_LIMIT + 3 || z.z > ARENA_LIMIT - 3) z.vz *= -1;
          z.life -= dt;
        }
        const distP = Math.hypot(this.player.x - z.x, this.player.z - z.z);

        // 離玩家太遠或壽命結束 -> 不定期更換環境與位置
        if ((z.life <= 0 && !holdObstacle) || distP > 44) {
          this.terrainZones[i] = this.spawnTerrainZone(stage, null, 8.5);
          // 答題中新長出的障礙物若落在踏板旁，立刻推開，免得踏板被卡住。
          if (this.terrainZones[i].kind === 'obstacle' && this.mathMode === 'world-question') {
            this.clearObstaclesAroundPads(this.answerPads.filter((pad) => !pad.broken));
          }
          continue;
        }

        const inside = distP <= z.radius;
        if (z.kind === 'swamp' && inside) {
          this.player.inSwamp = true;
        } else if (z.kind === 'poison' && inside) {
          this.player.inPoison = true;
        } else if (z.kind === 'ice' && inside) {
          this.player.inIce = true;
        } else if (z.kind === 'thunder') {
          z.strikeTimer -= dt;
          if (z.strikeTimer <= 0) {
            z.strikeTimer = 2.2 + Math.random() * 0.8;
            this.spawnFx(z.x, z.z, 0xffe455, z.radius * 1.4, 0.22, 0.25, true, 'zap');
            if (inside) {
              const dmg = Math.max(3, Math.round((12 - this.player.def * 0.3) * (1 + this.player.dr * 0.01)));
              this.player.hp -= dmg;
              this.player.paralyzeTimer = 0.85;
              this.renderer.addShake(0.28, 0.16);
              this.audio.playHurt();
              if (this.player.hp <= 0) {
                this.player.hp = 0;
                this.finishRun();
                return;
              }
            }
          }
        }
      }

      if (this.player.inPoison) {
        this.player.poisonTick += dt;
        if (this.player.poisonTick >= 0.5) {
          this.player.poisonTick -= 0.5;
          const dmg = Math.max(2, Math.round(this.player.maxHp * 0.025 * (1 + this.player.dr * 0.01)));
          this.player.hp -= dmg;
          this.spawnFx(this.player.x, this.player.z, 0x62f582, 0.9, 0.18, 0.8, false, 'hurt');
          if (this.player.hp <= 0) {
            this.player.hp = 0;
            this.finishRun();
            return;
          }
        }
      } else {
        this.player.poisonTick = 0;
      }
    }

    applyDamageToPlayer(rawDamage, status) {
      const afterDr = rawDamage * (1 + this.player.dr * 0.01);
      const finalDmg = Math.max(1, Math.round(afterDr - this.player.def));
      this.player.hp -= finalDmg;
      this.player.invuln = 0.18;
      if (!this.mathHarvest?.active && this.showDamageNumbers && this.renderer.spawnDamageNumber) this.renderer.spawnDamageNumber(this.player.x, this.player.z, finalDmg, 'player');
      this.renderer.addShake(0.22, 0.12);
      this.audio.playHurt();

      if (status === 'bleed') this.player.bleedTimer = 5.0;
      else if (status === 'stun') this.player.stunTimer = 5.0;
      else if (status === 'burn') this.player.burnTimer = 4.0;
      else if (status === 'chill') this.player.chillTimer = 5.0;
      else if (status === 'paralyze') this.player.paralyzeTimer = Math.max(this.player.paralyzeTimer, 1.5);

      if (this.player.hp <= 0) {
        this.player.hp = 0;
        this.finishRun();
      }
    }

    updatePlayerStatuses(dt) {
      const p = this.player;
      if (p.paralyzeTimer > 0) p.paralyzeTimer = Math.max(0, p.paralyzeTimer - dt);
      if (p.stunTimer > 0) p.stunTimer = Math.max(0, p.stunTimer - dt);
      if (p.chillTimer > 0) p.chillTimer = Math.max(0, p.chillTimer - dt);

      if (p.bleedTimer > 0) {
        p.bleedTimer = Math.max(0, p.bleedTimer - dt);
        p.bleedTick += dt;
        if (p.bleedTick >= 0.5) {
          p.bleedTick -= 0.5;
          const dmg = Math.max(1, Math.round(p.maxHp * 0.02 * (1 + p.dr * 0.01)));
          p.hp -= dmg;
          this.spawnFx(p.x, p.z, 0xd83242, 0.75, 0.16, 0.75, false, 'hurt');
          if (p.hp <= 0) {
            p.hp = 0;
            this.finishRun();
            return;
          }
        }
      } else {
        p.bleedTick = 0;
      }

      if (p.burnTimer > 0) {
        p.burnTimer = Math.max(0, p.burnTimer - dt);
        p.burnTick += dt;
        if (p.burnTick >= 0.5) {
          p.burnTick -= 0.5;
          const dmg = Math.max(2, Math.round(p.maxHp * 0.025 * (1 + p.dr * 0.01)));
          p.hp -= dmg;
          this.spawnFx(p.x, p.z, 0xff7a2e, 0.85, 0.16, 0.8, false, 'hurt');
          if (p.hp <= 0) {
            p.hp = 0;
            this.finishRun();
            return;
          }
        }
      } else {
        p.burnTick = 0;
      }
    }

    updateEnemyProjectiles(dt) {
      for (let i = this.enemyProjectiles.length - 1; i >= 0; i--) {
        const ep = this.enemyProjectiles[i];
        ep.x += ep.vx * dt;
        ep.z += ep.vz * dt;
        ep.life -= dt;
        if (ep.life <= 0) {
          this.enemyProjectiles.splice(i, 1);
          continue;
        }
        // 碰到障礙物擋下
        let blocked = false;
        for (let k = 0; k < this.terrainZones.length; k++) {
          const z = this.terrainZones[k];
          if (z.kind === 'obstacle' && Math.hypot(ep.x - z.x, ep.z - z.z) < z.radius + 0.25) {
            blocked = true;
            break;
          }
        }
        if (blocked) {
          this.enemyProjectiles.splice(i, 1);
          continue;
        }
        if (Math.hypot(ep.x - this.player.x, ep.z - this.player.z) < 0.75) {
          this.enemyProjectiles.splice(i, 1);
          this.applyDamageToPlayer(ep.damage, ep.onHitStatus);
          if (this.stateName !== 'playing') return;
        }
      }
    }

    spawnAttackTelegraph(e, warnDur) {
      const isMage = e.type.startsWith('mage_');
      const radius = isMage ? 2.5 : e.type === 'elite' ? 2.8 : 1.75;
      let fxColor = 0xff4455;
      if (e.type === 'mage_fire') fxColor = 0xff762a;
      else if (e.type === 'mage_ice') fxColor = 0x76e8ff;
      else if (e.type === 'mage_thunder') fxColor = 0xffe45e;

      this.telegraphs.push({
        x: this.player.x,
        z: this.player.z,
        radius,
        timer: warnDur,
        maxTimer: warnDur,
        damage: e.damage,
        status: e.onHitStatus || null,
        fxColor,
      });
    }

    spawnBossAttack(e, warnDur) {
      const angle = Math.atan2(this.player.z - e.z, this.player.x - e.x);
      const addTelegraph = (x, z, radius, damage) => this.telegraphs.push({
        x, z, radius, timer: warnDur, maxTimer: warnDur, damage, status: null, fxColor: 0xff384c, fromBoss: true,
      });
      addTelegraph(this.player.x, this.player.z, 3.2, e.damage);
      if ((e.attackCount || 0) % 2 === 1) {
        const side = angle + Math.PI / 2;
        addTelegraph(this.player.x + Math.cos(side) * 4.4, this.player.z + Math.sin(side) * 4.4, 2.5, Math.round(e.damage * 0.75));
      }
      e.attackCount = (e.attackCount || 0) + 1;
    }

    updateTelegraphs(dt) {
      for (let i = this.telegraphs.length - 1; i >= 0; i--) {
        const tg = this.telegraphs[i];
        tg.timer -= dt;
        if (tg.timer <= 0) {
          this.telegraphs.splice(i, 1);
          // 冰法師是冰霜、雷法師是電光，火法師和頭目是爆炸
          const kind = tg.fxColor === 0x76e8ff ? 'frost' : tg.fxColor === 0xffe45e ? 'zap' : 'boom';
          this.spawnFx(tg.x, tg.z, tg.fxColor, tg.radius * 1.4, 0.24, 0.22, true, kind);
          this.spawnFx(tg.x, tg.z, 0xffffff, tg.radius * 0.7, 0.16, 0.6, false, 'spark');
          if (Math.hypot(this.player.x - tg.x, this.player.z - tg.z) <= tg.radius) {
            this.applyDamageToPlayer(tg.damage, tg.status);
            if (this.stateName !== 'playing') return;
          }
        }
      }
    }

    updateEffects(dt) {
      for (let i = this.effects.length - 1; i >= 0; i--) {
        const fx = this.effects[i];
        fx.life -= dt;
        if (fx.life <= 0) {
          this.effects.splice(i, 1);
          continue;
        }
        fx.size = fx.maxSize * (fx.life / fx.maxLife);
        if (fx.vx !== undefined) {
          fx.x += fx.vx * dt;
          fx.z += fx.vz * dt;
          fx.vy -= 14 * dt;
          fx.y = Math.max(0.08, fx.y + fx.vy * dt);
        }
        if (fx.maxScaleX != null) fx.scaleX = fx.maxScaleX * (fx.life / fx.maxLife);
        if (fx.maxScaleY != null) fx.scaleY = fx.maxScaleY * (fx.life / fx.maxLife);
      }
    }

    finishRun() {
      this.stateName = 'gameover';
      this.bossEncounterActive = false;
      this.mathMode = 'none';
      this.mathCurrent = null;
      this.answerPads = [];
      this.ui.hideMathAction();
      this.ui.hideMathBanner();
      this.ui.hideHarvestTask();
      this.ui.hideBossWarning();
      this.ui.updateBossHud(this);
      this.save.gold += this.runGold;
      this.save.freeExplores = (this.save.freeExplores || 0) + 1;
      this.save.bestTime = Math.max(this.save.bestTime, Math.floor(this.elapsed));
      this.save.bestKills = Math.max(this.save.bestKills, this.kills);
      writeSave(this.save);
      this.ui.showGameOver(this);
    }

    finishStageClear() {
      if (this.stateName !== 'playing' || this.bossDefeated) return false;
      this.stateName = 'stageclear';
      this.bossDefeated = true;
      this.bossEncounterActive = false;
      this.bossWarningActive = false;
      this.mathMode = 'none';
      this.mathCurrent = null;
      this.answerPads = [];
      this.mathHarvest.active = false;
      // 頭目已倒：清掉它尚未引爆的預警紅圈，避免選「繼續挑戰」後殘留紅圈仍然傷人（一般怪的預警保留）
      this.telegraphs = this.telegraphs.filter((tg) => !tg.fromBoss);
      this.ui.hideMathAction();
      this.ui.hideMathBanner();
      this.ui.hideHarvestTask();
      this.ui.hideBossWarning();
      this.ui.updateBossHud(this);

      const stageId = this.getStage().id;
      this.save.stageClears = Array.isArray(this.save.stageClears) ? this.save.stageClears : [];
      if (!this.save.stageClears.includes(stageId)) this.save.stageClears.push(stageId);
      const bonusGold = 50;
      this.runGold += bonusGold;
      const stage = this.getStage();
      const uid = this.save.nextUid++;
      const isNumber = Math.random() < 0.65;
      const card = isNumber
        ? { uid, kind: 'num', val: stage.numbers[Math.floor(Math.random() * stage.numbers.length)] }
        : { uid, kind: 'op', val: stage.ops[Math.floor(Math.random() * stage.ops.length)] };
      this.save.cards.push(card);
      this.save.gold += this.runGold;
      this.save.bestTime = Math.max(this.save.bestTime, Math.floor(this.elapsed));
      this.save.bestKills = Math.max(this.save.bestKills, this.kills);
      this.stageClearReward = { bonusGold, card };
      this.nextQuizAt = this.elapsed + this.getQuizInterval();
      this.nextHarvestAt = this.elapsed + 90;
      writeSave(this.save);
      this.ui.showStageClear(this, this.stageClearReward);
      return true;
    }

    continueEndless() {
      if (this.stateName !== 'stageclear') return false;
      this.runGold = 0;
      this.bossEnemy = null;
      this.boss = null;
      this.stateName = 'playing';
      this.ui.hideStageClear();
      this.ui.updateHud(this);
      return true;
    }

    returnToMenuFromStageClear() {
      if (this.stateName !== 'stageclear') return false;
      this.runGold = 0;
      this.stateName = 'menu';
      this.keys = {};
      this.joyVec = { x: 0, z: 0 };
      this.ui.hideStageClear();
      this.ui.els.hud.classList.add('hidden');
      this.ui.els.menuOverlay.classList.remove('hidden');
      this.ui.renderMenu(this);
      return true;
    }

    togglePause() {
      if (this.mathMode === 'paused-question' || this.mathMode === 'feedback' || this.mathMode === 'reward') return;
      if (this.stateName === 'playing') {
        this.stateName = 'paused';
        this.keys = {};
        this.joyVec = { x: 0, z: 0 };
        this.ui.showPause(this);
      } else if (this.stateName === 'paused') {
        this.resumeFromPause();
      }
    }

    resumeFromPause() {
      if (this.stateName !== 'paused') return;
      this.keys = {};
      this.joyVec = { x: 0, z: 0 };
      this.stateName = 'playing';
      this.ui.hidePause();
    }

    abortToMenu() {
      this.save.gold += this.runGold;
      this.runGold = 0;
      this.save.bestTime = Math.max(this.save.bestTime, Math.floor(this.elapsed));
      this.save.bestKills = Math.max(this.save.bestKills, this.kills);
      writeSave(this.save);
      this.keys = {};
      this.joyVec = { x: 0, z: 0 };
      this.stateName = 'menu';
      this.mathMode = 'none';
      this.mathCurrent = null;
      this.answerPads = [];
      this.ui.hidePause();
      this.ui.hideMathAction();
      this.ui.hideMathBanner();
      this.ui.hideHarvestTask();
      this.ui.els.hud.classList.add('hidden');
      this.ui.els.menuOverlay.classList.remove('hidden');
      this.ui.renderMenu(this);
    }
  }

  PGS.SurvivorGame = SurvivorGame;
})(window);
