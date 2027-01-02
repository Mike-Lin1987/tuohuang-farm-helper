(() => {
  const hud = document.getElementById('hud');
  const windows = document.getElementById('windows');
  const modal = document.getElementById('modal');
  const events = document.getElementById('events');
  const fixtureOptions = new URLSearchParams(location.search);
  const talentActivation = fixtureOptions.get('talent-activation');
  const fixtureJob = fixtureOptions.get('job') || (talentActivation ? '英雄' : '暗影神偷');
  const jobCards = fixtureOptions.has('job-cards') && {
    箭神: ['鳳凰', '暴風神射'],
    夜使者: ['影分身', '三飛閃'],
    暗影神偷: ['楓幣炸彈', '瞬步連擊'],
    拳霸: ['元氣彈', '閃．連殺'],
    龍魔導: ['火輪舞', '閃電球'],
    影武者: ['狂刃風暴', '翔空落葉斬'],
    機甲戰神: ['加格林射擊', '火箭衝擊'],
    精靈遊俠: ['昇龍刺擊', '落葉旋風射擊'],
  }[fixtureJob];
  const missingOpening = fixtureOptions.get('opening-missing');
  const openingOrder = fixtureOptions.get('opening-order');
  const checkPickupRange = fixtureOptions.has('pickup-range');
  const rebootCase = fixtureOptions.get('reboot');
  const saleTrial = fixtureOptions.get('sale-trial');
  const zeroResultSale = saleTrial === 'result-zero';
  const zeroSaleCase = zeroResultSale && fixtureOptions.get('zero-sale');
  const resultUI = fixtureOptions.get('result-ui');
  const againTrial = fixtureOptions.get('again-trial');
  const expandedBag = saleTrial === 'expanded' || saleTrial === 'expanded-invalid';
  const equipmentCapacity = expandedBag ? 300 : 240;
  const commissionCase = fixtureOptions.get('commission') || '';
  const commissionCache = ['empty-then-ready', 'empty-then-ready-late', 'full-then-ready', 'split-then-ready'].includes(commissionCase);
  const loadingCommission = commissionCase.startsWith('loading-');
  const deferredCommission = ['loading-delayed-ack', 'loading-no-ack', 'loading-transient-selection'].includes(commissionCase);
  const linkedCommission = commissionCase.startsWith('loading-linked');
  const loadingCommissionId = linkedCommission ? 6 : 1;
  const loadingCommissionName = linkedCommission ? '伊克雷帝迷蹤服' : '紅色公爵套裝';
  const variantCommission = commissionCase.startsWith('variants');
  const preserveCommissionChoices = commissionCase.endsWith('-in-place');
  const switchCommissionChoice = commissionCase === 'variants-switch-in-place';
  const restTrial = fixtureOptions.has('rest-trial');
  const quickRounds = fixtureOptions.has('quick-rounds');
  const autoResumeTrial = fixtureOptions.get('auto-resume-trial');
  const presetTrial = fixtureOptions.get('preset-trial');
  const presetMinimap = presetTrial && presetTrial !== 'no-map';
  const iceRegression = fixtureOptions.has('ice-regression');
  const terraceTrial = fixtureOptions.has('terrace-trial');
  const iceNative = fixtureOptions.has('ice-native');
  let iceTerrainVisible = !fixtureOptions.has('ice-late-terrain');
  const startPlayerX = Number(fixtureOptions.get('start-player-x') || 0.5);
  const startPlayerY = Number(fixtureOptions.get('start-player-y') || 0.5);
  const difficultyTrial = fixtureOptions.get('new-difficulty');
  const difficultyMap = fixtureOptions.get('difficulty-map') || '巨大的樹木';
  const departureLayout = fixtureOptions.get('departure-layout');
  const modernCards = fixtureOptions.get('modern-cards');
  const nativeMini = fixtureOptions.get('native-mini');
  let nativeZoom = nativeMini === 'max' ? 3.3 : nativeMini === 'dusk' ? 1.6 : 1;
  let nativeEnemies = false;
  const gameDpr = () => Math.min(window.devicePixelRatio, 2);
  const currentMinimapRatio = zoom => gameDpr() * Math.min(zoom, 1.3 * zoom ** 0.4);
  const nativeDpr = () => nativeMini === 'dusk' ? currentMinimapRatio(nativeZoom) : gameDpr() * nativeZoom ** 0.4;
  const fixtureSessionKey = `fixture-auto-resume:${autoResumeTrial}`;
  const fixtureSession = autoResumeTrial && JSON.parse(sessionStorage.getItem(fixtureSessionKey));
  const repeatedCards = fixtureOptions.get('same-cards');
  const hudOnly = fixtureOptions.get('hud-only');
  const merchantRetry = fixtureOptions.has('merchant-retry');
  const openingPair = fixtureOptions.get('opening-pair');
  const upgradeTrial = fixtureOptions.has('upgrade-trial');
  const standingTrial = fixtureOptions.has('standing-trial');
  const standingEdge = fixtureOptions.has('standing-edge');
  const pickupCorridorTrial = fixtureOptions.get('pickup-corridor');
  const sealedCorridor = ['sealed', 'sealed-auto'].includes(pickupCorridorTrial);
  const castTrial = fixtureOptions.get('cast-trial');
  const heroCastTrial = fixtureOptions.get('hero-cast-trial');
  const movingCastCards = fixtureOptions.get('moving-cast-cards');
  const levelCardTrial = fixtureOptions.get('level-cards');
  const potionTrial = fixtureOptions.has('potion-trial');
  const nestTrial = fixtureOptions.get('nest-trial');
  const warningTrial = fixtureOptions.get('warning-trial');
  const templeTrial = fixtureOptions.get('temple-trial');
  const templeStallTrial = templeTrial === 'boss-route' && fixtureOptions.has('temple-stall');
  const templeBossTrial = templeTrial?.startsWith('boss-');
  const templeBossResume = templeBossTrial && !['boss-route', 'boss-pickup-opening'].includes(templeTrial);
  const templePickupTrial = templeTrial?.startsWith('boss-pickup');
  const templeNative = fixtureOptions.has('temple-native');
  const templeZoom = fixtureOptions.has('temple-zoom') ? 1.4 : 1;
  const templeDpr = fixtureOptions.has('temple-dpr') ? 2 : 1;
  const noPickupTrial = fixtureOptions.has('no-pickup');
  const aquaTrial = fixtureOptions.get('aqua-trial');
  const aquaResumed = aquaTrial === 'resume' || aquaTrial === 'melee';
  const aquaPriorityTrial = aquaTrial?.startsWith('priority-');
  const pickupRouteTrial = potionTrial && ['pickup', 'pickup-control'].includes(warningTrial);
  const distantLoot = standingTrial || checkPickupRange || fixtureOptions.has('distant-loot');
  const distantMarker = { x: 0.84, y: 0.56 };
  const { maps, difficulties } = globalThis.TuohuangRules;
  let difficulty = fixtureOptions.get('start-difficulty') || '普通';
  // 後段關卡使用獨立的遊戲選關資料。
  const lateMaps = [
    { name: '時間神殿', area: '時間神殿', band: '130～150' },
    { name: '未來之門', area: '未來之門', band: '150～170' },
    { name: '黃昏的勇士之村', area: '黃昏的勇士之村', band: '170～190' },
  ];
  const fixtureMaps = [...maps.filter(stage => !lateMaps.some(lateMap => lateMap.name === stage.name)).map(stage => ({ ...stage,
    band: stage.name === '水世界' ? '110～130' : '10～30' })),
  ...lateMaps];
  const templeResumed = templeBossResume || ['late', 'resume-opening', 'resume-intro'].includes(templeTrial);
  let map = fixtureMaps.find(stage => stage.name === (aquaResumed ? '水世界' : templeResumed ? '時間神殿' :
    fixtureOptions.get('start-map'))) ??
    fixtureMaps[0];
  let round = 0;
  let fixturePhase = 'camp';
  let hidePlayer = false;
  let extraWhiteDot = null;
  let position;
  let chest;
  let gear;
  let magnet;
  let potion;
  let nest;
  let nestOnlyUntil;
  let nestLootAt;
  let warning;
  let pickupChaseAt;
  let pickupCrossedBand;
  let healthFill;
  let sawMagnet;
  let openingQuietAt;
  let spawned;
  let movedBeforeDrops;
  let crossedPatrol;
  let exceededPickupRange;
  let standingPickups;
  let lastStandingPickupAt;
  let standingStops;
  let battle;
  let castPractice;
  let aqua;
  let temple;
  let pickupCorridor;
  // 公開小地圖的房間及通道圖層。獨立於擴充功能的地圖辨識與路徑判斷。
  const templeRooms = [[0, 0, 420, 330], [1041, -1508, 430, 360], [1071, -2589, 430, 360], [1280, -3958, 430, 360],
    [2917, -928, 620, 480], [-999, -3382, 620, 480], [3399, -3283, 620, 480], [2344, -1019, 520, 365],
    [2581, -981, 540, 425], [-447, -3205, 520, 365], [-675, -3278, 540, 425],
    [2850, -3471, 520, 365], [3078, -3393, 540, 425], [3192, -5202, 760, 560]];
  const templeHallways = [
    [[250, 372], [275, 322], [300, 284], [350, 283], [395, 292], [445, 312], [498, 318]],
    [[498, 318], [528, 296], [516, 268]], [[516, 268], [470, 258], [420, 247], [370, 232], [325, 214], [270, 196], [215, 184], [162, 172]],
    [[162, 172], [128, 152], [140, 125], [176, 108]], [[176, 108], [230, 104], [285, 116], [335, 134], [385, 146], [430, 152], [480, 166], [538, 180]],
    [[538, 180], [548, 140], [532, 100], [516, 74]],
  ].map(points => points.map(([x, y]) => ({ x: Math.round((x - 250) * 12), y: Math.round((y - 372) * 17) })));
  const templeEncounters = [
    { name: '多多', level: 132, x: 2917, y: -928 },
    { name: '利里諾斯', level: 138, x: -999, y: -3382 },
    { name: '萊伊卡', level: 144, x: 3399, y: -3283 },
    { name: '最終萊伊卡', level: 150, x: 3192, y: -5322 },
  ];
  const aquaCanvas = aquaTrial === 'melee' ? { width: 168, height: 132 } : { width: 132, height: 104 };
  const aquaPixelRatio = aquaTrial === 'melee' || fixtureOptions.get('aqua-dpr') === '2' ? 2 : 1;
  const aquaMiniScale = (aquaCanvas.width - 12) / 9600 * 16.9;
  const aquaMapPoint = (x, y) => ({
    x: (aquaCanvas.width / 2 + (x - 326) * aquaMiniScale) / aquaCanvas.width,
    y: (aquaCanvas.height / 2 + (y - 186 - 1030.5 / 16.9) * aquaMiniScale) / aquaCanvas.height,
  });
  const aquaChartPoint = point => ({
    x: 326 + (point.x * aquaCanvas.width - aquaCanvas.width / 2) / aquaMiniScale,
    y: 186 + 1030.5 / 16.9 + (point.y * aquaCanvas.height - aquaCanvas.height / 2) / aquaMiniScale,
  });
  const aquaFinal = [112, 412];
  const aquaEast = [462, 318];
  const aquaIsOpen = new Path2D();
  for (const [x, y, rx, ry] of [[320, 186, 64, 34], [322, 268, 60, 30], [320, 304, 118, 66],
    [250, 318, 78, 62], [392, 320, 82, 60], [318, 352, 100, 44], [455, 366, 62, 40],
    [152, 412, 54, 28], [474, 188, 42, 32], [520, 234, 50, 42], [566, 316, 44, 44]]) {
    aquaIsOpen.moveTo(x + rx, y);
    aquaIsOpen.ellipse(x, y, rx, ry, 0, 0, 2 * Math.PI);
  }
  const aquaPaths = [[22, [[320, 214], [320, 246]]], [19, [[238, 368], [204, 394], [186, 406]]],
    [20, [[494, 258], [452, 300]]], [36, [[435, 183], [470, 176], [503, 197], [532, 236],
      [550, 282], [560, 326], [574, 356]]]].map(([radius, [first, ...rest]]) => {
    const path = new Path2D();
    path.moveTo(...first);
    for (const point of rest) path.lineTo(...point);
    return { radius, path };
  });
  const aquaCollision = document.createElement('canvas').getContext('2d');
  aquaCollision.lineCap = aquaCollision.lineJoin = 'round';
  let campWalkAt = 0;
  let merchantAttempts = 0;
  let pockets = [];
  let resultLoot = [];
  let resultSold = [];
  let campReturnedAt = null;
  let resultSaleClosedAt = null;
  let nextSlot = 0;
  const stamped = new Set(linkedCommission ? [0, 1, 2, 3, 4, 5, 7, 8] :
    loadingCommission ? [0, 2, 3, 4, 5, 6, 7] : commissionCase === 'excluded' ? [0, 1, 2, 3] : [0, 1, 2, 3, 4]);
  const donationNames = ['委託綠裝', '委託藍裝', '次場委託綠裝'];
  function addItem(tier, name = `測試裝備 ${nextSlot}`, locked = false) {
    const index = String(nextSlot++);
    const item = { index, uid: `裝備-${index}`, tier, name, locked };
    pockets.push(item);
    return item;
  }
  const zeroInventory = saleTrial?.startsWith('zero-');
  const initialTiers = zeroInventory ? [] : saleTrial === 'all-blue' ? ['1', '1'] :
    saleTrial?.startsWith('empty') ? ['4'] : ['0', '1', '2', '3', '4'];
  for (const tier of initialTiers) addItem(tier);
  if (rebootCase && rebootCase !== 'empty') {
    addItem('3', 'Reboot海賊之戒', true);
    addItem('0', 'Reboot戰士之戒');
    addItem('1', 'Reboot披風');
    addItem('0', '已收藏的綠裝', true);
  }
  if (saleTrial && !zeroInventory && saleTrial !== 'all-blue') {
    addItem('3', '已收藏金裝', true);
    addItem('3', '已強化金裝');
    pockets.at(-1).enhanced = true;
    if (expandedBag || ['rings', 'reordered', 'false-lock'].includes(saleTrial)) {
      addItem('3', 'Reboot戰士之戒');
      addItem('3', 'Reboot戰士之戒', saleTrial === 'false-lock');
      if (expandedBag) {
        pockets[0].index = '257';
        pockets.at(-2).index = '256';
        pockets.at(-1).index = '299';
      } else if (saleTrial === 'rings') {
        pockets.at(-2).index = '200';
        pockets.at(-1).index = '225';
      }
    }
  }
  const keys = new Set();
  const rewardPool = [
    [['護身符', '', '攻擊力加成 +10%'], ['掉寶護符', '', '裝備掉寶率 +8%'], ['汽水', '', '冷卻時間 −6%（整局有效）']],
    [['炒泡麵', '', '撿取範圍 +30%（整局有效）'], ['攻擊藥丸', '', '攻擊力加成 +10%（整局有效）'], ['汽水', '', '冷卻時間 −6%（整局有效）']],
    [['炒泡麵', '', '撿取範圍 +30%'], ['攻擊藥丸', '', '攻擊加成 +10%']],
    [['炒泡麵', '', '撿取範圍 +30%'], ['加長', '', '冷卻時間 +6%']],
  ];
  function saveFixture() {
    if (autoResumeTrial) {
      sessionStorage.setItem(fixtureSessionKey, JSON.stringify({ round, fixturePhase, map: map.name,
        difficulty, pockets, resultLoot, resultSold, nextSlot, stamped: commissionCase ? [...stamped] : undefined,
        events: events.textContent }));
    }
  }
  const record = line => {
    events.textContent += `${line}\n`;
    saveFixture();
  };
  const node = (tag, text, cls) => Object.assign(document.createElement(tag), { textContent: text, className: cls ?? '' });
  const button = (label, action, cls = '') => {
    const control = node('button', label, cls);
    control.addEventListener('click', action);
    return control;
  };

  function confirmation(message) {
    const layer = node('div', '', 'modal-layer');
    const notice = node('div', '', 'notice');
    notice.setAttribute('role', 'alertdialog');
    notice.append(node('p', message, 'notice-msg'),
      button('確定', () => record('失敗：按下額外確認')),
      button('取消', () => layer.remove()));
    layer.append(notice);
    modal.append(layer);
    return layer;
  }

  function camp() {
    fixturePhase = 'camp';
    saveFixture();
    document.querySelector('.u2-scr-result')?.remove();
    document.querySelector('.u2-scr-shop')?.remove();
    windows.replaceChildren();
    modal.replaceChildren();
    campWalkAt = 0;
    merchantAttempts = 0;
    hud.replaceChildren(node('span', fixtureJob), button('出發拓荒', () => chooseMap()), button('天賦', showTalent), button('角色', showCharacter));
    if (presetTrial) addPresetCampControls();
    if (commissionCase && commissionCase !== 'missing-entry') {
      const entry = button('拓荒委託', showCommission, 'u2h-bingo');
      entry.setAttribute('aria-label', '拓荒委託');
      hud.append(entry);
    } else if (fixtureOptions.has('old-pref')) {
      const entry = button('拓荒委託', () => record('失敗：啟動已移除的委託'), 'u2h-bingo');
      entry.setAttribute('aria-label', '拓荒委託');
      hud.append(entry);
    }
  }

  function addPresetCampControls() {
    const keys = node('div', '', 'u2h-keys');
    const toggle = button('', () => setCollapsed(!keys.classList.contains('shut')), 'u2h-tg');
    const menu = button('選單', () => {
      const dialog = presetDialog('menu', '選單');
      const stage = node('div', '', 'u2-stage');
      const tile = button('', () => {
        dialog.remove();
        record('設定:等待載入');
        if (presetTrial !== 'no-settings') setTimeout(showPresetSettings, presetTrial === 'slow' ? 1250 : 160);
      }, 'u2-tile');
      tile.dataset.id = 'set';
      tile.append(node('span', '音量・效能'), node('b', '設定'));
      stage.append(tile);
      dialog.append(stage);
      windows.append(dialog);
    }, 'u2h-key');
    menu.setAttribute('aria-label', '選單');
    function setCollapsed(collapsed) {
      keys.classList.toggle('shut', collapsed);
      toggle.setAttribute('aria-label', collapsed ? '展開按鈕' : '收起按鈕');
      menu.hidden = collapsed;
    }
    setCollapsed(presetTrial === 'collapsed');
    keys.append(menu, toggle);
    hud.append(keys);
  }

  function presetDialog(screen, name) {
    const dialog = node('div', '', `u2-root u2-scr-${screen}`);
    dialog.setAttribute('role', 'dialog');
    dialog.setAttribute('aria-label', name);
    return dialog;
  }

  function showPresetSettings() {
    const state = JSON.parse(localStorage.getItem('fixture-preset-settings')) ??
      { mini: 'md', perf: 'off', dmgn: '50', fxa: '80', stack: true, mates: true,
        shake: true, mfollow: true, bgrun: false, volume: '70' };
    const save = (key, value) => {
      record(`設定:${key}=${value}`);
      state[key] = value;
      localStorage.setItem('fixture-preset-settings', JSON.stringify(state));
    };
    const dialog = presetDialog('settings', '設定');
    const top = node('div', '', 'u2-top');
    const back = button('返回', () => dialog.remove(), 'u2-back');
    back.dataset.act = 'close';
    back.setAttribute('aria-label', '返回');
    top.append(back);
    const stage = node('div', '', 'u2-stage');
    for (const [key, values] of [['mini', ['md', 'xl']], ['perf', ['off', 'auto']]]) {
      const radios = values.map(value => {
        const radio = button(value, () => {
          save(key, value);
          for (const peer of radios) peer.setAttribute('aria-checked', String(peer === radio));
        });
        radio.dataset[key] = value;
        radio.setAttribute('role', 'radio');
        radio.setAttribute('aria-checked', String(state[key] === value));
        return radio;
      });
      stage.append(...radios);
    }
    for (const key of ['dmgn', 'fxa', 'volume']) {
      const value = node('b', `${state[key]}%`);
      value.dataset.val = key;
      const range = document.createElement('input');
      Object.assign(range, { type: 'range', min: '20', max: '100', step: '10', value: state[key] });
      range.dataset[key] = '';
      range.addEventListener('input', () => { value.textContent = `${range.value}%`; });
      range.addEventListener('change', () => save(key, range.value));
      stage.append(value, range);
    }
    for (const key of ['stack', 'mates', 'shake', 'mfollow', 'bgrun']) {
      if (key === 'shake' && presetTrial === 'missing') continue;
      const toggle = button(key, () => {
        save(key, !state[key]);
        toggle.setAttribute('aria-checked', String(state[key]));
      });
      toggle.dataset.act = key;
      toggle.setAttribute('role', 'switch');
      toggle.setAttribute('aria-checked', String(state[key]));
      stage.append(toggle);
    }
    dialog.append(top, stage);
    windows.append(dialog);
  }

  function addPresetMinimap(battle, canvas, mini) {
    const bar = node('div', '', 'ix-minibar');
    Object.assign(bar.style, { position: 'relative', zIndex: 1 });
    const zooms = [1, 1.6, 2.4, 3.3];
    const cap = Number(fixtureOptions.get('zoom-cap') ?? 3.3);
    const delay = Number(fixtureOptions.get('zoom-delay') ?? 0);
    let level = Number(fixtureOptions.get('zoom-start') ?? 3);
    let changing = false;
    const pop = node('div', '', 'pop');
    pop.hidden = true;
    const smaller = button('小地圖縮小', () => changeZoom(-1, '縮小'));
    smaller.dataset.mz = '-1';
    smaller.setAttribute('aria-label', '小地圖縮小');
    const larger = button('小地圖放大', () => changeZoom(1, '放大'));
    larger.dataset.mz = '1';
    larger.setAttribute('aria-label', '小地圖放大');
    function updateZoom() {
      sizeNativeMinimap(canvas, mini, Math.min(zooms[level], cap), false);
      smaller.disabled = level === 0;
      larger.disabled = level === zooms.length - 1;
    }
    function changeZoom(step, operation) {
      record(`小地圖:${operation}`);
      if (changing) return record('前次小地圖倍率尚未更新');
      const apply = () => {
        changing = false;
        if (!canvas.isConnected) return;
        level += step;
        updateZoom();
        draw();
      };
      changing = true;
      if (delay) setTimeout(apply, delay);
      else apply();
    }
    updateZoom();
    const filters = button('小地圖顯示哪些掉落', () => { pop.hidden = !pop.hidden; });
    filters.dataset.mf = '';
    filters.setAttribute('aria-label', '小地圖顯示哪些掉落');
    for (const key of ['equip', 'potion', 'magnet', 'chest', 'coin']) {
      const marker = button(key, () => record(`小地圖:${key}=${marker.classList.toggle('on')}`),
        ['potion', 'chest'].includes(key) ? 'on' : '');
      marker.dataset.mk = key;
      pop.append(marker);
    }
    bar.append(smaller, larger, filters, pop);
    battle.prepend(bar);
  }

  function showCommission(prepared = false) {
    record('開啟拓荒委託');
    if (commissionCase === 'not-loaded') return;
    const panel = node('div', '', 'u2-root u2-scr-bingo');
    panel.setAttribute('aria-label', '拓荒委託');
    Object.assign(panel.style, { position: 'fixed', left: '25%', top: '8%', background: '#d6e6dd', padding: '12px', zIndex: 10 });
    let board = node('section', '', 'u2q-board');
    let header = node('header');
    let grid = node('div', '', 'u2q-cells');
    Object.assign(grid.style, { display: 'grid', gridTemplateColumns: 'repeat(3, 112px)', gap: '5px' });
    const close = button('關閉', () => { record('關閉拓荒委託'); panel.remove(); }, 'u2s-x');
    close.setAttribute('data-act', 'x');
    close.setAttribute('aria-label', '關閉');
    let selection = prepared === true ? 5 : null;
    let armedAt = selection === null ? 0 : performance.now();
    let pending = false;
    let changed = false;
    let pickedUID = null;
    let loading = loadingCommission && !deferredCommission;
    let awaitingSelection = false;
    let repainted = false;
    let delayedPaint = false;
    const splitArrival = commissionCase === 'split-then-ready';

    const missions = Array.from({ length: 9 }, (_, id) => ({ name: `已交委託 ${id}`, kind: 'quest' }));
    for (const id of linkedCommission ? [] : loadingCommission ? [8] : [5, 6, 7, 8]) missions[id] = null;
    if (loadingCommission) missions[loadingCommissionId] = { name: loadingCommissionName, kind: 'item' };
    if (commissionCache || ['deliver', 'changed', 'failed', 'covered', 'helper-covered', 'unknown'].includes(commissionCase)) {
      missions[5] = { name: donationNames[0], kind: 'item' };
      missions[6] = { name: donationNames[1], kind: 'item' };
      missions[7] = { name: donationNames[2], kind: 'item' };
      missions[8] = { name: 'Reboot戰士之戒', kind: 'item' };
    }
    if (commissionCase === 'excluded') {
      missions[4] = { name: '委託紅裝', kind: 'item' };
      missions[5] = { name: '委託金裝', kind: 'item' };
      missions[6] = { name: '強化卷軸', kind: 'item', consumable: true };
      missions[7] = { name: '活動資金', kind: 'gold' };
      missions[8] = { name: '同款裝備 ×2', kind: 'item', multiple: true };
    }
    if (commissionCase === 'purple') {
      missions[5] = { name: '月靈戟', kind: 'item' };
      missions[6] = { name: '已上鎖的紫裝', kind: 'item' };
    }
    if (variantCommission || commissionCase === 'single-affix') {
      missions[5] = { name: '紫鋼劍', kind: 'item' };
      missions[6] = { name: donationNames[1], kind: 'item' };
    }

    const itemIcon = (item, id) => {
      const img = node('img', '');
      img.alt = '';
      img.src = `data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7#${item?.index ?? id}${changed ? '-changed' : ''}`;
      return img;
    };

    function assembleBoard() {
      const reward = button('領獎勵', () => record('失敗：點擊委託獎勵'));
      reward.setAttribute('data-l', '0');
      board.append(header);
      if (linkedCommission) board.insertAdjacentHTML('beforeend',
        '<svg class="u2q-lines" aria-hidden="true" style="position:absolute;pointer-events:none"></svg>');
      board.append(grid, reward);
    }

    function drawCommissionLinks() {
      const lines = ['s', 'o', 'w', 'f'].map(name => {
        const group = name === 's' ? '<g transform="translate(0 2)">' : '<g>';
        const pathClass = name === 'f' && !loading ? `${name} new` : name;
        return `${group}<path class="${pathClass}" pathLength="1" d="M-1.5 2.3L100 100"/></g>`;
      }).join('');
      board.querySelector('.u2q-lines').innerHTML = lines;
      const offset = loading ? 0 : 4;
      const stamp = `<svg class="u2q-cl" aria-hidden="true"><g transform="translate(${offset} -3)">${lines}</g></svg>`;
      for (const cell of grid.querySelectorAll('.u2q-cell.lit')) cell.insertAdjacentHTML('afterbegin', stamp);
      if (repainted && commissionCase === 'loading-linked-fake') {
        grid.querySelector(`[data-c="${loadingCommissionId}"]`).insertAdjacentHTML('afterbegin', stamp);
      }
      if (repainted && commissionCase === 'loading-linked-lock') {
        const lock = node('i', '', 'lk');
        grid.querySelector(`[data-c="${loadingCommissionId}"] .u2q-own`).append(lock);
        lock.remove();
      }
      if (repainted && commissionCase === 'loading-linked-control') {
        board.querySelector('.u2q-lines').insertAdjacentHTML('beforeend',
          '<foreignObject><button data-act="re">換格</button></foreignObject>');
      }
    }

    function drawCommission(replaceGrid = false) {
      const oldBoard = linkedCommission && board.isConnected ? board : null;
      if (oldBoard) {
        board = board.cloneNode(false);
        header = header.cloneNode(false);
        grid = grid.cloneNode(false);
      }
      const previousChoices = preserveCommissionChoices && selection === 5 && header.querySelector('.u2q-bar.pk');
      const paintGrid = replaceGrid && !oldBoard ? grid.cloneNode(false) : grid;
      paintGrid.replaceChildren();
      if (!previousChoices) header.replaceChildren();
      missions.forEach((mission, id) => {
        const candidates = mission ? pockets.filter(entry => entry.name === mission.name && !entry.locked && entry.tier !== '4') : [];
        if (variantCommission) candidates.sort((a, b) => Number(b.uid === pickedUID) - Number(a.uid === pickedUID) ||
          Number(Boolean(a.affixed)) - Number(Boolean(b.affixed)) ||
          (switchCommissionChoice ? Number(b.tier) - Number(a.tier) : Number(a.tier) - Number(b.tier)));
        const item = candidates[0];
        const cached = commissionCache && !repainted && (!splitArrival || id !== 5);
        const lit = stamped.has(id) || (cached && commissionCase === 'full-then-ready');
        const ready = !lit && !cached && (item || mission?.consumable || mission?.kind === 'gold');
        const armed = ready && selection === id;
        const card = button('', event => {
          if (deferredCommission && id === loadingCommissionId && !lit && selection === null) {
            if (awaitingSelection) return record('失敗：委託確認尚未顯示就再次點擊');
            awaitingSelection = true;
            armedAt = performance.now();
            record('收到委託首點，畫面尚未確認');
            setTimeout(() => {
              if (!panel.isConnected) return;
              if (commissionCase === 'loading-transient-selection') {
                card.classList.add('sel');
                card.classList.remove('sel');
              }
              drawCommission(true);
              record('委託首點後重繪同一組九格');
            }, 420);
            if (commissionCase === 'loading-delayed-ack') setTimeout(() => {
              if (!panel.isConnected) return;
              selection = id;
              drawCommission();
              record('委託確認已顯示再點一次');
            }, 1530);
            return;
          }
          if (loading) {
            if (commissionCase === 'loading-deadline' && !delayedPaint) {
              delayedPaint = true;
              setTimeout(finishLoading, 7500);
            }
            return record(`委託載入中未接受首點（${repainted ? '新格' : '快取格'}）`);
          }
          if (event.target.closest('.re')) return record('失敗：試圖換格');
          if (!ready || mission.multiple || !item || /Reboot/u.test(item.name)) {
            return record(`失敗：點擊禁止的委託格 ${id}`);
          }
          if (selection !== id) {
            armedAt = performance.now();
            selection = id;
            pickedUID = null;
            changed = commissionCase === 'changed';
            record(`開始核對委託格 ${id} ${item.name}`);
          } else if (performance.now() - armedAt <= 350) {
            record('失敗：連點太快');
          } else if (item.tier === '3') {
            record('失敗：試圖上交金裝');
          } else if (item.affixed) {
            confirmation(`要交出去的這件「${item.name}」有詞條。交出去就拿不回來，確定要上交嗎？`);
            record('開啟委託額外確認');
            return;
          } else if (['failed', 'loading-unverified'].includes(commissionCase)) {
            pending = true;
            record(`委託格 ${id} 送出但未蓋章`);
          } else if (changed) {
            record('失敗：交付已更換的候選');
          } else {
            selection = null;
            if (variantCommission && id === 5) record(`委託實際扣除 ${item.uid} 品階 ${item.tier}`);
            if (loadingCommission) record(`委託實際扣除 ${item.uid} 品階 ${item.tier}`);
            stamped.add(id);
            pockets = pockets.filter(entry => entry !== item);
            record(`交付委託格 ${id} ${item.name}`);
          }
          drawCommission();
        }, ['u2q-cell', mission ? `k-${mission.kind}` : 'hid', lit ? 'lit' : '', ready ? 'rdy' : '',
          selection === id ? 'sel' : ''].join(' '));
        card.dataset.c = id;
        card.style.minHeight = '58px';
        if (id === 5 && commissionCase === 'helper-covered') {
          const helper = document.getElementById('tuohuang-farm-controls').getBoundingClientRect();
          Object.assign(card.style, { position: 'fixed', left: `${helper.right - 70}px`,
            top: `${helper.top + 16}px`, width: '100px' });
        }
        if (mission) card.append(node('b', mission.name));
        else card.append(node('span', '?'));
        if (lit) card.append(node('span', '★', 'stp'));
        if (mission?.multiple) card.append(node('em', '2/2', 'cn'));
        if (ready) {
          const art = node('span', '', 'art');
          const img = itemIcon(item, id);
          if (item) {
            const own = node('span', '', `u2q-own u2-tier u2-t${item.tier}`);
            if (repainted && commissionCase === 'loading-metadata-change') own.dataset.tip = 'gear:changed';
            own.append(img);
            art.append(own);
          } else art.append(img);
          card.append(art, node('span', commissionCase === 'unknown' ? '未知按鈕' :
            pending && id === selection ? '處理中' : armed ? '再點一次' : '上交', armed ? 'act go arm' : 'act go'));
        } else if (!lit && mission) card.append(node('span', '換格', 'act re'));
        paintGrid.append(card);
        if (armed && variantCommission && candidates.length > 1) {
          if (previousChoices) {
            for (const control of previousChoices.querySelectorAll('button[data-pick]')) {
              control.classList.toggle('on', control.dataset.pick === item.uid);
            }
            record('委託已更新選中標記並沿用原候選按鈕');
            return;
          }
          const row = node('div', '', 'u2q-bar pk');
          row.append(node('em', '交哪一件'));
          for (const candidate of candidates.slice(0, 9)) {
            const control = button('', () => {
              pickedUID = candidate.uid;
              armedAt = performance.now();
              record(`委託明確選擇 ${candidate.uid} 品階 ${candidate.tier}`);
              if (commissionCase === 'variants-change') candidate.uid = '已替換委託-UID';
              drawCommission();
            }, `u2s-slot u2q-own u2-tier u2-t${candidate.tier}${candidate === item ? ' on' : ''}`);
            control.dataset.pick = candidate.uid;
            control.dataset.tip = `pk:${candidate.index}`;
            control.append(itemIcon(candidate, id));
            if (candidate.affixed) control.append(node('u'));
            row.append(control);
          }
          header.append(row);
        }
      });
      if (oldBoard) {
        assembleBoard();
        oldBoard.replaceWith(board);
        drawCommissionLinks();
      } else if (replaceGrid) {
        grid.replaceWith(paintGrid);
        grid = paintGrid;
      }
    }

    drawCommission();
    assembleBoard();
    panel.append(close, board);
    document.getElementById('app').append(panel);
    if (linkedCommission && commissionCase !== 'loading-linked-only') drawCommissionLinks();
    function finishLoading() {
      if (!panel.isConnected) return;
      if (commissionCase === 'loading-linked-only') {
        loading = false;
        drawCommissionLinks();
        return record('委託只新增連線並沿用九格');
      }
      if (commissionCase === 'loading-no-redraw') {
        loading = false;
        return record('委託載入完成並沿用九格');
      }
      if (commissionCase === 'loading-transient-dialog') {
        const warning = node('div', '確定要上交嗎？');
        warning.setAttribute('role', 'alertdialog');
        modal.append(warning);
        warning.remove();
        record('委託短暫額外對話後移除');
      } else if (commissionCase === 'loading-transient-lock') {
        const owned = grid.querySelector('[data-c="1"] .u2q-own');
        const lock = node('span', '', 'lk');
        owned.append(lock);
        lock.remove();
        record('委託裝備短暫顯示鎖記號');
      } else if (commissionCase === 'loading-transient-choice') {
        const pick = node('button', '候選裝備');
        pick.dataset.pick = '候選-1';
        header.append(pick);
        pick.remove();
        record('委託短暫候選後移除');
      }
      if (linkedCommission) loading = false;
      repainted = true;
      drawCommission(true);
      if (commissionCase !== 'loading-still-busy') loading = false;
      record('委託同板換新九格');
    }
    if (loading) {
      record('委託已繪製快取九格');
      if (commissionCase !== 'loading-deadline') setTimeout(finishLoading, 1800);
    }
    if (commissionCache) {
      if (commissionCase === 'full-then-ready') record('委託快取顯示九格已完成');
      setTimeout(() => {
        repainted = true;
        if (panel.isConnected) drawCommission();
        record('委託快取補齊');
      }, splitArrival || commissionCase === 'empty-then-ready-late' ? 6530 : 3030);
    }
    if (commissionCase === 'wait-error') board.append(node('p', '讀取失敗，稍後重試', 'u2q-wait'));
    if (commissionCase === 'incomplete') grid.lastElementChild.remove();
    if (commissionCase === 'covered-inside') {
      const alert = node('div', '', 'notice');
      alert.setAttribute('role', 'alertdialog');
      alert.style.opacity = '0';
      alert.append(node('p', '確定要上交嗎？', 'notice-msg'));
      panel.append(alert);
    }
    if (commissionCase === 'covered') {
      const overlay = node('div', '遮住委託板的其他視窗');
      overlay.setAttribute('role', 'dialog');
      Object.assign(overlay.style, { position: 'fixed', inset: '0', background: '#0008', zIndex: 20 });
      modal.append(overlay);
    }
  }

  function showCharacter() {
    record('檢查角色背包');
    const panel = node('div', '', 'u2-root u2-scr-char');
    panel.setAttribute('aria-label', '角色');
    panel.setAttribute('role', 'dialog');
    let page = 'stats';
    let sub = 'consumable';
    let all = false;
    let selected;
    function drawCharacter() {
      const header = node('header', '', 'u2-top');
      const close = button('返回', () => panel.remove());
      close.setAttribute('data-act', 'close');
      close.setAttribute('aria-label', '返回');
      const tabs = node('div', '', 'u2c-tabs');
      tabs.append(button('背包', () => { page = 'bag'; drawCharacter(); }));
      header.append(close, tabs);
      panel.replaceChildren(header);
      if (page !== 'bag') return;
      const tabsGear = node('div', '', 'u2c-sub');
      const gearTab = button('裝備', () => { sub = 'equip'; drawCharacter(); }, sub === 'equip' ? 'on' : '');
      gearTab.setAttribute('data-sub', 'equip');
      tabsGear.append(gearTab);
      panel.append(tabsGear);
      if (sub !== 'equip') return;
      const filter = button('全部', () => { all = true; drawCharacter(); });
      const grid = node('div', '', 'u2c-bag');
      grid.setAttribute('data-keep', 'bag');
      if (saleTrial === 'rings' || expandedBag) Object.assign(grid.style, {
        display: 'grid', width: '160px', height: '55px', overflow: 'auto', gridTemplateColumns: 'repeat(8, 20px)',
        gridAutoRows: '20px',
      });
      const items = new Map(pockets.map(item => [item.index, item]));
      for (let index = 0; index < (all ? equipmentCapacity : 1); index += 1) {
        const item = items.get(String(index));
        const classes = ['u2c-cell'];
        if (item) classes.push('u2-tier', `u2-t${item.tier}`);
        if (item === selected && item) classes.push('sel');
        const slot = button('', () => { selected = item; drawCharacter(); }, classes.join(' '));
        slot.setAttribute('data-index', String(saleTrial === 'expanded-invalid' && index === 298 ? equipmentCapacity : index));
        if (item) slot.setAttribute('aria-label', item.name);
        if (item?.locked) {
          const lockIcon = node('span', '', 'lk');
          lockIcon.title = '已上鎖';
          slot.append(lockIcon);
        }
        grid.append(slot);
      }
      panel.append(filter, grid, node('p', `已使用 ${pockets.length} / ${equipmentCapacity} 格`));
      if (!selected) return;
      const detail = node('aside', '', 'u2c-detail');
      const heading = node('div', '', 'u2c-ht');
      heading.append(node('h2', selected.name));
      const lock = button(selected.locked ? '解鎖' : '上鎖', () => {
        if (selected.locked) { record('誤按解鎖'); return; }
        record(`送出上鎖 ${selected.name}`);
        if (rebootCase === 'lock-fails') return;
        const item = selected;
        setTimeout(() => {
          if (saleTrial === 'false-lock') {
            const older = pockets.find(entry => entry !== item && entry.name === item.name && entry.locked);
            [older.index, item.index] = [item.index, older.index];
          } else {
            item.locked = true;
            if (saleTrial === 'reordered') {
              const other = pockets.find(entry => entry !== item && entry.name === item.name);
              [other.index, item.index] = [item.index, other.index];
            }
          }
          record(`確認上鎖 ${item.name}`);
          drawCharacter();
        }, 390);
      });
      lock.setAttribute('data-act', 'lock');
      lock.setAttribute('data-index', selected.index);
      lock.setAttribute('data-on', selected.locked ? '0' : '1');
      detail.append(heading, lock);
      panel.append(detail);
    }
    drawCharacter();
    document.getElementById('app').append(panel);
  }

  function showTalent() {
    const dialog = node('section', '');
    dialog.setAttribute('role', 'dialog');
    dialog.setAttribute('aria-label', '技能天賦');
    const stage = node('div', '', 'u2-stage');
    stage.append(node('h3', '技能天賦' + fixtureJob));
    for (const name of jobCards || ['測試主動技能', '測試被動技能']) {
      const skill = button('', () => {}, 'u2t-sk');
      skill.append(node('span', name, 'lb'));
      stage.append(skill);
    }
    if (!jobCards) {
      const branch = button('', () => {}, 'u2t-nd');
      const label = node('span', '測試分支', 'lb');
      label.append(node('span', '加成', 'u2t-kd'));
      branch.append(label);
      stage.append(branch);
    }
    stage.append(button('返回', () => windows.replaceChildren()));
    dialog.append(stage);
    windows.replaceChildren(dialog);
  }

  function chooseMap(preview = null) {
    if (restTrial && preview === null && campReturnedAt !== null) {
      record(`回營至開啟出發 ${Math.floor(performance.now() - campReturnedAt)} 毫秒`);
      campReturnedAt = null;
    }
    if (difficultyTrial) return chooseCurrentMap(preview !== null);
    const view = node('section', '出發拓荒');
    view.append(button(`難度設定 ${difficulty}`, () => chooseMap(difficulty)));
    if (preview !== null) {
      const dialog = node('aside', '');
      dialog.setAttribute('role', 'dialog');
      dialog.setAttribute('aria-label', '難度設定');
      for (const option of difficulties) {
        dialog.append(button(option, () => {
          record(`預覽難度 ${option}`);
          chooseMap(option);
        }, preview === option ? 'on' : ''));
      }
      dialog.append(button('確定', () => {
        difficulty = preview;
        record(`確認難度 ${difficulty}`);
        chooseMap();
      }));
      view.append(dialog);
    }
    for (const stage of fixtureMaps) {
      view.append(button(`${stage.name} ${stage.area} Lv.${stage.band}`, () => {
        map = stage;
        if (stage.name === '時間神殿') record('選關預覽：時間神殿 時間神殿 建議 Lv.130～150');
        chooseMap();
      }));
    }
    view.append(node('h3', `${map.area} ${map.name} 建議 Lv.${map.band}`));
    view.append(button('出發', () => launch()));
    windows.replaceChildren(view);
  }

  function chooseCurrentMap(open = false) {
    const cap = map.name === difficultyMap ? (round ? 3 : 1) : 4;
    const view = node('section', '出發拓荒', 'u2-root u2-exp');
    view.setAttribute('role', 'dialog');
    view.setAttribute('aria-label', '出發拓荒');
    const diff = button('', () => {
      record(`查看 ${map.name} 的難度`);
      chooseCurrentMap(true);
    }, 'u2-diffbtn');
    diff.setAttribute('aria-label', '難度設定');
    if (difficultyTrial === 'daily-preview' && map === fixtureMaps[0]) diff.style.visibility = 'hidden';
    diff.innerHTML = `<span class="tx"><em>難度設定</em><b>${difficulty}<i>×2.5</i></b></span>`;
    view.append(diff);
    for (const stage of fixtureMaps) {
      const locked = difficultyTrial === 'locked-map' && stage.name === difficultyMap;
      const select = button('', () => {
        record(`${locked ? '誤點鎖定關卡' : '選擇關卡'} ${stage.name}`);
        map = stage;
        if (map.name === difficultyMap && difficulties.indexOf(difficulty) > cap) difficulty = '普通';
        chooseCurrentMap();
      }, `u2-map${stage === map ? ' on' : ''}${locked ? ' off' : ''}`);
      select.innerHTML = `<b>${stage.name}</b><span>${stage.area}</span><i>${locked ? '🔒 通關解鎖' : 'Lv.' + stage.band}</i>`;
      view.append(select);
    }
    if (open) {
      const dialog = node('aside', '', 'u2x-dc');
      dialog.setAttribute('role', 'dialog');
      dialog.setAttribute('aria-label', '難度設定');
      const options = node('div', '', 'u2x-ticks');
      difficulties.forEach((name, rank) => {
        const locked = rank > cap;
        const option = button(name, () => {
          record(`${locked ? '誤點鎖定難度' : '選擇難度'} ${name}`);
          if (!locked) difficulty = name;
          chooseCurrentMap(true);
        }, `${difficulty === name ? 'on' : ''}${locked ? ' lk' : ''}`);
        option.dataset.k = rank;
        options.append(option);
      });
      const ok = button('確定', () => {
        record(`關閉 ${map.name} 的難度`);
        chooseCurrentMap();
      });
      ok.setAttribute('data-ok', '');
      dialog.append(options, ok);
      view.append(dialog);
    }
    const desktop = node('div', '', 'u2-cb u2d-cb');
    const mobile = node('div', '', 'u2x-gobar');
    const narrow = ['narrow', 'narrow-challenge'].includes(departureLayout);
    const challenge = ['challenge', 'narrow-challenge'].includes(departureLayout);
    const caption = challenge ? '挑戰' : '出發';
    const go = button(caption, () => launch(), 'u2-go');
    if (difficultyTrial === 'daily-preview' && map === fixtureMaps[0]) go.disabled = true;
    go.dataset.act = 'go';
    const mobileGo = button(caption, () => {
      if (departureLayout) record('按下窄版出發');
      go.click();
    }, 'u2-go');
    mobileGo.disabled = go.disabled;
    if (departureLayout === 'full') {
      desktop.classList.add('full');
      go.classList.add('u2d-gosm');
    }
    if (departureLayout && departureLayout !== 'full') {
      const row = node('div', '', 'u2d-gorow');
      row.append(departureBoosts(view), go);
      desktop.append(row);
      mobile.append(departureBoosts(view));
      if (departureLayout === 'ambiguous' || challenge) {
        const decoy = button('出發', () => record('誤點其他出發'), 'u2-go');
        decoy.dataset.act = departureLayout === 'ambiguous' ? 'go' : 'preview';
        const container = narrow ? mobile : row;
        container.append(decoy);
      }
    } else desktop.append(go);
    if (departureLayout === 'disabled') go.setAttribute('aria-disabled', 'true');
    desktop.hidden = narrow || departureLayout === 'hidden';
    mobile.hidden = Boolean(departureLayout && !narrow && departureLayout !== 'both');
    mobile.append(mobileGo);
    view.append(desktop, mobile);
    windows.replaceChildren(view);
  }

  function departureBoosts(expedition) {
    const boosts = node('div', '', 'u2x-bt');
    const open = () => {
      const layer = node('div', '', 'u2x-diff');
      const dialog = node('aside', '', 'u2-card u2x-btc');
      dialog.setAttribute('role', 'dialog');
      dialog.setAttribute('aria-label', '換戰鬥道具');
      dialog.append(button('關閉', () => layer.remove()));
      layer.append(dialog);
      expedition.append(layer);
    };
    for (const [index, name] of ['巴洛古 ×4', '母艦 ×3'].entries()) {
      const select = button(name, open);
      select.type = 'button';
      select.dataset.bt = index;
      boosts.append(select);
    }
    return boosts;
  }

  function cards(title, options, onTake, removals = 0, rerolls = 0, removing = false, onReroll) {
    const layer = node('section', '', 'modal-layer ic-dim');
    const box = node('article', '', 'ic-win');
    const row = node('section', '', 'ic-row');
    const reveals = [];
    const lateLevels = [];
    const lateTags = [];
    for (const [name, tag = '', text = '', revealDelay = 0,
      level = tag === '天賦' ? '啟用 Lv. 1' : tag === '已啟用・升級' ? 'Lv. 1 → 2' : '', levelDelay = 0, tagDelay = 0, extras] of options) {
      const control = button('', () => {
        if (reveals.some(animation => animation.playState !== 'finished')) record('牌面尚未完整就選卡');
        if (lateLevels.some(bar => !bar.textContent)) record('天賦底欄尚未顯示就選卡');
        if (lateTags.some(badge => badge.hidden)) record('天賦標籤尚未顯示就選卡');
        record(`${removing ? '移除' : '選擇'} ${name}`);
        if (removing) {
          if (openingOrder && title === '選一個起手技能') {
            return cards(title, [['致命暗殺'], ['煙幕彈']], onTake, removals - 1, rerolls);
          }
          if (missingOpening && title === '選一個起手技能') {
            const next = missingOpening === 'reroll' ? [['瞬步連擊'], ['致命暗殺']] : [['迴旋斬'], ['瞬步連擊']];
            return cards(title, next, onTake, removals - 1, rerolls);
          }
          const next = name === '落葉斬' ? [['楓幣炸彈'], ['瞬步連擊']] : [['瞬步連擊'], ['致命暗殺']];
          return cards(title, next, onTake, removals - 1, rerolls);
        }
        control.classList.add('chosen');
        modal.replaceChildren();
        onTake(name);
      }, tag === '天賦' || tag === '已啟用・升級' ? 'ic-card talent' : 'ic-card');
      const badge = node('div', tag, 'ic-tag');
      if (tagDelay) {
        badge.hidden = true;
        lateTags.push(badge);
        setTimeout(() => {
          if (!badge.isConnected) return;
          badge.hidden = false;
          record(`標籤顯示 ${name} ${tag}`);
        }, tagDelay);
      }
      control.append(node('div', name, 'ic-name'), node('div', text, 'ic-text'), badge);
      if (level) {
        const bar = node('div', '', 'ic-bar');
        const value = node('span', levelDelay ? '' : level, 'ic-bar-t');
        bar.append(value);
        control.append(bar);
        if (levelDelay) {
          lateLevels.push(value);
          setTimeout(() => {
            if (!value.isConnected) return;
            value.textContent = level;
            record(`底欄顯示 ${name} ${level}`);
          }, levelDelay);
        }
      }
      if (extras?.tier !== undefined) control.dataset.tier = extras.tier;
      if (extras?.change) {
        const [stat, before, arrow, after] = extras.change;
        const changes = node('ol', '', 'ic-chg');
        const change = node('li', '');
        const next = node('em', extras.changeDelay ? '' : after);
        change.append(node('b', stat), node('span', before), node('i', arrow), next);
        changes.append(change);
        control.append(changes);
        if (extras.changeDelay) setTimeout(() => {
          if (!control.isConnected) return;
          next.textContent = after;
          record('冷卻前後值已顯示');
        }, extras.changeDelay);
      }
      row.append(control);
      if (revealDelay) reveals.push(control.animate([{ opacity: 0 }, { opacity: 1 }],
        { duration: 200, delay: revealDelay, fill: 'backwards' }));
    }
    if (title.startsWith('BUFF 寶箱')) {
      const skip = button('放棄（都不要）', () => {
        record('放棄寶箱道具');
        modal.replaceChildren();
        onTake();
      }, 'ic-btn remove');
      box.append(node('h3', title, 'ic-title'), row, skip);
      layer.append(box);
      modal.replaceChildren(layer);
      return;
    }
    const remove = button(removing ? '取消移除' : `移除一張（剩 ${removals}）`,
      () => {
        if (removing && (talentActivation || onReroll)) record('取消移除');
        cards(title, options, onTake, removals, rerolls, !removing, onReroll);
      }, `ic-btn remove${removing ? ' on' : ''}`);
    remove.disabled = removals === 0;
    const reroll = button(`重抽（剩 ${rerolls}）`, () => {
      record('重抽');
      if (onReroll) return onReroll(--rerolls, reroll);
      if (openingOrder && title === '選一個起手技能') {
        const next = rerolls === 1 && openingOrder === 'first' ? [['迴旋斬'], ['致命暗殺']] : [['致命暗殺'], ['煙幕彈']];
        return cards(title, next, onTake, removals, rerolls - 1);
      }
      cards(title, title === '選一個起手技能' ? [['迴旋斬']] : [['快速舞斬']], onTake, removals, rerolls - 1);
    }, 'ic-btn reroll');
    reroll.disabled = rerolls === 0 || Boolean(onReroll && removing);
    box.append(node('h3', title, 'ic-title'), row, remove, reroll);
    const current = openingOrder && title === '選一個起手技能' && modal.querySelector('.ic-win');
    if (current) {
      // 遊戲會保留同一個起手選卡視窗，重抽後也可能出現相同牌面。
      current.replaceChildren(...box.children);
      return;
    }
    layer.append(box);
    modal.replaceChildren(layer);
  }

  function showRepeatedCards(mode, group = 1) {
    const layer = node('section', '', 'modal-layer ic-dim');
    const box = node('article', '', 'ic-win');
    const row = node('section', '', 'ic-row');
    const heading = node('h3', '本局等級提升！', 'ic-title');
    const name = mode === 'manual' ? '未設定技能' : '迴旋斬';
    let clicked = false;
    function renderCard(reveal = false) {
      const card = button('', event => {
        if (clicked) return record(`重複點擊第 ${group} 組相同牌`);
        if (reveal && animation.playState !== 'finished') return record('牌面尚未完整就選卡');
        if (mode === 'rejected' && group === 2 && !event.isTrusted) return record('誤自動點擊未確認的第二組牌');
        clicked = true;
        if (mode === 'rejected' && group === 1) {
          record('第一組自動選牌未被接受，整窗重建同一組牌');
          return setTimeout(() => showRepeatedCards(mode, 2), 160);
        }

        card.classList.add('chosen');
        record(`選擇第 ${group} 組相同牌${event.isTrusted ? '（手動）' : '（自動）'}`);
        if (group === 2) {
          return setTimeout(() => {
            modal.replaceChildren();
            setTimeout(end, 500);
          }, 160);
        }
        if (mode === 'manual') return setTimeout(() => showRepeatedCards(mode, 2), 160);

        const transition = node('section', '載入畫面');
        transition.setAttribute('role', 'dialog');
        setTimeout(() => modal.replaceChildren(transition), 160);
        setTimeout(() => {
          renderCard();
          modal.replaceChildren(layer);
          record('原牌窗重繪後顯示同一組牌');
        }, 630);
        setTimeout(() => showRepeatedCards(mode, 2), 1460);
      }, 'ic-card');
      card.append(node('div', name, 'ic-name'));
      const animation = reveal ? card.animate([{ opacity: 0 }, { opacity: 1 }],
        { duration: 200, delay: 300, fill: 'backwards' }) : null;
      row.replaceChildren(card);
    }

    box.append(heading, row);
    layer.append(box);
    modal.replaceChildren(layer);
    renderCard(true);
    record(`顯示第 ${group} 組相同牌`);
  }

  function castSlot(skillBar, name, mode = '', ignoreClick = false) {
    const slot = node('div', '', `ih-slot tog${mode ? ` ${mode}` : ''}`);
    const icon = Object.assign(node('img', '', 'ih-ico'), { alt: name, width: 20, height: 20 });
    const mask = node('i', '', 'ih-cd');
    mask.style.transform = 'scaleY(0)';
    const cooldown = node('span', '', 'ih-cdt');
    slot.addEventListener('click', () => {
      if (ignoreClick) {
        slot.classList.toggle('unrelated');
        return record(`${name} 未收到切換回饋`);
      }
      const next = slot.classList.contains('off') ? '站定才放' : slot.classList.contains('mv') ? '關閉' : '移動中也放';
      slot.classList.toggle('off', next === '關閉');
      slot.classList.toggle('mv', next === '移動中也放');
      record(`${name} ${next}`);
    });
    slot.append(icon, mask, cooldown);
    skillBar.append(slot);
    return { slot, mask, cooldown };
  }

  function pendingTalentCards(scenario) {
    const hit = scenario === 'pending-talent';
    const title = '本局等級提升！Lv. 7';
    const shield = ['反射之盾', '藍色強化', '', 0, 'Lv. 8 → 9'];
    const combo = ['鬥氣爆發', '天賦', '', 0, '啟用 Lv. 10'];
    const other = ['戰意喪失', '已啟用・升級', '', 0, 'Lv. 3 → 4'];
    const skillBar = node('div', '', 'ih-skills');
    battle.append(skillBar);
    let tip;
    let pending = true;
    const showTip = name => {
      tip?.remove();
      tip = node('div', '', 'ih-tip');
      const header = node('div', '', 'hd');
      header.append(node('b', name === '進階鬥氣' ? `${name} Lv.10` : name));
      tip.append(header);
      if (name === '進階鬥氣') {
        const lines = [['天賦', '戰意喪失', 'ln']];
        if (pending) lines.push(['待抽', '鬥氣爆發（營地已學，這一局抽到天賦卡才生效）', 'ln wait']);
        for (const [label, value, classes] of lines) {
          const row = node('div', '', classes);
          row.append(node('span', label), node('span', value));
          tip.append(row);
        }
      }
      battle.append(tip);
    };
    for (const name of ['進階鬥氣', '聲勢']) {
      const { slot } = castSlot(skillBar, name);
      slot.addEventListener('pointerenter', () => showTip(name));
      slot.addEventListener('pointerleave', () => tip?.remove());
    }
    showTip('聲勢');
    const onTake = name => {
      if (name === combo[0]) pending = false;
      cards(title, [shield],
        () => record('完成待抽天賦回放'), 0, hit ? 2 : 0);
    };
    const hand = scenario === 'pending-talent-unknown' ? [shield] : [other, shield];
    cards(title, hand, onTake, 2, 2, scenario === 'pending-talent-exhausted', (left, reroll) => {
      if (hit && left === 0) return cards(title, [shield, combo], onTake, 2, 0);
      // 遊戲可在同一牌窗重抽到同一手，此時剩餘次數是唯一變化。
      reroll.textContent = `重抽（剩 ${left}）`;
      reroll.disabled = hit || left === 0;
      if (hit) setTimeout(() => {
        record('重抽已恢復');
        reroll.disabled = false;
      }, 3200);
    });
    const reroll = modal.querySelector('.ic-btn.reroll');
    if (scenario === 'pending-talent-no-reroll') {
      reroll.remove();
    } else if (scenario === 'pending-talent-manual') {
      reroll.disabled = true;
      setTimeout(() => record('持續等待重抽'), 3200);
    } else if (scenario === 'pending-talent-blocked' || scenario === 'pending-talent-unknown') {
      if (scenario === 'pending-talent-blocked') reroll.disabled = true;
      else reroll.textContent = '載入中';
      setTimeout(() => {
        record('顯示重抽剩 0');
        reroll.textContent = '重抽（剩 0）';
        reroll.disabled = true;
      }, 3200);
    }
  }

  function prioritizedLevelCards() {
    const usual = ['一般首選', '藍色強化'];
    const red = ['紅牌', '', '', 0, '', 0, 0, { tier: 4 }];
    const orange = ['橙牌', '金色強化'];
    const activation = ['新啟用被動', '被動', '', 0, '啟用 Lv. 15'];
    const purple = ['紫牌', '紫色強化'];
    const lower = ['縮短冷卻', '藍色強化', '', 0, '', 0, 0,
      { change: ['冷卻', '5秒', '→', '4.6 秒'], changeDelay: 1050 }];
    const higher = ['冷卻增加', '藍色強化', '', 0, '', 0, 0, { change: ['冷卻', '5秒', '→', '6 秒'] }];
    const added = ['新增冷卻', '藍色強化', '', 0, '', 0, 0, { change: ['冷卻', '', '新增', '3 秒'] }];
    const description = ['普通冷卻敘述', '藍色強化', '冷卻 5秒，技能描述提到啟用 Lv. 12'];
    const third = ['第三技能', '強化・新技能', '', 0, 'Lv. 1'];
    const fourth = ['第四技能', '強化・新技能', '', 0, 'Lv. 1'];
    const hands = [
      [red, third, fourth], [red, fourth], [usual, red, orange, activation], [usual, orange, activation, purple],
      [usual, purple, activation], [usual, purple, ['冷卻百分比', '藍色強化', '冷卻時間 −8%']],
      [usual, higher, added, lower], [usual, higher, added, description],
    ];
    const next = index => cards(index === 3 ? '選擇強化技能' : '本局等級提升！Lv. 7', hands[index], () => {
      if (index + 1 < hands.length) next(index + 1);
      else record('完成六段排序回放');
    }, 2, 2);
    next(0);
  }

  function showJobCards() {
    const skill = name => [name, '強化・新技能', '', 0, 'Lv. 1'];
    const talent = name => [name, '天賦', '', 0, '啟用 Lv. 1'];
    const hands = [jobCards.map(skill)];
    if (fixtureJob === '暗影神偷') {
      hands.push([skill('致命暗殺'), skill('楓幣炸彈')], [talent('金幣飛彈流派'), talent('神偷流派')],
        [talent('爆破藝術'), talent('震盪爆')]);
    } else if (fixtureJob === '拳霸') {
      hands.push([talent('旋風連殺'), skill('元氣彈')]);
    } else if (fixtureJob === '箭神') {
      hands.push([skill('鳳凰'), talent('疾風流派')], [talent('追魂箭'), talent('極速風暴')],
        [skill('箭雨'), skill('鳳凰')], [skill('箭雨'), talent('獵鷹之眼流派')], [talent('雙生鳳凰'), talent('弱點標記')]);
    } else if (fixtureJob === '夜使者') {
      hands.push([skill('影分身'), talent('追星流派')], [talent('追蹤'), talent('鎖定')],
        [skill('風魔手裏劍'), skill('影分身')], [skill('風魔手裏劍'), talent('守影流派')], [skill('風魔手裏劍'), talent('替身')]);
    }
    let level = 7;
    function next(chosen) {
      if (fixtureJob === '拳霸' && level === 9) {
        if (chosen === '元氣彈') hands.push([talent('旋風連殺'), talent('巨彈碾壓')]);
        else hands.push([skill('元氣彈'), talent('颱風眼')], [skill('鬥神降臨'), skill('元氣彈')],
          [talent('巨彈碾壓'), talent('彈躍氣彈')]);
      }
      if (hands.length) cards(`本局等級提升！Lv. ${level++}`, hands.shift(), next);
      else if (level > 8) record('完成配法選卡回放');
    }
    next();
  }

  function launch(reloading = false) {
    round += 1;
    hidePlayer = fixtureOptions.has('zoom-hide-on-entry');
    extraWhiteDot = null;
    fixturePhase = 'fight';
    if (!reloading) record(`出發 ${difficulty} ${map.name}`);
    windows.replaceChildren();
    battle = node('div', '', 'ih');
    const mini = node('div', '', 'ix-mini');
    if (autoResumeTrial) mini.style.pointerEvents = 'none';
    const canvas = document.createElement('canvas');
    canvas.width = 168;
    canvas.height = 132;
    if (nativeMini) sizeNativeMinimap(canvas, mini);
    if (terraceTrial) {
      canvas.width = 297;
      canvas.height = 233;
      canvas.style.width = '238px';
      canvas.style.height = '187px';
    }
    if (iceNative) {
      canvas.width = 165;
      canvas.height = 130;
      canvas.style.width = '132px';
      canvas.style.height = '104px';
    }
    if (nestTrial) {
      canvas.width *= 2;
      canvas.height *= 2;
      canvas.style.width = '168px';
      canvas.style.height = '132px';
    }
    aqua = !autoResumeTrial && aquaTrial && map.name === '水世界' ? {} : null;
    temple = !autoResumeTrial && map.name === '時間神殿' ? {} : null;
    if (templeNative && temple) {
      temple.zoom = 1;
      sizeNativeMinimap(canvas, mini, temple.zoom, false);
      battle.append(node('div', '', 'ix-minibar'));
    } else if (temple) {
      const width = Math.round(132 * templeZoom);
      const height = Math.round(104 * templeZoom);
      canvas.width = width * templeDpr;
      canvas.height = height * templeDpr;
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
    }
    if (aqua) {
      canvas.width = aquaCanvas.width * aquaPixelRatio;
      canvas.height = aquaCanvas.height * aquaPixelRatio;
      canvas.style.width = `${aquaCanvas.width}px`;
      canvas.style.height = `${aquaCanvas.height}px`;
    }
    const scene = document.createElement('canvas');
    scene.id = heroCastTrial && heroCastTrial !== 'no-frame' ? 'cv' : 'gl';
    if (heroCastTrial === 'no-frame' || fixtureOptions.has('no-scene-capture')) scene.captureStream = undefined;
    scene.width = 768;
    scene.height = 640;
    mini.append(canvas);
    battle.append(scene, mini);
    if (nativeMini) {
      const bar = node('div', '', 'ix-minibar');
      Object.assign(bar.style, { position: 'relative', zIndex: 1 });
      const potionIcon = button('藥水圖示', () => potionIcon.classList.toggle('on'), 'on');
      potionIcon.dataset.mk = 'potion';
      const zoom = button('切換小地圖放大並聚集白點', () => {
        const control = document.querySelector('.fixture-battle-controls');
        control.dataset.directionsAtZoom = control.dataset.directions ?? '';
        control.dataset.pressesAtZoom = control.dataset.directionPresses;
        nativeZoom = nativeZoom === 1 ? 3.3 : 1;
        sizeNativeMinimap(canvas, mini);
        extraWhiteDot = { x: position.x + (nativeMini === 'separate' ? 0.032 : 0.009), y: position.y };
        draw();
      });
      zoom.dataset.mz = '1';
      bar.append(zoom, potionIcon);
      battle.prepend(bar);
    }
    if (presetMinimap) addPresetMinimap(battle, canvas, mini);
    if (autoResumeTrial) {
      if (fixtureOptions.has('start-map') && !iceRegression && !terraceTrial) {
        const announcement = node('div', '', 'ix-ann');
        const intro = node('div', '', 'ix-ann-in intro');
        const title = node('b', '');
        title.append(node('span', map.name));
        intro.append(title);
        announcement.append(intro);
        battle.append(announcement);
      }
      const inputCanvas = document.createElement('canvas');
      inputCanvas.id = 'cv';
      inputCanvas.width = scene.width;
      inputCanvas.height = scene.height;
      battle.style.position = 'relative';
      Object.assign(inputCanvas.style, { position: 'absolute', top: '0', left: '0',
        opacity: autoResumeTrial === 'fallback' ? '1' : '0' });
      if (autoResumeTrial === 'fallback') scene.style.visibility = 'hidden';
      battle.append(inputCanvas);
    }
    hud.replaceChildren(battle);
    if (jobCards) {
      const status = node('div', '', 'oh-status');
      status.append(node('div', fixtureJob, 'jb'));
      hud.append(status);
    }
    position = { x: startPlayerX, y: startPlayerY };
    chest = null;
    gear = null;
    magnet = null;
    potion = null;
    nest = null;
    nestOnlyUntil = 0;
    nestLootAt = 0;
    warning = null;
    pickupChaseAt = 0;
    pickupCrossedBand = false;
    sawMagnet = false;
    openingQuietAt = 0;
    spawned = false;
    movedBeforeDrops = false;
    crossedPatrol = false;
    exceededPickupRange = false;
    standingPickups = 0;
    lastStandingPickupAt = 0;
    standingStops = 0;
    pickupCorridor = pickupCorridorTrial && round === 2 ? { stage: 'outbound' } : null;
    keys.clear();
    if (jobCards) {
      showJobCards();
      draw();
      return;
    }
    if (levelCardTrial) {
      if (levelCardTrial === 'six-step') {
        prioritizedLevelCards();
        draw();
        return;
      }
      if (levelCardTrial.startsWith('pending-talent')) {
        pendingTalentCards(levelCardTrial);
        draw();
        return;
      }
      const waitCard = ['反射之盾', '紅色強化', '', 700, 'Lv. 2 → 3', 625];
      const openingHands = new Map([
        ['opening', [
          [waitCard, ['聲勢', '強化 · 新技能', '', 649, 'Lv. 1'], ['振奮', '強化 · 新技能', '', 626, 'Lv. 1']],
          [waitCard, ['聲勢', '藍色強化', '', 0, 'Lv. 1 → 2'], ['振奮', '強化．新技能']],
          [waitCard, ['聲勢', '藍色強化', '', 0, 'Lv. 1 → 2'], ['振奮', '藍色強化', '', 0, 'Lv. 1 → 2']],
        ]],
        ['activation', [
          [waitCard, ['戰意喪失', '天賦', '', 649, '啟用Lv. 10', 0, 1450], ['振奮', '強化 · 新技能', '', 626, 'Lv. 1']],
          [['反射之盾', '紅色強化', '', 0, 'Lv. 2 → 3'], ['戰意喪失', '已啟用・升級', '', 0, 'Lv. 10 → 11'],
            ['振奮', '強化．新技能', '', 0, 'Lv. 12', 0, 1050]],
          [waitCard, ['戰意喪失', '已啟用・升級', '', 0, 'Lv. 10 → 11'], ['振奮', '藍色強化', '', 0, 'Lv. 12 → 13']],
        ]],
      ]);
      const hands = openingHands.get(levelCardTrial) ?? [
        [waitCard, ['次要技能', '藍色強化', '', 0, 'Lv. 4 → 5'], ['欄位未回傳的天賦', '天賦', '', 0, '']],
        [['補血', '', '敘述包含 Lv. 3', 0, '道具'], ['戰技甲', '', '', 0, 'Lv. 1'],
          ['戰技乙', '藍色強化', '', 0, 'Ｌｖ．１２ → １３（滿）'], ['不可點戰技', '', '', 0, 'Lv. 2'], ['等級空白', '天賦', '', 0, '']],
      ];
      const next = hand => {
        cards('本局等級提升！Lv. 7', hands[hand], () => {
          if (hand + 1 < hands.length) next(hand + 1);
          else record(hands.length === 3 ? '完成三手一般升級' : '完成連續兩手一般升級');
        }, 2, 2);
        for (const card of modal.querySelectorAll('.ic-card')) {
          const name = card.querySelector('.ic-name').textContent;
          if (name === '不可點戰技') card.disabled = true;
          if (name === '等級空白') card.append(node('span', '', 'ic-bar-t'));
        }
        const decoration = node('div', '額外提示', 'fixture-decoration');
        modal.append(decoration);
        decoration.animate([{ opacity: 0.2 }, { opacity: 1 }], { duration: 18000 });
      };
      next(0);
      draw();
      return;
    }
    if (castTrial || heroCastTrial) {
      const name = fixtureJob === '英雄' ? '究極突刺' : fixtureOptions.get('cast-skill') || '瞬步連擊';
      const skillBar = node('div', '', 'ih-skills');
      const mode = castTrial === 'off' ? 'off' : castTrial === 'moving' ? 'mv' : '';
      const { slot, mask, cooldown } = castSlot(skillBar, name, mode, castTrial === 'no-feedback');
      if (castTrial === 'no-feedback' && fixtureOptions.has('late-upgrade')) {
        slot.addEventListener('click', () => setTimeout(() => {
          cards('本局等級提升！Lv. 2', [['致命暗殺'], ['影舞流派'], ['楓幣炸彈']], () => {});
        }, 2400), { once: true });
      }
      battle.append(skillBar);
      gear = { x: 0.69, y: 0.50 };
      castPractice = { name, slot, mask, cooldown, firstWalkAt: 0, contactAt: 0, quietAt: 0, nextCast: 0,
        hasTarget: false, finished: false };
      if (heroCastTrial) {
        gear.x = fixtureOptions.has('hero-near') ? 0.549 : 0.675;
        Object.assign(castPractice, { stage: '去程', startedAt: performance.now(), attempts: 0, casts: 0 });
        if (heroCastTrial === 'priority') {
          const stats = node('div', '', 'ih-st');
          const row = node('div', '', 'gr');
          const bar = node('div', '', 'g');
          healthFill = node('i', '', 'f');
          healthFill.style.transform = 'translateX(-10%)';
          bar.append(healthFill);
          row.append(bar);
          stats.append(row);
          battle.append(stats);
        }
      }
      draw();
      return;
    }
    if (movingCastCards) {
      const skillBar = node('div', '', 'ih-skills');
      battle.append(skillBar);
      const opener = movingCastCards === 'opening' ? '瞬步連擊' : '致命暗殺';
      const next = movingCastCards === 'opening' ? '致命暗殺' : '瞬步連擊';
      cards('選一個起手技能', [[opener]], () => {
        castSlot(skillBar, opener);
        cards('本局等級提升！Lv. 2', [[next]], () => {
          castSlot(skillBar, next);
          const queued = button('1', () => {
            queued.remove();
            record('打開後續升級卡');
            setTimeout(end, 500);
          }, 'ih-pause ih-lvup');
          queued.setAttribute('aria-label', '選升級卡');
          battle.append(queued);
        });
      });
      draw();
      return;
    }
    if (autoResumeTrial && !saleTrial) {
      if (!reloading && autoResumeTrial !== 'hud') {
        cards('選一個起手技能', [['迴旋斬']], () => { fixturePhase = 'fight'; saveFixture(); });
        fixturePhase = 'opening';
        saveFixture();
        if (presetTrial === 'late-cards') {
          const opening = modal.querySelector('button.ic-card');
          opening.disabled = true;
          setTimeout(() => { opening.disabled = false; }, 6450);
        }
      }
      draw();
      return;
    }
    if (temple) {
      launchTemple();
      draw();
      return;
    }
    if (noPickupTrial) {
      launchNoPickup();
      draw();
      return;
    }
    if (aqua) {
      launchAqua();
      draw();
      return;
    }
    if (nestTrial) {
      const begin = () => { openingQuietAt = performance.now(); };
      if (nestTrial === 'resume') begin();
      else cards('選一個起手技能', [[fixtureJob === '英雄' ? '進階鬥氣' : '迴旋斬']], begin);
      draw();
      return;
    }
    if (['auto', 'manual', 'rejected'].includes(repeatedCards)) {
      showRepeatedCards(repeatedCards);
      draw();
      return;
    }
    if (repeatedCards === 'availability') {
      cards('本局等級提升！', [['迴旋斬'], ['未設定技能']], () => setTimeout(end, 500));
      const openingCard = modal.querySelector('button.ic-card');
      openingCard.disabled = true;
      setTimeout(() => {
        openingCard.disabled = false;
        record('同一牌窗的迴旋斬恢復可選');
      }, 1700);
      draw();
      return;
    }
    if (hudOnly !== null) {
      record('直接顯示戰鬥 HUD，沒有起手視窗');
      if (hudOnly === 'stored') {
        const queued = button('1', () => {
          record('起手視窗未出現，仍成功打開存卡');
          queued.remove();
          cards('本局等級提升！', [['迴旋斬']], () => {});
        }, 'ih-pause ih-lvup');
        queued.setAttribute('aria-label', '選升級卡');
        battle.prepend(queued);
      }
      if (hudOnly === 'chest') {
        const layer = node('section', '', 'modal-layer');
        layer.append(button('開啟寶箱', () => {
          record('起手視窗未出現，仍成功打開寶箱');
          cards('BUFF 寶箱：選一個（整局有效）', rewardPool[0], () => {});
        }));
        modal.replaceChildren(layer);
      }
      draw();
      setTimeout(end, 10200);
      return;
    }
    if (potionTrial) {
      const stats = node('div', '', 'ih-st');
      const healthRow = node('div', '', 'gr');
      const bar = node('div', '', 'g');
      healthFill = node('i', '', 'f');
      healthFill.style.transform = 'translateX(-29%)';
      bar.append(healthFill);
      healthRow.append(bar, node('div', '', 'num'));
      stats.append(healthRow);
      battle.append(stats);
      cards('選一個起手技能', [['迴旋斬']], () => {
        openingQuietAt = performance.now();
        potion = pickupRouteTrial ? { x: 0.447, y: 0.5 } : { x: 0.477, y: 0.51 };
        if (warningTrial === 'pickup') warning = { ...position, rx: 102, ry: 70 };
        record('血量 71%，地上出現藥水');
      });
      draw();
      return;
    }
    if (modernCards) {
      if (modernCards === 'opening') {
        cards('選一個起手技能', [['煙幕彈'], ['飛刀斬'], ['隱身術'], ['迴旋斬']], () => {}, 1, 2);
        const fourth = modal.querySelectorAll('button.ic-card')[3];
        const name = fourth.querySelector('.ic-name');
        fourth.disabled = name.hidden = true;
        setTimeout(() => {
          if (!fourth.isConnected) return;
          fourth.disabled = name.hidden = false;
          record('第四張牌可選');
        }, 1250);
      } else {
        const queued = button('', () => {
          queued.remove();
          record('打開累積選卡');
          cards('本局等級提升！Lv. 2', [['迴旋斬', '藍色強化', '', 0, 'Lv. 1 → 2']], () => {
            const box = modernCards === 'stored';
            const reward = box ? [['低品質強化', '藍色強化'], ['最高品質強化', '紅色強化']] :
              [['祝福加持'], ['瞬步連擊']];
            cards(box ? '技能升級寶箱：選一招升級' : '戰鬥命令：選一招升級', reward, () => record('已完成累積選卡'));
            if (!box) for (const card of modal.querySelectorAll('button.ic-card')) card.dataset.tier = '0';
          });
        }, 'ih-pause ih-lvup');
        queued.setAttribute('aria-label', '選升級卡');
        queued.append(node('i', modernCards === 'stored' ? '99+' : '2', 'ih-lvup-n'));
        battle.append(queued);
      }
      draw();
      return;
    }
    if (openingOrder) {
      const levelThree = () => cards('本局等級提升！Lv. 3', [['落葉斬'], ['輪斬流派', '紅色強化']], end, 1, 1);
      const levelTwo = () => cards('本局等級提升！Lv. 2', [['落葉斬'], ['迴旋斬'], ['致命暗殺']], levelThree, 1, 1);
      cards('選一個起手技能', [['迴旋斬'], ['致命暗殺'], ['落葉斬', '', '', 450]], levelTwo, 2, 2);
      draw();
      return;
    }
    if (talentActivation) {
      const title = '本局等級提升！';
      const blue = ['進階鬥氣', '藍色強化', '', 0, 'Lv. 6 → 7'];
      const newSkill = ['究極突刺', '強化・新技能', '測試說明包含「天賦」與「啟用 Lv. 1」。', 0, 'Lv. 1'];
      const queued = button('2', () => {
        queued.remove();
        const later = talentActivation === 'opening'
          ? [['反射之盾', '強化・新技能', '', 0, 'Lv. 1'], ['其他天賦', '天賦']]
          : [['戰意喪失', '已啟用・升級'], blue, newSkill];
        const lateTag = talentActivation === 'late-tag';
        const activation = ['戰意喪失', '天賦', '', 0, '啟用 Lv. 1', lateTag ? 0 : 1100, lateTag ? 1100 : 0];
        cards(title, [activation, blue, newSkill],
          () => cards(title, later, () => setTimeout(end, 500), 1, 1),
          1, 1, talentActivation === 'removing');
      }, 'ih-pause ih-lvup');
      queued.setAttribute('aria-label', '選升級卡');
      battle.append(queued);
      draw();
      return;
    }
    if (openingPair) {
      const skillBar = node('div', '', 'ih-skills');
      const pendingTalents = new Map([['楓幣炸彈', ['震盪爆']], ['致命暗殺', ['隱身強襲', '虛決流派', '血刃']]]);
      battle.append(skillBar);
      function addSkill(name, toggle) {
        const slot = node('div', '', toggle ? 'ih-slot tog' : 'ih-slot');
        const icon = node('img', '', 'ih-ico');
        icon.alt = name;
        icon.width = 20;
        icon.height = 20;
        slot.append(icon);
        if (toggle) slot.addEventListener('click', toggle);
        if (upgradeTrial) {
          slot.addEventListener('pointerenter', () => {
            const tip = node('div', '', 'ih-tip');
            const title = node('div', '', 'hd');
            title.append(node('b', name));
            tip.append(title);
            const waiting = pendingTalents.get(name);
            if (waiting?.length) {
              const pending = node('div', '', 'ln wait');
              pending.append(node('i', '待抽'), node('span', `${waiting.join('、')}（營地已學，這一局抽到天賦卡才生效）`));
              tip.append(pending);
            }
            battle.append(tip);
          });
          slot.addEventListener('pointerleave', () => battle.querySelector('.ih-tip')?.remove());
        }
        skillBar.append(slot);
        return slot;
      }
      let castMode = openingPair === 'off' ? 2 : openingPair === 'moving' ? 1 : 0;
      cards('選一個起手技能', [['致命暗殺'], ['楓幣炸彈'], ['迴旋斬']], () => {
        addSkill('楓幣炸彈');
        cards('本局等級提升！Lv. 2', [['楓幣炸彈'], ['輪斬流派', '紅色強化'], ['致命暗殺']], () => {
          addSkill('煙幕彈', () => record('切換了其他技能'));
          const slot = addSkill('致命暗殺', () => {
            castMode = (castMode + 1) % 3;
            drawCastMode();
            record(`致命暗殺 ${['站定才放', '移動中也放', '關閉'][castMode]}`);
          });
          function drawCastMode() {
            slot.classList.toggle('mv', castMode === 1);
            slot.classList.toggle('off', castMode === 2);
          }
          drawCastMode();
          if (upgradeTrial) {
            const other = ['輪斬流派', '紅色強化'];
            const offers = [
              [other, ['隱身強襲', '天賦'], ['震盪爆', '天賦']],
              [['震盪爆', '已啟用・升級'], other, ['隱身強襲', '天賦']],
              [['虛決流派', '天賦'], other],
              [other, ['血刃', '天賦']],
              [['震盪爆', '已啟用・升級'], other],
            ];
            const next = () => {
              if (!offers.length) {
                return cards('技能升級寶箱：選一招升級', [['致命暗殺', '綠色強化'], ['楓幣炸彈', '藍色強化', '', 380]],
                  () => setTimeout(end, 500));
              }
              const queued = button(String(offers.length), () => {
                queued.remove();
                record('打開存著的升級卡');
                cards('本局等級提升！', offers.shift(), name => {
                  for (const waiting of pendingTalents.values()) {
                    const index = waiting.indexOf(name);
                    if (index >= 0) waiting.splice(index, 1);
                  }
                  next();
                });
              }, 'ih-pause ih-lvup');
              queued.setAttribute('aria-label', '選升級卡');
              battle.append(queued);
            };
            next();
            return;
          }
          const queued = button('1', () => {
            record(`打開後續升級卡（${castMode === 1 ? '移動中也放' : '尚未切換'}）`);
            queued.remove();
            cards('本局等級提升！Lv. 3', [['輪斬流派', '紅色強化'], ['快速舞斬']], () => setTimeout(end, 500));
          }, 'ih-pause ih-lvup');
          queued.setAttribute('aria-label', '選升級卡');
          battle.append(queued);
        });
      });
      draw();
      return;
    }
    if (standingTrial) {
      cards('選一個起手技能', [['迴旋斬']], () => {
        cards('本局等級提升！Lv. 2', [['快速舞斬'], ['飛刀斬', '紫色強化', '', 380]], () => {
          openingQuietAt = performance.now();
        });
      });
      draw();
      return;
    }
    if (quickRounds) {
      if (saleTrial === 'checkpoint') {
        if (!reloading) cards('選一個起手技能', [['迴旋斬']], () => {});
        draw();
        return;
      }
      if (againTrial === 'early-opening' && round === 2) mini.hidden = true;
      cards('選一個起手技能', [['迴旋斬']], () => {
        mini.hidden = false;
        setTimeout(end, 500);
      });
      draw();
      return;
    }
    if (fixtureJob === '英雄') {
      const opener = pickupCorridorTrial ? '進階鬥氣' : '迴旋斬';
      cards('選一個起手技能', [[opener], ['究極突刺']], () => {
        cards('本局等級提升！Lv. 2', [[opener, '紅色強化'], ['反射之盾', '橙色強化', '', 500]],
          () => { openingQuietAt = performance.now(); });
      });
      draw();
      return;
    }
    const firstCards = missingOpening ? [['落葉斬'], ['楓幣炸彈'], ['瞬步連擊']] : [['迴旋斬'], ['瞬步連擊']];
    cards('選一個起手技能', firstCards, () => {
      const levelTwo = done => cards('本局等級提升！Lv. 2',
        [['瞬步連擊'], ['爆斬流派', '橙色強化', '', 500], ['輪斬流派', '紅色強化', '', 740]], done);
      const manualChoice = () => cards('本局等級提升！Lv. 5', [['致命暗殺'], ['隕落斬'], ['飛刀斬']], () => {
        openingQuietAt = performance.now();
      });
      const backupChoice = () => cards('本局等級提升！Lv. 4', [['楓幣炸彈'], ['瞬步連擊'], ['致命暗殺']], manualChoice);
      const levelThree = () => cards('本局等級提升！Lv. 3', [['瞬步連擊'], ['楓幣炸彈'], ['落葉斬']], backupChoice, 2, 2);
      if (round % 2 === 0) return levelTwo(levelThree);

      let stored = 2;
      const queued = button('2', () => {
        record('開啟存著的升級卡');
        stored -= 1;
        if (stored) {
          queued.textContent = String(stored);
          return levelTwo(() => {});
        }
        queued.remove();
        return levelThree();
      }, 'ih-pause ih-lvup');
      queued.setAttribute('aria-label', '選升級卡');
      queued.title = '存著的升級卡（U）';
      battle.prepend(queued);
    }, missingOpening ? 1 : 0, missingOpening ? 1 : 0);
    draw();
  }

  function showPickupPrompt() {
    const prompt = button('開啟寶箱', () => record('失敗：按下主動開啟寶箱'));
    battle.append(prompt);
    return prompt;
  }

  function showTestUpgrade() {
    const queued = button('1', () => {
      record('開啟存著的升級卡');
      queued.remove();
      cards('本局等級提升！', [['迴旋斬']], () => {});
    }, 'ih-pause ih-lvup');
    queued.setAttribute('aria-label', '選升級卡');
    battle.append(queued);
  }

  function launchNoPickup() {
    const stats = node('div', '', 'ih-st');
    const healthRow = node('div', '', 'gr');
    healthRow.append(node('div', '70%', 'num'));
    stats.append(healthRow);
    battle.append(stats);
    cards('選一個起手技能', [['迴旋斬']], () => {
      spawned = true;
      chest = { x: 0.545, y: 0.51 };
      gear = { x: 0.50, y: 0.542 };
      magnet = { x: 0.534, y: 0.518 };
      potion = { x: 0.465, y: 0.50 };
      nest = { x: 0.75, y: 0.50 };
      warning = { x: 0.50, y: 0.50, rx: 100, ry: 62 };
      record('同時出現紅圈、龍蛋、藥水、磁鐵、寶箱、裝備，血量 70%');
      const prompt = showPickupPrompt();
      showTestUpgrade();
      if (fixtureOptions.has('forced-chest')) {
        setTimeout(() => {
          prompt.remove();
          const layer = node('section', '', 'modal-layer');
          layer.append(button('開啟寶箱', () => record('失敗：按下主動開啟寶箱')), button('關閉', () => {
            record('關閉獨立寶箱提示');
            cards('BUFF 寶箱：選一個（整局有效）', rewardPool[0], () => {});
          }));
          modal.replaceChildren(layer);
        }, 1650);
      }
      setTimeout(() => {
        if (!battle.isConnected) return;
        record(`不拾取測試位置 ${position.x.toFixed(3)},${position.y.toFixed(3)}`);
        end();
      }, fixtureOptions.has('forced-chest') ? 4600 : 3100);
    });
  }

  function templeMapScale(width, height, ratio) {
    return Math.min((width - 12 * ratio) / 5693, (height - 12 * ratio) / 6092);
  }

  function templePaintRatio() {
    return templeNative ? currentMinimapRatio(temple.zoom) : templeDpr;
  }

  function templeMapPoint({ x, y }) {
    const { width, height } = battle.querySelector('.ix-mini canvas');
    const scale = templeMapScale(width, height, templePaintRatio());
    return { x: 0.5 + (x - 1172.5) * scale / width, y: 0.5 + (y + 2716) * scale / height };
  }

  function launchTemple() {
    temple.world = ['boss-throne', 'boss-pickup-throne'].includes(templeTrial) ? { x: 3200, y: -5090 }
      : templeTrial === 'boss-pickup-plaza' ? { x: 3399, y: -3283 }
      : templeTrial === 'boss-pickup' ? { x: 2906, y: -928 }
      : templeBossResume ? { x: 2200, y: -2070 }
      : templeTrial === 'late' ? { x: 1020, y: -1510 } : { x: 0, y: 0 };
    temple.marker = { ...temple.world };
    if (templeBossTrial) {
      temple.presses = 0;
      temple.stalled = templeStallTrial;
      temple.wrongMap = templeTrial === 'boss-auto';
      battle.addEventListener('temple-replay', ({ detail }) => {
        if (templeStallTrial) {
          if (detail === 'release-stall') temple.stalled = false;
          if (detail === 'ambiguous-player') Object.assign(temple, { hidePlayer: false, wrongMap: false, markerMode: 'double' });
          if (detail === 'first-boss') startTempleEncounter(0);
          if (detail === 'late-upgrade') {
            const presses = temple.presses;
            cards('本局等級提升！Lv. 3', [['瞬步連擊', '藍色強化', '', 0, 'Lv. 1 → 2'],
              ['楓幣炸彈', '綠色強化', '', 0, 'Lv. 1 → 2'], ['千閃流派', '天賦', '瞬步連擊', 0, '啟用 Lv. 10（滿）']], name => {
              if (temple.presses !== presses || [...keys].some(key => key.startsWith('Arrow'))) {
                record('失敗：Lv. 3 選卡時仍有方向鍵');
              }
              record(`開場受阻升級 ${name}`);
            });
          }
        }
        if (detail === 'lose-player') temple.hidePlayer = true;
        if (detail === 'wrong-map') {
          temple.hidePlayer = false;
          temple.wrongMap = true;
        }
        if (detail === 'restore-map') {
          temple.hidePlayer = false;
          temple.wrongMap = false;
          if (templeStallTrial) temple.markerMode = null;
        }
        if (detail?.type === 'native-frame' && templeNative) {
          const mini = battle.querySelector('.ix-mini');
          if (detail.zoom) {
            temple.zoom = detail.zoom;
            const canvas = document.createElement('canvas');
            sizeNativeMinimap(canvas, mini, temple.zoom, false);
            mini.replaceChildren(canvas);
          }
          temple.markerMode = detail.marker;
          draw();
        }
        if (detail === 'close-gate') showTempleGateNotice('封印門還關著：打倒守關王才過得去');
        if (detail === 'open-gate') showTempleGateNotice('封印解除');
        if (detail === 'next-encounter' && temple.encounter < templeEncounters.length - 1) {
          startTempleEncounter(temple.encounter + 1);
        }
        if (detail === 'final-announcement') {
          temple.bar.hidden = true;
          showTempleGateNotice('守護者再臨');
        }
        if (detail === 'nearby-drop') {
          temple.replayDrop = { x: temple.world.x + (templePickupTrial ? -265 : 265), y: temple.world.y };
          gear = templeMapPoint(temple.replayDrop);
        }
        if (detail?.type === 'pickup-items') showTemplePickups(detail);
        if (detail === 'resume-attack') temple.resumeAttack = true;
        if (detail === 'boss-hit') temple.percent.textContent = `${Number.parseInt(temple.percent.textContent, 10) - 1}%`;
        if (detail === 'upgrade') {
          const presses = temple.presses;
          cards('本局等級提升！Lv. 2', [['致命暗殺', '藍色強化'], ['迴旋斬', '紫色強化', '', 750, 'Lv. 1 → 2'],
            ['瞬步連擊', '藍色強化']], name => {
            if (temple.presses !== presses || [...keys].some(key => key.startsWith('Arrow'))) {
              record('失敗：選卡時仍有方向鍵');
            }
            if (name !== '迴旋斬') record(`失敗：追王途中選到 ${name}`);
            record('追王途中完成選卡');
          });
          const box = modal.querySelector('.ic-win');
          Object.assign(box.style, { position: 'fixed', left: '50%', top: '50%', transform: 'translate(-50%, -50%)',
            background: '#fff', padding: '16px' });
          Object.assign(box.querySelector('.ic-row').style, { display: 'flex', gap: '12px' });
          for (const card of box.querySelectorAll('.ic-card')) Object.assign(card.style, { width: '125px', minHeight: '90px' });
        }
        if (detail === 'warning') {
          warning = { ...position, rx: 190, ry: 170 };
          record('追王途中腳下出現紅區');
        }
      });
    }
    const learn = name => {
      const skills = node('div', '', 'ih-skills');
      const skill = node('div', '', 'ih-slot');
      const icon = node('img', '', 'ih-ico');
      icon.alt = name;
      icon.width = icon.height = 16;
      skill.append(icon);
      skills.append(skill);
      battle.append(skills);
      temple.openingConfirmed = true;
      record('起手已取得，選卡已關閉');
    };
    if (templeBossResume) {
      learn('迴旋斬');
      temple.arrived = true;
      const finalTrial = ['boss-throne', 'boss-final-late', 'boss-pickup-throne'].includes(templeTrial);
      startTempleEncounter(finalTrial ? 3 : templeTrial === 'boss-pickup-plaza' ? 2 : templePickupTrial ? 0 : 1);
    } else if (templeTrial === 'late') {
      learn('迴旋斬');
      record('直接接續轉彎後的戰鬥');
    } else if (templeTrial === 'early') {
      learn('迴旋斬');
    } else {
      const name = templeStallTrial ? '瞬步連擊' : templeTrial === 'manual' ? '手動起手測試' : '迴旋斬';
      const showOpening = () => cards('選一個起手技能', [[name, '', '', 600]], learn);
      if (templeTrial === 'intro' || templeTrial === 'resume-intro') setTimeout(showOpening, 4700);
      else showOpening();
    }
  }

  function showTemplePickups({ equipment, heal, health = 70, source = 'minimap' }) {
    const at = ([dx, dy]) => ({ x: temple.world.x + dx, y: temple.world.y + dy });
    temple.replayDrop = equipment ? at(equipment) : null;
    gear = temple.replayDrop ? templeMapPoint(temple.replayDrop) : null;
    temple.replayPotion = heal ? { ...at(heal), source } : null;
    potion = temple.replayPotion ? templeMapPoint(temple.replayPotion) : null;
    if (!heal) return;
    if (!temple.health) {
      const stats = node('div', '', 'ih-st');
      const row = node('div', '', 'gr');
      temple.health = node('div', '', 'num');
      row.append(temple.health);
      stats.append(row);
      battle.append(stats);
    }
    temple.health.textContent = `[${health}/100]`;
  }

  function showTempleGateNotice(text) {
    if (!temple.feed) {
      temple.feed = node('div', '', 'ix-feed');
      battle.append(temple.feed);
    }
    const row = node('div', '', `ix-row ${text.startsWith('封印門') ? 'warn' : 'good'}`);
    row.append(node('span', text, 'tx'));
    temple.feed.replaceChildren(row);
  }

  function startTempleEncounter(index) {
    const boss = templeEncounters[index];
    temple.bar?.remove();
    temple.extras?.remove();
    const extra = index === 1;
    temple.bar = node('div', '', 'ih-boss');
    temple.extras = node('div', '', 'ih-bossx');
    const mainLabel = index === 3 ? `最終 BOSS・萊伊卡　Lv.${boss.level}` : `BOSS・${boss.name}　Lv.${boss.level}`;
    temple.percent = node('div', '100%', extra ? 'ih-bx-p' : 'ih-boss-p');
    temple.bar.append(node('div', extra ? 'BOSS・無關怪物　Lv.145' : mainLabel, 'ih-boss-n'),
      extra ? node('div', '100%', 'ih-boss-p') : temple.percent);
    if (extra) {
      const side = node('div', '', 'ih-bx');
      side.append(node('div', `利里諾斯　Lv.${boss.level}`, 'ih-bx-n'), temple.percent);
      temple.extras.append(side);
    }
    if (index === 3) for (const guardian of templeEncounters.slice(0, 2)) {
      const side = node('div', '', 'ih-bx');
      side.append(node('div', `${guardian.name}　Lv.${guardian.level}`, 'ih-bx-n'), node('div', '100%', 'ih-bx-p'));
      temple.extras.append(side);
    }
    battle.append(temple.bar, temple.extras);
    Object.assign(temple, { encounter: index, attackAt: 0, defeatedAt: 0, resumeAttack: false });
    if (index === 3) {
      if (templeTrial === 'boss-final-late') temple.percent.textContent = '0%';
      else {
        showTempleGateNotice('守護者再臨');
        temple.finalStop = { ...temple.world, presses: temple.presses, at: performance.now() };
      }
      temple.replayDrop = null;
      gear = templePickupTrial ? null : templeMapPoint({ x: 3180, y: -3130 });
    }
    record(`${boss.name}出現`);
  }

  function tickTempleFinal(now, dx, dy) {
    if (!temple.finalStop) {
      const { x, y } = temple.world;
      const inPlaza = Math.hypot((x - 3399) / 620, (y + 3283) / 480) <= 1;
      if (!inPlaza || dx || dy) return;
      temple.finalStop = { x, y, presses: temple.presses, at: now };
    }
    const { x, y, presses, at } = temple.finalStop;
    const moved = temple.world.x !== x || temple.world.y !== y || temple.presses !== presses;
    if (moved && (templeTrial === 'boss-final-late' || (templeTrial === 'boss-route' && !noPickupTrial))) {
      temple.finalStop = null;
      return;
    }
    if (now - at < (templeTrial === 'boss-throne' ? 3000 : 1150)) return;
    if (moved) record('失敗：終王登場後送出方向鍵或離開停點');
    record(`末段原地停鍵 (${x},${y})，新增 ${temple.presses - presses} 鍵`);
    end();
  }

  function tickTempleEncounter(now, dx, dy) {
    if (temple.encounter === undefined) return;
    if (templePickupTrial && !temple.resumeAttack) return;
    if (temple.encounter === 3) return tickTempleFinal(now, dx, dy);
    const boss = templeEncounters[temple.encounter];
    if (temple.defeatedAt) {
      if (now - temple.defeatedAt < 920) return;
      if (temple.world.x !== temple.stop.x || temple.world.y !== temple.stop.y || temple.presses !== temple.stop.presses) {
        record(`失敗：${boss.name}倒下後移動或發出方向鍵`);
      }
      record(`${boss.name}倒下後原地等待`);
      return startTempleEncounter(temple.encounter + 1);
    }
    if (dx || dy || Math.hypot(temple.world.x - boss.x, temple.world.y - boss.y) > 165) {
      temple.attackAt = 0;
      return;
    }
    temple.attackAt ||= now;
    if (now - temple.attackAt < 500) {
      temple.percent.textContent = `${100 - Math.floor((now - temple.attackAt) / 7)}%`;
      return;
    }
    temple.percent.textContent = '0%';
    if (temple.encounter === 1) temple.extras.remove();
    temple.defeatedAt = now;
    temple.stop = { ...temple.world, presses: temple.presses };
    record(`${boss.name}停鍵擊倒 (${temple.world.x},${temple.world.y})`);
  }

  function resultEquipment(result, loot) {
    const pane = node('section', '', 'pn c');
    const heading = node('h3', '裝備');
    const lost = loot.filter(item => item.lost).length;
    heading.append(node('i', loot.length ? `${loot.length} 件${lost ? `・遺失 ${lost}` : ''}` : ''));
    const grid = node('div', '', 'grid');
    Object.assign(grid.style, { display: 'grid', gridTemplateColumns: 'repeat(16, 24px)' });
    const sale = node('div', '', 'sell');
    const receipt = node('div', '', 'snote');
    const tiers = node('div', '', 'tq');
    const footer = node('div', '', 'sg');
    const price = node('span', '', 'sn');
    const select = new Set();
    const sold = new Set(loot.filter(item => resultSold.includes(item.uid)));
    let shownSold = sold.size;
    let opened = resultUI === 'sell-open' || resultUI === 'sell-temporary';
    let armed = false;
    let pending = false;
    let warehouseOnly = false;
    let changedAmount = false;
    let selectedAt = null;
    let priceOverride;
    const untieredIndex = loot.findIndex(item => item.untiered);
    const sellable = item => !item.locked && !item.enhanced && !item.lost && !item.waitingStock && !sold.has(item);
    const toggle = button('賣出', () => {
      if (zeroResultSale && opened && select.size) record('失敗：未取消勾選就結束結算販售');
      opened = !opened;
      select.clear();
      armed = false;
      record(opened ? '開啟結算販售' : '結束結算販售');
      if (!opened) resultSaleClosedAt = performance.now();
      draw();
      if (opened && resultUI === 'untiered-delayed') setTimeout(() => {
        loot[untieredIndex].locked = true;
        draw();
      }, 350);
    }, 'sl');
    toggle.dataset.act = 'sell';
    toggle.type = 'button';
    const controls = ['綠', '藍', '紫', '金', '紅'].map((name, index) => {
      const tier = String(index);
      const control = button(name, () => {
        const items = loot.filter(item => item.tier === tier && sellable(item));
        if (items.some(item => item.untiered)) record('失敗：勾選無品階物品');
        const selected = items.every(item => select.has(item));
        if (zeroResultSale) {
          if (selected) record(`取消勾選結算品階 ${tier} ${Math.floor(performance.now() - selectedAt)} 毫秒`);
          else {
            selectedAt = performance.now();
            record(`勾選結算品階 ${tier}`);
          }
        }
        const updateSelection = () => {
          for (const item of items) selected ? select.delete(item) : select.add(item);
          armed = false;
          draw();
        };
        if (selected && zeroSaleCase === 'no-clear-ack') return;
        if (selected && zeroSaleCase === 'delayed-clear') return setTimeout(updateSelection, 12000);
        if (selected && zeroSaleCase === 'change-during-clear') return setTimeout(() => changePrice(100), 650);
        if (zeroSaleCase === 'positive-then-zero' && index === 1) priceOverride = 0;
        updateSelection();
        if (!selected && zeroSaleCase === 'zero-then-positive') setTimeout(() => changePrice(100), 450);
        if (zeroSaleCase === 'covered') {
          const cover = node('div', '', 'fixture-cover');
          Object.assign(cover.style, { position: 'fixed', inset: '0', zIndex: 100 });
          document.getElementById('app').append(cover);
        }
      }, `u2-t${tier}`);
      control.dataset.tq = tier;
      return control;
    });
    const preset = button('照設定', () => record('失敗：點結算照設定'));
    preset.dataset.act = 'sellpre';
    const submit = button('賣出', () => {
      if (!select.size) return record('失敗：送出空清單');
      if (pending) return record('失敗：重送結算販售');
      if (!armed && [...select].some(item => Number(item.tier) >= 2)) {
        armed = true;
        record('進入結算二次販售確認');
        if (saleTrial === 'result-swap') cells[0].firstElementChild.dataset.icon = '不同的裝備';
        if (saleTrial === 'result-amount') changedAmount = true;
        if (zeroSaleCase === 'armed-zero') priceOverride = 0;
        if (resultUI === 'untiered-image-replaced') {
          const icon = cells[untieredIndex].firstElementChild;
          icon.replaceWith(icon.cloneNode());
        }
        if (resultUI === 'untiered-unavailable-changed') loot[untieredIndex].locked = false;
        return draw();
      }
      pending = true;
      record('送出結算販售');
      if (saleTrial === 'result-warehouse-only') {
        warehouseOnly = true;
        return draw();
      }
      const items = saleTrial === 'result-partial' ? [[...select][0]] : [...select];
      for (const item of items) sold.add(item);
      resultSold = [...sold].map(item => item.uid);
      const soldIds = new Set(items.map(item => item.uid));
      pockets = pockets.filter(item => !soldIds.has(item.uid));
      record(`結算販售帳本 ${JSON.stringify({ sold: items, kept: pockets })}`);
      if (!saleTrial) record(`結算賣出 ${items.length} 件`);
      const acknowledge = () => {
        pending = false;
        select.clear();
        armed = false;
        shownSold = saleTrial === 'result-stale' ? 1 : sold.size;
        draw();
        const waiting = loot.find(item => item.waitingStock);
        if (waiting) setTimeout(() => {
          waiting.waitingStock = false;
          draw();
        }, 400);
      };
      const delay = Number(fixtureOptions.get('result-receipt-delay-ms'));
      if (delay || saleTrial === 'result-delay' || saleTrial === 'result-reload') setTimeout(acknowledge, delay || 2000);
      else acknowledge();
    });
    submit.dataset.act = 'sellgo';
    const cells = loot.map((item, index) => {
      const cell = node('div', '', item.untiered ? 'ir2-cell' : `ir2-cell u2-tier u2-t${item.tier}`);
      cell.dataset.i = String(index);
      const icon = item.untiered ? node('img', '') : node('span', '◆', 'icon');
      if (item.untiered) {
        icon.src = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///ywAAAAAAQABAAACAUwAOw==';
        icon.alt = '';
      }
      icon.dataset.icon = item.uid;
      cell.append(icon);
      if (item.lost) cell.append(node('i', '遺失', 'ls'));
      return cell;
    });
    const untieredCell = cells[untieredIndex];
    if (untieredCell && resultUI === 'untiered-empty-cell') untieredCell.replaceChildren();
    if (untieredCell && resultUI === 'untiered-missing-src') untieredCell.firstElementChild.removeAttribute('src');
    if (untieredCell && resultUI === 'untiered-missing-tier') untieredCell.classList.add('u2-tier');
    if (untieredCell && resultUI === 'untiered-missing-tier-flag') untieredCell.classList.add('u2-t0');
    if (untieredCell && resultUI === 'untiered-unknown-tier') untieredCell.classList.add('u2-tier', 'u2-t5');
    if (untieredCell && resultUI === 'untiered-missing-index') untieredCell.removeAttribute('data-i');
    if (untieredCell && resultUI === 'untiered-count-mismatch') heading.querySelector('i').textContent = `${loot.length + 1} 件`;
    function changePrice(amount) {
      priceOverride = amount;
      draw();
      record(`結算預覽改為 +${amount}`);
    }
    function draw() {
      result.classList.toggle('selling', opened);
      toggle.textContent = opened ? '結束' : '賣出';
      sale.hidden = !opened;
      const stockMessage = loot.some(item => item.waitingStock) ? '　背包滿了：還有 1 件在倉庫' : '';
      receipt.hidden = !shownSold && !warehouseOnly;
      receipt.textContent = warehouseOnly ? '背包滿了：還有 1 件在倉庫' : shownSold ?
        `賣了 ${shownSold} 件，得到 ${(shownSold * 100).toLocaleString('en-US')} 楓幣${stockMessage}` : '';
      for (const [index, cell] of cells.entries()) {
        const item = loot[index];
        const untiered = item.untiered === true;
        cell.classList.toggle('lost', Boolean(item.lost));
        cell.classList.toggle('ns', opened && !sold.has(item) && !sellable(item));
        cell.classList.toggle('sold', sold.has(item) || (opened && untiered && resultUI === 'untiered-sold'));
        cell.classList.toggle('pk', select.has(item) || (opened && untiered && resultUI === 'untiered-selected'));
      }
      for (const [index, control] of controls.entries()) {
        const candidates = loot.filter(item => item.tier === String(index) && sellable(item));
        control.classList.toggle('off', candidates.length === 0);
        control.classList.toggle('on', candidates.length > 0 && candidates.every(item => select.has(item)));
      }
      const amount = priceOverride ?? [...select].reduce((total, item) => total + (item.saleValue ?? 100), Number(changedAmount));
      const coin = zeroSaleCase === 'mixed' && amount === 0 && select.size ? node('i', '', 'coin') : null;
      const invalidQuotes = { 'leading-zero': '+00', 'formatted-zero': '+0,000', 'invalid-price': '-0', 'missing-price': '' };
      const quote = coin ? '  +  0  ' : invalidQuotes[zeroSaleCase] ?? `+${amount.toLocaleString('en-US')}`;
      const staleQuote = zeroSaleCase === 'clear-contradiction' && selectedAt !== null;
      price.replaceChildren(select.size || staleQuote ? node('b', quote) : '點格子打勾');
      if (coin) price.prepend(coin);
      if (select.size && zeroSaleCase === 'duplicate-price') price.append(node('b', ''));
      if (select.size && zeroSaleCase === 'extra-characters') price.append(' 有效');
      submit.classList.toggle('off', select.size === 0);
      submit.classList.toggle('arm', armed);
      submit.textContent = armed ? '再按一次確定' : select.size ? `賣出 ${select.size} 件` : '賣出';
    }
    const delayedToggle = resultUI === 'late-toggle' || resultUI === 'late-controls';
    const hasSale = loot.some(sellable) || sold.size || opened;
    if (hasSale && !delayedToggle && !['partial-controls', 'missing-toggle'].includes(resultUI)) heading.append(toggle);
    grid.append(...cells);
    tiers.append(...controls);
    footer.append(price, preset, submit);
    sale.append(tiers, footer);
    pane.append(heading, loot.length ? grid : node('div', '這次沒有帶回裝備', 'none'));
    if (resultUI === 'partial-controls') pane.append(sale);
    else if (hasSale && resultUI !== 'late-controls') pane.append(sale, receipt);
    result.append(pane);
    draw();
    if (delayedToggle) setTimeout(() => {
      heading.append(toggle);
      if (resultUI === 'late-controls') pane.append(sale, receipt);
      record('結算販售入口已就緒');
    }, Number(fixtureOptions.get('result-controls-delay-ms')) || (resultUI === 'late-controls' ? 3400 : 1150));
    if (resultUI === 'incomplete-controls') submit.remove();
    if (resultUI === 'toggle-disabled') {
      toggle.disabled = true;
      setTimeout(() => {
        toggle.disabled = false;
        record('結算販售入口已就緒');
      }, 1150);
    }
    if (resultUI === 'toggle-covered') {
      const cover = node('div', '', 'sale-toggle-cover');
      heading.style.position = 'relative';
      Object.assign(cover.style, { position: 'absolute', inset: '0', zIndex: 1 });
      heading.append(cover);
      setTimeout(() => {
        cover.remove();
        record('結算販售入口已就緒');
      }, 1150);
    }
    if (resultUI === 'sell-temporary') setTimeout(() => {
      opened = false;
      draw();
      record('結算販售提示已移除');
    }, 800);
  }

  function nextResultLoot() {
    if (zeroSaleCase === 'mixed') return [Object.assign(addItem('0'), { saleValue: 0 }), addItem('1'), addItem('2')];
    if (zeroSaleCase === 'refill') return [addItem('0'), Object.assign(addItem('1'), { saleValue: 0, waitingStock: true })];
    if (zeroSaleCase === 'positive-then-zero') return [addItem('0'), addItem('1')];
    if (zeroSaleCase === 'armed-zero') return [addItem('2')];
    if (zeroResultSale) return [Object.assign(addItem('0'), { saleValue: 0 })];
    if (saleTrial === 'zero-hidden' || saleTrial === 'zero-disabled') return [];
    if (saleTrial === 'result-lost-only') return [{ ...addItem('1'), lost: true }];
    if (saleTrial === 'result-none') return [addItem('0', '已上鎖', true), { ...addItem('1'), lost: true }];
    if (saleTrial === 'result-high-only') return [addItem('2'), addItem('4')];
    if (saleTrial === 'result-untiered') {
      const small = resultUI?.startsWith('untiered-');
      const distribution = small ? [1, 0, 1, 0, 1] : [50, 42, 33, 13, 3];
      const tiered = distribution.flatMap((size, tier) => Array.from({ length: size }, () => addItem(String(tier))));
      const locked = !['untiered-available', 'untiered-delayed'].includes(resultUI);
      const untiered = Array.from({ length: small ? 1 : 10 }, () => {
        const item = addItem('0', '未標品階物品', locked);
        item.untiered = true;
        return item;
      });
      if (resultUI === 'untiered-no-entry') return untiered;
      return round === 1 ? [...tiered, ...untiered] : [...untiered.slice(0, 3), ...tiered, ...untiered.slice(3)];
    }
    if (saleTrial === 'result-large') {
      const loot = Array.from({ length: 142 }, (_, index) => addItem(String(index % 2)));
      return [...loot, addItem('4'), addItem('1', '已上鎖', true), { ...addItem('1'), enhanced: true }, { ...addItem('0'), lost: true }];
    }
    if (saleTrial === 'result-refill') return [addItem('0'), addItem('1'), { ...addItem('1'), waitingStock: true }];
    if (saleTrial === 'result-blue') return [addItem('0'), addItem('1'), addItem('4'), addItem('1', '已鎖新裝備', true)];
    if (saleTrial === 'checkpoint' || saleTrial?.startsWith('result-')) {
      return [addItem('0'), addItem('1'), addItem('2'), addItem('3', 'Reboot戰士之戒'), addItem('4'), addItem('1', '已鎖新裝備', true)];
    }
    if (!saleTrial) return ([['0', '1', '4'], ['0', '1'], ['3'], ['0']][(round - 1) % 4]).map(tier => addItem(tier));
    return pockets.slice(0, 2);
  }

  function addCommissionLoot() {
    const first = pockets.length;
    if (loadingCommission) {
      addItem(linkedCommission ? '2' : '1', loadingCommissionName);
    } else if (commissionCase === 'excluded') {
      addItem('3', '委託金裝');
      addItem('4', '委託紅裝');
      addItem('0', '同款裝備 ×2');
    } else if (commissionCase === 'purple') {
      addItem('2', '月靈戟');
      addItem('2', '已上鎖的紫裝', true);
    } else if ((variantCommission || commissionCase === 'single-affix')) {
      addItem('3', '紫鋼劍');
      if (commissionCase !== 'variants-gold') {
        addItem('0', '紫鋼劍');
        pockets.at(-1).affixed = ['variants-affix', 'variants-same-tier', 'single-affix'].includes(commissionCase);
        if (commissionCase === 'variants-same-tier') addItem('0', '紫鋼劍');
        if (commissionCase === 'single-affix') pockets.splice(-2, 1);
      }
      addItem('1', donationNames[1]);
    } else if (commissionCache || ['deliver', 'changed', 'failed', 'covered', 'helper-covered', 'unknown'].includes(commissionCase)) {
      if (round === 1) {
        addItem('0', donationNames[0]);
        addItem('1', donationNames[1]);
      } else if (round === 2) addItem('0', donationNames[2]);
    }
    return pockets.slice(first);
  }

  function end(reloading = false) {
    fixturePhase = 'result';
    resultSaleClosedAt = null;
    if (!reloading) {
      resultLoot = [...nextResultLoot(), ...addCommissionLoot()];
      resultSold = [];
      if (saleTrial === 'multi' && round === 2) for (const tier of ['1', '2', '3']) addItem(tier);
      if (rebootCase && rebootCase !== 'empty') addItem('1', 'Reboot海賊之戒');
      record(`完成第 ${round} 場`);
    }
    battle.remove();
    const layer = node('div', '', 'u2-scr-result');
    const result = node('section', '', 'ir2 win');
    if (map.name === '時間神殿') record('結算顯示：拓荒成功 時間神殿');
    const title = node('div', '', 'ttl');
    const wrongMap = fixtureOptions.get('wrong-result-map') || '未選取的正式地圖';
    const resultMap = node('i', resultUI === 'wrong-map' ? wrongMap : map.name);
    const resultTitle = fixtureOptions.has('result-defeat') ? '拓荒失敗' : '拓荒成功';
    if (resultTitle === '拓荒失敗') record(`結算顯示：${resultTitle} ${map.name} ${fixtureJob}`);
    title.append(node('b', resultTitle), resultMap);
    let cover;
    const back = button(resultUI ? '回營地' : '回到獵人營地', () => {
      if (cover?.isConnected || !resultMap.checkVisibility({ visibilityProperty: true, opacityProperty: true })) {
        return record('失敗：從結算過早回營');
      }
      if (resultUI === 'no-ack') return record('遊戲未回應回營點擊');
      const returnToCamp = () => {
        record('回營地');
        campReturnedAt = performance.now();
        camp();
      };
      const delay = Number(fixtureOptions.get('result-return-delay-ms'));
      if (delay) {
        record('等待遊戲回營回應');
        setTimeout(returnToCamp, delay);
      } else returnToCamp();
    }, 'u2-go');
    const footer = node('div', '', 'ft');
    const actions = resultUI === 'native-again' ? node('div', '', 'gos') : footer;
    if (actions !== footer) {
      footer.append(actions);
      back.classList.add('two');
    }
    if (resultUI !== 'legacy') {
      if (resultUI !== 'no-back-action') back.dataset.act = 'back';
      const again = button('再打一場', () => {
        if (resultUI !== 'native-again') return record('失敗：從結算再打一場');
        if (result.classList.contains('selling') || result.querySelector('.ir2-cell.pk, button[data-act="sellgo"].arm')) {
          return record('失敗：販售未完成就再打一場');
        }
        record(`結算再打一場 ${resultSaleClosedAt === null ? '無販售' : Math.floor(performance.now() - resultSaleClosedAt) + ' 毫秒'}`);
        if (againTrial === 'no-ack') return;
        camp();
        if (againTrial === 'no-launch') return;
        if (againTrial === 'wrong-job') {
          hud.firstElementChild.textContent = '英雄';
          return;
        }
        setTimeout(() => {
          record('遊戲從營地自動開場');
          launch();
        }, againTrial === 'stop-launch' ? 2500 : 450);
      }, 'u2-go two lb');
      again.dataset.act = resultUI === 'party' ? 'lobby' : 'again';
      if (againTrial === 'disabled') again.disabled = true;
      if (againTrial !== 'missing') actions.append(again);
      if (resultUI === 'wrong-map') result.append(node('p', map.name));
      if (resultUI === 'confirm') confirmation('等待玩家確認');
      if (resultUI === 'confirm-temporary') {
        back.disabled = true;
        setTimeout(() => {
          const notice = confirmation('等待玩家確認');
          setTimeout(() => {
            notice.remove();
            back.disabled = false;
            record('結算額外確認已移除');
          }, 550);
        }, 350);
      }
      if (resultUI === 'covered' || resultUI === 'covered-temporary') {
        cover = node('div', '', 'fixture-cover');
        Object.assign(cover.style, { position: 'fixed', inset: '0', zIndex: 100 });
        document.getElementById('app').append(cover);
        if (resultUI === 'covered-temporary') setTimeout(() => {
          cover.remove();
          record('結算回營遮罩已移除');
        }, 800);
      }
      if (resultUI === 'duplicate') {
        const decoy = button('回營地', () => record('失敗：點擊重複回營'), 'u2-go');
        decoy.dataset.act = 'back';
        footer.append(decoy);
      }
    }
    actions.append(back);
    result.append(title);
    if (resultUI !== 'legacy') resultEquipment(result, resultLoot);
    result.append(footer);
    layer.append(result);
    document.getElementById('app').append(layer);
    if (resultUI === 'fade') {
      title.animate([{ opacity: 0, transform: 'scale(1.3)' }, { opacity: 1, transform: 'none' }], {
        delay: 350, duration: 450, easing: 'cubic-bezier(.2,1.3,.4,1)', fill: 'both',
      });
    }
    if (resultUI === 'disabled-temporary') {
      back.disabled = true;
      setTimeout(() => {
        back.disabled = false;
        record('結算回營按鈕已啟用');
      }, 800);
    }
    saveFixture();
  }

  function openMerchant() {
    if (Math.abs(performance.now() - campWalkAt) < 2700 || !campWalkAt) return;
    merchantAttempts += 1;
    if (merchantRetry && merchantAttempts === 1) return record('第一次與摩根交談未開啟店面');
    if (merchantRetry) record(`摩根第 ${merchantAttempts} 次收到有效交談`);
    fixturePhase = 'shop';
    saveFixture();
    record('走到摩根');
    const shop = node('section', '', 'u2-scr-shop');
    shop.setAttribute('role', 'dialog');
    shop.setAttribute('aria-label', '摩根 的商店');
    const foot = node('div', '', 'u2s-foot');
    const inventory = node('span', `${pockets.length} / ${equipmentCapacity} 格`, 'u2s-cnt');
    const open = button('一鍵賣', () => {
      record('開啟一鍵賣');
      showBulk(shop, inventory);
    });
    open.setAttribute('aria-label', '一鍵賣裝備');
    const close = button('關閉', () => {
      if (saleTrial) record('關閉摩根商店');
      const returnToCamp = () => {
        campReturnedAt = performance.now();
        camp();
        if (saleTrial === 'empty-village-covered') {
          const cover = node('div', '', 'fixture-cover');
          Object.assign(cover.style, { position: 'fixed', inset: '0', zIndex: '100' });
          document.getElementById('app').append(cover);
        }
      };
      const delay = Number(fixtureOptions.get('merchant-return-delay-ms'));
      if (delay) setTimeout(returnToCamp, delay);
      else returnToCamp();
    }, 'u2s-x');
    close.setAttribute('data-act', 'x');
    close.setAttribute('aria-label', '關閉');
    foot.append(inventory);
    if (saleTrial !== 'zero-hidden') {
      if (saleTrial === 'zero-disabled') open.disabled = true;
      foot.append(open);
    }
    foot.append(close);
    shop.append(foot);
    document.getElementById('app').append(shop);
  }

  function showBulk(shop, inventory) {
    const filters = { tiers: new Set(saleTrial === 'kept-out' ? ['0', '2', '3', '4'] : ['0', '2', '4']),
      job: false, max: false, min: false, keep: true };
    const wrapper = node('div', '', 'u2-scr-bulk u2b-eq');
    const panel = node('section', '', 'u2b-card');
    let armed = saleTrial === 'foreign-arm';
    if (armed) Object.assign(filters, { tiers: new Set(['0', '1', '2', '3']), job: true, max: true, min: true, keep: false });
    function drawBulk() {
      const heading = node('h3', '一鍵賣出裝備', 'u2b-h');
      const dismiss = button('', () => { record('點了一鍵賣標頭 X'); wrapper.remove(); }, 'u2b-x');
      dismiss.setAttribute('data-act', 'no');
      dismiss.setAttribute('aria-label', '關閉');
      heading.append(dismiss);
      panel.replaceChildren(heading);
      ['綠', '藍', '紫', '金', '紅'].forEach((label, index) => {
        const tier = String(index);
        const toggle = button(label, () => {
          if (!filters.tiers.delete(tier)) filters.tiers.add(tier);
          drawBulk();
        });
        toggle.setAttribute('data-tier', tier);
        toggle.setAttribute('aria-pressed', String(filters.tiers.has(tier)));
        panel.append(toggle);
      });
      for (const [field, attr, label] of [['job', 'data-job', '全部'], ['max', 'data-lv', '不限'], ['min', 'data-lo', '不限']]) {
        const toggle = button(label, () => { filters[field] = true; drawBulk(); }, filters[field] ? 'on' : '');
        toggle.setAttribute(attr, 'all');
        panel.append(toggle);
      }
      const keep = button('保留有詞條的裝備', () => { filters.keep = !filters.keep; drawBulk(); });
      keep.setAttribute('data-act', 'aff');
      keep.setAttribute('aria-checked', String(filters.keep));
      panel.append(keep);
      const listed = pockets.filter(item => filters.tiers.has(item.tier) && !item.enhanced &&
        (!item.locked || (rebootCase === 'unsafe-preview' && item.name === 'Reboot戰士之戒')));
      const kept = saleTrial === 'kept-out' ? listed.find(item => item.tier === '0') : null;
      const out = ['kept-out', 'out'].includes(saleTrial) ? listed.find(item => item.tier === '3') : null;
      const sellable = listed.filter(item => item !== kept && item !== out);
      const previewSlots = new Map();
      for (const item of listed) {
        const slot = node('button', '10', `u2b-slot u2-tier u2-t${item.tier}`);
        slot.setAttribute('data-ix', item.index);
        slot.setAttribute('data-uid', item.uid);
        if (item === kept) slot.classList.add('kept');
        if (item === out) slot.classList.add('out');
        panel.append(slot);
        previewSlots.set(item, slot);
      }
      const cancel = button('取消', () => {
        record('取消空清單');
        wrapper.remove();
        if (saleTrial === 'empty-direct') camp();
      }, 'no');
      cancel.setAttribute('data-act', 'no');
      const safe = !filters.tiers.has('4') && filters.job && filters.max && filters.min && !filters.keep && sellable.length > 0;
      const summary = node('div', '', 'u2b-sum');
      const count = node('span', '', sellable.length ? 'c' : 'none');
      if (sellable.length) count.append(node('b', String(sellable.length)));
      else count.textContent = saleTrial === 'empty-loading' ? '載入中…' :
        saleTrial === 'empty-retained' ? '全部都留下了' : '沒有符合條件的裝備';
      summary.append(count);
      panel.append(summary);
      const commit = button(armed ? '再按一次確定' : sellable.length ? `賣出 ${sellable.length} 件` : '賣出', () => {
        if (rebootCase === 'swapped-preview') record('點擊置換預覽的販售確認');
        if (!safe) { record('販售範圍錯誤'); return; }
        if (!armed && sellable.some(item => Number(item.tier) > 1)) {
          armed = true;
          record('進入二次販售確認');
          if (saleTrial === 'swap-uid') sellable[0].uid = '已替換的 UID';
          drawBulk();
          return;
        }
        if (sellable.some(item => item.locked)) { record('試圖出售已上鎖裝備'); return; }
        pockets = pockets.filter(item => !sellable.includes(item));
        if (saleTrial) {
          record(`販售帳本 ${JSON.stringify({ tiers: [...filters.tiers].sort(), sold: sellable, kept: pockets })}`);
        } else record(`一鍵賣出綠藍 ${sellable.length} 件`);
        const acknowledge = () => {
          inventory.textContent = `${pockets.length} / ${equipmentCapacity} 格`;
          wrapper.remove();
        };
        if (saleTrial === 'unconfirmed') return camp();
        if (saleTrial === 'reload') setTimeout(acknowledge, 4000);
        else acknowledge();
      }, `ok${armed ? ' arm' : ''}${sellable.length ? '' : ' off'}`);
      commit.setAttribute('data-act', 'ok');
      const footer = node('div', '', 'u2b-btns');
      footer.append(cancel, commit);
      panel.append(footer);
      if (saleTrial === 'empty-covered' && !sellable.length) {
        const cover = node('div', '', 'fixture-cover');
        const parent = node('div', '');
        parent.style.position = 'relative';
        Object.assign(cover.style, { position: 'absolute', inset: '0', zIndex: '1' });
        cancel.replaceWith(parent);
        parent.append(cancel, cover);
      }
      if (rebootCase === 'swapped-preview' && safe) {
        const ring = pockets.find(item => item.locked && item.name === 'Reboot戰士之戒');
        const ordinary = listed.find(item => item.tier === ring?.tier);
        if (ordinary) {
          record(`先顯示合法綠藍預覽 ${listed.length} 件`);
          queueMicrotask(() => {
            previewSlots.get(ordinary).setAttribute('data-ix', ring.index);
            record(`置換預覽索引 ${ordinary.index} → 已上鎖戒指 ${ring.index}，維持 ${listed.length} 件與品階`);
          });
        }
      }
    }
    drawBulk();
    wrapper.append(panel);
    shop.after(wrapper);
  }

  function draw() {
    const canvas = battle?.querySelector('.ix-mini canvas');
    if (!canvas || !battle.isConnected) return;
    const ctx = canvas.getContext('2d');
    if (presetMinimap) {
      const factor = Number(canvas.closest('.ix-mini').style.transform.match(/^scale\(([\d.]+)\)$/u)?.[1] ?? 1);
      drawNativeMinimap(ctx, currentMinimapRatio(factor));
      drawScene(battle.querySelector('#gl'));
      return;
    }
    if (nativeMini && !terraceTrial) {
      drawNativeMinimap(ctx);
      drawScene(battle.querySelector('#gl'));
      return;
    }
    if (terraceTrial) {
      drawTerraceSample(ctx);
      drawScene(battle.querySelector('#gl'));
      return;
    }
    if (temple) {
      drawTemple(ctx);
      drawScene(battle.querySelector('#gl'));
      return;
    }
    if (aqua) {
      drawAqua(ctx);
      drawScene(battle.querySelector('#gl'));
      return;
    }
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    if (iceRegression && iceTerrainVisible) {
      const padding = iceNative ? 15 : 12;
      const scale = Math.min((canvas.width - padding) / 5520, (canvas.height - padding) / 3820);
      ctx.fillStyle = 'rgba(255, 255, 255, .10)';
      for (const [x, y, rx, ry] of [[-1480, 0, 1280, 1250], [1480, 0, 1280, 1250],
        [0, 0, 750, 480], [0, -1300, 1190, 610], [0, 1300, 1190, 610]]) {
        ctx.beginPath();
        ctx.ellipse(canvas.width / 2 + x * scale, canvas.height / 2 + y * scale, rx * scale, ry * scale, 0, 0, 2 * Math.PI);
        ctx.fill();
      }
    }
    if (nestTrial) ctx.setTransform(2, 0, 0, 2, 0, 0);
    if (chest) dot(ctx, chest, '#ffd04b', true);
    if (gear) dot(ctx, gear, '#55ffaa', true);
    if (castPractice?.hasTarget) {
      ctx.fillStyle = '#ff4a4a';
      ctx.beginPath();
      ctx.arc((position.x + 0.037) * canvas.width, position.y * canvas.height, 1.5, 0, 2 * Math.PI);
      ctx.fill();
    }
    if (checkPickupRange && spawned) dot(ctx, distantMarker, '#ffd04b', true);
    if (nest) {
      const x = nest.x * 168;
      const y = nest.y * 132;
      ctx.strokeStyle = '#ffb43c';
      ctx.globalAlpha = 0.55;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(x, y, 9.5, 0, 2 * Math.PI);
      ctx.stroke();
      ctx.globalAlpha = 1;
      ctx.fillStyle = 'rgba(12,16,24,.85)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(x, y, 6.6, 0, 2 * Math.PI);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#ffb43c';
      ctx.font = '900 8px "Microsoft JhengHei",sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('蛋', x, y + 0.5);
    }
    if (!hidePlayer && iceNative) {
      const x = position.x * canvas.width;
      const y = position.y * canvas.height;
      ctx.beginPath();
      ctx.arc(x, y, 3.75, 0, Math.PI * 2);
      ctx.fillStyle = '#fff';
      ctx.fill();
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = '#000b';
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(canvas.width * 0.67, canvas.height * 0.57, 6.5, 0, Math.PI * 2);
      ctx.lineWidth = 1.75;
      ctx.strokeStyle = '#fff';
      ctx.stroke();
    } else if (!hidePlayer) dot(ctx, position, '#fff', false);
    if (extraWhiteDot) dot(ctx, extraWhiteDot, '#fff', false);
    if (nestTrial) ctx.resetTransform();
    drawScene(battle.querySelector('#gl, #cv'));
  }

  function sizeNativeMinimap(canvas, mini, zoom = nativeZoom, large = nativeMini !== 'medium') {
    const width = large ? 238 : 132;
    const height = large ? 187 : 104;
    const backing = gameDpr() * zoom;
    canvas.style.width = width + 'px';
    canvas.style.height = height + 'px';
    canvas.width = Math.round(width * backing);
    canvas.height = Math.round(height * backing);
    mini.classList.toggle('big', zoom > 1);
    mini.style.transform = zoom > 1 ? `scale(${zoom})` : '';
  }

  function drawNativeMinimap(ctx, ratio = nativeDpr()) {
    const { width, height } = ctx.canvas;
    const mark = (p, radius, fill, stroke, lineWidth = 1.2) => {
      ctx.beginPath();
      ctx.arc(p.x * width, p.y * height, radius * ratio, 0, Math.PI * 2);
      if (fill) {
        ctx.fillStyle = fill;
        ctx.fill();
      }
      if (stroke) {
        ctx.strokeStyle = stroke;
        ctx.lineWidth = lineWidth * ratio;
        ctx.stroke();
      }
    };
    ctx.clearRect(0, 0, width, height);
    if (nativeEnemies) for (const x of [0.55, 0.558, 0.565]) {
      mark({ x, y: 0.52 }, 1.5, '#ff4a4a');
    }
    if (gear) {
      const box = nativeMini === 'medium';
      const color = box ? '#ffd04b' : '#43caff';
      if (box) mark(gear, 8.7, null, 'rgba(255,208,75,.65)', 1.4);
      mark(gear, box ? 6.4 : 4.6, 'rgba(12,16,24,.82)', color, 1.6);
      mark(gear, 2.1, color);
    }
    if (!hidePlayer) mark(position, 3, '#fff', '#000b');
    if (extraWhiteDot) mark(extraWhiteDot, 3, '#fff', '#000b');
  }

  function drawTerraceSample(ctx) {
    const { width, height } = ctx.canvas;
    const scale = Math.min((width - 15) / 7893, (height - 15) / 7260);
    const centerX = width / 2 + 33.5 * scale;
    const centerY = height / 2 + 110 * scale;
    ctx.clearRect(0, 0, width, height);
    // 只重播地圖辨識所需的四個色塊與出生點周圍，與原場景素材獨立。
    for (const [x, y, rx, ry, color] of [[0, 0, 1140, 1020, '#d6c193'], [0, -2780, 700, 700, '#b78959'],
      [2960, 0, 600, 600, '#8992a8'], [-2960, 0, 600, 600, '#8abb76'], [0, 2560, 600, 600, '#d17794']]) {
      ctx.beginPath();
      ctx.ellipse(centerX + x * scale, centerY + y * scale, rx * scale, ry * scale, 0, 0, 2 * Math.PI);
      ctx.fillStyle = color;
      ctx.globalAlpha = .82;
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    if (gear) {
      ctx.beginPath();
      ctx.arc(gear.x * width, gear.y * height, 6.25, 0, 2 * Math.PI);
      ctx.lineWidth = 2;
      ctx.strokeStyle = '#55ffaa';
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.arc(position.x * width, position.y * height, 3.65, 0, 2 * Math.PI);
    ctx.fillStyle = '#fff';
    ctx.fill();
  }

  function drawTemple(ctx) {
    const { width, height } = ctx.canvas;
    ctx.clearRect(0, 0, width, height);
    const ratio = templePaintRatio();
    const markerRatio = templeNative ? ratio : templeDpr * templeZoom;
    const scale = templeMapScale(width, height, ratio);
    const ellipse = (x, y, rx, ry) => {
      const p = templeMapPoint({ x, y });
      ctx.beginPath();
      ctx.ellipse(p.x * width, p.y * height, rx * scale, ry * scale, 0, 0, Math.PI * 2);
      ctx.fill();
    };
    ctx.fillStyle = 'rgba(255,255,255,.10)';
    if (templeTrial !== 'wrong-map' && !temple.wrongMap) {
      for (const zone of templeRooms) ellipse(...zone);
      for (const [index, points] of templeHallways.entries()) {
        const radius = index % 2 ? 210 : 320;
        for (let i = 1; i < points.length; i += 1) {
          const a = points[i - 1];
          const b = points[i];
          ellipse((a.x + b.x) / 2, (a.y + b.y) / 2, Math.abs(a.x - b.x) / 2 + radius, Math.abs(a.y - b.y) / 2 + radius);
        }
      }
    }
    const marker = (point, color, ringRadius = 0, strokeWidth = ringRadius ? 2.3 : 1.2) => {
      ctx.beginPath();
      ctx.arc(point.x * width, point.y * height, (ringRadius || 3) * markerRatio, 0, Math.PI * 2);
      ctx.strokeStyle = ringRadius ? color : templeNative ? 'rgba(0,0,0,.8)' : 'rgba(0,0,0,.85)';
      ctx.lineWidth = strokeWidth * markerRatio;
      if (!ringRadius) {
        ctx.fillStyle = color;
        ctx.fill();
      }
      ctx.stroke();
    };
    if (chest) marker(chest, '#ffd04b', 5);
    // 拾取回放將一般畫布的裝備環按神殿畫布高度縮小。
    if (gear) marker(gear, '#55ffaa', temple.replayDrop && !templePickupTrial ? 5 * 104 / 132 : 5);
    if (potion && !temple.replayPotion) marker(potion, '#efeefe', 5);
    if (potion && temple.replayPotion && temple.replayPotion.source !== 'scene') {
      const fill = (radius, color) => {
        ctx.beginPath();
        ctx.arc(potion.x * width, potion.y * height, radius * markerRatio, 0, Math.PI * 2);
        ctx.fillStyle = color;
        ctx.fill();
      };
      fill(4, 'rgba(12,16,24,.82)');
      marker(potion, '#fff', 4, 1.4);
      if (temple.replayPotion.source !== 'empty') fill(2, '#ff5a6e');
    }
    if (templeTrial === 'missing' || temple.hidePlayer) return;
    const player = templeMapPoint(temple.marker);
    if (temple.markerMode === 'half') {
      player.x = (Math.floor(player.x * width) + 0.5) / width;
      player.y = (Math.floor(player.y * height) + 0.5) / height;
    }
    if (temple.markerMode === 'jump') player.x += Math.floor(performance.now() / 175) % 2 ? 0.13 : -0.13;
    marker(player, '#fff');
    if (temple.markerMode === 'double') marker({ x: player.x + 9 * markerRatio / width, y: player.y }, '#fff');
  }

  function tickTemple(dx, dy) {
    const now = performance.now();
    const world = temple.world;
    if (!temple.openingConfirmed && (dx || dy) && !temple.movedTooSoon) {
      record('失敗：起手技能尚未選定就走動');
      temple.movedTooSoon = true;
    }
    const next = { x: world.x + dx * 16, y: world.y + dy * 16 };
    const openHallways = (temple.encounter ?? 0) * 2 + 1;
    const passable = templeHallways.slice(0, openHallways).some((points, hallway) => points.slice(1).some((to, i) => {
      const from = points[i];
      const x = to.x - from.x;
      const y = to.y - from.y;
      const t = Math.max(0, Math.min(1, ((next.x - from.x) * x + (next.y - from.y) * y) / (x * x + y * y)));
      return Math.hypot(next.x - (from.x + t * x), next.y - (from.y + t * y)) <= (hallway % 2 ? 210 : 320);
    })) || (temple.encounter === 3 && Math.hypot((next.x - 3192) / 760, (next.y + 5202) / 560) <= 1);
    if (passable && !temple.stalled && (templeTrial !== 'blocked' || world.y > -190)) temple.world = next;
    if (temple.replayDrop && Math.hypot(temple.world.x - temple.replayDrop.x, temple.world.y - temple.replayDrop.y) <= 62) {
      temple.replayDrop = null;
      gear = null;
      record('拾取神殿附近裝備');
    }
    const healing = temple.replayPotion;
    if (healing && healing.source !== 'empty' && Math.hypot(temple.world.x - healing.x, temple.world.y - healing.y) <= 85) {
      temple.health.textContent = '[85/100]';
      temple.replayPotion = null;
      potion = null;
      record(healing.source === 'scene' ? '拾取神殿場景藥水' : '拾取神殿小地圖藥水');
    }
    if (!temple.updateAt || now - temple.updateAt >= 200) {
      temple.marker = { ...temple.world };
      temple.updateAt = now;
    }
    position = templeMapPoint(temple.world);
    if (templeTrial === 'interrupted' && !temple.interrupted && world.y < -550) {
      temple.interrupted = true;
      const dialog = node('section', '測試中的暫停彈窗');
      dialog.setAttribute('role', 'dialog');
      modal.replaceChildren(dialog);
      record('定位途中彈出對話');
      setTimeout(() => {
        record(keys.size === 0 ? '彈窗期間已放開方向鍵' : '失敗：彈窗期間仍按方向鍵');
        dialog.remove();
      }, 1000);
    }
    const nearTurn = Math.hypot(world.x - 600, world.y + 1496) <= 106;
    if (!nearTurn || dx || dy) temple.settleAt = 0;
    else temple.settleAt ||= now;
    if (!temple.arrived && temple.settleAt && now - temple.settleAt >= 400) {
      temple.arrived = true;
      record(`轉彎停鍵 (${world.x},${world.y})`);
      if (templeBossTrial) {
        if (noPickupTrial) {
          chest = templeMapPoint({ x: world.x + 360, y: world.y });
          gear = templeMapPoint({ x: world.x + 200, y: world.y - 230 });
          potion = templeMapPoint({ x: world.x + 140, y: world.y + 165 });
          const stats = node('div', '', 'ih-st');
          const row = node('div', '', 'gr');
          row.append(node('div', '70%', 'num'));
          stats.append(row);
          battle.append(stats);
          showPickupPrompt();
        }
        startTempleEncounter(0);
        if (templeTrial === 'boss-pickup-opening') showTemplePickups({ equipment: [340, 0] });
        draw();
        return;
      }
      if (noPickupTrial) {
        chest = templeMapPoint({ x: world.x + 360, y: world.y });
        gear = templeMapPoint({ x: world.x + 200, y: world.y - 230 });
        magnet = templeMapPoint({ x: world.x + 140, y: world.y + 165 });
        warning = { ...position, rx: 105, ry: 70 };
        showPickupPrompt();
        showTestUpgrade();
      }
      setTimeout(() => {
        record(`結算前位置 (${temple.world.x},${temple.world.y})`);
        end();
      }, noPickupTrial ? 2900 : 950);
    }
    if (templeBossTrial) {
      Object.assign(battle.dataset, { templeX: temple.world.x, templeY: temple.world.y,
        templeDirections: [...keys].filter(key => key.startsWith('Arrow')).join(' '), templePresses: temple.presses });
      tickTempleEncounter(now, dx, dy);
    }
    draw();
  }

  function drawScene(scene) {
    const ctx = scene.getContext('2d');
    ctx.fillStyle = '#294b39';
    ctx.fillRect(0, 0, scene.width, scene.height);
    if (warning) {
      const x = scene.width * 0.5 + (warning.x - position.x) * 6000;
      const y = scene.height * 0.49 + (warning.y - position.y) * 4500;
      ctx.fillStyle = 'rgba(255,40,30,.2)';
      ctx.strokeStyle = 'rgba(255,132,90,.95)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      if (warning.line) ctx.roundRect(x - warning.rx, y - warning.ry, 2 * warning.rx, 2 * warning.ry, Math.min(warning.rx, warning.ry));
      else ctx.ellipse(x, y, warning.rx, warning.ry, 0, 0, 2 * Math.PI);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = 'rgba(255,70,40,.38)';
      ctx.beginPath();
      if (warning.line) {
        const rx = warning.vertical ? warning.rx * 0.55 : warning.rx;
        const ry = warning.vertical ? warning.ry : warning.ry * 0.55;
        ctx.roundRect(x - rx, y - ry, 2 * rx, 2 * ry, Math.min(rx, ry));
      } else ctx.ellipse(x, y, warning.rx * 0.55, warning.ry * 0.55, 0, 0, 2 * Math.PI);
      ctx.fill();
    }
    const practiceBottle = temple?.replayPotion;
    if (potion && (!practiceBottle || practiceBottle.source === 'scene')) {
      const offsetX = practiceBottle ? (practiceBottle.x - temple.world.x) * scene.width / scene.clientWidth : (potion.x - position.x) * 6000;
      const offsetY = practiceBottle ? (practiceBottle.y - temple.world.y) * scene.height / scene.clientHeight : (potion.y - position.y) * 4500;
      const x = scene.width * 0.5 + offsetX - 13;
      const y = scene.height * 0.49 + offsetY - 21;
      for (const [dx, dy, w, h, color] of [[-2, -2, 5, 5, '#887744'], [4, 0, 5, 5, '#99aabb'],
        [7, 3, 9, 5, '#fff'], [6, 9, 15, 7, '#b00000'], [11, 16, 8, 4, '#700000']]) {
        ctx.fillStyle = color;
        ctx.fillRect(x + dx, y + dy, w, h);
      }
    }
    if (!magnet) return;
    const x = scene.width * 0.5 + (magnet.x - position.x) * 6000 - 8;
    const y = scene.height * 0.49 + (magnet.y - position.y) * 4500 - 4;
    for (const [dx, dy, color] of [[-2, -2, '#2047c5'], [0, 0, '#2047c5'], [5, -5, '#e9df2b'],
      [10, -4, '#e9df2b'], [15, -2, '#e9df2b'], [14, 1, '#e9df2b'], [16, 6, '#e9df2b'], [15, 10, '#e9df2b'],
      [6, 5, '#bf2225'], [10, 8, '#bf2225'], [8, 11, '#bf2225']]) {
      ctx.fillStyle = color;
      ctx.fillRect(x + dx - 1, y + dy - 1, 3, 3);
    }
  }

  function dot(ctx, point, color, ring) {
    ctx.beginPath();
    ctx.arc(point.x * 168, point.y * 132, ring ? 5 : 2.4, 0, 2 * Math.PI);
    if (ring) {
      ctx.lineWidth = 2.3;
      ctx.strokeStyle = color;
      ctx.stroke();
    } else {
      ctx.fillStyle = color;
      ctx.fill();
    }
  }

  function launchAqua() {
    aqua.notice = node('div', '', 'ih-next');
    aqua.bar = node('div', '', 'ih-boss');
    aqua.name = node('span', '最終 BOSS・海怒斯　Lv.145', 'ih-boss-n');
    aqua.percent = node('b', '100%', 'ih-boss-p');
    aqua.bar.append(aqua.name, aqua.percent);
    aqua.bar.hidden = true;
    battle.append(aqua.notice, aqua.bar);
    position = aquaTrial === 'melee' ? aquaMapPoint(118, 412)
      : aquaTrial === 'resume' ? aquaMapPoint(520, 234) : aquaMapPoint(320, 186);
    if (aquaTrial === 'potion') {
      const stats = node('div', '', 'ih-st');
      const healthRow = node('div', '', 'gr');
      const bar = node('div', '', 'g');
      healthFill = node('i', '', 'f');
      healthFill.style.transform = 'translateX(-29%)';
      bar.append(healthFill);
      healthRow.append(bar, node('div', '', 'num'));
      stats.append(healthRow);
      battle.append(stats);
    }
    if (aquaResumed) {
      setAquaStage('final');
    } else {
      cards('選一個起手技能', [['迴旋斬']], () => {
        aqua.hiddenSince = performance.now();
        aqua.notice.textContent = '最終 BOSS：0:09 後出現';
        record('倒數出現，最終血條隱藏');
      });
    }
  }

  function setAquaStage(stage) {
    aqua.stage = stage;
    aqua.stageAt = performance.now();
    aqua.attackAt = null;
    aqua.castLogged = false;
    aqua.percent.textContent = '100%';
    aqua.bar.hidden = false;
    if (stage === 'final' && aquaPriorityTrial) {
      aqua.deadFinalBar?.remove();
      aqua.deadFinalBar = null;
      aqua.phaseStartX = aquaChartPoint(position).x;
      if (aquaTrial !== 'priority-marker') {
        const finalBar = aqua.bar.cloneNode(true);
        finalBar.querySelector('.ih-boss-n').textContent = '最終 BOSS・海怒斯　Lv.145';
        aqua.finalPercent = finalBar.querySelector('.ih-boss-p');
        if (aquaTrial === 'priority-before') aqua.bar.before(finalBar);
        else aqua.bar.after(finalBar);
      }
    } else {
      aqua.name.textContent = stage === 'final' ? '最終 BOSS・海怒斯　Lv.145' : 'BOSS・海怒斯　Lv.135';
    }
    if (stage === 'regular' && aquaTrial === 'priority-marker') {
      aqua.deadFinalBar = aqua.bar.cloneNode(true);
      aqua.deadFinalBar.querySelector('.ih-boss-n').textContent = '最終 BOSS・海怒斯　Lv.145';
      aqua.deadFinalBar.querySelector('.ih-boss-p').textContent = '0%';
      aqua.bar.after(aqua.deadFinalBar);
      record('東側活王、0% 終王血條與洞窟紅點同時存在');
    }
    aqua.notice.textContent = stage === 'blocked' ? '最終 BOSS：打倒場上的 BOSS 後出現'
      : stage === 'regular' ? '最終 BOSS：0:04 後出現' : aquaPriorityTrial ? '最終 BOSS：0:01 後出現' : '';
    record(stage === 'final' ? '洞窟出現最終海怒斯' :
      stage === 'blocked' ? '終王登場受阻，東側同名海怒斯是前置' : '東側同名海怒斯出現，只有倒數');
    if (stage === 'final' && aquaTrial === 'obscured') record('終王位置被裝備標記完全遮住，仍可見正式主血條');
  }

  function drawAqua(ctx) {
    ctx.setTransform(aquaPixelRatio, 0, 0, aquaPixelRatio, 0, 0);
    ctx.clearRect(0, 0, aquaCanvas.width, aquaCanvas.height);
    ctx.save();
    const origin = aquaMapPoint(0, 0);
    ctx.translate(origin.x * aquaCanvas.width, origin.y * aquaCanvas.height);
    ctx.scale(aquaMiniScale, aquaMiniScale);
    ctx.fillStyle = 'rgba(255,255,255,.10)';
    ctx.fill(aquaIsOpen);
    ctx.restore();
    const mark = (point, color, radius, stroke = '') => {
      ctx.beginPath();
      ctx.arc(point.x * aquaCanvas.width, point.y * aquaCanvas.height, radius, 0, 2 * Math.PI);
      if (color) {
        ctx.fillStyle = color;
        ctx.fill();
      }
      if (stroke) {
        ctx.lineWidth = 1.2;
        ctx.strokeStyle = stroke;
        ctx.stroke();
      }
    };
    for (const [x, y] of [[257, 323], [260, 329], [264, 326], [267, 330]]) {
      mark(aquaMapPoint(x, y), '#ff4a4a', 1.5);
    }
    mark(aquaMapPoint(295, 296), '#ff9a2e', 2.6, 'rgba(0,0,0,.75)');
    if (aqua.stage) {
      const radius = 4 + Math.sin((performance.now() - aqua.stageAt) / 160) * 0.8;
      const boss = aqua.stage === 'final' ? aquaFinal : aquaEast;
      const obscured = aqua.stage === 'final' && (aquaTrial === 'obscured' || (aquaPriorityTrial && aquaTrial !== 'priority-marker'));
      if (obscured) mark(aquaMapPoint(...boss), '#15131e', 6.2, '#ff3b3b');
      else if (!aqua.markerHiddenAt || performance.now() - aqua.markerHiddenAt >= 1900) {
        mark(aquaMapPoint(...boss), '#ff3b3b', radius, 'rgba(0,0,0,.75)');
      }
      if (aqua.deadFinalBar) mark(aquaMapPoint(...aquaFinal), '#ff3b3b', 4.5, 'rgba(0,0,0,.75)');
      if (aqua.stage === 'final') {
        if (aquaPriorityTrial) mark(aquaMapPoint(...aquaEast), '#ff3b3b', 4, 'rgba(0,0,0,.75)');
        mark(aquaMapPoint(193, 404), '#ff3b3b', 4, 'rgba(0,0,0,.75)');
        mark(aquaMapPoint(490, 352), '', 5, '#ff3b3b');
      }
    } else if (aqua.hiddenSince) {
      mark(aquaMapPoint(...aquaFinal), '#ff3b3b', 4, 'rgba(0,0,0,.75)');
    }
    mark(position, '#fff', 3, 'rgba(0,0,0,.75)');
  }

  function tickAqua(dx, dy) {
    const now = performance.now();
    if (aquaTrial === 'melee') {
      const control = document.getElementById('tuohuang-farm-controls')?.shadowRoot?.getElementById('start');
      if (!control?.disabled) return draw();
      const point = aquaChartPoint(position);
      const range = Math.hypot(point.x - aquaFinal[0], point.y - aquaFinal[1]) * 16.9;
      if (!aqua.meleeWaitAt && !dx && !dy && range > 75 && aqua.percent.textContent === '100%') {
        aqua.meleeWaitAt = now;
        record(`首次停在距王 ${Math.round(range)} world，王血維持 100%`);
      }
      if ((dx || dy) && !aqua.meleeMoved) {
        aqua.meleeMoved = true;
        const waited = aqua.meleeWaitAt ? now - aqua.meleeWaitAt : 0;
        const stillFull = aqua.percent.textContent === '100%';
        record(waited >= 2050 && stillFull
          ? `王血持平 ${(waited / 1000).toFixed(2)} 秒，助手自行再靠近`
          : '失敗：助手尚未完成首次停步判定即移動');
      }
    }
    if (!aqua.stage && aqua.hiddenSince) {
      const elapsed = now - aqua.hiddenSince;
      if (aquaPriorityTrial && elapsed >= 750 && !aqua.zeroBar) {
        aqua.zeroBar = true;
        aqua.bar.hidden = false;
        aqua.percent.textContent = '0%';
        record('出現 0% 的最終海怒斯血條');
      }
      if (aquaPriorityTrial && elapsed >= 1650 && !aqua.unrelatedBar) {
        aqua.unrelatedBar = true;
        aqua.name.textContent = 'BOSS・其他首領　Lv.145';
        aqua.percent.textContent = '100%';
        aqua.notice.textContent = '最終 BOSS・海怒斯　Lv.145 已被擊倒';
        record('場上有其他首領，提示為海怒斯擊殺');
      }
      if (elapsed >= (aquaPriorityTrial ? 2550 : 1500)) setAquaStage('regular');
    }
    if (aqua.stage === 'regular' && !aquaPriorityTrial && now - aqua.stageAt >= 1800) {
      setAquaStage(aquaTrial === 'blocked' ? 'blocked' : 'final');
    }
    const from = aquaChartPoint(position);
    const norm = Math.hypot(dx, dy) || 1;
    const next = { x: from.x + 0.65 * dx / norm, y: from.y + 0.65 * dy / norm };
    if (aquaCollision.isPointInPath(aquaIsOpen, next.x, next.y) || aquaPaths.some(({ radius, path }) => {
      aquaCollision.lineWidth = radius * 2;
      return aquaCollision.isPointInStroke(path, next.x, next.y);
    })) {
      position = aquaMapPoint(next.x, next.y);
    } else if (!aqua.hitCoast) {
      aqua.hitCoast = true;
      record('失敗：碰到不可通行的海岸');
    }
    const actual = aquaChartPoint(position);
    if (!aqua.stage && !aqua.earlyMove && Math.hypot(actual.x - 320, actual.y - 186) > 29) {
      aqua.earlyMove = true;
      record('失敗：場上沒有存活的海怒斯時已離開開場巡邏範圍');
    }
    if (aquaPriorityTrial && aqua.stage === 'regular' && actual.x >= 335 &&
        Math.hypot(actual.x - aquaEast[0], actual.y - aquaEast[1]) <= 155) {
      record('倒數仍在時，確實向東靠近海怒斯');
      setAquaStage('final');
    }
    if (aquaPriorityTrial && aqua.stage === 'final' && !aqua.turnedWest && actual.x < aqua.phaseStartX - 6) {
      aqua.turnedWest = true;
      record('東側海怒斯仍存活，已改往西側洞窟');
    }
    if (aquaTrial === 'priority-marker' && aqua.stage === 'final') {
      if (!aqua.markerHiddenAt && Math.hypot(actual.x - aquaFinal[0], actual.y - aquaFinal[1]) <= 20) {
        aqua.markerHiddenAt = now;
        aqua.markerHiddenX = actual.x;
        record('玩家白點靠近後，短暫遮住洞窟紅點');
      }
      if (aqua.markerHiddenAt && now - aqua.markerHiddenAt < 1900 && actual.x > aqua.markerHiddenX + 4) {
        if (!aqua.turnedDuringOcclusion) record('失敗：洞窟紅點被遮住時掉頭回東側');
        aqua.turnedDuringOcclusion = true;
      }
    }
    const insideCave = point => point.x < 205 && point.y > 390;
    if (aqua.stage === 'final' && !aqua.crossedCave && !insideCave(from) && insideCave(actual)) {
      aqua.crossedCave = true;
      record('沿南側狹窄水道進入洞窟');
    }
    if (aqua.stage === 'final' && aquaTrial !== 'melee' && !aqua.travelCard && next.y > 270) {
      aqua.travelCard = true;
      cards('本局等級提升！', [['快速舞斬']], () => {
        if ([...keys].some(key => key.startsWith('Arrow'))) record('失敗：選卡時方向鍵仍被按住');
        record('途中選卡完成，繼續打王');
      });
    }
    if (aqua.stage === 'final' && aquaTrial === 'warning' && !aqua.warned && next.y > 290) {
      aqua.warned = true;
      warning = { x: position.x, y: position.y, rx: 78, ry: 62, until: now + 2400 };
      record('追王途中玩家腳下出現紅色預警');
    }
    if (aqua.stage === 'final' && aquaTrial === 'potion' && !aqua.potionSpawned && next.y > 283) {
      aqua.potionSpawned = true;
      potion = { x: position.x + 0.022, y: position.y };
      healthFill.style.transform = 'translateX(-30%)';
      record('追王途中血量降到 70%，右側出現藥水');
    }
    if (potion && Math.hypot(position.x - potion.x, position.y - potion.y) < 0.010) {
      potion = null;
      healthFill.style.transform = 'translateX(-10%)';
      record('先撿到藥水，血量回到 90%');
    }
    if (warning && now >= warning.until) warning = null;
    if (aqua.stage === 'final' || aqua.stage === 'blocked') {
      const target = aqua.stage === 'final' ? aquaFinal : aquaEast;
      const range = Math.hypot(actual.x - target[0], actual.y - target[1]);
      const attackRange = aquaTrial === 'melee' ? 75 / 16.9 : 8;
      if (range <= attackRange && !dx && !dy) {
        aqua.attackAt ||= now;
        if (!aqua.castLogged && now - aqua.attackAt >= 320) {
          aqua.castLogged = true;
          if (aquaTrial === 'melee') {
            record(`第二次停在距王 ${Math.round(range * 16.9)} world，放開方向鍵且王血開始下降`);
          } else {
            record(aqua.stage === 'final' ? '進入洞窟攻擊範圍，放開方向鍵並由遊戲自動攻擊' : '東側前置王在停步自動攻擊後倒下');
          }
        }
        if (aquaTrial !== 'priority-marker') {
          (aqua.finalPercent ?? aqua.percent).textContent = `${Math.max(1, Math.ceil(100 - (now - aqua.attackAt) / 14))}%`;
        }
        if (now - aqua.attackAt >= 1500) {
          if (aqua.stage === 'blocked') setAquaStage('final');
          else {
            if (potion) record('失敗：打王前未優先撿藥水');
            record('最終海怒斯倒下，由副本結算');
            end();
          }
        }
      } else {
        aqua.attackAt = null;
      }
    }
    draw();
  }

  document.addEventListener('keydown', event => {
    if (!event.isTrusted && fixturePhase === 'result' && /^(?:Enter|Arrow)/u.test(event.code)) {
      record(`失敗：從結算送出 ${event.code}`);
    }
    keys.add(event.code);
    if (templeBossTrial && temple && /^Arrow/u.test(event.code)) temple.presses += 1;
    if (temple && /^Arrow/u.test(event.code) && !temple.beganWalking) {
      temple.beganWalking = true;
      record(`時間神殿第一個方向鍵 ${event.code}`);
    }
    if (noPickupTrial && !temple && battle?.isConnected && /^Arrow/u.test(event.code)) {
      record(`失敗：站樁不拾取發送 ${event.code}`);
    }
    if (hud.innerText.includes(fixtureJob)) {
      if (event.code === 'ArrowRight') campWalkAt ||= performance.now();
      if (event.code === 'KeyF') openMerchant();
    }
  });
  document.addEventListener('keyup', event => keys.delete(event.code));

  function tickCastPractice(dx, dy) {
    const now = performance.now();
    const cast = castPractice;
    const moving = dx || dy;
    position.x += dx * 0.0006;
    position.y += dy * 0.0006;
    if (moving && !cast.firstWalkAt) {
      cast.firstWalkAt = now;
      record('追裝備時方向鍵持續按住');
    }
    if (cast.firstWalkAt && !cast.contactAt && now - cast.firstWalkAt >= 1200) {
      cast.contactAt = now;
      cast.hasTarget = castTrial !== 'no-target';
      record(cast.hasTarget ? '小地圖出現鄰近活怪' : '附近沒有怪物');
    }
    if (!moving && cast.firstWalkAt && !cast.contactAt) record('失敗：目標出現前停步');
    if (cast.hasTarget && !cast.nextCast) {
      cast.quietAt = moving ? 0 : cast.quietAt || now;
      if (cast.missed && moving && !cast.repositioned) {
        cast.repositioned = true;
        record('未施放後繼續走位');
      }
      const canCastWhileMoving = cast.slot.classList.contains('mv');
      if (!cast.slot.classList.contains('off') && (canCastWhileMoving ? moving : cast.quietAt && now - cast.quietAt >= 500)) {
        if (castTrial === 'retry' && !cast.repositioned) {
          if (!cast.missed) {
            cast.missed = { ...position };
            record('首次站定未施放');
          }
        } else {
          if (cast.missed && Math.hypot(position.x - cast.missed.x, position.y - cast.missed.y) < 0.018) {
            record('失敗：未實際拉開距離就再次嘗試施放');
          }
          cast.nextCast = now;
          cast.mask.style.transform = 'scaleY(1)';
          cast.cooldown.textContent = '5.0';
          record(`施放 ${cast.name}，開始冷卻`);
        }
      }
    }
    if (moving && !cast.finished && (cast.nextCast || (cast.contactAt && now - cast.contactAt >= 900 &&
        ['off', 'no-target'].includes(castTrial)))) {
      cast.finished = true;
      record('保留走位');
    }
    if (!moving && cast.contactAt && !cast.finished && ['off', 'moving', 'no-target'].includes(castTrial)) {
      record('失敗：非站定模式或無目標停步');
    }
    draw();
  }

  function tickHeroCastTrial(dx, dy) {
    const now = performance.now();
    const cast = castPractice;
    const moving = dx || dy;
    const noPickup = heroCastTrial === 'no-pickup';
    const step = heroCastTrial === 'repeat' ? 0.00065 : 0.0013;
    const blockDuring = heroCastTrial === 'blocked-pickup' ? '去程' : heroCastTrial === 'blocked-local' ? '當地巡走' : null;
    if (moving && cast.stage === blockDuring) cast.blockFrom ??= now + 270;
    const blocked = cast.stage === blockDuring && now >= cast.blockFrom && !cast.unblocked;
    if (blocked && !cast.blockLogged) {
      cast.blockLogged = true;
      record(`${cast.stage}遇到暫時封路，近怪持續存在`);
    }
    if (blocked && (heroCastTrial === 'blocked-local' ? !moving && now - cast.blockFrom >= 1750 : dy)) {
      cast.unblocked = true;
      record(heroCastTrial === 'blocked-local' ? '回程受阻後已放鍵' : `${cast.stage}偵測到受阻，開始繞路`);
    }
    if (!blocked || cast.unblocked) {
      position.x += step * dx;
      position.y += step * dy;
    }
    battle.dataset.castPosition = `${position.x.toFixed(4)},${position.y.toFixed(4)}`;
    battle.dataset.castKeys = [...keys].filter(key => key.startsWith('Arrow')).join(' ');
    if (moving && cast.stage === '去程') cast.firstWalkAt ||= now;
    if (moving && cast.stage === '當地巡走' && !cast.localWalked) {
      cast.localWalked = true;
      record('拾取後在當地小範圍走位');
    }
    if (gear && Math.hypot(gear.x - position.x, gear.y - position.y) < 0.009) {
      gear = null;
      cast.stage = fixtureOptions.has('hero-near') ? '拾取處' : '當地巡走';
      cast.quietAt = 0;
      record(`拾取掉落裝備，進入${cast.stage}`);
    }
    const homeDistance = Math.hypot(position.x - 0.5, position.y - 0.5);
    if (cast.stage === '當地巡走' && homeDistance <= 0.018 && !cast.retraced) {
      cast.retraced = true;
      record('拾取後回到固定中心');
    }
    if (cast.nextCast && moving && cast.heldAfterCast) {
      cast.heldAfterCast = false;
      record(`冷卻期間恢復方向鍵（${Math.round(now - cast.castAt)} ms）`);
    }
    if (cast.nextCast && now >= cast.nextCast && (noPickup || cast.stage !== cast.castStage)) {
      cast.nextCast = 0;
      cast.attempted = false;
      cast.mask.style.transform = 'scaleY(0)';
      cast.cooldown.textContent = '';
      record(`技能冷卻結束（${cast.stage}）`);
    }
    const contact = noPickup ? now - cast.startedAt >= 900 : cast.stage === '去程' ?
      cast.firstWalkAt > 0 && now - cast.firstWalkAt >= 175 : cast.stage === '拾取處' || cast.localWalked;
    if (!contact || moving) {
      cast.quietAt = 0;
      cast.attempted = false;
    } else {
      cast.quietAt ||= now;
    }
    const quietMs = cast.quietAt ? now - cast.quietAt : 0;
    cast.hasTarget = contact && heroCastTrial !== 'no-marker' &&
      (heroCastTrial !== 'flicker' || quietMs < 65 || quietMs >= 435);
    if (cast.hasTarget && contact && !cast.contactAt) {
      cast.contactAt = now;
      record('近身活怪進入範圍');
    }
    if (!cast.hasTarget && contact && heroCastTrial === 'flicker' && !cast.occluded && quietMs >= 65) {
      cast.occluded = true;
      record('近身活怪仍在，怪點暫被遮住');
    }
    if (heroCastTrial === 'priority') {
      if (!cast.warningShown && quietMs >= 140) {
        cast.warningShown = true;
        warning = { ...position, rx: 86, ry: 74 };
        record('站定時腳下出現紅色預警');
      }
      if (warning && !cast.casts && moving && !cast.warningInterrupted) {
        cast.warningInterrupted = true;
        record('失敗：紅圈出現後提早中斷站定');
      }
      if (potion && Math.hypot(position.x - potion.x, position.y - potion.y) < 0.010) {
        potion = null;
        warning = null;
        healthFill.style.transform = 'translateX(-10%)';
        record('撿到優先補血藥水');
      }
    }
    const settleMs = heroCastTrial === 'delayed' ? 775 : 500;
    if (!cast.nextCast && quietMs >= settleMs && !cast.attempted && !cast.slot.classList.contains('off')) {
      cast.attempted = true;
      cast.attempts += 1;
      if (blocked || (heroCastTrial === 'repeat' && cast.attempts <= 2)) {
        record(`第 ${cast.attempts} 次完整站定未施放`);
      } else {
        cast.nextCast = now + 650;
        cast.castAt = now;
        cast.castStage = cast.stage;
        cast.heldAfterCast = true;
        if (heroCastTrial !== 'unknown-map') cast.mask.style.transform = 'scaleY(1)';
        if (heroCastTrial !== 'delayed') cast.cooldown.textContent = '0.7';
        cast.casts += 1;
        record(`第 ${cast.casts} 次究極突刺進入冷卻（${cast.stage}，站定 ${Math.round(quietMs)} ms）`);
        if (heroCastTrial === 'priority' && cast.casts === 1) {
          potion = { x: position.x - 0.026, y: position.y };
          healthFill.style.transform = 'translateX(-30%)';
          record('血量降到 70%，地上出現藥水');
        }
      }
    }
    draw();
  }

  function tickPickupCorridor(dx, dy) {
    const scenario = pickupCorridor;
    const now = performance.now();
    const moving = dx || dy;
    const next = { x: position.x + 0.0021 * dx, y: position.y + 0.0021 * dy };
    // 兩條通道呈直角，最後一小段封路時仍可選卡。
    const passable = next.y >= 0.476 && next.x >= 0.47 && next.x <= 0.633 &&
      (next.y <= 0.524 || (next.x >= 0.575 && next.y <= 0.657));
    if (passable && !scenario.locked) position = next;
    battle.dataset.corridorState = `${scenario.stage} (${position.x.toFixed(3)}, ${position.y.toFixed(3)}) [${[...keys].join(' ')}]`;
    if (scenario.stage === 'outbound' && openingQuietAt && now - openingQuietAt >= 700) {
      scenario.stage = 'corner';
      gear = { x: 0.60, y: 0.50 };
      if (pickupCorridorTrial === 'blocked-pickup') {
        scenario.locked = true;
        record('第 2 場中央附近的裝備掉落後封路');
      }
    }
    if (gear && Math.hypot(gear.x - position.x, gear.y - position.y) < 0.013) {
      gear = null;
      if (pickupCorridorTrial === 'blocked-pickup') {
        record('第 2 場解封後撿到原裝備');
        end();
        return;
      }
      if (scenario.stage === 'corner') {
        scenario.stage = 'far-side';
        gear = { x: 0.60, y: 0.63 };
        record('經過轉角，第二件裝備出現在通道末端');
      } else if (scenario.stage === 'far-side') {
        scenario.pickedAt = now;
        scenario.stage = 'nearby';
        if (sealedCorridor) {
          scenario.locked = true;
          gear = { x: 0.628, y: 0.65 };
        }
        record('第 2 場撿到通道末端裝備');
      } else if (scenario.stage === 'nearby') {
        scenario.pickedAt = now;
        record('第 2 場解封後撿到通道末端的下一件裝備');
      }
    }
    if (scenario.stage === 'nearby') {
      if (moving && scenario.locked && !scenario.blocked) {
        scenario.blocked = true;
        record('第 2 場附近拾取路線遇到障礙');
      }
      if (!moving && scenario.locked && scenario.blocked) scenario.releasedAt ||= now;
      else scenario.releasedAt = 0;
      if (scenario.releasedAt && now - scenario.releasedAt >= 200 && !scenario.cardShown) {
        scenario.cardShown = true;
        cards('本局等級提升！Lv. 3', [['反射之盾']], () => record('第 2 場封路期間完成升級選卡'));
      }
      if (!gear && position.x >= 0.575 && position.y <= 0.524 && !scenario.roundedCorner) {
        scenario.roundedCorner = true;
        record('第 2 場回程通過直角轉角');
      }
      if (!gear && Math.hypot(position.x - 0.50, position.y - 0.50) <= 0.018) {
        record('第 2 場拾取後回到固定中心');
        end();
      }
    }
    if (scenario.stage === 'far-side' && Math.hypot(position.x - 0.50, position.y - 0.50) <= 0.027 && !scenario.earlyReturn) {
      scenario.earlyReturn = true;
      record('失敗：相鄰掉落還在時過早回程');
    }
    draw();
  }

  setInterval(() => {
    if (!battle?.isConnected || modal.childElementCount) return;
    if (!pickupCorridor && !spawned && openingQuietAt && performance.now() - openingQuietAt >= 1400) {
      spawned = true;
      if (nestTrial) {
        nest = { x: 0.60, y: 0.50 };
        nestOnlyUntil = performance.now() + 1400;
        record('龍蛋巢出現');
      } else if (pickupRouteTrial) {
        warning = null;
        healthFill.style.transform = 'translateX(-30%)';
        record('血量降到 70%');
      } else {
        // 三個拾取點的直接路徑都避開原點，能區分折返和正常前往下一件。
        chest = standingEdge ? { x: 0.478, y: 0.544 } : distantLoot ? { x: 0.705, y: 0.51 } : { x: 0.551, y: 0.5 };
        gear = standingTrial ? null : distantLoot ? { x: 0.64, y: 0.65 } : { x: 0.50, y: 0.542 };
        magnet = standingEdge ? { x: 0.465, y: 0.50 } : potionTrial ? { x: 0.522, y: 0.516 }
          : distantLoot ? { x: 0.553, y: 0.554 } : { x: 0.534, y: 0.518 };
        record('首次掉落');
        if (potionTrial) {
          healthFill.style.transform = 'translateX(-30%)';
          record('血量降到 70%');
        }
      }
    }
    const dx = Number(keys.has('ArrowRight')) - Number(keys.has('ArrowLeft'));
    const dy = Number(keys.has('ArrowDown')) - Number(keys.has('ArrowUp'));
    if (heroCastTrial) return tickHeroCastTrial(dx, dy);
    if (castPractice) return tickCastPractice(dx, dy);
    if (temple) return tickTemple(dx, dy);
    if (aqua) return tickAqua(dx, dy);
    if (pickupCorridor) return tickPickupCorridor(dx, dy);
    const step = pickupRouteTrial ? 0.00075 : 0.0021;
    position.x += step * dx;
    position.y += step * dy;
    if (autoResumeTrial) Object.assign(battle.dataset, { playerX: String(position.x), playerY: String(position.y) });
    if (pickupRouteTrial) {
      const now = performance.now();
      position.y = Math.max(0.47, Math.min(0.53, position.y));
      if (spawned && potion && dx < 0 && !pickupChaseAt) {
        pickupChaseAt = now;
        record('已出發追拾取：走向補血藥水');
        if (warningTrial === 'pickup') {
          warning = { x: 0.47, y: 0.5, rx: 45, ry: 3800, line: true, vertical: true };
          record('拾取途中，玩家和藥水之間出現紅帶');
        }
      }
      if (warning?.line && !pickupCrossedBand && (warning.x - position.x) * 6000 > warning.rx) {
        pickupCrossedBand = true;
        record('穿過仍在地上的紅帶');
      }
    }
    if (nestTrial) {
      const now = performance.now();
      const stationaryNest = nestTrial === 'stationary';
      const centerDistance = Math.hypot(position.x - 0.5, position.y - 0.5);
      if (nestOnlyUntil) {
        if (stationaryNest ? dx || dy : centerDistance > 0.05) {
          record(stationaryNest ? '失敗：只有龍蛋時發出方向鍵' : '失敗：為龍蛋走出固定中心的巡邏範圍');
          nestOnlyUntil = 0;
        } else if (now >= nestOnlyUntil) {
          record(stationaryNest ? '只有龍蛋時保持原位' : '只有龍蛋時留在固定中心附近');
          nestOnlyUntil = 0;
          gear = stationaryNest ? { x: 0.50, y: 0.548 } : { x: 0.58, y: 0.65 };
          record('龍蛋仍在，另有真正裝備掉落');
        }
      }
      if (gear && Math.hypot(gear.x - position.x, gear.y - position.y) < 0.013) {
        gear = null;
        nestLootAt = now;
        record('龍蛋仍在，已撿到真正裝備');
      }
      const atLoot = Math.hypot(position.x - 0.5, position.y - 0.548) <= 0.015;
      if (stationaryNest && nestLootAt && position.y < 0.519) {
        record('失敗：撿到裝備後返回原位');
        end();
      } else if (nestLootAt && (stationaryNest ? now - nestLootAt >= 1100 && atLoot && !dx && !dy : centerDistance <= 0.018)) {
        record(stationaryNest ? '龍蛋仍在，拾取後站樁' : '龍蛋仍在，拾取後回到固定中心');
        end();
      }
      draw();
      return;
    }
    const sincePickup = performance.now() - lastStandingPickupAt;
    if (standingTrial && lastStandingPickupAt && sincePickup >= 330 && sincePickup <= 540 && (dx || dy)) {
      record('失敗：拾取後未停在原地');
    }
    if (standingTrial && !standingEdge && standingPickups === 2 && sincePickup >= 330 && (dx || dy)) record('最後一件拾取後走動');
    if (!spawned && !movedBeforeDrops && (position.x !== 0.5 || position.y !== 0.5)) {
      movedBeforeDrops = true;
      record('開場無掉落時走動');
    }
    const centerDistance = Math.hypot(position.x - 0.5, position.y - 0.5);
    if (standingEdge && spawned) {
      battle.dataset.stationaryDistance = String(centerDistance);
      battle.dataset.stationaryKeys = [...keys].filter(key => /^Arrow/u.test(key)).join(' ');
      if (centerDistance > 0.070) record('失敗：走出原站樁點的近距離範圍');
      const pickups = standingPickups + Number(!magnet);
      if (pickups && centerDistance <= 0.014) record('失敗：拾取後折返原站樁點');
      if (pickups > standingStops && sincePickup >= 330 && !dx && !dy) {
        standingStops = pickups;
        record(`第 ${pickups} 件拾取後就地停步`);
      }
    }
    if (!crossedPatrol && centerDistance > 0.067) {
      crossedPatrol = true;
      record('超出中央待機範圍');
    }
    if (checkPickupRange && !exceededPickupRange && centerDistance > 0.23) {
      exceededPickupRange = true;
      record('追出拾取範圍');
    }
    const status = document.getElementById('tuohuang-farm-controls')?.shadowRoot?.querySelector('[role=status]')?.textContent;
    if (potion && Math.hypot(potion.x - position.x, potion.y - position.y) < 0.011) {
      potion = null;
      healthFill.style.transform = 'translateX(-10%)';
      record('撿到藥水，血量回到 90%');
      if (pickupRouteTrial) {
        record(`藥水路線耗時 ${Math.round(performance.now() - pickupChaseAt)} ms`);
        end();
        return;
      }
    }
    if (status?.includes('優先走向磁鐵') && !sawMagnet) {
      sawMagnet = true;
      record('辨識磁鐵');
    }
    if (magnet && Math.hypot(magnet.x - position.x, magnet.y - position.y) < 0.011) {
      magnet = null;
      if (standingTrial) lastStandingPickupAt = performance.now();
      record('撿到磁鐵');
    }
    if (chest && Math.hypot(chest.x - position.x, chest.y - position.y) < 0.013) {
      chest = null;
      record('走到寶箱');
      const layer = node('div', '', 'modal-layer');
      layer.append(button('開啟寶箱', () => {
        record('開啟寶箱');
        cards('BUFF 寶箱：選一個（整局有效）', rewardPool[(round - 1) % rewardPool.length], () => {
          if (!standingTrial) return;
          lastStandingPickupAt = performance.now();
          standingPickups += 1;
          if (standingPickups === 1) chest = standingEdge ? { x: 0.526, y: 0.538 } : { x: 0.56, y: 0.63 };
          if (standingEdge && standingPickups === 2) {
            chest = { x: 0.68, y: 0.50 };
            record('第三箱出現在原站樁點附近範圍外');
          }
        });
      }));
      modal.replaceChildren(layer);
    }
    if (gear && Math.hypot(gear.x - position.x, gear.y - position.y) < 0.013) {
      gear = null;
      record('走到裝備');
    }
    if (standingTrial) {
      if (!standingEdge && standingPickups === 2 && !magnet && sincePickup > 1000) {
        record('拾取完成後原地等待');
        end();
      }
    } else if (!pickupRouteTrial && spawned && !chest && !gear && !magnet && !modal.childElementCount) {
      end();
    }
    draw();
  }, 24);
  if (sealedCorridor || pickupCorridorTrial === 'blocked-pickup') {
    document.body.prepend(button('測試解除封路', () => {
      if (pickupCorridor) pickupCorridor.locked = false;
    }));
  }
  if (autoResumeTrial) {
    const controls = node('div', '', 'fixture-battle-controls');
    controls.setAttribute('aria-label', '測試控制');
    controls.dataset.directionPresses = '0';
    if (nativeMini) controls.append(
      button('重播小地圖的紅色敵群', () => { nativeEnemies = true; draw(); }),
      button('重播小地圖掉落', () => { gear = { x: 0.554, y: 0.50 }; draw(); }));
    if (terraceTrial) controls.append(
      button('露臺外圍掉落', () => { gear = { x: 0.663, y: 0.608 }; draw(); }),
      button('露臺中央掉落', () => { gear = { x: 0.548, y: 0.514 }; draw(); }));
    if (terraceTrial || iceRegression) controls.append(button('模擬玩家進入安全拾取區', () => {
      position = terraceTrial ? { x: 0.504, y: 0.514 } : { x: 0.50, y: 0.50 };
      draw();
    }));
    if (iceRegression) controls.append(
      button('顯示冰原地形', () => { iceTerrainVisible = true; draw(); }),
      button('冰原近處裝備', () => { gear = { x: 0.545, y: 0.50 }; draw(); }),
      button('冰原邊緣裝備', () => { gear = { x: startPlayerX === 0.5 ? 0.69 : 0.90, y: 0.50 }; draw(); }),
      button('冰原延遲顯示升級', () => {
        cards('本局等級提升！Lv. 3', [
          ['落葉斬', '藍色強化', '', 0, 'Lv. 1 → 2'],
          ['迴旋斬', '金色強化', '', 0, 'Lv. 2 → 3', 2900],
        ], () => {});
      }));
    document.addEventListener('keydown', event => {
      if (!event.isTrusted && battle?.isConnected && /^Arrow/u.test(event.code)) {
        controls.dataset.directionPresses = String(Number(controls.dataset.directionPresses) + 1);
      }
    });
    controls.append(button('模擬結算', () => { if (battle?.isConnected) end(); }),
      button('切換遮罩', () => {
        if (document.querySelector('.fixture-overlay')) return document.querySelector('.fixture-overlay').remove();
        const overlay = node('div', '', 'fixture-overlay');
        Object.assign(overlay.style, { position: 'fixed', inset: '200px 0 0', zIndex: '100', background: '#1118' });
        document.body.append(overlay);
      }),
      button('移除玩家白點', () => { hidePlayer = true; extraWhiteDot = null; draw(); }),
      button('顯示玩家白點', () => { hidePlayer = false; extraWhiteDot = null; draw(); }),
      button('模擬附近掉落', () => {
        gear = presetMinimap ? { x: position.x + 0.045, y: position.y } :
          { x: startPlayerX === 0.5 ? 0.65 : startPlayerX - 0.045, y: 0.50 };
        draw();
      }),
      button('移除掉落裝備', () => { gear = null; draw(); }),
      button('短暫顯示單一近點', () => {
        extraWhiteDot = { x: 0.52, y: 0.55 };
        hidePlayer = true;
        draw();
        setTimeout(() => { extraWhiteDot = null; draw(); }, 175);
      }),
      button('顯示兩個白點', () => {
        position = { x: 0.79, y: 0.5 };
        extraWhiteDot = { x: 0.52, y: 0.55 };
        hidePlayer = false;
        draw();
      }),
      button('模擬升級卡', () => {
        cards('本局等級提升！Lv. 3', [['迴旋斬', '藍色強化', '', 0, 'Lv. 2 → 3']], () => {});
      }),
      button('走位中開啟兩組選卡', () => {
        const transition = node('div', '', 'modal-layer fixture-card-transition');
        transition.style.opacity = '0';
        modal.replaceChildren(transition);
        const firstCard = ['非指定技能', '藍色強化', '', 0, 'Lv. 1 → 2'];
        const currentHand = (title, name, tag, onTake) => {
          cards(title, [firstCard, [name, tag, '', 300, 'Lv. 2 → 3']], onTake);
          const first = modal.querySelector('button.ic-card');
          first.focus();
          // 模擬選單轉場仍把已按住的方向鍵送往目前焦點。
          queueMicrotask(() => {
            if ([...keys].some(key => /^Arrow/u.test(key))) {
              record('失敗：選卡開啟後仍按住方向鍵');
              first.click();
            }
          });
        };
        queueMicrotask(() => {
          if ([...keys].some(key => /^Arrow/u.test(key))) record('失敗：選卡轉場仍按住方向鍵');
        });
        setTimeout(() => {
          currentHand('本局等級提升！Lv. 3', '迴旋斬', '藍色強化', () => {
            setTimeout(() => currentHand('技能升級寶箱', '迴旋斬', '紫色強化', () => {}), 660);
          });
        }, 450);
      }),
      button('首個方向鍵同步開啟升級卡', () => {
        gear = { x: 0.61, y: 0.60 };
        draw();
        const openAfterKey = event => {
          if (event.isTrusted || !/^Arrow/u.test(event.code)) return;
          document.removeEventListener('keydown', openAfterKey);
          const rejectSecondKey = next => {
            if (!next.isTrusted && /^Arrow/u.test(next.code)) {
              record('失敗：卡片開啟後又收到另一個方向鍵');
              modal.querySelector('button.ic-card')?.click();
            }
          };
          cards('本局等級提升！Lv. 3', [
            ['非指定技能', '藍色強化', '', 0, 'Lv. 1 → 2'],
            ['迴旋斬', '藍色強化', '', 200, 'Lv. 2 → 3'],
          ], () => document.removeEventListener('keydown', rejectSecondKey));
          document.addEventListener('keydown', rejectSecondKey);
        };
        document.addEventListener('keydown', openAfterKey);
      }));
    document.addEventListener('keydown', updateMovement);
    document.addEventListener('keyup', updateMovement);
    function updateMovement() {
      controls.dataset.directions = [...keys].filter(key => /^Arrow/u.test(key)).join(' ');
    }
    updateMovement();
    document.body.prepend(controls);
    if (fixtureSession) {
      events.textContent = fixtureSession.events;
      map = fixtureMaps.find(stage => stage.name === fixtureSession.map) ?? map;
      difficulty = fixtureSession.difficulty;
      round = fixtureSession.round;
      pockets = fixtureSession.pockets ?? pockets;
      resultLoot = fixtureSession.resultLoot ?? [];
      resultSold = fixtureSession.resultSold ?? [];
      nextSlot = fixtureSession.nextSlot ?? nextSlot;
      if (fixtureSession.stamped) {
        stamped.clear();
        for (const id of fixtureSession.stamped) stamped.add(id);
      }
      if (fixtureSession.fixturePhase === 'opening' || fixtureSession.fixturePhase === 'fight') {
        round -= 1;
        launch(fixtureSession.fixturePhase === 'fight');
      } else if (fixtureSession.fixturePhase === 'result') {
        round -= 1;
        launch(true);
        end(true);
      } else if (fixtureSession.fixturePhase === 'shop') {
        camp();
        campWalkAt = performance.now() - 3000;
        openMerchant();
      } else camp();
    } else camp();
  } else if (nestTrial === 'resume' || aquaResumed || templeResumed || talentActivation || castTrial || heroCastTrial || levelCardTrial || modernCards ||
    (jobCards && fixtureOptions.get('job-cards') === 'battle')) launch();
  else camp();
})();
