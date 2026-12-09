(() => {
  'use strict';

  const tiers = ['綠', '藍', '紫', '金', '紅'];
  const saleTiers = new Set(['0', '1']);
  const rebootRing = /^reboot\s*[\p{Script=Han}]*(?:之戒|戒指)(?:\s*\+\d+)?$/iu;
  const filters = [
    ['職業', 'button[data-job="all"]', '全部'],
    ['最高等級', 'button[data-lv="all"]', '不限'],
    ['最低等級', 'button[data-lo="all"]', '不限'],
  ];

  function inventoryCount(shop) {
    const count = shop.querySelector('.u2s-foot')?.innerText.match(/(\d+)\s*\/\s*\d+\s*格/u);
    return count ? Number(count[1]) : null;
  }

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
    const cells = [...(grid?.querySelectorAll(':scope > button[data-index]') ?? [])];
    const occupied = cells.filter(cell => cell.classList.contains('u2-tier'));
    if (!usage || cells.length !== Number(usage[2]) || occupied.length !== Number(usage[1])) {
      return { type: 'all', button: named(panel, '全部') };
    }

    const items = new Map();
    const indexes = cells.map(cell => cell.getAttribute('data-index'));
    if (indexes.some(index => !/^\d+$/u.test(index)) || new Set(indexes).size !== Number(usage[2])) return { type: 'stop' };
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

  function planBulk(panel, checkedItems) {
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

    const candidate = quality.find(button => !saleTiers.has(button.getAttribute('data-tier')) && button.getAttribute('aria-pressed') === 'true') ??
      quality.find(button => saleTiers.has(button.getAttribute('data-tier')) && button.getAttribute('aria-pressed') === 'false') ??
      scope.find(filter => !filter.button.classList.contains('on'))?.button ?? (includesAffixes ? null : retention);
    const submit = panel.querySelector('button[data-act="ok"]');
    const countMatch = submit?.innerText.trim().match(/^賣出\s*([\d,]+)\s*件$/u);
    const count = countMatch ? Number(countMatch[1].replace(/,/g, '')) : null;
    const preview = [...panel.querySelectorAll('button.u2b-slot')];
    const fingerprint = JSON.stringify([quality.map(b => b.getAttribute('aria-pressed')), scope.map(f => f.button.classList.contains('on')),
      includesAffixes, count, preview.length]);

    if (candidate) return { type: 'filter', button: candidate, fingerprint };
    const zero = count === 0 || /沒有符合|沒有可賣|沒有可售|(?:賣出|可賣|可售|符合)\s*0\s*件/u.test(panel.innerText);
    if (zero && preview.length === 0) {
      const cancel = [...panel.querySelectorAll('button[data-act="no"]')].find(b => b.innerText.trim() === '取消');
      return { type: 'empty', button: cancel, count: 0, fingerprint };
    }

    const tiersMatch = preview.every(item => saleTiers.has(itemTier(item)));
    if (!count || count !== preview.length || !tiersMatch || submit.disabled) {
      return { type: 'stop', reason: '一鍵賣預覽未能核對為全部綠裝與藍裝。', fingerprint };
    }
    if (checkedItems) {
      const indexes = preview.map(item => item.getAttribute('data-ix'));
      if (new Set(indexes).size !== preview.length || preview.some((item, i) => {
        const entry = checkedItems.get(indexes[i]);
        return !entry || entry.locked || entry.ring || entry.tier !== itemTier(item);
      })) return { type: 'stop', reason: '一鍵賣預覽與已核對的背包不符，已停止販售。', fingerprint };
    }
    return { type: 'sell', button: submit, count, fingerprint };
  }

  const merchant = Object.freeze({ inventoryCount, itemTier, isRebootRing, planRebootInventory, planBulk });
  if (typeof module === 'object') module.exports = merchant;
  else globalThis.TuohuangMerchant = merchant;
})();
