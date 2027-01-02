(() => {
  'use strict';

  const profile = Object.freeze({
    job: '暗影神偷',
    map: '巨大的樹木',
    difficulty: '煉獄',
    opening: '迴旋斬',
    skills: Object.freeze(['快速舞斬', '輪斬流派', '迴旋斬', '爆斬流派']),
    removeSkills: Object.freeze(['落葉斬', '楓幣炸彈']),
  });

  const recommendations = Object.freeze({
    箭神: [{
      name: '疾風神射', movement: 'stationary-pickup',
      openers: ['暴風神射', '疾風流派', '極速風暴', '鳳凰'],
      skills: ['極速風暴', '暴風神射', '疾風流派', '鳳凰', '獵鷹之眼流派', '弱點標記', '箭雨', '集中流派', '萬箭齊發'],
      removeSkills: ['炸彈箭', '四連箭'],
    }],
    夜使者: [{
      name: '追星鎖定', movement: 'stationary-pickup',
      openers: ['三飛閃', '追星流派', '鎖定', '影分身'],
      skills: ['鎖定', '三飛閃', '追星流派', '影分身', '守影流派', '替身', '風魔手裏劍', '風暴流派', '撕裂'],
      removeSkills: ['爆破鏢', '飛雷神'],
    }],
    暗影神偷: [{
      name: '瞬步炸彈', movement: 'stationary-pickup',
      openers: ['瞬步連擊', '楓幣炸彈', '神偷流派', '震盪爆'],
      skills: ['楓幣炸彈', '神偷流派', '震盪爆', '千閃流派', '瞬步連擊'],
      removeSkills: ['落葉斬', '迴旋斬'], skipSkills: ['致命暗殺'],
    }],
    拳霸: [{
      name: '巨彈打王', movement: 'patrol',
      openers: ['閃．連殺', '元氣彈', '巨彈碾壓', '旋風連殺'],
      skills: ['颱風眼', '元氣彈', '巨彈碾壓', '旋風連殺', '閃．連殺'],
      removeSkills: ['衝擊拳', '魔龍降臨'],
    }, {
      name: '彈躍續航', movement: 'stationary-pickup',
      openers: ['閃．連殺', '旋風連殺', '颱風眼', '元氣彈'],
      skills: ['彈躍氣彈', '氣彈迴旋', '元氣彈', '鬥神降臨', '鬥神恩惠', '疾風鬥神'],
      removeSkills: ['衝擊拳', '魔龍降臨'],
    }],
  });

  const clean = (text = '') => text.normalize('NFKC').replace(/[\s\u200b-\u200d]+/gu, ' ').trim();
  const jobs = Object.freeze(['英雄', '聖騎士', '黑騎士', '火毒', '冰雷', '主教', '箭神', '神射手',
    '夜使者', '暗影神偷', '拳霸', '槍神', '龍魔導', '影武者', '機甲戰神', '精靈遊俠', '煉獄巫師']);
  const difficulties = Object.freeze(['普通', '困難', '惡夢', '地獄', '煉獄']);
  const maps = Object.freeze([
    { name: '冒險者修練場3', area: '楓之島' },
    { name: '巨大的樹木', area: '維多利亞島' },
    { name: '結冰的平原II', area: '冰原雪域' },
    { name: '雲彩露臺＜4＞', area: '玩具城', alias: '雲彩露臺' },
    { name: '龍之谷', area: '神木村' },
    { name: '水世界', area: '水世界' },
    { name: '時間神殿', area: '時間神殿' },
    { name: '未來之門', area: '未來之門' },
    { name: '黃昏的勇士之村', area: '黃昏的勇士之村' },
  ]);
  const skillSuggestions = Object.freeze({
    英雄: ['究極突刺', '反射之盾'], 聖騎士: ['騎士衝擊波'], 黑騎士: ['龍咆哮'],
    火毒: ['火流星'], 冰雷: ['電閃雷鳴', '暴風雪'], 主教: ['天怒'],
    箭神: ['暴風神射', '箭雨'], 神射手: ['必殺狙擊'], 夜使者: ['風魔手裏劍', '飛雷神'],
    暗影神偷: [...profile.skills, '瞬步連擊', '落葉斬', '楓幣炸彈', '致命暗殺', '煙幕彈', '隱身術', '飛刀斬'],
    拳霸: ['魔龍降臨', '衝擊拳', '閃．連殺'], 槍神: ['瞬‧迅雷', '海盜魚雷'],
    龍魔導: ['火輪舞', '閃電球', '龍神之怒', '四連殺', '烈焰爆擊'],
    影武者: ['狂刃風暴', '翔空落葉斬', '短刀護佑', '幻影箭', '怪物大爆炸'],
    機甲戰神: ['加格林射擊', '火箭衝擊', '磁場', '巨人錘', '追蹤飛彈'],
    精靈遊俠: ['昇龍刺擊', '落葉旋風射擊', '獨角獸射擊', '光速雙擊', '閃電之鋒'],
    煉獄巫師: ['神聖黑色鎖鏈', '三重之矛', '黑暗閃電', '颶風', '黑暗世紀'],
  });
  function skillName(value) {
    if (typeof value !== 'string') return '';
    const name = clean(value).replace(/\s*Lv\.?\s*\d+(?:\s*\/\s*\d+)?(?:\s*\(滿級\))?$/iu, '').trim();
    return name === '舜步連擊' ? '瞬步連擊' : name;
  }
  const skillNames = values => [...new Set((Array.isArray(values) ? values : []).map(skillName).filter(Boolean))];
  const raidSkillOwners = new Map(Object.entries({
    火毒: ['毒霧', '末日烈焰', '致命毒霧', '火流星'],
    英雄: ['無雙劍舞', '虎咆哮', '究極突刺', '進階鬥氣', '反射之盾'],
    聖騎士: ['騎士衝擊波', '屬性攻擊', '降魔咒', '格擋', '鬼神之擊'],
    黑騎士: ['連環攻擊', '龍咆哮', '黑暗力量', '絕對引力', '斷罪之槍'],
    拳霸: ['魔龍降臨', '閃．連殺', '衝擊拳', '元氣彈', '鬥神降臨'],
    槍神: ['瞬．迅雷', '砲台章魚王', '海鷗特戰隊', '海盜加農砲', '海盜魚雷'],
    冰雷: ['電閃雷鳴', '落雷凝聚', '閃電連擊', '暴風雪'],
    主教: ['魔靈彈', '聖光', '神聖之箭', '治癒術', '天怒'],
    夜使者: ['爆破鏢', '飛雷神', '風魔手裏劍', '影分身', '三飛閃'],
    箭神: ['鳳凰', '炸彈箭', '箭雨', '四連箭', '暴風神射'],
    神射手: ['穿透之箭', '風雪箭', '升龍弩', '光速神弩', '必殺狙擊'],
    暗影神偷: ['落葉斬', '迴旋斬', '楓幣炸彈', '致命暗殺', '瞬步連擊'],
    影武者: ['狂刃風暴', '翔空落葉斬', '短刀護佑', '幻影箭', '怪物大爆炸'],
    龍魔導: ['火輪舞', '閃電球', '龍神之怒', '四連殺', '烈焰爆擊'],
    機甲戰神: ['加格林射擊', '火箭衝擊', '追蹤飛彈', '磁場', '巨人錘'],
    精靈遊俠: ['光速雙擊', '昇龍刺擊', '落葉旋風射擊', '獨角獸射擊', '閃電之鋒'],
    煉獄巫師: skillSuggestions.煉獄巫師,
  }).flatMap(([job, names]) => names.map(name => [skillName(name), job])));
  const raidSkillJobs = names => [...new Set(skillNames(names).map(name => raidSkillOwners.get(name)).filter(Boolean))];
  const compact = text => clean(text).replace(/\s/gu, '').replaceAll('台', '臺');
  const removalAliases = new Map([['楓葉斬', '落葉斬'], ['楓葉炸彈', '楓幣炸彈']]);
  const removalName = name => {
    const normalized = skillName(name);
    return removalAliases.get(normalized) ?? normalized;
  };
  const openingKeys = Object.freeze(['opening', 'secondOpening', 'thirdOpening', 'fourthOpening']);
  const legacyThirdOpening = saved => saved && !Object.hasOwn(saved, 'thirdOpening') ? removalName(saved.fallback) : '';
  const openingSkills = plan => skillNames(openingKeys.map(key => removalName(plan[key])));
  const retainedSkills = plan => [...openingSkills(plan), ...plan.skills];

  function skillPlan(job, saved) {
    const defaults = job === profile.job ? profile : {};
    const plan = saved ?? defaults;
    const usedOpeners = new Set();
    const normalized = {
      ...Object.fromEntries(openingKeys.map(key => {
        const name = removalName(plan[key]) || (key === 'thirdOpening' ? legacyThirdOpening(saved) : '');
        if (usedOpeners.has(name)) return [key, ''];
        usedOpeners.add(name);
        return [key, name];
      })),
      skills: skillNames(plan.skills),
    };
    const protectedNames = new Set(retainedSkills(normalized).map(removalName));
    const removals = [...new Set(skillNames(plan.removeSkills ?? defaults.removeSkills).map(removalName))];
    return { ...normalized, removeSkills: removals.filter(name => !protectedNames.has(name)) };
  }

  function recommendedPlan(job, build) {
    const openers = Object.fromEntries(openingKeys.map((key, i) => [key, build.openers[i]]));
    return skillPlan(job, { ...openers, skills: build.skills, removeSkills: build.removeSkills });
  }

  const matchesRecommendedPlan = (job, plan, build) => JSON.stringify(plan) === JSON.stringify(recommendedPlan(job, build));

  function skippedSkills(job, plan) {
    const build = recommendations[job]?.find(option => option.skipSkills && matchesRecommendedPlan(job, plan, option));
    return new Set([...plan.removeSkills, ...(build?.skipSkills ?? [])]);
  }

  // 三王共用選卡只採關卡專屬的文字。一般的「第 1 關」或「門開了」不能單獨確認炎魔。
  const zakum = '殘暴炎魔';
  const horntail = '闇黑龍王';
  const horntailTimedStatus = /(?:封印|暈眩|黑暗|虛弱|驅散|魅惑|怒氣) \d+/u.source;
  const horntailBlessing = '(?:光明的加護|暗黑的契約)';
  const horntailStatusTail = new RegExp(
    ` (?:${horntailTimedStatus}(?:、${horntailTimedStatus})*(?:、${horntailBlessing})?|${horntailBlessing})$`, 'u');
  const withoutHorntailStatus = value => value.replace(horntailStatusTail, '');
  const pinkBean = '皮卡啾';
  const pinkBeanStatues = [
    { name: '賢者所羅門', x: -1000, y: -150 }, { name: '賢者雷克斯', x: 1000, y: -150 },
    { name: '輝沁', x: -540, y: -500 }, { name: '穆寧', x: 540, y: -500 }, { name: '艾莉爾', x: 0, y: -640 },
  ];
  const pinkStatus = /(?:封印|昏迷|黑暗|虛弱|緩慢|中毒|混亂|殭屍化|誘惑|怒氣) \d+/u.source;
  const pinkStatusTail = new RegExp(' ' + pinkStatus + '(?:、' + pinkStatus + ')*$', 'u');
  const bossName = label => clean(label).replace(/^(?:最終 )?BOSS\s*[・·]\s*/u, '').replace(/\s+Lv\.\s*[1-9]\d*$/u, '');

  function pinkBeanCue(hint) {
    const value = clean(hint);
    const progress = value.replace(pinkStatusTail, '');
    const controlled = /(?:昏迷|混亂|誘惑) \d+/u.test(value);
    const ritual = progress.match(/^祭司的儀式(?: 第 ([1-3])\/3 波 剩 (\d+) 隻)?$/u);
    if (ritual) return { phase: 'ritual', wave: Number(ritual[1] ?? 0), remaining: ritual[2] ? Number(ritual[2]) : null, controlled };
    const statues = progress.match(/^第 ([1-5])\/5 階段 神像 (?:100|\d{1,2})% 倒 ([0-5])\/\1$/u);
    if (statues && Number(statues[2]) <= Number(statues[1])) {
      return { phase: 'statues', stage: Number(statues[1]), down: Number(statues[2]), controlled };
    }
    if (/^皮卡啾 (?:100|\d{1,2})%$/u.test(progress)) return { phase: 'bean', controlled };
    if (/^(?:儀式完成了|封印解開中|皮卡啾)\.\.\.$/u.test(progress)) return { phase: 'transition', controlled };
    return null;
  }

  function cardRaidTitle(value) {
    const text = clean(value);
    if (/^(?:殘暴炎魔(?:祭壇)?|炎魔祭壇)$/u.test(text)) return zakum;
    if (/^[闇暗]黑龍王(?:洞穴)?$/u.test(text)) return horntail;
    return text === pinkBean ? pinkBean : '';
  }

  function identifyCardRaid(announcement, hint, bossLabels = []) {
    const title = cardRaidTitle(announcement);
    if (title) return title;
    const banner = clean(announcement);
    const progress = clean(hint);
    const dragonProgress = withoutHorntailStatus(progress);
    if (/^(?:第 1 關 迷宮室\(第[一二三]間\)|第 2 關 抉擇洞穴|第 3 關 試煉之穴I|第 4 關 試煉之穴II|龍王的最後怒火)$/u.test(banner) ||
        /^(?:[闇暗]黑龍王甦醒中\.\.\.|門開了:往北進[闇暗]黑龍王洞穴|(?:光明|暗黑)洞穴 (?:第 [1-3]\/3 波 )?剩 \d+ 隻)$/u.test(dragonProgress) ||
        horntailCue(progress)) return horntail;
    if (banner === '祭司的儀式' || banner === '五座神像都倒了' || pinkBeanCue(progress) ||
        pinkBeanStatues.some(({ name }, i) => banner === '第 ' + (i + 1) + ' 階段 ' + (i ? '+' : '') + name)) return pinkBean;
    if (['totems', 'gate2', 'gate3', 'humanoid'].includes(zakumWave(progress, banner)) ||
        /^(?:炎魔甦醒了|炎魔本體)$/u.test(banner)) return zakum;

    for (const label of bossLabels) {
      const name = bossName(label);
      if (/^(?:暴虐炎魔|(?:殘暴)?炎魔本體|炎魔的(?:重擊手|毒霧手|冰雷手|異常手|攻擊手))$/u.test(name)) return zakum;
      if (/^[闇暗]黑龍王的(?:頭 [ABC]|左手|右手|翅膀|腿|尾巴|[左右]側頭顱)$/u.test(name)) return horntail;
      if (pinkBeanStatues.some(site => site.name === name)) return pinkBean;
      const raid = cardRaidTitle(name);
      if (raid) return raid;
    }
    return '';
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

  const cooldownChange = /冷卻(?:時間|秒數)?\s*(縮減)?\s*:?\s*(\d+(?:\.\d+)?)\s*(秒|%)?\s*(?:→|➜|->)\s*(\d+(?:\.\d+)?)\s*(秒|%)?/gu;
  const cooldownSeconds = /冷卻(?:時間|秒數)?\s*:?\s*(?:[−-]|縮短|降低|減少)\s*(\d+(?:\.\d+)?)\s*秒|(?:縮短|降低|減少)\s*冷卻(?:時間|秒數)?\s*(\d+(?:\.\d+)?)\s*秒|冷卻縮減\s*\+?\s*(\d+(?:\.\d+)?)\s*秒/u;

  function reducesCooldown(text) {
    const rows = text.normalize('NFKC').split(/[\n。；;，,]+/u).map(line => clean(line));
    const changes = rows.flatMap(line => [...line.matchAll(cooldownChange)]);
    if (changes.length) return changes.some(([, reduction, from, fromUnit, to, toUnit]) =>
      (!fromUnit || !toUnit || fromUnit === toUnit) && (reduction ? Number(to) > Number(from) : Number(to) < Number(from)));
    return rows.some(line => {
      if (/→|➜|->/u.test(line)) return false;
      const change = line.match(cooldown) ?? line.match(cooldownSeconds);
      return Number(change?.[1] ?? change?.[2] ?? change?.[3] ?? 0) > 0;
    });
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

  const itemCard = card => /道具|物品/u.test(clean(card.tag ?? ''));
  const selectableSkill = card => card.enabled !== false && skillName(card.name) && !itemCard(card);

  function eligibleSkills(cards, plan, skipped) {
    const retained = new Set(retainedSkills(plan).map(removalName));
    return cards.filter(card => {
      const name = removalName(card.name);
      return !skipped.has(name) && (!retained.size || retained.has(name) ||
        (!card.hiddenTag && quality(card) < qualityRanks.get('orange')));
    });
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

  function chooseLevelCard(cards) {
    const candidates = cards.filter(card => isSkillLevel(card.level));
    if (!candidates.length) return null;
    if (candidates.length === 1) return { type: 'take', card: candidates[0] };
    return { type: 'take', card: candidates[Math.floor(Math.random() * candidates.length)], random: true };
  }

  function bySkillOrder(cards, names, normalize = skillName) {
    for (const name of names) {
      const card = cards.find(candidate => normalize(candidate.name) === name);
      if (card) return card;
    }
    return null;
  }

  function choosePrioritySkill(cards, plan, pendingTalents = []) {
    const firstInGroup = group => bySkillOrder(group, plan.skills) ?? group[0];
    const atTier = tier => firstInGroup(cards.filter(card => quality(card) === qualityRanks.get(tier)));
    const redOrOrange = atTier('red') ?? atTier('orange');
    if (redOrOrange) return redOrOrange;
    const activations = cards.filter(card => isTalentActivationLevel(card.level) && !clean(card.tag ?? '').includes('已啟用'));
    return bySkillOrder(activations, pendingTalents) ?? firstInGroup(activations) ?? atTier('purple') ??
      firstInGroup(cards.filter(card => reducesCooldown(card.text ?? ''))) ?? bySkillOrder(cards, plan.skills);
  }

  function chooseNewOpener(cards, names) {
    if (!names.length) return null;
    const hasLevel = cards.some(card => isSkillLevel(card.level));
    const newSkills = cards.filter(card => {
      if (isNewTalent(card)) return true;
      const tag = clean(card.tag ?? '');
      const level = clean(card.level ?? '');
      const match = matchSkillLevel(level);
      const newTag = tag.includes('新技能');
      const firstLevel = match && !match.nextLevel &&
        (newTag || (match.activation ? tag === '被動' : match.level === '1'));
      return !/天賦|已啟用|色強化/u.test(tag) && (firstLevel || (!level && (newTag || (!tag && !hasLevel))));
    });
    return bySkillOrder(newSkills, names, removalName);
  }

  function chooseCard(cards, opening = false, itemsOnly = false, chest = false, plan = profile,
    pendingOpeners = opening ? openingSkills(plan) : [], job = profile.job) {
    let candidates = cards;
    if (!itemsOnly && !chest) {
      const available = cards.filter(selectableSkill);
      const skills = eligibleSkills(available, plan, skippedSkills(job, plan));
      if (!skills.length && available.length) return null;
      const selected = opening && pendingOpeners.length ? bySkillOrder(skills, pendingOpeners, removalName) :
        chooseNewOpener(skills, pendingOpeners) ?? choosePrioritySkill(skills, plan);
      if (selected) return { ...selected, name: skillName(selected.name) };
      if (pendingOpeners.length) return null;
      candidates = cards.filter(card => itemCard(card) || skills.includes(card));
    }
    if (opening) return null;

    const choice = candidates.map(card => ({ ...card, name: skillName(card.name) }));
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

  function chooseRemoval(cards, plan = profile) {
    const keptSkills = new Set(retainedSkills(plan).map(removalName));
    const removable = cards.filter(card => selectableSkill(card) && !keptSkills.has(removalName(card.name)));
    return bySkillOrder(removable, plan.removeSkills, removalName);
  }

  function cardAction(cards, { opening, itemsOnly, chest, skillChest, canSkip, removing,
    canRemove, canReroll, hasReroll, hasRemove, remainingRemovals, remainingRerolls, openingFallback = false,
    job = profile.job, plan = profile, pendingOpeners, pendingTalents = [], allowUnlistedPremium = false }) {
    if (!skillChest && (itemsOnly || chest)) {
      const card = chooseCard(cards, false, itemsOnly, chest, plan);
      return card ? { type: 'take', card } : { type: chest && canSkip ? 'skip-chest' : 'pause' };
    }
    const availableSkills = cards.filter(selectableSkill);
    const skipped = skippedSkills(job, plan);
    const skills = eligibleSkills(availableSkills, plan, skipped);
    const excludedHand = availableSkills.length > 0 && availableSkills.every(card => plan.removeSkills.includes(removalName(card.name)));
    const noEligibleCards = excludedHand ? { type: 'pause', excludedHand: true } : { type: 'pause', noEligibleCards: true };
    const unwanted = chooseRemoval(availableSkills, plan);
    const removalAvailable = unwanted && hasRemove !== false && remainingRemovals !== 0;
    const rerollAvailable = hasReroll !== false && remainingRerolls !== 0;
    const fallback = () => {
      if (!allowUnlistedPremium || removing || removalAvailable || rerollAvailable) return null;
      const candidates = availableSkills.filter(card => !card.hiddenTag && !skipped.has(removalName(card.name)) &&
        !skills.includes(card));
      const card = candidates.find(card => quality(card) === qualityRanks.get('red')) ??
        candidates.find(card => quality(card) === qualityRanks.get('orange'));
      return card ? { type: 'take', card } : null;
    };
    if (skillChest) {
      if (availableSkills.length && !skills.length) return fallback() ?? noEligibleCards;
      const ranked = skills.map(card => ({ card, rank: quality(card) }));
      if (!ranked.length || ranked.some(entry => !entry.rank)) return { type: 'pause', awaitingQuality: true };
      ranked.sort((a, b) => b.rank - a.rank);
      return { type: 'take', card: ranked[0].card };
    }

    if (removing) {
      if (!unwanted) return { type: 'cancel-removal' };
      return canRemove ? { type: 'remove-card', card: unwanted } : { type: 'pause', awaitingRemoval: true };
    }
    if (removalAvailable) {
      if (canRemove && remainingRemovals > 0) return { type: 'open-removal' };
      return { type: 'pause', awaitingRemoval: true };
    }

    const openers = pendingOpeners ?? openingSkills(plan);
    const rerollReady = rerollAvailable && canReroll && remainingRerolls > 0;
    if (opening) {
      const openerChoices = remainingRerolls !== 0 && !(openingFallback && !hasReroll) ? openers.slice(0, 1) : openers;
      const card = bySkillOrder(skills, openerChoices, removalName);
      if (card) return { type: 'take', card: { ...card, name: skillName(card.name) } };
      if (openingFallback && (!openers.length || !hasReroll || remainingRerolls === 0)) {
        const safe = bySkillOrder(skills, plan.skills) ?? skills.sort((a, b) => quality(b) - quality(a))[0];
        if (safe) return { type: 'take', card: safe };
      }
    } else if (skills.length) {
      const wantedTalents = pendingTalents.filter(name => !skipped.has(removalName(name)));
      const unlearned = chooseNewOpener(skills, openers);
      if (unlearned) return { type: 'take', card: unlearned, pickedOpening: removalName(unlearned.name) };
      const priority = choosePrioritySkill(skills, plan, wantedTalents);
      if (priority) return { type: 'take', card: priority };
      if (wantedTalents.length && rerollAvailable && (hasReroll || remainingRerolls > 0)) {
        return rerollReady ? { type: 'reroll' } : { type: 'pause', awaitingTalentReroll: true };
      }
      const choice = chooseLevelCard(skills);
      if (choice) return choice;
    }
    const unconfigured = !retainedSkills(plan).length && !plan.removeSkills.length;
    if (unconfigured) return { type: 'pause' };
    if (rerollReady) return { type: 'reroll' };
    if (rerollAvailable) return { type: 'pause', awaitingReroll: true };
    const premium = fallback();
    if (premium) return premium;
    if (skills.length && pendingOpeners?.length) return { type: 'pause', awaitingOpeners: true };
    return noEligibleCards;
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

  function aquaBossPhase(name) {
    const title = clean(name);
    if (/^最終 BOSS\s*[・·]\s*海怒斯\s+Lv\.\s*\d+$/iu.test(title)) return 'final';
    if (/^BOSS\s*[・·]\s*海怒斯\s+Lv\.\s*\d+$/iu.test(title)) return 'prerequisite';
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
    // 分開核對房間與室外，白點和掉落覆蓋部分取樣時仍有其他房間可確認。
    const rooms = [[0, 0], [1041, -1508], [1071, -2589], [2917, -928], [-1100, -3650], [1200, -3900], [3000, -3350], [3100, -5250]];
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
    return rooms.filter(point => matches(point, true)).length >= 5 && gaps.filter(point => matches(point, false)).length >= 3;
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

  const templeBosses = [
    { name: '多多', level: 132, x: 2917, y: -928 },
    { name: '利里諾斯', level: 138, x: -999, y: -3382 },
    { name: '萊伊卡', level: 144, x: 3399, y: -3283 },
    { name: '最終萊伊卡', level: 150 },
  ];
  const templeLastGuard = 2;

  function templeBossPhase(text, extra = false) {
    const value = clean(text);
    const match = (extra ? /^(多多|利里諾斯|萊伊卡) Lv\.\s*(\d+)$/u
      : /^(最終 )?BOSS\s*[・·]\s*(多多|利里諾斯|萊伊卡) Lv\.\s*(\d+)$/u).exec(value);
    if (!match) return -1;
    const [name, level] = extra ? match.slice(1) : [match[1] ? `最終${match[2]}` : match[2], match[3]];
    return templeBosses.findIndex(boss => boss.name === name && boss.level === Number(level));
  }

  // 回憶之路與三座封印門的中心線。第三門僅用來辨識已手動進入的玩家。
  const templePaths = [
    [[250, 372], [275, 322], [300, 284], [350, 283], [395, 292], [445, 312], [498, 318]],
    [[498, 318], [528, 296], [516, 268]],
    [[516, 268], [470, 258], [420, 247], [370, 232], [325, 214], [270, 196], [215, 184], [162, 172]],
    [[162, 172], [128, 152], [140, 125], [176, 108]],
    [[176, 108], [230, 104], [285, 116], [335, 134], [385, 146], [430, 152], [480, 166], [538, 180]],
    [[538, 180], [548, 140], [532, 100], [516, 74]],
  ].map(points => points.map(([x, y]) => [(x - 250) * 12, (y - 372) * 17]));

  const templeThirdPlaza = [3399, -3283, 620, 480];
  const templeRooms = [
    [[0, 0, 420, 330], [1041, -1508, 430, 360], [2917, -928, 620, 480], [2344, -1019, 520, 365], [2581, -981, 540, 425]],
    [],
    [[1071, -2589, 430, 360], [-999, -3382, 620, 480], [-447, -3205, 520, 365], [-675, -3278, 540, 425]],
    [],
    [[1280, -3958, 430, 360], templeThirdPlaza, [2850, -3471, 520, 365], [3078, -3393, 540, 425]],
    [],
  ];
  const templeSegments = [];
  let templePathLength = 0;
  for (const [section, points] of templePaths.entries()) {
    for (let index = 1; index < points.length; index += 1) {
      const [x, y] = points[index - 1];
      const [toX, toY] = points[index];
      const dx = toX - x;
      const dy = toY - y;
      const length = Math.hypot(dx, dy);
      templeSegments.push({ section, x, y, dx, dy, length, start: templePathLength,
        capsule: [x, y, toX, toY, section % 2 ? 210 : 320] });
      templePathLength += length;
    }
  }

  function nearestTemplePath(point) {
    let closest = null;
    for (const { section, x, y, dx, dy, length, start } of templeSegments) {
      const t = Math.max(0, Math.min(1, ((point.x - x) * dx + (point.y - y) * dy) / (length * length)));
      const offset = Math.hypot(point.x - x - t * dx, point.y - y - t * dy);
      if (!closest || offset < closest.offset) closest = { section, offset, progress: start + t * length };
    }
    return closest;
  }

  function templePathPoint(progress) {
    const segment = templeSegments.find(path => progress <= path.start + path.length) ?? templeSegments.at(-1);
    const t = (progress - segment.start) / segment.length;
    return { x: segment.x + t * segment.dx, y: segment.y + t * segment.dy };
  }

  function templePassage(from, to, first, last, local = false) {
    const length = distance(from, to);
    const steps = Math.max(1, Math.ceil(length / 45));
    for (let step = 0; step <= steps; step += 1) {
      const t = step / steps;
      const point = { x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t };
      const margin = Math.min(36, length * t - 65);
      if (local && nearestTemplePath(point).section !== first) return false;
      if (templeSegments.some(path => path.section >= first && path.section <= last && capsuleContains(path.capsule, point, margin))) continue;
      if (!templeRooms.slice(first, last + 1).some(rooms => rooms.some(([x, y, rx, ry]) =>
        ((point.x - x) / (rx - margin)) ** 2 + ((point.y - y) / (ry - margin)) ** 2 <= 1))) return false;
    }
    return true;
  }

  function templePickupArea(position) {
    const { section } = nearestTemplePath(position);
    const reachable = point => section % 2 === 0 && templePassage(position, point, section, section, true);
    return { reachable, allows: (keys, step) => {
      const direction = compass.find(item => item.keys.length === keys.length && item.keys.every(key => keys.includes(key)));
      return !direction || reachable({ x: position.x + step * direction.x, y: position.y + step * direction.y });
    } };
  }

  function templeBeyondFinalGate(position) {
    return nearestTemplePath(position).section > templeLastGuard * 2;
  }

  function templeFinalStop(position, margin = 0) {
    const [x, y, rx, ry] = templeThirdPlaza;
    return templeBeyondFinalGate(position) ||
      ((position.x - x) / (rx - margin)) ** 2 + ((position.y - y) / (ry - margin)) ** 2 <= 1;
  }

  const templeBossProgress = templeBosses.slice(0, templeLastGuard + 1).map(boss => nearestTemplePath(boss).progress);

  function templeBossRoute(position, phase, openedPhase, attackRadius) {
    if (phase > templeLastGuard) return null;
    const boss = templeBosses[phase];
    const current = nearestTemplePath(position);
    const last = Math.min(openedPhase, templeLastGuard) * 2;
    if (current.section > last) return null;
    const remaining = templeBossProgress[phase] - current.progress;
    if (distance(position, boss) <= attackRadius && templePassage(position, boss, 0, last)) {
      return { arrived: true, keys: [] };
    }
    // 只預看中心線前方一小段，通過封印門時也沿折線順序走。
    const spot = step => templePathPoint(current.progress + Math.sign(remaining) * Math.min(step, Math.abs(remaining)));
    const waypoint = [240, 120, 0].map(spot).find(point => templePassage(position, point, 0, last));
    if (!waypoint) return null;
    const step = Math.min(120, Math.max(55, distance(position, waypoint)));
    let keys = [];
    let closest = distance(position, waypoint);
    for (const direction of compass) {
      const next = { x: position.x + direction.x * step, y: position.y + direction.y * step };
      const after = distance(next, waypoint);
      if (after >= closest || !templePassage(position, next, 0, last)) continue;
      closest = after;
      keys = direction.keys;
    }
    return { arrived: false, keys, remaining: Math.abs(remaining) + current.offset };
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
    const health = label?.match(/\[?\s*([\d,]+)\s*\/\s*([\d,]+)\s*\]?\s*(?:\+\s*[\d,]+\s*\]?)?\s*$/u);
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
    未來之門: [4998, 4732], 黃昏的勇士之村: [11140, 8720],
  });

  function minimapWorldScale(width, height, mapName, pixelRatio) {
    const span = minimapWorldSpans[mapName];
    return span ? Math.min((width - 12 * pixelRatio) / span[0], (height - 12 * pixelRatio) / span[1]) : 0;
  }

  function shaolinWave(text) {
    const value = clean(text);
    if (value === '準備') return 'prepare';
    if (/^第一波\s+\d[\d,]*\s*\/\s*\d[\d,]*$/u.test(value)) return 'first';
    if (/^第二波\s+\d[\d,]*\s*\/\s*\d[\d,]*$/u.test(value)) return 'second';
    if (/^武林妖僧\s+\d{1,3}%$/u.test(value)) return 'boss';
    return value === '全破' ? 'cleared' : null;
  }

  function zakumWave(text, announcement, boss) {
    const value = clean(text);
    if (announcement === '暴虐炎魔' || boss === 'humanoid') return 'humanoid';
    if (/^門開了\s*:\s*往北到試煉洞窟$/u.test(value)) return 'gate1';
    if (/^門開了\s*:\s*往北到通往殘暴炎魔之門$/u.test(value)) return 'gate2';
    if (/^門開了\s*:\s*往北到炎魔祭壇$/u.test(value)) return 'gate3';
    if (/^第\s*1\s*關\s*:\s*剩\s*\d+\s*隻(?:\s*增援還有\s*\d+\s*隻)?$/u.test(value)) return 'first';
    if (/^第\s*2\s*關\s*:(?:\s*守關王)?(?:\s*剩\s*\d+\s*隻)?(?:\s*增援還有\s*\d+\s*隻)?$/u.test(value) ||
        announcement === '煉獄獵犬王') return 'second';
    if (/^封印圖騰\s*[0-4]\s*\/\s*4$/u.test(value)) return 'totems';
    if (boss || /^(?:炎魔甦醒了|熔岩上漲|炎魔本體|第\s*[一二三123]\s*形態)$/u.test(announcement)) return 'altar';
    return null;
  }

  function challengeProgress(kind, text) {
    const value = clean(text);
    const wave = kind === 'shaolin' && value.match(/^(?:第一波|第二波)\s+(\d[\d,]*)\s*\//u);
    if (wave) return Number(wave[1].replaceAll(',', ''));
    const remaining = kind === 'zakum' && value.match(/^第\s*[12]\s*關\s*:\s*(?:守關王\s*)?剩\s*(\d+)\s*隻/u);
    if (remaining) return -Number(remaining[1]);
    const totems = kind === 'zakum' && value.match(/^封印圖騰\s*([0-4])\s*\/\s*4$/u);
    return totems ? Number(totems[1]) : null;
  }

  const shaolinGround = {
    boxes: [[0, 40, 640, 380, 120], [-1180, 40, 220, 300, 110], [1180, 40, 220, 300, 110], [0, -660, 380, 70, 90]],
    halls: [[-700, 40, -980, 40, 300], [700, 40, 980, 40, 300], [0, -520, 0, -420, 300], [0, 480, 0, 880, 170]],
    nodes: [[0, 620], [0, 390], [0, 40], [-650, 40], [-980, 40], [650, 40], [980, 40], [0, -420], [0, -620]],
  };
  const zakumGround = [
    { halls: [[-300, 2380, 300, 2380, 260], [-300, 2700, 300, 2700, 260]], nodes: [[0, 2700], [0, 2370]] },
    { halls: [[-380, 1570, 380, 1570, 280]], nodes: [[0, 1570], [0, 1420]] },
    { halls: [[-330, 770, 330, 770, 250]], nodes: [[0, 770], [-320, 770], [320, 770]] },
    { halls: [[-560, -210, 560, -210, 190], [-560, 60, 560, 60, 190], [-420, -470, -420, -800, 335],
      [420, -470, 420, -800, 335], [-420, -930, 420, -930, 160]],
      nodes: [[0, 120], [0, -135], [-420, 0], [420, 0], [-420, -250], [420, -250],
        [-420, -500], [420, -500], [-420, -820], [420, -820], [0, -930]] },
  ];
  const zakumGates = [[2130, 1830, 1700], [1310, 1000, 865], [540, 230, 110]];
  const zakumStages = { first: '第一關', second: '第二關', totems: '封印圖騰', altar: '炎魔祭壇', humanoid: '暴虐炎魔' };
  const zakumGateStages = ['gate1', 'gate2', 'gate3'];
  const zakumPoints = Object.freeze(Object.fromEntries([
    ...Object.entries(zakumStages).map(([stage, name]) => [`stand:${stage}`, { area: stage, name, label: `${name}站位` }]),
    ...zakumGateStages.map((stage, index) => {
      const area = Object.keys(zakumStages)[index];
      return [`gate:${stage}`, { area, name: zakumStages[area], gate: stage, label: `第${'一二三'[index]}道門前路點` }];
    }),
  ].map(([id, definition]) => [id, Object.freeze(definition)])));
  const zakumPads = [[-470, -250], [470, -250], [-330, 20], [330, 20]].map(([x, y]) => ({ x, y }));
  const pinkBeanGround = {
    halls: [], ellipses: [[0, -300, 1350, 800]], boxes: [[0, 275, 1290, 515, 60]],
    nodes: [[0, 0], [-1120, -370], [1120, -370], [-1130, 460], [1130, 460], [0, -760]]
      .map(([x, y]) => ({ x, y })),
  };
  const pinkBeanPads = [[-650, 250], [650, 250], [-290, 590], [290, 590]].map(([x, y]) => ({ x, y }));
  const pinkBeanThrone = { x: 0, y: -640 };
  const horntailRooms = Object.fromEntries([
    ['maze1', '迷宮室 1', [-2875, 2900, -1925, 2900, 575], [-2400, 2520], [-2400, 2740]],
    ['maze2', '迷宮室 2', [-475, 2900, 475, 2900, 575], [0, 2520], [0, 2740]],
    ['maze3', '迷宮室 3', [1925, 2900, 2875, 2900, 575], [2400, 2520], [2400, 2740]],
    ['choice', '抉擇洞穴', [-325, 1350, 325, 1350, 575], null, [-330, 1110]],
    ['light', '光明洞穴', [-2875, 1350, -1775, 1350, 575], [-3230, 1350], [-2350, 1350]],
    ['dark', '暗黑洞穴', [1775, 1350, 2875, 1350, 575], [3230, 1350], [2325, 1350]],
    ['leftTrial', '試煉之穴Ⅰ', [-1350, -250, -950, -250, 650], [-1150, -720], [-685, -400]],
    ['rightTrial', '試煉之穴Ⅱ', [950, -250, 1350, -250, 650], [1150, -720], [685, -400]],
  ].map(([room, name, hall, gate, target]) => [room, { name, halls: [hall], boxes: [], nodes: [],
    gate: gate && { x: gate[0], y: gate[1] }, target: target && { x: target[0], y: target[1] } }]));
  horntailRooms.boss = {
    name: '闇黑龍王洞穴', boxes: [],
    obstacles: [[0, -1690], [-760, -2040], [760, -2040], [-520, -1450], [520, -1450]].map(([x, y]) => ({ x, y })),
    halls: [[-1000, -1800, 1000, -1800, 545], [-915, -3170, -915, -1920, 520],
      [915, -3170, 915, -1920, 520], [-900, -3320, 900, -3320, 220]],
    nodes: [[0, -1800], [-280, -1790], [280, -1790], [-915, -1800], [915, -1800], [-915, -2310], [915, -2310],
      [-610, -2220], [610, -2220], [-915, -2910], [915, -2910], [-755, -3290], [755, -3290],
      [-610, -3270], [610, -3270], [0, -3270]].map(([x, y]) => ({ x, y })),
  };
  // 各部位的中心與可站的位置。頭與手在兩側牆內，B 要從北面接近。
  const horntailParts = [
    ['頭 A', -300, -2900, -439, -2900], ['頭 B', 0, -3020, 0, -3175], ['頭 C', 300, -2900, 439, -2900],
    ['左手', -225, -2660, -430, -2660], ['右手', 225, -2660, 430, -2660],
    ['翅膀', 0, -2480, 0, -2310], ['腿', 0, -2375, 0, -2255], ['尾巴', 495, -2315, 545, -2280],
  ].map(([label, x, y, standX, standY]) => ({ label, point: { x, y }, standing: { x: standX, y: standY } }));
  const horntailGates = Object.fromEntries([
    ...Object.entries(horntailRooms).filter(([, layout]) => layout.gate)
      .map(([room, layout]) => [room, room, layout.name, layout.gate]),
    ['choice:light', 'choice', '光明洞穴', { x: -700, y: 1350 }],
    ['choice:dark', 'choice', '暗黑洞穴', { x: 700, y: 1350 }],
  ].map(([exit, room, name, center]) => [exit, { room, center, label: `${name}的樹門` }]));
  const horntailPoints = Object.freeze(Object.fromEntries([
    ...Object.entries(horntailRooms).filter(([room]) => room !== 'boss')
      .map(([room, layout]) => [`stand:${room}`, { room, label: `${layout.name}站位` }]),
    ...Object.entries(horntailGates)
      .map(([exit, gate]) => [`gate:${exit}`, { room: gate.room, gate, label: `${gate.label}前路點` }]),
    ...horntailParts.map(part => [`stand:boss:${part.label}`, { room: 'boss', part, label: `龍王${part.label}站位` }]),
  ].map(([key, point]) => [key, Object.freeze(point)])));
  const horntailElders = [[-2750, 1220], [-2450, 1480], [-2150, 1220]].map(([x, y]) => ({ x, y }));
  const challengeBounds = { shaolin: [0, 115, 3020, 1870], zakum: [0, 912.5, 1510, 4095],
    horntail: [0, -107.5, 6900, 7165], pinkbean: [0, -125, 2700, 1950] };
  const challengeLayouts = new Map();

  function challengeProjection(kind, width, height, pixelRatio) {
    const bounds = challengeBounds[kind];
    if (!bounds) return null;
    const [cx, cy, spanX, spanY] = bounds;
    const scale = Math.min((width - 12 * pixelRatio) / spanX, (height - 12 * pixelRatio) / spanY);
    if (!Number.isFinite(scale) || scale <= 0) return null;
    return {
      scale,
      toWorld: point => ({ x: cx + (point.x * width - width / 2) / scale, y: cy + (point.y * height - height / 2) / scale }),
      toMinimap: point => ({ x: 0.5 + (point.x - cx) * scale / width, y: 0.5 + (point.y - cy) * scale / height }),
    };
  }

  const challengeTerrainSamples = {
    shaolin: {
      ground: [
        [[-365, -215], [260, -205], [-330, 220], [340, 240], [0, -170]],
        [[-1335, -100], [-1315, 185], [-1040, -160], [-995, 170], [-870, 50]],
        [[1335, -100], [1315, 185], [1040, -160], [995, 170], [870, 50]],
        [[-217, -705], [193, -680], [0, -555], [-100, -747], [60, -750]],
        [[-62, 645], [70, 655], [78, 810], [-70, 887], [0, 945]],
      ],
      gaps: [[1150, 620], [-1150, 620], [650, -680], [-650, -680], [450, 870], [-900, 900]],
    },
    zakum: {
      ground: [
        [[0, 2820], [470, 2415], [-470, 2600], [-175, 2670], [165, 2300]],
        [[260, 1560], [-450, 1580], [0, 1450], [140, 1750], [-174, 1400]],
        [[480, 770], [-450, 770], [175, 640], [-160, 930], [0, 740]],
        [[0, -205], [-435, -720], [440, -780], [0, -940], [170, 110]],
      ],
      gaps: [[570, 2030], [-570, 2010], [570, 1170], [-550, 1180], [500, 390], [-500, 430], [0, -630]],
    },
    pinkbean: {
      ground: [
        [[-290, -960], [285, -940], [-375, -800], [340, -780], [0, -1010]],
        ...[-1, 1].flatMap(side => [
          [[850, -700], [575, -830], [1070, -465], [840, -510], [660, -619]].map(([x, y]) => [side * x, y]),
          [[1020, 375], [920, 490], [760, 590], [620, 400], [410, 660]].map(([x, y]) => [side * x, y]),
        ]),
      ],
      gaps: [-1, 1].flatMap(side => [[1000, -1020], [1235, -750], [1110, 715], [1220, 625]]
        .map(([x, y]) => [side * x, y])),
    },
    horntail: {
      ground: [
        ...[-2400, 0, 2400].map(x => [[x - 410, 2900], [x + 410, 2900], [x, 3120], [x, 2660]]),
        [[-430, 1345], [430, 1345], [0, 1500], [0, 1170]],
        [[-2870, 1320], [-2280, 1330], [-1880, 1510], [-2500, 1490]],
        [[2870, 1320], [2280, 1330], [1880, 1510], [2500, 1490]],
        [[-1700, -270], [-930, -210], [-1300, -460], [-1250, 70]],
        [[1700, -270], [930, -210], [1300, -460], [1250, 70]],
        [[-880, -2570], [880, -2570], [-560, -1740], [560, -1740], [0, -3320]],
      ],
      gaps: [[-1190, 2910], [1190, 2910], [0, 2110], [-1040, 1580], [1040, 1580],
        [-2600, -180], [2600, -180], [0, -560], [0, -2760]],
    },
  };

  function challengeTerrainMatches(kind, { width, height, data }, pixelRatio) {
    const projection = challengeProjection(kind, width, height, pixelRatio);
    const locations = challengeTerrainSamples[kind];
    if (!projection || !locations) return false;
    const matches = ([x, y], ground) => {
      const point = projection.toMinimap({ x, y });
      const px = Math.floor(point.x * width);
      const py = Math.floor(point.y * height);
      let count = 0;
      for (let row = py - 2; row <= py + 2; row += 1) {
        for (let col = px - 2; col <= px + 2; col += 1) {
          if (col < 0 || col >= width || row < 0 || row >= height) continue;
          const at = 4 * (row * width + col);
          const alpha = data[at + 3];
          if (ground ? alpha >= 12 && alpha <= 135 && Math.min(data[at], data[at + 1], data[at + 2]) >= 215 : alpha <= 4) count += 1;
        }
      }
      return count >= (ground ? 9 : 15);
    };
    // 每個區域都要有分開的地形證據，容許其餘位置被本人、怪物與隊友蓋住。
    const regions = locations.ground.filter(region => region.filter(point => matches(point, true)).length >= 2).length;
    // 龍王全場共用一張小圖，允許當前房間被玩家、龍像及重疊的怪物蓋住。
    return regions >= locations.ground.length - (kind === 'horntail' ? 2 : 0) &&
      locations.gaps.filter(point => matches(point, false)).length >= locations.gaps.length - 2;
  }

  function capsuleContains([ax, ay, bx, by, radius], { x, y }, margin) {
    const dx = bx - ax;
    const dy = by - ay;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy)));
    return Math.hypot(x - ax - t * dx, y - ay - t * dy) <= radius - margin;
  }

  function challengeLayout(kind, phase) {
    const key = kind === 'shaolin' ? kind : phase === 'humanoid' ? 'altar' : phase;
    if (challengeLayouts.has(key)) return challengeLayouts.get(key);
    const index = Object.keys(zakumStages).indexOf(key);
    const gate = zakumGateStages.indexOf(key);
    const gateInfo = zakumGates[gate];
    const sections = kind === 'shaolin' ? [shaolinGround] : index >= 0 ? [zakumGround[index]] :
      gate >= 0 ? [zakumGround[gate], zakumGround[gate + 1]] : [];
    if (!sections.length) return null;
    const halls = sections.flatMap(section => section.halls);
    const boxes = sections.flatMap(section => section.boxes ?? []);
    const nodes = sections.flatMap(section => section.nodes);
    if (gateInfo) {
      const [from, to, exit] = gateInfo;
      halls.push([0, from, 0, to, 95]);
      nodes.push([0, from + 45], [0, to], [0, exit]);
    }
    const layout = { halls, boxes, nodes: nodes.map(([x, y]) => ({ x, y })), gateInfo };
    challengeLayouts.set(key, layout);
    return layout;
  }

  function challengeWalkable(layout, point, margin) {
    return layout.halls.some(hall => capsuleContains(hall, point, margin)) ||
      layout.boxes.some(([cx, cy, halfX, halfY, radius]) =>
        Math.hypot(Math.max(0, Math.abs(point.x - cx) - halfX), Math.max(0, Math.abs(point.y - cy) - halfY)) <= radius - margin) ||
      Boolean(layout.ellipses?.some(([cx, cy, radiusX, radiusY]) =>
        Math.hypot((point.x - cx) / (radiusX - margin), (point.y - cy) / (radiusY - margin)) <= 1));
  }

  function challengePassage(layout, from, to) {
    if (!layout || !challengeWalkable(layout, from, -36)) return false;
    // 龍王部位倒下才會留下障礙，提前避開這些位置。已在附近時仍允許離開。
    const obstacles = layout.obstacles?.map(point => ({ point, clearance: Math.min(94, distance(from, point)) }));
    const length = distance(from, to);
    const steps = Math.max(1, Math.ceil(length / 22));
    for (let step = 1; step <= steps; step += 1) {
      const t = step / steps;
      const point = { x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t };
      if (!challengeWalkable(layout, point, Math.min(28, length * t - 36)) ||
          obstacles?.some(obstacle => distance(point, obstacle.point) < obstacle.clearance - 2)) return false;
    }
    return true;
  }

  function zakumPoint(id, value) {
    const definition = Object.hasOwn(zakumPoints, id) && zakumPoints[id];
    if (!definition || !Number.isFinite(value?.x) || !Number.isFinite(value?.y)) return null;
    const point = { x: value.x, y: value.y };
    if (!challengeWalkable(challengeLayout('zakum', definition.area), point, 28)) return null;
    if (zakumGates.some(([entry]) => distance(point, { x: 0, y: entry }) < 150)) return null;
    if (definition.gate) {
      const layout = challengeLayout('zakum', definition.gate);
      const [entry] = layout.gateInfo;
      if (point.y <= entry + 25 || distance(point, { x: 0, y: entry }) > 500 ||
          !challengePassage(layout, point, { x: 0, y: entry + 68 })) return null;
    }
    return point;
  }

  function challengeWaypoint(layout, position, goal, allowDirect = true) {
    if (allowDirect && challengePassage(layout, position, goal)) return goal;
    layout.links ??= layout.nodes.map((node, index) => layout.nodes.flatMap((other, to) =>
      index !== to && challengePassage(layout, node, other) ? [{ to, length: distance(node, other) }] : []));
    const routes = layout.nodes.map((node, index) => ({
      index, cost: challengePassage(layout, node, goal) ? distance(node, goal) : Infinity,
    }));
    const pending = routes.slice();
    let best = Infinity;
    let waypoint = null;
    while (pending.length) {
      pending.sort((a, b) => a.cost - b.cost);
      const { index, cost } = pending.shift();
      if (cost >= best) break;
      const node = layout.nodes[index];
      const length = distance(position, node);
      if (length > 42 && cost + length < best && challengePassage(layout, position, node)) {
        best = cost + length;
        waypoint = node;
      }
      for (const edge of layout.links[index]) routes[edge.to].cost = Math.min(routes[edge.to].cost, cost + edge.length);
    }
    return waypoint;
  }

  function pinkBeanMinimapSignals({ width, height, data }, projection, ratio) {
    const ring = (anchor, color) => {
      const point = projection.toMinimap(anchor);
      const pixel = (dx, dy, radius) => {
        const x = Math.floor(point.x * width + dx * radius * ratio);
        const y = Math.floor(point.y * height + dy * radius * ratio);
        return x >= 0 && x < width && y >= 0 && y < height ? 4 * (y * width + x) : -1;
      };
      let line = 0;
      let interior = 0;
      for (const [dx, dy] of ringAngles) {
        // 小尺寸的「癒」會蓋住單一內圈取樣，沿同方向核對字形旁仍可見的深底。
        if ([3.5, 4.2, 5.0].some(radius => {
          const at = pixel(dx, dy, radius);
          return at >= 0 && data[at + 3] >= 142 && data[at] <= 45 && data[at + 1] <= 50 && data[at + 2] <= 60;
        })) interior += 1;
        if ([6.05, 6.6, 7.15].some(radius => {
          const at = pixel(dx, dy, radius);
          return at >= 0 && data[at + 3] >= 210 && color.every((channel, i) => Math.abs(data[at + i] - channel) <= 12);
        })) line += 1;
      }
      return line >= 8 && interior >= 5;
    };
    return {
      mist: pinkBeanPads.some(pad => ring(pad, [108, 200, 255])),
      healing: ring(pinkBeanThrone, [120, 255, 150]),
      seated: ring(pinkBeanThrone, [255, 138, 196]),
    };
  }

  function pinkBeanObjective(cue, position, enemies, signals = {}) {
    const layout = pinkBeanGround;
    if (!cue || cue.controlled || cue.phase === 'transition' || !challengeWalkable(layout, position, -36) ||
        (cue.phase === 'ritual' && cue.remaining === 0) || (cue.phase === 'statues' && cue.down === cue.stage)) return null;

    const approach = (goal, reason, details = {}, radius = 146) => {
      const waypoint = challengeWaypoint(layout, position, goal);
      return waypoint ? { layout, goal, waypoint, reason, ...details,
        arrived: waypoint === goal && distance(position, goal) <= radius } : null;
    };
    if (signals.mist) {
      const pads = pinkBeanPads.slice().sort((a, b) => distance(position, a) - distance(position, b));
      for (const pad of pads) {
        const route = approach(pad, 'mist');
        if (route) return { ...route, arrived: Math.abs(position.x - pad.x) <= 148 && Math.abs(position.y - pad.y) <= 63 };
      }
      return null;
    }
    const attack = (target, reason, label) => {
      if (!challengeWalkable(layout, target, -30)) return null;
      const details = { target, label };
      // 地圖邊的目標可在安全距離攻擊。進入射程後不再往邊界補步。
      if (distance(position, target) <= 146) return { layout, goal: target, reason, ...details, arrived: true };
      const route = approach(target, reason, details);
      if (route) return route;
      const flanks = compass.map(({ x, y }) => ({ x: target.x + x * 104, y: target.y + y * 104 }))
        .filter(point => challengeWalkable(layout, point, 28))
        .sort((a, b) => distance(position, a) - distance(position, b));
      for (const flank of flanks) {
        const approachFlank = approach(flank, reason, details, 38);
        if (approachFlank) return approachFlank;
      }
      return null;
    };
    if (cue.phase === 'ritual') {
      const guards = enemies.filter(enemy => enemy.kind === 8 || enemy.kind === 9)
        .sort((a, b) => distance(position, a) - distance(position, b));
      for (const guard of guards) {
        const route = attack(guard, 'ritual');
        if (route) return route;
      }
    } else if (cue.phase === 'statues') {
      if (cue.stage === 5 && signals.healing) return attack(pinkBeanThrone, 'healing', '艾莉爾');
      const stage = pinkBeanStatues.slice(0, cue.stage);
      const hudTarget = stage.find(statue => statue.name === bossName(signals.boss));
      // 王點可能被本人白點蓋住，同階段的主血條仍可確認目前存活的神像。
      const statue = hudTarget ?? stage.filter(anchor => enemies.some(enemy => enemy.boss && distance(enemy, anchor) <= 115))
        .sort((a, b) => distance(position, a) - distance(position, b))[0];
      if (statue) return attack(statue, 'statue', statue.name);
    } else if (cue.phase === 'bean') {
      if (signals.seated) return attack(pinkBeanThrone, 'seated');
      const bosses = enemies.filter(enemy => enemy.boss);
      if (bosses.length === 1) return attack(bosses[0], 'bean');
    }
    return null;
  }

  function challengeObjective(kind, phase, position, enemies, lava = false, previous = null, selection = {}) {
    if (!phase) return null;
    // 祭壇的白點已在出口北側時，第三道門的殘留提示不應延後熔岩避險。
    const altarLava = kind === 'zakum' && lava && (phase === 'altar' ||
      (selection.northward && phase === 'gate3' && position.y <= zakumGates[2][2] + 12));
    const layout = challengeLayout(kind, altarLava ? 'altar' : phase);
    if (!layout || !challengeWalkable(layout, position, -36)) return null;
    const approach = (goal, radius, reason) => {
      const remaining = distance(position, goal);
      const northLane = kind === 'zakum' && ['altar', 'humanoid'].includes(phase) && reason === 'enemy' &&
        position.y < -820 && goal.y > -800 && Math.abs(position.x) < 160 &&
        Math.abs(goal.x) > 85 && Math.sign(goal.x) * position.x < Math.abs(goal.x) - 24
        ? { x: Math.sign(goal.x) * 225, y: -930 } : null;
      const sameRoute = previous?.layout === layout && previous.reason === reason && previous.waypoint &&
        previous.waypoint !== previous.goal && distance(previous.goal, goal) < 120 &&
        distance(position, previous.waypoint) > 60 && challengePassage(layout, position, previous.waypoint);
      const waypoint = northLane && challengePassage(layout, position, northLane) ? northLane :
        sameRoute ? previous.waypoint : challengeWaypoint(layout, position, goal);
      if (!waypoint) return null;
      return { layout, goal, reason, waypoint, arrived: waypoint === goal && remaining <= radius };
    };
    if (layout.gateInfo) {
      const [from, , exit] = layout.gateInfo;
      if (position.y <= exit + 12) return { layout, reason: 'gate', arrived: true };
      const align = Math.abs(position.x) > 46 && (selection.northward || position.y > from + 25);
      const entrance = selection.northward ? Math.min(position.y, from + 68) : from + 68;
      const destination = { x: 0, y: align ? entrance : exit };
      return approach(destination, 12, 'gate');
    }
    if (altarLava) {
      const pads = zakumPads.slice().sort((a, b) => distance(position, a) - distance(position, b));
      for (const pad of pads) {
        const escape = approach(pad, 54, 'lava');
        if (escape) return escape;
      }
      return null;
    }
    if (selection.covered && challengePassage(layout, position, selection.covered)) {
      return { layout, goal: selection.covered, reason: 'enemy', arrived: true };
    }
    const targets = enemies.slice().sort((a, b) => Number(b === selection.preferred) - Number(a === selection.preferred) ||
      Number(b.boss) - Number(a.boss) || distance(position, a) - distance(position, b));
    if (kind === 'shaolin' && ['prepare', 'first', 'second'].includes(phase) &&
        (phase === 'prepare' || position.y > 510 || previous?.reason === 'center') &&
        !targets.some(target => challengeWalkable(layout, target, -30))) {
      return approach({ x: 0, y: 300 }, 85, 'center');
    }
    for (const target of targets.slice(0, 12)) {
      if (!challengeWalkable(layout, target, -30)) continue;
      const remaining = distance(position, target);
      if (remaining <= (target.obscured ? 156 : 146) && challengePassage(layout, position, target)) {
        return { layout, target, goal: target, reason: 'enemy', arrived: true };
      }
      const direct = approach(target, 100, 'enemy');
      if (direct) return { ...direct, target };
      // 小地圖中心可能因邊緣像素而落在牆內，改以同側可站定的攻擊點接近。
      const nearby = compass.map(({ x, y }) => ({ x: target.x + x * 104, y: target.y + y * 104 }))
        .filter(point => challengeWalkable(layout, point, 28))
        .sort((a, b) => distance(position, a) - distance(position, b));
      for (const point of nearby) {
        const flank = approach(point, 38, 'enemy');
        if (flank) return { ...flank, target };
      }
    }
    return { layout, reason: 'waiting', arrived: true };
  }

  function zakumNorthObjective(phase, position) {
    const gate = zakumGates[['first', 'second', 'totems'].indexOf(phase)];
    if (!gate) return null;
    const layout = challengeLayout('zakum', phase);
    if (!challengeWalkable(layout, position, -36)) return null;
    const front = { x: 0, y: gate[0] + 100 };
    const aligned = { x: 0, y: Math.min(position.y, front.y) };
    // 已走到門口時橫移對準中央。貼近側牆時先回到有安全寬度的地面。
    const goal = distance(position, aligned) <= 42 || challengePassage(layout, position, aligned) ? aligned : front;
    const arrived = distance(position, goal) <= 42;
    const waypoint = goal === aligned ? aligned : challengeWaypoint(layout, position, front);
    return { layout, goal, waypoint, reason: 'north', arrived };
  }

  function zakumRecordedObjective(id, point, objective, position, target, previous) {
    if (!objective || !zakumPoint(id, point)) return null;
    const definition = zakumPoints[id];
    const { layout, reason } = objective;
    if (definition.gate) {
      if (reason !== 'gate' || layout !== challengeLayout('zakum', definition.gate)) return null;
      const [entry] = layout.gateInfo;
      if (objective.arrived || position.y <= entry + 25 || position.y + 65 < point.y ||
          distance(position, point) <= 65 || !challengeWalkable(challengeLayout('zakum', definition.area), position, -36) ||
          !challengePassage(layout, position, point)) return null;
      return { ...objective, waypoint: point, recorded: true };
    }
    if (reason !== 'enemy' || !target || layout !== challengeLayout('zakum', definition.area)) return null;
    const samePath = previous?.goal === point && previous.waypoint !== point && distance(position, previous.waypoint) > 60 &&
      challengePassage(layout, position, previous.waypoint);
    const waypoint = samePath ? previous.waypoint : challengeWaypoint(layout, position, point);
    if (!waypoint) return null;
    return { ...objective, target, goal: point, waypoint, arrived: waypoint === point && distance(position, point) <= 33, recorded: true };
  }

  function challengeMovement(objective, position, blocked = '') {
    if (!objective || objective.arrived || !objective.waypoint) return [];
    const { layout, waypoint } = objective;
    const remaining = distance(position, waypoint);
    const step = Math.min(84, Math.max(16, remaining));
    let best = { keys: [], remaining };
    for (const direction of compass) {
      if (direction.keys.join(' ') === blocked) continue;
      const next = { x: position.x + direction.x * step, y: position.y + direction.y * step };
      const after = distance(next, waypoint);
      // 龍王的直線可達不一定能用八方向維持。短步之後還要能接上目前的路段，避免在轉角折返。
      if (after < best.remaining && challengePassage(layout, position, next) &&
          (layout !== horntailRooms.boss || challengePassage(layout, next, waypoint))) {
        best = { keys: direction.keys, remaining: after };
      }
    }
    return best.keys;
  }

  function horntailCue(text) {
    const value = withoutHorntailStatus(clean(text));
    const maze = value.match(/^迷宮室 ([1-3])\s*\/\s*3 (鑰匙龍還在 )?剩 \d+ 隻(?: 增援 \d+)?$/u);
    if (maze) return { activity: 'maze', room: 'maze' + maze[1], keyAlive: Boolean(maze[2]) };
    if (value === '樹門亮了:走進去到下一間') return { activity: 'gate', exit: 'next' };
    if (/^樹門亮了:走進去,[闇暗]黑龍王洞穴$/u.test(value)) return { activity: 'gate', exit: 'boss', room: 'rightTrial' };
    if (value === '打碎一座龍像選路') return { activity: 'statue', room: 'choice' };
    if (value === '走進左邊亮著的樹門,往光明洞穴') return { activity: 'gate', room: 'choice', exit: 'light' };
    if (value === '走進右邊亮著的樹門,往暗黑洞穴') return { activity: 'gate', room: 'choice', exit: 'dark' };
    const elders = value.match(/^化石龍長老 ([0-3])\s*\/\s*3$/u);
    if (elders) return { activity: 'elders', room: 'light', down: Number(elders[1]) };
    const wave = value.match(/^暗黑洞穴 第 ([1-3])\s*\/\s*3 波 剩 (\d+) 隻$/u);
    if (wave) return { activity: 'wave', room: 'dark', wave: Number(wave[1]), remaining: Number(wave[2]) };
    const trial = value.match(/^[闇暗]黑龍王的([左右])側頭顱 (?:100|\d{1,2})%(?:\s*(?:物理|魔法)無效)?$/u);
    if (trial) return { activity: 'trial', room: trial[1] === '左' ? 'leftTrial' : 'rightTrial' };
    const parts = value.match(/^[闇暗]黑龍王(?: (100|\d{1,2})%)? 部位 ([0-8])\s*\/\s*8$/u);
    if (parts) return { activity: 'parts', room: 'boss', down: Number(parts[2]), percent: parts[1] === undefined ? null : Number(parts[1]) };
    const heads = value.match(/^三顆頭 ([0-3])\s*\/\s*3(?: \d+ 秒內打倒其他的)?$/u);
    if (heads) return { activity: 'heads', room: 'boss', down: Number(heads[1]) };
    return null;
  }

  function horntailRoom(position) {
    return Object.keys(horntailRooms).find(room => challengeWalkable(horntailRooms[room], position, -34));
  }

  function horntailPoint(id, value) {
    const definition = Object.hasOwn(horntailPoints, id) && horntailPoints[id];
    if (!definition || !Number.isFinite(value?.x) || !Number.isFinite(value?.y)) return null;
    const point = { x: value.x, y: value.y };
    const layout = horntailRooms[definition.room];
    if (!challengeWalkable(layout, point, 28) || layout.obstacles?.some(obstacle => distance(obstacle, point) < 94) ||
        Object.values(horntailGates).some(gate => distance(point, gate.center) < 150)) return null;
    const { gate, part } = definition;
    if (gate && (distance(point, gate.center) > 500 || !challengePassage(layout, point, gate.center))) return null;
    if (part && distance(point, part.point) > distance(part.standing, part.point) + 30) return null;
    return point;
  }

  function horntailGatePoint(room, cue, gateLocked) {
    if (gateLocked || cue.activity !== 'gate' || (cue.room && cue.room !== room)) return null;
    if (cue.exit === 'next') return room !== 'rightTrial' && horntailGates[room] ? `gate:${room}` : null;
    if (room === 'choice' && (cue.exit === 'light' || cue.exit === 'dark')) return `gate:choice:${cue.exit}`;
    return room === 'rightTrial' && cue.exit === 'boss' ? 'gate:rightTrial' : null;
  }

  function horntailGateWaypoint(objective, position, point, following = false) {
    const { recordKey, goal, layout } = objective;
    if (objective.reason !== 'gate' || !horntailPoint(recordKey, point) || objective.arrived || distance(position, point) <= 65 ||
        (!following && distance(position, goal) <= Math.max(210, distance(point, goal) + 25)) ||
        capsuleContains([position.x, position.y, point.x, point.y, 125], goal, 0) ||
        !challengePassage(layout, position, point)) return null;
    const { gate, room } = horntailPoints[recordKey];
    const segments = [[position, point], [point, goal]];
    if (Object.values(horntailGates).some(other => other !== gate && other.room === room &&
        segments.some(([from, to]) => capsuleContains([from.x, from.y, to.x, to.y, 130], other.center, 0)))) return null;
    return { ...objective, waypoint: point, recorded: true };
  }

  function horntailApproach(layout, position, goal, radius, reason, label, target, previous) {
    const sameDetour = previous?.goal === goal && previous.waypoint !== goal &&
      distance(position, previous.waypoint) > 60 && challengePassage(layout, position, previous.waypoint) &&
      challengeMovement(previous, position).length;
    let waypoint = sameDetour ? previous.waypoint : challengeWaypoint(layout, position, goal);
    if (layout === horntailRooms.boss && waypoint === goal && distance(position, goal) > radius &&
        !challengeMovement({ layout, waypoint }, position).length) {
      waypoint = challengeWaypoint(layout, position, goal, false);
    }
    if (!waypoint) return null;
    return { layout, goal, reason, label, target, waypoint, arrived: waypoint === goal && distance(position, goal) <= radius };
  }

  function horntailRecordedStand(route, id, layout, position, label, target, previous) {
    const standing = route?.points?.[id];
    if (!standing || route.skipped.has(id) || !horntailPoint(id, standing)) return null;
    const objective = horntailApproach(layout, position, standing, 33, 'enemy', label, target, previous);
    return objective && { ...objective, recordKey: id, recorded: true };
  }

  function horntailRedCore({ width, height, data }, projection, point, ratio) {
    const center = projection.toMinimap(point);
    const cx = center.x * width;
    const cy = center.y * height;
    const radius = 2.6 * ratio;
    let red = 0;
    for (let y = Math.max(0, Math.floor(cy - radius)); y < Math.min(height, Math.ceil(cy + radius)); y += 1) {
      for (let x = Math.max(0, Math.floor(cx - radius)); x < Math.min(width, Math.ceil(cx + radius)); x += 1) {
        const at = (y * width + x) * 4;
        if (Math.hypot(x + 0.5 - cx, y + 0.5 - cy) <= radius &&
            data[at] === 255 && data[at + 1] === 59 && data[at + 2] === 59 && data[at + 3] === 255) red += 1;
      }
    }
    return red >= Math.ceil(4 * ratio ** 2);
  }

  function horntailBossObjective(cue, position, enemies, map, names, focus, previous, route) {
    const heads = cue.activity === 'heads';
    if (cue.down === (heads ? 3 : 8)) return null;
    const sites = heads ? horntailParts.slice(0, 3) : horntailParts;
    const layout = horntailRooms.boss;
    const known = new Set(names.map(label => clean(label).match(/^[闇暗]黑龍王的(頭 [ABC]|左手|右手|翅膀|腿|尾巴)$/u)?.[1]));
    const marked = new Set();
    for (const enemy of enemies) {
      if (!enemy.boss) continue;
      const closest = sites.slice().sort((a, b) => distance(enemy, a.point) - distance(enemy, b.point))[0];
      if (distance(enemy, closest.point) <= 170) marked.add(closest.label);
    }
    const observed = sites.map(site => ({
      ...site,
      priority: known.has(site.label) ? 3 : marked.has(site.label) ? 2 :
        Number(horntailRedCore(map.image, map.projection, site.point, map.ratio)),
    }));
    const clearlyAlive = observed.filter(site => site.priority >= 2);
    const lastPartNamed = cue.down === (heads ? 2 : 7) && clearlyAlive.find(site => site.priority === 3);
    const pool = lastPartNamed ? [lastPartNamed] : clearlyAlive.length ? clearlyAlive : observed;
    const candidates = pool.filter(site => !focus.visited.has(site.label));
    const current = candidates.find(site => site.label === focus.label);
    const strongest = Math.max(...candidates.map(site => site.priority));
    candidates.sort((a, b) => b.priority - a.priority || distance(position, a.standing) - distance(position, b.standing));
    // 小圖的紅點可能合併或被本人遮住，已接近的部位保留一段站定施放時間。
    if (current && (focus.arrivedAt !== null || current.priority >= strongest)) {
      candidates.splice(candidates.indexOf(current), 1);
      candidates.unshift(current);
    }
    for (const site of candidates) {
      const recordKey = site.priority >= 2 ? `stand:boss:${site.label}` : null;
      const recorded = recordKey && horntailRecordedStand(route, recordKey, layout, position, site.label, site.point, previous);
      if (recorded) return recorded;
      const objective = horntailApproach(layout, position, site.standing, 33, 'enemy', site.label, site.point, previous);
      if (objective) return { ...objective, recordKey };
    }
    return null;
  }

  function horntailObjective(room, cue, position, enemies, gateLocked, map, route) {
    const layout = horntailRooms[room];
    if (!layout || (cue.room && cue.room !== room)) return null;
    if (cue.activity === 'gate') {
      const recordKey = horntailGatePoint(room, cue, gateLocked);
      const gate = horntailPoints[recordKey]?.gate;
      const objective = gate && horntailApproach(layout, position, gate.center, 18, 'gate', gate.label);
      return objective ? { ...objective, recordKey } : null;
    }
    const nearby = enemies.filter(enemy => challengeWalkable(layout, enemy, -34));
    let target;
    let label = layout.name + '的敵人';
    if (cue.keyAlive) {
      target = nearby.filter(enemy => enemy.kind === 9).sort((a, b) => distance(layout.target, a) - distance(layout.target, b))[0] ??
        layout.target;
      label = layout.name + '的鑰匙龍';
    } else if (cue.activity === 'statue' || cue.activity === 'trial') {
      target = layout.target;
      label = cue.activity === 'statue' ? '光明龍像' : layout.name + '的頭顱';
    } else {
      target = nearby.filter(enemy => cue.activity !== 'elders' || enemy.boss)
        .sort((a, b) => distance(position, a) - distance(position, b))[0];
      if (cue.activity === 'elders' && cue.down < 3) {
        label = '化石龍長老';
        target ??= horntailElders.filter(point => horntailRedCore(map.image, map.projection, point, map.ratio))
          .sort((a, b) => distance(position, a) - distance(position, b))[0] ?? layout.target;
      } else if (cue.activity === 'wave' && cue.remaining > 0) {
        target ??= layout.target;
      }
    }
    if (!target) return null;
    return horntailRecordedStand(route, `stand:${room}`, layout, position, label, target) ??
      horntailApproach(layout, position, target, 130, 'enemy', label, target);
  }

  function futureProjection(width, height, pixelRatio) {
    // 271030100 的平面座標外框 x=170..527、y=98..436。每格等於 14 世界單位。
    const scale = minimapWorldScale(width, height, '未來之門', pixelRatio) * 14;
    if (!Number.isFinite(scale) || scale <= 0) return null;
    const x = width / 2 - 348.5 * scale;
    const y = height / 2 - 267 * scale;
    return {
      scale,
      toChart: point => ({ x: (point.x * width - x) / scale, y: (point.y * height - y) / scale }),
      toMinimap: point => ({ x: (x + point.x * scale) / width, y: (y + point.y * scale) / height }),
    };
  }

  function futureMinimapMatches({ width, height, data }, pixelRatio) {
    const projection = futureProjection(width, height, pixelRatio);
    if (!projection) return false;
    const groups = [
      [2, [[250, 134], [206, 221], [202, 252]]],
      [4, [[188, 338], [245, 332], [353, 337], [255, 420], [252, 295], [284, 305], [268, 358], [302, 346]]],
      [3, [[382, 391], [427, 351], [462, 288], [511, 247]]],
    ];
    const gaps = [[344, 144], [293, 213], [183, 299], [217, 407], [312, 432], [352, 312], [380, 325], [460, 380]];
    const sample = ([x, y], terrain) => {
      const point = projection.toMinimap({ x, y });
      const px = Math.floor(point.x * width);
      const py = Math.floor(point.y * height);
      let matches = 0;
      for (let row = py - 1; row <= py + 1; row += 1) for (let col = px - 1; col <= px + 1; col += 1) {
        if (col < 0 || col >= width || row < 0 || row >= height) continue;
        const at = 4 * (row * width + col);
        const alpha = data[at + 3];
        if (terrain ? alpha >= 22 && alpha <= 125 && Math.min(data[at], data[at + 1], data[at + 2]) >= 235
          : alpha === 0) matches += 1;
      }
      return matches >= 5;
    };
    // 非重疊區的白色地形 alpha 約 26。留一些取樣容差給視框、白點與掉落覆蓋。
    return groups.every(([minimum, points]) => points.filter(point => sample(point, true)).length >= minimum) &&
      gaps.filter(point => sample(point, false)).length >= gaps.length - 2;
  }

  const futureVaults = Object.freeze([
    { name: '精靈基地', guard: '上級騎士B', level: 152, center: { x: 198, y: 338 }, post: { x: 222, y: 335 } },
    { name: '武器庫', guard: '上級騎士A', level: 158, center: { x: 345, y: 334 }, post: { x: 321, y: 332 } },
    { name: '秘密庭院', guard: '上級騎士D', level: 164, center: { x: 258, y: 413 }, post: { x: 262, y: 389 } },
  ]);
  const futureFinale = Object.freeze({ x: 490, y: 250 });

  function futureBattleNotice(text) {
    const label = clean(text);
    if (/^最終 BOSS 擊破(?:\s*!.*)?$/u.test(label)) return { stage: 'cleared' };
    if (/^開庫中\s*:\s*(?:守住|還要)\s*[1-9]\d*\s*秒$/u.test(label)) return { stage: 'charging' };
    const defender = /^(上級騎士[A-D])\s*守在(?:(?:[左右][上下]?|[上下東西南北])邊的)?(.+?)\s*:\s*打倒[牠它]才能開寶物庫(?:\s*!.*)?$/u.exec(label);
    if (defender) {
      const vault = futureVaults.find(site => site.guard === defender[1] && site.name === defender[2]);
      if (vault) return { name: vault.name, stage: 'guard' };
    }
    for (const { name } of futureVaults) {
      const prefix = `${name}的寶物庫`;
      if (label.startsWith(prefix)) {
        const suffix = label.slice(prefix.length);
        if (/^沒人守了(?:\s*[:!].*)?$/u.test(suffix)) return { name, stage: 'ready' };
        if (/^(?:打開了|已打開)(?:\s*[:!].*)?$/u.test(suffix)) return { name, stage: 'opened' };
      }
    }
    return null;
  }

  function futureBossLabel(text) {
    const label = clean(text);
    const match = /^(最終\s+)?BOSS\s*[・·]\s*(上級騎士[A-E])\s+Lv\.\s*(\d+)$/u.exec(label);
    if (!match) return null;
    const [, final, name, level] = match;
    if (final) return name === '上級騎士E' && Number(level) === 170 ? { stage: 'finale' } : null;
    const vault = futureVaults.find(site => site.guard === name && site.level === Number(level));
    return vault ? { name: vault.name, stage: 'guard' } : null;
  }

  function futureVaultMarkers({ width, height, data }, projection, pixelRatio) {
    const names = [];
    const yellow = at => data[at + 3] >= 148 && data[at] >= 236 &&
      data[at + 1] >= 206 && data[at + 1] <= 220 && data[at + 2] >= 42 && data[at + 2] <= 78;
    for (const vault of futureVaults) {
      const point = projection.toMinimap(vault.center);
      const edge = 7.6 * pixelRatio;
      const x = Math.max(edge, Math.min(width - edge, point.x * width));
      const y = Math.max(edge, Math.min(height - edge, point.y * height));
      const index = (px, py) => 4 * (Math.floor(py) * width + Math.floor(px));
      const rim = ringAngles.filter(([dx, dy]) => [5.8, 6.45, 7.1].some(radius =>
        yellow(index(x + dx * radius * pixelRatio, y + dy * radius * pixelRatio)))).length;
      if (rim < 9) continue;
      let glyph = 0;
      let dark = 0;
      for (let dy = -3; dy <= 3; dy += 1) for (let dx = -3; dx <= 3; dx += 1) {
        const at = index(x + dx * pixelRatio, y + dy * pixelRatio);
        // 八像素的中文字多為反鋸齒混色，外框仍要符合正式庫色。
        const red = data[at], green = data[at + 1], blue = data[at + 2], alpha = data[at + 3];
        if (alpha >= 165 && red >= 96 && green >= red * 0.78 && green <= red * 0.91 && blue < 80) glyph += 1;
        if (alpha >= 165 && Math.max(red, green, blue) <= 70) dark += 1;
      }
      if (glyph >= 9 && dark >= 5) names.push(vault.name);
    }
    return names;
  }

  const futureRooms = [[250, 128, 60, 30], [275, 325, 62, 72], [490, 250, 37, 29],
    ...futureVaults.map(({ center }) => [center.x, center.y, 23, 23])];
  const futureEntry = [[246, 154], [224, 192], [200, 228], [190, 250], [228, 276]];
  const futureEntryTurn = { x: 190, y: 250 };
  const futureHall = [[312, 384], [352, 400], [397, 385], [424, 356], [443, 320], [460, 289], [480, 262]];
  const futureChannels = [[20, futureEntry], [22, futureHall]].flatMap(([radius, points]) =>
    points.slice(1).map(([x, y], index) => {
      const [fromX, fromY] = points[index];
      return { x: fromX, y: fromY, dx: x - fromX, dy: y - fromY, radius };
    }));
  const futureObstacles = [[232, 126, 86], [276, 116, 70], [273, 322, 150],
    [273, 322 - 215 / 14, 105], [273, 322 + 220 / 14, 100],
    ...futureHall.slice(1, -1).map(([x, y], index) => {
      const dx = futureHall[index + 2][0] - futureHall[index][0];
      const dy = futureHall[index + 2][1] - futureHall[index][1];
      const offset = (index % 2 ? 1 : -1) * 130 / Math.hypot(dx, dy);
      return [x + Math.round(-dy * offset) / 14, y + Math.round(dx * offset) / 14, 46];
    })];
  const futureWaypoints = [
    [250, 143], ...futureEntry, [239, 296], [247, 315], [255, 341], [250, 365],
    [275, 284], [299, 298], [301, 327], [297, 350], [280, 364],
    [217, 337], [326, 333], [261, 393], [263, 371], [297, 374],
    ...futureHall, [486, 257],
  ].map(([x, y]) => ({ x, y }));
  let futureLinks;
  let futureRoute;

  function futureWalkable({ x, y }, margin) {
    if (futureObstacles.some(([cx, cy, radius]) => Math.hypot(x - cx, y - cy) < radius / 14 + margin)) return false;
    return futureRooms.some(([cx, cy, rx, ry]) =>
      ((x - cx) / (rx - margin)) ** 2 + ((y - cy) / (ry - margin)) ** 2 <= 1) ||
      futureChannels.some(({ x: fromX, y: fromY, dx, dy, radius }) => {
        const t = Math.max(0, Math.min(1, ((x - fromX) * dx + (y - fromY) * dy) / (dx * dx + dy * dy)));
        return Math.hypot(x - fromX - t * dx, y - fromY - t * dy) <= radius - margin;
      });
  }

  function futurePassage(from, to) {
    const length = distance(from, to);
    if (!futureWalkable(from, -2)) return false;
    const steps = Math.max(1, Math.ceil(length / 1.5));
    for (let step = 1; step <= steps; step += 1) {
      const t = step / steps;
      // 白點的取樣中心可落在邊緣，離開當前位置後再逐步恢復地形緩衝。
      if (!futureWalkable({ x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t },
        Math.min(1.6, length * t - 2))) return false;
    }
    return true;
  }

  function futureWaypoint(position, goal, previous = null) {
    if (!futureWalkable(position, -2) || !futureWalkable(goal, 0)) return null;
    // 在入口髮夾彎先通過外側轉點，方向鍵較快時也不會來回切彎。
    if (goal.y >= 270 && position.y > 210 && position.y < 245 &&
        futurePassage(position, futureEntryTurn)) return futureEntryTurn;
    if (previous && distance(position, previous) > 4.5 && futurePassage(position, previous)) return previous;
    if (futurePassage(position, goal)) return goal;
    futureLinks ??= futureWaypoints.map((point, index) => futureWaypoints.flatMap((other, next) =>
      next !== index && futurePassage(point, other) ? [{ next, length: distance(point, other) }] : []));
    if (futureRoute?.goal.x !== goal.x || futureRoute?.goal.y !== goal.y) {
      const remaining = futureWaypoints.map((point, index) => ({
        point, index, length: futurePassage(point, goal) ? distance(point, goal) : Infinity,
      }));
      const routes = [];
      while (remaining.length) {
        remaining.sort((a, b) => a.length - b.length);
        const current = remaining.shift();
        if (!Number.isFinite(current.length)) break;
        routes.push(current);
        for (const route of remaining) {
          const link = futureLinks[route.index].find(({ next }) => next === current.index);
          if (link) route.length = Math.min(route.length, link.length + current.length);
        }
      }
      futureRoute = { goal, routes };
    }
    let waypoint = null;
    let best = Infinity;
    for (const { point, length } of futureRoute.routes) {
      const step = distance(position, point);
      if (step <= 4.5 || step + length >= best || !futurePassage(position, point)) continue;
      best = step + length;
      waypoint = point;
    }
    return waypoint;
  }

  const villageName = '黃昏的勇士之村';
  const villageSites = [
    { name: '寒風蕭瑟的墓地', x: 262, y: 78, level: 172 },
    { name: '挖掘地區最底層', x: 214, y: 436, level: 178 },
    { name: '幽靈之地', x: 556, y: 168, level: 184 },
    { name: '戰士們的決戰之地', x: 462, y: 64, level: 190 },
  ];
  const villageRooms = [
    [95, 385, 50, 32], [318, 238, 92, 68], [268, 205, 52, 40], [362, 272, 56, 42],
    [262, 78, 78, 36], [378, 356, 30, 24], [328, 398, 30, 24], [266, 424, 30, 24],
    [214, 436, 32, 24], [492, 286, 40, 28], [556, 168, 46, 32], [462, 64, 86, 40],
  ];
  const villageRoads = [
    [128, 358, 165, 320, 20], [165, 320, 205, 282, 20], [205, 282, 245, 254, 20],
    [292, 174, 278, 114, 8], [352, 300, 372, 338, 16], [378, 356, 328, 398, 14],
    [328, 398, 266, 424, 14], [266, 424, 214, 436, 14], [404, 246, 440, 254, 17],
    [440, 254, 468, 268, 17], [404, 350, 462, 300, 8], [512, 264, 534, 226, 8],
    [534, 226, 550, 196, 18], [540, 142, 516, 116, 12], [516, 116, 498, 96, 12],
  ];
  const villagePillars = [[262, 196], [338, 198], [246, 236], [396, 262], [330, 292], [372, 290],
    [410, 50], [516, 54], [466, 94]];
  const villageRopes = [
    { id: 'a', from: { x: 300, y: 300 }, to: { x: 196, y: 438 }, speed: 75, both: true },
    { id: 'b', from: { x: 330, y: 84 }, to: { x: 392, y: 66 }, speed: 75, both: true },
    { id: 'c', from: { x: 214, y: 92 }, to: { x: 234, y: 426 }, speed: 130, hint: '直達滑索(到挖掘地區最底層)' },
    { id: 'd', from: { x: 238, y: 444 }, to: { x: 524, y: 178 }, speed: 130, hint: '直達滑索(到幽靈之地)' },
  ];
  const villageRides = villageRopes.flatMap(rope => rope.both ? [rope, { ...rope, from: rope.to, to: rope.from }] : [rope]);
  const villageEntries = villageRides.map(ride => ride.from);
  const villageEntryX = 3.2;
  const villageEntryY = 2.56;

  function villageProjection(width, height, pixelRatio) {
    const scale = minimapWorldScale(width, height, villageName, pixelRatio) * 20;
    if (!Number.isFinite(scale) || scale <= 0) return null;
    const left = width / 2 - 323.5 * scale;
    const top = height / 2 - 242 * scale;
    const toPixel = ({ x, y }) => ({ x: left + x * scale, y: top + y * scale });
    return {
      scale, pixelRatio, toPixel,
      toChart: ({ x, y }) => ({ x: (x * width - left) / scale, y: (y * height - top) / scale }),
    };
  }

  function villagePixel(image, x, y) {
    const col = Math.floor(x);
    const row = Math.floor(y);
    return col >= 0 && col < image.width && row >= 0 && row < image.height ? 4 * (row * image.width + col) : image.data.length;
  }

  const villageGroundSamples = [
    [[80, 375], [113, 392], [96, 404]], [[273, 210], [326, 250], [366, 272]],
    [[230, 67], [287, 64], [263, 98]], [[376, 360], [329, 410], [255, 438]],
    [[489, 280], [501, 290], [521, 281]], [[570, 160], [550, 182], [541, 160]],
    [[442, 60], [482, 50], [478, 80]],
  ];
  const villageGapSamples = [[96, 252], [176, 96], [408, 116], [425, 201], [207, 351], [547, 343], [353, 441], [326, 132]];

  function villageMinimapMatches(image, projection) {
    const { data } = image;
    const sample = ([x, y], ground) => {
      const pixel = projection.toPixel({ x, y });
      let matches = 0;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const at = villagePixel(image, pixel.x + dx, pixel.y + dy);
        const alpha = data[at + 3];
        if (ground ? alpha >= 16 && alpha <= 125 && Math.min(data[at], data[at + 1], data[at + 2]) >= 225 : alpha <= 3) matches++;
      }
      return matches >= 5;
    };
    // 以圖示使用的繪圖比例核對小圖尺寸。高 DPI 會放大畫布，白點與王標記也會一起放大。
    const needed = projection.scale / projection.pixelRatio < 0.36 ? 5 : 6;
    return villageGroundSamples.filter(group => group.filter(point => sample(point, true)).length >= 2).length >= needed &&
      villageGapSamples.filter(point => sample(point, false)).length >= 6;
  }

  function villagePointerPhase(title) {
    const label = clean(title).replace(/\s*:\s*/u, ':');
    return villageSites.findIndex((site, index) => label === `${index === 3 ? '最終決戰' : '守關王'}:${site.name}`);
  }

  function villageBossPhase(title, auxiliary = false) {
    const pattern = auxiliary ? /^\S(?:.*?\S)?\s+Lv\.\s*(?<level>\d+)$/u :
      /^(?<final>最終\s+)?BOSS\s*[・·]\s*\S(?:.*?\S)?\s+Lv\.\s*(?<level>\d+)$/u;
    const match = pattern.exec(clean(title));
    if (!match) return -1;
    return villageSites.findIndex((site, index) => site.level === Number(match.groups.level) &&
      (auxiliary || (index === 3) === Boolean(match.groups.final)));
  }

  function villageMarkerPhases(image, projection, ratio, player) {
    const { width, height, data } = image;
    const isRed = at => data[at + 3] >= 135 && data[at] >= 225 && data[at + 1] >= 80 && data[at + 1] <= 132 &&
      data[at + 2] >= 62 && data[at + 2] <= 110 && data[at + 1] - data[at + 2] >= 8 && data[at + 1] - data[at + 2] <= 25;
    return villageSites.flatMap((site, phase) => {
      const center = projection.toPixel(site);
      const at = (dx, dy, radius) => villagePixel(image, center.x + dx * radius * ratio, center.y + dy * radius * ratio);
      const rim = ringAngles.filter(([dx, dy]) => [5.9, 6.6, 7.3].some(radius => isRed(at(dx, dy, radius)))).length;
      if (rim < 8) return [];
      const dark = ringAngles.filter(([dx, dy]) => {
        const index = at(dx, dy, 4.5);
        return data[index + 3] >= 100 && Math.max(data[index], data[index + 1], data[index + 2]) <= 96;
      }).length;
      // 小字的邊緣會和深色底混色，外環另以原色和固定半徑核對。
      const text = ringAngles.filter(([dx, dy]) => [1.4, 2.8, 3.8].some(radius => {
        const index = at(dx, dy, radius);
        return data[index + 3] >= 130 && data[index] >= 62 && data[index] - data[index + 1] >= 24;
      })).length >= 2;
      const covered = player && Math.hypot(player.x * width - center.x, player.y * height - center.y) <= 5 * ratio;
      return dark >= 5 && (text || covered) ? [phase] : [];
    });
  }

  function villagePlayerCenter(image, point, ratio) {
    const { data, width, height } = image;
    const x = point.x * width;
    const y = point.y * height;
    const radius = 3.35 * ratio;
    let weight = 0;
    let sumX = 0;
    let sumY = 0;
    for (let row = Math.floor(y - radius); row <= y + radius; row++) {
      for (let col = Math.floor(x - radius); col <= x + radius; col++) {
        const dx = col + 0.5 - x;
        const dy = row + 0.5 - y;
        if (dx * dx + dy * dy > radius * radius) continue;
        const at = villagePixel(image, col, row);
        const low = Math.min(data[at], data[at + 1], data[at + 2]);
        const high = Math.max(data[at], data[at + 1], data[at + 2]);
        if (low < 110 || high - low > 26) continue;
        const coverage = low * data[at + 3] / 255 - 30;
        if (coverage <= 0) continue;
        weight += coverage;
        sumX += dx * coverage;
        sumY += dy * coverage;
      }
    }
    // 保留唯一白點的判斷，只用白邊抗鋸齒覆蓋率細化中心。小圖一像素可能比索口還寬。
    if (!weight || Math.hypot(sumX, sumY) > 0.85 * ratio * weight) return point;
    return { x: (x + sumX / weight) / width, y: (y + sumY / weight) / height };
  }

  function villageAvailableRopes(image, projection, ratio, hints = []) {
    const { data } = image;
    const labels = hints.map(clean);
    return villageRopes.flatMap(rope => {
      const from = projection.toPixel(rope.from);
      const to = projection.toPixel(rope.to);
      const dx = to.x - from.x;
      const dy = to.y - from.y;
      const length = Math.hypot(dx, dy);
      if (!length) return [];
      const ux = dx / length;
      const uy = dy / length;
      const expected = rope.both ? [143, 230, 255] : [255, 224, 138];
      let bright = 0;
      let dark = 0;
      for (const t of [0.19, 0.35, 0.5, 0.65, 0.81]) {
        let opacity = 0;
        for (const along of [-2, -1, 0, 1, 2]) for (const across of [-0.65, 0, 0.65]) {
          const x = from.x + dx * t + (ux * along - uy * across) * ratio;
          const y = from.y + dy * t + (uy * along + ux * across) * ratio;
          const index = villagePixel(image, x, y);
          if (expected.every((value, channel) => Math.abs(data[index + channel] - value) <= 16)) {
            opacity = Math.max(opacity, data[index + 3]);
          }
        }
        if (opacity >= 148) bright++;
        else if (opacity >= 42) dark++;
      }
      // 「索」提示配合畫面上仍可確認的亮段。鎖定或冷卻的暗線不得因舊提示而進入。
      return bright >= 3 || (bright >= 1 && dark < 2 && labels.includes(rope.hint)) ? [rope.id] : [];
    });
  }

  function villageWalkable({ x, y }, margin = 0) {
    if (villagePillars.some(([cx, cy]) => Math.hypot(x - cx, y - cy) < 4.2 + margin)) return false;
    return villageRooms.some(([cx, cy, rx, ry]) => ((x - cx) / (rx - margin)) ** 2 + ((y - cy) / (ry - margin)) ** 2 <= 1) ||
      villageRoads.some(road => capsuleContains(road, { x, y }, margin));
  }

  function villagePassage(from, to) {
    const length = distance(from, to);
    const steps = Math.max(1, Math.ceil(length / 2));
    if (!villageWalkable(from, -1.8) || !villageWalkable(to, 1.2)) return false;
    for (let step = 1; step < steps; step++) {
      const t = step / steps;
      const point = { x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t };
      if (!villageWalkable(point, Math.min(1.2, length * t - 1.8))) return false;
    }
    return true;
  }

  function villageInsideRope(point, entry, margin = 0) {
    return ((point.x - entry.x) / (villageEntryX + margin)) ** 2 +
      ((point.y - entry.y) / (villageEntryY + margin)) ** 2 <= 1;
  }

  function villageWalkingPassage(from, to, allowedEntry = null) {
    if (!villagePassage(from, to)) return false;
    const margin = 1.35;
    const dx = (to.x - from.x) / (villageEntryX + margin);
    const dy = (to.y - from.y) / (villageEntryY + margin);
    const length2 = dx * dx + dy * dy;
    if (!length2) return true;
    return !villageEntries.some(entry => {
      if (entry === allowedEntry || villageInsideRope(from, entry, margin)) return false;
      const x = (from.x - entry.x) / (villageEntryX + margin);
      const y = (from.y - entry.y) / (villageEntryY + margin);
      const t = Math.max(0, Math.min(1, -(x * dx + y * dy) / length2));
      return (x + t * dx) ** 2 + (y + t * dy) ** 2 <= 1;
    });
  }

  let villageGroundGraph;
  const villageGoalCosts = new WeakMap();

  function villageGroundRoute(position, goal, entry = null) {
    const direct = distance(position, goal);
    if (villageWalkingPassage(position, goal, entry)) return { waypoint: goal, cost: direct };
    if (!villageWalkable(position, -1.8) || !villageWalkable(goal, 1.2)) return null;
    if (!villageGroundGraph) {
      const coords = [...villageRooms.map(room => room.slice(0, 2)),
        ...villageRoads.flatMap(road => [road.slice(0, 2), road.slice(2, 4)]),
        ...[...villagePillars, ...villageEntries.map(({ x, y }) => [x, y])]
          .flatMap(([x, y]) => [[x - 8, y], [x + 8, y], [x, y - 8], [x, y + 8]])];
      const nodes = [...new Map(coords.map(([x, y]) => [`${x},${y}`, { x, y }])).values()]
        .filter(node => villageWalkable(node, 1.2) && !villageEntries.some(rope => villageInsideRope(node, rope, 1.35)));
      villageGroundGraph = { nodes, links: nodes.map((node, index) => nodes.flatMap((other, next) =>
        next !== index && villageWalkingPassage(node, other) ? [{ next, cost: distance(node, other) }] : [])) };
    }
    const { nodes, links } = villageGroundGraph;
    let paths = villageGoalCosts.get(goal);
    if (!paths || paths.entry !== entry) {
      const remaining = nodes.map((node, index) => ({ node, index,
        cost: villageWalkingPassage(node, goal, entry) ? distance(node, goal) : Infinity }));
      const ordered = [];
      while (remaining.length) {
        remaining.sort((a, b) => a.cost - b.cost);
        const current = remaining.shift();
        if (!Number.isFinite(current.cost)) break;
        ordered.push(current);
        for (const { next, cost } of links[current.index]) {
          const linked = remaining.find(item => item.index === next);
          if (linked) linked.cost = Math.min(linked.cost, current.cost + cost);
        }
      }
      paths = { entry, ordered };
      villageGoalCosts.set(goal, paths);
    }
    let route = null;
    for (const current of paths.ordered) {
      if (current.cost >= (route?.cost ?? Infinity)) break;
      const step = distance(position, current.node);
      if (step > 2 && step + current.cost < (route?.cost ?? Infinity) && villageWalkingPassage(position, current.node)) {
        route = { waypoint: current.node, cost: step + current.cost };
      }
    }
    return route;
  }

  function villageRoute(position, goal, available = []) {
    let best = villageGroundRoute(position, goal);
    for (const ride of villageRides) {
      if (!available.includes(ride.id)) continue;
      // 留一段進站緩衝，優先選能降低總路程時間的滑索，避免為了搭乘折返。
      const rideCost = distance(ride.from, ride.to) * (24 / ride.speed) + 6;
      const costLimit = (best?.cost ?? Infinity) - 4;
      if (distance(position, ride.from) + rideCost + distance(ride.to, goal) >= costLimit) continue;
      const approach = villageGroundRoute(position, ride.from, ride.from);
      const onward = villageGroundRoute(ride.to, goal);
      if (!approach || !onward) continue;
      const cost = approach.cost + rideCost + onward.cost;
      if (cost < costLimit) best = { waypoint: approach.waypoint, ride, cost };
    }
    return best;
  }

  function villageRideProgress(position, { from, to }) {
    const dx = to.x - from.x;
    const dy = to.y - from.y;
    const length = Math.hypot(dx, dy);
    const x = position.x - from.x;
    const y = position.y - from.y;
    const progress = (x * dx + y * dy) / length;
    const deviation = Math.abs(x * dy - y * dx) / length;
    return deviation <= 8 && progress >= 0 && progress <= length + 8 ? progress : null;
  }

  function villageMovement(position, waypoint, entry = null, maxStride = 9) {
    const remaining = distance(position, waypoint);
    const stride = Math.min(maxStride, Math.max(0.7, remaining));
    let choice = [];
    let best = remaining;
    for (const direction of compass) {
      const next = { x: position.x + direction.x * stride, y: position.y + direction.y * stride };
      const after = distance(next, waypoint);
      if (after >= best || !villageWalkingPassage(position, next, entry)) continue;
      choice = direction.keys;
      best = after;
    }
    return choice;
  }

  function minimapEnemyDistance({ width, height, data }, player, mapName, dpr, radius, allowUnknownMap = false) {
    // 小地圖等比例縮放整張地形，四邊留白與標記使用相同的繪圖比例。
    // 無地名時只接受所有已知地圖比例中都會視為近身的怪點。
    const scale = !mapName && allowUnknownMap
      ? Math.min(...Object.keys(minimapWorldSpans).map(name => minimapWorldScale(width, height, name, dpr)))
      : minimapWorldScale(width, height, mapName, dpr);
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

  function isMinimapDropRing({ width, height, data }, point, ratio, kind, requireBackdrop = false) {
    const x = point.x * width;
    const y = point.y * height;
    const color = kind >= 7 ? 6 : kind;
    const checkBackdrop = requireBackdrop || color === 6;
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
        if (checkBackdrop) {
          const at = sample(dx, dy, radius * 0.72);
          if (data[at + 3] >= 125 && Math.max(data[at], data[at + 1], data[at + 2]) < 100) dark += 1;
        }
      }
      // 同色的呼吸外環可能連到本體。以固定半徑的內圈核對，紅圈另確認實心怪物沒有的深色底。
      return rim >= 8 && (!checkBackdrop || dark >= 4);
    });
  }

  function minimapPotionRing({ width, height, data }, left, top, right, bottom, ratio) {
    // 白環外緣可能落在畫布外。由仍可見的一側還原圓心，再核對白線與深色內底。
    const axisCenter = (first, last, extent) => {
      const inset = 4.35 * ratio;
      if (first === 0) return Math.max(0.5, last + 0.5 - inset);
      if (last === extent - 1) return Math.min(extent - 0.5, first + 0.5 + inset);
      return (first + last + 1) / 2;
    };
    const x = axisCenter(left, right, width);
    const y = axisCenter(top, bottom, height);
    const sample = (dx, dy, radius) => {
      const px = Math.floor(x + dx * radius * ratio);
      const py = Math.floor(y + dy * radius * ratio);
      return px >= 0 && px < width && py >= 0 && py < height ? 4 * (py * width + px) : data.length;
    };
    let white = 0;
    let dark = 0;
    for (const [dx, dy] of ringAngles) {
      if ([3.45, 4, 4.55].some(radius => {
        const at = sample(dx, dy, radius);
        return pixelGroup(data[at], data[at + 1], data[at + 2], data[at + 3]) === 1;
      })) white += 1;
      if ([2.55, 3.05].some(radius => {
        const at = sample(dx, dy, radius);
        return data[at + 3] >= 125 && Math.max(data[at], data[at + 1], data[at + 2]) < 100;
      })) dark += 1;
    }
    if (white < 8 || dark < 4) return null;
    // 原生藥瓶的紅、粉或紫色液體位在內圈。只有白線和暗底的空環不列為藥水。
    const liquid = ringAngles.some(([dx, dy]) => [0, 1, 2.1, 2.8].some(radius => {
      const at = sample(dx, dy, radius);
      const r = data[at];
      const g = data[at + 1];
      return data[at + 3] >= 135 && r - g >= 25 && Math.max(r, data[at + 2]) - g >= 52;
    }));
    return liquid ? { x: x / width, y: y / height } : null;
  }

  function playerOutline({ width, height, data }, point, ratio, combat = false) {
    const sample = (dx, dy, radius) => {
      const x = Math.floor(point.x * width + dx * radius * ratio);
      const y = Math.floor(point.y * height + dy * radius * ratio);
      return x >= 0 && x < width && y >= 0 && y < height ? 4 * (y * width + x) : data.length;
    };
    const dark = at => data[at + 3] >= (combat ? 78 : 96) &&
      Math.max(data[at], data[at + 1], data[at + 2]) <= (combat ? 137 : 95);
    // 白點在半像素處可能只有 13 個純白像素。補看實心圓心與 3 CSS px 的黑色描邊。
    const core = ringAngles.filter(([dx, dy]) => {
      const at = sample(dx, dy, 1.15);
      return pixelGroup(data[at], data[at + 1], data[at + 2], data[at + 3]) === 1;
    }).length >= (combat ? 9 : ringAngles.length);
    const radii = combat ? [2.65, 3.1, 3.55, 4.05] : [2.65, 3.1, 3.55];
    return core && ringAngles.filter(([dx, dy]) =>
      radii.some(radius => dark(sample(dx, dy, radius))) && !dark(sample(dx, dy, combat ? 5.15 : 4.45)))
      .length >= (combat ? 8 : 10);
  }

  const playerCoreAngles = Array.from({ length: 16 }, (_, index) => {
    const angle = index * Math.PI / 8;
    return [Math.cos(angle), Math.sin(angle)];
  });
  const playerOutlineRadii = [2.65, 3.1, 3.55, 4.05];
  const nativePlayerMinArea = ratio => (ratio < 1.2 ? 11 : 12.5) * ratio ** 2;

  function nativePlayerCoreEvidence({ width, height, data }, point, ratio, coreRadius, minCoreAlpha = 125) {
    const sample = (dx, dy, radius) => {
      const x = Math.floor(point.x * width + dx * radius * ratio);
      const y = Math.floor(point.y * height + dy * radius * ratio);
      return x >= 0 && x < width && y >= 0 && y < height ? 4 * (y * width + x) : data.length;
    };
    let core = 0;
    let outline = 0;
    let neutralStroke = 0;
    for (const [dx, dy] of playerCoreAngles) {
      const at = sample(dx, dy, coreRadius);
      if (data[at + 3] >= minCoreAlpha && pixelGroup(data[at], data[at + 1], data[at + 2], data[at + 3]) === 1) core += 1;
      let dark = false;
      let neutral = false;
      for (const radius of playerOutlineRadii) {
        const edge = sample(dx, dy, radius);
        const alpha = data[edge + 3];
        const high = Math.max(data[edge], data[edge + 1], data[edge + 2]);
        if (alpha >= 96 && high <= 95) dark = true;
        // 黑描邊覆蓋白線時會變灰，仍不同於掉落圖示一整片的藍黑內底。
        if (alpha >= 24 && high <= 95 && high - Math.min(data[edge], data[edge + 1], data[edge + 2]) <= 7) neutral = true;
        if (dark && neutral) break;
      }
      if (dark) outline += 1;
      if (neutral) neutralStroke += 1;
    }
    return { core, outline, neutralStroke };
  }

  function nativePlayerCore(image, point, ratio, area) {
    // 真正的白點即使壓在掉落圖示上，仍保留較大的白色實心和外圈暗色描邊。
    if (area < nativePlayerMinArea(ratio)) return false;
    const { core, outline, neutralStroke } = nativePlayerCoreEvidence(image, point, ratio, 2);
    // 疊在彩色掉落上時，黑描邊只剩少量中性色。以較大的實心與更完整的暗輪廓交叉確認。
    const visibleStroke = neutralStroke >= 2 ||
      (neutralStroke === 1 && area >= 13 * ratio ** 2 && core >= 10 && outline >= 12);
    return core >= 7 && outline >= 8 && visibleStroke;
  }

  function zakumPlayerCoreConfidence(image, point, ratio, area, { left, top, right, bottom }, playerSize) {
    const minArea = nativePlayerMinArea(ratio);
    if (area < 0.75 * minArea) return '';
    const { core, outline, neutralStroke } = nativePlayerCoreEvidence(image, point, ratio, 1.5, 205);
    if (core < 9 || outline < 8 || neutralStroke < 3) return '';
    const w = right - left + 1;
    const h = bottom - top + 1;
    if (!playerSize || w / h < 0.8 || w / h > 1.25 || core < 12 || outline < 10 || neutralStroke < 5) return 'possible';

    const { width, height, data } = image;
    const minBoxArea = w * h * 0.70;
    if (area >= minArea && area >= minBoxArea) return 'player';
    let coveredArea = area;
    let coveredBoxArea = area;
    const cx = point.x * width;
    const cy = point.y * height;
    // 按亮度計入白色圓邊內外一格的抗鋸齒像素。密度仍使用純白範圍內的像素。
    for (let y = Math.max(0, top - 1); y <= Math.min(height - 1, bottom + 1); y += 1) {
      for (let x = Math.max(0, left - 1); x <= Math.min(width - 1, right + 1); x += 1) {
        const at = 4 * (y * width + x);
        const low = Math.min(data[at], data[at + 1], data[at + 2]);
        const high = Math.max(data[at], data[at + 1], data[at + 2]);
        if (data[at + 3] >= 205 && low >= 128 && low < 218 && high - low <= 12 &&
            Math.hypot(x + 0.5 - cx, y + 0.5 - cy) <= 2.65 * ratio) {
          const coverage = low / 255;
          coveredArea += coverage;
          if (x >= left && x <= right && y >= top && y <= bottom) coveredBoxArea += coverage;
          if (coveredArea >= minArea && coveredBoxArea >= minBoxArea) return 'player';
        }
      }
    }
    return 'possible';
  }

  function smallEnemySupport({ width, height, data }, point) {
    const px = Math.floor(point.x * width);
    const py = Math.floor(point.y * height);
    let samples = 0;
    for (let y = Math.max(0, py - 1); y <= Math.min(height - 1, py + 1); y += 1) {
      for (let x = Math.max(0, px - 1); x <= Math.min(width - 1, px + 1); x += 1) {
        const at = 4 * (y * width + x);
        if (data[at + 3] >= 78 && data[at] >= 246 && data[at + 1] >= 70 && data[at + 1] <= 140 &&
            Math.abs(data[at + 1] - data[at + 2]) <= 2) samples += 1;
      }
    }
    return samples >= 4;
  }

  function occludedElite({ width, height, data }, seed, scale) {
    const px = seed % width;
    const py = Math.floor(seed / width);
    const reach = Math.ceil(6 * scale);
    let ally = false;
    let amber = 0;
    let outer = 0;
    let left = width;
    let right = 0;
    let top = height;
    let bottom = 0;
    let sumX = 0;
    let sumY = 0;
    for (let y = Math.max(0, py - reach); y <= Math.min(height - 1, py + reach); y += 1) {
      for (let x = Math.max(0, px - reach); x <= Math.min(width - 1, px + reach); x += 1) {
        const distance = Math.hypot(x - px, y - py) / scale;
        if (distance > 6) continue;
        const at = 4 * (y * width + x);
        const r = data[at];
        const g = data[at + 1];
        const b = data[at + 2];
        const a = data[at + 3];
        if (teammatePixel(r, g, b, a)) ally = true;
        if (a < 112 || r < 104 || r - b < 55 || (g - b) < 0.36 * (r - b) || (g - b) > 0.64 * (r - b)) continue;
        if (distance > 3.1) {
          outer += 1;
          continue;
        }
        amber += 1;
        left = Math.min(left, x);
        right = Math.max(right, x);
        top = Math.min(top, y);
        bottom = Math.max(bottom, y);
        sumX += x + 0.5;
        sumY += y + 0.5;
      }
    }
    // 只補認被隊友壓住的橙色實心殘部。細長、跨出原半徑的同色環形仍然排除。
    const size = Math.max(2, Math.floor(2.2 * scale));
    if (!ally || amber < Math.max(5, Math.floor(4 * scale ** 2)) || outer > 2 * scale ||
        right - left + 1 < size || bottom - top + 1 < size) return null;
    return { x: sumX / amber / width, y: sumY / amber / height };
  }

  function teammatePixel(r, g, b, a) {
    return a >= 200 && ((r === 95 && g === 240 && b === 216) || (r === 154 && g === 164 && b === 174));
  }

  function commonShadow(r, g, b, a) {
    return a >= 95 && r >= 140 && g >= 39 && g >= r * 0.26 && g <= r * 0.43 && Math.abs(g - b) <= 3;
  }

  function occludedCommon({ width, height, data }, seed, scale) {
    const px = seed % width;
    const py = Math.floor(seed / width);
    const reach = Math.ceil(7 * scale);
    let ally = false;
    let count = 0;
    let outer = 0;
    let sumX = 0;
    let sumY = 0;
    let left = width;
    let right = 0;
    let top = height;
    let bottom = 0;
    for (let y = Math.max(0, py - reach); y <= Math.min(height - 1, py + reach); y += 1) {
      for (let x = Math.max(0, px - reach); x <= Math.min(width - 1, px + reach); x += 1) {
        const radius = Math.hypot(x - px, y - py) / scale;
        if (radius > 7) continue;
        const at = 4 * (y * width + x);
        const r = data[at];
        const g = data[at + 1];
        const b = data[at + 2];
        const a = data[at + 3];
        if (radius <= 5.6 && teammatePixel(r, g, b, a)) ally = true;
        if (radius > 2.6) {
          if (a >= 80 && r >= 142 && g <= r * 0.47 && Math.abs(g - b) <= 4) outer += 1;
          continue;
        }
        if (!commonShadow(r, g, b, a)) continue;
        count += 1;
        sumX += x + 0.5;
        sumY += y + 0.5;
        left = Math.min(left, x);
        right = Math.max(right, x);
        top = Math.min(top, y);
        bottom = Math.max(bottom, y);
      }
    }
    // 普通怪被隊友描邊蓋住時，仍須有多個方向的紅色實心殘部，且附近沒有較大的紅環。
    if (!ally || count < Math.max(3, Math.floor(2.6 * scale ** 2)) || outer > Math.floor(scale) ||
        left === right || top === bottom || Math.max(right - left, bottom - top) > 3.5 * scale) return null;
    return { x: sumX / count / width, y: sumY / count / height };
  }

  function addCombatEnemy(enemies, marker, kind, width, height, scale, partial = false) {
    const index = enemies.findIndex(enemy => enemy.kind === kind &&
      Math.hypot((enemy.x - marker.x) * width, (enemy.y - marker.y) * height) <= 2.7 * scale);
    if (index < 0) enemies.push({ ...marker, boss: kind === 7, kind });
    else if (!partial) enemies[index] = { ...marker, boss: kind === 7, kind };
  }

  function coveredZakumBoss({ width, height, data }, projection, player, ratio, reference) {
    const center = projection.toMinimap(reference);
    const bx = center.x * width;
    const by = center.y * height;
    const px = player.x * width;
    const py = player.y * height;
    if (Math.hypot(px - bx, py - by) > 6.6 * ratio) return null;

    const reach = Math.ceil(7 * ratio);
    const cx = Math.floor(bx);
    const cy = Math.floor(by);
    const pureRed = at => data[at + 3] === 255 && data[at] === 255 && data[at + 1] === 59 && data[at + 2] === 59;
    let core = 0;
    let sumX = 0;
    let sumY = 0;
    let outside = 0;
    let square = false;
    for (let y = Math.max(0, cy - reach); y < Math.min(height, cy + reach + 1); y += 1) {
      for (let x = Math.max(0, cx - reach); x < Math.min(width, cx + reach + 1); x += 1) {
        const radius = Math.hypot(x + 0.5 - bx, y + 0.5 - by) / ratio;
        const at = 4 * (y * width + x);
        if (radius > 4.25 && radius <= 7 && data[at + 3] >= 138 && data[at] >= 215 &&
            data[at + 1] < 100 && Math.abs(data[at + 1] - data[at + 2]) <= 2) outside += 1;
        if (radius > 3.55 || !pureRed(at)) continue;
        core += 1;
        sumX += x + 0.5;
        sumY += y + 0.5;
        if (x + 1 < width && y + 1 < height && pureRed(at + 4) && pureRed(at + 4 * width) &&
            pureRed(at + 4 * (width + 1))) square = true;
      }
    }
    // 已核對首領位置的殘部須有成塊的紅色核心，外側只要仍像裝備環就不接近。
    if (!square || core < Math.max(4, Math.floor(3 * ratio ** 2)) || outside >= Math.max(4, 3 * ratio ** 2)) return null;
    const x = sumX / core;
    const y = sumY / core;
    const offset = Math.min(0.65 * ratio, Math.hypot(px - x, py - y) * 0.18);
    const angle = Math.atan2(py - y, px - x);
    return { x: (x + Math.cos(angle) * offset) / width, y: (y + Math.sin(angle) * offset) / height,
      boss: true, kind: 7, obscured: true };
  }

  function analyzeMinimap(image, previous = { x: 0.5, y: 0.5 }, pixelRatio = 1, inspectNest = true,
    aquaPhase = undefined, work = {}, strictPlayer = false, gameMarkers = false, future = false, combat = false,
    confirmedTemple = false, confirmedVillage = false, patrolPlayer = false) {
    const { width, height, data } = image;
    const size = width * height;
    if (work.groups?.length !== size) {
      work.groups = new Uint8Array(size);
      work.stack = new Int32Array(size);
    }
    const { groups, stack } = work;
    const aquatic = aquaPhase !== undefined;
    const zakumPlayerCore = combat === 'zakum';
    const raidPlayerCore = (zakumPlayerCore || combat === 'pinkbean' || combat === 'horntail') &&
      previous === null && gameMarkers && strictPlayer;
    const scale = aquatic || gameMarkers || future || combat ? pixelRatio : Math.min(width, height) / 132;
    const playerMinSize = gameMarkers ? Math.max(2, Math.floor(3.5 * pixelRatio)) : 2;
    const playerMaxSize = strictPlayer ? Math.ceil(pixelRatio * 6 + 1) : scale * 8;
    const lootMaxSize = (gameMarkers ? 22 : 15) * scale;
    const bosses = [];
    const enemies = [];
    let signature = 2166136261;
    for (let i = 0; i < groups.length; i += 1) {
      const j = i * 4;
      const r = data[j];
      const g = data[j + 1];
      const b = data[j + 2];
      const a = data[j + 3];
      let kind = 0;
      if (combat) signature = Math.imul(signature ^ (r | g << 8 | b << 16 | a << 24), 16777619);
      if (combat) {
        if (a === 255 && r === 255) {
          if (g === 59 && b === 59) kind = 7;
          else if (g === 74 && b === 74) kind = 8;
          else if (g === 154 && b === 46) kind = 9;
        }
      } else if ((aquatic || future || confirmedVillage) && a >= 205 && r >= 246 && Math.abs(g - b) <= 2) {
        if (g >= 57 && g <= 60) kind = 7;
        else if (aquatic && g >= 72 && g <= 75) kind = 8;
      }
      if (combat && !kind && commonShadow(r, g, b, a) && a >= 170) kind = 10;
      groups[i] = kind || (combat ? Number(pixelGroup(r, g, b, a) === 1) : pixelGroup(r, g, b, a));
    }

    const players = [];
    const nativePlayerCores = new Set();
    const whiteFragments = [];
    let uncertainZakumPlayer = false;
    const loot = [];
    const potions = [];
    const pixelDistance = (a, b) => Math.hypot((a.x - b.x) * width, (a.y - b.y) * height);
    const addMarker = (markers, point) => {
      if (!gameMarkers || markers.every(marker => pixelDistance(point, marker) > 2 * scale)) markers.push(point);
    };
    const addDrop = (center, nestOrange, kind) => {
      if (!nestOrange || !isDragonNestRing(image, center, pixelRatio)) {
        addMarker(loot, confirmedVillage && kind === 6 ? { ...center, red: true } : center);
      }
    };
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
      if (!combat && gameMarkers && kind === 1 && Math.min(w, h) >= 4 * scale && Math.max(w, h) <= 10 * scale + 1) {
        const potion = minimapPotionRing(image, left, top, right, bottom, scale);
        if (potion) {
          addMarker(potions, potion);
          continue;
        }
      }
      // 神殿的相機框疊上淺色地形會形成白色亮塊，仍低於玩家點的實心圓心不透明度。
      const centerAlpha = data[middle + 3];
      if (kind === 1 && (!(confirmedTemple || confirmedVillage) || centerAlpha >= 205) &&
          (!strictPlayer || pixelGroup(data[middle], data[middle + 1], data[middle + 2], centerAlpha) === 1)) {
        const playerSize = round && w >= playerMinSize && h >= playerMinSize && w <= playerMaxSize && h <= playerMaxSize;
        const accepted = combat ? density >= 0.50 && playerOutline(image, point, pixelRatio, true) :
          density >= (strictPlayer ? 0.60 : 0.47) ||
            ((future || confirmedTemple || confirmedVillage) && strictPlayer && gameMarkers && density >= 0.50 && playerOutline(image, point, pixelRatio));
        // 掉落圖示的暗底可能遮住白點外緣。用實心與原生黑描邊補認，仍檢查候選是否唯一。
        const overlappingRaidCore = raidPlayerCore && !accepted && playerSize && density >= 0.70 &&
          w / h >= 0.8 && w / h <= 1.25 && nativePlayerCore(image, point, pixelRatio, length);
        const solidNative = gameMarkers && !combat && playerSize && density >= 0.50 &&
          nativePlayerCore(image, point, pixelRatio, length);
        if (solidNative) nativePlayerCores.add(point);
        const playerMatch = playerSize && (accepted || overlappingRaidCore) && (!zakumPlayerCore || centerAlpha >= 205);
        const zakumCore = raidPlayerCore && zakumPlayerCore && !playerMatch && centerAlpha >= 205 && round &&
          Math.max(w, h) <= playerMaxSize
          ? zakumPlayerCoreConfidence(image, point, pixelRatio, length, { left, top, right, bottom }, playerSize) : '';
        if (zakumCore === 'possible') uncertainZakumPlayer = true;
        if (playerMatch || zakumCore === 'player') {
          players.push(point);
        } else if (gameMarkers && density >= 0.50 && Math.min(w, h) >= Math.max(2, Math.floor(1.75 * pixelRatio)) &&
            Math.max(w, h) >= playerMinSize && Math.max(w, h) <= playerMaxSize) {
          whiteFragments.push(point);
        }
      }
      if (combat) {
        const red = data[middle + 1];
        const blue = data[middle + 2];
        const solidCenter = data[middle + 3] === 255 && data[middle] === 255;
        // 普通怪只用實色像素定色塊，放寬中心取樣以涵蓋抗鋸齒落在中心格的情況。
        const common = kind === 8 && data[middle + 3] >= 242 && data[middle] >= 247 &&
          red >= 71 && red <= 78 && Math.abs(red - blue) <= 2 && Math.max(w, h) <= 5 * scale &&
          ((round && density >= 0.48 && length >= 3) || smallEnemySupport(image, point));
        const boss = kind === 7 && solidCenter && red === 59 && blue === 59 && round && density >= 0.49 &&
          Math.min(w, h) >= Math.floor(3.5 * scale) && Math.max(w, h) <= 11 * scale;
        const elite = kind === 9 && solidCenter && red === 154 && blue === 46 && round && density >= 0.49 &&
          length >= 3 && Math.max(w, h) <= 7 * scale;
        if (common || boss || elite) addCombatEnemy(enemies, point, kind, width, height, scale);
        else if (kind === 9 && Math.max(w, h) <= 6 * scale) {
          const partial = occludedElite(image, stack[0], scale);
          if (partial) addCombatEnemy(enemies, partial, kind, width, height, scale, true);
        } else if (kind === 10 && Math.max(w, h) <= 4 * scale) {
          const partial = occludedCommon(image, stack[0], scale);
          if (partial) addCombatEnemy(enemies, partial, 8, width, height, scale, true);
        }
        continue;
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
      if (kind <= 1 || (kind >= 7 && !aquaticLootRing) || density < 0.14 || density > 0.75 ||
          w < scale * 4 || h < scale * 4 || length < 9 || left === 0 || top === 0 || right === width - 1 || bottom === height - 1) continue;
      if (round && w <= lootMaxSize && h <= lootMaxSize && (!gameMarkers || isMinimapDropRing(image, point, scale, kind))) {
        addDrop(point, nestOrange, kind);
      } else if (gameMarkers && Math.max(w, h) > 1.55 * Math.min(w, h) &&
          Math.min(w, h) >= 8 * scale && Math.max(w, h) <= 32 * scale) {
        // 兩個相鄰同色環可能合成一塊。兩側都能核對到內環、深色底才取分開的圓心。
        const offset = Math.abs(w - h) / 2;
        const dx = w > h ? offset / width : 0;
        const dy = h > w ? offset / height : 0;
        const centers = [{ x: point.x - dx, y: point.y - dy }, { x: point.x + dx, y: point.y + dy }];
        if (centers.every(center => isMinimapDropRing(image, center, scale, kind, true))) {
          for (const center of centers) addDrop(center, nestOrange, kind);
        }
      }
    }
    const aqua = aquaPhase && aquaProjection(width, height, pixelRatio);
    const aquaBossAt = phase => bosses.find(point => distance(aqua.toChart(point), aquaBossPositions[phase]) <= 9) ?? null;
    const result = { loot, potions, ...(aquatic ? { boss: aqua ? aquaBossAt(aquaPhase) : null } : {}),
      ...(aquaPhase === 'prerequisite' ? { finalBoss: aquaBossAt('final') } : {}),
      ...(future || confirmedVillage ? { bosses } : {}), ...(combat ? { enemies, signature } : {}) };
    const nearMarker = (point, lootRadius, potionRadius) => loot.some(drop => pixelDistance(drop, point) <= lootRadius * scale) ||
      potions.some(potion => pixelDistance(potion, point) <= potionRadius * scale);
    // 固定中心回程沒有掉落環時，仍接受具實心與暗色描邊的半像素白點。
    if (patrolPlayer || loot.length || potions.length) for (const point of nativePlayerCores) {
      if (!players.includes(point)) players.push(point);
    }
    const couldBePlayer = point => !gameMarkers || combat || nativePlayerCores.has(point) || !nearMarker(point, 4.4, 2.1);
    const playerCandidates = players.filter(couldBePlayer);
    // 另一個仍有實心及暗描邊的炎魔白點，即使較遠或不夠完整，也不能把較明確的一個當成本人。
    if (uncertainZakumPlayer || nativePlayerCores.size > 1) return { ...result, player: null };
    // 兩個實心白點接近時，後繪製的深色描邊可以遮掉其中一部分。
    if (playerCandidates.length === 1 && whiteFragments.some(point =>
      point !== playerCandidates[0] && pixelDistance(point, playerCandidates[0]) <= 7 * pixelRatio && couldBePlayer(point))) {
      return { ...result, player: null };
    }
    if (previous === null) {
      const single = playerCandidates.length === 1 ? playerCandidates[0] : null;
      return { ...result, player: single && confirmedVillage ? villagePlayerCenter(image, single, pixelRatio) : single };
    }
    playerCandidates.sort((a, b) => distance(a, previous) - distance(b, previous));
    const player = playerCandidates[0];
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

  function futureMovement(position, destination, blocked = '') {
    if (!destination) return [];
    const remaining = distance(position, destination);
    const step = Math.min(6, Math.max(3, remaining));
    let closest = remaining;
    let keys = [];
    let fallback = null;
    let fallbackDistance = remaining;
    for (const direction of compass) {
      if (direction.keys.join(' ') === blocked) continue;
      const to = { x: position.x + direction.x * step, y: position.y + direction.y * step };
      const after = distance(to, destination);
      if (!futurePassage(position, to)) continue;
      if (after < fallbackDistance) {
        fallbackDistance = after;
        fallback = direction.keys;
      }
      if (after < closest && futurePassage(to, destination)) {
        closest = after;
        keys = direction.keys;
      }
    }
    return keys.length ? keys : fallback ?? [];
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

  const api = Object.freeze({ profile, jobs, maps, difficulties, skillSuggestions, clean, skillName, skillNames, skillPlan,
    recommendations, recommendedPlan, matchesRecommendedPlan, skippedSkills,
    openingKeys, openingSkills, legacyThirdOpening, removalName, retainedSkills, isMapButton, isSelectedMap, isResultMap,
    cardRaidTitle, identifyCardRaid, raidSkillJobs, dropBonus, quality, isTalentActivationLevel, isNewTalent, isSkillLevel, chooseCard, chooseRemoval, cardAction, healthPercent, analyzeMinimap, minimapEnemyDistance, minimapWorldScale, movement, avoidWarning, distance, inPatrolArea,
    iceFieldName, iceCenter, iceFieldProjection, terraceFieldName, terraceFieldProjection,
    aquaBossPositions, aquaAttackRadius, aquaBossPhase, aquaProjection, aquaPassage, aquaBossWaypoint, aquaBossMovement,
    templeOpeningRoute, templeArrivalRadius, templeProjection, templeMinimapMatches, templeOpeningMovement, templeOpeningPassage,
    templeBosses, templeBossPhase, templeBossRoute, templePickupArea, templeLastGuard, templeFinalStop, templeBeyondFinalGate,
    shaolinWave, zakumWave, challengeProgress, challengeProjection, challengeTerrainMatches, challengePassage, challengeObjective, challengeMovement,
    coveredZakumBoss, pinkBeanCue, pinkBeanObjective, pinkBeanMinimapSignals, horntailCue, horntailRoom, horntailObjective, horntailBossObjective,
    horntailPoints, horntailPoint, horntailGatePoint, horntailGateWaypoint, horntailRoomName: room => horntailRooms[room]?.name,
    zakumPoints, zakumPoint, zakumNorthObjective, zakumRecordedObjective,
    futureProjection, futureMinimapMatches, futureVaultMarkers, futureVaults, futureFinale, futureBattleNotice, futureBossLabel,
    futurePassage, futureWaypoint, futureMovement,
    villageName, villageSites, villageProjection, villageMinimapMatches, villagePointerPhase, villageBossPhase,
    villageMarkerPhases, villageAvailableRopes, villageWalkable, villagePassage, villageWalkingPassage, villageGroundRoute,
    villageInsideRope, villageRoute, villageRideProgress, villageMovement });
  if (typeof module === 'object') module.exports = api;
  else globalThis.TuohuangRules = api;
})();
