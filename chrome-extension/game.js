(() => {
  'use strict';

  const rules = globalThis.TuohuangRules;
  const merchant = globalThis.TuohuangMerchant;
  const commission = globalThis.TuohuangCommission;
  const magnet = globalThis.TuohuangMagnet;
  const zakum = globalThis.TuohuangZakum;
  if (!rules || !merchant || !commission || !magnet || !zakum || !globalThis.TuohuangSettings) return;
  const runtime = globalThis.chrome?.runtime;
  if (runtime?.id && (location.origin !== 'https://tuohuang.app' || !location.pathname.startsWith('/game/'))) return;
  const version = runtime?.getManifest?.()?.version ?? 'fixture';
  const previous = document.getElementById('tuohuang-farm-controls');
  const handoff = previous?.dataset.lifecycle === '1';
  if (previous?.dataset.version === version) {
    if (!handoff) return;
    delete previous.dataset.alive;
    previous.dispatchEvent(new Event('tuohuang-farm-ping'));
    if (previous.dataset.alive === '1') return;
  }
  if (handoff) previous.dispatchEvent(new Event('tuohuang-farm-unload'));
  else previous?.shadowRoot?.getElementById('stop')?.click();
  previous?.remove();
  const { clean, distance } = rules;

  const host = document.createElement('div');
  host.id = 'tuohuang-farm-controls';
  host.dataset.version = version;
  host.dataset.lifecycle = '1';
  const panel = host.attachShadow({ mode: 'open' });
  panel.innerHTML = `
    <style>
      :host { position: fixed; z-index: 2147483646; left: 12px; bottom: 12px; }
      .control { color: #f6f1e5; background: #162121; border: 1px solid #576e65;
        box-shadow: 0 5px 20px #0006; border-radius: 8px; width: min(300px, calc(100vw - 24px));
        font: 13px/1.5 'Microsoft JhengHei', system-ui, sans-serif; }
      summary { cursor: pointer; font-weight: 700; padding: 7px 10px; }
      section { padding: 0 10px 8px; }
      p { margin: 4px 0 8px; overflow-wrap: anywhere; }
      footer { display: flex; align-items: center; gap: 5px; }
      .auto-resume { display: flex; align-items: center; gap: 7px; margin-top: 7px; }
      .auto-resume input { margin: 0; }
      input, select, button { font: inherit; color: inherit; background: #283e39; border: 1px solid #6c9483;
        border-radius: 4px; padding: 3px 5px; }
      input[type=number] { width: 38px; }
      #farm-run-hours { width: 52px; }
      .run-timing { display: flex; align-items: center; gap: 5px; margin-bottom: 6px; }
      .config { margin-top: 8px; border-top: 1px solid #576e65; }
      .config summary { padding-left: 0; }
      .config-scroll { max-height: min(49vh, 410px); overflow: auto; }
      .config-scroll:has(#update-result:not([hidden])) { overflow-anchor: none; }
      fieldset { display: grid; gap: 8px; margin: 0; padding: 2px 3px 6px 0; border: 0; min-width: 0; }
      fieldset label { display: grid; gap: 3px; }
      fieldset input, fieldset select { box-sizing: border-box; width: 100%; min-width: 0; }
      fieldset .toggle { display: flex; align-items: center; gap: 7px; }
      fieldset .toggle input { width: auto; margin: 0; }
      .paired { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
      .skill-add { display: grid; grid-template-columns: minmax(0, 1fr) auto; align-items: end; gap: 5px; }
      .skill-order { display: grid; gap: 5px; margin-bottom: 5px; }
      .skill-row { display: grid; grid-template-columns: minmax(0, 1fr) auto auto; gap: 4px; }
      button { cursor: pointer; }
      button:disabled { cursor: default; opacity: .55; }
      :is(button, input, select, summary):focus-visible { outline: 2px solid #ffd185; }
    </style>
    <details class="control" open>
      <summary id="farm-summary">刷圖助手</summary>
      <section aria-label="刷圖控制">
        <p role="status" aria-live="polite">營地可開始，副本中可接續本場。</p>
        <p id="farm-commission" hidden></p>
        <div class="run-timing">
          <label for="farm-run-timing">執行方式</label>
          <select id="farm-run-timing">
            <option value="rounds">依場次</option>
            <option value="time">依掛網時間</option>
          </select>
        </div>
        <footer>
          <label id="farm-round-field">場次 <input id="round-limit" type="number" min="1" max="20" value="1" inputmode="numeric"></label>
          <label id="farm-time-field" hidden>掛網時間（小時） <input id="farm-run-hours" type="number" min="0.25" max="12" step="any" value="1" inputmode="decimal"></label>
          <button type="button" id="start">開始</button>
          <button type="button" id="stop" disabled>停止 F8</button>
        </footer>
        <p id="farm-remaining-time" hidden></p>
        <label class="auto-resume"><input type="checkbox" id="farm-auto-resume">自動接續本場</label>
        <details class="config">
          <summary>職業、技能與關卡</summary>
          <div class="config-scroll">
            <fieldset id="settings-fields" aria-label="掛機設定">
              <label>刷圖模式<select id="farm-mode">
                <option value="normal">一般刷圖</option>
                <option value="reboot">刷 Reboot 戒指</option>
                <option value="zakum">單人炎魔</option>
              </select></label>
              <label>出售品階上限<select id="farm-sale-ceiling"></select></label>
              <label>走位模式<select id="farm-movement"></select></label>
              <label class="toggle"><input type="checkbox" id="farm-unfocused">遊戲畫面可見時，失焦繼續刷圖</label>
              <div class="paired">
                <label>掛機職業<select id="farm-job"></select></label>
                <label>關卡<select id="farm-map"></select></label>
              </div>
              <p>先在遊戲切好職業。技能依職業儲存。</p>
              <label>難度<select id="farm-difficulty"></select></label>
              <div class="paired">
                <label>起手優先技能 1<select id="farm-opening"></select></label>
                <label>起手優先技能 2<select id="farm-opening-second"></select></label>
              </div>
              <label>備選技能<select id="farm-fallback"></select></label>
              <details>
                <summary id="farm-priority-summary">優先技能</summary>
                <div id="farm-priority" class="skill-order"></div>
                <label>加入優先技能<select id="farm-priority-add"></select></label>
              </details>
              <details>
                <summary id="farm-premium-summary">紅橙優先</summary>
                <div id="farm-premium" class="skill-order"></div>
                <label>加入紅橙優先技能<select id="farm-premium-add"></select></label>
              </details>
              <details>
                <summary id="farm-removal-summary">自動移除優先</summary>
                <div id="farm-removal" class="skill-order"></div>
                <label>加入優先移除技能<select id="farm-removal-add"></select></label>
              </details>
              <details>
                <summary>補充技能清單</summary>
                <button type="button" id="farm-import-talents">讀取遊戲天賦</button>
                <div class="skill-add">
                  <label>遊戲內的技能名稱<input id="farm-custom-skill" maxlength="60"></label>
                  <button type="button" id="farm-add-custom">加入清單</button>
                </div>
              </details>
            </fieldset>
            <div id="farm-update" hidden>
              <button type="button" id="check-for-update">檢查並下載更新</button>
              <p id="update-result" aria-live="polite" hidden></p>
            </div>
          </div>
        </details>
      </section>
    </details>`;
  document.body.append(host);

  const status = panel.querySelector('[role=status]');
  const idleStatus = status.textContent;
  const saleReviewStatus = '請核對背包與本次販售結果，再關閉商店。';
  const merchantScreen = '.u2-scr-shop[aria-label="摩根 的商店"]';
  const bulkSaleScreen = '.u2-scr-bulk';
  const saleReturnTimeout = '販售流程後無法確認已返回獵人營地，刷圖已停止。';
  const commissionStatus = panel.getElementById('farm-commission');
  const limit = panel.getElementById('round-limit');
  const timingMode = panel.getElementById('farm-run-timing');
  const hours = panel.getElementById('farm-run-hours');
  const timingStatus = panel.getElementById('farm-remaining-time');
  const maxRunMinutes = 12 * 60;
  const minuteMs = 60_000;
  const start = panel.getElementById('start');
  const stop = panel.getElementById('stop');
  const held = new Set();
  const codes = { ArrowLeft: 37, ArrowUp: 38, ArrowRight: 39, ArrowDown: 40, KeyF: 70 };
  const route = [[0.030, 0], [0.022, 0.022], [-0.022, 0.022], [-0.030, 0], [-0.022, -0.022], [0.022, -0.022]];
  const sceneTrackingGraceMs = 750;
  const stationaryPickupPauseMs = 650;
  const potionHealthThreshold = 70;
  const cardSettleMs = 300;
  const incompleteCardLevelWaitMs = 1600;
  const incompleteTalentFieldWaitMs = 3400;
  const aquaBossConfirmationMs = 650;
  const standingCastWindowMs = 650;
  const standingCastRearmMs = 550;
  const standingCastRetryDistance = 0.025;
  const groundWidth = 6000;
  const groundHeight = 4500;
  const centralMaps = new Map([[rules.iceFieldName, rules.iceFieldProjection], [rules.terraceFieldName, rules.terraceFieldProjection]]);
  const hudSkillIcons = '#hud .ih-skills .ih-slot img.ih-ico';
  const standingCastRanges = Object.freeze({
    英雄: { 究極突刺: 650 }, 暗影神偷: { 致命暗殺: 360, 瞬步連擊: 340 },
  });
  const dialogLayers = '#modal > *, #windows > *, [role=dialog], .u2-scr-pause .ip2';
  const cardAppearanceProperties = ['opacity', 'visibility', 'transform', 'translate', 'scale', 'filter', 'clipPath'];
  const cardExitSettleMs = 420;
  const minimapRecoveryDelayMs = 2600;
  const minimapRecoverySamples = 3;
  const minimapSampleTolerance = 0.015;
  const minimapSampleGapMs = 390;
  const minimapContinuityDistance = 0.048;
  const lifecycle = new AbortController();
  let run = null;
  let suspended = null;
  let checkpoint = null;
  let loadedCheckpoint = false;
  let candidate = null;
  let observedBattleMap = null;
  let checkpointTab = runtime?.id ? null : 'fixture';
  const checkpointKey = 'tuohuang-battle-v1';
  const restoreCheckpoint = handoff || performance.getEntriesByType('navigation')[0]?.type === 'reload';
  let checkpointReady = !runtime?.id;
  let inputRevision = 0;
  const settings = globalThis.TuohuangSettings.mount(panel, report, lifecycle.signal);
  timingMode.value = settings.runTiming.mode === 'time' ? 'time' : 'rounds';
  hours.value = normalizeMinutes(settings.runTiming.minutes) / 60;
  showTimingFields();
  const autoResume = panel.getElementById('farm-auto-resume');
  const updateButton = panel.getElementById('check-for-update');
  const updateResult = panel.getElementById('update-result');

  if (checkpointReady) loadCheckpoint();
  else runtime.sendMessage({ type: 'battle-tab-id' }).then(result => {
    if (Number.isInteger(result?.tabId)) checkpointTab = result.tabId;
    loadCheckpoint();
    if (checkpoint?.blocked) saveCheckpoint(true, suspended);
  }).catch(() => {}).finally(() => { checkpointReady = true; });

  if (runtime?.sendMessage) {
    const control = panel.querySelector('.control');
    const config = panel.querySelector('.config');
    const configScroll = panel.querySelector('.config-scroll');
    panel.getElementById('farm-update').hidden = false;
    updateButton.addEventListener('click', async event => {
      if (!event.isTrusted || updateButton.disabled) return;
      updateButton.disabled = true;
      updateResult.hidden = false;
      updateResult.textContent = '正在查詢 GitHub 的正式版本。';
      configScroll.scrollTop = configScroll.scrollHeight;
      const pendingScrollTop = configScroll.scrollTop;
      let message;
      try {
        const result = await runtime.sendMessage({ type: 'check-for-update' });
        message = result?.message || '無法取得更新狀態，請稍後再試。';
      } catch {
        message = '無法聯絡更新服務，請重新載入擴充功能後再試。';
      } finally {
        const showResult = host.isConnected && !document.hidden && control.open && config.open &&
          configScroll.scrollTop === pendingScrollTop;
        updateResult.textContent = message;
        if (showResult) configScroll.scrollTop = configScroll.scrollHeight;
        updateButton.disabled = false;
      }
    });
  }

  function report(message) {
    const progress = run?.deadline ? `已完成 ${run.done} 場` : run ? `${run.done}/${run.limit} 場` : '';
    const text = progress ? `${progress} · ${message}` : message;
    if (status.textContent !== text) status.textContent = text;
  }

  function sendKey(type, code) {
    document.body.dispatchEvent(new KeyboardEvent(type, {
      key: code === 'KeyF' ? 'f' : code, code, keyCode: codes[code], which: codes[code],
      bubbles: true, cancelable: true, composed: true,
    }));
  }

  function hold(keys, pulseMs = 0) {
    if (keys.length && run?.phase === 'battle' && battleOverlayPresent()) keys = [];
    const revision = ++inputRevision;
    for (const key of held) {
      if (keys.includes(key)) continue;
      sendKey('keyup', key);
      held.delete(key);
    }
    for (const key of keys) {
      if (held.has(key)) continue;
      sendKey('keydown', key);
      held.add(key);
      // 第一個方向鍵的接收端若同步開啟對話，斜走的下一鍵就不能再送出。
      if (run?.phase === 'battle' && battleOverlayPresent()) return hold([]);
    }
    if (pulseMs && keys.length) setTimeout(() => {
      if (inputRevision === revision) hold([]);
    }, pulseMs);
  }

  function updateControls(minimap) {
    const active = Boolean(run);
    const startDisabled = active || !checkpointReady;
    const stopDisabled = !(active || (!checkpoint?.blocked && (suspended || checkpoint || candidate?.battle)));
    const limitDisabled = active || Boolean(suspended && !checkpoint?.blocked);
    if (start.disabled !== startDisabled) start.disabled = startDisabled;
    if (stop.disabled !== stopDisabled) stop.disabled = stopDisabled;
    if (limit.disabled !== limitDisabled) limit.disabled = limitDisabled;
    if (timingMode.disabled !== limitDisabled) timingMode.disabled = hours.disabled = limitDisabled;
    updateTimingStatus();
    settings.lock(limitDisabled);
    updateStartControl(minimap);
  }

  function halt(message) {
    hold([]);
    if (run?.phase === 'battle') {
      suspended = run;
      suspended.pausedAt = performance.now();
    }
    if (run?.phase === 'launch' || suspended || checkpoint || battleMinimap()) {
      saveCheckpoint(true, suspended);
    }
    if (suspended?.magnetView) {
      suspended.magnetView.close();
      suspended.magnetView = null;
      suspended.scene = null;
    }
    run = null;
    candidate = null;
    updateControls();
    report(message);
  }

  function loadCheckpoint() {
    if (checkpointTab === null || checkpoint?.progress) return;
    try {
      const saved = JSON.parse(sessionStorage.getItem(checkpointKey));
      if (restoreCheckpoint && saved?.tab === checkpointTab && saved.path === location.pathname &&
          typeof saved.blocked === 'boolean') {
        const progress = saved.progress;
        const raidMode = progress?.config?.zakum === true && progress.config.map?.name === zakum.map.name;
        const map = raidMode ? zakum.map : rules.maps.find(stage => stage.name === progress?.config?.map?.name);
        const deadline = progress?.deadline ?? null;
        const minutes = progress?.durationMinutes ?? 0;
        const validDuration = deadline === null ? minutes === 0 : Number.isSafeInteger(deadline) && deadline > 0 &&
          deadline <= Date.now() + maxRunMinutes * minuteMs && normalizeMinutes(minutes) === minutes;
        if (map && validDuration && rules.jobs.includes(progress.config.job) &&
            Number.isInteger(progress.limit) && progress.limit >= 1 && progress.limit <= 20 &&
            Number.isSafeInteger(progress.done) && progress.done >= 0 && (deadline || progress.done < progress.limit) &&
            [progress.sold, progress.ringsLocked].every(count => Number.isSafeInteger(count) && count >= 0)) {
          const { job, plan, difficulty, ...config } = progress.config;
          const battleMap = raidMode && progress.battleMap === zakum.map.name ? zakum.map :
            rules.maps.find(stage => stage.name === progress.battleMap) ?? null;
          checkpoint = { blocked: checkpoint?.blocked || saved.blocked, panelAtStop: saved.panelAtStop,
            progress: { ...progress, deadline, durationMinutes: minutes, battleMap, config: {
            job, map, plan: rules.skillPlan(job, plan), difficulty: typeof difficulty === 'string' ? difficulty : '',
            reboot: config.reboot === true, zakum: raidMode,
            saleCeiling: merchant.saleCeiling(config.saleCeiling), stationary: config.stationary === true,
            noPickup: config.noPickup === true, continueWhenUnfocused: config.continueWhenUnfocused !== false,
          } } };
          limit.value = progress.limit;
          restoreTiming({ deadline, durationMinutes: minutes });
        } else if (saved.blocked) checkpoint = { blocked: true };
        loadedCheckpoint = Boolean(checkpoint);
      } else if (saved) sessionStorage.removeItem(checkpointKey);
    } catch {
      // 本頁可運作，重新載入時無法取回紀錄。
    }
  }

  function saveCheckpoint(blocked, active = run) {
    const progress = active
      ? { config: active.config, limit: active.limit, done: active.done, sold: active.sold, ringsLocked: active.ringsLocked,
        battleMap: active.battleMap, deadline: active.deadline, durationMinutes: active.durationMinutes }
      : checkpoint?.progress;
    const panelAtStop = blocked && progress ? checkpoint?.panelAtStop ?? {
      config: settings.getConfig(),
      skillPlan: settings.getConfig(progress.config.job).plan,
      limit: requestedLimit(),
      durationMinutes: requestedDuration(),
    } : undefined;
    checkpoint = { blocked, progress, panelAtStop };
    if (checkpointTab === null) return;
    try {
      const saved = progress && { ...progress, battleMap: progress.battleMap?.name };
      sessionStorage.setItem(checkpointKey, JSON.stringify({
        blocked, progress: saved, panelAtStop, tab: checkpointTab, path: location.pathname,
      }));
    } catch {
      // 本頁已保有相同紀錄。
    }
  }

  function clearCheckpoint() {
    observedBattleMap = null;
    if (!checkpoint) return;
    checkpoint = null;
    loadedCheckpoint = false;
    suspended = null;
    if (checkpointTab === null) return;
    try {
      sessionStorage.removeItem(checkpointKey);
    } catch {
      // 本頁已清除。
    }
  }

  function visible(element) {
    return Boolean(element?.getClientRects().length && element.checkVisibility({ visibilityProperty: true, opacityProperty: true }));
  }

  function battleOverlayPresent() {
    // 進場淡入的對話層仍會接管輸入，即使當下的透明度為零。
    return [...document.querySelectorAll(`${dialogLayers}, #modal .ic-win`)].some(layer =>
      visible(layer) || (layer.matches('#modal > .modal-layer, #modal > .ic-dim, #modal .ic-win') &&
        layer.getClientRects().length && layer.checkVisibility({ visibilityProperty: true })));
  }

  function exposedCard(button) {
    const rect = button.getBoundingClientRect();
    const left = Math.max(0, rect.left);
    const top = Math.max(0, rect.top);
    const width = Math.min(window.innerWidth, rect.right) - left;
    const height = Math.min(window.innerHeight, rect.bottom) - top;
    if (width <= 0 || height <= 0) return false;
    // 助手面板可能蓋住部分牌面；核對實際遊戲中是否有其他東西擋在這張牌上。
    return [0.5, 0.2, 0.8].some(x => [0.5, 0.2, 0.8].some(y => {
      const hit = document.elementsFromPoint(left + width * x, top + height * y).find(element => element !== host);
      return hit && button.contains(hit);
    }));
  }

  function battleMinimap() {
    const minimap = document.querySelector('.ix-mini canvas');
    return visible(minimap) && visible(document.querySelector('#hud .ih')) ? minimap : null;
  }

  function updateStartControl(minimap = battleMinimap()) {
    const inBattle = Boolean(minimap) && !visible(document.querySelector('#app .u2-scr-result .ir2'));
    const text = inBattle ? '接續本場' : '開始';
    if (start.textContent !== text) start.textContent = text;
  }

  function allowsFocus(config) {
    return !document.hidden && (config.continueWhenUnfocused || document.hasFocus());
  }

  function isBattleScreen(screen) {
    return ['battle', 'cards', 'chest', 'stored-upgrades'].includes(screen.type);
  }

  function battleIntroMap() {
    const intro = document.querySelector('#hud .ih .ix-ann .ix-ann-in.intro > b > span');
    if (!visible(intro)) return null;
    const name = clean(intro.innerText);
    if (name === zakum.map.battlefield || name === zakum.map.name) return zakum.map;
    return rules.maps.find(map => [map.name, map.alias].filter(Boolean).some(title =>
      clean(title).replace(/\s/gu, '') === name.replace(/\s/gu, ''))) ?? null;
  }

  function gameJob() {
    const job = document.querySelector('#hud .oh-status > .jb');
    const name = visible(job) && clean(job.innerText);
    return rules.jobs.includes(name) ? name : undefined;
  }

  function gamePaused() {
    const resume = document.querySelector('#app .u2-scr-pause .ip2 button.go[data-r="resume"]');
    return visible(resume) && label(resume) === '繼續拓荒';
  }

  function exposedBattleScreen(screen, minimap) {
    const exposed = commission.exposed;
    if (screen.type === 'cards') {
      const known = screen.opening || screen.chest || screen.itemsOnly || /^本局等級提升/u.test(screen.heading);
      if (!known || !screen.chooser || !screen.ready || !screen.cards.length) return false;
      const otherLayer = [...document.querySelectorAll(dialogLayers)].some(layer =>
        visible(layer) && !layer.contains(screen.chooser) && !screen.chooser.contains(layer));
      return !otherLayer && screen.cards.every(card => exposedCard(card.button));
    }
    if (screen.type === 'chest' || screen.type === 'stored-upgrades') return exposed(screen.button);
    if (screen.type !== 'battle') return false;
    if (exposed(minimap.closest('.ix-mini'))) return true;
    // WebGL 保留一個透明的 #cv 接收遊戲輸入，因此命中測試允許此層。
    return ['gl', 'cv'].some(id => {
      const canvas = document.getElementById(id);
      return canvas?.checkVisibility({ visibilityProperty: true }) && exposed(canvas);
    });
  }

  function observeIdle(now) {
    if (restoreCheckpoint && !document.hidden &&
        (status.textContent === idleStatus || status.textContent === saleReviewStatus)) {
      report(visible(document.querySelector(merchantScreen)) ? saleReviewStatus : idleStatus);
    }
    const minimap = battleMinimap();
    if (document.hidden || (!minimap && !checkpoint)) {
      candidate = null;
      return updateControls(minimap);
    }
    const config = checkpoint?.progress?.config ?? settings.getConfig();
    const announcedMap = minimap && battleIntroMap();
    const screen = readScreen(config, minimap);
    const battle = Boolean(minimap) && isBattleScreen(screen);
    const ready = battle && allowsFocus(config) && exposedBattleScreen(screen, minimap);
    if (ready && checkpoint?.progress) {
      const job = gameJob();
      const previousMap = checkpoint.progress.battleMap;
      if ((announcedMap && previousMap && previousMap !== announcedMap) || (job && job !== config.job)) {
        clearCheckpoint();
      }
    }
    if (announcedMap) observedBattleMap = announcedMap;
    if (ready) loadedCheckpoint = false;
    const repair = document.querySelector('#modal > .modal-layer .notice[role="alertdialog"] > .notice-msg');
    const settled = visible(repair) && /^上一場拓荒(?:（[^）]+）)?意外中斷了。\s*已經照「中途離開」幫你補結算/u.test(repair.innerText.trim());
    const camp = screen.type === 'camp' || screen.camp;
    const boundary = settled || screen.type === 'result' || camp;
    const target = screen.chooser ?? screen.button ?? minimap;
    const key = settled ? 'interrupted-result' : ready || boundary ? screen.key : null;
    if (!candidate || candidate.target !== target || candidate.key !== key ||
        candidate.availability !== screen.availability || candidate.battle !== battle) {
      candidate = { key, target, battle, availability: screen.availability, since: now };
    }
    const settleMs = loadedCheckpoint && camp && !settled ? 900 : cardSettleMs;
    if (key && now - candidate.since >= settleMs) {
      if (boundary && checkpoint) {
        const wasPaused = suspended && !checkpoint.blocked;
        clearCheckpoint();
        if (wasPaused) report('副本已離開戰鬥，請在遊戲確認結果。');
      } else if (ready && checkpointReady && settings.autoResume() && !checkpoint?.blocked) {
        const next = checkpoint?.progress?.config ?? settings.getConfig(gameJob());
        if ((!next.zakum && observedBattleMap !== zakum.map) || suspended?.raid?.hud === minimap.closest('.ih')) {
          return beginRun(next, screen, true, true);
        }
      }
    }
    updateControls(minimap);
  }

  const label = element => clean(element?.getAttribute('aria-label') || element?.innerText || element?.title || '');
  const enabled = element => visible(element) && !element.disabled && element.getAttribute('aria-disabled') !== 'true';
  const matching = (pattern, scope = document, accept = enabled) => [...scope.querySelectorAll('button,[role=button],[role=option],[role=radio]')]
    .filter(button => accept(button) && pattern.test(label(button)));
  const one = (pattern, scope, accept) => {
    const matches = matching(pattern, scope, accept);
    return matches.length === 1 ? matches[0] : null;
  };

  function cardEntranceRunning(chooser, upgradeButtons) {
    const layer = chooser.closest('.ic-dim');
    const animations = upgradeButtons ? [chooser, ...upgradeButtons, ...(layer && layer !== chooser ? [layer] : [])]
      .flatMap(surface => surface.getAnimations()) : (chooser.closest('#modal,#windows') ?? chooser).getAnimations({ subtree: true });
    return animations.some(animation => {
      if (!animation.pending && animation.playState !== 'running') return false;
      const effect = animation.effect;
      return Number.isFinite(effect?.getComputedTiming().endTime) && effect.getKeyframes().some(frame =>
        cardAppearanceProperties.some(property => property in frame));
    });
  }

  function click(button, screen, now, message, take = false) {
    if (!enabled(button)) return;
    hold([]);
    const timeout = run.phase === 'launch' || run.phase === 'merchant' ? 12000 : 5500;
    const pending = { type: screen.type, key: screen.key, chooser: screen.chooser, expires: now + timeout };
    if (take) pending.takeButton = button;
    run.pending = pending;
    run.nextAt = now + 380;
    report(message);
    button.click();
    if (pending.takeButton) pending.takeAccepted = button.classList.contains('chosen');
  }

  function readScreen(config, observedMinimap) {
    const reward = zakum.readReward(visible, enabled);
    if (reward) return { type: 'zakum-reward', key: 'zakum-reward', reward };
    const officialResult = document.querySelector('#app .u2-scr-result .ir2');
    if (visible(officialResult)) {
      const raid = zakum.readResult(officialResult);
      if (raid) return { type: 'zakum-result', key: 'zakum-result', ...raid, result: officialResult,
        button: one(/^回到獵人營地$/u, officialResult, button => enabled(button) && button.matches('button[data-act="back"]')) };
      const expectedMap = run?.battleMap;
      const correctMap = expectedMap ? rules.isResultMap(officialResult.innerText, expectedMap) :
        rules.maps.filter(map => rules.isResultMap(officialResult.innerText, map)).length === 1;
      return { type: 'result', key: 'result', button: correctMap ? one(/^回到獵人營地$/u, officialResult) : null };
    }

    const layers = [...document.querySelectorAll(dialogLayers)].filter(visible);
    const boards = [...document.querySelectorAll('#app .u2-scr-bingo')].filter(visible);
    if (boards.length) {
      const board = boards[0];
      const isolated = boards.length === 1 && board.matches(commission.boardSelector) &&
        layers.every(layer => board.contains(layer) || layer.contains(board));
      return { type: 'commission', key: 'commission', board: isolated ? commission.readBoard(board) : null };
    }

    const auditRings = merchant.requiresRingAudit(config);
    const character = auditRings ? document.querySelector('.u2-scr-char[aria-label="角色"]') : null;
    if (visible(character)) {
      const action = merchant.planRebootInventory(character);
      return { type: 'ring-bag', key: `ring-bag:${action.type}:${action.index ?? ''}`, action };
    }

    const shops = [...document.querySelectorAll(merchantScreen)].filter(visible);
    if (shops.length > 1) return { type: 'unknown', key: 'merchant-dialog' };
    const shop = shops[0];
    const bulkLayers = [...document.querySelectorAll(bulkSaleScreen)].filter(visible);
    const bulk = bulkLayers.length === 1 && bulkLayers[0].matches('.u2b-eq') ? bulkLayers[0].querySelector('.u2b-card') : null;
    if (shop && visible(bulk)) {
      const action = merchant.planBulk(bulk, auditRings ? run?.ringAudit : undefined, config.saleCeiling);
      return { type: 'bulk-sale', key: `bulk:${action.fingerprint ?? 'unknown'}`, action, bulk, shop };
    }
    if (bulkLayers.length) return { type: 'unknown', key: 'bulk-dialog' };
    if (shop) {
      const inventory = merchant.inventoryCount(shop);
      return { type: 'merchant', key: `merchant:${inventory}`, inventory,
        button: one(/^一鍵賣裝備$/u, shop), close: one(/^關閉$/u, shop) };
    }

    const cardWindows = [...document.querySelectorAll('#modal .ic-win')].filter(element =>
      element.getClientRects().length && element.checkVisibility({ visibilityProperty: true }));
    if (cardWindows.length > 1) {
      return { type: 'cards', key: 'cards:transition', chooser: null, ready: false, waiting: '目前牌組', cards: [] };
    }
    const [cardWindow] = cardWindows;
    let chooser = cardWindow ?? null;
    if (!chooser) {
      chooser = layers.find(layer => /技能升級寶箱|(?:選一[個件種]|挑選|選擇).{0,8}道具|寶箱.{0,8}選擇/u
        .test(clean(layer.querySelector('h1,h2,[class*=title]')?.innerText ?? ''))) ?? null;
    }

    if (chooser) {
      const heading = clean(chooser.querySelector('.ic-title,h1,h2,[class*=title]')?.innerText ?? '');
      const chest = heading.includes('寶箱');
      const skillChest = heading.includes('技能升級寶箱');
      const itemsOnly = !skillChest && (chest || chooser !== cardWindow || heading.includes('道具'));
      const opening = heading.includes('起手技能');
      const upgrade = !opening && !itemsOnly && !chest;
      const standardUpgrade = upgrade && /^本局等級提升/u.test(heading);
      const remove = chooser.querySelector('button.ic-btn.remove');
      const rerollButtons = standardUpgrade ? [...chooser.querySelectorAll('button.ic-btn.reroll')].filter(visible) : [];
      const reroll = rerollButtons.length === 1 ? rerollButtons[0] : one(/^重抽(?:\s*\(|$)/u, chooser, visible);
      const skip = chest ? one(/^放棄\s*\(都不要\)$/u, chooser) : null;
      const cardButtons = chooser === cardWindow || skillChest
        ? [...chooser.querySelectorAll('button.ic-card')]
        : matching(/^(?!(?:取消|關閉|返回|重抽|移除|確認)(?:\s|$)).+/u, chooser);
      const offered = cardButtons.map(button => {
        const tag = button.querySelector('.ic-tag');
        const name = button.querySelector('.ic-name');
        const level = upgrade ? button.querySelector('.ic-bar-t') : null;
        const tagVisible = !upgrade || visible(tag);
        return {
          button,
          name: standardUpgrade && name && !visible(name) ? '' : clean(name?.innerText ?? button.innerText.split('\n')[0]),
          text: [...button.querySelectorAll('.ic-name,.ic-text,.ic-detail')].map(el => el.innerText).join('\n') || button.innerText,
          tier: button.getAttribute('data-tier'),
          tag: tagVisible ? clean(tag?.innerText ?? '') : '',
          hiddenTag: Boolean(tag && !tagVisible),
          level: visible(level) ? clean(level.innerText) : '',
          hasLevel: Boolean(level),
          enabled: enabled(button),
        };
      });
      const missingTalentField = card => card.tag === '天賦' ? !card.level :
        !card.tag && (card.button.classList.contains('talent') || rules.isTalentActivationLevel(card.level));
      const levelCards = standardUpgrade && offered.some(card => card.enabled && rules.isSkillLevel(card.level));
      const visibleCards = Boolean(heading && offered.length && offered.every(card => card.name && visible(card.button)));
      const entering = visibleCards && cardEntranceRunning(chooser, standardUpgrade ? cardButtons : null);
      const incomplete = upgrade ? offered.filter(card => card.enabled &&
        (missingTalentField(card) || (standardUpgrade && ((card.hasLevel && !card.level) || (levelCards && card.hiddenTag))))) : [];
      const pendingLevel = incomplete.length > 0;
      const waiting = !visibleCards ? '牌名或牌面' : entering ? '牌面進場效果' : pendingLevel ? '等級或技能標籤' : '';
      const ready = !waiting;
      const protectedSkills = standardUpgrade && pendingLevel ? rules.retainedSkills(config.plan) : [];
      const unfinishedPriority = incomplete.some(card => protectedSkills.includes(rules.skillName(card.name)));
      const unfinishedTalent = incomplete.some(card => missingTalentField(card) || card.button.classList.contains('talent'));
      const canUseVerifiedLevels = visibleCards && !entering && pendingLevel && levelCards && !unfinishedPriority;
      const controls = [remove, reroll, skip].map(button => [label(button), clean(button?.innerText ?? '')]);
      const fingerprint = JSON.stringify([heading, controls, ...offered.map(c => [c.name, c.text, c.tag, c.tier, c.level])]);
      const availability = [remove, reroll, skip].map(enabled).concat(offered.map(card => card.enabled)).join(',');
      return { type: 'cards', key: `cards:${fingerprint}`, chooser, heading, ready, waiting: standardUpgrade ? waiting : '', canUseVerifiedLevels,
        cardButtons, unfinishedTalent,
        availability, cards: offered.filter(card => card.enabled), remove, reroll, skip, chest,
        skillChest, itemsOnly, opening, openingCards: opening && !remove?.classList.contains('on') ? offered : [], upgrade, standardUpgrade };
    }

    const result = layers.find(layer => {
      const heading = clean(layer.querySelector('h1,h2,[class*=title],[role=heading]')?.innerText ?? '');
      return /結算|通關成功|拓荒成功|拓荒失敗|挑戰成功|拓荒結束/u.test(heading);
    });
    if (result) return { type: 'result', key: 'result',
      button: run?.battleMap ? one(/^(?:回到|返回|回)營地$/u, result) : null };

    const hud = document.getElementById('hud');
    const minimap = observedMinimap === undefined ? battleMinimap() : observedMinimap;
    if (minimap) {
      const scope = layers.find(layer => layers.every(outer => outer.contains(layer)));
      const chest = scope || (!layers.length && !config.noPickup)
        ? one(/^(?:開啟|打開|拾取|撿取)\s*寶箱$/u, scope ?? document) : null;
      if (chest) {
        const dismiss = config.noPickup && scope && one(/^(?:關閉|取消)(?:\s*寶箱)?$/u, scope);
        return { type: 'chest', key: 'chest', button: chest, dismiss, minimap };
      }
      if (layers.length || (run?.phase === 'battle' && battleOverlayPresent())) return { type: 'unknown', key: 'battle-dialog' };
      const upgrades = one(/^選升級卡$/u, hud);
      const pending = clean(upgrades?.innerText ?? '');
      if (/^[1-9]\d*$/u.test(pending)) {
        return { type: 'stored-upgrades', key: `stored-upgrades:${pending}`, button: upgrades, minimap };
      }
      return { type: 'battle', key: 'battle', minimap };
    }

    if (hud) {
      const hudText = clean(hud.innerText);
      const jobsInHud = rules.jobs.filter(name => hudText.includes(name));
      const jobMatches = jobsInHud.length === 1 && jobsInHud[0] === config.job;
      const camp = one(/^出發拓荒$/u);
      const difficulty = one(/^難度設定/u);
      const depart = one(/^出發$/u);
      if ((difficulty && depart) || (camp && !layers.length)) {
        if (!jobMatches) return { type: 'wrong-job', key: 'wrong-job', camp: Boolean(camp && !layers.length) };
      }
      if (difficulty && depart) {
        const maps = matching(/./u).filter(button => rules.isMapButton(button.innerText || label(button), config.map));
        const map = maps.length === 1 ? maps[0] : null;
        const scenarioSelected = Boolean(map && (map.getAttribute('aria-selected') === 'true' ||
          map.getAttribute('aria-pressed') === 'true' ||
          rules.isSelectedMap(document.getElementById('app')?.innerText ?? '', config.map)));
        const displayedDifficulty = clean(difficulty.innerText).replace(/^難度設定\s*:?\s*/u, '');
        const rightDifficulty = !config.difficulty || displayedDifficulty === config.difficulty ||
          displayedDifficulty.startsWith(config.difficulty + ' ');
        const dialog = document.querySelector('[role=dialog][aria-label="難度設定"]');
        const difficultyOpen = visible(dialog);
        const targetDifficulty = config.difficulty || displayedDifficulty;
        const choices = difficultyOpen ? matching(/./u, dialog).filter(button => label(button) === targetDifficulty) : [];
        const difficultyOption = choices.length === 1 ? choices[0] : null;
        const difficultyPreviewed = Boolean(difficultyOption?.classList.contains('on') ||
          difficultyOption?.getAttribute('aria-pressed') === 'true');
        const confirmDifficulty = difficultyOpen ? one(/^確定$/u, dialog) : null;
        const key = `map:${Boolean(map)}:${scenarioSelected}:${rightDifficulty}:${difficultyOpen}:${difficultyPreviewed}`;
        return { type: 'map', key, difficulty, map, depart, scenarioSelected, rightDifficulty,
          difficultyOpen, targetDifficulty, difficultyOption, difficultyPreviewed, confirmDifficulty };
      }
      if (camp && !layers.length) {
        const entries = [...document.querySelectorAll(`#app ${commission.entrySelector}`)].filter(enabled);
        return { type: 'camp', key: 'camp', button: camp,
          commissionEntry: entries.length === 1 ? entries[0] : null,
          character: auditRings ? one(/^角色(?:\s*\+\d+)?$/u) : null };
      }
    }
    return { type: 'unknown', key: 'unknown' };
  }

  function sameCardView(first, second) {
    return first?.chooser === second.chooser && first?.key === second.key;
  }

  function observeCardView(screen, now) {
    if (screen.type !== 'cards' || (!screen.ready && !screen.canUseVerifiedLevels) || !screen.cards.length) {
      run.cardView = null;
      return false;
    }
    if (!sameCardView(run.cardView, screen) || run.cardView.availability !== screen.availability ||
        screen.cardButtons.some((button, index) => run.cardView.buttons[index] !== button)) {
      run.cardView = { chooser: screen.chooser, key: screen.key, availability: screen.availability, buttons: screen.cardButtons, since: now };
      return false;
    }
    // 其他卡的等級或標籤未齊時，延長等候後再使用本手可驗證的 Lv. 候選。
    const settleMs = !screen.canUseVerifiedLevels ? cardSettleMs :
      screen.unfinishedTalent ? incompleteTalentFieldWaitMs : incompleteCardLevelWaitMs;
    return now - run.cardView.since >= settleMs;
  }

  function handleCards(screen, now, stable) {
    hold([]);
    if (!stable) return report(screen.ready && !screen.cards.length ? '等待卡片可以選取。' :
      screen.waiting ? `等待卡片完整顯示（${screen.waiting}）。` : '等待卡片完整顯示。');
    if (run.config.noPickup && screen.chest && screen.itemsOnly && enabled(screen.skip)) {
      return click(screen.skip, screen, now, '站樁不拾取，放棄寶箱道具。');
    }
    if (run.phase === 'launch') {
      prepareMagnetView();
      run.phase = 'battle';
    }
    run.progressAt = 0;
    const removing = screen.remove?.classList.contains('on') && label(screen.remove) === '取消移除';
    const remaining = clean(screen.remove?.innerText ?? '').match(/移除一張\s*\(剩\s*(\d+)\)/u);
    const reserve = clean(screen.reroll?.innerText ?? '').match(/重抽\s*\(剩\s*(\d+)\)/u);
    const { opening } = screen;
    const { job, plan } = run.config;
    const icons = [...document.querySelectorAll(hudSkillIcons)];
    const learned = rules.skillNames(icons.map(icon => icon.alt));
    for (const skill of learned) run.openingPicked.add(skill);
    const pendingOpeners = run.openingTargets.filter(skill => !run.openingPicked.has(skill));
    const hasReroll = Boolean(screen.reroll);
    const canReroll = enabled(screen.reroll);
    const remainingRerolls = Number(reserve?.[1]);
    const checkPendingTalents = screen.standardUpgrade
      ? screen.cards.some(rules.isNewTalent) || (hasReroll && remainingRerolls !== 0)
      : screen.upgrade && screen.cards.filter(rules.isNewTalent).length > 1;
    const pendingTalents = checkPendingTalents
      ? (run.cardView.pendingTalents ??= readPendingTalents(icons, screen.standardUpgrade)) : [];
    if (!screen.itemsOnly) settings.remember(job, screen.cards.filter(card =>
      opening || /新技能|天賦|已啟用|(?:紅色|橙色|橘色|金色|紫色|藍色|綠色)強化/u.test(card.tag ?? '')).map(card => card.name));
    const action = rules.cardAction(screen.cards, {
      plan, opening, pendingOpeners, pendingTalents, itemsOnly: screen.itemsOnly, chest: screen.chest, skillChest: screen.skillChest,
      upgrade: screen.standardUpgrade,
      canSkip: enabled(screen.skip), removing,
      canRemove: enabled(screen.remove), remainingRemovals: Number(remaining?.[1]),
      canReroll, hasReroll, remainingRerolls,
    });
    if (run.config.stationary && !run.config.noPickup && screen.chest && ['take', 'skip-chest'].includes(action.type)) pauseAfterPickup(now);
    switch (action.type) {
      case 'take': {
        if (!exposedCard(action.card.button)) return report('等待選定的卡片可以點擊。');
        const openingName = action.pickedOpening ?? (!screen.standardUpgrade ? action.card.name : '');
        if (!screen.chest && !screen.itemsOnly && pendingOpeners.includes(openingName) && enabled(action.card.button)) run.pendingOpening = openingName;
        return click(action.card.button, screen, now,
          action.random ? `未出現指定技能，隨機選擇 ${action.card.name}` : `選擇 ${action.card.name}`, true);
      }
      case 'skip-chest': return click(screen.skip, screen, now, '寶箱沒有符合的道具，繼續刷圖。');
      case 'open-removal': return click(screen.remove, screen, now,
        opening ? '開場先移除清單中的技能。' : '沒有目標卡，使用移除一張。');
      case 'remove-card': return click(action.card.button, screen, now, `移除 ${action.card.name}`);
      case 'cancel-removal': return click(screen.remove, screen, now, '取消移除，重新判斷。');
      case 'reroll': return click(screen.reroll, screen, now,
        opening && pendingOpeners.length ? `重抽，尋找起手技能「${pendingOpeners[0]}」。` :
          screen.standardUpgrade && pendingTalents.length ? '重抽，尋找待抽天賦。' : '使用重抽。');
      default:
        if (action.awaitingTalentReroll) return report(Number.isFinite(remainingRerolls)
          ? '待抽天賦缺席，等待重抽按鈕可以使用。也可手動選卡。'
          : '待抽天賦缺席，等待顯示剩餘重抽次數。也可手動選卡。');
        run.manualChoice = { chooser: screen.chooser, key: screen.key, availability: screen.availability };
        if (action.awaitingQuality) return report('技能升級寶箱的強化品質尚未辨識，等待手動選卡。');
        if (action.awaitingOpeners) return report(`等待起手技能「${pendingOpeners.join('、')}」，手動選卡後會繼續。`);
        return report(screen.chest ? '等待手動選擇寶箱道具，選完自動繼續。' : '等待手動選卡，選完自動繼續。');
    }
  }

  function observeTempleOpening(screen) {
    const opening = run.templeOpening;
    if (!opening || opening.phase !== 'waiting') return;
    if (opening.cards.some(card => card.button.classList.contains('chosen'))) opening.accepted = true;
    if (!screen.opening) return;
    opening.seen = true;
    opening.cards = screen.openingCards;
  }

  function readPendingTalents(icons, allLearned) {
    const hud = document.querySelector('#hud .ih');
    if (!hud) return [];
    const slots = new Map(icons.filter(visible).map(icon => [rules.skillName(icon.alt), icon.closest('.ih-slot')])
      .filter(([name, slot]) => name && visible(slot)));
    if (!slots.size) return [];
    const skills = allLearned ? [...new Set([...run.openingTargets, ...slots.keys()])] : run.openingTargets;
    const tipSelector = '.ih-tip:not(.rbt):not([hidden])';
    const visibleTips = () => [...hud.querySelectorAll(tipSelector)].filter(visible);
    const tipTitle = tip => rules.skillName(tip?.querySelector('.hd b')?.textContent);
    const original = visibleTips().map(tipTitle).find(name => slots.has(name));
    const names = [];
    try {
      if (original) slots.get(original).dispatchEvent(new Event('pointerleave'));
      for (const skill of skills) {
        const slot = slots.get(skill);
        if (!slot) continue;
        slot.dispatchEvent(new Event('pointerenter'));
        try {
          const tip = visibleTips().find(candidate => tipTitle(candidate) === skill);
          for (const row of tip?.querySelectorAll('.ln.wait') ?? []) {
            if (!visible(row)) continue;
            const pending = clean(row.innerText).replace(/^待抽\s*:?\s*/u, '');
            names.push(...pending.split('(', 1)[0].split('、'));
          }
        } finally {
          slot.dispatchEvent(new Event('pointerleave'));
        }
      }
    } finally {
      if (original) slots.get(original).dispatchEvent(new Event('pointerenter'));
    }
    return rules.skillNames(names);
  }

  function movingCastSkills(active) {
    if (active.config.job !== '暗影神偷') return [];
    return active.openingTargets.includes('致命暗殺') ? ['致命暗殺', '瞬步連擊'] : ['瞬步連擊'];
  }

  function switchSkillsToMoving(now) {
    const targets = movingCastSkills(run);
    if (run.pendingCastToggle && !targets.includes(run.pendingCastToggle.name)) run.pendingCastToggle = null;
    const skills = targets.filter(name => !run.finishedCastToggles.has(name));
    if (!skills.length) return false;
    const icons = [...document.querySelectorAll(hudSkillIcons)].filter(visible);
    const modes = new Map();
    for (const name of skills) {
      const matches = icons.filter(icon => clean(icon.alt) === name);
      const slot = matches.length === 1 ? matches[0].closest('.ih-slot.tog') : null;
      if (!enabled(slot)) continue;
      const off = slot.classList.contains('off');
      const moving = slot.classList.contains('mv');
      if (off && moving) continue;
      const mode = off ? 'off' : moving ? 'moving' : 'standing';
      if (moving) run.finishedCastToggles.add(name);
      modes.set(name, { slot, mode });
    }

    const pending = run.pendingCastToggle;
    if (pending) {
      // A HUD render can change other classes before the cast mode changes.
      const observed = modes.get(pending.name)?.mode;
      if (observed === 'moving' || (pending.expected === 'standing' && observed === 'standing')) {
        run.pendingCastToggle = null;
      } else {
        if (now >= pending.expires) halt(`${pending.name}尚未切換到移動釋放，請確認下方技能圖示。`);
        return true;
      }
    }

    for (const [name, { slot, mode }] of modes) {
      if (mode === 'moving' || !commission.exposed(slot)) continue;
      hold([]);
      run.pendingCastToggle = { name, expected: mode === 'off' ? 'standing' : 'moving', expires: now + 1600 };
      run.nextAt = now + 380;
      report(`正在將${name}切換為移動釋放。`);
      slot.click();
      return true;
    }
    return false;
  }

  function observeStandingCasts(image, player, now) {
    const ranges = standingCastRanges[run.config.job];
    if (!ranges || !player || run.config.noPickup || run.templeOpening || !run.battleMap) return undefined;
    const icons = document.querySelectorAll(hudSkillIcons);
    const ready = [];
    let enemyDistance;
    for (const [name, range] of Object.entries(ranges)) {
      const cast = run.standingCasts[name] ??= { attempts: 0, until: 0, missingSince: null, position: null };
      const matchingIcons = [...icons].filter(icon => icon.alt === name && visible(icon));
      const slot = matchingIcons.length === 1 ? matchingIcons[0].closest('.ih-slot') : null;
      const cooldown = slot?.querySelector('.ih-cdt');
      const mask = slot?.querySelector('.ih-cd');
      if (!enabled(slot) || slot.classList.contains('off') || slot.classList.contains('mv') ||
          !cooldown || clean(cooldown.textContent) || mask?.style.transform !== 'scaleY(0)') {
        cast.attempts = 0;
        cast.until = 0;
        cast.missingSince = null;
        continue;
      }
      enemyDistance ??= rules.minimapEnemyDistance(image, player, run.battleMap.name, Math.min(2, window.devicePixelRatio),
        Math.max(...Object.values(ranges)));
      if (enemyDistance > range) {
        cast.missingSince ??= now;
        if (now - cast.missingSince >= standingCastRearmMs) cast.attempts = 0;
        cast.until = 0;
        continue;
      }
      cast.missingSince = null;
      ready.push({ name, cast });
    }
    return ready;
  }

  function holdForStandingCast(ready, position, now) {
    if (!ready?.length) return false;
    const waiting = ready.find(({ cast }) => cast.until > now);
    let skill = waiting;
    if (!waiting) {
      const eligible = ready.filter(({ cast }) => cast.attempts === 0 ||
        (cast.attempts === 1 && distance(position, cast.position) >= standingCastRetryDistance));
      [skill] = eligible;
      if (!skill) return false;
      for (const { cast } of eligible) {
        cast.attempts += 1;
        cast.position = position;
        cast.until = now + standingCastWindowMs;
      }
    }
    hold([]);
    run.progressAt = 0;
    report(`短暫站定，讓「${skill.name}」有機會施放。`);
    return true;
  }

  function readMinimap(canvas, aquaPhase = null, includeImage = false, requireUniquePlayer = false) {
    if (canvas.width === 0 || canvas.height === 0) return null;
    if (run.minimap !== canvas) {
      if (run.playerRecovery) run.playerRecovery.sample = null;
      run.minimap = canvas;
      run.copy = document.createElement('canvas');
      run.context = run.copy.getContext('2d', { willReadFrequently: true });
      run.minimapWork = {};
    }
    if (!run.context) return null;
    if (run.copy.width !== canvas.width || run.copy.height !== canvas.height) {
      if (run.playerRecovery) run.playerRecovery.sample = null;
      run.copy.width = canvas.width;
      run.copy.height = canvas.height;
    }
    run.context.globalCompositeOperation = 'copy';
    run.context.drawImage(canvas, 0, 0);
    const image = run.context.getImageData(0, 0, canvas.width, canvas.height);
    const pixelRatio = canvas.width / Math.max(1, canvas.clientWidth);
    const temple = run.templeOpening;
    const mapName = run.battleMap?.name;
    let field = null;
    if (mapName) field = centralMaps.get(mapName)?.(image, pixelRatio, true) ?? null;
    else for (const project of centralMaps.values()) {
      field = project(image, pixelRatio, false);
      if (field) break;
    }
    const previous = requireUniquePlayer || field ? null : temple ? run.position ?? null : run.position;
    const marks = rules.analyzeMinimap(image, previous, pixelRatio, !run.battleMap || run.battleMap.name === '龍之谷',
      mapName === '水世界' ? aquaPhase : run.config.zakum ? null : undefined, run.minimapWork, Boolean(field));
    if (includeImage) marks.image = image;
    marks.field = field;
    if (temple) {
      const projection = rules.templeProjection(canvas.width, canvas.height, pixelRatio);
      if (projection && rules.templeMinimapMatches(image, projection)) marks.templeProjection = projection;
    }
    return marks;
  }

  function prepareMagnetView() {
    let scene = document.getElementById('gl');
    if (!visible(scene)) {
      scene = document.getElementById('cv');
      if (!visible(scene)) return null;
    }
    if (run.scene !== scene) {
      run.magnetView?.close();
      run.scene = scene;
      run.magnetView = magnet.track(scene);
    }
    return scene;
  }

  const onMinimap = ({ x, y }) => x >= 0 && x <= 1 && y >= 0 && y <= 1;
  const pickupRadius = 0.22;
  const stationaryPickupRadius = 0.06;
  const stationaryAnchorTolerance = 0.009;
  const stationaryLootTrackingTolerance = 0.012;
  const stationarySceneTrackingTolerance = 0.018;
  const stationaryMovePulseMs = 105;
  const pickupOvershoot = 0.01;

  function sceneTarget(scene, position, now, kind, field) {
    if (!scene) return null;
    const marker = run.magnetView.read(now, kind);
    if (!marker) return null;
    const point = {
      x: position.x + (marker.x - 0.5) * scene.clientWidth / (field?.worldWidth ?? groundWidth),
      y: position.y + (marker.y - 0.49) * scene.clientHeight / (field?.worldHeight ?? groundHeight),
    };
    return onMinimap(point) && !run.ignored.some(ignored => ignored.kind === kind && distance(point, ignored) < 0.020) ? point : null;
  }

  function needsHealing() {
    const row = document.querySelector('#hud .ih-st .gr:not(.gx)');
    const hp = rules.healthPercent(row?.querySelector('.num')?.textContent, row?.querySelector('.g > .f')?.style.transform);
    return hp !== null && hp > 0 && hp <= potionHealthThreshold;
  }

  function clearPickup() {
    Object.assign(run, { target: null, targetKind: null, detour: null, pickupAt: 0, progressAt: 0 });
  }

  function confirmMinimapPlayer(player, now) {
    const recovery = run.playerRecovery ??= { sample: null };
    if (!player) {
      recovery.sample = null;
      return null;
    }
    const sample = recovery.sample;
    if (!sample || now - sample.at > minimapSampleGapMs || distance(sample.origin, player) > minimapSampleTolerance) {
      recovery.sample = { origin: player, at: now, count: 1 };
      return null;
    }
    sample.at = now;
    sample.count += 1;
    return sample.count >= minimapRecoverySamples ? player : null;
  }

  function waitForMinimapPlayer(now) {
    hold([]);
    if (run.centerReturn) run.centerReturn.progressAt = 0;
    if (!run.missingAt) {
      run.missingAt = now;
      clearPickup();
      Object.assign(run, { lastLoot: [], sceneSeenAt: -Infinity, walkReadyAt: 0, warningFrame: null });
      Object.assign(run.dodge, { keys: [], position: null, movedAt: 0, blocked: '', blockedUntil: 0 });
      for (const cast of Object.values(run.standingCasts)) cast.until = 0;
    }
    if (run.aquaBoss) run.aquaBoss.standingSince = 0;
    report(run.config.stationary ? '原地站樁，等待辨識小地圖位置。' :
      '小地圖位置暫時無法辨識，已停步，等待重新辨識小地圖位置。');
  }

  function pauseAfterPickup(now) {
    hold([]);
    clearPickup();
    run.blocks = 0;
    run.clearPosition = null;
    run.standUntil = now + stationaryPickupPauseMs;
  }

  function sidestep(position, destination, side, now, step = 0.016) {
    const horizontal = Math.abs(destination.x - position.x) > Math.abs(destination.y - position.y);
    return { x: position.x + (horizontal ? 0 : step * side),
      y: position.y + (horizontal ? step * side : 0), until: now + 1400 };
  }

  function rememberCenterTrail(position) {
    run.centerReturn = null;
    const trail = run.centerTrail;
    if (trail.length) {
      const gap = distance(position, trail.at(-1));
      if (gap < 0.010) return;
      if (gap > 0.048) trail.length = 0;
    }
    trail.push(position);
    if (trail.length > 96) trail.shift();
  }

  function walkBackToCenter(position, now, move, templePatrol, field = null) {
    if (field) return walkToFieldCenter(position, now, move, field);
    const stationary = run.config.stationary;
    const recovery = run.centerReturn ??= { attempt: 0, goal: null, progressAt: 0, remaining: 0, waitUntil: 0 };
    const trail = run.centerTrail;
    if (recovery.waitUntil > now) {
      if (move([])) return rememberCenterTrail(position);
      return report('回程受阻，先在原地等待，稍後再試。');
    }
    if (recovery.waitUntil) Object.assign(recovery, { attempt: 0, waitUntil: 0 });
    if (recovery.attempt === 0) {
      while (trail.length && !rules.movement(position, trail.at(-1), 0.0075).length) trail.pop();
      if (!trail.length) recovery.attempt = 1;
    }

    const probing = recovery.attempt === 2 || recovery.attempt === 4;
    const goal = recovery.attempt === 0 ? trail.at(-1) : probing
      ? recovery.goal ?? sidestep(position, run.anchor, recovery.attempt === 2 ? 1 : -1, now, stationary ? 0.016 : 0.038)
      : run.anchor;
    const keys = rules.movement(position, goal, 0.0075);
    const remaining = distance(position, goal);
    if (!recovery.progressAt || !recovery.goal || distance(recovery.goal, goal) > 0.001 || recovery.remaining - remaining >= 0.006) {
      Object.assign(recovery, { goal, progressAt: now, remaining });
    }
    if (!keys.length || !onMinimap(goal) || now - recovery.progressAt >= 1400) {
      if (move([])) return rememberCenterTrail(position);
      recovery.attempt += 1;
      recovery.goal = null;
      recovery.progressAt = 0;
      // 一輪回程最多試原路、直行與兩側繞路，之後放鍵等待，其他副本流程仍可繼續。
      if (recovery.attempt > 5) recovery.waitUntil = now + 2800;
      return;
    }
    if (move(keys, remaining <= 0.024 ? 65 : 0)) return rememberCenterTrail(position);
    report(stationary ? '正在回到原站樁點。' :
      templePatrol ? '正在返回定位點附近的待機範圍。' : '正在返回中央待機範圍。');
  }

  function walkToFieldCenter(position, now, move, field) {
    const returning = run.centerReturn ??= { goal: null, progressAt: 0, remaining: Infinity, blocked: null };
    const stopMovement = () => {
      if (!move([])) report(`${field.label}回程沒有進展，已放開方向鍵，等待新的玩家位置。`);
    };
    if (returning.blocked) {
      if (distance(returning.blocked, position) < 0.025) return stopMovement();
      returning.blocked = null;
      returning.goal = null;
    }
    const goal = field.centerWaypoint(position, field.anchor);
    const remaining = distance(position, goal);
    if (!returning.goal || distance(returning.goal, goal) > 0.001 ||
        !returning.progressAt || returning.remaining - remaining >= 0.009) {
      Object.assign(returning, { goal, remaining, progressAt: now });
    }
    const keys = rules.movement(position, goal, 0.009);
    if (!keys.length || !field.reachable(position, goal) || now - returning.progressAt > 1800) {
      returning.blocked = position;
      return stopMovement();
    }
    if (!move(keys, remaining <= 0.024 ? 65 : 105)) {
      report(run.config.stationary ? `正在回到${field.label}中央站樁點。` : '正在返回中央待機範圍。');
    }
  }

  function readAquaBoss() {
    if (run.battleMap?.name !== '水世界') return null;
    const bar = document.querySelector('#hud .ih .ih-boss');
    const name = bar?.querySelector('.ih-boss-n');
    if (!visible(bar) || !visible(name)) return null;
    const notice = document.querySelector('#hud .ih .ih-next');
    const phase = rules.aquaBossPhase(name.innerText, visible(notice) ? notice.innerText : '');
    if (!phase) return null;
    const fill = bar.querySelector('.ih-mg-g > i.fg, .ih-boss-bar > i');
    const percentText = fill?.style.width || bar.querySelector('.ih-boss-p')?.textContent;
    const percent = percentText?.trim().match(/^(\d+(?:\.\d+)?)%$/u);
    if (percent && Number(percent[1]) === 0) return null;
    return { phase, percent: percent ? Number(percent[1]) : null };
  }

  function walkToAquaBoss(boss, position, now, move) {
    clearPickup();
    const name = boss.phase === 'final' ? '最終頭目海怒斯' : '阻擋最終頭目登場的海怒斯';
    if (!boss.confirmed) {
      hold([]);
      return report(`確認小地圖上${name}的位置。`);
    }
    const goal = rules.aquaBossPositions[boss.phase];
    const distanceToBoss = distance(position, goal);
    if (distanceToBoss <= boss.attackRadius) {
      if (boss.percent !== null && (boss.lastPercent === null || boss.percent < boss.lastPercent)) boss.standingSince = now;
      boss.lastPercent = boss.percent;
      boss.standingSince ||= now;
      // 停住一段時間仍無可見傷害時，向固定王座再靠近一小段，支援短射程技能。
      if (now - boss.standingSince >= 2200 && boss.attackRadius > 4 && boss.percent !== null) {
        boss.attackRadius = 4;
      } else {
        if (move([])) return;
        return report(`已靠近${name}，停步等待遊戲自動攻擊。`);
      }
    } else {
      boss.standingSince = 0;
    }
    const waypoint = rules.aquaBossWaypoint(position, boss.phase);
    const keys = rules.aquaBossMovement(position, waypoint);
    if (move(keys, distanceToBoss < 15 ? 65 : 0)) return;
    if (!keys.length) return report(`等待可通行的水道以靠近${name}。`);
    return report(`沿可通行水道前往${name}。`);
  }

  function prepareTempleOpening(marks, now) {
    const opening = run.templeOpening;
    const projection = marks?.templeProjection;
    const position = projection && marks.player && projection.toWorld(marks.player);
    const starting = opening.phase === 'waiting';
    const atSpawn = position && distance(position, rules.templeOpeningRoute[0]) <= 145;
    const learned = starting && !opening.accepted
      ? rules.skillNames([...document.querySelectorAll(hudSkillIcons)].filter(visible).map(icon => icon.alt)) : [];
    // 開場動畫先顯示 HUD，沒有技能且仍在可核對的出生區時繼續等真正的起手牌。
    if (starting && run.resumed && !opening.seen && !position && !learned.length) opening.probeAt ||= now;
    const unconfirmedResume = !opening.seen && (learned.length || (!position && now - opening.probeAt >= 900));
    if (starting && run.resumed && ((position && !atSpawn) || unconfirmedResume)) {
      run.templeOpening = null;
      return false;
    }

    const hasOpeningSkill = opening.accepted ||
      (opening.seen ? opening.cards.some(card => learned.includes(card.name)) : !run.resumed && learned.length === 1);
    if (starting && !hasOpeningSkill) {
      hold([]);
      report('時間神殿等待確認起手技能。');
      return null;
    }
    const inRange = starting ? atSpawn : position && rules.templeOpeningPassage(position);
    if (!inRange) {
      hold([]);
      opening.progressAt = 0;
      opening.waitingAt ||= now;
      if (now - opening.waitingAt > 2800) {
        if (run.resumed && starting && !projection) {
          run.templeOpening = null;
          return false;
        }
        halt('未辨識時間神殿的走廊或玩家白點，開場定位已停止。');
      } else report('核對時間神殿的小地圖與玩家位置。');
      return null;
    }
    if (starting) Object.assign(opening, { phase: 'walking', segment: 1, progressAt: 0 });
    opening.waitingAt = 0;
    return { projection, position };
  }

  function walkToTempleTurn(position, minimapPosition, now, move) {
    const opening = run.templeOpening;
    let remaining = distance(position, rules.templeOpeningRoute[opening.segment]);
    if (remaining <= rules.templeArrivalRadius) {
      if (opening.segment === rules.templeOpeningRoute.length - 1) {
        hold([]);
        run.anchor = minimapPosition;
        run.templeOpening = null;
        report('已抵達時間神殿第一個轉彎。');
        return;
      }
      opening.segment += 1;
      opening.progressAt = 0;
      remaining = distance(position, rules.templeOpeningRoute[opening.segment]);
    }

    const keys = rules.templeOpeningMovement(position, opening.segment);
    const pulse = remaining < 220 ? 55 : 105;
    if (move(keys, pulse)) {
      opening.progressAt = 0;
      return;
    }
    if (!opening.progressAt || opening.remaining - remaining >= 45) {
      opening.progressAt = now;
      opening.remaining = remaining;
    } else if (now - opening.progressAt > 2200) {
      return halt('時間神殿開場走位沒有進展，已放開方向鍵。');
    }
    report('沿回憶之路前往時間神殿第一個轉彎。');
  }

  function walk(canvas, now) {
    const { stationary, noPickup } = run.config;
    const templePatrol = !stationary && run.battleMap?.name === '時間神殿';
    if (noPickup && !run.templeOpening) return standWithoutPickup();
    const aquaHud = readAquaBoss();
    if (!aquaHud) run.aquaBoss = null;
    else if (run.aquaBoss?.phase !== aquaHud.phase) {
      run.aquaBoss = { phase: aquaHud.phase, confirmed: false, attackRadius: rules.aquaAttackRadius,
        seenAt: now, standingSince: 0, lastPercent: null };
    }
    const boss = run.aquaBoss;
    const recoverPlayer = !run.templeOpening;
    const stationaryPickup = stationary && !boss;
    const initializingPlayer = run.position === null || (stationary && run.position === undefined);
    const requireUniquePlayer = recoverPlayer && (initializingPlayer || run.playerRecovery !== null ||
      (run.missingAt && now - run.missingAt >= minimapRecoveryDelayMs));
    const marks = readMinimap(canvas, boss?.phase ?? null, true, requireUniquePlayer);
    const field = marks?.field;
    if (field) {
      if (!run.battleMap) {
        run.battleMap = rules.maps.find(map => map.name === field.name);
        saveCheckpoint(false);
      }
      if (!run.anchor || run.anchorMap !== field.name || distance(run.anchor, field.anchor) > 0.0025) {
        // 中途確認地圖後，以該地圖的出生點取代暫時座標。
        run.anchor = field.anchor;
        run.anchorMap = field.name;
        run.centerTrail.length = 0;
        run.centerReturn = null;
        clearPickup();
      }
    } else if (!run.battleMap && centralMaps.has(run.config.map?.name)) {
      hold([]);
      return report(run.config.map.name === rules.iceFieldName ? '等待確認冰原小地圖，先停止走位。' :
        '等待確認露臺小地圖，先停止走位。');
    }
    if (boss) {
      boss.percent = aquaHud.percent;
      // 白點、掉落及分身可能遮住首領點，持續可見的主血條可確認已知固定王位。
      boss.confirmed ||= Boolean(marks?.boss) || now - boss.seenAt >= aquaBossConfirmationMs;
    }
    const passage = run.templeOpening ? prepareTempleOpening(marks, now) : false;
    if (passage === null) return;
    if (noPickup && !passage) return standWithoutPickup();
    let position = marks?.player;
    if (requireUniquePlayer) position = confirmMinimapPlayer(position, now);
    else if (recoverPlayer && (run.missingAt || field) && position && run.position &&
        distance(position, run.position) > minimapContinuityDistance) {
      // 舊座標只用於連續追蹤；較大的跳點必須從下一幀起重新核對是否唯一。
      run.playerRecovery = { sample: null };
      position = null;
    }
    if (!position) return waitForMinimapPlayer(now);
    const previous = run.position ?? position;
    const resumedTracking = Boolean(run.missingAt);
    run.missingAt = 0;
    run.playerRecovery = null;
    run.position = position;
    if (passage && noPickup) {
      return walkToTempleTurn(passage.position, position, now, (keys, pulse) => hold(keys, pulse));
    }
    const projection = boss && rules.aquaProjection(canvas.width, canvas.height, canvas.width / Math.max(1, canvas.clientWidth));
    const aquaPosition = projection && projection.toChart(position);
    const scene = prepareMagnetView();
    const warnings = scene && run.magnetView.readHazards(now);
    if (warnings && run.warningFrame?.read !== warnings) run.warningFrame = { read: warnings, position };
    const captured = run.warningFrame?.position ?? position;
    const worldWidth = passage ? canvas.width / passage.projection.scale : field?.worldWidth ?? groundWidth;
    const worldHeight = passage ? canvas.height / passage.projection.scale : field?.worldHeight ?? groundHeight;
    const shiftX = (position.x - captured.x) * worldWidth;
    const shiftY = (position.y - captured.y) * worldHeight;
    // 以原有場景投影估計玩家腳底，保留約一個角色影子的邊緣緩衝。
    const footprint = [[0, 0], [-14, 0], [14, 0], [0, -12], [0, 12]];
    const unsafe = warnings && ((x, y) => footprint.some(([dx, dy]) =>
      warnings(0.5 + (x + dx + shiftX) / scene.clientWidth, 0.49 + (y + dy + shiftY) / scene.clientHeight)));
    const allowed = (x, y) => {
      const point = { x: position.x + x / worldWidth, y: position.y + y / worldHeight };
      return onMinimap(point) && Math.abs(x + shiftX) < Math.min(scene.clientWidth * 0.43, 435) &&
        Math.abs(y + shiftY) < Math.min(scene.clientHeight * 0.42, 335) &&
        (!field || (field.reachable(position, point) && (!field.central(position) || field.central(point)))) &&
        (!passage || rules.templeOpeningPassage({ x: passage.position.x + x, y: passage.position.y + y }, 25)) &&
        (!projection || rules.aquaPassage(aquaPosition, projection.toChart(point), 0));
    };
    const traveled = resumedTracking ? 0 : Math.hypot((position.x - previous.x) * worldWidth, (position.y - previous.y) * worldHeight);
    const lookahead = Math.min(144, Math.max(72, traveled + 24));
    const dodgeState = run.dodge;
    if (dodgeState.position && distance(position, dodgeState.position) >= 0.006) {
      dodgeState.position = position;
      dodgeState.movedAt = now;
    } else if (dodgeState.keys.length && now - dodgeState.movedAt > 780) {
      dodgeState.blocked = dodgeState.keys.join(' ');
      dodgeState.blockedUntil = now + 900;
    }
    const move = (keys, pulseMs = 0, allowStandingCast = false) => {
      const blocked = now < dodgeState.blockedUntil ? dodgeState.blocked : '';
      const dodge = unsafe ? rules.avoidWarning(unsafe, allowed, keys, dodgeState.keys, blocked, lookahead) : null;
      if (dodge?.join(' ') !== dodgeState.keys.join(' ')) {
        dodgeState.position = dodge?.length ? position : null;
        dodgeState.movedAt = now;
      }
      dodgeState.keys = dodge ?? [];
      if (!dodge && unsafe && allowStandingCast) {
        const ready = observeStandingCasts(marks.image, position, now);
        if (holdForStandingCast(ready, position, now)) return true;
      }
      const movementPulse = (field || stationaryPickup) && !passage ? Math.min(pulseMs || stationaryMovePulseMs, stationaryMovePulseMs)
        : dodge && !passage ? 0 : pulseMs;
      hold(dodge ?? keys, movementPulse);
      if (!dodge) return false;
      if (stationaryPickup && !passage) clearPickup();
      run.progressAt = 0;
      if (boss) boss.standingSince = 0;
      report(dodge.length ? '避開地面的紅色預警。' : '前方紅色預警，等待可通行方向。');
      return true;
    };
    if (passage) {
      if (unsafe?.(0, 0) && move([], 105)) {
        run.templeOpening.progressAt = 0;
        return;
      }
      return walkToTempleTurn(passage.position, position, now, move);
    }
    const inFieldCenter = field?.central(position);
    const centralStatus = field?.name === rules.terraceFieldName ? '在露臺中央島' : '在冰原中央';
    run.anchor ??= position;
    const anchorDistance = distance(run.anchor, position);
    const outsidePatrol = field ? anchorDistance > 0.025 : !rules.inPatrolArea(run.anchor, position, 0.009);
    if ((!stationary && !outsidePatrol) || distance(position, previous) > minimapContinuityDistance) {
      run.centerTrail.length = 0;
      run.centerReturn = null;
    }
    if (unsafe?.(0, 0) && move([])) {
      if (!stationary || stationaryPickup) rememberCenterTrail(position);
      return;
    }
    if (field && !inFieldCenter) {
      clearPickup();
      return walkBackToCenter(position, now, move, false, field);
    }
    if (!outsidePatrol) run.returnToAnchor = false;
    else if (!stationary && anchorDistance > pickupRadius + pickupOvershoot) run.returnToAnchor = true;
    const canPickUp = point => {
      if (run.returnToAnchor) return false;
      if (field && (!field.central(point) || !field.reachable(position, point))) return false;
      return distance(run.anchor, point) <= (stationaryPickup ? stationaryPickupRadius : pickupRadius);
    };
    const canHeal = point => boss ? distance(position, point) <= pickupRadius &&
      (!projection || rules.aquaPassage(aquaPosition, projection.toChart(point), 0)) : canPickUp(point);
    run.ignored = run.ignored.filter(mark => mark.until > now);

    // 要連續兩次看到相近的彩色環才追蹤，避免把單幀怪物或特效當掉落物。
    const candidates = marks.loot.filter(mark =>
      canPickUp(mark) &&
      run.lastLoot.some(previous => distance(mark, previous) < 0.015) &&
      !run.ignored.some(ignored => ignored.kind !== 'potion' && distance(mark, ignored) < 0.025));
    run.lastLoot = marks.loot;
    candidates.sort((a, b) => distance(a, position) - distance(b, position));
    // 鏡頭移動時圖示可能短暫漏判，保留剛定位的拾取目的地。
    const follow = (kind, withinRange = canPickUp) => !stationaryPickup && run.targetKind === kind && withinRange(run.target) &&
      (!stationary || distance(position, run.target) > 0.018) &&
      now - run.sceneSeenAt <= sceneTrackingGraceMs ? run.target : null;
    const lowHealth = (!run.returnToAnchor || boss) && needsHealing();
    const potionPoint = lowHealth ? sceneTarget(scene, position, now, 'potion', field) : null;
    const seenPotion = potionPoint && canHeal(potionPoint) &&
      (!stationary || run.targetKind !== 'potion' || distance(potionPoint, run.target) <= 0.030) ? potionPoint : null;
    const potion = seenPotion ?? (lowHealth ? follow('potion', canHeal) : null);
    if (boss) {
      if (!potion) {
        if (!stationary) rememberCenterTrail(position);
        return walkToAquaBoss(boss, aquaPosition, now, move);
      }
      boss.standingSince = 0;
    }
    const magnetPoint = !potion && !run.returnToAnchor ? sceneTarget(scene, position, now, 'magnet', field) : null;
    const seenMagnet = magnetPoint && canPickUp(magnetPoint) &&
      (!stationary || !run.target || (run.targetKind === 'magnet' && distance(magnetPoint, run.target) <= 0.030)) ? magnetPoint : null;
    const priority = potion ?? seenMagnet ?? follow('magnet');
    const priorityKind = potion ? 'potion' : 'magnet';
    if (seenPotion || seenMagnet) run.sceneSeenAt = now;
    const tracked = run.targetKind === 'loot' && candidates.find(mark =>
      distance(mark, run.target) < (stationaryPickup ? stationaryLootTrackingTolerance : 0.025));
    if (stationary) {
      if (stationaryPickup) {
        const sameSceneTarget = priority && run.targetKind === priorityKind &&
          distance(priority, run.target) <= stationarySceneTrackingTolerance;
        if (run.target && !tracked && !sameSceneTarget) pauseAfterPickup(now);
        const atAnchor = !rules.movement(position, run.anchor, stationaryAnchorTolerance).length;
        if (!atAnchor && (!run.target || run.centerReturn)) return walkBackToCenter(position, now, move, templePatrol, field);
        if (atAnchor && run.centerReturn) {
          run.centerReturn = null;
          run.centerTrail.length = 0;
          pauseAfterPickup(now);
        }
      } else if (run.target && !priority && !tracked) pauseAfterPickup(now);
      const awaitingDrop = !priority && !tracked && !candidates.length;
      if (awaitingDrop) run.walkReadyAt = 0;
      if ((!boss && now < run.standUntil) || awaitingDrop) {
        hold([]);
        return report(field ? `${centralStatus}等待掉落。` : '原地站樁，等待下一件掉落。');
      }
    }
    if (!run.startedWalking && !outsidePatrol) {
      const hasDrop = Boolean(priority) || candidates.length > 0;
      if (hasDrop) run.walkReadyAt ||= now + 650;
      else run.walkReadyAt = 0;
      if (!priority && (!hasDrop || (run.magnetView && now < run.walkReadyAt))) {
        hold([]);
        run.progressAt = 0;
        if (field) report(`${centralStatus}${hasDrop ? '確認附近掉落。' : '等待掉落。'}`);
        else if (stationary) report('原地站樁，確認附近掉落。');
        else if (templePatrol) report(hasDrop ? '在定位點確認附近掉落。' : '在定位點等待附近掉落。');
        else if (run.resumed) report(hasDrop ? '在接續位置確認附近掉落。' : '在接續位置等待附近掉落。');
        else report(hasDrop ? '開場在中央確認第一批掉落。' : '開場在中央等待掉落。');
        return;
      }
      run.startedWalking = true;
    }
    if (priority) {
      if (run.targetKind !== priorityKind || distance(run.target, priority) > 0.030) clearPickup();
      run.target = priority;
      run.targetKind = priorityKind;
    } else if (tracked) {
      run.target = tracked;
    } else if (run.target || candidates.length) {
      clearPickup();
      run.target = candidates[0] ?? null;
      run.targetKind = run.target ? 'loot' : null;
    }
    const patrolWaiting = !stationary && !potion && now < run.patrolWaitUntil;
    if (!stationary && outsidePatrol && (!run.target || patrolWaiting)) {
      run.progressAt = 0;
      run.blocks = 0;
      return walkBackToCenter(position, now, move, templePatrol, field);
    }
    if (field && !run.target) {
      hold([]);
      return report(`${centralStatus}等待掉落。`);
    }
    if (!stationary || stationaryPickup) rememberCenterTrail(position);
    if (patrolWaiting) {
      if (move([])) return;
      return report('附近走位受阻，先在原地等待，稍後再試。');
    }
    if (run.detour && (!run.target || now > run.detour.until || distance(position, run.detour) < 0.015)) {
      run.detour = null;
    }

    const [dx, dy] = route[run.waypoint];
    const destination = run.detour ?? run.target ?? { x: run.anchor.x + dx, y: run.anchor.y + dy };
    const keys = rules.movement(position, destination, run.target && !run.detour ? 0.0065 : 0.010);
    if (!keys.length) {
      hold([]);
      if (run.target && !run.detour) {
        run.pickupAt ||= now;
        report(run.targetKind === 'potion' ? '已靠近藥水，等待拾取。'
          : run.targetKind === 'magnet' ? '已靠近磁鐵，等待拾取。' : '已靠近掉落位置，等待拾取。');
        if (now - run.pickupAt >= 850) {
          run.ignored.push({ ...run.target, kind: run.targetKind, until: now + 3600 });
          if (stationary) return pauseAfterPickup(now);
          clearPickup();
        }
      } else if (!run.detour) {
        run.waypoint = (run.waypoint + 1) % route.length;
      }
      run.progressAt = 0;
      return;
    }
    if (!run.progressAt || distance(position, run.progressPosition) >= 0.006) {
      run.progressPosition = position;
      run.progressAt = now;
      if (distance(position, run.clearPosition ?? position) > 0.020) {
        run.blocks = 0;
        run.clearPosition = position;
      }
      run.clearPosition ??= position;
    } else if (now - run.progressAt > 1700) {
      hold([]);
      run.progressAt = 0;
      run.blocks += 1;
      if (run.blocks >= 5 && stationary) return halt('走位沒有進展。可能被地形擋住，或遊戲未接受方向鍵。');
      if (run.target && run.blocks <= 2) {
        const detour = sidestep(position, destination, run.blocks % 2 === 1 ? 1 : -1, now);
        const radius = stationaryPickup ? stationaryPickupRadius : pickupRadius;
        run.detour = onMinimap(detour) && distance(run.anchor, detour) <= radius &&
          (!field || (field.central(detour) && field.reachable(position, detour))) ? detour : null;
      } else {
        if (run.target) run.ignored.push({ ...run.target, kind: run.targetKind, until: now + 5000 });
        if (stationary) return pauseAfterPickup(now);
        clearPickup();
        run.waypoint = (run.waypoint + 1) % route.length;
        if (run.blocks >= 5) {
          run.blocks = 0;
          run.patrolWaitUntil = now + 2800;
        }
      }
      return;
    }
    if (move(keys, 0, !run.detour && run.targetKind !== 'potion')) return;
    const walking = run.targetKind === 'potion' ? '血量 70% 以下，優先走向補血藥水。'
      : run.targetKind === 'magnet' ? '優先走向磁鐵。' : run.target ? '朝寶箱或裝備移動。'
      : templePatrol ? '在定位點附近小範圍走位。'
      : run.resumed ? '在接續位置附近小範圍走位。' : '在出生點附近小範圍走位。';
    report(walking);
  }

  function walkZakum(canvas, now) {
    const raid = run.raid;
    const hud = canvas.closest('.ih');
    if (hud !== raid.hud || visible(hud.querySelector('.ix-team'))) {
      return halt('無法確認仍是本場單人炎魔，已停止移動。');
    }
    const marks = readMinimap(canvas, null, true, true);
    const position = marks?.player;
    const dpr = canvas.width / Math.max(1, canvas.clientWidth);
    const chart = position && zakum.projection(canvas.width, canvas.height, dpr);
    if (!chart) return waitForMinimapPlayer(now);
    run.missingAt = 0;
    const world = chart.toWorld(position.x * canvas.width, position.y * canvas.height);
    const next = zakum.route(raid, marks.image, chart, world, dpr, hud, now);
    if (!next.target) {
      hold([]);
      return report(next.message);
    }
    const keys = rules.movement(world, next.target, next.tolerance);
    const scene = prepareMagnetView();
    const warning = scene && run.magnetView.readHazards(now);
    const dodge = warning && rules.avoidWarning((x, y) => warning(0.5 + x / scene.clientWidth, 0.49 + y / scene.clientHeight),
      (x, y) => Math.abs(world.x + x) <= 650 && world.y + y >= -950 && world.y + y <= 2850, keys, [], '', 75);
    hold(dodge ?? keys, 150);
    report(dodge?.length ? '避開地面的紅色預警。' : next.message);
  }

  function raidAction(button, key, now, message) {
    if (!enabled(button) || !commission.exposed(button)) return;
    const raid = run.raid;
    if (raid.action?.key === key) return;
    raid.action = { key, at: now };
    run.nextAt = now + 380;
    report(message);
    button.click();
  }

  function moveToZakumPortal(screen, now) {
    const raid = run.raid;
    if (screen.type !== 'camp' || gameJob() !== run.config.job) {
      hold([]);
      raid.campWaitAt ??= now;
      if (now - raid.campWaitAt > 10000) halt('請關閉目前視窗，再到獵人營地開啟副本入口。');
      return;
    }
    raid.campWaitAt = null;
    if (raid.action?.key === 'portal') return;
    const canvas = document.getElementById('cv');
    if (!visible(canvas)) return halt('找不到營地畫布，請在遊戲開啟副本入口後再開始。');
    if (now < (raid.scanAt ?? 0)) return;
    raid.scanAt = now + 240;
    raid.portalVision ??= {};
    let portal = null;
    try { portal = zakum.locatePortal(canvas, raid.portalVision); } catch { /* 讀不到畫布時繼續尋門或提示手動接續。 */ }
    if (portal) {
      const rect = canvas.getBoundingClientRect();
      const clientX = rect.left + portal.x;
      const clientY = rect.top + portal.y - 8;
      hold([]);
      if (document.elementsFromPoint(clientX, clientY).find(element => element !== host) !== canvas) {
        return halt('副本門被畫面遮住，請先在營地開啟副本入口。');
      }
      raid.action = { key: 'portal', at: now };
      report('開啟畫面上的副本入口。');
      canvas.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerType: 'mouse', button: 0, clientX, clientY }));
      return;
    }
    raid.searchAt ??= now;
    const elapsed = now - raid.searchAt;
    if (elapsed > 21000) return halt('未能辨識營地的副本門。請點遊戲中的「副本入口」後再開始。');
    hold([elapsed < 8000 ? 'ArrowRight' : 'ArrowLeft']);
    report('在營地尋找「副本入口」。');
  }

  function handleZakumBoundary(screen, now) {
    const raid = run.raid;
    if (run.phase === 'zakum-return') {
      hold([]);
      if (screen.type === 'camp' && gameJob() === run.config.job) {
        raid.campAt ??= now;
        if (now - raid.campAt < 260) return;
        clearCheckpoint();
        run.done += 1;
        const message = `已領取通關寶箱，完成 ${run.done} 場單人炎魔並返回獵人營地。`;
        if (stopAtCamp(message)) return;
        run.raid = {};
        run.phase = 'camp';
        return report(message);
      }
      raid.campAt = null;
      if (now - raid.action.at > 12000) return halt('未確認返回獵人營地，這場未計入完成場次。');
      return;
    }
    const room = zakum.readRoom(visible, enabled);
    if (room?.error) return halt(room.error);
    if (run.phase === 'zakum-launch') {
      hold([]);
      const map = battleIntroMap();
      const canvas = battleMinimap();
      const hud = canvas?.closest('.ih');
      if ((map && map !== zakum.map) || (hud && visible(hud.querySelector('.ix-team'))) ||
          (hud && raid.openingHud && raid.openingHud !== hud)) {
        return halt('進場後辨識到其他地圖或多人隊伍，已停止。');
      }
      if (hud && (map === zakum.map || /^第 1 關/u.test(clean(hud.querySelector('.ih-next')?.innerText ?? '')))) {
        run.battleMap = zakum.map;
        raid.hud = hud;
        run.phase = 'battle';
        saveCheckpoint(false);
        report('已確認殘暴炎魔單人戰鬥。');
        return;
      }
      if (!room && hud && screen.type === 'cards' && screen.opening && screen.chooser?.closest('#modal > .modal-layer.ic-dim') &&
          [...document.querySelectorAll(dialogLayers)].filter(visible).every(layer =>
            layer.contains(screen.chooser) || screen.chooser.contains(layer))) {
        raid.openingHud = hud;
        raid.openingAt = now;
        return true;
      }
      const timeout = room ? 16000 : 55000;
      if (now - (raid.openingAt ?? raid.action.at) > timeout) return halt('無法在時間內確認進入殘暴炎魔。');
      return;
    }
    if (raid.action && now - raid.action.at > 15000) return halt('副本入口沒有回應，請核對畫面的入場限制。');
    if (room?.phase === 'idle') {
      if (room.input && !raid.code) {
        raid.code = Array.from(crypto.getRandomValues(new Uint8Array(8)), byte => (byte % 36).toString(36)).join('');
      }
      if (room.input) {
        room.input.value = raid.code;
        return raidAction(room.button, 'private', now, '開啟未公開的臨時密碼房。');
      }
      return raidAction(room.button, 'password', now, '選擇密碼房。');
    }
    if (room?.phase === 'search') {
      if (raid.action?.key === 'private') raid.action = { key: 'joined', at: now };
      if (!raid.code) return halt('請由助手從副本入口建立本場單人密碼房。');
      const desired = run.config.difficulty;
      if (room.choosing) {
        const choices = room.stages.filter(button => clean(button.querySelector('.tx')?.childNodes[0]?.textContent ?? '') === zakum.map.name);
        if (choices.length !== 1) return halt('關卡清單沒有唯一的「殘暴炎魔」。');
        const [option] = choices;
        if (!option.classList.contains('on')) return raidAction(option, 'stage', now, '選擇殘暴炎魔。');
        if (desired) {
          const difficulty = room.difficulties.find(button => clean(button.innerText) === desired);
          if (!difficulty) return halt(`遊戲未提供「${desired}」的炎魔難度。`);
          if (!difficulty.classList.contains('on')) return raidAction(difficulty, 'difficulty', now, `選擇難度「${desired}」。`);
        }
        return raidAction(room.button, 'confirmed', now, '確認炎魔關卡與難度。');
      }
      if (room.stage !== zakum.map.name || desired && room.difficulty !== desired) {
        return raidAction(room.button, 'select', now, '開啟換關卡與難度設定。');
      }
      if (room.start && room.job !== run.config.job) return halt(`請先核對並切換至「${run.config.job}」。`);
      if (!room.start) return hold([]);
      raidAction(room.start, 'start', now, '從未公開的密碼房單人出發。');
      if (raid.action?.key === 'start') {
        run.phase = 'zakum-launch';
        newPatrol();
      }
      return;
    }
    if (room || screen.type === 'wrong-job') return hold([]);
    return moveToZakumPortal(screen, now);
  }

  function handleZakumReward(screen, now) {
    hold([]);
    const raid = run.raid;
    if (!raid.hud) return halt('無法把這個通關寶箱核對至本場單人炎魔。');
    if (screen.type === 'zakum-reward' && (battleMinimap()?.closest('.ih') !== raid.hud ||
        visible(raid.hud.querySelector('.ix-team')))) return halt('通關寶箱的副本身分已改變，請手動確認。');
    if (screen.type !== 'zakum-reward') {
      if (screen.type !== 'zakum-result') return halt('並非本場殘暴炎魔的正式結算。');
      if (!screen.won) return halt('本場炎魔未通關。請在遊戲結算確認結果。');
      if (!raid.takeSent || raid.panel?.isConnected) return halt('無法確認已收下本場通關寶箱，請在遊戲核對結果。');
      if (!screen.button) return halt('炎魔結算缺少可辨識的返回營地按鈕。');
      raidAction(screen.button, 'return', now, '通關寶箱已收下，返回獵人營地。');
      if (raid.action?.key === 'return') run.phase = 'zakum-return';
      return;
    }
    const { panel, status, choices, info, take, retry, seat } = screen.reward;
    if (raid.panel && raid.panel !== panel) return halt('通關寶箱視窗已變更，請確認本場獎勵。');
    raid.panel = panel;
    raid.rewardAt ??= now;
    if (raid.seat && seat && raid.seat !== seat) return halt('已選的箱位變更，請手動核對。');
    raid.seat ??= seat;
    if (status === 'failed') return halt(info || '本場無法確認領取通關寶箱，請核對遊戲訊息。');
    if (status === 'unknown' || now - raid.rewardAt > 24000) return halt('開箱狀態未能確認，請在遊戲查看通關寶箱。');
    if (status === 'retryable') {
      if (raid.retried) return halt(info);
      raidAction(retry, 'retry', now, '連線暫時中斷，以同一箱位再試一次。');
      if (raid.action?.key === 'retry') {
        raid.retried = true;
        raid.rewardAt = now;
      }
      return;
    }
    if (status === 'choose' && !raid.takeSent) {
      const first = choices.find(commission.exposed);
      if (first) return raidAction(first, 'pick', now, '選擇第一個可選的通關寶箱。');
    }
    if (status === 'ready') {
      raidAction(take, 'take', now, '確認開出的獎勵，按下收下。');
      raid.takeSent = raid.action?.key === 'take';
      return;
    }
    report('等待通關寶箱翻開。');
  }

  function standWithoutPickup() {
    hold([]);
    report('站樁不拾取，原地等待。');
  }

  function newPatrol() {
    run.magnetView?.close();
    Object.assign(run, { anchor: null, anchorMap: null, position: undefined, minimap: null, copy: null, context: null, minimapWork: null,
      missingAt: 0, playerRecovery: null, cardExitAt: undefined, target: null,
      targetKind: null, scene: null, magnetView: null, sceneSeenAt: -Infinity, aquaBoss: null, warningFrame: null,
      standingCasts: {},
      dodge: { keys: [], position: null, movedAt: 0, blocked: '', blockedUntil: 0 },
      lastLoot: [], ignored: [], waypoint: 0, pickupAt: 0, centerTrail: [], centerReturn: null, patrolWaitUntil: 0,
      progressAt: 0, blocks: 0, clearPosition: null, detour: null, startedWalking: false, walkReadyAt: 0, standUntil: 0, returnToAnchor: false,
      openingPicked: new Set(), pendingOpening: null, pendingCastToggle: null, finishedCastToggles: new Set(),
      templeOpening: run.battleMap?.name === '時間神殿' ? { phase: 'waiting', cards: [] } : null });
  }

  function handleCommission(screen, now) {
    hold([]);
    const state = run.commission;
    const action = commission.next(state, screen, now);
    if (action.progress) {
      const { completed, delivered } = action.progress;
      commissionStatus.hidden = false;
      commissionStatus.textContent = `第 ${run.done} 場拓荒委託 ${completed}/9 · 本場交付 ${delivered} 件`;
    }
    if (action.type === 'wait') return;
    if (action.type === 'stop') return halt(action.message);
    if (action.type === 'done') {
      run.phase = 'merchant';
      return report(merchant.requiresRingAudit(run.config) ? '準備核對背包及 Reboot 戒指。' : '準備前往摩根武器商人。');
    }
    if (!enabled(action.button) || !commission.exposed(action.button)) {
      const result = commission.wait(state, now, '拓荒委託的操作被遮住或無法點擊，已停止販售。');
      if (result.type === 'stop') return halt(result.message);
      return;
    }
    if (action.target) state.target = action.target;
    report(action.message);
    commission.move(state, action.stage, now);
    action.button.click();
  }

  function closeSaleShop(screen, now) {
    if (!enabled(screen.close) || !commission.exposed(screen.close)) {
      return halt('無法操作摩根商店的關閉按鈕，請確認遊戲畫面。');
    }
    run.saleReturn.closing = true;
    return click(screen.close, screen, now, '關閉摩根商店，等待確認返回獵人營地。');
  }

  function beginSaleReturn(screen, now, inventory, message) {
    run.phase = 'sale-return';
    run.saleReturn = { inventory, expires: now + 9000 };
    return screen.type === 'merchant' ? closeSaleShop(screen, now) : click(screen.action.button, screen, now, message);
  }

  function handleSaleReturn(screen, now) {
    const returning = run.saleReturn;
    if (now >= returning.expires) return halt(saleReturnTimeout);
    if (screen.type === 'camp' && commission.exposed(screen.button)) {
      if (returning.campButton !== screen.button) {
        returning.campButton = screen.button;
        returning.campAt = now;
      }
      if (now - returning.campAt < 260) return;
      const ringMessage = run.ringsLocked ? `累計新上鎖 ${run.ringsLocked} 枚 Reboot 戒指。` : '';
      const message = `已完成 ${run.done} 場，累計賣出 ${run.sold} 件裝備。本場出售上限為${merchant.saleCeilings[run.config.saleCeiling]}。${ringMessage}已返回獵人營地。`;
      if (stopAtCamp(message)) return;
      run.phase = 'camp';
      return report(message);
    }
    returning.campButton = null;
    if (screen.type === 'merchant' && !returning.closing && screen.inventory === returning.inventory) {
      return closeSaleShop(screen, now);
    }
  }

  function handleMerchant(screen, now) {
    const needsAudit = merchant.requiresRingAudit(run.config);
    if (screen.type === 'ring-bag') {
      const { action } = screen;
      if (run.ringLock) {
        if (!merchant.sameInventory(run.ringRoster, action.items, run.ringLock)) {
          return halt('無法核對 Reboot 戒指上鎖後的完整背包，已停止販售。');
        }
        run.ringLock = null;
        run.ringsLocked += 1;
      } else if (run.ringRoster && !merchant.sameInventory(run.ringRoster, action.items)) {
        return halt('核對 Reboot 戒指期間背包已變更，已停止販售。');
      }
      if (action.items) run.ringRoster = action.items;
      if (['select', 'lock'].includes(action.type)) action.button?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      if (!enabled(action.button) || !commission.exposed(action.button)) return halt('無法核對完整背包或戒指的上鎖按鈕，已停止販售。');
      switch (action.type) {
        case 'bag': return click(action.button, screen, now, '開啟角色背包。');
        case 'gear': return click(action.button, screen, now, '開啟背包的裝備分頁。');
        case 'all': return click(action.button, screen, now, '查看全部裝備。');
        case 'select': return click(action.button, screen, now, `檢查「${action.name}」。`);
        case 'lock':
          run.ringLock = action.index;
          return click(action.button, screen, now, `上鎖「${action.name}」。`);
        case 'checked': {
          // Take another full inventory reading before leaving the equipment tab.
          run.ringCheckedAt ??= now;
          if (now - run.ringCheckedAt < 280) return;
          run.ringAudit = action.items;
          const count = [...action.items.values()].filter(item => item.ring).length;
          const message = count ? `已核對 ${count} 枚 Reboot 戒指都已上鎖。` : '背包沒有 Reboot 戒指，準備販售。';
          return click(action.button, screen, now, message);
        }
      }
    }

    if (screen.type === 'camp') {
      if (run.sale) return halt('售出畫面已關閉，但背包格數未核對成功。');
      if (needsAudit && !run.ringAudit) {
        if (run.ringLock || !screen.character) return halt('無法核對 Reboot 戒指的背包狀態，已停止販售。');
        return click(screen.character, screen, now, '打開角色背包，檢查 Reboot 戒指。');
      }
      run.campSeenAt ||= now;
      run.travelAt ||= now;
      if (now - run.travelAt < 3100) {
        hold(['ArrowRight']);
        return report('從營地出發點走向摩根武器商人。');
      }
      hold([]);
      if (run.interactionAt) {
        if (now - Math.max(run.interactionAt, run.campSeenAt) <= 2800) return;
        if (run.interactionRetried) return halt('未開啟摩根武器商店，請確認營地站位。');
        run.interactionRetried = true;
      }
      run.interactionAt = now;
      sendKey('keydown', 'KeyF');
      sendKey('keyup', 'KeyF');
      return report(run.interactionRetried ? '再次與摩根武器商人交談。' : '與摩根武器商人交談。');
    }

    if (needsAudit && !run.ringAudit) return halt('完整背包與 Reboot 戒指的上鎖狀態尚未核對，已停止販售。');

    if (screen.type === 'merchant') {
      if (run.sale) {
        if (screen.inventory !== run.inventoryBefore - run.sale.count) {
          if (now - run.sale.at > 6000) halt('售出畫面已關閉，但背包格數未核對成功。');
          return;
        }
        run.sold += run.sale.count;
        return beginSaleReturn(screen, now, screen.inventory);
      }
      if (screen.inventory === null || (needsAudit && screen.inventory !== run.ringAudit.size)) {
        return halt('摩根商店的背包格數無法核對。');
      }
      if (screen.inventory === 0) return beginSaleReturn(screen, now, 0);
      if (!enabled(screen.button) || !commission.exposed(screen.button)) return halt('摩根商店的一鍵賣入口無法操作。');
      run.inventoryBefore = screen.inventory;
      return click(screen.button, screen, now, '開啟一鍵賣裝備。');
    }

    if (run.sale) {
      if (now - run.sale.at > 6000) halt('送出一鍵賣後，無法確認背包格數。');
      return;
    }
    const { action, bulk, shop } = screen;
    const receipt = run.saleArm;
    const ceiling = merchant.saleCeilings[run.config.saleCeiling];
    if (action.type === 'stop' || !enabled(action.button) || !commission.exposed(action.button)) {
      return halt(action.reason ?? '販售面板缺少可辨識且可操作的按鈕。');
    }
    if (run.inventoryBefore === null || merchant.inventoryCount(shop) !== run.inventoryBefore) {
      return halt('一鍵賣期間背包格數已變更，已停止販售。');
    }
    if (receipt && (action.type !== 'armed' || action.signature !== receipt.signature)) {
      return halt('一鍵賣二次確認前的裝備或篩選已變更，已停止販售。');
    }
    if (action.type === 'filter') return click(action.button, screen, now, `設定出售品階為${ceiling}。`);
    if (action.type === 'empty') {
      return beginSaleReturn(screen, now, run.inventoryBefore, `背包沒有${ceiling}的可售裝備，取消一鍵賣。`);
    }
    if (action.count > run.inventoryBefore) return halt('待出售件數超出商店顯示的背包數量。');
    if (action.type === 'arm') {
      run.saleArm = { bulk, signature: action.signature, expires: now + 2400 };
      return click(action.button, screen, now, `核對 ${action.count} 件裝備的二次確認。`);
    }
    if (action.type === 'armed' && !receipt) return halt('一鍵賣已有外來二次確認，請手動核對。');
    run.saleArm = null;
    run.sale = { count: action.count, at: now };
    return click(action.button, screen, now, `送出本場 ${action.count} 件待售裝備。`);
  }

  const battleScreens = ['battle', 'chest', 'stored-upgrades', 'result'];

  function pendingProgress(pending, screen, stableCards, launchBattle) {
    const { type, key } = screen;
    switch (pending.type) {
      case 'cards':
        return type === 'cards' ? stableCards && !sameCardView(pending, screen) : battleScreens.includes(type);
      case 'camp':
        return type === (run.phase === 'merchant' ? 'ring-bag' : 'map');
      case 'map':
        return run.phase === 'launch' ? stableCards || launchBattle : type === 'map' && key !== pending.key;
      case 'chest':
      case 'stored-upgrades':
        return stableCards || (battleScreens.includes(type) && key !== pending.key);
      case 'result':
        return type === 'camp' || (run.phase === 'commission' && type === 'commission' && Boolean(screen.board));
      case 'ring-bag':
        return (type === 'ring-bag' && key !== pending.key) || (type === 'camp' && Boolean(run.ringAudit));
      case 'merchant':
        return type === (run.phase === 'sale-return' ? 'camp' : 'bulk-sale');
      case 'bulk-sale':
        if (run.phase === 'sale-return') return type === 'merchant' || type === 'camp';
        return run.sale ? type === 'merchant' : type === 'bulk-sale' && key !== pending.key;
      default:
        return false;
    }
  }

  function tick() {
    const time = performance.now();
    if (!run) return observeIdle(time);
    if (run.phase === 'camp' && run.deadline && Date.now() >= run.deadline) {
      return halt(`掛網時間已到，已完成 ${run.done} 場。`);
    }
    updateTimingStatus();
    if (!allowsFocus(run.config)) return pauseRun();
    if ((run.phase === 'battle' || run.phase === 'launch') && gamePaused()) {
      return pauseRun('遊戲選單已開啟，等待關閉後接續本場。');
    }
    const now = time - (run.pausedTime ?? 0);
    const pending = run.pending;
    if (pending?.takeButton && !pending.takeAccepted) pending.takeAccepted = pending.takeButton.classList.contains('chosen');
    if (now < run.nextAt) return;
    if (run.phase === 'battle' && !run.battleMap) {
      const map = battleIntroMap();
      if (map) {
        run.battleMap = map;
        if (map.name === '時間神殿' && !run.startedWalking) run.templeOpening = { phase: 'waiting', cards: [] };
        saveCheckpoint(false);
      }
    }
    const screen = readScreen(run.config);
    if (screen.type !== 'battle') {
      if (run.playerRecovery) run.playerRecovery.sample = null;
      if ((['battle', 'launch'].includes(run.phase) && screen.type === 'cards') || run.cardExitAt !== undefined) run.cardExitAt = null;
    }
    if (run.saleArm && (now >= run.saleArm.expires || screen.type !== 'bulk-sale' || screen.bulk !== run.saleArm.bulk)) {
      return halt('一鍵賣的二次確認逾時或視窗已變更，已停止販售。');
    }
    observeTempleOpening(screen);
    if (run.templeOpening && screen.type !== 'battle') {
      run.templeOpening.progressAt = 0;
      run.templeOpening.waitingAt = 0;
    }
    if (run.centerReturn && screen.type !== 'battle') run.centerReturn.progressAt = 0;
    if (run.aquaBoss && screen.type !== 'battle') {
      if (!battleMinimap()) run.aquaBoss = null;
      else {
        run.aquaBoss.standingSince = 0;
        run.aquaBoss.seenAt = now;
      }
    }
    if (run.phase === 'merchant' && screen.type !== 'camp') run.campSeenAt = 0;
    if (screen.type === 'wrong-job') return halt(`請先在遊戲切換至「${run.config.job}」。`);
    if (run.config.zakum) {
      if (run.phase !== 'battle' && !handleZakumBoundary(screen, now)) return;
      if (run.phase === 'battle' && ['zakum-reward', 'zakum-result', 'result'].includes(screen.type)) return handleZakumReward(screen, now);
    } else if (['zakum-reward', 'zakum-result'].includes(screen.type) || run.battleMap === zakum.map) {
      return halt('偵測到炎魔畫面，請從營地選擇單人炎魔模式開始。');
    }
    const stableCards = observeCardView(screen, now);
    if (run.manualChoice) {
      if (screen.type === 'unknown' || (screen.type === 'cards' && sameCardView(run.manualChoice, screen) &&
        run.manualChoice.availability === screen.availability)) return;
      if (screen.type === 'cards' && run.manualChoice.requireManual && run.manualChoice.key === screen.key) return;
      if (screen.type !== 'cards' || stableCards) run.manualChoice = null;
    }
    const launchBattle = run.phase === 'launch' && screen.minimap && Boolean(readMinimap(screen.minimap)?.player);
    if (pending && !pendingProgress(pending, screen, stableCards, launchBattle)) {
      if (run.phase === 'merchant' && run.sale && now - run.sale.at > 6000) {
        return halt('送出一鍵賣後，無法確認背包格數。');
      }
      if (now > pending.expires) halt(run.ringLock ? '未收到 Reboot 戒指已上鎖的確認，已停止販售。'
        : run.phase === 'commission' ? '結算後未確認返回獵人營地或載入拓荒委託，已停止販售。'
        : run.phase === 'sale-return' ? saleReturnTimeout : '按鈕狀態沒有改變，請確認遊戲畫面。');
      return;
    }
    if (pending?.takeButton && !pending.takeAccepted && screen.type === 'cards' && pending.key === screen.key) {
      const learned = run.pendingOpening && rules.skillNames([...document.querySelectorAll(hudSkillIcons)].map(icon => icon.alt))
        .includes(run.pendingOpening);
      if (!learned) {
        run.pending = null;
        run.pendingOpening = null;
        run.manualChoice = { chooser: screen.chooser, key: screen.key, availability: screen.availability, requireManual: true };
        return report('上一組選卡尚未收到確認，請手動選卡後繼續。');
      }
    }
    if (pending && run.pendingOpening) {
      run.openingPicked.add(run.pendingOpening);
      run.pendingOpening = null;
    }
    run.pending = null;
    if (launchBattle) {
      prepareMagnetView();
      run.phase = 'battle';
    }
    if (run.phase === 'commission') return handleCommission(screen, now);
    if (run.phase === 'sale-return') return handleSaleReturn(screen, now);
    const inCamp = run.phase === 'camp';
    const selling = run.phase === 'merchant';
    const expected = selling ? ['camp', 'ring-bag', 'merchant', 'bulk-sale'].includes(screen.type) : inCamp ? ['camp', 'map'].includes(screen.type)
      : screen.type === 'cards' || (run.phase === 'battle' && battleScreens.includes(screen.type));
    if (!expected) {
      hold([]);
      run.unknownAt ||= now;
      const wait = run.phase === 'launch' || selling ? 9000 : 4300;
      if (now - run.unknownAt > wait) halt('出現未辨識的畫面，請確認地圖、戰利品或對話視窗。');
      return;
    }
    run.unknownAt = 0;
    if (selling) return handleMerchant(screen, now);

    if (inCamp) {
      if (screen.type === 'camp') {
        run.phase = 'camp';
        return click(screen.button, screen, now, '開啟出發畫面。');
      }
      if (screen.type === 'map') {
        run.phase = 'camp';
        if (screen.difficultyOpen) {
          if (!screen.difficultyOption || !screen.confirmDifficulty) {
            return halt(`無法在遊戲難度選單核對「${screen.targetDifficulty}」。`);
          }
          return screen.difficultyPreviewed
            ? click(screen.confirmDifficulty, screen, now, `確認難度「${screen.targetDifficulty}」。`)
            : click(screen.difficultyOption, screen, now, `選擇難度「${screen.targetDifficulty}」。`);
        }
        if (!screen.map) return halt(`關卡「${run.config.map.name}」目前無法選擇。`);
        if (!screen.rightDifficulty) {
          return click(screen.difficulty, screen, now, '開啟遊戲難度設定。');
        }
        if (!screen.scenarioSelected) return click(screen.map, screen, now, `選擇關卡「${run.config.map.name}」。`);
        run.phase = 'launch';
        run.resumed = false;
        run.battleMap = run.config.map;
        newPatrol();
        saveCheckpoint(false);
        return click(screen.depart, screen, now, `${run.config.map.name}／${run.config.difficulty || '目前難度'}出發。`);
      }
    } else {
      if (screen.type === 'cards') return handleCards(screen, now, stableCards);
      if (run.phase === 'battle' && ['battle', 'stored-upgrades'].includes(screen.type) && switchSkillsToMoving(now)) {
        if (run.centerReturn) run.centerReturn.progressAt = 0;
        return;
      }
      if (screen.type === 'battle' && run.phase === 'battle') {
        if (run.cardExitAt !== undefined) {
          run.cardExitAt ??= now;
          if (now - run.cardExitAt < cardExitSettleMs) {
            hold([]);
            return report('確認選卡結束，暫停走位。');
          }
          run.cardExitAt = undefined;
        }
        return run.config.zakum ? walkZakum(screen.minimap, now) : walk(screen.minimap, now);
      }
      if (screen.type === 'stored-upgrades' && run.phase === 'battle') {
        run.progressAt = 0;
        return click(screen.button, screen, now, '打開存著的升級卡。');
      }
      if (screen.type === 'chest' && run.phase === 'battle') {
        if (run.config.noPickup) {
          if (screen.dismiss) return click(screen.dismiss, screen, now, '站樁不拾取，關閉寶箱提示。');
          hold([]);
          return report('站樁不拾取，等待關閉寶箱提示。');
        }
        if (run.config.stationary) pauseAfterPickup(now);
        return click(screen.button, screen, now, '開啟寶箱。');
      }
      if (screen.type === 'result' && run.phase === 'battle') {
        run.magnetView?.close();
        clearCheckpoint();
        run.done += 1;
        if (!screen.button) return halt(`已完成 ${run.done} 場，需手動返回營地。`);
        run.phase = 'commission';
        run.commission = commission.begin(now);
        run.travelAt = 0;
        run.interactionAt = 0;
        run.interactionRetried = false;
        run.campSeenAt = 0;
        run.inventoryBefore = null;
        run.sale = null;
        run.saleArm = null;
        run.saleReturn = null;
        run.ringAudit = null;
        run.ringRoster = null;
        run.ringCheckedAt = null;
        run.ringLock = null;
        return click(screen.button, screen, now, '返回營地檢查拓荒委託。');
      }
    }
  }

  function requestedLimit() {
    return Math.max(1, Math.min(20, Math.floor(limit.valueAsNumber || 1)));
  }

  function normalizeMinutes(value) {
    return Math.min(maxRunMinutes, Math.max(15, Math.round(Number.isFinite(value) ? value : 60)));
  }

  function showTimingFields() {
    const timed = timingMode.value === 'time';
    panel.getElementById('farm-round-field').hidden = timed;
    panel.getElementById('farm-time-field').hidden = !timed;
  }

  function requestedDuration() {
    return timingMode.value === 'time' ? normalizeMinutes(hours.valueAsNumber * 60) : 0;
  }

  function startTiming(durationMinutes) {
    return { durationMinutes, deadline: durationMinutes ? Date.now() + durationMinutes * minuteMs : null };
  }

  function restoreTiming(active) {
    timingMode.value = active.deadline ? 'time' : 'rounds';
    if (active.durationMinutes) hours.value = active.durationMinutes / 60;
    showTimingFields();
  }

  function updateTimingStatus() {
    const deadline = (run ?? (checkpoint?.blocked ? null : suspended))?.deadline;
    if (timingStatus.hidden !== !deadline) timingStatus.hidden = !deadline;
    if (!deadline) return;
    const seconds = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
    const time = [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60]
      .map(value => String(value).padStart(2, '0')).join(':');
    const message = seconds ? `剩餘掛網時間 ${time}` : '掛網時間已到，結算本場後停止。';
    if (timingStatus.textContent !== message) timingStatus.textContent = message;
  }

  function stopAtCamp(message) {
    const done = run.deadline ? Date.now() >= run.deadline : run.done >= run.limit;
    if (done) halt(run.deadline ? `掛網時間已到。${message}` : message);
    return done;
  }

  function applyManualChanges(progress, before) {
    const current = settings.getConfig();
    const config = { ...progress.config };
    for (const key of ['difficulty', 'reboot', 'saleCeiling', 'stationary', 'noPickup', 'continueWhenUnfocused']) {
      if (current[key] !== before.config[key]) config[key] = current[key];
    }
    if (!progress.config.zakum && !current.zakum && current.map.name !== before.config.map?.name) config.map = current.map;
    if (current.job !== before.config.job) {
      config.job = current.job;
      config.plan = current.plan;
    } else {
      const plan = settings.getConfig(config.job).plan;
      if (JSON.stringify(plan) !== JSON.stringify(before.skillPlan)) config.plan = plan;
    }
    const requested = requestedLimit();
    const duration = requestedDuration();
    const timing = duration !== (before.durationMinutes ?? 0) ? startTiming(duration) :
      { durationMinutes: progress.durationMinutes ?? 0, deadline: progress.deadline ?? null };
    return { config, timing, limit: requested === before.limit ? progress.limit : Math.min(20, Math.max(progress.done + 1, requested)) };
  }

  function beginRun(config, screen, resumed, automatic = false) {
    if (run) return;
    const progress = resumed ? checkpoint?.progress : null;
    const existing = resumed ? suspended : null;
    const before = checkpoint?.panelAtStop;
    const manual = !automatic && progress && checkpoint.blocked && before?.config
      ? applyManualChanges(progress, before) : null;
    if (manual) config = manual.config;
    if (!resumed) clearCheckpoint();
    const timing = manual?.timing ?? (progress ? { deadline: progress.deadline ?? null, durationMinutes: progress.durationMinutes ?? 0 }
      : startTiming(requestedDuration()));
    candidate = null;
    if (existing) {
      run = existing;
      suspended = null;
      run.pausedTime = (run.pausedTime ?? 0) + performance.now() - run.pausedAt;
      run.cardView = null;
      run.unknownAt = 0;
      if (run.playerRecovery) run.playerRecovery.sample = null;
      if (run.cardExitAt !== undefined) run.cardExitAt = null;
      if (run.centerReturn) run.centerReturn.progressAt = 0;
      if (run.templeOpening) {
        run.templeOpening.waitingAt = 0;
        run.templeOpening.progressAt = 0;
      }
      const elapsed = performance.now() - run.pausedTime;
      if (run.pending && elapsed >= run.pending.expires) {
        if (run.pending.type === 'cards' && sameCardView(run.pending, screen)) {
          run.manualChoice = { chooser: screen.chooser, key: screen.key, availability: screen.availability, requireManual: true };
        }
        run.pending = null;
        run.pendingOpening = null;
      }
      if (manual) {
        if (run.config.plan !== config.plan && !run.manualChoice?.requireManual) run.manualChoice = null;
        run.config = config;
        run.limit = manual.limit;
        Object.assign(run, timing);
        run.openingTargets = rules.openingSkills(config.plan);
      }
    } else {
      run = { config, resumed, phase: resumed ? 'battle' : 'camp', ...timing,
        done: progress?.done ?? 0, sold: progress?.sold ?? 0, ringsLocked: progress?.ringsLocked ?? 0,
        openingTargets: rules.openingSkills(config.plan),
        limit: manual?.limit ?? progress?.limit ?? requestedLimit(),
        nextAt: 0, pending: null, cardView: null, manualChoice: null, unknownAt: 0 };
      if (config.zakum) run.raid = {};
      if (resumed) {
        run.battleMap = progress ? progress.battleMap : battleIntroMap() ?? observedBattleMap ??
          (automatic || centralMaps.has(config.map.name) ? null : config.map);
        newPatrol();
        observeTempleOpening(screen);
        run.position = null;
      }
    }
    restoreTiming(run);
    updateControls();
    if (resumed) {
      loadedCheckpoint = false;
      limit.value = run.limit;
      saveCheckpoint(false);
      return report(`接續本場，計為第 ${run.done + 1} 場。`);
    }
    report('核對地圖及難度。');
  }

  function pauseRun(message = '已暫停刷圖，請回到可操作的副本畫面。') {
    if (!run) return;
    if (!['battle', 'launch'].includes(run.phase)) return halt('遊戲頁面暫停，刷圖流程已停止。');
    hold([]);
    for (const cast of Object.values(run.standingCasts ?? {})) cast.until = 0;
    run.pausedAt = performance.now();
    suspended = run;
    run = null;
    candidate = null;
    updateControls();
    report(message);
  }

  start.addEventListener('click', () => {
    if (run || !checkpointReady) return;
    if (gamePaused()) return report('請關閉遊戲選單，再接續本場。');
    const current = settings.getConfig();
    const minimap = battleMinimap();
    const config = (minimap && checkpoint?.progress?.config) || current;
    const screen = readScreen(config);
    if (screen.type === 'wrong-job') return report(`請先在遊戲切換至「${config.job}」。`);
    const resumed = Boolean(minimap) && (isBattleScreen(screen) ||
      config.zakum && screen.type === 'zakum-reward' && screen.reward.status !== 'failed');
    if (minimap && (config.zakum || battleIntroMap() === zakum.map || observedBattleMap === zakum.map) &&
        (!suspended?.raid?.hud || suspended.raid.hud !== minimap.closest('.ih'))) {
      return report('請從獵人營地開始單人炎魔，以確認這一場為單人挑戰。');
    }
    const openRaidRoom = config.zakum && zakum.readRoom(visible, enabled)?.phase === 'idle';
    if (!resumed && !openRaidRoom && !['camp', 'map'].includes(screen.type)) {
      return report(minimap && screen.type !== 'result' ? '請關閉副本中的選單，再接續本場。' : '請在營地開始或在副本中接續。');
    }
    if (!allowsFocus(config)) return;
    beginRun(config, screen, resumed);
  });
  autoResume.addEventListener('change', () => { candidate = null; });
  function saveTimingPreferences() {
    const minutes = normalizeMinutes(hours.valueAsNumber * 60);
    hours.value = minutes / 60;
    showTimingFields();
    settings.saveRunTiming(timingMode.value, minutes);
  }
  timingMode.addEventListener('change', saveTimingPreferences);
  hours.addEventListener('change', saveTimingPreferences);
  stop.addEventListener('click', () => halt('已手動停止。'));
  window.addEventListener('blur', () => {
    if (run && !run.config.continueWhenUnfocused) pauseRun();
    candidate = null;
  }, { signal: lifecycle.signal });
  document.addEventListener('visibilitychange', () => {
    candidate = null;
    if (document.hidden) pauseRun();
  }, { signal: lifecycle.signal });
  window.addEventListener('pagehide', () => pauseRun(), { signal: lifecycle.signal });
  document.addEventListener('click', event => {
    if (!event.isTrusted) return;
    if (run?.saleArm && event.target.closest?.(bulkSaleScreen)) {
      halt('已偵測到手動操作一鍵賣，助手已停止販售。');
    }
    const active = run ?? suspended;
    const slot = event.target.closest?.('#hud .ih-skills .ih-slot.tog');
    const skill = slot && clean(slot.querySelector('img.ih-ico')?.alt ?? '');
    if (active?.phase === 'battle' && skill && movingCastSkills(active).includes(skill)) {
      active.finishedCastToggles.add(skill);
      if (active.pendingCastToggle?.name === skill) active.pendingCastToggle = null;
    }
    if (run || battleMinimap()) return;
    const button = event.target.closest?.('button,[role=button]');
    if (label(button) !== '出發') return;
    const screen = readScreen(settings.getConfig(gameJob()));
    if (screen.type === 'map' && button === screen.depart) {
      const app = document.getElementById('app');
      const selected = rules.maps.filter(map => rules.isSelectedMap(app?.innerText ?? '', map));
      clearCheckpoint();
      if (selected.length === 1) observedBattleMap = selected[0];
    }
  }, { capture: true, signal: lifecycle.signal });
  window.addEventListener('keydown', event => {
    if (!event.isTrusted || !(run || (!checkpoint?.blocked && (suspended || checkpoint || battleMinimap())))) return;
    if (event.code === 'F8') {
      event.preventDefault();
      event.stopImmediatePropagation();
      halt('已按 F8 停止。');
    } else if (/^(Arrow(?:Left|Right|Up|Down)|Key[WASD])$/u.test(event.code) &&
        !event.composedPath().includes(host) &&
        !event.target.closest?.('input,select,textarea,[contenteditable=true]')) {
      halt('已偵測到手動走位，刷圖停止。');
    }
  }, { capture: true, signal: lifecycle.signal });

  updateStartControl();
  function stopForBattleOverlay() {
    if (held.size && run?.phase === 'battle' && battleOverlayPresent()) hold([]);
  }
  const battleOverlays = new MutationObserver(stopForBattleOverlay);
  const overlayRoots = new MutationObserver(watchBattleOverlays);
  function watchBattleOverlays() {
    battleOverlays.disconnect();
    for (const layer of document.querySelectorAll('#modal, #windows')) {
      battleOverlays.observe(layer, { subtree: true, childList: true, attributes: true,
        attributeFilter: ['class', 'style', 'hidden', 'open'] });
    }
    overlayRoots.disconnect();
    overlayRoots.observe(document.body, { childList: true });
    const app = document.getElementById('app');
    if (app) overlayRoots.observe(app, { childList: true });
    stopForBattleOverlay();
  }
  watchBattleOverlays();
  lifecycle.signal.addEventListener('abort', () => {
    battleOverlays.disconnect();
    overlayRoots.disconnect();
  }, { once: true });
  const timer = setInterval(() => {
    if (!host.isConnected) {
      lifecycle.abort();
      clearInterval(timer);
      hold([]);
      return;
    }
    try {
      tick();
    } catch (error) {
      if (run || (battleMinimap() && !checkpoint?.blocked)) {
        halt(error.name === 'SecurityError' ? '此小地圖無法讀取像素，已停止。' : '遊戲畫面讀取失敗，已停止。');
      }
    }
  }, 130);
  host.addEventListener('tuohuang-farm-ping', () => {
    try {
      if (!runtime || runtime.getManifest()?.version === version) host.dataset.alive = '1';
    } catch {
      // 瀏覽器已卸載舊版，下次注入可接手。
    }
  }, { signal: lifecycle.signal });
  host.addEventListener('tuohuang-farm-unload', () => {
    hold([]);
    (run ?? suspended)?.magnetView?.close();
    lifecycle.abort();
    clearInterval(timer);
  }, { signal: lifecycle.signal });
})();
