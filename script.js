'use strict'; // суворий режим: JS одразу показує помилки, які інакше проігнорував би

/* ============ 1. Знаходимо елементи сторінки ============ */
const arena    = document.getElementById('arena');
const wrap     = document.getElementById('crystal-wrap');
const crystal  = document.getElementById('crystal');
const beastEl  = document.getElementById('beast');
const beastImg = document.getElementById('beast-img');
const logEl    = document.getElementById('log');
const chargeEl = document.getElementById('charge');
const caughtEl = document.getElementById('caught');
const brokenEl = document.getElementById('broken');

const rubBtn   = document.getElementById('btn-rub');
const throwBtn = document.getElementById('btn-throw');
const resetBtn = document.getElementById('btn-reset');
const idleBtn  = document.getElementById('btn-idle');
const beastBtns = document.querySelectorAll('[data-beast]');

/* ============ 2. Дані та стан гри ============ */
const BEASTS = {
  drippy:   { name: 'Drippy',   file: 'drippy.png' },
  flaminny: { name: 'Flaminny', file: 'flaminny.png' },
  mossling: { name: 'Mossling', file: 'mossling.png' }
};
// шанс, що біст вбере світло, залежно від того, скільки разів потерли кристал
const CHANCE = [0, 0.4, 0.7, 0.9];
const MAX_CHARGE = 3;

let currentBeast = 'drippy';
let charge   = 0;      // скільки разів потерли кристал
let busy     = false;  // true, поки триває політ кристала
let finished = false;  // true, коли спробу завершено (зловили або зламали)
let caught   = 0;
let broken   = 0;
let idleTimer = null;  // номер таймера руху біста
let phase = 0;         // «кут» для плавного коливання

/* ============ 3. Допоміжні функції ============ */
function say(text) {
  logEl.textContent = text;
}

function setCharge(n) {
  charge = n;
  wrap.style.setProperty('--glow', n * 9 + 'px'); // CSS-змінна керує сяйвом
  chargeEl.textContent = n + ' / ' + MAX_CHARGE;
}

function refreshButtons() {
  rubBtn.disabled   = busy || finished;
  throwBtn.disabled = busy || finished;
  resetBtn.disabled = busy;
  beastBtns.forEach(btn => { btn.disabled = busy; });
}

/* ============ 4. Рух біста (setInterval) ============ */
function tick() {
  phase += 0.08;
  const x = Math.sin(phase) * 16;
  const y = Math.sin(phase * 2) * 6;
  document.getElementById('beast-body').style.transform =
    `translate(${x}px, ${y}px)`;
}

function startIdle() {
  if (idleTimer !== null) return;
  idleTimer = setInterval(tick, 40);
  idleBtn.textContent = 'Зупинити рух біста';
  idleBtn.setAttribute('aria-pressed', 'true');
}

function stopIdle() {
  clearInterval(idleTimer);
  idleTimer = null;
  idleBtn.textContent = 'Запустити рух біста';
  idleBtn.setAttribute('aria-pressed', 'false');
}

/* ============ 5. Кнопка «Потерти кристал» ============ */
rubBtn.addEventListener('click', () => {
  if (charge >= MAX_CHARGE) {
    say('Кристал уже сяє на повну — час кидати!');
    return;
  }
  setCharge(charge + 1);
  crystal.classList.remove('rub');
  void crystal.offsetWidth;          // «перезапуск» CSS-анімації
  crystal.classList.add('rub');
  say('Кристал світиться яскравіше. Рівень: ' + charge + ' з ' + MAX_CHARGE + '.');
});

/* ============ 6. Кнопка «Кинути кристал» (requestAnimationFrame) ============ */
throwBtn.addEventListener('click', () => {
  if (charge === 0) {
    say('Спочатку потри кристал, інакше світла не буде!');
    return;
  }
  busy = true;
  refreshButtons();
  say('Кристал летить…');

  // відстань від кристала до біста
  const c = wrap.getBoundingClientRect();
  const b = beastEl.getBoundingClientRect();
  const dx = (b.left + b.width / 2) - (c.left + c.width / 2);
  const dy = (b.top + b.height * 0.45) - (c.top + c.height / 2);

  const DURATION = 900;   // мілісекунд
  let start = null;

  function step(now) {
    if (start === null) start = now;
    const t = Math.min((now - start) / DURATION, 1);   // від 0 до 1
    const arc = -120 * t * (1 - t) * 4;                // дуга польоту
    wrap.style.transform =
      `translate(${dx * t}px, ${dy * t + arc}px) rotate(${t * 540}deg)`;
    if (t < 1) {
      requestAnimationFrame(step);   // ще не долетів — наступний кадр
    } else {
      land();
    }
  }
  requestAnimationFrame(step);
});

function land() {
  beastEl.classList.add('flash');                        // спалах світла
  setTimeout(() => beastEl.classList.remove('flash'), 520);

  const chance = CHANCE[charge];
  const success = Math.random() < chance;

  setTimeout(() => {
    if (success) {
      beastEl.classList.add('caught');
      caught++;
      caughtEl.textContent = caught;
      say(`Світло вбране! ${BEASTS[currentBeast].name} зловлено. (Шанс був ${Math.round(chance * 100)}%)`);
    } else {
      breakCrystal();
      broken++;
      brokenEl.textContent = broken;
      say(`Біст не вбрав світло — кристал зламався. (Шанс був ${Math.round(chance * 100)}%)`);
    }
    busy = false;
    finished = true;
    refreshButtons();
  }, 550);
}

function breakCrystal() {
  const a = arena.getBoundingClientRect();
  const c = wrap.getBoundingClientRect();
  wrap.classList.add('broken');
  for (let i = 0; i < 7; i++) {
    const shard = document.createElement('span');
    shard.className = 'shard';
    shard.style.left = (c.left - a.left + c.width / 2) + 'px';
    shard.style.top  = (c.top - a.top + c.height / 2) + 'px';
    arena.appendChild(shard);
    const angle = (Math.PI * 2 * i) / 7;
    requestAnimationFrame(() => {
      shard.style.transform =
        `translate(${Math.cos(angle) * 70}px, ${Math.sin(angle) * 70}px) rotate(${i * 80}deg)`;
      shard.style.opacity = '0';
    });
    setTimeout(() => shard.remove(), 900);
  }
}

/* ============ 7. Кнопка «Новий кристал» ============ */
function reset() {
  wrap.classList.remove('broken');
  wrap.style.transform = '';
  beastEl.classList.remove('caught', 'flash');
  setCharge(0);
  finished = false;
  busy = false;
  refreshButtons();
  say('Готово. Потри кристал і кинь його в біста.');
}
resetBtn.addEventListener('click', reset);

/* ============ 8. Кнопка руху (перемикач) ============ */
idleBtn.addEventListener('click', () => {
  if (idleTimer === null) {
    startIdle();
  } else {
    stopIdle();
  }
});

/* ============ 9. Вибір біста (data-атрибути) ============ */
beastBtns.forEach(btn => {
  btn.addEventListener('click', () => {
    currentBeast = btn.dataset.beast;              // зчитує data-beast="..."
    beastImg.src = BEASTS[currentBeast].file;
    beastImg.alt = BEASTS[currentBeast].name;
    beastBtns.forEach(other => {
      other.setAttribute('aria-pressed', String(other === btn));
    });
    reset();
    say('Ціль: ' + BEASTS[currentBeast].name + '. Потри кристал і кинь його.');
  });
});

/* ============ 10. Запуск ============ */
setCharge(0);
refreshButtons();
// якщо в системі увімкнено «зменшити рух» — біст стоїть, поки користувач сам не запустить
if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
  startIdle();
} else {
  stopIdle();
}
