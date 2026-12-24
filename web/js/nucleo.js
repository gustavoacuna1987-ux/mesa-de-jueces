/* =========================================================================
   NÚCLEO: carga de datos, índices, utilidades, búsqueda de cartas y reglas
   ========================================================================= */
const DB = { cards: [], byName: new Map(), byOracle: new Map(), rulings: {}, rules: [], ruleByN: new Map(), sections: {}, glossary: [] };

const RUTA_DATOS = (typeof window !== "undefined" && window.RUTA_DATOS) || "datos/";
/* ---- carga de los datos (archivos .json.gz junto a la página) ----
   Se descargan con progreso real (bytes recibidos) y se descomprimen en el navegador.
   Los rulings no se cargan al abrir: recién cuando se consulta una carta (ver cargarRulings). */
async function bajarGz(ruta, alAvanzar) {
  const r = await fetch(ruta);
  if (!r.ok) throw new Error(`No se pudo descargar ${ruta} (${r.status})`);
  const total = +r.headers.get('Content-Length') || 0;
  const trozos = []; let recibidos = 0;
  const lector = r.body.getReader();
  for (;;) {
    const { done, value } = await lector.read();
    if (done) break;
    trozos.push(value); recibidos += value.length;
    if (alAvanzar) alAvanzar(recibidos, total);
  }
  const bytes = new Uint8Array(recibidos);
  let k = 0; for (const t of trozos) { bytes.set(t, k); k += t.length; }
  // Si el servidor ya lo descomprimió (Content-Encoding: gzip), llega como texto.
  if (bytes[0] !== 0x1f || bytes[1] !== 0x8b) return JSON.parse(new TextDecoder().decode(bytes));
  if (typeof DecompressionStream === 'undefined') throw new Error('NO_DS');
  const texto = await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).text();
  return JSON.parse(texto);
}
let RULINGS_PROMESA = null;
function cargarRulings() {
  if (!RULINGS_PROMESA) RULINGS_PROMESA = bajarGz(RUTA_DATOS + 'rulings.json.gz').then(d => { DB.rulings = d; DB.rulingsListos = true; return d; });
  return RULINGS_PROMESA;
}
function indexarCartas(cartas) {
  DB.cards = cartas;
  for (const c of cartas) {
    const previa = DB.byName.get(norm(c.n));   // si una carta y una ficha se llaman igual (Llanowar Elves), gana la carta
    if (!previa || (previa.ly === 'token' && c.ly !== 'token')) DB.byName.set(norm(c.n), c);
    DB.byOracle.set(c.o, c);
    const s = c.n.split(' // ')[0]; if (!DB.byName.has(norm(s))) DB.byName.set(norm(s), c);
  }
}
function indexarReglas(R) {
  DB.rules = R.rules; DB.sections = R.sections; DB.glossary = R.glossary; DB.crVersion = R.version; DB.cartasAl = R.cartasAl;
  DB.rules.forEach(r => DB.ruleByN.set(r.n, r));
}

/* ---- utilidades ---- */
const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const norm = s => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];

/* símbolos de maná -> pips */
function manaHTML(mc) {
  if (!mc) return '';
  return '<span class="mc">' + mc.replace(/\{([^}]+)\}/g, (_, s) => {
    const t = s.replace(/\//g, '');
    const cls = /^[WUBRG]$/.test(t) ? t : (t === 'C' ? 'C' : 'N');
    return `<span class="pip ${cls}">${esc(t)}</span>`;
  }) + '</span>';
}
function markup(text, q) {
  let h = esc(text);
  if (q) {
    const parts = q.split(/\s+/).filter(w => w.length > 2).map(w => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
    if (parts.length) h = h.replace(new RegExp('(' + parts.join('|') + ')', 'gi'), '<mark>$1</mark>');
  }
  return h;
}

/* ---- imágenes (Scryfall). tam: small | normal | art_crop ---- */
function imgURL(c, tam = 'normal') {
  if (!c || !c.i || c.i.length < 2) return '';
  const ext = tam === 'png' ? 'png' : 'jpg';
  return `https://cards.scryfall.io/${tam}/front/${c.i[0]}/${c.i[1]}/${c.i}.${ext}`;
}

/* ---- acceso a cartas ---- */
function cardByName(name) {
  if (!name) return null;
  return DB.byName.get(norm(name)) || DB.byName.get(norm(String(name).split(' // ')[0])) || null;
}
/** Texto oracle completo, uniendo caras de cartas de doble cara/split. */
function fullText(c) {
  if (!c) return '';
  let t = c.ot || '';
  if (c.f) t = c.f.map(f => (f.n ? f.n + ' — ' : '') + (f.tl || '') + '\n' + (f.ot || '')).join('\n//\n');
  return t;
}
function fullTypes(c) {
  if (!c) return '';
  return (c.tl || '') + (c.f ? ' ' + c.f.map(f => f.tl || '').join(' ') : '');
}
function ptOf(c) {
  if (c.p != null) return c.p + '/' + c.t;
  if (c.l != null) return 'Lealtad ' + c.l;
  if (c.df != null) return 'Defensa ' + c.df;
  if (c.f) { const f = c.f.find(x => x.p != null); if (f) return f.p + '/' + f.t; }
  return '';
}

/* =========================================================================
   BÚSQUEDA DE CARTAS  —  sintaxis: t: tipo | o: texto | c: color | m: coste
                                    cmc>=N | kw: | f: formato | resto = nombre
   ========================================================================= */
function parseQuery(q) {
  const terms = { name: [], type: [], oracle: [], color: null, ci: null, kw: [], fmt: null,
                  cmc: [], pow: [], tou: [], not: { type: [], oracle: [], kw: [] } };
  // admite  clave:valor  ·  clave<=valor  ·  "frase entre comillas"  ·  palabra suelta
  const re = /(-?)(t|type|o|oracle|c|color|id|kw|f|format|cmc|mv|pow|p|tou|def)\s*(>=|<=|!=|[:><=])\s*("[^"]*"|[^\s]*)|("[^"]+")|(\S+)/gi;
  let m;
  while ((m = re.exec(q))) {
    const neg = m[1] === '-';
    const key = (m[2] || '').toLowerCase();
    const op = m[3] === ':' ? '=' : m[3];
    const val = (m[4] || m[5] || m[6] || '').replace(/^"|"$/g, '');
    if (!val) continue;
    if (!key) { terms.name.push(norm(val)); continue; }
    const numeric = (bucket) => {
      const mm = val.match(/^(\d+(?:\.\d+)?)$/);
      if (mm) terms[bucket].push([op, parseFloat(mm[1])]);
    };
    switch (key) {
      case 't': case 'type': (neg ? terms.not.type : terms.type).push(norm(val)); break;
      case 'o': case 'oracle': (neg ? terms.not.oracle : terms.oracle).push(norm(val)); break;
      case 'kw': (neg ? terms.not.kw : terms.kw).push(norm(val)); break;
      case 'c': case 'color': terms.color = val.toUpperCase().replace(/[^WUBRGC]/g, ''); break;
      case 'id': terms.ci = val.toUpperCase().replace(/[^WUBRGC]/g, ''); break;
      case 'f': case 'format': terms.fmt = norm(val); break;
      case 'cmc': case 'mv': numeric('cmc'); break;
      case 'pow': case 'p': numeric('pow'); break;
      case 'tou': case 'def': numeric('tou'); break;
    }
  }
  return terms;
}
function cmpNum(v, op, n) {
  return op === '>=' ? v >= n : op === '<=' ? v <= n : op === '>' ? v > n
       : op === '<' ? v < n : op === '!=' ? v !== n : v === n;
}
function searchCards(q, limit = 240) {
  const t = parseQuery(q);
  const anything = t.name.length || t.type.length || t.oracle.length || t.color || t.ci || t.kw.length
                 || t.fmt || t.cmc.length || t.pow.length || t.tou.length
                 || t.not.type.length || t.not.oracle.length || t.not.kw.length;
  if (!anything) return [];
  const out = [];
  for (const c of DB.cards) {
    const nm = c._n || (c._n = norm(c.n));
    if (t.name.length && !t.name.every(w => nm.includes(w))) continue;
    if (t.type.length || t.not.type.length) {
      const tl = c._tl || (c._tl = norm(fullTypes(c)));
      if (!t.type.every(w => tl.includes(w))) continue;
      if (t.not.type.some(w => tl.includes(w))) continue;
    }
    if (t.oracle.length || t.not.oracle.length) {
      const ot = c._ot || (c._ot = norm(fullText(c)));
      if (!t.oracle.every(w => ot.includes(w))) continue;
      if (t.not.oracle.some(w => ot.includes(w))) continue;
    }
    if (t.color) { const cc = c.c || ''; if (![...t.color].every(x => cc.includes(x))) continue; }
    if (t.ci) { const cc = c.ci || ''; if (![...t.ci].every(x => cc.includes(x))) continue; }
    if (t.kw.length || t.not.kw.length) {
      const kw = c._kw || (c._kw = norm((c.kw || []).join(' ')));
      if (!t.kw.every(w => kw.includes(w))) continue;
      if (t.not.kw.some(w => kw.includes(w))) continue;
    }
    if (t.fmt && !(c.lg || []).some(f => f.startsWith(t.fmt))) continue;
    if (t.cmc.length && !t.cmc.every(([op, n]) => cmpNum(c.cmc || 0, op, n))) continue;
    if (t.pow.length && !(c.p != null && /^\d+$/.test(c.p) && t.pow.every(([op, n]) => cmpNum(+c.p, op, n)))) continue;
    if (t.tou.length && !(c.t != null && /^\d+$/.test(c.t) && t.tou.every(([op, n]) => cmpNum(+c.t, op, n)))) continue;
    out.push(c);
    if (out.length > 4000) break;
  }
  const first = t.name[0];
  const alchemy = c => c.n.startsWith('A-');   // rebalanceadas de Alchemy: al final
  out.sort((a, b) => {
    if (first) {
      const ea = a._n === first, eb = b._n === first;
      if (ea !== eb) return ea ? -1 : 1;
      const sa = a._n.startsWith(first), sb = b._n.startsWith(first);
      if (sa !== sb) return sa ? -1 : 1;
    }
    const aa = alchemy(a), ab = alchemy(b);
    if (aa !== ab) return aa ? 1 : -1;
    return a.n.localeCompare(b.n);
  });
  return out.slice(0, limit);
}

/* ---- render de carta ---- */
function cardHTML(c, q) {
  const pt = ptOf(c);
  let body = '';
  if (c.f && c.f.length > 1) {
    body = c.f.map(f => `<div class="fx"><div class="nm" style="font-size:13.5px">${esc(f.n || '')} <span>${manaHTML(f.mc)}</span></div>
      <div class="tl">${esc(f.tl || '')}${f.p != null ? ' · ' + f.p + '/' + f.t : ''}${f.l != null ? ' · Lealtad ' + f.l : ''}</div>
      <div class="ot">${markup(f.ot || '', q)}</div></div>`).join('');
  } else {
    body = `<div class="ot">${markup(c.ot || '', q)}</div>`;
  }
  return `<div class="mtgcard" data-o="${esc(c.o)}">
    <div class="nm"><span>${markup(c.n, q)}</span><span>${manaHTML(c.mc)}</span></div>
    <div class="tl">${esc(c.tl)}${pt ? ' <b style="color:var(--acc2);font-style:normal">· ' + esc(pt) + '</b>' : ''}</div>
    ${body}</div>`;
}

function keywordNotes(c) {
  const found = [];
  const txt = norm(fullText(c) + ' ' + (c.kw || []).join(' '));
  for (const k of KEYWORD_RULES) if (txt.includes(norm(k.kw))) found.push(k);
  if (!found.length) return '';
  return `<div class="sep"></div><h3>Reglas del reglamento aplicables</h3>` +
    found.slice(0, 14).map(k => `<div class="find note"><b>${esc(k.kw)}</b> <span class="rref" data-rule="${k.r}">${k.r}</span><span class="why">${esc(k.d)}</span></div>`).join('');
}

/* =========================================================================
   BÚSQUEDA EN LAS REGLAS
   ========================================================================= */
function searchRules(q, limit = 300) {
  q = q.trim();
  if (!q) return [];
  if (/^\d{3}(\.\d+[a-z]?)?$/.test(q)) {
    const pre = q + (q.includes('.') ? '' : '.');
    return DB.rules.filter(r => r.n === q || r.n.startsWith(pre)).slice(0, limit);
  }
  const words = norm(q).split(/\s+/).filter(Boolean);
  const out = [];
  for (const r of DB.rules) {
    const t = r._t || (r._t = norm(r.t));
    if (words.every(w => t.includes(w))) out.push(r);
    if (out.length >= limit) break;
  }
  return out;
}
function searchGlossary(q, limit = 40) {
  const w = norm(q);
  if (!w) return [];
  return DB.glossary.filter(g => norm(g.w).includes(w) || norm(g.d).includes(w)).slice(0, limit);
}
function ruleHTML(r, q) {
  return `<div class="rule" id="r-${r.n}"><span class="rn">${esc(r.n)}</span><span class="rs">${esc(DB.sections[r.s] || '')} · ${esc(r.ch || '')}</span>
    <div class="rt">${markup(r.t, q)}</div></div>`;
}
