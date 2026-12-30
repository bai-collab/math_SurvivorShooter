(function (global) {
  'use strict';

  const PGS = (global.PGS = global.PGS || {});

  const DEADZONE = 0.18;
  const NAV_THRESHOLD = 0.55;
  const NAV_REPEAT_DELAY = 0.2;

  // 各視窗實際的上下疊放順序（最上層在前），手把只操作最上層那一個
  const LAYERS = [
    'explore-atlas-modal', 'explore-mg-modal', 'explore-overlay',
    'stage-clear-overlay', 'gameover-overlay', 'pause-overlay', 'gear-overlay',
    'rune-overlay', 'levelup-overlay', 'menu-overlay', 'math-action-overlay',
  ];
  // B 鍵代按的「返回／略過／繼續」按鈕
  const CANCEL_BUTTONS = {
    'pause-overlay': 'resume-btn',
    'rune-overlay': 'rune-skip-btn',
    'gameover-overlay': 'back-menu-btn',
    'explore-overlay': 'close-explore-btn',
    'explore-mg-modal': 'explore-mg-cancel-btn',
    'explore-atlas-modal': 'explore-atlas-close-btn',
  };
  // 這些畫面關掉再回來時，焦點回到原本那一項
  const REMEMBERED_LAYERS = ['menu-overlay', 'gear-overlay', 'explore-overlay'];

  class GamepadController {
    constructor() {
      this.moveX = 0;
      this.moveZ = 0;
      this.connected = false;
      this.prevButtons = [];
      this.navCooldown = 0;
      this.focusedEl = null;
      this.overlayId = null;
      this.focusMemory = {};

      global.addEventListener('gamepadconnected', () => {
        this.connected = true;
      });
      global.addEventListener('gamepaddisconnected', () => {
        this.connected = false;
        this.clearFocus();
      });
    }

    getActivePad() {
      if (!navigator.getGamepads) return null;
      const pads = navigator.getGamepads();
      for (let i = 0; i < pads.length; i++) {
        if (pads[i] && pads[i].connected) return pads[i];
      }
      return null;
    }

    justPressed(pad, idx) {
      const cur = !!(pad.buttons[idx] && pad.buttons[idx].pressed);
      const prev = !!this.prevButtons[idx];
      return cur && !prev;
    }

    isPressed(pad, idx) {
      return !!(pad.buttons[idx] && pad.buttons[idx].pressed);
    }

    clearFocus() {
      if (this.focusedEl) {
        this.focusedEl.classList.remove('gp-focus');
        this.focusedEl = null;
      }
    }

    isOverlayShown(id) {
      const el = document.getElementById(id);
      if (!el || el.classList.contains('hidden')) return false;
      const parent = el.parentElement?.closest?.('.overlay');
      return !parent || !parent.classList.contains('hidden');
    }

    getTopOverlayId() {
      return LAYERS.find((id) => this.isOverlayShown(id)) || null;
    }

    getNavigableElements(overlayId) {
      const root = document.getElementById(overlayId);
      if (!root || root.classList.contains('hidden')) return [];
      const nodes = root.querySelectorAll('button, select, input, summary');
      return Array.from(nodes).filter((el) => {
        if (el.disabled || el.offsetParent === null) return false;
        // 收合的 <details> 裡只有展開列本身可以選
        const closed = el.closest?.('details:not([open])');
        return !closed || (el.tagName === 'SUMMARY' && el.parentElement === closed);
      });
    }

    setFocus(el) {
      if (this.focusedEl && this.focusedEl !== el) {
        this.focusedEl.classList.remove('gp-focus');
      }
      this.focusedEl = el || null;
      if (this.focusedEl) {
        this.focusedEl.classList.add('gp-focus');
        this.focusedEl.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      }
    }

    focusKey(el) {
      return el.id || (el.textContent || '').trim();
    }

    rememberFocus(overlayId, items) {
      this.focusMemory[overlayId] = { key: this.focusKey(this.focusedEl), index: items.indexOf(this.focusedEl) };
    }

    // 畫面重畫後元件換了新的：先找同名的那一項（同名多個取位置最近的），找不到就用原本的順位
    findRemembered(overlayId, items) {
      const memo = this.focusMemory[overlayId];
      if (!memo) return items[0];
      let best = -1;
      for (let i = 0; i < items.length; i++) {
        if (!memo.key || this.focusKey(items[i]) !== memo.key) continue;
        if (best < 0 || Math.abs(i - memo.index) < Math.abs(best - memo.index)) best = i;
      }
      return items[best >= 0 ? best : Math.max(0, Math.min(memo.index, items.length - 1))];
    }

    isAdjustable(el) {
      return el.tagName === 'SELECT' || el.type === 'range';
    }

    // 下拉選單和滑桿沒辦法用 A 鍵點開，改用左右鍵直接改值
    adjustValue(el, direction) {
      if (el.tagName === 'SELECT') {
        const next = Math.max(0, Math.min(el.options.length - 1, el.selectedIndex + direction));
        if (next === el.selectedIndex) return;
        el.selectedIndex = next;
        this.emit(el, 'change');
        return;
      }
      const step = Number(el.step) || 1;
      const min = el.min === '' || el.min === undefined ? 0 : Number(el.min);
      const max = el.max === '' || el.max === undefined ? 100 : Number(el.max);
      const value = Math.max(min, Math.min(max, Number(el.value) + direction * step));
      if (value === Number(el.value)) return;
      el.value = String(value);
      this.emit(el, 'input');
      this.emit(el, 'change');
    }

    emit(el, type) {
      el.dispatchEvent(new global.Event(type, { bubbles: true }));
    }

    activate(el) {
      if (el.tagName === 'SELECT') {
        el.selectedIndex = (el.selectedIndex + 1) % el.options.length;
        this.emit(el, 'change');
        return;
      }
      if (el.type === 'range') return;
      el.click();
    }

    update(dt, stateName) {
      const pad = this.getActivePad();
      if (!pad) {
        this.moveX = 0;
        this.moveZ = 0;
        return;
      }
      this.connected = true;

      // 讀取左類比搖桿 + 十字鍵
      let ax = pad.axes[0] || 0;
      let az = pad.axes[1] || 0;
      if (Math.hypot(ax, az) < DEADZONE) {
        ax = 0;
        az = 0;
      }

      const dUp = this.isPressed(pad, 12);
      const dDown = this.isPressed(pad, 13);
      const dLeft = this.isPressed(pad, 14);
      const dRight = this.isPressed(pad, 15);

      const overlayId = this.getTopOverlayId();
      if (!overlayId && stateName === 'playing') {
        this.clearFocus();
        this.leaveOverlay();
        if (this.justPressed(pad, 9) || this.justPressed(pad, 8)) {
          if (this.onPauseToggle) this.onPauseToggle();
          this.prevButtons = pad.buttons.map((b) => !!b.pressed);
          return;
        }
        let mx = ax;
        let mz = az;
        if (dLeft) mx -= 1;
        if (dRight) mx += 1;
        if (dUp) mz -= 1;
        if (dDown) mz += 1;
        const len = Math.hypot(mx, mz);
        if (len > 1) {
          mx /= len;
          mz /= len;
        }
        this.moveX = mx;
        this.moveZ = mz;
      } else {
        this.moveX = 0;
        this.moveZ = 0;
        this.handleMenuInput(pad, dt, overlayId, dUp, dDown, dLeft, dRight, ax, az);
      }

      this.prevButtons = pad.buttons.map((b) => !!b.pressed);
    }

    leaveOverlay() {
      if (this.overlayId && !REMEMBERED_LAYERS.includes(this.overlayId)) delete this.focusMemory[this.overlayId];
      this.overlayId = null;
    }

    handleMenuInput(pad, dt, overlayId, dUp, dDown, dLeft, dRight, ax, az) {
      if (overlayId !== this.overlayId) {
        this.leaveOverlay();
        this.overlayId = overlayId;
        this.clearFocus();
      }
      if (!overlayId) return;

      const items = this.getNavigableElements(overlayId);
      if (!items.length) return;

      if (!this.focusedEl || !items.includes(this.focusedEl)) {
        this.setFocus(this.findRemembered(overlayId, items));
      }
      this.rememberFocus(overlayId, items);

      this.navCooldown = Math.max(0, this.navCooldown - dt);

      const vertical = dUp || az < -NAV_THRESHOLD ? -1 : dDown || az > NAV_THRESHOLD ? 1 : 0;
      const horizontal = dLeft || ax < -NAV_THRESHOLD ? -1 : dRight || ax > NAV_THRESHOLD ? 1 : 0;
      const adjustable = this.isAdjustable(this.focusedEl);
      const adjust = adjustable && !vertical ? horizontal : 0;
      const moveDir = adjustable ? vertical : vertical || horizontal;

      const dpadJust =
        this.justPressed(pad, 12) ||
        this.justPressed(pad, 13) ||
        this.justPressed(pad, 14) ||
        this.justPressed(pad, 15);

      if ((moveDir !== 0 || adjust !== 0) && (dpadJust || this.navCooldown <= 0)) {
        if (adjust) {
          this.adjustValue(this.focusedEl, adjust);
        } else {
          const curIdx = Math.max(0, items.indexOf(this.focusedEl));
          this.setFocus(items[(curIdx + moveDir + items.length) % items.length]);
          this.rememberFocus(overlayId, items);
        }
        this.navCooldown = NAV_REPEAT_DELAY;
      }

      // A 鍵 (0) 或 Start 鍵 (9) 確認點擊；暫停畫面的 Start 只負責繼續戰鬥，不去按目前選到的項目
      const paused = overlayId === 'pause-overlay';
      if (this.justPressed(pad, 0) || (!paused && this.justPressed(pad, 9))) {
        if (this.focusedEl) this.activate(this.focusedEl);
      }

      // B 鍵 (1) 返回／略過／恢復
      if (this.justPressed(pad, 1) || (paused && (this.justPressed(pad, 8) || this.justPressed(pad, 9)))) {
        const cancel = document.getElementById(CANCEL_BUTTONS[overlayId]);
        if (cancel) cancel.click();
      }

      // LB (4) / RB (5) 在主選單快速切換武器分類頁籤
      if (overlayId === 'menu-overlay' && (this.justPressed(pad, 4) || this.justPressed(pad, 5))) {
        const tabs = Array.from(document.querySelectorAll('#cat-tabs .cat-tab'));
        if (tabs.length) {
          const activeIdx = Math.max(0, tabs.findIndex((t) => t.classList.contains('active')));
          const step = this.justPressed(pad, 5) ? 1 : -1;
          const nextTab = tabs[(activeIdx + step + tabs.length) % tabs.length];
          if (nextTab) nextTab.click();
        }
      }
    }
  }

  PGS.GamepadController = GamepadController;
})(window);
