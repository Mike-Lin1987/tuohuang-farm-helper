'use strict';

const assert = require('node:assert/strict');
const { join } = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require(process.env.TUOHUANG_PLAYWRIGHT || 'playwright');

const fixture = pathToFileURL(join(__dirname, 'zakum-fixture.html')).href;
const cue = '再點一次就移除這張；想選卡請按「取消移除」';

async function openRemovalHand(page, mode, scenario) {
  await page.addInitScript(challenge => localStorage.setItem('tuohuang-farm-settings', JSON.stringify({
    mode: challenge ? 'challenge-battle' : 'normal', job: '英雄', autoResume: false, movement: 'stationary-no-pickup',
    plans: { 英雄: { opening: '究極突刺', skills: ['無雙劍舞'], removeSkills: ['虎咆哮', '迅捷反擊', '究極突刺', '無雙劍舞'] } },
  })), mode !== 'normal');
  await page.goto(`${fixture}?case=camp`);
  await page.evaluate(({ mode, scenario, cue }) => {
    const { battle } = globalThis.raidFixture;
    const modal = document.querySelector('#modal');
    const events = document.querySelector('#events');
    const log = (event, action) => {
      events.textContent += `選卡回放 ${event.isTrusted ? '手動' : '自動'} ${action}\n`;
    };
    battle({ job: '英雄', hint: mode === 'normal' ? '' : '封印圖騰 1／4', party: mode === 'party' });

    const fallback = scenario === 'fallback';
    const title = fallback ? '本局等級提升！Lv. 4' : '選一個起手技能';
    let choices = fallback ? ['八面神威', '大地震擊'] : ['究極突刺', '無雙劍舞', '虎咆哮'];
    let removing = false;
    let selected = -1;
    let removals = 1;
    let openedAt = 0;
    let selectedAt = 0;
    let residual = false;
    function show() {
      modal.innerHTML = `<div class="ic-dim"><section class="ic-win"><div class="ic-title">${title}</div>` +
        '<div class="ic-hint"></div><div class="ic-row"></div><div class="ic-tools"><button class="ic-btn reroll">重抽（剩 3）</button>' +
        '<button class="ic-btn remove"></button></div></section></div>';
      const hint = modal.querySelector('.ic-hint');
      const row = modal.querySelector('.ic-row');
      const remove = modal.querySelector('.ic-btn.remove');
      function updateMode() {
        remove.classList.toggle('on', removing);
        remove.disabled = !removals;
        remove.textContent = removing ? '取消移除' : `移除一張（剩 ${removals}）`;
        hint.textContent = (selected >= 0 && scenario !== 'highlight-only') || residual ? cue :
          removing ? '點一張不想要的卡：這一局不會再出現，換一張新的' : '';
        row.classList.toggle('banning', removing);
        [...row.children].forEach((card, index) =>
          card.classList.toggle('banpick', (selected === index && scenario !== 'hint-only') || (residual && index === 2)));
      }
      remove.addEventListener('click', event => {
        log(event, removing ? '取消移除' : '進入移除');
        removing = !removing;
        selected = -1;
        openedAt = performance.now();
        if (removing) updateMode();
        else show();
      });
      choices.forEach((name, index) => {
        const card = row.appendChild(document.createElement('button'));
        card.className = 'ic-card active';
        card.dataset.i = index;
        const label = card.appendChild(document.createElement('span'));
        label.className = 'ic-name';
        label.textContent = name;
        card.addEventListener('click', event => {
          if (!removing) {
            log(event, `選擇 ${name}`);
            modal.replaceChildren();
            return;
          }
          if (selected !== index && scenario !== 'legacy') {
            if (performance.now() - openedAt < 600) return log(event, `初選過早 ${name}`);
            log(event, `初選 ${name}`);
            selectedAt = performance.now();
            selected = scenario === 'wrong-target' ? 0 : index;
            if (scenario === 'new-hand') choices = ['究極突刺', '無雙劍舞', '迅捷反擊'];
            if (scenario === 'repaint' || scenario === 'new-hand') return show();
            if (scenario === 'disabled') card.disabled = true;
            if (scenario === 'rejected') {
              removing = false;
              selected = -1;
              updateMode();
              hint.textContent = '這張不能移除，已經取消移除；直接點卡片就是選它';
              return;
            }
            updateMode();
            return;
          }
          if (scenario !== 'legacy' && performance.now() - selectedAt < 300) return log(event, `確認過早 ${name}`);
          log(event, `${scenario === 'legacy' ? '移除' : '確認'} ${name}`);
          if (scenario === 'no-ack') return;
          removing = false;
          selected = -1;
          removals = 0;
          choices[index] = '迅捷反擊';
          residual = scenario === 'residual';
          show();
        });
      });
      updateMode();
    }
    show();
  }, { mode, scenario, cue });
}

async function cardActions(page) {
  const events = await page.locator('#events').textContent();
  return events.split('\n').filter(line => line.startsWith('選卡回放 ')).map(line => line.slice('選卡回放 '.length));
}

async function start(page) {
  await page.locator('#tuohuang-farm-controls').getByRole('button', { name: '接續本場', exact: true }).click();
}

async function withRemovalHand(browser, mode, scenario, check) {
  const page = await browser.newPage({ viewport: { width: 1100, height: 900 } });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  try {
    await openRemovalHand(page, mode, scenario);
    await check(page);
    assert.deepEqual(errors, []);
  } catch (cause) {
    const status = await page.locator('#tuohuang-farm-controls [role=status]').textContent();
    throw new Error(`${mode}/${scenario} 未通過\n${status}\n${(await cardActions(page)).join('\n')}`, { cause });
  } finally {
    await page.close();
  }
}

const waitForAction = (page, action) => page.locator('#events').filter({ hasText: `選卡回放 ${action}` }).waitFor({ timeout: 3800 });
const firstRemoval = ['自動 進入移除', '自動 初選 虎咆哮'];
const confirmed = [...firstRemoval, '自動 確認 虎咆哮'];
const opener = '自動 選擇 究極突刺';

async function verifyRemoval(browser, mode, scenario) {
  await withRemovalHand(browser, mode, scenario, async page => {
    await start(page);
    await waitForAction(page, opener);
    assert.deepEqual(await cardActions(page), [...(scenario === 'legacy' ? ['自動 進入移除', '自動 移除 虎咆哮'] : confirmed), opener]);
  });
}

async function expectNoMoreActions(page, expected) {
  await page.waitForTimeout(1100);
  assert.deepEqual(await cardActions(page), expected);
}

async function verifyManualCases(browser) {
  for (const scenario of ['repaint', 'new-hand', 'wrong-target', 'hint-only', 'highlight-only', 'disabled', 'rejected', 'fallback', 'no-ack', 'residual']) {
    await withRemovalHand(browser, 'normal', scenario, async page => {
      await start(page);
      const expected = scenario === 'fallback' ? ['自動 進入移除', '自動 初選 八面神威'] :
        ['no-ack', 'residual'].includes(scenario) ? confirmed : firstRemoval;
      await waitForAction(page, expected.at(-1));
      await expectNoMoreActions(page, expected);
      if (scenario === 'residual') {
        await page.evaluate(() => {
          document.querySelector('.ic-hint').textContent = '';
          document.querySelector('.ic-card.banpick').classList.remove('banpick');
        });
        await waitForAction(page, opener);
        assert.deepEqual(await cardActions(page), [...expected, opener]);
      }
    });
  }

  await withRemovalHand(browser, 'party', 'already-armed', async page => {
    await page.locator('.ic-btn.remove').click();
    await page.waitForTimeout(650);
    await page.locator('.ic-card').filter({ hasText: '虎咆哮' }).click();
    await start(page);
    await expectNoMoreActions(page, ['手動 進入移除', '手動 初選 虎咆哮']);
  });
  await withRemovalHand(browser, 'normal', 'manual-cancel', async page => {
    await start(page);
    await waitForAction(page, firstRemoval.at(-1));
    await page.locator('.ic-btn.remove').click();
    await expectNoMoreActions(page, [...firstRemoval, '手動 取消移除']);
  });
  for (const mode of ['normal', 'party']) {
    await withRemovalHand(browser, mode, 'f8', async page => {
      await start(page);
      await waitForAction(page, firstRemoval.at(-1));
      await page.keyboard.press('F8');
      await start(page);
      await expectNoMoreActions(page, firstRemoval);
    });
  }
}

async function verify() {
  const browser = await chromium.launch({ executablePath: process.env.TUOHUANG_CHROMIUM || undefined, headless: true,
    args: ['--disable-background-networking'] });
  try {
    for (const mode of ['normal', 'solo', 'party']) {
      if (!process.argv[2] || process.argv[2] === mode) await verifyRemoval(browser, mode, 'confirm');
    }
    if (!process.argv[2]) {
      await verifyRemoval(browser, 'normal', 'legacy');
      await verifyManualCases(browser);
    }
    console.log('Chromium fixture 通過：移除確認、起手順序、舊版單擊與防誤點。');
  } finally {
    await browser.close();
  }
}

verify().catch(error => { console.error(error); process.exitCode = 1; });
