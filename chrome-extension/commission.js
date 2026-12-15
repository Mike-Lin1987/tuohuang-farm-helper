(() => {
  'use strict';

  const merchant = typeof module === 'object' ? require('./merchant.js') : globalThis.TuohuangMerchant;
  const entrySelector = 'button.u2h-bingo[aria-label="拓荒委託"]';
  const boardSelector = '.u2-scr-bingo[aria-label="拓荒委託"]';
  const choiceRowSelector = '.u2q-board > header > .u2q-bar.pk';
  const deliveryTiers = new Set(['0', '1', '2']);
  const maxEquipmentCapacity = 300;
  const waitMs = 8000;
  const settleMs = 180;
  const confirmMs = 350;
  const changedCandidate = '委託格或裝備候選已變更，已停止販售。';
  const slotLabel = slot => `第 ${Number(slot.id) + 1} 格「${slot.name}」`;
  const dialogSelector = '[role=dialog], [role=alertdialog], .u2-scr-pause .ip2, .u2-scr-result, .u2-scr-bingo';
  const selectionSelector = '.u2q-cell.sel, .act.go.arm, .u2q-bar.pk, button[data-pick], [role=dialog], [role=alertdialog]';
  const svgNamespace = 'http://www.w3.org/2000/svg';
  const coordinate = '-?\\d+(?:\\.\\d+)?';
  const translation = new RegExp(`^translate\\(${coordinate} ${coordinate}\\)$`, 'u');
  const lineSegment = new RegExp(`^M${coordinate} ${coordinate}L${coordinate} ${coordinate}$`, 'u');

  function readChoices(panel, selected) {
    const rows = panel.querySelectorAll(choiceRowSelector);
    const picks = panel.querySelectorAll('button[data-pick]');
    if (!rows.length && !picks.length) return [];
    if (rows.length !== 1 || !selected?.inspectable || !selected.armed) return null;

    const row = rows[0];
    const headings = row.querySelectorAll(':scope > em');
    const buttons = [...row.querySelectorAll(':scope > button')];
    if (headings.length !== 1 || headings[0].textContent.trim() !== '交哪一件' ||
        buttons.length < 2 || buttons.length > 9 || picks.length !== buttons.length ||
        [...picks].some(button => !buttons.includes(button))) return null;

    const choices = buttons.map(button => {
      const uid = button.getAttribute('data-pick');
      const index = button.getAttribute('data-tip')?.match(/^pk:(0|[1-9]\d*)$/u)?.[1];
      const tier = merchant.itemTier(button);
      const icons = button.querySelectorAll(':scope > img');
      const src = icons[0]?.getAttribute('src')?.trim();
      const affixes = button.querySelectorAll(':scope > u');
      const valid = /^\S+$/u.test(uid ?? '') && index !== undefined && Number(index) < maxEquipmentCapacity &&
        ['u2s-slot', 'u2q-own', 'u2-tier'].every(name => button.classList.contains(name)) &&
        tier !== null && icons.length === 1 && Boolean(src) && affixes.length <= 1 && !button.querySelector('.lk');
      const affixed = affixes.length === 1;
      return { button, uid, index, tier, src, affixed, valid, on: button.classList.contains('on'),
        key: JSON.stringify([uid, index, tier, src, affixed]) };
    });
    const active = choices.filter(choice => choice.on);
    if (choices.some(choice => !choice.valid) || new Set(choices.map(choice => choice.uid)).size !== choices.length ||
        new Set(choices.map(choice => choice.index)).size !== choices.length || active.length !== 1 ||
        active[0].tier !== selected.tier || active[0].src !== selected.src) return null;
    return choices;
  }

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
      const locked = Boolean(owned[0]?.querySelector('.lk'));
      const valid = (hidden ? !name && !lit && !ready : Boolean(name)) && lit === marked && (!lit || !ready) &&
        (ready ? ['上交', '再點一次', '處理中'].includes(action) : go.length === 0) &&
        (action === '處理中' || armed === (action === '再點一次')) && (!armed || selected) &&
        (!count || /^\d+\s*\/\s*\d+$/u.test(count)) &&
        (owned.length === 0 || (item && owned.length === 1 && Boolean(src) && tier !== null));
      const fingerprint = JSON.stringify([id, name, owned[0]?.className, src, count, locked]);
      const inspectable = ready && item && !lit && (deliveryTiers.has(tier) || tier === '3') && owned.length === 1 &&
        Boolean(src) && !locked && (!count || /^1\s*\/\s*1$/u.test(count)) && !merchant.isRebootRing(name);
      return { id, name, count, lit, ready, item, selected, armed, action, valid, inspectable, tier, src, fingerprint, button };
    }).sort((a, b) => Number(a.id) - Number(b.id));
    const selected = slots.filter(slot => slot.selected);
    if (slots.some(slot => !slot.valid) || selected.length > 1) return null;
    const choices = readChoices(panel, selected[0]);
    if (!choices) return null;

    const closes = panel.querySelectorAll('button.u2s-x[data-act="x"][aria-label="關閉"]');
    if (closes.length !== 1) return null;
    const completed = slots.filter(slot => slot.lit);
    const choiceSet = JSON.stringify(choices.map(choice => choice.key).sort());
    return { panel, slots, completed, choices, choiceSet, close: closes[0], key: JSON.stringify([slots.map(slot =>
      [slot.fingerprint, slot.lit, slot.ready, slot.item, slot.selected, slot.armed, slot.action]), choiceSet,
      choices.find(choice => choice.on)?.uid]) };
  }

  function exposed(button, assistant) {
    const rect = button.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return false;
    const doc = button.ownerDocument;
    const x = rect.left + rect.width / 2;
    const y = rect.top + rect.height / 2;
    const hit = doc.elementFromPoint(x, y);
    if (button.contains(hit)) return true;
    if (!assistant || hit !== assistant || !button.contains(doc.elementsFromPoint(x, y)[1])) return false;

    // 只有助手遮住中央時才檢查露出的部位，遊戲視窗仍須通過命中檢查。
    return [0.2, 0.5, 0.8].some(left => [0.2, 0.5, 0.8].some(top => button.contains(
      doc.elementFromPoint(rect.left + rect.width * left, rect.top + rect.height * top),
    )));
  }

  function begin(now, check = true) {
    return { stage: check ? 'enter' : 'skip', at: now, observed: null, delivered: 0, skipped: new Set() };
  }

  function move(state, stage, now) {
    if (stage !== 'arm') cancelRetry(state);
    state.stage = stage;
    state.at = now;
    state.confirmAt = now;
    state.observed = null;
    state.blocked = null;
    if (stage === 'board' || stage === 'close') state.target = null;
  }

  function cancelRetry(state) {
    const retry = state?.retry;
    if (!retry) return;
    retry.boardObserver.disconnect();
    retry.dialogObserver.disconnect();
    clearTimeout(retry.expiry);
    state.retry = null;
  }

  function containsMatch(node, selector) {
    return node.matches?.(selector) || node.querySelector?.(selector);
  }

  function dialogChanged(record, panel) {
    if (panel.contains(record.target)) return false;
    if (record.target.closest?.(`${dialogSelector}, #modal, #windows`) ||
        (record.attributeName === 'role' && ['dialog', 'alertdialog'].includes(record.oldValue)) ||
        (record.attributeName === 'class' && /(?:^|\s)(?:u2-scr-bingo|u2-scr-result|ip2)(?:$|\s)/u.test(record.oldValue ?? ''))) return true;
    return [...record.addedNodes, ...record.removedNodes].some(node => containsMatch(node, dialogSelector));
  }

  function includesCells(nodes, cells) {
    const roots = [...nodes];
    return cells.every(button => roots.some(node => node.contains(button)));
  }

  function isSvg(node, tag) {
    return node?.namespaceURI === svgNamespace && node.localName === tag;
  }

  function isLinePath(node) {
    return isSvg(node, 'path') && !node.hasChildNodes() && node.attributes.length === 3 &&
      /^[sowf](?: new)?$/u.test(node.getAttribute('class') ?? '') && node.getAttribute('pathLength') === '1' &&
      lineSegment.test(node.getAttribute('d') ?? '');
  }

  function isLineGroup(node) {
    return isSvg(node, 'g') && (node.attributes.length === 0 ||
      (node.attributes.length === 1 && translation.test(node.getAttribute('transform') ?? ''))) &&
      [...node.childNodes].every(isLinePath);
  }

  function isLineBadge(node) {
    if (!isSvg(node, 'svg') || node.attributes.length !== 2 || node.getAttribute('class') !== 'u2q-cl' ||
        node.getAttribute('aria-hidden') !== 'true' || node.childNodes.length !== 1) return false;
    const group = node.firstChild;
    return isSvg(group, 'g') && group.attributes.length === 1 && translation.test(group.getAttribute('transform') ?? '') &&
      group.hasChildNodes() && [...group.childNodes].every(isLineGroup);
  }

  function isStampedCell(button) {
    return button.matches?.('button.u2q-cell.lit[data-c]') && Boolean(button.querySelector(':scope > .stp'));
  }

  function comparisonMarkup(button) {
    if (!isStampedCell(button) || !isLineBadge(button.firstChild)) return button.outerHTML;
    const clone = button.cloneNode(true);
    clone.firstChild.remove();
    return clone.outerHTML;
  }

  function isLineAddition(record, repaint) {
    const { target, addedNodes, removedNodes } = record;
    if (record.type !== 'childList' || removedNodes.length || !addedNodes.length ||
        ![...repaint.addedNodes].some(root => root.contains(target))) return false;
    if (isSvg(target, 'svg') && target.parentElement?.matches('.u2q-board') &&
        target.getAttribute('class') === 'u2q-lines' && target.getAttribute('aria-hidden') === 'true') {
      return [...addedNodes].every(isLineGroup);
    }
    return isStampedCell(target) && addedNodes.length === 1 && addedNodes[0] === target.firstChild && isLineBadge(addedNodes[0]);
  }

  function watchFirstSelection(state, view, button) {
    if (state.firstSelectionAttempted) return false;
    state.firstSelectionAttempted = true;
    const slot = view.slots.find(candidate => candidate.button === button);
    if (!slot?.inspectable || !deliveryTiers.has(slot.tier) || slot.action !== '上交' || view.choices.length ||
        view.slots.some(candidate => candidate.selected || candidate.action === '處理中')) return false;

    const { panel } = view;
    const doc = panel.ownerDocument;
    const Observer = doc.defaultView.MutationObserver;
    const cells = view.slots.map(candidate => candidate.button);
    const retry = { panel, cells, markup: cells.map(comparisonMarkup), key: view.key, id: slot.id, repaint: null, readyAt: null };
    // 原生畫面先原子替換九格，再往同次重繪的新樹加入連線裝飾。
    retry.checkBoard = records => {
      for (const record of records) {
        if (retry.repaint) {
          if (!isLineAddition(record, retry.repaint)) return cancelRetry(state);
        } else {
          if (record.type !== 'childList' || !includesCells(record.removedNodes, cells) ||
              [...record.addedNodes].some(node => containsMatch(node, selectionSelector))) return cancelRetry(state);
          retry.repaint = record;
        }
      }
    };
    retry.checkDialogs = records => {
      if (records.some(record => dialogChanged(record, panel))) cancelRetry(state);
    };
    retry.boardObserver = new Observer(retry.checkBoard);
    retry.dialogObserver = new Observer(retry.checkDialogs);
    state.retry = retry;
    retry.boardObserver.observe(panel, { subtree: true, childList: true, attributes: true, characterData: true });
    // 只在首點回應期間看可能暫時插入的遊戲對話層，包含板外的確認視窗。
    retry.dialogObserver.observe(doc.body, { subtree: true, childList: true, attributes: true, attributeOldValue: true,
      attributeFilter: ['role', 'class', 'style', 'hidden', 'open', 'aria-hidden'] });
    retry.expiry = setTimeout(() => cancelRetry(state), waitMs);
    return true;
  }

  function checkedRetry(state, screen) {
    const retry = state.retry;
    if (!retry) return null;
    retry.checkBoard(retry.boardObserver.takeRecords());
    if (state.retry) retry.checkDialogs(retry.dialogObserver.takeRecords());
    const view = screen.type === 'commission' ? screen.board : null;
    if (!state.retry || !view || view.panel !== retry.panel || !retry.panel.isConnected || view.key !== retry.key ||
        screen.choiceListPresent || view.slots.some((slot, index) => comparisonMarkup(slot.button) !== retry.markup[index])) {
      cancelRetry(state);
      return null;
    }
    return retry;
  }

  function checkFirstSelection(state, screen) {
    const retry = checkedRetry(state, screen);
    if (!retry) return;
    if (retry.repaint || screen.board.slots.some((slot, index) => slot.button !== retry.cells[index])) {
      cancelRetry(state);
    } else retry.unacknowledged = true;
  }

  function retryButton(state, screen, now) {
    const retry = checkedRetry(state, screen);
    if (!retry?.unacknowledged || !retry.repaint) return null;
    const slots = screen.board.slots;
    if (retry.cells.some(button => button.isConnected) || !includesCells(retry.repaint.addedNodes, slots.map(slot => slot.button))) {
      cancelRetry(state);
      return null;
    }
    retry.readyAt ??= now;
    if (now - retry.readyAt < settleMs || now - state.at + confirmMs >= waitMs) return null;
    const slot = slots.find(candidate => candidate.id === retry.id);
    return slot.inspectable && slot.action === '上交' ? slot.button : null;
  }

  function useRetry(state, screen, button, now) {
    if (retryButton(state, screen, now) !== button) return false;
    cancelRetry(state);
    state.observed = null;
    state.confirmAt = now;
    return true;
  }

  function wait(state, now, message, timeout, progress) {
    if (now - state.at <= waitMs) return { type: 'wait', message, ...(progress && { progress }) };
    const reason = state.blocked && state.blocked.observed === state.observed ? state.blocked.reason : timeout;
    return { type: 'stop', message: `${reason}，已停止販售。`, ...(progress && { progress }) };
  }

  function blockedControl(state, action, now) {
    const name = action.type === 'open' ? '拓荒委託入口' : action.type === 'close' ? '委託板的關閉按鈕'
      : `${slotLabel(action.target ?? state.target)}的${action.type === 'pick' ? '候選裝備' : '上交按鈕'}`;
    const reason = `${name}被遮住或無法點擊`;
    state.blocked = { observed: state.observed, reason };
    return wait(state, now, `等待${name}可操作。請確認助手面板及遊戲視窗。`, reason, action.progress);
  }

  function stable(state, key, now) {
    if (state.observed?.key !== key) state.observed = { key, at: now };
    return now - state.observed.at >= settleMs && now - state.at <= waitMs;
  }

  function selectNext(state, view, progress) {
    const slot = view.slots.find(candidate => candidate.inspectable && !candidate.selected &&
      candidate.action === '上交' && !state.skipped.has(candidate.id));
    if (!slot) return { type: 'close', button: view.close, stage: 'close', message: '已核對拓荒委託，關閉委託板。', progress };
    return { type: 'select', button: slot.button, stage: 'arm',
      target: { id: slot.id, name: slot.name, count: slot.count, fingerprint: slot.fingerprint },
      message: `核對${slotLabel(slot)}的上交確認。`, progress };
  }

  function skip(state, screen, view, now) {
    if (screen.type === 'camp') {
      if (stable(state, 'camp', now)) return { type: 'done' };
    } else if (view) {
      if (view.slots.some(slot => slot.selected || slot.action === '處理中')) {
        return { type: 'stop', message: '委託板有待確認或處理中的操作，請手動核對。已停止販售。' };
      }
      if (stable(state, view.key, now)) {
        return { type: 'close', button: view.close, stage: 'close', message: '略過委託，關閉已開啟的委託板。' };
      }
    } else state.observed = null;
    const reason = screen.boardIssue ?? '無法確認已回營地或安全關閉委託板';
    return wait(state, now, `略過委託，等待回營地或委託板可安全關閉。${screen.boardIssue ? `（${reason}）` : ''}`, reason);
  }

  function next(state, screen, now) {
    const retry = state.stage === 'arm' ? retryButton(state, screen, now) : null;
    const target = state.target && slotLabel(state.target);
    if (screen.type === 'commission-confirmation') {
      return { type: 'stop', message: `${target ? `${target}的` : ''}委託需要額外上交確認，已停止販售，請手動核對。` };
    }
    const view = screen.type === 'commission' ? screen.board : null;
    if (state.stage === 'skip') return skip(state, screen, view, now);
    if (state.stage === 'arm' && (screen.choiceListPresent || view?.choices.length)) {
      state.target.sawChoices = true;
      if (view?.choices.length) {
        state.target.choiceSet ??= view.choiceSet;
        state.target.activeChoice ??= view.choices.find(choice => choice.on).key;
      }
    }
    if (state.stage === 'enter' && view) move(state, 'board', now);

    if (state.stage === 'enter') {
      if (screen.type === 'commission') {
        state.observed = null;
        const reason = screen.boardIssue ?? '委託板內容無法辨識';
        return wait(state, now, `等待可辨識的委託板。（${reason}）`, reason);
      }
      const button = screen.type === 'camp' ? screen.commissionEntry : null;
      if (button && stable(state, 'entry', now)) {
        return { type: 'open', button, stage: 'board', message: '開啟拓荒委託。' };
      }
      if (!button) state.observed = null;
      return wait(state, now, '等待營地的拓荒委託入口。', '營地的拓荒委託入口未載入或無法操作');
    }

    if (state.stage === 'close') {
      if (screen.type === 'camp' && stable(state, 'camp', now)) return { type: 'done' };
      if (screen.type !== 'camp') state.observed = null;
      return wait(state, now, '等待確認委託板已關閉並返回營地。', '無法確認委託板已關閉並返回營地');
    }

    const waiting = {
      arm: `等待${target}出現「再點一次」。`,
      pick: `等待遊戲確認${target}的候選裝備。`,
      verify: `已送出${target}，等待同一格蓋章。`,
    }[state.stage];
    const timeout = {
      arm: `${target}未出現「再點一次」確認`,
      pick: `無法核對委託所選裝備（${target}）`,
      verify: `送出${target}後無法確認蓋章`,
    }[state.stage];
    if (!view) {
      state.observed = null;
      const reason = screen.boardIssue ?? '委託板未載入或已離開';
      return wait(state, now, `${waiting ?? '等待可辨識的委託板。'}（${reason}）`, timeout ? `${timeout}（${reason}）` : reason);
    }
    if (!stable(state, view.key, now)) return wait(state, now, waiting ?? '等待委託板畫面穩定。', timeout ?? '委託板畫面未穩定');

    const progress = { completed: view.completed.length, delivered: state.delivered };
    const completed = JSON.stringify(view.completed.map(slot => [slot.id, slot.name]));
    if (state.stage !== 'verify' && state.completed && state.completed !== completed) {
      return { type: 'stop', message: '委託板的已完成格發生變化，已停止販售。', progress };
    }
    const processing = view.slots.find(slot => slot.action === '處理中');
    if (processing) return wait(state, now, `等待${slotLabel(processing)}處理完成。`, `${slotLabel(processing)}仍在處理中`, progress);
    if (state.stage === 'arm' || state.stage === 'pick') {
      const slot = view.slots.find(candidate => candidate.id === state.target.id);
      const changed = { type: 'stop', message: `${changedCandidate}請手動核對${target}。`, progress };
      if (!slot.inspectable || slot.name !== state.target.name || slot.count !== state.target.count ||
          view.slots.some(other => other.id !== slot.id && other.selected)) return changed;
      if (state.stage === 'pick') {
        const chosen = view.choices.find(choice => choice.on);
        if (!chosen || chosen.key !== state.target.choice || view.choiceSet !== state.target.choiceSet) return changed;
        // 同一按鈕只在選中身份確實切換時成立。點擊原本就亮起的 UID 仍需等候重繪。
        if (chosen.button === state.target.choiceButton && chosen.key === state.target.activeChoice) {
          return wait(state, now, waiting, timeout, progress);
        }
      } else {
        if (slot.fingerprint !== state.target.fingerprint) return changed;
        if (state.target.sawChoices && (!view.choices.length || view.choiceSet !== state.target.choiceSet ||
            view.choices.find(choice => choice.on)?.key !== state.target.activeChoice)) return changed;
        if (retry) return { type: 'retry-select', button: retry, message: `委託板更新，重新核對${target}的上交確認。`, progress };
        if (slot.selected && slot.armed && slot.action === '再點一次') {
          const eligible = view.choices.filter(choice => deliveryTiers.has(choice.tier))
            .sort((a, b) => Number(a.tier) - Number(b.tier) || Number(a.affixed) - Number(b.affixed));
          const chosen = eligible[0];
          if (chosen?.affixed) return { type: 'stop', message: `${target}的委託最低品階裝備有詞條，已停止販售，請手動核對。`, progress };
          if (chosen) return { type: 'pick', button: chosen.button, stage: 'pick',
            target: { ...state.target, choice: chosen.key, choiceButton: chosen.button },
            message: `選取${target}可核對的最低品階裝備。`, progress };
          if (view.choices.length || !deliveryTiers.has(slot.tier)) {
            state.skipped.add(slot.id);
            return selectNext(state, view, progress);
          }
        }
      }
      if (!slot.selected || !slot.armed || slot.action !== '再點一次' ||
          !deliveryTiers.has(slot.tier) || now - state.confirmAt <= confirmMs) return wait(state, now, waiting, timeout, progress);
      return { type: 'submit', button: slot.button, stage: 'verify', message: `交付${target}。`, progress };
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
      return wait(state, now, waiting, timeout, progress);
    }

    state.completed = completed;
    const selected = view.slots.find(candidate => candidate.selected);
    if (selected) {
      return { type: 'stop', message: `${slotLabel(selected)}已有待確認的操作，已停止販售。`, progress };
    }
    return selectNext(state, view, progress);
  }

  const commission = Object.freeze({ entrySelector, boardSelector, choiceRowSelector, readBoard, exposed, begin, move,
    watchFirstSelection, checkFirstSelection, useRetry, cancelRetry, blockedControl, next });
  if (typeof module === 'object') module.exports = commission;
  else globalThis.TuohuangCommission = commission;
})();
