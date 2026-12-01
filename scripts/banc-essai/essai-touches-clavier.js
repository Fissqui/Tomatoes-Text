// Équations (2.5.40) : touches des claviers AZERTY français, AZERTY belge et QWERTY, dans la fenêtre et dans
// le texte. « = » de l'AZERTY belge (touche du « / » anglais) écrit « = » (il donnait une fraction), « < » de
// l'AZERTY français écrit « < » (il passait en code LaTeX) ; « / » fait une fraction, « ² » un carré, « \ »
// passe en code LaTeX, sur tous les claviers. (Windows simulé : MathLive y choisit ses dispositions.)
// Usage : node scripts/banc-essai/run.js scripts/banc-essai/essai-touches-clavier.js
module.exports = async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'platform', { get: () => 'Win32' });
    Object.defineProperty(navigator, 'language', { get: () => 'fr' });
    try { Object.defineProperty(navigator, 'userAgentData', { get: () => ({ platform: 'Windows' }) }); } catch {}
  });
  const v = (fn, arg) => page.evaluate(fn, arg);
  const cdp = await page.context().newCDPSession(page);
  const key = async ([k, code, vk, mods = 0]) => {
    await cdp.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: k, code, windowsVirtualKeyCode: vk, modifiers: mods });
    if (k.length === 1) await cdp.send('Input.dispatchKeyEvent', { type: 'char', key: k, code, text: k, windowsVirtualKeyCode: vk, modifiers: mods });
    await cdp.send('Input.dispatchKeyEvent', { type: 'keyUp', key: k, code, windowsVirtualKeyCode: vk, modifiers: mods });
  };
  const A = 1, C = 2, S = 8;
  const L = {
    a: ['a', 'KeyQ', 65], b: ['b', 'KeyB', 66], y: ['y', 'KeyY', 89], n: ['n', 'KeyN', 78], x: ['x', 'KeyX', 88],
    '2': ['2', 'Digit2', 50, S], eqFR: ['=', 'Equal', 187], eqBE: ['=', 'Slash', 191], ltFR: ['<', 'IntlBackslash', 226], gtFR: ['>', 'IntlBackslash', 226, S],
    bang: ['!', 'Slash', 191], sq: ['²', 'Backquote', 222], slashFR: ['/', 'Period', 190, S], numDiv: ['/', 'NumpadDivide', 111], pct: ['%', 'Quote', 222, S],
    bsFR: ['\\', 'Digit8', 56, A | C], bsUS: ['\\', 'Backslash', 220], aUS: ['a', 'KeyA', 65], slashUS: ['/', 'Slash', 191], eqUS: ['=', 'Equal', 187]
  };
  const cases = [
    [['eqBE'], '='], [['y', 'eqBE', '2'], 'y=2'], [['a', 'eqBE', 'b'], 'a=b'],
    [['a', 'eqFR', 'b'], 'a=b'], [['eqFR'], '='], [['a', 'ltFR', 'b'], 'a<b'], [['a', 'gtFR', 'b'], 'a>b'], [['n', 'bang'], 'n!'],
    [['x', 'sq'], 'x^2'], [['a', 'slashFR', 'b'], '\\frac{a}{b}'], [['a', 'numDiv', 'b'], '\\frac{a}{b}'], [['y', 'pct', 'b'], 'y\\%b'],
    [['aUS', 'slashUS', 'b'], '\\frac{a}{b}'], [['aUS', 'eqUS', 'b'], 'a=b']
  ];
  const fresh = async () => {
    await page.reload(); await page.waitForTimeout(1300);
    await v(() => { window.FTEditor.load({ content: { html: '<p>Texte </p>' }, settings: { mode: 'note' } }); document.getElementById('page').hidden = false; });
  };
  let bad = 0;
  for (const [keys, want] of cases) {
    await fresh();
    await v(() => window.FTFormules.open(null)); await page.waitForTimeout(250);
    for (const k of keys) await key(L[k]);
    const got = await v(() => document.getElementById('math-input').value);
    const okk = got === want;
    if (!okk) bad++;
    console.log((okk ? '  OK  ' : '  ÉCHEC ') + 'fenêtre ' + keys.join(' ') + ' -> ' + got + (okk ? '' : ' (attendu ' + want + ')'));
  }
  // « \ » : code LaTeX
  for (const k of ['bsFR', 'bsUS']) {
    await fresh();
    await v(() => window.FTFormules.open(null)); await page.waitForTimeout(250);
    await key(L.x); await key(L[k]);
    const m = await v(() => document.getElementById('math-input').mode);
    console.log((m === 'latex' ? '  OK  ' : '  ÉCHEC ') + 'fenêtre « \\ » (' + k + ') -> mode ' + m);
    if (m !== 'latex') bad++;
  }
  // Dans le texte (Alt+=)
  for (const [keys, want] of [[['y', 'eqBE', '2'], 'y=2'], [['eqBE'], '='], [['a', 'ltFR', 'b'], 'a<b'], [['a', 'slashFR', 'b'], '\\frac{a}{b}']]) {
    await fresh();
    await v(() => { const w = window.FTMoteur.view; w.dispatch(w.state.tr.setSelection(PM.state.TextSelection.create(w.state.doc, 7))); w.focus(); });
    await key(['=', 'Equal', 187, A]); await page.waitForTimeout(250);
    for (const k of keys) await key(L[k]);
    const got = await v(() => { const f = document.querySelector('#editor math-field'); return f ? f.value : null; });
    const okk = got === want;
    if (!okk) bad++;
    console.log((okk ? '  OK  ' : '  ÉCHEC ') + 'texte ' + keys.join(' ') + ' -> ' + got);
  }
  if (bad) throw new Error(bad + ' échec(s)');
};
