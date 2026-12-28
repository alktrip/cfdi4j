// Behaviour of the project page: the seal demo, the rule map and the copy buttons.
{
  const es = document.documentElement.lang.startsWith('es');
  const T = es ? {
    ok: 'Sello íntegro', okText: 'El contenido es exactamente el que se selló.',
    bad: 'CFDI40102 en @Sello', badText: 'El sello no corresponde a la cadena original: el documento fue alterado.',
    off: 'Demostración no disponible', offText: 'Este navegador no permite usar WebCrypto en esta página.',
    copied: 'Copiado', failed: 'Selecciona el texto', none: 'Implementada sin salvedades.',
  } : {
    ok: 'Seal intact', okText: 'The content is exactly what was sealed.',
    bad: 'CFDI40102 at @Sello', badText: 'The seal does not match the cadena original: the document was altered.',
    off: 'Demo not available', offText: 'This browser does not allow WebCrypto on this page.',
    copied: 'Copied', failed: 'Select the text', none: 'Implemented with no caveats.',
  };
  const $ = (s) => document.querySelector(s);

  // Guilloche rosette, as on banknotes. Its shape comes from the bytes given.
  const rosette = (bytes, strands) => {
    const b = (i) => bytes[i % bytes.length];
    let d = '';
    for (let ring = 0; ring < 3; ring++) {
      const petals = 7 + b(ring) % 9;
      const inner = 3 + b(ring + 3) % 5;
      const radius = [74, 49, 25][ring];
      const swing = [17, 14, 11][ring] * (.75 + b(ring + 6) / 1020);
      for (let s = 0; s < strands; s++) {
        const phase = s / strands * Math.PI * 2;
        for (let i = 0; i <= 360; i++) {
          const a = i / 180 * Math.PI;
          const r = radius + swing * Math.sin(petals * a + phase) * (.72 + .28 * Math.cos(inner * a));
          d += `${i ? 'L' : 'M'}${(100 + r * Math.cos(a)).toFixed(1)} ${(100 + r * Math.sin(a)).toFixed(1)}`;
        }
      }
    }
    return `<path d="${d}" fill="none" stroke="currentColor" stroke-width="var(--w,.5)"/>`;
  };
  const art = (sel, seed) => { const svg = $(sel); if (svg) { svg.style.setProperty('--w', '.22'); svg.innerHTML = rosette(seed, 9); } };
  art('.hero > svg', [5, 9, 6, 1, 3, 2, 200, 180, 220]);
  art('.end > svg', [3, 6, 8, 2, 4, 1, 220, 200, 160]);

  // Demo: the seal is checked for real (RSA, SHA-256) against the edited cadena original.
  const paper = $('#demo');
  const fields = [...paper.querySelectorAll('input')];
  const restore = $('#restore');
  const fromBase64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
  const algorithm = { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' };
  let key, turn = 0;
  const show = (state, title, text) => {
    paper.classList.toggle('broken', state !== 'ok');
    $('#verdict').textContent = title;
    $('#verdict-text').textContent = text;
  };
  const check = async () => {
    const mine = ++turn;
    let cadena = CFDI4J.cadena;
    for (const f of fields) {
      const value = f.value.trim().replace(/\s+/g, ' ');
      cadena = cadena.replace(`|${f.dataset.sealed}|`, () => `|${value}|`);
    }
    const bytes = new TextEncoder().encode(cadena);
    key ??= crypto.subtle.importKey('spki', fromBase64(CFDI4J.publicKey), algorithm, false, ['verify']);
    const [valid, hash] = await Promise.all([
      crypto.subtle.verify(algorithm, await key, fromBase64(CFDI4J.sello), bytes),
      crypto.subtle.digest('SHA-256', bytes),
    ]);
    if (mine !== turn) return;
    $('#rosette').innerHTML = rosette(new Uint8Array(hash), 7);
    restore.hidden = fields.every((f) => f.value === f.dataset.sealed);
    if (valid) show('ok', T.ok, T.okText); else show('bad', T.bad, T.badText);
  };
  for (const f of fields) f.value = f.dataset.sealed;
  $('#seal').textContent = CFDI4J.sello;
  if (globalThis.crypto?.subtle) {
    paper.addEventListener('input', check);
    restore.addEventListener('click', () => { for (const f of fields) f.value = f.dataset.sealed; check(); fields[0].focus(); });
    check();
  } else {
    for (const f of fields) f.readOnly = true;
    $('#rosette').innerHTML = rosette([5, 9, 6, 1, 3, 2, 200, 180, 220], 7);
    show('off', T.off, T.offText);
  }

  // Rule map. One tab stop per matrix; the arrow keys move inside it.
  const states = ['implementada', 'parcial', 'requiere servicio externo', 'no aplica'];
  const labels = [...document.querySelectorAll('.legend span')].map((s) => s.textContent);
  const total = states.map(() => 0);
  const detail = $('#detail');
  let pressed;
  const select = (button, rule) => {
    pressed?.setAttribute('aria-pressed', 'false');
    pressed = button;
    button.setAttribute('aria-pressed', 'true');
    for (const b of button.parentElement.children) b.tabIndex = b === button ? 0 : -1;
    const [code, element, attribute, state, note] = rule;
    const [h, where, status, text] = detail.children;
    h.textContent = code;
    where.textContent = attribute ? `${element} / @${attribute}` : element;
    status.textContent = labels[states.indexOf(state)];
    text.textContent = note || T.none;
    text.lang = note ? 'es' : document.documentElement.lang;
  };
  for (const [id, prefix, first] of [['#cfdi', 'CFDI', 'CFDI40119'], ['#pagos', 'CRP', null]]) {
    const box = $(id);
    const rules = CFDI4J.rules.filter((r) => r[0].startsWith(prefix));
    rules.forEach((rule, i) => {
      const n = states.indexOf(rule[3]);
      total[n]++;
      const b = document.createElement('button');
      b.type = 'button';
      b.className = `i${n}`;
      b.tabIndex = i ? -1 : 0;
      b.title = rule[0];
      b.setAttribute('aria-label', `${rule[0]}, ${labels[n]}`);
      b.setAttribute('aria-pressed', 'false');
      b.addEventListener('click', () => select(b, rule));
      box.append(b);
      if (rule[0] === first) select(b, rule);
    });
    box.addEventListener('keydown', (e) => {
      const columns = getComputedStyle(box).gridTemplateColumns.split(' ').length;
      const step = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: columns, ArrowUp: -columns }[e.key];
      const next = step && box.children[[...box.children].indexOf(e.target) + step];
      if (step) e.preventDefault();
      if (next) { next.focus(); next.click(); }
    });
  }
  document.querySelectorAll('.legend b').forEach((b, i) => { b.textContent = total[i]; });

  // Code: light highlighting and copy.
  const token = /((?<!:)\/\/.*|<!--.*?-->|^#.*)|("[^"]*")|(<\/?[\w]+>|\b(?:boolean|new|int)\b)|\b([A-Z]\w+)\b/gm;
  for (const code of document.querySelectorAll('.code code')) {
    const text = code.textContent;
    const out = document.createDocumentFragment();
    let last = 0;
    for (const m of text.matchAll(token)) {
      const kind = m[1] ? 'c' : m[2] ? 's' : m[3] ? 'k' : 't';
      if (kind === 't' && !code.dataset.java) continue;
      const span = document.createElement('span');
      span.className = kind;
      span.textContent = m[0];
      out.append(text.slice(last, m.index), span);
      last = m.index + m[0].length;
    }
    out.append(text.slice(last));
    code.replaceChildren(out);
  }
  for (const b of document.querySelectorAll('.copy')) {
    const label = b.textContent;
    b.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(b.closest('.code').querySelector('code').textContent);
        b.textContent = T.copied;
      } catch { b.textContent = T.failed; }
      setTimeout(() => { b.textContent = label; }, 1800);
    });
  }
}
