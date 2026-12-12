(() => {
  'use strict';

  const profile = Object.freeze({
    job: '暗影神偷',
    map: '巨大的樹木',
    difficulty: '煉獄',
    opening: '迴旋斬',
    fallback: '瞬步連擊',
    skills: Object.freeze(['快速舞斬', '輪斬流派', '迴旋斬', '爆斬流派']),
    premiumSkills: Object.freeze(['輪斬流派', '迴旋斬', '爆斬流派']),
    removeSkills: Object.freeze(['落葉斬', '楓幣炸彈']),
  });

  const clean = (text = '') => text.normalize('NFKC').replace(/[\s\u200b-\u200d]+/gu, ' ').trim();
  const jobs = Object.freeze(['英雄', '聖騎士', '黑騎士', '火毒', '冰雷', '主教', '箭神', '神射手',
    '夜使者', '暗影神偷', '拳霸', '槍神', '龍魔導', '影武者']);
  const difficulties = Object.freeze(['普通', '困難', '惡夢', '地獄', '煉獄']);
  const maps = Object.freeze([
    { name: '冒險者修練場3', area: '楓之島' },
    { name: '巨大的樹木', area: '維多利亞島' },
    { name: '結冰的平原II', area: '冰原雪域' },
    { name: '雲彩露臺＜4＞', area: '玩具城', alias: '雲彩露臺' },
    { name: '龍之谷', area: '神木村' },
    { name: '水世界', area: '水世界' },
    { name: '時間神殿', area: '時間神殿' },
  ]);
  const skillSuggestions = Object.freeze({
    英雄: ['究極突刺', '反射之盾'], 聖騎士: ['騎士衝擊波'], 黑騎士: ['龍咆哮'],
    火毒: ['火流星'], 冰雷: ['電閃雷鳴', '暴風雪'], 主教: ['天怒'],
    箭神: ['暴風神射', '箭雨'], 夜使者: ['風魔手裏劍'],
    暗影神偷: [...profile.skills, profile.fallback, '落葉斬', '楓幣炸彈', '致命暗殺', '煙幕彈', '隱身術', '飛刀斬'],
    拳霸: ['魔龍降臨'], 槍神: ['瞬‧迅雷', '海盜魚雷'],
    龍魔導: ['火輪舞', '閃電球', '龍神之怒', '四連殺', '烈焰爆擊'],
    影武者: ['狂刃風暴', '翔空落葉斬', '短刀護佑', '幻影箭', '怪物大爆炸'],
  });
  function skillName(value) {
    if (typeof value !== 'string') return '';
    const name = clean(value).replace(/\s*Lv\.?\s*\d+(?:\s*\/\s*\d+)?(?:\s*\(滿級\))?$/iu, '').trim();
    return name === '舜步連擊' ? '瞬步連擊' : name;
  }
  const skillNames = values => [...new Set((Array.isArray(values) ? values : []).map(skillName).filter(Boolean))];
  const compact = text => clean(text).replace(/\s/gu, '').replaceAll('台', '臺');
  const removalAliases = new Map([['楓葉斬', '落葉斬'], ['楓葉炸彈', '楓幣炸彈']]);
  const removalName = name => {
    const normalized = skillName(name);
    return removalAliases.get(normalized) ?? normalized;
  };
  const openingSkills = plan => skillNames([plan.opening, plan.secondOpening]);
  const retainedSkills = plan => [...openingSkills(plan), plan.fallback, ...plan.skills, ...plan.premiumSkills].filter(Boolean);

  function skillPlan(job, saved) {
    const defaults = job === profile.job ? profile : {};
    const plan = saved ?? defaults;
    const fallback = skillName(plan.fallback);
    const opening = skillName(plan.opening);
    const secondOpening = skillName(plan.secondOpening);
    const normalized = {
      opening,
      secondOpening: secondOpening === opening ? '' : secondOpening,
      skills: skillNames(plan.skills).filter(name => name !== fallback),
      premiumSkills: skillNames(plan.premiumSkills).filter(name => name !== fallback),
      fallback,
    };
    const protectedNames = new Set(retainedSkills(normalized).map(removalName));
    const removals = [...new Set(skillNames(plan.removeSkills ?? defaults.removeSkills).map(removalName))];
    return { ...normalized, removeSkills: removals.filter(name => !protectedNames.has(name)) };
  }

  function isMapButton(text, map) {
    const title = compact(text);
    const area = compact(map.area);
    return [map.name, map.alias].filter(Boolean).some(name => {
      const target = compact(name);
      return title === target || title.startsWith(target + area) ||
        title.startsWith(target + 'Lv.') || title.startsWith(area + target);
    });
  }

  function isSelectedMap(text, map) {
    const screen = compact(text);
    const area = compact(map.area);
    return [map.name, map.alias].filter(Boolean).some(name => screen.includes(area + compact(name) + '建議'));
  }

  function isResultMap(text, map) {
    const screen = compact(text);
    return [map.name, map.alias].filter(Boolean).some(name => screen.includes(compact(name)));
  }
  const dropStat = '(?:裝備\\s*)?(?:掉寶率|掉寶|掉落(?:機率|率))';
  const percent = '([+−-]?\\d+(?:\\.\\d+)?)\\s*%';
  const dropChange = new RegExp(`${dropStat}\\s*[:：]?\\s*${percent}\\s*(?:→|➜|->)\\s*${percent}`, 'u');
  const dropIncrease = new RegExp(`${dropStat}\\s*[:：]?\\s*(?:[+]|提高|增加|提升)\\s*${percent}`, 'u');
  const increaseDrop = new RegExp(`(?:提高|增加|提升)\\s*${dropStat}\\s*${percent}`, 'u');
  const lowerDrop = new RegExp(`(?:降低|減少|下調)\\s*${dropStat}|${dropStat}\\s*[:：]?\\s*(?:降低|減少|下調|[−-])`, 'u');
  const dropMultiplier = new RegExp(`${dropStat}\\s*[:：]?\\s*[×x]\\s*(\\d+(?:\\.\\d+)?)`, 'iu');
  const amount = '(\\d+(?:\\.\\d+)?)\\s*%';
  const cooldown = new RegExp(`冷卻(?:時間|秒數)?\\s*[:：]?\\s*(?:[−-]|縮短|降低|減少)\\s*${amount}|(?:縮短|降低|減少)\\s*冷卻(?:時間|秒數)?\\s*${amount}|冷卻縮減\\s*\\+?\\s*${amount}`, 'u');
  const attack = new RegExp(`攻擊(?:力(?:加成)?|加成)\\s*[:：]?\\s*(?:\\+|提升|增加)\\s*${amount}`, 'u');

  function dropBonus(text) {
    const lines = text.normalize('NFKC').split(/[\n。；;，,]+/u).map(line => clean(line));
    let best = 0;
    for (const line of lines) {
      const change = line.match(dropChange);
      if (change) {
        const from = Number(change[1].replace('−', '-'));
        const to = Number(change[2].replace('−', '-'));
        if (to < from) return 0;
        if (to > 0) best = Math.max(best, to - from);
        continue;
      }
      if (lowerDrop.test(line)) return 0;
      const increase = line.match(dropIncrease) ?? line.match(increaseDrop);
      if (increase) best = Math.max(best, Number(increase[1]));
      const multiplier = line.match(dropMultiplier);
      if (multiplier && Number(multiplier[1]) < 1) return 0;
      if (multiplier) best = Math.max(best, (Number(multiplier[1]) - 1) * 100);
    }
    return best;
  }

  const qualityRanks = new Map([
    ['green', '綠', '綠色', '綠階'], ['blue', '藍', '藍色', '藍階'], ['purple', '紫', '紫色', '紫階'],
    ['gold', 'orange', 'amber', '金', '金色', '金階', '橙', '橙色', '橙階', '橘', '橘色', '橘階'],
    ['red', '紅', '紅色', '紅階'],
  ].flatMap((names, index) => names.map(name => [name, index + 1])));

  function quality(card) {
    const tag = clean(card.tag ?? '').replace(/\s*強化$/u, '').toLowerCase();
    const tier = clean(String(card.tier ?? '')).toLowerCase();
    return qualityRanks.get(tag) ?? qualityRanks.get(tier) ?? (/^[0-4]$/u.test(tier) ? Number(tier) + 1 : 0);
  }

  function isPurpleSkill(card) {
    return !/道具|物品/u.test(clean(card.tag ?? '')) && quality(card) === qualityRanks.get('purple');
  }

  function matchSkillLevel(level) {
    const match = /^(?<activation>啟用\s*)?Lv\.?\s*(?<level>[1-9]\d*)(?:\s*(?:→|->)\s*(?:Lv\.?\s*)?(?<nextLevel>[1-9]\d*))?(?:\s*\((?:已)?滿(?:級)?\))?$/iu
      .exec(clean(level ?? ''))?.groups;
    return match && !(match.activation && match.nextLevel) ? match : null;
  }

  function isTalentActivationLevel(level) {
    return Boolean(matchSkillLevel(level)?.activation);
  }

  function isNewTalent(card) {
    return card.enabled !== false && clean(card.tag ?? '') === '天賦' && isTalentActivationLevel(card.level);
  }

  function isSkillLevel(level) {
    return Boolean(matchSkillLevel(level));
  }

  function chooseLevelCard(cards, plan) {
    const candidates = cards.filter(card => card.enabled !== false && isSkillLevel(card.level));
    if (!candidates.length) return null;
    const byOrder = names => {
      for (const name of names) {
        const card = candidates.find(entry => skillName(entry.name) === name);
        if (card) return card;
      }
      return null;
    };
    const premium = candidates.filter(card => quality(card) >= qualityRanks.get('gold') &&
      plan.premiumSkills.includes(skillName(card.name)));
    premium.sort((a, b) => quality(b) - quality(a) ||
      plan.premiumSkills.indexOf(skillName(a.name)) - plan.premiumSkills.indexOf(skillName(b.name)));
    const preferred = premium[0] ?? byOrder(plan.skills) ?? byOrder(plan.fallback ? [plan.fallback] : []);
    if (preferred) return { type: 'take', card: preferred };
    if (candidates.length === 1) return { type: 'take', card: candidates[0] };
    return { type: 'take', card: candidates[Math.floor(Math.random() * candidates.length)], random: true };
  }

  function chooseCard(cards, opening = false, itemsOnly = false, chest = false, plan = profile,
    pendingOpeners = opening ? openingSkills(plan) : []) {
    const choice = cards.map(card => ({ ...card, name: skillName(card.name) }));

    if (!itemsOnly && !chest) {
      if (pendingOpeners.length) {
        for (const skill of pendingOpeners) {
          const card = choice.find(candidate => candidate.name === skill);
          if (card) return card;
        }
        return null;
      }
      const premium = choice.filter(card => plan.premiumSkills.includes(card.name) && quality(card) >= qualityRanks.get('gold'));
      premium.sort((a, b) => quality(b) - quality(a) ||
        plan.premiumSkills.indexOf(a.name) - plan.premiumSkills.indexOf(b.name));
      if (premium.length) return premium[0];

      const purple = choice.filter(card => card.name !== plan.fallback && isPurpleSkill(card));
      const eligible = purple.length ? purple : choice;
      for (const skill of plan.skills) {
        const card = eligible.find(candidate => candidate.name === skill);
        if (card) return card;
      }
      if (purple.length) return purple[0];
    }
    if (opening) return null;

    const gains = [dropBonus];
    if (chest) {
      gains.push(text => {
        const result = clean(text).match(cooldown);
        return Number(result?.[1] ?? result?.[2] ?? result?.[3] ?? 0);
      });
      gains.push(text => Number(clean(text).match(attack)?.[1] ?? 0));
    }
    for (const gain of gains) {
      const ranked = choice.map(card => ({ card, bonus: gain(card.text ?? '') }));
      ranked.sort((a, b) => b.bonus - a.bonus);
      if (ranked[0]?.bonus > 0) return ranked[0].card;
    }
    return null;
  }

  function chooseRemoval(cards, plan = profile, openingHand = false) {
    const keptSkills = new Set(retainedSkills(plan).map(removalName));
    const unwanted = cards.filter(card => !keptSkills.has(removalName(card.name)) &&
      (openingHand || !isPurpleSkill(card)) && dropBonus(card.text ?? '') === 0);
    for (const name of plan.removeSkills) {
      const candidate = unwanted.find(card => removalName(card.name) === name);
      if (candidate) return candidate;
    }
    return openingHand ? null : unwanted[0] ?? null;
  }

  function cardAction(cards, { opening, itemsOnly, chest, skillChest, upgrade, canSkip, removing,
    canRemove, canReroll, hasReroll, remainingRemovals, remainingRerolls, plan = profile, pendingOpeners, pendingTalents = [] }) {
    if (skillChest) {
      const ranked = cards.map(card => ({ card, rank: quality(card) }));
      if (!ranked.length || ranked.some(entry => !entry.rank)) return { type: 'pause', awaitingQuality: true };
      ranked.sort((a, b) => b.rank - a.rank);
      return { type: 'take', card: ranked[0].card };
    }
    const standardUpgrade = upgrade && !opening && !itemsOnly && !chest;
    const talents = !opening && !itemsOnly && !chest ? cards.filter(isNewTalent) : [];
    const talentByOrder = names => talents.length
      ? names.map(name => talents.find(card => skillName(card.name) === name)).find(Boolean) : undefined;
    if (standardUpgrade) {
      const hasLevel = cards.some(card => card.enabled !== false && isSkillLevel(card.level));
      const newSkills = cards.filter(card => {
        if (card.enabled === false) return false;
        if (isNewTalent(card)) return true;
        const tag = clean(card.tag ?? '');
        const level = clean(card.level ?? '');
        const match = matchSkillLevel(level);
        const newTag = tag.includes('新技能');
        const firstLevel = match && !match.nextLevel &&
          (newTag || (match.activation ? tag === '被動' : match.level === '1'));
        return !/道具|物品|天賦|已啟用|色強化/u.test(tag) &&
          (firstLevel || (!level && (newTag || (!tag && !hasLevel))));
      });
      const unlearned = (pendingOpeners ?? openingSkills(plan))
        .map(name => newSkills.find(card => skillName(card.name) === name)).find(Boolean);
      if (unlearned) return removing ? { type: 'cancel-removal' } :
        { type: 'take', card: unlearned, pickedOpening: skillName(unlearned.name) };
      const target = talentByOrder(pendingTalents);
      if (target) return removing ? { type: 'cancel-removal' } : { type: 'take', card: target };
      const rerollsKnown = Number.isFinite(remainingRerolls);
      const hasRerolls = rerollsKnown && remainingRerolls > 0;
      if (pendingTalents.length && (hasRerolls || (hasReroll && !rerollsKnown))) {
        if (removing) return { type: 'cancel-removal' };
        if (hasRerolls && canReroll) return { type: 'reroll' };
        return { type: 'pause', awaitingTalentReroll: true };
      }
      const talent = talentByOrder(plan.skills) ?? talents[0];
      const choice = talent ? { type: 'take', card: talent } : chooseLevelCard(cards, plan);
      if (choice) return removing ? { type: 'cancel-removal' } : choice;
    }
    const openingHand = opening && !itemsOnly && !chest;
    const openerChoices = openingHand && remainingRerolls !== 0
      ? (pendingOpeners ?? openingSkills(plan)).slice(0, 1) : pendingOpeners;
    const talent = talentByOrder([...pendingTalents, ...plan.skills]) ?? talents[0];
    const card = openerChoices?.length
      ? (standardUpgrade ? null : chooseCard(cards, opening, itemsOnly, chest, plan, openerChoices)) ?? talent
      : talent ?? chooseCard(cards, opening, itemsOnly, chest, plan, openerChoices);
    if (chest) return card ? { type: 'take', card } : { type: canSkip ? 'skip-chest' : 'pause' };
    if (!card && !retainedSkills(plan).length && !plan.removeSkills.length) {
      return { type: 'pause' };
    }
    const unwanted = openingHand || !card ? chooseRemoval(cards, plan, openingHand) : null;
    if (removing) return unwanted ? { type: 'remove-card', card: unwanted } : { type: 'cancel-removal' };
    if (canRemove && remainingRemovals > 0 && unwanted) return { type: 'open-removal' };
    if (card) return { type: 'take', card };
    if ((openingHand || remainingRemovals === 0) && canReroll && remainingRerolls > 0) return { type: 'reroll' };
    if (!itemsOnly && pendingOpeners?.length) return { type: 'pause', awaitingOpeners: true };
    if (!itemsOnly && remainingRemovals === 0 && remainingRerolls === 0) {
      const alternate = opening ? chooseCard(cards, false, false, false, plan) : null;
      if (alternate) return { type: 'take', card: alternate };
      const fallback = plan.fallback && cards.find(candidate => skillName(candidate.name) === plan.fallback);
      if (fallback) return { type: 'take', card: fallback };
    }
    return { type: 'pause' };
  }

  const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  const iceFieldName = '結冰的平原II';
  const terraceFieldName = '雲彩露臺＜4＞';
  const iceZones = [[-1480, 0, 1280, 1250], [1480, 0, 1280, 1250], [0, 0, 750, 480],
    [0, -1300, 1190, 610], [0, 1300, 1190, 610]];
  const iceCenter = Object.freeze({ x: 0.5, y: 0.5 });

  function iceFieldProjection({ width, height, data }, dpr, known) {
    // 遊戲以 6 CSS px 留白，等比例縮放到以出生點為中心的小地圖。
    const scale = Math.min((width - 12 * dpr) / 5520, (height - 12 * dpr) / 3820);
    if (!(scale > 0)) return null;
    const toWorld = point => ({ x: (point.x - 0.5) * width / scale, y: (point.y - 0.5) * height / scale });
    const toMinimap = ({ x, y }) => ({ x: 0.5 + x * scale / width, y: 0.5 + y * scale / height });
    if (!known) {
      // 片頭已消失時，用四側雪地與兩段缺口判斷地圖，中間白點不參與辨識。
      const sample = ([x, y], snowy) => {
        const point = toMinimap({ x, y });
        const px = Math.floor(point.x * width);
        const py = Math.floor(point.y * height);
        const at = 4 * (px + py * width);
        const alpha = data[at + 3];
        return snowy ? alpha >= 18 && alpha <= 140 && Math.min(data[at], data[at + 1], data[at + 2]) >= 225 : alpha <= 8;
      };
      const snow = [[-1800, 220], [1800, -220], [300, -1520], [-300, 1520]];
      const gaps = [[0, -580], [0, 580], [-1650, -1480], [1650, 1480]];
      if (!snow.every(point => sample(point, true)) || gaps.filter(point => sample(point, false)).length < 3) return null;
    }
    const walkable = ({ x, y }) => iceZones.some(([cx, cy, rx, ry]) =>
      ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1);
    const clearPath = (from, to) => {
      const steps = Math.max(1, Math.ceil(distance(from, to) / 50));
      for (let step = 1; step <= steps; step += 1) {
        const t = step / steps;
        if (!walkable({ x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t })) return false;
      }
      return true;
    };
    return {
      name: iceFieldName,
      label: '冰原',
      anchor: iceCenter,
      central: point => {
        const { x, y } = toWorld(point);
        return Math.abs(x) <= 920 && Math.abs(y) <= 365 && walkable({ x, y });
      },
      reachable: (from, to) => clearPath(toWorld(from), toWorld(to)),
      centerWaypoint(point, anchor) {
        const from = toWorld(point);
        const goal = toWorld(anchor);
        if (clearPath(from, goal)) return anchor;
        const side = from.x < 0 ? -1 : 1;
        const end = from.y < 0 ? -1 : 1;
        const alongSide = { x: 910 * side, y: 0 };
        return toMinimap(clearPath(from, alongSide) ? alongSide : { x: 920 * side, y: 990 * end });
      },
    };
  }

  function terraceFieldProjection({ width, height, data }, dpr, known) {
    // 只使用中央島、安全拾取區與四條通往中央的橋，不規劃外圍島或跳台。
    const scale = Math.min((width - 12 * dpr) / 7893, (height - 12 * dpr) / 7260);
    if (!(scale > 0)) return null;
    const x0 = width / 2 + 33.5 * scale;
    const y0 = height / 2 + 110 * scale;
    const toWorld = point => ({ x: (point.x * width - x0) / scale, y: (point.y * height - y0) / scale });
    const anchor = { x: x0 / width, y: y0 / height };
    if (!known) {
      const at = (x, y) => 4 * (Math.floor(x0 + x * scale) + Math.floor(y0 + y * scale) * width);
      const samples = [[350, 300, 214, 193, 147], [250, -2820, 183, 137, 89],
        [2900, 170, 137, 146, 168], [-2890, -150, 138, 187, 118], [300, 2560, 209, 119, 148]];
      const matches = samples.filter(([x, y, r, g, b]) => {
        const index = at(x, y);
        return data[index + 3] >= 165 && [r, g, b].every((value, channel) => Math.abs(data[index + channel] - value) <= 15);
      });
      const gaps = [[1540, -950], [1540, 950], [-1540, 950]];
      if (matches.length < 4 || gaps.filter(([x, y]) => data[at(x, y) + 3] <= 8).length < 2) return null;
    }
    const walkable = (x, y) => {
      if (Math.hypot(Math.abs(x) - 730, Math.abs(y) - 600) < 115) return false;
      return Math.hypot(x / 1090, y / 970) <= 1 ||
        (Math.abs(y) <= 145 && x >= -2420 && x <= 2320) ||
        (Math.abs(x) <= 145 && y >= -2120 && y <= 2260);
    };
    return {
      name: terraceFieldName,
      label: '露臺',
      anchor,
      worldWidth: width / scale,
      worldHeight: height / scale,
      central(point) {
        const { x, y } = toWorld(point);
        return Math.hypot(x / 820, y / 740) <= 1;
      },
      reachable(from, to) {
        const start = toWorld(from);
        const end = toWorld(to);
        const steps = Math.max(1, Math.ceil(distance(start, end) / 48));
        for (let step = 0; step <= steps; step += 1) {
          const t = step / steps;
          if (!walkable(start.x + (end.x - start.x) * t, start.y + (end.y - start.y) * t)) return false;
        }
        return true;
      },
      centerWaypoint: () => anchor,
    };
  }
  const aquaBossPositions = Object.freeze({
    final: { x: 112, y: 412 },
    prerequisite: { x: 462, y: 318 },
  });
  const aquaAttackRadius = 7;

  function aquaBossPhase(name, notice) {
    const title = clean(name);
    if (/^最終 BOSS\s*[・·]\s*海怒斯\s+Lv\.\s*\d+$/iu.test(title)) return 'final';
    if (/^BOSS\s*[・·]\s*海怒斯\s+Lv\.\s*\d+$/iu.test(title) &&
        /^最終 BOSS\s*:\s*打倒場上的 BOSS 後出現$/u.test(clean(notice))) return 'prerequisite';
    return null;
  }

  function aquaProjection(width, height, pixelRatio) {
    // 水世界的可走地形外框，加上遊戲小地圖的 6 CSS px 邊距。
    const scale = 16.9 * Math.min((width - 12 * pixelRatio) / 9600, (height - 12 * pixelRatio) / 6523);
    const x = width / 2 - 326 * scale;
    const y = height / 2 - (186 + 1030.5 / 16.9) * scale;
    return {
      toChart: point => ({ x: (point.x * width - x) / scale, y: (point.y * height - y) / scale }),
      toMinimap: point => ({ x: (x + point.x * scale) / width, y: (y + point.y * scale) / height }),
    };
  }

  // 遊戲公開地形 270010100 的外框及回憶之路中心線，世界 Y 軸向下。
  const templeOpeningRoute = [
    { x: 0, y: 0 }, { x: 300, y: -850 }, { x: 600, y: -1496 },
  ];
  const templeArrivalRadius = 95;

  function templeProjection(width, height, pixelRatio) {
    const scale = Math.min((width - 12 * pixelRatio) / 5693, (height - 12 * pixelRatio) / 6092);
    if (!Number.isFinite(scale) || scale <= 0) return null;
    const x = width / 2 - 1172.5 * scale;
    const y = height / 2 + 2716 * scale;
    return {
      scale,
      toWorld: point => ({ x: (point.x * width - x) / scale, y: (point.y * height - y) / scale }),
      toMinimap: point => ({ x: (x + point.x * scale) / width, y: (y + point.y * scale) / height }),
    };
  }

  function templeMinimapMatches({ width, height, data }, projection) {
    // 確認固定房間的灰白地形與室外的透明區，少量事件圖示可覆蓋取樣點。
    const rooms = [[-1100, -3650], [1200, -3900], [3000, -3350], [3100, -5250]];
    const gaps = [[2010, -4450], [0, -5030], [-700, -1920], [1550, -585]];
    const matches = ([x, y], visible) => {
      let count = 0;
      for (const dx of [-155, 0, 155]) for (const dy of [-155, 0, 155]) {
        const point = projection.toMinimap({ x: x + dx, y: y + dy });
        const i = 4 * (Math.floor(point.x * width) + Math.floor(point.y * height) * width);
        const alpha = data[i + 3];
        if (visible ? alpha >= 22 && alpha <= 160 && Math.min(data[i], data[i + 1], data[i + 2]) > 215 : alpha <= 8) count++;
      }
      return count >= 5;
    };
    return rooms.filter(point => matches(point, true)).length >= 3 && gaps.filter(point => matches(point, false)).length >= 3;
  }

  function templeOpeningMovement(position, segment) {
    const from = templeOpeningRoute[segment - 1];
    const to = templeOpeningRoute[segment];
    // 出生點的白點座標會因像素取整有偏差，先沿正北走離出生區。
    if (segment === 1 && position.y > -60) return ['ArrowUp'];
    // 以走廊中心線前方一小段校正 X，讓北行為主並沿斜廊逐步往東。
    const progress = Math.max(0, Math.min(1, (position.y - 72 - from.y) / (to.y - from.y)));
    const x = from.x + (to.x - from.x) * progress;
    const keys = [];
    if (Math.abs(position.x - x) > 38) keys.push(position.x < x ? 'ArrowRight' : 'ArrowLeft');
    if (Math.abs(position.y - to.y) > 55) keys.push(position.y > to.y ? 'ArrowUp' : 'ArrowDown');
    return keys;
  }

  function templeOpeningPassage(position, margin = 0) {
    return templeOpeningRoute.slice(1).some((to, i) => {
      const from = templeOpeningRoute[i];
      const dx = to.x - from.x;
      const dy = to.y - from.y;
      const t = Math.max(0, Math.min(1, ((position.x - from.x) * dx + (position.y - from.y) * dy) / (dx ** 2 + dy ** 2)));
      return distance(position, { x: from.x + t * dx, y: from.y + t * dy }) <= 320 - margin;
    });
  }

  // 公開小地圖的橢圓區域與膠囊形水道。座標每格約等於 16.9 遊戲世界單位。
  const aquaZones = [
    [320, 186, 64, 34],
    [165, 198, 42, 32], [124, 252, 50, 42], [86, 320, 44, 44],
    [474, 188, 42, 32], [520, 234, 50, 42], [566, 316, 44, 44],
    [128, 88, 52, 30], [505, 84, 52, 30],
    [320, 304, 118, 66], [250, 318, 78, 62], [392, 320, 82, 60],
    [318, 352, 100, 44], [455, 366, 62, 40], [322, 268, 60, 30],
    [152, 412, 54, 28],
  ];
  const aquaChannels = [
    [36, [[205, 183], [170, 192], [138, 215], [112, 248], [97, 288], [90, 326], [78, 354]]],
    [36, [[435, 183], [470, 176], [503, 197], [532, 236], [550, 282], [560, 326], [574, 356]]],
    [7, [[262, 184], [232, 181]]], [7, [[378, 184], [408, 181]]],
    [8, [[140, 112], [176, 170]]], [8, [[494, 108], [464, 166]]],
    [20, [[146, 264], [190, 296]]], [20, [[494, 258], [452, 300]]],
    [22, [[320, 214], [320, 246]]], [19, [[238, 368], [204, 394], [186, 406]]],
  ];
  const aquaChannelSegments = aquaChannels.flatMap(([radius, points]) => points.slice(1).map(([x, y], index) => {
    const [fromX, fromY] = points[index];
    const dx = x - fromX;
    const dy = y - fromY;
    return { x: fromX, y: fromY, dx, dy, lengthSquared: dx * dx + dy * dy, radius };
  }));

  function aquaSwimmable({ x, y }, margin = 0) {
    return aquaZones.some(([cx, cy, rx, ry]) =>
      ((x - cx) / (rx - margin)) ** 2 + ((y - cy) / (ry - margin)) ** 2 <= 1) ||
      aquaChannelSegments.some(segment => {
        const dx = x - segment.x;
        const dy = y - segment.y;
        const t = Math.max(0, Math.min(1, (dx * segment.dx + dy * segment.dy) / segment.lengthSquared));
        return (dx - t * segment.dx) ** 2 + (dy - t * segment.dy) ** 2 <= (segment.radius - margin) ** 2;
      });
  }

  function aquaPassage(from, to, margin = 2) {
    const steps = Math.max(1, Math.ceil(distance(from, to) / 1.5));
    for (let step = 1; step <= steps; step += 1) {
      const ratio = step / steps;
      if (!aquaSwimmable({ x: from.x + (to.x - from.x) * ratio, y: from.y + (to.y - from.y) * ratio },
        Math.min(margin, step))) return false;
    }
    return true;
  }

  const aquaWaypoints = [
    ...aquaZones.map(([x, y]) => ({ x, y })),
    ...aquaChannels.flatMap(([, points]) => points.map(([x, y]) => ({ x, y }))),
    { x: 250, y: 330 }, { x: 194, y: 408 },
  ];
  const aquaRoutes = new Map();

  function aquaRoute(phase) {
    if (aquaRoutes.has(phase)) return aquaRoutes.get(phase);
    const goal = aquaBossPositions[phase];
    const points = [goal, ...aquaWaypoints];
    const remaining = points.map((point, index) => ({ point, length: index ? Infinity : 0 }));
    const routes = [];
    while (remaining.length) {
      remaining.sort((a, b) => a.length - b.length);
      const next = remaining.shift();
      if (!Number.isFinite(next.length)) break;
      routes.push(next);
      for (const node of remaining) {
        const length = next.length + distance(next.point, node.point);
        if (length < node.length && aquaPassage(node.point, next.point)) node.length = length;
      }
    }
    aquaRoutes.set(phase, routes);
    return routes;
  }

  function aquaBossWaypoint(position, phase) {
    let best = null;
    let cost = Infinity;
    for (const { point, length } of aquaRoute(phase)) {
      const step = distance(position, point);
      if ((length && step <= 2) || step + length >= cost || !aquaPassage(position, point)) continue;
      best = point;
      cost = step + length;
    }
    return best;
  }
  const patrolRadius = 0.058;
  const inPatrolArea = (center, point, tolerance = 0) => distance(center, point) <= patrolRadius + tolerance;

  function healthPercent(label, fillTransform) {
    const health = label?.match(/\[?\s*([\d,]+)\s*\/\s*([\d,]+)(?:\s*\+\s*[\d,]+)?\s*\]?$/);
    if (health) {
      const current = Number(health[1].replaceAll(',', ''));
      const maximum = Number(health[2].replaceAll(',', ''));
      if (maximum > 0 && current <= maximum) return 100 * current / maximum;
    }
    const fill = fillTransform?.match(/^translateX\((-?\d+(?:\.\d+)?)%\)$/);
    const offset = fill ? Number(fill[1]) : NaN;
    return offset >= -100 && offset <= 0 ? 100 + offset : null;
  }

  function pixelGroup(r, g, b, a) {
    if (a < 125) return 0;
    const high = Math.max(r, g, b);
    const low = Math.min(r, g, b);
    if (low >= 218 && high - low < 28) return 1;
    if (high < 154 || high - low < 52) return 0;
    if (r === high && g >= r * 0.68 && b < r * 0.70) return 2;
    if (g === high && r < g * 0.86 && b < g * 0.86) return 3;
    if (b >= 146 && g >= 141 && r < Math.max(b, g) * 0.75) return 4;
    if (b === high && g < b * 0.81) return 5;
    if (r === high && g < r * 0.73) return 6;
    return 0;
  }

  const minimapWorldSpans = Object.freeze({
    冒險者修練場3: [3900, 2950], 巨大的樹木: [4780, 3740], 結冰的平原II: [5520, 3820],
    '雲彩露臺＜4＞': [7893, 7260], 龍之谷: [6808, 6606], 水世界: [9600, 6523], 時間神殿: [5693, 6092],
  });

  function minimapWorldScale(width, height, mapName, pixelRatio) {
    const span = minimapWorldSpans[mapName];
    return span ? Math.min((width - 12 * pixelRatio) / span[0], (height - 12 * pixelRatio) / span[1]) : 0;
  }

  function minimapEnemyDistance({ width, height, data }, player, mapName, dpr, radius) {
    // 小地圖等比例縮放整張地形，四邊留白與標記使用相同的繪圖比例。
    const scale = minimapWorldScale(width, height, mapName, dpr);
    if (scale <= 0) return Infinity;
    const px = player.x * width;
    const py = player.y * height;
    const extent = radius * scale;
    const left = Math.max(0, Math.floor(px - extent));
    const right = Math.min(width - 1, Math.ceil(px + extent));
    const top = Math.max(0, Math.floor(py - extent));
    const bottom = Math.min(height - 1, Math.ceil(py + extent));
    const bossCenterStep = Math.ceil(2 * dpr);
    const bossRed = at => data[at] === 255 && data[at + 1] === 59 && data[at + 2] === 59 && data[at + 3] === 255;
    let nearest = Infinity;
    for (let y = top; y <= bottom; y += 1) {
      for (let x = left; x <= right; x += 1) {
        const at = 4 * (y * width + x);
        if (data[at + 3] !== 255 || data[at] !== 255) continue;
        const g = data[at + 1];
        const b = data[at + 2];
        const ordinary = (g === 74 && b === 74) || (g === 154 && b === 46);
        // 首領的紅色也用於某些裝備環。只接受同色實心中心。
        const boss = g === 59 && b === 59 && x >= bossCenterStep && x < width - bossCenterStep &&
          y >= bossCenterStep && y < height - bossCenterStep && bossRed(at - 4 * bossCenterStep) &&
          bossRed(at + 4 * bossCenterStep) && bossRed(at - 4 * width * bossCenterStep) && bossRed(at + 4 * width * bossCenterStep);
        if (!ordinary && !boss) continue;
        const d = Math.hypot(x + 0.5 - px, y + 0.5 - py);
        if (d <= extent && d < nearest) nearest = d;
      }
    }
    return nearest / scale;
  }

  const ringAngles = Array.from({ length: 12 }, (_, index) => {
    const angle = index * Math.PI / 6;
    return [Math.cos(angle), Math.sin(angle)];
  });

  const nestRingRadii = [6.6, 6.0, 7.2, 5.7, 7.5];

  function isNestOrange(data, at) {
    const r = data[at];
    const b = data[at + 2];
    if (data[at + 3] < 155 || r < 195 || b > 85) return false;
    const hue = (data[at + 1] - b) / (r - b);
    return hue >= 0.56 && hue <= 0.67;
  }

  function isDragonNestRing({ width, height, data }, point, pixelRatio) {
    const centerX = point.x * width;
    const centerY = point.y * height;
    const margin = 8 * pixelRatio;
    const offsets = [0, -pixelRatio, pixelRatio, -2 * pixelRatio, 2 * pixelRatio];
    // 只核對可能誤認為掉落的橙色環，辨識深色底和不透明的 6.6 CSS px 內圈。
    for (const dy of offsets) {
      for (const dx of offsets) {
        const x = centerX + dx;
        const y = centerY + dy;
        if (x < margin || x >= width - margin || y < margin || y >= height - margin) continue;
        const sample = (vx, vy) => 4 * (Math.floor(y + vy * pixelRatio) * width + Math.floor(x + vx * pixelRatio));
        const dark = (vx, vy) => {
          const at = sample(vx, vy);
          return data[at + 3] >= 155 && data[at] < 100 && data[at + 1] < 100 && data[at + 2] < 100;
        };
        if (dark(-4, 0) + dark(4, 0) + dark(0, -4) + dark(0, 4) < 2) continue;
        let matches = 0;
        for (const [vx, vy] of ringAngles) {
          if (nestRingRadii.some(radius => isNestOrange(data, sample(vx * radius, vy * radius)))) matches += 1;
        }
        if (matches >= 10) return true;
      }
    }
    return false;
  }

  function isMinimapDropRing({ width, height, data }, point, ratio, kind) {
    const x = point.x * width;
    const y = point.y * height;
    const color = kind >= 7 ? 6 : kind;
    const sample = (dx, dy, radius) => {
      const px = Math.floor(x + dx * radius * ratio);
      const py = Math.floor(y + dy * radius * ratio);
      return px >= 0 && py >= 0 && px < width && py < height ? 4 * (py * width + px) : data.length;
    };
    return [4.6, 5, 6.4].some(radius => {
      let rim = 0;
      let dark = 0;
      for (const [dx, dy] of ringAngles) {
        if ([-0.6, 0, 0.6].some(offset => {
          const at = sample(dx, dy, radius + offset);
          return pixelGroup(data[at], data[at + 1], data[at + 2], data[at + 3]) === color;
        })) rim += 1;
        if (color === 6) {
          const at = sample(dx, dy, radius * 0.72);
          if (data[at + 3] >= 125 && Math.max(data[at], data[at + 1], data[at + 2]) < 100) dark += 1;
        }
      }
      // 同色的呼吸外環可能連到本體。以固定半徑的內圈核對，紅圈另確認實心怪物沒有的深色底。
      return rim >= 8 && (color !== 6 || dark >= 4);
    });
  }

  function analyzeMinimap(image, previous = { x: 0.5, y: 0.5 }, pixelRatio = 1, inspectNest = true,
    aquaPhase = undefined, work = {}, strictPlayer = false, gameMarkers = false) {
    const { width, height, data } = image;
    const size = width * height;
    if (work.groups?.length !== size) {
      work.groups = new Uint8Array(size);
      work.stack = new Int32Array(size);
    }
    const { groups, stack } = work;
    const aquatic = aquaPhase !== undefined;
    const scale = aquatic || gameMarkers ? pixelRatio : Math.min(width, height) / 132;
    const playerMinSize = gameMarkers ? Math.max(2, Math.floor(3.5 * pixelRatio)) : 2;
    const playerMaxSize = strictPlayer ? Math.ceil(pixelRatio * 6 + 1) : scale * 8;
    const lootMaxSize = (gameMarkers ? 22 : 15) * scale;
    const bosses = [];
    for (let i = 0; i < groups.length; i += 1) {
      const j = i * 4;
      const r = data[j];
      const g = data[j + 1];
      const b = data[j + 2];
      const a = data[j + 3];
      let kind = 0;
      if (aquatic && a >= 205 && r >= 246 && Math.abs(g - b) <= 2) {
        if (g >= 57 && g <= 60) kind = 7;
        else if (g >= 72 && g <= 75) kind = 8;
      }
      groups[i] = kind || pixelGroup(r, g, b, a);
    }

    const players = [];
    const whiteFragments = [];
    const loot = [];
    for (let i = 0; i < groups.length; i += 1) {
      const kind = groups[i];
      if (!kind) continue;
      let length = 1;
      let left = width;
      let top = height;
      let right = 0;
      let bottom = 0;
      let nestOrange = false;
      stack[0] = i;
      groups[i] = 0;
      for (let cursor = 0; cursor < length; cursor += 1) {
        const at = stack[cursor];
        if (inspectNest && kind === 2 && !nestOrange) nestOrange = isNestOrange(data, 4 * at);
        const x = at % width;
        const y = Math.floor(at / width);
        left = Math.min(left, x);
        right = Math.max(right, x);
        top = Math.min(top, y);
        bottom = Math.max(bottom, y);
        for (let row = Math.max(y - 1, 0); row <= Math.min(y + 1, height - 1); row += 1) {
          for (let col = Math.max(x - 1, 0); col <= Math.min(x + 1, width - 1); col += 1) {
            const next = row * width + col;
            if (groups[next] !== kind) continue;
            groups[next] = 0;
            stack[length] = next;
            length += 1;
          }
        }
      }
      const w = right - left + 1;
      const h = bottom - top + 1;
      const density = length / (w * h);
      const point = { x: (left + right + 1) / (2 * width), y: (top + bottom + 1) / (2 * height) };
      const round = w / h >= 0.66 && w / h <= 1.55;
      const middle = 4 * (Math.floor(point.y * height) * width + Math.floor(point.x * width));
      // 冰原的白點是 3 CSS px 半徑的實心白色；白色的藥水外框中心不是白點。
      if (kind === 1 && (!strictPlayer || pixelGroup(data[middle], data[middle + 1], data[middle + 2], data[middle + 3]) === 1)) {
        if (round && density >= (strictPlayer ? 0.60 : 0.47) && w >= playerMinSize && h >= playerMinSize &&
            w <= playerMaxSize && h <= playerMaxSize) {
          players.push(point);
        } else if (gameMarkers && density >= 0.50 && Math.min(w, h) >= Math.max(2, Math.floor(1.75 * pixelRatio)) &&
            Math.max(w, h) >= playerMinSize && Math.max(w, h) <= playerMaxSize) {
          whiteFragments.push(point);
        }
      }
      if (kind === 7 && round && density >= 0.68 && Math.min(w, h) >= 4 * scale &&
          Math.max(w, h) <= 10 * scale) {
        let borders = 0;
        const centerX = point.x * width;
        const centerY = point.y * height;
        for (const [dx, dy] of ringAngles) {
          for (let offset = 0; offset <= 2 * scale; offset += 0.5 * scale) {
            const x = Math.floor(centerX + dx * (w / 2 + offset));
            const y = Math.floor(centerY + dy * (h / 2 + offset));
            if (x < 0 || x >= width || y < 0 || y >= height) continue;
            const j = 4 * (y * width + x);
            if (data[j + 3] >= 100 && data[j] <= 100 && data[j + 1] <= 100 && data[j + 2] <= 100) {
              borders += 1;
              break;
            }
          }
        }
        if (borders >= 8) bosses.push(point);
      }
      // 水世界若有與怪物同色的裝備環，仍以外環尺寸和中空部分確認拾取。
      const aquaticLootRing = kind >= 7 && Math.min(w, h) >= scale * 9.5 &&
        !(data[middle] >= 246 && data[middle + 1] >= 57 && data[middle + 1] <= 75 &&
          Math.abs(data[middle + 1] - data[middle + 2]) <= 2);
      if (kind > 1 && (kind < 7 || aquaticLootRing) && round && density >= 0.14 && density <= 0.75 &&
          w >= scale * 4 && h >= scale * 4 &&
          w <= lootMaxSize && h <= lootMaxSize && length >= 9 && left > 0 && top > 0 && right < width - 1 && bottom < height - 1) {
        if (gameMarkers && !isMinimapDropRing(image, point, scale, kind)) continue;
        if (!nestOrange || !isDragonNestRing(image, point, pixelRatio)) {
          loot.push(point);
        }
      }
    }
    const aqua = aquaPhase && aquaProjection(width, height, pixelRatio);
    const boss = aqua && bosses.find(point => distance(aqua.toChart(point), aquaBossPositions[aquaPhase]) <= 9);
    const result = { loot, ...(aquatic ? { boss: boss ?? null } : {}) };
    // 兩個實心白點接近時，後繪製的深色描邊可以遮掉其中一部分。
    if (players.length === 1 && whiteFragments.some(point =>
      Math.hypot((point.x - players[0].x) * width, (point.y - players[0].y) * height) <= 7 * pixelRatio)) {
      return { ...result, player: null };
    }
    if (previous === null) return { ...result, player: players.length === 1 ? players[0] : null };
    players.sort((a, b) => distance(a, previous) - distance(b, previous));
    const player = players[0];
    return { ...result, player: player && distance(player, previous) <= 0.18 ? player : null };
  }

  function movement(from, to, tolerance = 0.009) {
    const dx = to.x - from.x;
    const dy = to.y - from.y;
    const keys = [];
    if (Math.abs(dx) > tolerance) keys.push(dx > 0 ? 'ArrowRight' : 'ArrowLeft');
    if (Math.abs(dy) > tolerance) keys.push(dy > 0 ? 'ArrowDown' : 'ArrowUp');
    return keys;
  }

  const compass = [
    [-1, 0], [1, 0], [0, -1], [0, 1],
    [-1, -1], [-1, 1], [1, -1], [1, 1],
  ].map(([x, y]) => {
    const norm = Math.hypot(x, y);
    return { x: x / norm, y: y / norm, keys: movement({ x: 0, y: 0 }, { x, y }) };
  });

  function aquaBossMovement(position, destination) {
    if (!destination) return [];
    const remaining = distance(position, destination);
    const step = Math.min(6, Math.max(3, remaining));
    let best = [];
    let closest = remaining;
    for (const direction of compass) {
      const next = { x: position.x + direction.x * step, y: position.y + direction.y * step };
      const after = distance(next, destination);
      if (after >= closest || !aquaPassage(position, next)) continue;
      closest = after;
      best = direction.keys;
    }
    return best;
  }

  function avoidWarning(unsafe, allowed, requested, previous = [], blocked = '', lookahead = 48) {
    const direction = keys => compass.find(point => point.keys.length === keys.length &&
      point.keys.every(key => keys.includes(key)));
    const forward = direction(requested);
    const active = direction(previous);
    const crosses = (point, length) => {
      for (let step = 6; step <= length; step += 6) if (unsafe(point.x * step, point.y * step)) return true;
      return false;
    };
    const inside = unsafe(0, 0);
    if (!inside && (!forward || !crosses(forward, lookahead))) return null;

    let best = [];
    let bestScore = Infinity;
    for (const point of compass) {
      if (point.keys.join(' ') === blocked || !allowed(point.x * lookahead, point.y * lookahead)) continue;
      let exit = 0;
      if (inside) {
        // 取樣受可視邊界限制，1200px 涵蓋完整擷取區的最長斜線。
        for (let step = 12; step <= 1200; step += 6) {
          const x = point.x * step;
          const y = point.y * step;
          const nextX = point.x * (step + 12);
          const nextY = point.y * (step + 12);
          if (!allowed(x, y) || !allowed(nextX, nextY)) break;
          if (unsafe(x, y) === false && unsafe(nextX, nextY) === false) {
            exit = step;
            break;
          }
        }
        if (!exit) continue;
      } else if (crosses(point, lookahead)) continue;
      const forwardFit = forward ? point.x * forward.x + point.y * forward.y : 0;
      const turn = active ? 1 - (point.x * active.x + point.y * active.y) : 0;
      const score = exit + 14 * turn - 10 * forwardFit;
      if (score < bestScore) {
        best = point.keys;
        bestScore = score;
      }
    }
    return best;
  }

  const api = Object.freeze({ profile, jobs, maps, difficulties, skillSuggestions, clean, skillName, skillNames, skillPlan, openingSkills, removalName, retainedSkills, isMapButton, isSelectedMap, isResultMap,
    dropBonus, quality, isTalentActivationLevel, isNewTalent, isSkillLevel, chooseCard, chooseRemoval, cardAction, healthPercent, analyzeMinimap, minimapEnemyDistance, minimapWorldScale, movement, avoidWarning, distance, inPatrolArea,
    iceFieldName, iceCenter, iceFieldProjection, terraceFieldName, terraceFieldProjection,
    aquaBossPositions, aquaAttackRadius, aquaBossPhase, aquaProjection, aquaPassage, aquaBossWaypoint, aquaBossMovement,
    templeOpeningRoute, templeArrivalRadius, templeProjection, templeMinimapMatches, templeOpeningMovement, templeOpeningPassage });
  if (typeof module === 'object') module.exports = api;
  else globalThis.TuohuangRules = api;
})();
