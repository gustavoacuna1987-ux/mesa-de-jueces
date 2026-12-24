/* =========================================================================
   MAZOS — lectura de listas (ManaBox, Moxfield, MTGA, texto plano y CSV),
   guardado en el navegador y análisis de construcción por formato.
   No toca la pantalla: la interfaz llama a estas funciones.
   ========================================================================= */
registrarLinea('sinLimiteDeCopias', /any number of cards named/i);
registrarLinea('puedeSerComandante', /can be your commander/i);

/* Encabezados de sección que aparecen en las exportaciones. */
const SECCIONES = [
  [/^(commanders?|comandantes?)$/i, 'cmd'],
  [/^(deck|mainboard|main|maindeck|mazo|principal|library)$/i, 'main'],
  [/^(sideboard|side|banquillo)$/i, 'side'],
  [/^(maybeboard|maybe|considering|tal vez)$/i, 'fuera'],
  [/^(companions?|compañeros?)$/i, 'side'],
  [/^(tokens?|fichas?|attractions?|stickers?|planes?|schemes?)$/i, 'fuera'],
  [/^(about|name\s.*)$/i, 'fuera1'],
];
function seccionDe(linea) {
  const t = linea.replace(/^\/\/\s*/, '').replace(/^#+\s*/, '').replace(/[:\s]+$/, '').replace(/\s*\(\d+\)$/, '').trim();
  for (const [re, k] of SECCIONES) if (re.test(t)) return k;
  return null;
}

/** Quita de un nombre lo que agregan las apps: edición, número, foil, etiquetas. */
function limpiarNombre(n) {
  return n
    .replace(/\s+\*[A-Z]+\*\s*$/g, '')                  // *F*  *E*  (foil / etched de ManaBox y Moxfield)
    .replace(/\s+#\S.*$/, '')                           // #etiquetas de Moxfield / Archidekt
    .replace(/\s+\[[^\]]*\]\s*$/g, '')                  // [SET] o [Categoría]
    .replace(/\s+\([A-Za-z0-9]{2,6}\)(\s+[\w★-]+)?\s*$/, '') // (MH3) 208
    .replace(/\s+\*[A-Z]+\*\s*$/g, '')
    .replace(/\s*\/\s*\/\s*/g, ' // ')
    .trim();
}

/* ---------- CSV ---------- */
function partirCSV(linea, sep) {
  const out = []; let cur = '', q = false;
  for (let i = 0; i < linea.length; i++) {
    const ch = linea[i];
    if (q) {
      if (ch === '"' && linea[i + 1] === '"') { cur += '"'; i++; }
      else if (ch === '"') q = false;
      else cur += ch;
    } else if (ch === '"') q = true;
    else if (ch === sep) { out.push(cur); cur = ''; }
    else cur += ch;
  }
  out.push(cur);
  return out.map(s => s.trim());
}
function pareceCSV(txt) {
  const l = (txt.split(/\r?\n/).find(x => x.trim()) || '').toLowerCase();
  return /(^|[,;"])\s*(card )?name\s*("?)\s*[,;]/.test(l + ',') && /quantity|count|qty|cantidad/.test(l);
}
function leerCSV(txt) {
  const lineas = txt.split(/\r?\n/).filter(x => x.trim());
  const sep = (lineas[0].match(/;/g) || []).length > (lineas[0].match(/,/g) || []).length ? ';' : ',';
  const cab = partirCSV(lineas[0], sep).map(h => norm(h));
  const col = (...nombres) => cab.findIndex(h => nombres.includes(h));
  const iN = col('name', 'card name', 'card', 'nombre');
  const iQ = col('quantity', 'count', 'qty', 'cantidad');
  const iB = col('board', 'section', 'category', 'categoria', 'zone', 'list');
  const filas = [];
  for (const l of lineas.slice(1)) {
    const c = partirCSV(l, sep);
    if (!c[iN]) continue;
    const zona = iB >= 0 ? norm(c[iB] || '') : '';
    let sec = 'main';
    if (/command/.test(zona)) sec = 'cmd';
    else if (/side/.test(zona)) sec = 'side';
    else if (/maybe|consider|token/.test(zona)) sec = 'fuera';
    filas.push({ qty: Math.max(1, parseInt(c[iQ], 10) || 1), name: limpiarNombre(c[iN]), sec });
  }
  return filas;
}

/* ---------- texto ---------- */
function leerTexto(txt) {
  const filas = [];
  let sec = 'main', vistoAlgo = false, lineaVacia = false, huboEncabezado = false;
  for (let linea of txt.split(/\r?\n/)) {
    linea = linea.trim();
    if (!linea) { lineaVacia = vistoAlgo; continue; }
    const s = seccionDe(linea);
    if (s) {
      if (s === 'fuera1') continue;
      sec = s; lineaVacia = false; huboEncabezado = true; continue;
    }
    if (linea.startsWith('//') || linea.startsWith('#')) continue;
    if (/^(name|nombre)\s+/i.test(linea) && !vistoAlgo) continue;      // "Name Mi mazo" de MTGA
    // ManaBox: «// COMMANDER», el comandante y una línea en blanco; lo que sigue (sin encabezado) es el mazo.
    if (lineaVacia && sec === 'cmd') sec = 'main';
    // MTGA / MTGO: una línea en blanco separa el mazo del banquillo
    else if (lineaVacia && sec === 'main') sec = 'side';
    lineaVacia = false;
    const m = linea.match(/^(\d+)\s*[xX]?\s+(.+)$/);
    const qty = m ? +m[1] : 1;
    const name = limpiarNombre(m ? m[2] : linea);
    if (!name) continue;
    filas.push({ qty, name, sec });
    vistoAlgo = true;
  }
  // Una lista sin encabezados con líneas en blanco entre grupos no tiene banquillo de verdad:
  // si "lo de después de la línea en blanco" es más que un banquillo (15), todo es mazo.
  if (!huboEncabezado) {
    const side = filas.filter(f => f.sec === 'side');
    if (side.reduce((s, f) => s + f.qty, 0) > 15) side.forEach(f => { f.sec = 'main'; });
  }
  return filas;
}

/**
 * Lee una lista de mazo en cualquier formato conocido.
 * Devuelve { main:[{qty,card}], side:[…], cmd:[card], bad:[{qty,name}], formato:'csv'|'texto' }.
 */
function leerMazo(txt) {
  const formato = pareceCSV(txt) ? 'csv' : 'texto';
  const filas = formato === 'csv' ? leerCSV(txt) : leerTexto(txt);
  const r = { main: [], side: [], cmd: [], bad: [], formato };
  const sumar = (lista, card, qty) => {
    const ya = lista.find(x => x.card === card);
    if (ya) ya.qty += qty; else lista.push({ qty, card });
  };
  for (const f of filas) {
    if (f.sec === 'fuera') continue;
    const card = cardByName(f.name);
    if (!card) { r.bad.push({ qty: f.qty, name: f.name }); continue; }
    if (f.sec === 'cmd') { if (!r.cmd.includes(card)) r.cmd.push(card); }
    else sumar(f.sec === 'side' ? r.side : r.main, card, f.qty);
  }
  return r;
}

/** Formato sugerido según lo que trae la lista. */
function formatoSugerido(m) {
  const total = m.main.reduce((s, x) => s + x.qty, 0) + m.cmd.length;
  if (m.cmd.length) return 'commander';
  if (total >= 95) return 'commander';
  return 'any';
}

/* ---------- análisis de construcción (viene de la v5, sin la pantalla) ---------- */
const BASICA = /^(plains|island|swamp|mountain|forest|wastes|snow-covered)/i;
function analizarMazo(m, fk) {
  const F0 = FORMATS[fk] || FORMATS.any;
  const lista = m.main;
  const total = lista.reduce((s, x) => s + x.qty, 0) + (F0.cmd ? m.cmd.length : 0);
  const lands = lista.filter(x => isType(x.card, 'land')).reduce((s, x) => s + x.qty, 0);
  const nonland = lista.filter(x => !isType(x.card, 'land'));
  const nNon = nonland.reduce((s, x) => s + x.qty, 0);
  const avg = nNon ? nonland.reduce((s, x) => s + x.qty * (x.card.cmc || 0), 0) / nNon : 0;
  const ci = new Set();
  [...lista.map(x => x.card), ...m.cmd].forEach(c => (c.ci || '').split('').forEach(k => ci.add(k)));
  const todas = [...lista.map(x => x.card), ...(F0.cmd ? m.cmd : [])];
  const ilegales = fk === 'any' ? [] : todas.filter(c => !(c.lg || []).includes(fk));

  const problemas = [];
  if (F0.min && total < F0.min) problemas.push([`Faltan cartas: ${total} de ${F0.min} mínimas`, F0.cmd ? '903.5a' : '100.2a']);
  if (F0.max && total > F0.max) problemas.push([`Sobran cartas: ${total} y el máximo es ${F0.max}`, '903.5a']);
  if (F0.singleton) {
    const dup = lista.filter(x => x.qty > 1 && !BASICA.test(x.card.n) && !lineaDe(x.card, 'sinLimiteDeCopias'));
    if (dup.length) problemas.push([`Singleton roto: ${dup.map(d => d.qty + '× ' + d.card.n).join(', ')}`, '903.5b']);
  } else if (F0.copies) {
    const over = lista.filter(x => x.qty > F0.copies && !BASICA.test(x.card.n) && !lineaDe(x.card, 'sinLimiteDeCopias'));
    if (over.length) problemas.push([`Más de ${F0.copies} copias: ${over.map(d => d.qty + '× ' + d.card.n).join(', ')}`, '100.2a']);
  }
  if (F0.cmd) {
    if (!m.cmd.length) problemas.push(['No hay comandante designado', '903.3']);
    for (const c of m.cmd) if (!isType(c, 'legendary') && !lineaDe(c, 'puedeSerComandante'))
      problemas.push([`${c.n} no es legendaria`, '903.3']);
    if (m.cmd.length) {
      const id = new Set(m.cmd.flatMap(c => (c.ci || '').split('')));
      const fuera = lista.filter(x => (x.card.ci || '').split('').some(k => !id.has(k)));
      if (fuera.length) problemas.push([`Fuera de la identidad de color (${[...id].join('') || 'incolora'}): ${fuera.slice(0, 12).map(d => d.card.n).join(', ')}${fuera.length > 12 ? '…' : ''}`, '903.4']);
    }
  }
  const curva = {}; for (let i = 0; i <= 7; i++) curva[i] = 0;
  nonland.forEach(x => { curva[Math.min(7, Math.floor(x.card.cmc || 0))] += x.qty; });
  return { total, lands, avg, ci: [...ci], ilegales, problemas, curva, F0 };
}

/* ---------- guardado en el navegador ---------- */
const CLAVE_MAZOS = 'mdj.mazos.v1';
const MAZOS = { lista: [], usados: { you: null, opp: null } };
function guardarMazos() {
  try { localStorage.setItem(CLAVE_MAZOS, JSON.stringify(MAZOS)); return true; } catch (e) { return false; }
}
function cargarMazosGuardados() {
  try {
    const d = JSON.parse(localStorage.getItem(CLAVE_MAZOS) || 'null');
    if (d && Array.isArray(d.lista)) { MAZOS.lista = d.lista; MAZOS.usados = d.usados || MAZOS.usados; }
  } catch (e) { /* sin guardado disponible: se sigue sin él */ }
}
function nuevoMazo(nombre, texto, formato) {
  const m = leerMazo(texto);
  const mazo = {
    id: 'm' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
    nombre: nombre || (m.cmd[0] ? m.cmd[0].n : 'Mazo sin nombre'),
    formato: formato || formatoSugerido(m),
    texto, creado: Date.now(),
  };
  MAZOS.lista.unshift(mazo);
  guardarMazos();
  return mazo;
}
const mazoPorId = id => MAZOS.lista.find(x => x.id === id) || null;
/** Lista leída (con cartas) del mazo que usa un jugador en la mesa. */
function mazoEnMesa(p) {
  const mz = mazoPorId(MAZOS.usados[p]);
  return mz ? { mazo: mz, ...leerMazo(mz.texto) } : null;
}
