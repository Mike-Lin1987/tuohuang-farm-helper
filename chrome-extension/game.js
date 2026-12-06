(() => {
  'use strict';

  const rules = globalThis.TuohuangRules;
  const merchant = globalThis.TuohuangMerchant;
  const magnet = globalThis.TuohuangMagnet;
  if (!rules || !merchant || !magnet || !globalThis.TuohuangSettings) return;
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
      fieldset { display: grid; gap: 8px; margin: 0; padding: 2px 3px 6px 0; border: 0;
        max-height: min(49vh, 410px); overflow: auto; min-width: 0; }
      fieldset label { display: grid; gap: 3px; }
      fieldset input, fieldset select { box-sizing: border-box; width: 100%; min-width: 0; }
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
        <footer>
          <label>場次 <input id="round-limit" type="number" min="1" max="20" value="1" inputmode="numeric"></label>
          <button type="button" id="start">開始</button>
          <button type="button" id="stop" disabled>停止 F8</button>
        </footer>
        <details class="config">
          <summary>職業、技能與關卡</summary>
          <fieldset id="settings-fields" aria-label="掛機設定">
            <label>刷圖模式<select id="farm-mode">
              <option value="normal">一般刷圖</option>
              <option value="reboot">刷 Reboot 戒指</option>
            </select></label>
            <div class="paired">
              <label>掛機職業<select id="farm-job"></select></label>
              <label>關卡<select id="farm-map"></select></label>
            </div>
            <p>先在遊戲切好職業。技能依職業儲存。</p>
            <label>難度<select id="farm-difficulty"></select></label>
            <div class="paired">
              <label>起手技能<select id="farm-opening"></select></label>
              <label>備選技能<select id="farm-fallback"></select></label>
            </div>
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
        </details>
      </section>
    </details>`;
  document.body.append(host);

  const status = panel.querySelector('[role=status]');
  const limit = panel.getElementById('round-limit');
  const start = panel.getElementById('start');
  const stop = panel.getElementById('stop');
  const held = new Set();
  const codes = { ArrowLeft: 37, ArrowUp: 38, ArrowRight: 39, ArrowDown: 40, KeyF: 70 };
  const route = [[0.030, 0], [0.022, 0.022], [-0.022, 0.022], [-0.030, 0], [-0.022, -0.022], [0.022, -0.022]];
  const magnetTrackingGraceMs = 750;
  const cardSettleMs = 300;
  const cardAppearanceProperties = ['opacity', 'visibility', 'transform', 'translate', 'scale', 'filter', 'clipPath'];
  const lifecycle = new AbortController();
  let run = null;
  const settings = globalThis.TuohuangSettings.mount(panel, report);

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

  function hold(keys) {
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

  function click(button, key, now, message) {
    if (!enabled(button)) return;
    hold([]);
    const timeout = run.phase === 'launch' || run.phase === 'merchant' ? 12000 : 5500;
    run.pending = { key, expires: now + timeout };
    run.nextAt = now + 380;
    report(message);
    button.click();
  }

  function readScreen(config) {
    const officialResult = document.querySelector('#app .u2-scr-result .ir2');
    if (visible(officialResult)) {
      const correctMap = rules.isResultMap(officialResult.innerText, config.map);
      return { type: 'result', key: 'result', button: correctMap ? one(/^回到獵人營地$/u, officialResult) : null };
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

    const layers = [...document.querySelectorAll('#modal > *, #windows > *, [role=dialog]')].filter(visible);
    const cardWindow = document.querySelector('#modal .ic-win');
    let chooser = cardWindow?.getClientRects().length ? cardWindow : null;
    if (!chooser) {
      chooser = layers.find(layer => /(?:選一[個件種]|挑選|選擇).{0,8}道具|寶箱.{0,8}選擇/u
        .test(clean(layer.querySelector('h1,h2,[class*=title]')?.innerText ?? ''))) ?? null;
    }

    if (chooser) {
      const heading = clean(chooser.querySelector('.ic-title,h1,h2,[class*=title]')?.innerText ?? '');
      const chest = heading.includes('寶箱');
      const remove = chooser.querySelector('button.ic-btn.remove');
      const reroll = one(/^重抽(?:\s*\(|$)/u, chooser, visible);
      const skip = chest ? one(/^放棄\s*\(都不要\)$/u, chooser) : null;
      const cardButtons = chooser === cardWindow
        ? [...chooser.querySelectorAll('button.ic-card')]
        : matching(/^(?!(?:取消|關閉|返回|重抽|移除|確認)(?:\s|$)).+/u, chooser);
      const offered = cardButtons.map(button => ({
        button,
        name: clean(button.querySelector('.ic-name')?.innerText ?? button.innerText.split('\n')[0]),
        text: [...button.querySelectorAll('.ic-name,.ic-text,.ic-detail')].map(el => el.innerText).join('\n') || button.innerText,
        tier: button.getAttribute('data-tier'),
        tag: button.querySelector('.ic-tag')?.innerText,
        enabled: enabled(button),
      }));
      const ready = Boolean(heading && offered.length > 0 &&
        offered.every(card => card.name && visible(card.button)) && !cardEntranceRunning(chooser));
      const controls = [remove, reroll, skip].map(button => [label(button), clean(button?.innerText ?? ''), enabled(button)]);
      const fingerprint = JSON.stringify([heading, controls, ...offered.map(c => [c.name, c.text, c.tag, c.tier, c.enabled])]);
      return { type: 'cards', key: `cards:${fingerprint}`, heading, ready, cards: offered.filter(card => card.enabled), remove, reroll, skip, chest,
        itemsOnly: chest || chooser !== cardWindow || heading.includes('道具') };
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
      if (chest) return { type: 'chest', key: 'chest', button: chest };
      if (layers.length) return { type: 'unknown', key: 'battle-dialog' };
      const upgrades = one(/^選升級卡$/u, hud);
      const pending = clean(upgrades?.innerText ?? '');
      if (/^[1-9]\d*$/u.test(pending)) {
        return { type: 'stored-upgrades', key: `stored-upgrades:${pending}`, button: upgrades };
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
        return { type: 'camp', key: 'camp', button: camp,
          character: config.reboot ? one(/^角色(?:\s*\+\d+)?$/u) : null };
      }
    }
    return { type: 'unknown', key: 'unknown' };
  }

  function handleCards(screen, now) {
    hold([]);
    if (!screen.ready) return report('等待卡片完整顯示。');
    if (run.cardView?.key !== screen.key) {
      run.cardView = { key: screen.key, since: now };
      return report('等待卡片完整顯示。');
    }
    if (now - run.cardView.since < cardSettleMs) return;
    if (!screen.cards.length) return;
    if (run.phase === 'launch') prepareMagnetView();
    run.phase = 'battle';
    run.progressAt = 0;
    const removing = screen.remove?.classList.contains('on') && label(screen.remove) === '取消移除';
    const remaining = clean(screen.remove?.innerText ?? '').match(/移除一張\s*\(剩\s*(\d+)\)/u);
    const reserve = clean(screen.reroll?.innerText ?? '').match(/重抽\s*\(剩\s*(\d+)\)/u);
    const opening = screen.heading.includes('起手技能');
    const { job, plan } = run.config;
    if (!screen.itemsOnly) settings.remember(job, screen.cards.filter(card =>
      opening || /新技能|天賦|已啟用|(?:紅色|橙色|橘色|金色|紫色|藍色|綠色)強化/u.test(card.tag ?? '')).map(card => card.name));
    const action = rules.cardAction(screen.cards, {
      plan, opening, itemsOnly: screen.itemsOnly, chest: screen.chest,
      canSkip: enabled(screen.skip), removing,
      canRemove: enabled(screen.remove), remainingRemovals: Number(remaining?.[1]),
      canReroll: enabled(screen.reroll), remainingRerolls: Number(reserve?.[1]),
    });
    switch (action.type) {
      case 'take': return click(action.card.button, screen.key, now, `選擇 ${action.card.name}`);
      case 'skip-chest': return click(screen.skip, screen.key, now, '寶箱沒有符合的道具，繼續刷圖。');
      case 'open-removal': return click(screen.remove, screen.key, now, '沒有目標卡，使用移除一張。');
      case 'remove-card': return click(action.card.button, screen.key, now, `移除 ${action.card.name}`);
      case 'cancel-removal': return click(screen.remove, screen.key, now, '取消移除，重新判斷。');
      case 'reroll': return click(screen.reroll, screen.key, now, '移除已用完，使用重抽。');
      default:
        run.manualChoiceKey = screen.key;
        return report(screen.chest ? '等待手動選擇寶箱道具，選完自動繼續。' : '等待手動選卡，選完自動繼續。');
    }
  }

  function readMinimap(canvas) {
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
    return rules.analyzeMinimap(run.context.getImageData(0, 0, canvas.width, canvas.height), run.position);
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

  function magnetTarget(position, now) {
    const scene = prepareMagnetView();
    if (!scene) return null;
    const marker = run.magnetView.read(now);
    if (!marker) return null;
    const point = {
      x: position.x + (marker.x - 0.5) * scene.clientWidth / 6000,
      y: position.y + (marker.y - 0.49) * scene.clientHeight / 4500,
    };
    return onMinimap(point) && !run.ignored.some(ignored => distance(point, ignored) < 0.020) ? point : null;
  }

  function walk(canvas, now) {
    const marks = readMinimap(canvas);
    if (!marks?.player) {
      hold([]);
      run.missingAt ||= now;
      if (now - run.missingAt > 2600) halt('小地圖玩家位置無法辨識，已停止。');
      return;
    }
    const position = marks.player;
    run.position = position;
    run.anchor ??= position;
    const anchorDistance = distance(run.anchor, position);
    const outsidePatrol = !rules.inPatrolArea(run.anchor, position, 0.009);
    if (!outsidePatrol) run.returnToAnchor = false;
    else if (anchorDistance > pickupRadius + pickupOvershoot) run.returnToAnchor = true;
    const canPickUp = point => !run.returnToAnchor && distance(run.anchor, point) <= pickupRadius;
    run.missingAt = 0;
    run.ignored = run.ignored.filter(mark => mark.until > now);

    // 要連續兩次看到相近的彩色環才追蹤，避免把單幀怪物或特效當掉落物。
    const candidates = marks.loot.filter(mark =>
      canPickUp(mark) &&
      run.lastLoot.some(previous => distance(mark, previous) < 0.015) &&
      !run.ignored.some(ignored => distance(mark, ignored) < 0.025));
    run.lastLoot = marks.loot;
    candidates.sort((a, b) => distance(a, position) - distance(b, position));
    const magnetPoint = run.returnToAnchor ? null : magnetTarget(position, now);
    const seenMagnet = magnetPoint && canPickUp(magnetPoint) ? magnetPoint : null;
    if (seenMagnet) run.magnetSeenAt = now;
    // 鏡頭移動時圖示可能短暫漏判，保留剛定位的拾取目的地。
    const trackedMagnet = run.targetMagnet && run.target && canPickUp(run.target) &&
      now - run.magnetSeenAt <= magnetTrackingGraceMs ? run.target : null;
    const priority = seenMagnet ?? trackedMagnet;
    if (!run.startedWalking && !outsidePatrol) {
      const hasDrop = Boolean(priority) || candidates.length > 0;
      if (hasDrop) run.walkReadyAt ||= now + 650;
      else run.walkReadyAt = 0;
      if (!priority && (!hasDrop || (run.magnetView && now < run.walkReadyAt))) {
        hold([]);
        run.progressAt = 0;
        if (run.resumed) report(hasDrop ? '在接續位置確認附近掉落。' : '在接續位置等待附近掉落。');
        else report(hasDrop ? '開場在中央確認第一批掉落。' : '開場在中央等待掉落。');
        return;
      }
      run.startedWalking = true;
    }
    const tracked = !run.targetMagnet && run.target && candidates.find(mark => distance(mark, run.target) < 0.025);
    if (priority) {
      if (!run.targetMagnet || !run.target || distance(run.target, priority) > 0.030) {
        run.pickupAt = 0;
        run.detour = null;
        run.progressAt = 0;
      }
      run.target = priority;
      run.targetMagnet = true;
    } else if (tracked) {
      run.target = tracked;
    } else if (run.target || candidates.length) {
      run.target = candidates[0] ?? null;
      run.targetMagnet = false;
      run.pickupAt = 0;
      run.detour = null;
      run.progressAt = 0;
    }
    const returning = outsidePatrol && !run.target;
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
        report(run.targetMagnet ? '已靠近磁鐵，等待拾取。' : '已靠近掉落位置，等待拾取。');
        if (now - run.pickupAt >= 850) {
          run.ignored.push({ ...run.target, until: now + 3600 });
          run.target = null;
          run.targetMagnet = false;
          run.pickupAt = 0;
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
        const side = run.blocks % 2 === 1 ? 1 : -1;
        const horizontal = Math.abs(destination.x - position.x) > Math.abs(destination.y - position.y);
        const detour = { x: position.x + (horizontal ? 0 : 0.016 * side),
          y: position.y + (horizontal ? 0.016 * side : 0), until: now + 1400 };
        const detourLimit = returning ? Math.max(pickupRadius, anchorDistance) : pickupRadius;
        run.detour = onMinimap(detour) && distance(run.anchor, detour) <= detourLimit ? detour : null;
      } else {
        if (run.target) run.ignored.push({ ...run.target, until: now + 5000 });
        run.target = null;
        run.targetMagnet = false;
        run.detour = null;
        run.waypoint = (run.waypoint + 1) % route.length;
      }
      return;
    }
    hold(keys);
    const walking = run.targetMagnet ? '優先走向磁鐵。' : run.target ? '朝寶箱或裝備移動。'
      : run.resumed ? '在接續位置附近小範圍走位。' : '在出生點附近小範圍走位。';
    report(returning ? '回到中央待機範圍。' : walking);
  }

  function newPatrol() {
    run.magnetView?.close();
    Object.assign(run, { anchor: null, position: undefined, minimap: null, copy: null, context: null, missingAt: 0, target: null,
      targetMagnet: false, scene: null, magnetView: null, magnetSeenAt: -Infinity, lastLoot: [], ignored: [], waypoint: 0, pickupAt: 0,
      progressAt: 0, blocks: 0, clearPosition: null, detour: null, startedWalking: false, walkReadyAt: 0, returnToAnchor: false });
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
        case 'bag': return click(action.button, screen.key, now, '開啟角色背包。');
        case 'gear': return click(action.button, screen.key, now, '開啟背包的裝備分頁。');
        case 'all': return click(action.button, screen.key, now, '查看全部裝備。');
        case 'select': return click(action.button, screen.key, now, `檢查「${action.name}」。`);
        case 'lock':
          run.ringLock = { index: action.index, name: action.name };
          return click(action.button, screen.key, now, `上鎖「${action.name}」。`);
        case 'checked': {
          run.ringAudit = action.items;
          const count = [...action.items.values()].filter(item => item.ring).length;
          const message = count ? `已核對 ${count} 枚 Reboot 戒指都已上鎖。` : '背包沒有 Reboot 戒指，準備販售。';
          return click(action.button, screen.key, now, message);
        }
      }
    }

    if (screen.type === 'camp') {
      if (run.config.reboot && !run.ringAudit) {
        if (run.ringLock || !screen.character) return halt('無法核對 Reboot 戒指的背包狀態，已停止販售。');
        return click(screen.character, screen.key, now, '打開角色背包，檢查 Reboot 戒指。');
      }
      run.travelAt ||= now;
      if (now - run.travelAt < 3100) {
        hold(['ArrowRight']);
        return report('從營地出發點走向摩根武器商人。');
      }
      hold([]);
      if (run.interactionAt) {
        if (now - run.interactionAt > 2800) halt('未開啟摩根武器商店，請確認營地站位。');
        return;
      }
      run.interactionAt = now;
      sendKey('keydown', 'KeyF');
      sendKey('keyup', 'KeyF');
      return report('與摩根武器商人交談。');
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
        return click(screen.close, screen.key, now, message);
      }
      if (screen.inventory === null || !screen.button) return halt('摩根商店的背包格數或一鍵賣入口無法辨識。');
      if (run.ringAudit && run.ringAudit.size !== screen.inventory) return halt('背包件數與販售前核對的件數不符，已停止販售。');
      run.inventoryBefore = screen.inventory;
      return click(screen.button, screen.key, now, '開啟一鍵賣裝備。');
    }

    if (run.sale) {
      if (now - run.sale.at > 6000) halt('送出一鍵賣後，無法確認背包格數。');
      return;
    }
    const { action } = screen;
    if (action.type === 'stop' || !enabled(action.button)) return halt(action.reason ?? '販售面板缺少可辨識的按鈕。');
    if (action.type === 'filter') return click(action.button, screen.key, now, '限定出售綠裝、藍裝。');
    if (action.count > run.inventoryBefore) return halt('待出售件數超出商店顯示的背包數量。');
    run.sale = { count: action.count, at: now };
    return click(action.button, screen.key, now, action.count ? `一鍵賣出 ${action.count} 件綠裝與藍裝。` : '背包沒有可售的綠裝與藍裝。');
  }

  function tick() {
    if (!run) return updateStartControl();
    if (document.hidden || !document.hasFocus()) {
      if (run.manualChoiceKey) return;
      return halt('已離開遊戲分頁，刷圖停止。');
    }
    const now = performance.now();
    if (now < run.nextAt) return;
    const screen = readScreen(run.config);
    if (screen.type === 'wrong-job') return halt(`請先在遊戲切換至「${run.config.job}」。`);
    if (screen.type !== 'cards' || !screen.ready) run.cardView = null;
    if (run.manualChoiceKey && screen.type === 'cards' &&
      (screen.key === run.manualChoiceKey || !screen.ready || !screen.cards.length)) return;
    run.manualChoiceKey = null;
    const cardAnimation = run.pending?.key.startsWith('cards:') && screen.type === 'cards' && !screen.ready;
    if (run.pending && (run.pending.key === screen.key || cardAnimation)) {
      if (now > run.pending.expires) halt(run.ringLock ? '未收到 Reboot 戒指已上鎖的確認，已停止販售。'
        : '按鈕狀態沒有改變，請確認遊戲畫面。');
      return;
    }
    run.pending = null;
    const inCamp = run.phase === 'camp';
    const selling = run.phase === 'merchant';
    const expected = selling ? ['camp', 'ring-bag', 'merchant', 'bulk-sale'].includes(screen.type) : inCamp ? ['camp', 'map'].includes(screen.type)
      : screen.type === 'cards' || (run.phase === 'battle' && ['battle', 'chest', 'stored-upgrades', 'result'].includes(screen.type));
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
        return click(screen.button, screen.key, now, '開啟出發畫面。');
      }
      if (screen.type === 'map') {
        run.phase = 'camp';
        if (screen.difficultyOpen) {
          if (!screen.difficultyOption || !screen.confirmDifficulty) {
            return halt(`無法在遊戲難度選單核對「${screen.targetDifficulty}」。`);
          }
          return screen.difficultyPreviewed
            ? click(screen.confirmDifficulty, screen.key, now, `確認難度「${screen.targetDifficulty}」。`)
            : click(screen.difficultyOption, screen.key, now, `選擇難度「${screen.targetDifficulty}」。`);
        }
        if (!screen.map) return halt(`關卡「${run.config.map.name}」目前無法選擇。`);
        if (!screen.rightDifficulty) {
          return click(screen.difficulty, screen.key, now, '開啟遊戲難度設定。');
        }
        if (!screen.scenarioSelected) return click(screen.map, screen.key, now, `選擇關卡「${run.config.map.name}」。`);
        run.phase = 'launch';
        run.resumed = false;
        newPatrol();
        return click(screen.depart, screen.key, now, `${run.config.map.name}／${run.config.difficulty || '目前難度'}出發。`);
      }
    } else {
      if (screen.type === 'cards') return handleCards(screen, now);
      if (screen.type === 'battle' && run.phase === 'battle') return walk(screen.minimap, now);
      if (screen.type === 'stored-upgrades' && run.phase === 'battle') {
        run.progressAt = 0;
        return click(screen.button, screen.key, now, '打開存著的升級卡。');
      }
      if (screen.type === 'chest' && run.phase === 'battle') return click(screen.button, screen.key, now, '開啟寶箱。');
      if (screen.type === 'result' && run.phase === 'battle') {
        if (run.resumed && run.limit === 1 && !run.config.reboot) return halt('這場已結算。');
        run.magnetView?.close();
        run.done += 1;
        if (!screen.button) return halt(`已完成 ${run.done} 場，需手動返回營地。`);
        run.phase = 'merchant';
        run.travelAt = 0;
        run.interactionAt = 0;
        run.inventoryBefore = null;
        run.sale = null;
        run.ringAudit = null;
        run.ringLock = null;
        return click(screen.button, screen.key, now, run.config.reboot ? '返回營地準備檢查 Reboot 戒指。' : '返回營地準備售出裝備。');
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
      limit: Math.max(1, Math.min(20, Math.floor(limit.valueAsNumber || 1))),
      nextAt: 0, pending: null, cardView: null, manualChoiceKey: null, unknownAt: 0 };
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
  window.addEventListener('blur', () => { if (run && !run.manualChoiceKey) halt('視窗失去焦點，刷圖停止。'); }, { signal: lifecycle.signal });
  document.addEventListener('visibilitychange', () => {
    if (run && !run.manualChoiceKey && document.hidden) halt('已離開遊戲分頁，刷圖停止。');
  }, { signal: lifecycle.signal });
  window.addEventListener('pagehide', () => { if (run) halt('遊戲頁面已離開。'); }, { signal: lifecycle.signal });
  window.addEventListener('keydown', event => {
    if (!run || !event.isTrusted) return;
    if (event.code === 'F8') {
      event.preventDefault();
      event.stopImmediatePropagation();
      halt('已按 F8 停止。');
    } else if (!run.manualChoiceKey && /^(Arrow(?:Left|Right|Up|Down)|Key[WASD])$/u.test(event.code)) {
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
