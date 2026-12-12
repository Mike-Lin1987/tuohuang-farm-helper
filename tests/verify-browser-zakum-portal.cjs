'use strict';

const assert = require('node:assert/strict');
const { join } = require('node:path');
const { chromium } = require(process.env.TUOHUANG_PLAYWRIGHT || 'playwright');

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.TUOHUANG_CHROMIUM || undefined });
  try {
    const page = await browser.newPage();
    await page.setContent('<html lang="zh-Hant"><body></body></html>');
    for (const script of ['rules.js', 'zakum.js']) {
      await page.addScriptTag({ path: join(__dirname, '..', 'chrome-extension', script) });
    }
    const results = await page.evaluate(() => {
      const cases = [
        ['小型 DPR1', 820, 620, 1, .67, .59],
        ['寬型 DPR1.25', 1280, 720, 1.25, .67, .59],
        ['1440×900 DPR1.5', 1440, 900, 1.5, .67, .59],
        ['DPR1.5 左側偏移', 1440, 900, 1.5, .31, .74],
        ['DPR1.5 中間偏移', 1440, 900, 1.5, .53, .55],
        ['DPR1.5 副標籌備中', 1440, 900, 1.5, .67, .59, 'pending'],
        ['DPR1.5 相似 NPC', 1440, 900, 1.5, .67, .59, 'npc'],
        ['DPR1.5 兩座同標', 1440, 900, 1.5, .67, .59, 'double'],
        ['DPR1.5 門名近似', 1440, 900, 1.5, .67, .59, 'wrong-title'],
        ['DPR1.5 副標近似', 1440, 900, 1.5, .67, .59, 'wrong-subtitle'],
        ['全 HD DPR2', 1920, 1080, 2, .67, .59],
        ['全 HD 左側入口', 1920, 1080, 1, .16, .31],
        ['高 DPI 窄畫面', 560, 760, 2, .75, .25],
        ['副標籌備中', 1280, 720, 1.75, .18, .69, 'pending'],
        ['畫面無門', 1920, 1080, 2, .67, .59, 'absent'],
        ['高 DPI 有兩座同標', 1920, 1080, 2, .67, .59, 'double'],
        ['一般 DPI 有兩座同標', 820, 620, 1, .67, .59, 'double'],
        ['同色同寬 NPC', 1280, 720, 1.25, .67, .59, 'npc'],
        ['門名正確、副標不同', 1920, 1080, 2, .67, .59, 'wrong-subtitle'],
        ['門名近似、副標正確', 1920, 1080, 2, .67, .59, 'wrong-title'],
      ];
      const cache = {};
      return cases.map(([name, width, height, dpr, px, py, kind]) => {
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(width * dpr);
        canvas.height = Math.round(height * dpr);
        canvas.style.width = `${width}px`;
        canvas.style.height = `${height}px`;
        document.body.replaceChildren(canvas);
        const ctx = canvas.getContext('2d');
        ctx.scale(dpr, dpr);
        ctx.fillStyle = '#795d30';
        ctx.fillRect(0, 0, width, height);
        const scale = Math.max(.5, width / 1400, Math.min(height / Math.min(600, Math.max(420, height)), width / 420));
        ctx.scale(scale, scale);
        ctx.font = '12px "PMingLiU","新細明體","Microsoft JhengHei",sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        function label(x, y, title, subtitle) {
          for (const [offset, text] of [[2, title], [19, subtitle]]) {
            const lineWidth = Math.ceil(ctx.measureText(text).width);
            const left = x / scale - lineWidth / 2 - 2;
            const top = y / scale + offset;
            ctx.fillStyle = 'rgba(0,0,0,.6)';
            ctx.fillRect(left, top, lineWidth + 4, 15);
            ctx.fillRect(left - 1, top + 1, 1, 13);
            ctx.fillRect(left + lineWidth + 4, top + 1, 1, 13);
            ctx.fillStyle = '#ffff00';
            ctx.fillText(text, x / scale, top + 8);
          }
        }
        const x = px * width + .35;
        const y = py * height + .63;
        if (width === 1440) label(width * .30, height * .55, '武器商人', '裝備商店');
        else label(width * .49 + .83, height * .20 + .17, '摩根', '裝備商人');
        label(width * .40 + .21, height * .44 + .42, '任務管理', '領取獎品');
        if (kind !== 'absent') {
          const title = { npc: '商店入口', 'wrong-title': '副本入場' }[kind] ?? '副本入口';
          const subtitle = { npc: '裝備販售', 'wrong-subtitle': '道具副本', pending: '籌備中' }[kind] ?? '組隊副本';
          label(x, y, title, subtitle);
        }
        if (kind === 'double') label(width * .24 + .28, height * .65 + .73, '副本入口', '組隊副本');
        const expected = !kind || kind === 'pending' ? { x, y } : null;
        return { name, expected, result: globalThis.TuohuangZakum.locatePortal(canvas, cache) };
      });
    });
    const failed = [];
    for (const { name, result, expected } of results) {
      if (expected ? !result || Math.hypot(result.x - expected.x, result.y - expected.y) > 6 : result !== null) {
        failed.push({ name, expected, result });
      } else console.log(`炎魔營地門回放 ${name} 通過`);
    }
    assert.deepEqual(failed, []);
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
