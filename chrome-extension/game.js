(() => {
  'use strict';

  const rules = globalThis.TuohuangRules;
  const merchant = globalThis.TuohuangMerchant;
  const commission = globalThis.TuohuangCommission;
  const magnet = globalThis.TuohuangMagnet;
  if (!rules || !merchant || !commission || !magnet || !globalThis.TuohuangSettings) return;
  const usesCommission = config => config?.commissionMode === commission.campMode;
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
  const raidCoordinatesHtml = (raid, name) => `
    <details class="raid-coordinates" id="farm-${raid}-coordinates" hidden>
      <summary>${name}走位座標</summary>
      <div class="raid-coordinate-body">
        ${raid === 'zakum' ? '<label class="auto-resume"><input type="checkbox" id="farm-zakum-use-coordinates">使用炎魔自訂座標</label>' : ''}
        <p id="farm-${raid}-world-position"></p>
        <div class="raid-coordinate-actions">
          <button type="button" id="farm-${raid}-record-stand" disabled>記錄站位</button>
          <button type="button" id="farm-${raid}-record-gate" disabled>記錄門前路點</button>
        </div>
        <label>已保存的座標<select id="farm-${raid}-saved-points"></select></label>
        <div class="raid-coordinate-actions">
          <button type="button" id="farm-${raid}-restore-point" disabled>恢復內建</button>
        </div>
        <p class="raid-record-status" id="farm-${raid}-record-status" aria-live="polite"></p>
        <small>在此瀏覽器的同一網站儲存，所有職業共用。${raid === 'zakum' ? '預設直接往北。勾選後，下次接續或進場時套用自訂座標。' : '下次接續或進場時套用。'}</small>
      </div>
    </details>`;

  const host = document.createElement('div');
  host.id = 'tuohuang-farm-controls';
  host.dataset.version = version;
  host.dataset.lifecycle = '1';
  const panel = host.attachShadow({ mode: 'open' });
  panel.innerHTML = `
    <style>
      :host { position: fixed; z-index: 2147483646; left: 8px; bottom: 8px; pointer-events: none; }
      [hidden] { display: none !important; }
      .control {
        --ink: #f4f5eb; --muted: #b2cbc0; --edge: #41645b; --accent: #a0eed0; --gold: #f5cd77;
        color-scheme: dark; color: var(--ink); background: #112925; border: 1px solid var(--edge);
        box-sizing: border-box; inline-size: min(326px, calc(100vw - 16px)); max-block-size: calc(100dvh - 16px);
        display: flex; flex-direction: column; overflow: hidden; pointer-events: auto;
        box-shadow: 0 8px 24px #0007; border-radius: 12px;
        font: 13px/1.45 'Microsoft JhengHei', system-ui, sans-serif;
      }
      p { margin: 0; overflow-wrap: anywhere; }
      .rail { display: flex; align-items: center; gap: 7px; padding: 6px 7px 6px 10px; background: #1b3b33; }
      .identity { display: flex; flex: 1; align-items: center; gap: 6px; white-space: nowrap; }
      .identity svg { flex: none; color: var(--accent); }
      .actions { display: flex; gap: 4px; }
      input, select, button {
        box-sizing: border-box; min-width: 0; min-height: 29px; font: inherit; color: inherit;
        background: #183c33; border: 1px solid var(--edge); border-radius: 6px; padding: 3px 6px;
      }
      button { cursor: pointer; }
      button:enabled:hover { background: #285448; border-color: #78a395; }
      button:disabled { cursor: default; color: var(--muted); }
      :is(button, input, select, summary):focus-visible { outline: 2px solid var(--gold); outline-offset: 1px; }
      input:is([type=checkbox], [type=radio]) { inline-size: 15px; block-size: 15px; min-height: 0; margin: 0; accent-color: var(--accent); flex: none; }
      .rail button { min-height: 32px; white-space: nowrap; padding-inline: 7px; }
      #start { font-weight: 750; }
      #start:enabled { color: #232819; background: var(--gold); border-color: var(--gold); }
      #start:enabled:hover { background: #ffdf91; border-color: #ffdf91; }
      #stop:enabled { color: var(--accent); border-color: #6aa68e; }
      #stop kbd { font: 11px system-ui, sans-serif; opacity: .82; }
      #farm-panel-toggle { display: grid; flex: none; place-items: center; min-inline-size: 32px; padding: 0; }
      #farm-panel-toggle .restore-label { display: none; }
      .panel-body { display: flex; flex-direction: column; min-block-size: 0; }
      .panel-body:has(#farm-solo-series:not([hidden])) { overflow: auto; overscroll-behavior: contain; scrollbar-color: #6b9988 #112925; }
      .panel-body:has(#farm-solo-series:not([hidden])) .config { flex-shrink: 0; }
      .panel-body:has(#farm-solo-series:not([hidden])) .config-scroll { max-block-size: none; overflow: visible; }
      .control:has(#farm-solo-series:not([hidden])) .rail { flex: none; flex-wrap: wrap; }
      .control:has(#farm-solo-series:not([hidden])) .identity { min-inline-size: 0; overflow: hidden; }
      .control:has(#farm-solo-series:not([hidden])) .identity strong { overflow: hidden; text-overflow: ellipsis; }
      .overview { display: grid; flex: none; gap: 8px; padding: 10px 10px 8px; }
      #farm-summary { font-weight: 750; }
      #farm-summary-detail, small { color: var(--muted); }
      #farm-summary-detail { font-size: 12px; margin-top: 2px; }
      .status { padding: 6px 8px; background: #0d211d; border-left: 2px solid #4e8e77; border-radius: 0 6px 6px 0; }
      :host([data-attention]) .status { border-color: var(--gold); }
      .raid-coordinates { border: 1px solid var(--edge); border-radius: 6px; }
      .raid-coordinate-body { display: grid; gap: 6px; padding: 0 8px 8px; }
      .raid-coordinate-body label { display: grid; gap: 3px; }
      .raid-coordinate-body select { width: 100%; }
      .raid-coordinate-actions { display: flex; flex-wrap: wrap; gap: 4px; }
      .raid-record-status { color: var(--accent); }
      .raid-record-status:empty { display: none; }
      #farm-commission, #farm-remaining-time, #farm-preset-status { color: var(--muted); margin-top: 3px; }
      .run-timing { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 8px; }
      .run-timing label { display: flex; align-items: center; gap: 5px; }
      #round-limit { width: 47px; }
      #farm-run-hours { width: 56px; }
      .solo-series label { display: flex; align-items: center; gap: 5px; }
      #farm-solo-rounds { width: 47px; }
      #farm-solo-difficulty { min-inline-size: 0; margin: 5px 0; padding: 0; border: 0; }
      #farm-solo-difficulty legend { padding: 0; }
      .solo-difficulty-options { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 8px; }
      .solo-difficulty-options label { min-block-size: 20px; padding: 2px 3px; white-space: nowrap; }
      .solo-difficulty-options input[type=radio] { padding: 0; }
      #farm-solo-difficulty:enabled label { cursor: pointer; }
      .solo-difficulty-options label:has(input:checked) { color: var(--accent); font-weight: 700; }
      #farm-solo-difficulty-clear { min-height: 24px; padding-block: 1px; }
      .session-options { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 5px 8px; }
      .auto-resume, .raid-coordinate-body .auto-resume, fieldset .toggle { display: flex; align-items: center; gap: 7px; }
      #farm-preset { font-weight: 700; color: var(--accent); }
      .config { display: flex; flex-direction: column; min-block-size: 0; border-top: 1px solid var(--edge); }
      .config[open]::details-content { display: flex; flex-direction: column; min-block-size: 0; }
      summary { cursor: pointer; font-weight: 700; padding: 6px 8px; }
      summary::marker { color: var(--accent); }
      summary:focus-visible { outline-offset: -2px; }
      .config > summary { padding: 8px 10px; flex: none; }
      .config-scroll { max-block-size: min(46dvh, 350px); overflow: auto; overscroll-behavior: contain;
        scrollbar-color: #6b9988 #112925; padding: 0 10px 8px; }
      .config-scroll:has(#update-result:not([hidden])) { overflow-anchor: none; }
      fieldset { display: grid; gap: 8px; margin: 0; padding: 2px 2px 7px; border: 0; min-width: 0; }
      fieldset label, .opener-field { display: grid; gap: 3px; }
      fieldset input:not([type=checkbox], [type=radio]), fieldset select { width: 100%; }
      fieldset details { border: 1px solid var(--edge); border-radius: 6px; }
      fieldset details[open] { padding: 0 7px 7px; }
      fieldset details[open] summary { padding-inline: 1px; }
      .paired { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }
      .openers { padding: 8px; background: #172f28; border: 1px solid var(--edge); border-radius: 8px; }
      .openers small { grid-column: 1 / -1; color: var(--gold); }
      .skill-order-help { display: block; margin-bottom: 6px; }
      .skill-add { display: grid; grid-template-columns: minmax(0, 1fr) auto; align-items: end; gap: 5px; }
      .skill-order { display: grid; gap: 5px; margin-bottom: 5px; }
      .skill-row { display: grid; grid-template-columns: minmax(0, 1fr) auto auto; gap: 4px; }
      #farm-update { border-top: 1px solid var(--edge); padding-top: 8px; }
      #update-result { margin-top: 5px; }
      :host([data-challenge-battle]) [data-farm-only] { display: none; }
      :host([data-challenge-battle]) .paired:has(#farm-job) { grid-template-columns: 1fr; }
      :host([data-minimized]) .control { inline-size: max-content; max-inline-size: calc(100vw - 16px); pointer-events: none; }
      :host([data-minimized]) .rail button:enabled { pointer-events: auto; }
      :host([data-minimized]) .rail { gap: 4px; padding: 4px; }
      :host([data-minimized]) :is(.identity, #stop kbd, #farm-panel-toggle .minimize-icon) { display: none; }
      :host([data-minimized]) .actions:not(:has(button:not([hidden]))) { display: none; }
      :host([data-minimized]) #farm-panel-toggle { padding-inline: 6px; }
      :host([data-minimized]) #farm-panel-toggle .restore-label { display: inline; }
      #farm-compact-status { color: var(--muted); font-size: 12px; white-space: nowrap; padding-inline: 3px; }
      :host([data-active]) #farm-compact-status { color: var(--accent); }
      :host([data-attention]) #farm-compact-status { color: var(--gold); }
      #farm-horntail-gate {
        position: fixed; transform: translate(-50%, -50%); pointer-events: none;
        box-sizing: border-box; inline-size: var(--gate-size); block-size: var(--gate-size);
        border: 2px solid #ffda83; border-radius: 50%; box-shadow: 0 0 0 1px #152621;
        mask-image: radial-gradient(circle at var(--player-x) var(--player-y),
          transparent var(--player-radius), #000 calc(var(--player-radius) + 1px));
      }
      @media (max-width: 315px) {
        .identity strong { display: none; }
      }
      @media (max-height: 520px) {
        .panel-body { overflow: auto; overscroll-behavior: contain; scrollbar-color: #6b9988 #112925; }
        .panel-body:has(#update-result:not([hidden])) { overflow-anchor: none; }
        .config { flex-shrink: 0; }
        .config-scroll { max-block-size: none; overflow: visible; }
      }
    </style>
    <section class="control" aria-label="刷圖助手">
      <div class="rail">
        <div class="identity" aria-hidden="true">
          <svg width="20" height="20" viewBox="0 0 20 20" fill="none">
            <path d="M10 1.75 17 6v8l-7 4.25L3 14V6l7-4.25Z" stroke="currentColor" stroke-width="1.3"/>
            <path d="m6 12.5 4-5 4 5M10 10v4.5" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round"/>
          </svg>
          <strong>刷圖助手</strong>
        </div>
        <span id="farm-compact-status" aria-live="polite" hidden></span>
        <div class="actions">
          <button type="button" id="start">開始</button>
          <button type="button" id="stop" aria-label="停止 F8" disabled>停止 <kbd>F8</kbd></button>
        </div>
        <button type="button" id="farm-panel-toggle" aria-label="最小化刷圖助手" aria-controls="farm-panel-body" aria-expanded="true">
          <svg class="minimize-icon" aria-hidden="true" width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round">
            <path d="M4 10.5h8"/>
          </svg>
          <span class="restore-label" aria-hidden="true">還原</span>
        </button>
      </div>
      <div class="panel-body" id="farm-panel-body">
        <div class="overview">
          <div>
            <p id="farm-summary">刷圖助手</p>
            <p id="farm-summary-detail"></p>
          </div>
          <div class="status">
            <p id="farm-run-status" role="status" aria-live="polite">營地可開始，副本中可接續本場。</p>
            <p id="farm-commission" data-farm-only hidden></p>
            <p id="farm-remaining-time" data-farm-only hidden></p>
          </div>
          <div class="run-timing" data-farm-only>
            <label for="farm-run-timing">執行方式</label>
            <select id="farm-run-timing">
              <option value="rounds">依場次</option>
              <option value="time">依掛網時間</option>
            </select>
            <label id="farm-round-field" data-farm-only>場次 <input id="round-limit" type="number" min="1" max="20" value="1" inputmode="numeric"></label>
            <label id="farm-time-field" data-farm-only hidden>掛網時間（小時） <input id="farm-run-hours" type="number" min="0.25" max="12" step="any" value="1" inputmode="decimal"></label>
          </div>
          <div class="solo-series" id="farm-solo-series" hidden>
            <fieldset id="farm-solo-difficulty" aria-describedby="farm-solo-difficulty-help">
              <legend>單人難度</legend>
              <div class="solo-difficulty-options">
                ${rules.difficulties.map(name => `<label><input type="radio" name="farm-solo-difficulty" value="${name}">${name}</label>`).join('')}
                <button type="button" id="farm-solo-difficulty-clear">清除指定</button>
              </div>
              <small id="farm-solo-difficulty-help" aria-live="polite"></small>
            </fieldset>
            <label>單人場次 <input id="farm-solo-rounds" type="number" min="1" max="20" value="1" inputmode="numeric"
              aria-describedby="farm-solo-series-help"></label>
            <small id="farm-solo-series-help"></small>
          </div>
          <div class="session-options">
            <label class="auto-resume"><input type="checkbox" id="farm-auto-resume">自動接續本場</label>
            <button type="button" id="farm-preset" aria-describedby="farm-preset-status"
              title="套用原地站樁拾取、失焦續刷、本分頁自動接續及遊戲顯示設定。刷圖請另按開始。" hidden>一鍵掛網設定</button>
          </div>
          <div id="farm-pinkbean-confirmation" hidden>
            <button type="button" id="farm-pinkbean-confirm" aria-describedby="farm-pinkbean-confirm-help">確認本場職業</button>
            <small id="farm-pinkbean-confirm-help"></small>
          </div>
          ${raidCoordinatesHtml('horntail', '龍王')}
          ${raidCoordinatesHtml('zakum', '炎魔')}
          <p id="farm-preset-status" aria-live="polite" hidden></p>
        </div>
        <details class="config">
          <summary>職業、技能與關卡</summary>
          <div class="config-scroll">
            <fieldset id="settings-fields" aria-label="掛機設定">
              <label>刷圖模式<select id="farm-mode">
                <option value="normal">一般刷圖</option>
                <option value="reboot">刷 Reboot 戒指</option>
                <option value="challenge-battle">少林寺／炎魔自動戰鬥</option>
                <option value="zakum-battle">單人炎魔自動戰鬥</option>
                <option value="raid-cards">炎魔／龍王／皮卡啾自動選卡</option>
                <option value="pinkbean-battle">單人皮卡啾自動戰鬥</option>
                <option value="dragon-battle">單人龍王自動戰鬥</option>
              </select></label>
              <small id="farm-raid-help" hidden></small>
              <div class="paired">
                <label><span id="farm-job-label">掛機職業</span><select id="farm-job" aria-labelledby="farm-job-label"></select></label>
                <label data-farm-only>關卡<select id="farm-map"></select></label>
              </div>
              <p>先在遊戲切好職業。技能依職業儲存。<span id="farm-job-change-hint" hidden>此職業需轉職卡解鎖。</span></p>
              <label data-farm-only>難度<select id="farm-difficulty"></select></label>
              <label data-farm-only>出售品階上限<select id="farm-sale-ceiling" aria-describedby="farm-sale-help"></select></label>
              <small id="farm-sale-help" data-farm-only></small>
              <label class="toggle" data-farm-only><input type="checkbox" id="farm-check-commission" aria-describedby="farm-commission-help">檢查拓荒委託</label>
              <small id="farm-commission-help" data-farm-only>回營後會消耗符合委託的未鎖綠、藍、紫裝。後續販售涵蓋整個裝備背包，想保留的裝備請先上鎖。</small>
              <label data-farm-only>走位模式<select id="farm-movement"></select></label>
              <label class="toggle" data-farm-only><input type="checkbox" id="farm-temple-chase" aria-describedby="farm-temple-chase-help">時間神殿自動追王</label>
              <small id="farm-temple-chase-help" data-farm-only>取消勾選後，開場仍會前往第一個轉彎定位。</small>
              <label class="toggle"><input type="checkbox" id="farm-unfocused">遊戲畫面可見時，失焦仍繼續</label>
              <div class="paired openers">
                <div class="opener-field"><label for="farm-opening">起手優先技能 1</label><select id="farm-opening"></select></div>
                <div class="opener-field"><label for="farm-opening-second">起手優先技能 2</label><select id="farm-opening-second"></select></div>
                <div class="opener-field"><label for="farm-opening-third">起手優先技能 3</label><select id="farm-opening-third"></select></div>
                <div class="opener-field"><label for="farm-opening-fourth">起手優先技能 4</label><select id="farm-opening-fourth"></select></div>
                <small id="farm-opening-migration" hidden>原備選技能已列為起手優先技能 3，請核對順位。</small>
              </div>
              <details>
                <summary id="farm-priority-summary">優先技能</summary>
                <small class="skill-order-help">有設定起手或優先技能時，紅橙牌只選這些技能。升級先補起手，再依紅、橙、啟用 Lv.、紫、冷卻縮減、優先清單選擇。</small>
                <div id="farm-priority" class="skill-order"></div>
                <label>加入優先技能<select id="farm-priority-add"></select></label>
              </details>
              <details>
                <summary id="farm-removal-summary">自動移除優先</summary>
                <small>開場與升級會先依清單順序移除可點的技能。沒有移除次數時略過這些牌。若無符合的牌且無法重抽，手動選牌後會接續本場。</small>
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
      </div>
    </section>
    <div id="farm-horntail-gate" aria-hidden="true" hidden></div>`;
  document.body.append(host);

  const status = panel.querySelector('[role=status]');
  const horntailGate = panel.getElementById('farm-horntail-gate');
  const raidCoordinateEditors = [
    ['horntail', rules.horntailPoints, rules.horntailPoint, horntailCoordinatesAt],
    ['zakum', rules.zakumPoints, rules.zakumPoint, zakumCoordinatesAt],
  ].map(([raid, points, validate, sample]) => {
    const field = name => panel.getElementById(`farm-${raid}-${name}`);
    return { raid, points, validate, sample, motion: { work: {} }, details: field('coordinates'),
      worldPosition: field('world-position'), status: field('record-status'), saved: field('saved-points'), restore: field('restore-point'),
      buttons: { stand: field('record-stand'), gate: field('record-gate') } };
  });
  const idleStatus = status.textContent;
  const manualBattleStatus = '這個副本或接續紀錄需手動處理，請回到獵人營地重新開始。';
  const partyReadyStatus = '已辨識組隊副本。按「接續本場」啟用自動選卡。';
  const cardsRunningStatus = () => {
    const running = raidBattle.party ? '組隊自動選卡中' : '自動選卡中';
    const blocked = selectedSoloRaid() && soloRaidBlockReason();
    const ending = blocked ? `。${blocked}` : settings.dragonBattle() ? `。${dragonCardsOnlyReason()}` :
      settings.zakumBattle() ? `。${zakumUnverifiedStatus}` :
        selectedSoloRaid() ? '。等待核對本場職業、關卡和小地圖，請自行走位。' : '，請自行走位。';
    return `${running}${ending}${!raidBattle.observedJob && raidBattle.manualJob ? `採用面板「${raidBattle.manualJob}」配法。` : ''}`;
  };
  const cardsStoppedStatus = '本場自動選卡已停止。可按「接續本場」再啟用。';
  const battleBuffTitle = 'BUFF 寶箱:選一個(整局有效)';
  const battleBuffSkip = /^放棄\s*\(都不要\)$/u;
  const futureTeamCheckStatus = '正在核對副本畫面，請稍候再按「接續本場」。';
  const horntailRaid = '闇黑龍王';
  const pinkBeanRaid = '皮卡啾';
  const zakumRaid = '殘暴炎魔';
  const soloRaidKinds = { [horntailRaid]: 'horntail', [pinkBeanRaid]: 'pinkbean', [zakumRaid]: 'zakum' };
  const soloRaidBlock = {
    party: '已辨識組隊，本場請自行走位。',
    difficulty: '本場難度或倍率與單人普通不符，請自行走位。',
    job: '本場職業資訊矛盾，請自行走位。',
    raid: '本場副本資訊矛盾，請自行走位。',
    loading: '本場讀取資訊矛盾，請自行走位。',
  };
  const raidDifficultyBlock = (raid, target) => target ? '本場難度或倍率與指定不符，請自行走位。' :
    raid === zakumRaid ? '本場難度或倍率與房間資訊不符，請自行走位。' : soloRaidBlock.difficulty;
  const selectedSoloRaid = () => settings.dragonBattle() ? horntailRaid : settings.pinkBeanBattle() ? pinkBeanRaid :
    settings.zakumBattle() ? zakumRaid : '';
  const isSoloRaidBattle = battle => Boolean(battle?.kind && soloRaidKinds[battle.cardRaid] === battle.kind);
  const cardsWaitingStatus = '請手動進入炎魔、龍王或皮卡啾。走位、領獎與結算由你操作。';
  const pinkBeanWaitingStatus = '進入單人普通皮卡啾房後，可按助手「開始」或遊戲「一個人挑戰」。';
  const dragonWaitingStatus = '進入單人普通龍王房後，可按助手「開始」或遊戲「一個人挑戰」。';
  const zakumWaitingStatus = '在單人炎魔房選好難度及倍率後，按助手「開始」打指定場次。';
  const zakumUnverifiedStatus = '等待核對本場炎魔的職業、關卡和小地圖，請自行走位。';
  const raidJobStatus = '等待辨識本場職業，請保持遊戲戰鬥畫面可見。';
  const raidWaitingStatus = '請手動進入少林寺或炎魔。等待辨識副本，領獎與結算由你操作。';
  const raidEnableStatus = '已辨識特殊副本。可選「少林寺／炎魔自動戰鬥」接續，領獎與結算由你操作。';
  const raidRunningStatus = '本場自動戰鬥中。';
  const raidStoppedStatus = '本場自動戰鬥已停止。可按「接續本場」再啟用。';
  const raidEndedStatus = '戰鬥已結束，請手動處理獎勵與結算。';
  const soloSeriesEntryStatus = '已按「出發」，正在讀取，等待本場戰鬥畫面。';
  const saleReviewStatus = '請核對背包與本次販售結果，再關閉商店。';
  const resultSaleReviewStatus = '請核對本場販售結果，再手動處理結算。';
  const commissionReviewStatus = '請核對拓荒委託及背包，在營地按「開始」重新出發。';
  const commissionStatus = panel.getElementById('farm-commission');
  const commissionLoadGraceMs = 2000;
  const resultScreenSelector = '#app .u2-scr-result .ir2';
  const raidRoomSelector = '.crm.crm-st[data-phase]';
  const soloRewardSelector = '#app #modal > .modal-layer.ic-dim .rc-wrap > .rc-win';
  const soloResultTitles = { win: '討伐成功', dead: '倒下了', timeout: '時間到' };
  const raidName = /^(?:殘暴炎魔(?:祭壇)?|炎魔祭壇)$/u;
  const shaolinName = '少林寺・百僧陣';
  const raidBossName = /^(?:殘暴)?炎魔(?:本體)?$/u;
  const raidBossPart = /^(?:(?:殘暴)?炎魔(?:本體)?|炎魔的(?:重擊手|毒霧手|冰雷手|異常手|攻擊手))\s+Lv\.\s*[1-9]\d*$/u;
  const raidEntryTtlMs = 12000;
  const soloReturnStableMs = 650;
  const soloRecoveryStableMs = 3000;
  const soloDifficultyMenuWaitMs = 4000;
  const soloDifficultyApplyWaitMs = 21000;
  const soloRaidPositionHoldMs = 385;
  const zakumNorthWaitMs = 2500;
  const soloRaidRecoveryStatus = '無法核對本分頁的停止紀錄。請按「接續本場」再啟用。';
  const settlementWaitMs = 60_000;
  const resultSaleStableMs = 750;
  const markedUntieredResult = '無品階物品已選取或已售出，請手動核對。';
  const unverifiedUntieredResult = '無品階物品未標為不可售，請手動核對。';
  const roundRestMs = 10000;
  const merchantScreen = '.u2-scr-shop[aria-label="摩根 的商店"]';
  const bulkSaleScreen = '.u2-scr-bulk';
  const saleReturnTimeout = '販售流程後無法確認已返回獵人營地，刷圖已停止。';
  const limit = panel.getElementById('round-limit');
  const timingMode = panel.getElementById('farm-run-timing');
  const hours = panel.getElementById('farm-run-hours');
  const timingStatus = panel.getElementById('farm-remaining-time');
  const maxRunMinutes = 12 * 60;
  const minuteMs = 60_000;
  const start = panel.getElementById('start');
  const stop = panel.getElementById('stop');
  const pinkBeanConfirmation = panel.getElementById('farm-pinkbean-confirmation');
  const confirmPinkBean = panel.getElementById('farm-pinkbean-confirm');
  const confirmPinkBeanHelp = panel.getElementById('farm-pinkbean-confirm-help');
  const panelToggle = panel.getElementById('farm-panel-toggle');
  const panelBody = panel.getElementById('farm-panel-body');
  const compactStatus = panel.getElementById('farm-compact-status');
  const presetButton = panel.getElementById('farm-preset');
  const presetStatus = panel.getElementById('farm-preset-status');
  const held = new Set();
  const playerArrows = new Set();
  const codes = { ArrowLeft: 37, ArrowUp: 38, ArrowRight: 39, ArrowDown: 40, KeyF: 70 };
  const patrolOffsets = [[0.030, 0], [0.022, 0.022], [-0.022, 0.022], [-0.030, 0], [-0.022, -0.022], [0.022, -0.022]];
  const sceneTrackingGraceMs = 750;
  const stationaryPickupPauseMs = 650;
  const potionHealthThreshold = 70;
  const cardSettleMs = 300;
  const removalModeSettleMs = 600;
  const removeConfirmHint = clean('再點一次就移除這張；想選卡請按「取消移除」');
  const removeRejectedHint = clean('這張不能移除，已經取消移除；直接點卡片就是選它');
  const incompleteCardLevelWaitMs = 1600;
  const incompleteTalentFieldWaitMs = 3400;
  const aquaBossConfirmationMs = 650;
  const aquaFinalMarkerGraceMs = 2600;
  const standingCastWindowMs = 650;
  const standingCastRearmMs = 550;
  const standingCastRetryDistance = 0.025;
  const heroCastSkill = '究極突刺';
  const heroCastRange = 650;
  const heroCastWindowMs = 950;
  const heroCastRetryMovementMs = 1000;
  const groundWidth = 6000;
  const groundHeight = 4500;
  const centralMaps = new Map([[rules.iceFieldName, rules.iceFieldProjection], [rules.terraceFieldName, rules.terraceFieldProjection]]);
  const futureMap = rules.maps.find(map => map.name === '未來之門');
  const villageMap = rules.maps.find(map => map.name === rules.villageName);
  const futureTeamSettleMs = 520;
  const futureEvidenceMs = { guard: 30_000, ready: 38_000, finale: 65_000 };
  const futureVaultStages = ['guard', 'ready', 'opened'];
  const hudSkillIcons = '#hud .ih-skills .ih-slot img.ih-ico';
  const standingCastRanges = Object.freeze({
    暗影神偷: { 致命暗殺: 360, 瞬步連擊: 340 },
    夜使者: { 飛雷神: 160 },
    拳霸: { 衝擊拳: 160, '閃.連殺': 160 },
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
  const horntailRoomCueWindowMs = 780;
  const raidRecordStableMs = 390;
  const raidRecordTtlMs = 1500;
  let raidRecording = null;
  const minimapRecoveryDelayMs = 2600;
  const minimapRecoverySamples = 3;
  const minimapSampleTolerance = 0.015;
  const minimapSampleGapMs = 390;
  const minimapContinuityDistance = 0.048;
  const minimapZoomTolerance = 0.005;
  const minimapZoomWaitMs = 1200;
  const minimapZoomByHud = new WeakMap();
  const lifecycle = new AbortController();
  let run = null;
  let suspended = null;
  let checkpoint = null;
  let raidEntry = null;
  let raidBattle = null;
  let soloRoomEvidence = null;
  let soloRaidEvidence = null;
  let offeredSoloRaidDeparture = null;
  let offeredSoloRaidConfirmation = null;
  let soloSeries = null;
  let soloSeriesNotice = null;
  const requestedSoloRaidRooms = new WeakSet();
  let nonRaidBattle = null;
  let futureBattle = null;
  let challengeProbe = null;
  let cardsOnlyHud = null;
  let departingBattleHud;
  let otherBattle = false;
  let challengeEnded = false;
  let raidWithKnownTeammates = '';
  let unidentifiedRaidTeammates = false;
  let battleGuardReadable = true;
  let raidBoundaryStatus = manualBattleStatus;
  let loadedCheckpoint = false;
  let candidate = null;
  let campPreset = null;
  let minimapPreset = null;
  let observedBattleMap = null;
  let observedBattleDifficulty = null;
  let checkpointTab = runtime?.id ? null : 'fixture';
  const checkpointKey = 'tuohuang-battle-v1';
  const resultSaleReviewKey = 'tuohuang-result-sale-review';
  const commissionReviewKey = 'tuohuang-commission-review-v062';
  const battleGuardKey = 'tuohuang-manual-battle-v1';
  const panelModeKey = 'tuohuang-farm-panel-minimized';
  const restoreCheckpoint = handoff || performance.getEntriesByType('navigation')[0]?.type === 'reload';
  let soloRaidRecoveryRequired = false;
  let checkpointReady = !runtime?.id;
  let inputRevision = 0;
  let minimized = false;
  let needsAttention = false;
  try {
    minimized = localStorage.getItem(panelModeKey) === 'true';
  } catch {
    // 儲存空間不可用時仍能在本頁切換面板。
  }
  const settings = globalThis.TuohuangSettings.mount(panel, report, lifecycle.signal, revokeSoloRaidWalking);
  timingMode.value = settings.runTiming.mode === 'time' ? 'time' : 'rounds';
  hours.value = normalizeMinutes(settings.runTiming.minutes) / 60;
  showTimingFields();
  const autoResume = panel.getElementById('farm-auto-resume');
  const showRaidCoordinateMode = () => {
    for (const editor of raidCoordinateEditors) {
      editor.details.hidden = editor.raid === 'horntail' ? !settings.dragonBattle() : !settings.zakumBattle();
      if (editor.details.open && !editor.details.hidden) showRaidSavedPoints(editor);
    }
  };
  showRaidCoordinateMode();
  panel.getElementById('farm-mode').addEventListener('change', () => {
    clearHorntailGate();
    cancelRaidRecording('模式已切換，座標未儲存。');
    showRaidCoordinateMode();
  }, { signal: lifecycle.signal });
  for (const editor of raidCoordinateEditors) {
    const { raid, points, details, buttons, saved, restore } = editor;
    details.addEventListener('toggle', () => {
      if (details.open && !details.hidden) showRaidSavedPoints(editor);
      updateRaidCoordinates(performance.now());
    }, { signal: lifecycle.signal });
    for (const [type, button] of Object.entries(buttons)) {
      button.addEventListener('click', event => {
        if (event.isTrusted && details.open && !details.hidden) startRaidRecording(editor, type);
      }, { signal: lifecycle.signal });
    }
    saved.addEventListener('change', () => {
      restore.disabled = !Object.hasOwn(points, saved.value);
    }, { signal: lifecycle.signal });
    restore.addEventListener('click', event => {
      if (!event.isTrusted || !details.open || details.hidden || raidRecording) return;
      const id = saved.value;
      if (!Object.hasOwn(points, id)) return;
      const restored = settings.restoreRaidPoint(raid, id);
      editor.status.textContent = restored ? `${points[id].label}已恢復內建。` : '瀏覽器無法還原座標。';
      if (restored) showRaidSavedPoints(editor);
    }, { signal: lifecycle.signal });
  }
  window.addEventListener('storage', event => {
    for (const editor of raidCoordinateEditors) {
      if (editor.details.open && !editor.details.hidden && settings.isRaidPointStorage(editor.raid, event.key)) showRaidSavedPoints(editor);
    }
  }, { signal: lifecycle.signal });
  const updateButton = panel.getElementById('check-for-update');
  const updateResult = panel.getElementById('update-result');

  if (runtime?.sendMessage) {
    const config = panel.querySelector('.config');
    const configScroll = panel.querySelector('.config-scroll');
    const scrollContainer = () => getComputedStyle(configScroll).overflowY === 'auto' ? configScroll : panelBody;
    panel.getElementById('farm-update').hidden = false;
    updateButton.addEventListener('click', async event => {
      if (!event.isTrusted || updateButton.disabled) return;
      updateButton.disabled = true;
      updateResult.hidden = false;
      updateResult.textContent = '正在查詢 GitHub 的正式版本。';
      const scroll = scrollContainer();
      scroll.scrollTop = scroll.scrollHeight;
      const pendingScrollTop = scroll.scrollTop;
      let message;
      try {
        const result = await runtime.sendMessage({ type: 'check-for-update' });
        message = result?.message || '無法取得更新狀態，請稍後再試。';
      } catch {
        message = '無法聯絡更新服務，請重新載入擴充功能後再試。';
      } finally {
        const showResult = host.isConnected && !document.hidden && !minimized && config.open &&
          scroll === scrollContainer() && scroll.scrollTop === pendingScrollTop;
        updateResult.textContent = message;
        if (showResult) scroll.scrollTop = scroll.scrollHeight;
        updateButton.disabled = false;
      }
    });
  }

  function report(message, attention = false) {
    if (soloSeriesNotice && soloSeriesNotice.raid === selectedSoloRaid()) {
      ({ message, attention } = soloSeriesNotice);
    }
    const challengeJob = raidBattle?.running && raidBattle.cards?.config.job;
    const namedSolo = soloRaidEvidence?.targetDifficulty && soloRaidEvidence.hud === raidBattle?.hud ?
      (soloRaidEvidence.difficulty?.label || '單人') +
      (raidBattle.kind === 'horntail' ? '龍王' : raidBattle.kind === 'pinkbean' ? '皮卡啾' : '炎魔') : '';
    const challengeName = raidBattle?.cardsOnly
      ? [raidBattle.party && '組隊', raidBattle.cardRaid].filter(Boolean).join(' · ')
      : namedSolo || (raidBattle?.kind === 'shaolin' ? '少林寺' : raidBattle?.kind === 'pinkbean' ? '普通皮卡啾' :
        raidBattle?.kind === 'horntail' ? '普通龍王' : '殘暴炎魔');
    const battle = challengeJob ? `${challengeName} · ${challengeJob}` : '';
    const progress = soloSeries ? [soloSeriesProgress(soloSeries), battle].filter(Boolean).join(' · ') :
      run?.deadline ? `已完成 ${run.done} 場` : run ? `${run.done}/${run.limit} 場` : battle;
    const text = progress ? `${progress} · ${message}` : message;
    if (status.textContent !== text) status.textContent = text;
    needsAttention = attention;
    updateCompactStatus();
  }

  function updateCompactStatus() {
    host.toggleAttribute('data-attention', needsAttention);
    if (!minimized) {
      compactStatus.hidden = true;
      panelToggle.removeAttribute('aria-describedby');
      return;
    }
    const selling = Boolean(run?.result?.sale || run?.phase === 'merchant' || run?.phase === 'sale-return');
    const saleReview = !run && (visible(document.querySelector(merchantScreen)) || visible(document.querySelector(bulkSaleScreen)) ||
      status.textContent === resultSaleReviewStatus);
    const caption = soloSeries ? soloSeriesProgress(soloSeries) :
      soloSeriesNotice && soloSeriesNotice.raid === selectedSoloRaid() ? soloSeriesNotice.caption :
      selling ? `販售 · ${merchant.saleCeilings[run.config.saleCeiling]}` :
      saleReview ? '核對販售' : needsAttention ? '需手動' : run?.phase === 'commission' ? '委託中' :
      run?.rest ? `休息 ${run.rest.seconds} 秒` :
      run ? '刷圖中' : raidBattle?.running ? (!horntailGate.hidden ? '樹門指示' : raidBattle.cardsOnly ? '選卡中' : '戰鬥中') :
      campPreset ? '設定中' : start.hidden ? '刷圖助手' : '';
    if (compactStatus.textContent !== caption) compactStatus.textContent = caption;
    compactStatus.hidden = !caption;
    if (soloSeries || soloSeriesNotice || needsAttention || selling || saleReview) panelToggle.setAttribute('aria-describedby', status.id);
    else panelToggle.removeAttribute('aria-describedby');
  }

  function showPanelMode() {
    host.toggleAttribute('data-minimized', minimized);
    panelBody.hidden = minimized;
    const name = minimized ? '還原刷圖助手' : '最小化刷圖助手';
    panelToggle.setAttribute('aria-expanded', String(!minimized));
    panelToggle.setAttribute('aria-label', name);
    panelToggle.title = name;
  }

  function sendKey(type, code) {
    document.body.dispatchEvent(new KeyboardEvent(type, {
      key: code === 'KeyF' ? 'f' : code, code, keyCode: codes[code], which: codes[code],
      bubbles: true, cancelable: true, composed: true,
    }));
  }

  function movementBlocked() {
    return settings.raidCards() || isCardsOnlyHud(document.querySelector('#hud .ih')) ||
      (run?.phase === 'battle' && battleOverlayPresent()) ||
      (raidBattle?.running && !challengeMovementAllowed());
  }

  function hold(keys, pulseMs = 0) {
    if (keys.length && movementBlocked()) keys = [];
    const revision = ++inputRevision;
    for (const key of held) {
      if (keys.includes(key)) continue;
      held.delete(key);
      if (!playerArrows.has(key)) sendKey('keyup', key);
    }
    for (const key of keys) {
      if (held.has(key)) continue;
      held.add(key);
      sendKey('keydown', key);
      if (revision !== inputRevision) return;
      // 第一個方向鍵的接收端若同步開啟對話，斜走的下一鍵就不能再送出。
      if (lifecycle.signal.aborted || !host.isConnected || movementBlocked()) return hold([]);
    }
    if (pulseMs && keys.length) setTimeout(() => {
      if (inputRevision === revision) hold([]);
    }, pulseMs);
  }

  function updateControls(minimap = battleMinimap(), screen) {
    const active = Boolean(run || raidBattle?.running || soloSeries);
    const challengeMode = settings.challengeBattle();
    const raidAvailable = (challengeMode || raidBattle?.cardsOnly) && !challengeEnded && visible(document.querySelector('#hud .ih'));
    host.toggleAttribute('data-challenge-battle', challengeMode);
    // 讀取中重複按「開始」由點擊事件直接略過，不能等到進場逾時才送出。
    const blockedStart = Boolean(run || campPreset || (soloSeries && soloSeries.phase !== 'entering')) || !checkpointReady;
    const departure = !blockedStart && !soloSeries && soloRaidRoomDeparture();
    const compactResume = minimized && !active && !blockedStart && (Boolean(departure) || canCompactResume(minimap, screen));
    const startDisabled = blockedStart || (minimized && !compactResume);
    const stopDisabled = !(active || campPreset || minimapPreset || (raidAvailable && !checkpoint?.blocked) ||
      (raidEntry?.soloRaid && raidEntry.soloRaid === selectedSoloRaid()) ||
      (!challengeMode && !checkpoint?.blocked && (suspended || checkpoint || candidate?.battle)));
    const limitDisabled = active || Boolean(suspended && !checkpoint?.blocked);
    if (start.disabled !== startDisabled) start.disabled = startDisabled;
    if (stop.disabled !== stopDisabled) stop.disabled = stopDisabled;
    const focused = minimized ? panel.activeElement : null;
    const hideStart = minimized && !compactResume;
    const idleManualResume = compactResume && !settings.autoResume() && !checkpoint && !suspended && !minimapPreset;
    const hideStop = minimized && (stopDisabled || idleManualResume);
    if (start.hidden !== hideStart) start.hidden = hideStart;
    if (stop.hidden !== hideStop) stop.hidden = hideStop;
    if (focused === start && hideStart) (hideStop ? panelToggle : stop).focus({ preventScroll: true });
    if (focused === stop && hideStop) (hideStart ? panelToggle : start).focus({ preventScroll: true });
    host.toggleAttribute('data-active', active);
    if (limit.disabled !== limitDisabled) limit.disabled = limitDisabled;
    if (timingMode.disabled !== limitDisabled) timingMode.disabled = hours.disabled = limitDisabled;
    updateTimingStatus();
    settings.lock(limitDisabled, soloSeries?.target);
    offeredSoloRaidDeparture = departure || null;
    updateStartControl(minimap, departure);
    updateSoloRaidConfirmation();
    const showPreset = !challengeMode && !active && !otherBattle && (campPreset || (!minimap && presetCampHud()));
    if (presetButton.hidden === Boolean(showPreset)) presetButton.hidden = !showPreset;
    const presetDisabled = Boolean(campPreset || suspended || !checkpointReady || document.hidden);
    if (presetButton.disabled !== presetDisabled) presetButton.disabled = presetDisabled;
    updateCompactStatus();
  }

  function halt(message, attention = true) {
    deferCardRemoval(run);
    if (run?.pendingCastToggle) run.pendingCastToggle.checkedAt = null;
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
    report(message, attention);
  }

  function blockUnsupportedBattle() {
    cancelPresets('目前副本需要手動操作');
    if (run || !checkpoint?.requiresCamp) {
      hold([]);
      (run ?? suspended)?.magnetView?.close();
      run = suspended = candidate = null;
      observedBattleMap = observedBattleDifficulty = null;
      checkpoint = { requiresCamp: true };
      saveCheckpoint(true);
    }
    updateControls();
    report(manualBattleStatus, true);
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
            stoppedSoloPrecheck: saved.stoppedSoloPrecheck === true,
            progress: { ...progress, deadline, durationMinutes: minutes, battleMap, config: {
            job, map, plan: rules.skillPlan(job, plan), difficulty: typeof difficulty === 'string' ? difficulty : '',
            reboot: config.reboot === true,
            commissionMode: commission.commissionMode(config.commissionMode),
            saleCeiling: merchant.saleCeiling(config.saleCeiling), stationary: config.stationary === true,
            noPickup: config.noPickup === true, continueWhenUnfocused: config.continueWhenUnfocused !== false,
            templeChase: config.templeChase !== false,
          } } };
          limit.value = progress.limit;
          restoreTiming({ deadline, durationMinutes: minutes });
        } else if (saved.blocked === true && !saved.requiresCamp && progress == null) {
          checkpoint = { blocked: true, stoppedSoloPrecheck: saved.stoppedSoloPrecheck === true };
        } else checkpoint = { blocked: true, requiresCamp: true, interruptedAgain: saved.interruptedAgain === true };
        loadedCheckpoint = Boolean(checkpoint);
      } else if (saved) sessionStorage.removeItem(checkpointKey);
    } catch {
      if (restoreCheckpoint) soloRaidRecoveryRequired = true;
      if (restoreCheckpoint && raw != null) checkpoint = { blocked: true, requiresCamp: true };
    }
  }

  function saveCheckpoint(blocked, active = run, stoppedSoloPrecheck = checkpoint?.stoppedSoloPrecheck) {
    const progress = active
      ? { config: active.config, limit: active.limit, done: active.done, sold: active.sold, ringsLocked: active.ringsLocked,
        battleMap: active.battleMap, battleDifficulty: active.battleDifficulty,
        deadline: active.deadline, durationMinutes: active.durationMinutes, minimapZoomManual: active.minimapZoomManual || undefined }
      : checkpoint?.progress;
    const panelAtStop = blocked && progress ? checkpoint?.panelAtStop ?? {
      config: settings.getConfig(),
      skillPlan: settings.getConfig(progress.config.job).plan,
      limit: requestedLimit(),
      durationMinutes: requestedDuration(),
    } : undefined;
    const { requiresCamp, interruptedAgain } = checkpoint ?? {};
    checkpoint = { blocked, progress, panelAtStop, requiresCamp, interruptedAgain, stoppedSoloPrecheck };
    if (checkpointTab === null) return;
    try {
      const saved = progress && { ...progress, battleMap: progress.battleMap?.name };
      sessionStorage.setItem(checkpointKey, JSON.stringify({
        blocked, progress: saved, panelAtStop, requiresCamp, interruptedAgain, stoppedSoloPrecheck, tab: checkpointTab, path: location.pathname,
      }));
    } catch {
      // 本頁已保有相同紀錄。
    }
  }

  function clearCheckpoint() {
    observedBattleMap = observedBattleDifficulty = null;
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
    if (checkpointTab === null || !battleGuardReadable) return;
    try {
      if (otherBattle || raidWithKnownTeammates || unidentifiedRaidTeammates) sessionStorage.setItem(battleGuardKey, JSON.stringify({
        tab: checkpointTab, path: location.pathname, otherBattle, challengeEnded, raidWithKnownTeammates, unidentifiedRaidTeammates,
      }));
      else sessionStorage.removeItem(battleGuardKey);
    } catch {
      // 本頁仍保留防止一般刷圖接手的狀態。
    }
  }

  function readBattleGuard() {
    const saved = JSON.parse(sessionStorage.getItem(battleGuardKey));
    return saved?.tab === checkpointTab && saved.path === location.pathname ? saved : null;
  }

  function rememberSavedTeammates(saved) {
    if (!saved) return;
    const raid = saved.raidWithKnownTeammates;
    if (Object.hasOwn(soloRaidKinds, raid)) {
      if (raidWithKnownTeammates && raidWithKnownTeammates !== raid) unidentifiedRaidTeammates = true;
      raidWithKnownTeammates ||= raid;
    }
    unidentifiedRaidTeammates ||= saved.unidentifiedRaidTeammates === true;
  }

  function restoreBattleGuard() {
    if (checkpointTab === null) return;
    try {
      const saved = readBattleGuard();
      if (saved) {
        otherBattle = saved.otherBattle !== false;
        challengeEnded = saved.challengeEnded === true;
        rememberSavedTeammates(saved);
      }
    } catch {
      battleGuardReadable = false;
      if (restoreCheckpoint) soloRaidRecoveryRequired = true;
    }
    writeBattleGuard();
  }

  function setRaidWithKnownTeammates(raid) {
    if (raidWithKnownTeammates === raid && (raid || (!unidentifiedRaidTeammates && battleGuardReadable))) return;
    raidWithKnownTeammates = raid;
    if (!raid) {
      unidentifiedRaidTeammates = false;
      battleGuardReadable = true;
    }
    writeBattleGuard();
  }

  function setOtherBattle(guarded) {
    if (otherBattle === guarded) return;
    otherBattle = guarded;
    writeBattleGuard();
  }

  function setChallengeEnded(ended) {
    if (challengeEnded === ended) return;
    challengeEnded = ended;
    writeBattleGuard();
  }

  function visible(element) {
    return Boolean(element?.getClientRects().length && element.checkVisibility({ visibilityProperty: true, opacityProperty: true }));
  }

  function exposed(element) {
    const { left, top, width, height } = element.getBoundingClientRect();
    return width > 0 && height > 0 && element.contains(element.ownerDocument.elementFromPoint(left + width / 2, top + height / 2));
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

  function updateStartControl(minimap, departure) {
    const inBattle = (Boolean(minimap) || visible(raidBattle?.hud)) && !visible(document.querySelector(resultScreenSelector));
    const text = departure ? '開始' : raidBattle?.running ? (raidBattle.cardsOnly ? '自動選卡中' : '自動戰鬥中') :
      settings.raidPlanMode() && (!inBattle || !raidModeAllows()) ? '等待手動進場' :
        (inBattle || settings.challengeBattle() ? '接續本場' : '開始');
    if (start.textContent !== text) start.textContent = text;
  }

  function allowsFocus(config) {
    return !document.hidden && (config.continueWhenUnfocused || document.hasFocus());
  }

  function isBattleScreen(screen) {
    return ['battle', 'cards', 'chest', 'stored-upgrades'].includes(screen.type);
  }

  function canCompactResume(minimap, screen, config) {
    if (document.hidden || checkpoint?.requiresCamp || gamePaused() || futureBattle?.waitingForTeam) return false;
    if (settings.challengeBattle() || raidBattle?.cardsOnly) {
      if (!raidBattle || raidBattle.ended || !visible(raidBattle.hud) || !raidModeAllows() ||
          (settings.raidPlanMode() && !raidBattle.job)) return false;
      const raidConfig = settings.getConfig(raidBattle.job);
      return allowsFocus(raidConfig) && (raidBattle.cardsOnly || readRaidCards(raidConfig, raidBattle.hud).type !== 'unknown');
    }
    if (!minimap || otherBattle) return false;
    config ??= checkpoint?.progress?.config ?? settings.getConfig(gameJob());
    screen ??= readScreen(config, minimap);
    return allowsFocus(config) && isBattleScreen(screen) && (screen.type !== 'cards' ||
      Boolean(screen.chooser && (screen.opening || screen.chest || screen.skillChest || screen.itemsOnly || screen.standardUpgrade)));
  }

  function roomStage(element, allowBareName = false) {
    const text = visibleText(element).replace(/\s*[・‧·]\s*/gu, '・');
    const parts = text.split('・');
    const difficulty = parts.at(-1).replace(/\s*×\s*\d+(?:\.\d+)?$/u, '');
    const stage = parts.length > 1 && rules.difficulties.includes(difficulty) ? parts.slice(0, -1).join('・') :
      (allowBareName || text === shaolinName || rules.cardRaidTitle(text) ? text : '');
    if (!stage || stage === '副本') return '';
    return raidName.test(stage) ? '殘暴炎魔' : stage;
  }

  function challengeKind(title) {
    if (title === shaolinName) return 'shaolin';
    return raidName.test(title ?? '') ? 'zakum' : null;
  }

  const isSpecialRaid = title => Boolean(challengeKind(title) || rules.cardRaidTitle(title));
  // 只用同場的遊戲標題核對普通難度，不能以一般刷圖的面板選項代替。
  function normalRaidName(text) {
    const match = text.match(/^(.+?)\s*[・‧·]\s*普通(?:\s*×\s*1(?:\.0+)?)?$/u);
    return match ? rules.cardRaidTitle(match[1]) : '';
  }
  const normalRaid = banner => normalRaidName(visibleText(banner));
  function soloRaidBanner(text) {
    const raid = rules.cardRaidTitle(text.split(/[・‧·]/u, 1)[0]);
    return Object.hasOwn(soloRaidKinds, raid) && (raid !== zakumRaid || settings.zakumBattle()) ? raid : '';
  }

  function positiveRaidMultiplier(value) {
    const text = clean(value ?? '');
    const match = /^(\d+)(?:\.(\d+))?$/u.exec(text);
    const numeric = Number(text);
    if (!match || !Number.isFinite(numeric) || numeric <= 0) return '';
    const integer = match[1].replace(/^0+(?=\d)/u, '');
    const fraction = match[2]?.replace(/0+$/u, '');
    return fraction ? `${integer}.${fraction}` : integer;
  }

  function readSoloRaidBanner(text, raid) {
    if (!raid) return null;
    if (rules.cardRaidTitle(text) === raid) return { label: '', multiplier: '' };
    const match = /^(.+?)\s*[・‧·]\s*(\S+?)(?:\s*×\s*(\d+(?:\.\d+)?))?$/u.exec(text);
    if (!match || rules.cardRaidTitle(match[1]) !== raid || !rules.difficulties.includes(match[2])) return null;
    const multiplier = positiveRaidMultiplier(match[3]);
    return match[3] && !multiplier ? null : { label: match[2], multiplier };
  }

  const readZakumBanner = text => readSoloRaidBanner(text, zakumRaid);
  function raidDifficultyMatches(text, raid, locked, full = false) {
    const shown = readSoloRaidBanner(text, raid);
    if (!shown) return false;
    if (full) return Boolean(shown.multiplier && shown.label === locked?.label && shown.multiplier === locked?.multiplier);
    return (!shown.label || shown.label === locked?.label) && (!shown.multiplier || shown.multiplier === locked?.multiplier);
  }

  const zakumDifficultyMatches = (text, locked, full) => raidDifficultyMatches(text, zakumRaid, locked, full);
  function otherSoloDifficulty(raid, text, difficulty) {
    if (soloRaidBanner(text) !== raid || rules.cardRaidTitle(text)) return false;
    return difficulty || raid === zakumRaid ? !raidDifficultyMatches(text, raid, difficulty) : normalRaidName(text) !== raid;
  }
  const roomNormalRaid = text => {
    const raid = normalRaidName(text);
    return raid === horntailRaid && !/×\s*1(?:\.0+)?$/u.test(text) ? '' : raid;
  };
  const roomHasTeammates = room => room?.querySelector('.cv-cards [data-who]:not(.me)');
  const soloNoFree = /今天(?:的\s*\d+\s*場已經打完|(?:免費)?場(?:數|次)(?:已經|已)?用完|(?:剩|還可以(?:通關)?)\s*0\s*場)/u;
  const soloAssistOnly = /今天助戰|助戰\s*[（(]沒有獎勵[）)]/u;
  const soloTicketRequired = /(?:買\s*入場券|(?:使用|消耗|需用|用一張).{0,30}入場券)/u;
  const soloQuotaLine = /^(?:(?:今天|今日)\s*)?(?:(?:還可以|可)\s*(?:通關|挑戰)|還可以|剩(?:餘)?|免費場次\s*(?:剩(?:餘)?|還有))\s*\d+\s*場(?:\s*[＋+]\s*入場券\s*\d+)?$/u;
  function soloRaidButton(button) {
    if (visibleText(exactControl(button, ':scope > small:not(.rl)')) !== '一個人挑戰') return false;
    const quota = [...button.querySelectorAll(':scope > small.rl')];
    return quota.length <= 1 && quota.every(node => {
      const text = visibleText(node);
      return [soloQuotaLine, soloNoFree, soloAssistOnly, soloTicketRequired].some(pattern => pattern.test(text));
    });
  }
  const raidRooms = () => [...document.querySelectorAll(raidRoomSelector)].filter(displayed);
  const raidRoomReady = room => room?.matches('[data-phase="room"], [data-phase="search"]');
  const roomSelf = room => exactControl(room, '.cv-cards button.me[data-who]');
  function roomJobName(room) {
    const self = roomSelf(room);
    return self?.dataset.who ? observedJob(exactControl(self, '.pc-tab')) : undefined;
  }
  const raidRoomHeadings = room => [...(room?.querySelectorAll('.cv-top .cv-ttl > b') ?? [])].map(visibleText).filter(Boolean);
  const teamRoomWaiting = heading => heading === '等待隊友' || heading === '配對中';
  function nativeRaidRoomStart(room) {
    if (!raidRoomReady(room)) return null;
    const buttons = [...room.querySelectorAll('button.cv-go[data-act="start"]')].filter(visible);
    const [button] = buttons;
    if (buttons.length !== 1 || button.matches('.wait')) return null;
    // 原生按鈕另有副標及額度。兩者都不屬於動作文字。
    const action = [...button.childNodes].map(node => node.nodeType === Node.TEXT_NODE ? node.textContent :
      node.nodeName === 'SMALL' ? '' : visibleText(node)).join(' ');
    return clean(action) === '出發' ? button : null;
  }
  function soloRoomStart(room) {
    const button = nativeRaidRoomStart(room);
    return soloRaidButton(button) && roomSelf(room)?.dataset.who && roomJobName(room) ? button : null;
  }
  const raidRoomRecruiting = room => raidRoomHeadings(room).some(heading => /組隊房間|招募中/u.test(heading) ||
      (/等待隊友|配對中/u.test(heading) && !(teamRoomWaiting(heading) && soloRoomStart(room)))) ||
    [...(room?.querySelectorAll('button.cv-go[data-act="start"] small') ?? [])].some(small => /等待隊友|組隊挑戰|招募中/u.test(visibleText(small)));
  const soloDifficultyLayers = () => [...document.querySelectorAll('.cv-sheet, .cv-dim')].filter(displayed);
  const foreignSoloRoomLayer = (room, allowed = []) => raidCardLayers().some(layer =>
    !layer.contains(room) && !allowed.some(control => control.contains(layer)));

  function observeSoloRoomEvidence(rooms, loads) {
    if (!rooms.length && !loads.length) return;
    const room = rooms.length === 1 ? rooms[0] : null;
    const load = loads.length === 1 ? loads[0] : null;
    // 同一次房間到讀取即使重繪，也保留先前觀察到的反證。
    if (!soloRoomEvidence || soloRoomEvidence.hud || (room && soloRoomEvidence.room && room !== soloRoomEvidence.room && !loads.length)) {
      soloRoomEvidence = {};
    }
    const evidence = soloRoomEvidence;
    // 讀取頁可能疊在未初始化的房間骨架上。先前已讀到的房間資訊保留，但不採用此時的後景表頭或按鈕。
    const roomView = load ? null : room;
    evidence.room ??= roomView;
    const selected = selectedSoloRaid();
    if (selected && evidence.blocked === soloRaidBlock.party) delete evidence.blocked;
    const entryTarget = raidEntry?.soloEncounter === selected ? raidEntry.targetDifficulty : undefined;
    const preferred = soloSeries?.target ?? entryTarget ?? settings.soloDifficulty();
    evidence.lastSeen = performance.now();
    const roomBanner = exactControl(roomView, '.cv-where .cv-banner > b');
    const loadBanner = exactControl(load, '.cv-lhead .cv-banner > b');
    const roomPlayer = roomSelf(roomView);
    if (rooms.length > 1 || loads.length > 1) evidence.blocked ||= soloRaidBlock.loading;
    if (!selected) {
      const roster = [...(load?.querySelectorAll('.cv-lcards .pc') ?? [])].filter(card =>
        displayed(card) && card.querySelector('.pc-tab, .pc-you'));
      evidence.teammates ||= Boolean(roomHasTeammates(room) || roster.length > 1);
      if (evidence.teammates) evidence.blocked ||= soloRaidBlock.party;
    }
    for (const banner of [roomBanner, loadBanner]) {
      const text = visibleText(banner);
      const raid = rules.cardRaidTitle(text.split(/[・‧·]/u, 1)[0]) || roomStage(banner, banner === loadBanner);
      if (!raid) continue;
      if (evidence.raid && evidence.raid !== raid) evidence.blocked ||= soloRaidBlock.raid;
      evidence.raid ??= raid;
      const target = raid === selected ? preferred : '';
      if (raid === zakumRaid || target) {
        evidence.targetDifficulty ??= target;
        if (soloRaidDifficultyConflicts(evidence, text)) evidence.blocked ||= raidDifficultyBlock(raid, target);
      } else if (otherSoloDifficulty(raid, text)) evidence.blocked ||= soloRaidBlock.difficulty;
    }
    if (!selected && evidence.teammates && Object.hasOwn(soloRaidKinds, evidence.raid)) setRaidWithKnownTeammates(evidence.raid);
    const self = exactControl(load, '.cv-lcards .pc:has(.pc-you)');
    const who = roomPlayer?.dataset.who;
    if (who && evidence.who && evidence.who !== who) evidence.blocked ||= soloRaidBlock.job;
    evidence.who ??= who;
    for (const job of [roomJobName(roomView), observedJob(exactControl(self, '.pc-tab'))]) {
      if (!job) continue;
      if (evidence.job && evidence.job !== job) evidence.blocked ||= soloRaidBlock.job;
      evidence.job ??= job;
    }
  }

  const raidIsCleared = (announcement, dragonProgress) => /^(?:百僧陣全破|挑戰結束|討伐成功)$/u.test(announcement) ||
    (dragonProgress?.activity === 'heads' && dragonProgress.down === 3);

  function soloRoomBlock(room, raid, title, difficulty, target = '') {
    if (!selectedSoloRaid() && (roomHasTeammates(room) || raidRoomRecruiting(room) ||
        (soloRoomEvidence?.room === room && soloRoomEvidence?.teammates))) {
      return soloRaidBlock.party;
    }
    if (target) {
      return difficulty?.label === target && raidDifficultyMatches(title, raid, difficulty, true) ? '' :
        '房間難度或倍率與指定不符。';
    }
    if (raid === zakumRaid) {
      return zakumDifficultyMatches(title, difficulty, true) ? '' : '房間難度或倍率無法核對。';
    }
    return raid && otherSoloDifficulty(raid, title) ? soloRaidBlock.difficulty : '';
  }

  function soloRaidRoomDeparture(expectedEntry, target = settings.soloDifficulty(), readyToDepart = false) {
    const raid = selectedSoloRaid();
    if (!raid || checkpoint?.requiresCamp || document.hidden) return null;
    const rooms = raidRooms();
    const room = rooms[0];
    const button = soloRoomStart(room);
    if (rooms.length !== 1 || !enabled(button) || requestedSoloRaidRooms.has(room) ||
        (raidEntry !== expectedEntry && raidEntry?.room === room && raidEntry.soloEncounter)) return null;
    const who = roomSelf(room)?.dataset.who;
    const job = roomJobName(room);
    const title = visibleText(exactControl(room, '.cv-where .cv-banner > b'));
    const difficulty = target || raid === zakumRaid ? readSoloRaidBanner(title, raid) : null;
    const matches = difficulty ? Boolean(difficulty.multiplier) : !target && raid !== zakumRaid && roomNormalRaid(title) === raid;
    if (!matches || (target && readyToDepart && difficulty.label !== target) ||
        !allowsFocus(settings.getConfig(job))) return null;
    if ((target ? foreignSoloRoomLayer(room) || soloDifficultyLayers().length :
          raidCardLayers().some(layer => !layer.contains(room) && !room.contains(layer))) ||
        [...document.querySelectorAll('.cv-load')].some(displayed) || !exposedCard(button)) return null;
    return { room, button, raid, job, difficulty, who, target };
  }

  function raidModeAllows() {
    if (settings.raidCards()) return Boolean(raidBattle?.cardsOnly && raidBattle.cardRaid);
    const solo = selectedSoloRaid();
    if (solo) return raidBattle?.cardRaid === solo;
    if (isSoloRaidBattle(raidBattle)) return false;
    return raidBattle?.cardsOnly || settings.challengeBattle();
  }

  function takeChallengeEntry(title, fields, now) {
    discardChallenge();
    setOtherBattle(true);
    setChallengeEnded(false);
    const soloMode = selectedSoloRaid();
    const keepSoloStop = checkpoint?.stoppedSoloPrecheck && soloMode && (fields.soloRaid !== soloMode || fields.soloBlocked);
    if (!checkpoint?.requiresCamp && !keepSoloStop) clearCheckpoint();
    if (fields.soloRaid === title && fields.soloRaid && !fields.soloBlocked) {
      setRaidWithKnownTeammates('');
      soloRaidRecoveryRequired = false;
    }
    raidEntry = title ? { title, ...fields, expires: now + raidEntryTtlMs } : null;
  }

  function visibleRaidBoss(hud) {
    const label = visibleText(hud.querySelector('.ih-boss:not([hidden]) .ih-boss-n'));
    const name = label.match(/^(?:(?:最終\s+)?BOSS\s*・\s*)?(.+?)\s+Lv\.\s*[1-9]\d*$/u)?.[1] ?? label;
    if (name === '暴虐炎魔') return 'humanoid';
    if (name === '殘暴炎魔' || name === '殘暴炎魔本體' || name === '炎魔本體') return 'body';
    return raidBossName.test(name) ||
      [...hud.querySelectorAll('.ih-bossx .ih-bx-n')].some(part => raidBossPart.test(visibleText(part))) ? 'altar' : null;
  }

  function rememberRaidDeparture(button, manualStart = false, configured = settings.soloDifficulty()) {
    const room = button?.closest(`${raidRoomSelector}:is([data-phase=room], [data-phase=search])`);
    if (!enabled(button) || !visible(room) || nativeRaidRoomStart(room) !== button) return;
    if (raidEntry?.soloEncounter && raidEntry.room === room) return;
    suspendOrdinaryBattle();
    const banner = exactControl(room, '.cv-where .cv-banner > b');
    const job = roomJobName(room);
    const text = visibleText(banner);
    const soloEncounter = soloRaidBanner(text);
    const targetDifficulty = soloEncounter && selectedSoloRaid() === soloEncounter ? configured : '';
    const difficulty = targetDifficulty || soloEncounter === zakumRaid ? readSoloRaidBanner(text, soloEncounter) : null;
    const selected = Boolean(soloEncounter && selectedSoloRaid() === soloEncounter);
    const teamStart = !selected && /^(?:等待隊友|組隊挑戰)$/u.test(visibleText(exactControl(button, ':scope > small:not(.rl)')));
    const soloBlocked = soloEncounter &&
      (soloRoomBlock(room, soloEncounter, text, difficulty, targetDifficulty) || (teamStart ? soloRaidBlock.party : ''));
    const eligible = selected ? soloRaidRoomDeparture(undefined, configured, true)?.button === button :
      settings.raidCards() && normalRaid(banner) === horntailRaid && job === '拳霸' &&
      room.matches('[data-phase="search"][data-sologo="1"]') && soloRaidButton(button) && !roomHasTeammates(room);
    const soloRaid = eligible ? soloEncounter : '';
    if (soloRaid) soloRoomEvidence = null;
    takeChallengeEntry(soloEncounter || roomStage(banner), { room, job, jobSource: '出發房間本人', soloRaid, soloEncounter, difficulty,
      soloBlocked, manualStart, targetDifficulty }, performance.now());
    if (departingBattleHud === undefined) departingBattleHud = exactControl(document, '#hud .ih') ?? null;
    return raidEntry;
  }

  function readFutureSignals(hud) {
    const notices = [...hud.querySelectorAll('.ix-feed .ix-row:is(.warn,.good) .tx, .ix-ann .ix-ann-in.good > b > span')]
      .map(visibleText).filter(Boolean).map(text => ({ text, event: rules.futureBattleNotice(text) }))
      .filter(({ event }) => event);
    const boss = rules.futureBossLabel(visibleText(hud.querySelector('.ih-boss .ih-boss-n')));
    const banner = hud.querySelector('.ix-ann .ix-ann-in.boss');
    const finale = visibleText(banner?.querySelector(':scope > b > span')) === '最終決戰' &&
      /榮譽殿堂|上級騎士E/u.test(visibleText(banner));
    const pointers = [...hud.querySelectorAll('.ix-cp.ev[title]')].flatMap(pointer => {
      if (!visible(pointer) || visibleText(pointer.querySelector('.ic b')) !== '庫') return [];
      const vault = rules.futureVaults.find(site => pointer.title === `${site.name}寶物庫`);
      return vault ? [{ name: vault.name, stage: 'ready' }] : [];
    });
    return { notices, boss, finale, pointers };
  }

  function updateFutureEvent(state, { name, stage }, now) {
    if (stage === 'cleared') {
      state.finale = { cleared: true };
    } else if (stage === 'finale') {
      if (!state.finale?.cleared) state.finale = { until: now + futureEvidenceMs.finale };
    } else if (stage === 'charging') {
      state.chargeAt = now;
    } else {
      const vault = state.vaults.find(site => site.name === name);
      if (!vault || futureVaultStages.indexOf(stage) < futureVaultStages.indexOf(vault.stage)) return;
      Object.assign(vault, { stage, until: now + (futureEvidenceMs[stage] ?? 0) });
    }
  }

  function probeFutureTerrain(state, now) {
    const { hud } = state;
    const canvas = battleMinimap();
    if (!canvas || !hud.contains(canvas)) return false;
    if (state.probeCanvas === canvas && now - state.probedAt < 900) return false;
    Object.assign(state, { probedAt: now, probeCanvas: canvas });
    const geometry = minimapGeometry(canvas, true);
    if (!geometry?.native) return false;
    try {
      const { width, height, pixelRatio } = geometry;
      const image = canvas.getContext('2d')?.getImageData(0, 0, width, height);
      return Boolean(image && rules.futureMinimapMatches(image, pixelRatio));
    } catch {
      // 畫布暫時不可讀時，維持原有副本保護。
      return false;
    }
  }

  function recognizeFutureBattle(hud, announced, now) {
    if (futureBattle?.hud !== hud) {
      futureBattle = { hud, confirmed: false, firstSeenAt: now, probedAt: -Infinity, seen: new Set(),
        charges: new Map(), vaults: rules.futureVaults.map(site => ({ ...site })) };
    }
    const state = futureBattle;
    // 舊的組隊保護可能還在，等新 HUD 裝好隱藏的通訊與小地圖組隊標記再接手。
    state.waitingForTeam = otherBattle && !state.confirmed && now - state.firstSeenAt < futureTeamSettleMs;
    if (state.waitingForTeam) return false;
    const { notices, boss, finale, pointers } = readFutureSignals(hud);
    state.confirmed ||= Boolean(announced || boss || finale || pointers.length ||
      notices.some(({ event }) => event.name) || probeFutureTerrain(state, now));
    if (!state.confirmed) return false;
    const charges = new Map();
    for (const { text, event } of notices) {
      if (event.stage === 'charging') {
        const count = (charges.get(text) ?? 0) + 1;
        if (count > (state.charges.get(text) ?? 0)) updateFutureEvent(state, event, now);
        charges.set(text, count);
        continue;
      }
      if (state.seen.has(text)) continue;
      state.seen.add(text);
      updateFutureEvent(state, event, now);
    }
    state.charges = charges;
    for (const pointer of pointers) updateFutureEvent(state, pointer, now);
    if (boss) updateFutureEvent(state, boss, now);
    if (finale && !state.finale) updateFutureEvent(state, { stage: 'finale' }, now);
    return true;
  }

  function probeChallengeTerrain(hud, kind, now) {
    const canvas = battleMinimap();
    if (!canvas || !hud.contains(canvas)) return false;
    if (challengeProbe?.hud === hud && challengeProbe.canvas === canvas && challengeProbe.kind === kind && now - challengeProbe.at < 780) {
      return challengeProbe.matches;
    }
    const geometry = minimapGeometry(canvas, kind === 'horntail');
    let matches = false;
    if (geometry?.native) {
      try {
        const context = canvas.getContext('2d');
        if (context) matches = rules.challengeTerrainMatches(kind,
          context.getImageData(0, 0, geometry.width, geometry.height), geometry.pixelRatio);
      } catch (error) {
        if (kind !== 'horntail') throw error;
      }
    }
    challengeProbe = { hud, canvas, kind, at: now, matches };
    return matches;
  }

  const raidTeammatePresent = hud => [...hud.querySelectorAll('.ix-team')].some(visible);
  const waitingForRaidTeammates = () => raidCardLayers().some(layer => visibleText(layer).includes('等待隊友選好技能'));
  const raidPartyControls = hud => ['.ix-comm', '.ix-mini.tap'].filter(selector => hud.querySelector(selector));

  function isPartyHud(hud) {
    return Boolean(hud && ((raidBattle?.hud === hud && raidBattle.party) || raidTeammatePresent(hud) ||
      raidPartyControls(hud).length || (raidEntry?.party && departingBattleHud !== hud)));
  }

  function isCardsOnlyHud(hud) {
    if (raidBattle?.hud === hud && isSoloRaidBattle(raidBattle) && raidBattle.cardRaid === selectedSoloRaid()) return false;
    return Boolean(hud && (cardsOnlyHud === hud || isPartyHud(hud)));
  }

  const fullZakumFirstCue = hint => /^第\s*1\s*關\s*:\s*剩\s*\d+\s*隻\s*增援還有\s*\d+\s*隻$/u.test(clean(hint));

  function readLiveCardRaid(hud, announcement, hint) {
    const bosses = [...hud.querySelectorAll('.ih-boss .ih-boss-n, .ih-bossx .ih-bx-n')].map(visibleText);
    return rules.identifyCardRaid(announcement, hint, bosses);
  }

  function currentCardRaid(hud, liveRaid, intro) {
    if (nonRaidBattle?.hud === hud && nonRaidBattle.ordinary) return '';
    return liveRaid ||
      (raidBattle?.hud === hud && raidBattle.cardRaid) ||
      (!intro && departingBattleHud !== hud ? rules.cardRaidTitle(raidEntry?.title) : '');
  }

  function isSpectating(hud) {
    return [...(hud?.querySelectorAll('.ix-spec') ?? [])].some(displayed);
  }

  const readPinkBeanCue = hud => rules.pinkBeanCue(visibleText(exactControl(hud, '.ih-next')));

  function pinkBeanMovementPhase(cue) {
    if (!cue || cue.controlled || cue.phase === 'transition' ||
        (cue.phase === 'ritual' && cue.remaining === 0) || (cue.phase === 'statues' && cue.down === cue.stage)) return null;
    return cue.phase + (cue.stage ?? cue.wave ?? '');
  }

  function raidScreenOwnsBattle(now) {
    const challengeMode = settings.challengeBattle();
    const cardsMode = settings.raidCards();
    const soloMode = selectedSoloRaid();
    const configured = soloSeries?.target ?? settings.soloDifficulty();
    raidBoundaryStatus = configured ? `進入${soloMode}的單人房後，可按助手「開始」套用「${configured}」。` :
      cardsMode ? cardsWaitingStatus : soloMode === pinkBeanRaid ? pinkBeanWaitingStatus :
      soloMode === horntailRaid ? dragonWaitingStatus : soloMode === zakumRaid ? zakumWaitingStatus :
      challengeMode ? raidWaitingStatus : manualBattleStatus;
    const rooms = raidRooms();
    const room = rooms.length === 1 ? rooms[0] : null;
    const loads = [...document.querySelectorAll('.cv-load')].filter(displayed);
    const hud = document.querySelector('#hud .ih');
    const inBattle = visible(hud);
    if (raidEntry?.soloBlocked === soloRaidBlock.party && soloMode) raidEntry.soloBlocked = '';
    if (raidEntry && now >= raidEntry.expires) {
      if (raidEntry.soloBlocked || raidEntry.jobConflict || raidEntry.soloStopped) {
        Object.assign(raidEntry, { soloRaid: '', job: undefined, manualStart: false });
      } else raidEntry = null;
    }
    if (rooms.length || loads.length) {
      observeSoloRoomEvidence(rooms, loads);
      futureBattle = null;
      // 房間可能短暫蓋住上一場 HUD，換場時不能用舊的首領或關卡文字接手。
      if (departingBattleHud === undefined) departingBattleHud = raidBattle?.hud ?? (inBattle ? hud : null);
      if ((raidBattle?.cardsOnly || (!inBattle && (!otherBattle || raidBattle))) && !checkpoint?.requiresCamp &&
          !checkpoint?.stoppedSoloPrecheck) clearCheckpoint();
      discardChallenge();
      soloRaidEvidence = null;
      cardsOnlyHud = null;
      setOtherBattle(true);
      setChallengeEnded(false);
      const roomBanner = exactControl(room, '.cv-where .cv-banner > b');
      const roomTitle = roomStage(roomBanner);
      const roomText = visibleText(roomBanner);
      const roomSolo = soloRaidBanner(roomText);
      const roomJob = roomJobName(room);
      const verified = raidEntry?.soloRaid;
      const lockedDifficulty = raidEntry?.difficulty;
      const entryTarget = raidEntry?.targetDifficulty;
      const roomJobChanged = roomJob && raidEntry?.job && roomJob !== raidEntry.job;
      const dragonRoom = raidEntry?.soloEncounter === horntailRaid;
      const roomJobConflict = dragonRoom && roomJobChanged ?
        namedRaidJobConflict(raidEntry.jobSource ?? '出發紀錄本人', raidEntry.job, '目前房間本人', [roomJob]) : '';
      const roomSoloBlocked = (room && soloRoomBlock(room, roomSolo, roomText, lockedDifficulty, entryTarget)) ||
        (!dragonRoom && roomJobChanged ? soloRaidBlock.job : '');
      const roomMatches = entryTarget || verified === zakumRaid ? raidDifficultyMatches(roomText, verified, lockedDifficulty, true) :
        normalRaid(roomBanner) === verified;
      const contradictsSolo = (verified !== soloMode && !(cardsMode && verified === horntailRaid)) ||
        (roomText && !roomMatches) || (!soloMode && roomHasTeammates(room)) ||
        (roomJob && roomJob !== raidEntry?.job);
      const [load] = loads;
      if (verified === soloMode && soloMode && loads.length === 1 && !visible(load)) {
        raidBoundaryStatus = soloSeriesEntryStatus;
        return true;
      }
      if (loads.length > 1 || visible(load)) {
        const banner = loads.length === 1 && exactControl(load, '.cv-lhead .cv-banner > b');
        const title = banner ? roomStage(banner, true) : '';
        const previous = raidEntry;
        const previousJob = previous?.title === title && previous.room === room ? previous.job : undefined;
        const selfCards = loads.length === 1 ? load.querySelectorAll('.cv-lcards .pc:has(.pc-you)') : [];
        const selfCard = selfCards.length === 1 ? selfCards[0] : null;
        const roster = loads.length === 1 ? [...load.querySelectorAll('.cv-lcards .pc')] : [];
        const loadRoot = loads.length === 1 && load.matches('.crm.crm-loadroot > .crm-st > .cv-load')
          ? load.closest('.crm.crm-loadroot') : null;
        const strictRoster = Boolean(soloRaidBanner(title || previous?.title || ''));
        const sameRoster = previous?.load === load || (loadRoot && previous?.loadRoot === loadRoot);
        const sameSolo = previous?.soloEncounter && (room ? previous.room === room : !rooms.length);
        const loadText = visibleText(banner);
        const loadSolo = soloRaidBanner(loadText) || (!title && sameSolo ? previous.soloEncounter : '');
        const otherLoad = sameSolo && title && loadSolo !== previous.soloEncounter;
        const party = !soloMode && Boolean((previous?.party && sameRoster) || (strictRoster && roster.length > 1) ||
          (displayed(selfCard) && roster.some(card => card !== selfCard && displayed(card))));
        if (party && Object.hasOwn(soloRaidKinds, loadSolo)) setRaidWithKnownTeammates(loadSolo);
        const selfJob = observedJob(exactControl(selfCard, '.pc-tab'));
        // 原生讀取層可取代房間，內容也會重繪。只在同一次可信出發後綁定外層。
        const sameDeparture = room && room === previous?.room && (!previous.load || previous.load === load);
        const sameLoad = !rooms.length && load && load === previous?.load;
        const nativeLoad = loadRoot || previous?.loadRoot;
        const loadMatches = entryTarget || verified === zakumRaid ? raidDifficultyMatches(loadText, verified, lockedDifficulty) :
          normalRaid(banner) === verified || Boolean(soloMode && rules.cardRaidTitle(loadText) === verified);
        const nativeContext = loadRoot && (previous?.loadRoot ? previous.loadRoot === loadRoot : !previous?.load) &&
          (!rooms.length || room === previous?.room);
        if (verified === soloMode && soloMode && nativeContext && !contradictsSolo && selfCards.length <= 1 &&
            (!loadText || loadMatches) && (!selfJob || selfJob === previous?.job) && (!loadText || !selfJob)) {
          // 淡入時可能先顯示容器，再補上副本名和本人資料。
          raidBoundaryStatus = soloSeriesEntryStatus;
          return true;
        }
        const sameNativeLoad = nativeContext && loadMatches && selfJob === previous?.job &&
          (soloMode ? Boolean(selfJob) : roster.length === 1 && roster[0] === selfCard);
        const soloRaid = verified && (nativeLoad ? sameNativeLoad : sameDeparture || sameLoad) &&
          loads.length === 1 && !contradictsSolo &&
          !party && (!(entryTarget || verified === zakumRaid ? loadText : title) || loadMatches) && (!selfJob || selfJob === previous.job) &&
          (soloMode ? selfCards.length <= 1 : !roster.length || roster.every(card => card === selfCard)) ? verified : '';
        const loadJobChanged = sameSolo && selfJob && previous.job && selfJob !== previous.job;
        const dragonLoad = loadSolo === horntailRaid || previous?.soloEncounter === horntailRaid;
        const loadJobConflict = dragonLoad && loadJobChanged ?
          namedRaidJobConflict(previous.jobSource ?? '出發紀錄本人', previous.job, '目前讀取畫面本人', [selfJob]) : '';
        const jobConflict = sameSolo && (previous.jobConflict || roomJobConflict || loadJobConflict);
        const previouslyBlocked = sameSolo && (previous.soloBlocked || roomSoloBlocked ||
          (loads.length !== 1 || selfCards.length > 1 ? soloRaidBlock.loading : '') || (!dragonLoad && loadJobChanged ? soloRaidBlock.job : ''));
        const soloBlocked = otherLoad ? soloRaidBlock.raid : loadSolo &&
          ((party ? soloRaidBlock.party : '') || (otherSoloDifficulty(loadSolo, loadText, lockedDifficulty) ?
            (entryTarget || loadSolo === zakumRaid ? '讀取難度或倍率不符，單人場次已停止。' : soloRaidBlock.difficulty) : '') || previouslyBlocked);
        raidEntry = title || party || soloRaid || loadSolo ? {
          title: loadSolo || (soloRaid && !title ? previous.title : title),
          room: soloRaid || sameSolo ? previous.room : room,
          load, loadRoot, party, expires: sameSolo ? previous.expires : now + raidEntryTtlMs,
          soloRaid: soloBlocked || jobConflict ? '' : soloRaid,
          job: otherLoad ? undefined : selfJob ?? (soloRaid ? previous.job : previousJob ?? roomJob),
          jobSource: selfJob ? '讀取畫面本人' : previousJob || soloRaid ? previous.jobSource : '房間本人',
          jobConflict,
          soloEncounter: otherLoad ? previous.soloEncounter : loadSolo,
          soloBlocked,
          difficulty: sameSolo ? lockedDifficulty : undefined,
          targetDifficulty: sameSolo ? entryTarget : undefined,
          soloStopped: sameSolo && previous.soloStopped,
          manualStart: Boolean(soloRaid && previous.manualStart),
          seriesRound: sameSolo ? previous.seriesRound : undefined,
        } : null;
      } else if (!load || raidEntry?.load !== load) {
        if (roomTitle && !isSpecialRaid(roomTitle)) raidEntry = { title: roomTitle, room, expires: now + raidEntryTtlMs };
        else if (raidEntry?.room !== room ||
            (isSpecialRaid(raidEntry?.title) && raidEntry.title !== (roomSolo || roomTitle) && (roomTitle || !verified))) raidEntry = null;
        else if (raidEntry?.soloEncounter) {
          raidEntry.soloBlocked ||= roomSoloBlocked;
          raidEntry.jobConflict ||= roomJobConflict;
          if (verified && (contradictsSolo || raidEntry.soloBlocked || raidEntry.jobConflict)) raidEntry.soloRaid = '';
        } else if (verified && contradictsSolo) raidEntry.soloRaid = '';
      }
      const soloRoomSelection = configured || soloMode === zakumRaid ? Boolean(readSoloRaidBanner(roomText, soloMode)?.multiplier) :
        roomNormalRaid(roomText) === soloMode;
      const roomAccessBlock = soloMode && soloRoomSelection && soloRaidButton(nativeRaidRoomStart(room))
        ? readSoloSeriesAccess(room).block : '';
      const offer = soloRaidRoomDeparture(undefined, configured);
      if (loads.length && isSpecialRaid(raidEntry?.title)) raidBoundaryStatus = '特殊副本正在讀取，等待本人戰鬥畫面。';
      else if (loads.length && challengeMode) raidBoundaryStatus = '副本讀取中，等待進入戰鬥。';
      else if (roomAccessBlock) raidBoundaryStatus = roomAccessBlock;
      else if (offer) raidBoundaryStatus = configured && offer.difficulty.label !== configured
        ? `按助手「開始」，核對並切到「${configured}」後出發。` : '按助手「開始」，將代按遊戲「出發」。';
      else if (soloMode && raidRoomReady(room) && isSpecialRaid(roomTitle) && !soloRaidButton(nativeRaidRoomStart(room))) {
        raidBoundaryStatus = '此房沒有可用的「一個人挑戰」，請自行按遊戲「出發」。';
      }
      else if (configured && room && isSpecialRaid(roomTitle)) raidBoundaryStatus = '請核對單人房間、本人職業及可用的出發按鈕。';
      else if (soloMode === zakumRaid && room) {
        raidBoundaryStatus = soloSeriesRoomBlock({ raid: zakumRaid, job: roomJob, difficulty: readZakumBanner(roomText) }, room) ||
          zakumWaitingStatus;
      } else if (isSpecialRaid(roomTitle)) raidBoundaryStatus = '已辨識特殊副本房間，請在遊戲手動出發。';
      return true;
    }

    const result = document.querySelector(resultScreenSelector);
    const announcement = visibleText(hud?.querySelector('.ix-ann .ix-ann-in > b > span'));
    const intro = visibleText(hud?.querySelector('.ix-ann .ix-ann-in.intro > b > span'));
    const announcedMap = intro && battleIntroMap();
    const introKind = challengeKind(intro);
    const introCardRaid = rules.cardRaidTitle(intro) || soloRaidBanner(intro);
    const entryCardRaid = rules.cardRaidTitle(raidEntry?.title);
    if (entryCardRaid && (announcedMap || introKind === 'shaolin' || (introCardRaid && introCardRaid !== entryCardRaid))) {
      // 新副本的明確片頭會取代舊讀取頁的關卡、職業與組隊資訊。
      if ((raidEntry.soloBlocked || raidEntry.jobConflict) && introCardRaid === raidEntry.soloEncounter) {
        Object.assign(raidEntry, { title: introCardRaid, job: undefined, soloRaid: '' });
      } else raidEntry = null;
    }
    const challengeText = visibleText(hud?.querySelector('.ix-chal .m b'));
    const challengeWave = rules.shaolinWave(challengeText);
    const reward = [...document.querySelectorAll('#modal .rc-win')].some(displayed);
    if (inBattle && soloMode === horntailRaid && raidBattle?.hud === hud && raidBattle.dragonCore) sameDragonBattle(raidBattle, true);
    const partyHud = !soloMode && inBattle && isPartyHud(hud);
    const eligibleHud = inBattle && !announcedMap && introKind !== 'shaolin';
    const hint = eligibleHud ? visibleText(hud.querySelector('.ih-next')) : '';
    const liveRaid = eligibleHud ? readLiveCardRaid(hud, announcement, hint) : '';
    const wantsPrecheck = Boolean(soloMode);
    const precheckAnnouncement = wantsPrecheck && soloRaidBanner(announcement);
    const firstZakum = eligibleHud && soloMode === zakumRaid && !liveRaid && fullZakumFirstCue(hint) &&
      probeChallengeTerrain(hud, 'zakum', now) ? zakumRaid : '';
    const detected = eligibleHud ? introCardRaid || precheckAnnouncement || currentCardRaid(hud, liveRaid || firstZakum, intro) : '';
    // 舊模式仍使用原有的炎魔辨識與專用走位。
    const cardRaid = detected === zakumRaid && !cardsMode && soloMode !== zakumRaid ? '' : detected;
    const wasWalkingSolo = isSoloRaidBattle(raidBattle) && raidBattle.hud === hud;
    if (inBattle && soloRaidEvidence?.hud === hud && contradictoryRaidIntro(hud, soloRaidEvidence.raid)) {
      soloRaidEvidence.blocked ||= soloRaidBlock.raid;
    }
    const soloEntry = raidEntry?.soloEncounter && raidEntry.soloEncounter === cardRaid && departingBattleHud !== hud ? raidEntry : null;
    const usePrecheck = wantsPrecheck && soloMode === cardRaid && !soloEntry?.soloRaid && (!wasWalkingSolo || raidBattle.prechecked);
    if (inBattle && departingBattleHud !== hud && soloRoomEvidence) soloRoomEvidence.hud ??= hud;
    const soloIdentity = Object.hasOwn(soloRaidKinds, cardRaid) && (cardRaid !== zakumRaid || soloMode === zakumRaid) && departingBattleHud !== hud
      ? observeSoloRaidEvidence(hud, cardRaid, soloEntry, intro || announcement) : null;
    const prechecked = usePrecheck && soloIdentity && soloRaidPrecheck(hud, cardRaid, soloIdentity, now);
    const soloJob = wasWalkingSolo && raidBattle.cardRaid === cardRaid && !raidBattle.prechecked ? raidBattle.job :
      soloEntry?.soloRaid ? soloEntry.job : prechecked?.job;
    const walkSolo = soloMode && soloMode === cardRaid && soloIdentity && soloJob && !soloRaidBlockReason() &&
      (soloMode === horntailRaid ? dragonJobUsable(soloIdentity, soloJob) : !soloIdentity.job || soloIdentity.job === soloJob);
    const cardsOnly = cardsMode ? Boolean(cardRaid) : soloMode ? cardRaid === soloMode && !walkSolo :
      Boolean(partyHud || cardRaid);
    const raidResult = displayed(result) && (challengeMode || raidBattle || raidEntry || otherBattle || cardsOnly ||
      result.querySelector('[data-act="lobby"], .tmr') ||
      isSpecialRaid(visibleText(result.querySelector('.ttl > i'))));
    const spectator = isSpectating(hud);
    const dragonProgress = cardRaid === horntailRaid && rules.horntailCue(hint);
    const cleared = challengeWave === 'cleared' || raidIsCleared(announcement, dragonProgress);
    if (reward || raidResult || spectator ||
        (cleared && (cardsOnly || challengeMode || raidBattle || challengeWave || announcement === '百僧陣全破'))) {
      minimapZoomByHud.delete(hud);
      futureBattle = null;
      const message = spectator ? '觀戰中，本場自動戰鬥已停止。' : raidEndedStatus;
      discardChallenge();
      raidEntry = null;
      soloRoomEvidence = null;
      soloRaidEvidence = null;
      if (reward || raidResult || cleared) {
        setRaidWithKnownTeammates('');
      }
      raidBattle = { hud, ended: true, message };
      raidBoundaryStatus = message;
      setOtherBattle(true);
      setChallengeEnded(true);
      return true;
    }
    if (!inBattle) {
      futureBattle = null;
      if (presetCampHud() && !battleOverlayPresent()) {
        if (raidEntry?.soloEncounter && now < raidEntry.expires) {
          raidBoundaryStatus = raidEntry.soloStopped ? raidStoppedStatus : `${raidEntry.soloEncounter}正在讀取，等待本人戰鬥畫面。`;
          return true;
        }
        if (wantsPrecheck && soloRoomEvidence?.blocked && !soloRoomEvidence.hud && now - soloRoomEvidence.lastSeen < raidEntryTtlMs) {
          raidBoundaryStatus = soloRoomEvidence.blocked;
          return true;
        }
        // 重載可能先顯示營地，同一場接著重建時仍需保留停止紀錄。
        if ((raidBattle || otherBattle) && !checkpoint?.requiresCamp && !checkpoint?.stoppedSoloPrecheck) clearCheckpoint();
        if (otherBattle && !challengeMode) report(idleStatus);
        discardChallenge();
        if (!raidEntry?.soloBlocked && !raidEntry?.jobConflict && !raidEntry?.soloStopped) raidEntry = null;
        nonRaidBattle = challengeProbe = null;
        soloRoomEvidence = null;
        soloRaidEvidence = null;
        cardsOnlyHud = null;
        departingBattleHud = undefined;
        setChallengeEnded(false);
        setOtherBattle(false);
      } else pauseChallengeMovement();
      if (raidBattle?.message) raidBoundaryStatus = raidBattle.message;
      return otherBattle;
    }
    if (challengeEnded && cardsOnlyHud && cardsOnlyHud !== hud) {
      cardsOnlyHud = null;
      setChallengeEnded(false);
      if (!checkpoint?.requiresCamp && !checkpoint?.stoppedSoloPrecheck) clearCheckpoint();
    }
    if (departingBattleHud === hud || challengeEnded) {
      if (challengeEnded) raidBoundaryStatus = raidBattle?.message ?? raidEndedStatus;
      return true;
    }
    departingBattleHud = undefined;
    if (raidBattle && raidBattle.hud !== hud) {
      if (raidBattle.cardsOnly && !checkpoint?.requiresCamp && !checkpoint?.stoppedSoloPrecheck) clearCheckpoint();
      discardChallenge();
    }
    if (cardsOnly) {
      if (wasWalkingSolo) {
        if (raidBattle.prechecked && !raidBattle.stopped) stopRaid(soloRaidBlockReason() || raidStoppedStatus);
        downgradeSoloRaidWalking();
      } else if (!raidBattle?.cardsOnly || (raidBattle.cardRaid && cardRaid && raidBattle.cardRaid !== cardRaid)) {
        const previous = run ?? suspended ?? raidBattle?.cards;
        const pending = previous?.pending;
        deferCardRemoval(previous);
        const manualChoice = previous?.manualChoice?.requireManual ? previous.manualChoice :
          pending?.chooser && displayed(pending.chooser) ? { key: pending.key, requireManual: true } : null;
        discardChallenge();
        raidBattle = { hud, cardsOnly: true, soloDragon: raidEntry?.soloRaid === horntailRaid,
          stopped: Boolean(checkpoint?.blocked || soloEntry?.soloStopped) };
        if (manualChoice) raidBattle.cards = { nextAt: 0, openingPicked: new Set(), manualChoice };
      }
      cardsOnlyHud = hud;
      raidBattle.party = partyHud;
      raidBattle.cardRaid = cardRaid;
      if (soloMode === horntailRaid && !raidBattle.dragonSeen) {
        const core = raidBattle.dragonCore ??= readDragonHudCore(hud);
        const strongLiveRaid = introCardRaid === horntailRaid || (liveRaid === horntailRaid &&
          (dragonProgress?.exit !== 'next' || readLiveCardRaid(hud, announcement, '') === horntailRaid ||
            probeChallengeTerrain(hud, 'horntail', now)));
        raidBattle.dragonSeen = Boolean((core.progress || core.canvas) && strongLiveRaid);
      }
      if (cardsMode || soloMode) {
        const entryJob = rules.cardRaidTitle(raidEntry?.title) === cardRaid ? raidEntry?.job : undefined;
        const identity = soloIdentity ?? readRaidIdentity(hud, entryJob ?? raidBattle.observedJob);
        const dragon = soloMode === horntailRaid;
        raidBattle.jobConflict = dragon ? identity.conflict : raidBattle.jobConflict || identity.conflict;
        raidBattle.observedJob = identity.job;
        const manualJob = !raidBattle.jobConflict && (!dragon || dragonJobUsable(identity, raidBattle.manualJob))
          ? raidBattle.manualJob : undefined;
        raidBattle.job = identity.job ?? manualJob;
      } else {
        const job = gameJob() ?? raidEntry?.job;
        if (job) raidBattle.job = raidBattle.observedJob = job;
      }
      if (raidBattle.soloDragon && (!cardsMode || partyHud || cardRaid !== horntailRaid ||
          soloRaidBlockReason() || raidBattle.job !== '拳霸' || contradictsJob('拳霸'))) raidBattle.soloDragon = false;
      raidEntry = nonRaidBattle = futureBattle = null;
      observedBattleMap = observedBattleDifficulty = null;
      setOtherBattle(true);
      suspendOrdinaryBattle();
      const soloBlock = soloMode && soloRaidBlockReason();
      const confirmationHint = soloBlock ? `${soloBlock}按「接續本場」啟用自動選卡。` : '';
      raidBoundaryStatus = confirmationHint || (
        soloMode === horntailRaid ? `${dragonCardsOnlyReason()}按「接續本場」啟用自動選卡。` :
        soloMode === zakumRaid ? `${zakumUnverifiedStatus}按「接續本場」啟用自動選卡。` :
          soloMode ? '等待核對本場職業、關卡和小地圖，請自行走位。按「接續本場」啟用自動選卡。' :
        partyHud ? partyReadyStatus : `已辨識${cardRaid}。按「接續本場」啟用自動選卡。`);
      return true;
    }
    if (walkSolo) {
      const upgradingActiveCards = raidBattle?.running && raidBattle.cardsOnly;
      raidBattle ??= { hud, stopped: Boolean(checkpoint?.blocked || soloEntry?.soloStopped),
        startRequested: soloEntry?.manualStart, seriesRound: soloEntry?.seriesRound };
      if (raidBattle.kind !== soloRaidKinds[cardRaid]) {
        Object.assign(raidBattle, { kind: soloRaidKinds[cardRaid], cardRaid, job: soloJob, observedJob: soloIdentity.job,
          cardsOnly: false, party: false, prechecked });
        if (raidBattle.running) watchChallengeHud(hud);
      }
      if (cardRaid === pinkBeanRaid) {
        const cue = readPinkBeanCue(hud);
        const phase = pinkBeanMovementPhase(cue);
        const down = cue?.down ?? null;
        if (raidBattle.phase !== phase || raidBattle.progressCue !== down) pauseChallengeMovement();
        Object.assign(raidBattle, { cue, phase, progressCue: down });
      } else if (cardRaid === zakumRaid) {
        const boss = visibleRaidBoss(hud);
        updateZakumPhase(raidBattle, rules.zakumWave(hint, announcement, boss), hint, announcement, boss);
      } else Object.assign(raidBattle, { phase: 'horntail', soloDragon: true, dragonCore: raidBattle.dragonCore ?? readDragonHudCore(hud) });
      raidEntry = nonRaidBattle = futureBattle = cardsOnlyHud = null;
      observedBattleMap = observedBattleDifficulty = null;
      setOtherBattle(true);
      if (upgradingActiveCards) updateControls();
      return true;
    }
    if (cardsMode || soloMode) {
      if (wasWalkingSolo && raidBattle.prechecked && !raidBattle.stopped) stopRaid(soloRaidBlockReason() || soloRaidBlock.raid);
      discardChallenge();
      cardsOnlyHud = null;
      setOtherBattle(true);
      return true;
    }
    cardsOnlyHud = null;
    if (nonRaidBattle?.hud !== hud) nonRaidBattle = null;

    const wave = visibleText(hud.querySelector('.ih-next'));
    const raidBoss = visibleRaidBoss(hud);
    const raidPhase = rules.zakumWave(wave, announcement, raidBoss);
    const raidIdentity = Boolean(raidBoss || ['totems', 'gate2', 'gate3', 'humanoid'].includes(raidPhase) ||
      /^(?:炎魔甦醒了|炎魔本體)$/u.test(announcement));
    const raidMarker = raidIdentity || ['first', 'second', 'gate1'].includes(raidPhase);
    const challengeLabel = introKind || challengeKind(announcement);
    const liveKind = challengeLabel || (['first', 'second', 'boss'].includes(challengeWave) ||
      announcement === '武林妖僧' ? 'shaolin' : raidIdentity ? 'zakum' : null);
    const entryKind = challengeKind(raidEntry?.title);
    // 通用的第一、二關進度只提供預防性限制。必須另辨識地形，才可在中途首次接手。
    const challengeCount = exactControl(hud, '.ix-chal .m i');
    const preparingShaolin = challengeWave === 'prepare' &&
      visibleText(exactControl(hud, '.ix-chal .m b')) === '準備' &&
      /^\+\d+$/u.test(visibleText(exactControl(hud, '.ix-chal .g b'))) &&
      (challengeCount?.textContent === '' || /^場上\s+\d+$/u.test(visibleText(challengeCount)));
    const terrainKind = !intro && !liveKind && !entryKind && !raidBattle &&
      (preparingShaolin && probeChallengeTerrain(hud, 'shaolin', now) ? 'shaolin' :
        raidMarker && probeChallengeTerrain(hud, 'zakum', now) ? 'zakum' : null);
    const kind = liveKind || (!intro ? entryKind || terrainKind || raidBattle?.kind : null);
    const priorOrdinaryMap = observedBattleMap === futureMap ? null : observedBattleMap;
    const knownMap = announcedMap || nonRaidBattle?.map || priorOrdinaryMap;
    const canConfirmFuture = !challengeMode && !raidMarker && !kind && !raidBattle && !raidEntry && !checkpoint?.requiresCamp &&
      (intro ? announcedMap === futureMap : (!nonRaidBattle || nonRaidBattle.ordinary) && (!knownMap || knownMap === futureMap));
    if (!canConfirmFuture) futureBattle = null;
    const confirmedFuture = canConfirmFuture && recognizeFutureBattle(hud, knownMap === futureMap, now);
    if (futureBattle?.waitingForTeam) {
      raidBoundaryStatus = futureTeamCheckStatus;
      return true;
    }
    const ordinaryMap = !raidMarker && !kind && !raidBattle && ((confirmedFuture && futureMap) || priorOrdinaryMap);
    if ((intro && !challengeLabel) || ordinaryMap) {
      nonRaidBattle = { hud, confirmedMap: true, ordinary: Boolean(announcedMap || ordinaryMap), map: announcedMap || ordinaryMap };
    } else if (!nonRaidBattle && raidEntry && !entryKind) {
      nonRaidBattle = { hud, confirmedMap: false, ordinary: false };
    }
    // 直接看到炎魔首領等線索可以取代上一個讀取畫面的標題，已確認的地圖片頭則保留到離場。
    if (nonRaidBattle && (nonRaidBattle.confirmedMap || !kind)) {
      const wasChallenge = Boolean(raidBattle);
      raidEntry = null;
      discardChallenge();
      const guarded = Boolean(raidMarker || !nonRaidBattle.ordinary || wasChallenge || kind);
      if (otherBattle && !guarded && !checkpoint?.progress && !checkpoint?.requiresCamp &&
          (!confirmedFuture || !checkpoint?.blocked)) clearCheckpoint();
      if (confirmedFuture && status.textContent === futureTeamCheckStatus) report('已確認單人未來之門，可按「接續本場」。');
      setOtherBattle(guarded);
      if (wasChallenge) setChallengeEnded(true);
      if (challengeMode) raidBoundaryStatus = '目前為其他副本，等待少林寺或炎魔。';
      return otherBattle;
    }
    nonRaidBattle = null;
    if (kind) {
      if (raidBattle && raidBattle.kind !== kind) {
        discardChallenge();
        setOtherBattle(true);
        setChallengeEnded(true);
        return true;
      }
      const job = gameJob() ?? (entryKind === kind ? raidEntry?.job : undefined);
      raidBattle ??= { hud, kind, stopped: Boolean(checkpoint?.blocked) };
      if (job) raidBattle.job = job;
      if (kind === 'zakum') updateZakumPhase(raidBattle, raidPhase, wave, announcement, raidBoss);
      else {
        raidBattle.phase = challengeWave ?? (announcement === '武林妖僧' ? 'boss' : null);
        raidBattle.progressCue = rules.challengeProgress(kind, challengeText);
      }
      raidEntry = null;
      setOtherBattle(true);
    }
    if (/^(?:第\s*[1-3]\s*關|封印圖騰|門開了)/u.test(wave)) setOtherBattle(true);
    if (raidBattle && !challengeMode) raidBoundaryStatus = raidEnableStatus;
    else if (otherBattle && !raidBattle && !challengeMode) raidBoundaryStatus = '等待辨識副本與可選的技能牌，請手動操作目前畫面。';
    return otherBattle;
  }

  function updateZakumPhase(battle, phase, hint, announcement, boss) {
    if (phase && battle.zakumNorth && battle.zakumNorth.phase !== phase) battle.zakumNorth = null;
    battle.phase = phase;
    battle.progressCue = rules.challengeProgress('zakum', hint);
    battle.bodyCue = phase === 'altar' && (announcement === '炎魔本體' || boss === 'body');
    const lava = announcement === '熔岩上漲';
    if (lava && !battle.lavaAnnounced) {
      battle.lavaRemaining = 9700;
      if (settings.zakumBattle() && battle.cardRaid === zakumRaid && battle.running) {
        hold([]);
        if (battle.motion) Object.assign(battle.motion, { progress: null, zakumRecordedStand: null, stalled: null, attempts: 0, blockedUntil: 0 });
      }
    }
    battle.lavaAnnounced = lava;
    if (phase === 'humanoid') battle.lavaRemaining = 0;
  }

  function battleIntroMap() {
    const intro = document.querySelector('#hud .ih .ix-ann .ix-ann-in.intro > b > span');
    if (!visible(intro)) return null;
    const name = clean(intro.innerText);
    return rules.maps.find(map => [map.name, map.alias].filter(Boolean).some(title =>
      clean(title).replace(/\s/gu, '') === name.replace(/\s/gu, ''))) ?? null;
  }

  function gameJob() {
    return observedJob(exactControl(document, '#hud .oh-status > .jb'));
  }

  function contradictsJob(expected) {
    const jobs = [...document.querySelectorAll('#hud .oh-status > .jb')].map(visibleText).filter(Boolean);
    return jobs.length > 1 || (jobs.length === 1 && jobs[0] !== expected);
  }

  function observedJob(element) {
    const name = visibleText(element);
    return rules.jobs.includes(name) ? name : undefined;
  }

  function raidJobSources(hud) {
    const labels = [...document.querySelectorAll('#hud .oh-status > .jb')].map(visibleText).filter(Boolean);
    const icons = [...hud.querySelectorAll('.ih-skills .ih-slot:not(.passive) img.ih-ico[alt]')].filter(visible);
    const damage = [...hud.querySelectorAll('.ix-dmg > .ls:not(.tms) > .r > span:first-child')].map(visibleText);
    return { labels, activeJobs: rules.raidSkillJobs(icons.map(icon => icon.alt)), damageJobs: rules.raidSkillJobs(damage) };
  }

  function readRaidIdentity(hud, knownJob) {
    const { labels, activeJobs, damageJobs } = raidJobSources(hud);
    const direct = labels.length === 1 && rules.jobs.includes(labels[0]) ? labels[0] : undefined;
    const invalidLabels = labels.length > 0 && !direct;
    const skillJobs = [...new Set([...activeJobs, ...damageJobs])];
    const namedJob = direct ?? knownJob;
    const conflict = invalidLabels || Boolean(direct && knownJob && direct !== knownJob) || skillJobs.length > 1 ||
      Boolean(namedJob && skillJobs.some(job => job !== namedJob));
    return { direct, activeJobs, conflict, job: invalidLabels ? undefined : namedJob ?? (skillJobs.length === 1 ? skillJobs[0] : undefined) };
  }

  const jobNames = jobs => jobs.map(job => `「${job}」`).join('、');
  const namedRaidJobConflict = (source, job, nextSource, nextJobs) =>
    `本場職業資訊矛盾。${source}顯示「${job}」，${nextSource}顯示${jobNames(nextJobs)}。請自行走位。`;

  function readDragonIdentity(hud, evidence) {
    const { labels, activeJobs, damageJobs } = raidJobSources(hud);
    const direct = labels.length === 1 && rules.jobs.includes(labels[0]) ? labels[0] : undefined;
    const entrySource = evidence.entryJobSource ?? '出發房間本人';
    let conflict = evidence.entryJobConflict;
    if (!conflict && labels.length && !direct) {
      conflict = `戰鬥職業欄顯示${jobNames(labels)}，目前無法確認本人職業。請自行走位。`;
    }
    if (!conflict && evidence.entryJob && direct && direct !== evidence.entryJob) {
      conflict = namedRaidJobConflict(entrySource, evidence.entryJob, '戰鬥職業欄', [direct]);
    }
    if (direct && !conflict) evidence.displayedJob = direct;
    const knownJob = direct ?? evidence.entryJob;
    const knownSource = direct ? '戰鬥職業欄' : entrySource;
    if (!conflict && knownJob && activeJobs.length && !activeJobs.includes(knownJob)) {
      conflict = namedRaidJobConflict(knownSource, knownJob, '本場主動技能對應職業', activeJobs);
    }
    if (knownJob || activeJobs.length) {
      return { direct, job: knownJob ?? (activeJobs.length === 1 ? activeJobs[0] : undefined), conflict, activeJobs, damageJobs };
    }
    // 傷害排行保留曾用技能，只有沒有房間、讀取、明文或主動技能時才用於推測配法。
    const damageJob = !evidence.displayedJob && damageJobs.length === 1 ? damageJobs[0] : undefined;
    return { job: evidence.displayedJob ?? damageJob, conflict, activeJobs, damageJobs, fromDamage: Boolean(damageJob) };
  }

  function dragonJobUsable(identity, expectedJob) {
    if (!identity || identity.conflict) return false;
    if (identity.job && !identity.fromDamage) return identity.job === expectedJob;
    return !identity.activeJobs.length || identity.activeJobs.includes(expectedJob);
  }

  function soloRaidBlockReason() {
    if (!soloRaidEvidence) return '';
    const { blocked, partyBlocked, jobBlocked, dragonIdentity, raid } = soloRaidEvidence;
    const checkParty = selectedSoloRaid() !== raid;
    if (checkParty && (partyBlocked || raidWithKnownTeammates === raid)) {
      return soloRaidBlock.party;
    }
    const blockingReason = !checkParty && blocked === soloRaidBlock.party ? '' : blocked;
    if (blockingReason && blockingReason !== soloRaidBlock.job) return blockingReason;
    const conflict = raid === horntailRaid && settings.dragonBattle() ? dragonIdentity?.conflict : '';
    return conflict || jobBlocked || blockingReason || '';
  }

  function observeSoloRaidEvidence(hud, raid, entry,
    title = visibleText(hud.querySelector('.ix-ann .ix-ann-in > b > span'))) {
    const checkParty = selectedSoloRaid() !== raid;
    if (soloRaidEvidence?.hud !== hud || soloRaidEvidence.raid !== raid) {
      const targetDifficulty = entry?.targetDifficulty ??
        (selectedSoloRaid() === raid ? (soloSeries?.target ?? settings.soloDifficulty()) : '');
      const room = !entry?.soloRaid && selectedSoloRaid() === raid && soloRoomEvidence?.hud === hud ? soloRoomEvidence : null;
      const sameRoomBattle = room?.hud === hud && (!room.raid || room.raid === raid);
      const blocked = entry?.soloBlocked || room?.blocked || (room && !sameRoomBattle && soloRaidBlock.raid) ||
        (soloRaidEvidence?.hud === hud && soloRaidEvidence.blocked);
      const job = entry?.job ?? (sameRoomBattle ? room.job : undefined);
      soloRaidEvidence = { hud, raid, job, blocked: !checkParty && blocked === soloRaidBlock.party ? '' : blocked, entryJob: job,
        entryJobSource: entry?.jobSource ?? (sameRoomBattle && room.job ? '房間或讀取畫面本人' : undefined),
        entryJobConflict: entry?.jobConflict, difficulty: entry?.difficulty ?? (sameRoomBattle ? room.difficulty : undefined),
        targetDifficulty, namedRaid: Boolean(sameRoomBattle && room.raid === raid || entry?.soloEncounter === raid),
        jobBlocked: entry?.jobConflict && soloRaidBlock.job };
    }
    const evidence = soloRaidEvidence;
    if (checkParty) {
      if (raidTeammatePresent(hud) || waitingForRaidTeammates()) setRaidWithKnownTeammates(raid);
      evidence.partyBlocked ||= isPartyHud(hud);
    } else if (evidence.blocked === soloRaidBlock.party) evidence.blocked = '';
    evidence.namedRaid ||= soloRaidBanner(title) === raid || readLiveCardRaid(hud, '', '') === raid;
    evidence.blocked ||=
      (soloRaidDifficultyConflicts(soloRaidEvidence, title) ? raidDifficultyBlock(raid, soloRaidEvidence.targetDifficulty) : '') ||
      (contradictoryRaidIntro(hud, raid) ? soloRaidBlock.raid : '');
    if (raid === horntailRaid && settings.dragonBattle()) {
      const identity = soloRaidEvidence.dragonIdentity = readDragonIdentity(hud, soloRaidEvidence);
      if (raidBattle?.hud === hud && raidBattle.prechecked && identity.conflict) soloRaidEvidence.jobBlocked ||= identity.conflict;
      return identity;
    }
    const identity = readRaidIdentity(hud, soloRaidEvidence.job);
    if (identity.conflict) soloRaidEvidence.jobBlocked ||= soloRaidBlock.job;
    if (identity.direct || (!identity.conflict && identity.job && (selectedSoloRaid() !== raid || identity.activeJobs.length === 1))) {
      soloRaidEvidence.job = identity.job;
    }
    return identity;
  }

  function soloRaidDifficultyConflicts(evidence, title) {
    const { raid, difficulty, targetDifficulty } = evidence;
    if (!targetDifficulty && raid !== zakumRaid) return otherSoloDifficulty(raid, title, difficulty);
    if (rules.cardRaidTitle(title.split(/[・‧·]/u, 1)[0]) !== raid || rules.cardRaidTitle(title)) return false;
    const shown = readSoloRaidBanner(title, raid);
    const expected = targetDifficulty || difficulty?.label;
    if (!shown || (expected && shown.label && expected !== shown.label) ||
        (difficulty?.multiplier && shown.multiplier && difficulty.multiplier !== shown.multiplier)) return true;
    // 補確認可記下本場顯示的倍率，後續有明文變動即失去資格。
    evidence.difficulty = { label: difficulty?.label || shown.label, multiplier: difficulty?.multiplier || shown.multiplier };
    return false;
  }

  function soloRaidPrecheck(hud, raid, identity, now, forInput = false) {
    const previous = raidBattle?.hud === hud && raidBattle.prechecked;
    const evidence = soloRaidEvidence;
    if (!checkpointReady || checkpoint?.requiresCamp || soloRaidBlockReason()) return null;
    if (hud !== exactControl(document, '#hud .ih') || !raidInputScreen(hud) || document.hidden) {
      return forInput ? null : previous;
    }
    const job = identity.direct || (identity.activeJobs.length === 1 ? identity.activeJobs[0] : evidence.entryJob);
    const title = visibleText(exactControl(hud, '.ix-ann .ix-ann-in > b > span'));
    const progress = exactControl(hud, '.ih-next');
    const hint = visibleText(progress);
    const canvas = exactControl(hud, '.ix-mini canvas');
    const announcedRaid = soloRaidBanner(title) || rules.identifyCardRaid(title, '');
    const bossRaid = readLiveCardRaid(hud, '', '');
    const cueRaid = rules.identifyCardRaid('', hint);
    const progressChanged = previous && progress && progress !== previous.progress;
    if ([announcedRaid, bossRaid, cueRaid].some(name => name && name !== raid) || (progressChanged && raid !== horntailRaid)) {
      soloRaidEvidence.blocked ||= soloRaidBlock.raid;
      return null;
    }
    if (progressChanged && progress !== raidBattle.dragonCore?.progress) return forInput ? null : previous;
    if (previous && job && previous.job !== job) soloRaidEvidence.jobBlocked ||= soloRaidBlock.job;
    if (soloRaidEvidence.jobBlocked) return null;
    if (!job || identity.job !== job || !visible(canvas) || !progress) {
      return forInput ? null : previous;
    }
    if (previous) {
      if (previous.canvas !== canvas) {
        if (!probeChallengeTerrain(hud, soloRaidKinds[raid], now)) return forInput ? null : previous;
        previous.canvas = canvas;
        pauseChallengeMovement();
      }
      if (progressChanged) previous.progress = progress;
      return previous;
    }
    const dragon = raid === horntailRaid ? rules.horntailCue(hint) : null;
    const namedRaid = announcedRaid || bossRaid || (evidence.namedRaid ? raid : '');
    const stage = raid === pinkBeanRaid ? pinkBeanMovementPhase(readPinkBeanCue(hud)) : raid === horntailRaid ?
      dragon : (namedRaid === raid || cueRaid === raid || fullZakumFirstCue(hint)) && rules.zakumWave(hint, title, visibleRaidBoss(hud));
    if (!stage || !probeChallengeTerrain(hud, soloRaidKinds[raid], now) || !allowsFocus(settings.getConfig(job))) return null;
    return { job, progress, canvas };
  }

  function contradictoryRaidIntro(hud, raid) {
    const intro = visibleText(exactControl(hud, '.ix-ann .ix-ann-in.intro > b > span'));
    return Boolean(intro && soloRaidBanner(intro) !== raid &&
      (challengeKind(intro) || rules.cardRaidTitle(intro) || soloRaidBanner(intro) || battleIntroMap()));
  }

  function gamePaused() {
    const resume = document.querySelector('#app .u2-scr-pause .ip2 button.go[data-r="resume"]');
    return visible(resume) && label(resume) === '繼續拓荒';
  }

  function exposedBattleScreen(screen, minimap) {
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

  function pauseChallengeMovement() {
    clearHorntailGate();
    if (!raidBattle?.running) return;
    hold([]);
    if (raidBattle.motion) {
      raidBattle.motion.position = null;
      raidBattle.motion.sample = null;
      raidBattle.motion.progress = null;
      raidBattle.motion.objective = null;
      raidBattle.motion.target = null;
      raidBattle.motion.pulse = null;
      raidBattle.motion.soloWalk = null;
      raidBattle.motion.zakumRecordedStand = null;
    }
  }

  function downgradeSoloRaidWalking() {
    cancelRaidRecording('本場自動戰鬥資格已變更，座標未儲存。');
    // 保留同場選牌進度及停止狀態，出發證明已消耗，不能再取得走位資格。
    pauseChallengeMovement();
    challengeHudObserver.disconnect();
    Object.assign(raidBattle, { kind: null, cardsOnly: true, cue: null, phase: null, motion: null, dragonRoute: null,
      soloDragon: false, confirmedJob: false, prechecked: null, startRequested: false });
    cardsOnlyHud = raidBattle.hud;
    updateControls();
  }

  function revokeSoloRaidWalking() {
    if (soloSeries) finishSoloSeries('刷圖模式已變更，單人場次已停止。');
    soloSeriesNotice = null;
    if (raidEntry?.soloRaid && raidEntry.soloEncounter) {
      raidEntry.soloRaid = '';
      raidEntry.manualStart = false;
      hold([]);
    }
    if (isSoloRaidBattle(raidBattle)) {
      stopRaid('刷圖模式已變更，已停止本場自動戰鬥。');
      downgradeSoloRaidWalking();
    }
  }

  function discardChallenge() {
    if (!raidBattle) return;
    cancelRaidRecording('已離開原本的戰鬥畫面，座標未儲存。');
    pauseChallengeMovement();
    challengeHudObserver.disconnect();
    raidBattle = null;
  }

  function readDragonHudCore(hud) {
    const progress = exactControl(hud, '.ih-next');
    const opening = exactControl(hud, '.ix-ann .ix-ann-in.intro > b > span');
    const title = visibleText(opening);
    const cue = rules.horntailCue(visibleText(progress));
    const phase = cue && [cue.room, cue.activity, cue.exit].join(':');
    const intro = soloRaidBanner(title) === horntailRaid ? opening : null;
    return { progress, canvas: exactControl(hud, '.ix-mini canvas'), phase, intro, sawIntro: Boolean(intro) };
  }

  function sameDragonBattle(battle, refresh = false) {
    const { hud } = battle;
    const next = readDragonHudCore(hud);
    const core = battle.dragonCore ??= next;
    const sameProgress = next.progress && next.progress === core.progress;
    const sameCanvas = next.canvas && next.canvas === core.canvas;
    const changedProgress = core.progress && next.progress && !sameProgress;
    const changedCanvas = core.canvas && next.canvas && !sameCanvas;
    const newOpening = next.intro && next.intro !== core.intro && (core.sawIntro || changedProgress || changedCanvas ||
      (core.phase && next.phase && core.phase !== next.phase));
    if (newOpening ||
        (next.progress && next.canvas && (core.progress || core.canvas) && !sameProgress && !sameCanvas)) {
      if (isSoloRaidBattle(battle)) stopRaid('戰鬥畫面已更換。可按「接續本場」重新核對。');
      minimapZoomByHud.delete(hud);
      cancelRaidRecording('戰鬥畫面已更換，座標未儲存。');
      discardChallenge();
      raidEntry = null;
      if (!soloRaidEvidence?.blocked && !soloRaidEvidence?.partyBlocked) soloRaidEvidence = null;
      cardsOnlyHud = hud;
      return false;
    }
    core.intro = next.intro;
    core.sawIntro ||= next.sawIntro;
    if (!core.progress && !core.canvas) Object.assign(core, next);
    if (!next.progress || !next.canvas) return false;
    // 只有在持續觀察到原節點及同房、同階段時，才接納另一個重繪的節點。
    if (refresh && ((sameProgress && sameCanvas) || (next.phase && next.phase === core.phase) ||
        (!core.progress && sameCanvas) || (!core.canvas && sameProgress))) {
      Object.assign(core, next, { phase: next.phase ?? core.phase, sawIntro: core.sawIntro });
    }
    if (sameProgress) core.phase ??= next.phase;
    return true;
  }

  function raidInputScreen(hud) {
    if (!visible(hud) || hud !== document.querySelector('#hud .ih') || gamePaused() || challengeEnded) return false;
    if (raidTransitionPresent() || isSpectating(hud)) return false;
    if (battleHealth() === 0) return false;
    const announcement = visibleText(hud.querySelector('.ix-ann .ix-ann-in > b > span'));
    const wave = rules.shaolinWave(visibleText(hud.querySelector('.ix-chal .m b')));
    return wave !== 'cleared' && !/^(?:百僧陣全破|挑戰結束|討伐成功)$/u.test(announcement);
  }

  function raidTransitionPresent() {
    return [...document.querySelectorAll(
      `${raidRoomSelector}, .cv-load, #modal .rc-win, ${resultScreenSelector}, ${merchantScreen}, ${bulkSaleScreen}`,
    )].some(displayed);
  }

  function challengeInputAllowed(active = raidBattle?.cards) {
    return Boolean(raidModeAllows() && raidBattle?.running && active && allowsFocus(active.config) && raidInputScreen(raidBattle.hud) &&
      (!raidBattle.prechecked || soloRaidCombatVerified(raidBattle)));
  }

  function soloRaidConfirmationOffer() {
    const raid = selectedSoloRaid();
    if (!raid || raid === zakumRaid || !checkpointReady || checkpoint?.requiresCamp || document.hidden ||
        !raidBattle?.cardsOnly || raidBattle.cardRaid !== raid) return null;
    const { hud } = raidBattle;
    if (soloRaidEvidence?.hud !== hud || soloRaidEvidence.raid !== raid || soloRaidBlockReason() ||
        hud !== exactControl(document, '#hud .ih') || !raidInputScreen(hud)) return null;
    if (raid === horntailRaid) {
      if (!raidBattle.dragonSeen) return null;
    } else {
      if (!battleMinimap() || !pinkBeanMovementPhase(readPinkBeanCue(hud))) return null;
      const announcement = visibleText(hud.querySelector('.ix-ann .ix-ann-in > b > span'));
      const liveRaid = readLiveCardRaid(hud, announcement, visibleText(hud.querySelector('.ih-next')));
      if ((currentCardRaid(hud, liveRaid) !== raid && soloRaidBanner(announcement) !== raid) ||
          soloRaidDifficultyConflicts(soloRaidEvidence, announcement)) return null;
    }
    const identity = observeSoloRaidEvidence(hud, raid);
    if (identity.direct || soloRaidEvidence.entryJob || identity.activeJobs.length === 1) return null;
    const job = identity.job ?? settings.displayedRaidJob();
    if (!job || soloRaidBlockReason() || (raid === horntailRaid && !dragonJobUsable(identity, job))) return null;
    const config = settings.getConfig(job);
    const dragonCore = raid === horntailRaid ? readDragonHudCore(hud) : undefined;
    if (dragonCore && !(dragonCore.progress && dragonCore.progress === raidBattle.dragonCore.progress) &&
        !(dragonCore.canvas && dragonCore.canvas === raidBattle.dragonCore.canvas)) return null;
    return allowsFocus(config) && readRaidCards(config, hud).type !== 'unknown'
      ? { battle: raidBattle, hud, raid, job, dragonCore, target: soloRaidEvidence.targetDifficulty,
        fromPanel: !identity.job, fromDamage: identity.fromDamage,
        mixedJobs: !identity.job ? identity.activeJobs : undefined } : null;
  }

  function dragonCardsOnlyReason() {
    const blocked = soloRaidBlockReason();
    if (blocked) return blocked;
    if (!raidBattle.dragonSeen) return '等待辨識本場龍王畫面，請自行走位。';
    const offer = offeredSoloRaidConfirmation?.battle === raidBattle ? offeredSoloRaidConfirmation : null;
    const identity = soloRaidEvidence?.dragonIdentity;
    if (!identity?.job && identity?.activeJobs.length > 1) {
      const hint = offer ? `請核對本人職業為面板「${offer.job}」，再按「確認本場職業」。` :
        `${raidBattle.running ? '請先按 F8 停止，再' : '請'}在「配法職業」選擇本人職業，確認後再接續。`;
      return `本場主動技能對應${jobNames(identity.activeJobs)}。${hint}`;
    }
    if (offer) return '請核對本人職業，再按「確認本場職業」。';
    return '等待核對本場龍王的職業、關卡和小地圖，請自行走位。';
  }

  function updateSoloRaidConfirmation() {
    const offer = soloRaidConfirmationOffer();
    offeredSoloRaidConfirmation = offer;
    pinkBeanConfirmation.hidden = !offer;
    if (!offer) return;
    const wait = offer.raid === horntailRaid ? '進度、小地圖與定位辨識後才會走位。' : '';
    const source = offer.fromPanel ? '採用面板' : '使用本人';
    const review = offer.mixedJobs?.length ? `本場主動技能對應${jobNames(offer.mixedJobs)}，請核對本人職業後採用面板「${offer.job}」配法。` :
      offer.fromDamage ? `傷害排行推測本人為「${offer.job}」。請核對職業後再確認。` :
        `${source}「${offer.job}」配法走位及選卡，只在本場生效。`;
    const text = review + wait;
    if (confirmPinkBeanHelp.textContent !== text) confirmPinkBeanHelp.textContent = text;
  }

  function watchChallengeHud(hud) {
    challengeHudObserver.observe(hud, {
      subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ['class', 'style', 'hidden', 'alt'],
    });
  }

  function challengeMovementAllowed() {
    if (raidBattle?.cardsOnly || isCardsOnlyHud(raidBattle?.hud) || !challengeInputAllowed() ||
        !battleMinimap() || battleOverlayPresent() || raidCardLayers().length) return false;
    if (!isSoloRaidBattle(raidBattle)) return true;
    const { hud, kind, phase, progressCue } = raidBattle;
    if (!phase || (!raidBattle.prechecked && !soloRaidCombatVerified(raidBattle))) return false;
    if (kind === 'horntail') return Boolean(rules.horntailCue(visibleText(exactControl(hud, '.ih-next'))));
    if (kind === 'zakum') {
      const hint = visibleText(exactControl(hud, '.ih-next'));
      const announcement = visibleText(exactControl(hud, '.ix-ann .ix-ann-in > b > span'));
      if (settings.zakumBattle() && announcement === '熔岩上漲' && !raidBattle.lavaAnnounced) return false;
      return rules.zakumWave(hint, announcement, visibleRaidBoss(hud)) === phase && rules.challengeProgress(kind, hint) === progressCue;
    }
    const cue = readPinkBeanCue(hud);
    return pinkBeanMovementPhase(cue) === phase && (cue?.down ?? null) === progressCue;
  }

  function soloRaidCombatVerified(battle) {
    const { hud, cardRaid, job, kind } = battle;
    if (kind === 'horntail' && !sameDragonBattle(battle)) return false;
    const identity = observeSoloRaidEvidence(hud, cardRaid);
    if (battle.prechecked && (checkpoint?.blocked ||
        !soloRaidPrecheck(hud, cardRaid, identity, performance.now(), true))) return false;
    if (kind !== 'horntail' && identity.job && identity.job !== job) soloRaidEvidence.jobBlocked ||= soloRaidBlock.job;
    return !soloRaidBlockReason() && (kind !== 'horntail' || dragonJobUsable(identity, job));
  }

  function stopRaid(message, attention = false) {
    cancelRaidRecording('已中斷取樣，座標未儲存。');
    pauseChallengeMovement();
    const solo = selectedSoloRaid();
    const stoppedSoloPrecheck = Boolean(checkpoint?.stoppedSoloPrecheck || raidBattle?.prechecked ||
      (solo && (!raidBattle?.cardRaid || raidBattle.cardRaid === solo)));
    if (raidBattle) {
      if (raidBattle.confirmedJob && raidBattle.kind === 'pinkbean') downgradeSoloRaidWalking();
      deferCardRemoval(raidBattle.cards);
      raidBattle.running = false;
      raidBattle.stopped = true;
      raidBattle.startRequested = false;
      raidBattle.message = message;
      raidBattle.motion = null;
      raidBattle.dragonRoute = null;
      if (raidBattle.cards) raidBattle.cards.cardView = null;
    }
    challengeHudObserver.disconnect();
    setOtherBattle(true);
    if (!checkpoint?.requiresCamp) {
      clearCheckpoint();
      saveCheckpoint(true, null, stoppedSoloPrecheck);
    }
    updateControls();
    report(message, attention);
  }

  function stopSoloRaidDeparture(message) {
    raidEntry.soloStopped = true;
    raidEntry.soloRaid = '';
    raidEntry.manualStart = false;
    if (raidEntry.soloEncounter === selectedSoloRaid() && !checkpoint?.requiresCamp) {
      saveCheckpoint(true, null, true);
    }
    hold([]);
    updateControls();
    report(message);
  }

  const soloSeriesProgress = series => `${series.done}/${series.limit} 場` +
    (series.difficulty ? ` · ${series.difficulty.label} × ${series.difficulty.multiplier}` : series.target ? ` · ${series.target}` : '');

  function readSoloSeriesAccess(room) {
    const announcementSelectors = 'button.cv-go[data-act="start"] > small.rl' +
      (raidRoomReady(room) ? ', .cv-bot .cv-lobby .lb-tx.msg > b' : '');
    const officialText = [];
    const freeCounts = [];
    const announcedCounts = [];
    for (const node of room?.querySelectorAll(`.cv-top .cv-ttl > i, ${announcementSelectors}`) ?? []) {
      if (node.closest('.cv-chat')) continue;
      const text = visibleText(node);
      officialText.push(text);
      const match = /(?:^|[・‧·])\s*(?:(?:今天|今日)\s*)?(?:(?:還可以|可)\s*(通關|挑戰)|還可以|剩(?:餘)?|免費場次\s*(?:剩(?:餘)?|還有))\s*(\d+)\s*場/u.exec(text);
      const count = Number(match?.[2]);
      if (!Number.isSafeInteger(count)) continue;
      freeCounts.push(count);
      if (count > 0 && match[1] && node.matches(announcementSelectors)) announcedCounts.push(count);
    }
    const free = freeCounts.length ? Math.min(...freeCounts) : null;
    const announcedFree = announcedCounts.length ? Math.min(...announcedCounts) : null;
    const dialogs = [...document.querySelectorAll('#app #modal > *, #app [role="alertdialog"]')]
      .filter(layer => !layer.closest('.cv-chat') && !layer.querySelector('.rc-win,.ic-win'));
    const texts = [...officialText, ...dialogs.map(visibleText)];
    let block = '';
    if (free === 0 || texts.some(text => soloNoFree.test(text))) {
      block = '今天免費場次已用完。';
    } else if (texts.some(text => soloAssistOnly.test(text))) {
      block = '目前是助戰場，無法領取單人通關獎勵。';
    } else if (texts.some(text => soloTicketRequired.test(text)) ||
        [...(room?.querySelectorAll('.cv-bot .cv-lobby button[data-act="tkbuy"]') ?? [])]
          .some(button => !button.closest('.cv-chat') && visible(button)) ||
        [...(room?.querySelectorAll('button.cv-go, .cv-top button') ?? [])]
          .some(button => !button.closest('.cv-chat') && /^買入場券/u.test(visibleText(button)))) {
      block = '遊戲要求使用或購買入場券，單人場次已停止。';
    }
    return { block, free, announcedFree, agreed: freeCounts.every(count => count === free) };
  }

  const waitingForSoloQuota = '等待新房正式免費額度確認。';
  function reportSoloQuotaUnavailable(series) {
    if (series.freeCeiling === 0) {
      return finishSoloSeries('比對本批已通關場次後，無法核實剩餘免費額度，單人場次已停止。', true, true);
    }
    return report(waitingForSoloQuota);
  }

  function soloFreeBeforeDeparture(series, access) {
    const { free, announcedFree, agreed } = access;
    if (free !== null) {
      if (series.freeCeiling === null) {
        // 首次顯示的數字可能沿用上房額度，免費上限扣既有通關，可用餘額扣所有已進場。
        series.freeCeiling = Math.max(0, free - series.unaccountedWins);
        series.freeLeft = Math.max(0, free - series.done);
        series.unaccountedWins = 0;
      }
      series.freeLeft = Math.min(series.freeLeft ?? free, free, series.freeCeiling);
    }
    if (agreed && announcedFree !== null) series.roomAnnouncement = announcedFree;
    const candidate = series.returnRoom;
    if (!candidate) return series.freeLeft;

    // 房間標題只限制可用額度。回補預扣需要失敗後同房新出現的可通關或挑戰公告。
    const mayRecover = series.lastOutcome === 'dead' || series.lastOutcome === 'timeout';
    if (!mayRecover || !agreed || announcedFree === null || announcedFree === series.previousAnnouncement) {
      candidate.updatedFree = null;
    } else if (candidate.observed && announcedFree !== candidate.lastAnnouncedFree) {
      candidate.updatedFree = announcedFree;
    }
    if (announcedFree !== null) candidate.lastAnnouncedFree = announcedFree;
    candidate.observed = true;
    const available = candidate.updatedFree === null ? series.freeLeft : Math.min(candidate.updatedFree, series.freeCeiling);
    candidate.awaitingQuota = available === 0;
    return available;
  }

  function finishSoloSeries(message, stopped = true, keepNoticeOnReturn = false, manualDeparture = false) {
    const series = soloSeries;
    if (!series) return;
    soloSeries = null;
    if (series.round) {
      if (raidEntry?.seriesRound === series.round) {
        if (manualDeparture) raidEntry = null;
        else stopSoloRaidDeparture(message);
      } else if (raidBattle?.seriesRound === series.round && stopped) {
        if (manualDeparture) discardChallenge();
        else stopRaid(message, true);
      }
    }
    hold([]);
    const count = soloSeriesProgress(series);
    soloSeriesNotice = { raid: series.raid, room: raidRooms()[0] ?? series.round?.room,
      hud: series.round?.hud ?? document.querySelector('#hud .ih'), round: series.round,
      caption: count, message: `${count} · ${message}`, attention: stopped, keepNoticeOnReturn };
    updateControls();
    report(message, stopped);
  }

  function clearOldSoloSeriesNotice() {
    const notice = soloSeriesNotice;
    if (!notice) return;
    const room = soloRaidRoomDeparture()?.room;
    if (room && room !== notice.room && !notice.keepNoticeOnReturn) {
      soloSeriesNotice = null;
      return;
    }
    const hud = exactControl(document, '#hud .ih');
    if (!visible(hud) || hud === notice.hud || raidTransitionPresent()) return;
    if (!notice.hud && notice.round && raidEntry?.seriesRound === notice.round) notice.hud = hud;
    else soloSeriesNotice = null;
  }

  function reviewChangedSoloDifficulty() {
    const message = '單人難度設定已變更，請核對面板再按「開始」。';
    soloSeriesNotice = { raid: selectedSoloRaid(), room: raidRooms()[0], hud: document.querySelector('#hud .ih'),
      caption: '請核對難度', message, attention: true };
    settings.refreshSoloDifficulty();
    updateControls();
    report(message, true);
  }

  function departSoloSeries(series, departure, now) {
    const access = readSoloSeriesAccess(departure.room);
    if (access.block) return finishSoloSeries(access.block);
    if (soloFreeBeforeDeparture(series, access) === 0) return reportSoloQuotaUnavailable(series);
    const round = { room: departure.room, who: departure.who, previousHud: document.querySelector('#hud .ih') };
    const entry = rememberRaidDeparture(departure.button, true, series.target);
    Object.assign(series, { round, phase: 'entering', deadline: now + raidEntryTtlMs });
    delete series.switching;
    if (entry) entry.seriesRound = round;
    if (entry?.soloRaid !== series.raid || entry.job !== series.job || entry.soloBlocked) {
      return finishSoloSeries('無法核對本次單人出發，已停止。');
    }
    const current = soloRaidRoomDeparture(entry, series.target, true);
    const latest = readSoloSeriesAccess(departure.room);
    const block = latest.block || soloSeriesRoomBlock(series, departure.room);
    if (block || soloSeries !== series || series.raid !== selectedSoloRaid() || current?.room !== departure.room ||
        current.button !== departure.button || current.job !== departure.job || current.who !== departure.who) {
      return finishSoloSeries(block || '出發前房間資訊已變更，未計入場次。');
    }
    const free = soloFreeBeforeDeparture(series, latest);
    if (free === 0) {
      if (series.freeCeiling === 0) return reportSoloQuotaUnavailable(series);
      return finishSoloSeries('出發前無法再確認免費額度，單人場次已停止。');
    }
    series.freeLeft = free;
    // 出發前公告可能暫時隱藏，仍保留曾在此房核對過的最後一個公告數值。
    series.previousAnnouncement = series.roomAnnouncement;
    series.roomAnnouncement = null;
    delete series.returnRoom;
    requestedSoloRaidRooms.add(departure.room);
    departure.button.click();
    updateControls();
    report(soloSeriesEntryStatus);
  }

  function beginSoloSeries(departure, now) {
    const { raid, job, who, room, difficulty, target } = departure;
    soloSeriesNotice = null;
    soloSeries = { raid, job, who, target, difficulty: target && target !== difficulty.label ? null : difficulty,
      limit: settings.soloRounds(), done: 0, freeLeft: null, freeCeiling: null, unaccountedWins: 0, url: location.href,
      roomAnnouncement: null, previousAnnouncement: null,
      huds: new WeakSet(), results: new WeakSet(), rewards: new WeakSet() };
    const block = readSoloSeriesAccess(room).block || soloSeriesRoomBlock(soloSeries, room);
    if (block) return finishSoloSeries(block);
    prepareSoloSeriesRoom(soloSeries, departure, now);
  }

  function prepareSoloSeriesRoom(series, departure, now) {
    const { room, difficulty } = departure;
    const access = readSoloSeriesAccess(room);
    if (access.block) return finishSoloSeries(access.block);
    if (soloFreeBeforeDeparture(series, access) === 0) return reportSoloQuotaUnavailable(series);
    if (!series.target || difficulty.label === series.target) {
      if (series.target && series.difficulty && series.difficulty.multiplier !== difficulty.multiplier) {
        return finishSoloSeries('房間顯示同一難度的倍率已變更，單人場次已停止。');
      }
      series.difficulty ??= difficulty;
      return departSoloSeries(series, departure, now);
    }
    if (soloRoomStart(room) !== departure.button || !enabled(departure.button) || !exposedCard(departure.button)) {
      return finishSoloSeries('遊戲「一個人挑戰」出發狀態已變更，請自行按遊戲出發。');
    }
    const opener = exactControl(room, '.cv-where > button.cv-banner.cv-stgbtn[data-act="stage"]');
    if (!enabled(opener) || visibleText(exactControl(opener, ':scope > s')) !== '換關卡' || !exposedCard(opener)) {
      return finishSoloSeries('這個單人房無法使用「換關卡」，已停止出發。');
    }
    Object.assign(series, { phase: 'difficulty-menu', deadline: now + soloDifficultyMenuWaitMs,
      switching: { room, previous: difficulty } });
    opener.click();
    updateControls();
    report('正在核對「換關卡」選單。');
  }

  function soloDifficultyChoice(sheet, series) {
    const body = exactControl(sheet, '.cb');
    const stage = exactControl(body, 'button.cv-stg.on[data-stg]');
    const stageText = exactControl(stage, '.tx');
    const hint = visibleText(exactControl(stageText, 'small'));
    const badge = exactControl(stage, '.cv-now');
    const copy = stageText?.cloneNode(true);
    copy?.querySelector('small')?.remove();
    copy?.querySelector('.cv-now')?.remove();
    if (visibleText(exactControl(sheet, '.ch > h2')) !== '換關卡' ||
        !/^建議\s*Lv\./u.test(hint) || visibleText(badge) !== '目前' ||
        rules.cardRaidTitle(copy?.textContent) !== series.raid) return null;
    const sections = [...body.querySelectorAll('div.cv-sec')].filter(section => visibleText(section) === '難度');
    const row = sections.length === 1 && sections[0].nextElementSibling;
    if (!row?.matches('div.u2g-seg')) return null;
    const current = exactControl(row, ':scope > button[data-df].on');
    const { previous } = series.switching;
    if (visibleText(current) !== previous.label || positiveRaidMultiplier(current?.dataset.df) !== previous.multiplier) return null;
    const options = [...row.querySelectorAll(':scope > button[data-df]')].filter(button => clean(button.textContent) === series.target);
    const button = options.length === 1 ? options[0] : null;
    const multiplier = positiveRaidMultiplier(button?.dataset.df);
    return multiplier ? { body, button, multiplier } : null;
  }

  const isSwitchingSoloDifficulty = series => ['difficulty-menu', 'difficulty-apply'].includes(series?.phase);
  function advanceSoloDifficulty(series, room, now, access) {
    const state = series.switching;
    if (room !== state.room || !raidRoomReady(room)) {
      return finishSoloSeries('換難度時單人房間已更換，已停止出發。');
    }
    if (!soloRoomStart(room)) return finishSoloSeries('遊戲「一個人挑戰」出發狀態已變更，請自行按遊戲出發。');
    const block = soloSeriesRoomBlock(series, room);
    if (block) return finishSoloSeries(block);
    const layers = soloDifficultyLayers();
    if (layers.some(layer => !room.contains(layer)) || foreignSoloRoomLayer(room, layers) ||
        [...document.querySelectorAll('.cv-load')].some(displayed)) {
      return finishSoloSeries('換難度時出現其他遊戲視窗或讀取，已停止出發。');
    }
    if ([...room.querySelectorAll('.cv-err')].some(displayed)) {
      return finishSoloSeries('遊戲回報換難度失敗，已停止出發。');
    }
    const sheets = layers.filter(layer => layer.matches('.cv-sheet'));
    const dims = layers.filter(layer => layer.matches('.cv-dim'));
    const [sheet] = sheets;
    if (sheets.length > 1 || dims.length > 1 || (sheet && (!sheet.matches('aside.u2p-card.cv-sheet') ||
        clean(exactControl(sheet, '.ch > h2')?.textContent) !== '換關卡'))) {
      return finishSoloSeries('畫面不是可核對的「換關卡」選單，已停止出發。');
    }
    if (soloFreeBeforeDeparture(series, access) === 0) return reportSoloQuotaUnavailable(series);
    const pending = /換關卡中/u.test(visibleText(room));
    const text = visibleText(exactControl(room, '.cv-where .cv-banner > b'));
    const showing = readSoloRaidBanner(text, series.raid);
    if (series.phase === 'difficulty-menu') {
      if (!raidDifficultyMatches(text, series.raid, state.previous, true)) {
        return finishSoloSeries('開啟選單後房間難度或倍率已變更，已停止出發。');
      }
      if (pending || !sheet?.matches('.on') || !dims[0]?.matches('div.cv-dim')) return;
      if (!enabled(soloRoomStart(room))) {
        return finishSoloSeries('遊戲「一個人挑戰」出發狀態已變更，請自行按遊戲出發。');
      }
      const choice = soloDifficultyChoice(sheet, series);
      if (!choice) return finishSoloSeries(`無法核對此王的「${series.target}」難度及倍率，已停止出發。`);
      const { body, button, multiplier } = choice;
      if (series.difficulty && series.difficulty.multiplier !== multiplier) {
        return finishSoloSeries('可選難度的倍率與本批不符，已停止出發。');
      }
      if (!enabled(button)) return finishSoloSeries(`「${series.target}」未解鎖或目前無法操作，已停止出發。`);
      if (!exposedCard(button)) {
        const buttonRect = button.getBoundingClientRect();
        const bodyRect = body.getBoundingClientRect();
        if (buttonRect.bottom > bodyRect.bottom) body.scrollTop += buttonRect.bottom - bodyRect.bottom;
        else if (buttonRect.top < bodyRect.top) body.scrollTop -= bodyRect.top - buttonRect.top;
      }
      if (!exposedCard(button)) return finishSoloSeries(`「${series.target}」被遮擋，已停止出發。`);
      state.expected = { label: series.target, multiplier };
      Object.assign(series, { phase: 'difficulty-apply', deadline: now + soloDifficultyApplyWaitMs });
      button.click();
      return report(`已選「${series.target}」，等待遊戲套用難度。`);
    }
    if (layers.length || pending) return;
    if (!raidDifficultyMatches(text, series.raid, state.expected, true)) {
      if (showing?.label === state.previous.label && showing.multiplier === state.previous.multiplier) return;
      return finishSoloSeries('房間套用的難度或倍率與指定不符，已停止出發。');
    }
    const departure = soloRaidRoomDeparture(undefined, series.target, true);
    if (!departure) return report('難度已套用，等待可操作的「出發」。');
    series.difficulty ??= state.expected;
    return departSoloSeries(series, departure, now);
  }

  function soloSeriesRoomBlock(series, room) {
    const banner = visibleText(exactControl(room, '.cv-where .cv-banner > b'));
    const job = roomJobName(room);
    const self = roomSelf(room);
    if (series.target && room) {
      const connecting = room.matches('[data-phase="idle"], [data-phase="conn"]');
      if (!connecting && !raidRoomReady(room)) {
        return '房間不是可核對的單人房，已停止出發。';
      }
      if ((!connecting || banner) && !readSoloRaidBanner(banner, series.raid)?.multiplier) {
        return '無法核對房間副本、難度或倍率，單人場次已停止。';
      }
      if ((!connecting && (!job || !self?.dataset.who)) || (self?.dataset.who && self.dataset.who !== series.who)) {
        return '無法核對房間本人身分，單人場次已停止。';
      }
      if (series.phase === 'entering' && !raidDifficultyMatches(banner, series.raid, series.difficulty, !connecting)) {
        return '房間難度或倍率與本批不符，單人場次已停止。';
      }
    } else if (series.raid === zakumRaid && room) {
      const connecting = room.matches('[data-phase="idle"], [data-phase="conn"]');
      if ((!connecting || banner) && !zakumDifficultyMatches(banner, series.difficulty, !connecting)) {
        return '無法核對房間副本、難度或倍率，單人場次已停止。';
      }
      if (!connecting && (!job || !self?.dataset.who)) return '無法核對房間本人職業，單人場次已停止。';
    } else if (banner && roomNormalRaid(banner) !== series.raid) return '房間副本、難度或倍率已變更，單人場次已停止。';
    if (job && job !== series.job) return '房間本人職業已變更，單人場次已停止。';
    if (room && series.phase === 'entering' && room === series.round.room &&
        self && self.dataset.who !== series.round.who) {
      return '房間本人資訊已變更，單人場次已停止。';
    }
    return '';
  }

  function readSoloSeriesBattle(series, hud) {
    const title = visibleText(exactControl(hud, '.ix-ann .ix-ann-in.intro > b > span'));
    const announcement = visibleText(exactControl(hud, '.ix-ann .ix-ann-in:not(.intro) > b > span'));
    const liveRaid = readLiveCardRaid(hud, announcement, visibleText(exactControl(hud, '.ih-next')));
    if (isSpectating(hud)) return { block: '觀戰中，單人場次已停止。' };
    const introRaid = soloRaidBanner(title);
    const namedAnnouncements = series.target || series.raid === zakumRaid;
    const announcementRaid = namedAnnouncements ? soloRaidBanner(announcement) : '';
    if (contradictoryRaidIntro(hud, series.raid) || liveRaid && liveRaid !== series.raid ||
        (series.raid === zakumRaid && title && introRaid !== zakumRaid) || (announcementRaid && announcementRaid !== series.raid)) {
      return { block: '戰鬥副本不符，單人場次已停止。' };
    }
    if (otherSoloDifficulty(series.raid, title, series.difficulty) ||
        (announcementRaid && otherSoloDifficulty(series.raid, announcement, series.difficulty))) {
      return { block: '戰鬥難度或倍率不符，單人場次已停止。' };
    }
    const changedJob = series.raid === horntailRaid
      ? !dragonJobUsable(readDragonIdentity(hud, { entryJob: series.job }), series.job)
      : readRaidIdentity(hud, series.job).conflict;
    if (changedJob) return { block: '戰鬥本人職業資訊矛盾，單人場次已停止。' };
    return { title, matches: introRaid === series.raid || liveRaid === series.raid || announcementRaid === series.raid };
  }

  function verifiedZakumFirstBattle(series, battle, now) {
    if (series.raid !== zakumRaid || battleOverlayPresent() || raidCardLayers().length) return false;
    const { hud } = battle;
    if (!fullZakumFirstCue(visibleText(exactControl(hud, '.ih-next')))) return false;
    const { direct, activeJobs } = readRaidIdentity(hud);
    const job = direct ?? (activeJobs.length === 1 ? activeJobs[0] : undefined);
    if (job !== series.job) return false;
    const canvas = exactControl(hud, '.ix-mini canvas');
    if (!visible(canvas)) return false;
    const frame = challengeMinimapFrame(canvas, battle.motion ??= { work: {} }, battle, now, true);
    return Boolean(frame?.projection && frame.marks.player);
  }

  function nativeSoloOpening(screen) {
    return screen.type === 'cards' && screen.heading === '選一個起手技能' && visible(screen.chooser) &&
      screen.chooser.matches('#app #modal > .ic-dim .ic-win');
  }

  function soloSeriesOpeningAllowed(active, screen, now) {
    const series = soloSeries;
    const battle = raidBattle;
    if (series?.phase !== 'entering' || !isSoloRaidBattle(battle) || battle.stopped ||
        battle.seriesRound !== series.round || battle.hud !== series.round.openingHud || active !== battle.cards ||
        series.raid !== battle.cardRaid || series.job !== battle.job || series.job !== active.config.job ||
        series.raid !== selectedSoloRaid() || series.url !== location.href || now >= series.deadline ||
        checkpoint?.blocked || checkpoint?.requiresCamp || !checkpointReady || lifecycle.signal.aborted || !host.isConnected ||
        !allowsFocus(active.config) || !raidInputScreen(battle.hud) || !nativeSoloOpening(screen)) return false;
    return !readSoloSeriesBattle(series, battle.hud).block;
  }

  function advanceSoloSeriesOpening(series, hud, now) {
    // 單人原生流程先選起手才播放片頭。這裡只沿用原有選牌，等片頭或進度確認後才開始戰鬥。
    const config = raidBattle.cards?.config ?? settings.getConfig(series.job, raidBattle.soloDragon);
    const screen = readRaidCards(config, hud);
    if (!nativeSoloOpening(screen)) return report(soloSeriesEntryStatus);
    series.round.openingHud ??= hud;
    const active = raidBattle.cards ??= { nextAt: 0, openingPicked: new Set(), config,
      soloDragon: raidBattle.soloDragon, openingTargets: rules.openingSkills(config.plan) };
    if (soloSeriesOpeningAllowed(active, screen, now)) advanceRaidCards(active, hud, now, screen);
  }

  function processSoloSeriesReward(series, reward) {
    const { round } = series;
    if (!reward.matches(soloRewardSelector) || !visible(reward) ||
        visibleText(exactControl(reward, ':scope > .rc-plate')) !== '通關寶箱') {
      return report('等待核對本場通關寶箱。');
    }
    if (series.rewards.has(reward) && round.reward !== reward) return report('等待本場新的通關寶箱。');
    series.rewards.add(reward);
    round.reward = reward;
    if (raidCardLayers().some(layer => !layer.contains(reward) && !reward.contains(layer) &&
        !layer.querySelector(resultScreenSelector))) return report('等待遊戲視窗關閉後處理通關寶箱。');
    const info = visibleText(exactControl(reward, ':scope > .rc-foot > .rc-info'));
    if (/助戰|沒有獎勵/u.test(info)) return finishSoloSeries('本場為助戰或沒有獎勵，單人場次已停止。');
    const row = exactControl(reward, ':scope > .rc-row');
    const seats = [...(row?.querySelectorAll(':scope > button.rc-seat') ?? [])];
    const mine = seats.filter(seat => seat.classList.contains('mine'));
    if (mine.length > 1 || seats.some(seat => seat.matches('.taken:not(.mine)'))) {
      return finishSoloSeries('通關寶箱出現其他領取者，單人場次已停止。');
    }
    const actions = [...reward.querySelectorAll(':scope > .rc-foot > button.rc-ok')].filter(visible);
    if (actions.some(button => /^(?:再試一次|離開)$/u.test(label(button)))) {
      return finishSoloSeries('遊戲顯示開箱異常，請手動處理本場獎勵。');
    }
    if (seats.length !== 4) return report('等待核對四格通關寶箱。');
    const clock = visibleText(exactControl(reward, ':scope > .rc-clock'));
    if (clock === '開獎' && mine[0]?.matches('.open') && /^你開到\s*[:：]\s*\S/u.test(info)) {
      const collect = actions.filter(button => label(button) === '收下');
      if (!round.collected && collect.length === 1 && enabled(collect[0]) && exposedCard(collect[0])) {
        round.collected = true;
        collect[0].click();
      }
      return report(round.collected ? '已按「收下」，等待本場結算。' : '等待可操作的「收下」。');
    }
    if (!round.picked && !mine.length && /^剩\s*[1-9]\d*\s*秒$/u.test(clock) &&
        !seats.some(seat => seat.matches('.flip,.open'))) {
      const first = seats.find(seat => enabled(seat) && !seat.matches('.taken,.mine,.idle,.empty') && exposedCard(seat) &&
        visibleText(exactControl(seat, ':scope > .rc-who')) === '選這個');
      if (first) {
        round.picked = true;
        first.click();
      }
    }
    report(round.picked || mine.length || !clock || clock === '開獎' ? '等待寶箱開獎。' : '等待可選的通關寶箱。');
  }

  function processSoloSeriesResult(series, result, now) {
    if (!visible(result) || series.results.has(result)) return report('等待本場新的結算畫面。');
    const { block, ready, outcome } = readSoloSeriesResult(series, result);
    if (block) return finishSoloSeries(block);
    if (!ready) return report('等待核對本場結算。');
    if (raidCardLayers().some(layer => !layer.contains(result) && !result.contains(layer))) {
      return report('等待遊戲視窗關閉後處理結算。');
    }
    const round = series.round;
    if (round.outcome && round.outcome !== outcome) return finishSoloSeries('本場結算結果已變更，單人場次已停止。');
    if (!round.outcome) {
      round.outcome = outcome;
      if (outcome === 'win') {
        if (series.freeCeiling === null) series.unaccountedWins += 1;
        else {
          series.freeCeiling = Math.max(0, series.freeCeiling - 1);
          series.freeLeft = Math.min(series.freeLeft, series.freeCeiling);
        }
      }
    }
    if (series.done === series.limit) return finishSoloSeries('已達指定場次，留在本場結算。', false);
    if (outcome === 'win' && series.freeLeft === 0) {
      const stopReason = series.freeCeiling === 0 ? '今天免費場次已用完，留在本場結算。' :
        '本批已無可核對的免費場次，留在本場結算。';
      return finishSoloSeries(stopReason, true, true);
    }
    const lobby = exactControl(result, ':scope > .ft > .gos > button.u2-go.two.lb[data-act="lobby"]');
    if (!enabled(lobby) || visibleText(exactControl(lobby, ':scope > b')) !== '回到房間' || !exposedCard(lobby)) {
      return report('等待可操作的「回到房間」。');
    }
    series.results.add(result);
    Object.assign(series, { phase: 'returning', deadline: now + raidEntryTtlMs, lastOutcome: outcome });
    lobby.click();
    report('已按「回到房間」，等待下一場單人房間。');
  }

  function readSoloSeriesResult(series, result) {
    if (result.querySelector('.tmr')) return { block: '結算出現隊伍資訊，單人場次已停止。' };
    const title = visibleText(exactControl(result, ':scope > .ttl > b > span'));
    const field = visibleText(exactControl(result, ':scope > .ttl > i'));
    if (!title || !field) return { ready: false };
    const fieldMatches = series.target || series.raid === zakumRaid ? raidDifficultyMatches(field, series.raid, series.difficulty) :
      rules.cardRaidTitle(field) === series.raid || normalRaidName(field) === series.raid || field === series.round.field;
    if (!fieldMatches) return { block: '結算副本或難度不符，單人場次已停止。' };
    const outcome = Object.keys(soloResultTitles).filter(kind => result.classList.contains(kind));
    if (outcome.length !== 1 || soloResultTitles[outcome[0]] !== title) {
      return { block: `本場結算顯示「${title}」，單人場次已停止。` };
    }
    return { ready: true, outcome: outcome[0] };
  }

  function advanceSoloReturn(series, room, access, now) {
    const candidate = series.returnRoom;
    if (candidate && room && room !== candidate.room) {
      return finishSoloSeries('回房等待時單人房間已更換，單人場次已停止。');
    }
    const block = soloSeriesRoomBlock(series, room);
    if (block) return finishSoloSeries(block);
    if (!raidRoomReady(room) || requestedSoloRaidRooms.has(room)) {
      if (candidate) {
        candidate.updatedFree = null;
        candidate.stableKey = null;
        candidate.awaitingQuota = series.freeLeft === 0;
      }
      return report('等待下一場單人房間。');
    }
    const hasStartControl = [...room.querySelectorAll('button.cv-go[data-act="start"]')].some(displayed);
    const soloStart = soloRoomStart(room);
    if (!soloStart && (hasStartControl || candidate?.sawSolo)) {
      return finishSoloSeries('遊戲未標示「一個人挑戰」，請自行按遊戲出發。');
    }
    const current = series.returnRoom ??= { room, lastAnnouncedFree: null, updatedFree: null };
    current.sawSolo ||= Boolean(soloStart);
    const who = roomSelf(room)?.dataset.who;
    if (who && who !== series.who) return finishSoloSeries('房間本人資訊已變更，單人場次已停止。');
    if (soloFreeBeforeDeparture(series, access) === 0) {
      current.stableKey = null;
      return reportSoloQuotaUnavailable(series);
    }
    const departure = soloRaidRoomDeparture(undefined, series.target);
    if (!departure?.who) {
      current.stableKey = null;
      return report('等待下一場單人房間。');
    }

    const stableKey = JSON.stringify([departure.who, departure.job, departure.difficulty?.label,
      departure.difficulty?.multiplier, access.free, access.announcedFree, access.agreed]);
    if (stableKey !== current.stableKey) {
      current.stableKey = stableKey;
      current.stableSince = now;
    }
    const requiredStableMs = series.freeLeft === 0 ? soloRecoveryStableMs : soloReturnStableMs;
    if (now - current.stableSince < requiredStableMs) return report('等待下一場單人房間資料穩定。');
    return prepareSoloSeriesRoom(series, departure, now);
  }

  function advanceSoloSeries(now) {
    const series = soloSeries;
    const { round, phase } = series;
    if (series.url !== location.href || series.raid !== selectedSoloRaid()) {
      return finishSoloSeries('頁面或刷圖模式已變更，單人場次已停止。');
    }
    if (series.deadline && now >= series.deadline) {
      const waiting = isSwitchingSoloDifficulty(series) ? '確認換難度' :
        phase === 'entering' ? '本場戰鬥' : phase === 'returning' ? '回到單人房間' :
        phase === 'battle' ? '本場可操作的遊戲畫面' : round.collected ? '領獎後的結算' : '本場寶箱或結算';
      const detail = series.returnRoom?.awaitingQuota ? '沒有收到同一房間的新免費額度。' : '';
      return finishSoloSeries(`等待${waiting}逾時，單人場次已停止。${detail}`, true, phase === 'returning');
    }
    if (!allowsFocus(settings.getConfig(series.job))) {
      pauseChallengeMovement();
      return report('等待遊戲畫面可見並取得焦點。');
    }
    const rooms = raidRooms();
    const room = rooms[0];
    const access = readSoloSeriesAccess(room);
    if (access.block) return finishSoloSeries(access.block);
    const results = [...document.querySelectorAll(resultScreenSelector)].filter(displayed);
    const rewards = [...document.querySelectorAll('#app #modal .rc-win')].filter(displayed);
    if (rooms.length > 1 || results.length > 1 || rewards.length > 1) {
      return finishSoloSeries('目前有多個房間、寶箱或結算畫面，單人場次已停止。');
    }
    if (isSwitchingSoloDifficulty(series)) {
      if (results.length || rewards.length) return finishSoloSeries('換難度時出現其他遊戲畫面，已停止出發。');
      return advanceSoloDifficulty(series, room, now, access);
    }
    if (phase === 'returning') {
      if (results.length || rewards.length) {
        results.forEach(result => series.results.add(result));
        rewards.forEach(reward => series.rewards.add(reward));
        return report('等待原本的結算畫面關閉。');
      }
      return advanceSoloReturn(series, room, access, now);
    }
    const hud = exactControl(document, '#hud .ih');
    const liveHud = visible(hud);
    const strictLoading = (series.target || series.raid === zakumRaid) && [...document.querySelectorAll('.cv-load')].some(displayed);
    const battle = liveHud && hud !== round.previousHud && (!series.huds.has(hud) || hud === round.hud)
      ? readSoloSeriesBattle(series, hud) : null;
    if (battle?.block) return finishSoloSeries(battle.block);
    if (phase === 'entering') {
      const block = soloSeriesRoomBlock(series, room);
      if (block) return finishSoloSeries(block);
      if (raidRoomReady(room) && room !== round.room) {
        return finishSoloSeries('本次出發的單人房間已更換，未計入場次。');
      }
      if (liveHud && round.openingHud && hud !== round.openingHud) {
        return finishSoloSeries('起手選卡後的戰鬥畫面已更換，未計入場次。');
      }
      if (strictLoading) {
        raidScreenOwnsBattle(now);
        if (raidEntry?.seriesRound !== round || raidEntry.soloBlocked || raidEntry.jobConflict || !raidEntry.soloRaid) {
          return finishSoloSeries(raidEntry?.soloBlocked || raidEntry?.jobConflict || '讀取畫面無法核對本次單人出發。');
        }
        return report(soloSeriesEntryStatus);
      }
      if (results.length || rewards.length) {
        results.forEach(result => series.results.add(result));
        rewards.forEach(reward => series.rewards.add(reward));
        return report('未確認本場戰鬥，等待新的戰鬥畫面。');
      }
      if (liveHud && !battle && !room && ![...document.querySelectorAll('.cv-load')].some(displayed)) {
        return report(soloSeriesEntryStatus);
      }
      const ownsBattle = raidScreenOwnsBattle(now);
      if (raidEntry?.seriesRound === round && (raidEntry.soloBlocked || raidEntry.jobConflict || !raidEntry.soloRaid)) {
        return finishSoloSeries(raidEntry.soloBlocked || raidEntry.jobConflict || '讀取畫面無法核對本次單人出發。');
      }
      if (raidBattle?.seriesRound !== round || raidBattle.hud !== hud || !battle || !raidInputScreen(hud) ||
          !isSoloRaidBattle(raidBattle) || checkpoint?.requiresCamp) return report(soloSeriesEntryStatus);
      if (raidBattle.stopped) return finishSoloSeries(raidBattle.message || '本場自動戰鬥已停止。');
      if (!battle.matches && !verifiedZakumFirstBattle(series, raidBattle, now)) return advanceSoloSeriesOpening(series, hud, now);
      round.hud = hud;
      round.field = battle.title;
      series.huds.add(hud);
      series.done += 1;
      if (series.freeLeft !== null) series.freeLeft = Math.max(0, series.freeLeft - 1);
      Object.assign(series, { phase: 'battle', deadline: 0 });
      report('已進場，準備本場自動戰鬥。');
      return tickRaid(now, false, undefined, ownsBattle);
    }
    if (room || strictLoading || liveHud && hud !== round.hud) {
      return finishSoloSeries('本場房間或戰鬥畫面已更換，單人場次已停止。');
    }
    if (phase === 'battle') {
      const announcement = visibleText(exactControl(hud, '.ix-ann .ix-ann-in > b > span'));
      const dragonProgress = series.raid === horntailRaid && rules.horntailCue(visibleText(exactControl(hud, '.ih-next')));
      const ended = battleHealth() === 0 || raidIsCleared(announcement, dragonProgress);
      const currentReward = rewards.length && !series.rewards.has(rewards[0]);
      const currentResult = results.length && !series.results.has(results[0]);
      if (currentReward || ended || (!liveHud && currentResult)) {
        discardChallenge();
        setChallengeEnded(true);
        Object.assign(series, { phase: 'settlement', deadline: now + settlementWaitMs });
      } else if (!liveHud || results.length || rewards.length) {
        pauseChallengeMovement();
        series.deadline ||= now + settlementWaitMs;
        return report(liveHud ? '等待本場戰鬥結束後核對結算。' : '等待本場戰鬥畫面或結算。');
      } else {
        const ownsBattle = raidScreenOwnsBattle(now);
        if (raidBattle?.seriesRound !== round || !isSoloRaidBattle(raidBattle)) {
          return finishSoloSeries('無法繼續核對本場單人戰鬥，已停止。');
        }
        if (raidBattle.stopped) return finishSoloSeries(raidBattle.message || '本場自動戰鬥已停止。');
        const unknown = readRaidCards(settings.getConfig(series.job), hud).type === 'unknown';
        series.deadline = unknown ? series.deadline || now + settlementWaitMs : 0;
        return tickRaid(now, false, undefined, ownsBattle);
      }
    }
    if (rewards.length) {
      if ((series.target || series.raid === zakumRaid) && results.length && !series.results.has(results[0]) && visible(results[0])) {
        const { block } = readSoloSeriesResult(series, results[0]);
        if (block) return finishSoloSeries(block);
      }
      return processSoloSeriesReward(series, rewards[0]);
    }
    if (results.length) return processSoloSeriesResult(series, results[0], now);
    report('等待本場通關寶箱或結算。');
  }

  function tickRaid(now, manual = false, panelJob, ownsBattle = raidScreenOwnsBattle(now)) {
    const challengeMode = settings.challengeBattle();
    const soloMode = selectedSoloRaid();
    if (!ownsBattle && !challengeMode) return false;
    if (futureBattle?.waitingForTeam) {
      hold([]);
      updateControls();
      if (!checkpoint?.blocked || manual) report(raidBoundaryStatus, true);
      return true;
    }
    if (ownsBattle || run || suspended || campPreset || minimapPreset) suspendOrdinaryBattle();
    const cardsOnly = raidBattle?.cardsOnly === true;
    if (!raidModeAllows() || !raidBattle || raidBattle.ended || !visible(raidBattle.hud) || checkpoint?.requiresCamp) {
      if (!raidModeAllows() && raidBattle?.running) stopRaid(cardsOnly ? cardsStoppedStatus : raidStoppedStatus);
      updateControls();
      const atSoloCamp = !ownsBattle && soloMode && presetCampHud();
      report(checkpoint?.requiresCamp ? manualBattleStatus :
        challengeMode && checkpoint?.blocked && !challengeEnded && !atSoloCamp ? raidStoppedStatus : raidBoundaryStatus,
        Boolean(checkpoint?.requiresCamp || challengeEnded || (!challengeMode && ownsBattle)));
      return true;
    }
    if (!checkpointReady) return true;
    if (cardsOnly) updateSoloRaidConfirmation();
    manual ||= Boolean(raidBattle.startRequested);
    const recoveryRequired = soloMode && raidBattle.cardRaid === soloMode && soloRaidRecoveryRequired && !raidBattle.manualRecovery;
    if (recoveryRequired && !manual && raidBattle.running) {
      stopRaid(soloRaidRecoveryStatus);
      return true;
    }
    // 重載時戰鬥畫面可能早於分頁識別回應，停止紀錄須以讀取後的 checkpoint 判斷。
    const stoppedSolo = soloMode && checkpoint?.stoppedSoloPrecheck;
    if (!raidBattle.running && !manual && (raidBattle.stopped || stoppedSolo || recoveryRequired)) {
      updateControls();
      const stopped = recoveryRequired ? soloRaidRecoveryStatus : raidBattle.message ?? (cardsOnly ? cardsStoppedStatus : raidStoppedStatus);
      const blocked = soloMode && raidBattle.cardRaid === soloMode && soloRaidEvidence?.hud === raidBattle.hud && soloRaidBlockReason();
      report(blocked && !stopped.includes(blocked) ? `${blocked}${stopped}` : stopped);
      return true;
    }
    if (settings.raidPlanMode() && !raidBattle.job) {
      const dragon = cardsOnly && settings.dragonBattle();
      const candidateJob = panelJob ?? settings.displayedRaidJob();
      const panelJobUsable = !raidBattle.jobConflict && (!dragon || dragonJobUsable(soloRaidEvidence?.dragonIdentity, candidateJob));
      if (manual && panelJob && cardsOnly && panelJobUsable &&
          raidInputScreen(raidBattle.hud)) {
        raidBattle.manualJob = raidBattle.job = panelJob;
      } else {
        const fallback = panelJobUsable && candidateJob;
        const help = fallback ? `也可按「接續本場」，使用面板「${fallback}」配法選卡。` : '';
        updateControls();
        const walking = dragon ? dragonCardsOnlyReason() : soloMode && cardsOnly ? '此場請自行走位。' : '';
        report(`${raidJobStatus}${help}${walking}`);
        return true;
      }
    }
    if (raidBattle.running && raidBattle.automatic && !settings.autoResume()) {
      stopRaid('已關閉本場自動接續。可按「接續本場」再啟用。');
      return true;
    }
    const paused = gamePaused();
    if (!raidBattle.running) {
      if (!manual && !settings.autoResume()) {
        updateControls();
        report(cardsOnly ? raidBoundaryStatus : '已辨識特殊副本，按「接續本場」開始自動戰鬥。');
        return true;
      }
      const config = settings.getConfig(raidBattle.job, raidBattle.soloDragon);
      if (!allowsFocus(config)) return true;
      if (paused) {
        updateControls();
        report('請關閉遊戲選單，再接續本場。', true);
        return true;
      }
      if (!cardsOnly && readRaidCards(config, raidBattle.hud).type === 'unknown') {
        updateControls();
        report('等待可操作的戰鬥畫面。請先手動處理其他遊戲視窗。', true);
        return true;
      }
      if (checkpoint) clearCheckpoint();
      cancelRaidRecording('已接續本場，座標未儲存。');
      const active = raidBattle.cards ??= { nextAt: 0, openingPicked: new Set() };
      active.config = config;
      active.soloDragon = raidBattle.soloDragon;
      active.openingTargets = rules.openingSkills(config.plan);
      if (!active.manualChoice?.requireManual) active.manualChoice = null;
      raidBattle.running = true;
      if (raidBattle.kind === 'zakum' && isSoloRaidBattle(raidBattle) && settings.zakumBattle()) {
        const useCoordinates = settings.useZakumCoordinates();
        if (raidBattle.useZakumCoordinates !== useCoordinates) raidBattle.zakumNorth = null;
        raidBattle.useZakumCoordinates = useCoordinates;
        if (useCoordinates) loadZakumRoute(raidBattle);
      }
      raidBattle.automatic = !manual;
      if (manual && recoveryRequired) raidBattle.manualRecovery = true;
      raidBattle.stopped = false;
      raidBattle.startRequested = false;
      raidBattle.message = undefined;
      if (!cardsOnly) watchChallengeHud(raidBattle.hud);
      updateControls();
    }
    const active = raidBattle.cards;
    const changedJob = raidBattle.job && active.config.job !== raidBattle.job;
    if (changedJob || active.soloDragon !== raidBattle.soloDragon) {
      deferCardRemoval(active);
      active.config = settings.getConfig(raidBattle.job, raidBattle.soloDragon);
      active.soloDragon = raidBattle.soloDragon;
      active.openingTargets = rules.openingSkills(active.config.plan);
      if (changedJob) {
        active.openingPicked.clear();
        active.pendingOpening = null;
      }
      active.cardView = null;
    }
    if (challengeInputAllowed(active)) advanceRaidCards(active, raidBattle.hud, now);
    else {
      deferCardRemoval(active);
      pauseChallengeMovement();
      active.cardView = null;
      if (paused) report(cardsOnly ? '自動選卡已暫停，等待遊戲選單關閉。' : '自動戰鬥已暫停，等待遊戲選單關閉。', true);
    }
    return true;
  }

  function raidCardLayers() {
    return [...document.querySelectorAll(`${dialogLayers}, [role=alertdialog]`)].filter(displayed);
  }

  function supportsBattleBuff() {
    return raidBattle?.cardsOnly || isSoloRaidBattle(raidBattle);
  }

  function readRaidCards(config, hud) {
    const layers = raidCardLayers();
    const screen = readCardScreen(config, layers, true);
    if (screen) {
      const { chooser, heading } = screen;
      const battleBuff = supportsBattleBuff() && heading === battleBuffTitle;
      const knownTitle = heading === '選一個起手技能' || /^本局等級提升!?(?:\s*Lv\.\s*[1-9]\d*)?$/u.test(heading) ||
        /^技能升級寶箱(?:\s*:\s*選一招升級)?$/u.test(heading) || /^戰鬥命令\s*:\s*選一招升級$/u.test(heading);
      if (!chooser || (!knownTitle && !battleBuff) || visibleText(exactControl(chooser, '.ic-title')) !== heading ||
          layers.some(layer => !layer.contains(chooser)) || clean(chooser.innerText).includes('等待隊友選好技能') ||
          screen.cardButtons.some(button => button.classList.contains('chosen') || !visible(button.querySelector('.ic-name'))) ||
          (!battleBuff && (screen.itemsOnly || screen.cards.some(card => /道具|物品/u.test(card.tag))))) return { type: 'unknown' };
      if (battleBuff) {
        const skip = one(battleBuffSkip, chooser, visible);
        return { ...screen, battleBuff: true, skip: skip?.matches('button.ic-btn') ? skip : null };
      }
      return screen;
    }
    if (layers.length) return { type: 'unknown' };
    return readStoredCards(hud, 'button.ih-pause.ih-lvup[aria-label="選升級卡"]', 'stored-upgrades') ??
      (supportsBattleBuff() ? readStoredCards(hud,
        'button.ih-pause.ih-lvup.ih-lvdock.ih-bfup[aria-label="選 BUFF 寶箱"]', 'stored-buff') : null) ??
      { type: 'battle', key: 'battle' };
  }

  function readStoredCards(hud, selector, kind) {
    const button = exactControl(hud, selector);
    const pending = visibleText(exactControl(button, '.ih-lvup-n'));
    if (!enabled(button) || !/^(?:[1-9]\d*|99\+)$/u.test(pending) || !exposedCard(button)) return null;
    return { type: 'stored-upgrades', key: `${kind}:${pending}`, button, buff: kind === 'stored-buff' };
  }

  function advanceRaidCards(active, hud, now, screen = readRaidCards(active.config, hud)) {
    if (screen.type !== 'battle') pauseChallengeMovement();
    const stable = observeCardView(screen, now, active);
    const pending = active.pending;
    if (raidBattle.lavaRemaining && screen.type === 'battle' && active.battleSince !== null && active.lastBattleCheck) {
      raidBattle.lavaRemaining = Math.max(0, raidBattle.lavaRemaining - Math.min(220, now - active.lastBattleCheck));
    }
    active.lastBattleCheck = screen.type === 'battle' ? now : null;
    active.battleSince = screen.type === 'battle' ? active.battleSince ?? now : null;
    if (pending?.takeButton && !pending.takeAccepted) pending.takeAccepted = pending.takeButton.classList.contains('chosen');
    if (now < active.nextAt || awaitingManualCard(active, screen, stable)) return;
    if (advanceCardRemoval(active, screen, now, stable)) return;
    const betweenHands = screen.type === 'battle' && now - active.battleSince < cardExitSettleMs;
    const sameControl = screen.type === 'cards' && pending?.type === 'cards' && pending.key === screen.key && !pending.takeButton;
    if (pending && (betweenHands || sameControl || !pendingProgress(pending, screen, stable, false))) {
      if (now > pending.expires) report('上一個選卡操作等待確認，可手動選卡後繼續。', true);
      return;
    }
    if (!confirmCardSubmission(active, pending, screen)) return;
    if (screen.type === 'cards') return handleCards(screen, now, stable, active);
    if (screen.type === 'stored-upgrades') return click(screen.button, screen, now,
      screen.buff ? '打開存著的 BUFF 寶箱。' : '打開存著的升級卡。', undefined, active);
    if (screen.type === 'unknown') return report('等待可操作的戰鬥畫面。');
    if (raidBattle.cardsOnly) return report(cardsRunningStatus());
    if (now - active.battleSince < cardExitSettleMs) return hold([]);
    walkChallenge(raidBattle, active.config, now);
  }

  function readPinkBeanSignals(hud, image, projection, pixelRatio) {
    const signals = rules.pinkBeanMinimapSignals(image, projection, pixelRatio);
    const pointers = [...hud.querySelectorAll('.ix-cp.ev[title]')].filter(visible);
    const hasPointer = (title, marker) => pointers.some(pointer =>
      pointer.title === title && visibleText(exactControl(pointer, '.ic b')) === marker);
    return {
      boss: visibleText(exactControl(hud, '.ih-boss .ih-boss-n')),
      mist: signals.mist || hasPointer('白石台', '台'),
      healing: signals.healing || hasPointer('治癒中的艾莉爾', '癒'),
      seated: signals.seated || hasPointer('寶座上的皮卡啾', '座'),
    };
  }

  function challengeMinimapFrame(canvas, motion, battle, now, passive = false) {
    const { kind, bodyCue, progressCue } = battle;
    const solo = kind === 'pinkbean' || kind === 'horntail';
    const soloZakum = kind === 'zakum' && isSoloRaidBattle(battle) && settings.zakumBattle();
    const geometry = minimapGeometry(canvas, solo);
    if (!geometry?.native) return null;
    const { width, height, pixelRatio, zoom } = geometry;
    if (motion.canvas !== canvas || motion.width !== width || motion.height !== height ||
        motion.pixelRatio !== pixelRatio || motion.zoom !== zoom) {
      if (!passive) {
        hold([]);
        if (kind === 'horntail') clearHorntailGate();
      }
      motion.copy ??= document.createElement('canvas');
      motion.copy.width = width;
      motion.copy.height = height;
      motion.context ??= motion.copy.getContext('2d', { willReadFrequently: true });
      Object.assign(motion, { canvas, width, height, pixelRatio, zoom, terrain: false, probedAt: -Infinity,
        position: null, sample: null, progress: null, objective: null, target: null, pulse: null, soloWalk: null, stalled: null });
    }
    const context = motion.context;
    if (!context) return null;
    let image;
    try {
      context.globalCompositeOperation = 'copy';
      context.drawImage(canvas, 0, 0);
      image = context.getImageData(0, 0, width, height);
    } catch (error) {
      if (solo || passive) return null;
      throw error;
    }
    if (passive || solo || (!motion.terrain && now - motion.probedAt >= 520)) {
      motion.probedAt = now;
      motion.terrain = rules.challengeTerrainMatches(kind, image, pixelRatio);
    }
    if (!motion.terrain) return { projection: null };
    const projection = rules.challengeProjection(kind, width, height, pixelRatio);
    const marks = rules.analyzeMinimap(image, null, pixelRatio, false, undefined, motion.work, true, true, false,
      soloZakum || (solo && !passive) ? kind : true);
    const tracked = motion.target;
    const advanced = tracked && progressCue !== null && tracked.progressCue !== null && progressCue > tracked.progressCue;
    const reference = kind === 'zakum' && !advanced && !tracked?.engaged &&
      (tracked?.bossReference ?? (bodyCue ? { x: 0, y: -380 } : null));
    if (reference && marks.player && !marks.enemies.some(marker => marker.boss &&
        distance(projection.toWorld(marker), reference) <= 2.4 * pixelRatio / projection.scale)) {
      const boss = rules.coveredZakumBoss(image, projection, marks.player, pixelRatio, reference);
      if (boss) marks.enemies.push(boss);
    }
    const signals = kind === 'pinkbean' ? readPinkBeanSignals(battle.hud, image, projection, pixelRatio) : null;
    return { projection, marks, signals, image };
  }

  function confirmChallengePosition(motion, position, now) {
    if (!position) {
      motion.sample = motion.position = null;
      return null;
    }
    if (motion.position && distance(motion.position, position) <= 190) return position;
    motion.position = null;
    if (!motion.sample || distance(motion.sample.position, position) > 95 || now - motion.sample.lastAt > 360) {
      motion.sample = { position, since: now, lastAt: now };
      return null;
    }
    motion.sample.lastAt = now;
    // 起步前等待定位穩定。光是重讀同一張圖，不會延長後續方向鍵的有效時間。
    return now - motion.sample.since >= 250 ? position : null;
  }

  function challengeCast(motion, config, enemies, position, now) {
    const ranges = config.job === '英雄' ? { [heroCastSkill]: heroCastRange } : standingCastRanges[config.job];
    if (!ranges || now < (motion.castRetryAt ?? 0)) return null;
    const icons = document.querySelectorAll(hudSkillIcons);
    if (motion.cast && now < motion.cast.until && standingCastHudState(icons, motion.cast.name) === 'ready') return motion.cast.name;
    if (motion.cast) {
      motion.cast = null;
      motion.castRetryAt = now + 950;
      return null;
    }
    const name = Object.keys(ranges).find(name => standingCastHudState(icons, name) === 'ready' &&
      enemies.some(enemy => distance(position, enemy) <= ranges[name]));
    if (name) motion.cast = { name, until: now + 950 };
    return name ?? null;
  }

  function watchChallengeProgress(motion, keys, position, objective, now, casting, zakumPointToken = null) {
    const progress = motion.progress;
    if (casting) {
      if (progress) {
        progress.at += now - progress.lastAt;
        progress.lastAt = now;
      }
      return false;
    }
    const sameZakumPoint = zakumPointToken && progress?.zakumPointToken === zakumPointToken;
    if (!keys.length && !sameZakumPoint) {
      if (!motion.stalled) motion.progress = null;
      return false;
    }
    const moved = progress && distance(progress.position, position) >= 30;
    if (!progress || moved || (!sameZakumPoint && (progress.reason !== objective.reason || progress.zakumPointToken !== zakumPointToken))) {
      motion.progress = keys.length ? { position, at: now, lastAt: now, reason: objective.reason, zakumPointToken } : null;
      if (moved) motion.attempts = 0;
      return false;
    }
    progress.lastAt = now;
    if (now - progress.at < 1050) return false;
    motion.progress = null;
    motion.blocked = keys.join(' ');
    motion.blockedUntil = now + 1100;
    motion.attempts = (motion.attempts ?? 0) + 1;
    if (motion.attempts >= 2) motion.stalled = { position, goal: objective.goal };
    return true;
  }

  function challengeTarget(motion, enemies, position, markerWorld, progressCue, now, zakumWalk = null, preferCurrentBoss = false) {
    const tracked = motion.target;
    if (!tracked) return {};
    let nearest = Math.max(55, Math.min(108, 2.4 * markerWorld));
    let matched = null;
    for (const enemy of enemies) {
      if (enemy.kind !== tracked.point.kind) continue;
      const moved = distance(enemy, tracked.point);
      if (moved < nearest) {
        nearest = moved;
        matched = enemy;
      }
    }
    if (matched) {
      const approached = zakumWalk && motion.objective?.reason === 'enemy' &&
        zakumWalk.startedAt !== null && zakumWalk.at > zakumWalk.startedAt;
      const engaged = tracked.engaged || approached;
      // 紅點被白點蓋住時重心可能偏移。仍有同一首領且位移不超過一格時，沿用原中心確認站位。
      const useBossReference = !preferCurrentBoss || matched.obscured;
      const anchor = useBossReference && zakumWalk && engaged && matched.boss && tracked.bossReference &&
        distance(position, matched) <= 5 * markerWorld && distance(matched, tracked.bossReference) <= markerWorld
        ? tracked.bossReference : matched;
      const remainsClose = engaged && nearest <= 58 && distance(position, anchor) <= Math.min(168, 146 + 0.6 * markerWorld);
      tracked.point = matched;
      if (matched.boss && !matched.obscured && (!remainsClose || anchor === matched)) tracked.bossReference = matched;
      tracked.missingAt = null;
      if (progressCue !== null) tracked.progressCue = progressCue;
      return remainsClose ? { covered: anchor, preferred: matched } : { preferred: matched };
    }
    if (progressCue !== null && tracked.progressCue !== null && progressCue > tracked.progressCue) {
      motion.target = null;
      return {};
    }
    tracked.missingAt ??= now;
    const elapsed = now - tracked.missingAt;
    const withinMarkerOverlap = distance(position, tracked.point) <= Math.min(205, 152 + 1.5 * markerWorld);
    if (withinMarkerOverlap && elapsed < 800) return { covered: tracked.point };
    if (elapsed < 240) return { waiting: true };
    motion.target = null;
    return {};
  }

  function challengePulse(motion, signature, objective, desired, position, now) {
    if (!desired.length) return 0;
    const prior = motion.pulse;
    const duration = objective.layout.obstacles
      ? Math.min(86, Math.max(36, Math.floor(distance(position, objective.waypoint) * 0.95)))
      : objective.reason === 'gate' || objective.target?.obscured ? 72 : 96;
    if (!prior || prior.signature !== signature) {
      motion.pulse = { signature, at: now, retried: false };
      return duration;
    }
    // 同一畫格偶爾只差不到一個像素。在遠離攻擊點時只准一次短補步。
    const close = objective.target && distance(position, objective.target) <= 205;
    if (prior.retried || now - prior.at < 285 || close) return 0;
    prior.retried = true;
    return Math.min(duration, 66);
  }

  function observeSoloRaidWalk(motion, position, now, worldPerPixel) {
    const walk = motion.soloWalk ??= { position, at: now, startedAt: null, speed: 0, correctionAt: null, retried: false };
    const moved = distance(walk.position, position);
    if (moved < Math.max(5, worldPerPixel / 3)) return walk;
    const elapsed = now - Math.max(walk.at, walk.startedAt ?? walk.at);
    walk.speed = walk.startedAt !== null && elapsed > 0 ? Math.min(1.3, moved / elapsed) : 0;
    Object.assign(walk, { position, at: now, correctionAt: null, retried: false });
    return walk;
  }

  function observeDragonGatePace(walk, objective, desired, position) {
    const { goal, waypoint, reason, recorded } = objective;
    if (reason !== 'gate' || goal !== waypoint || recorded) {
      walk.dragonGatePace = null;
      return null;
    }
    const remaining = distance(position, goal);
    if (walk.dragonGatePace?.goal !== goal) walk.dragonGatePace = { goal, remaining, at: walk.at, samples: 0 };
    const pace = walk.dragonGatePace;
    if (pace.at !== walk.at) {
      // 只用同一路段持續按鍵時的本人位移估速，短步之間的停頓不算低速。
      if (pace.continuous && desired.length === held.size && desired.every(key => held.has(key))) {
        pace.samples = pace.remaining - remaining >= 5 && walk.speed > 0 && walk.speed <= 0.35 ? Math.min(2, pace.samples + 1) : 0;
      } else if (remaining > pace.remaining + 5) pace.samples = 0;
      Object.assign(pace, { remaining, at: walk.at });
    }
    return pace;
  }

  function holdSoloRaidWalk(walk, objective, desired, position, now, casting, dragon = false) {
    if (!desired.length) {
      walk.dragonGatePace = null;
      if ((objective.arrived || casting) && walk.startedAt !== null && walk.at > walk.startedAt &&
          now - walk.at < soloRaidPositionHoldMs) {
        Object.assign(walk, { startedAt: null, speed: 0, correctionAt: null, retried: false });
      }
      hold([]);
      return true;
    }
    walk.startedAt ??= now;
    // 原生小圖約每 200ms 才更新一次。只用本人位移續期，怪物像素改變不算。
    const expiresIn = Math.max(walk.startedAt, walk.at) + soloRaidPositionHoldMs - performance.now();
    if (expiresIn <= 0) {
      hold([]);
      return false;
    }
    const retry = walk.correctionAt !== null;
    if (retry) {
      if (held.size && (desired.length !== held.size || !desired.every(key => held.has(key)))) hold([]);
      // 小倍率的一次短步可能未跨過半像素，等下一張小圖再容許一次補正。
      if (walk.retried || now - walk.correctionAt < 235) return true;
    }
    const dx = Number(desired.includes('ArrowRight')) - Number(desired.includes('ArrowLeft'));
    const dy = Number(desired.includes('ArrowDown')) - Number(desired.includes('ArrowUp'));
    const length = Math.hypot(dx, dy);
    const speed = Math.max(0.76, walk.speed);
    const travel = speed * soloRaidPositionHoldMs;
    const ahead = ((objective.waypoint.x - position.x) * dx + (objective.waypoint.y - position.y) * dy) / length;
    const projected = { x: position.x + travel * dx / length, y: position.y + travel * dy / length };
    const approachingGate = objective.reason === 'gate' && distance(position, objective.goal) < travel + 45;
    const gatePace = dragon ? observeDragonGatePace(walk, objective, desired, position) : null;
    if (!retry && !approachingGate && ahead > travel + 24 && rules.challengePassage(objective.layout, position, projected)) {
      if (gatePace) gatePace.continuous = true;
      hold(desired, expiresIn);
    } else {
      // 轉角及終點只走短步，等本人位置更新再調整方向。
      if (gatePace) gatePace.continuous = false;
      if (retry) walk.retried = true;
      else walk.correctionAt = now;
      const limit = approachingGate ? 70 : 88;
      let duration = Math.max(32, Math.min(limit, (ahead - 8) / speed));
      if (approachingGate && gatePace?.samples === 2) {
        const slowDuration = Math.min(155, (ahead - 8) / speed, expiresIn);
        const step = speed * slowDuration;
        const next = { x: position.x + step * dx / length, y: position.y + step * dy / length };
        if (slowDuration > duration && rules.challengePassage(objective.layout, position, next)) duration = slowDuration;
      }
      hold(desired, Math.min(expiresIn, duration));
    }
    return true;
  }

  function holdZakumWalk(walk, objective, desired, position, now, casting, markerWorld) {
    const awaitingPosition = walk.waitPosition === walk.position;
    if (!desired.length) {
      const arrived = objective.arrived && objective.reason !== 'waiting';
      if (!awaitingPosition && (arrived || casting)) {
        if (arrived) walk.zakumStep = null;
        return holdSoloRaidWalk(walk, objective, desired, position, now, casting);
      }
      // 敵點暫時消失並不代表已到站。曾放鍵的同一個白點不能因怪物刷新重新起步。
      if (walk.startedAt !== null) walk.waitPosition ??= walk.position;
      hold([]);
      return true;
    }
    walk.startedAt ??= now;
    const expiresIn = Math.max(walk.startedAt, walk.at) + soloRaidPositionHoldMs - performance.now();
    if (awaitingPosition || expiresIn <= 0) {
      hold([]);
      return false;
    }
    walk.waitPosition = null;
    const lastStep = walk.zakumStep;
    if (lastStep?.reason === objective.reason && (now < lastStep.recheckAt || walk.position === lastStep.position)) {
      if (held.size && (desired.length !== held.size || !desired.every(key => held.has(key)))) hold([]);
      return true;
    }
    const dx = Number(desired.includes('ArrowRight')) - Number(desired.includes('ArrowLeft'));
    const dy = Number(desired.includes('ArrowDown')) - Number(desired.includes('ArrowUp'));
    const length = Math.hypot(dx, dy);
    const x = objective.waypoint.x - position.x;
    const y = objective.waypoint.y - position.y;
    const ahead = (x * dx + y * dy) / length;
    const across = (x * dy - y * dx) / length;
    const attack = objective.target && objective.waypoint === objective.target;
    const finalStep = objective.waypoint === objective.goal;
    const radius = attack ? (objective.target.obscured ? 156 : 146) - Math.min(18, markerWorld * 0.5) :
      finalStep && objective.reason === 'lava' ? 42 : finalStep && objective.recorded ? 22 : 8;
    const remaining = ahead - Math.sqrt(Math.max(0, radius ** 2 - across ** 2));
    const speed = Math.max(0.82, walk.speed);
    const travel = speed * soloRaidPositionHoldMs;
    const projected = { x: position.x + travel * dx / length, y: position.y + travel * dy / length };
    if (!objective.target?.obscured && remaining > travel + 24 && rules.challengePassage(objective.layout, position, projected)) {
      walk.zakumStep = null;
      hold(desired, expiresIn);
    } else {
      // 終點只走短步。放鍵後等一張原生小圖，免得用短步尚未結束的位置再補按。
      const limit = objective.reason === 'gate' ? 76 : objective.reason === 'lava' || objective.target?.obscured ? 86 : 120;
      const duration = Math.min(expiresIn, Math.max(38, Math.min(limit, remaining / speed)));
      hold(desired, duration);
      walk.zakumStep = { recheckAt: performance.now() + duration + 215, position: walk.position, reason: objective.reason };
    }
    return true;
  }

  function walkHorntailBoss(motion, battle, cue, frame, position, enemies, now) {
    const census = cue.activity + cue.down;
    if (motion.dragonFocus?.census !== census) motion.dragonFocus = { census, visited: new Set(), label: null, arrivedAt: null };
    const focus = motion.dragonFocus;
    if (cue.percent != null) {
      if (focus.percent != null && cue.percent < focus.percent && focus.arrivedAt !== null) focus.arrivedAt = now;
      focus.percent = cue.percent;
    }
    if (focus.arrivedAt !== null && now - focus.arrivedAt >= (cue.activity === 'heads' ? 6500 : 9500)) {
      focus.visited.add(focus.label);
      focus.label = focus.arrivedAt = null;
    }
    const map = { image: frame.image, projection: frame.projection, ratio: motion.pixelRatio };
    const names = horntailBossNames(battle.hud);
    let objective = rules.horntailBossObjective(cue, position, enemies, map, names, focus, motion.objective, battle.dragonRoute);
    if (!objective && focus.visited.size) {
      focus.visited.clear();
      objective = rules.horntailBossObjective(cue, position, enemies, map, names, focus, motion.objective, battle.dragonRoute);
    }
    if (focus.label !== objective?.label) focus.arrivedAt = null;
    focus.label = objective?.label ?? null;
    if (objective?.arrived) focus.arrivedAt ??= now;
    return objective;
  }

  function horntailBossNames(hud) {
    return [...hud.querySelectorAll('.ih-boss .ih-boss-n, .ih-bossx .ih-bx-n')].map(element =>
      visibleText(element).replace(/^(?:最終 )?BOSS\s*[・·]\s*/u, '').replace(/\s+Lv\.\s*\d+$/u, ''));
  }

  const challengeEnemies = frame => frame.marks.enemies.map(point => ({
    ...frame.projection.toWorld(point), boss: point.boss, kind: point.kind, obscured: point.obscured,
  }));

  function horntailCueChanged(battle) {
    const prior = battle.kind === 'horntail' && battle.motion?.dragonCue;
    if (!prior) return false;
    const text = visibleText(battle.hud.querySelector('.ih-next'));
    if (text === prior.text) return false;
    const cue = rules.horntailCue(text);
    return !cue || ['activity', 'room', 'exit', 'wave', 'down', 'keyAlive'].some(field => prior[field] !== cue[field]);
  }

  function noteHorntailRoomCue(battle, room, cue, now) {
    if (room && cue.room && cue.activity !== 'gate' && cue.room !== battle.dragonRoom &&
        (cue.room === room || room === battle.dragonRoom)) {
      // 新房提示有時比白點先更新，有時在白點穩定前就改顯示通用開門文字。
      battle.dragonEnteringCue = { room: cue.room, at: now };
    }
  }

  function confirmHorntailRoom(battle, room, cue, now) {
    if (battle.dragonRoom !== room) {
      const entry = battle.dragonEnteringCue;
      const ownFight = entry?.room === room && now - entry.at <= horntailRoomCueWindowMs;
      // 進入新房後，無房號的門提示須等本房戰鬥證據。首次進場可從迷宮一開始。
      battle.dragonGateLocked = (Boolean(battle.dragonRoom) || room !== 'maze1') && !ownFight;
      battle.dragonEnteringCue = null;
      battle.dragonRoom = room;
    }
    if (cue.activity !== 'gate' && cue.room === room) battle.dragonGateLocked = false;
  }

  const horntailGateLocked = (battle, cue) => cue.exit === 'next' && battle.dragonGateLocked;

  function clearHorntailGate() {
    if (horntailGate.hidden) return;
    horntailGate.hidden = true;
    updateCompactStatus();
  }

  function markHorntailGate(canvas, projection, pixelRatio, goal, position) {
    const { left, top, width, height } = canvas.getBoundingClientRect();
    const gate = projection.toMinimap(goal);
    const player = projection.toMinimap(position);
    const playerRadius = 4.6 * pixelRatio * Math.max(width / canvas.width, height / canvas.height);
    const radius = Math.max(7, playerRadius + 5);
    horntailGate.style.cssText = `left:${left + gate.x * width}px;top:${top + gate.y * height}px;` +
      `--gate-size:${2 * radius}px;--player-radius:${playerRadius}px;` +
      `--player-x:${radius + (player.x - gate.x) * width}px;--player-y:${radius + (player.y - gate.y) * height}px;`;
    horntailGate.hidden = false;
  }

  function raidCoordinateBlock(battle) {
    if (battle.running || !battle.stopped || held.size) return '請先按 F8 或「停止」，再手動走到記錄位置。';
    if (!document.hasFocus() || document.hidden || playerArrows.size) return '請回到遊戲分頁並放開方向鍵。';
    if (battleHealth() === 0 || challengeEnded || isSpectating(battle.hud) || raidTransitionPresent()) {
      return '死亡、觀戰、轉場及結算時無法記錄。';
    }
    if (gamePaused() || battleOverlayPresent() || raidCardLayers().length) return '請先關閉選卡或遊戲視窗。';
    return '';
  }

  function raidCoordinateFrame(battle, motion, now) {
    const canvas = exactControl(battle.hud, '.ix-mini canvas');
    if (!visible(canvas)) return { error: '請顯示原生小地圖。' };
    if (motion.battle !== battle) Object.assign(motion, { battle, position: null, sample: null });
    const frame = challengeMinimapFrame(canvas, motion, battle, now, true);
    if (!frame?.projection || !frame.marks.player) {
      motion.position = motion.sample = null;
      return { error: frame?.projection ? '目前無法辨識唯一的本人白點。' : '無法核對地形。可放大地圖或隱藏掉落後再確認。' };
    }
    const geometry = [canvas.width, canvas.height, motion.pixelRatio, motion.zoom].join(':');
    return { frame, canvas, geometry, player: frame.projection.toWorld(frame.marks.player) };
  }

  function horntailCoordinatesAt(now, motion) {
    const battle = raidBattle;
    const hud = battle?.hud;
    const soloRequired = (soloRaidEvidence?.targetDifficulty || settings.soloDifficulty()) ?
      '記點限已確認的單人龍王。' : '記點限已確認的單人普通龍王。';
    if (!settings.dragonBattle() || battle?.kind !== 'horntail' || !battle.soloDragon || !battle.job ||
        !visible(hud) || hud !== exactControl(document, '#hud .ih') || soloRaidEvidence?.hud !== hud ||
        soloRaidEvidence.raid !== horntailRaid) return { error: soloRequired };
    if (!sameDragonBattle(battle)) return { error: '等待本場戰鬥畫面穩定。' };
    const identity = observeSoloRaidEvidence(hud, horntailRaid);
    if (soloRaidBlockReason() || !dragonJobUsable(identity, battle.job)) return { error: soloRequired };
    const block = raidCoordinateBlock(battle);
    if (block) return { error: block };
    const progressNode = exactControl(hud, '.ih-next');
    const cue = rules.horntailCue(visibleText(progressNode));
    if (!cue) return { error: '目前的龍王進度無法確認。' };
    const { error, frame, canvas, geometry, player } = raidCoordinateFrame(battle, motion, now);
    if (error) return { error };
    noteHorntailRoomCue(battle, rules.horntailRoom(player), cue, now);
    const position = confirmChallengePosition(motion, player, now);
    if (!position) return { error: '等待本人的世界座標穩定。' };
    motion.position = position;
    const room = rules.horntailRoom(position);
    if (!room) return { error: '房間位置與進度尚未吻合。' };
    confirmHorntailRoom(battle, room, cue, now);
    if (cue.room && cue.room !== room) return { error: '房間位置與進度尚未吻合。' };
    let stand = null;
    if (cue.room === room && cue.activity !== 'gate') {
      if (room === 'boss') {
        const map = { image: frame.image, projection: frame.projection, ratio: motion.pixelRatio };
        const focus = { visited: new Set(), arrivedAt: null };
        const objective = rules.horntailBossObjective(cue, position, challengeEnemies(frame), map, horntailBossNames(hud), focus);
        stand = objective?.recordKey;
      } else stand = `stand:${room}`;
    }
    const gate = rules.horntailGatePoint(room, cue, horntailGateLocked(battle, cue));
    const progress = [cue.activity, cue.room, cue.exit, cue.wave, cue.down, cue.keyAlive].join(':');
    return { battle, canvas, geometry, position, progress, progressNode, room, areaName: rules.horntailRoomName(room), stand, gate };
  }

  function zakumCoordinatesAt(now, motion) {
    const battle = raidBattle;
    const hud = battle?.hud;
    const required = '記點限已確認可自動戰鬥的炎魔場。';
    if (!settings.zakumBattle() || battle?.kind !== 'zakum' || battle.cardRaid !== zakumRaid || battle.cardsOnly || !battle.job ||
        !visible(hud) || hud !== exactControl(document, '#hud .ih') || soloRaidEvidence?.hud !== hud ||
        soloRaidEvidence.raid !== zakumRaid) return { error: required };
    const identity = observeSoloRaidEvidence(hud, zakumRaid);
    if (soloRaidBlockReason() || (identity.job && identity.job !== battle.job)) return { error: required };
    const block = raidCoordinateBlock(battle);
    if (block) return { error: block };
    const progressNode = exactControl(hud, '.ih-next');
    const hint = visibleText(progressNode);
    const banner = exactControl(hud, '.ix-ann .ix-ann-in');
    const announcement = visibleText(banner?.querySelector(':scope > b > span'));
    if (battle.lavaRemaining > 0 || announcement === '熔岩上漲') return { error: '熔岩危險期間無法記錄。' };
    const boss = visibleRaidBoss(hud);
    const phase = rules.zakumWave(hint, announcement, boss);
    const standId = `stand:${phase}`;
    const gateId = `gate:${phase}`;
    const definition = rules.zakumPoints[standId] ?? rules.zakumPoints[gateId];
    if (!progressNode || (battle.prechecked && battle.prechecked.progress !== progressNode) || phase !== battle.phase || !definition) {
      return { error: '目前的炎魔進度無法確認。' };
    }
    const { error, frame, canvas, geometry, player } = raidCoordinateFrame(battle, motion, now);
    if (error) return { error };
    const position = confirmChallengePosition(motion, player, now);
    if (!position) return { error: '等待本人的世界座標穩定。' };
    motion.position = position;
    const objective = rules.challengeObjective('zakum', phase, position, challengeEnemies(frame));
    const target = objective?.reason === 'enemy' ? objective.target : null;
    const stand = target && rules.zakumPoint(standId, position) ? standId : null;
    const gate = objective?.reason === 'gate' && !objective.arrived && rules.zakumPoint(gateId, position) ? gateId : null;
    const passedGateEntrance = objective?.reason === 'gate' && (objective.arrived || position.y <= objective.layout.gateInfo[0]);
    const help = passedGateEntrance ? '已進入通道，請繼續前進，等下一階段再記錄。' :
      definition.gate ? '請站在已開通道南側的本區可走位置，離入口約 150 至 500 世界單位。' :
      target ? '請站在本區可走位置並避開通道入口。' : '請在本區等候可確認的攻擊目標。';
    const progress = `${phase}:${boss ?? ''}`;
    const intro = banner?.classList.contains('intro') ? banner : null;
    return { battle, canvas, geometry, position, progress, progressNode, intro, room: phase, areaName: definition.name, target, stand, gate, help };
  }

  const formatRaidPoint = ({ x, y }) => `X ${Math.round(x)}，Y ${Math.round(y)}`;

  function showRaidSavedPoints(editor, selected = editor.saved.value) {
    const points = settings.loadRaidPoints(editor.raid);
    const options = Object.entries(points ?? {}).map(([id, point]) =>
      new Option(`${editor.points[id].label} · ${formatRaidPoint(point)}`, id));
    editor.saved.replaceChildren(new Option(points ? '選擇自訂座標' : '無法讀取本機座標', ''), ...options);
    if (points?.[selected]) editor.saved.value = selected;
    editor.restore.disabled = !editor.saved.value;
  }

  function cancelRaidRecording(message) {
    if (!raidRecording) return;
    raidRecording.editor.status.textContent = message;
    raidRecording = null;
  }

  function raidPointError(raid, type, room) {
    if (raid === 'zakum') return type === 'gate' ? '請站在已開通道南側約 150 至 500 世界單位的本區可走位置。' :
      '請站在本區可走位置，並確認可見的攻擊目標。';
    if (type === 'gate') return '請站在已開門前約 150 至 500 世界單位的可走區。';
    return room === 'boss' ? '請站在可接近該部位的攻擊位置。' : '請站在本房可走區域，避開傳送門。';
  }

  function startRaidRecording(editor, type) {
    if (raidRecording) return;
    const now = performance.now();
    const sample = editor.sample(now, editor.motion);
    const id = sample[type];
    if (sample.error || !id || !editor.validate(id, sample.position)) {
      editor.status.textContent = sample.error || raidPointError(editor.raid, type, sample.room);
      return;
    }
    raidRecording = { ...sample, editor, id, type, at: now, lastAt: now };
    editor.status.textContent = `請站穩，正在核對${editor.points[id].label}。`;
    for (const button of Object.values(editor.buttons)) button.disabled = true;
  }

  function updateRaidCoordinates(now) {
    const editor = raidCoordinateEditors.find(({ details }) => details.open && !details.hidden);
    if (!editor || minimized) {
      cancelRaidRecording('已關閉座標面板，座標未儲存。');
      return;
    }
    const sample = editor.sample(now, editor.motion);
    const recording = raidRecording;
    if (recording) {
      const { id, type } = recording;
      if (now - recording.at > raidRecordTtlMs || now - recording.lastAt > 360) {
        cancelRaidRecording('取樣逾時，座標未儲存。');
      } else if (sample.error) cancelRaidRecording(sample.error);
      else if (editor !== recording.editor || sample.battle !== recording.battle || sample.canvas !== recording.canvas ||
          sample.geometry !== recording.geometry || sample.progressNode !== recording.progressNode || sample.intro !== recording.intro ||
          sample.room !== recording.room || sample.progress !== recording.progress || sample[type] !== id ||
          (recording.target && (!sample.target || sample.target.kind !== recording.target.kind || distance(recording.target, sample.target) > 130))) {
        cancelRaidRecording('畫面、區域或目標已改變，座標未儲存。');
      } else if (distance(sample.position, recording.position) > 24) {
        cancelRaidRecording('站位仍在移動，座標未儲存。');
      } else if (now - recording.at >= raidRecordStableMs) {
        raidRecording = null;
        const point = { x: Math.round(sample.position.x), y: Math.round(sample.position.y) };
        if (!editor.validate(id, point)) editor.status.textContent = raidPointError(editor.raid, type, sample.room);
        else {
          const saved = settings.saveRaidPoint(editor.raid, id, point);
          const label = editor.points[id].label;
          editor.status.textContent = saved ? `${saved.replaced ? '已更新' : '已記錄'}${label} · ${formatRaidPoint(point)}。` :
            '瀏覽器無法儲存座標，請確認本機儲存可用。';
          if (saved) showRaidSavedPoints(editor, id);
        }
      } else recording.lastAt = now;
    }
    const names = [sample.stand, sample.gate].filter(Boolean).map(id => editor.points[id].label).join('、');
    const waiting = sample.help ?? '等待可確認的攻擊目標或樹門。';
    const text = sample.error || `${sample.areaName} · ${formatRaidPoint(sample.position)}。` + (names ? `可記錄${names}。` : waiting);
    if (editor.worldPosition.textContent !== text) editor.worldPosition.textContent = text;
    for (const [type, button] of Object.entries(editor.buttons)) button.disabled = Boolean(raidRecording || !sample[type]);
  }

  function routeHorntailGate(objective, position, route) {
    if (!route) return objective;
    if (objective?.reason !== 'gate') {
      route.activeGate = null;
      return objective;
    }
    const { recordKey } = objective;
    const saved = route.points[recordKey];
    if (!saved || route.skipped.has(recordKey)) return objective;
    const via = rules.horntailGateWaypoint(objective, position, saved, route.activeGate === recordKey);
    if (via && rules.challengeMovement(via, position).length) {
      route.activeGate = recordKey;
      return via;
    }
    route.activeGate = null;
    route.skipped.add(recordKey);
    return objective;
  }

  function walkHorntailRoom(motion, battle, room, cue, frame, position, enemies, now) {
    const route = battle.dragonRoute;
    const map = { image: frame.image, projection: frame.projection, ratio: motion.pixelRatio };
    const gateLocked = horntailGateLocked(battle, cue);
    let objective = rules.horntailObjective(room, cue, position, enemies, gateLocked, map, route);
    if (objective?.recorded && objective.reason === 'enemy' && objective.arrived) {
      const id = objective.recordKey;
      const progress = cue.activity === 'elders' ? cue.down : cue.activity === 'wave' ? `${cue.wave}:${cue.remaining}` : null;
      const previous = motion.dragonRecordedStand;
      if (previous?.id !== id || previous.progress !== progress) motion.dragonRecordedStand = { id, progress, at: now };
      const elapsed = now - motion.dragonRecordedStand.at;
      const outOfReach = distance(position, objective.target) > 146 ||
        !rules.challengePassage(objective.layout, position, objective.target);
      if ((outOfReach && elapsed >= 330) || (progress !== null && elapsed >= 5000)) {
        route.skipped.add(id);
        objective = rules.horntailObjective(room, cue, position, enemies, gateLocked, map, route);
      }
    } else motion.dragonRecordedStand = null;
    return routeHorntailGate(objective, position, route);
  }

  function loadZakumRoute(battle) {
    const route = battle.zakumRoute ??= { skipped: new Set() };
    route.points = settings.loadRaidPoints('zakum') ?? {};
    return route;
  }

  const zakumSavedPointToken = (id, { x, y }) => `${id}:${x}:${y}`;

  function followZakumPoint(battle, motion, objective, position, selection, now) {
    const route = battle.zakumRoute ?? loadZakumRoute(battle);
    const reason = objective?.reason;
    const id = `${reason === 'gate' ? 'gate' : 'stand'}:${battle.phase}`;
    const point = route.points[id];
    const target = objective?.target ?? selection.preferred;
    const canFollow = point && !battle.lavaRemaining && (reason === 'gate' || (reason === 'enemy' && target));
    if (!canFollow) {
      motion.zakumRecordedStand = null;
      return objective;
    }
    const token = zakumSavedPointToken(id, point);
    if (route.skipped.has(token)) return objective;
    const recorded = rules.zakumRecordedObjective(id, point, objective, position, target, motion.objective);
    if (!recorded || (!recorded.arrived && !rules.challengeMovement(recorded, position).length)) {
      route.skipped.add(token);
      motion.zakumRecordedStand = null;
      return objective;
    }
    if (reason === 'enemy' && recorded.arrived) {
      const bossPercent = visibleText(exactControl(battle.hud, '.ih-boss:not([hidden]) .ih-boss-p')).match(/^(\d+(?:\.\d+)?)%$/u);
      const progress = battle.progressCue ?? (bossPercent ? Number(bossPercent[1]) : null);
      const reachable = distance(position, target) <= (target.obscured ? 156 : 146) &&
        rules.challengePassage(recorded.layout, position, target);
      const previous = motion.zakumRecordedStand;
      if (previous?.token !== token || previous.progress !== progress || previous.reachable !== reachable) {
        motion.zakumRecordedStand = { token, progress, reachable, at: now };
      }
      const elapsed = now - motion.zakumRecordedStand.at;
      if ((!reachable && elapsed >= 330) || elapsed >= 5000) {
        route.skipped.add(token);
        motion.zakumRecordedStand = null;
        return objective;
      }
    } else motion.zakumRecordedStand = null;
    return { ...recorded, zakumPointToken: token };
  }

  function followZakumNorth(battle, objective, position, now) {
    if (battle.zakumNorth?.clearing) return objective;
    const north = rules.zakumNorthObjective(battle.phase, position);
    if (!north) return objective;
    const route = battle.zakumNorth ??= { phase: battle.phase };
    const hint = visibleText(exactControl(battle.hud, '.ih-next'));
    const bossHealth = visibleText(exactControl(battle.hud, '.ih-boss:not([hidden]) .ih-boss-p'));
    const progress = `${hint}\n${bossHealth}`;
    if (!north.arrived || progress !== route.progress || now - route.lastAt > 480) route.waitingAt = now;
    Object.assign(route, { progress, lastAt: now });
    if (objective?.target && !objective.arrived && now - route.waitingAt >= zakumNorthWaitMs) {
      // 清完這一區再前往下一道門，避免打怪途中又往原等待位置折返。
      route.clearing = true;
      return objective;
    }
    return north;
  }

  function walkChallenge(battle, config, now) {
    const canvas = exactControl(battle.hud, '.ix-mini canvas');
    const bean = battle.kind === 'pinkbean';
    const dragon = battle.kind === 'horntail';
    const zakum = battle.kind === 'zakum';
    const soloZakum = zakum && isSoloRaidBattle(battle) && settings.zakumBattle();
    const useZakumCoordinates = soloZakum && (battle.useZakumCoordinates ??= settings.useZakumCoordinates());
    const northward = soloZakum && !useZakumCoordinates;
    const hint = dragon ? visibleText(battle.hud.querySelector('.ih-next')) : '';
    const cue = dragon ? rules.horntailCue(hint) : null;
    const phase = dragon ? cue?.activity : battle.phase;
    const canWalk = phase && visible(canvas) && challengeMovementAllowed();
    if ((bean || dragon) && (canWalk || (!phase && soloRaidCombatVerified(battle))) &&
        advanceMinimapZoom(battle.hud, canvas, 2.4, now)) {
      pauseChallengeMovement();
      return;
    }
    if (!canWalk) {
      observeMinimapLocation(battle.hud, canvas, null, 2.4, now);
      pauseChallengeMovement();
      if (bean && battle.cue?.controlled) return report('受到昏迷、混亂或誘惑影響，已停步。');
      if (bean && !battle.phase && battle.cue) return report('等待皮卡啾下一階段，已停步。');
      if (dragon && !cue) return report('等待辨識龍王關卡進度，已停步。');
      if (dragon && !visible(canvas)) return report('等待顯示原生小地圖，已停步。');
      if (dragon) return report('等待目前的龍王戰鬥畫面穩定，已停步。');
      return report('等待可辨識的副本階段及小地圖，已停步。');
    }
    const motion = battle.motion ??= { work: {} };
    if (motion.phase !== phase) {
      observeMinimapLocation(battle.hud, canvas, null, 2.4, now);
      pauseChallengeMovement();
      Object.assign(motion, { phase, stalled: null, attempts: 0, blockedUntil: 0, cast: null });
    }
    if (dragon) motion.dragonCue = { ...cue, text: hint };
    const frame = challengeMinimapFrame(canvas, motion, battle, now);
    if (bean || dragon) observeMinimapLocation(battle.hud, canvas, frame ? Boolean(frame.marks?.player) : null, 2.4, now);
    if (!frame?.projection) {
      pauseChallengeMovement();
      if (dragon) return report('無法核對小地圖地形，已停步。可放大地圖或隱藏掉落後再確認。');
      return report('等待核對特殊副本的小地圖地形，已停步。');
    }
    const player = frame.marks.player && frame.projection.toWorld(frame.marks.player);
    const dragonRoom = dragon && player ? rules.horntailRoom(player) : null;
    if (dragon) noteHorntailRoomCue(battle, dragonRoom, cue, now);
    const position = confirmChallengePosition(motion, player, now);
    if (!position) {
      if (dragon) clearHorntailGate();
      hold([]);
      motion.progress = null;
      motion.target = null;
      motion.pulse = null;
      motion.soloWalk = null;
      return report('等待辨識本人的小地圖位置，已停步。');
    }
    motion.position = position;
    const worldPerPixel = 1 / frame.projection.scale;
    const walk = (bean || dragon || zakum) && observeSoloRaidWalk(motion, position, now, worldPerPixel);
    const enemies = challengeEnemies(frame);
    let objective;
    let activeZakumPoint = null;
    if (dragon) {
      const room = dragonRoom;
      if (room) {
        if (battle.dragonRoom !== room) Object.assign(motion, { stalled: null, attempts: 0, blockedUntil: 0 });
        confirmHorntailRoom(battle, room, cue, now);
      }
      battle.dragonRoute ??= { points: settings.loadRaidPoints('horntail') ?? {}, skipped: new Set() };
      if (room === 'boss' && cue.room === 'boss') objective = walkHorntailBoss(motion, battle, cue, frame, position, enemies, now);
      else objective = walkHorntailRoom(motion, battle, room, cue, frame, position, enemies, now);
      if (motion.objective?.recorded && (!objective?.recorded || motion.objective.recordKey !== objective.recordKey)) {
        motion.progress = null;
      }
    } else if (bean) {
      objective = rules.pinkBeanObjective(battle.cue, position, enemies, frame.signals);
      if (objective?.reason !== motion.objective?.reason || objective?.label !== motion.objective?.label) {
        hold([]);
        Object.assign(motion, { pulse: null, progress: null, stalled: null, attempts: 0, blockedUntil: 0, cast: null, castRetryAt: 0 });
      }
    } else {
      const markerWorld = motion.pixelRatio / frame.projection.scale;
      const altarStand = useZakumCoordinates && phase === 'altar' ? battle.zakumRoute?.points['stand:altar'] : null;
      // 自訂祭壇站位回退後，以目前完整的首領紅點核對攻擊距離。
      const preferCurrentBoss = altarStand && battle.zakumRoute.skipped.has(zakumSavedPointToken('stand:altar', altarStand));
      const selection = challengeTarget(motion, enemies, position, markerWorld, battle.progressCue, now, zakum ? walk : null, preferCurrentBoss);
      const previous = motion.objective?.zakumPointToken ? null : motion.objective;
      objective = rules.challengeObjective(battle.kind, battle.phase, position, selection.waiting ? [] : enemies,
        battle.lavaRemaining > 0, previous, northward ? { ...selection, northward } : selection);
      if (northward) objective = followZakumNorth(battle, objective, position, now);
      if (zakum && selection.covered && objective?.reason === 'enemy' && objective.goal === selection.covered) {
        motion.target.engaged = true;
      }
      if (useZakumCoordinates) {
        objective = followZakumPoint(battle, motion, objective, position, selection, now);
        // 換怪的短暫空檔先放鍵。只要本人還停在原處，同一自訂站位的受阻計時繼續。
        const targetMissing = objective?.reason === 'waiting' ||
          (objective?.reason === 'enemy' && !objective.target && !selection.preferred);
        const attemptedPoint = !battle.lavaRemaining && targetMissing && motion.progress?.zakumPointToken;
        if (attemptedPoint && !battle.zakumRoute.skipped.has(attemptedPoint)) activeZakumPoint = attemptedPoint;
        else if (objective?.reason === 'enemy' && !objective.arrived) activeZakumPoint = objective.zakumPointToken ?? null;
        if (motion.objective?.zakumPointToken && motion.objective.zakumPointToken !== objective?.zakumPointToken) {
          hold([]);
          Object.assign(motion, { stalled: null, attempts: 0, blockedUntil: 0 });
          if (!activeZakumPoint || motion.progress?.zakumPointToken !== activeZakumPoint) motion.progress = null;
        }
      }
    }
    motion.objective = objective;
    if (!objective) {
      if (dragon) clearHorntailGate();
      if (zakum && walk.startedAt !== null) walk.waitPosition ??= walk.position;
      hold([]);
      motion.progress = null;
      if (dragon && cue.exit === 'next' && battle.dragonGateLocked) return report('等待傳送後的新房進度，已停步。');
      return report('等待可確認的安全路線，已停步。');
    }
    if (!(bean || dragon) && objective.target && objective.target !== motion.target?.point) {
      const bossReference = objective.target.boss && !objective.target.obscured ? objective.target : null;
      motion.target = { point: objective.target, bossReference, progressCue: battle.progressCue, missingAt: null, engaged: objective.arrived };
    } else if (!(bean || dragon) && objective.target && objective.arrived) {
      motion.target.engaged = true;
    }
    if (motion.stalled && (distance(position, motion.stalled.position) >= 85 ||
        (objective.goal && motion.stalled.goal && distance(objective.goal, motion.stalled.goal) >= 130))) {
      motion.stalled = null;
      motion.attempts = 0;
    }
    const requested = motion.stalled ? [] : rules.challengeMovement(objective, position, now < motion.blockedUntil ? motion.blocked : '');
    const attack = objective.reason === 'enemy' || ['ritual', 'statue', 'bean'].includes(objective.reason);
    const cast = requested.length && attack && challengeCast(motion, config, bean || dragon ? [objective.target] : enemies, position, now);
    const desired = cast ? [] : requested;
    const firstZakumStep = soloZakum && walk.startedAt === null && desired.length > 0;
    // 首次送鍵前讀圖已逾期時，這張畫格不能算成走位嘗試。
    const expiredZakumStart = firstZakumStep && now + soloRaidPositionHoldMs <= performance.now();
    if (!expiredZakumStart && watchChallengeProgress(motion, desired, position, objective, now, cast, activeZakumPoint)) {
      if (dragon) clearHorntailGate();
      hold([]);
      if (dragon && objective.recorded) {
        battle.dragonRoute.skipped.add(objective.recordKey);
        Object.assign(motion, { stalled: null, attempts: 0, blockedUntil: 0 });
        return report('自訂座標的走位受阻，本場改用此處的內建路線。');
      }
      if (objective.zakumPointToken || activeZakumPoint) {
        battle.zakumRoute.skipped.add(objective.zakumPointToken ?? activeZakumPoint);
        Object.assign(motion, { stalled: null, attempts: 0, blockedUntil: 0 });
        return report('自訂座標的走位受阻，本場改用此處的內建路線。');
      }
      return report('走位受阻，已停步等待安全路線。');
    }
    if (walk) {
      const walking = !expiredZakumStart && (zakum ? holdZakumWalk(walk, objective, desired, position, now, cast,
        motion.pixelRatio * worldPerPixel) : holdSoloRaidWalk(walk, objective, desired, position, now, cast, dragon));
      if (!walking) {
        if (firstZakumStep) {
          // 進度檢查後才逾期也得重採樣。曾送出方向鍵的走位仍等待本人位移。
          if (expiredZakumStart) hold([]);
          Object.assign(motion, { position: null, sample: null, soloWalk: null, progress: null });
        }
        if (dragon) clearHorntailGate();
        return report('等待小地圖中的本人位置更新，已停步。');
      }
    } else {
      const pulse = challengePulse(motion, frame.marks.signature, objective, desired, position, now);
      hold(pulse ? desired : [], pulse);
    }
    if (dragon) {
      if (objective.reason === 'gate' && !motion.stalled && (objective.arrived || desired.length) && !movementBlocked()) {
        markHorntailGate(canvas, frame.projection, motion.pixelRatio, objective.goal, position);
      } else clearHorntailGate();
    }
    if (cast) report(`短暫站定，讓「${cast}」有機會施放。`);
    else if (motion.stalled) report('走位受阻，等待目標或本人位置更新。');
    else if (!horntailGate.hidden) report(`助手已在小地圖標出${objective.label}，` +
      (objective.recorded ? '先前往門前路點。' : objective.arrived ? '等待傳送。' : '正前往門口。'));
    else if (dragon && objective.reason === 'gate') report(objective.arrived ? '已靠近樹門，等待傳送。' : `樹門已亮，前往${objective.label}。`);
    else if (dragon && objective.recorded) report(objective.arrived ? '已到記錄站位。' : `前往記錄站位接近${objective.label}。`);
    else if (dragon) report(objective.arrived ? `站定攻擊${objective.label}。` : `接近${objective.label}。`);
    else if (objective.zakumPointToken) report(objective.reason === 'gate' ? '已確認開門，先前往門前路點。' :
      objective.arrived ? '已到記錄站位，站定施放技能。' : '前往炎魔的記錄站位。');
    else if (objective.reason === 'gate') report(objective.arrived ? '已通過門口，等待下一階段。' : '已確認開門，向北前進。');
    else if (objective.reason === 'north') report(objective.arrived ? '在北側門前等待開門。' : '向北側門前移動。');
    else if (objective.reason === 'lava') report(objective.arrived ? '在石台等待熔岩危險期。' : '向可到達的藍圈石台移動。');
    else if (objective.reason === 'enemy') report(objective.arrived ? '接近敵人，站定施放技能。' : '向可到達的敵人移動。');
    else if (objective.reason === 'center') report('前往少林寺中央。');
    else if (objective.reason === 'mist') report(objective.arrived ? '在白石台等待毒霧散去。' : '前往白石台躲避毒霧。');
    else if (bean) {
      const target = objective.reason === 'ritual' ? '祭司守衛' : objective.reason === 'healing' ? '治癒中的艾莉爾' :
        objective.reason === 'seated' ? '寶座上的皮卡啾' : objective.label ?? '皮卡啾';
      report(objective.arrived ? `已接近${target}，站定施放技能。` : `前往${target}。`);
    } else report('等待可確認的戰鬥目標，已停步。');
  }

  function observeIdle(now) {
    if (savedCommissionReview()) {
      if (!document.hidden && status.textContent === idleStatus) report(commissionReviewStatus, true);
      candidate = null;
      return updateControls();
    }
    if (restoreCheckpoint && !document.hidden &&
        [idleStatus, saleReviewStatus, resultSaleReviewStatus].includes(status.textContent)) {
      const reviewSale = visible(document.querySelector(merchantScreen));
      const result = document.querySelector(resultScreenSelector);
      const reviewResult = visible(result) && (result.classList.contains('selling') || savedResultSale());
      report(reviewSale ? saleReviewStatus : reviewResult ? resultSaleReviewStatus : idleStatus, reviewSale || reviewResult);
    }
    const minimap = battleMinimap();
    if (document.hidden || (!minimap && !checkpoint && !minimapPreset?.inBattle)) {
      candidate = null;
      return updateControls(minimap);
    }
    const config = checkpoint?.progress?.config ?? settings.getConfig();
    const introMap = minimap && battleIntroMap();
    const announcedMap = introMap || (minimap && futureBattle?.confirmed ? futureMap : null);
    const screen = readScreen(config, minimap);
    const battle = Boolean(minimap) && isBattleScreen(screen);
    const ready = battle && allowsFocus(config) && exposedBattleScreen(screen, minimap);
    if (ready && checkpoint?.progress) {
      const job = gameJob();
      const previousMap = checkpoint.progress.battleMap;
      if (((announcedMap && previousMap && previousMap !== announcedMap) || (job && job !== config.job)) &&
          !(announcedMap === futureMap && checkpoint.blocked)) {
        clearCheckpoint();
      }
    }
    if (introMap && introMap !== observedBattleMap) {
      observedBattleMap = introMap;
      observedBattleDifficulty = null;
    }
    if (ready) loadedCheckpoint = false;
    const repair = document.querySelector('#modal > .modal-layer .notice[role="alertdialog"] > .notice-msg');
    const settled = visible(repair) && /^上一場拓荒(?:（[^）]+）)?意外中斷了。\s*已經照「中途離開」幫你補結算/u.test(repair.innerText.trim());
    const camp = screen.type === 'camp' || screen.camp;
    if (checkpoint?.requiresCamp && (!camp || checkpoint.interruptedAgain)) {
      if (!camp && (!checkpoint.interruptedAgain || battle)) report(manualBattleStatus, true);
      return updateControls(minimap, screen);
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
    updateControls(minimap, screen);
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
      Object.assign(state, { expires: performance.now() + 5500, tried: new Set() });
      settings.savePresetMinimap(null);
      reportPreset('正在核對本場小地圖設定。');
    }
    const bar = minimapBar(minimap);
    if (state.bar && state.bar !== bar) {
      finishMinimapPreset(['小地圖介面已變更']);
      return false;
    }
    if (!visible(bar)) return false;
    state.bar = bar;
    const filters = exactControl(bar, 'button[data-mf]');
    const pop = exactControl(bar, '.pop');
    const markers = minimapMarkers.map(([key, name]) => ({ name, marker: exactControl(pop, `button[data-mk=${key}]`) }));
    const clickOption = button => {
      hold([]);
      button.click();
      return true;
    };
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
    if (state.opened && !pop?.hidden) unconfirmed.push('掉落選單收合');
    finishMinimapPreset(unconfirmed);
    return false;
  }

  function minimapBar(canvas) {
    return exactControl(canvas?.closest('.ix-mini')?.parentElement, ':scope > .ix-minibar');
  }

  function readMinimapZoomControl(bar, step) {
    const button = exactControl(bar, `button[data-mz="${step}"]`);
    const expected = step === 1 ? '小地圖放大' : '小地圖縮小';
    return visible(button) && button.getAttribute('aria-label') === expected ? button : null;
  }

  function minimapZoomInputAllowed(hud, canvas) {
    return visible(hud) && hud === document.querySelector('#hud .ih') && !isCardsOnlyHud(hud) && !isSpectating(hud) &&
      visible(canvas) && canvas === exactControl(hud, '.ix-mini canvas') && battleHealth() !== 0 && !gamePaused() &&
      !raidTransitionPresent() && !battleOverlayPresent() &&
      ![...document.querySelectorAll('dialog[open], [role=alertdialog], [aria-modal=true]')].some(displayed);
  }

  function advanceMinimapZoom(hud, canvas, target, now, recover = false) {
    if (!hud) return false;
    let state = minimapZoomByHud.get(hud);
    if (state?.finished || (state?.initialDone && !state.pending && !recover) || !minimapZoomInputAllowed(hud, canvas)) return false;
    if (!state) {
      state = { steps: 0, recoverySteps: 0, findUntil: now + 2500 };
      minimapZoomByHud.set(hud, state);
    }
    const bar = minimapBar(canvas);
    const larger = readMinimapZoomControl(bar, 1);
    const smaller = readMinimapZoomControl(bar, -1);
    const geometry = larger && smaller && minimapGeometry(canvas);
    const zoom = geometry?.zoom;
    const pending = state.pending;
    if (pending) {
      const resized = geometry && (zoom - pending.zoom) * pending.step > minimapZoomTolerance;
      const acknowledged = geometry && (resized || larger.disabled !== pending.largerDisabled ||
        smaller.disabled !== pending.smallerDisabled);
      pending.seenAt = acknowledged ? pending.seenAt ?? now : null;
      if (pending.seenAt != null && now - pending.seenAt >= (resized ? 100 : 260)) {
        state.pending = null;
        if (state.initialDone) return false;
      } else if (now < pending.until) {
        hold([]);
        return true;
      } else {
        state.finished = true;
        return false;
      }
    }
    if (!geometry) {
      if (!state.initialDone && now >= state.findUntil) state.finished = true;
      return false;
    }
    const difference = target - zoom;
    const step = recover ? 1 : Math.sign(difference);
    const button = step > 0 ? larger : smaller;
    if (recover ? !enabled(larger) || state.recoverySteps >= 2 :
      Math.abs(difference) <= minimapZoomTolerance || !enabled(button) || state.steps >= 3 || (state.step && state.step !== step)) {
      state.initialDone = true;
      state.finished = !enabled(larger) || recover;
      return false;
    }
    if (!exposed(button) || !exposedBattleScreen({ type: 'battle' }, canvas)) return false;
    hold([]);
    if (!minimapZoomInputAllowed(hud, canvas) || !enabled(button) || !exposed(button) ||
        (target === 2.4 && (raidBattle?.hud !== hud || !soloRaidCombatVerified(raidBattle)))) return true;
    if (recover) {
      state.recoverySteps += 1;
      state.missing = null;
    } else {
      state.step = step;
      state.steps += 1;
    }
    state.pending = { step, zoom, largerDisabled: larger.disabled, smallerDisabled: smaller.disabled, until: now + minimapZoomWaitMs };
    button.click();
    return true;
  }

  function observeMinimapLocation(hud, canvas, identified, target, now) {
    const state = hud && minimapZoomByHud.get(hud);
    if (!state?.initialDone || state.finished || state.pending) return false;
    // 唯一白點的穩定取樣與本來沒有目標，都屬於正常畫面。
    if (identified !== false) {
      state.missing = null;
      return false;
    }
    if (!state.missing || state.missing.canvas !== canvas || now - state.missing.lastAt > minimapSampleGapMs) {
      state.missing = { canvas, since: now, lastAt: now };
      return false;
    }
    state.missing.lastAt = now;
    return now - state.missing.since >= minimapRecoveryDelayMs && advanceMinimapZoom(hud, canvas, target, now, true);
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

  function click(button, screen, now, message, cardAction, active = run) {
    if (!enabled(button) || button.matches('.u2x-ticks button.lk, button.u2-map.off')) return;
    if (active === run) hold([]);
    else {
      const layers = raidCardLayers();
      const skipBuff = supportsBattleBuff() && screen.battleBuff && button === screen.skip &&
        button.matches('button.ic-btn') && one(battleBuffSkip, screen.chooser, visible) === button;
      const card = screen.type === 'cards' && screen.chooser.contains(button) &&
        (skipBuff || button.matches('button.ic-card, button.ic-btn.remove, button.ic-btn.reroll')) &&
        layers.every(layer => layer.contains(screen.chooser));
      const stored = screen.type === 'stored-upgrades' && button === screen.button && !layers.length;
      const inputAllowed = challengeInputAllowed(active) || (card && soloSeriesOpeningAllowed(active, screen, now));
      if ((!card && !stored) || !inputAllowed || !exposedCard(button)) return report('等待可操作的技能牌。');
    }
    const timeout = active.phase === 'launch' || active.phase === 'merchant' ? 12000 : 5500;
    const pending = { type: screen.type, key: screen.key, chooser: screen.chooser,
      expires: active.returning?.expires ?? now + timeout };
    if (cardAction === 'take') pending.takeButton = button;
    if (cardAction === 'remove-card') {
      pending.removal = { button, buttons: screen.cardButtons, control: screen.remove, hand: screen.hand };
    }
    active.pending = pending;
    active.nextAt = now + 380;
    report(message);
    button.click();
    if (pending.takeButton) pending.takeAccepted = button.classList.contains('chosen');
  }

  const desktopDepartureSelector = '.u2d-cb > .u2d-gorow > button.u2-go[data-act="go"], .u2d-cb > button.u2-go[data-act="go"]';
  const expeditionDepartureSelector = `${desktopDepartureSelector}, .u2x-gobar > button.u2-go:is(:not([data-act]), [data-act="go"])`;

  function readMapScreen(config) {
    const expeditions = [...document.querySelectorAll('#app .u2-exp[role="dialog"]')].filter(visible);
    if (expeditions.length > 1) return null;
    const [expedition] = expeditions;
    const scope = expedition ?? document;
    const difficulty = expedition ? one(/^難度設定$/u, scope, button => button.matches('button.u2-diffbtn') && enabled(button)) :
      one(/^難度設定/u, scope);
    if (!expedition && !difficulty) return null;
    const departures = matching(/^出發$/u, scope, button => enabled(button) && (!expedition ||
      button.matches(expeditionDepartureSelector)));
    if (!expedition && departures.length !== 1) return null;
    let depart = departures.length === 1 ? departures[0] : null;
    if (expedition && departures.length === 2) {
      // 窄版會轉發至桌面按鈕。兩者同時顯示時，只按唯一的桌面按鈕。
      const primary = departures.filter(button => button.matches(desktopDepartureSelector));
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
    const battleItemsOpen = Boolean(expedition && [...expedition.querySelectorAll(
      ':scope > .u2x-diff > aside.u2x-btc[role=dialog][aria-label="換戰鬥道具"]',
    )].some(displayed));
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
    return { type: 'map', key, expedition, difficulty, map, mapAvailable, scenarioSelected, depart, departures, battleItemsOpen,
      displayedDifficulty, difficultyOpen: dialogs.length > 0, targetDifficulty, difficultyOption, difficultyPreviewed, confirmDifficulty };
  }

  function handleMapSelection(screen, now) {
    if (screen.battleItemsOpen) {
      run.mapReadyAt = null;
      return report('等待關閉換戰鬥道具視窗。');
    }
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
    prepareBattleLaunch(current);
    return click(screen.depart, screen, now, `${mapName}／${current}出發。`);
  }

  function prepareBattleLaunch(difficulty) {
    run.confirmedDifficulty = run.mapReadyAt = null;
    run.phase = 'launch';
    run.resumed = false;
    run.battleMap = run.config.map;
    run.battleDifficulty = difficulty;
    run.battleHud = run.pending = run.cardView = run.manualChoice = null;
    run.unknownAt = 0;
    bindMinimapPreset();
    newPatrol();
    saveCheckpoint(false);
  }

  function resultReturn(result) {
    const present = element => element.getClientRects().length && element.checkVisibility({ visibilityProperty: true });
    if (result.querySelector('[data-act="lobby"], .tmr')) return { blocked: '偵測到多人結算。' };
    const ownedSale = run?.phase === 'result' && run.result?.element === result && run.result.sale;
    const salePanels = [...result.querySelectorAll('.sell')].filter(present);
    if (!ownedSale && (result.classList.contains('selling') || salePanels.length)) {
      return { blocked: '結算販售介面仍開啟。' };
    }
    if (ownedSale && salePanels.some(panel => panel !== ownedSale.view.panel)) return { blocked: '出現其他結算販售介面。' };
    const overlays = `${dialogLayers}, [role=alertdialog]${usesCommission(run?.config) ? ', #app .u2-scr-bingo' : ''}`;
    if ([...document.querySelectorAll(overlays)]
      .some(layer => !layer.contains(result) && present(layer))) return { blocked: '另有遊戲對話開啟。' };

    const fields = [...result.querySelectorAll(':scope > .ttl > i')].filter(visible);
    const field = clean(fields[0]?.innerText ?? '').replace(/\s/gu, '');
    const expectedMaps = run?.battleMap ? [run.battleMap] : usesCommission(run?.config) ? [run.config.map] : rules.maps;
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
    const actions = exactControl(result, ':scope > .ft > .gos');
    const again = exactControl(result, 'button[data-act="again"]');
    const againButton = actions && button?.parentElement === actions && again?.parentElement === actions &&
      button.matches('.u2-go.two[data-act="back"]') && text === '回營地' &&
      again.matches('.u2-go.two.lb') && label(again) === '再打一場' ? again : null;
    const controls = { backButton: button, againButton, map: matches[0] };
    if (!returnLabel.test(text) || !enabled(button) || !exposed(button)) {
      return { ...controls, waiting: '回營按鈕未就緒或被遮擋' };
    }
    return { ...controls, button };
  }

  function readScreen(config, observedMinimap) {
    const results = [...document.querySelectorAll(resultScreenSelector)].filter(visible);
    if (results.length > 1) return { type: 'result', key: 'result', blocked: '同時顯示多個結算畫面。' };
    const [resultWindow] = results;
    if (resultWindow) return { type: 'result', key: 'result', resultWindow, ...resultReturn(resultWindow) };

    const boards = [...document.querySelectorAll('#app .u2-scr-bingo')].filter(displayed);
    if (boards.length) {
      const [board] = boards;
      const confirmations = [...document.querySelectorAll('[role=alertdialog] > .notice-msg')];
      if (confirmations.some(message => displayed(message) && /確定要上交嗎/u.test(message.innerText))) {
        return { type: 'commission-confirmation', key: 'commission-confirmation' };
      }
      const dialogs = [...document.querySelectorAll(`${dialogLayers}, [role=alertdialog], ${merchantScreen}, ${bulkSaleScreen}`)].filter(displayed);
      const isolated = boards.length === 1 && board.matches(commission.boardSelector) && dialogs.every(layer =>
        layer === board || (layer.contains(board) && !layer.matches('[role=dialog], [role=alertdialog]')));
      const choiceListPresent = Boolean(board.querySelector(`${commission.choiceRowSelector}, button[data-pick]`));
      const waiting = [...board.querySelectorAll('.u2q-wait')].some(displayed);
      const view = isolated && !waiting && visible(board) ? commission.readBoard(board) : null;
      const boardIssue = view ? undefined : boards.length > 1 ? '同時出現多個委託板'
        : !board.matches(commission.boardSelector) ? '無法確認拓荒委託板身分'
        : !isolated ? '另有遊戲視窗開啟'
        : waiting ? '拓荒委託仍顯示讀取或錯誤提示' : '委託格或裝備候選格式無法辨識';
      return { type: 'commission', key: 'commission', choiceListPresent, board: view, boardIssue };
    }

    const commissionPhase = run?.phase === 'commission';
    const campTransition = commissionPhase || ['result-return', 'result-again', 'sale-return', 'rest'].includes(run?.phase);
    const layers = [...document.querySelectorAll(campTransition ? `${dialogLayers}, [role=alertdialog]` : dialogLayers)]
      .filter(commissionPhase ? displayed : visible);
    const auditRings = merchant.requiresRingAudit(config, usesCommission(config));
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
        return { type: 'camp', key: 'camp', button: camp,
          commissionEntry: commissionPhase ? exactControl(document, `#app ${commission.entrySelector}`) : null,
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
      const removeOn = Boolean(remove?.classList.contains('on'));
      const removing = removeOn && label(remove) === '取消移除';
      const changingRemoval = removeOn !== (label(remove) === '取消移除');
      const rerollButtons = standardUpgrade ? [...chooser.querySelectorAll('button.ic-btn.reroll')].filter(visible) : [];
      const reroll = rerollButtons.length === 1 ? rerollButtons[0] : one(/^重抽(?:\s*\(|$)/u, chooser, visible);
      const skip = chest ? one(/^放棄\s*\(都不要\)$/u, chooser) : null;
      const cardButtons = chooser === cardWindow || skillChest
        ? [...chooser.querySelectorAll('button.ic-card')]
        : matching(/^(?!(?:取消|關閉|返回|重抽|移除|確認)(?:\s|$)).+/u, chooser);
      const removalHint = visibleText(exactControl(chooser, ':scope > .ic-hint'));
      const highlighted = cardButtons.filter(button => button.classList.contains('banpick') && visible(button));
      const removalConfirmation = removalHint === removeConfirmHint || highlighted.length > 0;
      const removalTarget = removalHint === removeConfirmHint && highlighted.length === 1 &&
        highlighted[0].parentElement.matches('.ic-row.banning') ? highlighted[0] : null;
      const offered = cardButtons.map(button => {
        const tag = button.querySelector('.ic-tag');
        const name = button.querySelector('.ic-name');
        const level = upgrade ? button.querySelector('.ic-bar-t') : null;
        const tagVisible = !(opening || upgrade || skillChest) || visible(tag);
        const changes = (upgrade ? [...button.querySelectorAll('.ic-chg > li')] : []).map(row => {
          const [stat, before, arrow, after] = ['b', 'span', 'i', 'em'].map(selector =>
            clean(row.querySelector(':scope > ' + selector)?.textContent ?? ''));
          return { text: [stat, before, arrow, after].join(' '),
            pending: /^冷卻/u.test(stat) && !((before || arrow === '新增') && arrow && after && visible(row)) };
        });
        const description = [...button.querySelectorAll('.ic-name,.ic-text,.ic-detail')].map(el => el.innerText).join('\n');
        return {
          button,
          name: name && !visible(name) ? '' : clean(name?.innerText ?? button.innerText.split('\n')[0]),
          text: upgrade ? [description || button.innerText, ...changes.map(change => change.text)].join('\n') :
            description || button.innerText,
          tier: button.getAttribute('data-tier'),
          tag: tagVisible ? clean(tag?.innerText ?? '') : '',
          hiddenTag: Boolean(tag && !tagVisible),
          pendingChange: changes.some(change => change.pending),
          level: visible(level) ? clean(level.innerText) : '',
          hasLevel: Boolean(level),
          enabled: enabled(button),
        };
      });
      const missingTalentField = card => card.tag === '天賦' ? !card.level :
        !card.tag && (card.button.classList.contains('talent') || rules.isTalentActivationLevel(card.level));
      const levelCards = upgrade && offered.some(card => card.enabled && rules.isSkillLevel(card.level));
      const visibleCards = Boolean(heading && offered.length && offered.every(card =>
        card.name && visible(card.button) && (!(opening || skillChest) || card.enabled || (opening && removing))));
      const entering = visibleCards && cardEntranceRunning(chooser, standardUpgrade ? cardButtons : null);
      const incomplete = upgrade ? offered.filter(card => card.enabled &&
        (missingTalentField(card) || card.pendingChange || (card.hasLevel && !card.level) || (levelCards && card.hiddenTag))) : [];
      const pendingLevel = incomplete.length > 0;
      const waiting = changingRemoval ? '移除模式' : !visibleCards ? '牌名或牌面' :
        entering ? '牌面進場效果' : pendingLevel ? '等級、技能標籤或冷卻變化' : '';
      const ready = !waiting;
      const protectedSkills = pendingLevel ? rules.retainedSkills(config.plan).map(rules.removalName) : [];
      const unfinishedPriority = incomplete.some(card => protectedSkills.includes(rules.removalName(card.name)));
      const unfinishedTalent = incomplete.some(card => missingTalentField(card) || card.button.classList.contains('talent'));
      const canUseVerifiedLevels = visibleCards && !changingRemoval && !entering && pendingLevel && levelCards &&
        !unfinishedPriority && !incomplete.some(card => card.pendingChange);
      const controls = [remove, reroll, skip].map(button => [label(button), clean(button?.innerText ?? '')]);
      const hand = JSON.stringify([heading, ...offered.map(c => [c.name, c.text, c.tag, c.tier, c.level])]);
      const availability = [remove, reroll, skip].map(enabled).concat(offered.map(card => card.enabled)).join(',');
      return { type: 'cards', key: `cards:${hand}:${JSON.stringify(controls)}`, chooser, heading, ready,
        waiting: standardUpgrade ? waiting : '', canUseVerifiedLevels,
        cardButtons, unfinishedTalent, removing, hand, removalHint, removalConfirmation, removalTarget,
        availability, cards: offered.filter(card => card.enabled), remove, reroll, skip, chest,
        skillChest, itemsOnly, opening, openingCards: opening && !remove?.classList.contains('on') ? offered : [], upgrade, standardUpgrade };
    }
    return null;
  }

  function sameCardView(first, second) {
    return first?.chooser === second.chooser && first?.key === second.key;
  }

  function observeCardView(screen, now, active = run) {
    if (screen.type !== 'cards' || (!screen.ready && !screen.canUseVerifiedLevels) ||
        (!screen.cards.length && !(screen.opening && screen.removing && enabled(screen.remove)))) {
      active.cardView = null;
      return false;
    }
    if (!sameCardView(active.cardView, screen) || active.cardView.availability !== screen.availability ||
        active.cardView.removalHint !== screen.removalHint || active.cardView.removalTarget !== screen.removalTarget ||
        screen.cardButtons.some((button, index) => active.cardView.buttons[index] !== button)) {
      active.cardView = { chooser: screen.chooser, key: screen.key, availability: screen.availability, buttons: screen.cardButtons,
        removalHint: screen.removalHint, removalTarget: screen.removalTarget, since: now };
      return false;
    }
    // 其他卡的等級或標籤未齊時，延長等候後再使用本手可驗證的 Lv. 候選。
    const settleMs = !screen.canUseVerifiedLevels ? (screen.removing && !screen.removalConfirmation ? removalModeSettleMs : cardSettleMs) :
      screen.unfinishedTalent ? incompleteTalentFieldWaitMs : incompleteCardLevelWaitMs;
    return now - active.cardView.since >= settleMs;
  }

  function canConfirmConfiguredRemoval(card, plan) {
    if (!card) return false;
    const name = rules.removalName(card.name);
    return plan.removeSkills.includes(name) && !rules.retainedSkills(plan).some(skill => rules.removalName(skill) === name);
  }

  function deferCardRemoval(active, hand = active?.pending?.removal?.hand) {
    if (!active?.pending?.removal) return;
    active.pending = null;
    active.manualChoice = { removalHand: hand, requireManual: true };
  }

  function advanceCardRemoval(active, screen, now, stable) {
    const pending = active.pending;
    const removal = pending?.removal;
    if (!removal) return false;

    if (screen.type !== 'unknown' && (screen.type !== 'cards' || (screen.chooser && !screen.removing))) {
      // 舊版第一次點牌即可移除，照常等待牌面或按鈕更新。
      pending.removal = null;
      return false;
    }
    const sameHand = sameCardView(pending, screen) && screen.remove === removal.control &&
      screen.cardButtons.length === removal.buttons.length && screen.cardButtons.every((button, index) => button === removal.buttons[index]);
    if (!sameHand || (screen.removalConfirmation && screen.removalTarget !== removal.button) || now >= pending.expires ||
        raidCardLayers().some(layer => !layer.contains(screen.chooser))) {
      deferCardRemoval(active, screen.hand ?? removal.hand);
      report('無法核對原牌的移除確認，請手動處理。', true);
      return true;
    }
    if (!screen.removalConfirmation) return false;
    if (!stable || !screen.ready || screen.remove !== exactControl(screen.chooser, ':scope > .ic-tools button.ic-btn.remove.on') ||
        !enabled(screen.remove) || !exposedCard(screen.remove) ||
        !enabled(removal.button) || !exposedCard(removal.button)) return true;

    const target = screen.cards.find(card => card.button === removal.button);
    if (canConfirmConfiguredRemoval(target, active.config.plan)) {
      // click 會先更新 pending，第二次點牌即使沒有回應，也不會再送出。
      click(removal.button, screen, now, `確認移除 ${target.name}`, undefined, active);
    } else {
      deferCardRemoval(active);
      report('移除目標已不符合設定，請手動處理。', true);
    }
    return true;
  }

  function handleCards(screen, now, stable, active = run) {
    const raid = active !== run;
    if (!raid) hold([]);
    if (screen.removalConfirmation) return report('目前有待確認移除的卡片，請手動處理。', true);
    if (screen.removalHint === removeRejectedHint) {
      active.manualChoice = { removalHand: screen.hand, requireManual: true };
      return report('遊戲取消了這張牌的移除，請手動選卡。', true);
    }
    const waitingForCards = screen.waiting ? `等待卡片完整顯示（${screen.waiting}）。` : '等待卡片完整顯示。';
    if (!stable) return report(screen.ready && !screen.cards.length ? '等待卡片可以選取。' : waitingForCards);
    const send = (button, message, cardAction) => click(button, screen, now, message, cardAction, active);
    if (!raid && active.config.noPickup && screen.chest && screen.itemsOnly && enabled(screen.skip)) {
      return send(screen.skip, '站樁不拾取，放棄寶箱道具。');
    }
    if (active.phase === 'launch') active.phase = 'battle';
    if (!raid) active.progressAt = 0;
    const { removing } = screen;
    const remaining = clean(screen.remove?.innerText ?? '').match(/移除一張\s*\(剩\s*(\d+)\)/u);
    const reserve = clean(screen.reroll?.innerText ?? '').match(/重抽\s*\(剩\s*(\d+)\)/u);
    const { opening } = screen;
    const { job, plan } = active.config;
    const icons = [...document.querySelectorAll(hudSkillIcons)].filter(icon => !raid || visible(icon));
    const learned = rules.skillNames(icons.map(icon => rules.removalName(icon.alt)));
    for (const skill of learned) active.openingPicked.add(skill);
    const pendingOpeners = active.openingTargets.filter(skill => !active.openingPicked.has(skill));
    const hasReroll = Boolean(screen.reroll);
    const canReroll = enabled(screen.reroll);
    const remainingRemovals = Number(remaining?.[1]);
    const remainingRerolls = Number(reserve?.[1]);
    const checkPendingTalents = screen.upgrade &&
      (screen.cards.some(card => rules.isTalentActivationLevel(card.level)) || (hasReroll && remainingRerolls !== 0));
    const skipped = rules.skippedSkills(job, plan);
    const pendingTalents = checkPendingTalents
      ? (active.cardView.pendingTalents ??= readPendingTalents(icons, true, active.openingTargets, !raid))
        .filter(name => !skipped.has(rules.removalName(name))) : [];
    if (!screen.itemsOnly) settings.remember(job, screen.cards.filter(card =>
      opening || /新技能|天賦|已啟用|(?:紅色|橙色|橘色|金色|紫色|藍色|綠色)強化/u.test(card.tag ?? '')).map(card => card.name));
    const openingFallback = opening && screen.ready && screen.chooser.matches('#modal .ic-win') &&
      screen.heading === '選一個起手技能' &&
      [...screen.chooser.querySelectorAll('button.ic-btn.remove, button.ic-btn.reroll')].every(button =>
        button === screen.remove || button === screen.reroll);
    const action = rules.cardAction(screen.cards, {
      job, plan, opening, pendingOpeners, pendingTalents, itemsOnly: screen.itemsOnly, chest: screen.chest, skillChest: screen.skillChest,
      canSkip: enabled(screen.skip), removing,
      canRemove: enabled(screen.remove), hasRemove: Boolean(screen.remove), remainingRemovals,
      canReroll, hasReroll, remainingRerolls, openingFallback,
      allowUnlistedPremium: Boolean(raid && raidBattle?.party && screen.ready &&
        (!selectedSoloRaid() || raidWithKnownTeammates === raidBattle.cardRaid)),
    });
    if (!screen.ready && action.type !== 'take') return report(waitingForCards);
    if (!raid && active.config.stationary && !active.config.noPickup && screen.chest && ['take', 'skip-chest'].includes(action.type)) pauseAfterPickup(now);
    switch (action.type) {
      case 'take': {
        if (!exposedCard(action.card.button)) return report('等待選定的卡片可以點擊。', true);
        const openingName = rules.removalName(action.pickedOpening ?? (!screen.standardUpgrade ? action.card.name : ''));
        if (!screen.chest && !screen.itemsOnly && pendingOpeners.includes(openingName) && enabled(action.card.button)) active.pendingOpening = openingName;
        return send(action.card.button,
          action.random ? `未出現指定技能，隨機選擇 ${action.card.name}` : `選擇 ${action.card.name}`, 'take');
      }
      case 'skip-chest': return !raid || screen.battleBuff ? send(screen.skip, '寶箱沒有符合的道具，已放棄。') : undefined;
      case 'open-removal': return send(screen.remove, '先移除清單中的技能。');
      case 'remove-card': {
        if (!canConfirmConfiguredRemoval(action.card, plan)) return report('無法核對移除目標，請手動選卡。', true);
        if (!exposedCard(action.card.button)) return report('等待移除目標可以點擊。', true);
        return send(action.card.button, `移除 ${action.card.name}`, 'remove-card');
      }
      case 'cancel-removal': return send(screen.remove, '取消移除，重新判斷。');
      case 'reroll': return send(screen.reroll,
        opening && pendingOpeners.length ? `重抽，尋找起手技能「${pendingOpeners[0]}」。` :
          screen.standardUpgrade && pendingTalents.length ? '重抽，尋找待抽天賦。' : '使用重抽。');
      default:
        if (action.awaitingRemoval) return report(removing || Number.isFinite(remainingRemovals)
          ? '等待移除按鈕可以使用。也可手動選卡。'
          : '等待顯示剩餘移除次數。也可手動選卡。', true);
        if (action.awaitingReroll) return report(Number.isFinite(remainingRerolls)
          ? '等待重抽按鈕可以使用。也可手動選卡。'
          : '等待顯示剩餘重抽次數。也可手動選卡。', true);
        if (action.awaitingTalentReroll) return report(Number.isFinite(remainingRerolls)
          ? '待抽天賦缺席，等待重抽按鈕可以使用。也可手動選卡。'
          : '待抽天賦缺席，等待顯示剩餘重抽次數。也可手動選卡。', true);
        active.manualChoice = { chooser: screen.chooser, key: screen.key, availability: screen.availability };
        if (action.excludedHand) return report(screen.skillChest
          ? '這手技能都在自動移除清單。請手動選卡，選完自動繼續。'
          : '這手技能都在自動移除清單，已無法換牌。請手動選卡，選完自動繼續。', true);
        if (action.noEligibleCards) return report('這手沒有符合設定的牌。請手動選卡，選完自動繼續。', true);
        if (action.awaitingQuality) return report('技能升級寶箱的強化品質尚未辨識，等待手動選卡。', true);
        if (action.awaitingOpeners) return report(`等待起手技能「${pendingOpeners.join('、')}」，手動選卡後會繼續。`, true);
        return report(screen.chest ? '等待手動選擇寶箱道具，選完自動繼續。' : '等待手動選卡，選完自動繼續。', true);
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
    const slots = new Map(icons.filter(visible).map(icon => [rules.removalName(icon.alt), icon.closest('.ih-slot')])
      .filter(([name, slot]) => name && visible(slot)));
    if (!slots.size) return [];
    const skills = allLearned ? [...new Set([...openingTargets, ...slots.keys()])] : openingTargets;
    const tipSelector = '.ih-tip:not(.rbt):not([hidden])';
    const visibleTips = () => [...hud.querySelectorAll(tipSelector)].filter(visible);
    const tipTitle = tip => rules.removalName(tip?.querySelector('.hd b')?.textContent);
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

  function switchSkillsToMoving(now, waitForMode = true) {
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
      const observed = modes.get(pending.name);
      const reachedStanding = pending.expected === 'standing' && observed?.mode === 'standing';
      if (reachedStanding && now - pending.sentAt < 380) return true;
      if (observed?.mode === 'moving' || reachedStanding) {
        run.pendingCastToggle = null;
      } else {
        if (!waitForMode || battleOverlayPresent() || (observed && !exposed(observed.slot))) {
          pending.checkedAt = null;
          return false;
        }
        if (pending.checkedAt !== null) pending.waited += Math.min(now - pending.checkedAt, 260);
        pending.checkedAt = now;
        if (pending.waited < 1600) return true;
        // 只略過本場無法確認的技能，避免再次循環切換原生模式。
        run.finishedCastToggles.add(pending.name);
        run.pendingCastToggle = null;
      }
    }

    for (const [name, { slot, mode }] of modes) {
      if (run.finishedCastToggles.has(name) || !exposed(slot)) continue;
      hold([]);
      if (battleOverlayPresent() || !enabled(slot) || !exposed(slot)) return true;
      run.pendingCastToggle = { name, expected: mode === 'off' ? 'standing' : 'moving', sentAt: now, checkedAt: now, waited: 0 };
      report(`正在將${name}切換為移動釋放。`);
      slot.click();
      return true;
    }
    return false;
  }

  function standingCastHudState(icons, name) {
    const matchingIcons = [...icons].filter(icon => rules.skillName(icon.alt) === name && visible(icon));
    const slot = matchingIcons.length === 1 ? matchingIcons[0].closest('.ih-slot') : null;
    if (!enabled(slot) || slot.classList.contains('off') || slot.classList.contains('mv')) return null;
    const cooldown = slot.querySelector('.ih-cdt');
    const mask = slot.querySelector('.ih-cd')?.style.transform;
    if (!cooldown || !mask) return null;
    return clean(cooldown.textContent) || mask !== 'scaleY(0)' ? 'cooldown' : 'ready';
  }

  function observeHeroStandingCast(now) {
    if (run.config.job !== '英雄' || run.templeOpening) return null;
    const state = standingCastHudState(document.querySelectorAll(hudSkillIcons), heroCastSkill);
    const cast = run.standingCasts[heroCastSkill] ??= { until: 0, retryAt: 0, pausedAt: 0 };
    if (cast.pausedAt) {
      // 將主動放鍵的時間從走位計時扣除，保留先前累積的受阻時間。
      const pauseMs = now - cast.pausedAt;
      if (run.progressAt) run.progressAt += pauseMs;
      cast.pausedAt = 0;
    }
    if (state === 'ready') return cast;
    cast.until = 0;
    if (state === 'cooldown') cast.retryAt = 0;
    return null;
  }

  function holdForHeroStandingCast(cast, image, position, pixelRatio, now) {
    if (now >= cast.until) {
      if (now < cast.retryAt ||
          rules.minimapEnemyDistance(image, position, run.battleMap?.name, pixelRatio, heroCastRange, true) > heroCastRange) return false;
      // 開始放鍵後保留完整窗口，避免掉落或玩家圖示暫時遮蔽小地圖怪點。
      cast.until = now + heroCastWindowMs;
      cast.retryAt = cast.until + heroCastRetryMovementMs;
    }
    hold([]);
    cast.pausedAt = now;
    report(`短暫站定，讓「${heroCastSkill}」有機會施放。`);
    return true;
  }

  function observeStandingCasts(image, player, pixelRatio, now) {
    const ranges = standingCastRanges[run.config.job];
    if (!ranges || !player || run.config.noPickup || run.templeOpening || !run.battleMap) return undefined;
    const icons = document.querySelectorAll(hudSkillIcons);
    const ready = [];
    let enemyDistance;
    for (const [name, range] of Object.entries(ranges)) {
      const cast = run.standingCasts[name] ??= { attempts: 0, until: 0, missingSince: null, position: null };
      if (standingCastHudState(icons, name) !== 'ready') {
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

  function minimapGeometry(canvas, currentPaintScale = false) {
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
    const basePaintScale = factor ** 0.4;
    const paintScale = currentPaintScale ? Math.min(factor, 1.3 * basePaintScale) : basePaintScale;
    return { width, height, pixelRatio: dpr * paintScale, zoom: factor, native };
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
    const patrol = run.fixedPatrol;
    if (patrol) {
      patrol.center = reproject(patrol.center);
      patrol.trail = patrol.trail.map(reproject);
      patrol.scaleX *= before.width * ratio / after.width;
      patrol.scaleY *= before.height * ratio / after.height;
      patrol.recordStep = false;
      if (patrol.returning) patrol.returning.destination = null;
    }
    run.stationaryOrigin = reproject(run.stationaryOrigin);
    run.ignored = run.ignored.map(reproject);
    run.clearPosition = null;
    run.blocks = 0;
    run.position = null;
    run.playerRecovery = { sample: null };
    run.missingAt = 0;
    run.sceneProjections = null;
    resetVillageMovement();
  }

  function readMinimap(canvas, aquaPhase = null, includeImage = false, requireUniquePlayer = false, templeCandidate = false,
    villageCandidate = false) {
    const mapName = run.battleMap?.name;
    const temple = mapName === '時間神殿' || templeCandidate;
    const future = mapName === futureMap.name && futureBattle?.confirmed;
    const village = mapName === rules.villageName;
    const bar = minimapBar(canvas);
    const currentPaintScale = temple || future || village ||
      Boolean(readMinimapZoomControl(bar, -1) && readMinimapZoomControl(bar, 1));
    let geometry = minimapGeometry(canvas, currentPaintScale);
    if (!geometry) return null;
    if (run.minimap !== canvas) {
      if ((temple || future || village || run.fixedPatrol) && run.minimap) {
        hold([]);
        run.playerRecovery = { sample: null };
        resetVillageMovement();
      }
      if (run.playerRecovery) run.playerRecovery.sample = null;
      run.minimap = canvas;
      run.sceneProjections = null;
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
    const villageGeometry = (village || villageCandidate) && (currentPaintScale ? geometry : minimapGeometry(canvas, true));
    const villageProjection = villageGeometry && rules.villageProjection(image.width, image.height, villageGeometry.pixelRatio);
    const confirmedVillage = Boolean(villageProjection && rules.villageMinimapMatches(image, villageProjection));
    if (confirmedVillage) geometry = villageGeometry;
    const old = run.minimapGeometry;
    const { width, height, pixelRatio, zoom, native } = geometry;
    if (old && (width !== old.width || height !== old.height || pixelRatio !== old.pixelRatio ||
        zoom !== old.zoom || native !== old.native)) resetMinimapGeometry(old, geometry);
    run.minimapGeometry = geometry;
    let field = null;
    if (mapName) field = centralMaps.get(mapName)?.(image, pixelRatio, true) ?? null;
    else for (const project of centralMaps.values()) {
      field = project(image, pixelRatio, false);
      if (field) break;
    }
    const templeProjection = temple && rules.templeProjection(width, height, pixelRatio);
    const confirmedTemple = Boolean(templeProjection && rules.templeMinimapMatches(image, templeProjection));
    const previous = requireUniquePlayer || field || native || future || confirmedVillage || run.playerRecovery || (temple && !run.templeOpening) ? null
      : run.templeOpening ? run.position ?? null : run.position;
    const marks = rules.analyzeMinimap(image, previous, pixelRatio, !run.battleMap || run.battleMap.name === '龍之谷',
      mapName === '水世界' && !confirmedVillage ? aquaPhase : undefined, run.minimapWork, Boolean(field) || native || future || confirmedVillage,
      native || future || confirmedTemple || confirmedVillage, future, false, confirmedTemple, confirmedVillage,
      Boolean(run.fixedPatrol && !run.config.stationary));
    if (temple && !confirmedTemple) marks.player = null;
    if (includeImage) marks.image = image;
    marks.field = field;
    marks.geometry = geometry;
    if (confirmedTemple) marks.templeProjection = templeProjection;
    if (confirmedVillage) {
      const phases = rules.villageMarkerPhases(image, villageProjection, pixelRatio, marks.player);
      marks.villageProjection = villageProjection;
      marks.villagePhases = phases;
      marks.loot = marks.loot.filter(point => !point.red || !phases.some(phase =>
        distance(villageProjection.toChart(point), rules.villageSites[phase]) * villageProjection.scale <= 2.5 * pixelRatio));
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
      run.sceneProjections = null;
    }
    return scene;
  }

  const onMinimap = ({ x, y }) => x >= 0 && x <= 1 && y >= 0 && y <= 1;
  const pickupRadius = 0.22;
  const stationaryPickupRadius = 0.06;
  const stationaryLootTrackingTolerance = 0.012;
  const stationarySceneTrackingTolerance = 0.018;
  const stationaryMovePulseMs = 105;
  const pickupOvershoot = 0.01;
  const pickupStopTolerance = 0.0065;
  const pickupApproachMs = 270;
  const pickupApproachPulseMs = 72;
  const lootTrackingGraceMs = 520;
  const patrolBatchMs = 10_000;
  const patrolBatchLimit = 3;
  const patrolNextDropRadius = 0.155;
  const patrolNextDropWaitMs = 390;
  const patrolTrailLimit = 56;
  const patrolReturnHealMs = 3200;
  const patrolReturnAttemptLimit = 3;
  const patrolReturnStopped = '返回固定中心的路線受阻，已停步。';
  const patrolReturnRetry = '返回固定中心的路線受阻，停步後再試。';
  const templeOpeningProgress = 45;
  const templeOpeningRetryMs = 1400;
  const templeOpeningRetryMaxMs = 12000;
  const templeOpeningBlocked = '時間神殿開場走位受阻，已停步，稍後再試。';
  const templeOpeningPickupMaxMs = 4500;
  const templeGuardSettleMs = 1200;
  const templeGuardAttackRadius = 158;

  function sceneTarget(scene, position, now, kind, worldWidth, worldHeight) {
    if (!scene) return null;
    const marker = run.magnetView.read(now, kind);
    if (!marker) return null;
    const projections = run.sceneProjections ??= {};
    let projection = projections[kind];
    // 同一畫格的掉落座標固定，避免拿新的玩家位置重投舊畫格而讓目標漂移。
    if (projection?.marker !== marker || projection.worldWidth !== worldWidth || projection.worldHeight !== worldHeight) {
      const point = {
        x: position.x + (marker.x - 0.5) * scene.clientWidth / worldWidth,
        y: position.y + (marker.y - 0.49) * scene.clientHeight / worldHeight,
      };
      projection = projections[kind] = { marker, point, worldWidth, worldHeight };
    }
    const { point } = projection;
    return onMinimap(point) && !run.ignored.some(ignored => ignored.kind === kind && distance(point, ignored) < 0.020) ? point : null;
  }

  function battleHealth() {
    const row = document.querySelector('#hud .ih-st .gr:not(.gx)');
    return rules.healthPercent(row?.querySelector('.num')?.textContent, row?.querySelector('.g > .f')?.style.transform);
  }

  const minimapDropNames = { equip: '裝備', potion: '藥水', magnet: '磁鐵', chest: '寶箱' };

  function withMinimapHint(message) {
    const hidden = [...document.querySelectorAll('#hud .ix-minibar [data-mk]:not(.on)')]
      .map(button => minimapDropNames[button.dataset.mk]).filter(Boolean);
    return hidden.length ? `${message} 可在小地圖眼睛選單顯示${hidden.join('、')}。` : message;
  }

  function clearPickup() {
    Object.assign(run, { target: null, targetKind: null, lootSeenAt: -Infinity, detour: null,
      pickupAt: 0, pickupDirection: null, progressAt: 0 });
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

  function waitForMinimapPlayer(now, message) {
    hold([]);
    if (run.fixedPatrol) run.fixedPatrol.recordStep = false;
    if (!run.missingAt) {
      run.missingAt = now;
      clearPickup();
      Object.assign(run, { lastLoot: [], lastPotions: [], prioritySeenAt: -Infinity, walkReadyAt: 0, sceneProjections: null });
      for (const cast of Object.values(run.standingCasts)) cast.until = 0;
    }
    if (run.aquaBoss) run.aquaBoss.standingSince = 0;
    resetFutureMovement();
    resetTempleMovement();
    resetVillageMovement();
    report(message ?? (run.config.stationary ? '原地站樁，等待辨識小地圖位置。' :
      '小地圖位置暫時無法辨識，已停步，等待重新辨識小地圖位置。'));
  }

  function pauseAfterPickup(now) {
    hold([]);
    clearPickup();
    run.stationaryOrigin = null;
    run.blocks = 0;
    run.clearPosition = null;
    run.standUntil = now + stationaryPickupPauseMs;
  }

  function sidestep(position, destination, side, now, step = 0.016) {
    const horizontal = Math.abs(destination.x - position.x) > Math.abs(destination.y - position.y);
    return { x: position.x + (horizontal ? 0 : step * side),
      y: position.y + (horizontal ? step * side : 0), until: now + 1400 };
  }

  function setPatrolCenter(center, now, area = null) {
    if (run.config.stationary || run.config.noPickup) return;
    run.fixedPatrol = { center, area, readyAt: now + 320, waypoint: 0, legUntil: 0,
      scaleX: 1, scaleY: 1, trail: [], recordStep: false, batch: null, returning: null, crossing: false };
  }

  function startPatrolRoute() {
    const patrol = run.fixedPatrol;
    if (!patrol || patrol.crossing || run.config.stationary) return;
    // 追王、開庫及單向滑索的路線不列入附近拾取的回程。
    Object.assign(patrol, { crossing: true, trail: [], batch: null, returning: null, recordStep: false, legUntil: 0 });
  }

  function recordPatrolStep(patrol, position) {
    if (!patrol?.recordStep) return;
    patrol.recordStep = false;
    // 只記錄方向鍵確實走到的座標。白點重新辨識或被推開的跳點不能接成回程。
    const previous = patrol.trail.at(-1) ?? patrol.center;
    if (run.position && distance(run.position, position) <= minimapContinuityDistance &&
        distance(previous, run.position) <= minimapContinuityDistance &&
        distance(previous, position) >= 0.011 && patrol.trail.length < patrolTrailLimit) patrol.trail.push(position);
  }

  function startPatrolReturn(patrol) {
    clearPickup();
    patrol.returning ??= { destination: null, progressAt: 0, remaining: Infinity, attempts: 0, retryAt: 0 };
    patrol.batch = null;
    patrol.recordStep = false;
    patrol.legUntil = 0;
  }

  function walkPatrolReturn(patrol, position, now, reached, stepTo) {
    const motion = patrol.returning;
    if (motion.attempts >= patrolReturnAttemptLimit) {
      hold([]);
      return report(patrolReturnStopped);
    }
    if (reached(patrol.center)) {
      hold([]);
      patrol.trail.length = 0;
      patrol.returning = null;
      patrol.readyAt = now + 260;
      return report('已回到固定中心。');
    }
    while (patrol.trail.length && reached(patrol.trail.at(-1))) patrol.trail.pop();
    const destination = patrol.trail.at(-1) ?? patrol.center;
    const remaining = distance(position, destination);
    if (motion.destination !== destination || motion.remaining - remaining >= 0.006) {
      Object.assign(motion, { destination, progressAt: now, remaining, attempts: 0, alignedAttempt: 0, retryAt: 0 });
    }
    if (now < motion.retryAt) {
      hold([]);
      return report(patrolReturnRetry);
    }
    if (now - motion.progressAt >= 1400) {
      hold([]);
      motion.attempts++;
      motion.retryAt = now + 450;
      motion.progressAt = motion.retryAt;
      return report(motion.attempts >= patrolReturnAttemptLimit ? patrolReturnStopped : patrolReturnRetry);
    }
    const alignTrail = motion.attempts > 0 && motion.alignedAttempt !== motion.attempts;
    if (alignTrail) motion.alignedAttempt = motion.attempts;
    const moving = stepTo(destination, alignTrail);
    if (moving === null) motion.progressAt = now;
    else if (moving) report('沿來時路線返回固定中心。');
  }

  function walkPatrolIdle(patrol, position, now, reached, stepTo) {
    if (now < patrol.readyAt) return hold([]);
    // 每個路點完成後回到中心，避免待機時累積一整圈的往返路徑。
    for (let count = 0; count < patrolOffsets.length; count++) {
      const [dx, dy] = patrolOffsets[patrol.waypoint];
      const destination = { x: patrol.center.x + dx * patrol.scaleX, y: patrol.center.y + dy * patrol.scaleY };
      const moving = !reached(destination) && (!patrol.legUntil || now < patrol.legUntil) && stepTo(destination);
      if (moving !== false) {
        patrol.legUntil ||= now + 1250;
        if (moving) {
          patrol.recordStep = true;
          report('在固定中心附近小範圍走位。');
        }
        return;
      }
      patrol.waypoint = (patrol.waypoint + 1) % patrolOffsets.length;
      patrol.legUntil = 0;
      if (!reached(patrol.center)) {
        startPatrolReturn(patrol);
        return walkPatrolReturn(patrol, position, now, reached, stepTo);
      }
    }
    hold([]);
    report(withMinimapHint('在固定中心等待可通行的方向。'));
  }

  function readAquaBoss() {
    if (run.battleMap?.name !== '水世界') return null;
    let prerequisite = null;
    let finalBarUnavailable = false;
    const percentPattern = /^(\d+(?:\.\d+)?)%$/u;
    for (const bar of document.querySelectorAll('#hud .ih .ih-boss')) {
      const name = bar.querySelector('.ih-boss-n');
      const title = visible(bar) ? visibleText(name) : '';
      const phase = rules.aquaBossPhase(title || name?.textContent || '');
      if (!phase) continue;
      const fill = bar.querySelector('.ih-mg-g > i.fg, .ih-boss-bar > i');
      const labelHealth = bar.querySelector('.ih-boss-p')?.textContent?.trim().match(percentPattern);
      const health = fill?.style.width.trim().match(percentPattern) ?? labelHealth;
      const percent = health ? Number(health[1]) : null;
      if (!title || percent === 0 || Number(labelHealth?.[1]) === 0) {
        if (phase === 'final') finalBarUnavailable = true;
        continue;
      }
      if (phase === 'final') return { phase, percent };
      prerequisite ??= { phase, percent };
    }
    return prerequisite && { ...prerequisite, finalBarUnavailable };
  }

  function updateAquaBoss(hudBoss, marks, now) {
    if (!hudBoss) return null;
    const previous = run.aquaBoss;
    // 普通海怒斯的活血條和固定洞窟紅點同時出現時，終王的血條可能尚未更新。
    const canUseFinalMarker = hudBoss.phase === 'prerequisite' && !hudBoss.finalBarUnavailable;
    const finalMarkerAt = canUseFinalMarker ? (marks?.finalBoss ? now : previous?.finalMarkerAt) : undefined;
    const markerOnlyFinal = finalMarkerAt !== undefined && now - finalMarkerAt <= aquaFinalMarkerGraceMs;
    const phase = markerOnlyFinal ? 'final' : hudBoss.phase;
    const boss = previous?.phase === phase ? previous : { phase, confirmed: false, attackRadius: rules.aquaAttackRadius,
      seenAt: now, standingSince: 0, lastPercent: null };
    // 接近王座時白點可能遮住紅點，短暫延續洞窟目標。明確的 0% 或隱藏血條立即取消該紅點證據。
    boss.finalMarkerAt = finalMarkerAt;
    boss.percent = markerOnlyFinal ? null : hudBoss.percent;
    boss.confirmed ||= markerOnlyFinal || boss.percent !== null || Boolean(marks?.boss) || now - boss.seenAt >= aquaBossConfirmationMs;
    return boss;
  }

  function walkToAquaBoss(boss, position, minimapPosition, now, move) {
    clearPickup();
    const name = boss.phase === 'final' ? '最終頭目海怒斯' : '東側頭目海怒斯';
    const area = `aqua-${boss.phase}`;
    if (!boss.confirmed) {
      startPatrolRoute();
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
        if (run.fixedPatrol?.area !== area || run.fixedPatrol.crossing) setPatrolCenter(minimapPosition, now, area);
        move([]);
        return report(`已靠近${name}，停步等待遊戲自動攻擊。`);
      }
    } else {
      boss.standingSince = 0;
    }
    startPatrolRoute();
    const waypoint = rules.aquaBossWaypoint(position, boss.phase);
    const keys = rules.aquaBossMovement(position, waypoint);
    move(keys, distanceToBoss < 15 ? 65 : 0);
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
    if (position && run.config.templeChase && (opening.retry || !inRange)) {
      const boss = readTempleBoss();
      if (boss) {
        const phase = Math.min(boss.phase, rules.templeLastGuard);
        const route = rules.templeBossRoute(position, phase, phase, templeGuardAttackRadius);
        if (route?.arrived || route?.keys.length) {
          run.templeOpening = null;
          return false;
        }
      }
    }
    if (!inRange) {
      hold([]);
      opening.progressAt = 0;
      report(!projection ? '等待核對時間神殿的小地圖地形，已停步。' :
        !position ? '時間神殿開場，等待重新辨識小地圖白點。' : '等待確認時間神殿的開場走廊位置，已停步。');
      return null;
    }
    if (starting) Object.assign(opening, { phase: 'walking', segment: 1, progressAt: 0 });
    return position;
  }

  function retryTempleOpeningStep(motion, remaining, keys, pulse, now) {
    const retry = motion.retry;
    if (!retry) return false;
    retry.remaining ??= remaining;
    if (retry.remaining - remaining >= templeOpeningProgress) {
      motion.retry = null;
      motion.progressAt = null;
      return false;
    }
    if (now >= retry.nextAt && keys.length) {
      // 只沿現在核實的路段短按一次，持續受阻就延長停步時間。
      retry.delay = Math.min(retry.delay * 2, templeOpeningRetryMaxMs);
      retry.nextAt = now + retry.delay;
      hold(keys, pulse);
      report('時間神殿開場走位受阻，正在短步試走。');
    } else {
      hold([]);
      report(templeOpeningBlocked);
    }
    return true;
  }

  function walkToTempleTurn(position, minimapPosition, now) {
    const opening = run.templeOpening;
    let remaining = distance(position, rules.templeOpeningRoute[opening.segment]);
    if (remaining <= rules.templeArrivalRadius) {
      if (opening.segment === rules.templeOpeningRoute.length - 1) {
        hold([]);
        run.anchor = minimapPosition;
        setPatrolCenter(minimapPosition, now, 'temple-turn');
        run.templeOpening = null;
        if (!run.config.noPickup) run.templeOpeningReachedAt = now;
        report('已抵達時間神殿第一個轉彎。');
        return;
      }
      opening.segment += 1;
      opening.progressAt = 0;
      opening.retry = null;
      remaining = distance(position, rules.templeOpeningRoute[opening.segment]);
    }
    startPatrolRoute();

    const keys = rules.templeOpeningMovement(position, opening.segment);
    const pulse = remaining < 220 ? 55 : 105;
    if (retryTempleOpeningStep(opening, remaining, keys, pulse, now)) return;
    if (!opening.progressAt || opening.remaining - remaining >= templeOpeningProgress) {
      opening.progressAt = now;
      opening.remaining = remaining;
    } else if (now - opening.progressAt > 2200) {
      hold([]);
      opening.retry = { remaining, delay: templeOpeningRetryMs, nextAt: now + templeOpeningRetryMs };
      run.playerRecovery = { sample: null };
      return report(templeOpeningBlocked);
    }
    hold(keys, pulse);
    report('沿回憶之路前往時間神殿第一個轉彎。');
  }

  function readTempleBoss(state = null) {
    const health = (bar, selector) => {
      const match = /^(\d+(?:\.\d+)?)%$/u.exec(visibleText(bar.querySelector(selector)));
      const percent = Number(match?.[1]);
      return percent > 0 && percent <= 100 ? percent : null;
    };
    let ordinary = null;
    let finalBarVisible = false;
    for (const bar of document.querySelectorAll('#hud .ih .ih-boss')) {
      if (!visible(bar)) continue;
      const phase = rules.templeBossPhase(visibleText(bar.querySelector('.ih-boss-n')));
      if (phase < 0) continue;
      const percent = health(bar, '.ih-boss-p');
      if (phase === rules.templeBosses.length - 1) {
        // 終王房的多多、利里諾斯與早段守關王可能同名。
        finalBarVisible = true;
        if (percent !== null) {
          if (state) state.finalSeen = true;
          return { phase, percent };
        }
      } else if (percent !== null) ordinary ??= { phase, percent };
    }
    if (state?.finalSeen) return null;
    if (ordinary || finalBarVisible) return ordinary;
    const extras = [];
    for (const bar of document.querySelectorAll('#hud .ih .ih-bossx .ih-bx')) {
      if (!visible(bar)) continue;
      const phase = rules.templeBossPhase(visibleText(bar.querySelector('.ih-bx-n')), true);
      const percent = health(bar, '.ih-bx-p');
      if (phase >= 0 && percent !== null) extras.push({ phase, percent });
    }
    return extras.find(boss => boss.phase === state?.motion?.phase) ?? extras.sort((a, b) => a.phase - b.phase)[0] ?? null;
  }

  function resetTempleMovement() {
    const motion = run.templeState?.motion;
    if (motion) Object.assign(motion, { progressAt: null, standingAt: null });
  }

  function observeTempleGate(state) {
    let closed = null;
    for (const notice of document.querySelectorAll('#hud .ih .ix-feed .ix-row:is(.warn,.good,.boss) .tx, #hud .ih .ix-ann-in:is(.good,.boss) > b > span')) {
      const text = visibleText(notice);
      if (!text || state.notices.get(notice) === text) continue;
      state.notices.set(notice, text);
      if (text.startsWith('守護者再臨')) state.finalSeen = true;
      if (text.startsWith('封印門還關著')) closed = true;
      else if (closed !== true && /^(?:封印解除|守護者再臨)/u.test(text)) closed = false;
    }
    return closed;
  }

  function walkToTempleBoss(phase, percent, state, position, now, path) {
    const target = rules.templeBosses[phase];
    const destination = state.finalSeen ? '第三廣場' : target.name;
    if (state.gateClosed) {
      hold([]);
      return report('時間神殿封印門仍關著，原地等待開門。');
    }
    const motion = state.motion;
    if (path?.arrived) {
      motion.retry = null;
      if (state.finalSeen) {
        state.finalStopped = true;
        hold([]);
        return report('時間神殿末段，留在第三廣場。');
      }
      if (motion.percent === undefined || percent < motion.percent) motion.standingAt = now;
      motion.standingAt ??= now;
      motion.percent = percent;
      motion.progressAt = null;
      // 血量未降時給短射程技能一次更近的站定位置。
      if (now - motion.standingAt < 2100 || motion.attackRadius === 90) {
        hold([]);
        return report(`已靠近${target.name}，停步等待遊戲自動攻擊。`);
      }
      motion.attackRadius = 90;
      path = rules.templeBossRoute(position, phase, state.openedPhase, motion.attackRadius);
    } else motion.standingAt = null;
    if (!path?.keys.length) {
      hold([]);
      return report(`等待可通行路線前往${destination}。`);
    }
    const pulse = distance(position, target) < 280 ? 65 : 105;
    if (retryTempleOpeningStep(motion, path.remaining, path.keys, pulse, now)) return;
    if (motion.progressAt === null || motion.remaining - path.remaining >= 62) {
      motion.progressAt = now;
      motion.remaining = path.remaining;
    } else if (now - motion.progressAt >= 2400) {
      hold([]);
      return report(`前往${destination}時走位沒有進展，已放開方向鍵。`);
    }
    hold(path.keys, pulse);
    return report(`沿時間神殿走廊前往${destination}。`);
  }

  function resetTemplePickup(minimapPosition) {
    clearPickup();
    Object.assign(run, { anchor: minimapPosition, stationaryOrigin: null,
      lastLoot: [], lastPotions: [], blocks: 0, clearPosition: null, walkReadyAt: 0, startedWalking: false,
      prioritySeenAt: -Infinity, standUntil: 0, patrolWaitUntil: 0 });
    hold([]);
  }

  function walkTempleBattle(position, minimapPosition, now, openingRetry) {
    const state = run.templeState ??= { motion: null, openedPhase: 0, finalSeen: false, gateClosed: false, notices: new WeakMap() };
    const closed = observeTempleGate(state);
    const boss = readTempleBoss(state);
    const phase = state.finalSeen ? rules.templeLastGuard : boss?.phase;
    if (phase > state.openedPhase) {
      // 後段首領登場代表前面的封印門可以通行。
      state.openedPhase = phase;
      state.gateClosed = false;
    }
    if (closed !== null && closed !== state.gateClosed) {
      state.gateClosed = closed;
      resetTempleMovement();
    }
    const { templeChase: chase, noPickup } = run.config;
    if (chase && !run.config.stationary && phase === undefined && state.motion?.arrived) {
      // 守關王離場後，先等關卡換段。只延後待機巡邏，附近拾取與回程照常。
      state.guardSettleUntil = now + templeGuardSettleMs;
    }
    const beyondThirdGate = rules.templeBeyondFinalGate(position);
    const plazaMargin = chase && state.motion?.toPlaza ? 55 : 0;
    const reachedPlaza = (!boss || state.finalSeen) && (state.finalStopped || rules.templeFinalStop(position, plazaMargin));
    if (beyondThirdGate || reachedPlaza) {
      state.finalStopped ||= state.finalSeen;
      const canPickUp = !beyondThirdGate && !noPickup && (!chase || !state.gateClosed);
      if (canPickUp && state.motion && !state.motion.arrived) {
        resetTemplePickup(minimapPosition);
        setPatrolCenter(minimapPosition, now, `temple-${rules.templeLastGuard}`);
      }
      state.motion = null;
      if (canPickUp) return false;
      clearPickup();
      hold([]);
      report('時間神殿末段，留在當地等待。');
      return true;
    }
    if (!noPickup && run.templeOpeningReachedAt !== null && now - run.templeOpeningReachedAt < templeOpeningPickupMaxMs &&
        !state.gateClosed) return false;
    if (chase && phase !== undefined) {
      run.templeOpeningReachedAt = null;
      if (state.motion?.phase !== phase || state.motion.toPlaza !== state.finalSeen) {
        clearPickup();
        state.motion = { phase, toPlaza: state.finalSeen, attackRadius: templeGuardAttackRadius, progressAt: null, standingAt: null,
          retry: openingRetry && { ...openingRetry, remaining: null } };
      }
      const motion = state.motion;
      const reachedBoss = !noPickup && motion.arrived;
      const path = state.gateClosed || reachedBoss ? null : rules.templeBossRoute(position, phase, state.openedPhase, motion.attackRadius);
      if (!noPickup && !state.gateClosed && (reachedBoss || path?.arrived)) {
        if (!reachedBoss) {
          motion.arrived = true;
          motion.standingAt = null;
          motion.retry = null;
          state.finalStopped ||= phase === rules.templeLastGuard;
          resetTemplePickup(minimapPosition);
          setPatrolCenter(minimapPosition, now, `temple-${phase}`);
        }
        if (boss?.percent < motion.percent) {
          motion.standingAt = now;
          motion.attackRadius = templeGuardAttackRadius;
        }
        motion.percent = boss?.percent;
        return false;
      }
      startPatrolRoute();
      walkToTempleBoss(phase, boss?.percent, state, position, now, path);
      return true;
    }
    if (!state.motion) return false;
    if (!state.motion.arrived || noPickup) resetTemplePickup(minimapPosition);
    state.motion = null;
    if (!chase || !noPickup) return false;
    report('時間神殿首領已離場，留在當地等待。');
    return true;
  }

  function checkTempleAttack(position, collecting, now) {
    const state = run.templeState;
    const motion = state?.motion;
    if (!motion?.arrived || motion.toPlaza || motion.attackRadius === 90) return;
    if (collecting) {
      motion.standingAt = null;
      return;
    }
    motion.standingAt ??= now;
    if (now - motion.standingAt < 2100) return;
    motion.standingAt = now;
    const closer = rules.templeBossRoute(position, motion.phase, state.openedPhase, 90);
    if (!closer?.keys.length) return;
    // 拾取期間及首領血量仍在下降時留在當地。攻擊停滯才給短射程一次補近的機會。
    Object.assign(motion, { arrived: false, attackRadius: 90, progressAt: null });
    clearPickup();
  }

  function resetFutureMovement() {
    if (run.futureMotion) {
      Object.assign(run.futureMotion, { waypoint: null, progressAt: null, position: null,
        blocked: '', blockedUntil: 0, retryAt: 0, stalled: false, lastInsideAt: null });
    }
  }

  function finishFutureMovement(position) {
    if (!run.futureMotion) return;
    clearPickup();
    run.futureMotion = null;
    run.anchor = position;
    Object.assign(run, { stationaryOrigin: null, lastLoot: [], walkReadyAt: 0,
      blocks: 0, clearPosition: null, startedWalking: false });
  }

  function futureObjective(state, position, bosses, now, followFinale) {
    if (followFinale && state.finale) {
      if (state.finale.cleared) return null;
      const final = bosses.find(point => distance(point, rules.futureFinale) <= 9);
      if (final) updateFutureEvent(state, { stage: 'finale' }, now);
      return { id: 'finale', stage: 'finale', name: '榮譽殿堂尾王', goal: final ?? rules.futureFinale,
        expired: now > state.finale.until };
    }
    if (now - (state.chargeAt ?? -Infinity) < 2500) {
      const nearby = state.vaults.find(({ center }) => distance(center, position) <= 13);
      if (nearby) updateFutureEvent(state, { name: nearby.name, stage: 'ready' }, now);
    }
    const active = run.futureMotion;
    const vaults = state.vaults.filter(site => site.stage && site.stage !== 'opened' &&
      (site.until >= now || (active?.id === `${site.name}:ready` && active.insideMs > 0)));
    vaults.sort((a, b) => futureVaultStages.indexOf(b.stage) - futureVaultStages.indexOf(a.stage) ||
      Number(active?.id === `${b.name}:${b.stage}`) - Number(active?.id === `${a.name}:${a.stage}`) ||
      distance(position, a.center) - distance(position, b.center));
    const [vault] = vaults;
    if (!vault) return null;
    const { name, stage, center, post } = vault;
    const nearby = stage === 'guard' ? bosses.filter(point => distance(point, post) <= 27) : [];
    const goal = stage === 'ready' ? center : nearby.length === 1 ? nearby[0] : post;
    if (nearby.length === 1) updateFutureEvent(state, { name, stage }, now);
    return { id: `${name}:${stage}`, stage, name, goal };
  }

  function walkFutureBattle(state, marks, projection, position, chart, now, move, followFinale) {
    const time = performance.now();
    const bosses = (marks.bosses ?? []).map(projection.toChart);
    const activeMarkers = rules.futureVaultMarkers(marks.image, projection, marks.geometry.pixelRatio);
    for (const name of activeMarkers) updateFutureEvent(state, { name, stage: 'ready' }, time);
    if (activeMarkers.length) marks.loot = marks.loot.filter(point => !state.vaults.some(vault =>
      activeMarkers.includes(vault.name) && distance(projection.toChart(point), vault.center) < 6));
    const objective = futureObjective(state, chart, bosses, time, followFinale);
    if (!objective) {
      finishFutureMovement(position);
      return false;
    }
    const { id, stage, name, goal } = objective;
    if (run.futureMotion?.id !== id) {
      clearPickup();
      startPatrolRoute();
      run.futureMotion = { id, goal, waypoint: null, position: null, progressAt: null, lastInsideAt: null,
        insideMs: 0, chargeAt: null, attempts: 0, stalled: false, blocked: '', blockedUntil: 0, retryAt: 0, keys: '' };
    }
    const motion = run.futureMotion;
    if (objective.expired) {
      hold([]);
      report('等待重新確認榮譽殿堂尾王。');
      return true;
    }
    const remaining = distance(chart, goal);
    const inside = stage === 'ready'
      ? ((chart.x - goal.x) / 10) ** 2 + ((chart.y - goal.y) / 6) ** 2 <= 1
      : remaining <= 8.5 && rules.futurePassage(chart, goal);
    if (inside) {
      if (run.fixedPatrol?.area !== id || run.fixedPatrol.crossing) setPatrolCenter(position, now, id);
      if (stage === 'ready') {
        if (state.chargeAt !== undefined && state.chargeAt !== motion.chargeAt && time - state.chargeAt < 2500) {
          motion.chargeAt = state.chargeAt;
          motion.insideMs = 0;
        } else if (motion.lastInsideAt !== null && now - motion.lastInsideAt < 300) {
          motion.insideMs += now - motion.lastInsideAt;
        }
        motion.lastInsideAt = now;
      }
      motion.progressAt = null;
      motion.waypoint = null;
      move([]);
      report(stage === 'ready' ? (motion.insideMs > 22_000 ? `${name}藍圈尚未收到開庫確認，原地等候新的提醒。` :
        `已進入${name}藍圈，等待遊戲確認開庫。`) : `已靠近${name}${stage === 'guard' ? '守衛' : ''}，停步等待遊戲攻擊。`);
      return true;
    }
    motion.lastInsideAt = null;
    if (motion.stalled) {
      if (distance(chart, motion.position) < 4.5 && distance(goal, motion.goal) < 4) {
        hold([]);
        report(`前往${name}的走位沒有進展，停步等待位置或目標更新。`);
        return true;
      }
      resetFutureMovement();
      motion.attempts = 0;
    }
    if (now < motion.retryAt) {
      move([]);
      report(`前往${name}的走位受阻，停步重新辨識路線。`);
      return true;
    }
    if (motion.progressAt === null || distance(chart, motion.position) >= 3.5) {
      if (motion.position && distance(chart, motion.position) >= 3.5) {
        motion.attempts = 0;
        motion.blocked = '';
      }
      motion.position = chart;
      motion.progressAt = now;
    } else if (now - motion.progressAt > 1800) {
      hold([]);
      if (++motion.attempts >= 3) {
        motion.stalled = true;
        report(`前往${name}的走位沒有進展，停步等待位置或目標更新。`);
        return true;
      }
      Object.assign(motion, { blocked: motion.keys, blockedUntil: now + 1200, retryAt: now + 480, progressAt: null, waypoint: null });
      report(`前往${name}的走位受阻，停步重新辨識路線。`);
      return true;
    }
    if (distance(goal, motion.goal) > 4) motion.waypoint = null;
    motion.goal = goal;
    motion.waypoint = rules.futureWaypoint(chart, goal, motion.waypoint);
    const keys = rules.futureMovement(chart, motion.waypoint, now < motion.blockedUntil ? motion.blocked : '');
    motion.keys = keys.join(' ');
    move(keys, remaining < 17 ? 75 : 110);
    const target = `${name}${stage === 'guard' ? '守衛' : stage === 'ready' ? '藍圈' : ''}`;
    report(keys.length ? `沿路線前往${target}。` : `等待可通行方向前往${target}。`);
    return true;
  }

  function readVillagePointers() {
    let phase = -1;
    const hints = [];
    for (const pointer of document.querySelectorAll('#hud .ih .ix-cp.ev[title]:not(.mt)')) {
      if (!visible(pointer)) continue;
      const icon = visibleText(pointer.querySelector('.ic b'));
      if (icon === '王') phase = Math.max(phase, rules.villagePointerPhase(pointer.title));
      if (icon === '索') hints.push(pointer.title);
    }
    return { phase, hints };
  }

  function readVillageBoss(phase) {
    for (const bar of document.querySelectorAll('#hud .ih .ih-boss, #hud .ih .ih-bossx .ih-bx')) {
      if (!visible(bar)) continue;
      const auxiliary = bar.classList.contains('ih-bx');
      const name = auxiliary ? '.ih-bx-n' : '.ih-boss-n';
      const health = auxiliary ? '.ih-bx-p' : '.ih-boss-p';
      if (rules.villageBossPhase(visibleText(bar.querySelector(name)), auxiliary) !== phase) continue;
      const match = /^(\d+(?:\.\d+)?)%$/u.exec(visibleText(bar.querySelector(health)));
      const percent = Number(match?.[1]);
      if (percent >= 0 && percent <= 100) return percent;
    }
    return null;
  }

  function resetVillageMovement() {
    const motion = run?.villageMotion;
    if (motion) Object.assign(motion, { progress: null, route: null, nextStepAt: 0, blockedAt: null });
  }

  function updateVillageObjective(phase, marks, now) {
    let motion = run.villageMotion;
    if (phase >= 0 && (!motion || phase >= motion.phase)) {
      if (motion?.phase !== phase) {
        clearPickup();
        startPatrolRoute();
        hold([]);
        motion = run.villageMotion = { phase, seenAt: now, nextStepAt: 0, progress: null, arrived: false,
          route: null, attempt: motion?.attempt ?? null, skipped: new Set() };
      }
      motion.seenAt = now;
    }
    if (!motion) return null;
    const percent = readVillageBoss(motion.phase);
    if (!motion.attempt && (percent === 0 || (percent === null && now - motion.seenAt > 9500))) {
      clearPickup();
      run.villageMotion = null;
      return null;
    }
    const site = rules.villageSites[motion.phase];
    const bossPoints = percent > 0 ? marks.bosses.map(marks.villageProjection.toChart)
      .filter(point => distance(point, site) <= 48 && rules.villageWalkable(point, 1.2)) : [];
    return { motion, site, goal: bossPoints.length === 1 ? bossPoints[0] : site };
  }

  function villageRideSample(attempt, position, now) {
    const progress = rules.villageRideProgress(position, attempt.ride);
    if (progress === null || progress < 8 || progress < attempt.travelled - 6) return null;
    const since = Math.max(220, now - attempt.travelAt);
    return progress <= attempt.travelled + attempt.ride.speed * since / 1000 + 12 ? progress : null;
  }

  function finishVillageRide(motion) {
    motion.skipped.add(motion.attempt.ride.id);
    Object.assign(motion, { attempt: null, route: null, nextStepAt: 0, progress: null });
    hold([]);
  }

  function watchVillageRide(motion, position, available, now) {
    const attempt = motion.attempt;
    if (!attempt) return false;
    const { ride } = attempt;
    const progress = villageRideSample(attempt, position, now);
    if (distance(position, ride.to) <= 7 && (attempt.flying || attempt.enteredAt !== null || progress !== null)) {
      hold([]);
      const landing = attempt.landing;
      if (!landing || distance(position, landing.position) > 2.5) attempt.landing = { position, at: now };
      if (landing && attempt.landing === landing && now - landing.at >= 220 && rules.villageWalkable(position, -1.8)) {
        finishVillageRide(motion);
        run.playerRecovery = { sample: null };
        report('滑索到站，重新確認角色位置。');
      } else report('滑行中，等待確認到站。');
      return true;
    }
    attempt.landing = null;
    if (progress !== null && (attempt.flying || attempt.enteredAt !== null || !rules.villageWalkable(position, -1.8))) {
      attempt.flying = true;
      if (progress >= attempt.travelled + 2) Object.assign(attempt, { travelled: progress, travelAt: now });
    }
    if (attempt.flying) {
      if (now - attempt.travelAt >= 1400) finishVillageRide(motion);
      else hold([]);
      report('滑行中，等待確認到站。');
      return true;
    }
    if (!available.includes(ride.id)) {
      finishVillageRide(motion);
      return false;
    }
    if (attempt.enteredAt === null && rules.villageInsideRope(position, ride.from, 0.25)) attempt.enteredAt = now;
    if (attempt.enteredAt === null) return false;
    const waited = now - attempt.enteredAt;
    if (waited > 1800) {
      finishVillageRide(motion);
      report('滑索沒有起飛，改從步道前進。');
      return true;
    }
    if (waited >= 620 && attempt.corrections < 3 && now >= attempt.correctAfter) {
      const keys = rules.villageMovement(position, ride.from, ride.from);
      const first = attempt.corrections === 0;
      attempt.corrections++;
      attempt.correctAfter = now + 220;
      hold(keys.length || !first ? keys : attempt.keys, 45);
    } else hold([]);
    report('在滑索入口停步，等候自動搭乘。');
    return true;
  }

  function walkVillageBattle(objective, position, minimapPosition, available, now, healing = false) {
    const { motion, site, goal } = objective;
    if (watchVillageRide(motion, position, available, now)) return true;
    if (distance(position, goal) <= (motion.arrived ? 18 : 11) && rules.villagePassage(position, goal)) {
      if (!motion.arrived) {
        clearPickup();
        hold([]);
        setPatrolCenter(minimapPosition, now, `village-${motion.phase}`);
        Object.assign(run, { anchor: minimapPosition, stationaryOrigin: null,
          lastLoot: [], lastPotions: [], walkReadyAt: 0, standUntil: 0, patrolWaitUntil: 0, blocks: 0, clearPosition: null });
        motion.arrived = true;
        motion.progress = null;
      }
      if (!run.config.noPickup) return false;
      hold([]);
      report(`抵達${site.name}，停步等待王。`);
      return true;
    }
    if (motion.arrived) {
      clearPickup();
      startPatrolRoute();
      motion.arrived = false;
    }
    if (healing && !motion.attempt) {
      resetVillageMovement();
      return false;
    }
    if (motion.blockedAt && distance(position, motion.blockedAt.position) < 4 &&
        distance(goal, motion.blockedAt.goal) < 4 && available.join('') === motion.blockedAt.available) {
      hold([]);
      report(`前往${site.name}時走位沒有進展，等待位置或路線更新。`);
      return true;
    }
    motion.blockedAt = null;
    if (now < motion.nextStepAt) return true;
    const ready = available.filter(id => !motion.skipped.has(id));
    const readiness = ready.join('');
    let route = motion.route;
    // 接近索口時維持同一個入口。普通路段留住仍可通行的中繼點，等到附近再重算。
    if (!route || route.readiness !== readiness || distance(route.goal, goal) > 3 ||
        distance(position, route.waypoint) <= 3 || !rules.villageWalkingPassage(position, route.waypoint, route.ride?.from)) {
      const path = rules.villageRoute(position, goal, ready);
      route = motion.route = path && { ...path, goal, readiness, afterWaypoint: path.cost - distance(position, path.waypoint) };
    }
    let keys = route ? rules.villageMovement(position, route.waypoint, route.ride?.from) : [];
    const shortStep = route && !keys.length;
    if (shortStep) keys = rules.villageMovement(position, route.waypoint, route.ride?.from, 4);
    const entryDistance = route?.ride ? distance(position, route.ride.from) : Infinity;
    if (entryDistance <= 9) {
      motion.attempt ??= { ride: route.ride, enteredAt: null, flying: false, travelled: 0, travelAt: now,
        corrections: 0, correctAfter: 0, keys };
      if (watchVillageRide(motion, position, available, now)) return true;
    }
    if (!keys.length) {
      hold([]);
      report(`等待可通行路線前往${site.name}。`);
      return true;
    }
    const remaining = route.afterWaypoint + distance(position, route.waypoint);
    if (!motion.progress || motion.progress.remaining - remaining >= 1.6 || distance(goal, motion.progress.goal) > 5) {
      motion.progress = { remaining, goal, at: now };
    } else if (now - motion.progress.at >= 2100) {
      if (motion.attempt) finishVillageRide(motion);
      else if (route?.ride) motion.skipped.add(route.ride.id);
      else motion.blockedAt = { position, goal, available: available.join('') };
      hold([]);
      motion.progress = null;
      motion.route = null;
      motion.nextStepAt = now + 1400;
      report(`前往${site.name}時走位沒有進展，已放開方向鍵。`);
      return true;
    }
    const close = distance(position, route.waypoint) <= 14 || entryDistance <= 14;
    if (close || shortStep) motion.nextStepAt = now + 210;
    hold(keys, entryDistance <= 8 || shortStep ? 38 : close ? 58 : 115);
    report(route.ride ? `前往可搭乘的滑索，再往${site.name}。` : `前往${site.name}等待王。`);
    return true;
  }

  function walk(canvas, now) {
    const { stationary, noPickup } = run.config;
    const hp = battleHealth();
    if (!stationary && hp === 0) {
      hold([]);
      if (run.fixedPatrol) run.fixedPatrol.recordStep = false;
      return report('角色已倒下，停止走位。');
    }
    let temple = run.battleMap?.name === '時間神殿';
    const future = futureBattle?.confirmed && run.battleMap === futureMap ? futureBattle : null;
    // 開場標題已消失時，只有存活的神殿首領才觸發未辨識地圖的地形核對。
    const templeCandidate = !run.battleMap && Boolean(readTempleBoss());
    let village = run.battleMap === villageMap;
    const unconfirmedMap = !run.battleMap || (run.resumed && !nonRaidBattle?.map);
    const villageCandidate = village || (!temple && !templeCandidate && !future && unconfirmedMap);
    if (noPickup && !temple && !templeCandidate && !future && !villageCandidate) return standWithoutPickup();
    const aquaHud = noPickup ? null : readAquaBoss();
    const opening = run.templeOpening;
    const initializingPlayer = run.position == null;
    const requireUniquePlayer = initializingPlayer || run.playerRecovery !== null ||
      (run.missingAt && now - run.missingAt >= minimapRecoveryDelayMs);
    const marks = readMinimap(canvas, aquaHud?.phase ?? null, true, requireUniquePlayer || !stationary || Boolean(opening),
      templeCandidate, villageCandidate);
    const observeLocation = identified => observeMinimapLocation(run.battleHud, canvas, identified, 1.6, performance.now());
    const boss = run.aquaBoss = updateAquaBoss(aquaHud, marks, now);
    const villagePointers = marks?.villageProjection ? readVillagePointers() : null;
    const villagePhase = villagePointers ? Math.max(villagePointers.phase, ...marks.villagePhases) : -1;
    if (!village && marks?.villageProjection && villagePhase >= 0) {
      village = true;
      run.battleMap = villageMap;
      run.playerRecovery = { sample: null };
      run.fixedPatrol = null;
      clearPickup();
      saveCheckpoint(false);
    }
    if (noPickup && !temple && !templeCandidate && !future && !village) return standWithoutPickup();
    if (!marks) {
      observeLocation(null);
      if (opening) opening.progressAt = 0;
      run.playerRecovery = { sample: null };
      return waitForMinimapPlayer(now);
    }
    const field = marks.field;
    if (!run.templeOpening && (temple || templeCandidate) && (!marks.templeProjection || (templeCandidate && field))) {
      observeLocation(false);
      run.playerRecovery = { sample: null };
      return waitForMinimapPlayer(now, '等待核對時間神殿的小地圖地形，已停步。');
    }
    if (templeCandidate) {
      run.battleMap = rules.maps.find(map => map.name === '時間神殿');
      temple = true;
      run.fixedPatrol = null;
      saveCheckpoint(false);
    }
    const templePatrol = !stationary && temple;
    if (field) {
      if (!run.battleMap) {
        run.battleMap = rules.maps.find(map => map.name === field.name);
        saveCheckpoint(false);
      }
      if (!run.anchor || run.anchorMap !== field.name || distance(run.anchor, field.anchor) > 0.0025) {
        // 中途確認地圖後，以該地圖的出生點取代暫時座標。
        run.anchor = field.anchor;
        run.anchorMap = field.name;
        if (run.fixedPatrol && !field.central(run.fixedPatrol.center)) run.fixedPatrol = null;
        run.stationaryOrigin = null;
        clearPickup();
      }
    } else if (centralMaps.has(run.battleMap?.name) || (!run.battleMap && centralMaps.has(run.config.map?.name))) {
      observeLocation(false);
      hold([]);
      return report((run.battleMap ?? run.config.map).name === rules.iceFieldName ? '等待確認冰原小地圖，先停止走位。' :
        '等待確認露臺小地圖，先停止走位。');
    }
    const villageProjection = village && marks.villageProjection;
    const { width, height, pixelRatio, native } = marks.geometry;
    const futureProjection = future && rules.futureProjection(width, height, pixelRatio);
    observeLocation(Boolean(marks.player && (!village || villageProjection) && (!future || futureProjection)));
    let position = marks.player;
    const villageAttempt = village && run.villageMotion?.attempt;
    const expectedRide = villageAttempt && position && marks.villageProjection &&
      villageRideSample(villageAttempt, marks.villageProjection.toChart(position), now) !== null;
    if (requireUniquePlayer || run.playerRecovery) position = confirmMinimapPlayer(position, now);
    else if (!expectedRide && (!stationary || run.missingAt || field || future || temple || village) && position && run.position &&
        distance(position, run.position) > minimapContinuityDistance) {
      // 舊座標只用於連續追蹤；較大的跳點必須從下一幀起重新核對是否唯一。
      run.playerRecovery = { sample: null };
      position = null;
    }
    if (!position && (opening || ((native || future) && run.position))) run.playerRecovery ??= { sample: null };
    if (run.playerRecovery && !position && !opening) return waitForMinimapPlayer(now);
    const templePosition = opening ? prepareTempleOpening({ ...marks, player: position }, now) : false;
    if (templePosition === null) return;
    if (!position) return waitForMinimapPlayer(now);
    run.missingAt = 0;
    run.playerRecovery = null;
    recordPatrolStep(!stationary && run.fixedPatrol, position);
    run.position = position;
    if (templePosition) return walkToTempleTurn(templePosition, position, now);
    const templeProjection = marks.templeProjection;
    const templeWorld = templeProjection?.toWorld(position);
    if (temple && !templeWorld) {
      resetTempleMovement();
      hold([]);
      return report('等待核對時間神殿的小地圖地形，已停步。');
    }
    if (temple && walkTempleBattle(templeWorld, position, now, opening?.retry)) return;
    const templePickup = !noPickup && templeWorld ? rules.templePickupArea(templeWorld) : null;
    if (village && (!stationary || run.villageMotion) && !villageProjection) {
      return waitForMinimapPlayer(now, '等待核對黃昏的勇士之村小地圖。');
    }
    const villagePosition = villageProjection && villageProjection.toChart(position);
    const villageObjective = villageProjection && updateVillageObjective(villagePhase, marks, now);
    const villageRopes = villageObjective && rules.villageAvailableRopes(marks.image, villageProjection, marks.geometry.pixelRatio,
      villagePointers.hints);
    if (noPickup && villageObjective && walkVillageBattle(villageObjective, villagePosition, position, villageRopes, now)) return;
    const projection = (boss || (!stationary && run.battleMap?.name === '水世界')) && rules.aquaProjection(width, height, pixelRatio);
    const aquaPosition = projection && projection.toChart(position);
    const futurePosition = futureProjection && futureProjection.toChart(position);
    if (future && !futureProjection) return waitForMinimapPlayer(now);
    const heroCast = !noPickup && observeHeroStandingCast(now);
    const stationaryPickup = stationary && !boss;
    const move = (keys, pulseMs = 0, allowStandingCast = false) => {
      if (keys.length && templePickup && !templePickup.allows(keys, pulseMs && pulseMs <= 72 ? 70 : 115)) {
        hold([]);
        report('時間神殿的拾取路線受限，先在當地等待。');
        return true;
      }
      if (keys.length && villageObjective) {
        const dx = Number(keys.includes('ArrowRight')) - Number(keys.includes('ArrowLeft'));
        const dy = Number(keys.includes('ArrowDown')) - Number(keys.includes('ArrowUp'));
        const factor = 5 / Math.hypot(dx, dy);
        const next = { x: villagePosition.x + dx * factor, y: villagePosition.y + dy * factor };
        if (!rules.villageWalkingPassage(villagePosition, next) ||
            (villageObjective.motion.arrived && distance(next, villageObjective.goal) > 19)) {
          hold([]);
          report(`抵達${villageObjective.site.name}，在當地等待王。`);
          return true;
        }
      }
      if (allowStandingCast) {
        if (heroCast && holdForHeroStandingCast(heroCast, marks.image, position, pixelRatio, now)) return true;
        if (holdForStandingCast(observeStandingCasts(marks.image, position, pixelRatio, now), position, now)) return true;
      }
      if (heroCast) heroCast.until = 0;
      const movementPulse = field || templePickup || villageObjective || stationaryPickup ? Math.min(pulseMs || stationaryMovePulseMs, stationaryMovePulseMs) : pulseMs;
      hold(keys, movementPulse);
      return false;
    };
    if (future) {
      if (walkFutureBattle(future, marks, futureProjection, position, futurePosition, now, move, !noPickup)) return;
    } else finishFutureMovement(position);
    if (noPickup) return standWithoutPickup();
    const centralStatus = field?.name === rules.terraceFieldName ? '在露臺中央島' : '在冰原中央';
    run.anchor ??= position;
    if (field && !field.central(position)) {
      clearPickup();
      run.stationaryOrigin = null;
      hold([]);
      return report(`在${field.label}安全拾取區外，原地等待。`);
    }
    if (stationaryPickup) run.stationaryOrigin ??= position;
    const villageCrossing = villageObjective && !villageObjective.motion.arrived;
    const aquaArea = boss && `aqua-${boss.phase}`;
    const aquaCrossing = boss && (run.fixedPatrol?.area !== aquaArea || run.fixedPatrol.crossing);
    if (!stationary && !run.fixedPatrol && !villageCrossing && !aquaCrossing) setPatrolCenter(position, now);
    const patrol = !stationary && run.fixedPatrol;
    let localPatrol = patrol && !patrol.crossing && !villageCrossing && !aquaCrossing;
    const pickupCenter = patrol?.center ?? run.anchor;
    const pickupDistance = point => patrol ? Math.hypot((point.x - pickupCenter.x) / patrol.scaleX,
      (point.y - pickupCenter.y) / patrol.scaleY) : distance(pickupCenter, point);
    const outsidePickupArea = pickupDistance(position) > pickupRadius + pickupOvershoot;
    const xMargin = 6 * pixelRatio / width;
    const yMargin = 6 * pixelRatio / height;
    const canTravel = point => {
      if (point.x < xMargin || point.x > 1 - xMargin || point.y < yMargin || point.y > 1 - yMargin) return false;
      if (field && (!field.central(point) || !field.reachable(position, point))) return false;
      if (patrol && projection && !rules.aquaPassage(aquaPosition, projection.toChart(point), 0)) return false;
      if (futureProjection && !rules.futurePassage(futurePosition, futureProjection.toChart(point))) return false;
      if (templePickup && !templePickup.reachable(templeProjection.toWorld(point))) return false;
      if (villageProjection && (villageObjective || patrol)) {
        const drop = villageProjection.toChart(point);
        if (!rules.villageWalkingPassage(villagePosition, drop) || (villageObjective && distance(drop, villageObjective.goal) > 16)) return false;
      }
      return true;
    };
    const canReachDrop = point => {
      if (!canTravel(point) || pickupDistance(point) > pickupRadius) return false;
      return !stationaryPickup || distance(run.stationaryOrigin, point) <= stationaryPickupRadius;
    };
    const canPickUp = point => !outsidePickupArea && canReachDrop(point);
    const canHeal = point => {
      if (villageObjective && !villageObjective.motion.arrived) {
        const drop = villageProjection.toChart(point);
        return distance(villagePosition, drop) <= 23 && rules.villageWalkingPassage(villagePosition, drop);
      }
      return boss ? distance(position, point) <= pickupRadius &&
        (!projection || rules.aquaPassage(aquaPosition, projection.toChart(point), 0)) : canReachDrop(point);
    };
    run.ignored = run.ignored.filter(mark => mark.until > now);
    const canTrackLoot = mark => canPickUp(mark) &&
      !run.ignored.some(ignored => ignored.kind !== 'potion' && distance(mark, ignored) < 0.025);
    const atPickupApproach = point => Math.abs(point.x - position.x) <= Math.max(pickupStopTolerance, 1.1 / width) &&
      Math.abs(point.y - position.y) <= Math.max(pickupStopTolerance, 1.1 / height);
    const patrolTolerance = Math.max(0.008, 1.05 / Math.min(width, height));
    const reachedPatrolPoint = point => Math.abs(position.x - point.x) <= patrolTolerance && Math.abs(position.y - point.y) <= patrolTolerance;
    const stepPatrol = (point, alignTrail = false) => {
      const keys = rules.movement(position, point, patrolTolerance);
      if (alignTrail && keys.length === 1) {
        const horizontal = keys[0] === 'ArrowLeft' || keys[0] === 'ArrowRight';
        const alignment = horizontal ? { x: position.x, y: point.y } : { x: point.x, y: position.y };
        // 白點誤差可能使角色在轉角外側提早橫走。只朝走過的路線補一小步再試。
        const correction = rules.movement(position, alignment, 0.001);
        if (correction.length && canTravel(alignment)) return move(correction, 60, true) ? null : true;
      }
      const delta = (from, to) => Math.abs(from - to) <= patrolTolerance ? 0 : Math.sign(to - from) * Math.min(0.009, Math.abs(to - from));
      const next = { x: position.x + delta(position.x, point.x), y: position.y + delta(position.y, point.y) };
      if (!keys.length || !canTravel(point) || !canTravel(next)) {
        hold([]);
        return false;
      }
      return move(keys, distance(position, point) < 0.022 ? 60 : 90, true) ? null : true;
    };
    const returnToPatrol = () => walkPatrolReturn(patrol, position, now, reachedPatrolPoint, stepPatrol);

    // 要連續兩次看到相近的彩色環才追蹤，避免把單幀怪物或特效當掉落物。
    const candidates = boss && !stationary ? [] : marks.loot.filter(mark =>
      canTrackLoot(mark) && run.lastLoot.some(previous => distance(mark, previous) < 0.015));
    run.lastLoot = marks.loot;
    const closerFirst = (a, b) => distance(a, position) - distance(b, position);
    candidates.sort(closerFirst);
    // 鏡頭移動時圖示可能短暫漏判，保留剛定位的拾取目的地。
    const follow = (kind, withinRange = canPickUp) => {
      const routePotion = (temple || villageObjective) && kind === 'potion';
      return (routePotion || !stationaryPickup) && run.targetKind === kind && withinRange(run.target) &&
        (routePotion || !stationary || distance(position, run.target) > 0.018) &&
        now - run.prioritySeenAt <= sceneTrackingGraceMs ? run.target : null;
    };
    const lowHealth = hp !== null && hp > 0 && hp <= potionHealthThreshold;
    const scene = lowHealth || (!boss && !outsidePickupArea) ? prepareMagnetView() : null;
    const scale = scene && (templeProjection?.scale || ((native || future) && rules.minimapWorldScale(width, height, run.battleMap?.name, pixelRatio)));
    const worldWidth = scale ? width / scale : field?.worldWidth ?? groundWidth;
    const worldHeight = scale ? height / scale : field?.worldHeight ?? groundHeight;
    const trackedPotion = lowHealth ? follow('potion', canHeal) : null;
    const samePotion = (a, b) => distance(a, b) < 0.018;
    // 白點靠近時會短暫蓋住藥環。保留選中的藥水，只有再次看到同一位置才延長追蹤。
    const matchesPotion = point => (stationary && !temple && !villageObjective) || boss || !trackedPotion || samePotion(point, trackedPotion);
    const potionPoint = lowHealth ? sceneTarget(scene, position, now, 'potion', worldWidth, worldHeight) : null;
    const scenePotion = potionPoint && matchesPotion(potionPoint) && canHeal(potionPoint) &&
      (!stationary || run.targetKind !== 'potion' || distance(potionPoint, run.target) <= 0.030) ? potionPoint : null;
    const minimapPotion = (!stationary || temple || villageObjective) && !boss && lowHealth ? marks.potions.filter(point =>
      matchesPotion(point) && canHeal(point) && run.lastPotions.some(previous => distance(point, previous) < 0.015) &&
      !run.ignored.some(ignored => ignored.kind === 'potion' && distance(point, ignored) < 0.015)).sort(closerFirst)[0] : null;
    run.lastPotions = marks.potions;
    // 追蹤前先選較近的藥瓶；同一瓶有兩種定位時優先用場景。
    const seenPotion = scenePotion && (!minimapPotion || samePotion(scenePotion, minimapPotion) ||
      closerFirst(scenePotion, minimapPotion) <= 0) ? scenePotion : minimapPotion;
    const potion = seenPotion ?? trackedPotion;
    if (villageObjective) {
      const navigating = walkVillageBattle(villageObjective, villagePosition, position, villageRopes, now, Boolean(potion));
      if (navigating || (!stationary && run.fixedPatrol !== patrol)) return;
      localPatrol &&= !patrol.crossing;
    }
    if (boss) {
      if (!aquaPosition) return waitForMinimapPlayer(now);
      if (aquaCrossing) startPatrolRoute();
      if (!potion && !(localPatrol && (patrol.batch || patrol.returning))) {
        return walkToAquaBoss(boss, aquaPosition, position, now, move);
      }
      boss.standingSince = 0;
    }
    if (patrol?.crossing && !boss && !villageObjective) {
      if (rules.inPatrolArea(patrol.center, position) && canTravel(patrol.center)) {
        patrol.crossing = false;
        startPatrolReturn(patrol);
        return returnToPatrol();
      }
      hold([]);
      return report('等待確認關卡定位，已停步。');
    }
    const magnetPoint = !potion && !outsidePickupArea ? sceneTarget(scene, position, now, 'magnet', worldWidth, worldHeight) : null;
    const seenMagnet = magnetPoint && canPickUp(magnetPoint) &&
      (!stationary || !run.target || (run.targetKind === 'magnet' && distance(magnetPoint, run.target) <= 0.030)) ? magnetPoint : null;
    const priority = potion ?? seenMagnet ?? follow('magnet');
    const priorityKind = potion ? 'potion' : 'magnet';
    if (seenPotion || seenMagnet) run.prioritySeenAt = now;
    const recentLoot = !stationary && !boss && run.targetKind === 'loot' && now - run.lootSeenAt <= lootTrackingGraceMs;
    const tracked = run.targetKind === 'loot' ? (candidates.find(mark =>
      distance(mark, run.target) < (stationaryPickup ? stationaryLootTrackingTolerance : 0.025)) ??
      (recentLoot ? marks.loot.find(mark => distance(mark, run.target) < 0.015 && canTrackLoot(mark)) : null)) : null;
    // 呼吸外圈可能讓已確認的裝備短暫漏判。只追到可拾取的近距離，逾時就恢復原走位。
    const keepLoot = recentLoot && !run.detour && !run.pickupAt &&
      !atPickupApproach(run.target) && canTrackLoot(run.target);
    if (temple) {
      const collecting = Boolean(priority || tracked || candidates.length || keepLoot || patrol?.batch || patrol?.returning || now < run.standUntil);
      if (!collecting && run.templeOpeningReachedAt !== null && now - run.templeOpeningReachedAt >= 650) {
        run.templeOpeningReachedAt = null;
      }
      checkTempleAttack(templeWorld, collecting, now);
    }
    if (stationary) {
      if (stationaryPickup) {
        // 失去目標或撿完一件後，從當地停點確認下一件近物，外圈仍限制連續追逐。
        const sameSceneTarget = priority && run.targetKind === priorityKind &&
          distance(priority, run.target) <= stationarySceneTrackingTolerance;
        if (run.target && !tracked && !sameSceneTarget) pauseAfterPickup(now);
      } else if (run.target && !priority && !tracked) pauseAfterPickup(now);
      const awaitingDrop = !priority && !tracked && !candidates.length;
      if (awaitingDrop) run.walkReadyAt = 0;
      if ((!boss && now < run.standUntil) || awaitingDrop) {
        hold([]);
        return report(withMinimapHint(villageObjective ? `抵達${villageObjective.site.name}，在當地等待王。` :
          field ? `${centralStatus}等待掉落。` : '原地站樁，等待下一件掉落。'));
      }
    }
    if (localPatrol && patrol.returning) {
      const returning = patrol.returning;
      if (returning.attempts >= patrolReturnAttemptLimit) return returnToPatrol();
      // 回程只中斷一次補血。補血走過的路段同樣逆行，原中心與先前路點繼續保留。
      const newEmergency = potion && returning.healUntil === undefined && patrol.trail.length < patrolTrailLimit;
      const sameEmergency = potion && now < returning.healUntil && run.targetKind === 'potion' && samePotion(potion, run.target);
      if (newEmergency) {
        returning.healUntil = now + patrolReturnHealMs;
        returning.destination = null;
        patrol.trail.push(position);
      } else if (!sameEmergency) {
        if (run.targetKind === 'potion') clearPickup();
        return returnToPatrol();
      }
    }
    const patrolWaiting = !stationary && !potion && now < run.patrolWaitUntil;
    if (patrolWaiting) {
      move([]);
      return report('附近走位受阻，先在原地等待，稍後再試。');
    }
    if (!run.startedWalking) {
      const hasDrop = Boolean(priority) || candidates.length > 0;
      if (hasDrop) run.walkReadyAt ||= now + 650;
      else run.walkReadyAt = 0;
      const waitToStart = !hasDrop ? !patrol || now < patrol.readyAt : run.magnetView && now < run.walkReadyAt;
      if (!priority && waitToStart) {
        hold([]);
        run.progressAt = 0;
        if (villageObjective && !hasDrop) report(`抵達${villageObjective.site.name}，在當地等待王。`);
        else if (field) report(withMinimapHint(`${centralStatus}${hasDrop ? '確認附近掉落。' : '等待掉落。'}`));
        else if (stationary) report('原地站樁，確認附近掉落。');
        else if (templePatrol) report(withMinimapHint(hasDrop ? '在定位點確認附近掉落。' : '在定位點等待附近掉落。'));
        else if (run.resumed) report(withMinimapHint(hasDrop ? '在接續位置確認附近掉落。' : '在接續位置等待附近掉落。'));
        else report(withMinimapHint(hasDrop ? '開場在中央確認第一批掉落。' : '開場在中央等待掉落。'));
        return;
      }
      if (hasDrop) run.startedWalking = true;
    }
    const nextDrop = priority ?? tracked ?? (keepLoot ? run.target : candidates[0]);
    const sameTarget = priority ? run.targetKind === priorityKind && distance(run.target, priority) <= 0.030 : tracked || keepLoot;
    const batch = localPatrol && patrol.batch;
    if (batch) {
      const mustReturn = now >= batch.until || patrol.trail.length >= patrolTrailLimit ||
        (!sameTarget && batch.count >= patrolBatchLimit);
      if (mustReturn) {
        startPatrolReturn(patrol);
        return returnToPatrol();
      }
      if (!sameTarget && (!nextDrop || (!potion && distance(position, nextDrop) > patrolNextDropRadius))) {
        clearPickup();
        batch.waitUntil ||= now + patrolNextDropWaitMs;
        if (now >= batch.waitUntil) {
          startPatrolReturn(patrol);
          return returnToPatrol();
        }
        hold([]);
        return report('確認附近是否還有同批掉落。');
      }
    }
    if (priority) {
      if (run.targetKind !== priorityKind || distance(run.target, priority) > 0.030) clearPickup();
      run.target = priority;
      run.targetKind = priorityKind;
    } else if (tracked) {
      run.target = tracked;
      if (!stationary) run.lootSeenAt = now;
    } else if (!keepLoot && (run.target || candidates.length)) {
      clearPickup();
      run.target = candidates[0] ?? null;
      run.targetKind = run.target ? 'loot' : null;
      if (run.target && !stationary) run.lootSeenAt = now;
    }
    if (localPatrol && !patrol.returning && run.target && !sameTarget) {
      patrol.batch ??= { until: now + patrolBatchMs, count: 0, waitUntil: 0 };
      patrol.batch.count++;
      patrol.batch.waitUntil = 0;
    }
    if (field && !patrol && !run.target) {
      hold([]);
      return report(`${centralStatus}等待掉落。`);
    }
    if (run.detour && (!run.target || now > run.detour.until || distance(position, run.detour) < 0.015)) {
      run.detour = null;
    }

    const destination = run.detour ?? run.target;
    if (!destination) {
      const templeWaiting = temple && (run.templeState?.motion?.arrived || run.templeState?.finalSeen ||
        now < (run.templeState?.guardSettleUntil ?? 0));
      if (localPatrol && !boss && !villageObjective && !templeWaiting) {
        return walkPatrolIdle(patrol, position, now, reachedPatrolPoint, stepPatrol);
      }
      hold([]);
      run.progressAt = 0;
      return report(withMinimapHint(villageObjective ? `抵達${villageObjective.site.name}，在當地等待王。` : '在當地等待附近掉落。'));
    }
    const directPickup = run.target && !run.detour;
    const keys = rules.movement(position, destination, directPickup ? pickupStopTolerance : 0.010);
    const approaching = !stationary && !boss && directPickup && (run.pickupAt || atPickupApproach(destination));
    if (approaching || !keys.length) {
      if (directPickup) {
        run.pickupAt ||= now;
        const waiting = now - run.pickupAt;
        const precise = approaching && waiting < pickupApproachMs ? rules.movement(position, destination, 0) : [];
        // 小地圖的取樣誤差可能讓位置在目標兩側跳動。只短按原方向，重合就直接放鍵。
        if (precise.length) run.pickupDirection ??= precise;
        const correction = precise.filter(key => run.pickupDirection.includes(key));
        if (correction.length) {
          if (!move(correction, pickupApproachPulseMs) && localPatrol) patrol.recordStep = true;
        }
        else hold([]);
        report(run.targetKind === 'potion' ? '已靠近藥水，等待拾取。'
          : run.targetKind === 'magnet' ? '已靠近磁鐵，等待拾取。' : '已靠近掉落位置，等待拾取。');
        if (waiting >= 850) {
          run.ignored.push({ ...run.target, kind: run.targetKind, until: now + 3600 });
          if (stationary) return pauseAfterPickup(now);
          clearPickup();
        }
      } else {
        hold([]);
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
        const canDetour = run.targetKind === 'potion' ? canHeal : canPickUp;
        const detour = sidestep(position, destination, run.blocks % 2 === 1 ? 1 : -1, now);
        // 斜走停在轉角時，先沿其中一軸靠近。仍受掉落半徑、可達地形和原重試次數限制。
        const straight = localPatrol && !run.detour && keys.length === 2
          ? { x: run.blocks === 1 ? destination.x : position.x, y: run.blocks === 1 ? position.y : destination.y, until: now + 1400 }
          : null;
        run.detour = [straight, detour].find(point => point && onMinimap(point) && canDetour(point)) ?? null;
      } else {
        const blockedPickup = Boolean(run.target);
        if (run.target) run.ignored.push({ ...run.target, kind: run.targetKind, until: now + 5000 });
        if (stationary) return pauseAfterPickup(now);
        clearPickup();
        if (blockedPickup || run.blocks >= 5) {
          run.blocks = 0;
          run.patrolWaitUntil = now + 2800;
        }
      }
      return;
    }
    if (move(keys, 0, !run.detour && run.targetKind !== 'potion')) return;
    if (localPatrol) patrol.recordStep = true;
    const walking = run.targetKind === 'potion' ? '血量 70% 以下，優先走向補血藥水。'
      : run.targetKind === 'magnet' ? '優先走向磁鐵。' : '朝寶箱或裝備移動。';
    report(walking);
  }

  function standWithoutPickup() {
    hold([]);
    report('站樁不拾取，原地等待。');
  }

  function newPatrol() {
    run.magnetView?.close();
    Object.assign(run, { anchor: null, anchorMap: null, position: undefined, minimap: null, copy: null, context: null, minimapWork: null, minimapGeometry: null,
      missingAt: 0, playerRecovery: null, cardExitAt: undefined, target: null, minimapZoomManual: false,
      targetKind: null, scene: null, magnetView: null, sceneProjections: null, prioritySeenAt: -Infinity, aquaBoss: null,
      futureMotion: null, templeState: null, templeOpeningReachedAt: null, villageMotion: null,
      standingCasts: {},
      lastLoot: [], lastPotions: [], lootSeenAt: -Infinity, ignored: [], pickupAt: 0, pickupDirection: null,
      fixedPatrol: null, stationaryOrigin: null, patrolWaitUntil: 0,
      progressAt: 0, blocks: 0, clearPosition: null, detour: null, startedWalking: false, walkReadyAt: 0, standUntil: 0,
      openingPicked: new Set(), pendingOpening: null, pendingCastToggle: null, finishedCastToggles: new Set(),
      templeOpening: run.battleMap?.name === '時間神殿' ? { phase: 'waiting', cards: [] } : null });
  }

  function savedResultSale() {
    try {
      return sessionStorage.getItem(resultSaleReviewKey) === location.pathname;
    } catch {
      return false;
    }
  }

  function rememberResultSale(review) {
    try {
      if (review) sessionStorage.setItem(resultSaleReviewKey, location.pathname);
      else sessionStorage.removeItem(resultSaleReviewKey);
    } catch {
      // A result screen is never eligible for automatic battle resume.
    }
  }

  function savedCommissionReview() {
    try {
      return sessionStorage.getItem(commissionReviewKey) === location.pathname;
    } catch {
      return false;
    }
  }

  function rememberCommissionReview(review) {
    try {
      if (review) sessionStorage.setItem(commissionReviewKey, location.pathname);
      else sessionStorage.removeItem(commissionReviewKey);
      return true;
    } catch {
      return false;
    }
  }

  function clickResultSale(button, now, message) {
    if (!enabled(button) || !exposed(button)) return halt('無法操作結算販售按鈕，請手動核對。');
    run.nextAt = now + 260;
    report(message);
    button.click();
  }

  const sameCells = (left, right) => left.length === right.length && left.every((cell, index) => cell === right[index]);
  const selectedCells = slots => slots.map(slot => slot.cell);
  const soldCells = view => selectedCells(view.slots.filter(slot => slot.sold));
  const resultAvailability = view => view.slots.map(slot => Number(slot.unavailable)).join('');
  const sameResultReceipt = (before, after) => Boolean(after && before.count === after.count && before.amount === after.amount);
  const resultSaleClosed = view => view && !view.legacy && !view.open && view.receipt &&
    !view.slots.some(slot => slot.selected) && !view.panel?.querySelector('button[data-act="sellgo"].arm');
  const canClickResultControl = button => enabled(button) && !button.classList.contains('off') && exposed(button);

  function returnFromResult(screen, now) {
    if (!screen.button) return report('等待結算回營按鈕。');
    if (usesCommission(run.config)) {
      if (!rememberCommissionReview(true)) return halt('無法儲存委託核對紀錄，請手動處理結算。');
      run.commissionUrl = location.href;
    }
    run.phase = 'result-return';
    run.result = run.rest = null;
    run.returning = { expires: now + settlementWaitMs };
    return click(screen.button, screen, now, run.commissionUrl ? '返回營地檢查拓荒委託。' : '返回獵人營地。');
  }

  function leaveResult(screen, now, view) {
    if (!screen.button) return report('等待結算回營按鈕。');
    const { battleDifficulty, config } = run;
    const recheckDifficulty = battleDifficulty && config.difficulty && battleDifficulty !== config.difficulty;
    if (config.reboot || !hasNextRound() || screen.map !== config.map || !canClickResultControl(screen.againButton) || recheckDifficulty) {
      return returnFromResult(screen, now);
    }
    if (!resultSaleClosed(view)) return halt('無法確認本場販售已結束，請手動核對結算。');
    run.phase = 'result-rest';
    run.result = null;
    run.rest = { element: screen.resultWindow, backButton: screen.backButton, againButton: screen.againButton,
      map: screen.map, view, until: now + roundRestMs, expires: now + settlementWaitMs, seconds: roundRestMs / 1000 };
    report(`結算頁休息 ${run.rest.seconds} 秒後再打一場。`);
  }

  function handleResultRest(screen, now) {
    const rest = run.rest;
    const stop = reason => halt(`已完成 ${run.done} 場，需手動處理結算。${reason}`);
    if (screen.blocked) return stop(screen.blocked);
    const again = screen.againButton;
    if (screen.resultWindow !== rest.element || screen.map !== rest.map ||
        screen.backButton !== rest.backButton || again !== rest.againButton) {
      return stop('休息期間的結算畫面或續場控制項已變更。');
    }
    if (now >= rest.expires) return stop('等待可操作的結算按鈕逾時。');
    const next = hasNextRound();
    if (next && now < rest.until) {
      rest.seconds = Math.ceil((rest.until - now) / 1000);
      return report(`結算頁休息 ${rest.seconds} 秒後再打一場。`);
    }
    const view = merchant.readResultEquipment(screen.resultWindow);
    if (!resultSaleClosed(view) || !merchant.sameResultEquipment(rest.view, view) ||
        !sameCells(soldCells(rest.view), soldCells(view)) || !sameResultReceipt(rest.view.receipt, view.receipt)) {
      return stop('結算裝備或販售回執已變更。');
    }
    if (!hasNextRound()) return returnFromResult(screen, now);
    if (!canClickResultControl(again)) return stop('再打一場按鈕已無法操作。');
    run.phase = 'result-again';
    run.returning = { element: rest.element, hud: run.battleHud, expires: now + settlementWaitMs };
    run.rest = null;
    // 過場會短暫經過營地，尚未確認新局時不可由自動接續接手。
    checkpoint = { requiresCamp: true, interruptedAgain: true };
    saveCheckpoint(true, null);
    return click(again, screen, now, '已按再打一場，等待遊戲開啟新一場。');
  }

  function handleResultAgain(screen, now) {
    const returning = run.returning;
    if (now >= returning.expires) return halt('點選「再打一場」後未確認進入新一場，已停止。');
    if (screen.type === 'result' || displayed(returning.element)) return;
    if (screen.type === 'wrong-job') return halt(`新一場的職業已變更，請先切換至「${run.config.job}」。`);
    const hud = document.querySelector('#hud .ih');
    if (hud && hud === returning.hud) return;
    const opening = screen.type === 'cards' && screen.opening && screen.chooser?.matches('#modal .ic-win') &&
      exposedBattleScreen(screen) && observeCardView(screen, now);
    const inBattle = screen.minimap && exposedBattleScreen(screen, screen.minimap) && readMinimap(screen.minimap)?.player;
    if (!opening && !inBattle) return;
    const map = battleIntroMap();
    const job = gameJob();
    if ((map && map !== run.config.map) || (job && job !== run.config.job)) {
      return halt('新一場的地圖或職業已變更，請手動核對。');
    }
    clearCheckpoint();
    rememberResultSale(false);
    run.returning = null;
    prepareBattleLaunch(run.battleDifficulty);
    report(`已確認進入第 ${run.done + 1} 場。`);
  }

  function closeResultSale(view, state, now, message = '結束本場販售。') {
    state.stage = 'closing';
    state.expires = now + settlementWaitMs;
    return clickResultSale(view.toggle, now, message);
  }

  function handleZeroResultSelection(screen, now, view, state, selection, stop) {
    if (!screen.button || selection.summary !== state.summary || !visible(selection.summary) ||
        resultAvailability(view) !== state.availability) return stop('零元預覽的畫面、控制項或可售狀態已變更。');
    if (!selection.selected.length) {
      if (state.stage === 'closing') return;
      if (state.stage !== 'clearing-zero') return stop('零元預覽的勾選已變更。');
      if (!canClickResultControl(view.toggle)) return stop('無法操作結算販售的結束按鈕。');
      return closeResultSale(view, state, now, '已保留本場裝備，結束販售。');
    }
    if (!sameCells(state.selected, selectedCells(selection.selected)) || selection.amount !== 0 || state.sawPositiveQuote ||
        !visible(selection.priced) || !['selecting', 'clearing-zero'].includes(state.stage)) {
      return stop('零元預覽、勾選或販售狀態已變更。');
    }
    if (state.stage === 'clearing-zero') return;

    const tier = selection.selected[0].tier;
    const button = selection.quality[tier];
    if (selection.selected.some(slot => slot.tier !== tier) || !canClickResultControl(button)) {
      return stop('無法核對原先勾選的品階或取消勾選。');
    }
    state.zeroSince ??= now;
    if (now - state.zeroSince < resultSaleStableMs) return;
    state.stage = 'clearing-zero';
    state.expires = now + settlementWaitMs;
    return clickResultSale(button, now, '零元預覽，等待確認取消勾選。');
  }

  function handleResultSale(screen, now, view, state) {
    const stop = reason => halt(`結算販售已停止。${reason}`);
    if (now >= state.expires) {
      if (state.stage === 'submitted') return stop('未能核對完整成交，請檢查背包與本次結果。');
      return stop(state.stage === 'clearing-zero' ? '等待取消勾選確認逾時。' : '等待販售畫面確認逾時。');
    }
    if (!view || view.legacy || !merchant.sameResultEquipment(state.view, view) || screen.backButton !== state.backButton) {
      return stop('結算裝備或控制項已變更。');
    }
    if (view.untieredState === 'marked') return stop(markedUntieredResult);
    if (view.open && view.untieredState === 'unverified' && state.stage !== 'opening') return stop(unverifiedUntieredResult);
    if (state.stage === 'closing' && !view.open) {
      if (!resultSaleClosed(view) || !sameCells(state.sold, soldCells(view)) || !sameResultReceipt(state.receipt, view.receipt)) {
        return stop('關閉販售後的裝備或回執已變更。');
      }
      return leaveResult(screen, now, view);
    }
    if (!view.open) {
      if (state.stage === 'opening') return;
      return stop('原販售介面已關閉。');
    }
    if (state.stage === 'closing' && state.zeroSince === undefined) return;

    const sold = soldCells(view);
    const selection = merchant.readResultSelection(view, run.config.saleCeiling);
    if (state.stage === 'submitted') {
      const attempt = state.attempt;
      const expectedSold = state.view.slots.map(slot => slot.cell).filter(cell => state.sold.includes(cell) || attempt.cells.includes(cell));
      const expectedReceipt = { count: state.receipt.count + attempt.cells.length, amount: state.receipt.amount + attempt.amount };
      if (sold.some(cell => !expectedSold.includes(cell))) return stop('遊戲回報了未送出的裝備。');
      if (!sameCells(expectedSold, sold) || !sameResultReceipt(expectedReceipt, view.receipt) ||
          !selection || selection.armed || selection.selected.length) return;
      run.sold += attempt.cells.length;
      state.sold = sold;
      state.receipt = view.receipt;
      state.stage = 'settling';
      state.expires = now + settlementWaitMs;
      state.availability = null;
      return report(`已確認售出本場 ${attempt.cells.length} 件裝備。`);
    }

    if (!sameCells(state.sold, sold) || !sameResultReceipt(state.receipt, view.receipt)) return stop('出現外來販售結果或無法核對回執。');
    if (state.stage === 'opening' || state.stage === 'settling') {
      if (view.slots.some(slot => slot.selected) || selection?.armed) return stop('販售畫面已有選取或等待確認。');
      const availability = resultAvailability(view);
      if (availability !== state.availability) {
        state.availability = availability;
        state.stableAt = now;
      }
      if (now - state.stableAt < resultSaleStableMs) return;
      if (view.untieredState === 'unverified') return stop(unverifiedUntieredResult);
      if (!selection) return;
      if (state.stage === 'settling' && selection.candidates.some(slot =>
        !state.attempt.unavailable.includes(slot.cell))) return stop('無法核對新出現的可售裝備。');
      if (!selection.candidates.length) return closeResultSale(view, state, now);
      state.stage = 'selecting';
      state.candidates = selectedCells(selection.candidates);
      state.selected = [];
      state.quality = selection.quality;
      state.submit = selection.submit;
      state.summary = selection.summary;
      state.sawPositiveQuote = false;
      state.expires = now + settlementWaitMs;
    }

    if (!selection || !sameCells(state.candidates, selectedCells(selection.candidates)) ||
        !sameCells(state.quality, selection.quality) ||
        state.submit !== selection.submit) return stop('選取裝備、品階或販售按鈕已變更。');
    if (state.zeroSince !== undefined || (selection.selected.length && selection.amount === 0)) {
      return handleZeroResultSelection(screen, now, view, state, selection, stop);
    }
    if (!sameCells(state.selected, selectedCells(selection.selected))) return stop('選取裝備、品階或販售按鈕已變更。');
    if (state.stage === 'armed') {
      if (selection.amount !== state.attempt.amount) return stop('二次確認的金額已變更。');
      if (!selection.armed) return;
    } else if (state.stage === 'selecting') {
      if (selection.armed) return stop('出現外來的二次確認。');
      state.sawPositiveQuote ||= selection.amount > 0;
      const next = selection.candidates.find(slot => !slot.selected);
      if (next) {
        state.selected = selectedCells(selection.candidates.filter(slot => slot.selected || slot.tier === next.tier));
        return clickResultSale(selection.quality[next.tier], now, `勾選可售${['綠', '藍', '紫', '金'][next.tier]}色裝備。`);
      }
      state.attempt = { cells: state.selected, amount: selection.amount,
        unavailable: selectedCells(view.slots.filter(slot => slot.unavailable)) };
      state.stage = 'review';
      state.reviewAt = now + 260;
      return report(`核對本場 ${state.selected.length} 件待售裝備。`);
    } else {
      if (selection.armed || selection.amount !== state.attempt.amount) return stop('送出前的販售確認或金額已變更。');
      if (now < state.reviewAt) return;
      rememberResultSale(true);
      if (selection.selected.some(slot => slot.tier >= 2)) {
        state.stage = 'armed';
        state.expires = now + 2400;
        return clickResultSale(selection.submit, now, `準備確認本場 ${selection.selected.length} 件裝備。`);
      }
    }
    state.stage = 'submitted';
    state.expires = now + settlementWaitMs;
    return clickResultSale(selection.submit, now, `送出本場 ${state.attempt.cells.length} 件裝備。`);
  }

  function handleResult(screen, now) {
    const entering = run.phase === 'battle';
    if (entering) {
      minimapZoomByHud.delete(run.battleHud);
      hold([]);
      run.magnetView?.close();
      clearCheckpoint();
      commissionStatus.hidden = true;
      run.done += 1;
      run.phase = 'result';
      run.pending = null;
      run.result = { element: screen.resultWindow, expires: now + settlementWaitMs };
    }
    const stopResult = reason => halt(`已完成 ${run.done} 場，需手動返回營地。${reason}`);
    const result = run.result;
    if (screen.blocked) return stopResult(screen.blocked);
    if (screen.type !== 'result' || screen.resultWindow !== result.element) return stopResult('原結算畫面已變更。');
    if (usesCommission(run.config)) {
      const sold = [...result.element.querySelectorAll('.snote')].some(note => /^賣了\s/u.test(visibleText(note)));
      if (sold || result.element.querySelector('.ir2-cell.pk, .ir2-cell.sold, button[data-act="sellgo"].arm')) {
        return stopResult('結算有既存選取或販售結果。');
      }
      const reason = screen.waiting ? `（${screen.waiting}）` : '';
      if (now >= result.expires) return stopResult(`等待結算確認逾時${reason}。`);
      if (entering || !screen.button) return report(`等待結算確認${reason}。`);
      return returnFromResult(screen, now);
    }
    if (result.sale) return handleResultSale(screen, now, merchant.readResultEquipment(screen.resultWindow), result.sale);
    if (!run.config.reboot && result.element.querySelector('.sell, .snote, [data-act="sell"], .pn.c h3 button.sl')) {
      result.sawSaleEntry = true;
    }
    const view = !entering && screen.button && !run.config.reboot ? merchant.readResultEquipment(result.element) : null;
    if (view?.untieredState === 'marked') return stopResult(markedUntieredResult);
    const hasExistingSale = view && !view.legacy && (view.open || !sameResultReceipt({ count: 0, amount: 0 }, view.receipt) ||
      view.slots.some(slot => slot.selected || slot.sold));
    const cleanWithoutEntry = view && !view.legacy && !view.untieredState && !hasExistingSale && !result.sawSaleEntry &&
      view.slots.some(slot => !slot.lost);
    if (cleanWithoutEntry) {
      const previous = result.noSaleEntry;
      if (!previous || !merchant.sameResultEquipment(previous.view, view)) {
        result.noSaleEntry = { view, at: now };
      } else if (now >= result.expires && now - previous.at >= resultSaleStableMs) {
        return leaveResult(screen, now, view);
      }
    } else result.noSaleEntry = null;

    const equipmentUnverified = !view || (view.legacy && screen.button.hasAttribute('data-act'));
    if (now >= result.expires) {
      let reason = screen.waiting;
      if (!reason && !run.config.reboot) {
        if (equipmentUnverified) reason = '無法核對結算右側的裝備';
        else if (!view.legacy) reason = view.toggle ? '結算販售入口未完成核對' : '結算販售入口未載入';
      }
      return stopResult(`等待結算確認逾時${reason ? `（${reason}）` : ''}。`);
    }
    if (entering || !screen.button) return report(`等待結算確認${screen.waiting ? `（${screen.waiting}）` : ''}。`);
    if (run.config.reboot) return leaveResult(screen, now);
    if (equipmentUnverified) {
      return report('等待核對結算右側的裝備。');
    }
    if (view.legacy) return leaveResult(screen, now);
    if (hasExistingSale) return stopResult('結算有既存選取或販售結果。');
    if (!view.toggle) {
      if (view.slots.every(slot => slot.lost)) return leaveResult(screen, now, view);
      return report('等待結算販售入口載入。');
    }
    if (!enabled(view.toggle) || view.toggle.classList.contains('off') || !exposed(view.toggle)) {
      return report('等待結算販售入口可操作。');
    }
    result.sale = { view, backButton: screen.button, stage: 'opening', expires: now + settlementWaitMs,
      sold: [], receipt: view.receipt };
    return clickResultSale(view.toggle, now, '開啟本場裝備販售。');
  }

  function handleCommission(screen, now) {
    if (screen.type === 'camp' && !exposed(screen.button)) screen = { type: 'unknown' };
    const state = run.commission;
    const action = commission.next(state, screen, now);
    if (action.progress) {
      const { completed, delivered } = action.progress;
      commissionStatus.hidden = false;
      const text = `第 ${run.done} 場拓荒委託 ${completed}/9 · 本場交付 ${delivered} 件`;
      if (commissionStatus.textContent !== text) commissionStatus.textContent = text;
    }
    if (action.type === 'wait') {
      if (action.message) report(action.message);
      return;
    }
    if (action.type === 'stop') return halt(action.message);
    if (action.type === 'done') return beginMerchant();
    if (action.type === 'select' && !state.firstSelectionAttempted && now - state.at < commissionLoadGraceMs) {
      return report('等待拓荒委託載入。');
    }
    if (!enabled(action.button) || !commission.exposed(action.button, host)) {
      const result = commission.blockedControl(state, action, now);
      if (result.type === 'stop') return halt(result.message);
      return report(result.message);
    }
    if (action.target) state.target = action.target;
    report(action.message);
    commission.move(state, action.stage, now);
    action.button.click();
  }

  function beginMerchant() {
    Object.assign(run, { phase: 'merchant', returning: null, commission: null, travelAt: 0, interactionAt: 0,
      interactionRetried: false, campSeenAt: 0, inventoryBefore: null, sale: null, saleArm: null,
      ringAudit: null, ringRoster: null, ringCheckedAt: null, ringLock: null });
    report(merchant.requiresRingAudit(run.config, usesCommission(run.config)) ?
      '準備核對背包及 Reboot 戒指。' : '準備前往摩根武器商人。');
  }

  function closeSaleShop(screen, now) {
    if (!enabled(screen.close) || !exposed(screen.close)) {
      return halt('無法操作摩根商店的關閉按鈕，請確認遊戲畫面。');
    }
    run.returning.closing = true;
    return click(screen.close, screen, now, '關閉摩根商店，等待確認返回獵人營地。');
  }

  function beginSaleReturn(screen, now, inventory, message) {
    run.phase = 'sale-return';
    run.returning = { inventory, expires: now + settlementWaitMs };
    return screen.type === 'merchant' ? closeSaleShop(screen, now) : click(screen.action.button, screen, now, message);
  }

  function handleCampReturn(screen, now) {
    const returning = run.returning;
    const fromMerchant = run.phase === 'sale-return';
    if (now >= returning.expires) return halt(fromMerchant ? saleReturnTimeout : '結算後未確認返回獵人營地，已停止。');
    if (screen.type === 'camp' && exposed(screen.button)) {
      if (returning.campButton !== screen.button) {
        returning.campButton = screen.button;
        returning.campAt = now;
      }
      if (now - returning.campAt < 260) return;
      rememberResultSale(false);
      if (!fromMerchant && usesCommission(run.config)) {
        Object.assign(run, { phase: 'commission', returning: null, commission: commission.begin(now) });
        return report('已返回營地，準備檢查拓荒委託。');
      }
      if (!fromMerchant && run.config.reboot) return beginMerchant();
      if (run.commissionUrl) {
        if (!rememberCommissionReview(false)) return halt('無法清除委託核對紀錄，請在營地重新開始。');
        run.commissionUrl = null;
      }
      const ringMessage = run.ringsLocked ? `累計新上鎖 ${run.ringsLocked} 枚 Reboot 戒指。` : '';
      const message = `已完成 ${run.done} 場，累計賣出 ${run.sold} 件裝備。本場出售上限為${merchant.saleCeilings[run.config.saleCeiling]}。${ringMessage}已返回獵人營地。`;
      if (stopAtCamp(message)) return;
      run.phase = 'rest';
      run.returning = null;
      run.rest = { button: screen.button, until: now + roundRestMs, seconds: roundRestMs / 1000, message };
      return report(`${message}休息 ${run.rest.seconds} 秒後出發。`);
    }
    returning.campButton = null;
    if (fromMerchant && screen.type === 'merchant' && !returning.closing && screen.inventory === returning.inventory) {
      return closeSaleShop(screen, now);
    }
  }

  function handleRoundRest(screen, now) {
    const rest = run.rest;
    if (stopAtCamp(rest.message)) return;
    if (screen.type !== 'camp' || screen.button !== rest.button || !exposed(screen.button)) {
      return halt('休息期間的營地畫面已變更，已停止。');
    }
    if (now < rest.until) {
      rest.seconds = Math.ceil((rest.until - now) / 1000);
      return report(`${rest.message}休息 ${rest.seconds} 秒後出發。`);
    }
    run.phase = 'camp';
    run.rest = null;
    run.confirmedDifficulty = run.mapReadyAt = null;
    return click(screen.button, screen, now, '休息完成，開啟出發畫面。');
  }

  function handleMerchant(screen, now) {
    const needsAudit = merchant.requiresRingAudit(run.config, usesCommission(run.config));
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
      if (!enabled(action.button) || !exposed(action.button)) return halt('無法核對完整背包或戒指的上鎖按鈕，已停止販售。');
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
        if (run.ringLock || !screen.character || !exposed(screen.character)) return halt('無法核對 Reboot 戒指的背包狀態，已停止販售。');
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
      if (!enabled(screen.button) || !exposed(screen.button)) return halt('摩根商店的一鍵賣入口無法操作。');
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
    if (action.type === 'stop' || !enabled(action.button) || !exposed(action.button)) {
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
        return type === 'camp';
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
    if (choice.removalHand && (screen.type === 'unknown' || (screen.type === 'cards' && (!screen.hand || screen.hand === choice.removalHand)))) {
      return true;
    }
    if (screen.type === 'unknown' || (screen.type === 'cards' && sameCardView(choice, screen) &&
        choice.availability === screen.availability)) return true;
    if (screen.type === 'cards' && choice.requireManual && choice.key === screen.key) return true;
    if (screen.type !== 'cards' || stable) active.manualChoice = null;
    return false;
  }

  function confirmCardSubmission(active, pending, screen) {
    if (pending?.takeButton && !pending.takeAccepted && screen.type === 'cards' && pending.key === screen.key) {
      const learned = active.pendingOpening && [...document.querySelectorAll(hudSkillIcons)]
        .some(icon => rules.removalName(icon.alt) === active.pendingOpening);
      if (!learned) {
        active.pending = null;
        active.pendingOpening = null;
        active.manualChoice = { chooser: screen.chooser, key: screen.key, availability: screen.availability, requireManual: true };
        report('上一組選卡尚未收到確認，請手動選卡後繼續。', true);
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
    if (soloSeries) {
      advanceSoloSeries(time);
      return updateRaidCoordinates(time);
    }
    if (!document.hidden && soloSeriesNotice) clearOldSoloSeriesNotice();
    if (run?.commissionUrl && run.commissionUrl !== location.href) {
      return halt('已離開原遊戲頁面，已停止委託及販售。');
    }
    if (usesCommission(run?.config) && settings.commissionMode() !== commission.campMode) {
      return halt('拓荒委託設定已停用，刷圖已停止。');
    }
    if (document.hidden && settings.challengeBattle()) return;
    if (!document.hidden) {
      const raid = tickRaid(time);
      updateRaidCoordinates(time);
      if (raid) return;
    }
    if (campPreset) return advanceCampPreset(time);
    if (minimapPreset?.expires && time >= minimapPreset.expires) finishMinimapPreset(['等待小地圖控制項逾時']);
    if (!run) return observeIdle(time);
    if (run.phase === 'camp' && run.deadline && Date.now() >= run.deadline) {
      return halt(`掛網時間已到，已完成 ${run.done} 場。`, false);
    }
    updateTimingStatus();
    if (!allowsFocus(run.config)) return pauseRun();
    if ((run.phase === 'battle' || run.phase === 'launch') && gamePaused()) {
      return pauseRun('遊戲選單已開啟，等待關閉後接續本場。', true);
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
    if (run.phase === 'battle' && futureBattle?.confirmed && run.battleMap !== futureMap) {
      run.battleMap = futureMap;
      run.templeOpening = null;
      run.templeState = null;
      run.fixedPatrol = null;
      saveCheckpoint(false);
    }
    const screen = readScreen(run.config);
    if (minimapPreset?.inBattle && screen.type === 'result') finishMinimapPreset(['副本已結束']);
    if (run.phase === 'result') return handleResult(screen, now);
    if (run.phase === 'result-rest') return handleResultRest(screen, now);
    if (run.phase === 'result-again') return handleResultAgain(screen, now);
    if (run.phase === 'rest') return handleRoundRest(screen, now);
    if (run.phase === 'commission') return handleCommission(screen, now);
    if (['battle', 'launch'].includes(run.phase) && isBattleScreen(screen)) {
      run.battleHud = document.querySelector('#hud .ih') ?? run.battleHud;
    }
    if (screen.type !== 'battle') {
      if (run.pendingCastToggle) run.pendingCastToggle.checkedAt = null;
      if (run.playerRecovery) run.playerRecovery.sample = null;
      if (run.fixedPatrol) {
        run.fixedPatrol.recordStep = false;
        run.progressAt = 0;
        if (run.fixedPatrol.returning) run.fixedPatrol.returning.progressAt = now;
      }
      run.lastPotions = [];
      run.lootSeenAt = -Infinity;
      if (!run.config.stationary && run.pickupAt) {
        run.pickupAt = 0;
        run.pickupDirection = null;
      }
      const heroCast = run.standingCasts?.[heroCastSkill];
      if (heroCast) Object.assign(heroCast, { until: 0, pausedAt: 0 });
      resetFutureMovement();
      resetTempleMovement();
      resetVillageMovement();
      if ((['battle', 'launch'].includes(run.phase) && screen.type === 'cards') || run.cardExitAt !== undefined) run.cardExitAt = null;
    }
    if (run.saleArm && (now >= run.saleArm.expires || screen.type !== 'bulk-sale' || screen.bulk !== run.saleArm.bulk)) {
      return halt('一鍵賣的二次確認逾時或視窗已變更，已停止販售。');
    }
    observeTempleOpening(screen);
    if (run.templeOpening && screen.type !== 'battle') run.templeOpening.progressAt = 0;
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
    if (advanceCardRemoval(run, screen, now, stableCards)) return;
    if (screen.type === 'battle' && ['launch', 'battle'].includes(run.phase)) {
      if (run.cardExitAt !== undefined) {
        run.cardExitAt ??= now;
        if (now - run.cardExitAt < cardExitSettleMs) {
          hold([]);
          return report('確認選卡結束，暫停走位。');
        }
        run.cardExitAt = undefined;
      }
      if (!run.minimapZoomManual && advanceMinimapZoom(run.battleHud, screen.minimap, 1.6, time)) {
        run.playerRecovery = { sample: null };
        if (run.fixedPatrol) run.fixedPatrol.recordStep = false;
        return;
      }
    }
    const launchFrame = run.phase === 'launch' && screen.minimap && readMinimap(screen.minimap);
    const launchBattle = Boolean(launchFrame?.player);
    if (run.phase === 'launch' && !run.minimapZoomManual && screen.type === 'battle' &&
        observeMinimapLocation(run.battleHud, screen.minimap, launchFrame ? launchBattle : null, 1.6, time)) return;
    if (pending && !pendingProgress(pending, screen, stableCards, launchBattle)) {
      if (run.phase === 'merchant' && run.sale && now - run.sale.at > 6000) {
        return halt('送出一鍵賣後，無法確認背包格數。');
      }
      if (now > pending.expires) halt(run.ringLock ? '未收到 Reboot 戒指已上鎖的確認，已停止販售。'
        : run.phase === 'result-return' ? '結算後未確認返回獵人營地，已停止。'
        : run.phase === 'sale-return' ? saleReturnTimeout : '按鈕狀態沒有改變，請確認遊戲畫面。');
      return;
    }
    if (!confirmCardSubmission(run, pending, screen)) return;
    if (launchBattle) run.phase = 'battle';
    if (run.phase === 'result-return' || run.phase === 'sale-return') return handleCampReturn(screen, now);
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
      if (screen.type === 'battle' && run.phase === 'battle') {
        if (applyMinimapPreset(screen.minimap) || switchSkillsToMoving(now)) return;
        return walk(screen.minimap, now);
      }
      if (screen.type === 'stored-upgrades' && run.phase === 'battle') {
        if (switchSkillsToMoving(now, false)) return;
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

  function hasNextRound() {
    return run.deadline ? Date.now() < run.deadline : run.done < run.limit;
  }

  function stopAtCamp(message) {
    const done = !hasNextRound();
    if (done) halt(run.deadline ? `掛網時間已到。${message}` : message, false);
    return done;
  }

  function applyManualChanges(progress, before) {
    const current = settings.getConfig();
    const config = { ...progress.config };
    for (const key of ['difficulty', 'reboot', 'saleCeiling', 'continueWhenUnfocused']) {
      if (current[key] !== before.config[key]) config[key] = current[key];
    }
    if (current.commissionMode !== commission.commissionMode(before.config.commissionMode)) config.commissionMode = current.commissionMode;
    if (current.templeChase !== (before.config.templeChase !== false)) config.templeChase = current.templeChase;
    if (current.map.name !== before.config.map?.name) config.map = current.map;
    // 兩個旗標共同表示一種走位。跨職業接續時不能只套用其中一個。
    if (current.job !== before.config.job || current.stationary !== before.config.stationary ||
        current.noPickup !== before.config.noPickup) {
      const walking = current.job !== before.config.job ? current : settings.getConfig(config.job);
      config.stationary = walking.stationary;
      config.noPickup = walking.noPickup;
    }
    if (current.job !== before.config.job) {
      config.job = current.job;
      config.plan = current.plan;
    } else {
      const plan = settings.getConfig(config.job).plan;
      const previousPlan = before.skillPlan && rules.skillPlan(config.job, before.skillPlan);
      if (JSON.stringify(plan) !== JSON.stringify(previousPlan)) config.plan = plan;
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
    if (usesCommission(config) && settings.commissionMode() !== commission.campMode) {
      config = { ...config, commissionMode: 'off' };
    }
    const observedJob = resumed ? gameJob() : null;
    if (observedJob && config.job !== observedJob) {
      const { plan, stationary, noPickup } = settings.getConfig(observedJob);
      config = { ...config, job: observedJob, plan, stationary, noPickup };
    }
    if (!resumed) clearCheckpoint();
    rememberResultSale(false);
    commissionStatus.hidden = true;
    const timing = manual?.timing ?? (progress ? { deadline: progress.deadline ?? null, durationMinutes: progress.durationMinutes ?? 0 }
      : startTiming(requestedDuration()));
    candidate = null;
    if (existing) {
      run = existing;
      suspended = null;
      run.pausedTime = (run.pausedTime ?? 0) + performance.now() - run.pausedAt;
      run.cardView = null;
      run.lootSeenAt = -Infinity;
      run.unknownAt = 0;
      if (run.playerRecovery) run.playerRecovery.sample = null;
      if (run.cardExitAt !== undefined) run.cardExitAt = null;
      resetFutureMovement();
      resetTempleMovement();
      resetVillageMovement();
      if (run.futureMotion) Object.assign(run.futureMotion, { attempts: 0, insideMs: 0 });
      if (run.templeOpening) run.templeOpening.progressAt = 0;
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
        if (run.config.stationary !== config.stationary || run.config.noPickup !== config.noPickup) run.fixedPatrol = null;
        run.config = config;
        run.limit = manual.limit;
        Object.assign(run, timing);
        run.openingTargets = rules.openingSkills(config.plan);
      } else if (run.config.commissionMode !== config.commissionMode) {
        run.config = { ...run.config, commissionMode: config.commissionMode };
      }
      if (!run.config.stationary && !run.config.noPickup) {
        run.playerRecovery = { sample: null };
        if (run.fixedPatrol) {
          run.fixedPatrol.recordStep = false;
          if (!automatic && run.fixedPatrol.returning) Object.assign(run.fixedPatrol.returning, { destination: null, attempts: 0 });
        }
      }
    } else {
      run = { config, resumed, phase: resumed ? 'battle' : 'camp', ...timing,
        done: progress?.done ?? 0, sold: progress?.sold ?? 0, ringsLocked: progress?.ringsLocked ?? 0,
        openingTargets: rules.openingSkills(config.plan),
        limit: manual?.limit ?? progress?.limit ?? requestedLimit(),
        nextAt: 0, pending: null, cardView: null, manualChoice: null, unknownAt: 0 };
      if (resumed) {
        run.battleMap = futureBattle?.confirmed ? futureMap : progress ? progress.battleMap : battleIntroMap() ?? observedBattleMap ??
          (automatic || centralMaps.has(config.map.name) ? null : config.map);
        const difficulty = progress ? progress.battleDifficulty : observedBattleDifficulty;
        run.battleDifficulty = rules.difficulties.includes(difficulty) ? difficulty : null;
        newPatrol();
        run.minimapZoomManual = progress?.minimapZoomManual === true;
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

  function pauseRun(message = '已暫停刷圖，請回到可操作的副本畫面。', attention = false) {
    if (!run) return;
    deferCardRemoval(run);
    if (run.pendingCastToggle) run.pendingCastToggle.checkedAt = null;
    cancelPresets('刷圖已暫停', false);
    if (!['battle', 'launch'].includes(run.phase)) return halt('遊戲頁面暫停，刷圖流程已停止。');
    hold([]);
    for (const cast of Object.values(run.standingCasts ?? {})) cast.until = 0;
    run.pausedAt = performance.now();
    suspended = run;
    run = null;
    candidate = null;
    updateControls();
    report(message, attention);
  }

  panelToggle.addEventListener('click', () => {
    minimized = !minimized;
    showPanelMode();
    updateControls();
    try {
      localStorage.setItem(panelModeKey, String(minimized));
    } catch {
      // 目前頁面的面板狀態已切換。
    }
  });
  for (const type of ['pointerdown', 'pointerup', 'mousedown', 'mouseup', 'click']) {
    host.addEventListener(type, event => event.stopPropagation(), { signal: lifecycle.signal });
  }
  for (const type of ['keydown', 'keyup']) {
    host.addEventListener(type, event => {
      if (event.composedPath()[0] === panelToggle && ['Enter', ' '].includes(event.key)) event.stopPropagation();
    }, { signal: lifecycle.signal });
  }

  presetButton.addEventListener('click', event => {
    if (!event.isTrusted || settings.challengeBattle() || campPreset || run || suspended || document.hidden || !checkpointReady) return;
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
  start.addEventListener('click', event => {
    if (run || soloSeries || campPreset || document.hidden || !checkpointReady) return;
    const target = settings.soloDifficulty();
    if (selectedSoloRaid() && !event.isTrusted) return;
    if (selectedSoloRaid() && (settings.displayedSoloDifficulty() !== target ||
        (offeredSoloRaidDeparture && offeredSoloRaidDeparture.target !== target))) return reviewChangedSoloDifficulty();
    if (event.isTrusted) cancelRaidRecording('已按下接續，座標未儲存。');
    if (offeredSoloRaidDeparture) {
      if (!event.isTrusted) return;
      const departure = soloRaidRoomDeparture(undefined, target);
      if (departure?.room !== offeredSoloRaidDeparture.room || departure.button !== offeredSoloRaidDeparture.button) {
        return updateControls();
      }
      const offeredDifficulty = offeredSoloRaidDeparture.difficulty;
      if (departure.raid !== offeredSoloRaidDeparture.raid || departure.job !== offeredSoloRaidDeparture.job ||
          departure.difficulty?.label !== offeredDifficulty?.label || departure.difficulty?.multiplier !== offeredDifficulty?.multiplier ||
          departure.who !== offeredSoloRaidDeparture.who) return updateControls();
      return beginSoloSeries(departure, performance.now());
    }
    if (event.isTrusted && visible(document.querySelector('#hud .ih'))) {
      soloSeriesNotice = null;
    }
    if (raidBattle?.running) return report(raidBattle.cardsOnly ? cardsRunningStatus() : raidRunningStatus);
    if (tickRaid(performance.now(), true, event.isTrusted ? settings.displayedRaidJob() : undefined)) return;
    if (gamePaused()) return report('請關閉遊戲選單，再接續本場。', true);
    const minimap = battleMinimap();
    if (minimized && !minimap) {
      updateControls(minimap);
      return;
    }
    const observedJob = minimap ? gameJob() : undefined;
    const announcedMap = minimap && (battleIntroMap() || (futureBattle?.confirmed ? futureMap : null));
    const previous = checkpoint?.progress;
    if (minimap && previous && ((observedJob && observedJob !== previous.config.job) ||
        (announcedMap && previous.battleMap && announcedMap !== previous.battleMap))) {
      suspended?.magnetView?.close();
      clearCheckpoint();
    }
    const current = settings.getConfig(observedJob);
    const config = (minimap && checkpoint?.progress?.config) || current;
    const screen = readScreen(config, minimap);
    if (minimized && !canCompactResume(minimap, screen, config)) {
      updateControls(minimap, screen);
      return;
    }
    if (screen.type === 'wrong-job') return report(`請先在遊戲切換至「${config.job}」。`);
    const atCamp = ['camp', 'map'].includes(screen.type);
    if (checkpoint?.requiresCamp && !atCamp) return report(manualBattleStatus, true);
    const resumed = Boolean(minimap) && isBattleScreen(screen);
    if (!resumed && !atCamp) {
      return report(minimap && screen.type !== 'result' ? '請關閉副本中的選單，再接續本場。' : '請在營地開始或在副本中接續。');
    }
    if (!allowsFocus(config)) return;
    if (savedCommissionReview() && (!atCamp || !event.isTrusted || !rememberCommissionReview(false))) {
      return report(commissionReviewStatus, true);
    }
    beginRun(config, screen, resumed);
  });
  confirmPinkBean.addEventListener('click', event => {
    if (!event.isTrusted || !offeredSoloRaidConfirmation) return;
    const expected = offeredSoloRaidConfirmation;
    const now = performance.now();
    raidScreenOwnsBattle(now);
    const offer = soloRaidConfirmationOffer();
    if (offer?.battle !== expected.battle || offer.hud !== expected.hud || offer.raid !== expected.raid || offer.job !== expected.job ||
        offer.target !== expected.target ||
        offer.fromPanel !== expected.fromPanel || offer.fromDamage !== expected.fromDamage ||
        jobNames(offer.mixedJobs ?? []) !== jobNames(expected.mixedJobs ?? []) ||
        offer.dragonCore?.progress !== expected.dragonCore?.progress || offer.dragonCore?.canvas !== expected.dragonCore?.canvas) {
      return updateControls();
    }
    const { hud, raid, job, fromPanel } = offer;
    Object.assign(raidBattle, { kind: soloRaidKinds[raid], cardsOnly: false, confirmedJob: true, job, automatic: false,
      observedJob: fromPanel ? undefined : job, manualJob: fromPanel ? job : undefined });
    if (raidBattle.running) watchChallengeHud(hud);
    tickRaid(now, true);
    updateControls();
  });
  panel.getElementById('farm-mode').addEventListener('change', () => {
    const leavingRaid = host.hasAttribute('data-challenge-battle') && !settings.challengeBattle();
    candidate = null;
    if (raidBattle?.running && !raidModeAllows()) stopRaid(raidBattle.cardsOnly ? cardsStoppedStatus : raidStoppedStatus);
    if (leavingRaid && [cardsWaitingStatus, pinkBeanWaitingStatus, dragonWaitingStatus, raidWaitingStatus].includes(status.textContent) &&
        !needsAttention && checkpointReady && !run && !raidBattle && !otherBattle && !suspended && !checkpoint &&
        !campPreset && !minimapPreset && presetCampHud() && !visible(document.querySelector('#hud .ih')) &&
        !battleOverlayPresent() && !savedCommissionReview() &&
        ![...document.querySelectorAll(`${raidRoomSelector}, .cv-load, ${merchantScreen}, ${bulkSaleScreen}`)].some(displayed)) {
      report(idleStatus);
    }
    updateControls();
  });
  autoResume.addEventListener('change', () => {
    candidate = null;
    if (soloSeries) return;
    if (!settings.autoResume() && raidBattle && !raidBattle.ended && !raidBattle.stopped &&
        (raidBattle.cardsOnly ? raidBattle.automatic : settings.challengeBattle())) {
      stopRaid('已關閉本場自動接續。可按「接續本場」再啟用。');
    }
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
    if (soloSeries) return finishSoloSeries('已手動停止單人場次。');
    if (raidEntry?.soloEncounter) return stopSoloRaidDeparture(raidStoppedStatus);
    if (raidBattle?.cardsOnly) return stopRaid(cardsStoppedStatus);
    if (settings.raidCards()) {
      if (!challengeEnded && visible(document.querySelector('#hud .ih'))) stopRaid(cardsStoppedStatus);
      return;
    }
    if (settings.challengeBattle()) {
      if (raidBattle?.running || (!challengeEnded && visible(document.querySelector('#hud .ih')))) stopRaid(raidStoppedStatus);
      return;
    }
    halt('已手動停止。', false);
  });
  window.addEventListener('blur', () => {
    if (run && !run.config.continueWhenUnfocused) pauseRun();
    if (raidBattle?.running && !raidBattle.cards.config.continueWhenUnfocused) pauseChallengeMovement();
    playerArrows.clear();
    candidate = null;
    cancelRaidRecording('遊戲分頁已失焦，座標未儲存。');
  }, { signal: lifecycle.signal });
  document.addEventListener('visibilitychange', () => {
    candidate = null;
    if (document.hidden) {
      cancelRaidRecording('遊戲分頁已隱藏，座標未儲存。');
      cancelPresets('遊戲頁面已隱藏', false);
      pauseRun();
      deferCardRemoval(raidBattle?.cards);
      pauseChallengeMovement();
      if (raidBattle?.cards) raidBattle.cards.lastBattleCheck = null;
    }
    if (!run) updateControls();
  }, { signal: lifecycle.signal });
  window.addEventListener('pagehide', () => {
    if (soloSeries) finishSoloSeries('已離開遊戲頁面，單人場次已停止。');
    cancelRaidRecording('已離開遊戲畫面，座標未儲存。');
    cancelPresets('遊戲頁面已離開', false);
    pauseRun();
    pauseChallengeMovement();
  }, { signal: lifecycle.signal });
  for (const type of ['pointerdown', 'click']) document.addEventListener(type, event => {
    if (!event.isTrusted) return;
    if (isSwitchingSoloDifficulty(soloSeries) && !event.composedPath().includes(host)) {
      finishSoloSeries('已偵測到手動操作遊戲視窗，換難度已停止。');
    }
    if (run?.phase === 'commission' && !event.composedPath().includes(host)) {
      return halt('已偵測到手動操作委託，助手已停止販售。');
    }
    if (run && ['battle', 'result', 'result-rest', 'result-again', 'result-return'].includes(run.phase) &&
        event.target.closest?.(resultScreenSelector)) {
      return halt('已偵測到手動操作結算，助手已停止。');
    }
    const active = run ?? suspended ?? raidBattle?.cards;
    if (active?.pending?.removal && active.pending.chooser.contains(event.target)) deferCardRemoval(active);
  }, { capture: true, signal: lifecycle.signal });
  document.addEventListener('click', event => {
    if (!event.isTrusted) return;
    if (campPreset && !event.composedPath().includes(host)) {
      cancelPresets('已偵測到手動操作');
      updateControls();
    }
    if (minimapPreset?.inBattle && event.target.closest?.('#hud .ix-minibar')) {
      cancelPresets('已偵測到手動操作小地圖');
    }
    const zoomButton = event.target.closest?.('#hud .ix-minibar button[data-mz]');
    if (zoomButton) {
      const hud = zoomButton.closest('.ih');
      const active = run ?? suspended;
      if (hud && minimapBar(exactControl(hud, '.ix-mini canvas')) === zoomButton.closest('.ix-minibar')) {
        minimapZoomByHud.set(hud, { finished: true });
        if (active && ['launch', 'battle'].includes(active.phase)) {
          active.minimapZoomManual = true;
          if (checkpoint?.progress) saveCheckpoint(Boolean(checkpoint.blocked), active);
        }
      }
      if (run?.phase === 'battle') {
        hold([]);
        run.playerRecovery = { sample: null };
      }
    }
    if (raidBattle?.running && event.target.closest?.('#hud .ix-minibar')) pauseChallengeMovement();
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
    const button = event.target.closest?.('button,[role=button]');
    if (soloSeries && button?.closest(`${raidRoomSelector}, #modal .rc-win, ${resultScreenSelector}`)) {
      const manualDeparture = enabled(button) && nativeRaidRoomStart(button.closest(raidRoomSelector)) === button;
      finishSoloSeries('已偵測到手動操作房間、寶箱或結算，單人場次已停止。', true, false, manualDeparture);
    }
    if (!soloSeries && button?.matches('button.cv-go[data-act=start]')) soloSeriesNotice = null;
    if (button?.matches('button.cv-go[data-act=start]')) {
      const entry = rememberRaidDeparture(button);
      // 真人已出發，下一次助手點擊需重新辨識畫面，不能沿用房間的代按選項。
      if (settings.dragonBattle() && entry?.soloEncounter === horntailRaid) updateControls();
      return;
    }
    if (button && raidEntry?.soloEncounter && !raidEntry.soloBlocked && !raidEntry.jobConflict && !raidEntry.soloStopped) raidEntry = null;
    if (run || battleMinimap()) return;
    if (label(button) !== '出發') return;
    const screen = readScreen(settings.getConfig(gameJob()));
    if (screen.type === 'map' && !screen.difficultyOpen && !screen.battleItemsOpen && screen.departures.includes(button)) {
      const chosen = screen.expedition?.querySelector('button.u2-map.on:not(.off)');
      const cardRaid = chosen && rules.cardRaidTitle(chosen.innerText.trim().split('\n')[0]);
      if (cardRaid) {
        takeChallengeEntry(cardRaid, { job: gameJob() }, performance.now());
        return;
      }
      if (chosen && /^少林寺\s*[・‧·]\s*百僧陣(?:$|\n|\s)/u.test(chosen.innerText.trim())) {
        takeChallengeEntry(shaolinName, { job: gameJob() }, performance.now());
        return;
      }
      const selected = rules.maps.filter(map => screen.expedition
        ? chosen && rules.isMapButton(chosen.innerText, map)
        : rules.isSelectedMap(document.getElementById('app')?.innerText ?? '', map));
      clearCheckpoint();
      if (selected.length === 1) {
        raidEntry = null;
        discardChallenge();
        departingBattleHud = undefined;
        setChallengeEnded(false);
        setOtherBattle(false);
        setRaidWithKnownTeammates('');
        observedBattleMap = selected[0];
        observedBattleDifficulty = screen.displayedDifficulty;
      }
    }
  }, { capture: true, signal: lifecycle.signal });
  window.addEventListener('keydown', event => {
    if (!event.isTrusted) return;
    if (soloSeries && event.code === 'F8') {
      event.preventDefault();
      event.stopImmediatePropagation();
      return finishSoloSeries('已按 F8 停止單人場次。');
    }
    if (soloSeries && event.key === 'Escape' && (isSwitchingSoloDifficulty(soloSeries) || ['entering', 'returning'].includes(soloSeries.phase))) {
      finishSoloSeries('已取消過場，單人場次已停止。');
    }
    if (raidEntry?.soloEncounter) {
      if (event.code === 'F8') {
        event.preventDefault();
        event.stopImmediatePropagation();
        return stopSoloRaidDeparture('已按 F8 停止本場接續。');
      }
      if (event.key === 'Escape' && !raidEntry.soloBlocked && !raidEntry.jobConflict && !raidEntry.soloStopped) raidEntry = null;
    }
    if (run?.phase === 'commission' && ['Enter', ' ', 'Escape'].includes(event.key) && !event.composedPath().includes(host)) {
      return halt('已偵測到手動操作委託，助手已停止販售。');
    }
    if (run && event.key === 'Enter' && !event.composedPath().includes(host) &&
        displayed(document.querySelector(resultScreenSelector))) return halt('已偵測到手動操作結算，助手已停止。');
    const direction = /^(Arrow(?:Left|Right|Up|Down)|Key[WASD])$/u.test(event.code);
    const path = event.composedPath();
    const movementKey = direction && !path[0]?.closest?.('input,select,textarea,[contenteditable=true]');
    if (event.code === 'F8' || movementKey) cancelRaidRecording('已中斷取樣，座標未儲存。');
    const focusedRaidControl = raidBattle?.running && !raidBattle.cardsOnly && settings.challengeBattle() &&
      [start, stop, panelToggle, confirmPinkBean].includes(path[0]);
    const manualDirection = movementKey && (!path.includes(host) || focusedRaidControl);
    if (manualDirection) playerArrows.add(event.code);
    if (soloSeries?.phase === 'battle' && manualDirection) {
      return finishSoloSeries('已偵測到手動走位，單人場次已停止。可按「接續本場」重新接手戰鬥。');
    }
    if ((event.code === 'F8' || manualDirection) && !document.hidden && (raidScreenOwnsBattle(performance.now()) || settings.challengeBattle())) {
      if (raidBattle?.cardsOnly || settings.raidCards()) {
        if (event.code === 'F8' && (raidBattle?.cardsOnly || (!challengeEnded && visible(document.querySelector('#hud .ih'))))) {
          event.preventDefault();
          event.stopImmediatePropagation();
          stopRaid(cardsStoppedStatus);
        }
      } else if (event.code === 'F8' && futureBattle?.waitingForTeam) {
        event.preventDefault();
        event.stopImmediatePropagation();
        halt('已按 F8 停止。', false);
      } else if (settings.challengeBattle() &&
          (raidBattle?.running || (!challengeEnded && !checkpoint?.blocked && visible(document.querySelector('#hud .ih'))))) {
        if (event.code === 'F8') {
          event.preventDefault();
          event.stopImmediatePropagation();
        }
        suspendOrdinaryBattle();
        stopRaid(event.code === 'F8' ? '已按 F8 停止本場自動戰鬥。可按「接續本場」再啟用。' :
          '已偵測到手動走位，本場自動戰鬥已停止。可按「接續本場」再啟用。');
      }
      return;
    }
    const canStopRun = run || (!checkpoint?.blocked && (suspended || checkpoint || battleMinimap()));
    if (event.code === 'F8' && (canStopRun || campPreset || minimapPreset)) {
      event.preventDefault();
      event.stopImmediatePropagation();
      halt('已按 F8 停止。', false);
    } else if (canStopRun && manualDirection) {
      halt('已偵測到手動走位，刷圖停止。', false);
    }
  }, { capture: true, signal: lifecycle.signal });
  window.addEventListener('keyup', event => {
    if (event.isTrusted) playerArrows.delete(event.code);
  }, { capture: true, signal: lifecycle.signal });

  if (settings.retiredMode) blockUnsupportedBattle();
  if (checkpointReady) {
    loadCheckpoint();
    restoreBattleGuard();
    restorePreset();
  } else Promise.resolve().then(() => runtime.sendMessage({ type: 'battle-tab-id' })).then(result => {
    if (lifecycle.signal.aborted) return;
    if (Number.isSafeInteger(result?.tabId) && result.tabId >= 0) checkpointTab = result.tabId;
    loadCheckpoint();
    restoreBattleGuard();
    if (checkpoint?.blocked) saveCheckpoint(true, suspended);
  }).catch(() => {}).finally(() => {
    if (restoreCheckpoint && checkpointTab === null) soloRaidRecoveryRequired = true;
    checkpointReady = true;
    if (!lifecycle.signal.aborted) restorePreset();
  });
  showPanelMode();
  updateControls();
  function stopForBattleOverlay() {
    const hud = document.querySelector('#hud .ih');
    if (selectedSoloRaid()) {
      observeSoloRoomEvidence(raidRooms(), [...document.querySelectorAll('.cv-load')].filter(displayed));
    }
    if (hud && settings.dragonBattle() && raidBattle?.hud === hud && raidBattle.dragonCore) sameDragonBattle(raidBattle);
    if (hud && soloRaidEvidence?.hud === hud && raidBattle?.hud === hud) {
      const identity = observeSoloRaidEvidence(hud, soloRaidEvidence.raid);
      if (selectedSoloRaid() !== soloRaidEvidence.raid) raidBattle.party ||= isPartyHud(hud);
      const dragon = settings.dragonBattle() && soloRaidEvidence.raid === horntailRaid;
      const changedJob = isSoloRaidBattle(raidBattle) && (dragon ? !dragonJobUsable(identity, raidBattle.job) :
        identity.job && identity.job !== raidBattle.job);
      if (changedJob && !dragon) soloRaidEvidence.jobBlocked ||= soloRaidBlock.job;
      if ((soloRaidBlockReason() || changedJob) && (soloRaidEvidence.raid === horntailRaid || soloRaidEvidence.raid === zakumRaid)) {
        cancelRaidRecording('本場副本、難度或職業資訊已變更，座標未儲存。');
        if (raidBattle.kind === 'horntail') pauseChallengeMovement();
      }
    }
    if (settings.zakumBattle() && raidBattle?.kind === 'zakum' && raidBattle.hud === hud && !raidBattle.lavaAnnounced &&
        visibleText(exactControl(hud, '.ix-ann .ix-ann-in > b > span')) === '熔岩上漲') {
      cancelRaidRecording('熔岩危險期間無法記錄。');
      if (held.size) hold([]);
      return;
    }
    if (!held.size && horntailGate.hidden) return;
    if (raidBattle?.prechecked && !challengeMovementAllowed()) return pauseChallengeMovement();
    if (isCardsOnlyHud(hud)) {
      clearHorntailGate();
      const revision = inputRevision;
      // 組隊標記可能在真人按鍵的前一個事件處理器出現，等該按鍵登記後再放鍵。
      setTimeout(() => {
        if (revision === inputRevision && hud === document.querySelector('#hud .ih') && isCardsOnlyHud(hud)) hold([]);
      }, 0);
      return;
    }
    if (run?.phase === 'battle' && battleOverlayPresent()) hold([]);
    if (raidBattle?.running && (!challengeMovementAllowed() || horntailCueChanged(raidBattle) ||
        (isSoloRaidBattle(raidBattle) && raidBattle.motion?.canvas && battleMinimap() !== raidBattle.motion.canvas))) pauseChallengeMovement();
  }
  const challengeHudObserver = new MutationObserver(stopForBattleOverlay);
  const battleOverlays = new MutationObserver(stopForBattleOverlay);
  const overlayRoots = new MutationObserver(watchBattleOverlays);
  function watchBattleOverlays() {
    battleOverlays.disconnect();
    for (const layer of document.querySelectorAll('#modal, #windows, #hud')) {
      const roomLayer = layer.id === 'windows';
      const attributes = ['class', 'style', 'hidden', 'open', 'alt'];
      if (roomLayer) attributes.push('data-phase', 'data-sologo', 'data-who');
      battleOverlays.observe(layer, { subtree: true, childList: true, attributes: true, characterData: roomLayer,
        attributeFilter: attributes });
    }
    overlayRoots.disconnect();
    overlayRoots.observe(document.body, { childList: true });
    const app = document.getElementById('app');
    if (app) overlayRoots.observe(app, { childList: true });
    const hud = document.getElementById('hud');
    if (hud) overlayRoots.observe(hud, { childList: true });
    stopForBattleOverlay();
  }
  watchBattleOverlays();
  lifecycle.signal.addEventListener('abort', () => {
    battleOverlays.disconnect();
    overlayRoots.disconnect();
    challengeHudObserver.disconnect();
    discardChallenge();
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
      if (soloSeries) finishSoloSeries('無法讀取遊戲畫面，單人場次已停止。');
      else if (campPreset) failCampPreset('讀取遊戲設定失敗，請確認目前畫面。');
      else if (raidBattle?.cardsOnly) stopRaid('無法讀取副本選卡畫面，已停止。', true);
      else if (settings.challengeBattle()) stopRaid('無法讀取特殊副本畫面，已停止。', true);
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
