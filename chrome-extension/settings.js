(() => {
  'use strict';

  const { profile, jobs, maps, difficulties, clean, skillNames, skillPlan, skillSuggestions,
    openingKeys, openingSkills, legacyThirdOpening, removalName, retainedSkills,
    recommendations, recommendedPlan, matchesRecommendedPlan, horntailPoints, horntailPoint } = globalThis.TuohuangRules;
  const { saleCeiling, saleCeilings, requiresRingAudit } = globalThis.TuohuangMerchant;
  const { campMode, commissionMode } = globalThis.TuohuangCommission;
  const storageKey = 'tuohuang-farm-settings';
  const presetKey = 'tuohuang-farm-preset-v1';
  const horntailPointPrefix = 'tuohuang-horntail-point-v1:';
  const rebootMap = '冒險者修練場3';
  const movementModes = Object.freeze({
    patrol: '固定中心走位',
    'stationary-pickup': '原地站樁拾取',
    'stationary-no-pickup': '站樁不拾取',
  });
  function savedMovement(saved, job) {
    const mode = saved.movementByJob?.[job] ?? saved.movementByJob?.shared ?? saved.movement;
    if (Object.hasOwn(movementModes, mode)) return mode;
    return saved.stationary === true ? 'stationary-pickup' : 'patrol';
  }

  function parseSettings(value) {
    try {
      return JSON.parse(value);
    } catch {
      return null;
    }
  }

  function load() {
    try {
      return parseSettings(localStorage.getItem(storageKey));
    } catch {
      return null;
    }
  }

  function readHorntailPoint(id) {
    const raw = localStorage.getItem(horntailPointPrefix + id);
    if (!raw || raw.length > 120) return null;
    try {
      const value = JSON.parse(raw);
      return value?.version === 1 ? horntailPoint(id, value) : null;
    } catch {
      return null;
    }
  }

  function loadHorntailPoints() {
    const points = {};
    try {
      for (const id of Object.keys(horntailPoints)) {
        const point = readHorntailPoint(id);
        if (point) points[id] = point;
      }
      return points;
    } catch {
      return null;
    }
  }

  function saveHorntailPoint(id, position) {
    const point = horntailPoint(id, position);
    if (!point) return null;
    try {
      // 每個點使用獨立的儲存鍵，不覆寫另一個分頁保存的其他點。
      const replaced = Boolean(readHorntailPoint(id));
      localStorage.setItem(horntailPointPrefix + id, JSON.stringify({ version: 1, ...point }));
      return { replaced };
    } catch {
      return null;
    }
  }

  function restoreHorntailPoint(id) {
    if (!Object.hasOwn(horntailPoints, id)) return false;
    try {
      localStorage.removeItem(horntailPointPrefix + id);
      return true;
    } catch {
      return false;
    }
  }

  function mount(panel, report, signal, onModeChange) {
    const field = id => panel.getElementById(id);
    const fields = field('settings-fields');
    const mode = field('farm-mode');
    const raidCards = () => mode.value === 'raid-cards';
    const pinkBeanBattle = () => mode.value === 'pinkbean-battle';
    const dragonBattle = () => mode.value === 'dragon-battle';
    const zakumBattle = () => mode.value === 'zakum-battle';
    const raidPlanModes = ['raid-cards', 'pinkbean-battle', 'dragon-battle', 'zakum-battle'];
    const raidPlanMode = () => raidPlanModes.includes(mode.value);
    const challengeBattle = () => mode.value === 'challenge-battle' || raidPlanMode();
    const sale = field('farm-sale-ceiling');
    const saleHelp = field('farm-sale-help');
    const checkCommission = field('farm-check-commission');
    const movement = field('farm-movement');
    const templeChase = field('farm-temple-chase');
    const autoResume = field('farm-auto-resume');
    const soloRounds = field('farm-solo-rounds');
    const continueWhenUnfocused = field('farm-unfocused');
    const job = field('farm-job');
    const jobLabel = field('farm-job-label');
    const jobChangeHint = field('farm-job-change-hint');
    const map = field('farm-map');
    const difficulty = field('farm-difficulty');
    const openers = ['farm-opening', 'farm-opening-second', 'farm-opening-third', 'farm-opening-fourth'].map(field);
    const openingMigration = field('farm-opening-migration');
    const custom = field('farm-custom-skill');
    const recommendation = field('farm-recommendation');
    const buildName = field('farm-build-name');
    const buildStyle = field('farm-build-style');
    const buildPreview = field('farm-build-preview');
    const applyBuild = field('farm-apply-build');
    const restoreBuild = field('farm-restore-build');
    let previousBuild = null;
    const lists = [
      { key: 'skills', name: '優先技能', id: 'farm-priority' },
      { key: 'removeSkills', name: '自動移除優先', id: 'farm-removal' },
    ].map(list => ({ ...list, rows: field(list.id), add: field(list.id + '-add'), summary: field(list.id + '-summary') }));
    const initial = load() ?? {};
    const migratedChallenge = initial.mode === 'raid-skills';
    const migratedHorntail = ['horntail-battle', 'horntail-cards'].includes(initial.mode);
    let migrationPaused = migratedChallenge || initial.challengeResumePaused === true;
    let preferences = initial;
    let commissionSaveFailed = false;
    let plan;
    let regularJob = jobs.includes(initial.job) ? initial.job : profile.job;
    const raidPlanJob = () => jobs.includes(preferences.raidPlanJob) ? preferences.raidPlanJob : regularJob;
    let normalMap = maps.some(stage => stage.name === initial.map) ? initial.map : profile.map;
    let presetTab = null;
    const preset = { autoResume: false, minimap: null };

    function save(changes, announceFailure = true) {
      preferences = { ...(load() ?? preferences), ...changes };
      try {
        localStorage.setItem(storageKey, JSON.stringify(preferences));
        return true;
      } catch {
        if (announceFailure) report('瀏覽器無法儲存設定，本頁仍可使用。');
        return false;
      }
    }

    function syncAutoResume() {
      const saved = load() ?? preferences;
      autoResume.checked = !(challengeBattle() && (migrationPaused || saved.challengeResumePaused === true)) &&
        (preset.autoResume || saved.autoResume !== false);
    }

    const currentCommissionMode = () => commissionSaveFailed ? 'off' : commissionMode(load()?.commissionMode);

    function savePreset(changes) {
      Object.assign(preset, changes);
      if (presetTab === null) return false;
      try {
        if (preset.autoResume || preset.minimap) {
          sessionStorage.setItem(presetKey, JSON.stringify({ ...preset, tab: presetTab, path: location.pathname }));
        } else sessionStorage.removeItem(presetKey);
        return true;
      } catch {
        return false;
      }
    }

    function restorePreset(tab, restoring) {
      presetTab = tab;
      try {
        const saved = sessionStorage.getItem(presetKey);
        const state = JSON.parse(saved);
        if (restoring && tab !== null && state?.tab === tab && state.path === location.pathname) {
          preset.autoResume = state.autoResume === true;
          preset.minimap = ['waiting', 'battle'].includes(state.minimap) ? state.minimap : null;
        } else if (saved) sessionStorage.removeItem(presetKey);
      } catch {
        // 本頁仍可使用設定，重載後依全站偏好。
      }
      syncAutoResume();
      return preset.minimap;
    }

    function movementUpdate(current, value, personal = false) {
      const update = { movement: value, stationary: value !== 'patrol' };
      const byJob = current.movementByJob;
      // 只有明確套用過推薦的職業使用獨立走位；其餘保留原本的共用設定。
      if (personal || byJob) {
        const key = personal || Object.hasOwn(byJob, job.value) ? job.value : 'shared';
        update.movementByJob = { shared: savedMovement(current, 'shared'), ...byJob, [key]: value };
      }
      return update;
    }

    function applyPreset() {
      const missing = [];
      movement.value = 'stationary-pickup';
      continueWhenUnfocused.checked = true;
      const current = load() ?? preferences;
      const changes = { ...movementUpdate(current, movement.value), continueWhenUnfocused: true };
      if (Object.entries(changes).some(([key, value]) => current[key] !== value) && !save(changes, false)) {
        missing.push('走位與失焦設定儲存');
      }
      if (current.autoResume === false && !savePreset({ autoResume: true })) missing.push('自動接續重載保留');
      syncAutoResume();
      forgetBuildUndo();
      showSummary();
      return missing;
    }

    function setOptions(select, names, value, emptyLabel, unavailable = () => '') {
      const options = names.map(name => {
        const reason = unavailable(name);
        const option = new Option(reason ? `${name}（${reason}）` : name, name);
        option.disabled = Boolean(reason);
        return option;
      });
      select.replaceChildren(new Option(emptyLabel, ''), ...options);
      select.value = value;
    }

    function savePlan(changes, options) {
      const current = load() ?? preferences;
      const legacyNames = skillNames(current.plans?.[job.value]?.premiumSkills);
      plan = skillPlan(job.value, { ...plan, ...changes });
      if (!options) forgetBuildUndo();
      const update = { ...options, plans: { ...current.plans, [job.value]: plan } };
      if (legacyNames.length) {
        const previous = Array.isArray(current.seen?.[job.value]) ? current.seen[job.value] : [];
        update.seen = { ...current.seen, [job.value]: skillNames([...previous, ...legacyNames]) };
      }
      const saved = save(update);
      showSkills();
      showRaidHelp();
      return saved;
    }

    function showList(list, names) {
      const selected = plan[list.key];
      const removing = list.key === 'removeSkills';
      const candidates = removing ? skillNames(names.map(removalName)) : names;
      const excluded = removing ? retainedSkills(plan).map(removalName) : [];
      const unavailable = name => {
        if (selected.includes(name)) return '已在此清單';
        if (excluded.includes(name)) return '已設為保留';
        return '';
      };
      list.summary.textContent = `${list.name}（${selected.length}）`;
      setOptions(list.add, candidates, '', candidates.some(name => !unavailable(name))
        ? '選擇要加入的技能' : '目前無可加入的技能', unavailable);
      list.add.disabled = !candidates.length;
      list.rows.replaceChildren(...selected.map((name, index) => {
        const row = document.createElement('div');
        row.className = 'skill-row';
        const choice = document.createElement('select');
        choice.setAttribute('aria-label', `${list.name}第 ${index + 1} 順位`);
        setOptions(choice, candidates, name, '移除這個順位', skill => skill === name ? '' : unavailable(skill));
        function update(next, focusIndex) {
          savePlan({ [list.key]: next });
          const target = list.rows.children[focusIndex]?.querySelector('select') ?? list.add;
          target.focus();
        }
        choice.addEventListener('change', () => {
          const next = [...selected];
          next[index] = choice.value;
          update(next.filter(Boolean), index);
        });
        row.append(choice);
        for (const { offset, symbol, operation } of [
          { offset: -1, symbol: '↑', operation: '上移' }, { offset: 1, symbol: '↓', operation: '下移' },
        ]) {
          const move = document.createElement('button');
          const destination = index + offset;
          move.type = 'button';
          move.textContent = symbol;
          move.setAttribute('aria-label', `${operation}${list.name}「${name}」`);
          move.disabled = destination < 0 || destination >= selected.length;
          move.addEventListener('click', () => {
            const next = [...selected];
            [next[index], next[destination]] = [next[destination], next[index]];
            update(next, destination);
          });
          row.append(move);
        }
        return row;
      }));
    }

    function showSkills() {
      const learned = preferences.seen?.[job.value];
      const available = skillNames([
        ...(skillSuggestions[job.value] ?? []), ...(Array.isArray(learned) ? learned : []),
        ...(recommendations[job.value] ?? []).flatMap(build => [...build.openers, ...build.skills, ...build.removeSkills]),
        ...skillNames(preferences.plans?.[job.value]?.premiumSkills), ...openingSkills(plan), ...plan.skills, ...plan.removeSkills,
      ]);
      const openingOptions = skillNames(available.map(removalName));
      for (const [index, choice] of openers.entries()) {
        setOptions(choice, openingOptions, plan[openingKeys[index]], '未設定', name => {
          const occupied = openingKeys.findIndex(key => plan[key] === name);
          return occupied >= 0 && occupied !== index ? `已選為第 ${occupied + 1} 順位` : '';
        });
      }
      openingMigration.hidden = !plan.thirdOpening || legacyThirdOpening(preferences.plans?.[job.value]) !== plan.thirdOpening;
      for (const list of lists) showList(list, available);
    }

    function selectedBuild() {
      const choices = recommendations[job.value];
      return choices?.length === 1 ? choices[0] : choices?.find(build => build.name === buildStyle.value);
    }

    function previewBuild() {
      const build = selectedBuild();
      if (!build) return;
      const walking = raidCards() ? '自行走位' : challengeBattle() ? '保留專用走位' : movementModes[build.movement];
      const matches = (challengeBattle() || movement.value === build.movement) && matchesRecommendedPlan(job.value, plan, build);
      applyBuild.title = `替換四格起手、優先技能、自動移除${challengeBattle() ? '' : '及走位'}。不會開場。`;
      const skipped = build.skipSkills ? ` · 略過 ${build.skipSkills.join('、')}` : '';
      buildPreview.textContent = `${matches ? '使用中' : '預覽'} · ${walking} · 移除 ${build.removeSkills.join('、')}${skipped}\n${build.openers.join(' → ')}`;
    }

    function forgetBuildUndo() {
      previousBuild = null;
      restoreBuild.hidden = true;
      previewBuild();
    }

    function showRaidHelp() {
      const help = field('farm-raid-help');
      field('farm-solo-series').hidden = !(pinkBeanBattle() || dragonBattle() || zakumBattle());
      field('farm-solo-series-help').textContent = (zakumBattle() ?
        '在單人炎魔房選好難度，再按「開始」。每場核對同一難度及倍率。' : '在單人普通房按「開始」。') +
        '實際進場算一場，勝敗都計。助手會選首個可選的通關寶箱並按「收下」，只用免費場次。';
      help.hidden = !raidPlanMode();
      if (pinkBeanBattle()) {
        help.textContent = '進場前可在單人普通皮卡啾房按助手「開始」打指定場次。在遊戲按「一個人挑戰」或場中確認後，可接續本場戰鬥。';
      } else if (dragonBattle()) {
        const fallback = job.value === '拳霸' && !preferences.plans?.拳霸 ? '拳霸未設定配法時，暫用「巨彈打王」。' : '';
        help.textContent = '進場前可在單人普通龍王房按助手「開始」打指定場次。在遊戲按「一個人挑戰」或場中確認後，可接續本場戰鬥。' + fallback;
      } else if (zakumBattle()) {
        help.textContent = '連打請在已有難度及倍率的單人炎魔房按助手「開始」。直接接手炎魔走位可使用「少林寺／炎魔自動戰鬥」。';
      } else if (raidCards()) {
        const detail = job.value !== '拳霸' ? '依本場職業選卡。' : preferences.plans?.拳霸 ?
          '沿用已儲存的拳霸配法。' : '拳霸單人普通龍王未設定配法時，暫用「巨彈打王」。';
        help.textContent = `手動進場，自行走位。${detail}`;
      }
    }

    function showPlan() {
      plan = skillPlan(job.value, preferences.plans?.[job.value]);
      showRaidHelp();
      jobChangeHint.hidden = !['機甲戰神', '精靈遊俠', '煉獄巫師'].includes(job.value);
      const choices = recommendations[job.value];
      recommendation.hidden = !choices;
      if (choices) {
        buildName.hidden = choices.length > 1;
        buildStyle.hidden = choices.length === 1;
        buildName.textContent = choices[0].name;
        if (!buildStyle.hidden) {
          buildStyle.replaceChildren(...choices.map(build => new Option(build.name, build.name)));
          buildStyle.value = choices.find(build => build.name === preferences.buccaneerStyle)?.name ?? choices[0].name;
        }
      }
      forgetBuildUndo();
      showSkills();
    }

    buildStyle.addEventListener('change', previewBuild);
    applyBuild.addEventListener('click', event => {
      const build = selectedBuild();
      if (!event.isTrusted || fields.disabled || !build) return;
      const current = load() ?? preferences;
      if (previousBuild?.applied !== build) {
        previousBuild = { applied: build, plan: current.plans?.[job.value], movement: movement.value,
          movementByJob: current.movementByJob, buccaneerStyle: current.buccaneerStyle };
      }
      const options = challengeBattle() ? {} : movementUpdate(current, build.movement, true);
      if (!challengeBattle()) movement.value = build.movement;
      if (job.value === '拳霸') options.buccaneerStyle = build.name;
      const saved = savePlan(recommendedPlan(job.value, build), options);
      previousBuild.savedPlan = saved ? JSON.stringify(plan) : null;
      previousBuild.savedStyle = preferences.buccaneerStyle;
      showSummary();
      restoreBuild.hidden = false;
      const walking = raidCards() ? '自行走位' : challengeBattle() ? '保留專用走位' : movementModes[movement.value];
      const skipped = build.skipSkills ? ` · 略過 ${build.skipSkills.join('、')}` : '';
      buildPreview.textContent = `${saved ? '已套用' : '僅本頁套用，儲存失敗'} · ${build.name} · ${walking}${skipped}`;
    });

    restoreBuild.addEventListener('click', event => {
      if (!event.isTrusted || fields.disabled || !previousBuild) return;
      const current = load() ?? preferences;
      const before = previousBuild;
      if (raidPlanMode() && before.savedPlan && (JSON.stringify(current.plans?.[job.value]) !== before.savedPlan ||
          (job.value === '拳霸' && current.buccaneerStyle !== before.savedStyle))) {
        preferences = current;
        showPlan();
        showSummary();
        return;
      }
      if (!challengeBattle()) movement.value = before.movement;
      const options = challengeBattle() ? {} : { movement: before.movement, stationary: before.movement !== 'patrol',
        movementByJob: before.movementByJob };
      if (job.value === '拳霸') options.buccaneerStyle = before.buccaneerStyle;
      const saved = save({ ...options, plans: { ...current.plans, [job.value]: before.plan } });
      showPlan();
      showSummary();
      buildPreview.textContent = saved ? '已還原套用前設定。' : '僅本頁還原，儲存失敗。';
    });

    function showSummary() {
      const summary = panel.getElementById('farm-summary');
      const detail = panel.getElementById('farm-summary-detail');
      if (raidCards()) {
        summary.textContent = `${job.value} · 炎魔／龍王／皮卡啾`;
        detail.textContent = '自動選卡 · 手動進場、走位及領獎';
        return;
      }
      if (challengeBattle()) {
        summary.textContent = `${job.value} · ${pinkBeanBattle() ? '普通皮卡啾' : dragonBattle() ? '普通龍王' :
          zakumBattle() ? '單人炎魔' : '少林寺／炎魔'}`;
        detail.textContent = '自動戰鬥';
        return;
      }
      const reboot = mode.value === 'reboot';
      const ceiling = saleCeiling(sale.value);
      summary.textContent = `${job.value} · ${map.value} · ${clean(difficulty.value) || '目前難度'}`;
      detail.textContent = `${reboot ? '刷 R 戒 · ' : ''}${movementModes[movement.value]} · ${checkCommission.checked ? '檢查委託 · ' : ''}出售${saleCeilings[ceiling]}`;
      const auditRings = requiresRingAudit({ reboot, saleCeiling: ceiling }, checkCommission.checked);
      saleHelp.textContent = checkCommission.checked ? `回營交付委託後，${auditRings ? '先鎖 R 戒，再' : ''}到摩根出售背包裝備。` :
        reboot ? '先鎖 R 戒，再到摩根出售背包裝備。' :
        `從結算出售本場裝備。${ceiling === 'gold' ? '包含未上鎖的金色 R 戒。' : ''}`;
    }

    function saveRunOptions(event) {
      if (raidPlanMode()) {
        if (event?.target === continueWhenUnfocused) save({ continueWhenUnfocused: continueWhenUnfocused.checked });
        showSummary();
        return;
      }
      if (mode.value === 'normal') normalMap = map.value;
      regularJob = job.value;
      save({ job: regularJob, map: normalMap, difficulty: clean(difficulty.value), mode: mode.value,
        saleCeiling: saleCeiling(sale.value), movement: movement.value, stationary: movement.value !== 'patrol',
        continueWhenUnfocused: continueWhenUnfocused.checked });
      showSummary();
    }

    function showDifficulty() {
      const saved = typeof preferences.difficulty === 'string' ? clean(preferences.difficulty) : profile.difficulty;
      setOptions(difficulty, skillNames([...difficulties, saved]), saved, '使用遊戲目前難度');
    }

    function showRunMap(keepFarmOptions = false) {
      const reboot = mode.value === 'reboot';
      const editingRaid = raidPlanMode();
      const preserve = keepFarmOptions || editingRaid;
      if (preserve) {
        preferences = load() ?? preferences;
        regularJob = jobs.includes(preferences.job) ? preferences.job : profile.job;
        normalMap = maps.some(stage => stage.name === preferences.map) ? preferences.map : profile.map;
        sale.value = saleCeiling(preferences.saleCeiling);
        showDifficulty();
      }
      jobLabel.textContent = editingRaid ? '配法職業' : '掛機職業';
      job.value = editingRaid ? raidPlanJob() : regularJob;
      movement.value = savedMovement(preferences, regularJob);
      map.value = reboot ? rebootMap : normalMap;
      map.disabled = reboot || challengeBattle();
      if (preserve) {
        save({ mode: mode.value });
        showSummary();
      } else saveRunOptions();
    }

    job.replaceChildren(...jobs.map(name => new Option(name, name)));
    map.replaceChildren(...maps.map(stage => new Option(stage.name, stage.name)));
    mode.value = migratedChallenge ? 'challenge-battle' : migratedHorntail ? 'raid-cards' :
      ['normal', 'reboot', 'challenge-battle', ...raidPlanModes].includes(initial.mode) ? initial.mode : 'normal';
    let shownMode = mode.value;
    if (migratedChallenge) save({ mode: mode.value, challengeResumePaused: true });
    sale.replaceChildren(...Object.entries(saleCeilings).map(([value, name]) => new Option(name, value)));
    sale.value = saleCeiling(initial.saleCeiling);
    checkCommission.checked = commissionMode(initial.commissionMode) === campMode;
    movement.replaceChildren(...Object.entries(movementModes).map(([value, name]) => new Option(name, value)));
    templeChase.checked = initial.templeChase !== false;
    continueWhenUnfocused.checked = initial.continueWhenUnfocused !== false;
    const normalizeSoloRounds = value => Number.isFinite(value) ? Math.min(20, Math.max(1, Math.trunc(value))) : 1;
    soloRounds.value = normalizeSoloRounds(initial.soloRounds);
    syncAutoResume();
    showDifficulty();
    showRunMap();
    showPlan();

    job.addEventListener('change', () => {
      preferences = load() ?? preferences;
      if (!jobs.includes(job.value)) {
        job.value = raidPlanMode() ? raidPlanJob() : regularJob;
        return;
      }
      custom.value = '';
      if (raidPlanMode()) {
        save({ raidPlanJob: job.value });
        showPlan();
        showSummary();
        return;
      }
      movement.value = savedMovement(preferences, job.value);
      showPlan();
      saveRunOptions();
    });
    map.addEventListener('change', saveRunOptions);
    difficulty.addEventListener('change', saveRunOptions);
    mode.addEventListener('change', () => {
      const before = shownMode;
      shownMode = mode.value;
      if (shownMode !== before) onModeChange();
      custom.value = '';
      showRunMap(raidPlanModes.includes(before));
      showPlan();
      syncAutoResume();
    });
    sale.addEventListener('change', saveRunOptions);
    checkCommission.addEventListener('change', event => {
      if (event.isTrusted && !fields.disabled) {
        commissionSaveFailed = !save({ commissionMode: checkCommission.checked ? campMode : 'off' }, false);
        if (commissionSaveFailed) report('無法儲存拓荒委託設定，本頁已停用委託。', true);
      }
      checkCommission.checked = currentCommissionMode() === campMode;
      showSummary();
    });
    movement.addEventListener('change', () => {
      if (raidPlanMode()) return;
      save(movementUpdate(load() ?? preferences, movement.value));
      forgetBuildUndo();
      showSummary();
    });
    templeChase.addEventListener('change', () => save({ templeChase: templeChase.checked }));
    continueWhenUnfocused.addEventListener('change', saveRunOptions);
    soloRounds.addEventListener('change', () => {
      const rounds = normalizeSoloRounds(soloRounds.valueAsNumber);
      soloRounds.value = rounds;
      save({ soloRounds: rounds });
    });
    autoResume.addEventListener('change', () => {
      if (preset.autoResume) savePreset({ autoResume: false });
      if (challengeBattle()) migrationPaused = false;
      save(challengeBattle() ? { autoResume: autoResume.checked, challengeResumePaused: false } : { autoResume: autoResume.checked });
    });
    window.addEventListener('storage', event => {
      if (autoResume.isConnected && event.storageArea === localStorage && (event.key === storageKey || event.key === null)) {
        if (event.key === null || parseSettings(event.oldValue)?.mode !== parseSettings(event.newValue)?.mode) onModeChange();
        if (raidPlanMode()) {
          preferences = load() ?? preferences;
          showPlan();
        } else if (previousBuild) forgetBuildUndo();
        syncAutoResume();
        checkCommission.checked = currentCommissionMode() === campMode;
        showRaidHelp();
        showSummary();
      }
    }, { signal });
    for (const [index, choice] of openers.entries()) {
      choice.addEventListener('change', () => savePlan({ [openingKeys[index]]: choice.value }));
    }
    for (const { add, key } of lists) add.addEventListener('change', () => {
      if (add.value) savePlan({ [key]: [...plan[key], add.value] });
    });
    field('farm-add-custom').addEventListener('click', () => {
      const name = clean(custom.value);
      if (!name) return;
      remember(job.value, [name]);
      custom.value = '';
    });
    field('farm-import-talents').addEventListener('click', () => {
      const talent = document.querySelector('[role=dialog][aria-label="技能天賦"]');
      if (!talent?.checkVisibility({ visibilityProperty: true, opacityProperty: true })) {
        return report('請先打開遊戲的「天賦」畫面。');
      }
      const title = clean(talent.querySelector('.u2-stage')?.innerText.split('\n')[0] ?? '');
      if (title.replace(/^技能天賦\s*/u, '') !== job.value) {
        return report(`請先在遊戲切換至「${job.value}」再讀取天賦。`);
      }
      const names = skillNames([...talent.querySelectorAll('button.u2t-sk .lb, button.u2t-nd .lb, button.u2t-nd .side')].map(label => {
        const name = label.cloneNode(true);
        name.querySelectorAll('.u2t-kd,.u2t-chip,.new').forEach(decoration => decoration.remove());
        return name.textContent;
      }));
      if (!names.length) return report('這個天賦畫面沒有可讀取的技能名稱。');
      remember(job.value, names);
      report(`已讀取「${job.value}」${names.length} 個技能名稱。`);
    });

    function remember(jobName, names) {
      const seen = (load() ?? preferences).seen ?? {};
      const previous = Array.isArray(seen[jobName]) ? seen[jobName] : [];
      const combined = skillNames([...previous, ...names]);
      if (combined.length === previous.length && combined.every((name, index) => name === previous[index])) return;
      save({ seen: { ...seen, [jobName]: combined } });
      if (job.value === jobName) showSkills();
    }

    return {
      challengeBattle,
      raidCards,
      pinkBeanBattle,
      dragonBattle,
      zakumBattle,
      raidPlanMode,
      loadHorntailPoints,
      saveHorntailPoint,
      restoreHorntailPoint,
      isHorntailPointStorage: key => key === null || key.startsWith(horntailPointPrefix),
      displayedRaidJob: () => raidPlanMode() && jobs.includes(job.value) ? job.value : undefined,
      autoResume: () => autoResume.checked,
      soloRounds: () => normalizeSoloRounds(soloRounds.valueAsNumber),
      commissionMode: currentCommissionMode,
      applyPreset,
      restorePreset,
      savePresetMinimap: minimap => savePreset({ minimap }),
      retiredMode: !migratedChallenge && !migratedHorntail && initial.mode !== undefined && initial.mode !== mode.value,
      runTiming: { mode: initial.runTimingMode, minutes: initial.runTimingMinutes },
      saveRunTiming: (mode, minutes) => save({ runTimingMode: mode, runTimingMinutes: minutes }),
      getConfig(observedJob = raidPlanMode() ? regularJob : job.value, dragon = false) {
        const reboot = mode.value === 'reboot';
        const other = raidPlanMode() || observedJob !== job.value ? load() ?? preferences : null;
        const walking = other?.movementByJob ? savedMovement(other, observedJob) : movement.value;
        return { job: observedJob, map: maps.find(stage => stage.name === (reboot ? rebootMap : map.value)),
          difficulty: clean(difficulty.value), reboot, saleCeiling: saleCeiling(sale.value),
          commissionMode: currentCommissionMode(),
          stationary: walking !== 'patrol', noPickup: walking === 'stationary-no-pickup',
          templeChase: templeChase.checked,
          continueWhenUnfocused: continueWhenUnfocused.checked,
          plan: dragon && (raidCards() || dragonBattle()) && observedJob === '拳霸' && !(other ?? preferences).plans?.拳霸 ? recommendedPlan('拳霸', recommendations.拳霸[0]) :
            other ? skillPlan(observedJob, other.plans?.[observedJob]) : plan };
      },
      lock(locked) {
        if (fields.disabled !== locked) fields.disabled = locked;
        if (soloRounds.disabled !== locked) soloRounds.disabled = locked;
      },
      remember,
    };
  }

  globalThis.TuohuangSettings = Object.freeze({ mount });
})();
