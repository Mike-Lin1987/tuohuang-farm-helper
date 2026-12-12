(() => {
  'use strict';

  const tiers = ['綠', '藍', '紫', '金', '紅'];
  const saleCeilings = Object.freeze({ blue: '藍色以下', purple: '紫色以下', gold: '金色以下' });
  const ceilingLimits = { blue: 1, purple: 2, gold: 3 };
  const saleCeiling = value => typeof value === 'string' && Object.hasOwn(saleCeilings, value) ? value : 'blue';
  const requiresRingAudit = config => config.reboot || saleCeiling(config.saleCeiling) !== 'blue';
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

  const merchant = Object.freeze({ saleCeilings, saleCeiling, requiresRingAudit, inventoryCount, inventoryUsage, itemTier,
    isRebootRing, planRebootInventory, sameInventory, planBulk });
  if (typeof module === 'object') module.exports = merchant;
  else globalThis.TuohuangMerchant = merchant;
})();
