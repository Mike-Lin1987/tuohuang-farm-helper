'use strict';

const assert = require('node:assert/strict');
const { join } = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require(process.env.TUOHUANG_PLAYWRIGHT || 'playwright');

const fixture = pathToFileURL(join(__dirname, 'zakum-fixture.html')).href;
const cue = '再點一次就移除這張；想選卡請按「取消移除」';

async function openRemovalHand(page, mode, scenario) {
  const excluded = scenario.startsWith('excluded-');
  const job = excluded ? '拳霸' : '英雄';
  await page.addInitScript(({ challenge, job }) => localStorage.setItem('tuohuang-farm-settings', JSON.stringify({
    mode: challenge ? 'challenge-battle' : 'normal', job, autoResume: false, movement: 'stationary-no-pickup',
    plans: { 英雄: { opening: '究極突刺', skills: ['無雙劍舞'], removeSkills: ['虎咆哮', '迅捷反擊', '究極突刺', '無雙劍舞'] } },
  })), { challenge: mode !== 'normal', job });
  await page.goto(`${fixture}?case=camp`);
  if (excluded) {
    const panel = page.locator('#tuohuang-farm-controls');
    await panel.getByText('職業、技能與關卡', { exact: true }).click();
    await panel.locator('#farm-job').selectOption(job);
    await panel.getByLabel('拳霸流派', { exact: true }).selectOption('巨彈打王');
    await panel.getByRole('button', { name: '套用推薦', exact: true }).click();
    assert.match(await panel.locator('#farm-build-preview').textContent(), /已套用 · 巨彈打王/u);
    const removals = await page.evaluate(job => JSON.parse(localStorage.getItem('tuohuang-farm-settings')).plans[job].removeSkills, job);
    assert.deepEqual(removals, ['衝擊拳', '魔龍降臨']);
    await panel.getByText('職業、技能與關卡', { exact: true }).click();
  }
  await page.evaluate(({ mode, scenario, cue, excluded, job }) => {
    const { battle } = globalThis.raidFixture;
    const modal = document.querySelector('#modal');
    const events = document.querySelector('#events');
    const log = (event, action) => {
      events.textContent += `選卡回放 ${event.isTrusted ? '手動' : '自動'} ${action}\n`;
    };
    battle({ job, hint: mode === 'normal' ? '' : '封印圖騰 1／4', party: mode === 'party' });

    const fallback = scenario === 'fallback';
    const mixed = scenario === 'mixed-upgrade';
    let title = fallback || mixed || scenario === 'excluded-upgrade' ? '本局等級提升！Lv. 4' : '選一個起手技能';
    let choices = excluded ? ['衝擊拳'] : fallback ? ['八面神威', '大地震擊'] : ['究極突刺', '無雙劍舞', '虎咆哮'];
    let followedManual = false;
    let rerolls = 1;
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
      const reroll = modal.querySelector('.ic-btn.reroll');
      if (excluded || fallback) {
        reroll.textContent = rerolls && excluded ? '重抽' : `重抽（剩 ${rerolls}）`;
        reroll.disabled = !rerolls;
        reroll.addEventListener('click', event => {
          log(event, '重抽');
          rerolls = 0;
          show();
        });
      }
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
        if (excluded || mixed) {
          const tag = card.appendChild(document.createElement('span'));
          tag.className = 'ic-tag';
          const newSkill = name === '閃．連殺' || (mixed && name === '究極突刺');
          tag.textContent = newSkill ? '新技能' : '紅色強化';
          if (title.startsWith('本局等級提升')) {
            const level = card.appendChild(document.createElement('span'));
            level.className = 'ic-bar-t';
            level.textContent = newSkill ? 'Lv. 1' : 'Lv. 2 → 3';
          }
          if (mixed && name === '虎咆哮') {
            const text = card.appendChild(document.createElement('span'));
            text.className = 'ic-text';
            text.textContent = '掉寶率 +10%';
          }
        }
        card.addEventListener('click', event => {
          if (!removing) {
            log(event, `選擇 ${name}`);
            if (excluded && !followedManual && event.isTrusted) {
              followedManual = true;
              title = '本局等級提升！Lv. 5';
              choices = ['魔龍降臨', '閃．連殺'];
              show();
              return;
            }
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
          choices[index] = excluded ? '魔龍降臨' : '迅捷反擊';
          residual = scenario === 'residual';
          show();
        });
      });
      updateMode();
    }
    show();
  }, { mode, scenario, cue, excluded, job });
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

async function verifyMixedUpgrade(browser) {
  for (const mode of ['normal', 'solo', 'party']) {
    await withRemovalHand(browser, mode, 'mixed-upgrade', async page => {
      const remove = page.locator('.ic-btn.remove');
      const status = page.locator('#tuohuang-farm-controls [role=status]');
      if (mode === 'party') {
        await remove.click();
        await start(page);
      } else {
        await remove.evaluate(button => { button.textContent = '移除一張'; });
        await start(page);
        await status.filter({ hasText: '等待顯示剩餘移除次數' }).waitFor({ timeout: 3800 });
        await expectNoMoreActions(page, []);
        await remove.evaluate(button => {
          button.disabled = true;
          button.textContent = '移除一張（剩 1）';
        });
        await status.filter({ hasText: '等待移除按鈕可以使用' }).waitFor({ timeout: 3800 });
        await expectNoMoreActions(page, []);
        await remove.evaluate(button => { button.disabled = false; });
      }
      await waitForAction(page, opener);
      const removal = mode === 'party' ? ['手動 進入移除', ...confirmed.slice(1)] : confirmed;
      assert.deepEqual(await cardActions(page), [...removal, opener]);
    });
  }
}

async function verifyStepBomb(browser) {
  const page = await browser.newPage({ viewport: { width: 1100, height: 900 } });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  const panel = page.locator('#tuohuang-farm-controls');
  const status = panel.locator('[role=status]');
  const events = page.locator('#events');
  const accepted = () => events.textContent().then(log => log.split('\n').filter(line =>
    /^(?:自動|手動) (?:楓幣炸彈|未列紅牌|未列金牌|致命暗殺|重抽|進入移除)$/u.test(line)));
  const waitForGame = action => events.filter({ hasText: action }).waitFor({ timeout: 4800 });
  const selection = async (title, controls = false) => page.evaluate(({ title, controls }) => {
    const candidates = [{ name: '未列紅牌', tier: 4, level: 'Lv. 8 → 9' }, { name: '未列金牌', tag: '金色強化' },
      { name: '致命暗殺', tag: '綠色強化', level: 'Lv. 2 → 3' }];
    if (!controls) candidates.push({ name: '楓幣炸彈', tag: '藍色強化', level: 'Lv. 1 → 2' });
    globalThis.raidFixture.cards(title, candidates);
    const chooser = document.querySelector('#modal .ic-win');
    const assassination = chooser.querySelector('[data-log="致命暗殺"]');
    assassination.insertAdjacentHTML('beforeend', '<span class="ic-text">冷卻時間 -8%</span>');
    if (!controls) return;
    chooser.insertAdjacentHTML('beforeend', '<button class="ic-btn remove" data-log="進入移除">移除一張（剩 1）</button>' +
      '<button class="ic-btn reroll" data-log="重抽">重抽（剩 1）</button>');
    const reroll = chooser.querySelector('.reroll');
    reroll.onclick = () => { reroll.textContent = '重抽（剩 0）'; reroll.disabled = true; };
  }, { title, controls });
  try {
    const saved = { opening: '瞬步連擊', secondOpening: '楓幣炸彈', thirdOpening: '神偷流派', fourthOpening: '震盪爆',
      skills: ['楓幣炸彈', '神偷流派', '震盪爆', '千閃流派', '瞬步連擊'], removeSkills: ['落葉斬', '迴旋斬'] };
    await page.addInitScript(plan => localStorage.setItem('tuohuang-farm-settings', JSON.stringify({
      job: '英雄', autoResume: false, movement: 'stationary-no-pickup', plans: { 暗影神偷: plan },
    })), saved);
    await page.goto(`${fixture}?case=camp`);
    assert.equal(await panel.locator('#farm-job').inputValue(), '英雄');
    await page.evaluate(() => globalThis.raidFixture.battle({ job: '暗影神偷' }));
    await selection('本局等級提升！Lv. 4');
    await start(page);
    await waitForGame('自動 楓幣炸彈');
    assert.deepEqual(await accepted(), ['自動 楓幣炸彈']);
    assert.deepEqual(await page.evaluate(() => JSON.parse(localStorage.getItem('tuohuang-farm-settings')).plans.暗影神偷), saved);

    await selection('技能升級寶箱：選一招升級');
    await events.filter({ hasText: /自動 楓幣炸彈[\s\S]*自動 楓幣炸彈/u }).waitFor();
    await selection('戰鬥命令：選一招升級');
    await events.filter({ hasText: /(?:自動 楓幣炸彈[\s\S]*?){3}/u }).waitFor();
    await selection('本局等級提升！Lv. 5', true);
    await waitForGame('自動 重抽');
    await status.filter({ hasText: '這手沒有符合設定的牌' }).waitFor();
    const expected = ['自動 楓幣炸彈', '自動 楓幣炸彈', '自動 楓幣炸彈', '自動 重抽'];
    assert.deepEqual(await accepted(), expected);
    await page.locator('#modal [data-log="未列紅牌"]').click();
    await selection('本局等級提升！Lv. 6');
    await events.filter({ hasText: /手動 未列紅牌[\s\S]*自動 楓幣炸彈/u }).waitFor();
    expected.push('手動 未列紅牌', '自動 楓幣炸彈');

    await page.keyboard.press('F8');
    const settings = panel.getByText('職業、技能與關卡', { exact: true });
    await settings.click();
    await panel.locator('#farm-job').selectOption('暗影神偷');
    await panel.locator('#farm-priority-summary').click();
    await panel.locator('#farm-priority-add').selectOption('致命暗殺');
    await settings.click();
    await selection('本局等級提升！Lv. 7');
    await start(page);
    await waitForGame('自動 致命暗殺');
    assert.deepEqual(await accepted(), [...expected, '自動 致命暗殺']);
    assert.deepEqual(errors, []);
  } finally {
    await page.close();
  }
}

async function verifyExcludedHands(browser) {
  for (const [mode, scenario] of [['normal', 'excluded-opening'], ['party', 'excluded-upgrade']]) {
    await withRemovalHand(browser, mode, scenario, async page => {
      const status = page.locator('#tuohuang-farm-controls [role=status]');
      const waitForStatus = message => status.filter({ hasText: message }).waitFor({ timeout: 3800 });
      const remove = page.locator('.ic-btn.remove');
      const reroll = page.locator('.ic-btn.reroll');
      await remove.evaluate(button => { button.textContent = '移除一張'; });
      await reroll.evaluate(button => { button.textContent = '重抽（剩 1）'; });
      await start(page);
      await waitForStatus('等待顯示剩餘移除次數');
      await expectNoMoreActions(page, []);
      await remove.evaluate(button => {
        button.disabled = true;
        button.textContent = '移除一張（剩 1）';
      });
      await waitForStatus('等待移除按鈕可以使用');
      await expectNoMoreActions(page, []);
      await remove.evaluate(button => { button.disabled = false; });
      const removed = ['自動 進入移除', '自動 初選 衝擊拳', '自動 確認 衝擊拳'];
      await waitForAction(page, removed.at(-1));
      await waitForStatus('等待顯示剩餘重抽次數');
      await expectNoMoreActions(page, removed);
      await reroll.evaluate(button => { button.textContent = '重抽（剩 1）'; });
      const exhausted = [...removed, '自動 重抽'];
      await waitForAction(page, exhausted.at(-1));
      await waitForStatus('這手技能都在自動移除清單');
      await expectNoMoreActions(page, exhausted);
      await page.locator('.ic-card').filter({ hasText: '魔龍降臨' }).click();
      await waitForAction(page, '自動 選擇 閃．連殺');
      assert.deepEqual(await cardActions(page), [...exhausted, '手動 選擇 魔龍降臨', '自動 選擇 閃．連殺']);
    });
  }
}

async function verifyManualCases(browser) {
  for (const scenario of ['repaint', 'new-hand', 'wrong-target', 'hint-only', 'highlight-only', 'disabled', 'rejected', 'fallback', 'no-ack', 'residual']) {
    await withRemovalHand(browser, 'normal', scenario, async page => {
      await start(page);
      const expected = scenario === 'fallback' ? ['自動 重抽'] :
        ['no-ack', 'residual'].includes(scenario) ? confirmed : firstRemoval;
      await waitForAction(page, expected.at(-1));
      await expectNoMoreActions(page, expected);
      if (scenario === 'fallback') assert.match(await page.locator('#tuohuang-farm-controls [role=status]').textContent(), /等待起手技能/u);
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
    if (!process.argv[2] || ['normal', 'solo', 'party'].includes(process.argv[2])) console.log('Chromium 回放通過：移除確認與起手順序。');
    if (!process.argv[2] || process.argv[2] === 'excluded') {
      await verifyExcludedHands(browser);
      console.log('Chromium 回放通過：巨彈打王的開場及組隊升級，依序移除、重抽、等手選並接續。');
    }
    if (!process.argv[2] || process.argv[2] === 'policy') {
      await verifyMixedUpgrade(browser);
      await verifyStepBomb(browser);
      console.log('Chromium 回放通過：一般、挑戰單人與組隊升級先移除；既有瞬步炸彈依本局職業排除技能，手選與修改後可接續。');
    }
  } finally {
    await browser.close();
  }
}

verify().catch(error => { console.error(error); process.exitCode = 1; });
