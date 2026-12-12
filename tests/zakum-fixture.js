(() => {
  const params = new URLSearchParams(location.search);
  const scenario = params.get('case');
  const hud = document.getElementById('hud');
  const windows = document.getElementById('windows');
  const modal = document.getElementById('modal');
  const events = document.getElementById('events');
  const record = message => { events.textContent += message + '\n'; };

  function camp() {
    hud.innerHTML = '<span>暗影神偷</span><button>出發拓荒</button><button>一鍵賣裝備</button>';
    windows.replaceChildren();
    modal.replaceChildren();
  }
  function battle() {
    hud.innerHTML = '<div class="ih"><div class="ix-mini"><canvas width="132" height="104"></canvas></div></div>';
    const canvas = hud.querySelector('canvas');
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#203040';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.arc(66, 52, 2.5, 0, Math.PI * 2);
    ctx.fill();
  }
  function cards() {
    modal.innerHTML = '<div class="modal-layer ic-dim"><section class="ic-win"><h2 class="ic-title">選一個起手技能</h2>' +
      '<button class="ic-card"><span class="ic-name">迴旋斬</span></button></section></div>';
  }

  if (scenario === 'room') {
    camp();
    windows.innerHTML = '<div class="crm crm-st" data-phase="idle"><button data-act="codeopen">密碼房</button></div>';
  } else if (scenario === 'result') {
    windows.innerHTML = '<div class="u2-scr-result"><div class="ir2 win"><div class="ttl"><b><span>討伐成功</span></b>' +
      '<i>殘暴炎魔祭壇</i></div><button data-act="back">回到獵人營地</button></div></div>';
  } else if (scenario !== 'camp') {
    battle();
    if (scenario === 'reward') {
      modal.innerHTML = '<div class="modal-layer ic-dim"><div class="rc-win"><h2 class="rc-plate">通關寶箱</h2>' +
        '<button class="rc-seat">選這個</button><button class="rc-ok">收下</button></div></div>';
    } else {
      if (scenario === 'raid') hud.querySelector('.ih').insertAdjacentHTML('beforeend', '<div class="ih-next">封印圖騰 1／4</div>');
      if (scenario === 'party') hud.querySelector('.ih').insertAdjacentHTML('beforeend', '<div class="ix-team">隊伍</div>');
      cards();
    }
  } else camp();

  document.getElementById('app').addEventListener('click', event => {
    const button = event.target.closest('button');
    if (button) record(button.innerText);
  });
  document.addEventListener('keydown', event => {
    if (!event.isTrusted && /^(?:Arrow|KeyF)/u.test(event.code)) record(event.code);
  });
  globalThis.returnToFixtureCamp = camp;
})();
