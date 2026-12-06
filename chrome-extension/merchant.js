(() => {
  'use strict';

  const tiers = ['綠', '藍', '紫', '金', '紅'];
  const saleTiers = new Set(['0', '1']);
  const filters = [
    ['職業', 'button[data-job="all"]', '全部'],
    ['最高等級', 'button[data-lv="all"]', '不限'],
    ['最低等級', 'button[data-lo="all"]', '不限'],
  ];

  function inventoryCount(shop) {
    const count = shop.querySelector('.u2s-foot')?.innerText.match(/(\d+)\s*\/\s*\d+\s*格/u);
    return count ? Number(count[1]) : null;
  }

  function planBulk(panel) {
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

    const tiersMatch = preview.every(item => {
      const classes = [...item.classList].filter(name => /^u2-t\d+$/u.test(name));
      return classes.length === 1 && saleTiers.has(classes[0].slice(4));
    });
    if (!count || count !== preview.length || !tiersMatch || submit.disabled) {
      return { type: 'stop', reason: '一鍵賣預覽未能核對為全部綠裝與藍裝。', fingerprint };
    }
    return { type: 'sell', button: submit, count, fingerprint };
  }

  const merchant = Object.freeze({ inventoryCount, planBulk });
  if (typeof module === 'object') module.exports = merchant;
  else globalThis.TuohuangMerchant = merchant;
})();
