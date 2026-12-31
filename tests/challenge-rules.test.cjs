'use strict';

const assert = require('node:assert/strict');
const { test } = require('node:test');
const rules = require('../chrome-extension/rules.js');

test('開場沒有待選起手時依一般清單及品質，仍優先移除指定牌', () => {
  const cards = [
    { name: '紫色', tier: 2 }, { name: '一般優先', tier: 1 }, { name: '已學起手', tier: 0 }, { name: '紅色', tier: 4 },
  ];
  const open = {
    opening: true, openingFallback: true, pendingOpeners: [], hasRemove: true, remainingRemovals: 0,
    hasReroll: true, canReroll: true, remainingRerolls: 2,
  };
  const plan = rules.skillPlan('英雄', { skills: ['一般優先'], thirdOpening: '已學起手', removeSkills: ['紅色'] });
  assert.equal(rules.cardAction(cards, { ...open, plan }).card?.name, '一般優先');
  assert.equal(rules.cardAction(cards.filter(card => card.name !== '一般優先'), { ...open, plan }).card?.name, '紫色');
  assert.equal(rules.cardAction(cards, { ...open, plan: rules.skillPlan('主教') }).card?.name, '紅色');
  assert.equal(rules.cardAction(cards, { ...open, plan, canRemove: true, remainingRemovals: 2 }).type, 'open-removal');
});

test('挑戰開場缺指定起手時先重抽，耗盡後只補合法牌，整手列名則等手選', () => {
  const cards = [{ name: '低階', tier: 1 }, { name: '高階', tier: 4 }, { name: '道具', tier: 4, tag: '道具' }];
  const plan = rules.skillPlan('英雄', { opening: '究極突刺', removeSkills: ['低階', '高階'] });
  const options = { opening: true, openingFallback: true, plan, pendingOpeners: ['究極突刺'], hasRemove: true, remainingRemovals: 0,
    hasReroll: true, canReroll: false, remainingRerolls: 2 };
  assert.equal(rules.cardAction(cards, options).type, 'pause');
  assert.equal(rules.cardAction(cards, { ...options, canReroll: true }).type, 'reroll');
  const exhausted = { ...options, remainingRerolls: 0 };
  assert.deepEqual(rules.cardAction(cards, exhausted), { type: 'pause', excludedHand: true });
  assert.deepEqual(rules.cardAction(cards, { ...options, hasReroll: false, remainingRerolls: NaN }),
    { type: 'pause', excludedHand: true });
  const mixed = [...cards, { name: '合法藍牌', tier: 1 }, { name: '未列金牌', tier: 3 }];
  assert.equal(rules.cardAction(mixed, exhausted).card?.name, '合法藍牌');
  const next = [{ name: '究極突刺', level: 'Lv. 1', tag: '新技能' }, { name: '高階', level: 'Lv. 2 → 3' }];
  assert.equal(rules.cardAction(next, { ...options, opening: false, upgrade: true }).card?.name, '究極突刺');
});

test('挑戰階段處理繁中標點及逗號，關閉的炎魔通道無法以敵人點作捷徑', () => {
  assert.equal(rules.shaolinWave('第一波 314／2,435'), 'first');
  assert.equal(rules.shaolinWave('武林妖僧 38%'), 'boss');
  assert.equal(rules.zakumWave('第 2 關：剩 2 隻', ''), 'second');
  assert.equal(rules.zakumWave('門開了：往北到炎魔祭壇', ''), 'gate3');
  const player = { x: 0, y: 2390 };
  const cave = { x: 0, y: 1500, boss: true };
  assert.equal(rules.challengeObjective('zakum', 'first', player, [cave]).reason, 'waiting');
  const gate = rules.challengeObjective('zakum', 'gate1', player, [cave]);
  assert.equal(gate.reason, 'gate');
  assert.deepEqual(rules.challengeMovement(gate, player), ['ArrowUp']);
  assert.equal(rules.challengeObjective('zakum', 'gate3', { x: 0, y: 203 }, []).arrived, false);
  assert.ok(rules.skillSuggestions.夜使者.includes('飛雷神'));
  assert.deepEqual(rules.skillSuggestions.拳霸.slice(-2).map(rules.skillName), ['衝擊拳', '閃.連殺']);
});

test('皮卡啾階段只接受正確的波數、分母、狀態及過場', () => {
  assert.deepEqual(rules.pinkBeanCue('祭司的儀式　第 2／3 波　剩 8 隻'), {
    phase: 'ritual', wave: 2, remaining: 8, controlled: false,
  });
  assert.deepEqual(rules.pinkBeanCue('第 5／5 階段　神像 53%　倒 3／5　緩慢 3、殭屍化 4'), {
    phase: 'statues', stage: 5, down: 3, controlled: false,
  });
  for (const status of ['混亂', '昏迷', '誘惑']) {
    assert.equal(rules.pinkBeanCue('皮卡啾 75%　' + status + ' 1、怒氣 2').controlled, true);
  }
  for (const transition of ['儀式完成了…', '封印解開中…', '皮卡啾…']) {
    assert.equal(rules.pinkBeanCue(transition).phase, 'transition');
  }
  for (const hint of ['祭司的儀式 第 4／3 波 剩 1 隻', '第 2／5 階段 神像 43% 倒 3／2',
    '第 2／5 階段 神像 43% 倒 0／3', '皮卡啾 101%', '皮卡啾 50%　混亂 1秒']) {
    assert.equal(rules.pinkBeanCue(hint), null, hint);
  }
});

test('只在普通皮卡啾辨識壓在藥水環上的唯一實心白點', () => {
  const width = 100, height = 84, ratio = 1.25;
  const data = new Uint8ClampedArray(width * height * 4);
  const white = [255, 255, 255, 255];
  const dark = [12, 16, 24, 209];
  const bottle = [255, 90, 110, 255];
  const draw = (cx, cy, radius, color, inner = 0) => {
    for (let y = 0; y < height; y += 1) for (let x = 0; x < width; x += 1) {
      const distance = Math.hypot((x + 0.5) / ratio - cx, (y + 0.5) / ratio - cy);
      if (distance <= radius && distance >= inner) data.set(color, 4 * (y * width + x));
    }
  };
  const rings = () => {
    data.fill(0);
    for (const [cx, cy] of [[30, 27], [34, 28], [32, 31]]) {
      draw(cx, cy, 4.6, dark);
      draw(cx, cy, 4.6, white, 3.55);
      draw(cx, cy, 1.75, bottle);
    }
  };
  const mark = (cx, cy) => {
    draw(cx, cy, 3.65, [0, 0, 0, 225]);
    draw(cx, cy, 2.13, white);
  };
  const locate = combat => rules.analyzeMinimap({ width, height, data }, null, ratio, false, undefined,
    {}, true, true, false, combat).player;
  rings();
  assert.equal(locate('pinkbean'), null, '藥水環和瓶口沒有角色');
  mark(32, 29);
  assert.equal(locate(true), null, '一般戰鬥維持原輪廓門檻');
  const player = locate('pinkbean');
  assert.ok(player && Math.abs(player.x * width / ratio - 32) < 0.6 && Math.abs(player.y * height / ratio - 29) < 0.6);
  mark(53, 28);
  assert.equal(locate('pinkbean'), null, '同時存在第二個實心白點');
  data.fill(0);
  draw(32, 29, 2.13, white);
  assert.equal(locate('pinkbean'), null, '沒有深色描邊的白色雜點');
});

test('皮卡啾依當階段存活的神像、白石台與本體選位，無可靠目標就停', () => {
  const spawn = { x: 0, y: 700 };
  const right = { boss: true, x: 1000, y: -150 };
  const boss = { boss: true, x: -340, y: 190 };
  const mob = { x: 450, y: 650, kind: 8 };
  const objective = (hint, enemies = [], signals = {}) =>
    rules.pinkBeanObjective(rules.pinkBeanCue(hint), spawn, enemies, signals);
  const five = '第 5／5 階段　神像 68%　倒 1／5';
  assert.equal(objective('祭司的儀式 第 1／3 波 剩 0 隻', [mob]), null);
  assert.deepEqual(rules.challengeMovement(objective('祭司的儀式', [mob]), spawn), ['ArrowRight']);
  assert.equal(objective('第 1／5 階段 神像 100% 倒 0／1', [right, boss]), null);
  assert.equal(objective('第 2／5 階段 神像 0% 倒 2／2', [right]), null);
  assert.equal(objective(five, [right]).label, '賢者雷克斯');
  assert.equal(objective(five, [], { boss: 'BOSS・穆寧　Lv.175' }).label, '穆寧');
  assert.equal(objective(five, [right], { boss: 'BOSS・穆寧　Lv.175' }).label, '穆寧');
  assert.equal(objective(five, [right], { healing: true }).label, '艾莉爾');
  assert.equal(objective(five, [right], { mist: true, healing: true }).reason, 'mist');
  assert.equal(objective('皮卡啾 80%', [mob]), null);
  assert.equal(objective('皮卡啾 80%', [right, boss]), null);
  assert.equal(objective('皮卡啾 0%', [boss, mob]).target, boss);
  assert.equal(objective('皮卡啾 80%', [], { seated: true }).goal.y, -640);
  assert.equal(objective('皮卡啾 80%　混亂 2', [boss]), null);
  assert.equal(objective('皮卡啾…', [boss]), null);
  assert.equal(objective('未知', [boss]), null);
  assert.equal(rules.pinkBeanObjective(rules.pinkBeanCue(five), { x: 1250, y: -990 }, [right]), null);
});

test('祭司增援的橙色實心精英是有效目標', () => {
  const player = { x: 0, y: 700 };
  const elite = { x: -500, y: 650, kind: 9 };
  const cue = rules.pinkBeanCue('祭司的儀式 第 3／3 波 剩 1 隻');
  const route = rules.pinkBeanObjective(cue, player, [elite]);
  assert.equal(route?.target, elite);
  assert.deepEqual(rules.challengeMovement(route, player), ['ArrowLeft']);
});

test('底邊的祭司守衛進入攻擊距離後直接停步', () => {
  const player = { x: 96, y: 825 };
  const guard = { x: 0, y: 824, kind: 8 };
  const cue = rules.pinkBeanCue('祭司的儀式 第 3／3 波 剩 1 隻');
  const route = rules.pinkBeanObjective(cue, player, [guard]);
  assert.equal(route?.arrived, true);
  assert.deepEqual(rules.challengeMovement(route, player), []);
});

test('皮卡啾治癒標記需要錨點上的綠環與深色底', () => {
  const width = 132;
  const height = 104;
  const projection = rules.challengeProjection('pinkbean', width, height, 1);
  const anchor = projection.toMinimap({ x: 0, y: -640 });
  const read = ({ dark, center = anchor, color = [120, 255, 150] }) => {
    const data = new Uint8ClampedArray(width * height * 4);
    for (let y = 0; y < height; y += 1) {
      for (let x = 0; x < width; x += 1) {
        const radius = Math.hypot(x + 0.5 - center.x * width, y + 0.5 - center.y * height);
        if (radius >= 5.8 && radius <= 7.4) data.set([...color, 255], 4 * (y * width + x));
        else if (dark && radius < 5.8) data.set([12, 16, 24, 217], 4 * (y * width + x));
      }
    }
    return rules.pinkBeanMinimapSignals({ width, height, data }, projection, 1);
  };
  assert.equal(read({ dark: true }).healing, true);
  assert.equal(read({ dark: false }).healing, false);
  assert.equal(read({ dark: true, color: [255, 138, 196] }).healing, false);
  assert.equal(read({ dark: true, center: { x: anchor.x + 0.1, y: anchor.y } }).healing, false);
});

test('龍王試煉可從提示或血條辨識，但組隊門口不算單人的樹門', () => {
  assert.equal(rules.identifyCardRaid('', '闇黑龍王的右側頭顱 35%　魔法無效'), '闇黑龍王');
  assert.equal(rules.identifyCardRaid('', '', ['BOSS・闇黑龍王的左側頭顱　Lv.175']), '闇黑龍王');
  assert.equal(rules.horntailCue('門開了：往北前進'), null);
  assert.equal(rules.horntailCue('房門提示不明'), null);
});

test('龍王 HUD 附帶已知狀態時仍保留完整關卡進度', () => {
  const progress = [
    ['迷宮室 2／3　鑰匙龍還在　剩 7 隻　增援 5　封印 2、暈眩 1',
      { activity: 'maze', room: 'maze2', keyAlive: true }],
    ['樹門亮了：走進去到下一間　光明的加護', { activity: 'gate', exit: 'next' }],
    ['走進左邊亮著的樹門，往光明洞穴　黑暗 3', { activity: 'gate', room: 'choice', exit: 'light' }],
    ['走進右邊亮著的樹門，往暗黑洞穴　暗黑的契約', { activity: 'gate', room: 'choice', exit: 'dark' }],
    ['化石龍長老 3／3　光明的加護', { activity: 'elders', room: 'light', down: 3 }],
    ['暗黑洞穴 第 2／3 波　剩 7 隻　虛弱 2、驅散 1', { activity: 'wave', room: 'dark', wave: 2, remaining: 7 }],
    ['闇黑龍王的左側頭顱 95%　物理無效　魅惑 4、暗黑的契約', { activity: 'trial', room: 'leftTrial' }],
    ['闇黑龍王的右側頭顱 25%　魔法無效　光明的加護', { activity: 'trial', room: 'rightTrial' }],
    ['樹門亮了：走進去，闇黑龍王洞穴　暗黑的契約', { activity: 'gate', room: 'rightTrial', exit: 'boss' }],
    ['闇黑龍王 39%　部位 4／8　光明的加護', { activity: 'parts', room: 'boss', down: 4, percent: 39 }],
    ['闇黑龍王 39%　部位 4／8　封印 2、黑暗 3、怒氣 1、光明的加護',
      { activity: 'parts', room: 'boss', down: 4, percent: 39 }],
    ['三顆頭 2／3　35 秒內打倒其他的　怒氣 2、暗黑的契約', { activity: 'heads', room: 'boss', down: 2 }],
  ];
  for (const [hint, expected] of progress) {
    assert.deepEqual(rules.horntailCue(hint), expected, hint);
    assert.equal(rules.identifyCardRaid('', hint), '闇黑龍王', hint);
  }
  assert.equal(rules.identifyCardRaid('', '闇黑龍王甦醒中…　光明的加護'), '闇黑龍王');
  assert.equal(rules.horntailCue('闇黑龍王甦醒中…　光明的加護'), null);
});

test('未知進度或非原生狀態尾碼不能作為龍王辨識線索', () => {
  const gate = '樹門亮了：走進去到下一間';
  for (const hint of ['尚未開門　光明的加護', `等待　${gate}　光明的加護`,
    `${gate}　光明的加護、暗黑的契約`, `${gate}　光明的加護、暈眩 1`,
    `${gate}　光明的加護　暈眩 1`, `${gate}　封印 2秒`, `${gate}　封印 2.5`,
    `${gate}　怒氣 2／5`, `${gate}　未知狀態、暗黑的契約`, `${gate}　暗黑的契約、未知狀態`]) {
    assert.equal(rules.horntailCue(hint), null, hint);
    assert.equal(rules.identifyCardRaid('', hint), '', hint);
  }
  assert.equal(rules.horntailCue('門開了：往北進闇黑龍王洞穴　光明的加護'), null);
});

test('傳送後舊樹門提示和其他房的提示不能移動', () => {
  const player = { x: 1800, y: -250 };
  const room = rules.horntailRoom(player);
  const previousGate = rules.horntailCue('樹門亮了：走進去到下一間');
  const ownGate = rules.horntailCue('樹門亮了：走進去，闇黑龍王洞穴');
  assert.equal(rules.horntailObjective(room, previousGate, player, [], false), null);
  assert.equal(rules.horntailObjective(room, ownGate, player, [], true), null);
  const next = rules.horntailObjective(room, ownGate, player, [], false);
  assert.deepEqual(next.goal, { x: 1150, y: -720 });
  assert.deepEqual(rules.challengeMovement(next, player), ['ArrowLeft', 'ArrowUp']);
});
