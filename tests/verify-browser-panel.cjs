'use strict';

const assert = require('node:assert/strict');
const { mkdir } = require('node:fs/promises');
const { join } = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require(process.env.TUOHUANG_PLAYWRIGHT || 'playwright');

const fixture = name => pathToFileURL(join(__dirname, `${name}-fixture.html`)).href;
const ui = page => page.locator('#tuohuang-farm-controls');
const toggle = page => ui(page).locator('#farm-panel-toggle');
const start = page => ui(page).locator('#start');
const stop = page => ui(page).locator('#stop');
const status = page => ui(page).locator('[role=status]');
const events = page => page.locator('#events');
const gameButton = (page, name) => page.locator('#app').getByRole('button', { name, exact: true });
const config = page => ui(page).locator('.config > summary');
const opener = (page, rank) => ui(page).getByLabel(`起手優先技能 ${rank}`, { exact: true });
const compact = page => ui(page).locator('#farm-compact-status');
const storedSettings = page => page.evaluate(() => JSON.parse(localStorage.getItem('tuohuang-farm-settings')));

async function capturePanel(page, name) {
  if (process.env.TUOHUANG_PANEL_SCREENSHOTS !== '1') return;
  const dir = join(__dirname, '../.scratch/panel-v046/dev');
  await mkdir(dir, { recursive: true });
  await ui(page).locator('.control').screenshot({ path: join(dir, name + '.png') });
}

async function usingPage(browser, scenario, { viewport = { width: 1100, height: 950 }, settings = {},
  name = 'browser', query = '', dpr = 1, beforeLoad } = {}) {
  const page = await browser.newPage({ viewport, deviceScaleFactor: dpr });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  try {
    page.setDefaultTimeout(5000);
    await page.addInitScript(preferences => {
      const key = 'tuohuang-farm-settings';
      if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify({ autoResume: false, ...preferences }));
    }, settings);
    if (beforeLoad) await page.addInitScript(beforeLoad);
    await page.goto(`${fixture(name)}?${query}`);
    await scenario(page);
    assert.deepEqual(errors, []);
  } finally {
    await page.close();
  }
}

async function verifyPlans(browser) {
  const old = { opening: '迴旋斬', secondOpening: '致命暗殺', fallback: '舜步連擊 Lv. 2',
    skills: ['自訂優先', '瞬步連擊'], premiumSkills: ['瞬步連擊', '僅紅橙舊技能'], removeSkills: ['落葉斬', '瞬步連擊'] };
  const hero = { opening: '究極突刺', thirdOpening: '', fallback: '反射之盾', skills: ['自訂優先二'] };
  await usingPage(browser, async page => {
    await ui(page).locator('#farm-preset').waitFor();
    assert.equal(await ui(page).evaluate(host => {
      const shadow = host.shadowRoot;
      const checkbox = shadow.getElementById('farm-auto-resume').getBoundingClientRect();
      const preset = shadow.getElementById('farm-preset').getBoundingClientRect();
      return Math.abs((checkbox.top + checkbox.bottom) - (preset.top + preset.bottom)) <= 2;
    }), true, '窄視窗仍能將自動接續和掛網設定放在同一列');
    await capturePanel(page, 'expanded-controls-390x480');
    await config(page).click();
    assert.equal(await opener(page, 3).inputValue(), '瞬步連擊');
    assert.equal(await opener(page, 4).inputValue(), '');
    assert.deepEqual((await storedSettings(page)).plans.暗影神偷, old, '讀取舊配法時原計畫仍保持原樣');
    await ui(page).locator('#farm-opening-migration').filter({ hasText: '起手優先技能 3' }).waitFor();
    assert.equal(await opener(page, 4).locator('option[value="瞬步連擊"]').evaluate(option => option.disabled), true);
    assert.equal(await opener(page, 4).locator('option[value="舜步連擊"]').count(), 0);
    assert.equal(await ui(page).locator('#farm-removal-add option[value="瞬步連擊"]').evaluate(option => option.disabled), true);
    assert.equal(await ui(page).locator('#farm-fallback').count(), 0);
    assert.equal(await ui(page).locator('#farm-premium').count(), 0);
    assert.equal(await opener(page, 4).locator('option[value="僅紅橙舊技能"]').count(), 1);
    await ui(page).locator('.openers').evaluate(group => group.scrollIntoView({ block: 'center' }));
    await capturePanel(page, 'expanded-openers-390x480');

    await opener(page, 4).selectOption('飛刀斬');
    await opener(page, 3).selectOption('');
    const formGeometry = await ui(page).evaluate(host => {
      const shadow = host.shadowRoot;
      const rect = key => shadow.getElementById(key).getBoundingClientRect().toJSON();
      return ['farm-opening', 'farm-opening-second', 'farm-opening-third', 'farm-opening-fourth'].map(rect);
    });
    const [first, second, third, fourth] = formGeometry;
    assert.ok(first.x < second.x && third.x < fourth.x && first.y < third.y);
    assert.equal(first.y, second.y);
    assert.equal(third.y, fourth.y);
    assert.equal(await ui(page).locator('#farm-opening-migration').isVisible(), false);
    const saved = (await storedSettings(page)).plans;
    assert.deepEqual(saved.英雄, hero);
    assert.deepEqual(saved.暗影神偷.skills, old.skills);
    assert.deepEqual(saved.暗影神偷.removeSkills, ['落葉斬']);
    assert.equal(Object.hasOwn(saved.暗影神偷, 'fallback'), false);
    assert.equal(Object.hasOwn(saved.暗影神偷, 'premiumSkills'), false);
    assert.ok((await storedSettings(page)).seen.暗影神偷.includes('僅紅橙舊技能'));

    const job = ui(page).locator('#farm-job');
    await job.selectOption('英雄');
    assert.equal(await opener(page, 3).inputValue(), '');
    assert.equal(await opener(page, 4).inputValue(), '');
    await opener(page, 4).selectOption('反射之盾');
    await page.reload();
    await config(page).click();
    assert.equal(await job.inputValue(), '英雄');
    assert.equal(await opener(page, 4).inputValue(), '反射之盾');
    await job.selectOption('暗影神偷');
    assert.equal(await opener(page, 1).inputValue(), '迴旋斬');
    assert.equal(await opener(page, 2).inputValue(), '致命暗殺');
    assert.equal(await opener(page, 3).inputValue(), '');
    assert.equal(await opener(page, 4).inputValue(), '飛刀斬');
    assert.equal(await opener(page, 4).isVisible(), true);
    await opener(page, 4).selectOption('');
    assert.equal((await storedSettings(page)).plans.暗影神偷.fourthOpening, '');
    const rail = ui(page).locator('.rail');
    const railY = (await rail.boundingBox()).y;
    await ui(page).locator('#farm-preset-status').evaluate(message => {
      message.hidden = false;
      message.textContent = '正在核對掛網設定，已保留其他遊戲選項，異常狀態仍持續顯示。'.repeat(5);
    });
    assert.deepEqual(await ui(page).evaluate(host => {
      const body = host.shadowRoot.getElementById('farm-panel-body');
      const settings = host.shadowRoot.querySelector('.config-scroll');
      return [getComputedStyle(body).overflowY, getComputedStyle(settings).overflowY, body.scrollHeight > body.clientHeight];
    }), ['auto', 'visible', true]);
    await ui(page).locator('#check-for-update').click();
    await ui(page).locator('#update-result').filter({ hasText: '本機更新查詢回覆' }).waitFor();
    assert.ok(await ui(page).evaluate(host => {
      const shadow = host.shadowRoot;
      const scroll = shadow.getElementById('farm-panel-body');
      return scroll.scrollHeight - scroll.clientHeight - scroll.scrollTop <= 2 &&
        shadow.getElementById('update-result').getBoundingClientRect().bottom <= scroll.getBoundingClientRect().bottom;
    }), '窄視窗長狀態下仍可捲到底並看完更新回覆');
    assert.equal((await rail.boundingBox()).y, railY, '內容捲動時操作列不移動');
  }, { viewport: { width: 390, height: 480 }, dpr: 1.25, settings: { plans: { 暗影神偷: old, 英雄: hero } },
    beforeLoad: () => {
      Object.defineProperty(globalThis.chrome, 'runtime', { value: {
        sendMessage: async () => ({ message: '本機更新查詢回覆。'.repeat(8) }),
      } });
    } });
  console.log('四個起手欄、配法保存與遷移，以及窄窗單一捲動、固定操作列和更新回覆通過。');
}

async function verifyCompact(browser) {
  await usingPage(browser, async page => {
    const expanded = await ui(page).boundingBox();
    const point = { x: expanded.x + expanded.width - 24, y: expanded.y + 22 };
    assert.equal(await page.evaluate(({ x, y }) => {
      const target = document.createElement('button');
      target.id = 'covered-game-button';
      target.type = 'button';
      target.textContent = '遊戲按鈕';
      Object.assign(target.style, { position: 'fixed', left: `${x - 10}px`, top: `${y - 10}px`, width: '20px', height: '20px', zIndex: 600 });
      target.addEventListener('click', () => { target.dataset.clicked = '1'; });
      document.getElementById('app').append(target);
      document.body.dataset.forwarded = '0';
      for (const type of ['click', 'pointerdown', 'keydown']) {
        document.addEventListener(type, event => {
          if (event.composedPath()[0]?.id === 'farm-panel-toggle') document.body.dataset.forwarded++;
        });
      }
      return document.elementFromPoint(x, y)?.id;
    }, point), 'tuohuang-farm-controls');
    await toggle(page).click();
    assert.equal(await toggle(page).getAttribute('aria-expanded'), 'false');
    assert.equal(await toggle(page).getAttribute('aria-label'), '還原刷圖助手');
    await toggle(page).getByText('還原', { exact: true }).waitFor();
    assert.ok((await toggle(page).boundingBox()).height >= 32);
    assert.equal(await ui(page).locator('#farm-panel-body').isVisible(), false);
    assert.equal(await start(page).isVisible(), false);
    await page.mouse.click(point.x, point.y);
    assert.equal(await page.locator('#covered-game-button').getAttribute('data-clicked'), '1');
    await page.locator('#covered-game-button').evaluate(node => node.remove());
    const footprint = await ui(page).boundingBox();
    assert.ok(footprint.width <= 185 && footprint.height <= 44, JSON.stringify(footprint));
    assert.notEqual(await page.evaluate(({ x, y }) => document.elementFromPoint(x + 2, y + 2)?.id, footprint),
      'tuohuang-farm-controls', '最小化後按鈕以外的面板間隙仍可點到遊戲');
    await toggle(page).press('Enter');
    assert.equal(await toggle(page).getAttribute('aria-expanded'), 'true');
    await toggle(page).press('Space');
    assert.equal(await toggle(page).getAttribute('aria-expanded'), 'false');
    assert.equal(await page.locator('body').getAttribute('data-forwarded'), '0');
    assert.equal(await events(page).textContent(), '');
    await page.reload();
    assert.equal(await toggle(page).getAttribute('aria-expanded'), 'false');
    assert.equal(await start(page).isVisible(), false);

    await gameButton(page, '出發拓荒').click();
    assert.equal(await start(page).isVisible(), false, '選關時不提供開始');
    await gameButton(page, '出發').click();
    await start(page).filter({ hasText: '接續本場' }).waitFor();
    assert.equal(await stop(page).isVisible(), false, '尚未啟動的手動接續只顯示接續鍵');
    await capturePanel(page, 'compact-resume-320x568');
    await page.evaluate(() => {
      document.addEventListener('click', () => {
        const hud = document.getElementById('hud');
        const fight = [...hud.childNodes];
        const modal = document.getElementById('modal');
        const cards = [...modal.childNodes];
        const camp = document.createElement('button');
        camp.textContent = '出發拓荒';
        camp.addEventListener('click', () => document.body.dataset.falseStart = '1');
        hud.replaceChildren('暗影神偷', camp);
        modal.replaceChildren();
        globalThis.restoreFixtureFight = () => {
          hud.replaceChildren(...fight);
          modal.replaceChildren(...cards);
        };
      }, { capture: true, once: true });
    });
    await start(page).click();
    await start(page).waitFor({ state: 'hidden' });
    await page.waitForTimeout(500);
    assert.equal(await page.locator('body').getAttribute('data-false-start'), null);
    assert.doesNotMatch(await status(page).textContent(), /核對地圖及難度|開啟出發畫面/u);
    await page.evaluate(() => globalThis.restoreFixtureFight());

    await start(page).filter({ hasText: '接續本場' }).click();
    await status(page).filter({ hasText: '等待選定的卡片可以點擊' }).waitFor({ state: 'attached' });
    assert.doesNotMatch(await events(page).textContent(), /^選擇 /mu, '牌在視口外時不點擊');
    const openingCard = page.locator('#modal .ic-card').filter({ hasText: '迴旋斬' });
    const projection = await openingCard.evaluate(card => {
      const before = card.getBoundingClientRect();
      const originallyOutside = before.top >= innerHeight || before.bottom <= 0;
      // 文件末端的留白只提供捲動空間，原牌的排版和點擊機制維持原樣。
      document.body.style.paddingBottom = '50vh';
      card.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'instant' });
      const { x, y, width, height } = card.getBoundingClientRect();
      const hit = document.elementFromPoint(x + width / 2, y + height / 2);
      const centered = Math.abs(y + height / 2 - innerHeight / 2) < 5;
      return { originallyOutside, exposed: card.contains(hit), centered };
    });
    assert.deepEqual(projection, { originallyOutside: true, exposed: true, centered: true });
    await events(page).filter({ hasText: '選擇 迴旋斬' }).waitFor();
    assert.equal(await start(page).isVisible(), false);
    await stop(page).waitFor();
    assert.ok((await ui(page).boundingBox()).height <= 44);
    await toggle(page).click();
    assert.equal(await stop(page).isEnabled(), true);
    await toggle(page).click();
    await stop(page).click();
    assert.match(await status(page).textContent(), /已手動停止/u);
    await start(page).filter({ hasText: '接續本場' }).click();
    await page.keyboard.press('F8');
    assert.match(await status(page).textContent(), /已按 F8 停止/u);
    assert.equal(await toggle(page).getAttribute('aria-expanded'), 'false');
    await page.reload();
    await start(page).filter({ hasText: '接續本場' }).waitFor();
    assert.equal(await stop(page).isVisible(), false, '同一副本重載後保留手動停止');
    assert.equal(await toggle(page).getAttribute('aria-expanded'), 'false');
    assert.equal((await events(page).textContent()).match(/^選擇 迴旋斬$/gmu)?.length, 1, '同一張牌自動點恰一次');
  }, { viewport: { width: 320, height: 568 }, query: 'auto-resume-trial=opening' });
  console.log('營地與選關防誤開、接續時轉場重查、縮放與還原、點擊穿透、停止、F8 及同場重載通過。');
}

async function verifyStorageFailure(browser) {
  await usingPage(browser, async page => {
    await toggle(page).click();
    assert.equal(await toggle(page).getAttribute('aria-expanded'), 'false');
    assert.equal(await config(page).isVisible(), false);
    await toggle(page).click();
    assert.equal(await config(page).isVisible(), true);
    assert.equal(await start(page).isEnabled(), true);
  }, { beforeLoad: () => {
    for (const method of ['getItem', 'setItem']) {
      const original = Storage.prototype[method];
      Storage.prototype[method] = function (key, ...args) {
        if (key === 'tuohuang-farm-panel-minimized') throw new DOMException('fixture storage unavailable', 'SecurityError');
        return original.call(this, key, ...args);
      };
    }
  } });
}

async function verifySpecial(browser) {
  const heroes = { 英雄: { opening: '究極突刺', thirdOpening: '三技', fourthOpening: '四技' } };
  await usingPage(browser, async page => {
    await toggle(page).click();
    assert.equal(await start(page).isVisible(), false);
    await page.evaluate(() => {
      globalThis.challengeFixture.battle('shaolin', { job: '英雄', player: { x: 0, y: 775 } });
      globalThis.raidFixture.cards('選一個起手技能', [{ name: '四技' }, { name: '三技' }]);
    });
    await start(page).filter({ hasText: '接續本場' }).click();
    await events(page).filter({ hasText: '自動 三技' }).waitFor();
    await page.evaluate(() => globalThis.raidFixture.cards('本局等級提升！Lv. 3', [
      { name: '一般技能', level: 'Lv. 2 → 3', tier: 4 },
      { name: '四技', tag: '新技能', level: 'Lv. 1' },
    ]));
    await events(page).filter({ hasText: '自動 四技' }).waitFor();
    assert.equal(await stop(page).isEnabled(), true);
    await page.keyboard.press('F8');
    assert.match(await status(page).textContent(), /已按 F8 停止本場/u);
    await page.evaluate(() => globalThis.raidFixture.reward());
    await compact(page).filter({ hasText: '需手動' }).waitFor();
    assert.equal(await start(page).isVisible(), false);
    await toggle(page).click();
    assert.match(await status(page).textContent(), /請手動處理獎勵與結算/u);
  }, { name: 'challenge', query: 'case=camp', settings: { mode: 'challenge-battle', plans: heroes } });
  console.log('少林寺從最小列接續、第三第四起手、F8 和手動領獎提示通過。');
}

async function verifyOpeningRemoval(browser) {
  await usingPage(browser, async page => {
    await page.evaluate(() => {
      globalThis.challengeFixture.battle('shaolin', { job: '英雄', player: { x: 0, y: 775 } });
      const modal = document.getElementById('modal');
      const output = document.getElementById('events');
      const selected = { name: '楓幣炸彈', tag: '紅色強化' };
      const other = { name: '保留其他牌', tag: '橙色強化' };
      const opening = { name: '究極突刺' };
      const record = message => { output.textContent += message + '\n'; };
      let stage = '原手牌';
      let markedCard = null;
      document.addEventListener('keydown', event => {
        if (stage !== '完成' && !event.isTrusted && /^Arrow/u.test(event.code)) record('誤走位');
      });
      function showHand(options, removing, accept) {
        globalThis.raidFixture.cards('選一個起手技能', options, accept);
        const chooser = modal.querySelector('.ic-win');
        const hint = document.createElement('div');
        hint.className = 'ic-hint';
        const row = document.createElement('div');
        row.className = removing ? 'ic-row banning' : 'ic-row';
        row.append(...chooser.querySelectorAll('.ic-card'));
        const tools = document.createElement('div');
        tools.className = 'ic-tools';
        const control = document.createElement('button');
        control.className = removing ? 'ic-btn remove on' : 'ic-btn remove';
        control.textContent = removing ? '取消移除' : '移除一張（剩 2）';
        tools.append(control);
        chooser.append(hint, row, tools);
        control.addEventListener('click', () => {
          if (stage === '原手牌') {
            stage = '切換中';
            record('開始切換移除模式');
            control.classList.add('on');
            setTimeout(() => {
              row.classList.add('banning');
              control.textContent = '取消移除';
              stage = '可移除';
              record('切換至移除模式');
            }, 850);
          } else if (stage === '無可移除') {
            record('取消空的移除模式');
            stage = '可選起手';
            showHand([other, opening], false, chosen => {
              if (chosen.dataset.log !== opening.name) record('誤選起手');
              else record('完成指定起手');
              stage = '完成';
              modal.replaceChildren();
            });
          } else record('誤切換移除');
        });
      }
      showHand([opening, other, selected], false, chosen => {
        if (chosen.dataset.log !== selected.name) return record('誤點未授權開場技能');
        if (stage === '可移除') {
          // 初選只標記原牌，收到第二次點擊後才換牌。
          markedCard = chosen;
          chosen.classList.add('banpick');
          modal.querySelector('.ic-hint').textContent = '再點一次就移除這張；想選卡請按「取消移除」';
          stage = '待確認';
          record('初選移除別名牌');
          return;
        }
        if (stage !== '待確認' || chosen !== markedCard) return record('誤點未確認的卡片');
        record('完成移除別名牌');
        stage = '無可移除';
        showHand([other, { ...selected, disabled: true }], true, () => record('誤點未授權開場技能'));
      });
    });
    await start(page).filter({ hasText: '接續本場' }).click();
    await events(page).filter({ hasText: '完成指定起手' }).waitFor({ timeout: 9000 });
    const log = await events(page).textContent();
    assert.match(log, /開始切換移除模式[\s\S]*切換至移除模式[\s\S]*初選移除別名牌[\s\S]*完成移除別名牌[\s\S]*取消空的移除模式[\s\S]*完成指定起手/u);
    assert.equal((log.match(/^自動 楓幣炸彈$/gmu) ?? []).length, 2);
    assert.doesNotMatch(log, /誤點|誤走位|誤選|誤切換/u);
  }, { name: 'challenge', query: 'case=camp',
    settings: { mode: 'challenge-battle', plans: { 英雄: { opening: '究極突刺', removeSkills: ['楓葉炸彈'] } } } });
  console.log('開場只對列名的同一張牌進行兩次移除點擊，切換未完成先等候，沒有可移除牌就取消，開場全程未送走位。');
}

async function verifySaleRisk(browser) {
  await usingPage(browser, async page => {
    await toggle(page).click();
    await gameButton(page, '出發拓荒').click();
    await gameButton(page, '出發').click();
    await start(page).filter({ hasText: '接續本場' }).click();
    await compact(page).filter({ hasText: '販售 · 金色以下' }).waitFor({ timeout: 12000 });
    assert.equal(await stop(page).isEnabled(), true);
    await stop(page).click();
    assert.match(await status(page).textContent(), /已手動停止/u);
    const log = await events(page).textContent();
    assert.doesNotMatch(log, /販售帳本|進入二次販售確認/u);
  }, { query: 'quick-rounds=1&sale-trial=blue&start-map=龍之谷',
    settings: { map: '龍之谷', saleCeiling: 'gold' } });
  console.log('最小列顯示實際出售品階上限，停止後沒有送出販售。');
}

async function verify() {
  const browser = await chromium.launch({ executablePath: process.env.TUOHUANG_CHROMIUM || undefined });
  try {
    await verifyPlans(browser);
    await verifyCompact(browser);
    await verifyStorageFailure(browser);
    await verifySpecial(browser);
    await verifyOpeningRemoval(browser);
    await verifySaleRisk(browser);
  } finally {
    await browser.close();
  }
}

verify().catch(error => { console.error(error); process.exitCode = 1; });
