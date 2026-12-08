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
  const jobs = Object.freeze(['英雄', '聖騎士', '黑騎士', '火毒', '冰雷', '主教', '箭神', '神射手', '夜使者', '暗影神偷', '拳霸', '槍神']);
  const difficulties = Object.freeze(['普通', '困難', '惡夢', '地獄', '煉獄']);
  const maps = Object.freeze([
    { name: '冒險者修練場3', area: '楓之島' },
    { name: '巨大的樹木', area: '維多利亞島' },
    { name: '結冰的平原II', area: '冰原雪域' },
    { name: '雲彩露臺＜4＞', area: '玩具城', alias: '雲彩露臺' },
    { name: '龍之谷', area: '神木村' },
    { name: '水世界', area: '水世界' },
  ]);
  const skillSuggestions = Object.freeze({
    英雄: ['究極突刺', '反射之盾'], 聖騎士: ['騎士衝擊波'], 黑騎士: ['龍咆哮'],
    火毒: ['火流星'], 冰雷: ['電閃雷鳴', '暴風雪'], 主教: ['天怒'],
    箭神: ['暴風神射', '箭雨'], 夜使者: ['風魔手裏劍'],
    暗影神偷: [...profile.skills, profile.fallback, '落葉斬', '楓幣炸彈', '致命暗殺', '煙幕彈', '隱身術', '飛刀斬'],
    拳霸: ['魔龍降臨'], 槍神: ['瞬‧迅雷', '海盜魚雷'],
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
    return qualityRanks.get(tag) ?? qualityRanks.get(clean(card.tier ?? '').toLowerCase()) ?? 0;
  }

  function isPurpleSkill(card) {
    return !/道具|物品/u.test(clean(card.tag ?? '')) && quality(card) === qualityRanks.get('purple');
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

  function cardAction(cards, { opening, itemsOnly, chest, skillChest, canSkip, removing,
    canRemove, canReroll, remainingRemovals, remainingRerolls, plan = profile, pendingOpeners, pendingTalents = [] }) {
    if (skillChest) {
      const ranked = cards.map(card => ({ card, rank: quality(card) }));
      if (!ranked.length || ranked.some(entry => !entry.rank)) return { type: 'pause', awaitingQuality: true };
      ranked.sort((a, b) => b.rank - a.rank);
      return { type: 'take', card: ranked[0].card };
    }
    const openingHand = opening && !itemsOnly && !chest;
    const openerChoices = openingHand && remainingRerolls !== 0
      ? (pendingOpeners ?? openingSkills(plan)).slice(0, 1) : pendingOpeners;
    const pendingTalent = !opening && !itemsOnly && !chest && !pendingOpeners?.length
      ? pendingTalents.map(name => cards.find(candidate => candidate.talent && skillName(candidate.name) === name)).find(Boolean)
      : null;
    const card = pendingTalent ?? chooseCard(cards, opening, itemsOnly, chest, plan, openerChoices);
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

  const ringAngles = Array.from({ length: 12 }, (_, index) => {
    const angle = index * Math.PI / 6;
    return [Math.cos(angle), Math.sin(angle)];
  });

  function findDragonNest({ width, height, data }, pixelRatio) {
    const orange = new Uint8Array(width * height);
    const candidate = new Uint8Array(width * height);
    const centers = [];
    const offset = Math.round(6.6 * pixelRatio);
    const margin = Math.ceil(7.6 * pixelRatio);
    const seeds = [[offset, 0], [-offset, 0], [0, offset], [0, -offset]];
    for (let i = 0; i < orange.length; i += 1) {
      const at = 4 * i;
      const r = data[at];
      const g = data[at + 1];
      const b = data[at + 2];
      if (data[at + 3] < 155 || r < 195 || b > 85) continue;
      const hue = (g - b) / (r - b);
      if (hue < 0.56 || hue > 0.67) continue;
      orange[i] = 1;
      const col = i % width;
      const row = Math.floor(i / width);
      for (const [dx, dy] of seeds) {
        const x = col + dx;
        const y = row + dy;
        if (x >= margin && x <= width - margin && y >= margin && y <= height - margin) {
          candidate[y * width + x] = 1;
        }
      }
    }
    // 實線的抗鋸齒像素會混色。以各方向取樣內圈，跳過透明度較低的脈動外圈。
    const radii = [6.6, 6.0, 7.2, 5.7, 7.5];
    for (let y = margin; y <= height - margin; y += 1) {
      for (let x = margin; x <= width - margin; x += 1) {
        if (!candidate[y * width + x]) continue;
        const dark = (dx, dy) => {
          const at = 4 * (Math.floor(y + dy * pixelRatio) * width + Math.floor(x + dx * pixelRatio));
          return data[at + 3] >= 155 && data[at] < 100 && data[at + 1] < 100 && data[at + 2] < 100;
        };
        if (dark(-4, 0) + dark(4, 0) + dark(0, -4) + dark(0, 4) < 2) continue;
        let matches = 0;
        let fit = 0;
        for (const [dx, dy] of ringAngles) {
          for (const radius of radii) {
            const col = Math.floor(x + dx * radius * pixelRatio);
            const row = Math.floor(y + dy * radius * pixelRatio);
            if (col >= 0 && col < width && row >= 0 && row < height && orange[row * width + col]) {
              matches += 1;
              fit += 1 - Math.abs(radius - 6.6) / 2;
              break;
            }
          }
        }
        if (matches >= 10) centers.push({ x: x / width, y: y / height, fit });
      }
    }
    centers.sort((a, b) => b.fit - a.fit);
    const best = centers[0];
    if (!best || centers.some(point => distance(point, best) > 4 * pixelRatio / Math.min(width, height))) return null;
    return { x: best.x, y: best.y };
  }

  function analyzeMinimap(image, previous = { x: 0.5, y: 0.5 }, pixelRatio = 1, inspectNest = true) {
    const { width, height, data } = image;
    const groups = new Uint8Array(width * height);
    const stack = new Int32Array(width * height);
    const scale = Math.min(width, height) / 132;
    for (let i = 0; i < groups.length; i += 1) {
      const j = i * 4;
      groups[i] = pixelGroup(data[j], data[j + 1], data[j + 2], data[j + 3]);
    }

    const players = [];
    const loot = [];
    for (let i = 0; i < groups.length; i += 1) {
      const kind = groups[i];
      if (!kind) continue;
      let length = 1;
      let left = width;
      let top = height;
      let right = 0;
      let bottom = 0;
      stack[0] = i;
      groups[i] = 0;
      for (let cursor = 0; cursor < length; cursor += 1) {
        const at = stack[cursor];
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
      if (kind === 1 && round && density >= 0.47 && w >= 2 && h >= 2 && w <= scale * 8 && h <= scale * 8) {
        players.push(point);
      }
      if (kind > 1 && round && density >= 0.14 && density <= 0.75 && w >= scale * 4 && h >= scale * 4 &&
          w <= scale * 15 && h <= scale * 15 && length >= 9 && left > 0 && top > 0 && right < width - 1 && bottom < height - 1) {
        loot.push(point);
      }
    }
    const egg = inspectNest ? findDragonNest(image, pixelRatio) : null;
    const drops = egg ? loot.filter(mark => distance(egg, mark) > 4 * pixelRatio / Math.min(width, height)) : loot;
    if (previous === null) return { player: players.length === 1 ? players[0] : null, loot: drops, egg };
    players.sort((a, b) => distance(a, previous) - distance(b, previous));
    const player = players[0];
    return { player: player && distance(player, previous) <= 0.18 ? player : null, loot: drops, egg };
  }

  function movement(from, to, tolerance = 0.009) {
    const dx = to.x - from.x;
    const dy = to.y - from.y;
    const keys = [];
    if (Math.abs(dx) > tolerance) keys.push(dx > 0 ? 'ArrowRight' : 'ArrowLeft');
    if (Math.abs(dy) > tolerance) keys.push(dy > 0 ? 'ArrowDown' : 'ArrowUp');
    return keys;
  }

  function nestMovement(from, to) {
    return distance(from, to) <= 0.0065 ? [] : movement(from, to, 0.0045);
  }

  const compass = [
    [-1, 0], [1, 0], [0, -1], [0, 1],
    [-1, -1], [-1, 1], [1, -1], [1, 1],
  ].map(([x, y]) => {
    const norm = Math.hypot(x, y);
    return { x: x / norm, y: y / norm, keys: movement({ x: 0, y: 0 }, { x, y }) };
  });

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

  function watchNestWarning(previous, frame, unsafe, visible, x, y) {
    if (!unsafe) return previous;
    const length = Math.hypot(x, y);
    if ((visible(x, y) && unsafe(x, y)) || (length <= 48 && unsafe(0, 0))) {
      return { frame, clearFrames: 0 };
    }
    if (!previous || previous.frame === frame) return previous;
    if (!visible(0, 0)) return { frame, clearFrames: 0 };

    // 巢在擷取範圍外時，只確認目前可見的回程，接近途中會繼續檢查。
    const steps = Math.max(1, Math.ceil(length / 8));
    let clearDistance = 0;
    for (let step = 0; step <= steps; step += 1) {
      const dx = x * step / steps;
      const dy = y * step / steps;
      if (!visible(dx, dy)) break;
      if (unsafe(dx, dy)) return { frame, clearFrames: 0 };
      clearDistance = length * step / steps;
    }
    const clearFrames = clearDistance >= Math.min(length, 48) ? previous.clearFrames + 1 : 0;
    return clearFrames >= 3 ? null : { frame, clearFrames };
  }

  const api = Object.freeze({ profile, jobs, maps, difficulties, skillSuggestions, clean, skillNames, skillPlan, openingSkills, removalName, retainedSkills, isMapButton, isSelectedMap, isResultMap,
    dropBonus, quality, chooseCard, chooseRemoval, cardAction, healthPercent, analyzeMinimap, movement, nestMovement, avoidWarning, watchNestWarning, distance, inPatrolArea });
  if (typeof module === 'object') module.exports = api;
  else globalThis.TuohuangRules = api;
})();
