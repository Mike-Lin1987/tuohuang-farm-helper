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
