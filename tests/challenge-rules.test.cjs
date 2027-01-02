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

test('炎魔貼近閉門的側牆時，仍有安全的回中方向', () => {
  for (const [phase, x, y] of [['first', -360, 2140], ['second', 440, 1310], ['totems', -390, 540]]) {
    const player = { x, y };
    const route = rules.zakumNorthObjective(phase, player);
    assert.ok(rules.challengeMovement(route, player).includes(x < 0 ? 'ArrowRight' : 'ArrowLeft'), phase);
  }
  const nearGate = { x: 0, y: 2175 };
  assert.deepEqual(rules.challengeMovement(rules.zakumNorthObjective('first', nearGate), nearGate), []);
});

test('炎魔往北走位在開門近側先橫移，通過後不因舊提示折返', () => {
  for (const [phase, entry, exit] of [['gate1', 2130, 1700], ['gate2', 1310, 865], ['gate3', 540, 110]]) {
    const objective = player => rules.challengeObjective('zakum', phase, player, [], false, null, { northward: true });
    const player = { x: 55, y: entry + 28 };
    assert.deepEqual(rules.challengeMovement(objective(player), player), ['ArrowLeft'], phase);
    const beyond = { x: 150, y: exit - 40 };
    assert.deepEqual(rules.challengeMovement(objective(beyond), beyond), [], phase);
  }
});

test('炎魔由本人位置確認通過第三道門後，即使提示殘留仍可避開熔岩', () => {
  const insideAltar = { x: 0, y: 110 };
  const inPassage = { x: 0, y: 380 };
  const route = player => rules.challengeObjective('zakum', 'gate3', player, [], true, null, { northward: true });
  assert.equal(route(insideAltar).reason, 'lava');
  assert.equal(route(inPassage).reason, 'gate');
  assert.equal(rules.challengeObjective('zakum', 'gate3', insideAltar, [], true).reason, 'gate');
});

test('炎魔的五個戰鬥區各自接受合法站位，拒絕未知和越界座標', () => {
  const stands = {
    first: { x: 0, y: 2460 }, second: { x: 140, y: 1600 }, totems: { x: -180, y: 790 },
    altar: { x: 0, y: -290 }, humanoid: { x: 460, y: -540 },
  };
  for (const [stage, point] of Object.entries(stands)) assert.deepEqual(rules.zakumPoint(`stand:${stage}`, point), point);
  assert.equal(rules.zakumPoint('stand:second', stands.first), null);
  assert.equal(rules.zakumPoint('stand:altar', { x: 0, y: -580 }), null, '祭壇中央的空白區不可站');
  assert.equal(rules.zakumPoint('stand:altar', { x: 0, y: '120' }), null);
  assert.equal(rules.zakumPoint('stand:humanoid', { x: Infinity, y: -540 }), null);
  assert.equal(rules.zakumPoint('constructor', stands.humanoid), null);
});

test('炎魔三道門的中繼只能放在來源區，通過路點或踏進通道後繼續前往原出口', () => {
  const gates = [
    ['gate1', { x: 180, y: 2350 }, { x: -210, y: 2450 }, 2130, 1700],
    ['gate2', { x: 155, y: 1515 }, { x: -210, y: 1600 }, 1310, 865],
    ['gate3', { x: 180, y: 730 }, { x: -210, y: 880 }, 540, 110],
  ];
  for (const [phase, point, start, entry, exit] of gates) {
    const id = `gate:${phase}`;
    const path = rules.challengeObjective('zakum', phase, start, []);
    assert.deepEqual(rules.zakumPoint(id, point), point);
    const route = rules.zakumRecordedObjective(id, point, path, start);
    assert.equal(route.recorded, true);
    assert.deepEqual(route.waypoint, point);
    assert.deepEqual(route.goal, path.goal);
    assert.equal(rules.zakumPoint(id, { x: 0, y: entry + 40 }), null, '中繼不可貼近門口');
    assert.equal(rules.zakumPoint(id, { x: 0, y: exit }), null, '出口位於下一區');
    for (const position of [point, { x: 0, y: entry - 35 }, { x: 0, y: exit }]) {
      const current = rules.challengeObjective('zakum', phase, position, []);
      assert.equal(rules.zakumRecordedObjective(id, point, current, position), null);
    }
  }
  const position = { x: 0, y: 2450 };
  const closed = rules.challengeObjective('zakum', 'first', position, []);
  assert.equal(rules.zakumRecordedObjective('gate:gate1', gates[0][1], closed, position), null);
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

test('單人炎魔從密集藥水白環辨識唯一清楚的本人白點', () => {
  const width = 126, height = 106;
  const white = [255, 255, 255, 255];
  const player = { x: 32, y: 29 };
  for (const ratio of [1.25, 1.6, 1.99, 2.1]) {
    const data = new Uint8ClampedArray(width * height * 4);
    const draw = (cx, cy, radius, color, inner = 0, clip = Infinity) => {
      for (let y = 0; y < height; y += 1) for (let x = 0; x < width; x += 1) {
        const dx = (x + 0.5) / ratio - cx;
        const distance = Math.hypot(dx, (y + 0.5) / ratio - cy);
        if (distance <= radius && distance >= inner && dx <= clip) data.set(color, 4 * (y * width + x));
      }
    };
    const rings = () => {
      data.fill(0);
      for (const [dx, dy] of [[-10.1, -2.2], [-3.6, -1.2], [-3, 2], [5.6, -3.1], [2, 6.8], [0, 0]]) {
        const x = player.x + dx, y = player.y + dy;
        draw(x, y, 4.6, [12, 16, 24, 209]);
        draw(x, y, 4.6, white, 3.55);
        draw(x, y, 1.75, [255, 90, 110, 255]);
      }
    };
    const mark = (x, y, core = white, clip = Infinity) => {
      draw(x, y, 3.65, [0, 0, 0, 225]);
      draw(x, y, 2.13, core, 0, clip);
    };
    const locate = (combat = 'zakum') => rules.analyzeMinimap({ width, height, data }, null, ratio, false, undefined,
      {}, true, true, false, combat).player;

    rings();
    assert.equal(locate(), null, `沒有本人時不誤認藥水環，倍率 ${ratio}`);
    mark(player.x, player.y, [255, 255, 255, 155]);
    assert.equal(locate(), null, `沒有清楚實心白點，倍率 ${ratio}`);
    mark(player.x, player.y);
    const found = locate();
    assert.ok(found && Math.hypot(found.x * width / ratio - player.x, found.y * height / ratio - player.y) < 0.6,
      `辨識被遮住的本人圓心，倍率 ${ratio}`);
    assert.equal(locate(true), null, `舊戰鬥仍用原辨識，倍率 ${ratio}`);
    mark(48, 26);
    assert.equal(locate(), null, `同時存在第二個白點，倍率 ${ratio}`);
    rings();
    mark(48, 26);
    assert.ok(locate(), `另一顆白點原本可單獨辨識，倍率 ${ratio}`);
    mark(player.x, player.y, white, 1.15);
    assert.equal(locate(), null, `遠處有不完整但仍像本人的白點，倍率 ${ratio}`);
    rings();
    mark(player.x, player.y, white, 1.15);
    assert.equal(locate(), null, `只有不完整的白點也維持停步，倍率 ${ratio}`);
    data.fill(0);
    draw(player.x, player.y, 2.13, white);
    assert.equal(locate(), null, `沒有描邊的白色雜點，倍率 ${ratio}`);
  }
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
