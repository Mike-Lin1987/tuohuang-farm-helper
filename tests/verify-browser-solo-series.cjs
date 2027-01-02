'use strict';

const assert = require('node:assert/strict');
const { join } = require('node:path');
const { after, before, test } = require('node:test');
const { pathToFileURL } = require('node:url');
const { chromium } = require(process.env.TUOHUANG_PLAYWRIGHT || 'playwright');

const fixture = pathToFileURL(join(__dirname, 'challenge-fixture.html')).href + '?case=camp';
const panel = page => page.locator('#tuohuang-farm-controls');
const settings = page => panel(page).locator('#farm-solo-rounds');
const status = page => panel(page).locator('#farm-run-status');
const start = page => panel(page).locator('#start').filter({ hasText: /^開始$/u }).click();
const raids = {
  horntail: { mode: 'dragon-battle', name: '闇黑龍王', job: '拳霸', hint: '打碎一座龍像選路' },
  pinkbean: { mode: 'pinkbean-battle', name: '皮卡啾', job: '英雄', hint: '祭司的儀式　第 1／3 波　剩 7 隻' },
  zakum: { mode: 'zakum-battle', name: '殘暴炎魔', job: '英雄', hint: '第 1 關：剩 5 隻　增援還有 3 隻' },
};
let browser;

before(async () => {
  browser = await chromium.launch({
    executablePath: process.env.TUOHUANG_CHROMIUM || undefined,
    args: ['--disable-background-networking'],
  });
});
after(async () => { await browser?.close(); });

async function replay(kind, verify, options = {}) {
  const page = await browser.newPage({ viewport: { width: 1100, height: 830 } });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.setDefaultTimeout(2400);
  try {
    if (options.clock) await page.clock.install();
    const raid = { ...raids[kind], job: options.job ?? raids[kind].job };
    await page.addInitScript(({ mode, job, autoResume, plans }) => {
      localStorage.setItem('tuohuang-farm-settings', JSON.stringify({ mode, job, autoResume, plans }));
    }, { ...raid, mode: options.mode ?? raid.mode, autoResume: options.autoResume ?? false, plans: options.plans });
    await page.goto(fixture);
    await panel(page).waitFor();
    await openRoom(page, raid, { free: 2, ...options });
    await verify(page, raid);
    assert.deepEqual(errors, []);
  } catch (cause) {
    throw new Error(`${kind}：${await status(page).textContent()}\n${(await gameActions(page)).join('\n')}`, { cause });
  } finally {
    await page.close();
  }
}

function openRoom(page, raid, options = {}) {
  return page.evaluate(({ name, job, free, party, difficulty, multiplier, banner, recruiting }) => {
    raidFixture.room(banner ?? `${name}・${difficulty ?? '普通'} × ${multiplier ?? 1}`, job);
    const room = document.querySelector('.crm');
    room.dataset.sologo = '1';
    if (free !== undefined) {
      const badge = free > 0 ? `今天剩 ${free} 場＋入場券 4・單人房間` : '今天場數用完';
      room.insertAdjacentHTML('afterbegin', `<div class="cv-top"><div class="cv-ttl"><i>${badge}</i></div></div>`);
    }
    if (recruiting) {
      room.querySelector('.cv-ttl').insertAdjacentHTML('afterbegin', '<b>招募中</b>');
      room.querySelector('.cv-go').classList.add('wait');
    }
    if (party) {
      room.querySelector('.cv-cards').insertAdjacentHTML('beforeend', '<button data-who="other">隊友</button>');
      room.querySelector('.cv-go > small').textContent = '組隊挑戰';
    }
  }, { ...raid, ...options });
}

function enterBattle(page, kind, raid, options = {}) {
  return page.evaluate(({ kind, name, job, hint, party, difficulty, intro, opening, zoomControls }) => {
    const positions = {
      horntail: [{ x: -330, y: 1880 }, { x: -330, y: 1110, type: 'boss' }],
      pinkbean: [{ x: 0, y: 700 }, { x: 0, y: 70, type: 'enemy' }],
      zakum: [{ x: -440, y: 2430 }, { x: 440, y: 2430, type: 'elite' }],
    };
    const [player, enemy] = positions[kind];
    challengeFixture.battle(kind, { job, hint, party, zoomControls, intro: intro ?? (difficulty ? `${name}・${difficulty}` : name),
      player, entities: [enemy] });
    if (opening) raidFixture.cards(opening, [{ name: '鳳凰' }, { name: '暴風神射' }]);
  }, { kind, ...raid, ...options });
}

function showIntro(page, raid) {
  return page.evaluate(({ name, hint }) => {
    const intro = document.querySelector('#hud .ix-ann');
    intro.hidden = false;
    intro.querySelector('.ix-ann-in').className = 'ix-ann-in intro';
    intro.querySelector('span').textContent = name;
    challengeFixture.update({ hint });
  }, raid);
}

function zakumLoading(page, title, job) {
  return page.evaluate(({ title, job }) => {
    raidFixture.loading(title, job, true);
    const load = document.querySelector('.cv-load');
    load.querySelector('.cv-lcards .pc:not(:has(.pc-you))').remove();
    const root = document.createElement('div');
    root.className = 'crm crm-loadroot';
    const panel = root.appendChild(document.createElement('div'));
    panel.className = 'crm-st';
    panel.append(load);
    document.getElementById('windows').replaceChildren(root);
  }, { title, job });
}

function roomConnecting(page, phase) {
  return page.evaluate(phase => {
    document.getElementById('windows').innerHTML = `<div class="crm crm-st" data-phase="${phase}">房間連線中…</div>`;
  }, phase);
}

function treasure(page, { selected = -1, opened = false, noAnnouncement = false } = {}) {
  return page.evaluate(({ selected, opened, noAnnouncement }) => {
    if (!noAnnouncement) challengeFixture.announcement('討伐成功');
    const phase = opened ? '開獎' : selected >= 0 ? '' : '剩 15 秒';
    const seats = [0, 1, 2, 3].map(index => {
      const picked = index === selected;
      const cls = picked ? 'taken mine' : '';
      const who = picked ? (opened ? '助手測試（你）' : '你選了這個') : opened ? '沒有人選' : '選這個';
      const inactive = index === 0 ? 'disabled' : index === 1 ? 'hidden' : '';
      return `<button class="rc-seat ${cls} ${opened ? 'open' : ''}" data-log="寶箱 ${index + 1}" ${inactive}>` +
        `<div class="rc-artbox"></div><div class="rc-who">${who}</div><div class="rc-item"></div></button>`;
    });
    document.getElementById('modal').innerHTML = `<div class="modal-layer ic-dim"><div class="rc-wrap"><div class="rc-win">
      <div class="rc-plate">通關寶箱</div><div class="rc-clock">${phase}</div><div class="rc-row">${seats.join('')}</div>
      <div class="rc-foot"><div class="rc-info">${opened ? '你開到：裝備' : '請選擇寶箱'}</div>
      <button class="rc-ok" data-log="再試一次" hidden>再試一次</button>
      <button class="rc-ok" data-log="收下" ${opened ? '' : 'hidden'}>收下</button></div></div></div></div>`;
  }, { selected, opened, noAnnouncement });
}

function result(page, raid, outcome, options = {}) {
  return page.evaluate(({ name, outcome, party, keepHud }) => {
    const title = { win: '討伐成功', dead: '倒下了', timeout: '時間到', quit: '放棄討伐' }[outcome];
    if (!keepHud) document.getElementById('hud').replaceChildren();
    document.getElementById('modal').replaceChildren();
    document.getElementById('windows').innerHTML = `<div class="u2-scr-result"><div class="ir2 ${outcome}">
      <div class="ttl"><b><span>${title}</span></b><i>${name}</i></div>
      ${party ? '<div class="tmr">隊友</div>' : ''}
      <div class="ft"><div class="gos"><button class="u2-go two lb" data-act="lobby" data-log="回到房間"><b>回到房間</b></button>
      <button class="u2-go two" data-act="back" data-log="回營地"><b>回營地</b></button>
      <button class="u2-go" data-act="again" data-log="再打一場">再打一場</button></div></div></div></div>`;
  }, { name: raid.name, outcome, ...options });
}

function gameActions(page) {
  return page.locator('#events').textContent().then(log => log.split('\n').filter(
    line => /^(?:手動|自動) (?:出發|寶箱 \d+|收下|回到房間|回營地|再試一次|再打一場|購買|確定|取消)$/u.test(line)));
}

async function waitAction(page, expected) {
  await page.locator('#events').filter({ hasText: expected.at(-1) }).waitFor();
  await page.waitForFunction(length => document.getElementById('events').textContent.split('\n').filter(
    line => /^(?:手動|自動) (?:出發|寶箱 \d+|收下|回到房間|回營地|再試一次|再打一場|購買|確定|取消)$/u.test(line)).length >= length,
  expected.length);
  assert.deepEqual(await gameActions(page), expected);
}

const progress = (page, fraction) => status(page).filter({ hasText: new RegExp(`${fraction} 場`, 'u') }).waitFor();
const seeStatus = (page, hasText) => status(page).filter({ hasText }).waitFor();

async function assertQuiet(page, expected) {
  await page.waitForTimeout(320);
  assert.deepEqual(await gameActions(page), expected);
}

async function begin(page, limit = 2) {
  await settings(page).fill(String(limit));
  await settings(page).press('Tab');
  await start(page);
  await waitAction(page, ['自動 出發']);
  await progress(page, `0/${limit}`);
}

test('單人炎魔依單人房的困難倍率出發，等本人戰鬥後計次並走位', () => replay('zakum', async (page, raid) => {
  assert.equal(await panel(page).locator('#farm-mode').inputValue(), 'zakum-battle');
  await begin(page);
  await seeStatus(page, '困難 × 2');
  await enterBattle(page, 'zakum', raid, { intro: '殘暴炎魔・困難' });
  await progress(page, '1/2');
  await page.waitForFunction(() => challengeFixture.state().held.includes('ArrowRight'));
}, { difficulty: '困難', multiplier: 2 }));

test('舊單場炎魔走位時，助手的接續按鈕留焦按 W 也會停止', () => replay('zakum', async (page, raid) => {
  await enterBattle(page, 'zakum', raid);
  await panel(page).locator('#start').filter({ hasText: /^接續本場$/u }).click();
  await page.waitForFunction(() => challengeFixture.state().held.includes('ArrowRight'));
  assert.equal(await page.evaluate(() => document.getElementById('tuohuang-farm-controls').shadowRoot.activeElement?.id), 'start');
  await page.keyboard.press('w');
  await seeStatus(page, '已偵測到手動走位');
  assert.deepEqual(await page.evaluate(() => challengeFixture.state().held), []);
}, { mode: 'challenge-battle' }));

for (const [difficulty, multiplier] of [['普通', '1'], ['惡夢', '2.35'], ['地獄', '4'], ['煉獄', '7']]) {
  test(`單人炎魔保留房間的${difficulty}標籤與測試倍率 ${multiplier}`, () => replay('zakum', async (page, raid) => {
    await begin(page, 1);
    await seeStatus(page, `${difficulty} × ${multiplier}`);
    await enterBattle(page, 'zakum', raid, { intro: `${raid.name}・${difficulty} × ${multiplier}` });
    await progress(page, '1/1');
    await result(page, raid, 'dead', { name: `炎魔祭壇・${difficulty}` });
    await seeStatus(page, '已達指定場次');
    await assertQuiet(page, ['自動 出發']);
  }, { difficulty, multiplier }));
}

test('炎魔單人讀取可只顯示王名或相同難度，同值倍率經回房照打', () => replay('zakum', async (page, raid) => {
  await begin(page);
  await zakumLoading(page, '炎魔祭壇', raid.job);
  await assertQuiet(page, ['自動 出發']);
  await enterBattle(page, 'zakum', raid, { intro: '炎魔祭壇・困難' });
  await progress(page, '1/2');
  await result(page, raid, 'timeout', { name: '炎魔祭壇・困難 × 2.00' });
  const first = ['自動 出發', '自動 回到房間'];
  await waitAction(page, first);
  for (const phase of ['idle', 'conn']) {
    await roomConnecting(page, phase);
    await seeStatus(page, / · 等待下一場單人房間。$/u);
    await assertQuiet(page, first);
  }
  await openRoom(page, raid, { banner: '殘暴炎魔 · 困難 × ２．０' });
  await waitAction(page, [...first, '自動 出發']);
  await zakumLoading(page, '殘暴炎魔・困難', raid.job);
  await assertQuiet(page, [...first, '自動 出發']);
  await enterBattle(page, 'zakum', raid);
  await progress(page, '2/2');
  await result(page, raid, 'dead');
  await seeStatus(page, '已達指定場次');
  await assertQuiet(page, [...first, '自動 出發']);
}, { difficulty: '困難', multiplier: 2 }));

for (const [caseName, banner, message] of [
  ['其他難度', '殘暴炎魔・惡夢 × 2', '難度或倍率'],
  ['同難度不同倍率', '殘暴炎魔・困難 × 3', '難度或倍率'],
  ['缺少倍率', '殘暴炎魔・困難', '難度或倍率'],
  ['其他副本', '闇黑龍王・普通 × 1', '副本'],
]) {
  test(`炎魔回房顯示${caseName}便停止下一場`, () => replay('zakum', async (page, raid) => {
    await begin(page);
    await enterBattle(page, 'zakum', raid);
    await progress(page, '1/2');
    await result(page, raid, 'dead');
    const expected = ['自動 出發', '自動 回到房間'];
    await waitAction(page, expected);
    await roomConnecting(page, 'conn');
    await seeStatus(page, / · 等待下一場單人房間。$/u);
    await openRoom(page, raid, { banner });
    await seeStatus(page, message);
    await seeStatus(page, '已停止');
    await progress(page, '1/2');
    await assertQuiet(page, expected);
  }, { difficulty: '困難', multiplier: 2 }));
}

test('炎魔在回房連線過場逾時，稍後進房也不出發', () => replay('zakum', async (page, raid) => {
  await page.clock.install();
  await begin(page);
  await enterBattle(page, 'zakum', raid);
  await progress(page, '1/2');
  await result(page, raid, 'dead');
  const expected = ['自動 出發', '自動 回到房間'];
  await waitAction(page, expected);
  await roomConnecting(page, 'conn');
  await seeStatus(page, / · 等待下一場單人房間。$/u);
  await page.clock.fastForward(12_450);
  await seeStatus(page, '等待回到單人房間逾時');
  await openRoom(page, raid);
  await progress(page, '1/2');
  await assertQuiet(page, expected);
}));

for (const [caseName, options, message] of [
  ['未知難度', { banner: '殘暴炎魔・超級 × 2' }, '房間副本、難度或倍率'],
  ['非正倍率', { banner: '殘暴炎魔・困難 × 0' }, '房間副本、難度或倍率'],
  ['不完整標題', { banner: '殘暴炎魔・困難' }, '房間副本、難度或倍率'],
  ['組隊出發副標', { party: true }, '請自行按遊戲'],
  ['等待按鈕', { recruiting: true }, '請自行按遊戲'],
  ['額滿', { free: 0 }, '今天免費場次已用完'],
]) {
  test(`炎魔房出現${caseName}不可代為出發`, () => replay('zakum', async page => {
    await seeStatus(page, message);
    await panel(page).locator('#start').click();
    await assertQuiet(page, []);
  }, options));
}

for (const [caseName, where, title, job, message] of [
  ['讀取不同倍率', 'loading', '殘暴炎魔・困難 × 3', '英雄', '讀取難度或倍率不符'],
  ['讀取不同職業', 'loading', '殘暴炎魔・困難', '箭神', '職業資訊矛盾'],
  ['片頭不同難度', 'battle', '殘暴炎魔・煉獄 × 2', '英雄', '戰鬥難度或倍率不符'],
  ['片頭是其他副本', 'battle', '闇黑龍王', '英雄', '戰鬥副本不符'],
]) {
  test(`炎魔${caseName}時停止，未驗證的戰鬥不計次及領獎`, () => replay('zakum', async (page, raid) => {
    await begin(page);
    if (where === 'loading') await zakumLoading(page, title, job);
    else await enterBattle(page, 'zakum', raid, { intro: title, job });
    await seeStatus(page, message);
    await progress(page, '0/2');
    await enterBattle(page, 'zakum', raid);
    await treasure(page);
    await assertQuiet(page, ['自動 出發']);
  }, { difficulty: '困難', multiplier: 2 }));
}

test('普通單人房提供獨立場次並說明免費、選寶箱及收下', () => replay('horntail', async page => {
  await settings(page).waitFor();
  assert.equal(await settings(page).inputValue(), '1');
  assert.equal(await settings(page).getAttribute('min'), '1');
  assert.equal(await settings(page).getAttribute('max'), '20');
  const explanation = await panel(page).locator('#farm-solo-series-help').textContent();
  assert.match(explanation, /首個可選.*寶箱/u);
  assert.match(explanation, /收下.*免費/u);
}));

for (const kind of Object.keys(raids)) {
  test(`${raids[kind].name}指定三場、成功／失敗／逾時都計次，末場留在結算`, () => replay(kind, async (page, raid) => {
    const expected = ['自動 出發'];
    await settings(page).fill('3');
    await settings(page).press('Tab');
    await start(page);
    await waitAction(page, expected);
    await progress(page, '0/3');
    await enterBattle(page, kind, raid);
    await progress(page, '1/3');
    await treasure(page);
    await waitAction(page, [...expected, '自動 寶箱 3']);
    expected.push('自動 寶箱 3');
    await treasure(page, { selected: 2 });
    await treasure(page, { selected: 2, opened: true });
    expected.push('自動 收下');
    await waitAction(page, expected);
    await treasure(page, { selected: 2, opened: true });
    for (const [index, outcome] of ['win', 'dead', 'timeout'].entries()) {
      await result(page, raid, outcome);
      if (index === 2) break;
      expected.push('自動 回到房間');
      await waitAction(page, expected);
      await result(page, raid, outcome);
      await page.waitForTimeout(260);
      assert.deepEqual(await gameActions(page), expected);
      await page.evaluate(() => raidFixture.camp());
      await openRoom(page, raid);
      expected.push('自動 出發');
      await waitAction(page, expected);
      await enterBattle(page, kind, raid);
      await progress(page, `${index + 2}/3`);
    }
    await status(page).filter({ hasText: '已達指定場次' }).waitFor();
    assert.equal(await page.locator('.u2-scr-result').isVisible(), true);
    assert.deepEqual(await gameActions(page), expected);
  }, { free: 3 }));
}

const archerOpening = { job: '箭神', plans: { 箭神: { opening: '暴風神射' } } };
const preIntro = { intro: '', hint: '', job: '', opening: '選一個起手技能' };
const logged = page => page.locator('#events').textContent();

for (const kind of Object.keys(raids)) {
  test(`${raids[kind].name}片頭前只照本人配法選起手，0 場且不走位`, () => replay(kind, async (page, raid) => {
    await begin(page);
    await page.evaluate(() => raidFixture.camp());
    await page.waitForTimeout(350);
    await enterBattle(page, kind, raid, { ...preIntro, hint: kind === 'zakum' ? raid.hint : '', zoomControls: {} });
    await page.locator('#events').filter({ hasText: '自動 暴風神射' }).waitFor();
    await progress(page, '0/2');
    await assertQuiet(page, ['自動 出發']);
    assert.doesNotMatch(await logged(page), /自動 鳳凰|自動 keydown Arrow|小地圖按鈕/u);
    assert.deepEqual((await logged(page)).match(/^自動 暴風神射$/gmu), ['自動 暴風神射']);
    await showIntro(page, raid);
    await progress(page, '1/2');
    await page.locator('#events').filter({ hasText: '自動 keydown Arrow' }).waitFor({ timeout: 4000 });
  }, archerOpening));
}

test('炎魔沒有片頭且只有通用第一關提示時不計次，不領寶箱', () => replay('zakum', async (page, raid) => {
  await begin(page);
  await enterBattle(page, 'zakum', raid, { ...preIntro, hint: raid.hint, opening: '本局等級提升！Lv. 2' });
  await assertQuiet(page, ['自動 出發']);
  assert.doesNotMatch(await logged(page), /自動 暴風神射|自動 keydown Arrow/u);
  await treasure(page);
  await seeStatus(page, '未確認本場戰鬥');
  await progress(page, '0/2');
  await assertQuiet(page, ['自動 出發']);
}, archerOpening));

const fullZakumFirstHint = '第 1 關：剩 55 隻　增援還有 84 隻';
const zakumSkillOnly = { job: '暗影神偷', difficulty: '困難', multiplier: 2 };

function showZakumBattleSkill(page) {
  return page.evaluate(() => {
    document.querySelector('#hud .ih-skills').innerHTML =
      '<button class="ih-slot"><img class="ih-ico" alt="楓幣炸彈" width="20" height="20"></button>';
  });
}

test('困難炎魔無片頭時，完整首關、本人技能及原生小地圖可證實進場', () => replay('zakum', async (page, raid) => {
  await begin(page);
  await enterBattle(page, 'zakum', raid, { intro: '', job: '', hint: fullZakumFirstHint });
  await showZakumBattleSkill(page);
  await progress(page, '1/2');
  await page.locator('#events').filter({ hasText: '自動 keydown Arrow' }).waitFor({ timeout: 4000 });
  assert.deepEqual(await gameActions(page), ['自動 出發']);
}, zakumSkillOnly));

for (const [name, change] of [
  ['沒有 HUD 職業', { noSkill: true }],
  ['少了增援提示', { hint: '第 1 關：剩 55 隻' }],
  ['原生地形缺失', { hideTerrain: true }],
  ['找不到本人白點', { player: null }],
  ['仍被牌面遮住', { opening: '本局等級提升！Lv. 2' }],
]) {
  test(`炎魔無片頭且${name}時不以首關提示計次`, () => replay('zakum', async (page, raid) => {
    await begin(page);
    await enterBattle(page, 'zakum', raid, { intro: '', job: '', hint: change.hint ?? fullZakumFirstHint, opening: change.opening });
    if (change.hideTerrain || change.player === null) {
      await page.evaluate(change => challengeFixture.update(change), change);
    }
    if (!change.noSkill) await showZakumBattleSkill(page);
    await assertQuiet(page, ['自動 出發']);
    await progress(page, '0/2');
    if (change.player === null) {
      // 白點出現之前讀到的地形，不能用來核對另一個畫格。
      await page.evaluate(() => challengeFixture.update({ hideTerrain: true, player: { x: -440, y: 2430 } }));
      await assertQuiet(page, ['自動 出發']);
      await progress(page, '0/2');
    }
    assert.doesNotMatch(await logged(page), /自動 keydown Arrow/u);
    await treasure(page);
    await seeStatus(page, '未確認本場戰鬥');
    await assertQuiet(page, ['自動 出發']);
  }, zakumSkillOnly));
}

for (const phase of ['進場前', '戰鬥中', '等待開獎', '回房時']) {
  test(`單人炎魔${phase}按 F8 後不執行剩餘場次或領獎`, () => replay('zakum', async (page, raid) => {
    const expected = ['自動 出發'];
    await begin(page);
    if (phase !== '進場前') {
      await enterBattle(page, 'zakum', raid);
      await progress(page, '1/2');
      if (phase === '戰鬥中') await page.waitForFunction(() => challengeFixture.state().held.includes('ArrowRight'));
      if (phase === '等待開獎') {
        await treasure(page);
        expected.push('自動 寶箱 3');
        await waitAction(page, expected);
      }
      if (phase === '回房時') {
        await result(page, raid, 'dead');
        expected.push('自動 回到房間');
        await waitAction(page, expected);
      }
    }
    await page.keyboard.press('F8');
    await seeStatus(page, '已按 F8 停止');
    assert.deepEqual(await page.evaluate(() => challengeFixture.state().held), []);
    if (phase === '戰鬥中') {
      const coordinates = panel(page).locator('#farm-zakum-coordinates');
      const standing = { x: 315, y: 2510 };
      await page.evaluate(player => challengeFixture.update({ player, zoom: 1.6, size: 'large' }), standing);
      await coordinates.locator('summary').click();
      await coordinates.locator('#farm-zakum-world-position').filter({ hasText: /可記錄第一關站位/u }).waitFor();
      await coordinates.getByRole('button', { name: '記錄站位', exact: true }).click();
      await coordinates.locator('#farm-zakum-record-status').filter({ hasText: /已記錄第一關站位/u }).waitFor();
      assert.deepEqual(await page.evaluate(() => challengeFixture.state().held), []);
      await coordinates.getByRole('checkbox', { name: '使用炎魔自訂座標' }).check();
      await page.evaluate(() => challengeFixture.update({ player: { x: -435, y: 2430 } }));
      await panel(page).getByRole('button', { name: '接續本場', exact: true }).click();
      await page.waitForFunction(({ x, y }) => {
        const { player, held } = challengeFixture.state();
        return !held.length && Math.hypot(player.x - x, player.y - y) < 50;
      }, standing, { timeout: 5000 });
    }
    if (phase === '回房時') await openRoom(page, raid);
    else {
      if (phase === '進場前') await enterBattle(page, 'zakum', raid, preIntro);
      await treasure(page, { selected: 2, opened: true });
      await assertQuiet(page, expected);
      await result(page, raid, 'win');
    }
    await assertQuiet(page, expected);
  }));
}

test('玩家在單人炎魔房手動出發可接手本場，寶箱和回房由本人操作', () => replay('zakum', async (page, raid) => {
  await page.locator('button.cv-go').click();
  await enterBattle(page, 'zakum', raid, { intro: '殘暴炎魔・困難' });
  await page.waitForFunction(() => challengeFixture.state().held.includes('ArrowRight'));
  await treasure(page);
  await assertQuiet(page, ['手動 出發']);
  await result(page, raid, 'win');
  await assertQuiet(page, ['手動 出發']);
}, { autoResume: true, difficulty: '困難', multiplier: 2 }));

test('無出發證據時接續本場，選完起手牌後可走位但不代領', () => replay('zakum', async (page, raid) => {
  await enterBattle(page, 'zakum', raid, { opening: '選一個起手技能' });
  await panel(page).locator('#start').filter({ hasText: /^接續本場$/u }).click();
  await page.locator('#events').filter({ hasText: '自動 暴風神射' }).waitFor();
  assert.equal(await panel(page).locator('#farm-pinkbean-confirm').isVisible(), false);
  await page.locator('#events').filter({ hasText: '自動 keydown Arrow' }).waitFor();
  await treasure(page);
  await result(page, raid, 'win');
  await assertQuiet(page, []);
}, archerOpening));

test('已確認進場時，第一次放大小地圖前就顯示當前場次', () => replay('pinkbean', async (page, raid) => {
  await begin(page);
  await page.evaluate(() => {
    document.addEventListener('click', event => {
      if (event.target.closest?.('#hud button[data-mz="1"]')) {
        const panel = document.getElementById('tuohuang-farm-controls').shadowRoot;
        window.progressAtZoom ??= panel.getElementById('farm-run-status').textContent;
      }
    }, true);
  });
  await enterBattle(page, 'pinkbean', raid, { zoomControls: { delay: 750 } });
  await page.locator('#events').filter({ hasText: '小地圖按鈕 1' }).waitFor();
  assert.match(await page.evaluate(() => window.progressAtZoom), /1\/2 場/u);
}));

test('片頭前遇到升級卡不代按，按 F8 後也不碰稍後出現的起手牌', () => replay('pinkbean', async (page, raid) => {
  await begin(page);
  await enterBattle(page, 'pinkbean', raid, { ...preIntro, opening: '本局等級提升！Lv. 2' });
  await assertQuiet(page, ['自動 出發']);
  assert.doesNotMatch(await logged(page), /自動 暴風神射|自動 鳳凰|自動 keydown Arrow/u);
  await page.keyboard.press('F8');
  await seeStatus(page, '已按 F8 停止');
  await page.evaluate(() => raidFixture.cards('選一個起手技能', [{ name: '暴風神射' }]));
  await assertQuiet(page, ['自動 出發']);
  assert.doesNotMatch(await logged(page), /自動 暴風神射|自動 keydown Arrow/u);
}, archerOpening));

test('片頭前的正規起手牌若疊在舊 HUD 上，須等新的本人 HUD 才能選', () => replay('horntail', async (page, raid) => {
  await page.evaluate(() => {
    document.getElementById('hud').innerHTML = '<div class="ih" hidden><div class="ih-next"></div>前場 HUD</div>';
  });
  await begin(page);
  await page.evaluate(() => {
    document.getElementById('windows').replaceChildren();
    document.querySelector('#hud .ih').hidden = false;
    raidFixture.cards('選一個起手技能', [{ name: '暴風神射' }]);
  });
  await assertQuiet(page, ['自動 出發']);
  assert.doesNotMatch(await logged(page), /自動 暴風神射|自動 keydown Arrow/u);
  await enterBattle(page, 'horntail', raid, preIntro);
  await page.locator('#events').filter({ hasText: '自動 暴風神射' }).waitFor();
  await progress(page, '0/2');
}, archerOpening));

test('龍王三顆頭清除後等待開獎，按一下開始預設打一場，保留末場結算', () => replay('horntail', async (page, raid) => {
  await start(page);
  await waitAction(page, ['自動 出發']);
  await enterBattle(page, 'horntail', raid, { intro: '' });
  await progress(page, '1/1');
  await page.evaluate(() => raidFixture.setHint('三顆頭 3／3'));
  await seeStatus(page, '等待本場通關寶箱或結算');

  await treasure(page, { noAnnouncement: true });
  await page.evaluate(() => { document.querySelector('.rc-clock').textContent = '剩 0 秒'; });
  await assertQuiet(page, ['自動 出發']);
  await page.evaluate(() => {
    document.querySelector('.rc-clock').textContent = '剩 3 秒';
    document.querySelector('.rc-seat:nth-child(3)').classList.add('flip');
  });
  await assertQuiet(page, ['自動 出發']);
  await page.evaluate(() => {
    document.querySelector('.rc-seat:nth-child(3)').classList.remove('flip');
    document.getElementById('modal').insertAdjacentHTML('beforeend',
      '<div class="modal-layer" role="dialog"><button data-log="確定">確定</button></div>');
  });
  await assertQuiet(page, ['自動 出發']);
  await treasure(page, { selected: 2, noAnnouncement: true });
  await assertQuiet(page, ['自動 出發']);
  await treasure(page, { selected: 2, opened: true, noAnnouncement: true });
  await waitAction(page, ['自動 出發', '自動 收下']);
  await result(page, { ...raid, name: '暗黑龍王洞穴' }, 'win');
  await seeStatus(page, '已達指定場次');
  await assertQuiet(page, ['自動 出發', '自動 收下']);
}));

test('最後一個免費名額可打，回房讀到正式額滿提示後不點出發或購買', () => replay('pinkbean', async (page, raid) => {
  await begin(page);
  await enterBattle(page, 'pinkbean', raid);
  await progress(page, '1/2');
  await result(page, raid, 'dead');
  await waitAction(page, ['自動 出發', '自動 回到房間']);
  await openRoom(page, raid);
  await page.evaluate(() => document.querySelector('.crm').insertAdjacentHTML('beforeend',
    '<div class="cv-bot"><div class="cv-lobby"><div class="lb-tx msg"><b>今天還可以通關 0 場</b></div>' +
    '<button data-act="tkbuy" data-log="購買">買入場券</button></div></div>'));
  await seeStatus(page, '今天免費場次已用完');
  await progress(page, '1/2');
  await assertQuiet(page, ['自動 出發', '自動 回到房間']);
}, { free: 1 }));

test('無房間額度數字時略過聊天，延遲出現的用券確認與取消均不按', () => replay('pinkbean', async page => {
  await page.evaluate(() => document.querySelector('.crm').insertAdjacentHTML('beforeend',
    '<div class="cv-chat"><div class="lb-tx msg"><b>今天還可以通關 0 場</b></div></div>'));
  await begin(page);
  await page.waitForTimeout(300);
  await page.evaluate(() => { document.getElementById('modal').innerHTML = '<div class="modal-layer ic-dim">' +
    '<div class="confirm">今天的 10 場已經打完了。用一張皮卡啾入場券再打一場？（你有 4 張）' +
    '<button data-log="確定">確定</button><button data-log="取消">取消</button></div></div>'; });
  await seeStatus(page, '今天免費場次已用完');
  await progress(page, '0/2');
  await assertQuiet(page, ['自動 出發']);
  assert.equal(await page.locator('#modal .confirm').isVisible(), true);
}, { free: undefined }));

test('無按鈕的原生額滿告知不被忽略，未驗證戰鬥不計次', () => replay('horntail', async page => {
  await begin(page);
  await page.evaluate(() => { document.getElementById('modal').innerHTML = '<div class="modal-layer ic-dim">' +
    '<p>今天的 10 場已經打完了</p></div>'; });
  await seeStatus(page, '今天免費場次已用完');
  await progress(page, '0/2');
  await assertQuiet(page, ['自動 出發']);
}, { free: undefined }));

test('只顯示入場券餘額的購買控制也會阻止出發', () => replay('pinkbean', async page => {
  await page.evaluate(() => document.querySelector('.crm').insertAdjacentHTML('beforeend',
    '<div class="cv-bot"><div class="cv-lobby"><button data-act="tkbuy" data-log="購買">入場券 3</button></div></div>'));
  await seeStatus(page, '要求使用或購買入場券');
  await start(page);
  await progress(page, '0/1');
  await assertQuiet(page, []);
}, { free: undefined }));

test('初始單人房已顯示額滿，不代按遊戲出發', () => replay('horntail', async page => {
  await seeStatus(page, '今天免費場次已用完');
  await start(page);
  await progress(page, '0/1');
  await assertQuiet(page, []);
}, { free: 0 }));

test('未觀察到戰鬥，只見舊 HUD 或結算時不計場次、不點結算', () => replay('horntail', async (page, raid) => {
  await begin(page);
  await page.evaluate(() => raidFixture.battle({ job: '拳霸' }));
  await progress(page, '0/2');
  await result(page, raid, 'win');
  await seeStatus(page, '未確認本場戰鬥');
  await assertQuiet(page, ['自動 出發']);
  await page.keyboard.press('F8');
  await seeStatus(page, '已按 F8 停止');
  await progress(page, '0/2');
}));

test('出發一直沒有回應時零場、只出發一次，逾時後不代領', () => replay('pinkbean', async (page, raid) => {
  await page.clock.install();
  await begin(page);
  await page.clock.fastForward(12_450);
  await seeStatus(page, '等待本場戰鬥逾時');
  await progress(page, '0/2');
  await enterBattle(page, 'pinkbean', raid);
  await treasure(page);
  await assertQuiet(page, ['自動 出發']);
}));

test('已有合法批次出發時，場內通訊與隊員標記不阻礙走位和計次', () => replay('pinkbean', async (page, raid) => {
  await begin(page);
  await enterBattle(page, 'pinkbean', raid, { party: true });
  await progress(page, '1/2');
  await page.locator('#events').filter({ hasText: '自動 keydown Arrow' }).waitFor();
  await assertQuiet(page, ['自動 出發']);
}));

for (const [name, options, message] of [
  ['不同職業', { job: '箭神' }, '本人職業資訊矛盾'],
  ['不同難度', { difficulty: '困難' }, '戰鬥難度或倍率不符'],
  ['不同王', { name: '闇黑龍王', hint: '打碎一座龍像選路' }, '戰鬥副本不符'],
]) {
  test(`出發後看到${name}會停止，尚未進入核對成功的戰鬥不計次`, () => replay('pinkbean', async (page, raid) => {
    await begin(page);
    await enterBattle(page, 'pinkbean', raid, options);
    await seeStatus(page, message);
    await progress(page, '0/2');
    await assertQuiet(page, ['自動 出發']);
  }));
}

test('回房後本人職業變更，不代按下一次出發', () => replay('pinkbean', async (page, raid) => {
  await begin(page);
  await enterBattle(page, 'pinkbean', raid);
  await progress(page, '1/2');
  await result(page, raid, 'timeout');
  await waitAction(page, ['自動 出發', '自動 回到房間']);
  await openRoom(page, raid, { job: '箭神' });
  await seeStatus(page, '房間本人職業已變更');
  await assertQuiet(page, ['自動 出發', '自動 回到房間']);
}));

test('前場的 HUD、寶箱和結算重新掛回，仍只處理每場自己的畫面', () => replay('pinkbean', async (page, raid) => {
  const expected = ['自動 出發'];
  await begin(page);
  await enterBattle(page, 'pinkbean', raid);
  await progress(page, '1/2');
  await page.evaluate(() => { window.firstHud = document.querySelector('#hud .ih'); });
  await treasure(page, { selected: 2, opened: true });
  await page.evaluate(() => { window.firstTreasure = document.querySelector('#modal > .modal-layer'); });
  expected.push('自動 收下');
  await waitAction(page, expected);
  await result(page, raid, 'win');
  await page.evaluate(() => { window.firstResult = document.querySelector('.u2-scr-result'); });
  expected.push('自動 回到房間');
  await waitAction(page, expected);
  await openRoom(page, raid);
  expected.push('自動 出發');
  await waitAction(page, expected);
  await page.evaluate(() => {
    document.getElementById('hud').replaceChildren(window.firstHud);
    document.getElementById('windows').replaceChildren(window.firstResult);
  });
  await progress(page, '1/2');
  await assertQuiet(page, expected);
  await enterBattle(page, 'pinkbean', raid);
  await progress(page, '2/2');
  await page.evaluate(() => {
    document.getElementById('modal').append(window.firstTreasure);
    document.getElementById('windows').append(window.firstResult);
  });
  await assertQuiet(page, expected);
  await page.evaluate(() => {
    document.getElementById('modal').replaceChildren();
    document.getElementById('windows').replaceChildren();
  });
  await result(page, raid, 'timeout');
  await seeStatus(page, '已達指定場次');
  await assertQuiet(page, expected);
}));

test('同一戰鬥 HUD 短暫隱藏後可以繼續，場次維持原數字', () => replay('pinkbean', async (page, raid) => {
  await begin(page);
  await enterBattle(page, 'pinkbean', raid);
  await progress(page, '1/2');
  await page.waitForFunction(() => challengeFixture.state().held.length > 0);
  await page.evaluate(() => { document.querySelector('#hud .ih').hidden = true; });
  await seeStatus(page, '等待本場戰鬥畫面或結算');
  assert.deepEqual(await page.evaluate(() => challengeFixture.state().held), []);
  await page.evaluate(() => { document.querySelector('#hud .ih').hidden = false; });
  await page.waitForFunction(() => challengeFixture.state().held.length > 0);
  await progress(page, '1/2');
  await assertQuiet(page, ['自動 出發']);
}));

test('戰鬥中 F8 立即放鍵，接續本場後仍不自動開寶箱或回房', () => replay('horntail', async (page, raid) => {
  await begin(page);
  await enterBattle(page, 'horntail', raid);
  await page.waitForFunction(() => challengeFixture.state().held.length > 0);
  await page.keyboard.press('F8');
  assert.deepEqual(await page.evaluate(() => challengeFixture.state().held), []);
  await seeStatus(page, '已按 F8 停止');
  await panel(page).locator('#start').filter({ hasText: /^接續本場$/u }).click();
  await page.locator('#events').filter({ hasText: '自動 keydown Arrow' }).waitFor();
  await treasure(page);
  await assertQuiet(page, ['自動 出發']);
  await result(page, raid, 'win');
  await assertQuiet(page, ['自動 出發']);
}));

test('遊戲自動選擇並收起寶箱時可回房，放棄討伐時停止', () => replay('pinkbean', async (page, raid) => {
  await begin(page);
  await enterBattle(page, 'pinkbean', raid);
  await progress(page, '1/2');
  await treasure(page, { selected: 2 });
  await seeStatus(page, '等待寶箱開獎');
  await assertQuiet(page, ['自動 出發']);
  await result(page, raid, 'win');
  await waitAction(page, ['自動 出發', '自動 回到房間']);
  await openRoom(page, raid);
  await waitAction(page, ['自動 出發', '自動 回到房間', '自動 出發']);
  await enterBattle(page, 'pinkbean', raid);
  await progress(page, '2/2');
  await result(page, raid, 'quit');
  await seeStatus(page, '放棄討伐');
  await assertQuiet(page, ['自動 出發', '自動 回到房間', '自動 出發']);
}));

test('即使同王、同職業，出現組隊結算也不回房', () => replay('horntail', async (page, raid) => {
  await begin(page);
  await enterBattle(page, 'horntail', raid);
  await progress(page, '1/2');
  await result(page, raid, 'dead', { party: true });
  await seeStatus(page, '結算出現隊伍資訊');
  await assertQuiet(page, ['自動 出發']);
}));

test('回房過場可用停止取消，重新回房或重載都不自行出發', () => replay('pinkbean', async (page, raid) => {
  await begin(page);
  await enterBattle(page, 'pinkbean', raid);
  await progress(page, '1/2');
  await result(page, raid, 'dead');
  const expected = ['自動 出發', '自動 回到房間'];
  await waitAction(page, expected);
  await panel(page).locator('#stop').click();
  await seeStatus(page, '已手動停止單人場次');
  await openRoom(page, raid);
  await seeStatus(page, '將代按遊戲「出發」');
  await assertQuiet(page, expected);
  await page.reload();
  await openRoom(page, raid);
  await assertQuiet(page, []);
}));

test('手動遊戲出發可由既有自動接續接手，本場獎勵與結算不會自動點', () => replay('pinkbean', async (page, raid) => {
  await settings(page).fill('4');
  await settings(page).press('Tab');
  await page.locator('button.cv-go').click();
  await enterBattle(page, 'pinkbean', raid);
  await page.locator('#events').filter({ hasText: '自動 keydown Arrow' }).waitFor();
  await treasure(page);
  await assertQuiet(page, ['手動 出發']);
  await result(page, raid, 'win');
  await assertQuiet(page, ['手動 出發']);
}, { autoResume: true }));

test('等待批次出發回應時玩家自己按遊戲出發，取消批次但可接手本人戰鬥', () => replay('pinkbean', async (page, raid) => {
  await begin(page);
  await page.locator('button.cv-go').click();
  await waitAction(page, ['自動 出發', '手動 出發']);
  await enterBattle(page, 'pinkbean', raid);
  await page.locator('#events').filter({ hasText: '自動 keydown Arrow' }).waitFor();
  await treasure(page);
  await assertQuiet(page, ['自動 出發', '手動 出發']);
  await result(page, raid, 'win');
  await assertQuiet(page, ['自動 出發', '手動 出發']);
}, { autoResume: true }));

async function freezeWhileReturning(page, raid, outcome = 'dead', limit = 2) {
  await begin(page, limit);
  await enterBattle(page, 'pinkbean', raid);
  await progress(page, `1/${limit}`);
  await result(page, raid, outcome);
  const actions = ['自動 出發', '自動 回到房間'];
  await waitAction(page, actions);
  await page.clock.pauseAt(await page.evaluate(() => Date.now() + 400));
  return actions;
}

function showReturnedLobbyQuota(page, free, ticket = false) {
  return page.evaluate(({ free, ticket }) => {
    document.querySelector('.crm').insertAdjacentHTML('beforeend',
      `<div class="cv-bot"><div class="cv-lobby"><div class="lb-tx msg"><b>今天還可以通關 ${free} 場</b></div>
      ${ticket ? '<button data-act="tkbuy" data-log="購買">買入場券</button>' : ''}</div></div>`);
  }, { free, ticket });
}

test('回房額度舊值一場維持到正式額滿，等待再久也不預支下一場', () => replay('pinkbean', async (page, raid) => {
  const expected = await freezeWhileReturning(page, raid);
  await openRoom(page, raid, { free: 1 });
  await page.clock.runFor(1460);
  assert.deepEqual(await gameActions(page), expected);
  await showReturnedLobbyQuota(page, 0, true);
  await page.clock.runFor(260);
  await seeStatus(page, '今天免費場次已用完');
  await progress(page, '1/2');
  assert.deepEqual(await gameActions(page), expected);
}, { free: 1, clock: true }));

test('回房額度從未出現數字，也會先等同房而攔到 460ms 晚到的額滿', () => replay('pinkbean', async (page, raid) => {
  const expected = await freezeWhileReturning(page, raid);
  await openRoom(page, raid);
  await page.clock.runFor(460);
  assert.deepEqual(await gameActions(page), expected);
  await showReturnedLobbyQuota(page, 0);
  await page.clock.runFor(260);
  await seeStatus(page, '今天免費場次已用完');
  await progress(page, '1/2');
  assert.deepEqual(await gameActions(page), expected);
}, { free: undefined, clock: true }));

test('回房額度等到逾時，新房不能清除停止通知或讓批次復活', () => replay('pinkbean', async (page, raid) => {
  const expected = await freezeWhileReturning(page, raid);
  await roomConnecting(page, 'conn');
  await page.clock.fastForward(12_450);
  await seeStatus(page, '等待回到單人房間逾時');
  await openRoom(page, raid);
  await page.clock.runFor(900);
  await seeStatus(page, '等待回到單人房間逾時');
  await progress(page, '1/2');
  assert.deepEqual(await gameActions(page), expected);
}, { clock: true }));

test('回房額度只剩二場，先成功再失敗均計次，兩次回房無更新不打第三場', () => replay('pinkbean', async (page, raid) => {
  const expected = await freezeWhileReturning(page, raid, 'win', 3);
  await openRoom(page, raid);
  await page.clock.runFor(950);
  expected.push('自動 出發');
  await waitAction(page, expected);
  await enterBattle(page, 'pinkbean', raid);
  await page.clock.runFor(390);
  await progress(page, '2/3');
  await result(page, raid, 'dead');
  await page.clock.runFor(390);
  expected.push('自動 回到房間');
  await waitAction(page, expected);
  await openRoom(page, raid);
  await page.clock.runFor(1800);
  assert.deepEqual(await gameActions(page), expected);
  await page.clock.fastForward(12_450);
  await seeStatus(page, '等待回到單人房間逾時');
  await seeStatus(page, '沒有收到同一房間的新免費額度');
  await progress(page, '2/3');
  assert.deepEqual(await gameActions(page), expected);
}, { free: 2, clock: true }));

test('回房額度由同房無數字正式更新為一場，失敗未扣時可以繼續免費打', () => replay('pinkbean', async (page, raid) => {
  const expected = await freezeWhileReturning(page, raid);
  await openRoom(page, raid);
  await page.clock.runFor(1000);
  assert.deepEqual(await gameActions(page), expected);
  await showReturnedLobbyQuota(page, 1);
  await page.clock.runFor(1000);
  assert.deepEqual(await gameActions(page), expected);
  await page.clock.runFor(2300);
  expected.push('自動 出發');
  await waitAction(page, expected);
  assert.deepEqual(await gameActions(page), expected);
}, { free: 1, clock: true }));

test('回房額度舊一場消失又原數重繪，無更新時等到逾時且不能出發', () => replay('pinkbean', async (page, raid) => {
  const expected = await freezeWhileReturning(page, raid);
  await openRoom(page, raid, { free: 1 });
  await page.clock.runFor(260);
  const badge = page.locator('.cv-ttl > i');
  await badge.evaluate(node => { node.hidden = true; });
  await page.clock.runFor(840);
  await badge.evaluate(node => {
    const copy = node.cloneNode(true);
    copy.hidden = false;
    node.replaceWith(copy);
  });
  await page.clock.runFor(1500);
  assert.deepEqual(await gameActions(page), expected);
  await page.clock.fastForward(12_450);
  await seeStatus(page, '等待回到單人房間逾時');
  await progress(page, '1/2');
  assert.deepEqual(await gameActions(page), expected);
}, { free: 1, clock: true }));

for (const action of ['F8', '換成同王同職的新房']) {
  test(`回房額度未更新時${action}即停止，晚到正數不得再出發`, () => replay('pinkbean', async (page, raid) => {
    const expected = await freezeWhileReturning(page, raid);
    await openRoom(page, raid);
    await page.clock.runFor(390);
    if (action === 'F8') await page.keyboard.press('F8');
    else await openRoom(page, raid);
    await showReturnedLobbyQuota(page, 2);
    await page.clock.runFor(1300);
    await seeStatus(page, action === 'F8' ? '已按 F8 停止' : '回房等待時單人房間已更換');
    await progress(page, '1/2');
    assert.deepEqual(await gameActions(page), expected);
  }, { free: 1, clock: true }));
}

test('通關耗盡最後一場仍選箱並收下，沒有回房鈕也立即停在結算', () => replay('pinkbean', async (page, raid) => {
  await begin(page);
  await enterBattle(page, 'pinkbean', raid);
  await progress(page, '1/2');
  await treasure(page);
  const expected = ['自動 出發', '自動 寶箱 3'];
  await waitAction(page, expected);
  await treasure(page, { selected: 2, opened: true });
  expected.push('自動 收下');
  await waitAction(page, expected);
  await page.clock.pauseAt(await page.evaluate(() => Date.now() + 400));
  await result(page, raid, 'win');
  await page.locator('.ir2 [data-act="lobby"]').evaluate(button => button.remove());
  await page.clock.runFor(390);
  await seeStatus(page, '今天免費場次已用完');
  assert.equal(await page.locator('.ir2.win').isVisible(), true);
  assert.deepEqual(await gameActions(page), expected);
  await openRoom(page, raid);
  await page.clock.runFor(425);
  await showReturnedLobbyQuota(page, 1);
  await page.clock.runFor(1500);
  assert.deepEqual(await gameActions(page), expected);
  await showReturnedLobbyQuota(page, 0, true);
  await page.clock.runFor(390);
  await seeStatus(page, '今天免費場次已用完');
  await progress(page, '1/2');
  assert.deepEqual(await gameActions(page), expected);
}, { free: 1, clock: true }));

test('兩次成功用完首房的二場時停在結算，模擬回房的舊二場也不會再出發', () => replay('pinkbean', async (page, raid) => {
  const expected = await freezeWhileReturning(page, raid, 'win', 3);
  await openRoom(page, raid);
  await page.clock.runFor(425);
  await showReturnedLobbyQuota(page, 2);
  await page.clock.runFor(1000);
  expected.push('自動 出發');
  await waitAction(page, expected);
  await enterBattle(page, 'pinkbean', raid);
  await page.clock.runFor(390);
  await progress(page, '2/3');
  await result(page, raid, 'win');
  await page.clock.runFor(390);
  await seeStatus(page, '今天免費場次已用完');
  assert.equal(await page.locator('.ir2.win').isVisible(), true);
  assert.deepEqual(await gameActions(page), expected);
  await openRoom(page, raid);
  await page.clock.runFor(425);
  await showReturnedLobbyQuota(page, 2);
  await page.clock.runFor(1500);
  await seeStatus(page, '今天免費場次已用完');
  await progress(page, '2/3');
  assert.deepEqual(await gameActions(page), expected);
}, { free: 2, clock: true }));

test('倒下後的新正數仍可放行一場，但不能回補原本兩場中已通關的一場', () => replay('pinkbean', async (page, raid) => {
  const expected = await freezeWhileReturning(page, raid, 'win', 4);
  await openRoom(page, raid);
  await page.clock.runFor(950);
  expected.push('自動 出發');
  await waitAction(page, expected);
  await enterBattle(page, 'pinkbean', raid);
  await page.clock.runFor(390);
  await progress(page, '2/4');
  await result(page, raid, 'dead');
  await page.clock.runFor(390);
  expected.push('自動 回到房間');
  await waitAction(page, expected);
  await openRoom(page, raid);
  await page.clock.runFor(425);
  await showReturnedLobbyQuota(page, 2);
  await page.clock.runFor(1000);
  assert.deepEqual(await gameActions(page), expected);
  await page.clock.runFor(2300);
  expected.push('自動 出發');
  await waitAction(page, expected);
  await enterBattle(page, 'pinkbean', raid);
  await page.clock.runFor(390);
  await progress(page, '3/4');
  await result(page, raid, 'dead');
  await page.clock.runFor(390);
  expected.push('自動 回到房間');
  await waitAction(page, expected);
  await openRoom(page, raid);
  await page.clock.runFor(1500);
  assert.deepEqual(await gameActions(page), expected);
  await page.clock.fastForward(12_450);
  await seeStatus(page, '沒有收到同一房間的新免費額度');
  await progress(page, '3/4');
  assert.deepEqual(await gameActions(page), expected);
}, { free: 2, clock: true }));

test('從未顯示免費數字的單人房通關後，可待房間穩定再續場', () => replay('pinkbean', async (page, raid) => {
  const expected = await freezeWhileReturning(page, raid, 'win');
  await openRoom(page, raid);
  await page.clock.runFor(460);
  assert.deepEqual(await gameActions(page), expected);
  await page.clock.runFor(650);
  expected.push('自動 出發');
  await waitAction(page, expected);
  await progress(page, '1/2');
}, { free: undefined, clock: true }));

test('首次未知額度通關後，回房先空白再補舊一場，不能在正式額滿前出發', () => replay('pinkbean', async (page, raid) => {
  await begin(page);
  await enterBattle(page, 'pinkbean', raid);
  await progress(page, '1/2');
  await treasure(page);
  const expected = ['自動 出發', '自動 寶箱 3'];
  await waitAction(page, expected);
  await treasure(page, { selected: 2, opened: true });
  expected.push('自動 收下');
  await waitAction(page, expected);
  await result(page, raid, 'win');
  expected.push('自動 回到房間');
  await waitAction(page, expected);
  await page.clock.pauseAt(await page.evaluate(() => Date.now() + 400));
  await openRoom(page, raid);
  await page.clock.runFor(420);
  await showReturnedLobbyQuota(page, 1);
  await page.clock.runFor(2080);
  assert.deepEqual(await gameActions(page), expected);
  await seeStatus(page, '無法核實剩餘免費額度');
  await progress(page, '1/2');
  await showReturnedLobbyQuota(page, 0, true);
  await page.clock.runFor(390);
  assert.deepEqual(await gameActions(page), expected);
}, { free: undefined, clock: true }));

test('兩次未知額度的通關都要列入首次出現的舊二場，不能開第三場', () => replay('pinkbean', async (page, raid) => {
  const expected = await freezeWhileReturning(page, raid, 'win', 3);
  await openRoom(page, raid);
  await page.clock.runFor(1100);
  expected.push('自動 出發');
  await waitAction(page, expected);
  await enterBattle(page, 'pinkbean', raid);
  await page.clock.runFor(390);
  await progress(page, '2/3');
  await result(page, raid, 'win');
  await page.clock.runFor(390);
  expected.push('自動 回到房間');
  await waitAction(page, expected);
  await openRoom(page, raid);
  await page.clock.runFor(420);
  await showReturnedLobbyQuota(page, 2);
  await page.clock.runFor(2080);
  assert.deepEqual(await gameActions(page), expected);
  await seeStatus(page, '無法核實剩餘免費額度');
  await progress(page, '2/3');
}, { free: undefined, clock: true }));

test('同一場未知通關結算重繪只扣一次，首次見二場及失敗後更新均受剩一場上限約束', () => replay('pinkbean', async (page, raid) => {
  await begin(page, 4);
  await enterBattle(page, 'pinkbean', raid);
  await progress(page, '1/4');
  await page.clock.pauseAt(await page.evaluate(() => Date.now() + 400));
  for (let copy = 0; copy < 2; copy++) {
    await result(page, raid, 'win');
    await page.locator('.ir2 [data-act="lobby"]').evaluate(button => { button.disabled = true; });
    await page.clock.runFor(650);
    assert.deepEqual(await gameActions(page), ['自動 出發']);
  }
  await page.locator('.ir2 [data-act="lobby"]').evaluate(button => { button.disabled = false; });
  await page.clock.runFor(390);
  const expected = ['自動 出發', '自動 回到房間'];
  await waitAction(page, expected);
  for (let round = 2; round <= 3; round++) {
    await openRoom(page, raid);
    await page.clock.runFor(420);
    await showReturnedLobbyQuota(page, round === 2 ? 2 : 3);
    await page.clock.runFor(1100);
    if (round === 3) {
      assert.deepEqual(await gameActions(page), expected);
      await page.clock.runFor(2200);
    }
    expected.push('自動 出發');
    await waitAction(page, expected);
    await enterBattle(page, 'pinkbean', raid);
    await page.clock.runFor(390);
    await progress(page, `${round}/4`);
    await result(page, raid, 'dead');
    await page.clock.runFor(390);
    expected.push('自動 回到房間');
    await waitAction(page, expected);
  }
  await openRoom(page, raid);
  await page.clock.runFor(1800);
  assert.deepEqual(await gameActions(page), expected);
  await page.clock.fastForward(12_450);
  await seeStatus(page, '沒有收到同一房間的新免費額度');
  await progress(page, '3/4');
}, { free: undefined, clock: true }));

function showReturnedQuotaBadge(page, free) {
  return page.locator('.crm').evaluate((room, free) => {
    room.insertAdjacentHTML('afterbegin', `<div class="cv-top"><div class="cv-ttl">
      <i>今天剩 ${free} 場＋入場券 4</i></div></div>`);
  }, free);
}

for (const outcome of ['dead', 'timeout']) {
  test(`${outcome === 'dead' ? '倒下' : '時間到'}後最後一場回房晚到舊標題正數，不會在額滿公告前再出發`, () => replay('pinkbean', async (page, raid) => {
    const expected = await freezeWhileReturning(page, raid, outcome);
    await openRoom(page, raid);
    await page.clock.runFor(420);
    await showReturnedQuotaBadge(page, 1);
    await page.clock.runFor(2080);
    assert.deepEqual(await gameActions(page), expected);
    await showReturnedLobbyQuota(page, 0, true);
    await page.clock.runFor(390);
    await seeStatus(page, '今天免費場次已用完');
    await progress(page, '1/2');
    assert.deepEqual(await gameActions(page), expected);
  }, { free: 1, clock: true }));
}

test('倒下後只有同房晚到的標題一場，沒有公告就逾時停止', () => replay('pinkbean', async (page, raid) => {
  const expected = await freezeWhileReturning(page, raid);
  await openRoom(page, raid);
  await page.clock.runFor(420);
  await showReturnedQuotaBadge(page, 1);
  await page.clock.runFor(2500);
  assert.deepEqual(await gameActions(page), expected);
  await page.clock.fastForward(12_450);
  await seeStatus(page, '沒有收到同一房間的新免費額度');
  await progress(page, '1/2');
  assert.deepEqual(await gameActions(page), expected);
}, { free: 1, clock: true }));

test('上房只有標題一場，倒下回房後標題一場搭配同房晚到公告一場才能續場', () => replay('pinkbean', async (page, raid) => {
  const expected = await freezeWhileReturning(page, raid);
  await openRoom(page, raid, { free: 1 });
  await page.clock.runFor(950);
  assert.deepEqual(await gameActions(page), expected);
  await showReturnedLobbyQuota(page, 1);
  await page.clock.runFor(1000);
  assert.deepEqual(await gameActions(page), expected);
  await page.clock.runFor(2300);
  expected.push('自動 出發');
  await waitAction(page, expected);
}, { free: 1, clock: true }));

test('新房唯一正數公告重複上一房的二場，逾時也不能當成新額度', () => replay('pinkbean', async (page, raid) => {
  const expected = await freezeWhileReturning(page, raid, 'win', 3);
  await openRoom(page, raid);
  await page.clock.runFor(420);
  await showReturnedLobbyQuota(page, 2);
  await page.clock.runFor(1100);
  expected.push('自動 出發');
  await waitAction(page, expected);
  await enterBattle(page, 'pinkbean', raid);
  await page.clock.runFor(390);
  await progress(page, '2/3');
  await result(page, raid, 'dead');
  await page.clock.runFor(390);
  expected.push('自動 回到房間');
  await waitAction(page, expected);
  await openRoom(page, raid);
  await page.clock.runFor(420);
  await showReturnedLobbyQuota(page, 2);
  await page.clock.runFor(1500);
  assert.deepEqual(await gameActions(page), expected);
  await page.clock.fastForward(12_450);
  await seeStatus(page, '沒有收到同一房間的新免費額度');
  await progress(page, '2/3');
  assert.deepEqual(await gameActions(page), expected);
}, { free: undefined, clock: true }));

test('首幀舊公告消失又重繪同樣正數，沒有更新不能回補', () => replay('pinkbean', async (page, raid) => {
  const expected = await freezeWhileReturning(page, raid);
  await openRoom(page, raid);
  await showReturnedLobbyQuota(page, 1);
  await page.clock.runFor(260);
  await page.locator('.cv-lobby .lb-tx.msg > b').evaluate(node => { node.hidden = true; });
  await page.clock.runFor(390);
  await page.locator('.cv-lobby .lb-tx.msg > b').evaluate(node => { node.hidden = false; });
  await page.clock.runFor(1300);
  assert.deepEqual(await gameActions(page), expected);
  await page.clock.fastForward(12_450);
  await seeStatus(page, '沒有收到同一房間的新免費額度');
  await progress(page, '1/2');
}, { free: 1, clock: true }));

for (const outcome of ['dead', 'timeout']) {
  test(`首場無數字且${outcome === 'dead' ? '倒下' : '時間到'}，首次晚到標題一場也不能在額滿公告前續場`, () => replay('pinkbean', async (page, raid) => {
    const expected = await freezeWhileReturning(page, raid, outcome);
    await openRoom(page, raid);
    await page.clock.runFor(420);
    await showReturnedQuotaBadge(page, 1);
    await page.clock.runFor(2680);
    assert.deepEqual(await gameActions(page), expected);
    await showReturnedLobbyQuota(page, 0, true);
    await page.clock.runFor(390);
    await seeStatus(page, '今天免費場次已用完');
    await progress(page, '1/2');
    assert.deepEqual(await gameActions(page), expected);
  }, { free: undefined, clock: true }));
}

test('首場無數字且倒下，首次標題一場須等同房正式公告才續場', () => replay('pinkbean', async (page, raid) => {
  const expected = await freezeWhileReturning(page, raid);
  await openRoom(page, raid);
  await page.clock.runFor(420);
  await showReturnedQuotaBadge(page, 1);
  await page.clock.runFor(1100);
  assert.deepEqual(await gameActions(page), expected);
  await showReturnedLobbyQuota(page, 1);
  await page.clock.runFor(1100);
  assert.deepEqual(await gameActions(page), expected);
  await page.clock.runFor(2200);
  expected.push('自動 出發');
  await waitAction(page, expected);
  await enterBattle(page, 'pinkbean', raid);
  await page.clock.runFor(390);
  await progress(page, '2/2');
  await result(page, raid, 'dead');
  await page.clock.runFor(390);
  await seeStatus(page, '已達指定場次');
  assert.deepEqual(await gameActions(page), expected);
}, { free: undefined, clock: true }));

for (const remainsPositive of [false, true]) {
  test(`回補最後一場時標題與公告同為一場，${remainsPositive ? '穩定滿三秒才可出發' : '2580ms 後歸零也不出發'}`, () => replay('pinkbean', async (page, raid) => {
    const expected = await freezeWhileReturning(page, raid);
    await openRoom(page, raid);
    await page.clock.runFor(420);
    await showReturnedQuotaBadge(page, 1);
    await page.clock.runFor(700);
    assert.deepEqual(await gameActions(page), expected);
    await showReturnedLobbyQuota(page, 1);
    await page.clock.runFor(2580);
    assert.deepEqual(await gameActions(page), expected);
    if (remainsPositive) {
      await page.clock.runFor(419);
      assert.deepEqual(await gameActions(page), expected);
      await page.clock.runFor(390);
      expected.push('自動 出發');
      await waitAction(page, expected);
    } else {
      await page.locator('.cv-lobby .lb-tx.msg > b').evaluate(node => { node.textContent = '今天還可以通關 0 場'; });
      await page.clock.runFor(900);
      await seeStatus(page, '今天免費場次已用完');
      await progress(page, '1/2');
      assert.deepEqual(await gameActions(page), expected);
    }
  }, { free: undefined, clock: true }));
}
