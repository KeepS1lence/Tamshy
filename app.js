'use strict';
const C = window.CONFIG, DEMO = !C.API_URL;
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const fmt = n => Number(n || 0).toLocaleString('ru-RU');
const parse = v => { const n = parseFloat(String(v).replace(/\s/g, '').replace(',', '.')); return Number.isFinite(n) ? Math.round(n * 10) / 10 : NaN; };
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
const plural = (n, a, b, c) => n % 10 === 1 && n % 100 !== 11 ? a : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14) ? b : c;
const vials = n => `${fmt(n)} ${plural(n, 'колба', 'колбы', 'колб')}`;

const FAMILIES = {
  'Цитрусовые': '#e6b422', 'Свежие': '#5aa6c4', 'Зелёные': '#7ba34b', 'Цветочные': '#dd7f98',
  'Древесные': '#b3743f', 'Восточные': '#a5402e', 'Гурманские': '#7d4a52'
};
const color = f => FAMILIES[f] || '#8f9f9b';

const store = {
  get(k) { try { return JSON.parse(localStorage.getItem('duhi_' + k)); } catch { return null; } },
  set(k, v) { try { v == null ? localStorage.removeItem('duhi_' + k) : localStorage.setItem('duhi_' + k, JSON.stringify(v)); } catch { /* приватный режим */ } }
};

let user = DEMO ? null : store.get('user');
let items = DEMO ? [] : store.get('items') || [];
let loaded = items.length > 0, family = '', view = 'shelf';

/* ---------- Связь с таблицей ---------- */

async function api(body) {
  if (DEMO) return window.demoApi(body);
  const guest = body.action === 'catalog' && !body.token;
  let data;
  try {
    // text/plain: Apps Script не отвечает на предварительные CORS-запросы
    const opt = guest ? {} : { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(body) };
    const r = await fetch(C.API_URL, { ...opt, cache: 'no-store', signal: AbortSignal.timeout ? AbortSignal.timeout(40000) : undefined });
    data = await r.json();
  } catch {
    throw new Error(navigator.onLine ? 'Таблица не отвечает. Попробуйте ещё раз.' : 'Нет интернета. Проверьте связь и повторите.');
  }
  if (!data.ok) {
    if (data.code === 'auth') { setUser(null); load(); openLogin('Вход устарел. Войдите ещё раз.'); }
    throw Object.assign(new Error(data.error), { code: data.code });
  }
  return data;
}
const staff = body => api({ ...body, token: user?.token });

let loadNo = 0;
async function load() {
  const no = ++loadNo;
  try {
    const d = await api({ action: 'catalog', token: user?.token });
    if (no !== loadNo) return; // пришёл ответ на старый запрос
    items = d.items; loaded = true;
    if (!DEMO) store.set('items', items.filter(x => !x.hidden));
    notice(DEMO ? 'Это демо с выдуманными остатками. Для входа: demo и demo.' : '');
  } catch (e) {
    if (no !== loadNo || e.code === 'auth') return;
    notice(items.length ? `${e.message} Показан последний сохранённый список.` : e.message);
    loaded = true;
  }
  render();
}
function notice(t) { $('#notice').textContent = t; $('#notice').hidden = !t; }
function put(item) {
  loadNo++; // список, запрошенный до записи, уже устарел
  const i = items.findIndex(x => x.id === item.id);
  i < 0 ? items.push(item) : items[i] = item;
  if (!DEMO) store.set('items', items.filter(x => !x.hidden));
  render();
}

/* ---------- Полка ---------- */

// Колба со шкалой: полная = 100 мл и больше
let clip = 0;
function vial(ml, f) {
  const id = 'v' + ++clip, y = 84 * (1 - Math.min(Math.max(ml, 0), 100) / 100);
  const ticks = [25, 50, 75].map(t => `<path class="tick" d="M34 ${116 - t * .84}h7"/>`).join('');
  return `<svg class="vial" viewBox="0 0 46 124" aria-hidden="true"><clipPath id="${id}"><path d="M6 26h34v84q0 8-8 8H14q-8 0-8-8z"/></clipPath>
  <rect class="cap" x="13" y="1" width="20" height="17" rx="2"/><path class="glass" d="M16 18h14v5q11 2 11 10v77q0 13-13 13H18q-13 0-13-13V33q0-8 11-10z"/>
  <g clip-path="url(#${id})"><rect class="liq" x="6" y="34" width="34" height="90" fill="${color(f)}" style="transform:translateY(${ml > 0 ? y : 90}px)"/></g>${ticks}</svg>`;
}

function stockText(x) {
  if (x.stock < 5) return ['Закончились', 'low'];
  return x.stock <= C.LOW_ML ? [`Осталось мало, ${fmt(x.stock)} мл`, 'low'] : [`В наличии ${fmt(x.stock)} мл`, ''];
}
const fit = ml => ml < 5 ? 'Не хватит даже на колбу 5 мл' : ml < 10 ? 'Хватит на 1 колбу по 5 мл' : `Хватит на ${accus(Math.floor(ml / 10))} по 10 мл или ${accus(Math.floor(ml / 5))} по 5 мл`;
const accus = n => vials(n).replace('колба', 'колбу');

function row(x) {
  const [t, cls] = stockText(x);
  const size = (ml, p) => `<span class="${x.stock < ml ? 'no' : ''}"><b>${ml} мл</b>${p ? ` ${fmt(p)} ${esc(C.CURRENCY)}` : ''}</span>`;
  const inner = `${vial(x.stock, x.family)}<span class="txt"><span class="brand">${esc(x.brand)}${x.hidden ? ' (скрыты от гостей)' : ''}</span><span class="name">${esc(x.name)}</span>
    ${x.notes ? `<span class="notes">${esc(x.notes)}</span>` : ''}<span class="stock ${cls}">${user && x.stock < 5 && x.stock > 0 ? `Закончились, осталось ${fmt(x.stock)} мл` : t}</span>
    ${user && x.stock >= 5 ? `<span class="fit">Это ${x.stock >= 10 ? `${Math.floor(x.stock / 10)} × 10 мл или ` : ''}${Math.floor(x.stock / 5)} × 5 мл</span>` : ''}<span class="sizes">${size(5, x.p5)}${size(10, x.p10)}</span></span>`;
  const c = 'row' + (x.stock < 5 ? ' gone' : '');
  return `<li>${user ? `<button type="button" class="${c}" data-id="${esc(x.id)}">${inner}</button>` : `<div class="${c}">${inner}</div>`}</li>`;
}

const match = (x, q) => q.toLowerCase().split(/\s+/).every(w => `${x.brand} ${x.name} ${x.notes} ${x.family}`.toLowerCase().includes(w));
const sorted = list => [...list].sort((a, b) => (a.stock < 5) - (b.stock < 5) || (a.brand + a.name).localeCompare(b.brand + b.name, 'ru'));

function render() {
  $('#account').textContent = user ? `${user.name}, выйти` : 'Войти';
  $('#bar').hidden = !user;
  $('#toggleView').textContent = view === 'shelf' ? 'История' : 'К полке';
  $('#shelfView').hidden = view !== 'shelf';
  $('#historyView').hidden = view !== 'history';

  const fams = [...new Set(items.map(x => x.family).filter(Boolean))];
  if (!fams.includes(family)) family = '';
  $('#chips').innerHTML = fams.length < 2 ? '' : ['', ...fams].map(f =>
    `<button type="button" data-f="${esc(f)}" aria-pressed="${f === family}">${f ? `<i style="--c:${color(f)}"></i>` : ''}${esc(f || 'Все')}</button>`).join('');

  const list = sorted(items.filter(x => (!family || x.family === family) && match(x, $('#q').value.trim())));
  $('#shelf').setAttribute('aria-busy', String(!loaded));
  $('#shelf').innerHTML = list.map(row).join('') || `<li class="empty">${!loaded ? 'Загружаем полку…' : items.length ? 'Ничего не нашли. Попробуйте другое слово или семейство.' : user ? 'Полка пустая. Нажмите «Новые духи», чтобы добавить первые.' : 'Пока ничего нет в наличии.'}</li>`;
}

/* ---------- Окна ---------- */

const dlg = $('#dlg');
function open(title, html) {
  dlg.innerHTML = `<div class="dh"><h2 id="dt">${esc(title)}</h2><button type="button" class="x" data-close aria-label="Закрыть">×</button></div>${html}`;
  dlg.setAttribute('aria-labelledby', 'dt');
  if (!dlg.open) dlg.showModal();
  dlg.scrollTop = 0;
}
dlg.addEventListener('click', e => {
  if (e.target.closest('[data-close]')) dlg.close();
});
// Кнопка блокируется на время записи, ошибка остаётся в форме вместе с введённым
function onSubmit(form, fn) {
  form.addEventListener('submit', async e => {
    e.preventDefault();
    const b = form.querySelector('.main'), label = b.textContent, err = form.querySelector('.err');
    if (b.disabled) return;
    err.textContent = ''; b.disabled = true; b.textContent = 'Подождите…';
    try { await fn(); } catch (x) { err.textContent = x.message; err.scrollIntoView({ block: 'nearest' }); }
    b.disabled = false; b.textContent = label;
  });
}
let toastT;
function toast(t) { const el = $('#toast'); el.textContent = t; el.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => el.classList.remove('on'), 3200); }

function setUser(u) { user = u; if (!DEMO) store.set('user', u); if (!u) { view = 'shelf'; items = items.filter(x => !x.hidden); } render(); }

function openLogin(msg = '') {
  open('Вход для сотрудников', `<form><label>Логин<input name="login" autocomplete="username" autocapitalize="none" required></label>
    <label>Пароль<input name="password" type="password" autocomplete="current-password" required></label>
    <p class="err" role="alert">${esc(msg)}</p><button class="main">Войти</button></form>`);
  const f = dlg.querySelector('form');
  onSubmit(f, async () => {
    const d = await api({ action: 'login', login: f.login.value.trim(), password: f.password.value });
    setUser({ token: d.token, name: d.name });
    dlg.close();
    load();
  });
}

function openPicker() {
  open('Что пополняем?', `<input type="search" aria-label="Поиск" placeholder="Бренд или название" autocomplete="off"><ul class="pick"></ul><p><button type="button" class="link" data-new>Этих духов нет в списке</button></p>`);
  const inp = dlg.querySelector('input'), ul = dlg.querySelector('ul');
  const draw = () => {
    ul.innerHTML = [...items].sort((a, b) => a.stock - b.stock).filter(x => match(x, inp.value.trim())).map(x =>
      `<li><button type="button" data-id="${esc(x.id)}"><span class="brand">${esc(x.brand)}</span><span class="name">${esc(x.name)}</span><span class="ml">${fmt(x.stock)} мл</span></button></li>`).join('') || '<li class="notes">Не нашли. Добавьте как новые духи.</li>';
  };
  inp.oninput = draw; draw();
  ul.onclick = e => { const b = e.target.closest('[data-id]'); if (b) openOp(b.dataset.id); };
  dlg.querySelector('[data-new]').onclick = () => openItem();
}

function openOp(id, type = 'in') {
  const x = items.find(i => i.id === id);
  if (!x) return;
  open(x.name, `<form novalidate><div class="tabs">${[['in', 'Пополнение'], ['out', 'Розлив'], ['set', 'Пересчёт']].map(([k, t]) => `<button type="button" data-t="${k}">${t}</button>`).join('')}</div>
    <div class="op">${vial(x.stock, x.family)}<div class="fields"></div></div>
    <p class="sum" aria-live="polite"></p>
    <label>Комментарий, если нужен<input name="note" maxlength="200" autocomplete="off"></label>
    <p class="err" role="alert"></p><button class="main"></button><button type="button" class="link" data-edit>Изменить название, цены или скрыть</button></form>`);
  const f = dlg.querySelector('form'), box = f.querySelector('.fields'), n = { 5: 0, 10: 0 };
  const opId = { in: uid(), out: uid(), set: uid() };
  let sent = ''; // тот же ввод повторяем с тем же кодом, изменённый получает новый
  const ml = () => parse(f.elements.ml?.value ?? '');
  const after = () => type === 'out' ? x.stock - n[5] * 5 - n[10] * 10 : type === 'in' ? x.stock + (ml() || 0) : Number.isNaN(ml()) ? x.stock : ml();
  const upd = () => {
    const a = Math.round(after() * 10) / 10;
    f.querySelector('.liq').style.transform = `translateY(${a > 0 ? 84 * (1 - Math.min(a, 100) / 100) : 90}px)`;
    f.querySelector('.sum').innerHTML = a < 0 ? `<span class="err">Не хватает ${fmt(-a)} мл. В остатке ${fmt(x.stock)} мл.</span>`
      : a === x.stock ? `Сейчас <b>${fmt(a)} мл</b>. ${fit(a)}.` : `Было ${fmt(x.stock)} мл, станет <b>${fmt(a)} мл</b>. ${fit(a)}.`;
  };
  const tab = t => {
    type = t;
    f.querySelectorAll('[data-t]').forEach(b => b.setAttribute('aria-pressed', b.dataset.t === t));
    f.querySelector('.main').textContent = { in: 'Пополнить', out: 'Списать розлив', set: 'Записать остаток' }[t];
    f.querySelector('.err[role]').textContent = '';
    if (t === 'out') {
      n[5] = n[10] = 0;
      box.innerHTML = [5, 10].map(s => `<div class="step"><span>По ${s} мл</span><button type="button" data-s="${s}" data-d="-1" aria-label="Меньше колб по ${s} мл">−</button><output data-o="${s}">0</output><button type="button" data-s="${s}" data-d="1" aria-label="Больше колб по ${s} мл">+</button></div>`).join('');
    } else {
      box.innerHTML = `<label>${t === 'in' ? 'Сколько мл добавили' : 'Сколько мл осталось на самом деле'}<input class="big" name="ml" inputmode="decimal" autocomplete="off"></label>` +
        (t === 'in' ? `<div class="quick">${[30, 50, 100].map(v => `<button type="button" data-v="${v}">${v} мл</button>`).join('')}</div>` : '');
      f.elements.ml.oninput = upd;
    }
    upd();
  };
  f.onclick = e => {
    const b = e.target.closest('button'); if (!b) return;
    const d = b.dataset;
    if (d.t) tab(d.t);
    if (d.v) { f.elements.ml.value = d.v; upd(); }
    if (d.s) { n[d.s] = Math.max(0, n[d.s] + +d.d); f.querySelector(`[data-o="${d.s}"]`).textContent = n[d.s]; upd(); }
    if ('edit' in d) openItem(x);
  };
  onSubmit(f, async () => {
    if (type === 'in' && !(ml() > 0)) throw new Error('Укажите, сколько мл добавили');
    if (type === 'set' && !(ml() >= 0)) throw new Error('Укажите остаток в мл');
    if (type === 'out' && !(n[5] + n[10])) throw new Error('Укажите, сколько колб разлили');
    if (after() < 0) throw new Error('Столько духов в остатке нет');
    const body = { action: 'op', type, id: x.id, ml: ml(), n5: n[5], n10: n[10], note: f.note.value };
    const key = JSON.stringify(body);
    if (sent && sent !== key) opId[type] = uid();
    sent = key;
    const t = type, d = await staff({ ...body, opId: opId[t] });
    put(d.item); dlg.close();
    if (view === 'history') showHistory();
    toast(`${{ in: 'Пополнено', out: 'Розлив списан', set: 'Остаток записан' }[t]}. ${d.item.name}: ${fmt(d.item.stock)} мл`);
  });
  tab(type);
}

function openItem(x) {
  const v = x || {};
  const fams = [...new Set([...Object.keys(FAMILIES), v.family].filter(Boolean))];
  open(x ? 'Изменить духи' : 'Новые духи', `<form><label>Бренд<input name="brand" value="${esc(v.brand)}" autocomplete="off"></label>
    <label>Название<input name="title" value="${esc(v.name)}" required autocomplete="off"></label>
    <label>Семейство<select name="family"><option value="">Не выбрано</option>${fams.map(f => `<option${f === v.family ? ' selected' : ''}>${esc(f)}</option>`).join('')}</select></label>
    <label>Ноты через запятую<input name="notes" value="${esc(v.notes)}" autocomplete="off"></label>
    <div class="two"><label>Цена 5 мл, ${esc(C.CURRENCY)}<input name="p5" inputmode="numeric" value="${v.p5 || ''}"></label><label>Цена 10 мл, ${esc(C.CURRENCY)}<input name="p10" inputmode="numeric" value="${v.p10 || ''}"></label></div>
    ${x ? `<label class="check"><input type="checkbox" name="hide"${v.hidden ? ' checked' : ''}>Скрыть от гостей</label>` : '<label>Сколько мл есть сейчас<input class="big" name="ml" inputmode="decimal" autocomplete="off"></label>'}
    <p class="err" role="alert"></p><button class="main">${x ? 'Сохранить' : 'Добавить духи'}</button></form>`);
  const f = dlg.querySelector('form'), opId = uid(), e = f.elements;
  onSubmit(f, async () => {
    const num = (el, what) => { if (!el.value.trim()) return 0; const n = parse(el.value); if (!(n >= 0)) throw new Error(`${what}: нужно число`); return n; };
    const item = { id: v.id, brand: e.brand.value.trim(), name: e.title.value.trim(), family: e.family.value, notes: e.notes.value.trim(), p5: num(e.p5, 'Цена 5 мл'), p10: num(e.p10, 'Цена 10 мл'), hidden: !!e.hide?.checked, ml: x ? undefined : num(e.ml, 'Количество мл') };
    const d = await staff({ action: 'save', item, opId });
    put(d.item); dlg.close();
    if (view === 'history') showHistory();
    toast(x ? 'Сохранено' : `Добавлены: ${d.item.name}`);
  });
}

async function showHistory() {
  const el = $('#history');
  if (!el.innerHTML) el.textContent = 'Загружаем…';
  try {
    const { rows } = await staff({ action: 'history' });
    let day = '';
    el.innerHTML = rows.map(r => {
      const t = new Date(r.t), d = t.toLocaleDateString('ru-RU', { day: 'numeric', month: 'long', weekday: 'long' });
      const head = d === day ? '' : `<h3 class="day">${esc(day = d)}</h3>`;
      const v = [r.n5 && `${r.n5} по 5 мл`, r.n10 && `${r.n10} по 10 мл`].filter(Boolean).join(', ');
      return `${head}<div class="ev"><span>${esc(r.name)}</span><strong>${r.ml > 0 ? '+' : r.ml < 0 ? '−' : ''}${fmt(Math.abs(r.ml))} мл</strong><small>${esc(r.type)}${v ? `: ${v}` : ''}. ${esc(r.who)}, ${t.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' })}${r.note ? `. ${esc(r.note)}` : ''}</small><small>стало ${fmt(r.after)} мл</small></div>`;
    }).join('') || '<p>Записей пока нет. Они появятся после первого пополнения.</p>';
  } catch (e) { el.textContent = e.message; }
}

/* ---------- Запуск ---------- */

$('#shop').textContent = document.title = C.SHOP_NAME;
$('#account').onclick = () => { if (!user) return openLogin(); setUser(null); $('#history').innerHTML = ''; load(); toast('Вы вышли'); };
$('#q').oninput = render;
$('#chips').onclick = e => { const b = e.target.closest('[data-f]'); if (b) { family = b.dataset.f; render(); $(`#chips [aria-pressed=true]`).focus(); } };
$('#shelf').onclick = e => { const b = e.target.closest('[data-id]'); if (b) openOp(b.dataset.id); };
$('#refill').onclick = () => items.length ? openPicker() : openItem();
$('#newItem').onclick = () => openItem();
$('#toggleView').onclick = () => { view = view === 'shelf' ? 'history' : 'shelf'; render(); scrollTo(0, 0); if (view === 'history') showHistory(); };
let lastLoad = Date.now();
document.addEventListener('visibilitychange', () => { if (!document.hidden && !dlg.open && Date.now() - lastLoad > 30000) { lastLoad = Date.now(); load(); } });
addEventListener('online', load);
render(); load();
if ('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js').catch(() => {});
