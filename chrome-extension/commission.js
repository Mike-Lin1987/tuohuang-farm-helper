(() => {
  'use strict';

  const merchant = typeof module === 'object' ? require('./merchant.js') : globalThis.TuohuangMerchant;
  const entrySelector = 'button.u2h-bingo[aria-label="拓荒委託"]';
  const boardSelector = '.u2-scr-bingo[aria-label="拓荒委託"]';
  const deliveryTiers = new Set(['0', '1', '2']);
  const waitMs = 8000;
  const settleMs = 180;
  const confirmMs = 350;
  const confirmationTimeouts = {
    arm: '未收到委託格的「再點一次」確認，已停止販售。',
    verify: '送出委託後無法確認該格已蓋章，已停止販售。',
  };

  function readBoard(panel) {
    const grids = panel.querySelectorAll('.u2q-board .u2q-cells');
    if (grids.length !== 1) return null;
    const buttons = [...grids[0].querySelectorAll(':scope > button.u2q-cell[data-c]')];
    if (buttons.length !== 9 || new Set(buttons.map(button => button.dataset.c)).size !== 9 ||
        buttons.some(button => !/^[0-8]$/u.test(button.dataset.c))) return null;

    const slots = buttons.map(button => {
      const name = button.querySelector(':scope > b')?.textContent.trim() ?? '';
      const id = button.dataset.c;
      const lit = button.classList.contains('lit');
      const marked = Boolean(button.querySelector('.stp'));
      const ready = button.classList.contains('rdy');
      const item = button.classList.contains('k-item');
      const hidden = button.classList.contains('hid');
      const selected = button.classList.contains('sel');
      const go = button.querySelectorAll(':scope > .act.go');
      const armed = go.length === 1 && go[0].classList.contains('arm');
      const action = go.length === 1 ? go[0].textContent.trim() : '';
      const count = button.querySelector(':scope > em.cn')?.textContent.trim() ?? '';
      const owned = button.querySelectorAll(':scope > .art > span.u2q-own');
      const icon = owned.length === 1 ? owned[0].querySelector(':scope > img') : null;
      const src = icon?.getAttribute('src')?.trim();
      const tier = owned[0]?.classList.contains('u2-tier') ? merchant.itemTier(owned[0]) : null;
      const valid = (hidden ? !name && !lit && !ready : Boolean(name)) && lit === marked && (!lit || !ready) &&
        (ready ? ['上交', '再點一次', '處理中'].includes(action) : go.length === 0) &&
        armed === (action === '再點一次') && (!armed || selected) &&
        (!count || /^\d+\s*\/\s*\d+$/u.test(count)) &&
        (owned.length === 0 || (item && owned.length === 1 && Boolean(src) && tier !== null));
      const fingerprint = JSON.stringify([id, name, owned[0]?.className, src, count]);
      const eligible = ready && item && !lit && deliveryTiers.has(tier) && owned.length === 1 &&
        Boolean(src) && (!count || /^1\s*\/\s*1$/u.test(count)) && !merchant.isRebootRing(name);
      return { id, name, lit, ready, item, selected, armed, action, valid, eligible, fingerprint, button };
    }).sort((a, b) => Number(a.id) - Number(b.id));
    if (slots.some(slot => !slot.valid)) return null;

    const closes = panel.querySelectorAll('button.u2s-x[data-act="x"][aria-label="關閉"]');
    if (closes.length !== 1) return null;
    const completed = slots.filter(slot => slot.lit);
    return { slots, completed, close: closes[0], key: JSON.stringify(slots.map(slot =>
      [slot.fingerprint, slot.lit, slot.ready, slot.item, slot.selected, slot.armed, slot.action])) };
  }

  function exposed(button) {
    const rect = button.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return false;
    const hit = button.ownerDocument.elementFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2);
    return hit && button.contains(hit);
  }

  function begin(now) {
    return { stage: 'enter', at: now, observed: null, delivered: 0 };
  }

  function move(state, stage, now) {
    state.stage = stage;
    state.at = now;
    state.observed = null;
  }

  function wait(state, now, message) {
    return now - state.at > waitMs ? { type: 'stop', message } : { type: 'wait' };
  }

  function stable(state, key, now) {
    if (state.observed?.key !== key) state.observed = { key, at: now };
    return now - state.observed.at >= settleMs && now - state.at <= waitMs;
  }

  function next(state, screen, now) {
    const view = screen.type === 'commission' ? screen.board : null;
    if (state.stage === 'enter' && view) move(state, 'board', now);

    if (state.stage === 'enter') {
      const button = screen.type === 'camp' ? screen.commissionEntry : null;
      if (button && stable(state, 'entry', now)) {
        return { type: 'open', button, stage: 'board', message: '開啟拓荒委託。' };
      }
      if (!button) state.observed = null;
      return wait(state, now, '營地的拓荒委託入口未載入或被遮住，已停止販售。');
    }

    if (state.stage === 'close') {
      if (screen.type === 'camp' && stable(state, 'camp', now)) return { type: 'done' };
      if (screen.type !== 'camp') state.observed = null;
      return wait(state, now, '無法確認委託板已關閉並返回營地，已停止販售。');
    }

    const confirmationTimeout = confirmationTimeouts[state.stage];
    if (!view) {
      state.observed = null;
      return wait(state, now, confirmationTimeout ?? '委託板未載入、被遮住或格子格式無法辨識，已停止販售。');
    }
    if (!stable(state, view.key, now)) return wait(state, now, confirmationTimeout ?? '委託板畫面未穩定，已停止販售。');

    const progress = { completed: view.completed.length, delivered: state.delivered };
    const completed = JSON.stringify(view.completed.map(slot => [slot.id, slot.name]));
    if (state.stage !== 'verify' && state.completed && state.completed !== completed) {
      return { type: 'stop', message: '委託板的已完成格發生變化，已停止販售。', progress };
    }
    if (state.stage === 'arm') {
      const slot = view.slots.find(candidate => candidate.id === state.target.id);
      if (!slot.eligible || slot.fingerprint !== state.target.fingerprint) {
        return { type: 'stop', message: '委託格或裝備候選已變更，已停止販售。', progress };
      }
      if (!slot.selected || !slot.armed || slot.action !== '再點一次' ||
          view.slots.some(other => other.id !== slot.id && other.armed) || now - state.at <= confirmMs) {
        return { type: 'wait', progress };
      }
      return { type: 'submit', button: slot.button, stage: 'verify', message: `交付「${slot.name}」。`, progress };
    }

    if (state.stage === 'verify') {
      const slot = view.slots.find(candidate => candidate.id === state.target.id);
      const previous = JSON.stringify(view.completed.filter(candidate => candidate.id !== slot.id).map(candidate => [candidate.id, candidate.name]));
      if (slot.name === state.target.name && slot.lit && previous === state.completed) {
        state.delivered += 1;
        state.completed = completed;
        move(state, 'board', now);
        return { type: 'wait', progress: { completed: view.completed.length, delivered: state.delivered } };
      }
      return { type: 'wait', progress };
    }

    state.completed = completed;
    const slot = view.slots.find(candidate => candidate.eligible);
    if (view.slots.some(candidate => candidate.armed)) {
      return { type: 'stop', message: '委託板已有待確認的操作，已停止販售。', progress };
    }
    if (view.slots.some(candidate => candidate.action === '處理中')) {
      return { ...wait(state, now, '委託板仍在處理其他操作，已停止販售。'), progress };
    }
    if (!slot) return { type: 'close', button: view.close, stage: 'close', message: '已核對拓荒委託，關閉委託板。', progress };
    if (slot.action !== '上交') {
      return { ...wait(state, now, '委託格沒有顯示已辨識的「上交」狀態，已停止販售。'), progress };
    }
    return { type: 'select', button: slot.button, stage: 'arm', target: { id: slot.id, name: slot.name, fingerprint: slot.fingerprint },
      message: `核對委託格「${slot.name}」的上交確認。`, progress };
  }

  const commission = Object.freeze({ entrySelector, boardSelector, readBoard, exposed, begin, move, wait, next });
  if (typeof module === 'object') module.exports = commission;
  else globalThis.TuohuangCommission = commission;
})();
