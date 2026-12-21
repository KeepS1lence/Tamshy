// Демо-режим: работает, пока в config.js не указан API_URL. Данные живут только в этой вкладке.
window.demoApi = (() => {
  const mk = (id, brand, name, family, notes, p5, p10, stock) => ({ id, brand, name, family, notes, p5, p10, stock, hidden: false });
  const items = [
    mk('1', 'Tom Ford', 'Lost Cherry', 'Гурманские', 'вишня, миндаль, бобы тонка', 9500, 18000, 85),
    mk('2', 'Maison Francis Kurkdjian', 'Baccarat Rouge 540', 'Восточные', 'шафран, амбра, кедр', 11000, 21000, 42),
    mk('3', 'Byredo', "Gypsy Water", 'Древесные', 'можжевельник, сандал, ваниль', 7500, 14000, 100),
    mk('4', 'Jo Malone', 'Wood Sage & Sea Salt', 'Свежие', 'морская соль, шалфей', 5000, 9500, 15),
    mk('5', 'Acqua di Parma', 'Arancia di Capri', 'Цитрусовые', 'апельсин, мандарин, кардамон', 4500, 8500, 64),
    mk('6', 'Diptyque', 'Eau Rose', 'Цветочные', 'роза, личи, мёд', 5500, 10500, 7),
    mk('7', 'Creed', 'Green Irish Tweed', 'Зелёные', 'фиалковый лист, ирис', 9000, 17000, 0)
  ];
  const h = 36e5, now = Date.now();
  const rows = [
    { t: now - 2 * h, type: 'Розлив', name: 'Tom Ford Lost Cherry', ml: -15, n5: 1, n10: 1, after: 85, who: 'Аида', note: '' },
    { t: now - 26 * h, type: 'Пополнение', name: 'Byredo Gypsy Water', ml: 100, n5: 0, n10: 0, after: 100, who: 'Аида', note: 'новый флакон' }
  ];
  const fail = m => { throw Object.assign(new Error(m), { user: true }); };
  const add = (type, x, ml, n5, n10, note) => rows.unshift({ t: Date.now(), type, name: `${x.brand} ${x.name}`.trim(), ml, n5, n10, after: x.stock, who: 'Демо', note: note || '' });
  return async b => {
    await new Promise(r => setTimeout(r, 250));
    if (b.action === 'login') return b.login === 'demo' && b.password === 'demo' ? { token: 'demo', name: 'Демо' } : fail('В демо логин demo и пароль demo');
    if (b.action === 'catalog') return { items: structuredClone(items.filter(x => b.token || !x.hidden)) };
    if (b.action === 'history') return { rows: structuredClone(rows) };
    if (b.action === 'op') {
      const x = items.find(i => i.id === b.id);
      const d = b.type === 'in' ? +b.ml : b.type === 'set' ? +b.ml - x.stock : -(b.n5 * 5 + b.n10 * 10);
      if (x.stock + d < 0) fail('Не хватает духов в остатке');
      x.stock = Math.round((x.stock + d) * 10) / 10;
      add({ in: 'Пополнение', out: 'Розлив', set: 'Пересчёт' }[b.type], x, d, b.n5 || 0, b.n10 || 0, b.note);
      return { item: { ...x } };
    }
    const d = b.item;
    let x = items.find(i => i.id === d.id);
    if (!x) { x = { id: 'n' + Date.now(), stock: +d.ml || 0 }; items.push(x); }
    const fresh = !d.id;
    Object.assign(x, { brand: d.brand, name: d.name, family: d.family, notes: d.notes, p5: +d.p5 || 0, p10: +d.p10 || 0, hidden: !!d.hidden });
    if (fresh) add('Новые духи', x, x.stock, 0, 0);
    return { item: { ...x } };
  };
})();
