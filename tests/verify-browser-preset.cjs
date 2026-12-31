'use strict';

const assert = require('node:assert/strict');
const { join } = require('node:path');
const { chromium } = require(process.env.TUOHUANG_PLAYWRIGHT || 'playwright');

const origin = 'https://tuohuang-fixture.test';
const panel = page => page.locator('#tuohuang-farm-controls');
const preset = page => panel(page).getByRole('button', { name: '一鍵掛網設定', exact: true });
const presetStatus = page => panel(page).locator('#farm-preset-status');
const autoResume = page => panel(page).getByLabel('自動接續本場');
const game = (page, name) => page.locator('#app').getByRole('button', { name, exact: true });
const events = page => page.locator('#events');
const seed = { job: '暗影神偷', mode: 'normal', difficulty: '困難', map: '水世界', saleCeiling: '2',
  runTimingMode: 'time', runTimingMinutes: 33, movement: 'patrol', stationary: false,
  autoResume: false, continueWhenUnfocused: false, plans: { 暗影神偷: { opening: '迴旋斬', skills: ['迴旋斬'] } },
  untouched: '保留' };
const gameSettings = { mini: 'xl', perf: 'auto', dmgn: '20', fxa: '20', stack: false, mates: false,
  shake: false, mfollow: false, bgrun: true, volume: '70' };

async function openContext(browser, viewport = { width: 1100, height: 1200 }) {
  const context = await browser.newContext({ viewport });
  context.setDefaultTimeout(8000);
  await context.route('**/*', route => {
    const url = new URL(route.request().url());
    const fixturePath = /^\/(?:tests\/browser-fixture\.(?:html|js)|chrome-extension\/[a-z-]+\.js)$/u;
    return url.origin === origin && fixturePath.test(url.pathname)
      ? route.fulfill({ path: join(__dirname, '..', url.pathname.slice(1)) }) : route.abort();
  });
  await context.addInitScript(preferences => {
    if (!localStorage.getItem('tuohuang-farm-settings')) {
      localStorage.setItem('tuohuang-farm-settings', JSON.stringify(preferences));
    }
  }, seed);
  return context;
}

async function open(context, trial, fight = 'opening') {
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto(`${origin}/tests/browser-fixture.html?preset-trial=${trial}&auto-resume-trial=${fight}`);
  return { page, errors };
}

async function launch(page) {
  await game(page, '出發拓荒').click();
  await game(page, '出發').click();
}

const preferences = page => page.evaluate(() => JSON.parse(localStorage.getItem('tuohuang-farm-settings')));
const readGamePreferences = page => page.evaluate(() => JSON.parse(localStorage.getItem('fixture-preset-settings')));
const waitForText = (locator, text) => locator.filter({ hasText: text }).waitFor();

const showConfig = page => panel(page).getByText('職業、技能與關卡', { exact: true }).click();
const applyBuild = page => panel(page).getByRole('button', { name: '套用推薦', exact: true });
const buildStyle = page => panel(page).getByLabel('拳霸流派', { exact: true });
const restoreBuild = page => panel(page).getByRole('button', { name: '還原套用前設定' });
const readBuild = page => panel(page).evaluate(host => {
  const values = selector => [...host.shadowRoot.querySelectorAll(selector)].map(input => input.value);
  return { opening: values('.openers select'), skills: values('#farm-priority select'),
    remove: values('#farm-removal select'), movement: values('#farm-movement')[0] };
});

async function verifyRecommendations(browser) {
  const context = await openContext(browser, { width: 390, height: 480 });
  try {
    const { page, errors } = await open(context, 'normal');
    await showConfig(page);
    const before = await preferences(page);
    const gameBefore = await readGamePreferences(page);
    const original = await readBuild(page);
    const shadow = {
      opening: ['瞬步連擊', '楓幣炸彈', '神偷流派', '震盪爆'],
      skills: ['楓幣炸彈', '神偷流派', '震盪爆', '千閃流派', '瞬步連擊'],
      remove: ['落葉斬', '迴旋斬'], movement: 'stationary-pickup',
    };
    assert.equal(await applyBuild(page).isVisible(), true, '暗影神偷應提供套用推薦');
    await applyBuild(page).click();
    assert.deepEqual(await readBuild(page), shadow);
    assert.match(await panel(page).locator('#farm-build-preview').innerText(), /已套用.*略過 致命暗殺/u);
    assert.match(await panel(page).locator('#farm-summary-detail').innerText(), /原地站樁拾取/u);
    const after = await preferences(page);
    for (const key of Object.keys(before).filter(key => !['plans', 'movement', 'stationary'].includes(key))) {
      assert.deepEqual(after[key], before[key], key);
    }
    assert.equal(after.stationary, true);
    assert.deepEqual(await readGamePreferences(page), gameBefore);
    assert.equal(await panel(page).locator('#stop').isDisabled(), true);
    assert.equal(await restoreBuild(page).isVisible(), true, '應可還原套用前的手動設定');
    await applyBuild(page).click();
    await restoreBuild(page).click();
    assert.deepEqual(await readBuild(page), original, '重複套用相同推薦仍可還原');
    assert.deepEqual((await preferences(page)).plans, before.plans);
    await applyBuild(page).click();
    await page.reload();
    await showConfig(page);
    assert.deepEqual(await readBuild(page), shadow);
    const preview = panel(page).locator('#farm-build-preview');
    assert.match(await preview.innerText(), /使用中/u, '重新載入後要能辨識仍在使用的配法');
    assert.equal(await buildStyle(page).isVisible(), false);
    const job = panel(page).locator('#farm-job');
    await job.selectOption('拳霸');
    assert.equal((await readBuild(page)).movement, 'patrol', '尚未套用推薦的職業保留共用走位');
    assert.equal(await buildStyle(page).isVisible(), true, '拳霸須有可切換的流派');
    const giant = {
      opening: ['閃.連殺', '元氣彈', '巨彈碾壓', '旋風連殺'],
      skills: ['颱風眼', '元氣彈', '巨彈碾壓', '旋風連殺', '閃.連殺'],
      remove: ['衝擊拳', '魔龍降臨'], movement: 'patrol',
    };
    const bounce = {
      opening: ['閃.連殺', '旋風連殺', '颱風眼', '元氣彈'],
      skills: ['彈躍氣彈', '氣彈迴旋', '元氣彈', '鬥神降臨', '鬥神恩惠', '疾風鬥神'],
      remove: ['衝擊拳', '魔龍降臨'], movement: 'stationary-pickup',
    };
    assert.deepEqual(await buildStyle(page).locator('option').allTextContents(), ['巨彈打王', '彈躍續航']);
    await applyBuild(page).click();
    assert.deepEqual(await readBuild(page), giant);
    const beforePreview = await preferences(page);
    assert.equal(beforePreview.stationary, false);
    await buildStyle(page).selectOption({ label: '彈躍續航' });
    assert.match(await preview.innerText(), /預覽.*原地站樁拾取/u);
    assert.deepEqual(await readBuild(page), giant);
    assert.deepEqual(await preferences(page), beforePreview, '下拉預覽不應覆寫設定');
    await applyBuild(page).click();
    assert.deepEqual(await readBuild(page), bounce);
    await restoreBuild(page).click();
    assert.deepEqual(await readBuild(page), giant);
    assert.equal(await buildStyle(page).inputValue(), '巨彈打王');
    await buildStyle(page).selectOption({ label: '彈躍續航' });
    await applyBuild(page).click();
    await page.reload();
    await showConfig(page);
    assert.equal(await buildStyle(page).locator('option:checked').textContent(), '彈躍續航');
    assert.deepEqual(await readBuild(page), bounce);
    await buildStyle(page).selectOption({ label: '巨彈打王' });
    await applyBuild(page).click();
    assert.deepEqual(await readBuild(page), giant);
    assert.deepEqual((await preferences(page)).plans.暗影神偷, after.plans.暗影神偷);
    await job.selectOption('英雄');
    assert.equal(await applyBuild(page).isVisible(), false);
    const movement = panel(page).locator('#farm-movement');
    await movement.selectOption('stationary-no-pickup');
    await job.selectOption('暗影神偷');
    assert.deepEqual(await readBuild(page), shadow);
    await job.selectOption('拳霸');
    assert.deepEqual(await readBuild(page), giant);
    await movement.selectOption('stationary-pickup');
    await job.selectOption('英雄');
    assert.equal(await movement.inputValue(), 'stationary-no-pickup');
    await page.reload();
    await showConfig(page);
    await job.selectOption('拳霸');
    assert.deepEqual(await readBuild(page), { ...giant, movement: 'stationary-pickup' });
    await applyBuild(page).click();
    assert.deepEqual(await readBuild(page), giant);
    await panel(page).locator('#farm-opening-fourth').selectOption('');
    assert.equal(await restoreBuild(page).isVisible(), false, '手動修改後不得還原舊快照');
    assert.match(await preview.innerText(), /預覽/u);
    await panel(page).locator('#farm-opening-fourth').selectOption('旋風連殺');
    assert.deepEqual(await readBuild(page), giant);
    const mode = panel(page).locator('#farm-mode');
    await mode.selectOption('challenge-battle');
    await buildStyle(page).selectOption('彈躍續航');
    assert.match(await panel(page).locator('#farm-build-preview').innerText(), /專用走位/u);
    await applyBuild(page).click();
    assert.deepEqual(await readBuild(page), { ...bounce, movement: 'patrol' }, '挑戰副本不覆寫隱藏的普通走位');
    await mode.selectOption('normal');
    assert.equal(await movement.inputValue(), 'patrol');
    await mode.selectOption('reboot');
    await applyBuild(page).click();
    assert.deepEqual(await readBuild(page), bounce);
    assert.equal(await panel(page).locator('#farm-map').inputValue(), '冒險者修練場3');
    const reboot = await preferences(page);
    assert.equal(reboot.mode, 'reboot');
    assert.equal(reboot.map, before.map);
    assert.equal(reboot.saleCeiling, before.saleCeiling);
    assert.equal(await panel(page).evaluate(host => {
      const box = host.shadowRoot.getElementById('farm-recommendation');
      return box.scrollWidth <= box.clientWidth + 1;
    }), true);
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
}

async function verifyRaidPlanPreferences(browser) {
  const context = await openContext(browser);
  try {
    const { page, errors } = await open(context, 'normal');
    await page.evaluate(() => {
      const key = 'tuohuang-farm-settings';
      const before = JSON.parse(localStorage.getItem(key));
      localStorage.setItem(key, JSON.stringify({ ...before, movementByJob: {
        shared: 'stationary-pickup', 暗影神偷: 'patrol', 箭神: 'stationary-no-pickup',
      }, plans: { ...before.plans, 箭神: { opening: '暴風神射', skills: ['鳳凰'] }, 夜使者: { opening: '三飛閃' } } }));
    });
    await page.reload();
    await showConfig(page);
    const ui = panel(page);
    const mode = ui.locator('#farm-mode');
    const job = ui.locator('#farm-job');
    const original = await preferences(page);
    const before = { ...original, mode: 'raid-cards' };
    await mode.selectOption('raid-cards');
    assert.equal(await ui.getByLabel('配法職業', { exact: true }).count(), 1);
    assert.equal(await job.inputValue(), original.job);
    assert.match(await ui.locator('#farm-raid-help').textContent(), /自行走位/u);
    assert.deepEqual(await preferences(page), before);
    await job.selectOption('箭神');
    assert.deepEqual(await preferences(page), { ...before, raidPlanJob: '箭神' });
    await applyBuild(page).click();
    const archer = (await preferences(page)).plans.箭神;
    assert.notDeepEqual(archer, original.plans.箭神);
    assert.deepEqual(await preferences(page), { ...before, raidPlanJob: '箭神', plans: { ...before.plans, 箭神: archer } });
    await restoreBuild(page).click();
    assert.deepEqual(await preferences(page), { ...before, raidPlanJob: '箭神' });
    await applyBuild(page).click();
    await mode.selectOption('pinkbean-battle');
    assert.equal(await restoreBuild(page).isVisible(), false);
    assert.equal(await job.inputValue(), '箭神');
    assert.match(await ui.locator('#farm-raid-help').textContent(), /進場前.*一個人挑戰/u);
    await job.selectOption('夜使者');
    await applyBuild(page).click();
    const night = (await preferences(page)).plans.夜使者;
    assert.notDeepEqual(night, original.plans.夜使者);
    const expected = { ...original, raidPlanJob: '夜使者', plans: { ...original.plans, 箭神: archer, 夜使者: night } };
    assert.deepEqual(await preferences(page), { ...expected, mode: 'pinkbean-battle' });
    await page.reload();
    await showConfig(page);
    assert.equal(await job.inputValue(), '夜使者');
    assert.equal(await restoreBuild(page).isVisible(), false);
    await mode.selectOption('raid-cards');
    assert.equal(await job.inputValue(), '夜使者');
    for (const value of ['normal', 'reboot']) {
      await mode.selectOption(value);
      assert.equal(await ui.getByLabel('掛機職業', { exact: true }).count(), 1);
      assert.equal(await job.inputValue(), original.job);
      assert.equal((await readBuild(page)).movement, 'patrol');
      assert.equal(await ui.locator('#farm-map').inputValue(), value === 'normal' ? original.map : '冒險者修練場3');
      assert.deepEqual(await preferences(page), { ...expected, mode: value });
    }

    await page.evaluate(() => {
      const key = 'tuohuang-farm-settings';
      const before = JSON.parse(localStorage.getItem(key));
      localStorage.setItem(key, JSON.stringify({ ...before, mode: 'raid-cards', raidPlanJob: '無效職業' }));
    });
    await page.reload();
    await showConfig(page);
    assert.equal(await job.inputValue(), original.job);
    assert.equal((await preferences(page)).raidPlanJob, '無效職業');
    await job.selectOption('箭神');
    await applyBuild(page).click();
    assert.equal(await restoreBuild(page).isVisible(), true);
    const { page: peer, errors: peerErrors } = await open(context, 'normal');
    await showConfig(peer);
    assert.equal(await panel(peer).locator('#farm-job').inputValue(), '箭神');
    await panel(peer).locator('#farm-opening').selectOption('');
    const latest = await preferences(peer);
    await page.bringToFront();
    await restoreBuild(page).waitFor({ state: 'hidden' });
    assert.equal(await ui.locator('#farm-opening').inputValue(), '');
    assert.deepEqual(await preferences(page), latest);
    assert.deepEqual(latest.plans.夜使者, night);
    assert.deepEqual([...errors, ...peerErrors], []);
  } finally {
    await context.close();
  }
  console.log('三王與普通皮卡啾共用配法職業，保留一般／Reboot 設定、合法移轉、套用與還原及跨頁失效');
}

async function verifyBuildHands(browser) {
  for (const [job, style, stationary, expected] of [
    ['箭神', '', true, ['暴風神射', '疾風流派', '極速風暴', '鳳凰', '獵鷹之眼流派', '弱點標記']],
    ['夜使者', '', true, ['三飛閃', '追星流派', '鎖定', '影分身', '守影流派', '替身']],
    ['暗影神偷', '', true, ['瞬步連擊', '楓幣炸彈', '神偷流派', '震盪爆']],
    ['拳霸', '巨彈打王', false, ['閃．連殺', '元氣彈', '巨彈碾壓']],
    ['拳霸', '彈躍續航', true, ['閃．連殺', '旋風連殺', '颱風眼', '元氣彈', '彈躍氣彈']],
  ]) {
    const context = await openContext(browser);
    try {
      const { page, errors } = await open(context, 'normal');
      const ui = panel(page);
      await showConfig(page);
      const jobSelect = ui.locator('#farm-job');
      await jobSelect.selectOption(job);
      if (style) await buildStyle(page).selectOption(style);
      if (job === '箭神' || job === '夜使者') {
        const before = await preferences(page);
        const original = await readBuild(page);
        const preview = ui.locator('#farm-build-preview');
        assert.equal(await buildStyle(page).isVisible(), false);
        assert.match(await preview.textContent(), /預覽.*原地站樁拾取/u);
        assert.equal((await preview.textContent()).includes(expected.slice(0, 4).join(' → ')), true);
        await applyBuild(page).click();
        assert.deepEqual((await readBuild(page)).opening, expected.slice(0, 4));
        await restoreBuild(page).click();
        assert.deepEqual(await readBuild(page), original);
        assert.deepEqual(await preferences(page), before);
      }
      await applyBuild(page).click();
      // 面板停在別的職業時，接續仍須使用副本內角色的技能和走位。
      await jobSelect.selectOption('英雄');
      await ui.locator('#farm-movement').selectOption('stationary-no-pickup');
      await page.goto(`${origin}/tests/browser-fixture.html?job=${encodeURIComponent(job)}&job-cards=battle`);
      assert.equal(await jobSelect.inputValue(), '英雄');
      await ui.getByRole('button', { name: '接續本場', exact: true }).click();
      await waitForText(events(page), '完成推薦配法回放');
      assert.deepEqual((await events(page).textContent()).split('\n').filter(row => row.startsWith('選擇 ')),
        expected.map(skill => '選擇 ' + skill), style || job);
      const active = await page.evaluate(() => JSON.parse(sessionStorage.getItem('tuohuang-battle-v1')).progress.config);
      assert.deepEqual([active.job, active.stationary, active.noPickup], [job, stationary, false]);
      assert.equal(await ui.locator('#farm-apply-build').isDisabled(), true);
      await ui.locator('#stop').click();
      if (style === '巨彈打王') {
        await showConfig(page);
        await jobSelect.selectOption('拳霸');
        await buildStyle(page).selectOption('彈躍續航');
        await applyBuild(page).click();
        await ui.getByRole('button', { name: '接續本場', exact: true }).click();
        const resumed = await page.evaluate(() => JSON.parse(sessionStorage.getItem('tuohuang-battle-v1')).progress.config);
        assert.equal(resumed.plan.thirdOpening, '颱風眼');
        assert.deepEqual([resumed.stationary, resumed.noPickup], [true, false], '同場改流派也要套用對應的走位');
        await ui.locator('#stop').click();
      }
      assert.deepEqual(errors, []);
    } finally {
      await context.close();
    }
  }
}

async function verifyScopedPreset(browser) {
  const context = await openContext(browser);
  try {
    const { page: a, errors: errorsA } = await open(context, 'collapsed');
    const { page: b, errors: errorsB } = await open(context, 'normal');
    const before = await preferences(a);
    await launch(b);
    await b.locator('#modal .ic-card').waitFor();
    await preset(b).waitFor({ state: 'hidden' });
    assert.equal(await autoResume(b).isChecked(), false);

    await a.bringToFront();
    await a.setViewportSize({ width: 390, height: 480 });
    assert.equal(await preset(a).evaluate(button => {
      const { top, bottom } = button.getBoundingClientRect();
      return top >= 0 && bottom <= innerHeight;
    }), true);
    await preset(a).click();
    await waitForText(presetStatus(a), /已套用.*下次.*小地圖/u);
    assert.equal(await a.locator('.u2-scr-settings').count(), 0);
    assert.equal(await game(a, '展開按鈕').isVisible(), true);
    assert.equal(await autoResume(a).isChecked(), true);
    assert.deepEqual(await preferences(a), { ...before, movement: 'stationary-pickup', stationary: true,
      continueWhenUnfocused: true });
    assert.deepEqual(await readGamePreferences(a), gameSettings);
    const applied = (await events(a).textContent()).match(/^設定:[a-z]+=.+$/gmu);
    assert.equal(applied.length, 9);
    assert.doesNotMatch(await events(a).textContent(), /^出發|販售|一鍵賣/mu);

    await preset(a).click();
    await waitForText(presetStatus(a), /已套用.*下次.*小地圖/u);
    assert.deepEqual((await events(a).textContent()).match(/^設定:[a-z]+=.+$/gmu), applied);
    assert.equal(await a.locator('.u2-scr-settings').count(), 0);

    await b.bringToFront();
    await b.waitForTimeout(650);
    assert.equal(await autoResume(b).isChecked(), false);
    assert.doesNotMatch(await events(b).textContent(), /選擇|小地圖:/u);
    await b.reload();
    await b.locator('#modal .ic-card').waitFor();
    await b.waitForTimeout(800);
    assert.equal(await autoResume(b).isChecked(), false);
    assert.doesNotMatch(await events(b).textContent(), /選擇|小地圖:/u);

    await a.bringToFront();
    await a.reload();
    await waitForText(presetStatus(a), /下次.*小地圖/u);
    assert.equal(await autoResume(a).isChecked(), true);
    await a.setViewportSize({ width: 1100, height: 1200 });
    await launch(a);
    await waitForText(events(a), '選擇 迴旋斬');
    await waitForText(presetStatus(a), /小地圖.*已套用/u);
    const bar = a.locator('#hud .ix-minibar');
    const logged = await events(a).textContent();
    assert.match(logged, /選擇 迴旋斬[\s\S]*小地圖:縮小/u);
    assert.deepEqual(logged.match(/^小地圖:(?:縮小|放大)$/gmu), ['小地圖:縮小', '小地圖:縮小']);
    assert.equal(await a.locator('#hud .ix-mini').evaluate(mini => mini.style.transform), 'scale(1.6)');
    assert.equal(await bar.locator('button[data-mz="-1"]').isEnabled(), true);
    assert.equal(await bar.locator('.pop[hidden]').count(), 1);
    assert.deepEqual(await bar.locator('[data-mk].on').evaluateAll(markers => markers.map(marker => marker.dataset.mk)),
      ['equip', 'potion', 'magnet', 'chest']);
    assert.doesNotMatch(logged, /小地圖:(?:potion|chest|coin)=/u);
    await bar.locator('button[data-mf]').click();
    await bar.locator('[data-mk=magnet]').click();
    await a.waitForTimeout(650);
    assert.equal(await bar.locator('[data-mk=magnet].on').count(), 0);
    await a.keyboard.press('F8');
    await a.reload();
    await bar.waitFor();
    await a.waitForTimeout(650);
    assert.equal(await bar.locator('button[data-mz="-1"]').isEnabled(), true);
    assert.equal(await autoResume(a).isChecked(), true);
    await autoResume(a).uncheck();
    assert.equal((await preferences(a)).autoResume, false);
    assert.deepEqual([...errorsA, ...errorsB], []);
  } finally {
    await context.close();
  }
}

async function verifyIncompleteAndManualDialog(browser) {
  const context = await openContext(browser);
  try {
    const { page, errors } = await open(context, 'missing');
    await game(page, '選單').click();
    await page.locator('.u2-scr-menu button[data-id=set]').click();
    const settings = page.locator('.u2-scr-settings');
    await settings.waitFor();
    await settings.locator('button[data-act=mates]').evaluate(toggle => toggle.after(toggle.cloneNode(true)));
    await preset(page).click();
    await waitForText(presetStatus(page), /未套用.*隊友特效.*畫面震動/u);
    assert.equal(await settings.isVisible(), true);
    assert.deepEqual(await readGamePreferences(page), { ...gameSettings, mates: true, shake: true });
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
}

async function verifyCancel(browser, reason) {
  const context = await openContext(browser);
  try {
    const { page, errors } = await open(context, 'slow');
    await preset(page).click();
    assert.equal(await panel(page).locator('#start').isDisabled(), true);
    await waitForText(events(page), '設定:等待載入');
    if (reason === 'F8') await page.keyboard.press('F8');
    else await page.evaluate(() => {
      Object.defineProperty(document, 'hidden', { value: true, configurable: true });
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await waitForText(presetStatus(page), /已取消/u);
    await page.locator('.u2-scr-settings').waitFor();
    assert.equal(await readGamePreferences(page), null);
    assert.equal((await preferences(page)).movement, 'patrol');
    assert.equal(await autoResume(page).isChecked(), false);
    assert.doesNotMatch(await events(page).textContent(), /^出發|小地圖:/mu);
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
}

async function verifyMissingMinimap(browser) {
  const context = await openContext(browser);
  try {
    const { page, errors } = await open(context, 'no-map');
    await preset(page).click();
    await waitForText(presetStatus(page), /已套用.*下次.*小地圖/u);
    await launch(page);
    await waitForText(events(page), '選擇 迴旋斬');
    await waitForText(presetStatus(page), /小地圖.*(?:未套用|未完成)/u);
    assert.doesNotMatch(await events(page).textContent(), /小地圖:/u);
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
}

async function verifyMinimapAfterDelayedOpening(browser) {
  const context = await openContext(browser);
  try {
    const { page, errors } = await open(context, 'late-cards');
    await preset(page).click();
    await waitForText(presetStatus(page), /已套用.*下次.*小地圖/u);
    await launch(page);
    await panel(page).getByRole('button', { name: '接續本場', exact: true }).click();
    await waitForText(presetStatus(page), /等待本場戰鬥畫面/u);
    await page.reload();
    await waitForText(presetStatus(page), /等待本場戰鬥畫面/u);
    const opening = page.locator('#modal button.ic-card');
    await opening.waitFor();
    assert.equal(await opening.isDisabled(), true);
    assert.doesNotMatch(await events(page).textContent(), /小地圖:/u);
    await waitForText(events(page), '選擇 迴旋斬');
    await waitForText(presetStatus(page), /小地圖.*已套用/u);
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
}

async function verify() {
  const browser = await chromium.launch({ executablePath: process.env.TUOHUANG_CHROMIUM || undefined });
  try {
    if (process.argv[2] === 'raid-plan') return await verifyRaidPlanPreferences(browser);
    if (process.argv[2] === 'scoped-preset') return await verifyScopedPreset(browser);
    await verifyRecommendations(browser);
    await verifyBuildHands(browser);
    await verifyRaidPlanPreferences(browser);
    console.log('職業推薦配法與走位、重載、還原、接續與連續選卡通過。');
    if (process.argv[2] === 'recommendations') return;
    await verifyScopedPreset(browser);
    await verifyIncompleteAndManualDialog(browser);
    await verifyCancel(browser, 'F8');
    await verifyCancel(browser, 'hidden');
    await verifyMissingMinimap(browser);
    await verifyMinimapAfterDelayedOpening(browser);
    console.log('Chromium 回放通過，涵蓋指定設定、同源分頁隔離、重載、延遲起手、選卡、小地圖單次、缺項及取消。');
  } finally {
    await browser.close();
  }
}

verify().catch(error => { console.error(error); process.exitCode = 1; });
