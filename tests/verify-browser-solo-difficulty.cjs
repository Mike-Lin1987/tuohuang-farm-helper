'use strict';

const assert = require('node:assert/strict');
const { join } = require('node:path');
const { after, before, test } = require('node:test');
const { pathToFileURL } = require('node:url');
const { chromium } = require(process.env.TUOHUANG_PLAYWRIGHT || 'playwright');

const fixture = pathToFileURL(join(__dirname, 'challenge-fixture.html')).href + '?case=camp';
const panel = page => page.locator('#tuohuang-farm-controls');
const group = page => panel(page).getByRole('group', { name: '單人難度', exact: true });
const radio = (page, name) => group(page).getByRole('radio', { name, exact: true });
const status = page => panel(page).locator('#farm-run-status');
const seeStatus = (page, hasText) => status(page).filter({ hasText }).waitFor();
const start = page => panel(page).getByRole('button', { name: '開始', exact: true }).click();
const raidModes = ['dragon-battle', 'pinkbean-battle', 'zakum-battle'];
const raids = {
  horntail: { mode: 'dragon-battle', name: '闇黑龍王', job: '拳霸', hint: '打碎一座龍像選路',
    player: { x: -330, y: 1880 }, enemy: { x: -330, y: 1110, type: 'boss' } },
  pinkbean: { mode: 'pinkbean-battle', name: '皮卡啾', job: '英雄', hint: '祭司的儀式　第 1／3 波　剩 7 隻',
    player: { x: 0, y: 700 }, enemy: { x: 0, y: 70, type: 'enemy' } },
  zakum: { mode: 'zakum-battle', name: '殘暴炎魔', job: '英雄', hint: '第 1 關：剩 5 隻　增援還有 3 隻',
    player: { x: -440, y: 2430 }, enemy: { x: 440, y: 2430, type: 'elite' } },
};
const levels = { 普通: '1', 困難: '1.85', 惡夢: '2.35', 地獄: '4', 煉獄: '7' };
let browser;

before(async () => {
  browser = await chromium.launch({
    executablePath: process.env.TUOHUANG_CHROMIUM || undefined,
    args: ['--disable-background-networking'],
  });
});
after(async () => { await browser?.close(); });

async function replay(verify, options = {}) {
  const context = await browser.newContext({ viewport: { width: 1100, height: 830, ...options.viewport } });
  const page = await context.newPage();
  const errors = [];
  page.setDefaultTimeout(2500);
  page.on('pageerror', error => errors.push(error.message));
  try {
    if (options.clock) await page.clock.install();
    await page.addInitScript(settings => {
      const key = 'tuohuang-farm-settings';
      if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify(settings));
    }, { mode: 'normal', difficulty: '煉獄', autoResume: false, ...options.settings });
    await page.goto(fixture);
    await panel(page).waitFor();
    await verify(page);
    assert.deepEqual(errors, []);
  } catch (cause) {
    throw new Error(`${await status(page).textContent() ?? ''}\n${(await actions(page)).join('\n')}`, { cause });
  } finally {
    await context.close();
  }
}

async function selectMode(page, value) {
  const config = panel(page).locator('details.config');
  const summary = config.locator(':scope > summary');
  if (await config.getAttribute('open') === null) await summary.click();
  await panel(page).locator('#farm-mode').selectOption(value);
  await summary.click();
}

function openRoom(page, kind, options = {}) {
  return page.evaluate(({ name, job, levels, previous, title, stage, locked, free, multiplier, changeable, menuDelay, marked }) => {
    raidFixture.room(`${name}・${previous} × ${multiplier ?? levels[previous]}`, job);
    const room = document.querySelector('.crm');
    room.dataset.sologo = '1';
    room.insertAdjacentHTML('afterbegin', `<div class="cv-top"><div class="cv-ttl"><b>單人房間</b>
      <i>今天剩 ${free} 場＋入場券 4</i></div></div>`);
    if (!changeable) return;
    const where = room.querySelector('.cv-where');
    where.innerHTML = `<button class="cv-banner cv-stgbtn" data-act="stage" data-log="換關卡">
      <b>${name}・${previous} × ${multiplier ?? levels[previous]}</b><s>換關卡</s></button>`;
    function showMenu() {
      room.insertAdjacentHTML('beforeend', `<div class="cv-dim" style="position: absolute; inset: 0; background: #0002"></div>
        <aside class="u2p-card cv-sheet on" style="position: relative; background: white">
          <div class="ch"><h2>${title}</h2></div><div class="cb">
            <button class="cv-stg on" data-stg="chosen" data-log="目前王"><span class="tx">${stage || name}<small>建議 Lv. 140</small></span>
              <span class="cv-now">目前</span></button>
            <button class="cv-stg" data-stg="other" data-log="其他王"><span class="tx">其他王<small>建議 Lv. 140</small></span></button>
            <div class="cv-sec">難度</div><div class="u2g-seg">
              ${Object.entries(levels).map(([label, value]) => `<button data-df="${label === previous ? multiplier ?? value : value}" data-log="選${label}"
                class="${label === (marked ?? previous) ? 'on' : ''}" ${label === locked ? 'disabled' : ''}>${label}</button>`).join('')}
            </div>
          </div></aside>`);
      for (const option of room.querySelectorAll('.cv-sheet button[data-df]')) {
        option.addEventListener('click', () => {
          room.querySelector('.cv-sheet').setAttribute('data-pending', option.textContent);
          for (const button of room.querySelectorAll('.cv-sheet button')) button.disabled = true;
          room.querySelector('.cv-go').disabled = true;
          room.querySelector('.cv-sheet .cb').insertAdjacentHTML('beforeend', '<span class="pending-status">換關卡中…</span>');
        });
      }
    }
    where.querySelector('button').addEventListener('click', () => {
      if (menuDelay) setTimeout(showMenu, menuDelay);
      else showMenu();
    });
  }, { ...raids[kind], levels, previous: '普通', title: '換關卡', free: 2, changeable: true, ...options });
}

const actions = async page => (await page.locator('#events').textContent()).trim().split('\n').filter(
  line => line && !/ key(?:down|up) /u.test(line));

async function waitAction(page, expected) {
  await page.waitForFunction(count => document.getElementById('events').textContent.trim().split('\n').filter(
    line => line && !/ key(?:down|up) /u.test(line)).length >= count, expected.length);
  assert.deepEqual(await actions(page), expected);
}

function updateRoom(page, kind, target, options = {}) {
  return page.evaluate(({ name, target, multiplier, replaceDeparture }) => {
    const room = document.querySelector('.crm');
    room.querySelector('.cv-banner > b').textContent = `${name}・${target} × ${multiplier}`;
    const button = room.querySelector('.cv-go');
    button.disabled = false;
    if (replaceDeparture) button.replaceWith(button.cloneNode(true));
  }, { name: raids[kind].name, target, multiplier: levels[target], ...options });
}

function closeSheet(page) {
  return page.locator('.cv-sheet, .cv-dim').evaluateAll(layers => layers.forEach(layer => layer.remove()));
}

function showRoomQuotaAnnouncement(page, free) {
  return page.locator('.crm').evaluate((room, free) => {
    room.insertAdjacentHTML('beforeend', `<div class="cv-bot"><div class="cv-lobby">
      <div class="lb-tx msg"><b>今天還可以通關 ${free} 場</b></div></div></div>`);
  }, free);
}

async function quiet(page, expected) {
  await page.waitForTimeout(420);
  assert.deepEqual(await actions(page), expected);
}

function changeStoredDifficulty(page, raid, target) {
  return page.evaluate(({ raid, target }) => {
    const key = 'tuohuang-farm-settings';
    const saved = JSON.parse(localStorage.getItem(key));
    saved.soloDifficultyByRaid[raid] = target;
    localStorage.setItem(key, JSON.stringify(saved));
  }, { raid, target });
}

function loading(page, kind, target, options = {}) {
  return page.evaluate(({ name, job, target, multiplier }) => {
    const title = target ? `${name}・${target}${multiplier ? ` × ${multiplier}` : ''}` : name;
    document.getElementById('windows').innerHTML = `<div class="crm crm-loadroot"><div class="crm-st">
      <div class="cv-load"><div class="cv-lhead"><div class="cv-banner"><b>${title}</b></div></div>
      <div class="cv-lcards"><div class="pc"><span class="pc-tab">${job}</span><span class="pc-you">你</span></div></div>
      </div></div></div>`;
  }, { ...raids[kind], target, ...options });
}

function battle(page, kind, target, options = {}) {
  return page.evaluate(({ rootKind, name, job, hint, player, enemy, target, multiplier }) => {
    challengeFixture.battle(rootKind, { job, hint, player, entities: [enemy],
      intro: target ? `${name}・${target}${multiplier ? ` × ${multiplier}` : ''}` : name });
  }, { ...raids[kind], rootKind: kind, target, ...options });
}

function result(page, kind, target, options = {}) {
  return page.evaluate(({ name, target, multiplier }) => {
    document.getElementById('hud').replaceChildren();
    document.getElementById('windows').innerHTML = `<div class="u2-scr-result"><div class="ir2 dead">
      <div class="ttl"><b><span>倒下了</span></b><i>${name}・${target} × ${multiplier}</i></div>
      <div class="ft"><div class="gos"><button class="u2-go two lb" data-act="lobby" data-log="回到房間"><b>回到房間</b></button>
      </div></div></div></div>`;
  }, { ...raids[kind], target, multiplier: levels[target], ...options });
}

test('三王的單人難度各自單選與清除，重載也保留一般難度上限', () => replay(async page => {
  assert.equal(await group(page).isVisible(), false);
  const choices = ['普通', '困難', '惡夢', '地獄', '煉獄'];
  const selected = ['惡夢', '地獄', '普通'];
  for (const [index, mode] of raidModes.entries()) {
    await selectMode(page, mode);
    await group(page).waitFor();
    assert.equal(await group(page).getByRole('radio').count(), choices.length);
    for (const name of choices) assert.equal(await radio(page, name).isChecked(), false);
    await radio(page, '困難').check();
    await radio(page, selected[index]).check();
    assert.equal(await radio(page, '困難').isChecked(), false);
    assert.equal(await radio(page, selected[index]).isChecked(), true);
  }
  await page.reload();
  for (const [index, mode] of raidModes.entries()) {
    await selectMode(page, mode);
    assert.equal(await radio(page, selected[index]).isChecked(), true);
  }
  await group(page).getByRole('button', { name: '清除指定', exact: true }).click();
  await page.reload();
  assert.equal(await radio(page, '普通').isChecked(), false);
  await selectMode(page, 'dragon-battle');
  assert.equal(await radio(page, '惡夢').isChecked(), true);
  await selectMode(page, 'pinkbean-battle');
  assert.equal(await radio(page, '地獄').isChecked(), true);
  await selectMode(page, 'raid-cards');
  assert.equal(await group(page).isVisible(), false);
  await selectMode(page, 'normal');
  assert.equal(await panel(page).locator('#farm-difficulty').inputValue(), '煉獄');
  assert.equal(await page.locator('#events').textContent(), '');
}, { viewport: { width: 700, height: 500 } }));

for (const viewport of [{ width: 1100, height: 830 }, { width: 320, height: 651 }]) {
  test(`寬 ${viewport.width}px 時點各難度最後一字只會選中本項`, () => replay(async page => {
    const choices = ['普通', '困難', '惡夢', '地獄', '煉獄'];
    for (const name of choices) {
      const option = radio(page, name);
      await option.scrollIntoViewIfNeeded();
      const point = await option.evaluate(input => {
        const label = input.labels[0];
        const text = [...label.childNodes].find(node => node.nodeType === Node.TEXT_NODE && node.textContent.trim());
        const range = document.createRange();
        const end = text.length;
        range.selectNodeContents(text);
        const textBounds = range.getBoundingClientRect();
        range.setStart(text, end - 1);
        const last = range.getBoundingClientRect();
        const bounds = label.getBoundingClientRect();
        return {
          x: (last.left + last.right) / 2,
          y: (last.top + last.bottom) / 2,
          leftOverhang: bounds.left - textBounds.left,
          rightOverhang: textBounds.right - bounds.right,
          radioWidth: Math.round(input.getBoundingClientRect().width),
        };
      });
      await page.mouse.click(point.x, point.y);
      const checked = await group(page).locator('input[type="radio"]:checked').evaluateAll(inputs => inputs.map(input => input.value));
      assert.deepEqual(checked, [name], `點「${name.at(-1)}」，圓鈕寬 ${point.radioWidth}px，文字右越界 ${Math.round(point.rightOverhang)}px`);
      assert.ok(point.leftOverhang <= 0.5 && point.rightOverhang <= 0.5, `「${name}」文字應完全落在自己的標籤內`);
    }
    assert.equal(await group(page).evaluate(fieldset => fieldset.scrollWidth <= fieldset.clientWidth), true);
    await group(page).getByRole('button', { name: '清除指定', exact: true }).click();
    assert.equal(await group(page).locator('input[type="radio"]:checked').count(), 0);
    assert.deepEqual(await actions(page), []);
  }, { viewport, settings: { mode: 'dragon-battle' } }));
}

test('窄窗較大字的難度標籤可折行，展開龍王記點後仍可捲到職業設定', () => replay(async page => {
  const fit = await group(page).evaluate(fieldset => {
    fieldset.style.fontSize = '18px';
    const labels = [...fieldset.querySelectorAll('label')];
    return {
      rows: new Set(labels.map(label => Math.round(label.getBoundingClientRect().top))).size,
      overflow: fieldset.scrollWidth - fieldset.clientWidth,
    };
  });
  assert.ok(fit.rows > 1);
  assert.equal(fit.overflow, 0);

  const coords = panel(page).locator('#farm-horntail-coordinates > summary');
  await coords.click();
  const anchor = await coords.boundingBox();
  await page.mouse.move(anchor.x + anchor.width / 2, anchor.y + anchor.height / 2);
  await page.mouse.wheel(0, 480);
  await page.waitForFunction(() => {
    const root = document.getElementById('tuohuang-farm-controls').shadowRoot;
    const summary = root.querySelector('.config > summary');
    const bounds = summary.getBoundingClientRect();
    const hit = root.elementFromPoint((bounds.left + bounds.right) / 2, (bounds.top + bounds.bottom) / 2);
    return root.querySelector('.panel-body').scrollTop > 0 && bounds.bottom <= innerHeight && summary.contains(hit);
  });
  const config = panel(page).locator('details.config');
  await config.locator(':scope > summary').click();
  assert.notEqual(await config.getAttribute('open'), null);
}, { viewport: { width: 320, height: 651 }, settings: { mode: 'dragon-battle' } }));

for (const viewport of [{ width: 390, height: 667 }, { width: 962, height: 680 }]) {
  test(`${viewport.width}×${viewport.height} 捲動單人設定時仍看得到頂部操作列`, () => replay(async page => {
    const coords = panel(page).locator('#farm-horntail-coordinates > summary');
    const config = panel(page).locator('details.config');
    const summary = config.locator(':scope > summary');
    await coords.click();
    await summary.click();
    const body = panel(page).locator('.panel-body');
    const before = await body.evaluate(element => ({ top: element.scrollTop, height: element.clientHeight,
      scrollHeight: element.scrollHeight, overflowX: element.scrollWidth - element.clientWidth }));
    assert.ok(before.scrollHeight > before.height, '展開既有設定後有實際可捲動的內容');
    assert.equal(before.overflowX, 0);
    const anchor = await coords.boundingBox();
    const rail = panel(page).locator('.rail');
    const original = await rail.boundingBox();
    await page.mouse.move(anchor.x + anchor.width / 2, anchor.y + anchor.height / 2);
    await page.mouse.wheel(0, 540);
    await page.waitForFunction(top => document.getElementById('tuohuang-farm-controls').shadowRoot
      .querySelector('.panel-body').scrollTop > top, before.top);
    await summary.scrollIntoViewIfNeeded();
    await page.waitForFunction(() => {
      const root = document.getElementById('tuohuang-farm-controls').shadowRoot;
      const summary = root.querySelector('.config > summary');
      const bounds = summary.getBoundingClientRect();
      const hit = root.elementFromPoint((bounds.left + bounds.right) / 2, (bounds.top + bounds.bottom) / 2);
      return root.querySelector('.panel-body').scrollTop > 0 && summary.contains(hit);
    });
    const current = await rail.boundingBox();
    assert.ok(Math.abs(current.y - original.y) <= 1, '捲動後操作列仍在原本的位置');
    assert.equal(await panel(page).locator('.control').evaluate(control => control.scrollTop), 0);
    await summary.click();
    assert.equal(await config.getAttribute('open'), null);
  }, { viewport, settings: { mode: 'dragon-battle' } }));
}

test('單人模式放大成 18px 時，戰鬥中的停止與最小化都在面板範圍內', () => replay(async page => {
  await panel(page).locator('.control').evaluate(control => { control.style.fontSize = '18px'; });
  await battle(page, 'horntail', null);
  await panel(page).getByRole('button', { name: '自動戰鬥中', exact: true }).waitFor();
  const outOfBounds = await panel(page).locator('.control').evaluate(control => {
    const rail = control.querySelector('.rail').getBoundingClientRect();
    return ['#start', '#stop', '#farm-panel-toggle'].filter(selector => {
      const button = control.querySelector(selector).getBoundingClientRect();
      return button.left < rail.left || button.right > rail.right || button.top < rail.top || button.bottom > rail.bottom;
    });
  });
  assert.deepEqual(outOfBounds, []);
  await panel(page).getByRole('button', { name: '停止 F8', exact: true }).click();
  await seeStatus(page, '已停止');
  await panel(page).getByRole('button', { name: '最小化刷圖助手', exact: true }).click();
  assert.equal(await panel(page).getByRole('button', { name: '還原刷圖助手', exact: true }).isVisible(), true);
}, { viewport: { width: 390, height: 667 }, settings: { mode: 'dragon-battle', autoResume: true } }));

test('龍王只點同房選單的指定難度，標題先更新或遮罩仍在時等待，改讀重繪後的出發鈕', () => replay(async page => {
  await radio(page, '惡夢').check();
  await openRoom(page, 'horntail');
  await page.waitForTimeout(400);
  assert.deepEqual(await actions(page), []);
  await start(page);
  const switching = ['自動 換關卡', '自動 選惡夢'];
  await waitAction(page, switching);
  await updateRoom(page, 'horntail', '惡夢', { replaceDeparture: true });
  await quiet(page, switching);
  await page.locator('.cv-sheet').evaluate(sheet => {
    sheet.classList.remove('on');
    sheet.style.opacity = 0;
  });
  await quiet(page, switching);
  await page.locator('.cv-sheet').evaluate(sheet => sheet.remove());
  await page.waitForTimeout(450);
  assert.deepEqual(await actions(page), switching);
  await page.locator('.cv-dim').evaluate(dim => dim.remove());
  await waitAction(page, [...switching, '自動 出發']);
  await seeStatus(page, '0/1 場 · 惡夢 × 2.35');
}, { settings: { mode: 'dragon-battle' } }));

test('皮卡啾地獄批次在相同難度直接出發，回到普通房會切回並於末場停止', () => replay(async page => {
  const kind = 'pinkbean';
  await radio(page, '地獄').check();
  const rounds = panel(page).getByRole('spinbutton', { name: '單人場次' });
  await rounds.fill('2');
  await rounds.press('Tab');
  await openRoom(page, kind, { previous: '地獄' });
  await seeStatus(page, '將代按遊戲「出發」');
  await start(page);
  let expected = ['自動 出發'];
  await waitAction(page, expected);
  await seeStatus(page, '0/2 場');
  assert.equal(await radio(page, '困難').isDisabled(), true);
  await changeStoredDifficulty(page, kind, '煉獄');
  await loading(page, kind, '地獄');
  await seeStatus(page, '已按「出發」，正在讀取');
  await battle(page, kind, '地獄', { multiplier: '4.0' });
  await seeStatus(page, '1/2 場 · 地獄 × 4');
  await seeStatus(page, '地獄皮卡啾 · 英雄');
  await result(page, kind, '地獄');
  expected.push('自動 回到房間');
  await waitAction(page, expected);
  await openRoom(page, kind);
  expected.push('自動 換關卡', '自動 選地獄');
  await waitAction(page, expected);
  await updateRoom(page, kind, '地獄');
  await closeSheet(page);
  expected.push('自動 出發');
  await waitAction(page, expected);
  await battle(page, kind, null);
  await seeStatus(page, '2/2 場 · 地獄 × 4');
  await result(page, kind, '地獄');
  await seeStatus(page, '已達指定場次');
  assert.deepEqual(await actions(page), expected);
}, { settings: { mode: 'pinkbean-battle' } }));

for (const [kind, target] of [['horntail', '困難'], ['pinkbean', '惡夢'], ['zakum', '煉獄']]) {
  const raid = raids[kind];
  test(`${raid.name}本人手動出發到指定${target}只接手這一場`, () => replay(async page => {
    await radio(page, target).check();
    await openRoom(page, kind, { previous: target });
    await page.locator('.cv-go').click();
    await loading(page, kind, target);
    await seeStatus(page, '正在讀取');
    await battle(page, kind, target);
    await page.locator('#events').filter({ hasText: '自動 keydown Arrow' }).waitFor({ timeout: 4200 });
    await result(page, kind, target);
    await seeStatus(page, '手動處理獎勵與結算');
    assert.deepEqual(await actions(page), ['手動 出發']);
  }, { settings: { mode: raid.mode, autoResume: true } }));
}

test('面板原先顯示普通而偏好已變地獄時，第一次開始只提示重新核對', () => replay(async page => {
  await radio(page, '普通').check();
  await openRoom(page, 'pinkbean');
  await seeStatus(page, '將代按遊戲「出發」');
  await changeStoredDifficulty(page, 'pinkbean', '地獄');
  await start(page);
  await seeStatus(page, '請核對面板再按「開始」');
  assert.equal(await radio(page, '地獄').isChecked(), true);
  await quiet(page, []);
  await start(page);
  await waitAction(page, ['自動 換關卡', '自動 選地獄']);
}, { settings: { mode: 'pinkbean-battle' } }));

for (const target of ['惡夢', '']) {
  test(`皮卡啾批次${target || '未指定'}時，另一分頁改難度直到本批結束才更新面板`, () => replay(async page => {
    const kind = 'pinkbean';
    if (target) await radio(page, target).check();
    await openRoom(page, kind);
    await seeStatus(page, target ? '核對並切到' : '將代按遊戲「出發」');
    const other = await page.context().newPage();
    try {
      await other.goto(fixture);
      await group(other).waitFor();
      await page.bringToFront();
      await start(page);
      const expected = target ? ['自動 換關卡', '自動 選惡夢'] : ['自動 出發'];
      await waitAction(page, expected);
      await page.evaluate(() => {
        window.sawSharedHellDifficulty = false;
        window.addEventListener('storage', event => {
          if (event.key === 'tuohuang-farm-settings' &&
              JSON.parse(event.newValue)?.soloDifficultyByRaid?.pinkbean === '地獄') window.sawSharedHellDifficulty = true;
        });
      });
      await other.bringToFront();
      await radio(other, '地獄').check();
      await page.bringToFront();
      await page.waitForFunction(() => window.sawSharedHellDifficulty);

      const chosen = group(page).locator('input[type="radio"]:checked');
      const summary = panel(page).locator('#farm-summary');
      const hint = panel(page).locator('#farm-solo-difficulty-help');
      assert.deepEqual(await chosen.evaluateAll(radios => radios.map(input => input.value)), target ? [target] : []);
      assert.match(await summary.textContent(), target ? /惡夢/u : /普通皮卡啾/u);
      assert.doesNotMatch(await hint.textContent(), /地獄/u);
      assert.equal(await radio(page, '地獄').isDisabled(), true);
      if (target) {
        await updateRoom(page, kind, target);
        await closeSheet(page);
        expected.push('自動 出發');
        await waitAction(page, expected);
        await battle(page, kind, target);
        await seeStatus(page, '1/1 場');
        await result(page, kind, target);
        await seeStatus(page, '已達指定場次');
      } else {
        await page.keyboard.press('F8');
        await seeStatus(page, '已按 F8 停止');
      }
      assert.equal(await radio(page, '地獄').isChecked(), true);
      assert.equal(await radio(page, '地獄').isDisabled(), false);
      assert.match(await summary.textContent(), /地獄/u);
      assert.deepEqual(await actions(page), expected);
    } finally {
      await other.close();
    }
  }, { settings: { mode: 'pinkbean-battle' } }));
}

test('另一分頁改刷圖模式仍可取消等待中的單人批次', () => replay(async page => {
  const kind = 'pinkbean';
  await radio(page, '惡夢').check();
  await openRoom(page, kind);
  await seeStatus(page, '核對並切到');
  const other = await page.context().newPage();
  try {
    await other.goto(fixture);
    await group(other).waitFor();
    await page.bringToFront();
    await start(page);
    const expected = ['自動 換關卡', '自動 選惡夢'];
    await waitAction(page, expected);
    await other.bringToFront();
    await selectMode(other, 'raid-cards');
    await page.bringToFront();
    await page.waitForFunction(() => !document.getElementById('tuohuang-farm-controls').shadowRoot
      .getElementById('farm-solo-difficulty').disabled);
    await updateRoom(page, kind, '惡夢');
    await closeSheet(page);
    await quiet(page, expected);
  } finally {
    await other.close();
  }
}, { settings: { mode: 'pinkbean-battle' } }));

for (const [name, room, message, expected] of [
  ['沒有換關卡按鈕', { changeable: false }, '無法使用「換關卡」', []],
  ['跳出其他選單', { title: '換戰鬥道具' }, '不是可核對的「換關卡」選單', ['自動 換關卡']],
  ['選單目前選的是其他王', { stage: '皮卡啾' }, '無法核對此王', ['自動 換關卡']],
  ['選單標記的原難度與房間不符', { marked: '困難' }, '無法核對此王', ['自動 換關卡']],
  ['指定難度未解鎖', { locked: '煉獄' }, '未解鎖或目前無法操作', ['自動 換關卡']],
  ['沒有免費場次', { free: 0 }, '今天免費場次已用完', []],
]) {
  test(`炎魔指定煉獄，${name}即停止出發`, () => replay(async page => {
    await radio(page, '煉獄').check();
    await openRoom(page, 'zakum', room);
    await seeStatus(page, /按助手「開始」|今天免費場次已用完/u);
    await start(page);
    await seeStatus(page, message);
    await quiet(page, expected);
  }, { settings: { mode: 'zakum-battle' } }));
}

for (const [description, interrupt, message] of [
  ['玩家按 F8', async page => page.keyboard.press('F8'), '已按 F8 停止'],
  ['玩家按 Escape', async page => page.keyboard.press('Escape'), '已取消過場'],
  ['同王同職換成新房間根節點', async page => page.locator('.crm').evaluate(room => room.replaceWith(room.cloneNode(true))), '單人房間已更換'],
  ['遊戲出發不再標示一個人挑戰', async page => page.locator('.cv-go > small').evaluate(node => {
    node.textContent = '組隊挑戰';
  }), '出發狀態已變更'],
  ['本人標記換掉', async page => page.locator('.cv-cards .me').evaluate(card => { card.dataset.who = 'a-different-player'; }), '無法核對房間本人身分'],
  ['本人職業換掉', async page => page.locator('.cv-cards .pc-tab').evaluate(tab => { tab.textContent = '夜使者'; }), '房間本人職業已變更'],
  ['遊戲彈出用券確認', async page => page.locator('#modal').evaluate(modal => {
    modal.innerHTML = '<div role="alertdialog">要使用 1 張入場券嗎？<button data-log="確定">確定</button></div>';
  }), '遊戲要求使用或購買入場券'],
  ['房名先更新再出錯', async page => page.locator('.cv-sheet .cb').evaluate(body =>
    body.insertAdjacentHTML('beforeend', '<div class="cv-err">無法換關</div>')), '遊戲回報換難度失敗'],
]) {
  test(`換難度等待期間${description}，回應晚到也不出發或重點`, () => replay(async page => {
    const kind = 'horntail';
    await radio(page, '困難').check();
    await openRoom(page, kind);
    await seeStatus(page, '核對並切到');
    await start(page);
    const expected = ['自動 換關卡', '自動 選困難'];
    await waitAction(page, expected);
    if (description === '房名先更新再出錯') await updateRoom(page, kind, '困難');
    await interrupt(page);
    await seeStatus(page, message);
    await updateRoom(page, kind, '困難');
    await closeSheet(page);
    await quiet(page, expected);
  }, { settings: { mode: 'dragon-battle' } }));
}

for (const stop of ['F8', '等待逾時']) {
  test(`等候開啟時${stop}，晚到的選單零點擊`, () => replay(async page => {
    await radio(page, '煉獄').check();
    await openRoom(page, 'zakum', { menuDelay: stop === 'F8' ? 1100 : 5500 });
    await seeStatus(page, '核對並切到');
    await start(page);
    const expected = ['自動 換關卡'];
    await waitAction(page, expected);
    if (stop === 'F8') await page.keyboard.press('F8');
    await status(page).filter({ hasText: stop === 'F8' ? '已按 F8 停止' : '等待確認換難度逾時' }).waitFor({ timeout: 7500 });
    await page.locator('.cv-sheet').waitFor({ timeout: 7500 });
    await quiet(page, expected);
  }, { settings: { mode: 'zakum-battle' } }));
}

test('等待難度選單時原生出發鈕失效，不點難度或出發', () => replay(async page => {
  await radio(page, '困難').check();
  await openRoom(page, 'horntail', { menuDelay: 680 });
  await seeStatus(page, '核對並切到');
  await start(page);
  await waitAction(page, ['自動 換關卡']);
  await page.locator('.cv-go').evaluate(button => { button.disabled = true; });
  await page.locator('.cv-sheet').waitFor();
  await seeStatus(page, '出發狀態已變更');
  await quiet(page, ['自動 換關卡']);
}, { settings: { mode: 'dragon-battle' } }));

for (const [name, target, multiplier] of [['其他難度', '惡夢', '2.35'], ['同名不同倍率', '地獄', '8']]) {
  test(`遊戲回報${name}就停止，不能降級或重試`, () => replay(async page => {
    await radio(page, '地獄').check();
    await openRoom(page, 'pinkbean');
    await seeStatus(page, '核對並切到');
    await start(page);
    const expected = ['自動 換關卡', '自動 選地獄'];
    await waitAction(page, expected);
    await updateRoom(page, 'pinkbean', target, { multiplier });
    await closeSheet(page);
    await seeStatus(page, '房間套用的難度或倍率與指定不符');
    await quiet(page, expected);
  }, { settings: { mode: 'pinkbean-battle' } }));
}

test('換難度沒有回應時等待逾時，成功畫面晚到也不代出發', () => replay(async page => {
  await radio(page, '煉獄').check();
  await openRoom(page, 'zakum');
  await seeStatus(page, '核對並切到');
  await start(page);
  const expected = ['自動 換關卡', '自動 選煉獄'];
  await waitAction(page, expected);
  // 畫面仍停在原生換關卡中，快轉等候時間及不中斷的回應先後順序。
  await page.evaluate(() => {
    const actual = performance.now.bind(performance);
    performance.now = () => actual() + 22_000;
  });
  await seeStatus(page, '等待確認換難度逾時');
  await updateRoom(page, 'zakum', '煉獄');
  await closeSheet(page);
  await quiet(page, expected);
}, { settings: { mode: 'zakum-battle' } }));

for (const [name, contradict, message] of [
  ['讀取顯示其他難度', page => loading(page, 'horntail', '困難'), '讀取難度或倍率不符'],
  ['讀取顯示其他職業', page => loading(page, 'horntail', '惡夢', { job: '英雄' }), '職業資訊矛盾'],
  ['片頭顯示其他王', page => battle(page, 'pinkbean', '惡夢'), '戰鬥副本不符'],
  ['片頭顯示同名不同倍率', page => battle(page, 'horntail', '惡夢', { multiplier: '8' }), '戰鬥難度或倍率不符'],
]) {
  test(`龍王指定惡夢直接出發後，${name}時停止並維持零場`, () => replay(async page => {
    await radio(page, '惡夢').check();
    await openRoom(page, 'horntail', { previous: '惡夢' });
    await seeStatus(page, '將代按遊戲「出發」');
    await start(page);
    const expected = ['自動 出發'];
    await waitAction(page, expected);
    await contradict(page);
    await seeStatus(page, message);
    await seeStatus(page, '0/1 場');
    await quiet(page, expected);
    assert.doesNotMatch(await page.locator('#events').textContent(), /自動 keydown Arrow/u);
  }, { settings: { mode: 'dragon-battle' } }));
}

test('已進場的指定惡夢在結算出現同名不同倍率時不回房', () => replay(async page => {
  await radio(page, '惡夢').check();
  const rounds = panel(page).getByRole('spinbutton', { name: '單人場次' });
  await rounds.fill('2');
  await rounds.press('Tab');
  await openRoom(page, 'horntail', { previous: '惡夢' });
  await seeStatus(page, '將代按遊戲「出發」');
  await start(page);
  await waitAction(page, ['自動 出發']);
  await battle(page, 'horntail', '惡夢');
  await seeStatus(page, '1/2 場');
  await result(page, 'horntail', '惡夢', { multiplier: '8' });
  await seeStatus(page, '結算副本或難度不符');
  await quiet(page, ['自動 出發']);
}, { settings: { mode: 'dragon-battle' } }));

test('指定非普通可在同難度場內接續，有相反難度時不允許走位', () => replay(async page => {
  const kind = 'pinkbean';
  await radio(page, '困難').check();
  await battle(page, kind, '困難');
  const confirm = panel(page).getByRole('button', { name: '確認本場職業', exact: true });
  await page.locator('#events').filter({ hasText: '自動 keydown Arrow' }).waitFor({ timeout: 4200 });
  assert.equal(await confirm.isVisible(), false);
  await page.keyboard.press('F8');
  await page.evaluate(() => raidFixture.camp());
  await seeStatus(page, '進入皮卡啾的單人房');
  const previous = (await page.locator('#events').textContent()).match(/自動 keydown Arrow/gu)?.length;
  await battle(page, kind, '普通');
  await seeStatus(page, '本場難度或倍率與指定不符');
  assert.equal(await confirm.isVisible(), false);
  await quiet(page, []);
  assert.equal((await page.locator('#events').textContent()).match(/自動 keydown Arrow/gu)?.length, previous);
}, { settings: { mode: 'pinkbean-battle', autoResume: true } }));

for (const stage of ['換關卡前', '按難度前', '出發前']) {
  test(`回房額度於${stage}不足，不執行下一個難度或出發操作`, () => replay(async page => {
    const kind = 'pinkbean';
    const target = '困難';
    await radio(page, target).check();
    const rounds = panel(page).getByRole('spinbutton', { name: '單人場次' });
    await rounds.fill('2');
    await rounds.press('Tab');
    await openRoom(page, kind, { previous: target, free: 1 });
    await seeStatus(page, '將代按遊戲「出發」');
    await start(page);
    await waitAction(page, ['自動 出發']);
    await battle(page, kind, target);
    await seeStatus(page, '1/2 場');
    await result(page, kind, target);
    const expected = ['自動 出發', '自動 回到房間'];
    await waitAction(page, expected);
    await page.clock.pauseAt(await page.evaluate(() => Date.now() + 400));
    await openRoom(page, kind, { free: 1 });
    const badge = page.locator('.cv-top .cv-ttl > i');
    if (stage !== '換關卡前') await badge.evaluate(node => { node.textContent = '單人房間'; });
    await page.clock.runFor(1490);
    assert.deepEqual(await actions(page), expected);
    if (stage !== '換關卡前') {
      await showRoomQuotaAnnouncement(page, 1);
      await page.clock.runFor(1170);
      assert.deepEqual(await actions(page), expected);
      await page.clock.runFor(1690);
      for (let tick = 0; tick < 9 && (await actions(page)).length === expected.length; tick++) {
        await page.clock.runFor(130);
      }
      expected.push('自動 換關卡');
      assert.deepEqual(await actions(page), expected);
      if (stage === '出發前') {
        await page.clock.runFor(130);
        expected.push('自動 選困難');
        assert.deepEqual(await actions(page), expected);
        await updateRoom(page, kind, target);
        await closeSheet(page);
      }
    }
    await badge.evaluate(node => { node.textContent = '今天還可以通關 0 場'; });
    await page.clock.runFor(390);
    await seeStatus(page, '今天免費場次已用完');
    await seeStatus(page, '1/2 場');
    assert.deepEqual(await actions(page), expected);
  }, { clock: true, settings: { mode: 'pinkbean-battle' } }));
}

test('指定難度的最後免費場成功後留在結算，模擬回房也不開換關卡', () => replay(async page => {
  const kind = 'horntail';
  const target = '困難';
  await radio(page, target).check();
  const rounds = panel(page).getByRole('spinbutton', { name: '單人場次' });
  await rounds.fill('2');
  await rounds.press('Tab');
  await openRoom(page, kind, { previous: target, free: 1 });
  await seeStatus(page, '將代按遊戲「出發」');
  await start(page);
  await waitAction(page, ['自動 出發']);
  await battle(page, kind, target);
  await seeStatus(page, '1/2 場');
  await page.clock.pauseAt(await page.evaluate(() => Date.now() + 400));
  await result(page, kind, target);
  await page.locator('.ir2').evaluate(screen => {
    screen.classList.replace('dead', 'win');
    screen.querySelector('.ttl > b > span').textContent = '討伐成功';
  });
  await page.clock.runFor(390);
  const expected = ['自動 出發'];
  await seeStatus(page, '今天免費場次已用完');
  assert.equal(await page.locator('.ir2.win').isVisible(), true);
  assert.deepEqual(await actions(page), expected);
  await openRoom(page, kind);
  const badge = page.locator('.cv-top .cv-ttl > i');
  await badge.evaluate(node => { node.textContent = '目前為單人房間'; });
  await page.clock.runFor(425);
  await badge.evaluate(node => { node.textContent = '今天剩 1 場＋入場券 4'; });
  await page.clock.runFor(1800);
  await seeStatus(page, '今天免費場次已用完');
  await seeStatus(page, '1/2 場');
  assert.deepEqual(await actions(page), expected);
}, { clock: true, settings: { mode: 'dragon-battle' } }));

for (const stage of ['開選單前', '選單已開', '已選難度尚未出發']) {
  test(`指定難度未知額度首勝後，${stage}才讀到舊一場時不執行後續操作`, () => replay(async page => {
    const kind = 'horntail';
    const target = '困難';
    await radio(page, target).check();
    const rounds = panel(page).getByRole('spinbutton', { name: '單人場次' });
    await rounds.fill('2');
    await rounds.press('Tab');
    await openRoom(page, kind, { previous: target, free: undefined });
    await page.locator('.cv-top .cv-ttl > i').evaluate(node => { node.textContent = '單人房間'; });
    await seeStatus(page, '將代按遊戲「出發」');
    await start(page);
    await waitAction(page, ['自動 出發']);
    await battle(page, kind, target);
    await seeStatus(page, '1/2 場');
    await page.clock.pauseAt(await page.evaluate(() => Date.now() + 400));
    await result(page, kind, target);
    await page.locator('.ir2').evaluate(screen => {
      screen.classList.replace('dead', 'win');
      screen.querySelector('.ttl > b > span').textContent = '討伐成功';
    });
    await page.clock.runFor(390);
    const expected = ['自動 出發', '自動 回到房間'];
    await waitAction(page, expected);
    await openRoom(page, kind);
    const badge = page.locator('.cv-top .cv-ttl > i');
    await badge.evaluate(node => { node.textContent = '目前為單人房間'; });
    await page.clock.runFor(420);
    if (stage !== '開選單前') {
      for (let tick = 0; tick < 8 && (await actions(page)).length === expected.length; tick++) {
        await page.clock.runFor(130);
      }
      expected.push('自動 換關卡');
      assert.deepEqual(await actions(page), expected);
      if (stage === '已選難度尚未出發') {
        await page.clock.runFor(130);
        expected.push('自動 選困難');
        assert.deepEqual(await actions(page), expected);
        await updateRoom(page, kind, target);
        await closeSheet(page);
      }
    }
    await badge.evaluate(node => { node.textContent = '今天剩 1 場＋入場券 4'; });
    await page.clock.runFor(2080);
    assert.deepEqual(await actions(page), expected);
    await seeStatus(page, '無法核實剩餘免費額度');
    await seeStatus(page, '1/2 場');
  }, { clock: true, settings: { mode: 'dragon-battle' } }));
}

async function freezeSelectedLossReturn(page) {
  const kind = 'horntail';
  const target = '困難';
  await radio(page, target).check();
  const rounds = panel(page).getByRole('spinbutton', { name: '單人場次' });
  await rounds.fill('2');
  await rounds.press('Tab');
  await openRoom(page, kind, { previous: target, free: 1 });
  await seeStatus(page, '將代按遊戲「出發」');
  await start(page);
  await waitAction(page, ['自動 出發']);
  await battle(page, kind, target);
  await seeStatus(page, '1/2 場');
  await result(page, kind, target);
  const expected = ['自動 出發', '自動 回到房間'];
  await waitAction(page, expected);
  await page.clock.pauseAt(await page.evaluate(() => Date.now() + 400));
  await openRoom(page, kind);
  await page.locator('.cv-top .cv-ttl > i').evaluate(node => { node.textContent = '單人房間'; });
  return { kind, target, expected };
}

test('指定難度倒下後回房晚到舊標題，額滿公告前不開換關卡', () => replay(async page => {
  const { expected } = await freezeSelectedLossReturn(page);
  await page.clock.runFor(420);
  await page.locator('.cv-top .cv-ttl > i').evaluate(node => { node.textContent = '今天剩 1 場＋入場券 4'; });
  await page.clock.runFor(2080);
  assert.deepEqual(await actions(page), expected);
  await showRoomQuotaAnnouncement(page, 0);
  await page.clock.runFor(390);
  await seeStatus(page, '今天免費場次已用完');
  await seeStatus(page, '1/2 場');
  assert.deepEqual(await actions(page), expected);
}, { clock: true, settings: { mode: 'dragon-battle' } }));

for (const stage of ['按難度前', '出發前']) {
  test(`同房正式額度公告於${stage}消失，同樣舊字重繪不執行後續動作`, () => replay(async page => {
    const { kind, target, expected } = await freezeSelectedLossReturn(page);
    await page.clock.runFor(420);
    await showRoomQuotaAnnouncement(page, 1);
    await page.clock.runFor(1170);
    assert.deepEqual(await actions(page), expected);
    await page.clock.runFor(1690);
    for (let tick = 0; tick < 9 && (await actions(page)).length === expected.length; tick++) {
      await page.clock.runFor(130);
    }
    expected.push('自動 換關卡');
    assert.deepEqual(await actions(page), expected);
    if (stage === '出發前') {
      await page.clock.runFor(130);
      expected.push('自動 選困難');
      assert.deepEqual(await actions(page), expected);
      await updateRoom(page, kind, target);
      await closeSheet(page);
    }
    const announcement = page.locator('.cv-lobby .lb-tx.msg > b');
    await announcement.evaluate(node => { node.hidden = true; });
    await page.clock.runFor(390);
    await announcement.evaluate(node => { node.hidden = false; });
    await page.clock.runFor(1000);
    assert.deepEqual(await actions(page), expected);
    await announcement.evaluate(node => { node.textContent = '今天還可以通關 0 場'; });
    await page.clock.runFor(390);
    await seeStatus(page, '今天免費場次已用完');
    assert.deepEqual(await actions(page), expected);
  }, { clock: true, settings: { mode: 'dragon-battle' } }));
}

test('前房唯一的額度公告在換難度後消失，下一房晚到同一場仍不能回補', () => replay(async page => {
  const kind = 'horntail';
  const target = '困難';
  await radio(page, target).check();
  const rounds = panel(page).getByRole('spinbutton', { name: '單人場次' });
  await rounds.fill('2');
  await rounds.press('Tab');
  await openRoom(page, kind, { free: undefined });
  await page.locator('.cv-top .cv-ttl > i').evaluate(node => { node.textContent = '單人房間'; });
  await showRoomQuotaAnnouncement(page, 1);
  await seeStatus(page, '核對並切到');
  await start(page);
  const expected = ['自動 換關卡', '自動 選困難'];
  await waitAction(page, expected);
  await page.locator('.cv-lobby .lb-tx.msg > b').evaluate(node => { node.hidden = true; });
  await updateRoom(page, kind, target);
  await closeSheet(page);
  expected.push('自動 出發');
  await waitAction(page, expected);
  await battle(page, kind, target);
  await seeStatus(page, '1/2 場');
  await result(page, kind, target);
  expected.push('自動 回到房間');
  await waitAction(page, expected);
  await page.clock.pauseAt(await page.evaluate(() => Date.now() + 400));
  await openRoom(page, kind, { previous: target, free: undefined });
  await page.locator('.cv-top .cv-ttl > i').evaluate(node => { node.textContent = '單人房間'; });
  await page.clock.runFor(420);
  await showRoomQuotaAnnouncement(page, 1);
  await page.clock.runFor(1500);
  assert.deepEqual(await actions(page), expected);
  await page.clock.fastForward(12_450);
  await seeStatus(page, '沒有收到同一房間的新免費額度');
  await seeStatus(page, '1/2 場');
  assert.deepEqual(await actions(page), expected);
}, { clock: true, settings: { mode: 'dragon-battle' } }));

test('指定難度回補最後一場時，標題與公告同報一場逾 2.5 秒後歸零也不換關卡', () => replay(async page => {
  const { expected } = await freezeSelectedLossReturn(page);
  await page.clock.runFor(420);
  await page.locator('.cv-top .cv-ttl > i').evaluate(node => { node.textContent = '今天剩 1 場＋入場券 4'; });
  await page.clock.runFor(700);
  assert.deepEqual(await actions(page), expected);
  await showRoomQuotaAnnouncement(page, 1);
  await page.clock.runFor(2580);
  assert.deepEqual(await actions(page), expected);
  await page.locator('.cv-lobby .lb-tx.msg > b').evaluate(node => { node.textContent = '今天還可以通關 0 場'; });
  await page.clock.runFor(900);
  await seeStatus(page, '今天免費場次已用完');
  await seeStatus(page, '1/2 場');
  assert.deepEqual(await actions(page), expected);
}, { clock: true, settings: { mode: 'dragon-battle' } }));

test('一人入口 配對中房切換指定難度，回到等待隊友房再核對後才出發', () => replay(async page => {
  const kind = 'pinkbean';
  await radio(page, '困難').check();
  const rounds = panel(page).getByRole('spinbutton', { name: '單人場次' });
  await rounds.fill('2');
  await rounds.press('Tab');

  await openRoom(page, kind);
  const heading = page.locator('.cv-top .cv-ttl > b');
  await heading.evaluate(node => { node.textContent = '配對中'; });
  await start(page);
  let expected = ['自動 換關卡', '自動 選困難'];
  await waitAction(page, expected);
  await updateRoom(page, kind, '困難', { replaceDeparture: true });
  await closeSheet(page);
  expected.push('自動 出發');
  await waitAction(page, expected);
  await battle(page, kind, '困難');
  await seeStatus(page, '1/2 場');
  await result(page, kind, '困難');
  expected.push('自動 回到房間');
  await waitAction(page, expected);

  await openRoom(page, kind);
  await heading.evaluate(node => { node.textContent = '等待隊友'; });
  expected = expected.concat('自動 換關卡', '自動 選困難');
  await waitAction(page, expected);
  await updateRoom(page, kind, '困難');
  await closeSheet(page);
  expected.push('自動 出發');
  await waitAction(page, expected);
  await battle(page, kind, '困難');
  await seeStatus(page, '2/2 場');
  assert.deepEqual(await actions(page), expected);
}, { settings: { mode: 'pinkbean-battle' } }));
