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
  if (previous?.dataset.version === version) return;
  previous?.shadowRoot?.getElementById('stop')?.click();
  previous?.remove();
  const { clean, distance } = rules;

  const host = document.createElement('div');
  host.id = 'tuohuang-farm-controls';
  host.dataset.version = version;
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
      input, select, button { font: inherit; color: inherit; background: #283e39; border: 1px solid #6c9483;
        border-radius: 4px; padding: 3px 5px; }
      input[type=number] { width: 38px; }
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
        <footer>
          <label>場次 <input id="round-limit" type="number" min="1" max="20" value="1" inputmode="numeric"></label>
          <button type="button" id="start">開始</button>
          <button type="button" id="stop" disabled>停止 F8</button>
        </footer>
        <details class="config">
          <summary>職業、技能與關卡</summary>
          <div class="config-scroll">
            <fieldset id="settings-fields" aria-label="掛機設定">
              <label>刷圖模式<select id="farm-mode">
                <option value="normal">一般刷圖</option>
                <option value="reboot">刷 Reboot 戒指</option>
              </select></label>
              <label class="toggle"><input type="checkbox" id="farm-stationary">原地站樁</label>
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
  const commissionStatus = panel.getElementById('farm-commission');
  const limit = panel.getElementById('round-limit');
  const start = panel.getElementById('start');
  const stop = panel.getElementById('stop');
  const held = new Set();
  const codes = { ArrowLeft: 37, ArrowUp: 38, ArrowRight: 39, ArrowDown: 40, KeyF: 70 };
  const route = [[0.030, 0], [0.022, 0.022], [-0.022, 0.022], [-0.030, 0], [-0.022, -0.022], [0.022, -0.022]];
  const sceneTrackingGraceMs = 750;
  const stationaryPickupPauseMs = 650;
  const potionHealthThreshold = 70;
  const cardSettleMs = 300;
  const nestConfirmMs = 250;
  const nestMissingMs = 520;
  const aquaBossConfirmationMs = 650;
  const groundWidth = 6000;
  const groundHeight = 4500;
  const hudSkillIcons = '#hud .ih-skills .ih-slot img.ih-ico';
  const cardAppearanceProperties = ['opacity', 'visibility', 'transform', 'translate', 'scale', 'filter', 'clipPath'];
  const lifecycle = new AbortController();
  let run = null;
  let inputRevision = 0;
  const settings = globalThis.TuohuangSettings.mount(panel, report);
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
    const text = run ? `${run.done}/${run.limit} 場 · ${message}` : message;
    if (status.textContent !== text) status.textContent = text;
  }

  function sendKey(type, code) {
    document.body.dispatchEvent(new KeyboardEvent(type, {
      key: code === 'KeyF' ? 'f' : code, code, keyCode: codes[code], which: codes[code],
      bubbles: true, cancelable: true, composed: true,
    }));
  }

  function hold(keys, pulseMs = 0) {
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
    }
    if (pulseMs && keys.length) setTimeout(() => {
      if (inputRevision === revision) hold([]);
    }, pulseMs);
  }

  function halt(message) {
    hold([]);
    run?.magnetView?.close();
    run = null;
    start.disabled = false;
    stop.disabled = true;
    limit.disabled = false;
    updateStartControl();
    settings.lock(false);
    report(message);
  }

  function visible(element) {
    return Boolean(element?.getClientRects().length && element.checkVisibility({ visibilityProperty: true, opacityProperty: true }));
  }

  function battleMinimap() {
    const minimap = document.querySelector('.ix-mini canvas');
    return visible(minimap) && visible(document.querySelector('#hud .ih')) ? minimap : null;
  }

  function updateStartControl() {
    const inBattle = Boolean(battleMinimap()) && !visible(document.querySelector('#app .u2-scr-result .ir2'));
    const text = inBattle ? '接續本場' : '開始';
    if (start.textContent !== text) start.textContent = text;
  }

  const label = element => clean(element?.getAttribute('aria-label') || element?.innerText || element?.title || '');
  const enabled = element => visible(element) && !element.disabled && element.getAttribute('aria-disabled') !== 'true';
  const matching = (pattern, scope = document, accept = enabled) => [...scope.querySelectorAll('button,[role=button],[role=option],[role=radio]')]
    .filter(button => accept(button) && pattern.test(label(button)));
  const one = (pattern, scope, accept) => {
    const matches = matching(pattern, scope, accept);
    return matches.length === 1 ? matches[0] : null;
  };

  function cardEntranceRunning(chooser) {
    const layer = chooser.closest('#modal,#windows') ?? chooser;
    return layer.getAnimations({ subtree: true }).some(animation => {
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

  function readScreen(config) {
    const officialResult = document.querySelector('#app .u2-scr-result .ir2');
    if (visible(officialResult)) {
      const correctMap = rules.isResultMap(officialResult.innerText, config.map);
      return { type: 'result', key: 'result', button: correctMap ? one(/^回到獵人營地$/u, officialResult) : null };
    }

    const layers = [...document.querySelectorAll('#modal > *, #windows > *, [role=dialog]')].filter(visible);
    const boards = [...document.querySelectorAll('#app .u2-scr-bingo')].filter(visible);
    if (boards.length) {
      const board = boards[0];
      const isolated = boards.length === 1 && board.matches(commission.boardSelector) &&
        layers.every(layer => board.contains(layer) || layer.contains(board));
      return { type: 'commission', key: 'commission', board: isolated ? commission.readBoard(board) : null };
    }

    const character = config.reboot ? document.querySelector('.u2-scr-char[aria-label="角色"]') : null;
    if (visible(character)) {
      const action = merchant.planRebootInventory(character);
      return { type: 'ring-bag', key: `ring-bag:${action.type}:${action.index ?? ''}`, action };
    }

    const shop = document.querySelector('.u2-scr-shop[aria-label="摩根 的商店"]');
    const bulk = document.querySelector('.u2-scr-bulk.u2b-eq .u2b-card');
    if (visible(shop) && visible(bulk)) {
      const action = merchant.planBulk(bulk, config.reboot ? run?.ringAudit : undefined);
      return { type: 'bulk-sale', key: `bulk:${action.fingerprint ?? 'unknown'}`, action };
    }
    if (visible(shop)) {
      const inventory = merchant.inventoryCount(shop);
      return { type: 'merchant', key: `merchant:${inventory}`, inventory,
        button: one(/^一鍵賣裝備$/u, shop), close: one(/^關閉$/u, shop) };
    }

    const cardWindow = document.querySelector('#modal .ic-win');
    let chooser = cardWindow?.getClientRects().length ? cardWindow : null;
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
      const remove = chooser.querySelector('button.ic-btn.remove');
      const reroll = one(/^重抽(?:\s*\(|$)/u, chooser, visible);
      const skip = chest ? one(/^放棄\s*\(都不要\)$/u, chooser) : null;
      const cardButtons = chooser === cardWindow || skillChest
        ? [...chooser.querySelectorAll('button.ic-card')]
        : matching(/^(?!(?:取消|關閉|返回|重抽|移除|確認)(?:\s|$)).+/u, chooser);
      const offered = cardButtons.map(button => {
        const tag = button.querySelector('.ic-tag');
        const level = upgrade ? button.querySelector('.ic-bar-t') : null;
        return {
          button,
          name: clean(button.querySelector('.ic-name')?.innerText ?? button.innerText.split('\n')[0]),
          text: [...button.querySelectorAll('.ic-name,.ic-text,.ic-detail')].map(el => el.innerText).join('\n') || button.innerText,
          tier: button.getAttribute('data-tier'),
          tag: !upgrade || visible(tag) ? clean(tag?.innerText ?? '') : '',
          level: visible(level) ? clean(level.innerText) : '',
          enabled: enabled(button),
        };
      });
      const missingTalentField = card => card.tag === '天賦' ? !card.level :
        !card.tag && (card.button.classList.contains('talent') || rules.isTalentActivationLevel(card.level));
      const ready = Boolean(heading && offered.length > 0 &&
        offered.every(card => card.name && visible(card.button) && (!upgrade || !missingTalentField(card))) &&
        !cardEntranceRunning(chooser));
      const controls = [remove, reroll, skip].map(button => [label(button), clean(button?.innerText ?? '')]);
      const fingerprint = JSON.stringify([heading, controls, ...offered.map(c => [c.name, c.text, c.tag, c.tier, c.level])]);
      const availability = [remove, reroll, skip].map(enabled).concat(offered.map(card => card.enabled)).join(',');
      return { type: 'cards', key: `cards:${fingerprint}`, chooser, heading, ready, availability, cards: offered.filter(card => card.enabled), remove, reroll, skip, chest,
        skillChest, itemsOnly, opening, upgrade };
    }

    const result = layers.find(layer => {
      const heading = clean(layer.querySelector('h1,h2,[class*=title],[role=heading]')?.innerText ?? '');
      return /結算|通關成功|拓荒成功|拓荒失敗|挑戰成功|拓荒結束/u.test(heading);
    });
    if (result) return { type: 'result', key: 'result', button: one(/^(?:回到|返回|回)營地$/u, result) };

    const hud = document.getElementById('hud');
    const minimap = battleMinimap();
    if (minimap) {
      const chest = one(/^(?:開啟|打開|拾取|撿取)\s*寶箱$/u);
      if (chest && layers.every(layer => layer.contains(chest))) {
        return { type: 'chest', key: 'chest', button: chest, minimap };
      }
      if (layers.length) return { type: 'unknown', key: 'battle-dialog' };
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
        if (!jobMatches) return { type: 'wrong-job', key: 'wrong-job', job: jobsInHud[0] };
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
          character: config.reboot ? one(/^角色(?:\s*\+\d+)?$/u) : null };
      }
    }
    return { type: 'unknown', key: 'unknown' };
  }

  function sameCardView(first, second) {
    return first?.chooser === second.chooser && first?.key === second.key;
  }

  function observeCardView(screen, now) {
    if (screen.type !== 'cards' || !screen.ready || !screen.cards.length) {
      run.cardView = null;
      return false;
    }
    if (!sameCardView(run.cardView, screen) || run.cardView.availability !== screen.availability) {
      run.cardView = { chooser: screen.chooser, key: screen.key, availability: screen.availability, since: now };
      return false;
    }
    return now - run.cardView.since >= cardSettleMs;
  }

  function handleCards(screen, now, stable) {
    hold([]);
    if (!stable) return report(screen.ready && !screen.cards.length ? '等待卡片可以選取。' : '等待卡片完整顯示。');
    if (run.phase === 'launch') prepareMagnetView();
    run.phase = 'battle';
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
    const pendingTalents = screen.upgrade && screen.cards.filter(rules.isNewTalent).length > 1
      ? readPendingOpeningTalents(icons) : [];
    if (!screen.itemsOnly) settings.remember(job, screen.cards.filter(card =>
      opening || /新技能|天賦|已啟用|(?:紅色|橙色|橘色|金色|紫色|藍色|綠色)強化/u.test(card.tag ?? '')).map(card => card.name));
    const action = rules.cardAction(screen.cards, {
      plan, opening, pendingOpeners, pendingTalents, itemsOnly: screen.itemsOnly, chest: screen.chest, skillChest: screen.skillChest,
      canSkip: enabled(screen.skip), removing,
      canRemove: enabled(screen.remove), remainingRemovals: Number(remaining?.[1]),
      canReroll: enabled(screen.reroll), remainingRerolls: Number(reserve?.[1]),
    });
    if (run.config.stationary && screen.chest && ['take', 'skip-chest'].includes(action.type)) pauseAfterPickup(now);
    switch (action.type) {
      case 'take':
        if (!screen.chest && !screen.itemsOnly && pendingOpeners.includes(action.card.name) && enabled(action.card.button)) run.pendingOpening = action.card.name;
        return click(action.card.button, screen, now, `選擇 ${action.card.name}`, true);
      case 'skip-chest': return click(screen.skip, screen, now, '寶箱沒有符合的道具，繼續刷圖。');
      case 'open-removal': return click(screen.remove, screen, now,
        opening ? '開場先移除清單中的技能。' : '沒有目標卡，使用移除一張。');
      case 'remove-card': return click(action.card.button, screen, now, `移除 ${action.card.name}`);
      case 'cancel-removal': return click(screen.remove, screen, now, '取消移除，重新判斷。');
      case 'reroll': return click(screen.reroll, screen, now,
        opening && pendingOpeners.length ? `重抽，尋找起手技能「${pendingOpeners[0]}」。` : '使用重抽。');
      default:
        run.manualChoice = { chooser: screen.chooser, key: screen.key, availability: screen.availability };
        if (action.awaitingQuality) return report('技能升級寶箱的強化品質尚未辨識，等待手動選卡。');
        if (action.awaitingOpeners) return report(`等待起手技能「${pendingOpeners.join('、')}」，手動選卡後會繼續。`);
        return report(screen.chest ? '等待手動選擇寶箱道具，選完自動繼續。' : '等待手動選卡，選完自動繼續。');
    }
  }

  function readPendingOpeningTalents(icons) {
    const hud = document.querySelector('#hud .ih');
    if (!hud) return [];
    const tipSelector = '.ih-tip:not(.rbt):not([hidden])';
    const tipTitle = tip => clean(tip?.querySelector('.hd b')?.textContent ?? '');
    const original = tipTitle(hud.querySelector(tipSelector));
    const slotFor = name => icons.find(icon => clean(icon.alt) === name)?.closest('.ih-slot');
    const names = [];
    try {
      for (const skill of run.openingTargets) {
        const slot = slotFor(skill);
        if (!visible(slot)) continue;
        slot.dispatchEvent(new Event('pointerenter'));
        try {
          const tip = hud.querySelector(tipSelector);
          if (tipTitle(tip) !== skill) continue;
          const pending = tip.querySelector('.ln.wait span')?.textContent ?? '';
          names.push(...pending.split(/[（(]/u, 1)[0].split('、'));
        } finally {
          slot.dispatchEvent(new Event('pointerleave'));
        }
      }
    } finally {
      if (original) slotFor(original)?.dispatchEvent(new Event('pointerenter'));
    }
    return rules.skillNames(names);
  }

  function switchAssassinationToMoving(now) {
    if (run.assassinationReady || !run.openingTargets.includes('致命暗殺')) return false;
    const icons = [...document.querySelectorAll(`${hudSkillIcons}[alt="致命暗殺"]`)].filter(visible);
    const slot = icons.length === 1 ? icons[0].closest('.ih-slot.tog') : null;
    if (!enabled(slot)) return false;
    if (slot.classList.contains('mv')) {
      run.assassinationReady = true;
      return false;
    }

    const previous = run.assassinationToggle;
    if (previous && (previous.count >= 2 || previous.classes === slot.className)) {
      if (now >= previous.expires) halt('致命暗殺尚未切換到移動釋放，請確認下方技能圖示。');
      return true;
    }

    hold([]);
    run.assassinationToggle = { count: (previous?.count ?? 0) + 1, classes: slot.className, expires: now + 1600 };
    run.nextAt = now + 380;
    report('正在將致命暗殺切換為移動釋放。');
    slot.click();
    return true;
  }

  function readMinimap(canvas, aquaPhase = null) {
    if (canvas.width === 0 || canvas.height === 0) return null;
    if (run.minimap !== canvas) {
      run.minimap = canvas;
      run.copy = document.createElement('canvas');
      run.context = run.copy.getContext('2d', { willReadFrequently: true });
    }
    if (!run.context) return null;
    if (run.copy.width !== canvas.width || run.copy.height !== canvas.height) {
      run.copy.width = canvas.width;
      run.copy.height = canvas.height;
    }
    run.context.globalCompositeOperation = 'copy';
    run.context.drawImage(canvas, 0, 0);
    return rules.analyzeMinimap(run.context.getImageData(0, 0, canvas.width, canvas.height), run.position,
      canvas.width / Math.max(1, canvas.clientWidth), run.config.map.name === '龍之谷',
      run.config.map.name === '水世界' ? aquaPhase : undefined);
  }

  function prepareMagnetView() {
    const gl = document.getElementById('gl');
    const fallback = document.getElementById('cv');
    const scene = visible(gl) ? gl : visible(fallback) ? fallback : null;
    if (!scene) return null;
    if (run.scene !== scene) {
      run.magnetView?.close();
      run.scene = scene;
      run.magnetView = magnet.track(scene);
    }
    return scene;
  }

  const onMinimap = ({ x, y }) => x >= 0 && x <= 1 && y >= 0 && y <= 1;
  const pickupRadius = 0.22;
  const pickupOvershoot = 0.01;

  function sceneTarget(position, now, kind) {
    const scene = prepareMagnetView();
    if (!scene) return null;
    const marker = run.magnetView.read(now, kind);
    if (!marker) return null;
    const point = {
      x: position.x + (marker.x - 0.5) * scene.clientWidth / groundWidth,
      y: position.y + (marker.y - 0.49) * scene.clientHeight / groundHeight,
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

  function pauseAfterPickup(now) {
    hold([]);
    clearPickup();
    run.standUntil = now + stationaryPickupPauseMs;
  }

  function sidestep(position, destination, side, now) {
    const horizontal = Math.abs(destination.x - position.x) > Math.abs(destination.y - position.y);
    return { x: position.x + (horizontal ? 0 : 0.016 * side),
      y: position.y + (horizontal ? 0.016 * side : 0), until: now + 1400 };
  }

  function trackDragonNest(point, now) {
    if (run.config.map.name !== '龍之谷') return null;
    if (point) {
      if (!run.egg || distance(point, run.egg.point) > 0.024) {
        run.egg = { point, firstSeen: now, seenAt: now, ready: false, position: null, movedAt: 0,
          blocks: 0, blockedAt: null, detour: null, warning: null };
      }
      run.egg.seenAt = now;
      run.egg.ready ||= now - run.egg.firstSeen >= nestConfirmMs;
    } else if (run.egg && now - run.egg.seenAt >= nestMissingMs) {
      run.egg = null;
    }
    return run.egg;
  }

  function walkToDragonNest(egg, position, now, move) {
    clearPickup();
    if (egg.warning) {
      hold([]);
      egg.position = null;
      return report('等龍蛋巢和回程的紅色預警解除。');
    }
    if (egg.blockedAt && distance(egg.blockedAt, position) > 0.024) {
      egg.blockedAt = null;
      egg.blocks = 0;
    }
    if (egg.detour && (now >= egg.detour.until || distance(position, egg.detour) <= 0.008)) {
      egg.detour = null;
      egg.position = null;
    }
    const destination = egg.detour ?? egg.point;
    const heading = egg.detour ? rules.movement(position, destination, 0.005) : rules.nestMovement(position, destination);
    const keys = egg.ready && egg.seenAt === now && !egg.blockedAt ? heading : [];
    if (!keys.length) {
      hold([]);
      egg.position = null;
      if (egg.blockedAt) return report('無法繼續靠近龍蛋巢，等待標記解除。');
      if (!egg.ready || egg.seenAt !== now) return report('確認小地圖上的龍蛋巢。');
      return report('已站在龍蛋巢，等待事件結束。');
    }
    if (!egg.position || distance(position, egg.position) >= 0.006) {
      egg.position = position;
      egg.movedAt = now;
    } else if (now - egg.movedAt > 1700) {
      egg.blocks += 1;
      egg.position = null;
      const detour = sidestep(position, egg.point, egg.blocks % 2 === 1 ? 1 : -1, now);
      egg.detour = egg.blocks <= 2 && onMinimap(detour) ? detour : null;
      if (egg.blocks >= 3) egg.blockedAt = position;
      hold([]);
      return report(egg.blockedAt ? '無法繼續靠近龍蛋巢，等待標記解除。' : '嘗試繞路靠近龍蛋巢。');
    }
    const pulseMs = !egg.detour && distance(position, egg.point) <= 0.028 ? 50 : 0;
    if (move(keys, pulseMs)) return;
    return report('走向小地圖標記的龍蛋巢。');
  }

  function readAquaBoss() {
    if (run.config.map.name !== '水世界') return null;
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

  function walk(canvas, now) {
    const { stationary } = run.config;
    const aquaHud = readAquaBoss();
    if (!aquaHud) run.aquaBoss = null;
    else if (run.aquaBoss?.phase !== aquaHud.phase) {
      run.aquaBoss = { phase: aquaHud.phase, confirmed: false, attackRadius: rules.aquaAttackRadius,
        seenAt: now, standingSince: 0, lastPercent: null };
    }
    const boss = run.aquaBoss;
    const marks = readMinimap(canvas, boss?.phase ?? null);
    if (boss) {
      boss.percent = aquaHud.percent;
      // 白點、掉落及分身可能遮住首領點，持續可見的主血條可確認已知固定王位。
      boss.confirmed ||= Boolean(marks?.boss) || now - boss.seenAt >= aquaBossConfirmationMs;
    }
    if (!marks?.player) {
      hold([]);
      if (stationary) return report('原地站樁，等待辨識小地圖位置。');
      run.missingAt ||= now;
      if (now - run.missingAt > 2600) halt('小地圖玩家位置無法辨識，已停止。');
      return;
    }
    const position = marks.player;
    const previous = run.position ?? position;
    run.position = position;
    const projection = boss && rules.aquaProjection(canvas.width, canvas.height, canvas.width / Math.max(1, canvas.clientWidth));
    const aquaPosition = projection && projection.toChart(position);
    const egg = trackDragonNest(marks.egg, now);
    run.anchor ??= position;
    const scene = prepareMagnetView();
    const warnings = scene && run.magnetView.readHazards(now);
    if (warnings && run.warningFrame?.read !== warnings) run.warningFrame = { read: warnings, position };
    const captured = run.warningFrame?.position ?? position;
    const shiftX = (position.x - captured.x) * groundWidth;
    const shiftY = (position.y - captured.y) * groundHeight;
    // 以原有場景投影估計玩家腳底，保留約一個角色影子的邊緣緩衝。
    const footprint = [[0, 0], [-14, 0], [14, 0], [0, -12], [0, 12]];
    const unsafe = warnings && ((x, y) => footprint.some(([dx, dy]) =>
      warnings(0.5 + (x + dx + shiftX) / scene.clientWidth, 0.49 + (y + dy + shiftY) / scene.clientHeight)));
    const allowed = (x, y) => {
      const point = { x: position.x + x / groundWidth, y: position.y + y / groundHeight };
      return onMinimap(point) && Math.abs(x + shiftX) < Math.min(scene.clientWidth * 0.43, 435) &&
        Math.abs(y + shiftY) < Math.min(scene.clientHeight * 0.42, 335) &&
        (!projection || rules.aquaPassage(aquaPosition, projection.toChart(point), 0));
    };
    const traveled = Math.hypot((position.x - previous.x) * groundWidth, (position.y - previous.y) * groundHeight);
    const lookahead = Math.min(144, Math.max(72, traveled + 24));
    const dodgeState = run.dodge;
    if (dodgeState.position && distance(position, dodgeState.position) >= 0.006) {
      dodgeState.position = position;
      dodgeState.movedAt = now;
    } else if (dodgeState.keys.length && now - dodgeState.movedAt > 780) {
      dodgeState.blocked = dodgeState.keys.join(' ');
      dodgeState.blockedUntil = now + 900;
    }
    const move = (keys, pulseMs = 0) => {
      const blocked = now < dodgeState.blockedUntil ? dodgeState.blocked : '';
      const dodge = unsafe ? rules.avoidWarning(unsafe, allowed, keys, dodgeState.keys, blocked, lookahead) : null;
      if (dodge?.join(' ') !== dodgeState.keys.join(' ')) {
        dodgeState.position = dodge?.length ? position : null;
        dodgeState.movedAt = now;
      }
      dodgeState.keys = dodge ?? [];
      hold(dodge ?? keys, dodge ? 0 : pulseMs);
      if (!dodge) return false;
      run.progressAt = 0;
      if (egg) egg.position = null;
      if (boss) boss.standingSince = 0;
      report(dodge.length ? '避開地面的紅色預警。' : '前方紅色預警，等待可通行方向。');
      return true;
    };
    if (egg) {
      egg.warning = rules.watchNestWarning(egg.warning, warnings, unsafe, allowed,
        (egg.point.x - position.x) * groundWidth, (egg.point.y - position.y) * groundHeight);
    }
    if (unsafe?.(0, 0) && move([])) return;
    const anchorDistance = distance(run.anchor, position);
    const outsidePatrol = !rules.inPatrolArea(run.anchor, position, 0.009);
    if (!outsidePatrol) run.returnToAnchor = false;
    else if (!stationary && anchorDistance > pickupRadius + pickupOvershoot) run.returnToAnchor = true;
    const canPickUp = point => !run.returnToAnchor && distance(run.anchor, point) <= pickupRadius;
    const canHeal = point => egg || boss ? distance(position, point) <= pickupRadius &&
      (!projection || rules.aquaPassage(aquaPosition, projection.toChart(point), 0)) : canPickUp(point);
    run.missingAt = 0;
    run.ignored = run.ignored.filter(mark => mark.until > now);

    // 要連續兩次看到相近的彩色環才追蹤，避免把單幀怪物或特效當掉落物。
    const candidates = marks.loot.filter(mark =>
      canPickUp(mark) &&
      run.lastLoot.some(previous => distance(mark, previous) < 0.015) &&
      !run.ignored.some(ignored => ignored.kind !== 'potion' && distance(mark, ignored) < 0.025));
    run.lastLoot = marks.loot;
    candidates.sort((a, b) => distance(a, position) - distance(b, position));
    // 鏡頭移動時圖示可能短暫漏判，保留剛定位的拾取目的地。
    const follow = (kind, withinRange = canPickUp) => run.targetKind === kind && withinRange(run.target) &&
      (!stationary || distance(position, run.target) > 0.018) &&
      now - run.sceneSeenAt <= sceneTrackingGraceMs ? run.target : null;
    const lowHealth = (!run.returnToAnchor || egg || boss) && needsHealing();
    const potionPoint = lowHealth ? sceneTarget(position, now, 'potion') : null;
    const seenPotion = potionPoint && canHeal(potionPoint) &&
      (!stationary || run.targetKind !== 'potion' || distance(potionPoint, run.target) <= 0.030) ? potionPoint : null;
    const potion = seenPotion ?? (lowHealth ? follow('potion', canHeal) : null);
    if (egg && !potion) return walkToDragonNest(egg, position, now, move);
    if (egg) egg.position = null;
    if (boss) {
      if (!potion) return walkToAquaBoss(boss, aquaPosition, now, move);
      boss.standingSince = 0;
    }
    const magnetPoint = !potion && !run.returnToAnchor ? sceneTarget(position, now, 'magnet') : null;
    const seenMagnet = magnetPoint && canPickUp(magnetPoint) &&
      (!stationary || !run.target || (run.targetKind === 'magnet' && distance(magnetPoint, run.target) <= 0.030)) ? magnetPoint : null;
    const priority = potion ?? seenMagnet ?? follow('magnet');
    const priorityKind = potion ? 'potion' : 'magnet';
    if (seenPotion || seenMagnet) run.sceneSeenAt = now;
    const tracked = run.targetKind === 'loot' && candidates.find(mark => distance(mark, run.target) < 0.025);
    if (stationary) {
      if (run.target && !priority && !tracked) pauseAfterPickup(now);
      const awaitingDrop = !priority && !tracked && !candidates.length;
      if (awaitingDrop) run.walkReadyAt = 0;
      if ((!boss && now < run.standUntil) || awaitingDrop) {
        hold([]);
        return report('原地站樁，等待下一件掉落。');
      }
    }
    if (!run.startedWalking && !outsidePatrol) {
      const hasDrop = Boolean(priority) || candidates.length > 0;
      if (hasDrop) run.walkReadyAt ||= now + 650;
      else run.walkReadyAt = 0;
      if (!priority && (!hasDrop || (run.magnetView && now < run.walkReadyAt))) {
        hold([]);
        run.progressAt = 0;
        if (stationary) report('原地站樁，確認附近掉落。');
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
    const returning = !stationary && outsidePatrol && !run.target;
    if (run.detour && ((!run.target && !returning) || now > run.detour.until || distance(position, run.detour) < 0.015)) {
      run.detour = null;
    }

    const [dx, dy] = route[run.waypoint];
    const destination = run.detour ?? run.target ?? (returning ? run.anchor : { x: run.anchor.x + dx, y: run.anchor.y + dy });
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
      if (run.blocks >= 5) return halt('走位沒有進展。可能被地形擋住，或遊戲未接受方向鍵。');
      if ((run.target || returning) && run.blocks <= 2) {
        const detour = sidestep(position, destination, run.blocks % 2 === 1 ? 1 : -1, now);
        const detourLimit = returning || egg ? Math.max(pickupRadius, anchorDistance) : pickupRadius;
        run.detour = onMinimap(detour) && distance(run.anchor, detour) <= detourLimit ? detour : null;
      } else {
        if (run.target) run.ignored.push({ ...run.target, kind: run.targetKind, until: now + 5000 });
        if (stationary) return pauseAfterPickup(now);
        clearPickup();
        run.waypoint = (run.waypoint + 1) % route.length;
      }
      return;
    }
    if (move(keys)) return;
    const walking = run.targetKind === 'potion' ? '血量 70% 以下，優先走向補血藥水。'
      : run.targetKind === 'magnet' ? '優先走向磁鐵。' : run.target ? '朝寶箱或裝備移動。'
      : run.resumed ? '在接續位置附近小範圍走位。' : '在出生點附近小範圍走位。';
    report(returning && !potion ? '回到中央待機範圍。' : walking);
  }

  function newPatrol() {
    run.magnetView?.close();
    Object.assign(run, { anchor: null, position: undefined, minimap: null, copy: null, context: null, missingAt: 0, target: null,
      targetKind: null, scene: null, magnetView: null, sceneSeenAt: -Infinity, egg: null, aquaBoss: null, warningFrame: null,
      dodge: { keys: [], position: null, movedAt: 0, blocked: '', blockedUntil: 0 },
      lastLoot: [], ignored: [], waypoint: 0, pickupAt: 0,
      progressAt: 0, blocks: 0, clearPosition: null, detour: null, startedWalking: false, walkReadyAt: 0, standUntil: 0, returnToAnchor: false,
      openingPicked: new Set(), pendingOpening: null, assassinationToggle: null, assassinationReady: false });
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
      return report(run.config.reboot ? '準備核對 Reboot 戒指。' : '準備前往摩根武器商人。');
    }
    if (!enabled(action.button) || !commission.exposed(action.button)) {
      const result = commission.wait(state, now, '拓荒委託的操作被遮住或無法點擊，已停止販售。');
      if (result.type === 'stop') return halt(result.message);
      return;
    }
    if (action.target) state.target = action.target;
    report(action.message);
    commission.move(state, action.stage, performance.now());
    action.button.click();
  }

  function handleMerchant(screen, now) {
    if (screen.type === 'ring-bag') {
      const { action } = screen;
      if (run.ringLock) {
        const item = action.items?.get(run.ringLock.index);
        if (!item?.locked || item.name !== run.ringLock.name) return halt('無法確認 Reboot 戒指已上鎖，已停止販售。');
        run.ringLock = null;
        run.ringsLocked += 1;
      }
      if (!enabled(action.button)) return halt('無法核對完整背包或戒指的上鎖按鈕，已停止販售。');
      switch (action.type) {
        case 'bag': return click(action.button, screen, now, '開啟角色背包。');
        case 'gear': return click(action.button, screen, now, '開啟背包的裝備分頁。');
        case 'all': return click(action.button, screen, now, '查看全部裝備。');
        case 'select': return click(action.button, screen, now, `檢查「${action.name}」。`);
        case 'lock':
          run.ringLock = { index: action.index, name: action.name };
          return click(action.button, screen, now, `上鎖「${action.name}」。`);
        case 'checked': {
          run.ringAudit = action.items;
          const count = [...action.items.values()].filter(item => item.ring).length;
          const message = count ? `已核對 ${count} 枚 Reboot 戒指都已上鎖。` : '背包沒有 Reboot 戒指，準備販售。';
          return click(action.button, screen, now, message);
        }
      }
    }

    if (screen.type === 'camp') {
      if (run.config.reboot && !run.ringAudit) {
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

    if (run.config.reboot && !run.ringAudit) return halt('Reboot 戒指的上鎖狀態尚未核對，已停止販售。');

    if (screen.type === 'merchant') {
      if (run.sale) {
        if (screen.inventory !== run.inventoryBefore - run.sale.count) {
          if (now - run.sale.at > 6000) halt('售出畫面已關閉，但背包格數未核對成功。');
          return;
        }
        run.sold += run.sale.count;
        const ringMessage = run.config.reboot ? `新上鎖 ${run.ringsLocked} 枚 Reboot 戒指。` : '';
        const message = `已完成 ${run.done} 場，累計賣出 ${run.sold} 件綠裝與藍裝。${ringMessage}`;
        if (run.done >= run.limit) return halt(message);
        if (!screen.close) return halt(`${message} 請關閉商店再出發。`);
        run.phase = 'camp';
        return click(screen.close, screen, now, message);
      }
      if (screen.inventory === null || !screen.button) return halt('摩根商店的背包格數或一鍵賣入口無法辨識。');
      if (run.ringAudit && run.ringAudit.size !== screen.inventory) return halt('背包件數與販售前核對的件數不符，已停止販售。');
      run.inventoryBefore = screen.inventory;
      return click(screen.button, screen, now, '開啟一鍵賣裝備。');
    }

    if (run.sale) {
      if (now - run.sale.at > 6000) halt('送出一鍵賣後，無法確認背包格數。');
      return;
    }
    const { action } = screen;
    if (action.type === 'stop' || !enabled(action.button)) return halt(action.reason ?? '販售面板缺少可辨識的按鈕。');
    if (action.type === 'filter') return click(action.button, screen, now, '限定出售綠裝、藍裝。');
    if (action.count > run.inventoryBefore) return halt('待出售件數超出商店顯示的背包數量。');
    run.sale = { count: action.count, at: now };
    return click(action.button, screen, now, action.count ? `一鍵賣出 ${action.count} 件綠裝與藍裝。` : '背包沒有可售的綠裝與藍裝。');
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
        return type === 'camp';
      case 'ring-bag':
        return (type === 'ring-bag' && key !== pending.key) || (type === 'camp' && Boolean(run.ringAudit));
      case 'merchant':
        return type === (run.phase === 'camp' ? 'camp' : 'bulk-sale');
      case 'bulk-sale':
        return run.sale ? type === 'merchant' : type === 'bulk-sale' && key !== pending.key;
      default:
        return false;
    }
  }

  function tick() {
    if (!run) return updateStartControl();
    if (document.hidden || (!run.config.continueWhenUnfocused && !document.hasFocus())) {
      if (run.manualChoice) return;
      return halt(document.hidden ? '已離開遊戲分頁，刷圖停止。' : '視窗失去焦點，刷圖停止。');
    }
    const now = performance.now();
    const pending = run.pending;
    if (pending?.takeButton && !pending.takeAccepted) pending.takeAccepted = pending.takeButton.classList.contains('chosen');
    if (now < run.nextAt) return;
    const screen = readScreen(run.config);
    if (run.egg && screen.type !== 'battle') run.egg.position = null;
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
    if (run.manualChoice) {
      if (screen.type === 'unknown' || (screen.type === 'cards' && sameCardView(run.manualChoice, screen) &&
        run.manualChoice.availability === screen.availability)) return;
      if (screen.type === 'cards' && run.manualChoice.requireManual && run.manualChoice.key === screen.key) return;
      if (screen.type !== 'cards' || stableCards) run.manualChoice = null;
    }
    const launchBattle = run.phase === 'launch' && screen.minimap && Boolean(readMinimap(screen.minimap)?.player);
    if (pending && !pendingProgress(pending, screen, stableCards, launchBattle)) {
      if (now > pending.expires) halt(run.ringLock ? '未收到 Reboot 戒指已上鎖的確認，已停止販售。'
        : run.phase === 'commission' ? '結算後未確認返回獵人營地，已停止販售。' : '按鈕狀態沒有改變，請確認遊戲畫面。');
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
        newPatrol();
        return click(screen.depart, screen, now, `${run.config.map.name}／${run.config.difficulty || '目前難度'}出發。`);
      }
    } else {
      if (screen.type === 'cards') return handleCards(screen, now, stableCards);
      if (run.phase === 'battle' && ['battle', 'stored-upgrades'].includes(screen.type) && switchAssassinationToMoving(now)) return;
      if (screen.type === 'battle' && run.phase === 'battle') return walk(screen.minimap, now);
      if (screen.type === 'stored-upgrades' && run.phase === 'battle') {
        run.progressAt = 0;
        return click(screen.button, screen, now, '打開存著的升級卡。');
      }
      if (screen.type === 'chest' && run.phase === 'battle') {
        if (run.config.stationary) pauseAfterPickup(now);
        return click(screen.button, screen, now, '開啟寶箱。');
      }
      if (screen.type === 'result' && run.phase === 'battle') {
        run.magnetView?.close();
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
        run.ringAudit = null;
        run.ringLock = null;
        return click(screen.button, screen, now, '返回營地檢查拓荒委託。');
      }
    }
  }

  start.addEventListener('click', () => {
    if (run) return;
    const config = settings.getConfig();
    const screen = readScreen(config);
    if (screen.type === 'wrong-job') return report(`請先在遊戲切換至「${config.job}」。`);
    const inBattle = Boolean(battleMinimap());
    const resumed = inBattle && ['battle', 'cards', 'chest', 'stored-upgrades'].includes(screen.type);
    if (!resumed && !['camp', 'map'].includes(screen.type)) {
      return report(inBattle && screen.type !== 'result' ? '請關閉副本中的選單，再接續本場。' : '請在營地開始或在副本中接續。');
    }
    run = { config, resumed, phase: resumed ? 'battle' : 'camp', done: 0, sold: 0, ringsLocked: 0,
      openingTargets: rules.openingSkills(config.plan),
      limit: Math.max(1, Math.min(20, Math.floor(limit.valueAsNumber || 1))),
      nextAt: 0, pending: null, cardView: null, manualChoice: null, unknownAt: 0 };
    start.disabled = true;
    stop.disabled = false;
    limit.disabled = true;
    settings.lock(true);
    if (resumed) {
      newPatrol();
      run.position = null;
      return report('接續本場，計為第 1 場。');
    }
    report('核對地圖及難度。');
  });
  stop.addEventListener('click', () => halt('已手動停止。'));
  window.addEventListener('blur', () => {
    if (run && !run.config.continueWhenUnfocused && !run.manualChoice) halt('視窗失去焦點，刷圖停止。');
  }, { signal: lifecycle.signal });
  document.addEventListener('visibilitychange', () => {
    if (run && !run.manualChoice && document.hidden) halt('已離開遊戲分頁，刷圖停止。');
  }, { signal: lifecycle.signal });
  window.addEventListener('pagehide', () => { if (run) halt('遊戲頁面已離開。'); }, { signal: lifecycle.signal });
  window.addEventListener('keydown', event => {
    if (!run || !event.isTrusted) return;
    if (event.code === 'F8') {
      event.preventDefault();
      event.stopImmediatePropagation();
      halt('已按 F8 停止。');
    } else if (!run.manualChoice && /^(Arrow(?:Left|Right|Up|Down)|Key[WASD])$/u.test(event.code)) {
      halt('已偵測到手動走位，刷圖停止。');
    }
  }, { capture: true, signal: lifecycle.signal });

  updateStartControl();
  const timer = setInterval(() => {
    if (!host.isConnected) {
      lifecycle.abort();
      clearInterval(timer);
      if (run) halt('刷圖控制已卸載。');
      return;
    }
    try {
      tick();
    } catch (error) {
      if (run) halt(error.name === 'SecurityError' ? '此小地圖無法讀取像素，已停止。' : '遊戲畫面讀取失敗，已停止。');
    }
  }, 130);
})();
