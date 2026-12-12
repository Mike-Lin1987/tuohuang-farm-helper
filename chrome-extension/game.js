(() => {
  'use strict';

  const rules = globalThis.TuohuangRules;
  const merchant = globalThis.TuohuangMerchant;
  const commission = globalThis.TuohuangCommission;
  const magnet = globalThis.TuohuangMagnet;
  if (!rules || !merchant || !commission || !magnet || !globalThis.TuohuangSettings) return;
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
        max-height: calc(100dvh - 24px); overflow: auto;
        font: 13px/1.5 'Microsoft JhengHei', system-ui, sans-serif; }
      summary { cursor: pointer; font-weight: 700; padding: 7px 10px; }
      section { padding: 0 10px 8px; }
      p { margin: 4px 0 8px; overflow-wrap: anywhere; }
      footer { display: flex; align-items: center; gap: 5px; }
      .auto-resume { display: flex; align-items: center; gap: 7px; margin-top: 7px; }
      .auto-resume input { margin: 0; }
      input, select, button { font: inherit; color: inherit; background: #283e39; border: 1px solid #6c9483;
        border-radius: 4px; padding: 3px 5px; }
      #farm-preset { width: 100%; margin-bottom: 4px; padding: 5px 8px; font-weight: 700;
        background: #eed49a; color: #25342e; border-color: #ffdf94; }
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
        <button type="button" id="farm-preset" aria-describedby="farm-preset-status"
          title="套用原地站樁拾取、失焦續刷、本分頁自動接續及遊戲顯示設定。刷圖請另按開始。" hidden>一鍵掛網設定</button>
        <p id="farm-preset-status" aria-live="polite" hidden></p>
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
  const manualBattleStatus = '這個副本或接續紀錄需手動處理，請回到獵人營地重新開始。';
  const saleReviewStatus = '請核對背包與本次販售結果，再關閉商店。';
  const resultScreenSelector = '#app .u2-scr-result .ir2';
  const raidRoomSelector = '.crm.crm-st[data-phase]';
  const raidName = /^殘暴炎魔(?:祭壇)?$/u;
  const raidEntryTtlMs = 12000;
  const resultWaitMs = 4000;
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
  const presetButton = panel.getElementById('farm-preset');
  const presetStatus = panel.getElementById('farm-preset-status');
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
  const gameSettingsDialog = '.u2-root.u2-scr-settings[role=dialog][aria-label="設定"]';
  const gameMenuDialog = '.u2-root.u2-scr-menu[role=dialog][aria-label="選單"]';
  const nativePresetOptions = [
    ['小地圖特大', 'button[role=radio][data-mini=xl]', 'true'],
    ['效能自動', 'button[role=radio][data-perf=auto]', 'true'],
    ['傷害數字 20%', 'input[type=range][data-dmgn]', '20', 'dmgn'],
    ['技能特效 20%', 'input[type=range][data-fxa]', '20', 'fxa'],
    ['背景運行', 'button[role=switch][data-act=bgrun]', 'true'],
    ['升級不跳選卡', 'button[role=switch][data-act=stack]', 'false'],
    ['隊友特效', 'button[role=switch][data-act=mates]', 'false'],
    ['畫面震動', 'button[role=switch][data-act=shake]', 'false'],
    ['滑鼠跟隨', 'button[role=switch][data-act=mfollow]', 'false'],
  ];
  const minimapMarkers = [['equip', '裝備'], ['potion', '藥水'], ['magnet', '磁鐵'], ['chest', '寶箱']];
  const pendingMinimapStatus = '下次由助手接手時套用小地圖設定。';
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
  let raidEntry = null;
  let raidBattle = null;
  let departingBattleHud;
  let otherBattle = false;
  let raidBoundaryStatus = manualBattleStatus;
  let loadedCheckpoint = false;
  let candidate = null;
  let campPreset = null;
  let minimapPreset = null;
  let observedBattleMap = null;
  let checkpointTab = runtime?.id ? null : 'fixture';
  const checkpointKey = 'tuohuang-battle-v1';
  const battleGuardKey = 'tuohuang-manual-battle-v1';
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

  function updateControls(minimap = battleMinimap()) {
    const active = Boolean(run || raidBattle?.running);
    const raidAvailable = raidBattle && !raidBattle.ended && visible(raidBattle.hud);
    const startDisabled = active || Boolean(campPreset) || !checkpointReady;
    const stopDisabled = !(active || campPreset || minimapPreset || (raidAvailable && !raidBattle.stopped && !checkpoint?.requiresCamp) ||
      (!checkpoint?.blocked && (suspended || checkpoint || candidate?.battle)));
    const limitDisabled = active || Boolean(suspended && !checkpoint?.blocked);
    if (start.disabled !== startDisabled) start.disabled = startDisabled;
    if (stop.disabled !== stopDisabled) stop.disabled = stopDisabled;
    if (limit.disabled !== limitDisabled) limit.disabled = limitDisabled;
    if (timingMode.disabled !== limitDisabled) timingMode.disabled = hours.disabled = limitDisabled;
    updateTimingStatus();
    settings.lock(limitDisabled);
    updateStartControl(minimap);
    const showPreset = !active && !otherBattle && (campPreset || (!minimap && presetCampHud()));
    if (presetButton.hidden === Boolean(showPreset)) presetButton.hidden = !showPreset;
    const presetDisabled = Boolean(campPreset || suspended || !checkpointReady || document.hidden);
    if (presetButton.disabled !== presetDisabled) presetButton.disabled = presetDisabled;
  }

  function halt(message) {
    cancelPresets();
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

  function blockUnsupportedBattle() {
    cancelPresets('目前副本需要手動操作');
    if (run || !checkpoint?.requiresCamp) {
      hold([]);
      (run ?? suspended)?.magnetView?.close();
      run = suspended = candidate = null;
      observedBattleMap = null;
      checkpoint = { requiresCamp: true };
      saveCheckpoint(true);
    }
    updateControls();
    report(manualBattleStatus);
  }

  function loadCheckpoint() {
    if (checkpointTab === null || checkpoint?.progress || checkpoint?.requiresCamp) return;
    let raw;
    try {
      raw = sessionStorage.getItem(checkpointKey);
      const saved = JSON.parse(raw);
      if (restoreCheckpoint && saved?.tab === checkpointTab && saved.path === location.pathname) {
        const progress = saved.progress;
        const config = progress?.config;
        const map = rules.maps.find(stage => stage.name === config?.map?.name);
        const battleMap = rules.maps.find(stage => stage.name === progress?.battleMap) ?? null;
        const supportedMode = config && (config.zakum === false || config.zakum === undefined) &&
          (config.mode === undefined || config.mode === (config.reboot ? 'reboot' : 'normal'));
        const deadline = progress?.deadline ?? null;
        const minutes = progress?.durationMinutes ?? 0;
        const validDuration = deadline === null ? minutes === 0 : Number.isSafeInteger(deadline) && deadline > 0 &&
          deadline <= Date.now() + maxRunMinutes * minuteMs && normalizeMinutes(minutes) === minutes;
        if (!saved.requiresCamp && typeof saved.blocked === 'boolean' && supportedMode &&
            map && (progress.battleMap == null || battleMap) && validDuration && rules.jobs.includes(config.job) &&
            Number.isInteger(progress.limit) && progress.limit >= 1 && progress.limit <= 20 &&
            Number.isSafeInteger(progress.done) && progress.done >= 0 && (deadline || progress.done < progress.limit) &&
            [progress.sold, progress.ringsLocked].every(count => Number.isSafeInteger(count) && count >= 0)) {
          const { job, plan, difficulty } = config;
          checkpoint = { blocked: checkpoint?.blocked || saved.blocked, panelAtStop: saved.panelAtStop,
            progress: { ...progress, deadline, durationMinutes: minutes, battleMap, config: {
            job, map, plan: rules.skillPlan(job, plan), difficulty: typeof difficulty === 'string' ? difficulty : '',
            reboot: config.reboot === true,
            saleCeiling: merchant.saleCeiling(config.saleCeiling), stationary: config.stationary === true,
            noPickup: config.noPickup === true, continueWhenUnfocused: config.continueWhenUnfocused !== false,
          } } };
          limit.value = progress.limit;
          restoreTiming({ deadline, durationMinutes: minutes });
        } else if (saved.blocked === true && !saved.requiresCamp && progress == null) {
          checkpoint = { blocked: true };
        } else checkpoint = { blocked: true, requiresCamp: true };
        loadedCheckpoint = Boolean(checkpoint);
      } else if (saved) sessionStorage.removeItem(checkpointKey);
    } catch {
      if (restoreCheckpoint && raw != null) checkpoint = { blocked: true, requiresCamp: true };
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
    const requiresCamp = checkpoint?.requiresCamp;
    checkpoint = { blocked, progress, panelAtStop, requiresCamp };
    if (checkpointTab === null) return;
    try {
      const saved = progress && { ...progress, battleMap: progress.battleMap?.name };
      sessionStorage.setItem(checkpointKey, JSON.stringify({
        blocked, progress: saved, panelAtStop, requiresCamp, tab: checkpointTab, path: location.pathname,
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

  function writeBattleGuard() {
    if (checkpointTab === null) return;
    try {
      if (otherBattle) sessionStorage.setItem(battleGuardKey, JSON.stringify({ tab: checkpointTab, path: location.pathname }));
      else sessionStorage.removeItem(battleGuardKey);
    } catch {
      // 本頁仍保留防止一般刷圖接手的狀態。
    }
  }

  function restoreBattleGuard() {
    if (checkpointTab === null) return;
    try {
      const saved = JSON.parse(sessionStorage.getItem(battleGuardKey));
      if (saved?.tab === checkpointTab && saved.path === location.pathname) otherBattle = true;
    } catch {
      // 重新依當前遊戲畫面核對。
    }
    writeBattleGuard();
  }

  function setOtherBattle(guarded) {
    if (otherBattle === guarded) return;
    otherBattle = guarded;
    writeBattleGuard();
  }

  function visible(element) {
    return Boolean(element?.getClientRects().length && element.checkVisibility({ visibilityProperty: true, opacityProperty: true }));
  }

  const displayed = element => Boolean(element?.getClientRects().length && element.checkVisibility({ visibilityProperty: true }));
  const visibleText = element => visible(element) ? clean(element.innerText) : '';

  function battleOverlayPresent() {
    // 進場淡入的對話層仍會接管輸入，即使當下的透明度為零。
    return [...document.querySelectorAll(`${dialogLayers}, #modal .ic-win, ${resultScreenSelector}`)].some(layer =>
      visible(layer) || (layer.matches(`#modal > .modal-layer, #modal > .ic-dim, #modal .ic-win, ${resultScreenSelector}`) &&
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
    const inBattle = (Boolean(minimap) || visible(raidBattle?.hud)) && !visible(document.querySelector(resultScreenSelector));
    const text = inBattle ? '接續本場' : '開始';
    if (start.textContent !== text) start.textContent = text;
  }

  function allowsFocus(config) {
    return !document.hidden && (config.continueWhenUnfocused || document.hasFocus());
  }

  function isBattleScreen(screen) {
    return ['battle', 'cards', 'chest', 'stored-upgrades'].includes(screen.type);
  }

  function raidTitle(element) {
    const [stage, difficulty, extra] = visibleText(element).split('・');
    const mode = difficulty?.trim().replace(/\s*×\s*\d+(?:\.\d+)?$/u, '');
    return !extra && raidName.test(stage) && rules.difficulties.includes(mode) ? `殘暴炎魔・${mode}` : '';
  }

  function rememberRaidDeparture(button) {
    const room = button?.closest(`${raidRoomSelector}:is([data-phase=room], [data-phase=search])`);
    if (!button?.matches('button.cv-go[data-act=start]') || !enabled(button) || !visible(room) || !/^出發/u.test(label(button))) return;
    suspendOrdinaryBattle();
    setOtherBattle(true);
    raidBattle = null;
    if (!checkpoint?.requiresCamp) clearCheckpoint();
    const title = raidTitle(exactControl(room, '.cv-where .cv-banner > b'));
    raidEntry = title ? {
      title, room, job: observedJob(exactControl(room, '.cv-cards button.me[data-who] .pc-tab')), expires: performance.now() + raidEntryTtlMs,
    } : null;
  }

  function raidScreenOwnsBattle(now) {
    raidBoundaryStatus = manualBattleStatus;
    const rooms = [...document.querySelectorAll(raidRoomSelector)].filter(displayed);
    const room = rooms.length === 1 ? rooms[0] : null;
    const loads = [...document.querySelectorAll('.cv-load')].filter(displayed);
    const hud = document.querySelector('#hud .ih');
    const inBattle = visible(hud);
    if (raidEntry && now >= raidEntry.expires) raidEntry = null;
    if (rooms.length || loads.length) {
      // 房間可能短暫蓋住上一場 HUD，換場時不能用舊的首領或關卡文字接手。
      if (departingBattleHud === undefined) departingBattleHud = raidBattle?.hud ?? (inBattle ? hud : null);
      if (!inBattle && (!otherBattle || raidBattle) && !checkpoint?.requiresCamp) clearCheckpoint();
      raidBattle = null;
      setOtherBattle(true);
      const roomTitle = raidTitle(exactControl(room, '.cv-where .cv-banner > b'));
      const [load] = loads;
      if (loads.length > 1 || visible(load)) {
        const title = loads.length === 1 ? raidTitle(exactControl(load, '.cv-lhead .cv-banner > b')) : '';
        const previousJob = raidEntry?.title === title ? raidEntry.job : undefined;
        raidEntry = title ? {
          title, room: title === roomTitle ? room : null, expires: now + raidEntryTtlMs,
          job: observedJob(exactControl(load, '.cv-lcards .pc:has(.pc-you) .pc-tab')) ?? previousJob,
        } : null;
        if (title) raidBoundaryStatus = '炎魔副本正在讀取，進場後可接續選技能。';
      } else if (!roomTitle || raidEntry?.room !== room || raidEntry?.title !== roomTitle) {
        raidEntry = null;
      }
      if (!loads.length && roomTitle) raidBoundaryStatus = '已辨識炎魔房間，請在遊戲手動出發。';
      return true;
    }

    const result = document.querySelector(resultScreenSelector);
    const announcement = visibleText(hud?.querySelector('.ix-ann .ix-ann-in > b > span'));
    const reward = [...document.querySelectorAll('#modal .rc-win')].some(displayed);
    const raidResult = displayed(result) && (raidBattle || raidEntry || otherBattle || raidName.test(visibleText(result.querySelector('.ttl > i'))));
    const spectator = visible(hud?.querySelector('.ix-spec'));
    if (reward || raidResult || spectator || (raidBattle && announcement === '討伐成功')) {
      const message = raidBattle && !raidBattle.ended ? (spectator ? '炎魔觀戰中，已停止選卡。' :
        '炎魔戰鬥已結束，請手動處理獎勵與結算。') : raidBattle?.message;
      raidEntry = null;
      raidBattle = { hud, ended: true, message };
      if (message) raidBoundaryStatus = message;
      setOtherBattle(true);
      return true;
    }
    if (!inBattle) {
      if (presetCampHud() && !battleOverlayPresent()) {
        if ((raidBattle || otherBattle) && !checkpoint?.requiresCamp) clearCheckpoint();
        if (otherBattle) report(idleStatus);
        raidEntry = raidBattle = null;
        departingBattleHud = undefined;
        setOtherBattle(false);
      }
      if (raidBattle?.message) raidBoundaryStatus = raidBattle.message;
      return otherBattle;
    }
    if (departingBattleHud === hud) return true;
    departingBattleHud = undefined;

    const intro = visibleText(hud.querySelector('.ix-ann .ix-ann-in.intro > b > span'));
    const wave = visibleText(hud.querySelector('.ih-next'));
    const boss = visibleText(hud.querySelector('.ih-boss:not([hidden]) .ih-boss-n'));
    const team = visible(hud.querySelector('.ix-team'));
    const raidMarker = raidName.test(intro) || /^(?:殘暴)?炎魔(?:[\s(]|$)/u.test(boss) || announcement === '炎魔甦醒了' ||
      /^(?:第\s*1\s*關\s*:\s*剩\s*\d+\s*隻\s*增援還有\s*\d+\s*隻|第\s*2\s*關\s*:\s*守關王\s*剩\s*\d+\s*隻|封印圖騰\s*[0-4]\s*\/\s*4|門開了\s*:\s*往北到炎魔祭壇)$/u.test(wave);
    if ((intro && !raidName.test(intro)) || (observedBattleMap && !raidMarker && !raidBattle)) {
      if (raidBattle?.ended && raidBattle.hud === hud) return true;
      raidEntry = raidBattle = null;
      const guarded = Boolean(team || raidMarker || (intro && !battleIntroMap()));
      if (otherBattle && !guarded && !checkpoint?.progress && !checkpoint?.requiresCamp) clearCheckpoint();
      setOtherBattle(guarded);
      return otherBattle;
    }
    if (raidBattle?.ended) {
      if (raidBattle.message) raidBoundaryStatus = raidBattle.message;
      return true;
    }
    if (raidEntry || raidMarker) {
      const job = raidEntry?.job ?? gameJob();
      raidBattle ??= { stopped: Boolean(checkpoint?.blocked) };
      raidBattle.hud = hud;
      if (job) raidBattle.job = job;
      raidEntry = null;
      setOtherBattle(true);
    }
    if (raidBattle?.hud === hud && !raidBattle.job) raidBattle.job = gameJob();
    if (team || /^(?:第\s*[1-3]\s*關|封印圖騰|門開了)/u.test(wave)) setOtherBattle(true);
    else if (otherBattle && !raidBattle) raidBoundaryStatus = '等待辨識副本與可選的技能牌，請手動操作目前畫面。';
    return otherBattle;
  }

  function battleIntroMap() {
    const intro = document.querySelector('#hud .ih .ix-ann .ix-ann-in.intro > b > span');
    if (!visible(intro)) return null;
    const name = clean(intro.innerText);
    return rules.maps.find(map => [map.name, map.alias].filter(Boolean).some(title =>
      clean(title).replace(/\s/gu, '') === name.replace(/\s/gu, ''))) ?? null;
  }

  function gameJob() {
    return observedJob(document.querySelector('#hud .oh-status > .jb'));
  }

  function observedJob(element) {
    const name = visibleText(element);
    return rules.jobs.includes(name) ? name : undefined;
  }

  function gamePaused() {
    const resume = document.querySelector('#app .u2-scr-pause .ip2 button.go[data-r="resume"]');
    return visible(resume) && label(resume) === '繼續拓荒';
  }

  function exposedBattleScreen(screen, minimap) {
    const exposed = commission.exposed;
    if (screen.type === 'cards') {
      const known = screen.opening || screen.chest || screen.skillChest || screen.itemsOnly || /^本局等級提升/u.test(screen.heading);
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

  function suspendOrdinaryBattle() {
    if (campPreset || minimapPreset) cancelPresets('目前畫面由玩家操作');
    if (run || suspended) {
      hold([]);
      (run ?? suspended).magnetView?.close();
    }
    run = suspended = candidate = null;
    if (checkpoint?.progress && !checkpoint.blocked) clearCheckpoint();
  }

  function stopRaid(message) {
    raidBattle.running = false;
    raidBattle.stopped = true;
    if (raidBattle.cards) raidBattle.cards.cardView = null;
    if (!checkpoint?.requiresCamp) saveCheckpoint(true, null);
    updateControls();
    report(message);
  }

  function tickRaid(now, manual = false) {
    if (!raidScreenOwnsBattle(now)) return false;
    suspendOrdinaryBattle();
    if (!raidBattle || raidBattle.ended || !visible(raidBattle.hud) || checkpoint?.requiresCamp) {
      updateControls();
      report(checkpoint?.requiresCamp ? manualBattleStatus : raidBoundaryStatus);
      return true;
    }
    if (!checkpointReady) return true;
    if (raidBattle.running && raidBattle.automatic && !settings.autoResume()) {
      stopRaid('已關閉本場炎魔選卡接續。');
      return true;
    }
    if (!raidBattle.running) {
      if (!manual && (raidBattle.stopped || !settings.autoResume())) {
        updateControls();
        if (!raidBattle.stopped) report('已辨識炎魔副本，可手動接續選技能。');
        return true;
      }
      const config = settings.getConfig(raidBattle.job);
      if (!allowsFocus(config)) return true;
      if (manual && (gamePaused() || !raidBattle.hud.isConnected)) {
        report('請關閉遊戲選單，再接續本場。');
        return true;
      }
      if (checkpoint) clearCheckpoint();
      const active = raidBattle.cards ??= { nextAt: 0, openingPicked: new Set() };
      active.config = config;
      active.openingTargets = rules.openingSkills(config.plan);
      if (!active.manualChoice?.requireManual) active.manualChoice = null;
      raidBattle.running = true;
      raidBattle.automatic = !manual;
      raidBattle.stopped = false;
      updateControls();
    }
    const active = raidBattle.cards;
    if (raidBattle.job && active.config.job !== raidBattle.job) {
      active.config = settings.getConfig(raidBattle.job);
      active.openingTargets = rules.openingSkills(active.config.plan);
      active.openingPicked.clear();
      active.cardView = null;
    }
    if (allowsFocus(active.config) && !gamePaused()) advanceRaidCards(active, raidBattle.hud, now);
    else active.cardView = null;
    return true;
  }

  function raidCardLayers() {
    return [...document.querySelectorAll(`${dialogLayers}, [role=alertdialog]`)].filter(displayed);
  }

  function readRaidCards(config, hud) {
    const layers = raidCardLayers();
    const screen = readCardScreen(config, layers, true);
    if (screen) {
      const { chooser, heading } = screen;
      const knownTitle = heading === '選一個起手技能' || /^本局等級提升!?(?:\s*Lv\.\s*[1-9]\d*)?$/u.test(heading) ||
        /^技能升級寶箱(?:\s*:\s*選一招升級)?$/u.test(heading) || /^戰鬥命令\s*:\s*選一招升級$/u.test(heading);
      if (!chooser || !knownTitle || visibleText(exactControl(chooser, '.ic-title')) !== heading || screen.itemsOnly ||
          layers.some(layer => !layer.contains(chooser)) || clean(chooser.innerText).includes('等待隊友選好技能') ||
          screen.cardButtons.some(button => button.classList.contains('chosen') || !visible(button.querySelector('.ic-name'))) ||
          screen.cards.some(card => /道具|物品/u.test(card.tag))) return { type: 'unknown' };
      return screen;
    }
    if (layers.length) return { type: 'unknown' };
    const button = exactControl(hud, 'button.ih-pause.ih-lvup[aria-label="選升級卡"]');
    const pending = visibleText(button?.querySelector('.ih-lvup-n'));
    if (enabled(button) && /^(?:[1-9]\d*|99\+)$/u.test(pending) && exposedCard(button)) {
      return { type: 'stored-upgrades', key: `stored-upgrades:${pending}`, button };
    }
    return { type: 'battle', key: 'battle' };
  }

  function advanceRaidCards(active, hud, now) {
    const screen = readRaidCards(active.config, hud);
    const stable = observeCardView(screen, now, active);
    const pending = active.pending;
    active.battleSince = screen.type === 'battle' ? active.battleSince ?? now : null;
    if (pending?.takeButton && !pending.takeAccepted) pending.takeAccepted = pending.takeButton.classList.contains('chosen');
    if (now < active.nextAt || awaitingManualCard(active, screen, stable)) return;
    const betweenHands = screen.type === 'battle' && now - active.battleSince < cardExitSettleMs;
    const sameControl = screen.type === 'cards' && pending?.type === 'cards' && pending.key === screen.key && !pending.takeButton;
    if (pending && (betweenHands || sameControl || !pendingProgress(pending, screen, stable, false))) {
      if (now > pending.expires) report('上一個選卡操作等待確認，可手動選卡後繼續。');
      return;
    }
    if (!confirmCardSubmission(active, pending, screen)) return;
    if (screen.type === 'cards') return handleCards(screen, now, stable, active);
    if (screen.type === 'stored-upgrades') return click(screen.button, screen, now, '打開存著的升級卡。', false, active);
    if (screen.type === 'unknown') return report('等待可辨識的炎魔技能牌。');
    report('炎魔副本選卡接續中，等待技能牌。');
  }

  function observeIdle(now) {
    if (restoreCheckpoint && !document.hidden &&
        (status.textContent === idleStatus || status.textContent === saleReviewStatus)) {
      report(visible(document.querySelector(merchantScreen)) ? saleReviewStatus : idleStatus);
    }
    const minimap = battleMinimap();
    if (document.hidden || (!minimap && !checkpoint && !minimapPreset?.inBattle)) {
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
    if (checkpoint?.requiresCamp && !camp) {
      report(manualBattleStatus);
      return updateControls(minimap);
    }
    const boundary = settled || screen.type === 'result' || camp;
    const target = screen.chooser ?? screen.button ?? minimap;
    const key = settled ? 'interrupted-result' : ready || boundary ? screen.key : null;
    if (!candidate || candidate.target !== target || candidate.key !== key ||
        candidate.availability !== screen.availability || candidate.battle !== battle) {
      candidate = { key, target, battle, availability: screen.availability, since: now };
    }
    const settleMs = loadedCheckpoint && camp && !settled ? 900 : cardSettleMs;
    if (key && now - candidate.since >= settleMs) {
      if (boundary && (checkpoint || minimapPreset?.inBattle)) {
        if (minimapPreset?.inBattle) finishMinimapPreset(['副本已離開戰鬥']);
        const wasPaused = suspended && !checkpoint?.blocked;
        clearCheckpoint();
        if (wasPaused) report('副本已離開戰鬥，請在遊戲確認結果。');
        else if (status.textContent === manualBattleStatus) report(idleStatus);
      } else if (ready && checkpointReady && settings.autoResume() && !checkpoint?.blocked) {
        const next = checkpoint?.progress?.config ?? settings.getConfig(gameJob());
        return beginRun(next, screen, true, true);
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

  function exactControl(scope, selector) {
    const matches = scope?.querySelectorAll(selector);
    return matches?.length === 1 ? matches[0] : null;
  }

  function reportPreset(message) {
    presetStatus.hidden = false;
    presetStatus.textContent = message;
  }

  function restorePreset() {
    const mapState = settings.restorePreset(checkpointTab, restoreCheckpoint);
    if (!mapState) return;
    if (checkpoint?.blocked) settings.savePresetMinimap(null);
    else {
      minimapPreset = { inBattle: mapState === 'battle' };
      reportPreset(minimapPreset.inBattle ? '等待本場戰鬥畫面，再套用小地圖設定。' : pendingMinimapStatus);
    }
  }

  function cancelPresets(reason = '操作已停止', includeWaitingMap = true) {
    const cancellingCamp = Boolean(campPreset);
    if (campPreset) {
      const changed = campPreset.changed ? '已調整的遊戲選項請在設定中確認。' : '';
      campPreset = null;
      reportPreset(`一鍵掛網設定已取消。${reason}。${changed}`);
    }
    if (minimapPreset && (includeWaitingMap || minimapPreset.expires)) {
      if (!minimapPreset.expires) settings.savePresetMinimap(null);
      minimapPreset = null;
      if (!cancellingCamp) reportPreset(`小地圖設定已取消。${reason}。`);
    }
  }

  function presetCampHud() {
    const hud = document.getElementById('hud');
    return hud && one(/^出發拓荒$/u, hud) ? hud : null;
  }

  function presetDialogBlocked(known) {
    return [...document.querySelectorAll(`${dialogLayers}, [role=alertdialog]`)].some(layer =>
      layer !== known && (!known || !layer.contains(known) || layer.matches('[role=dialog], [role=alertdialog]')) &&
      layer.getClientRects().length && layer.checkVisibility({ visibilityProperty: true }));
  }

  function nativeOption(dialog, [name, selector, expected, rangeKey]) {
    const control = exactControl(dialog, selector);
    if (!visible(control)) return { name };
    if (rangeKey) {
      const value = exactControl(dialog, `[data-val=${rangeKey}]`);
      if (!visible(value) || clean(value.textContent) !== `${control.value}%` ||
          control.min !== '20' || control.max !== '100' || control.step !== '10') return { name };
      if (control.value === expected) return { name, confirmed: true };
      return { name, apply: enabled(control) ? () => {
        control.value = expected;
        control.dispatchEvent(new Event('input', { bubbles: true }));
        if (control.isConnected && !presetDialogBlocked(dialog)) control.dispatchEvent(new Event('change', { bubbles: true }));
      } : null };
    }
    const checked = control.getAttribute('aria-checked');
    if (checked === expected) return { name, confirmed: true };
    return { name, apply: ['true', 'false'].includes(checked) && enabled(control) ? () => control.click() : null };
  }

  function finishCampPreset(missing) {
    campPreset = null;
    missing.push(...settings.applyPreset());
    minimapPreset = {};
    const saved = settings.savePresetMinimap('waiting');
    const result = missing.length ? `掛網設定部分完成。未套用或未確認的項目有${missing.join('、')}。` : '已套用一鍵掛網設定。';
    reportPreset(`${result}${pendingMinimapStatus}${saved ? '' : '重載後需重新套用小地圖設定。'}`);
    updateControls();
  }

  function failCampPreset(message) {
    campPreset = null;
    reportPreset(`一鍵掛網設定未完成。${message}${minimapPreset ? pendingMinimapStatus : ''}`);
    updateControls();
  }

  function advanceCampPreset(time) {
    const state = campPreset;
    const hud = presetCampHud();
    if (document.hidden || !hud || battleMinimap()) {
      cancelPresets('營地畫面已離開');
      return updateControls();
    }
    const dialog = state.phase === 'menu' ? exactControl(document, gameMenuDialog) :
      ['settings', 'apply', 'return'].includes(state.phase) ? exactControl(document, gameSettingsDialog) : null;
    if (presetDialogBlocked(dialog)) {
      cancelPresets('出現其他遊戲對話');
      return updateControls();
    }
    if (time >= state.expires) {
      if (state.phase === 'return') return finishCampPreset(['返回營地']);
      return failCampPreset('等待遊戲設定逾時，請確認營地選單。');
    }
    const keys = exactControl(hud, '.u2h-keys');
    if (state.phase === 'entry') {
      if (keys?.classList.contains('shut')) {
        const expand = exactControl(keys, 'button.u2h-tg[aria-label="展開按鈕"]');
        if (!enabled(expand) || state.expanded) return failCampPreset('無法核對營地按鈕的展開狀態。');
        state.expanded = true;
        return expand.click();
      }
      const menu = exactControl(keys, 'button.u2h-key[aria-label="選單"]');
      if (!enabled(menu)) return failCampPreset('找不到唯一可用的營地選單。');
      state.phase = 'menu';
      return menu.click();
    }
    if (state.phase === 'menu') {
      if (!visible(dialog)) return;
      const tile = exactControl(dialog, '.u2-stage button.u2-tile[data-id="set"]');
      if (!enabled(tile) || clean(tile.querySelector(':scope > b')?.textContent ?? '') !== '設定') {
        return failCampPreset('找不到唯一可用的「設定」入口。');
      }
      state.phase = 'settings';
      return tile.click();
    }
    if (state.phase === 'settings') {
      if (!visible(dialog)) return;
      state.phase = 'apply';
      state.dialog = dialog;
    }
    if (state.phase === 'apply') {
      if (dialog !== state.dialog || !visible(dialog)) return failCampPreset('設定畫面已離開或變更。');
      while (state.index < nativePresetOptions.length) {
        const { apply } = nativeOption(dialog, nativePresetOptions[state.index++]);
        if (apply) {
          state.changed = true;
          return apply();
        }
      }
      const missing = nativePresetOptions.map(option => nativeOption(dialog, option))
        .filter(option => !option.confirmed).map(option => option.name);
      if (missing.length || !state.opened) return finishCampPreset(missing);
      const back = exactControl(dialog, '.u2-top button.u2-back[data-act=close][aria-label="返回"]');
      if (!enabled(back)) return finishCampPreset(['返回營地']);
      state.phase = 'return';
      return back.click();
    }
    if (dialog) return;
    if (state.expanded && !keys?.classList.contains('shut')) {
      const collapse = exactControl(keys, 'button.u2h-tg[aria-label="收起按鈕"]');
      if (!enabled(collapse) || state.collapsing) return finishCampPreset(['營地按鈕收合']);
      state.collapsing = true;
      return collapse.click();
    }
    finishCampPreset([]);
  }

  function bindMinimapPreset() {
    if (!minimapPreset || minimapPreset.inBattle) return;
    minimapPreset.inBattle = true;
    settings.savePresetMinimap('battle');
    reportPreset('等待本場戰鬥畫面，再套用小地圖設定。');
  }

  function finishMinimapPreset(unconfirmed) {
    if (!minimapPreset?.expires) settings.savePresetMinimap(null);
    minimapPreset = null;
    reportPreset(unconfirmed.length ? `小地圖設定未完成。未套用或未確認的項目有${unconfirmed.join('、')}。` : '小地圖設定已套用。');
  }

  function applyMinimapPreset(minimap) {
    const state = minimapPreset;
    if (!state || battleOverlayPresent()) return false;
    if (!state.expires) {
      if (!exposedBattleScreen({ type: 'battle' }, minimap)) return false;
      Object.assign(state, { expires: performance.now() + 5500, zoomClicks: 0, tried: new Set() });
      settings.savePresetMinimap(null);
      reportPreset('正在核對本場小地圖設定。');
    }
    const bar = exactControl(minimap.closest('.ix-mini')?.parentElement, ':scope > .ix-minibar');
    if (state.bar && state.bar !== bar) {
      finishMinimapPreset(['小地圖介面已變更']);
      return false;
    }
    if (!visible(bar)) return false;
    state.bar = bar;
    const smaller = exactControl(bar, 'button[data-mz="-1"]');
    const filters = exactControl(bar, 'button[data-mf]');
    const pop = exactControl(bar, '.pop');
    const markers = minimapMarkers.map(([key, name]) => ({ name, marker: exactControl(pop, `button[data-mk=${key}]`) }));
    const clickOption = button => {
      hold([]);
      button.click();
      return true;
    };
    if (enabled(smaller) && state.zoomClicks < 3) {
      state.zoomClicks += 1;
      return clickOption(smaller);
    }

    const missing = markers.filter(({ marker }) => !marker?.classList.contains('on'));
    if (missing.some(({ marker }) => marker) && pop?.hidden && enabled(filters) && !state.opened) {
      state.opened = true;
      return clickOption(filters);
    }
    const next = missing.find(({ name, marker }) => !state.tried.has(name) && enabled(marker));
    if (next) {
      state.tried.add(next.name);
      return clickOption(next.marker);
    }

    if (state.opened && pop && !pop.hidden && enabled(filters) && !state.closing) {
      state.closing = true;
      return clickOption(filters);
    }
    const unconfirmed = missing.map(({ name }) => name);
    if (!visible(smaller) || !smaller.disabled) unconfirmed.unshift('小地圖最小縮放');
    if (state.opened && !pop?.hidden) unconfirmed.push('掉落選單收合');
    finishMinimapPreset(unconfirmed);
    return false;
  }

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

  function click(button, screen, now, message, take = false, active = run) {
    if (!enabled(button) || button.matches('.u2x-ticks button.lk, button.u2-map.off')) return;
    if (active === run) hold([]);
    else {
      const layers = raidCardLayers();
      const card = screen.type === 'cards' && screen.chooser.contains(button) &&
        button.matches('button.ic-card, button.ic-btn.remove, button.ic-btn.reroll') && layers.every(layer => layer.contains(screen.chooser));
      const stored = screen.type === 'stored-upgrades' && button === screen.button && !layers.length;
      if ((!card && !stored) || !exposedCard(button)) return report('等待可操作的炎魔技能牌。');
    }
    const timeout = active.phase === 'launch' || active.phase === 'merchant' ? 12000 : 5500;
    const pending = { type: screen.type, key: screen.key, chooser: screen.chooser, expires: now + timeout };
    if (take) pending.takeButton = button;
    active.pending = pending;
    active.nextAt = now + 380;
    report(message);
    button.click();
    if (pending.takeButton) pending.takeAccepted = button.classList.contains('chosen');
  }

  function readMapScreen(config) {
    const expeditions = [...document.querySelectorAll('#app .u2-exp[role="dialog"]')].filter(visible);
    if (expeditions.length > 1) return null;
    const [expedition] = expeditions;
    const scope = expedition ?? document;
    const difficulty = expedition ? one(/^難度設定$/u, scope, button => button.matches('button.u2-diffbtn') && enabled(button)) :
      one(/^難度設定/u, scope);
    if (!expedition && !difficulty) return null;
    const departures = matching(/^出發$/u, scope, button => enabled(button) && (!expedition ||
      button.matches('.u2d-cb > button.u2-go[data-act="go"], .u2x-gobar > button.u2-go')));
    if (!expedition && departures.length !== 1) return null;
    let depart = departures.length === 1 ? departures[0] : null;
    if (expedition && departures.length === 2) {
      const primary = departures.filter(button => button.matches('.u2d-cb > button[data-act="go"]'));
      if (primary.length === 1) [depart] = primary;
    }
    const maps = matching(/./u, scope, button => visible(button) && (!expedition || button.matches('button.u2-map')))
      .filter(button => rules.isMapButton(button.innerText || label(button), config.map));
    const map = maps.length === 1 ? maps[0] : null;
    const mapAvailable = enabled(map) && !map.classList.contains('off');
    const scenarioSelected = Boolean(map && (expedition ? map.classList.contains('on') :
      map.getAttribute('aria-selected') === 'true' || map.getAttribute('aria-pressed') === 'true' ||
      rules.isSelectedMap(document.getElementById('app')?.innerText ?? '', config.map)));
    const displayedDifficulty = clean(expedition ? difficulty?.querySelector('.tx b')?.firstChild?.textContent ?? '' :
      difficulty.innerText.replace(/^難度設定\s*[:：]?\s*/u, '').replace(/\s*[×x]\s*[\d.]+\s*$/u, ''));
    const dialogs = [...scope.querySelectorAll('[role=dialog][aria-label="難度設定"]')].filter(visible);
    const [dialog] = dialogs;
    const options = dialogs.length === 1 ? matching(/./u, dialog, button => enabled(button) && !button.classList.contains('lk') &&
      (!expedition || button.matches('.u2x-ticks button[data-k]'))) : [];
    const desiredRank = rules.difficulties.indexOf(config.difficulty);
    const targetDifficulty = desiredRank < 0 ? config.difficulty :
      rules.difficulties.slice(0, desiredRank + 1).findLast(name => options.some(button => label(button) === name));
    const choices = options.filter(button => label(button) === targetDifficulty);
    const difficultyOption = choices.length === 1 ? choices[0] : null;
    const difficultyPreviewed = Boolean(difficultyOption?.classList.contains('on') ||
      difficultyOption?.getAttribute('aria-pressed') === 'true');
    const confirmDifficulty = dialogs.length === 1 ? one(/^確定$/u, dialog,
      button => enabled(button) && (!expedition || button.matches('button[data-ok]'))) : null;
    const key = `map:${mapAvailable}:${scenarioSelected}:${displayedDifficulty}:${dialogs.length}:${targetDifficulty}:${difficultyPreviewed}`;
    return { type: 'map', key, expedition, difficulty, map, mapAvailable, scenarioSelected, depart, departures,
      displayedDifficulty, difficultyOpen: dialogs.length > 0, targetDifficulty, difficultyOption, difficultyPreviewed, confirmDifficulty };
  }

  function handleMapSelection(screen, now) {
    const desired = run.config.difficulty;
    const mapName = run.config.map.name;
    if (!screen.map) return halt(`關卡「${mapName}」目前無法選擇。`);
    if (!screen.mapAvailable) return halt(`關卡「${mapName}」尚未解鎖或開放。`);
    if (screen.difficultyOpen) {
      if (!screen.confirmDifficulty) return halt('無法核對遊戲難度視窗的確認按鈕。');
      if (!screen.scenarioSelected || !desired) return click(screen.confirmDifficulty, screen, now, '關閉遊戲難度設定。');
      if (!screen.difficultyOption) return halt(`無法核對不高於「${desired}」的可用難度。`);
      if (!screen.difficultyPreviewed) {
        return click(screen.difficultyOption, screen, now, `選擇已解鎖難度「${screen.targetDifficulty}」。`);
      }
      run.confirmedDifficulty = screen.targetDifficulty;
      return click(screen.confirmDifficulty, screen, now, `確認難度「${screen.targetDifficulty}」。`);
    }
    if (!screen.scenarioSelected) {
      run.confirmedDifficulty = run.mapReadyAt = null;
      return click(screen.map, screen, now, `選擇關卡「${mapName}」。`);
    }
    const current = screen.displayedDifficulty;
    const verified = current && (current === run.confirmedDifficulty || (!screen.expedition && current === desired));
    if (screen.difficulty && desired && !verified) {
      return click(screen.difficulty, screen, now, '檢查本場可用難度。');
    }
    if (!screen.depart || !current) {
      run.mapReadyAt ??= now;
      if (now - run.mapReadyAt > 12000) return halt('未能核對遊戲目前難度與出發按鈕。');
      return report('等待出發畫面載入。');
    }
    run.confirmedDifficulty = run.mapReadyAt = null;
    run.phase = 'launch';
    run.resumed = false;
    run.battleMap = run.config.map;
    bindMinimapPreset();
    newPatrol();
    saveCheckpoint(false);
    return click(screen.depart, screen, now, `${mapName}／${current}出發。`);
  }

  function resultReturn(result) {
    const present = element => element.getClientRects().length && element.checkVisibility({ visibilityProperty: true });
    if (result.querySelector('[data-act="lobby"], .tmr')) return { blocked: '偵測到多人結算。' };
    if ([...result.querySelectorAll('.sell')].some(present)) return { blocked: '結算販售介面仍開啟。' };
    if ([...document.querySelectorAll(`${dialogLayers}, [role=alertdialog]`)]
      .some(layer => !layer.contains(result) && present(layer))) return { blocked: '另有遊戲對話開啟。' };

    const fields = [...result.querySelectorAll(':scope > .ttl > i')].filter(visible);
    const field = clean(fields[0]?.innerText ?? '').replace(/\s/gu, '');
    const expectedMaps = run?.battleMap ? [run.battleMap] : rules.maps;
    const matches = expectedMaps.filter(map => [map.name, map.alias].filter(Boolean)
      .some(name => clean(name).replace(/\s/gu, '') === field));
    if (fields.length > 1 || (field && matches.length !== 1)) return { blocked: '無法核對本場結算地圖。' };

    const returnLabel = /^(?:回營地|回到獵人營地)$/u;
    const buttons = [...result.querySelectorAll('button')];
    const labeled = buttons.filter(button => returnLabel.test(label(button)));
    const hasActions = Boolean(result.querySelector('[data-act]'));
    const candidates = hasActions ? buttons.filter(button => button.matches('[data-act="back"]')) : labeled;
    const [button] = candidates;
    const text = label(button);
    if (candidates.length > 1 || (hasActions && !button && labeled.length) || (text && !returnLabel.test(text))) {
      return { blocked: '無法辨識唯一的回營按鈕。' };
    }
    if (!field) return { waiting: '結算地圖尚未顯示' };
    if (!returnLabel.test(text) || !enabled(button) || !commission.exposed(button)) {
      return { waiting: '回營按鈕未就緒或被遮擋' };
    }
    return { button };
  }

  function readScreen(config, observedMinimap) {
    const results = [...document.querySelectorAll(resultScreenSelector)].filter(visible);
    if (results.length > 1) return { type: 'result', key: 'result', blocked: '同時顯示多個結算畫面。' };
    const [resultWindow] = results;
    if (resultWindow) return { type: 'result', key: 'result', resultWindow, ...resultReturn(resultWindow) };

    const layers = [...document.querySelectorAll(dialogLayers)].filter(visible);
    const boards = [...document.querySelectorAll('#app .u2-scr-bingo')].filter(visible);
    if (boards.length) {
      const board = boards[0];
      const confirmations = [...document.querySelectorAll('#modal .notice[role="alertdialog"] > .notice-msg')];
      if (confirmations.some(message => visible(message) && /確定要上交嗎/u.test(message.innerText))) {
        return { type: 'commission-confirmation', key: 'commission-confirmation' };
      }
      const isolated = boards.length === 1 && board.matches(commission.boardSelector) &&
        layers.every(layer => board.contains(layer) || layer.contains(board));
      const choiceListPresent = Boolean(board.querySelector(`${commission.choiceRowSelector}, button[data-pick]`));
      return { type: 'commission', key: 'commission', choiceListPresent, board: isolated ? commission.readBoard(board) : null };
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
      const action = merchant.planBulk(bulk, auditRings ? run?.ringAudit : undefined, config.saleCeiling,
        merchant.inventoryUsage(shop)?.capacity);
      return { type: 'bulk-sale', key: `bulk:${action.fingerprint ?? 'unknown'}`, action, bulk, shop };
    }
    if (bulkLayers.length) return { type: 'unknown', key: 'bulk-dialog' };
    if (shop) {
      const inventory = merchant.inventoryCount(shop);
      return { type: 'merchant', key: `merchant:${inventory}`, inventory,
        button: one(/^一鍵賣裝備$/u, shop), close: one(/^關閉$/u, shop) };
    }

    const cardScreen = readCardScreen(config, layers);
    if (cardScreen) return cardScreen;

    const result = layers.find(layer => {
      const heading = clean(layer.querySelector('h1,h2,[class*=title],[role=heading]')?.innerText ?? '');
      return /結算|通關成功|拓荒成功|拓荒失敗|挑戰成功|拓荒結束/u.test(heading);
    });
    if (result) return { type: 'result', key: 'result', blocked: '無法核對結算畫面。' };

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
      const pending = clean(upgrades?.querySelector('.ih-lvup-n')?.innerText ?? upgrades?.innerText ?? '');
      if (/^(?:[1-9]\d*|99\+)$/u.test(pending)) {
        return { type: 'stored-upgrades', key: `stored-upgrades:${pending}`, button: upgrades, minimap };
      }
      return { type: 'battle', key: 'battle', minimap };
    }

    if (hud) {
      const hudText = clean(hud.innerText);
      const jobsInHud = rules.jobs.filter(name => hudText.includes(name));
      const jobMatches = jobsInHud.length === 1 && jobsInHud[0] === config.job;
      const camp = one(/^出發拓荒$/u);
      const mapScreen = readMapScreen(config);
      if (mapScreen || (camp && !layers.length)) {
        if (!jobMatches) return { type: 'wrong-job', key: 'wrong-job', camp: Boolean(camp && !layers.length) };
      }
      if (mapScreen) return mapScreen;
      if (camp && !layers.length) {
        const entries = [...document.querySelectorAll(`#app ${commission.entrySelector}`)].filter(enabled);
        return { type: 'camp', key: 'camp', button: camp,
          commissionEntry: entries.length === 1 ? entries[0] : null,
          character: auditRings ? one(/^角色(?:\s*\+\d+)?$/u) : null };
      }
    }
    return { type: 'unknown', key: 'unknown' };
  }

  function readCardScreen(config, layers, nativeOnly = false) {
    const cardWindows = [...document.querySelectorAll('#modal .ic-win')].filter(element =>
      element.getClientRects().length && element.checkVisibility({ visibilityProperty: true }));
    if (cardWindows.length > 1) {
      return { type: 'cards', key: 'cards:transition', chooser: null, ready: false, waiting: '目前牌組', cards: [] };
    }
    const [cardWindow] = cardWindows;
    let chooser = cardWindow ?? null;
    if (!chooser && !nativeOnly) {
      chooser = layers.find(layer => /技能升級寶箱|戰鬥命令\s*:\s*選一招升級|(?:選一[個件種]|挑選|選擇).{0,8}道具|寶箱.{0,8}選擇/u
        .test(clean(layer.querySelector('h1,h2,[class*=title]')?.innerText ?? ''))) ?? null;
    }

    if (chooser) {
      const heading = clean(chooser.querySelector('.ic-title,h1,h2,[class*=title]')?.innerText ?? '');
      const chest = heading.includes('寶箱');
      const skillChest = heading.includes('技能升級寶箱') || /^戰鬥命令\s*:\s*選一招升級$/u.test(heading);
      const itemsOnly = !skillChest && (chest || chooser !== cardWindow || heading.includes('道具'));
      const opening = heading.includes('起手技能');
      const upgrade = !opening && !itemsOnly && !chest && !skillChest;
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
        const tagVisible = !(upgrade || skillChest) || visible(tag);
        return {
          button,
          name: name && !visible(name) ? '' : clean(name?.innerText ?? button.innerText.split('\n')[0]),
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
      const visibleCards = Boolean(heading && offered.length && offered.every(card =>
        card.name && visible(card.button) && (!(opening || skillChest) || card.enabled)));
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
    return null;
  }

  function sameCardView(first, second) {
    return first?.chooser === second.chooser && first?.key === second.key;
  }

  function observeCardView(screen, now, active = run) {
    if (screen.type !== 'cards' || (!screen.ready && !screen.canUseVerifiedLevels) || !screen.cards.length) {
      active.cardView = null;
      return false;
    }
    if (!sameCardView(active.cardView, screen) || active.cardView.availability !== screen.availability ||
        screen.cardButtons.some((button, index) => active.cardView.buttons[index] !== button)) {
      active.cardView = { chooser: screen.chooser, key: screen.key, availability: screen.availability, buttons: screen.cardButtons, since: now };
      return false;
    }
    // 其他卡的等級或標籤未齊時，延長等候後再使用本手可驗證的 Lv. 候選。
    const settleMs = !screen.canUseVerifiedLevels ? cardSettleMs :
      screen.unfinishedTalent ? incompleteTalentFieldWaitMs : incompleteCardLevelWaitMs;
    return now - active.cardView.since >= settleMs;
  }

  function handleCards(screen, now, stable, active = run) {
    const raid = active !== run;
    if (!raid) hold([]);
    if (!stable) return report(screen.ready && !screen.cards.length ? '等待卡片可以選取。' :
      screen.waiting ? `等待卡片完整顯示（${screen.waiting}）。` : '等待卡片完整顯示。');
    const send = (button, message, take) => click(button, screen, now, message, take, active);
    if (!raid && active.config.noPickup && screen.chest && screen.itemsOnly && enabled(screen.skip)) {
      return send(screen.skip, '站樁不拾取，放棄寶箱道具。');
    }
    if (active.phase === 'launch') {
      prepareMagnetView();
      active.phase = 'battle';
    }
    if (!raid) active.progressAt = 0;
    const removing = screen.remove?.classList.contains('on') && label(screen.remove) === '取消移除';
    const remaining = clean(screen.remove?.innerText ?? '').match(/移除一張\s*\(剩\s*(\d+)\)/u);
    const reserve = clean(screen.reroll?.innerText ?? '').match(/重抽\s*\(剩\s*(\d+)\)/u);
    const { opening } = screen;
    const { job, plan } = active.config;
    const icons = [...document.querySelectorAll(hudSkillIcons)].filter(icon => !raid || visible(icon));
    const learned = rules.skillNames(icons.map(icon => icon.alt));
    for (const skill of learned) active.openingPicked.add(skill);
    const pendingOpeners = active.openingTargets.filter(skill => !active.openingPicked.has(skill));
    const hasReroll = Boolean(screen.reroll);
    const canReroll = enabled(screen.reroll);
    const remainingRerolls = Number(reserve?.[1]);
    const checkPendingTalents = screen.standardUpgrade
      ? screen.cards.some(rules.isNewTalent) || (hasReroll && remainingRerolls !== 0)
      : screen.upgrade && screen.cards.filter(rules.isNewTalent).length > 1;
    const pendingTalents = checkPendingTalents
      ? (active.cardView.pendingTalents ??= readPendingTalents(icons, screen.standardUpgrade, active.openingTargets, !raid)) : [];
    if (!screen.itemsOnly) settings.remember(job, screen.cards.filter(card =>
      opening || /新技能|天賦|已啟用|(?:紅色|橙色|橘色|金色|紫色|藍色|綠色)強化/u.test(card.tag ?? '')).map(card => card.name));
    const action = rules.cardAction(screen.cards, {
      plan, opening, pendingOpeners, pendingTalents, itemsOnly: screen.itemsOnly, chest: screen.chest, skillChest: screen.skillChest,
      upgrade: screen.standardUpgrade,
      canSkip: enabled(screen.skip), removing,
      canRemove: enabled(screen.remove), remainingRemovals: Number(remaining?.[1]),
      canReroll, hasReroll, remainingRerolls,
    });
    if (!raid && active.config.stationary && !active.config.noPickup && screen.chest && ['take', 'skip-chest'].includes(action.type)) pauseAfterPickup(now);
    switch (action.type) {
      case 'take': {
        if (!exposedCard(action.card.button)) return report('等待選定的卡片可以點擊。');
        const openingName = action.pickedOpening ?? (!screen.standardUpgrade ? action.card.name : '');
        if (!screen.chest && !screen.itemsOnly && pendingOpeners.includes(openingName) && enabled(action.card.button)) active.pendingOpening = openingName;
        return send(action.card.button,
          action.random ? `未出現指定技能，隨機選擇 ${action.card.name}` : `選擇 ${action.card.name}`, true);
      }
      case 'skip-chest': return raid ? undefined : send(screen.skip, '寶箱沒有符合的道具，繼續刷圖。');
      case 'open-removal': return send(screen.remove,
        opening ? '開場先移除清單中的技能。' : '沒有目標卡，使用移除一張。');
      case 'remove-card': return send(action.card.button, `移除 ${action.card.name}`);
      case 'cancel-removal': return send(screen.remove, '取消移除，重新判斷。');
      case 'reroll': return send(screen.reroll,
        opening && pendingOpeners.length ? `重抽，尋找起手技能「${pendingOpeners[0]}」。` :
          screen.standardUpgrade && pendingTalents.length ? '重抽，尋找待抽天賦。' : '使用重抽。');
      default:
        if (action.awaitingTalentReroll) return report(Number.isFinite(remainingRerolls)
          ? '待抽天賦缺席，等待重抽按鈕可以使用。也可手動選卡。'
          : '待抽天賦缺席，等待顯示剩餘重抽次數。也可手動選卡。');
        active.manualChoice = { chooser: screen.chooser, key: screen.key, availability: screen.availability };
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

  function readPendingTalents(icons, allLearned, openingTargets, probe) {
    const hud = document.querySelector('#hud .ih');
    if (!hud) return [];
    const slots = new Map(icons.filter(visible).map(icon => [rules.skillName(icon.alt), icon.closest('.ih-slot')])
      .filter(([name, slot]) => name && visible(slot)));
    if (!slots.size) return [];
    const skills = allLearned ? [...new Set([...openingTargets, ...slots.keys()])] : openingTargets;
    const tipSelector = '.ih-tip:not(.rbt):not([hidden])';
    const visibleTips = () => [...hud.querySelectorAll(tipSelector)].filter(visible);
    const tipTitle = tip => rules.skillName(tip?.querySelector('.hd b')?.textContent);
    const pendingNames = tip => [...tip?.querySelectorAll('.ln.wait') ?? []].filter(visible).flatMap(row =>
      clean(row.innerText).replace(/^待抽\s*:?\s*/u, '').split('(', 1)[0].split('、'));
    if (!probe) return rules.skillNames(visibleTips().filter(tip => skills.includes(tipTitle(tip))).flatMap(pendingNames));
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
        names.push(...pendingNames(tip));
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

  function observeStandingCasts(image, player, pixelRatio, now) {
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
      enemyDistance ??= rules.minimapEnemyDistance(image, player, run.battleMap.name, pixelRatio,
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

  function minimapGeometry(canvas) {
    const { width, height, clientWidth, clientHeight } = canvas;
    if (!width || !height || !clientWidth || !clientHeight) return null;
    const mini = canvas.closest('.ix-mini');
    const expanded = mini.classList.contains('big');
    const native = expanded || Boolean(mini.parentElement.querySelector(':scope > .ix-minibar'));
    if (!native) return { width, height, pixelRatio: width / clientWidth, zoom: 1, native };
    const factor = expanded ? Number(mini.style.transform.match(/^scale\(([\d.]+)\)$/u)?.[1]) : 1;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    // Canvas 的像素寬高含完整縮放。遊戲的邊距與圖示使用較低的繪圖比例。
    const backing = dpr * factor;
    const tolerance = 1 + Math.max(clientWidth, clientHeight) * dpr / 2000;
    if (!(factor >= 1) || Math.abs(width - clientWidth * backing) > tolerance ||
        Math.abs(height - clientHeight * backing) > tolerance) return null;
    return { width, height, pixelRatio: dpr * factor ** 0.4, zoom: factor, native };
  }

  function resetMinimapGeometry(before, after) {
    hold([]);
    const span = frame => rules.minimapWorldScale(frame.width, frame.height, run.battleMap?.name, frame.pixelRatio) ||
      Math.min(frame.width, frame.height) - 12 * frame.pixelRatio;
    const ratio = span(after) / span(before);
    const reproject = point => point && {
      ...point, x: 0.5 + (point.x - 0.5) * before.width * ratio / after.width,
      y: 0.5 + (point.y - 0.5) * before.height * ratio / after.height,
    };
    run.anchor = reproject(run.anchor);
    run.centerTrail = run.centerTrail.map(reproject);
    run.ignored = run.ignored.map(reproject);
    run.centerReturn = null;
    run.clearPosition = null;
    run.blocks = 0;
    run.position = null;
    run.playerRecovery = { sample: null };
    run.missingAt = 0;
  }

  function readMinimap(canvas, aquaPhase = null, includeImage = false, requireUniquePlayer = false) {
    const geometry = minimapGeometry(canvas);
    if (!geometry) return null;
    const old = run.minimapGeometry;
    const { width, height, pixelRatio, zoom, native } = geometry;
    if (old && (width !== old.width || height !== old.height || pixelRatio !== old.pixelRatio ||
        zoom !== old.zoom || native !== old.native)) resetMinimapGeometry(old, geometry);
    run.minimapGeometry = geometry;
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
    const temple = run.templeOpening;
    const mapName = run.battleMap?.name;
    let field = null;
    if (mapName) field = centralMaps.get(mapName)?.(image, pixelRatio, true) ?? null;
    else for (const project of centralMaps.values()) {
      field = project(image, pixelRatio, false);
      if (field) break;
    }
    const previous = requireUniquePlayer || field || native || run.playerRecovery ? null : temple ? run.position ?? null : run.position;
    const marks = rules.analyzeMinimap(image, previous, pixelRatio, !run.battleMap || run.battleMap.name === '龍之谷',
      mapName === '水世界' ? aquaPhase : undefined, run.minimapWork, Boolean(field) || native, native);
    if (includeImage) marks.image = image;
    marks.field = field;
    marks.geometry = geometry;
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

  function sceneTarget(scene, position, now, kind, worldWidth, worldHeight) {
    if (!scene) return null;
    const marker = run.magnetView.read(now, kind);
    if (!marker) return null;
    const point = {
      x: position.x + (marker.x - 0.5) * scene.clientWidth / worldWidth,
      y: position.y + (marker.y - 0.49) * scene.clientHeight / worldHeight,
    };
    return onMinimap(point) && !run.ignored.some(ignored => ignored.kind === kind && distance(point, ignored) < 0.020) ? point : null;
  }

  function needsHealing() {
    const row = document.querySelector('#hud .ih-st .gr:not(.gx)');
    const hp = rules.healthPercent(row?.querySelector('.num')?.textContent, row?.querySelector('.g > .f')?.style.transform);
    return hp !== null && hp > 0 && hp <= potionHealthThreshold;
  }

  const minimapDropNames = { equip: '裝備', potion: '藥水', magnet: '磁鐵', chest: '寶箱' };

  function withMinimapHint(message) {
    const hidden = [...document.querySelectorAll('#hud .ix-minibar [data-mk]:not(.on)')]
      .map(button => minimapDropNames[button.dataset.mk]).filter(Boolean);
    return hidden.length ? `${message} 可在小地圖眼睛選單顯示${hidden.join('、')}。` : message;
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
    if (!marks) {
      run.playerRecovery = { sample: null };
      return waitForMinimapPlayer(now);
    }
    const field = marks.field;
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
    let position = marks.player;
    if (requireUniquePlayer || run.playerRecovery) position = confirmMinimapPlayer(position, now);
    else if (recoverPlayer && (run.missingAt || field) && position && run.position &&
        distance(position, run.position) > minimapContinuityDistance) {
      // 舊座標只用於連續追蹤；較大的跳點必須從下一幀起重新核對是否唯一。
      run.playerRecovery = { sample: null };
      position = null;
    }
    if (marks.geometry.native && run.position && !position) run.playerRecovery ??= { sample: null };
    if (run.playerRecovery && !position) return waitForMinimapPlayer(now);
    const passage = run.templeOpening ? prepareTempleOpening({ ...marks, player: position }, now) : false;
    if (passage === null) return;
    if (noPickup && !passage) return standWithoutPickup();
    if (!position) return waitForMinimapPlayer(now);
    const previous = run.position ?? position;
    const resumedTracking = Boolean(run.missingAt);
    run.missingAt = 0;
    run.playerRecovery = null;
    run.position = position;
    if (passage && noPickup) {
      return walkToTempleTurn(passage.position, position, now, (keys, pulse) => hold(keys, pulse));
    }
    const { width, height, pixelRatio, native } = marks.geometry;
    const projection = boss && rules.aquaProjection(width, height, pixelRatio);
    const aquaPosition = projection && projection.toChart(position);
    const scene = prepareMagnetView();
    const warnings = scene && run.magnetView.readHazards(now);
    if (warnings && run.warningFrame?.read !== warnings) run.warningFrame = { read: warnings, position };
    const captured = run.warningFrame?.position ?? position;
    const scale = passage ? passage.projection.scale : native && rules.minimapWorldScale(width, height, run.battleMap?.name, pixelRatio);
    const worldWidth = scale ? width / scale : field?.worldWidth ?? groundWidth;
    const worldHeight = scale ? height / scale : field?.worldHeight ?? groundHeight;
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
        const ready = observeStandingCasts(marks.image, position, pixelRatio, now);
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
    const potionPoint = lowHealth ? sceneTarget(scene, position, now, 'potion', worldWidth, worldHeight) : null;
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
    const magnetPoint = !potion && !run.returnToAnchor ? sceneTarget(scene, position, now, 'magnet', worldWidth, worldHeight) : null;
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
        return report(withMinimapHint(field ? `${centralStatus}等待掉落。` : '原地站樁，等待下一件掉落。'));
      }
    }
    if (!run.startedWalking && !outsidePatrol) {
      const hasDrop = Boolean(priority) || candidates.length > 0;
      if (hasDrop) run.walkReadyAt ||= now + 650;
      else run.walkReadyAt = 0;
      if (!priority && (!hasDrop || (run.magnetView && now < run.walkReadyAt))) {
        hold([]);
        run.progressAt = 0;
        if (field) report(withMinimapHint(`${centralStatus}${hasDrop ? '確認附近掉落。' : '等待掉落。'}`));
        else if (stationary) report('原地站樁，確認附近掉落。');
        else if (templePatrol) report(withMinimapHint(hasDrop ? '在定位點確認附近掉落。' : '在定位點等待附近掉落。'));
        else if (run.resumed) report(withMinimapHint(hasDrop ? '在接續位置確認附近掉落。' : '在接續位置等待附近掉落。'));
        else report(withMinimapHint(hasDrop ? '開場在中央確認第一批掉落。' : '開場在中央等待掉落。'));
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

  function standWithoutPickup() {
    hold([]);
    report('站樁不拾取，原地等待。');
  }

  function newPatrol() {
    run.magnetView?.close();
    Object.assign(run, { anchor: null, anchorMap: null, position: undefined, minimap: null, copy: null, context: null, minimapWork: null, minimapGeometry: null,
      missingAt: 0, playerRecovery: null, cardExitAt: undefined, target: null,
      targetKind: null, scene: null, magnetView: null, sceneSeenAt: -Infinity, aquaBoss: null, warningFrame: null,
      standingCasts: {},
      dodge: { keys: [], position: null, movedAt: 0, blocked: '', blockedUntil: 0 },
      lastLoot: [], ignored: [], waypoint: 0, pickupAt: 0, centerTrail: [], centerReturn: null, patrolWaitUntil: 0,
      progressAt: 0, blocks: 0, clearPosition: null, detour: null, startedWalking: false, walkReadyAt: 0, standUntil: 0, returnToAnchor: false,
      openingPicked: new Set(), pendingOpening: null, pendingCastToggle: null, finishedCastToggles: new Set(),
      templeOpening: run.battleMap?.name === '時間神殿' ? { phase: 'waiting', cards: [] } : null });
  }

  function handleResult(screen, now) {
    const entering = run.phase === 'battle';
    if (entering) {
      hold([]);
      run.magnetView?.close();
      clearCheckpoint();
      run.done += 1;
      run.phase = 'result';
      run.result = { element: screen.resultWindow, expires: now + resultWaitMs };
    }
    const stopResult = reason => halt(`已完成 ${run.done} 場，需手動返回營地。${reason}`);
    if (screen.blocked) return stopResult(screen.blocked);
    if (screen.type !== 'result' || screen.resultWindow !== run.result.element) return stopResult('原結算畫面已變更。');
    const reason = screen.waiting ? `（${screen.waiting}）` : '';
    if (now >= run.result.expires) return stopResult(`等待結算確認逾時${reason}。`);
    // 停鍵後重新核對畫面，回營前每輪都讀取當下的地圖與按鈕。
    if (entering || !screen.button) return report(`等待結算確認${reason}。`);

    run.phase = 'commission';
    run.result = null;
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

  function awaitingManualCard(active, screen, stable) {
    const choice = active.manualChoice;
    if (!choice) return false;
    if (screen.type === 'unknown' || (screen.type === 'cards' && sameCardView(choice, screen) &&
        choice.availability === screen.availability)) return true;
    if (screen.type === 'cards' && choice.requireManual && choice.key === screen.key) return true;
    if (screen.type !== 'cards' || stable) active.manualChoice = null;
    return false;
  }

  function confirmCardSubmission(active, pending, screen) {
    if (pending?.takeButton && !pending.takeAccepted && screen.type === 'cards' && pending.key === screen.key) {
      const learned = active.pendingOpening && rules.skillNames([...document.querySelectorAll(hudSkillIcons)].map(icon => icon.alt))
        .includes(active.pendingOpening);
      if (!learned) {
        active.pending = null;
        active.pendingOpening = null;
        active.manualChoice = { chooser: screen.chooser, key: screen.key, availability: screen.availability, requireManual: true };
        report('上一組選卡尚未收到確認，請手動選卡後繼續。');
        return false;
      }
    }
    if (pending && active.pendingOpening) {
      active.openingPicked.add(active.pendingOpening);
      active.pendingOpening = null;
    }
    active.pending = null;
    return true;
  }

  function tick() {
    const time = performance.now();
    if (!document.hidden && tickRaid(time)) return;
    if (campPreset) return advanceCampPreset(time);
    if (minimapPreset?.expires && time >= minimapPreset.expires) finishMinimapPreset(['等待小地圖控制項逾時']);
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
    if (minimapPreset?.inBattle && screen.type === 'result') finishMinimapPreset(['副本已結束']);
    if (run.phase === 'result') return handleResult(screen, now);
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
    const stableCards = observeCardView(screen, now);
    if (awaitingManualCard(run, screen, stableCards)) return;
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
    if (!confirmCardSubmission(run, pending, screen)) return;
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
        run.confirmedDifficulty = run.mapReadyAt = null;
        return click(screen.button, screen, now, '開啟出發畫面。');
      }
      if (screen.type === 'map') return handleMapSelection(screen, now);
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
        if (applyMinimapPreset(screen.minimap)) return;
        return walk(screen.minimap, now);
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
      if (screen.type === 'result' && run.phase === 'battle') return handleResult(screen, now);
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
    if (current.map.name !== before.config.map?.name) config.map = current.map;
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
      if (resumed) {
        run.battleMap = progress ? progress.battleMap : battleIntroMap() ?? observedBattleMap ??
          (automatic || centralMaps.has(config.map.name) ? null : config.map);
        newPatrol();
        observeTempleOpening(screen);
        run.position = null;
      }
    }
    restoreTiming(run);
    if (resumed) bindMinimapPreset();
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
    cancelPresets('刷圖已暫停', false);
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

  presetButton.addEventListener('click', event => {
    if (!event.isTrusted || campPreset || run || suspended || document.hidden || !checkpointReady) return;
    if (!presetCampHud() || battleMinimap() || raidScreenOwnsBattle(performance.now())) {
      return reportPreset('請在單人營地待機時套用掛網設定。');
    }
    const dialog = exactControl(document, gameSettingsDialog);
    if (presetDialogBlocked(dialog)) return reportPreset('請先關閉其他遊戲對話，再套用掛網設定。');
    candidate = null;
    campPreset = { phase: dialog ? 'apply' : 'entry', dialog, opened: !dialog, index: 0,
      expires: performance.now() + 7000 };
    reportPreset('正在核對遊戲設定。按 F8 可取消。');
    updateControls();
  });
  start.addEventListener('click', () => {
    if (run || raidBattle?.running || campPreset || !checkpointReady) return;
    if (!document.hidden && tickRaid(performance.now(), true)) return;
    if (gamePaused()) return report('請關閉遊戲選單，再接續本場。');
    const current = settings.getConfig();
    const minimap = battleMinimap();
    const config = (minimap && checkpoint?.progress?.config) || current;
    const screen = readScreen(config);
    if (screen.type === 'wrong-job') return report(`請先在遊戲切換至「${config.job}」。`);
    const atCamp = ['camp', 'map'].includes(screen.type);
    if (checkpoint?.requiresCamp && !atCamp) return report(manualBattleStatus);
    const resumed = Boolean(minimap) && isBattleScreen(screen);
    if (!resumed && !atCamp) {
      return report(minimap && screen.type !== 'result' ? '請關閉副本中的選單，再接續本場。' : '請在營地開始或在副本中接續。');
    }
    if (!allowsFocus(config)) return;
    beginRun(config, screen, resumed);
  });
  autoResume.addEventListener('change', () => {
    candidate = null;
    if (!settings.autoResume() && raidBattle && !raidBattle.ended && !raidBattle.stopped) stopRaid('已關閉本場炎魔選卡接續。');
  });
  function saveTimingPreferences() {
    const minutes = normalizeMinutes(hours.valueAsNumber * 60);
    hours.value = minutes / 60;
    showTimingFields();
    settings.saveRunTiming(timingMode.value, minutes);
  }
  timingMode.addEventListener('change', saveTimingPreferences);
  hours.addEventListener('change', saveTimingPreferences);
  stop.addEventListener('click', () => {
    if (raidBattle && !raidBattle.ended) return stopRaid('已手動停止本場炎魔選卡。');
    halt('已手動停止。');
  });
  window.addEventListener('blur', () => {
    if (run && !run.config.continueWhenUnfocused) pauseRun();
    candidate = null;
  }, { signal: lifecycle.signal });
  document.addEventListener('visibilitychange', () => {
    candidate = null;
    if (document.hidden) {
      cancelPresets('遊戲頁面已隱藏', false);
      pauseRun();
    }
    if (!run) updateControls();
  }, { signal: lifecycle.signal });
  window.addEventListener('pagehide', () => {
    cancelPresets('遊戲頁面已離開', false);
    pauseRun();
  }, { signal: lifecycle.signal });
  document.addEventListener('click', event => {
    if (!event.isTrusted) return;
    if (campPreset && !event.composedPath().includes(host)) {
      cancelPresets('已偵測到手動操作');
      updateControls();
    }
    if (minimapPreset?.inBattle && event.target.closest?.('#hud .ix-minibar')) {
      cancelPresets('已偵測到手動操作小地圖');
    }
    if (run?.phase === 'battle' && event.target.closest?.('#hud .ix-minibar button[data-mz]')) {
      hold([]);
      run.playerRecovery = { sample: null };
    }
    if (run?.saleArm && event.target.closest?.(bulkSaleScreen)) {
      halt('已偵測到手動操作一鍵賣，助手已停止販售。');
    }
    if (run?.phase === 'commission' && event.target.closest?.(commission.boardSelector)) {
      return halt('已偵測到手動操作委託，助手已停止販售。');
    }
    const active = run ?? suspended;
    const slot = event.target.closest?.('#hud .ih-skills .ih-slot.tog');
    const skill = slot && clean(slot.querySelector('img.ih-ico')?.alt ?? '');
    if (active?.phase === 'battle' && skill && movingCastSkills(active).includes(skill)) {
      active.finishedCastToggles.add(skill);
      if (active.pendingCastToggle?.name === skill) active.pendingCastToggle = null;
    }
    const button = event.target.closest?.('button,[role=button]');
    if (button?.matches('button.cv-go[data-act=start]')) return rememberRaidDeparture(button);
    if (run || battleMinimap()) return;
    if (label(button) !== '出發') return;
    const screen = readScreen(settings.getConfig(gameJob()));
    if (screen.type === 'map' && !screen.difficultyOpen && screen.departures.includes(button)) {
      const chosen = screen.expedition?.querySelector('button.u2-map.on:not(.off)');
      const selected = rules.maps.filter(map => screen.expedition
        ? chosen && rules.isMapButton(chosen.innerText, map)
        : rules.isSelectedMap(document.getElementById('app')?.innerText ?? '', map));
      clearCheckpoint();
      if (selected.length === 1) {
        raidEntry = raidBattle = null;
        departingBattleHud = undefined;
        setOtherBattle(false);
        observedBattleMap = selected[0];
      }
    }
  }, { capture: true, signal: lifecycle.signal });
  window.addEventListener('keydown', event => {
    if (!event.isTrusted) return;
    const direction = /^(Arrow(?:Left|Right|Up|Down)|Key[WASD])$/u.test(event.code);
    if ((event.code === 'F8' || direction) && !document.hidden && raidScreenOwnsBattle(performance.now())) {
      if (event.code === 'F8' && raidBattle && !raidBattle.ended && !raidBattle.stopped && !checkpoint?.requiresCamp) {
        event.preventDefault();
        event.stopImmediatePropagation();
        suspendOrdinaryBattle();
        stopRaid('已按 F8 停止本場炎魔選卡。');
      }
      return;
    }
    const canStopRun = run || (!checkpoint?.blocked && (suspended || checkpoint || battleMinimap()));
    if (event.code === 'F8' && (canStopRun || campPreset || minimapPreset)) {
      event.preventDefault();
      event.stopImmediatePropagation();
      halt('已按 F8 停止。');
    } else if (canStopRun && direction &&
        !event.composedPath().includes(host) &&
        !event.target.closest?.('input,select,textarea,[contenteditable=true]')) {
      halt('已偵測到手動走位，刷圖停止。');
    }
  }, { capture: true, signal: lifecycle.signal });

  if (settings.retiredMode) blockUnsupportedBattle();
  if (checkpointReady) {
    loadCheckpoint();
    restoreBattleGuard();
    restorePreset();
  } else runtime.sendMessage({ type: 'battle-tab-id' }).then(result => {
    if (lifecycle.signal.aborted) return;
    if (Number.isInteger(result?.tabId)) checkpointTab = result.tabId;
    loadCheckpoint();
    restoreBattleGuard();
    if (checkpoint?.blocked) saveCheckpoint(true, suspended);
  }).catch(() => {}).finally(() => {
    checkpointReady = true;
    if (!lifecycle.signal.aborted) restorePreset();
  });
  updateControls();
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
      cancelPresets('助手面板已關閉');
      lifecycle.abort();
      clearInterval(timer);
      hold([]);
      return;
    }
    try {
      tick();
    } catch (error) {
      if (campPreset) failCampPreset('讀取遊戲設定失敗，請確認目前畫面。');
      else if (raidBattle?.running) stopRaid('讀取炎魔技能牌失敗，已停止。');
      else if (run || (battleMinimap() && !checkpoint?.blocked)) {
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
    cancelPresets('助手已卸載');
    hold([]);
    (run ?? suspended)?.magnetView?.close();
    lifecycle.abort();
    clearInterval(timer);
  }, { signal: lifecycle.signal });
})();
