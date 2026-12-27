(() => {
  'use strict';

  const { profile, jobs, maps, difficulties, clean, skillNames, skillPlan, skillSuggestions,
    openingKeys, openingSkills, legacyThirdOpening, removalName, retainedSkills } = globalThis.TuohuangRules;
  const { saleCeiling, saleCeilings } = globalThis.TuohuangMerchant;
  const storageKey = 'tuohuang-farm-settings';
  const presetKey = 'tuohuang-farm-preset-v1';
  const rebootMap = '冒險者修練場3';
  const movementModes = Object.freeze({
    patrol: '一般走位',
    'stationary-pickup': '原地站樁拾取',
    'stationary-no-pickup': '站樁不拾取',
  });

  function load() {
    try {
      return JSON.parse(localStorage.getItem(storageKey));
    } catch {
      return null;
    }
  }

  function mount(panel, report, signal) {
    const field = id => panel.getElementById(id);
    const fields = field('settings-fields');
    const mode = field('farm-mode');
    const challengeBattle = () => mode.value === 'challenge-battle';
    const sale = field('farm-sale-ceiling');
    const checkCommission = field('farm-check-commission');
    const movement = field('farm-movement');
    const templeChase = field('farm-temple-chase');
    const autoResume = field('farm-auto-resume');
    const continueWhenUnfocused = field('farm-unfocused');
    const job = field('farm-job');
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
    let migrationPaused = migratedChallenge || initial.challengeResumePaused === true;
    let preferences = initial;
    let plan;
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

    function applyPreset() {
      const missing = [];
      movement.value = 'stationary-pickup';
      continueWhenUnfocused.checked = true;
      const changes = { movement: movement.value, stationary: true, continueWhenUnfocused: true };
      const current = load() ?? preferences;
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

    function showPlan() {
      plan = skillPlan(job.value, preferences.plans?.[job.value]);
      jobChangeHint.hidden = !['機甲戰神', '精靈遊俠'].includes(job.value);
      showSkills();
    }

    function showSummary() {
      const summary = panel.getElementById('farm-summary');
      const detail = panel.getElementById('farm-summary-detail');
      if (challengeBattle()) {
        summary.textContent = `${job.value} · 少林寺／炎魔`;
        detail.textContent = '自動戰鬥';
        return;
      }
      const reboot = mode.value === 'reboot';
      summary.textContent = `${job.value} · ${map.value} · ${clean(difficulty.value) || '目前難度'}`;
      detail.textContent = `${reboot ? '刷 R 戒 · ' : ''}${movementModes[movement.value]} · ${checkCommission.checked ? '檢查委託' : '略過委託'} · 出售${saleCeilings[saleCeiling(sale.value)]}`;
    }

    function saveRunOptions() {
      if (mode.value === 'normal') normalMap = map.value;
      save({ job: job.value, map: normalMap, difficulty: clean(difficulty.value), mode: mode.value,
        saleCeiling: saleCeiling(sale.value), movement: movement.value, stationary: movement.value !== 'patrol',
        continueWhenUnfocused: continueWhenUnfocused.checked, checkCommission: checkCommission.checked });
      showSummary();
    }

    function showRunMap() {
      const reboot = mode.value === 'reboot';
      map.value = reboot ? rebootMap : normalMap;
      map.disabled = reboot || challengeBattle();
      saveRunOptions();
    }

    job.replaceChildren(...jobs.map(name => new Option(name, name)));
    map.replaceChildren(...maps.map(stage => new Option(stage.name, stage.name)));
    job.value = jobs.includes(initial.job) ? initial.job : profile.job;
    mode.value = migratedChallenge ? 'challenge-battle' :
      ['normal', 'reboot', 'challenge-battle'].includes(initial.mode) ? initial.mode : 'normal';
    if (migratedChallenge) save({ mode: mode.value, challengeResumePaused: true });
    sale.replaceChildren(...Object.entries(saleCeilings).map(([value, name]) => new Option(name, value)));
    sale.value = saleCeiling(initial.saleCeiling);
    checkCommission.checked = initial.checkCommission !== false;
    movement.replaceChildren(...Object.entries(movementModes).map(([value, name]) => new Option(name, value)));
    movement.value = Object.hasOwn(movementModes, initial.movement) ? initial.movement :
      (initial.stationary === true ? 'stationary-pickup' : 'patrol');
    templeChase.checked = initial.templeChase !== false;
    continueWhenUnfocused.checked = initial.continueWhenUnfocused !== false;
    syncAutoResume();
    const savedDifficulty = typeof initial.difficulty === 'string' ? clean(initial.difficulty) : profile.difficulty;
    setOptions(difficulty, skillNames([...difficulties, savedDifficulty]), savedDifficulty, '使用遊戲目前難度');
    showPlan();
    showRunMap();

    job.addEventListener('change', () => {
      preferences = load() ?? preferences;
      custom.value = '';
      showPlan();
      saveRunOptions();
    });
    map.addEventListener('change', saveRunOptions);
    difficulty.addEventListener('change', saveRunOptions);
    mode.addEventListener('change', () => {
      showRunMap();
      syncAutoResume();
    });
    sale.addEventListener('change', saveRunOptions);
    checkCommission.addEventListener('change', saveRunOptions);
    movement.addEventListener('change', saveRunOptions);
    templeChase.addEventListener('change', () => save({ templeChase: templeChase.checked }));
    continueWhenUnfocused.addEventListener('change', saveRunOptions);
    autoResume.addEventListener('change', () => {
      if (preset.autoResume) savePreset({ autoResume: false });
      if (challengeBattle()) migrationPaused = false;
      save(challengeBattle() ? { autoResume: autoResume.checked, challengeResumePaused: false } : { autoResume: autoResume.checked });
    });
    window.addEventListener('storage', event => {
      if (autoResume.isConnected && event.storageArea === localStorage && (event.key === storageKey || event.key === null)) {
        syncAutoResume();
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
      autoResume: () => autoResume.checked,
      applyPreset,
      restorePreset,
      savePresetMinimap: minimap => savePreset({ minimap }),
      retiredMode: !migratedChallenge && initial.mode !== undefined && initial.mode !== mode.value,
      runTiming: { mode: initial.runTimingMode, minutes: initial.runTimingMinutes },
      saveRunTiming: (mode, minutes) => save({ runTimingMode: mode, runTimingMinutes: minutes }),
      getConfig(observedJob = job.value) {
        const reboot = mode.value === 'reboot';
        return { job: observedJob, map: maps.find(stage => stage.name === (reboot ? rebootMap : map.value)),
          difficulty: clean(difficulty.value), reboot, saleCeiling: saleCeiling(sale.value),
          stationary: movement.value !== 'patrol', noPickup: movement.value === 'stationary-no-pickup',
          templeChase: templeChase.checked,
          continueWhenUnfocused: continueWhenUnfocused.checked, checkCommission: checkCommission.checked,
          plan: observedJob === job.value ? plan : skillPlan(observedJob, (load() ?? preferences).plans?.[observedJob]) };
      },
      lock(locked) {
        if (fields.disabled !== locked) fields.disabled = locked;
      },
      remember,
    };
  }

  globalThis.TuohuangSettings = Object.freeze({ mount });
})();
