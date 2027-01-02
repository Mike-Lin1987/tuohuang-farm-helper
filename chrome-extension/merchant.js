(() => {
  'use strict';

  const tiers = ['綠', '藍', '紫', '金', '紅'];
  const saleCeilings = Object.freeze({ blue: '藍色以下', purple: '紫色以下', gold: '金色以下' });
  const ceilingLimits = { blue: 1, purple: 2, gold: 3 };
  const saleCeiling = value => typeof value === 'string' && Object.hasOwn(saleCeilings, value) ? value : 'blue';
  const requiresRingAudit = (config, commissionSale = false) =>
    config.reboot === true || (commissionSale && saleCeiling(config.saleCeiling) !== 'blue');
  const slotIndex = /^(?:0|[1-9]\d*)$/u;
  const rebootRing = /^reboot\s*[\p{Script=Han}]*(?:之戒|戒指)(?:\s*\+\d+)?$/iu;
  const filters = [
    ['職業', 'button[data-job="all"]', '全部'],
    ['最高等級', 'button[data-lv="all"]', '不限'],
    ['最低等級', 'button[data-lo="all"]', '不限'],
  ];

  function inventoryUsage(shop) {
    const count = shop.querySelector('.u2s-foot .u2s-cnt')?.innerText.trim().match(/^(\d+)\s*\/\s*(\d+)\s*格$/u);
    const used = Number(count?.[1]);
    const capacity = Number(count?.[2]);
    return Number.isSafeInteger(used) && Number.isSafeInteger(capacity) && capacity > 0 && used <= capacity ? { used, capacity } : null;
  }

  const inventoryCount = shop => inventoryUsage(shop)?.used ?? null;
  const validIndex = (index, capacity = Infinity) => slotIndex.test(index) && Number.isSafeInteger(Number(index)) && Number(index) < capacity;

  function itemTier(item) {
    const classes = [...item.classList].filter(name => /^u2-t\d+$/u.test(name));
    return classes.length === 1 && /^u2-t[0-4]$/u.test(classes[0]) ? classes[0].slice(4) : null;
  }

  const isRebootRing = name => rebootRing.test(name);

  function planRebootInventory(panel) {
    const named = (scope, name) => [...(scope?.querySelectorAll('button') ?? [])]
      .find(button => button.innerText.trim() === name);
    const gearTab = panel.querySelector('.u2c-sub button[data-sub="equip"]');
    if (!gearTab) return { type: 'bag', button: named(panel.querySelector('.u2c-tabs'), '背包') };
    if (!gearTab.classList.contains('on')) return { type: 'gear', button: gearTab };

    const grid = panel.querySelector('.u2c-bag[data-keep="bag"]');
    const usage = panel.innerText.match(/已使用\s*(\d+)\s*\/\s*(\d+)\s*格/u);
    const used = Number(usage?.[1]);
    const capacity = Number(usage?.[2]);
    const cells = [...(grid?.querySelectorAll(':scope > button[data-index]') ?? [])];
    const occupied = cells.filter(cell => cell.classList.contains('u2-tier'));
    if (!Number.isSafeInteger(used) || !Number.isSafeInteger(capacity) || capacity <= 0 || used > capacity) return { type: 'stop' };
    if (cells.length !== capacity || occupied.length !== used) {
      return { type: 'all', button: named(panel, '全部') };
    }

    const items = new Map();
    const indexes = cells.map(cell => cell.getAttribute('data-index'));
    if (indexes.some(index => !validIndex(index, capacity)) || new Set(indexes).size !== capacity) return { type: 'stop' };
    let pending;
    for (const cell of occupied) {
      const index = cell.getAttribute('data-index');
      const name = cell.getAttribute('aria-label')?.trim();
      const tier = itemTier(cell);
      if (!name || tier === null) return { type: 'stop' };
      const locked = Boolean(cell.querySelector('.lk[title="已上鎖"]'));
      const ring = isRebootRing(name);
      items.set(index, { name, tier, locked, ring });
      if (ring && !locked) pending ??= { cell, index, name };
    }

    if (!pending) return { type: 'checked', items, button: panel.querySelector('.u2-top button[data-act="close"][aria-label="返回"]') };
    const { cell, index, name } = pending;
    if (!cell.classList.contains('sel')) return { type: 'select', items, index, name, button: cell };
    const detail = panel.querySelector('.u2c-detail');
    const heading = detail?.querySelector('.u2c-ht h2')?.innerText.trim();
    const lock = detail?.querySelector('button[data-act="lock"][data-on="1"]');
    const button = heading === name && lock?.getAttribute('data-index') === index && lock.innerText.trim() === '上鎖' ? lock : null;
    return { type: 'lock', items, index, name, button };
  }

  function sameInventory(before, after, locking) {
    return Boolean(after && before.size === after.size && [...before].every(([index, item]) => {
      const next = after.get(index);
      return next && next.name === item.name && next.tier === item.tier && next.locked === (index === locking || item.locked);
    }));
  }

  function planBulk(panel, checkedItems, requestedCeiling, capacity) {
    const ceiling = saleCeiling(requestedCeiling);
    const limit = ceilingLimits[ceiling];
    const quality = [...panel.querySelectorAll('button[data-tier]')];
    const schemaMatches = quality.length === tiers.length && quality.every((button, index) =>
      button.getAttribute('data-tier') === String(index) && button.innerText.trim() === tiers[index] &&
      ['true', 'false'].includes(button.getAttribute('aria-pressed')));
    if (!schemaMatches) return { type: 'stop', reason: '一鍵賣的品階顯示和已驗證的介面不一致。' };

    const scope = filters.map(([name, selector, label]) => ({ name, label, button: panel.querySelector(selector) }));
    const retention = panel.querySelector('button[data-act="aff"]');
    const includesAffixes = retention?.getAttribute('aria-checked') === 'false';
    if (scope.some(filter => filter.button?.innerText.trim() !== filter.label) ||
        !retention?.innerText.includes('保留有詞條的裝備') ||
        !['true', 'false'].includes(retention.getAttribute('aria-checked'))) {
      return { type: 'stop', reason: '一鍵賣的背包範圍無法辨識。' };
    }

    const candidate = quality.find((button, index) => index > limit && button.getAttribute('aria-pressed') === 'true') ??
      quality.find((button, index) => index <= limit && button.getAttribute('aria-pressed') === 'false') ??
      scope.find(filter => !filter.button.classList.contains('on'))?.button ?? (includesAffixes ? null : retention);
    const submit = panel.querySelector('button.ok[data-act="ok"]');
    const label = submit?.innerText.trim() ?? '';
    const armed = submit?.classList.contains('arm');
    const summary = panel.querySelector('.u2b-sum .c b')?.innerText.trim() ?? '';
    const count = /^(?:\d+|\d{1,3}(?:,\d{3})+)$/u.test(summary) ? Number(summary.replace(/,/g, '')) : null;
    const preview = [...panel.querySelectorAll('button.u2b-slot')];
    const slots = preview.map(item => ({ index: item.getAttribute('data-ix'), uid: item.getAttribute('data-uid'),
      tier: itemTier(item), out: item.classList.contains('out') }));
    const signature = JSON.stringify([ceiling, count, slots.map(item => [item.index, item.uid, item.tier, item.out])
      .sort((a, b) => Number(a[0]) - Number(b[0]))]);
    const fingerprint = JSON.stringify([quality.map(b => b.getAttribute('aria-pressed')),
      scope.map(f => f.button.classList.contains('on')), includesAffixes, label, armed, signature]);
    const stop = reason => ({ type: 'stop', reason, fingerprint });

    if (!submit || armed !== (label === '再按一次確定')) return stop('一鍵賣的確認按鈕無法辨識，已停止販售。');
    if (preview.some(item => item.classList.contains('kept'))) return stop('預覽含手動保留裝備，請手動核對並完成販售。');
    if (armed && candidate) return stop('一鍵賣等待二次確認時篩選已變更，已停止販售。');
    if (candidate) return { type: 'filter', button: candidate, fingerprint };

    if ((limit > 1 && !checkedItems) || slots.some(item => !validIndex(item.index, capacity) || !item.uid?.trim() ||
      item.tier === null || Number(item.tier) > limit) || new Set(slots.map(item => item.index)).size !== slots.length ||
      new Set(slots.map(item => item.uid)).size !== slots.length) {
      return stop('一鍵賣的裝備身分或品階無法核對，已停止販售。');
    }
    if (checkedItems && slots.some(item => {
      const entry = checkedItems.get(item.index);
      return !entry || entry.locked || entry.ring || entry.tier !== item.tier;
    })) return stop('一鍵賣預覽與已核對的背包不符，已停止販售。');

    const effective = slots.filter(item => !item.out);
    const empty = panel.querySelector('.u2b-sum .none');
    if (empty?.innerText.trim() === '沒有符合條件的裝備' && !slots.length && !summary &&
        label === '賣出' && submit.classList.contains('off')) {
      const cancels = [...panel.querySelectorAll('button[data-act="no"]')].filter(button => button.innerText.trim() === '取消');
      return { type: 'empty', button: cancels.length === 1 ? cancels[0] : null, count: 0, fingerprint };
    }
    const buttonCount = label.match(/^賣出\s*(\d+(?:,\d{3})*)\s*件$/u);
    if (empty || !Number.isSafeInteger(count) || count <= 0 || count !== effective.length ||
        submit.disabled || submit.classList.contains('off') || (!armed && Number(buttonCount?.[1].replace(/,/g, '')) !== count)) {
      return stop('一鍵賣實售件數與預覽不符，已停止販售。');
    }

    const needsConfirmation = effective.some(item => Number(item.tier) >= 2);
    if (armed && !needsConfirmation) return stop('確認畫面與預覽品階不符，已停止販售。');
    return { type: armed ? 'armed' : needsConfirmation ? 'arm' : 'sell', button: submit, count, signature, fingerprint };
  }

  function resultNumber(text) {
    if (!/^(?:\d+|\d{1,3}(?:[,，]\d{3})+)$/u.test(text ?? '')) return null;
    const value = Number(text.replace(/[,，]/gu, ''));
    return Number.isSafeInteger(value) ? value : null;
  }

  function readResultReceipt(note) {
    if (!note || note.hidden) return { count: 0, amount: 0 };
    const match = note.textContent.trim().match(/^賣了\s*([\d,，]+)\s*件\s*[,，]\s*得到\s*([\d,，]+)\s*楓幣(?:\s*[,，。・]?\s*背包滿了\s*[:：]\s*還有\s*[\d,，]+\s*件在倉庫)?[。]?$/u);
    const count = resultNumber(match?.[1]);
    const amount = resultNumber(match?.[2]);
    return count > 0 && amount > 0 ? { count, amount } : null;
  }

  const untieredResultClasses = new Set(['ir2-cell', 'ns', 'pk', 'sold']);

  function readResultSlot(cell, index) {
    const image = cell.firstElementChild;
    if (!cell.matches('div.ir2-cell') || cell.dataset.i !== String(index) || !image) return null;
    const hasTier = cell.classList.contains('u2-tier');
    const tier = itemTier(cell);
    if (hasTier && tier === null) return null;
    if (!hasTier && (cell.children.length !== 1 || image.tagName !== 'IMG' || !image.getAttribute('src')?.trim() ||
        cell.textContent.trim() || [...cell.classList].some(name => !untieredResultClasses.has(name)))) return null;
    return { cell, tier: hasTier ? Number(tier) : null, icon: cell.innerHTML, untieredImage: hasTier ? null : image,
      lost: cell.classList.contains('lost'), unavailable: cell.classList.contains('ns'),
      sold: cell.classList.contains('sold'), selected: cell.classList.contains('pk') };
  }

  function readResultEquipment(result) {
    const panes = [...result.querySelectorAll(':scope > .pn.c')];
    if (!panes.length && !result.querySelector('[data-act="sell"], .sell')) return { legacy: true };
    if (panes.length !== 1) return null;
    const [pane] = panes;
    const headings = [...pane.querySelectorAll(':scope > h3')];
    if (headings.length !== 1) return null;
    const [heading] = headings;
    const title = [...heading.childNodes].filter(node => node.nodeType === 3).map(node => node.textContent).join('').trim();
    const counts = [...heading.querySelectorAll(':scope > i')];
    const toggle = heading.querySelector(':scope > button.sl[data-act="sell"]');
    const switches = [...result.querySelectorAll('[data-act="sell"]')];
    const panesForSale = [...pane.querySelectorAll(':scope > .sell')];
    const notes = [...pane.querySelectorAll(':scope > .snote')];
    const [panel] = panesForSale;
    const [note] = notes;
    const open = result.classList.contains('selling');
    if (title !== '裝備' || counts.length !== 1 || switches.length !== Number(Boolean(toggle)) ||
        panesForSale.length > 1 || notes.length > 1 || Boolean(panel) !== Boolean(note) || (toggle && !panel) ||
        (toggle && toggle.textContent.trim() !== (open ? '結束' : '賣出')) || open !== Boolean(panel && !panel.hidden)) return null;
    if (!open && panel && !readResultControls(panel)) return null;

    const grids = [...pane.querySelectorAll(':scope > .grid')];
    const fields = [...(grids[0]?.children ?? [])];
    const empty = pane.querySelector(':scope > .none');
    const countText = counts[0].textContent.trim();
    if (grids.length > 1) return null;
    if (!fields.length) {
      if (!/^(?:0\s*件)?$/u.test(countText) || empty?.textContent.trim() !== '這次沒有帶回裝備' || toggle || open) return null;
    }
    const slots = fields.map(readResultSlot);
    if (slots.some(slot => !slot)) return null;
    if (slots.length) {
      const summary = countText.match(/^([\d,，]+)\s*件(?:\s*[・·]\s*遺失\s*([\d,，]+))?$/u);
      const count = resultNumber(summary?.[1]);
      const lost = summary?.[2] ? resultNumber(summary[2]) : 0;
      if (empty || count === null || lost !== slots.filter(slot => slot.lost).length ||
          (count !== slots.length && count + lost !== slots.length)) return null;
    }
    const untiered = slots.filter(slot => slot.tier === null);
    let untieredState = null;
    if (untiered.some(slot => slot.selected || slot.sold)) untieredState = 'marked';
    else if (untiered.length) untieredState = untiered.every(slot => slot.unavailable) ? 'unavailable' : 'unverified';
    const receipt = readResultReceipt(note);
    return { pane, toggle, panel, note, open, slots, receipt, untieredState };
  }

  function readResultControls(panel) {
    const quality = [...panel.querySelectorAll(':scope > .tq > button[data-tq]')];
    const submitButtons = [...panel.querySelectorAll(':scope > .sg > button[data-act="sellgo"]')];
    const summaries = [...panel.querySelectorAll(':scope > .sg > .sn')];
    const [submit] = submitButtons;
    const [summary] = summaries;
    if (quality.length !== tiers.length || quality.some((button, index) => button.dataset.tq !== String(index) ||
        button.textContent.trim() !== tiers[index] || itemTier(button) !== String(index)) ||
        submitButtons.length !== 1 || summaries.length !== 1) return null;
    return { quality, submit, summary };
  }

  function readResultSelection(view, requestedCeiling) {
    if (view.untieredState && view.untieredState !== 'unavailable') return null;
    const controls = readResultControls(view.panel);
    if (!controls) return null;
    const { quality, submit, summary } = controls;
    const { slots } = view;
    const limit = ceilingLimits[saleCeiling(requestedCeiling)];
    const sellable = slots.filter(slot => slot.tier !== null && !slot.lost && !slot.unavailable && !slot.sold);
    const selected = slots.filter(slot => slot.selected);
    const candidates = sellable.filter(slot => slot.tier <= limit);
    for (const [index, button] of quality.entries()) {
      const group = sellable.filter(slot => slot.tier === index);
      if (button.classList.contains('off') !== (group.length === 0) ||
          button.classList.contains('on') !== (group.length > 0 && group.every(slot => slot.selected))) return null;
    }
    if (selected.some(slot => !candidates.includes(slot))) return null;

    const armed = submit.classList.contains('arm');
    const off = submit.classList.contains('off');
    const label = submit.textContent.trim();
    const priced = summary.querySelector(':scope > b');
    const amountText = priced?.textContent.trim().match(/^\+\s*([\d,，]+)$/u);
    const amount = selected.length ? resultNumber(amountText?.[1]) : 0;
    if (selected.length) {
      const count = resultNumber(label.match(/^賣出\s*([\d,，]+)\s*件$/u)?.[1]);
      if (amount === null || off || (armed ? label !== '再按一次確定' : count !== selected.length)) return null;
      if (amount === 0 && (armed || summary.querySelectorAll('b').length !== 1 ||
          !/^\+\s*0$/u.test(summary.textContent.trim()))) return null;
    } else if (!off || armed || priced || summary.textContent.trim() !== '點格子打勾' || label !== '賣出') return null;

    return { quality, submit, summary, priced, candidates, selected, amount, armed };
  }

  function sameResultEquipment(before, after) {
    return before.pane === after.pane && before.toggle === after.toggle && before.panel === after.panel &&
      before.note === after.note && before.slots.length === after.slots.length && before.slots.every((slot, index) => {
        const other = after.slots[index];
        return slot.cell === other.cell && slot.icon === other.icon && slot.untieredImage === other.untieredImage &&
          slot.tier === other.tier && slot.lost === other.lost;
      });
  }

  const merchant = Object.freeze({ saleCeilings, saleCeiling, requiresRingAudit, inventoryCount, inventoryUsage, itemTier,
    isRebootRing, planRebootInventory, sameInventory, planBulk, readResultEquipment, readResultSelection, sameResultEquipment });
  if (typeof module === 'object') module.exports = merchant;
  else globalThis.TuohuangMerchant = merchant;
})();
