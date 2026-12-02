'use strict';

/* ============ 1. Дані: стихії та види бістів ============ */
// слабкості (weak) і стійкість (res) — з вашого тайп-чарту
const TYPES = {
  water: { name: 'Water', weak: ['grass', 'electric', 'ice'],  res: ['wind', 'fire'] },
  fire:  { name: 'Fire',  weak: ['water', 'earth', 'wind'],    res: ['grass', 'ice'] },
  grass: { name: 'Grass', weak: ['ice', 'wind', 'fire'],       res: ['water', 'electric', 'grass', 'earth'] }
};
const SPECIES = {
  drippy:   { name: 'Drippy',   type: 'water', file: 'drippy.png' },
  flaminny: { name: 'Flaminny', type: 'fire',  file: 'flaminny.png' },
  mossling: { name: 'Mossling', type: 'grass', file: 'mossling.png' }
};

// множник шкоди: x2 якщо стихія атаки є слабкістю цілі, x0.5 якщо ціль до неї стійка
function multiplier(attackType, defenderType) {
  const def = TYPES[defenderType];
  if (def.weak.includes(attackType)) return 2;
  if (def.res.includes(attackType)) return 0.5;
  return 1;
}

/* ============ 2. Елементи сторінки ============ */
const arena = document.getElementById('arena');
const wrap  = document.getElementById('crystal-wrap');
const logEl = document.getElementById('battle-log');
const teamEl = document.getElementById('team');

// для кожної сторони бою збираємо її елементи в один об'єкт
const sides = {
  player: {
    box: document.getElementById('player-beast'),
    body: document.getElementById('player-body'),
    img: document.getElementById('player-img'),
    name: document.getElementById('player-name'),
    bar: document.getElementById('player-bar'),
    hpText: document.getElementById('player-hp')
  },
  wild: {
    box: document.getElementById('wild-beast'),
    body: document.getElementById('wild-body'),
    img: document.getElementById('wild-img'),
    name: document.getElementById('wild-name'),
    bar: document.getElementById('wild-bar'),
    hpText: document.getElementById('wild-hp')
  }
};

const btn = {
  hit:   document.getElementById('btn-hit'),
  power: document.getElementById('btn-power'),
  potion: document.getElementById('btn-potion'),
  rub:   document.getElementById('btn-rub'),
  throw: document.getElementById('btn-throw'),
  again: document.getElementById('btn-again')
};
const pickBtns = document.querySelectorAll('[data-beast]');
const statEls = {
  crystals: document.getElementById('st-crystals'),
  potions:  document.getElementById('st-potions'),
  wins:     document.getElementById('st-wins'),
  caught:   document.getElementById('st-caught')
};

/* ============ 3. Стан гри ============ */
const state = {
  player: { key: 'drippy', hp: 70, max: 70 },
  wild:   { key: 'flaminny', hp: 60, max: 60 },
  crystals: 3,
  potions: 2,
  rubbed: false,   // чи потерли кристал перед кидком
  busy: false,     // іде анімація ходу
  over: false,     // бій закінчено
  wins: 0
};
const team = [];     // зловлені бісти
const messages = []; // останні повідомлення журналу

/* ============ 4. Допоміжні функції ============ */
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
const rand = (min, max) => Math.floor(Math.random() * (max - min + 1)) + min;

function say(text) {
  messages.unshift(text);          // додаємо на початок масиву
  if (messages.length > 5) messages.pop();   // тримаємо лише 5 останніх
  logEl.textContent = '';
  messages.forEach((m, i) => {
    const li = document.createElement('li');
    li.textContent = m;
    if (i === 0) li.className = 'latest';
    logEl.appendChild(li);
  });
}

// запустити CSS-анімацію ще раз і прибрати клас, коли вона закінчиться
function play(el, cls) {
  el.classList.remove(cls);
  void el.offsetWidth;
  el.classList.add(cls);
  el.addEventListener('animationend', () => el.classList.remove(cls), { once: true });
}

// спливаючий напис (шкода, лікування, промах) над бістом
function floatText(side, text, kind) {
  const a = arena.getBoundingClientRect();
  const r = sides[side].box.getBoundingClientRect();
  const span = document.createElement('span');
  span.className = 'dmg ' + (kind || '');
  span.textContent = text;
  span.style.left = (r.left - a.left + r.width / 2) + 'px';
  span.style.top  = (r.top - a.top + 20) + 'px';
  arena.appendChild(span);
  span.addEventListener('animationend', () => span.remove());
}

function setBar(side) {
  const s = state[side];
  const pct = (s.hp / s.max) * 100;
  const bar = sides[side].bar;
  bar.style.width = pct + '%';
  bar.dataset.level = pct < 30 ? 'low' : pct < 60 ? 'mid' : 'high';
  sides[side].hpText.textContent = `${s.hp} / ${s.max}`;
}

/* ============ 5. Оновлення інтерфейсу ============ */
function render() {
  setBar('player');
  setBar('wild');
  statEls.crystals.textContent = state.crystals;
  statEls.potions.textContent = state.potions;
  statEls.wins.textContent = state.wins;
  statEls.caught.textContent = team.length;

  const locked = state.busy || state.over;
  btn.hit.disabled    = locked;
  btn.power.disabled  = locked;
  btn.potion.disabled = locked || state.potions === 0;
  btn.rub.disabled    = locked || state.crystals === 0 || state.rubbed;
  btn.throw.disabled  = locked || state.crystals === 0;
  btn.again.disabled  = state.busy;
  pickBtns.forEach(b => { b.disabled = state.busy; });

  wrap.style.setProperty('--glow', state.rubbed ? '22px' : '0px');

  teamEl.textContent = '';
  if (team.length === 0) {
    const li = document.createElement('li');
    li.textContent = 'Поки порожньо — зловіть когось!';
    teamEl.appendChild(li);
  }
  team.forEach(key => {
    const li = document.createElement('li');
    li.textContent = `${SPECIES[key].name} (${TYPES[SPECIES[key].type].name})`;
    teamEl.appendChild(li);
  });
}

/* ============ 6. Новий бій ============ */
function newBattle(playerKey) {
  // дикий бість — випадковий з двох інших видів
  const others = Object.keys(SPECIES).filter(k => k !== playerKey);
  const wildKey = others[rand(0, others.length - 1)];

  state.player = { key: playerKey, hp: 70, max: 70 };
  state.wild   = { key: wildKey,  hp: 60, max: 60 };
  state.crystals = 3;
  state.potions = 2;
  state.rubbed = false;
  state.busy = false;
  state.over = false;

  ['player', 'wild'].forEach(side => {
    const sp = SPECIES[state[side].key];
    sides[side].img.src = sp.file;
    sides[side].img.alt = sp.name;
    sides[side].name.textContent = `${sp.name} · ${TYPES[sp.type].name}`;
    sides[side].box.classList.remove('caught', 'fainted', 'flash');
  });
  wrap.classList.remove('broken');
  wrap.style.transform = '';

  pickBtns.forEach(b => b.setAttribute('aria-pressed', String(b.dataset.beast === playerKey)));
  say(`Назустріч виходить дикий ${SPECIES[wildKey].name}!`);
  render();
}

/* ============ 7. Атака ============ */
async function strike(from, to, power, accuracy) {
  const attacker = state[from];
  const defender = state[to];
  const aSp = SPECIES[attacker.key];
  const dSp = SPECIES[defender.key];

  play(sides[from].body, from === 'player' ? 'lunge-r' : 'lunge-l');
  await wait(230);

  if (Math.random() > accuracy) {
    floatText(to, 'Промах!', 'miss');
    say(`${aSp.name} промахнувся.`);
    await wait(500);
    return;
  }

  const m = multiplier(aSp.type, dSp.type);
  const dmg = Math.max(1, Math.round(rand(power[0], power[1]) * m));
  defender.hp = Math.max(0, defender.hp - dmg);
  play(sides[to].body, 'hit');
  floatText(to, '-' + dmg, m > 1 ? 'crit' : '');

  let note = '';
  if (m > 1) note = ' Дуже ефективно!';
  if (m < 1) note = ' Не дуже ефективно…';
  say(`${aSp.name} завдає ${dmg} шкоди.${note}`);
  render();
  await wait(550);
}

/* ============ 8. Кристал ============ */
function flyCrystal() {
  return new Promise(resolve => {
    const c = wrap.getBoundingClientRect();
    const b = sides.wild.box.getBoundingClientRect();
    const dx = (b.left + b.width / 2) - (c.left + c.width / 2);
    const dy = (b.top + b.height * 0.5) - (c.top + c.height / 2);
    const DURATION = 900;
    let start = null;

    function step(now) {
      if (start === null) start = now;
      const t = Math.min((now - start) / DURATION, 1);
      const arc = -480 * t * (1 - t);
      wrap.style.transform =
        `translate(${dx * t}px, ${dy * t + arc}px) rotate(${t * 540}deg)`;
      if (t < 1) {
        requestAnimationFrame(step);
      } else {
        resolve();       // політ закінчено — await йде далі
      }
    }
    requestAnimationFrame(step);
  });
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

function resetCrystal() {
  wrap.classList.remove('broken');
  wrap.style.transform = '';
}

/* ============ 9. Дії гравця ============ */
async function actionHit(power, accuracy) {
  await strike('player', 'wild', power, accuracy);
  if (state.wild.hp === 0) win();
}

async function actionPotion() {
  state.potions--;
  const before = state.player.hp;
  state.player.hp = Math.min(state.player.max, before + 25);
  floatText('player', '+' + (state.player.hp - before), 'heal');
  say(`${SPECIES[state.player.key].name} п'є зілля і відновлює здоров'я.`);
  render();
  await wait(600);
}

async function actionThrow() {
  state.crystals--;
  state.rubbed = false;
  render();
  say('Кристал летить у бік біста…');
  await flyCrystal();

  play(sides.wild.box, 'flash');
  await wait(550);

  // чим менше здоров'я, тим легше біст вбирає світло
  const chance = 0.2 + 0.7 * (1 - state.wild.hp / state.wild.max);
  const pct = Math.round(chance * 100);

  if (Math.random() < chance) {
    sides.wild.box.classList.add('caught');
    team.push(state.wild.key);
    state.over = true;
    say(`Світло вбране! ${SPECIES[state.wild.key].name} зловлено. (Шанс був ${pct}%)`);
    await wait(700);
    resetCrystal();
  } else {
    breakCrystal();
    say(`Біст не вбрав світло — кристал зламався. (Шанс був ${pct}%)`);
    await wait(900);
    resetCrystal();
  }
}

/* ============ 10. Кінець бою та хід суперника ============ */
function win() {
  state.over = true;
  state.wins++;
  sides.wild.box.classList.add('fainted');
  say(`${SPECIES[state.wild.key].name} знесилений. Перемога!`);
}

function lose() {
  state.over = true;
  sides.player.box.classList.add('fainted');
  say(`${SPECIES[state.player.key].name} знесилений. Поразка…`);
}

async function enemyTurn() {
  await wait(350);
  await strike('wild', 'player', [7, 13], 0.85);
  if (state.player.hp === 0) lose();
}

// один хід: дія гравця, потім (якщо бій триває) відповідь суперника
async function playerTurn(action) {
  if (state.busy || state.over) return;
  state.busy = true;
  render();
  await action();
  if (!state.over) await enemyTurn();
  state.busy = false;
  render();
}

/* ============ 11. Обробники кнопок ============ */
btn.hit.addEventListener('click',   () => playerTurn(() => actionHit([10, 16], 1)));
btn.power.addEventListener('click', () => playerTurn(() => actionHit([18, 28], 0.7)));
btn.potion.addEventListener('click', () => playerTurn(actionPotion));

btn.rub.addEventListener('click', () => {
  if (state.busy || state.over || state.rubbed) return;
  state.rubbed = true;
  play(wrap.firstElementChild, 'rub');
  say('Кристал світиться. Тепер можна кидати!');
  render();
});

btn.throw.addEventListener('click', () => {
  if (state.busy || state.over) return;
  if (!state.rubbed) {
    say('Спочатку потри кристал — інакше світла не буде!');
    return;
  }
  playerTurn(actionThrow);
});

btn.again.addEventListener('click', () => newBattle(state.player.key));
pickBtns.forEach(b => b.addEventListener('click', () => newBattle(b.dataset.beast)));

/* ============ 12. Старт ============ */
newBattle('drippy');
