(() => {
  'use strict';

  const { profile, jobs, maps, difficulties, clean, skillNames, skillPlan, skillSuggestions,
    openingKeys, openingSkills, legacyThirdOpening, removalName, retainedSkills,
    recommendations, recommendedPlan, horntailPoints, horntailPoint, zakumPoints, zakumPoint } = globalThis.TuohuangRules;
  const { saleCeiling, saleCeilings, requiresRingAudit } = globalThis.TuohuangMerchant;
  const { campMode, commissionMode } = globalThis.TuohuangCommission;
  const storageKey = 'tuohuang-farm-settings';
  const presetKey = 'tuohuang-farm-preset-v1';
  const raidPointStores = {
    horntail: { prefix: 'tuohuang-horntail-point-v1:', points: horntailPoints, validate: horntailPoint },
    zakum: { prefix: 'tuohuang-zakum-point-v1:', points: zakumPoints, validate: zakumPoint },
  };
  const rebootMap = '冒險者修練場3';
  const soloRaidByMode = Object.freeze({ 'dragon-battle': 'horntail', 'pinkbean-battle': 'pinkbean', 'zakum-battle': 'zakum' });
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

  function readRaidPoint({ prefix, validate }, id) {
    const raw = localStorage.getItem(prefix + id);
    if (!raw || raw.length > 120) return null;
    try {
      const value = JSON.parse(raw);
      return value?.version === 1 ? validate(id, value) : null;
    } catch {
      return null;
    }
  }

  function loadRaidPoints(raid) {
    const store = raidPointStores[raid];
    const points = {};
    try {
      for (const id of Object.keys(store.points)) {
        const point = readRaidPoint(store, id);
        if (point) points[id] = point;
      }
      return points;
    } catch {
      return null;
    }
  }

  function saveRaidPoint(raid, id, position) {
    const store = raidPointStores[raid];
    const point = store.validate(id, position);
    if (!point) return null;
    try {
      // 每個點使用獨立的儲存鍵，不覆寫另一個分頁保存的其他點。
      const replaced = Boolean(readRaidPoint(store, id));
      localStorage.setItem(store.prefix + id, JSON.stringify({ version: 1, ...point }));
      return { replaced };
    } catch {
      return null;
    }
  }

  function restoreRaidPoint(raid, id) {
    const { prefix, points } = raidPointStores[raid];
    if (!Object.hasOwn(points, id)) return false;
    try {
      localStorage.removeItem(prefix + id);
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
    const zakumCoordinates = field('farm-zakum-use-coordinates');
    const soloDifficultyGroup = field('farm-solo-difficulty');
    const soloDifficultyOptions = [...soloDifficultyGroup.querySelectorAll('input[type="radio"]')];
    const soloDifficultyClear = field('farm-solo-difficulty-clear');
    const soloDifficultyHelp = field('farm-solo-difficulty-help');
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
    const lists = [
      { key: 'skills', name: '優先技能', id: 'farm-priority' },
      { key: 'removeSkills', name: '自動移除優先', id: 'farm-removal' },
    ].map(list => ({ ...list, rows: field(list.id), add: field(list.id + '-add'), summary: field(list.id + '-summary') }));
    const initial = load() ?? {};
    const migratedChallenge = initial.mode === 'raid-skills';
    const migratedHorntail = ['horntail-battle', 'horntail-cards'].includes(initial.mode);
    let migrationPaused = migratedChallenge || initial.challengeResumePaused === true;
    let preferences = initial;
    const unsavedSoloDifficulty = new Map();
    let batchSoloDifficulty;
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

    const useZakumCoordinates = () => (load() ?? preferences).zakumUseCoordinates === true;

    const soloSettingsRaid = () => soloRaidByMode[mode.value];

    function soloDifficulty() {
      const raid = soloSettingsRaid();
      const saved = raid && (unsavedSoloDifficulty.get(raid) ?? load()?.soloDifficultyByRaid?.[raid]);
      return difficulties.includes(saved) ? saved : '';
    }

    const panelSoloDifficulty = () => batchSoloDifficulty ?? soloDifficulty();
    function updateSoloDifficultyControl() {
      const target = panelSoloDifficulty();
      for (const option of soloDifficultyOptions) option.checked = option.value === target;
      soloDifficultyClear.disabled = !target;
      if (batchSoloDifficulty !== undefined) {
        soloDifficultyHelp.textContent = target ? `本批固定使用「${target}」。` :
          zakumBattle() ? '本批沿用出發時的房間難度。' : '本批沿用普通難度。';
        return;
      }
      soloDifficultyHelp.textContent = unsavedSoloDifficulty.has(soloSettingsRaid()) ?
        '設定儲存失敗，本頁已套用，重載可能恢復舊值。' :
        target ? '在標示「一個人挑戰」的房間按助手「開始」才會切換。' :
          zakumBattle() ? '未指定，沿用房間難度。' : '未指定，沿用普通難度。';
    }

    function saveSoloDifficulty(target) {
      const raid = soloSettingsRaid();
      if (!raid) return;
      const current = load() ?? preferences;
      const byRaid = { ...current.soloDifficultyByRaid };
      if (target) byRaid[raid] = target;
      else delete byRaid[raid];
      if (save({ soloDifficultyByRaid: byRaid }, false)) unsavedSoloDifficulty.delete(raid);
      else unsavedSoloDifficulty.set(raid, target);
      refreshSoloDifficulty();
    }

    function refreshSoloDifficulty() {
      showRaidHelp();
      showSummary();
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

    function movementUpdate(current, value) {
      const update = { movement: value, stationary: value !== 'patrol' };
      const byJob = current.movementByJob;
      // 既有職業走位各自更新，其餘職業沿用共用設定。
      if (byJob) {
        const key = Object.hasOwn(byJob, job.value) ? job.value : 'shared';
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

    function savePlan(changes) {
      const current = load() ?? preferences;
      const legacyNames = skillNames(current.plans?.[job.value]?.premiumSkills);
      plan = skillPlan(job.value, { ...plan, ...changes });
      const update = { plans: { ...current.plans, [job.value]: plan } };
      if (legacyNames.length) {
        const previous = Array.isArray(current.seen?.[job.value]) ? current.seen[job.value] : [];
        update.seen = { ...current.seen, [job.value]: skillNames([...previous, ...legacyNames]) };
      }
      save(update);
      showSkills();
      showRaidHelp();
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
      // 保留既有配法包含的可手動選擇技能。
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

    function showRaidHelp() {
      const help = field('farm-raid-help');
      const target = panelSoloDifficulty();
      field('farm-solo-series').hidden = !soloSettingsRaid();
      updateSoloDifficultyControl();
      field('farm-solo-series-help').textContent = (target ? `按助手「開始」後，整批使用${target}。` : zakumBattle() ?
        '每場核對出發時的難度及倍率。' : '未指定時批次打普通難度。') +
        '實際進場算一場，勝敗都計。助手會選首個可選的通關寶箱並按「收下」，只用免費場次。';
      help.hidden = !raidPlanMode();
      if (soloSettingsRaid()) {
        const fallback = dragonBattle() && job.value === '拳霸' && !preferences.plans?.拳霸 ? '拳霸未設定配法時，暫用「巨彈打王」。' : '';
        const selection = target ? `指定難度為${target}。` : '';
        help.textContent = selection + '遊戲「出發」標示「一個人挑戰」時，可按助手「開始」連打。其他情況請自行按遊戲「出發」，助手只接續本場戰鬥。' + fallback;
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
      showSkills();
    }

    function showSummary() {
      const summary = panel.getElementById('farm-summary');
      const detail = panel.getElementById('farm-summary-detail');
      if (raidCards()) {
        summary.textContent = `${job.value} · 炎魔／龍王／皮卡啾`;
        detail.textContent = '自動選卡 · 手動進場、走位及領獎';
        return;
      }
      if (challengeBattle()) {
        if (soloSettingsRaid()) {
          const target = panelSoloDifficulty();
          const raid = pinkBeanBattle() ? '皮卡啾' : dragonBattle() ? '龍王' : '炎魔';
          const name = target ? `單人${raid} · ${target}` : zakumBattle() ? '單人炎魔' : `普通${raid}`;
          summary.textContent = `配法 ${job.value} · ${name}`;
          detail.textContent = '自動戰鬥 · 當場職業以狀態為準';
          return;
        }
        summary.textContent = `${job.value} · 少林寺／炎魔`;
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
    zakumCoordinates.checked = useZakumCoordinates();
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
      showSummary();
    });
    templeChase.addEventListener('change', () => save({ templeChase: templeChase.checked }));
    continueWhenUnfocused.addEventListener('change', saveRunOptions);
    soloDifficultyGroup.addEventListener('change', event => {
      if (event.isTrusted && !soloDifficultyGroup.disabled && soloDifficultyOptions.includes(event.target) && event.target.checked) {
        saveSoloDifficulty(event.target.value);
      } else updateSoloDifficultyControl();
    });
    soloDifficultyClear.addEventListener('click', event => {
      if (event.isTrusted && !soloDifficultyGroup.disabled) saveSoloDifficulty('');
    });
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
    zakumCoordinates.addEventListener('change', event => {
      if (event.isTrusted && !zakumCoordinates.disabled && zakumBattle()) {
        save({ zakumUseCoordinates: zakumCoordinates.checked });
      }
      zakumCoordinates.checked = useZakumCoordinates();
    }, { signal });
    window.addEventListener('storage', event => {
      if (autoResume.isConnected && event.storageArea === localStorage && (event.key === storageKey || event.key === null)) {
        if (event.key === null || parseSettings(event.oldValue)?.mode !== parseSettings(event.newValue)?.mode) onModeChange();
        if (raidPlanMode()) {
          preferences = load() ?? preferences;
          showPlan();
        }
        syncAutoResume();
        zakumCoordinates.checked = useZakumCoordinates();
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
      useZakumCoordinates,
      raidPlanMode,
      loadRaidPoints,
      saveRaidPoint,
      restoreRaidPoint,
      isRaidPointStorage: (raid, key) => key === null || key.startsWith(raidPointStores[raid].prefix),
      displayedRaidJob: () => raidPlanMode() && jobs.includes(job.value) ? job.value : undefined,
      autoResume: () => autoResume.checked,
      soloDifficulty,
      displayedSoloDifficulty: () => soloDifficultyOptions.find(option => option.checked)?.value ?? '',
      refreshSoloDifficulty,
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
      lock(locked, soloTarget) {
        if (fields.disabled !== locked) fields.disabled = locked;
        if (zakumCoordinates.disabled !== locked) zakumCoordinates.disabled = locked;
        if (soloRounds.disabled !== locked) soloRounds.disabled = locked;
        if (soloDifficultyGroup.disabled !== locked) soloDifficultyGroup.disabled = locked;
        if (batchSoloDifficulty !== soloTarget) {
          batchSoloDifficulty = soloTarget;
          refreshSoloDifficulty();
        }
      },
      remember,
    };
  }

  globalThis.TuohuangSettings = Object.freeze({ mount });
})();
