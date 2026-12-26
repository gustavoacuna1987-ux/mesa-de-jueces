/* =========================================================================
   INTERFAZ — una sola mesa visual. Tocar una carta muestra lo que se puede
   hacer con ella ahora; el motor revisa cada jugada y cita la regla.
   ========================================================================= */

const esMovil = () => matchMedia('(max-width: 860px)').matches;
const CORTO = { untap: 'Enderezar', upkeep: 'Mantenimiento', draw: 'Robar', main1: 'Principal 1', begin: 'Inicio combate', attack: 'Atacantes', block: 'Bloqueadores', damage: 'Daño', endcbt: 'Fin combate', main2: 'Principal 2', end: 'Final', cleanup: 'Limpieza' };
const NIVEL = { err: ['✕', 'No se puede'], warn: ['!', 'Dudoso'], note: ['✓', 'Se puede'], ok: ['✓', 'Se puede'] };

/* ---------- piezas de texto ---------- */
const reglaHTML = r => (r ? `<span class="regla" data-regla="${esc(r)}" role="button" tabindex="0">CR ${esc(r)}</span>` : '');
const findHTML = f => `<div class="find ${f.lvl}"><span class="s">${NIVEL[f.lvl][0]}</span>${esc(f.msg)} ${reglaHTML(f.rule)}${f.why ? `<span class="why">${esc(f.why)}</span>` : ''}</div>`;

function aviso(msg, tipo) {
  const t = document.createElement('div');
  t.className = 'aviso' + (tipo === 'err' ? ' err' : '');
  t.textContent = msg;
  $('#avisos').appendChild(t);
  setTimeout(() => t.remove(), 3200);
}
const toast = aviso;   // el análisis de la pila (v5) usa este nombre

/* ---------- carta como imagen (con respaldo en texto si no carga) ---------- */
function cartaHTML(c, { nombre = '', attrs = '', clases = '', badges = '', tam = 'normal' } = {}) {
  const src = imgURL(c, tam);
  const n = c ? c.n : nombre;
  return `<button class="carta ${src ? '' : 'sinimg'} ${clases}" ${attrs} aria-label="${esc(n)}">` +
    (src ? `<img src="${src}" alt="" loading="lazy" decoding="async" onerror="this.parentNode.classList.add('sinimg')">` : '') +
    `<span class="cfb"><span class="n">${esc(n)}</span>${c && c.mc ? manaHTML(c.mc) : ''}<span class="t">${esc(c ? c.tl || '' : '')}</span>${c && ptOf(c) ? `<span class="t"><b>${esc(ptOf(c))}</b></span>` : ''}</span>${badges}</button>`;
}

/* =========================================================================
   HOJA (diálogo): una pila de pantallas con «Volver»
   ========================================================================= */
const HOJA = { pila: [] };
function abrirHoja(titulo, pintar, { ancha = false, nueva = false } = {}) {
  if (nueva) HOJA.pila = [];
  HOJA.pila.push({ titulo, pintar, ancha });
  pintarHoja();
}
function pintarHoja() {
  const h = HOJA.pila[HOJA.pila.length - 1];
  if (!h) return cerrarHoja();
  $('#hoja').hidden = false;
  $('#hoja').classList.toggle('ancha', !!h.ancha);
  $('#hojaTitulo').innerHTML = h.titulo;
  $('#hojaAtras').hidden = HOJA.pila.length < 2;
  const c = $('#hojaCuerpo');
  c.scrollTop = 0;
  h.pintar(c);
}
function repintarHoja() { const h = HOJA.pila[HOJA.pila.length - 1]; if (h && !$('#hoja').hidden) h.pintar($('#hojaCuerpo')); }
function cerrarHoja() {
  HOJA.pila = [];
  $('#hoja').hidden = true;
  if (PZ.playTimer) { clearInterval(PZ.playTimer); PZ.playTimer = null; }
}
$('#hojaAtras').onclick = () => { HOJA.pila.pop(); pintarHoja(); };

/* =========================================================================
   HACER UNA JUGADA: guarda para deshacer, ejecuta, repinta y avisa
   ========================================================================= */
function hacer(fn, { cerrar = true, preguntar: puede = true } = {}) {
  marcarDeshacer();
  if (S.combo) COMBO.lote++;
  const n0 = S.log.length;
  MESA.loteDesde = n0;
  let r;
  try { r = fn(); } catch (e) { console.error(e); aviso('Algo falló: ' + e.message, 'err'); }
  if (S.log && step().prio) soltarDisparos();   // pizarra.js: un ajuste a mano también lo ven las otras cartas
  if (S.combo) mirarCombo();   // combos.js: ¿la mesa volvió a quedar igual, con algo más?
  if (cerrar) cerrarHoja();
  renderAll();
  const nuevas = S.log.slice(n0);
  const mala = nuevas.find(e => e.lvl === 'err');
  if (mala) aviso('El juez dice que no: ' + (mala.findings.find(f => f.lvl === 'err') || {}).msg, 'err');
  const dec = siguienteDecision(), preguntar = puede && dec && !MESA.preguntada.has(dec.clave);
  if (!mala && preguntar) { MESA.preguntada.add(dec.clave); abrirDecision(dec); }   // elegir qué exiliar, tipo, adivinar, buscar
  else if (!mala && puede && esMovil() && nuevas.length && $('#hoja').hidden) aviso((nuevas.find(e => e.destacar) || nuevas[0]).text);   // con una hoja abierta, ella ya lo muestra
  return r;
}

/* =========================================================================
   NAVEGACIÓN
   ========================================================================= */
const VISTAS = ['mesa', 'mazos', 'combos', 'estadisticas', 'consulta', 'ayuda'];
function mostrarVista(v) {
  if (!VISTAS.includes(v)) v = 'mesa';
  $$('.vista').forEach(e => e.classList.toggle('on', e.id === 'v-' + v));
  $$('#nav button').forEach(b => b.classList.toggle('on', b.dataset.v === v));
  if (location.hash !== '#' + v) history.replaceState(null, '', '#' + v);
  if (v === 'mazos') renderMazos();
  if (v === 'estadisticas' && typeof renderEstadisticas === 'function') renderEstadisticas();
  if (v === 'combos') renderCombos();
  if (v === 'mesa' && S.log) ajustarMesa();
}
$$('#nav button').forEach(b => b.onclick = () => mostrarVista(b.dataset.v));
addEventListener('hashchange', () => mostrarVista(location.hash.slice(1)));

/* Clics comunes: reglas, cartas por nombre, cerrar hoja. */
document.addEventListener('click', e => {
  const rg = e.target.closest('[data-regla]');
  if (rg) { e.preventDefault(); e.stopPropagation(); abrirRegla(rg.dataset.regla); return; }
  if (e.target.closest('[data-cerrar]')) { cerrarHoja(); return; }
  const mc = e.target.closest('.mtgcard[data-o]');
  if (mc) { const c = DB.byOracle.get(mc.dataset.o); if (c) abrirFicha(c, { nueva: true }); return; }
  const cn = e.target.closest('[data-carta-nombre]');
  if (cn) { const c = cardByName(cn.dataset.cartaNombre); if (c) abrirFicha(c, { nueva: $('#hoja').hidden }); }
}, true);

document.addEventListener('keydown', e => {
  if (e.key === 'Escape') { if (!$('#hoja').hidden) cerrarHoja(); else $('#lateral').classList.remove('abierta'); return; }
  const t = e.target.tagName;
  if (t === 'INPUT' || t === 'TEXTAREA' || t === 'SELECT' || e.altKey) return;
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); e.shiftKey ? btnRehacer() : btnDeshacer(); return; }
  if (e.metaKey || e.ctrlKey) return;
  if (!$('#v-mesa').classList.contains('on') || !$('#hoja').hidden) return;
  const k = e.key.toLowerCase();
  if (e.key === ' ') { e.preventDefault(); hacer(() => declararMarcadas() || actNoResponse()); }
  else if (k === 'v' && S.stack.length > 1) { e.preventDefault(); hacer(() => actResolveAll(1500)); }
  else if (k === 'e') { e.preventDefault(); hacer(() => actSBA()); }
  else if (k === 'z') { e.preventDefault(); btnDeshacer(); }
});
function btnDeshacer() { if (deshacer()) { deshacerEnCombo(); renderAll(); aviso('Se deshizo la última jugada'); } else aviso('No hay nada que deshacer'); }
function btnRehacer() { if (rehacer()) { if (S.combo) { COMBO.lote++; mirarCombo(); } renderAll(); aviso('Se rehízo'); } }

/* =========================================================================
   MESA
   ========================================================================= */
let guardarPend = null;
function renderAll() {
  if (typeof renderBarraCombo === 'function') renderBarraCombo();   // vista-combos.js
  renderTurno(); renderJugador('opp'); renderJugador('you');
  renderPila(); renderBitacora(); renderVeredicto(); renderAcciones();
  clearTimeout(guardarPend); guardarPend = setTimeout(guardarMesa, 400);
}

/* ---------- barra de turno ---------- */
function renderTurno() {
  const grupos = Object.fromEntries(GROUPS);
  const miTurno = S.partida && S.partida.fase === 'jugando' && S.active === 'you' && S.partida.turnos.you ? ` <span class="t-mio">· tu ${S.partida.turnos.you}.º</span>` : '';
  const cj = typeof controlaAhora === 'function' && controlaAhora();   // Emrakul (control.js)
  const control = cj ? '' : S.controlJugador ? ` <span class="t-mio" title="Por ${esc(S.controlJugador.fuente)}">· controlas su próximo turno</span>` : '';
  $('#turno').innerHTML = `<span class="t-num">Turno ${S.turn}${miTurno}${control}</span>
    <button class="btn sec chico t-act" id="tActivo" title="${cj ? 'CR 724.1: este turno tú tomas sus decisiones · ' : ''}Cambiar el jugador activo">Activo: ${esc(pname(S.active))}${cj ? ' <span class="t-mio">· lo controlas tú</span>' : ''} ⇄</button>
    <div class="fases">${STEPS.map((s, i) => (grupos[i] && i ? '<span class="fase-sep"></span>' : '') +
      `<button class="fase ${i === S.step ? 'on' : ''} ${s.prio ? '' : 'sinprio'}" data-paso="${i}" title="${esc(s.n)} · CR ${s.r}${s.prio ? '' : ' · nadie recibe prioridad'}">${CORTO[s.k]}</button>`).join('')}</div>
    <span class="t-prio">Prioridad: <b>${esc(pname(S.priority))}</b> · pases ${S.passes}/${passesNeeded()}</span>`;
  $('#tActivo').onclick = () => hacer(() => {
    S.active = OPP(S.active); S.priority = S.active; S.passes = 0;
    push(`Ahora el jugador activo es ${pname(S.active)}`, 'note', [F('note', 'Ajuste manual del turno', '102.1', 'El jugador activo es aquel cuyo turno está en curso.')]);
  });
  $$('#turno [data-paso]').forEach(b => b.onclick = () => hacer(() => {
    if (+b.dataset.paso > S.step && declararMarcadas() && (S.stack.length || S.log[S.log.length - 1].lvl === 'err')) return;   // primero se resuelve lo que se disparó
    S.step = +b.dataset.paso; S.passes = 0; S.priority = S.active;
    if (!PASOS_COMBATE.includes(step().k)) salirDelCombate();   // combate.js
    if (step().k === 'cleanup') borrarDano();
    olvidarMarcas();
  }));
  const on = $('#turno .fase.on');
  if (on && esMovil()) on.scrollIntoView({ inline: 'center', block: 'nearest' });
}

/* ---------- un jugador: cabecera, campo y mano ---------- */
const CLAVE_ORDEN = q => (tipoVivo(q, 'creature') ? 0 : tipoVivo(q, 'land') ? 2 : 1);   // como está ahora (Imprisoned in the Moon la vuelve tierra)
function gruposDeCampo(p) {
  const filas = [[], [], []];
  const porClave = new Map();
  for (const q of S.bf[p]) {
    const k = [q.name, q.token ? 't' : '', q.tapped ? 'g' : '', q.sick ? 's' : '', q.attacking ? 'a' : '', q.blocking ? 'b' : '',
      MESA.atacantes.has(q.id) ? 'x' : '', MESA.bloqueos.some(b => b[0] === q.id) ? 'y' : '', q.imprint || '', q.imprintPend ? 'p' : '', q.tipo || '', resumenContadores(q), q.adj || '', ptVivo(q) || '', [...caracteristicas(q).claves.keys()].join(','), q.dano || 0, q.atacaA || '', q.attacking ? 'a' : '', q.blocking || '', q.dueno || ''].join('|');
    const agrupar = S.grouped && (q.token || isType(q.card, 'land') || true);
    const kk = agrupar ? k : k + '|' + q.id;
    if (!porClave.has(kk)) { const g = []; porClave.set(kk, g); filas[CLAVE_ORDEN(q)].push(g); }
    porClave.get(kk).push(q);
  }
  return filas;
}
function permHTML(grupo) {
  const q = grupo[0];
  const b = [];
  if (grupo.length > 1) b.push(`<span class="bd n">×${grupo.length}</span>`);
  const criatura = tipoVivo(q, 'creature');
  if (q.dano) b.push(`<span class="bd dn" title="Daño marcado hasta la limpieza (CR 514.2)">${q.dano} daño</span>`);
  if (q.attacking) b.push(`<span class="bd at"${q.atacaA && S.seats > 2 ? ` title="Ataca a ${esc(pname(q.atacaA))}"` : ''}>ataca${q.atacaA && S.seats > 2 && q.atacaA !== 'you' ? ` · O${{ opp: 1, opp2: 2, opp3: 3 }[q.atacaA]}` : ''}</span>`);
  else if (q.blocking) b.push('<span class="bd bl">bloquea</span>');
  else if (q.sick && criatura && !tieneClave(q, 'haste')) b.push('<span class="bd zz">mareo</span>');
  const prestada = q.dueno && q.dueno !== q.ctrl;
  if (prestada) b.push(`<span class="bd pr" title="Es de ${esc(pname(q.dueno))}: si deja el campo va a sus zonas (CR 108.3)">${q.token ? 'ficha ' : ''}prestada</span>`);
  else if (q.token) b.push('<span class="bd fi">ficha</span>');
  if (q.imprintPend) b.push('<span class="bd im pend">¿exiliar?</span>');
  else if (faltaTipo(q)) b.push('<span class="bd im pend">¿tipo?</span>');
  else if (faltaColor(q)) b.push('<span class="bd im pend">¿color?</span>');
  else if (q.color) b.push(`<span class="bd im">${COLOR_NOMBRE[q.color]}</span>`);
  else if (q.tipo && pideTipo(q.card)) b.push(`<span class="bd im" title="Tipo elegido: ${esc(q.tipo)}">${esc(q.tipo)}</span>`);
  else if (cartaImpronta(q)) b.push(`<span class="bd im" title="Exilió ${esc(q.imprint)}"><span class="largo">exilió </span>${esc(q.imprint.split(',')[0])}</span>`);
  else if (esAura(q) && !q.adj && !q.unirNo) b.push('<span class="bd im pend">¿a qué?</span>');
  else if (q.adj && buscarPerm(q.adj)) b.push(`<span class="bd im" title="Unida a ${esc(buscarPerm(q.adj).name)}">→ ${esc(buscarPerm(q.adj).name.split(',')[0])}</span>`);
  const vivo = criatura && ptCambiado(q);
  const leal = lealtadDe(q), otros = Object.entries(contadoresDe(q)).filter(([t, n]) => t !== LEALTAD && n > 0);
  if (leal != null) b.push(`<span class="bd ct" title="Lealtad ${leal}${otros.length ? ' · ' + esc(resumenContadores(q)) : ''}">${leal}</span>`);
  else if (otros.length) b.push(`<span class="bd ct ${vivo ? 'alto' : ''}" title="${esc(resumenContadores(q))}">${esc(otros.map(([t, n]) => `${n}× ${t}`).join(' · '))}</span>`);
  if (vivo) b.push(`<span class="bd pt vivo" title="${esc(textoCaracteristicas(q))}">${esc(ptVivo(q))}</span>`);
  else if (criatura && !imgURL(q.card) && (ptVivo(q) || ptOf(q.card))) b.push(`<span class="bd pt">${esc(ptVivo(q) || ptOf(q.card))}</span>`);
  const cl = [MESA.atacantes.has(q.id) ? 'sel' : '', q.attacking ? 'atacando' : '', q.blocking || MESA.bloqueos.some(x => x[0] === q.id) ? 'bloqueando' : ''].join(' ');
  return `<div class="ranura ${q.tapped ? 'girada' : ''}">${cartaHTML(q.card, { nombre: q.name, attrs: `data-grupo="${grupo.map(x => x.id).join(',')}"`, clases: cl, badges: b.join('') })}</div>`;
}
function enZonaDeMando(p) {
  const n = S.commander[p];
  if (!fmt().cmd || !n) return false;
  const k = norm(n);
  return !S.bf[p].some(q => norm(q.name) === k) && !S.stack.some(o => o.kind === 'spell' && !o.isCopy && o.card && norm(o.card.n) === k)
    && !S.hand[p].some(x => norm(x) === k) && !S.gy[p].some(x => norm(x) === k) && !S.ex[p].some(x => norm(x) === k);
}
function renderJugador(p) {
  const tu = p === 'you';
  const el = $('#j-' + p);
  const vidaBaja = S.life[p] <= 5;
  const condR = (S.poolR && S.poolR[p]) || [];
  const mz = mazoEnMesa(p);
  const otros = !tu && S.seats > 2 ? `<span class="otros-rivales">${seatList().slice(2).map(s => `<span class="chip">${esc(pname(s))} <b data-vida-otro="${s}">${S.life[s]}</b></span>`).join('')}</span>` : '';
  // La mano del rival va en su misma línea de encabezado, en chico: así su lado deja más alto al campo.
  const manoRival = tu ? '' : `<span class="mano mano-rival" title="Mano del oponente · ${S.hand[p].length}"><span class="mano-et">Mano ${S.hand[p].length}</span>${S.hand[p].map((n, i) => cartaHTML(cardByName(n), { nombre: n, attrs: `data-mano="${p}" data-i="${i}"`, tam: 'small' })).join('')}<button class="agregar" data-agregar="${p}" aria-label="Agregar carta al oponente"><b>+</b></button></span>`;
  const cab = `<div class="j-cab">
      <button class="j-nombre" data-contj="${p}" title="Contadores de ${tu ? 'ti' : 'este jugador'} (veneno, energía, experiencia)">${tu ? 'Tú' : esc(pname('opp'))}</button>${Object.entries(contJug(p)).filter(([, n]) => n > 0).map(([t, n]) => `<button class="chip cj ${t === 'poison' && n >= 7 ? 'baja' : ''}" data-contj="${p}">${esc(nombreContJug(t))} <b>${n}</b></button>`).join('')}
      <span class="vida ${vidaBaja ? 'baja' : ''}" title="Vidas"><button data-vida="${p}" data-d="-1" aria-label="Restar una vida">−</button><input type="number" inputmode="numeric" value="${S.life[p]}" data-vida-in="${p}" aria-label="Vidas ${tu ? "tuyas" : "del oponente"}"><button data-vida="${p}" data-d="1" aria-label="Sumar una vida">+</button></span>
      <label class="mana ${S.pool[p] || condR.length ? '' : 'vacia'}" title="Maná disponible en tu reserva">Maná <input data-pool="${p}" value="${esc(S.pool[p])}" placeholder="ej. 2CC" autocomplete="off" spellcheck="false"></label>
      ${condR.map((r, i) => `<button class="mana-cond" data-mcond="${i}" title="${esc(`${r.m} de ${r.fuente}: solo para ${condicionLarga(r)} (CR 106.6). Toca para quitarlo.`)}">${manaHTML('{' + r.m.split('').join('}{') + '}')} <span>solo ${esc(condicionCorta(r))}</span></button>`).join('')}
      ${otros}
      ${manoRival}
      <span class="espacio"></span>
      <button class="pila-z" data-zona="gy" data-p="${p}" aria-label="Cementerio">Cem<span class="largo">enterio</span> <b>${S.gy[p].length}</b></button>
      <button class="pila-z" data-zona="ex" data-p="${p}" aria-label="Exilio">Ex<span class="largo">ilio</span> <b>${S.ex[p].length}</b>${gratisDisponibles(p).length ? ` <i class="gr" title="Puedes lanzar gratis desde el exilio en este turno">${gratisDisponibles(p).length} gratis</i>` : ''}</button>
      ${hayBiblioteca(p) ? `<button class="pila-z biblio" data-biblio="${p}" title="Robar, mirar, buscar o barajar" aria-label="Biblioteca">Bib<span class="largo">lioteca</span> <b>${S.lib[p].length}</b></button>`
        : mz ? `<button class="pila-z" data-mazo-de="${p}" title="${esc(mz.mazo.nombre)}">Mazo</button>` : ''}
    </div>`;
  const filas = gruposDeCampo(p);
  const vacioTotal = !S.bf.you.length && !S.bf.opp.length && !S.hand.you.length && !S.hand.opp.length && !S.stack.length;
  let campo = `<div class="campo">`;
  if (tu && vacioTotal) {
    const ultimo = mazoPorId(MAZOS.usados.you) || MAZOS.lista[0];
    campo += ultimo ? `<div class="panel" style="max-width:560px"><h2>La mesa está vacía</h2>
      <p>Juega una partida de prueba: se baraja tu mazo, robas 7 y decides si haces mulligan. También puedes armar una situación a mano con <b>+ Carta</b>.</p>
      <div class="fila"><button class="btn pri" data-jugar="${ultimo.id}">Jugar con «${esc(ultimo.nombre)}»</button><button class="btn sec" data-ejemplo="ulalek">Ejemplo de Ulalek</button></div></div>`
      : `<div class="panel" style="max-width:560px"><h2>La mesa está vacía</h2>
      <p>Importa tu mazo en <b>Mazos</b> (sirve la exportación de ManaBox) para jugar partidas de prueba, o mira el ejemplo.</p>
      <div class="fila"><button class="btn pri" data-ir="mazos">Ir a Mazos</button><button class="btn sec" data-ejemplo="ulalek">Probar el ejemplo de Ulalek</button></div></div>`;
  }
  const mando = enZonaDeMando(p) ? `<div class="zona-mando" title="Zona de mando">${cartaHTML(cardByName(S.commander[p]), { nombre: S.commander[p], attrs: `data-mando="${p}"`, badges: `<span class="bd fi">mando${S.cmdCast[p] ? ' +' + S.cmdCast[p] * 2 : ''}</span>` })}</div>` : '';
  // Carriles del campo: criaturas, otros permanentes y tierras. Tus tierras quedan cerca de tu mano y
  // las del rival al fondo de su lado, como en una mesa real. ajustarCampo() los junta si no caben.
  const filaHTML = (lista, k, extra = '') => (lista.length || extra ? `<div class="fila-cartas" data-carril="${k}">${extra}${lista.map(permHTML).join('')}</div>` : '');
  const carriles = [filaHTML(filas[0], 'cri', mando), filaHTML(filas[1], 'otr'), filaHTML(filas[2], 'tie')];
  campo += (tu ? carriles : carriles.reverse()).join('');
  campo += `</div>`;
  const mano = `<div class="mano-et">${tu ? 'Tu mano' : 'Mano del oponente'} · ${S.hand[p].length}</div>
    <div class="mano">${S.hand[p].map((n, i) => cartaHTML(cardByName(n), { nombre: n, attrs: `data-mano="${p}" data-i="${i}"`, tam: tu ? 'normal' : 'small' })).join('')}
    <button class="agregar" data-agregar="${p}"><b>+</b>Carta</button></div>`;
  el.innerHTML = tu ? cab + campo + mano : cab + campo;
  if (!tu) el.classList.toggle('sin-cartas', !S.bf[p].length); else el.classList.toggle('sin-mano', !S.hand[p].length);
  repartirAlto();

  el.querySelectorAll('[data-vida]').forEach(b => b.onclick = () => hacer(() => corregirVida(p, S.life[p] + +b.dataset.d)));
  el.querySelector('[data-vida-in]').onchange = e => hacer(() => corregirVida(p, +e.target.value || 0));
  el.querySelector('[data-pool]').oninput = e => { S.pool[p] = e.target.value.toUpperCase(); };
  el.querySelectorAll('[data-mcond]').forEach(b => b.onclick = () => hacer(() => quitarManaCondicionado(p, +b.dataset.mcond)));
  el.querySelectorAll('[data-vida-otro]').forEach(b => b.parentNode.onclick = () => abrirPartida());
  el.querySelectorAll('[data-zona]').forEach(b => b.onclick = () => abrirZona(p, b.dataset.zona));
  el.querySelectorAll('[data-contj]').forEach(b => b.onclick = () => abrirContJug(b.dataset.contj));
  el.querySelectorAll('[data-grupo]').forEach(b => b.onclick = () => abrirPermanente(b.dataset.grupo.split(',').map(Number)));
  el.querySelectorAll('[data-mano]').forEach(b => b.onclick = () => abrirCartaMano(p, +b.dataset.i));
  el.querySelectorAll('[data-mando]').forEach(b => b.onclick = () => abrirMando(p));
  el.querySelectorAll('[data-agregar]').forEach(b => b.onclick = () => abrirAgregar(p));
  el.querySelectorAll('[data-mazo-de]').forEach(b => b.onclick = () => abrirAgregar(p, { soloMazo: true }));
  el.querySelectorAll('[data-biblio]').forEach(b => b.onclick = () => abrirBiblioteca(p));
  el.querySelectorAll('[data-jugar]').forEach(b => b.onclick = () => abrirNuevaPartida(b.dataset.jugar || null));
  el.querySelectorAll('[data-ejemplo]').forEach(b => b.onclick = () => cargarEjemplo(b.dataset.ejemplo));
  el.querySelectorAll('[data-ir]').forEach(b => b.onclick = () => mostrarVista(b.dataset.ir));
  ajustarJugador(el);
}

/* ---------- que todo quepa en la mesa ----------
   El campo es lo importante y nunca se corta. Se prueban varios acomodos (criaturas, otros
   permanentes y tierras en 3, 2 o 1 fila; bajando a otra línea o superponiendo las cartas como
   una mano abierta) y se queda el que deja ver más de cada carta. Solo si nada cabe ni con
   cartas mínimas aparece la barra para desplazarse. */
const manoAsomada = () => matchMedia('(hover: hover) and (pointer: fine) and (min-width: 861px)').matches;
/** Superpone las cartas de una fila para que quepa a lo ancho. Devuelve cuánto se tapa (0 a 1) o null si no alcanza. */
function solapar(fila, cw) {
  const hijos = [...fila.children];
  fila.style.gap = ''; hijos.forEach(h => { h.style.marginLeft = ''; });
  if (hijos.length < 2 || fila.scrollWidth <= fila.clientWidth + 1) return 0;
  const g = parseFloat(getComputedStyle(fila).columnGap) || 0;
  const sobra = fila.scrollWidth - fila.clientWidth + 2;
  const tope = cw * 0.68;                       // cada carta deja ver al menos un tercio
  const o = (sobra + g * (hijos.length - 1)) / (hijos.length - 1);
  fila.style.gap = '0px';
  hijos.slice(1).forEach(h => { h.style.marginLeft = `${-Math.min(o, tope)}px`; });
  return o <= tope ? o / cw : null;
}
function ajustarCampo(campo, { max, comodo, min }) {
  campo.classList.remove('desborda', 'envuelve');
  campo.style.removeProperty('--cw');
  if (campo.querySelector('.panel')) return;
  if (!campo.clientHeight) return;              // la mesa no está a la vista: se ajusta al volver
  const orig = [...campo.querySelectorAll(':scope > .fila-cartas')].map(f => ({ k: f.dataset.carril, hijos: [...f.children] }));
  if (!orig.length) return;
  const nuevaFila = (k, hijos) => { const f = document.createElement('div'); f.className = 'fila-cartas'; f.dataset.carril = k; hijos.forEach(h => { h.style.marginLeft = ''; f.appendChild(h); }); return f; };
  const armar = n => {
    let filas;
    if (n === 1) filas = [nuevaFila('todo', orig.flatMap(o => o.hijos))];
    else if (n === 2) {
      filas = [];
      const noTierras = orig.filter(o => o.k !== 'tie').flatMap(o => o.hijos);
      for (const o of orig) {
        if (o.k === 'tie') filas.push(nuevaFila('tie', o.hijos));
        else if (noTierras.length) { filas.push(nuevaFila('per', noTierras)); noTierras.length = 0; }
      }
    } else filas = orig.map(o => nuevaFila(o.k, o.hijos));
    campo.replaceChildren(...filas);
    return filas;
  };
  const poner = cw => campo.style.setProperty('--cw', cw + 'px');
  const cabe = () => campo.scrollHeight <= campo.clientHeight + 1;
  /** Mayor tamaño de carta (búsqueda binaria) con el que cabe un acomodo, y cuánto se tapa. */
  const medir = (n, envolver) => {
    const filas = armar(n);
    campo.classList.toggle('envuelve', envolver);
    const prueba = cw => {
      poner(cw);
      if (envolver) return cabe() ? 0 : null;
      const t = filas.map(f => solapar(f, cw));
      return t.includes(null) || !cabe() ? null : Math.max(...t);
    };
    let lo = min, hi = max, mejor = null;
    if (prueba(lo) === null) return null;
    while (lo <= hi) {
      const mid = Math.floor((lo + hi) / 2);
      const t = prueba(mid);
      if (t !== null) { mejor = { n, envolver, cw: mid, tapa: t }; lo = mid + 1; } else hi = mid - 1;
    }
    if (!mejor) mejor = { n, envolver, cw: min, tapa: prueba(min) };
    mejor.puntaje = mejor.cw * (1 - 0.75 * mejor.tapa);
    return mejor;
  };
  const opciones = [];
  for (const n of [...new Set([orig.length, Math.min(2, orig.length), 1])])
    for (const envolver of [true, false]) { const r = medir(n, envolver); if (r) opciones.push(r); }
  const elegida = opciones.sort((a, b) => b.puntaje - a.puntaje)[0];
  if (elegida) {
    const filas = armar(elegida.n);
    campo.classList.toggle('envuelve', elegida.envolver);
    poner(elegida.cw);
    if (!elegida.envolver) filas.forEach(f => solapar(f, elegida.cw));
    return;
  }
  armar(orig.length);
  poner(comodo);
  campo.classList.add('envuelve', 'desborda');
}
function ajustarJugador(el) {
  const campo = el.querySelector('.campo');
  if (campo) ajustarCampo(campo, esMovil() ? { max: 64, comodo: 46, min: 34 } : { max: innerWidth >= 1600 ? 124 : 112, comodo: 66, min: 42 });
  const mano = el.querySelector('.mano');
  if (mano && el.id === 'j-you' && manoAsomada()) solapar(mano, parseFloat(getComputedStyle(mano).getPropertyValue('--cw')) || 60);
}
/* Reparte el alto según cuántos carriles tiene cada lado: un rival con pocas cartas cede espacio. */
function repartirAlto() {
  const o = $('#j-opp'), y = $('#j-you');
  if (!o || !y) return;
  const carriles = p => gruposDeCampo(p).filter(f => f.length).length;
  o.style.flexGrow = Math.max(S.combo ? 0 : 1, Math.min(2, carriles('opp')));   // en la mesa de combos el rival casi siempre está vacío
  y.style.flexGrow = Math.min(3, Math.max(1, carriles('you'))) + 1;
}
function ajustarMesa() { $$('.jugador').forEach(ajustarJugador); }
let ajustePend = null;
addEventListener('resize', () => { clearTimeout(ajustePend); ajustePend = setTimeout(() => { if (S.log) { renderJugador('opp'); renderJugador('you'); } }, 120); });

/* Vista grande al pasar el mouse: en el campo las cartas pueden quedar chicas. */
const PREVIA = { el: null, t: null };
function iniciarVistaPrevia() {
  const tapete = $('#tapete');
  if (!tapete || PREVIA.el) return;
  PREVIA.el = document.createElement('div');
  PREVIA.el.className = 'vista-previa'; PREVIA.el.hidden = true;
  document.body.appendChild(PREVIA.el);
  const ocultar = () => { clearTimeout(PREVIA.t); PREVIA.el.hidden = true; };
  tapete.addEventListener('mouseover', e => {
    const c = e.target.closest('.campo .carta, .rival .mano .carta');
    if (!c || !matchMedia('(hover: hover)').matches) return ocultar();
    const img = c.querySelector('img');
    if (!img || c.classList.contains('sinimg') || c.getBoundingClientRect().width > 150) return ocultar();
    clearTimeout(PREVIA.t);
    PREVIA.t = setTimeout(() => {
      const r = c.getBoundingClientRect(), t = tapete.getBoundingClientRect();
      PREVIA.el.innerHTML = `<img src="${img.src.replace('/small/', '/normal/')}" alt="">`;
      const izq = r.left + r.width / 2 > t.left + t.width / 2;
      PREVIA.el.style.left = (izq ? t.left + 12 : t.right - 12 - 250) + 'px';
      PREVIA.el.style.top = Math.max(t.top + 8, Math.min(t.bottom - 358, r.top + r.height / 2 - 175)) + 'px';
      PREVIA.el.hidden = false;
    }, 260);
  });
  tapete.addEventListener('mouseleave', ocultar);
  tapete.addEventListener('click', ocultar);
}
iniciarVistaPrevia();
function cargarEjemplo(k) {
  hacer(() => EJEMPLOS[k].montar());
  aviso('Ejemplo listo: toca Glaring Fleshraker en tu mano');
}

/* ---------- pila (lateral) ---------- */
function renderPila() {
  const t = S.tally;
  const opps = seatList().filter(s => s !== 'you');
  const dmg = opps.map(s => t.dmg[s] || 0);
  const hayCuenta = t.spells || t.triggers || t.copies || t.tokens || dmg.some(d => d);
  let h = '';
  if (hayCuenta) {
    const igual = dmg.every(d => d === dmg[0]);
    h += `<div class="contador">
      <div class="fila" style="justify-content:space-between;margin:0"><b class="chica muted">Cuenta de la secuencia</b><button class="btn sec chico" id="tallyCero">Reiniciar</button></div>
      ${dmg.some(d => d) ? `<div><span class="grande">${igual ? dmg[0] : dmg.join(' / ')}</span> <span class="chica muted">de daño a ${igual ? '<b>cada</b> oponente' : 'los oponentes'}</span></div>` : ''}
      <div class="cifras"><span><b>${t.spells}</b>hechizos</span><span><b>${t.triggers}</b>disparos</span><span><b>${t.copies}</b>copias</span><span><b>${t.tokens}</b>fichas</span></div></div>`;
  }
  for (const d of S.pend || []) h += `<button class="op pri pend-dec" data-pend="${d.id}"><span class="ot">${esc(d.fuente)}: ${d.tipo === 'adivinar' ? `adivinar ${d.n}` : d.tipo === 'nombrar' ? 'nombra una carta' : d.tipo === 'pacto' ? `¿te quedas con ${esc(d.vistas[d.vistas.length - 1])}?` : d.tipo === 'contadores' ? '¿cuántos contadores quitaste?' : d.tipo === 'buscarVarias' ? 'buscar y exiliar' : d.tipo === 'unir' ? '¿a qué se une?' : d.tipo === 'pagaOno' ? (d.custodia ? `custodia: ¿${esc(pname(d.quien))} paga?` : `¿pagó ${esc(d.coste)}?`) : d.tipo === 'sacrificar' ? `${esc(pname(d.p))} sacrifica ${d.n}` : d.tipo === 'paridad' ? '¿par o impar?' : d.tipo === 'enderezar' ? `endereza hasta ${d.n}` : d.tipo === 'emparejar' ? '¿con quién se empareja?' : d.tipo === 'tomarArriba' ? 'mirar las de arriba' : d.tipo === 'cascada' ? `¿lanzas ${esc(d.carta)}?` : d.tipo === 'copiaImpronta' ? `¿lanzas una copia de ${esc(d.carta)}?` : d.tipo === 'exilioRival' ? `${esc(pname(d.def))} exilia de su biblioteca` : d.tipo === 'exiliarCementerio' ? `¿exilias ${esc(d.nombre)}?` : 'buscar en la biblioteca'}</span><span class="estado">Decidir</span><span class="os">Falta tu decisión de cuando se resolvió</span></button>`;
  if (S.fin) h = `<div class="aviso-borde" role="status"><b>${esc(S.fin.gana === 'you' ? 'Ganaste la partida' : `${pname(S.fin.gana)} ganó la partida`)}</b> por ${esc(S.fin.porque)}. ${reglaHTML('104.2b')}</div>` + h;   // biblioteca.js
  if (!S.stack.length) h += '<div class="vacio">La pila está vacía: el jugador activo puede lanzar conjuros y jugar tierras en sus fases principales.</div>';
  else {
    h += `<div class="chica muted" style="margin:2px 0 6px">Arriba se resuelve primero · toca un objeto para verlo</div>`;
    h += [...S.stack].reverse().map((o, i) => {
      const art = o.card && imgURL(o.card, 'art_crop');
      const tag = o.isCopy ? '<span class="tag cpy">copia</span>' : o.kind === 'trigger' ? '<span class="tag trg">disparo</span>' : o.kind === 'ability' ? '<span class="tag trg">habilidad</span>' : '<span class="tag spl">hechizo</span>';
      const nombre = o.kind === 'spell' ? o.name : (o.card ? o.card.n : o.name.split(' — ')[0]);
      const sub = o.kind === 'spell' ? `${pname(o.ctrl)}${o.targets ? ' → ' + o.targets : ''}` : (o.effect || o.name.split(' — ')[1] || '');
      return `<div class="obj ${i === 0 ? 'tope' : ''}" data-obj="${o.id}">
        <span class="mini" ${art ? `style="background-image:url('${art}')"` : ''}>${art ? '' : (o.kind === 'spell' ? '◆' : '⚡')}</span>
        <span><div class="on1">${esc(nombre)}</div><div class="on2">${esc(sub)}</div></span>${tag}
        ${o.optional ? `<label class="pago" onclick="event.stopPropagation()"><input type="checkbox" data-paga="${o.id}" ${o.pay ? 'checked' : ''}> ${o.cost ? 'Pagar ' + esc(o.cost) : 'Hacerlo («puedes»)'} al resolver</label>` : ''}
      </div>`;
    }).join('') + '<div class="fondo-pila">— fondo de la pila —</div>';
  }
  $('#panelPila').innerHTML = h;
  $('#latPilaN').textContent = S.stack.length;
  $('#latPilaN').classList.toggle('hot', S.stack.length > 0);
  const tc = $('#tallyCero'); if (tc) tc.onclick = () => hacer(() => resetTally());
  $$('#panelPila [data-obj]').forEach(e => e.onclick = () => abrirObjeto(+e.dataset.obj));
  $$('#panelPila [data-pend]').forEach(b => b.onclick = () => { const d = (S.pend || []).find(x => x.id === +b.dataset.pend); if (d) abrirDecision({ clave: 'pend' + d.id, tipo: d.tipo, d }); });
  $$('#panelPila [data-paga]').forEach(e => e.onchange = () => { marcarDeshacer(); const o = S.stack.find(x => x.id === +e.dataset.paga); if (o) o.pay = e.checked; renderAll(); });
}

/* ---------- bitácora y veredicto ---------- */
function renderBitacora() {
  $('#panelBitacora').innerHTML = S.log.length ? [...S.log].reverse().slice(0, 120).map(e => `
    <div class="ent ${e.lvl}"><div class="eh"><span class="n">${e.n}</span><span>${esc(e.text)}</span></div>
      <div class="ep">${esc(e.phase)}</div>${e.findings.map(findHTML).join('')}</div>`).join('')
    : '<div class="vacio">Aquí queda cada jugada con el veredicto del juez y la regla que lo respalda.</div>';
}
function renderVeredicto() {
  const v = $('#veredicto');
  const lote = S.log.slice(MESA.loteDesde != null && MESA.loteDesde < S.log.length ? MESA.loteDesde : S.log.length - 1);
  const last = lote.find(e => e.lvl === 'err') || lote.find(e => e.destacar) || lote.find(e => !/^⚡/.test(e.text)) || lote[0];
  const nDisp = lote.filter(e => /^⚡/.test(e.text)).length;
  if (!last) { v.className = 'veredicto note'; v.innerHTML = '<span class="ic">◆</span><span><b>Lista para jugar</b><span class="det">Toca una carta para ver qué puedes hacer con ella.</span></span>'; return; }
  const txt = { err: 'Jugada ilegal', warn: 'Revisa las advertencias', note: 'Legal, con matices', ok: 'Legal' }[last.lvl];
  const clave = last.findings.find(f => f.lvl === last.lvl) || last.findings[0];
  v.className = 'veredicto ' + last.lvl;
  v.innerHTML = `<span class="ic">${NIVEL[last.lvl][0]}</span><span><b>${txt}</b><span class="det">${esc(last.text)}${nDisp ? ` · ${nDisp} disparo${nDisp > 1 ? 's' : ''} a la pila` : ''}${clave && last.lvl !== 'ok' && last.lvl !== 'note' ? ` — ${esc(clave.msg)} ${reglaHTML(clave.rule)}` : ''}</span></span>`;
}
$('#veredicto').onclick = e => { if (!e.target.closest('[data-regla]')) verLateral('bitacora'); };
function verLateral(tab) {
  $$('#latTabs button').forEach(b => b.classList.toggle('on', b.dataset.lat === tab));
  $('#panelPila').hidden = tab !== 'pila';
  $('#panelBitacora').hidden = tab !== 'bitacora';
  if (esMovil()) $('#lateral').classList.add('abierta');
}
$$('#latTabs button').forEach(b => b.onclick = () => verLateral(b.dataset.lat));
$('#latCerrar').onclick = () => $('#lateral').classList.remove('abierta');

/* ---------- barra de acciones ---------- */
function disparosAnalizables() {
  for (let i = S.stack.length - 1; i >= 0; i--) {
    const o = S.stack[i];
    if (o.kind !== 'spell' || o.isCopy || o.ctrl !== 'you' || !o.card) continue;
    const trigs = S.stack.filter(x => x.kind === 'trigger' && x.causeId === o.id);
    if (trigs.length >= 2) return { spell: o, trigs };
  }
  return null;
}
function accionesDisponibles() {
  const top = S.stack[S.stack.length - 1];
  const sig = STEPS[(S.step + 1) % STEPS.length];
  const nTop = top ? (top.card && top.kind !== 'spell' ? top.card.n : top.name) : '';
  const L = [];
  if (enMulligan()) return [{ id: 'aMull', pri: true, principal: true, titulo: 'Decidir la mano inicial', corto: 'Mano inicial', sub: 'Quedarte con la mano o hacer mulligan (CR 103.5)', fn: () => abrirMulligan() }];
  const marca = marcadas(), ataca = marca && marca.que === 'atacantes';   // combate.js: con algo marcado, lo principal es declararlo
  if (marca) {
    const que = ataca ? `atacante${marca.n > 1 ? 's' : ''}` : `bloqueo${marca.n > 1 ? 's' : ''}`;
    L.push({ id: 'aDeclarar', pri: true, principal: true, k: 'espacio', titulo: `Declarar ${marca.n} ${que}`, corto: `${ataca ? 'Atacar' : 'Bloquear'} (${marca.n})`, sub: ataca ? 'Se giran y se dispara lo que pasa «cuando atacas» (CR 508.1)' : 'Quedan bloqueando (CR 509.1)', fn: () => hacer(() => declararMarcadas()) });
    L.push({ id: 'aSin', sec: true, clave: true, titulo: ataca ? 'Pasar sin atacar' : 'Pasar sin bloquear', corto: ataca ? 'Sin atacar' : 'Sin bloquear', sub: 'Quita lo marcado y avanza', fn: () => hacer(() => { olvidarMarcas(); return actNoResponse(); }) });
  } else L.push({ id: 'aNadie', pri: true, principal: true, k: 'espacio', titulo: top ? `Nadie responde: resolver «${nTop.slice(0, 34)}»` : `Nadie responde: pasar a ${sig.n}`,
    corto: top ? 'Resolver' : S.active !== 'you' ? 'Avanzar' : `Pasar a ${CORTO[sig.k]}`, sub: `Todos pasan la prioridad en sucesión (CR 117.4)`, fn: () => hacer(() => actNoResponse()) });
  if (disparosAnalizables()) L.push({ id: 'aAnalizar', clave: true, titulo: 'Analizar el orden', corto: 'Ordenar', sub: 'Prueba todos los órdenes de los disparos y aplica el mejor', fn: () => abrirAnalisis() });
  if (gratisDisponibles('you').length) L.push({ id: 'aGratis', clave: true, titulo: `Lanzar gratis desde el exilio (${gratisDisponibles('you').length})`, corto: `Gratis (${gratisDisponibles('you').length})`, sub: 'Sin pagar su coste de maná, hasta el fin del turno (CR 118.9)', fn: () => abrirGratis('you') });
  if (S.stack.length > 1) L.push({ id: 'aVaciar', k: 'V', titulo: `Vaciar la pila (${S.stack.length})`, sub: 'Resuelve todo suponiendo que nadie responde', fn: () => hacer(() => actResolveAll(1500)) });
  if (S.active !== 'you' && !S.stack.length)
    L.push({ id: 'aSaltar', pri: true, clave: true, titulo: 'Saltar el turno del rival', corto: 'Saltar turno', sub: 'Pasa directo al mantenimiento de tu próximo turno', fn: () => hacer(() => saltarTurnoRival()) });
  if (S.combo) L.push({ id: 'aAgregar', sec: true, titulo: 'Agregar una carta', sub: 'A tu campo, tu mano u otra zona de la mesa de combos', fn: () => abrirAgregar('you') });
  L.push({ id: 'aResponder', sec: true, titulo: 'Alguien responde', sub: 'Darle la prioridad a otro jugador', fn: () => abrirResponder() });
  return L;
}
function renderAcciones() {
  const L = accionesDisponibles();
  const btn = a => `<button class="btn ${a.pri ? 'pri' : a.sec ? 'sec' : ''} ${a.principal ? 'principal' : ''}" id="${a.id}" title="${esc(a.sub || '')}"><span class="t">${esc(esMovil() && a.corto ? a.corto : a.titulo)}</span>${a.k ? ` <span class="k">${a.k}</span>` : ''}</button>`;
  let h;
  if (esMovil()) {
    const vis = L.filter(a => a.principal || a.clave).slice(0, 2);
    h = vis.map(btn).join('') + `<span class="espacio"></span>
      <button class="btn sec" id="aVerPila">Pila <span class="cuenta ${S.stack.length ? 'hot' : ''}">${S.stack.length}</span></button>
      <button class="btn sec" id="aMas" aria-label="Más acciones">Más</button>`;
  } else {
    h = L.map(btn).join('') + `<span class="espacio"></span><button class="btn sec" id="aDeshacer" ${MESA.deshacer.length ? '' : 'disabled'}>Deshacer <span class="k">Z</span></button>`;
  }
  $('#acciones').innerHTML = h;
  for (const a of L) { const e = $('#' + a.id); if (e) e.onclick = a.fn; }
  const on = (id, fn) => { const e = $('#' + id); if (e) e.onclick = fn; };
  on('aDeshacer', btnDeshacer);
  on('aVerPila', () => verLateral('pila'));
  on('aMas', () => abrirMas());
}
function abrirMas() {
  abrirHoja('Acciones', cuerpo => {
    const L = [...accionesDisponibles(),
      { id: 'mLog', titulo: 'Ver la bitácora', sub: 'Cada jugada con el veredicto y la regla', fn: () => { cerrarHoja(); verLateral('bitacora'); } },
      { id: 'mDes', titulo: 'Deshacer la última jugada', sub: MESA.deshacer.length ? '' : 'No hay nada que deshacer', fn: () => { cerrarHoja(); btnDeshacer(); } },
      { id: 'mSBA', titulo: 'Comprobar acciones basadas en estado', sub: 'Vidas, resistencia 0, legendarios… (CR 704)', fn: () => hacer(() => actSBA()) },
      { id: 'mPart', titulo: 'Partida', sub: 'Formato, jugadores, ejemplo, empezar de cero', fn: () => abrirPartida() }];
    cuerpo.innerHTML = `<div class="opciones">${L.map(a => opcionHTML(a.id, esc(a.titulo), { sub: esc(a.sub || ''), pri: a.principal })).join('')}</div>`;
    cuerpo.querySelectorAll('[data-op]').forEach(b => b.onclick = () => { const a = L.find(x => x.id === b.dataset.op); if (a) a.fn(); });
  }, { nueva: true });
}
matchMedia('(max-width: 860px)').addEventListener('change', () => { if (S.log) renderAll(); });

/* =========================================================================
   HOJAS DE LA MESA
   ========================================================================= */
/** Una opción de la hoja. v = veredicto de probar() (o null si es un ajuste manual). */
function opcionHTML(id, titulo, { sub = '', v = null, pri = false } = {}) {
  let cls = '', estado = '', det = sub;
  if (v) {
    cls = v.lvl === 'err' ? 'malo' : v.lvl === 'warn' ? 'dudoso' : '';
    estado = NIVEL[v.lvl][1];
    if (v.lvl === 'err' || v.lvl === 'warn') det = `${esc(v.motivo || '')} ${reglaHTML(v.regla)}`;
  }
  return `<button class="op ${pri && cls !== 'malo' ? 'pri' : ''} ${cls}" data-op="${id}"><span class="ot">${titulo}</span><span class="estado">${estado}</span>${det ? `<span class="os">${det}</span>` : ''}</button>`;
}
/** Pinta la ficha de una carta con opciones a la derecha. ops: [{id,titulo,sub,v,pri,fn,cerrar}] */
function pintarConOpciones(cuerpo, carta, nombre, ops, { arriba = '', abajo = '' } = {}) {
  const c = carta;
  const src = imgURL(c, 'normal');
  cuerpo.innerHTML = `<div class="ficha">
      <div>${src ? `<img class="img" src="${src}" alt="" onerror="this.classList.add('sinimg')">` : ''}</div>
      <div>${arriba}
        <div class="opciones">${ops.map(o => (o.grupo ? `<div class="op-grupo">${esc(o.grupo)}</div>` : '') + opcionHTML(o.id, o.titulo, o)).join('')}</div>
        ${abajo}
        ${c ? `<div class="tl">${esc(c.tl || '')}</div><div class="texto">${esc(fullText(c))}</div>${ptOf(c) ? `<div class="pt">${esc(ptOf(c))}</div>` : ''}
        <div class="fila"><button class="btn sec chico" data-ficha>Reglas y rulings de esta carta</button></div>` : `<div class="texto">${esc(nombre)}</div>`}
      </div></div>`;
  cuerpo.querySelectorAll('[data-op]').forEach(b => b.onclick = e => {
    if (e.target.closest('[data-regla]')) return;
    const o = ops.find(x => x.id === b.dataset.op);
    if (o) hacer(o.fn, { cerrar: o.cerrar !== false });
    if (o && o.cerrar === false) repintarHoja();
  });
  const fb = cuerpo.querySelector('[data-ficha]'); if (fb) fb.onclick = () => abrirFicha(c);
}

/* ---------- impronta: elegir qué carta de la mano exiliar ---------- */
function opcionesImpronta(q) {
  const cands = candidatosImpronta(q);
  const ops = cands.map((n, j) => {
    const c = cardByName(n);
    return { id: 'imp' + j, grupo: j === 0 ? 'Al entrar: ¿exilias una carta de tu mano?' : '', titulo: `Exiliar ${esc(n)}`, pri: j === 0,
      sub: c ? `Valor de maná ${c.cmc}${c.mc ? ' · ' + manaHTML(c.mc) : ''}` : '', fn: () => imprimir(q.id, n) };
  });
  ops.push({ id: 'impNo', grupo: cands.length ? '' : 'Al entrar: ¿exilias una carta de tu mano?', titulo: 'No exiliar nada', sub: `Es un «puedes» (CR 603.5)${habilidadesActivadas(q.card).some(h => RE_MANA_IMPRONTA.test(h.efecto)) ? ': la tierra dará su maná normal' : ''}`, fn: () => imprimir(q.id, '') });
  return ops;
}
function abrirImpronta(id) {
  const q = buscarPerm(id);
  if (!q) return;
  abrirHoja(`${esc(q.name)}: ¿qué exilias?`, cuerpo => {
    const q1 = buscarPerm(id);
    if (!q1 || !q1.imprintPend) return cerrarHoja();
    const t = (habilidadesActivadas(q1.card).find(h => RE_MANA_IMPRONTA.test(h.efecto)) || {}).efecto;
    pintarConOpciones(cuerpo, q1.card, q1.name, opcionesImpronta(q1), {
      arriba: `<p class="chica" style="margin:0 0 10px">Se resolvió su habilidad de impronta. Elige una carta de tu mano o ninguna.${t ? ' Si exilias una, al girarla agregará ' + manaHTML(t.match(RE_MANA_IMPRONTA)[1]) + ' en vez de ' + manaHTML('{C}') + '.' : ''}</p>`,
    });
  });
}

/* ---------- decisiones al entrar o al resolver ---------- */
function abrirDecision(dec) {
  MESA.preguntada.add(dec.clave);   // ya está abierta: al tocar una opción no se vuelve a abrir en blanco
  if (dec.tipo === 'impronta') return abrirImpronta(dec.q.id);
  if (dec.tipo === 'tipo') return abrirTipo(dec.q.id);
  if (dec.tipo === 'color') return abrirColor(dec.q.id);
  if (dec.tipo === 'unir') return abrirUnir(dec.q.id);
  if (dec.tipo === 'leyenda') return abrirLeyenda();
  if (dec.tipo === 'modos') return abrirModos(dec.o.id);
  if (dec.tipo === 'objetivos') return abrirObjetivos(dec.o.id);
  const d = dec.d;
  if (dec.tipo === 'pagaOno') return abrirPagaOno(d.id);
  if (dec.tipo === 'sacrificar') return abrirSacrificar(d.id);
  if (dec.tipo === 'tomarArriba') return abrirTomarArriba(d.id);
  if (dec.tipo === 'nombrar') return abrirNombrar(d.id);
  if (dec.tipo === 'pacto') return abrirPacto(d.id);
  if (dec.tipo === 'cascada') return abrirCascada(d.id);
  if (dec.tipo === 'copiaImpronta') return abrirCopiaImpronta(d.id);
  if (dec.tipo === 'exilioRival') return abrirExilioRival(d.id);
  if (dec.tipo === 'exiliarCementerio') return abrirExiliarCementerio(d.id);
  if (dec.tipo === 'paridad') return abrirParidad(d.id);
  if (dec.tipo === 'enderezar') return abrirEnderezar(d.id);
  if (dec.tipo === 'emparejar') return abrirEmparejar(d.id);
  if (dec.tipo === 'adivinar') return abrirMirar(d.p, d.n, { como: 'adivinar', fijo: true, titulo: `${esc(d.fuente)}: adivinar ${d.n}`, listo: lista => cumplirAdivinar(d.id, lista) });
  if (dec.tipo === 'buscar') return abrirBusquedaPend(d.id);
  if (dec.tipo === 'contadores') return abrirContadores(d.id);
  if (dec.tipo === 'buscarVarias') return abrirBuscarVarias(d.id);
}
/* ---------- modos de un hechizo (CR 601.2b, 700.2) ---------- */
function abrirModos(stackId) {
  const o0 = S.stack.find(x => x.id === stackId);
  if (!o0) return;
  const elegidos = [];
  abrirHoja(`${esc(o0.name)}: modos`, cuerpo => {
    const o = S.stack.find(x => x.id === stackId);
    const m = o && modosDeObjeto(o), disparo = o && o.kind !== 'spell';
    if (!o || !m || o.modos || o.modosMano) return cerrarHoja();
    const veces = k => elegidos.filter(x => x === k).length;
    const cuantos = m.min === m.max ? `${m.min}` : `entre ${m.min} y ${m.max}`;
    const ops = m.opciones.map((t, k) => ({ id: 'mo' + k, grupo: k === 0 ? `Elige ${cuantos}${m.repetir ? ' (puedes repetir)' : ''}` : '',
      titulo: `${veces(k) ? (veces(k) > 1 ? `${veces(k)}× ` : '✓ ') : ''}${esc(t)}`.replace(/(\{[^}]+\})+/g, x => manaHTML(x)), cerrar: false,
      sub: !modoPosible(o, k) ? 'No tiene ningún objetivo legal: no se puede elegir (CR 700.2b)' : m.repetir && veces(k) && elegidos.length < m.max ? 'Toca de nuevo para elegirlo otra vez' : '',
      fn: () => { if (!m.repetir && veces(k)) elegidos.splice(elegidos.indexOf(k), 1); else if (elegidos.length < m.max) elegidos.push(k); return null; } }));
    if (elegidos.length >= m.min && elegidos.length) ops.unshift({ id: 'moOk', titulo: `Listo: ${elegidos.length} modo${elegidos.length > 1 ? 's' : ''}`, pri: true,
      sub: elegidos.length < m.max ? `Puedes elegir hasta ${m.max}` : 'Después se eligen los objetivos de cada uno', fn: () => elegirModos(stackId, elegidos) });
    if (elegidos.length) ops.push({ id: 'moBorrar', grupo: 'Otra opción', titulo: 'Empezar de nuevo', cerrar: false, fn: () => { elegidos.length = 0; return null; } });
    if (disparo && m.min > 0 && !m.opciones.some((t, k) => modoPosible(o, k))) ops.unshift({ id: 'moSin', titulo: 'Quitar el disparo de la pila', pri: true, sub: 'Ningún modo se puede elegir (CR 700.2b)', fn: () => sinObjetivosLegales(stackId) });
    ops.push({ id: 'moMano', grupo: elegidos.length ? '' : 'Otra opción', titulo: 'Los elijo en la mesa', sub: 'Playmat no hará el efecto: hazlo tú', fn: () => modosAMano(stackId) });
    pintarConOpciones(cuerpo, o.card, o.name, ops, {
      arriba: `<p class="chica" style="margin:0 0 10px">«${esc(m.linea)}» Los modos se eligen al ${disparo ? 'poner el disparo en la pila' : 'lanzar'}, antes que los objetivos ${reglaHTML(disparo ? '700.2b' : '601.2b')}. Elegidos: ${elegidos.length} de ${m.max}.</p>` });
  }, { nueva: true });
}
/* ---------- objetivos (CR 601.2c, 603.3d) ---------- */
/** «Elige el objetivo»: uno o más specs, en orden; con «hasta» se puede elegir ninguno. */
function abrirObjetivos(stackId) {
  const o0 = S.stack.find(x => x.id === stackId);
  if (!o0) return;
  const est = { k: 0, listas: [] };   // spec en curso y lo elegido para cada uno
  const avanzar = () => { est.k++; return est.k >= objetivosPedidos(o0).length ? elegirObjetivos(stackId, est.listas) : null; };
  abrirHoja(`${esc(o0.card ? o0.card.n : o0.name.split(' — ')[0])}: objetivo`, cuerpo => {
    const o = S.stack.find(x => x.id === stackId);
    if (!o || o.objetivos || o.sinObjetivos) return cerrarHoja();
    const specs = objetivosPedidos(o), k = est.k, sp = specs[k];
    if (!sp) return cerrarHoja();
    const ya = est.listas[k] || (est.listas[k] = []);
    const cands = candidatosObjetivo(o, sp).filter(c => !ya.some(x => x.zona === c.zona && (x.id ?? x.nombre) === (c.id ?? c.nombre)));
    const dueño = c => { if (c.zona === 'jugador') return ` <span class="muted">(${S.life[c.p]} vidas)</span>`; const q = c.zona === 'bf' && buscarPerm(c.id); return q && q.ctrl !== o.ctrl ? ` <span class="muted">(de ${esc(pname(q.ctrl))})</span>` : c.zona === 'gy' ? ' <span class="muted">(cementerio)</span>' : c.zona === 'pila' ? ' <span class="muted">(en la pila)</span>' : ''; };
    const ops = cands.map((c, i) => ({ id: 'ob' + i, grupo: i === 0 ? `Elige ${sp.libre && sp.hasta ? 'cuántos quieras: ' : sp.hasta ? `hasta ${sp.n}: ` : sp.n > 1 ? sp.n + ': ' : ''}${filtroAlEspanol(sp.filtro)}` : '',
      titulo: `${esc(c.nombre)}${dueño(c)}`, pri: i === 0, sub: c.aviso ? esc(c.aviso) : '', cerrar: false,
      fn: () => { ya.push(c); return ya.length >= sp.n ? avanzar() : null; } }));
    if (o.previosObj) ops.push({ id: 'obIgual', grupo: 'Es una copia', titulo: `Dejar el mismo: ${esc(o.previosObj.flat().map(x => x.nombre).join(', '))}`, sub: 'Puedes cambiarlo o dejarlo como estaba (CR 707.10c)', fn: () => dejarObjetivos(stackId) });
    const gemelas = o.previosObj && specs.length === 1 && sp.n === 1 && !ya.length ? S.stack.filter(x => x.previosObj && !x.objetivos && x.card === o.card) : [];   // tormenta: muchas copias de una vez
    if (gemelas.length > 1) {
      ops.push({ id: 'obIguales', grupo: `Las ${gemelas.length} copias a la vez`, titulo: 'Dejar el mismo en todas', cerrar: false, fn: () => gemelas.map(x => dejarObjetivos(x.id)).pop() });
      cands.filter(c => c.zona === 'jugador').forEach((c, i) => ops.push({ id: 'obTodas' + i, titulo: `Todas a ${esc(c.nombre)}`, cerrar: false, fn: () => gemelas.map(x => elegirObjetivos(x.id, [[{ ...c }]])).pop() }));
    }
    if (sp.hasta || ya.length) ops.push({ id: 'obNo', grupo: cands.length ? 'Otra opción' : '', titulo: ya.length ? 'Listo con estos' : 'Ninguno',
      sub: sp.hasta && !ya.length ? 'Dice «hasta»: puedes no elegir (CR 601.2c)' : '', cerrar: false, fn: avanzar });
    if (!cands.length && !ya.length && !sp.hasta) ops.push({ id: 'obSin', grupo: 'No hay objetivos legales', titulo: o.kind === 'spell' ? 'Avisar: no se podía lanzar' : 'Quitar el disparo de la pila',
      sub: o.kind === 'spell' ? 'Sin objetivos legales un hechizo no se puede lanzar (CR 601.2c)' : 'Un disparo sin objetivos legales sale de la pila (CR 603.3d)', fn: () => sinObjetivosLegales(stackId) });
    ops.push({ id: 'obMano', grupo: 'A mano', titulo: 'Lo elijo en la mesa', sub: 'Playmat no hará la parte con objetivo: hazla tú',
      fn: () => { o.sinObjetivos = true; return push(`${o.name.split(' — ')[0]}: objetivo a mano`, 'note', [F('note', 'El objetivo se elige en la mesa; Playmat no hará esa parte', '601.2c')]); } });
    pintarConOpciones(cuerpo, o.card, o.name, ops, {
      arriba: `<p class="chica" style="margin:0 0 10px">«${esc(sp.texto)}» ${reglaHTML(REGLA_OBJETIVO[o.kind] || '601.2c')}. Se elige ahora, al ponerlo en la pila, y se revisa al resolverse ${reglaHTML('608.2b')}.${specs.length > 1 ? ` Objetivo ${k + 1} de ${specs.length}.` : ''}${ya.length ? ` Elegido: ${esc(ya.map(x => x.nombre).join(', '))}.` : ''}</p>`,
    });
  }, { nueva: true });
}
/** «Counter target spell unless they pay {1}»: ¿pagó su controlador? */
function abrirPagaOno(id) {
  const d0 = (S.pend || []).find(x => x.id === id);
  if (!d0) return;
  abrirHoja(d0.custodia ? `${esc(d0.fuente)}: custodia` : `${esc(d0.fuente)}: ¿pagó ${esc(d0.coste)}?`, cuerpo => {
    const d = (S.pend || []).find(x => x.id === id);
    if (!d) return cerrarHoja();
    if (d.custodia) {   // custodia.js (CR 702.21a)
      const cobra = /^pay \d+ life$/i.test(d.costeEn || '') ? 'Playmat le descuenta las vidas' : /^sacrifice/i.test(d.costeEn || '') ? 'Luego eliges qué sacrifica' : /^(\{[^}]+\})+$/.test(d.costeEn || '') ? 'Se descuenta de su reserva de maná' : 'Cóbralo en la mesa';
      const esHechizo = (S.stack.find(x => x.id === d.stackId) || {}).kind === 'spell';
      pintarConOpciones(cuerpo, cardByName(d.fuente), d.fuente, [
        { id: 'pSi', grupo: `¿${esc(pname(d.quien))} paga para que ${esc(d.nombre)} no se contrarreste?`, titulo: esc(botonPagaCustodia(d.costeEn)).replace(/(\{[^}]+\})+/g, m => manaHTML(m)), sub: `${cobra}; ${esHechizo ? 'el hechizo' : 'la habilidad'} sigue en la pila`, fn: () => cumplirPagaOno(id, true) },
        { id: 'pNo', titulo: 'No paga', pri: true, sub: `Se contrarresta${esHechizo ? ' y va al cementerio' : ''} (CR 702.21a)`, fn: () => cumplirPagaOno(id, false) },
      ], { arriba: `<p class="chica" style="margin:0 0 10px">${esc(d.fuente)} tiene custodia: lo que la apunta se contrarresta salvo que su controlador pague ${reglaHTML('702.21a')}.</p>` });
      return;
    }
    pintarConOpciones(cuerpo, cardByName(d.fuente), d.fuente, [
      { id: 'pSi', grupo: `¿Quien controla ${esc(d.nombre)} pagó ${esc(d.coste)}?`, titulo: 'Sí, pagó', sub: 'El hechizo sigue en la pila', fn: () => cumplirPagaOno(id, true) },
      { id: 'pNo', titulo: 'No pagó', pri: true, sub: 'Se contrarresta y va al cementerio (CR 701.6a)', fn: () => cumplirPagaOno(id, false) },
    ], { arriba: `<p class="chica" style="margin:0 0 10px">Pagar es opcional y lo decide quien controla el hechizo ${reglaHTML('701.6a')}.</p>` });
  }, { nueva: true });
}

/* ---------- combate: aniquilador y «par o impar» ---------- */
/** El defensor elige qué sacrificar (CR 702.86a, 701.21a). */
function abrirSacrificar(id) {
  const d0 = (S.pend || []).find(x => x.id === id);
  if (!d0) return;
  const elegidos = new Set();
  abrirHoja(d0.motivo === 'custodia' ? `${esc(d0.fuente)}: sacrifica ${d0.n} por la custodia` : `${esc(d0.fuente)}: aniquilador ${d0.n}`, cuerpo => {
    const d = (S.pend || []).find(x => x.id === id);
    if (!d) return cerrarHoja();
    const suyos = S.bf[d.p] || [], deben = Math.min(d.n, suyos.length);
    const ops = suyos.map((q, i) => ({ id: 'sa' + q.id, grupo: i === 0 ? `${esc(pname(d.p))} elige ${deben}` : '',
      titulo: `${elegidos.has(q.id) ? '✓ ' : ''}${esc(q.name)}${q.token ? ' <span class="muted">(ficha)</span>' : ''}`, cerrar: false,
      fn: () => { if (elegidos.has(q.id)) elegidos.delete(q.id); else if (elegidos.size < deben) elegidos.add(q.id); return null; } }));
    if (elegidos.size === deben) ops.unshift({ id: 'saOk', titulo: `Sacrificar ${deben === 1 ? 'esta' : `estas ${deben}`}`, pri: true, sub: [...elegidos].map(x => esc((buscarPerm(x) || {}).name || '')).join(', '), fn: () => cumplirSacrificar(id, [...elegidos]) });
    pintarConOpciones(cuerpo, cardByName(d.fuente), d.fuente, ops, {
      arriba: `<p class="chica" style="margin:0 0 10px">Elige quien sacrifica, entre sus propios permanentes ${reglaHTML('701.21a')}. Elegidos: ${elegidos.size} de ${deben}.</p>` });
  }, { nueva: true });
}
/** Mirar las de arriba y tomar una (mirar.js): Ancient Stirrings, Herald's Horn, Matter Reshaper. */
function abrirTomarArriba(id) {
  const d0 = (S.pend || []).find(x => x.id === id);
  if (!d0) return;
  abrirHoja(`${esc(d0.fuente)}: ${d0.cartas.length === 1 ? 'la de arriba' : `las ${d0.cartas.length} de arriba`}`, cuerpo => {
    const d = (S.pend || []).find(x => x.id === id);
    if (!d) return cerrarHoja();
    const ETQ = { hand: 'a tu mano', bf: 'al campo', arriba: 'queda arriba' };
    const ops = [];
    d.elegibles.forEach((k, j) => d.destinos.forEach((dst, i) => ops.push({ id: `ta${k}${dst}`, grupo: j === 0 && i === 0 ? (d.resto === 'ex' ? 'Puedes dejar una arriba de tu biblioteca' : d.puedes ? `Puedes tomar ${d.motivo ? `una ${esc(d.motivo === 'colorless' ? 'incolora' : d.motivo)}` : 'una'}` : '¿Dónde va?') : '',
      titulo: `${esc(d.cartas[k])} ${ETQ[dst]}`, pri: j === 0 && i === 0 && d.resto !== 'ex', sub: dst === 'arriba' ? 'Las demás se exilian (CR 406.3)' : dst === 'bf' ? 'Es un permanente de valor 3 o menos (CR 701.20a)' : dst === 'hand' && d.resto === 'hand' ? 'Si no la pones en el campo, va a tu mano' : '',
      fn: () => cumplirTomarArriba(id, k, dst) })));
    if (d.puedes) ops.push({ id: 'taNo', grupo: 'Otra opción', titulo: d.resto === 'ex' ? 'No dejar ninguna' : 'No tomar ninguna', sub: d.resto === 'fondo' ? 'Todas van al fondo (CR 401.4)' : d.resto === 'ex' ? 'Se exilian todas (CR 406.3)' : 'Queda arriba', fn: () => cumplirTomarArriba(id, null) });
    const vistas = d.cartas.map((n, k) => `<span class="${d.elegibles.includes(k) ? '' : 'muted'}">${k + 1}. ${esc(n)}</span>`).join('<br>');
    pintarConOpciones(cuerpo, cardByName(d.fuente), d.fuente, ops, {
      arriba: `<p class="chica" style="margin:0 0 10px">${d.cartas.length === 1 ? 'La de arriba de tu biblioteca' : 'Las de arriba de tu biblioteca, en orden'}:<br>${vistas}${d.resto === 'fondo' ? `<br>Las que no tomes van al fondo ${reglaHTML('401.4')}.` : d.resto === 'ex' ? `<br>Las que no dejes arriba se exilian ${reglaHTML('406.3')}.` : ''}</p>` });
  }, { nueva: true });
}
/** Isochron Scepter: lanzar o no la copia de la carta exiliada (copiar.js). */
function abrirCopiaImpronta(id) {
  const d0 = (S.pend || []).find(x => x.id === id);
  if (!d0) return;
  abrirHoja(`${esc(d0.fuente)}: copia de ${esc(d0.carta)}`, cuerpo => {
    const d = (S.pend || []).find(x => x.id === id);
    if (!d) return cerrarHoja();
    pintarConOpciones(cuerpo, cardByName(d.carta), d.carta, [
      { id: 'ciSi', grupo: 'Se decide ahora', titulo: `Lanzar una copia de ${esc(d.carta)} gratis`, pri: true, sub: 'La carta sigue en el exilio; la copia desaparece al resolverse (CR 707.12)', fn: () => cumplirCopiaImpronta(id, true) },
      { id: 'ciNo', titulo: 'No lanzarla', sub: 'Es un «puedes»: podrás copiarla otra vez al activar de nuevo', fn: () => cumplirCopiaImpronta(id, false) },
    ]);
  }, { nueva: true });
}
/** Cascada: lanzar gratis la carta o no (cascada.js). */
function abrirCascada(id) {
  const d0 = (S.pend || []).find(x => x.id === id);
  if (!d0) return;
  abrirHoja(`${esc(d0.fuente)}: Cascada`, cuerpo => {
    const d = (S.pend || []).find(x => x.id === id);
    if (!d) return cerrarHoja();
    const c = cardByName(d.carta), otras = d.exiliadas.filter((n, i) => i !== d.exiliadas.lastIndexOf(d.carta));
    pintarConOpciones(cuerpo, c, d.carta, [
      { id: 'cLanzar', grupo: `Valor de maná ${c ? c.cmc || 0 : '?'}: menor que ${d.mv}`, titulo: `Lanzar ${esc(d.carta)} gratis`, pri: true,
        sub: `Sin pagar su coste${c && /\{X\}/.test(c.mc || '') ? ' (su X vale 0)' : ''}; se lanza ahora aunque no sea tu momento (CR 608.2g)`, fn: () => cumplirCascada(id, true) },
      { id: 'cNo', titulo: 'No lanzarla', sub: 'Va al fondo con las demás, en orden al azar (CR 702.85a)', fn: () => cumplirCascada(id, false) },
    ], { arriba: `<p class="chica" style="margin:0 0 10px">Se exiliaron desde arriba: ${d.exiliadas.map(esc).join(', ')}.${otras.length ? ` ${otras.length === 1 ? 'La otra va' : 'Las otras van'} al fondo en orden al azar.` : ''} ${reglaHTML('702.85a')}</p>` });
  }, { nueva: true });
}
/** Los dos Ulamog: el rival exilia de su biblioteca (cascada.js). Anota cuántas tenía y la de mayor valor de maná. */
function abrirExilioRival(id) {
  const d0 = (S.pend || []).find(x => x.id === id);
  if (!d0) return;
  abrirHoja(`${esc(d0.fuente)}: exilia de su biblioteca`, cuerpo => {
    const d = (S.pend || []).find(x => x.id === id);
    if (!d) return cerrarHoja();
    const rivales = seatList().filter(s => s !== d.p);
    cuerpo.innerHTML = `<p class="chica" style="margin:0 0 10px"><b>${esc(pname(d.def))}</b> exilia ${d.mitad ? 'la mitad de arriba de su biblioteca, redondeando hacia arriba' : `las ${d.n} cartas de arriba de su biblioteca (si tiene menos, todas)`} ${reglaHTML(d.mitad ? '107.1a' : '701.13a')}. ${hayBiblioteca(d.def) ? `La de ${esc(pname(d.def))} la lleva Playmat: toca «Listo» y sale sola. Para otro rival, pregúntale cuántas cartas tiene.` : 'Playmat no lleva la biblioteca de los rivales: pregúntale cuántas cartas tiene.'}</p>
      ${d.elegir && rivales.length > 1 ? `<label class="campo-et" for="erQuien">¿A qué oponente elegiste?</label><select id="erQuien">${rivales.map(s => `<option value="${s}"${s === d.def ? ' selected' : ''}>${esc(pname(s))}</option>`).join('')}</select>` : ''}
      <label class="campo-et" for="erBib">Cartas en su biblioteca</label>
      <input id="erBib" type="number" inputmode="numeric" min="0" placeholder="Ej.: 61">
      <p class="chica" id="erCuenta" style="margin:6px 0 12px"></p>
      <label class="campo-et" for="erCarta">La de mayor valor de maná que exilió (si quieres)</label>
      <input id="erCarta" type="search" placeholder="Nombre en inglés" autocomplete="off">
      <div id="erRes" class="fila" style="flex-wrap:wrap;gap:6px;margin-top:6px"></div>
      <p class="chica muted" style="margin:6px 0 14px">Queda anotada en su exilio. Ulamog, the Defiler cuenta el mayor valor de maná del exilio para sus contadores.</p>
      <div class="fila"><button class="btn pri" id="erOk">Listo</button><button class="btn sec" id="erSaltar">Seguir sin anotar</button></div>`;
    const bib = cuerpo.querySelector('#erBib'), carta = cuerpo.querySelector('#erCarta'), quien = () => (cuerpo.querySelector('#erQuien') || {}).value || d.def;
    bib.oninput = () => {
      const v = bib.value === '' ? null : Math.max(0, Math.floor(+bib.value)), out = cuerpo.querySelector('#erCuenta');
      if (v == null) { out.textContent = ''; return; }
      const n = d.mitad ? Math.ceil(v / 2) : Math.min(d.n, v);
      out.innerHTML = `Exilia <b>${n}</b> y le ${v - n === 1 ? 'queda <b>1</b>' : `quedan <b>${v - n}</b>`}.${v - n === 0 ? ' Sin biblioteca, pierde la próxima vez que tenga que robar.' : ''}`;
    };
    carta.oninput = () => {
      const q = carta.value.trim(), res = cuerpo.querySelector('#erRes');
      res.innerHTML = q.length >= 2 && !cardByName(q) ? searchCards(q, 5).map(c => `<button class="btn sec" data-er="${esc(c.n)}">${esc(c.n)} · ${c.cmc || 0}</button>`).join('') : '';
      res.querySelectorAll('[data-er]').forEach(b => b.onclick = () => { carta.value = b.dataset.er; res.innerHTML = ''; });
    };
    cuerpo.querySelector('#erOk').onclick = () => {
      const c = cardByName(carta.value.trim());
      hacer(() => cumplirExilioRival(id, { biblioteca: bib.value === '' ? null : Math.max(0, Math.floor(+bib.value)), carta: c ? c.n : '', def: quien() }));
    };
    cuerpo.querySelector('#erSaltar').onclick = () => hacer(() => cumplirExilioRival(id, { def: quien() }));
  }, { nueva: true });
}
/** Ugin's Binding: ¿la exilias del cementerio? (cementerio.js, CR 603.12) */
function abrirExiliarCementerio(id) {
  const d0 = (S.pend || []).find(x => x.id === id);
  if (!d0) return;
  abrirHoja(`${esc(d0.nombre)}: desde el cementerio`, cuerpo => {
    const d = (S.pend || []).find(x => x.id === id);
    if (!d) return cerrarHoja();
    const suyos = seatList().filter(s => s !== d.p).flatMap(s => S.bf[s] || []).filter(q => !isType(q.card, 'land'));
    const cuenta = /^return each nonland permanent you don't control/i.test(d.luego) ? ` · hoy serían ${suyos.length} permanente${suyos.length === 1 ? '' : 's'}` : '';
    pintarConOpciones(cuerpo, cardByName(d.nombre), d.nombre, [
      { id: 'xSi', grupo: `¿Exilias ${esc(d.nombre)} de tu cementerio?`, titulo: 'Sí, exiliarla', pri: true, sub: `${esc(textoLuego(d.luego))}${cuenta} (CR 603.12)`, fn: () => cumplirExiliarCementerio(id, true) },
      { id: 'xNo', titulo: 'No, se queda en el cementerio', sub: 'Podrá dispararse de nuevo con otro hechizo', fn: () => cumplirExiliarCementerio(id, false) },
    ], { arriba: `<p class="chica" style="margin:0 0 10px">Es opcional («you may»). Si la exilias, se dispara «cuando lo haces», que va a la pila y se puede responder ${reglaHTML('603.12')}.</p>` });
  }, { nueva: true });
}
/** Regla de leyendas: con cuál te quedas (dinamicas.js, CR 704.5j). */
function abrirLeyenda() {
  if (!leyendasRepetidas()) return;
  abrirHoja('Regla de leyendas', cuerpo => {
    const L = leyendasRepetidas();
    if (!L) return cerrarHoja();
    const ops = L.qs.map((q, i) => ({ id: 'ley' + q.id, grupo: i === 0 ? quien(L.p, 'Elige con cuál te quedas', 'elige con cuál se queda') : '', pri: !q.token && !L.qs.slice(0, i).some(x => !x.token), titulo: `Conservar ${esc(q.name)}`,
      sub: esc([ptVivo(q), q.token && !/ficha/.test(q.name) ? 'ficha' : '', q.tapped ? 'girada' : 'enderezada', conMareo(q) ? 'con mareo' : '', resumenContadores(q)].filter(Boolean).join(' · ')), fn: () => cumplirLeyenda(q.id) }));
    pintarConOpciones(cuerpo, L.qs[0].card, L.nombre, ops, {
      arriba: `<p class="chica" style="margin:0 0 10px">Hay ${L.qs.length} legendarios con el mismo nombre. Queda uno y los demás van al cementerio ${reglaHTML('704.5j')}.</p>` });
  }, { nueva: true });
}
/** Una habilidad que pide sacrificar o girar otra cosa (Ingenuity Engine, Earthcraft): eliges cuál, y después el color si da maná a elección. */
function abrirElegirCoste(p, id, h) {
  const q0 = buscarPerm(id), x0 = q0 && costePorElegir(p, q0, h);   // costes.js
  if (!q0) return;
  const colores = x0 || h.tipo !== 'mana' || manaQueAgrega(h.efecto) ? [] : opcionesDeMana(h.efecto, p);
  abrirHoja(`${esc(q0.name)}: ${x0 ? x0.pregunta : '¿qué color?'}`, cuerpo => {
    const q = buscarPerm(id), x = q && costePorElegir(p, q, h);
    if (!q || !x === !!x0) return cerrarHoja();
    const seguir = ids => { MESA.eligeCoste = null; const h2 = { ...h, [x.campo]: ids }; return faltaElegirAlgo(p, q, h2) ? null : activarHabilidad(p, id, h2); };
    const opcion = (o, ids) => { const h2 = { ...h, [x.campo]: ids }, mas = faltaElegirAlgo(p, q, h2); return { ...o, v: mas ? null : probar(() => activarHabilidad(p, id, h2)), cerrar: !mas, fn: () => (mas ? abrirElegirCoste(p, id, h2) : seguir(ids)) }; };
    let ops;
    if (!x) ops = colores.map((m, i) => ({ id: 'cc' + i, grupo: i === 0 ? 'El color del maná' : '', titulo: `Agregar ${manaHTML('{' + m.split('').join('}{') + '}')}`, v: probar(() => activarHabilidad(p, id, h, m)), fn: () => activarHabilidad(p, id, h, m) }));
    else {
      const n = x.c.n, elegidos = MESA.eligeCoste && MESA.eligeCoste.id === id && MESA.eligeCoste.campo === x.campo ? MESA.eligeCoste.lista : (MESA.eligeCoste = { id, campo: x.campo, lista: [] }).lista;
      ops = x.hay.map((y, i) => (n === 1
        ? opcion({ id: 'sc' + y.id, grupo: i === 0 ? 'Es parte del coste' : '', titulo: `${x.verbo} ${esc(y.name)}${y === q ? ' <span class="muted">(esta misma)</span>' : ''}` }, [y.id])
        : { id: 'sc' + y.id, grupo: i === 0 ? `Elige ${n}` : '', titulo: `${elegidos.includes(y.id) ? '✓ ' : ''}${esc(y.name)}`, cerrar: false, fn: () => { const k = elegidos.indexOf(y.id); if (k >= 0) elegidos.splice(k, 1); else if (elegidos.length < n) elegidos.push(y.id); return null; } }));
      if (n > 1 && elegidos.length === n) ops.unshift(opcion({ id: 'scOk', titulo: `${x.verbo} y activar`, pri: true }, elegidos.slice()));
      if (x.hay.length < n) ops.unshift({ id: 'scNo', titulo: x.nada, sub: 'Sin pagar todo el coste no se puede activar (CR 602.2b)', fn: () => {} });
    }
    pintarConOpciones(cuerpo, q.card, q.name, ops, { arriba: `<p class="chica" style="margin:0 0 10px">«${esc(h.texto)}» ${reglaHTML('602.2b')}</p>` });
  }, { nueva: true });
}
/** ¿Queda algo por elegir antes de activarla? Otra parte del coste o el color del maná. */
const faltaElegirAlgo = (p, q, h) => !!costePorElegir(p, q, h) || (h.tipo === 'mana' && !manaQueAgrega(h.efecto) && opcionesDeMana(h.efecto, p).length > 1);
/** World Breaker, Purple Pentapus: activar desde el cementerio; si el coste pide sacrificar o girar, eliges qué (cementerio.js). */
function abrirActivarCementerio(p, nombre, k = 0) {
  const card = cardByName(nombre), h = habilidadesDeCementerio(card)[k], elegidos = [];
  if (!h) return;
  abrirHoja(`${esc(nombre)}: desde el cementerio`, cuerpo => {
    const x = costePorElegir(p, { name: card.n, card }, h), activar = ids => () => activarDesdeCementerio(p, nombre, k, ids), n = x ? x.c.n : 0;
    const ops = [];
    if (!x) ops.push({ id: 'acSin', grupo: 'Activar', titulo: `Activar: ${esc(h.texto)}`.replace(/(\{[^}]+\})+/g, m => manaHTML(m)), pri: true, v: probar(activar([])), fn: activar([]) });
    else if (x.hay.length >= n) x.hay.forEach((q, i) => ops.push({ id: 'ac' + q.id, grupo: i ? '' : `Es parte del coste: elige ${n === 1 ? 'cuál' : n}`,
      titulo: `${elegidos.includes(q.id) ? '✓ ' : ''}${x.verbo} ${esc(q.name)}${q.tapped ? ' <span class="muted">(girada)</span>' : ''}`, pri: n === 1 && i === 0,
      ...(n === 1 ? { v: probar(activar([q.id])), fn: activar([q.id]) }
        : { cerrar: false, fn: () => { const j = elegidos.indexOf(q.id); if (j >= 0) elegidos.splice(j, 1); else if (elegidos.length < n) elegidos.push(q.id); return null; } }) }));
    if (n > 1 && elegidos.length === n) ops.unshift({ id: 'acOk', titulo: `${x.verbo} y activar`, pri: true, v: probar(activar(elegidos.slice())), fn: activar(elegidos.slice()) });
    if (!ops.length) ops.push({ id: 'acNo', grupo: 'No se puede', titulo: x.nada, sub: `Hace falta: ${n} de tipo ${esc(tipoSacES(x.c))}. Sin pagar todo el coste no se puede activar (CR 602.2b)`, fn: () => {} });
    pintarConOpciones(cuerpo, card, nombre, ops, { arriba: `<p class="chica" style="margin:0 0 10px">«${esc(h.texto)}». Funciona solo desde el cementerio porque saca la carta de ahí ${reglaHTML('113.6m')}. Gira antes las tierras que uses para el maná.</p>` });
  }, { nueva: true });
}
/** Twins of Discord: par o impar. */
function abrirParidad(id) {
  const d0 = (S.pend || []).find(x => x.id === id);
  if (!d0) return;
  abrirHoja(`${esc(d0.fuente)}: ¿par o impar?`, cuerpo => {
    const d = (S.pend || []).find(x => x.id === id);
    if (!d) return cerrarHoja();
    const cuenta = par => (S.bf[OPP(d.p)] || []).filter(q => tipoVivo(q, 'creature') && ((q.card && q.card.cmc) || 0) % 2 === (par ? 0 : 1)).length;
    const ya = paridadesDelTurno()[0], yaVa = par => (ya && ya.par === par ? 'Ya la elegiste este turno · ' : ''), falta = par => (ya ? ya.par !== par : par === (cuenta(true) >= cuenta(false)));
    pintarConOpciones(cuerpo, cardByName(d.fuente), d.fuente, [
      { id: 'pPar', grupo: 'Esas criaturas no pueden bloquear este turno', titulo: 'Par', pri: falta(true), sub: `${yaVa(true)}El 0 es par · ${cuenta(true)} criatura(s) del rival`, fn: () => cumplirParidad(id, true) },
      { id: 'pImpar', titulo: 'Impar', pri: falta(false), sub: `${yaVa(false)}${cuenta(false)} criatura(s) del rival`, fn: () => cumplirParidad(id, false) },
    ], { arriba: `<p class="chica" style="margin:0 0 10px">Se mira el valor de maná de cada criatura ${reglaHTML('202.3')}.${ya ? ` Ya elegiste <b>${ya.par ? 'par' : 'impar'}</b>: con ${ya.par ? 'impar' : 'par'} no podrá bloquear ninguna.` : ''}</p>` });
  }, { nueva: true });
}

/* ---------- enderezar hasta N y emparejar (copiar.js) ---------- */
function abrirEnderezar(id) {
  const d0 = (S.pend || []).find(x => x.id === id);
  if (!d0) return;
  const elegidos = new Set();
  abrirHoja(`Endereza hasta ${d0.n}`, cuerpo => {
    const d = (S.pend || []).find(x => x.id === id);
    if (!d) return cerrarHoja();
    const qs = d.ids.map(buscarPerm).filter(Boolean);
    const ops = qs.map((q, i) => ({ id: 'en' + q.id, grupo: i === 0 ? 'Tus giradas' : '', titulo: `${elegidos.has(q.id) ? '✓ ' : ''}${esc(q.name)}`, cerrar: false,
      fn: () => { if (elegidos.has(q.id)) elegidos.delete(q.id); else if (elegidos.size < d.n) elegidos.add(q.id); return null; } }));
    ops.unshift({ id: 'enOk', titulo: elegidos.size ? `Enderezar ${elegidos.size}` : 'No enderezar ninguna', pri: elegidos.size > 0, fn: () => cumplirEnderezar(id, [...elegidos]) });
    pintarConOpciones(cuerpo, cardByName(d.fuente), d.fuente, ops, {
      arriba: `<p class="chica" style="margin:0 0 10px">Se elige al resolverse, no usa objetivos ${reglaHTML('608.2d')}. Elegidas: ${elegidos.size} de ${d.n}.</p>` });
  }, { nueva: true });
}
function abrirEmparejar(id) {
  const d0 = (S.pend || []).find(x => x.id === id);
  if (!d0) return;
  abrirHoja('¿Con quién se empareja?', cuerpo => {
    const d = (S.pend || []).find(x => x.id === id);
    if (!d) return cerrarHoja();
    const ops = S.bf[d.p].filter(q => q.id !== d.de && libreParaPareja(q, d.p)).map((q, i) => ({ id: 'em' + q.id, grupo: i === 0 ? 'Criaturas tuyas sin pareja' : '', pri: i === 0, titulo: esc(q.name), fn: () => cumplirEmparejar(id, q.id) }));
    ops.push({ id: 'emNo', grupo: 'Otra opción', titulo: 'No emparejar', fn: () => cumplirEmparejar(id, null) });
    pintarConOpciones(cuerpo, cardByName(d.fuente), d.fuente, ops, {
      arriba: `<p class="chica" style="margin:0 0 10px">Siguen emparejadas mientras las dos sean criaturas en el campo y las controles tú ${reglaHTML('702.95a')}.</p>` });
  }, { nueva: true });
}

/* ---------- auras y equipos ---------- */
/** Opciones de la hoja de un aura o equipo: unir, equipar (con la pila) o separar. */
function opcionesAdjuntos(q) {
  const ops = [];
  if (!esAura(q) && !esEquipo(q)) return ops;
  const destinos = [...S.bf.you, ...S.bf.opp].filter(t => !faltaParaUnir(q, t));
  const coste = esEquipo(q) && costeEquipar(q);
  if (coste) {
    const mias = destinos.filter(t => t.ctrl === q.ctrl && t.id !== q.adj);
    mias.forEach((t, i) => ops.push({ id: 'eq' + t.id, grupo: i === 0 ? `Equipar ${coste}` : '', titulo: `Equipar a ${esc(t.name)}`, pri: i === 0 && !q.adj,
      v: probar(() => equipar(q.ctrl, q.id, t.id)), fn: () => equipar(q.ctrl, q.id, t.id), sub: i === 0 ? 'Usa la pila y solo cuando podrías lanzar un conjuro (CR 702.6a)' : '' }));
    if (!mias.length) ops.push({ id: 'eqNo', grupo: `Equipar ${coste}`, titulo: 'No hay criaturas tuyas para equipar', sub: 'Equipar apunta a una criatura que controlas (CR 702.6a)', fn: () => {} });
  }
  if (esAura(q) && !q.adj) ops.push({ id: 'unir', grupo: 'Al entrar', titulo: '¿A qué se une?', pri: true, sub: 'Un aura siempre encanta algo (CR 303.4a)', cerrar: false, fn: () => abrirUnir(q.id) });
  else ops.push({ id: 'unirM', grupo: 'Ajustes del tablero', titulo: q.adj ? 'Unir a otro permanente' : 'Unir a un permanente', sub: 'A mano, sin pila ni costes: para corregir la mesa', cerrar: false, fn: () => abrirUnir(q.id, { manual: true }) });
  if (q.adj && esEquipo(q)) ops.push({ id: 'separar', titulo: 'Separar (queda suelta)', sub: 'A mano: el equipo sigue en el campo (CR 301.5c)', fn: () => { q.adj = null; push(`${q.name} queda suelta`, 'ok', [F('ok', 'Ajuste de la mesa: el equipo queda sin unir', '301.5c')]); } });
  return ops;
}
function abrirUnir(id, { manual = false } = {}) {
  const a0 = buscarPerm(id);
  if (!a0) return;
  abrirHoja(`${esc(a0.name)}: ¿a qué se une?`, cuerpo => {
    const a = buscarPerm(id);
    if (!a || (!manual && a.adj)) return cerrarHoja();
    const tipos = esAura(a) ? encantaA(a) : ['creature'];
    const destinos = [...S.bf.you, ...S.bf.opp].filter(t => !faltaParaUnir(a, t));
    const ops = destinos.map((t, i) => ({ id: 'u' + t.id, grupo: i === 0 ? 'Elige el permanente' : '', titulo: `${esc(t.name)}${t.ctrl !== a.ctrl ? ` (de ${esc(pname(t.ctrl))})` : ''}`, pri: i === 0,
      sub: ptVivo(t) ? `Ahora ${esc(ptVivo(t))}` : '', fn: () => unirA(a.id, t.id, { manual }) }));
    if (esAura(a) && !manual) ops.push({ id: 'uNo', grupo: ops.length ? 'Otra opción' : 'No hay nada que pueda encantar', titulo: 'Al cementerio', sub: 'Sin nada que encantar, el aura va al cementerio (CR 704.5m)',
      fn: () => { a.unirNo = true; return moverPermanente(a.id, 'gy'); } });
    pintarConOpciones(cuerpo, a.card, a.name, ops, {
      arriba: `<p class="chica" style="margin:0 0 10px">${esAura(a) ? `Encanta: ${esc(tipos.map(x => ({ creature: 'criatura', land: 'tierra', planeswalker: 'planeswalker', artifact: 'artefacto', permanent: 'permanente', enchantment: 'encantamiento' })[x] || x).join(', ') || 'cualquier permanente')} ${reglaHTML('303.4a')}.` : `Se equipa a una criatura que controlas ${reglaHTML('702.6a')}.`} ${manual ? 'Es un ajuste de la mesa: no usa la pila.' : ''}</p>`,
    });
  }, { nueva: !manual });
}
/** «Search your library for any number of …»: marcar las cartas y exiliarlas juntas (Ugin, Eye of the Storms −11). */
function abrirBuscarVarias(id) {
  const d0 = (S.pend || []).find(x => x.id === id);
  if (!d0) return;
  const sel = new Map();   // nombre → cuántas
  abrirHoja(`${esc(d0.fuente)}: buscar y exiliar`, cuerpo => {
    const d = (S.pend || []).find(x => x.id === id);
    if (!d) return cerrarHoja();
    const cands = candidatosBusqueda(d).map(x => ({ ...x, c: cardByName(x.n) })).sort((a, b) => ((b.c && b.c.cmc) || 0) - ((a.c && a.c.cmc) || 0) || a.n.localeCompare(b.n));
    const pintar = () => {
      const total = [...sel.values()].reduce((a, b) => a + b, 0);
      cuerpo.innerHTML = `<p class="chica" style="margin:0 0 6px">Elige las cartas ${esc(filtroEnEspanol(d.filtro))} que quieras ${reglaHTML('701.23a')}: se exilian y se baraja la biblioteca, aunque no elijas ninguna ${reglaHTML('701.23b')}.
        ${d.gratis ? `Hasta el fin del turno las puedes lanzar desde el exilio sin pagar su coste de maná ${reglaHTML('118.9')}, de a una y cuando podrías lanzarlas normalmente ${reglaHTML('117.1a')}.` : ''}</p>
        ${cands.length ? `<div class="fila" style="margin:8px 0 0"><button class="btn sec chico" id="bvTodas">Todas (${cands.reduce((a, x) => a + x.k, 0)})</button><button class="btn sec chico" id="bvNinguna">Ninguna</button></div>` : '<div class="vacio">No hay ninguna en tu biblioteca.</div>'}
        <div class="busca-res">${cands.map((x, j) => { const k = sel.get(x.n) || 0; return `<div class="it ${k ? 'elegida' : ''}">${cartaHTML(x.c, { nombre: x.n, attrs: `data-carta-nombre="${esc(x.n)}"` })}
          <div class="nm">${esc(x.n)}${x.k > 1 ? ` <span class="muted">×${x.k}</span>` : ''}</div>
          <div class="bt"><button class="btn ${k ? 'pri' : 'sec'}" data-bv="${j}">${k ? (x.k > 1 ? `${k} de ${x.k}` : 'Elegida ✓') : 'Elegir'}</button></div></div>`; }).join('')}</div>
        <div class="fila" style="margin-top:14px"><button class="btn pri" id="bvOk" style="flex:1">${total ? `Exiliar ${total} y barajar` : 'No exiliar ninguna y barajar'}</button></div>`;
      cuerpo.querySelectorAll('[data-bv]').forEach(b => b.onclick = () => { const x = cands[+b.dataset.bv], k = sel.get(x.n) || 0; sel.set(x.n, k >= x.k ? 0 : k + 1); pintar(); });
      const t = cuerpo.querySelector('#bvTodas'); if (t) t.onclick = () => { cands.forEach(x => sel.set(x.n, x.k)); pintar(); };
      const n = cuerpo.querySelector('#bvNinguna'); if (n) n.onclick = () => { sel.clear(); pintar(); };
      cuerpo.querySelector('#bvOk').onclick = () => hacer(() => cumplirBuscarVarias(id, [...sel].flatMap(([nm, k]) => Array(k).fill(nm))));
    };
    pintar();
  }, { nueva: true });
}
/** Las cartas que puedes lanzar gratis desde el exilio en este turno. */
function abrirGratis(p) {
  abrirHoja('Lanzar gratis desde el exilio', cuerpo => {
    const lista = gratisDisponibles(p);
    if (!lista.length) return cerrarHoja();
    const ops = lista.map((g, j) => { const c = cardByName(g.n); return { id: 'gr' + j, grupo: j === 0 ? `Permiso de ${esc(g.fuente)} hasta el fin del turno` : '',
      titulo: `${esc(g.n)} ${c ? manaHTML(c.mc) : ''}`, v: probar(() => lanzarGratis(p, g.n)), pri: j === 0, sub: 'Sin pagar su coste de maná (CR 118.9)', fn: () => lanzarGratis(p, g.n) }; });
    pintarConOpciones(cuerpo, cardByName(lista[0].fuente), lista[0].fuente, ops, {
      arriba: `<p class="chica" style="margin:0 0 10px">Se lanzan de a una y cuando podrías lanzarlas normalmente ${reglaHTML('117.1a')}: criaturas y conjuros en tu fase principal con la pila vacía. Sus disparos de «al lanzar» ocurren igual ${reglaHTML('603.2')}; resuélvelos antes de lanzar la siguiente.</p>`,
    });
  }, { nueva: true });
}
/** Contadores de un permanente, a mano: ± por tipo y agregar un tipo nuevo. */
/** Contadores de un jugador: veneno, energía, experiencia (mesa-estado.js, CR 122.1). */
function abrirContJug(p) {
  abrirHoja(`Contadores de ${esc(p === 'you' ? 'ti' : pname(p))}`, cuerpo => {
    const c = contJug(p);
    cuerpo.innerHTML = `<p class="chica" style="margin:0 0 10px">Los contadores que tiene el jugador ${reglaHTML('122.1')}. Con 10 de veneno pierde la partida ${reglaHTML('704.5c')}. Aetheric Amplifier puede doblarlos ${reglaHTML('701.10e')}.</p>
      ${CONT_JUG.map(([t, es]) => `<div class="fila ct-fila"><span class="crece">${esc(es.charAt(0).toUpperCase() + es.slice(1))}</span>
      <button class="btn sec" data-cj="${t}" data-d="-1" aria-label="Quitar un contador de ${esc(es)}" ${c[t] ? '' : 'disabled'}>−</button><b class="ct-n">${c[t] || 0}</b>
      <button class="btn sec" data-cj="${t}" data-d="1" aria-label="Agregar un contador de ${esc(es)}">+</button></div>`).join('')}`;
    cuerpo.querySelectorAll('[data-cj]').forEach(b => b.onclick = () => { hacer(() => cambiarContJug(p, b.dataset.cj, +b.dataset.d), { cerrar: false }); repintarHoja(); });
  }, { nueva: true });
}
/** «Add five mana in any combination of colors»: eliges cuántos de cada color (Cascading Cataracts, CR 106.1a). */
function abrirCombinacion(p, id, h, n) {
  const elegidos = { W: 0, U: 0, B: 0, R: 0, G: 0 };
  const NOMBRES = { W: 'Blanco', U: 'Azul', B: 'Negro', R: 'Rojo', G: 'Verde' };
  abrirHoja(`${esc((buscarPerm(id) || {}).name || 'Maná')}: ${n} manás`, cuerpo => {
    const total = Object.values(elegidos).reduce((a, b) => a + b, 0);
    const str = 'WUBRG'.split('').map(c => c.repeat(elegidos[c])).join('');
    cuerpo.innerHTML = `<p class="chica" style="margin:0 0 10px">Elige ${n} manás en cualquier combinación de colores. El incoloro no cuenta porque no es un color ${reglaHTML('106.1a')}. El coste ${manaHTML(manaDelCoste(h.coste))} se paga con tu reserva.</p>
      ${'WUBRG'.split('').map(c => `<div class="fila ct-fila">${manaHTML('{' + c + '}')}<span class="crece">${NOMBRES[c]}</span>
      <button class="btn sec" data-c="${c}" data-d="-1" aria-label="Uno menos de ${NOMBRES[c].toLowerCase()}" ${elegidos[c] ? '' : 'disabled'}>−</button><b class="ct-n">${elegidos[c]}</b>
      <button class="btn sec" data-c="${c}" data-d="1" aria-label="Uno más de ${NOMBRES[c].toLowerCase()}" ${total < n ? '' : 'disabled'}>+</button></div>`).join('')}
      <div class="bt" style="margin-top:10px"><button class="btn pri" id="combOk" ${total === n ? '' : 'disabled'}>${total === n ? `Agregar ${manaHTML('{' + str.split('').join('}{') + '}')}` : `Faltan ${n - total} de ${n}`}</button></div>`;
    cuerpo.querySelectorAll('[data-c]').forEach(b => b.onclick = () => { elegidos[b.dataset.c] = Math.max(0, elegidos[b.dataset.c] + +b.dataset.d); repintarHoja(); });
    cuerpo.querySelector('#combOk').onclick = () => hacer(() => activarHabilidad(p, id, h, str));
  }, { nueva: true });
}
function abrirContadoresPerm(id) {
  const q0 = buscarPerm(id);
  if (!q0) return;
  abrirHoja(`${esc(q0.name)}: contadores`, cuerpo => {
    const q = buscarPerm(id);
    if (!q) return cerrarHoja();
    const c = { ...contadoresDe(q) };
    if (c[LEALTAD] == null && lealtadDe(q) != null) c[LEALTAD] = lealtadDe(q);
    const filas = Object.entries(c).map(([t, n]) => `<div class="fila ct-fila"><span class="crece">${esc(NOMBRE_CONTADOR(t))}</span>
      <button class="btn sec" data-ct="${esc(t)}" data-d="-1" aria-label="Quitar un contador de ${esc(NOMBRE_CONTADOR(t))}">−</button><b class="ct-n">${n}</b>
      <button class="btn sec" data-ct="${esc(t)}" data-d="1" aria-label="Poner un contador de ${esc(NOMBRE_CONTADOR(t))}">+</button></div>`).join('');
    cuerpo.innerHTML = `<p class="chica" style="margin:0 0 10px">Los contadores quedan en la carta y los usan la lealtad ${reglaHTML('606.4')} y los efectos que los doblan ${reglaHTML('701.10e')}.</p>
      ${filas || '<p class="chica muted">No tiene contadores.</p>'}
      <label class="campo-et" for="ctTipo">Agregar otro tipo</label>
      <div class="fila"><input id="ctTipo" list="ctLista" placeholder="Ej.: +1/+1" autocomplete="off" style="flex:1"><button class="btn sec" id="ctAgregar">Poner 1</button></div>
      <datalist id="ctLista">${['+1/+1', '-1/-1', 'lealtad', 'carga', 'tiempo', 'escudo'].map(t => `<option value="${t}">`).join('')}</datalist>`;
    cuerpo.querySelectorAll('[data-ct]').forEach(b => b.onclick = () => hacer(() => ajustarContador(id, b.dataset.ct, +b.dataset.d)));
    cuerpo.querySelector('#ctAgregar').onclick = () => { const t = cuerpo.querySelector('#ctTipo').value.trim(); if (t) hacer(() => ajustarContador(id, t === 'lealtad' ? LEALTAD : t, 1)); };
  }, { nueva: false });
}
function abrirContadores(id) {
  const d0 = (S.pend || []).find(x => x.id === id);
  if (!d0) return;
  abrirHoja(`${esc(d0.fuente)}: contadores`, cuerpo => {
    const d = (S.pend || []).find(x => x.id === id);
    if (!d) return cerrarHoja();
    const ops = conContadores().filter(q => !noSePuedeApuntar(q, d.p)).map((q, i) => ({ id: 'cp' + q.id, grupo: i ? '' : '¿A cuál se los quitas?', titulo: `${q.name}${q.ctrl === d.p ? '' : ` (${pname(q.ctrl)})`}`, sub: esc(resumenContadores(q)), fn: () => cumplirContadores(id, null, q.id) }))
      .concat([0, 1, 2, 3, 4, 5, 6].map(n => ({ id: 'ct' + n, grupo: n === 0 ? 'A uno que no está en la mesa de Playmat' : '', titulo: n ? `${n} contador${n === 1 ? '' : 'es'}` : 'Ninguno',
      sub: n ? `Tu próximo hechizo de este turno cuesta ${manaHTML('{' + n + '}')} menos` : 'No hay rebaja', fn: () => cumplirContadores(id, n) })));
    pintarConOpciones(cuerpo, cardByName(d.fuente), d.fuente, ops, {
      arriba: `<p class="chica" style="margin:0 0 10px">Quitas todos los contadores de hasta un permanente u oponente ${reglaHTML('122.1')}. Tu próximo hechizo de este turno cuesta 1 menos por cada uno.</p>`,
      abajo: `<label class="campo-et" for="ctOtro">Más de 6</label><div class="fila"><input id="ctOtro" type="number" inputmode="numeric" min="0" placeholder="Ej.: 9" style="flex:1"><button class="btn sec" id="ctOk">Listo</button></div>`,
    });
    cuerpo.querySelector('#ctOk').onclick = () => { const v = +cuerpo.querySelector('#ctOtro').value; if (v >= 0) hacer(() => cumplirContadores(id, v)); };
  }, { nueva: true });
}
function abrirTipo(id) {
  const q = buscarPerm(id);
  if (!q) return;
  abrirHoja(`${esc(q.name)}: elige tipo`, cuerpo => {
    const q1 = buscarPerm(id);
    if (!q1) return cerrarHoja();
    const sug = tiposSugeridos(q1.ctrl);
    const ops = sug.map((s, j) => ({ id: 'tp' + j, grupo: j === 0 ? 'Los más comunes en tu mazo' : '', titulo: esc(s.tipo), pri: j === 0,
      sub: `${s.k} carta${s.k === 1 ? '' : 's'} de ese tipo`, fn: () => elegirTipo(id, s.tipo) }));
    pintarConOpciones(cuerpo, q1.card, q1.name, ops, {
      arriba: `<p class="chica" style="margin:0 0 10px">Al entrar eliges un tipo de criatura ${reglaHTML('614.12')}. Sus habilidades que dicen «the chosen type» usan ese tipo.</p>`,
      abajo: `<label class="campo-et" for="tpOtro">Otro tipo</label>
        <div class="fila"><input id="tpOtro" list="tpLista" placeholder="Ej.: Elf, Human, Dragon" autocomplete="off" style="flex:1"><button class="btn sec" id="tpOk">Elegir</button></div>
        <datalist id="tpLista">${tiposDeCriatura().map(t => `<option value="${esc(t)}">`).join('')}</datalist>`,
    });
    const ok = () => { const v = cuerpo.querySelector('#tpOtro').value.trim(); if (v) hacer(() => elegirTipo(id, v)); };
    cuerpo.querySelector('#tpOk').onclick = ok;
    cuerpo.querySelector('#tpOtro').onkeydown = e => { if (e.key === 'Enter') ok(); };
  }, { nueva: true });
}
/** «As this creature enters, choose a color» (biblioteca.js). */
function abrirColor(id) {
  if (!buscarPerm(id)) return;
  abrirHoja(`${esc(buscarPerm(id).name)}: elige color`, cuerpo => {
    const q = buscarPerm(id);
    if (!q) return cerrarHoja();
    pintarConOpciones(cuerpo, q.card, q.name, Object.entries(COLOR_NOMBRE).map(([c, n], i) => ({ id: 'co' + c, grupo: i ? '' : 'Color', titulo: `${manaHTML(`{${c}}`)} ${n.charAt(0).toUpperCase()}${n.slice(1)}`, fn: () => elegirColor(id, c) })),
      { arriba: `<p class="chica" style="margin:0 0 10px">Al entrar eliges un color ${reglaHTML('614.12')}.${lineaDe(q.card, 'pintaTodo') ? ' Todas las cartas pasan a ser también de ese color, estén donde estén.' : ''}</p>` });
  }, { nueva: true });
}
/** Demonic Consultation: nombrar cualquier carta (biblioteca.js). */
function abrirNombrar(id) {
  const d0 = (S.pend || []).find(x => x.id === id);
  if (!d0) return;
  abrirHoja(`${esc(d0.fuente)}: nombra una carta`, cuerpo => {
    const d = (S.pend || []).find(x => x.id === id);
    if (!d) return cerrarHoja();
    const lib = zonaDe('lib', d.p), ajena = cartaAjena(d.p), cuenta = [...new Set(lib)].sort((a, b) => a.localeCompare(b));
    pintarConOpciones(cuerpo, cardByName(d.fuente), d.fuente, [
      { id: 'noTodo', grupo: 'Para exiliar toda tu biblioteca', titulo: `Una carta que no está: ${esc(ajena)}`, sub: `Se van las ${lib.length} cartas. No pierdes por eso: pierdes si después robas`, fn: () => cumplirNombrar(id, ajena) }], {
      arriba: `<p class="chica" style="margin:0 0 10px">Primero se exilian las ${d.n} de arriba, sean cuales sean. Después se revelan cartas hasta que sale la que nombraste: esa va a tu mano y las demás se exilian ${reglaHTML('201.4')}.</p>`,
      abajo: `<label class="campo-et" for="noOtra">Otra carta (en inglés)</label><div class="fila"><input id="noOtra" list="noLista" placeholder="Ej.: Sol Ring" autocomplete="off" style="flex:1"><button class="btn sec" id="noOk">Nombrar</button></div><datalist id="noLista">${cuenta.map(n => `<option value="${esc(n)}">`).join('')}</datalist>` });
    const ok = () => { const v = cuerpo.querySelector('#noOtra').value.trim(); if (v) hacer(() => cumplirNombrar(id, v)); };
    cuerpo.querySelector('#noOk').onclick = ok; cuerpo.querySelector('#noOtra').onkeydown = e => { if (e.key === 'Enter') ok(); };
  }, { nueva: true });
}
/** Tainted Pact: quedarse con la carta o seguir (biblioteca.js). */
function abrirPacto(id) {
  const d0 = (S.pend || []).find(x => x.id === id);
  if (!d0) return;
  abrirHoja(`${esc(d0.fuente)}: ¿te la quedas?`, cuerpo => {
    const d = (S.pend || []).find(x => x.id === id);
    if (!d) return cerrarHoja();
    const n = d.vistas[d.vistas.length - 1], quedan = zonaDe('lib', d.p).length;
    pintarConOpciones(cuerpo, cardByName(n), n, [
      { id: 'paMano', grupo: `Salió ${n}`, titulo: `Quedarme con ${esc(n)}`, sub: 'Va a tu mano y el proceso termina', pri: true, fn: () => cumplirPacto(id, 'mano') },
      { id: 'paSigue', titulo: 'Exiliar otra', sub: `Quedan ${quedan} en tu biblioteca. ${n} se queda en el exilio`, cerrar: false, fn: () => { const e = cumplirPacto(id, 'seguir'); if ((S.pend || []).some(x => x.id === id)) repintarHoja(); else cerrarHoja(); return e; } },
      { id: 'paTodo', titulo: 'Seguir hasta el final', sub: 'Hasta que salga un nombre repetido o no queden cartas', fn: () => cumplirPacto(id, 'todo') },
    ], { arriba: `<p class="chica" style="margin:0 0 10px">Exiliadas: ${d.vistas.slice(-12).map(esc).join(', ')}${d.vistas.length > 12 ? ` y ${d.vistas.length - 12} antes` : ''}. Si sale un nombre repetido, termina sin darte nada ${reglaHTML('608.2c')}.</p>` });
  }, { nueva: true });
}
/** Escape: elegir qué otras cartas del cementerio se exilian para pagar (tormenta.js). */
function abrirEscape(p, nombre, k = 0) {
  const card = cardByName(nombre), x = escapesDe(p, card)[k], sel = [];
  if (!x) return;
  abrirHoja(`${esc(nombre)}: escape`, cuerpo => {
    const hay = combustible(p, nombre), peso = n => { const c = cardByName(n); return !c ? 0 : isType(c, 'land') ? 1 : 2 + (c.cmc || 0); };
    const lanzar = l => () => lanzarConEscape(p, nombre, l, k), nombres = () => sel.map(i => hay[i]);
    const auto = hay.map((n, i) => i).sort((a, b) => peso(hay[a]) - peso(hay[b])).slice(0, x.n);
    const ops = hay.length < x.n ? [{ id: 'esNo', titulo: 'No alcanza', sub: `Hay que exiliar otras ${x.n} y hay ${hay.length} (CR 702.138a)`, fn: () => {} }] : [
      sel.length === x.n ? { id: 'esOk', titulo: `Lanzar exiliando ${esc(nombres().join(', '))}`, pri: true, v: probar(lanzar(nombres())), fn: lanzar(nombres()) }
        : { id: 'esAuto', titulo: 'Elegir por mí', sub: esc(auto.map(i => hay[i]).join(', ')), pri: !sel.length, v: probar(lanzar(auto.map(i => hay[i]))), fn: lanzar(auto.map(i => hay[i])) },
      ...hay.map((n, i) => ({ id: 'es' + i, grupo: i ? '' : `Elige ${x.n} para exiliar (${sel.length} de ${x.n})`, titulo: `${sel.includes(i) ? '✓ ' : ''}${esc(n)}`, cerrar: false, fn: () => { const j = sel.indexOf(i); if (j >= 0) sel.splice(j, 1); else if (sel.length < x.n) sel.push(i); return null; } }))];
    pintarConOpciones(cuerpo, card, nombre, ops, { arriba: `<p class="chica" style="margin:0 0 10px">La lanzas desde el cementerio pagando ${manaHTML(x.coste)} y exiliando otras ${x.n} cartas de ahí ${reglaHTML('702.138a')}.${x.fuente !== card.n ? ` Se lo da ${esc(x.fuente)}.` : ''}</p>` });
  }, { nueva: true });
}
function abrirBusquedaPend(id) {
  const d0 = (S.pend || []).find(x => x.id === id);
  if (!d0) return;
  const fuente = cardByName(d0.fuente);
  abrirHoja(`${esc(d0.fuente)}: buscar`, cuerpo => {
    const d = (S.pend || []).find(x => x.id === id);
    if (!d) return cerrarHoja();
    const destino = { hand: 'a tu mano', bf: 'al campo', bfg: 'al campo girada', arriba: 'arriba de tu biblioteca' }[d.destino];
    const ops = candidatosBusqueda(d).map((x, j) => ({ id: 'bs' + j, grupo: j === 0 ? `Cartas ${esc(filtroEnEspanol(d.filtro))}${d.min ? ` de valor ${d.min}+` : ''} de tu biblioteca` : '', titulo: `${esc(x.n)}${x.k > 1 ? ` <span class="muted">×${x.k}</span>` : ''}`, pri: j === 0,
      sub: d.destino === 'arriba' ? 'Se baraja la biblioteca y esta queda arriba' : `Va ${destino} y se baraja el resto`, fn: () => cumplirBusqueda(id, x.n) }));
    ops.push({ id: 'bsNo', grupo: ops.length ? '' : 'No hay ninguna en la biblioteca', titulo: 'No encontré nada', sub: 'Se baraja igual (CR 701.23b)', fn: () => cumplirBusqueda(id, '') });
    const yaArriba = arribaConocida(d.p);   // partida.js
    if (d.puedes) ops.push({ id: 'bsSin', titulo: yaArriba ? `No buscar: ${esc(yaArriba)} se queda arriba` : 'No buscar', sub: 'Es un «puedes» (CR 603.5): sin buscar tampoco se baraja', pri: !!yaArriba && !ops.length, fn: () => cumplirBusqueda(id, null) });
    pintarConOpciones(cuerpo, fuente, d.fuente, ops, {
      arriba: `<p class="chica" style="margin:0 0 10px">Se resolvió su habilidad: buscas una carta ${esc(filtroEnEspanol(d.filtro))} y va ${destino} ${reglaHTML('701.23a')}.</p>${yaArriba ? `<p class="aviso-borde chica" style="margin:0 0 10px"><b>Ojo:</b> arriba de tu biblioteca está ${esc(yaArriba)}, que dejó una búsqueda anterior. Si buscas, se baraja y ${esc(yaArriba)} se mezcla con el resto ${reglaHTML('701.24a')}. Solo una de las dos puede quedar arriba: la de la última búsqueda.${d.puedes ? ' Para conservarla, elige «No buscar».' : ''}</p>` : ''}`,
    });
  }, { nueva: true });
}

/* ---------- carta de la mano ---------- */
function abrirCartaMano(p, i) {
  const n = S.hand[p][i];
  if (n == null) return;
  const c = cardByName(n);
  abrirHoja(`${esc(c ? c.n : n)} ${c ? manaHTML(c.mc) : ''}`, cuerpo => {
    const ops = [];
    const quien = p === 'you' ? '' : ' (oponente)';
    const tierra = c && isType(c, 'land');
    const objetivo = c && !tierra && needsTarget(c) && !modosDeHechizo(c) && !objetivosPedidos({ kind: 'spell', card: c, ctrl: p, id: -1 }).length;   // si Playmat los pregunta después, no se escriben aquí
    if (tierra) ops.push({ id: 'jugar', titulo: 'Jugar la tierra' + quien, v: probar(() => actLand(p, n)), pri: true, fn: () => actLand(p, n) });
    else ops.push({ id: 'lanzar', titulo: 'Lanzar' + quien, v: probar(() => actCast(p, n, {})), pri: true, sub: c ? esc([textoRebaja(p, c), textoManaCondicionado(p, c)].filter(Boolean).join(' · ')).replace(/(\{[^}]+\})+/g, m => manaHTML(m)) : '',
      fn: () => lanzarDesdeMano(p, n, { targets: (($('#objetivos') || {}).value || '').trim() }) });
    if (c && !tierra) {   // kicker (lanzar.js, CR 702.33a): cada uno y, con «and/or», los dos
      const ks = costesKicker(c);
      const combos = ks.map(k => [k]).concat(ks.length > 1 ? [ks] : []);
      combos.forEach((kk, j) => ops.push({ id: 'kick' + j, grupo: j === 0 ? 'Kicker (coste adicional)' : '', titulo: `Lanzar ${textoKicker(kk)}${quien}`.replace(/(\{[^}]+\})+/g, m => manaHTML(m)),
        v: probar(() => actCast(p, n, { kicker: kk })), sub: `Además de su coste pagas ${manaHTML(kk.join(''))} (CR 702.33a)`,
        fn: () => lanzarDesdeMano(p, n, { kicker: kk }) }));
      const mk = costeMultikicker(c);   // multikicker (lanzar.js, CR 702.33c): cuántas veces
      if (mk) {
        const alcanza = vecesMultikickerPosibles(p, c), hasta = Math.min(8, Math.max(3, alcanza));
        const costeMk = k => costeDeLanzar(p, c, { multikicker: k }).coste;
        const sinPagar = ops.find(o => o.id === 'lanzar');
        if (sinPagar) { sinPagar.titulo = 'Lanzar sin pagar el multikicker' + quien; if (alcanza) sinPagar.pri = false; }
        for (let k = 1; k <= hasta; k++) ops.push({ id: 'mk' + k, grupo: k === 1 ? 'Multikicker (coste adicional: eliges cuántas veces)' : '',
          titulo: `Lanzar pagando ${manaHTML(mk)} ${vecesEnTexto(k)}${quien}`, pri: k === alcanza && !!alcanza,
          v: probar(() => actCast(p, n, { multikicker: k })), sub: `Coste total ${manaHTML(costeMk(k))}${k === alcanza ? ' · lo más que alcanza tu maná' : ''} (CR 702.33c)`,
          fn: () => lanzarDesdeMano(p, n, { multikicker: k }) });
      }
    }
    const ev = c && !tierra ? costeEvocar(c) : null;   // evocar (lanzar.js, CR 702.74a)
    if (ev) {
      const vEv = probar(() => actCast(p, n, { evocar: true })), normal = ops.find(o => o.id === 'lanzar');
      const destacar = vEv.lvl === 'ok' && normal && normal.v && normal.v.lvl !== 'ok';   // solo alcanza para evocar
      if (destacar) normal.pri = false;
      ops.push({ id: 'evocar', grupo: 'Coste alternativo', titulo: `Lanzar por evocar ${manaHTML(ev)}${quien}`, v: vEv, pri: destacar,
        sub: 'En vez de su coste. Al entrar se sacrifica; lo de «cuando la lanzas» igual ocurre (CR 702.74a)', fn: () => lanzarDesdeMano(p, n, { evocar: true }) });
    }
    ciclosDe(c).forEach((cc, j) => ops.push({ id: 'ciclo' + j, grupo: j === 0 ? 'Desde la mano' : '', titulo: `${textoCiclo(cc).replace(/^c/, 'C')} ${manaHTML(cc.coste)}${quien}`,
      sub: `Descartas la carta y ${cc.tipo ? `buscas una ${cc.tipo === 'basic land' ? 'tierra básica' : esc(cc.tipo)} para tu mano` : 'robas una'} (CR ${cc.tipo ? '702.29e' : '702.29a'})`,
      v: probar(() => actCiclo(p, n, j)), fn: () => actCiclo(p, n, j) }));
    ops.push({ id: 'campo', grupo: 'Ajustes del tablero', titulo: 'Ponerla en el campo sin lanzarla', sub: 'Para efectos que la ponen en juego directamente', fn: () => moverDeMano(p, n, 'bf') });
    ops.push({ id: 'desc', titulo: 'Descartar', sub: 'Va al cementerio', fn: () => moverDeMano(p, n, 'gy') });
    ops.push({ id: 'exil', titulo: 'Exiliar', fn: () => moverDeMano(p, n, 'ex') });
    if (hayBiblioteca(p)) {
      ops.push({ id: 'libA', titulo: 'Ponerla arriba de la biblioteca', fn: () => moverDeMano(p, n, 'arriba') });
      ops.push({ id: 'libF', titulo: 'Ponerla al fondo de la biblioteca', fn: () => moverDeMano(p, n, 'fondo') });
    }
    ops.push({ id: 'quitar', titulo: 'Quitar de la mano', sub: 'Sin dejar registro: para corregir el tablero', fn: () => sacarDeLaMano(p, n) });
    pintarConOpciones(cuerpo, c, n, ops, {
      arriba: objetivo ? `<label class="campo-et" for="objetivos">Objetivos (se eligen al lanzar, CR 601.2c)</label><input id="objetivos" placeholder="Ej.: la criatura del oponente" style="margin-bottom:10px">` : '',
    });
  }, { nueva: true });
}

/* ---------- zona de mando ---------- */
function abrirMando(p) {
  const n = S.commander[p], c = cardByName(n);
  abrirHoja(`${esc(n)} · zona de mando`, cuerpo => {
    pintarConOpciones(cuerpo, c, n, [
      { id: 'cmd', titulo: `Lanzar desde la zona de mando${S.cmdCast[p] ? ` (+{${S.cmdCast[p] * 2}} de impuesto)` : ''}`, v: probar(() => actCastCommander(p)), pri: true, sub: c ? esc(textoRebaja(p, c, { impuesto: S.cmdCast[p] * 2 })).replace(/(\{[^}]+\})+/g, m => manaHTML(m)) : '', fn: () => lanzarComandante(p) },
      { id: 'cero', grupo: 'Ajustes', titulo: 'Reiniciar el impuesto de comandante', sub: `Lanzado ${S.cmdCast[p]} vez/veces desde la zona de mando (CR 903.8)`, fn: () => { S.cmdCast[p] = 0; } },
    ]);
  }, { nueva: true });
}

/* ---------- permanente (o grupo de permanentes iguales) ---------- */
function abrirPermanente(ids) {
  const grupo = ids.map(buscarPerm).filter(Boolean);
  if (!grupo.length) return;
  const q = grupo[0], p = q.ctrl, c = q.card, n = grupo.length;
  abrirHoja(`${esc(q.name)}${n > 1 ? ` ×${n}` : ''} ${c ? manaHTML(c.mc) : ''}`, cuerpo => {
    const vivos = ids.map(buscarPerm).filter(Boolean);
    if (!vivos.length) return cerrarHoja();
    const q1 = vivos[0];
    const ops = [];
    const criatura = tipoVivo(q1, 'creature');
    // combate
    if (step().k === 'attack' && p === S.active && criatura) {
      const libres = vivos.filter(x => !MESA.atacantes.has(x.id));
      const rivales = oponentesAtacables(p);
      if (libres.length && rivales.length > 1) {
        rivales.forEach((s, i) => ops.push({ id: 'at' + s, grupo: i === 0 ? '¿A quién ataca? (CR 506.2)' : '', titulo: `Atacar a ${esc(pname(s))}${n > 1 ? ' con una' : ''}`, pri: i === 0, v: probar(() => actAttack([libres[0].id], { [libres[0].id]: s }, { parcial: true })),
          sub: `${S.life[s] ?? '?'} vidas · se declara con «Declarar»`, fn: () => { MESA.atacantes.add(libres[0].id); MESA.atacaA.set(libres[0].id, s); } }));
      } else if (libres.length) {
        ops.push({ id: 'at1', titulo: n > 1 ? 'Atacar con una' : 'Atacar con esta', v: probar(() => actAttack([libres[0].id], null, { parcial: true })), pri: true, fn: () => MESA.atacantes.add(libres[0].id), sub: 'Se declara con «Declarar» en la barra de abajo' });
        if (libres.length > 1) ops.push({ id: 'atN', titulo: `Atacar con todas (${libres.length})`, v: probar(() => actAttack(libres.map(x => x.id), null, { parcial: true })), fn: () => libres.forEach(x => MESA.atacantes.add(x.id)) });
      } else if (!libres.length) ops.push({ id: 'noat', titulo: 'No atacar', fn: () => vivos.forEach(x => { MESA.atacantes.delete(x.id); MESA.atacaA.delete(x.id); }) });
    }
    if (step().k === 'block' && p !== S.active && criatura) {
      const atacantes = S.bf[S.active].filter(x => x.attacking);
      const libre = vivos.find(x => !MESA.bloqueos.some(b => b[0] === x.id));
      if (libre) for (const a of atacantes)
        ops.push({ id: 'bl' + a.id, titulo: `Bloquear a ${esc(a.name)}`, v: probar(() => actBlock([[libre.id, a.id]])), pri: true, fn: () => MESA.bloqueos.push([libre.id, a.id]) });
      if (vivos.some(x => MESA.bloqueos.some(b => b[0] === x.id))) ops.push({ id: 'nobl', titulo: 'Quitar el bloqueo', fn: () => { MESA.bloqueos = MESA.bloqueos.filter(b => !ids.includes(b[0])); } });
      if (!atacantes.length) ops.push({ id: 'sinat', titulo: 'No hay atacantes declarados', sub: 'Primero el jugador activo declara atacantes (CR 508.1)', fn: () => {} });
    }
    // impronta pendiente (Ugin's Labyrinth…)
    if (q1.imprintPend) opcionesImpronta(q1).forEach(o => ops.push(o));
    if (pideTipo(c)) ops.push({ id: 'tipo', grupo: 'Al entrar', titulo: q1.tipo ? `Tipo elegido: ${esc(q1.tipo)}` : 'Elegir tipo de criatura', pri: !q1.tipo,
      sub: q1.tipo ? 'Toca para corregirlo si te equivocaste' : 'Se elige al entrar (CR 614.12)', cerrar: false, fn: () => abrirTipo(q1.id) });
    // auras y equipos (CR 303.4, 301.5)
    opcionesAdjuntos(q1).forEach(o => ops.push(o));
    // habilidades activadas: las suyas (si no las perdió) y las que le dan otras cartas (CR 613.1f)
    const habs = habilidadesDePerm(q1);
    const libreDe = () => vivos.find(x => !x.tapped && !conMareo(x)) || vivos.find(x => !x.tapped) || q1;
    habs.forEach((h, k) => {
      if (h.modos) {   // «Choose one —»: cada modo es una opción (Aetheric Amplifier…)
        let primera = true;
        const grp = () => { const g = primera && k === 0 ? 'Habilidades' : ''; primera = false; return g; };
        for (const modo of h.modos) {
          const hm = { ...h, efecto: modo, texto: `${h.coste}: ${modo}` };
          delete hm.modos;
          if (RE_DOBLAR_PERM.test(modo)) {
            const objs = conContadores();
            if (!objs.length) ops.push({ id: `h${k}sin`, grupo: grp(), titulo: `Activar: ${esc(hm.texto)}`, sub: 'No hay permanentes con contadores para elegir como objetivo (CR 115.1)', fn: () => {} });
            for (const t of objs) {
              const ht = { ...hm, objetivoId: t.id };
              const doble = resumenContadores({ ...t, cont: Object.fromEntries(Object.entries({ ...(lealtadDe(t) != null ? { [LEALTAD]: lealtadDe(t) } : {}), ...contadoresDe(t) }).map(([a, n]) => [a, n * 2])) });
              ops.push({ id: `h${k}d${t.id}`, grupo: grp(), titulo: `Activar ${esc(h.coste)}: doblar los contadores de ${esc(t.name)}`, pri: true,
                v: probar(() => activarHabilidad(p, libreDe().id, ht)), fn: () => activarHabilidad(p, libreDe().id, ht),
                sub: `${esc(resumenContadores(t))} → ${esc(doble)} al resolverse (CR 701.10e)` });
            }
          } else ops.push({ id: `h${k}m${h.modos.indexOf(modo)}`, grupo: grp(), titulo: `Activar: ${esc(hm.texto.length > 90 ? hm.texto.slice(0, 88) + '…' : hm.texto)}`,
            v: probar(() => activarHabilidad(p, libreDe().id, hm)), fn: () => activarHabilidad(p, libreDe().id, hm) });
        }
        return;
      }
      const sac = sacrificioDe(q1, h), alActivar = esc([rebajaHabEnTexto(p, libreDe(), h), avisoAlActivar(q1, h)].filter(Boolean).join(' · ')).replace(/(\{[^}]+\})+/g, x => manaHTML(x));   // costes.js
      const elige = costePorElegir(p, libreDe(), h), opsMana = h.tipo === 'mana' && !manaQueAgrega(h.efecto) ? opcionesDeMana(h.efecto, p) : [];
      if (elige) {   // «Sacrifice an artifact», «Tap an untapped creature you control»: se elige en otra hoja
        const ejemplo = () => { let hx = h; for (let x; (x = costePorElegir(p, libreDe(), hx)) && x.hay.length >= x.c.n;) hx = { ...hx, [x.campo]: x.hay.slice(0, x.c.n).map(y => y.id) }; return hx; };
        ops.push({ id: `h${k}sac`, grupo: k === 0 ? 'Habilidades' : '', titulo: `${h.tipo === 'mana' ? 'Maná' : 'Activar'}: ${esc(h.texto)}`, sub: [`Eliges qué ${elige.verbo.toLowerCase()}`, alActivar].filter(Boolean).join(' · '), cerrar: false,
          v: probar(() => activarHabilidad(p, libreDe().id, ejemplo(), opsMana[0] || null)), fn: () => abrirElegirCoste(p, libreDe().id, h) });
        return;
      }
      const v = probar(() => activarHabilidad(p, libreDe().id, h, opsMana[0] || null));
      const corto = esc(h.texto.length > 90 ? h.texto.slice(0, 88) + '…' : h.texto);
      const grupo = k === 0 ? 'Habilidades' : '';
      const comb = h.tipo === 'mana' ? manaCombinacion(h.efecto) : 0;   // Cascading Cataracts (partida.js)
      if (comb) { ops.push({ id: `h${k}comb`, grupo, titulo: `Maná: elegir ${comb} manás de colores`, sub: corto, pri: true, cerrar: false, fn: () => abrirCombinacion(p, libreDe().id, h, comb) }); return; }
      const cond = h.tipo === 'mana' ? condicionDeGasto(h.efecto) : null;
      const subCond = cond ? `Solo para ${esc(condicionLarga({ cond, tipo: libreDe().tipo }))} (CR 106.6)` : '';
      if (opsMana.length > 1) {
        // lo que cuesta o duele vale para todos los colores: va en cada opción, no solo en la primera
        const avisos = [alActivar, ...consecuenciasDeMana(p, h, 1, q1).map(t => esc(t).replace(/(?:\{[^}]+\})+/g, x => manaHTML(x))), subCond].filter(Boolean).join(' · ');
        const queda = h.efecto.replace(/\s*[^.]*deals \d+ damage to you\.?/i, '');   // Opal Palace dice algo más: la primera opción conserva el texto
        const texto = !avisos || (!subCond && /\.\s+\S/.test(queda)) ? esc(h.texto) : '';
        opsMana.forEach((m, j) => ops.push({ id: `h${k}m${j}`, grupo: j === 0 ? grupo : '', titulo: `Maná: agregar ${manaHTML('{' + m.split('').join('}{') + '}')}`,
          v: RE_MANA_DE_RIVAL.test(h.efecto) ? probar(() => activarHabilidad(p, libreDe().id, h, m)) : v, fn: () => activarHabilidad(p, libreDe().id, h, m), sub: [avisos, j === 0 ? texto : ''].filter(Boolean).join(' · ') }));
        return;
      }
      const conImp = h.tipo === 'mana' ? manaConImpronta(libreDe(), h.efecto) : null, contado = h.tipo === 'mana' ? manaContado(libreDe(), h.efecto, p) : null, porContador = RE_MANA_POR_CONTADOR.test(h.efecto.trim());   // partida.js
      const nL = costeLealtad(h), lAhora = lealtadDe(libreDe());
      const subLealtad = nL != null && lAhora != null ? `Lealtad ${lAhora} → ${lAhora + nL}${/^add\b/i.test(h.efecto) ? ' · usa la pila y gasta la habilidad de lealtad del turno (CR 605.1a)' : ''}` : '';
      ops.push({ id: 'h' + k, grupo, titulo: `${h.tipo === 'mana' ? 'Maná: ' : h.tipo === 'loyalty' ? 'Lealtad: ' : 'Activar: '}${corto}`,
        v, fn: () => activarHabilidad(p, libreDe().id, h),
        sub: conImp ? `Con ${esc(libreDe().imprint)} exiliada agrega ${manaHTML('{' + conImp.split('').join('}{') + '}')} (CR 607.2a)` :
          h.tipo === 'mana' && RE_MANA_IMPRONTA.test(h.efecto) ? `Sin carta exiliada agrega ${manaHTML('{C}')}. Solo exilia una al entrar (CR 607.2a)` :
          contado != null ? [contado ? `Ahora agrega ${manaHTML('{' + contado.split('').join('}{') + '}')}${porContador ? ': uno por cada contador' : ''}` : porContador ? 'Sin contadores: no agrega nada' : 'Ahora no agrega nada', alActivar].filter(Boolean).join(' · ') : subLealtad || [alActivar, subCond || (h.tipo === 'mana' ? 'No usa la pila (CR 605.3a)' : '')].filter(Boolean).join(' · ') });
      if (h.tipo === 'mana' && sac && sac.propio && !h.gira && vivos.length > 1 && manaQueAgrega(h.efecto) && !manaDelCoste(h.coste))
        ops.push({ id: 'hS' + k, titulo: `Sacrificar las ${vivos.length} para maná`, sub: `Agrega ${manaQueAgrega(h.efecto).repeat(vivos.length)} a la reserva`, fn: () => vivos.forEach(x => activarHabilidad(p, x.id, h)) });
      const enderezados = vivos.filter(x => !x.tapped && !conMareo(x));
      if (h.tipo === 'mana' && h.gira && enderezados.length > 1 && (manaQueAgrega(h.efecto) || opsMana.length === 1 || contado != null) && !manaDelCoste(h.coste))
        ops.push({ id: 'hT' + k, titulo: `Girar las ${enderezados.length} para maná`, sub: `Agrega ${enderezados.map(x => manaConImpronta(x, h.efecto) || manaQueAgrega(h.efecto) || manaContado(x, h.efecto, p) || opsMana[0] || '').join('') || 'nada'} a la reserva${consecuenciasDeMana(p, h, enderezados.length, q1).map(t => ' · ' + esc(t)).join('')}`,
          fn: () => enderezados.forEach(x => activarHabilidad(p, x.id, h)) });
    });
    if (leyendasRepetidas() && leyendasRepetidas().qs.includes(q1)) ops.unshift({ id: 'leyenda', titulo: 'Regla de leyendas: elegir con cuál te quedas', pri: true, cerrar: false, fn: () => abrirLeyenda() });
    // estado
    const girados = vivos.filter(x => x.tapped).length;
    ops.push({ id: 'gir', grupo: 'Ajustes del tablero', titulo: q1.tapped ? 'Enderezar' : 'Girar',
      sub: !q1.tapped && habs.some(h => h.tipo === 'mana' && h.gira) ? 'No agrega maná: para eso usa «Maná», más arriba' : '', fn: () => girar(q1.id) });
    ops.push({ id: 'cont', titulo: resumenContadores(q1) ? `Contadores: ${esc(resumenContadores(q1))}` : 'Contadores', sub: 'Poner o quitar a mano (daño a un planeswalker, efectos que Playmat no lee)', cerrar: false, fn: () => abrirContadoresPerm(q1.id) });
    if (n > 1) ops.push({ id: 'girN', titulo: girados === n ? `Enderezar las ${n}` : `Girar las ${n}`, fn: () => vivos.forEach(x => girar(x.id, girados !== n)) });
    if (q1.sick && criatura) ops.push({ id: 'mareo', titulo: 'Quitar el mareo de invocación', sub: 'Si ya estaba desde el inicio de tu turno (CR 302.6)', fn: () => vivos.forEach(x => { x.sick = false; }) });
    // cambios de zona
    ops.push({ id: 'muere', titulo: n > 1 ? 'Una muere / al cementerio' : 'Muere / al cementerio', sub: 'Dispara los «cuando muere»', fn: () => moverPermanente(q1.id, 'gy') });
    if (n > 1) ops.push({ id: 'mueN', titulo: `Todas al cementerio (${n})`, fn: () => vivos.forEach(x => moverPermanente(x.id, 'gy')) });
    ops.push({ id: 'exi', titulo: 'Exiliar', fn: () => moverPermanente(q1.id, 'ex') });
    ops.push({ id: 'mano', titulo: 'Devolver a la mano', fn: () => moverPermanente(q1.id, 'hand') });
    if (hayBiblioteca(p)) {
      ops.push({ id: 'libA', titulo: 'Arriba de la biblioteca', fn: () => moverPermanente(q1.id, 'arriba') });
      ops.push({ id: 'libF', titulo: 'Al fondo de la biblioteca', fn: () => moverPermanente(q1.id, 'fondo') });
    }
    if (fmt().cmd && S.commander[p] && norm(S.commander[p]) === norm(q1.name))
      ops.push({ id: 'mando', titulo: 'Volver a la zona de mando', sub: 'Puedes hacerlo si va al cementerio o al exilio (CR 903.9a)', fn: () => { sacarDeLaMesa(q1); push(`${q1.name} vuelve a la zona de mando`, 'ok', [F('ok', 'El comandante puede volver a la zona de mando', '903.9a', '')]); } });
    ops.push({ id: 'quitar', titulo: 'Quitar de la mesa', sub: 'Sin dejar registro: para corregir el tablero', fn: () => sacarDeLaMesa(q1) });
    const estado = [q1.tapped ? 'girado' : 'enderezado', q1.sick && criatura ? (tieneClave(q1, 'haste') ? 'con mareo, pero tiene prisa' : 'con mareo') : '', q1.token ? 'ficha' : '', cartaImpronta(q1) ? `exilió ${q1.imprint}` : '', q1.tipo ? `tipo ${q1.tipo}` : '', resumenContadores(q1),
      parejaDe(q1) ? `emparejada con ${esc(parejaDe(q1).name)}` : '', q1.adj && buscarPerm(q1.adj) ? `unida a ${buscarPerm(q1.adj).name}` : '', q1.dueno && q1.dueno !== p ? `${p === 'you' ? 'la controlas tú' : 'la controla ' + pname(p)}; es de ${q1.dueno === 'you' ? 'ti' : pname(q1.dueno)}` : p === 'you' ? 'la controlas tú' : `controla ${pname(p)}`].filter(Boolean).join(' · ');
    const vivas = textoCaracteristicas(q1);
    pintarConOpciones(cuerpo, c, q1.name, ops, { arriba: `<div class="chica muted" style="margin-bottom:8px">${esc(estado)}</div>${vivas ? `<div class="chica vivas" style="margin:-4px 0 8px">${esc(vivas)} ${reglaHTML('613.1')}</div>` : ''}` });
  }, { nueva: true });
}

/* ---------- objeto de la pila ---------- */
function abrirObjeto(id) {
  const o = S.stack.find(x => x.id === id);
  if (!o) return;
  const titulo = o.kind === 'spell' ? o.name : (o.card ? o.card.n : o.name);
  abrirHoja(`${o.kind === 'spell' ? 'Hechizo' : 'Disparo'}: ${esc(titulo)}`, cuerpo => {
    const ob = S.stack.find(x => x.id === id);
    if (!ob) return cerrarHoja();
    const i = S.stack.indexOf(ob), tope = i === S.stack.length - 1;
    const ops = [];
    if (tope) ops.push({ id: 'res', titulo: 'Resolver (nadie responde)', pri: true, sub: `Ronda completa de ${passesNeeded()} pases (CR 117.4)`, fn: () => actNoResponse() });
    if (ob.optional) ops.push({ id: 'pay', titulo: ob.cost ? (ob.pay ? `No pagar ${esc(ob.cost)}` : `Pagar ${esc(ob.cost)}`) : (ob.pay ? 'No hacerlo («puedes»)' : 'Sí hacerlo («puedes»)'), sub: `La decisión y el pago se hacen al resolver (CR 603.5)${ob.cost && manaDelCoste(ob.cost) ? ` · tu reserva: ${esc(S.pool[ob.ctrl] || 'vacía')}` : ''}`, cerrar: false, fn: () => { ob.pay = !ob.pay; } });
    if (!tope) ops.push({ id: 'sube', titulo: 'Subir una posición', sub: 'Solo vale entre disparos que fueron a la pila a la vez (CR 603.3b)', cerrar: false, fn: () => moverEnPila(id, 1) });
    if (i > 0) ops.push({ id: 'baja', titulo: 'Bajar una posición', cerrar: false, fn: () => moverEnPila(id, -1) });
    if (modosDeObjeto(ob) && !ob.modos) ops.push({ id: 'mods', titulo: 'Elegir los modos', pri: true, sub: ob.kind === 'spell' ? 'Se eligen al lanzar, antes que los objetivos (CR 601.2b)' : 'Se eligen al ponerlo en la pila, antes que los objetivos (CR 700.2b)', fn: () => { delete ob.modosMano; setTimeout(() => abrirModos(id), 0); } });
    if (ob.kicker) ops.push({ id: 'kick', titulo: `Pagaste el kicker ${ob.kicker.join(' y ')}`, sub: 'CR 702.33a', fn: () => {} });
    if (ob.evocado) ops.push({ id: 'evoc', titulo: 'Se lanzó por evocar: al entrar se sacrifica', sub: 'CR 702.74a', fn: () => {} });
    if (ob.multikicker) ops.push({ id: 'mkick', titulo: `Pagaste el multikicker ${vecesEnTexto(ob.multikicker)}`, sub: 'CR 702.33c', fn: () => {} });
    if (objetivosPedidos(ob).length) ops.push({ id: 'objs', titulo: ob.objetivos ? `Objetivo: ${esc(ob.targets || 'ninguno')}` : 'Elegir objetivo', pri: !ob.objetivos, cerrar: false,
      sub: ob.objetivos ? 'Toca para corregirlo si te equivocaste al elegir (CR 601.2c)' : 'Se elige al ponerlo en la pila (CR 601.2c, 603.3d)', fn: () => { delete ob.objetivos; delete ob.sinObjetivos; abrirObjetivos(id); } });
    ops.push({ id: 'cont', titulo: ob.kind === 'spell' ? 'Contrarrestar' : 'Contrarrestar la habilidad', fn: () => quitarDeLaPila(id) });
    const info = `<div class="chica muted" style="margin-bottom:8px">${tope ? 'En el tope: se resuelve primero' : `Posición ${S.stack.length - i} desde arriba`} · controla ${esc(pname(ob.ctrl))}${ob.isCopy ? ' · es una copia' : ''}</div>
      ${ob.kind !== 'spell' ? `<div class="panel" style="padding:12px"><div class="chica muted">${esc(ob.name.split(' — ')[1] || '')}</div><div>${esc(ob.effect || '')}</div></div>` : ''}`;
    pintarConOpciones(cuerpo, ob.card, ob.name, ops, { arriba: info });
  }, { nueva: true });
}

/* ---------- cementerio y exilio ---------- */
function abrirZona(p, zona) {
  abrirHoja(p === 'you' ? (zona === 'gy' ? 'Tu cementerio' : 'Tu exilio') : `${zona === 'gy' ? 'Cementerio' : 'Exilio'} de ${esc(pname(p))}`, cuerpo => {
    const lista = S[zona][p];
    if (!lista.length) { cuerpo.innerHTML = '<div class="vacio">Vacío.</div>'; return; }
    const gr = zona === 'ex' ? gratisDisponibles(p).map(g => g.n) : [];
    const esGratis = n => { const i = gr.findIndex(x => norm(x) === norm(n)); if (i < 0) return false; gr.splice(i, 1); return true; };
    cuerpo.innerHTML = `${gr.length ? `<p class="chica" style="margin:0 0 6px">Las marcadas «gratis» las puedes lanzar sin pagar su coste de maná hasta el fin del turno ${reglaHTML('118.9')}.</p>` : ''}
      <div class="busca-res">${lista.map((n, i) => { const g = esGratis(n); return `<div class="it ${g ? 'elegida' : ''}">${cartaHTML(cardByName(n), { nombre: n, attrs: `data-carta-nombre="${esc(n)}"` })}
      <div class="nm">${esc(n)}${g ? ' · <b class="oro">gratis</b>' : ''}${zona === 'ex' && estaBocaAbajo(p, n) ? ' · <span class="muted">boca abajo: vuelve a tu mano cuando la ficha deje el campo</span>' : ''}</div>${g ? `<div class="bt"><button class="btn pri" data-gratis="${esc(n)}">Lanzar gratis</button></div>` : ''}${zona === 'gy' && p === 'you' && seLanzaDelCementerio(cardByName(n)) ? `<div class="bt"><button class="btn pri" data-lanza="${esc(n)}">Lanzar ${manaHTML(cardByName(n).mc || '')}</button></div>` : ''}${zona === 'gy' && p === 'you' ? escapesDe(p, cardByName(n)).map((x, k) => `<div class="bt"><button class="btn pri" data-escape="${esc(n)}" data-k="${k}">Escape ${manaHTML(x.coste)}</button></div>`).join('') : ''}${zona === 'gy' && p === 'you' ? habilidadesDeCementerio(cardByName(n)).map((h, k) => `<div class="bt"><button class="btn pri" data-cem="${esc(n)}" data-k="${k}" aria-label="Activar: ${esc(h.coste)}">Activar ${manaHTML(manaDelCoste(h.coste))}</button></div>`).join('') : ''}<div class="bt"><button class="btn sec" data-a="hand" data-i="${i}">A la mano</button><button class="btn sec" data-a="bf" data-i="${i}">Al campo</button></div></div>`; }).join('')}</div>`;
    cuerpo.querySelectorAll('[data-a]').forEach(b => b.onclick = () => { hacer(() => moverDeZona(p, zona, +b.dataset.i, b.dataset.a), { cerrar: false }); repintarHoja(); });
    cuerpo.querySelectorAll('[data-gratis]').forEach(b => b.onclick = () => hacer(() => lanzarGratis(p, b.dataset.gratis)));
    cuerpo.querySelectorAll('[data-lanza]').forEach(b => b.onclick = () => hacer(() => lanzarDelCementerio(p, b.dataset.lanza)));   // Gravecrawler (cementerio.js)
    cuerpo.querySelectorAll('[data-escape]').forEach(b => b.onclick = () => abrirEscape(p, b.dataset.escape, +b.dataset.k));   // tormenta.js
    cuerpo.querySelectorAll('[data-cem]').forEach(b => b.onclick = () => abrirActivarCementerio(p, b.dataset.cem, +b.dataset.k));   // World Breaker (cementerio.js)
  }, { nueva: true });
}

/* ---------- agregar cartas (desde el mazo o desde toda la base) ---------- */
function abrirAgregar(p, { soloMazo = false } = {}) {
  let q = '';
  abrirHoja(`Agregar cartas · ${p === 'you' ? 'Tú' : esc(pname(p))}`, cuerpo => {
    const mz = mazoEnMesa(p);
    cuerpo.innerHTML = `<input type="search" id="agQ" placeholder="${mz ? 'Filtra tu mazo o busca cualquier carta' : 'Busca cualquier carta (nombre en inglés)'}" value="${esc(q)}" autocomplete="off">
      ${mz ? '' : `<p class="chica muted" style="margin:8px 0 0">Consejo: carga tu mazo en <b>Mazos</b> y elige «Usar en la mesa» para tenerlo aquí a mano.</p>`}
      <div id="agRes"></div>`;
    const inp = cuerpo.querySelector('#agQ');
    const pintar = () => {
      q = inp.value.trim();
      const nq = norm(q);
      let h = '';
      if (mz) {
        const deMazo = [...mz.cmd.map(card => ({ qty: 1, card, cmd: true })), ...mz.main].filter(x => !nq || norm(x.card.n).includes(nq));
        h += `<h3>${esc(mz.mazo.nombre)} · ${deMazo.length} carta${deMazo.length === 1 ? '' : 's'}</h3>` + (deMazo.length ? `<div class="busca-res">${deMazo.slice(0, 160).map(itemAgregar).join('')}</div>` : '<div class="vacio">Ninguna carta del mazo coincide.</div>');
      }
      if (!soloMazo && nq.length >= 2) {
        const res = searchCards(q, 36);
        h += `<h3>En toda la base</h3>` + (res.length ? `<div class="busca-res">${res.map(card => itemAgregar({ card })).join('')}</div>` : '<div class="vacio">Sin resultados. Prueba con el nombre en inglés.</div>');
      } else if (!mz) h += '<div class="vacio">Escribe al menos dos letras.</div>';
      cuerpo.querySelector('#agRes').innerHTML = h;
      cuerpo.querySelectorAll('[data-ag]').forEach(b => b.onclick = () => {
        const n = b.dataset.n, dest = b.dataset.ag;
        hacer(() => (dest === 'bf' ? agregarAlCampo(p, n) : agregarAMano(p, n)), { cerrar: false });
        aviso(`${n} → ${dest === 'bf' ? 'campo' : 'mano'}`);
      });
    };
    const itemAgregar = x => `<div class="it">${cartaHTML(x.card, { attrs: `data-carta-nombre="${esc(x.card.n)}"` })}
      <div class="nm">${x.qty > 1 ? `<b>${x.qty}×</b> ` : ''}${esc(x.card.n)}${x.cmd ? ' · comandante' : ''}</div>
      <div class="bt"><button class="btn sec" data-ag="hand" data-n="${esc(x.card.n)}">Mano</button><button class="btn sec" data-ag="bf" data-n="${esc(x.card.n)}">Campo</button></div></div>`;
    inp.oninput = debounce(pintar, 160);
    pintar();
    if (!esMovil()) inp.focus();
  }, { nueva: true });
}

/* =========================================================================
   PARTIDA DE PRUEBA: empezar, mulligan y biblioteca
   ========================================================================= */
function abrirNuevaPartida(idPref) {
  if (!MAZOS.lista.length) { mostrarVista('mazos'); aviso('Primero importa un mazo (sirve la exportación de ManaBox)'); return; }
  let yo = mazoPorId(idPref) ? idPref : mazoPorId(MAZOS.usados.you) ? MAZOS.usados.you : MAZOS.lista[0].id;
  let rival = '', empieza = 'you';
  abrirHoja('Nueva partida', cuerpo => {
    const opcs = sel => MAZOS.lista.map(m => `<option value="${m.id}" ${m.id === sel ? 'selected' : ''}>${esc(m.nombre)} · ${esc((FORMATS[m.formato] || FORMATS.any).n)}</option>`).join('');
    const mz = mazoPorId(yo), F0 = FORMATS[mz.formato] || FORMATS.any;
    cuerpo.innerHTML = `
      <label class="campo-et" for="npYo">Tu mazo</label><select id="npYo">${opcs(yo)}</select>
      <label class="campo-et" for="npRival">Mazo del rival</label>
      <select id="npRival"><option value="">Ninguno: el rival solo lleva sus vidas</option>${opcs(rival)}</select>
      <label class="campo-et">Quién empieza</label>
      <div class="seg" id="npEmp">${[['you', 'Tú'], ['opp', 'El rival'], ['azar', 'Al azar']].map(([k, t]) => `<button data-e="${k}" class="${empieza === k ? 'on' : ''}">${t}</button>`).join('')}</div>
      <p class="chica muted" style="margin-top:12px">${esc(F0.n)}: ${F0.life} vidas${F0.cmd ? ', comandante en la zona de mando' : ''}. Se baraja, cada uno roba 7 y tú decides si haces mulligan.
        ${F0.seats > 2 ? 'En Commander la mesa es de 4: nadie se salta el robo del primer turno (CR 103.8c).' : 'Quien empieza no roba en su primer turno (CR 103.8a).'}
        La mesa actual se reemplaza; «Deshacer» la recupera.</p>
      <div class="fila"><button class="btn pri" id="npEmpezar">Barajar y robar 7</button></div>`;
    cuerpo.querySelector('#npYo').onchange = e => { yo = e.target.value; repintarHoja(); };
    cuerpo.querySelector('#npRival').onchange = e => { rival = e.target.value; };
    cuerpo.querySelectorAll('#npEmp [data-e]').forEach(b => b.onclick = () => { empieza = b.dataset.e; repintarHoja(); });
    cuerpo.querySelector('#npEmpezar').onclick = () => {
      const quienEmpieza = empieza === 'azar' ? (azar(2) ? 'opp' : 'you') : empieza;
      hacer(() => nuevaPartida({ yo, rival: rival || null, empieza: quienEmpieza }));
      mostrarVista('mesa');
      if (empieza === 'azar') aviso(quienEmpieza === 'you' ? 'Al azar: empiezas tú' : 'Al azar: empieza el rival');
      abrirMulligan();
    };
  }, { nueva: true });
}

/** «3 tierras · 1 piedra de maná · 3 hechizos»: para decidir el mulligan de un vistazo. */
function resumenMano(mano) {
  const cs = mano.map(cardByName);
  const tierras = cs.filter(c => c && isType(c, 'land')).length;
  const piedras = cs.filter(c => c && !isType(c, 'land') && habilidadesActivadas(c).some(h => h.tipo === 'mana')).length;
  const otros = mano.length - tierras - piedras;
  return [`${tierras} tierra${tierras === 1 ? '' : 's'}`, piedras ? `${piedras} fuente${piedras === 1 ? '' : 's'} de maná` : '', `${otros} hechizo${otros === 1 ? '' : 's'}`].filter(Boolean).join(' · ');
}
function abrirMulligan() {
  const sel = new Set(), noRevelar = new Set();   // índices de la mano
  abrirHoja('Mano inicial', cuerpo => {
    if (!enMulligan()) { cerrarHoja(); return; }
    const k = cartasAlFondo('you'), mull = S.partida.mull.you, mano = S.hand.you;
    const proximo = (mull + 1) - (mulliganGratis() ? 1 : 0);
    cuerpo.innerHTML = `
      <p class="sub">${mull ? `Mulligan n.º ${mull}. ` : ''}${k ? `Si te quedas, toca <b>${k}</b> carta${k > 1 ? 's' : ''} para ponerla${k > 1 ? 's' : ''} al fondo de la biblioteca.` : 'Si te quedas, juegas con estas 7.'} ${reglaHTML('103.5')}</p>
      <div class="mano-inicial">${mano.map((n, i) => cartaHTML(cardByName(n), { nombre: n, attrs: `data-mi="${i}"`, clases: sel.has(i) ? 'sel' : '', badges: sel.has(i) ? '<span class="bd fi">al fondo</span>' : '' })).join('')}</div>
      <div class="chica muted" style="margin:8px 0">${esc(resumenMano(mano))}</div>
      ${mano.map((n, i) => (efectoRevelada(cardByName(n)) && !sel.has(i) ? `<label class="chica revelar"><input type="checkbox" data-rev="${i}" ${noRevelar.has(i) ? '' : 'checked'}><span>Revelar <b>${esc(n)}</b>: en tu primer mantenimiento miras las 4 de arriba, dejas una arriba y exilias el resto ${reglaHTML('103.6b')}</span></label>` : '')).join('')}
      <div class="fila">
        <button class="btn pri" id="miQuedar" ${sel.size === k ? '' : 'disabled'}>${!k ? 'Quedarme con esta mano' : sel.size === k ? `Quedarme y poner ${k} al fondo` : `Elige ${k - sel.size} más para el fondo`}</button>
        <button class="btn sec" id="miMull" ${puedeMulligan('you') ? '' : 'disabled'}>Mulligan${puedeMulligan('you') ? ` (quedarías con ${7 - proximo})` : ''}</button>
      </div>
      <p class="chica muted">${mulliganGratis() ? 'En multijugador el primer mulligan es gratis (CR 103.5c).' : 'Cada mulligan te deja con una carta menos al quedarte.'} Toca una carta para ${k ? 'marcarla' : 'ver sus reglas'}.</p>`;
    cuerpo.querySelectorAll('[data-mi]').forEach(b => b.onclick = e => {
      e.stopPropagation();
      const i = +b.dataset.mi;
      if (!k) { abrirFicha(cardByName(mano[i])); return; }
      if (sel.has(i)) sel.delete(i); else if (sel.size < k) sel.add(i); else aviso(`Ya elegiste ${k}: toca una marcada para cambiarla`);
      repintarHoja();
    });
    cuerpo.querySelectorAll('[data-rev]').forEach(b => b.onchange = () => { const i = +b.dataset.rev; if (b.checked) noRevelar.delete(i); else noRevelar.add(i); });
    const revelar = () => mano.filter((n, i) => efectoRevelada(cardByName(n)) && !sel.has(i) && !noRevelar.has(i));
    cuerpo.querySelector('#miQuedar').onclick = () => { hacer(() => quedarseConMano('you', [...sel], { revelar: revelar() })); if (!esMovil()) aviso('¡A jugar! Toca tus tierras para sacar maná'); };
    cuerpo.querySelector('#miMull').onclick = () => { sel.clear(); noRevelar.clear(); hacer(() => tomarMulligan('you'), { cerrar: false }); repintarHoja(); };
  }, { nueva: true });
}

function abrirBiblioteca(p) {
  let n = 1;
  abrirHoja(`Biblioteca · ${p === 'you' ? 'tuya' : esc(pname(p))}`, cuerpo => {
    const L = S.lib[p].length;
    n = Math.max(1, Math.min(n, L || 1));
    const ops = [
      ['bRobar', `Robar ${n}`, 'Por un efecto. El robo del turno es automático (CR 504.1).', true],
      ['bMirar', `Mirar las ${n} de arriba`, 'Adivinar, vigilar o reordenar: decides dónde va cada una'],
      ['bMoler', `Mandar ${n} de arriba al cementerio`, 'Moler (CR 701.17a)'],
      ['bExil', `Exiliar ${n} de arriba`, ''],
      ['bBuscar', 'Buscar una carta', 'Mira toda la biblioteca, elige y baraja (CR 701.23a)'],
      ['bBarajar', 'Barajar', 'Orden al azar (CR 701.24a)'],
    ];
    cuerpo.innerHTML = `<p class="sub chica">${L} carta${L === 1 ? '' : 's'}, boca abajo y en orden al azar. Solo se mira o se reordena cuando una carta lo dice ${reglaHTML('401.2')}.</p>
      <div class="fila"><span class="chica">Cuántas</span>
        <span class="vida"><button data-n="-1" aria-label="Una menos">−</button><input type="number" inputmode="numeric" id="bN" value="${n}" min="1" max="${L}" aria-label="Cuántas cartas"><button data-n="1" aria-label="Una más">+</button></span></div>
      <div class="opciones">${ops.map(([id, t, sub, pri]) => opcionHTML(id, esc(t), { sub: esc(sub), pri })).join('')}</div>`;
    cuerpo.querySelectorAll('[data-n]').forEach(b => b.onclick = () => { n += +b.dataset.n; repintarHoja(); });
    cuerpo.querySelector('#bN').onchange = e => { n = +e.target.value || 1; repintarHoja(); };
    const accion = {
      bRobar: () => hacer(() => robar(p, n)),
      bMirar: () => abrirMirar(p, n),
      bMoler: () => hacer(() => arribaA(p, n, 'gy')),
      bExil: () => hacer(() => arribaA(p, n, 'ex')),
      bBuscar: () => abrirBuscar(p),
      bBarajar: () => hacer(() => barajarBiblioteca(p)),
    };
    cuerpo.querySelectorAll('[data-op]').forEach(b => b.onclick = () => accion[b.dataset.op]());
  }, { nueva: true });
}

const ETQ_DESTINO = { arriba: 'Arriba', fondo: 'Fondo', hand: 'Mano', gy: 'Cementerio', ex: 'Exilio' };
const DESTINOS_COMO = { mirar: ['arriba', 'fondo', 'hand', 'gy', 'ex'], adivinar: ['arriba', 'fondo'], vigilar: ['arriba', 'gy'] };
function abrirMirar(p, n, { como: comoInicial = 'mirar', fijo = false, titulo = '', listo = null } = {}) {
  const lista = S.lib[p].slice(0, n).map(nombre => ({ nombre, destino: 'arriba' }));
  let como = comoInicial;
  abrirHoja(titulo || `Las ${lista.length} de arriba`, cuerpo => {
    cuerpo.innerHTML = `
      <div class="seg" id="mrComo" ${fijo ? 'hidden' : ''}>${[['mirar', 'Mirar'], ['adivinar', 'Adivinar'], ['vigilar', 'Vigilar']].map(([k, t]) => `<button data-c="${k}" class="${como === k ? 'on' : ''}">${t}</button>`).join('')}</div>
      <p class="chica muted">${{ mirar: 'Elige dónde va cada una.', adivinar: `Adivinar: cada una arriba o al fondo ${reglaHTML('701.22a')}.`, vigilar: `Vigilar: cada una arriba o al cementerio ${reglaHTML('701.25a')}.` }[como]}
        Las que quedan arriba van en este orden (la 1 queda primera); usa ↑ ↓ para cambiarlo.</p>
      <div class="mirar">${lista.map((x, i) => `<div class="mr-it">${cartaHTML(cardByName(x.nombre), { nombre: x.nombre, attrs: `data-carta-nombre="${esc(x.nombre)}"` })}
        <div class="mr-d"><div class="nm"><b>${i + 1}.</b> ${esc(x.nombre)}</div>
          <div class="mr-bt">${DESTINOS_COMO[como].map(d => `<button class="btn chico ${x.destino === d ? 'pri' : 'sec'}" data-d="${d}" data-i="${i}">${ETQ_DESTINO[d]}</button>`).join('')}</div>
          <div class="mr-bt"><button class="btn sec chico" data-mv="-1" data-i="${i}" ${i ? '' : 'disabled'} aria-label="Subir">↑</button><button class="btn sec chico" data-mv="1" data-i="${i}" ${i < lista.length - 1 ? '' : 'disabled'} aria-label="Bajar">↓</button></div>
        </div></div>`).join('')}</div>
      <div class="fila"><button class="btn pri" id="mrListo">Listo</button></div>`;
    cuerpo.querySelectorAll('#mrComo [data-c]').forEach(b => b.onclick = () => {
      como = b.dataset.c;
      for (const x of lista) if (!DESTINOS_COMO[como].includes(x.destino)) x.destino = 'arriba';
      repintarHoja();
    });
    cuerpo.querySelectorAll('[data-d]').forEach(b => b.onclick = () => { lista[+b.dataset.i].destino = b.dataset.d; repintarHoja(); });
    cuerpo.querySelectorAll('[data-mv]').forEach(b => b.onclick = () => {
      const i = +b.dataset.i, j = i + +b.dataset.mv;
      [lista[i], lista[j]] = [lista[j], lista[i]]; repintarHoja();
    });
    cuerpo.querySelector('#mrListo').onclick = () => { HOJA.pila = []; hacer(() => (listo ? listo(lista) : decidirArriba(p, lista, como))); };
  }, { nueva: !!listo });
}
function abrirBuscar(p) {
  let q = '', destino = 'hand';
  abrirHoja('Buscar en la biblioteca', cuerpo => {
    cuerpo.innerHTML = `<input type="search" id="bsQ" placeholder="Filtra por nombre o tipo (ej.: land, Eldrazi)" value="${esc(q)}" autocomplete="off">
      <label class="campo-et">Llevarla a</label>
      <div class="seg" id="bsDest">${[['hand', 'Mano'], ['bf', 'Campo'], ['bfg', 'Campo girada'], ['arriba', 'Arriba'], ['gy', 'Cementerio']].map(([k, t]) => `<button data-dst="${k}" class="${destino === k ? 'on' : ''}">${t}</button>`).join('')}</div>
      <p class="chica muted">Después se baraja el resto ${reglaHTML('701.24b')}. Si la carta pide algo que no hay, puedes no encontrar nada ${reglaHTML('701.23b')}.</p>
      <div id="bsRes"></div>
      <div class="fila"><button class="btn sec" id="bsNada">No encontré nada: solo barajar</button></div>`;
    const inp = cuerpo.querySelector('#bsQ');
    const pintar = () => {
      q = inp.value.trim();
      const nq = norm(q);
      const cuenta = new Map();
      for (const n of S.lib[p]) cuenta.set(n, (cuenta.get(n) || 0) + 1);
      const res = [...cuenta].map(([n, k]) => ({ n, k, c: cardByName(n) }))
        .filter(x => !nq || norm(x.n).includes(nq) || norm(x.c ? x.c.tl || '' : '').includes(nq))
        .sort((a, b) => a.n.localeCompare(b.n));
      cuerpo.querySelector('#bsRes').innerHTML = res.length ? `<div class="busca-res">${res.map(x => `<div class="it">${cartaHTML(x.c, { nombre: x.n, attrs: `data-carta-nombre="${esc(x.n)}"` })}
        <div class="nm">${x.k > 1 ? `<b>${x.k}×</b> ` : ''}${esc(x.n)}</div><div class="bt"><button class="btn pri" data-elige="${esc(x.n)}">Elegir</button></div></div>`).join('')}</div>`
        : '<div class="vacio">Ninguna carta de la biblioteca coincide.</div>';
      cuerpo.querySelectorAll('[data-elige]').forEach(b => b.onclick = () => { HOJA.pila = []; hacer(() => buscarEnBiblioteca(p, S.lib[p].indexOf(b.dataset.elige), destino)); });
    };
    cuerpo.querySelectorAll('#bsDest [data-dst]').forEach(b => b.onclick = () => { destino = b.dataset.dst; repintarHoja(); });
    cuerpo.querySelector('#bsNada').onclick = () => { HOJA.pila = []; hacer(() => barajarBiblioteca(p)); };
    inp.oninput = debounce(pintar, 160);
    pintar();
  }, { nueva: false });
}

/* ---------- alguien responde ---------- */
function abrirResponder() {
  abrirHoja('¿Quién quiere responder?', cuerpo => {
    cuerpo.innerHTML = `<p class="sub chica">Quien responde recibe la prioridad. Lo que haga irá encima en la pila y se resolverá antes (CR 608.1). Después usa su mano o sus permanentes como siempre.</p>
      <div class="opciones">${seatList().map(s => opcionHTML('r' + s, esc(pname(s)), { sub: s === S.priority ? 'Tiene la prioridad ahora' : '' })).join('')}</div>`;
    cuerpo.querySelectorAll('[data-op]').forEach(b => b.onclick = () => hacer(() => {
      const w = b.dataset.op.slice(1);
      S.priority = (w === 'you' || w === 'opp') ? w : 'opp'; S.passes = 0;
      push(`${pname(w)} quiere responder: recibe la prioridad`, 'note', [
        F('note', 'Al responder, la ronda de pases vuelve a empezar', '117.4', 'Cualquier objeto nuevo en la pila obliga a que todos vuelvan a pasar en sucesión.'),
        F('note', 'Su respuesta irá encima en la pila y se resolverá antes', '608.1'),
      ]);
    }));
  }, { nueva: true });
}

/* ---------- ficha de carta: texto, legalidad y rulings ---------- */
function abrirFicha(c, { nueva = false } = {}) {
  abrirHoja(`${esc(c.n)} ${manaHTML(c.mc)}`, cuerpo => {
    const FMT = { standard: 'Estándar', pioneer: 'Pioneer', modern: 'Modern', legacy: 'Legacy', vintage: 'Vintage', commander: 'Commander', pauper: 'Pauper', brawl: 'Brawl' };
    const src = imgURL(c, 'normal');
    const rulingsHTML = () => {
      if (!DB.rulingsListos) return '<div class="vacio">Cargando los rulings oficiales…</div>';
      const rl = DB.rulings[c.o] || [];
      return rl.length ? rl.map(r => `<div class="ruling"><div class="d">${esc(r[0])}</div>${esc(r[1])}</div>`).join('') : '<div class="vacio">Esta carta no tiene rulings publicados.</div>';
    };
    cuerpo.innerHTML = `<div class="ficha"><div>${src ? `<img class="img" src="${src}" alt="" onerror="this.classList.add('sinimg')">` : ''}</div>
      <div><div class="tl">${esc(c.tl || '')}</div><div class="texto">${esc(fullText(c))}</div>${ptOf(c) ? `<div class="pt">${esc(ptOf(c))}</div>` : ''}
      <h3>Legalidad</h3><div class="legal">${Object.keys(FMT).map(f => `<span class="chip ${(c.lg || []).includes(f) ? 'si' : 'no'}">${FMT[f]}</span>`).join('')}</div>
      ${keywordNotes(c).replace(/<span class="rref" data-rule="([^"]+)">[^<]*<\/span>/g, (_, r) => reglaHTML(r)).replace(/<h3>/, '<h3>')}
      <h3>Rulings oficiales</h3><div id="fRulings">${rulingsHTML()}</div></div></div>`;
    if (!DB.rulingsListos) cargarRulings().then(() => { const b = cuerpo.querySelector('#fRulings'); if (b) b.innerHTML = rulingsHTML(); })
      .catch(() => { const b = cuerpo.querySelector('#fRulings'); if (b) b.innerHTML = '<div class="vacio">No se pudieron descargar los rulings (¿sin conexión?).</div>'; });
  }, { nueva });
}

/* ---------- una regla del reglamento ---------- */
function abrirRegla(n) {
  const r = DB.ruleByN.get(n) || DB.ruleByN.get(n.replace(/[a-z]$/, '')) || DB.ruleByN.get(n.split('.')[0] + '.');
  const nueva = $('#hoja').hidden;
  abrirHoja(`Regla ${esc(n)}`, cuerpo => {
    if (!r) { cuerpo.innerHTML = `<div class="vacio">No encontré la regla ${esc(n)}.</div>`; return; }
    const base = r.n.replace(/\.$/, '');
    const hijas = DB.rules.filter(x => x.n !== r.n && x.n.startsWith(base) && /^[a-z]$/.test(x.n.slice(base.length))).slice(0, 14);
    const padre = /[a-z]$/.test(r.n) ? DB.ruleByN.get(r.n.slice(0, -1)) : null;
    cuerpo.innerHTML = (padre ? ruleHTML(padre) : '') + ruleHTML(r).replace('class="rule"', 'class="rule hi"') + hijas.map(x => ruleHTML(x)).join('') +
      `<div class="fila"><button class="btn sec" id="enReglamento">Abrir en el reglamento completo</button></div>
       <p class="chica muted">Comprehensive Rules vigentes al ${esc(DB.crVersion || '')}. El texto oficial está en inglés.</p>`;
    cuerpo.querySelector('#enReglamento').onclick = () => { cerrarHoja(); irARegla(r.n.replace(/\.$/, '')); };
  }, { nueva });
}

/* ---------- partida: formato, mesa, ejemplo, reinicio, exportar ---------- */
function abrirPartida() {
  let confirmar = false;
  abrirHoja('Partida', cuerpo => {
    const f = fmt();
    cuerpo.innerHTML = `
      <div class="fila">
        <div><label class="campo-et" for="pFmt">Formato</label><select id="pFmt">${Object.entries(FORMATS).map(([k, x]) => `<option value="${k}" ${k === S.fmt ? 'selected' : ''}>${esc(x.n)}</option>`).join('')}</select></div>
        <div><label class="campo-et" for="pSeats">Jugadores</label><select id="pSeats">${[2, 3, 4].map(n => `<option ${n === S.seats ? 'selected' : ''}>${n}</option>`).join('')}</select></div>
      </div>
      ${f.rules.length ? `<div style="margin:6px 0 10px">${f.rules.map(([r, d]) => `<div class="find note"><span class="s">·</span>${esc(d)} ${reglaHTML(r)}</div>`).join('')}</div>` : ''}
      ${S.seats > 2 ? `<h3>Vidas de los demás oponentes</h3><div class="fila">${seatList().slice(2).map(s => `<label class="chica">${esc(pname(s))} <input type="number" data-vo="${s}" value="${S.life[s]}" style="width:80px"></label>`).join('')}</div>` : ''}
      ${f.cmd ? `<h3>Commander</h3>
        <div class="fila"><div class="crece"><label class="campo-et" for="pCmdYou">Tu comandante</label><input id="pCmdYou" value="${esc(S.commander.you)}" placeholder="Nombre en inglés"></div>
        <div class="crece"><label class="campo-et" for="pCmdOpp">Comandante del oponente</label><input id="pCmdOpp" value="${esc(S.commander.opp)}" placeholder="Nombre en inglés"></div></div>
        <div class="chica muted">Daño de combate de tu comandante a cada oponente (21 hace perder, CR 903.10a):</div>
        <div class="fila">${seatList().slice(1).map(s => `<label class="chica">${esc(pname(s))} <input type="number" data-cd="${s}" value="${S.cmdDmg[s]}" style="width:80px"> /21</label>`).join('')}</div>` : ''}
      <h3>Opciones</h3>
      <label class="fila chica"><input type="checkbox" id="pTrig" style="width:20px;height:20px" ${S.autoTriggers ? 'checked' : ''}> Detectar disparos automáticamente al lanzar, entrar, atacar y cambiar de paso</label>
      <label class="fila chica"><input type="checkbox" id="pAgr" style="width:20px;height:20px" ${S.grouped ? 'checked' : ''}> Juntar permanentes iguales en una sola carta con su número (×7)</label>
      <h3>Acciones</h3>
      <div class="fila">
        <button class="btn pri" id="pNueva">Nueva partida con un mazo</button>
        <button class="btn" id="pSBA">Comprobar acciones basadas en estado</button>
        <button class="btn" id="pEjemplo">Cargar el ejemplo de Ulalek</button>
        <button class="btn" id="pExport">Copiar el escenario en texto</button>
        <button class="btn peligro" id="pReset">${confirmar ? 'Toca otra vez para vaciar la mesa' : 'Empezar de cero'}</button>
      </div>
      <textarea id="pExportTxt" rows="8" hidden></textarea>
      <p class="chica muted">«Copiar el escenario» arma un resumen en texto para pegarlo en una conversación con Claude y pedir una segunda opinión sobre la línea de juego.</p>`;
    cuerpo.querySelector('#pFmt').onchange = e => { hacer(() => applyFormat(e.target.value), { cerrar: false }); repintarHoja(); };
    cuerpo.querySelector('#pSeats').onchange = e => { hacer(() => { S.seats = +e.target.value; push(`Mesa de ${S.seats} jugadores`, 'note', [F('note', `Ahora hacen falta ${passesNeeded()} pases consecutivos para resolver`, '117.4', 'Todos los jugadores deben pasar la prioridad en sucesión.')]); }, { cerrar: false }); repintarHoja(); };
    cuerpo.querySelectorAll('[data-vo]').forEach(i => i.onchange = () => hacer(() => corregirVida(i.dataset.vo, +i.value || 0), { cerrar: false }));
    cuerpo.querySelectorAll('[data-cd]').forEach(i => i.onchange = () => hacer(() => { S.cmdDmg[i.dataset.cd] = +i.value || 0; }, { cerrar: false }));
    const cmdIn = (id, p) => { const i = cuerpo.querySelector(id); if (i) i.onchange = () => { const c = cardByName(i.value.trim()); hacer(() => { S.commander[p] = c ? c.n : i.value.trim(); }, { cerrar: false }); if (!c && i.value.trim()) aviso('No encuentro esa carta: revisa el nombre en inglés', 'err'); }; };
    cmdIn('#pCmdYou', 'you'); cmdIn('#pCmdOpp', 'opp');
    cuerpo.querySelector('#pTrig').onchange = e => { S.autoTriggers = e.target.checked; guardarMesa(); };
    cuerpo.querySelector('#pAgr').onchange = e => { S.grouped = e.target.checked; renderAll(); };
    cuerpo.querySelector('#pSBA').onclick = () => hacer(() => actSBA());
    cuerpo.querySelector('#pNueva').onclick = () => abrirNuevaPartida(MAZOS.usados.you);
    cuerpo.querySelector('#pEjemplo').onclick = () => { cerrarHoja(); cargarEjemplo('ulalek'); };
    cuerpo.querySelector('#pExport').onclick = () => {
      const txt = escenarioEnTexto();
      const ta = cuerpo.querySelector('#pExportTxt');
      ta.value = txt; ta.hidden = false; ta.select();
      try { navigator.clipboard.writeText(txt).then(() => aviso('Escenario copiado'), () => aviso('Cópialo desde el cuadro de texto')); } catch (e) { aviso('Cópialo desde el cuadro de texto'); }
    };
    cuerpo.querySelector('#pReset').onclick = () => {
      if (!confirmar) { confirmar = true; repintarHoja(); return; }
      hacer(() => mesaNueva()); aviso('Mesa vacía. «Deshacer» la recupera.');
    };
  }, { nueva: true });
}
$('#btnPartida').onclick = () => abrirPartida();

function escenarioEnTexto() {
  const L = ['# Escenario de MTG para revisar', `Formato: ${fmt().n} · mesa de ${S.seats} jugadores`];
  if (fmt().cmd) L.push(`Comandante: ${S.commander.you || '(sin designar)'} · lanzado ${S.cmdCast.you} vez/veces (impuesto +{${S.cmdCast.you * 2}})`);
  L.push(`Turno ${S.turn} · jugador activo: ${pname(S.active)} · paso: ${step().n} (CR ${step().r})`);
  L.push(`Vidas — ${seatList().map(s => pname(s) + ': ' + S.life[s]).join(' / ')}`);
  for (const p of ['you', 'opp']) {
    L.push(`\n## ${pname(p)}`, `Maná en reserva: ${reservaCompleta(p) || '(nada)'}`);
    const agg = new Map();
    for (const q of S.bf[p]) {
      const k = q.name + (q.token ? ' (ficha)' : '');
      if (!agg.has(k)) agg.set(k, { n: 0, tap: 0, sick: 0, att: 0 });
      const a = agg.get(k); a.n++; if (q.tapped) a.tap++; if (q.sick) a.sick++; if (q.attacking) a.att++;
    }
    L.push(`Campo de batalla: ${[...agg].map(([k, a]) => `${a.n > 1 ? a.n + '× ' : ''}${k}${a.tap ? ` [${a.tap} girado${a.tap > 1 ? 's' : ''}]` : ''}${a.sick ? ` [${a.sick} con mareo]` : ''}${a.att ? ` [${a.att} atacando]` : ''}`).join(', ') || '(vacío)'}`);
    L.push(`Mano: ${S.hand[p].join(', ') || '(vacía)'}`, `Cementerio: ${S.gy[p].join(', ') || '(vacío)'}`, `Exilio: ${S.ex[p].join(', ') || '(vacío)'}`);
  }
  if (S.stack.length) { L.push('\n## Pila (de arriba hacia abajo)'); [...S.stack].reverse().forEach((o, i) => L.push(`${i + 1}. ${o.name}${o.isCopy ? ' [COPIA]' : ''}${o.kind === 'trigger' ? ' [disparo]' : ''} — ${pname(o.ctrl)}${o.targets ? ' → ' + o.targets : ''}${o.optional ? ` (opcional ${o.cost || ''}: ${o.pay ? 'paga' : 'no paga'})` : ''}`)); }
  L.push('\n## Secuencia registrada');
  S.log.forEach(e => {
    L.push(`${e.n}. [${e.phase}] ${e.text} — ${{ err: 'ILEGAL', warn: 'DUDOSO', note: 'legal', ok: 'legal' }[e.lvl]}`);
    e.findings.filter(f => f.lvl === 'err' || f.lvl === 'warn').forEach(f => L.push(`   · ${f.msg}${f.rule ? ' (CR ' + f.rule + ')' : ''}`));
  });
  const mz = mazoEnMesa('you');
  if (mz) L.push(`\n## Mazo: ${mz.mazo.nombre}\n${[...mz.cmd.map(c => '1 ' + c.n + ' (comandante)'), ...mz.main.map(x => x.qty + ' ' + x.card.n)].join('\n')}`);
  L.push('\n---\nPregunta: ¿la secuencia es correcta y había una línea de juego mejor?');
  return L.join('\n');
}

/* =========================================================================
   MAZOS
   ========================================================================= */
let MAZO_VISTO = null, BORRAR_PEND = null;
function portadaDe(m) {
  const leido = leerMazo(m.texto);
  const c = leido.cmd[0] || (leido.main.find(x => !isType(x.card, 'land')) || leido.main[0] || {}).card;
  return { leido, art: c ? imgURL(c, 'art_crop') : '' };
}
function renderMazos() {
  const box = $('#listaMazos');
  if (!MAZOS.lista.length) box.innerHTML = '<div class="panel"><p>Todavía no tienes mazos guardados. Importa uno a la derecha.</p></div>';
  else box.innerHTML = MAZOS.lista.map(m => {
    const { leido, art } = portadaDe(m);
    const total = leido.main.reduce((s, x) => s + x.qty, 0) + leido.cmd.length;
    const usa = ['you', 'opp'].filter(p => MAZOS.usados[p] === m.id).map(p => (p === 'you' ? 'Lo usas tú' : 'Lo usa el rival'));
    return `<div class="mazo ${MAZO_VISTO === m.id ? 'sel' : ''}">
      <span class="port" ${art ? `style="background-image:url('${art}')"` : ''}></span>
      <div><div class="mn">${esc(m.nombre)}</div>
        <div class="md">${esc((FORMATS[m.formato] || FORMATS.any).n)} · ${total} cartas${leido.cmd.length ? ' · ' + esc(leido.cmd.map(c => c.n).join(' + ')) : ''}${leido.bad.length ? ` · <span style="color:var(--warn)">${leido.bad.length} sin reconocer</span>` : ''}</div>
        ${usa.length ? `<div class="usa">${usa.join(' · ')}</div>` : ''}
        <div class="fila">
          <button class="btn pri chico" data-jugar="${m.id}">Jugar una partida</button>
          <button class="btn sec chico" data-usar="you" data-id="${m.id}">Usar en la mesa</button>
          <button class="btn sec chico" data-usar="opp" data-id="${m.id}">Dárselo al rival</button>
          <button class="btn sec chico" data-ver="${m.id}">Ver análisis</button>
          <button class="btn sec chico peligro" data-borrar="${m.id}">${BORRAR_PEND === m.id ? '¿Seguro? Toca otra vez' : 'Borrar'}</button>
        </div></div></div>`;
  }).join('');
  box.querySelectorAll('[data-usar]').forEach(b => b.onclick = () => usarMazo(b.dataset.usar, b.dataset.id));
  box.querySelectorAll('[data-jugar]').forEach(b => b.onclick = () => abrirNuevaPartida(b.dataset.jugar));
  box.querySelectorAll('[data-ver]').forEach(b => b.onclick = () => { MAZO_VISTO = b.dataset.ver; renderMazos(); $('#detalleMazo').scrollIntoView({ behavior: 'smooth' }); });
  box.querySelectorAll('[data-borrar]').forEach(b => b.onclick = () => {
    const id = b.dataset.borrar;
    if (BORRAR_PEND !== id) { BORRAR_PEND = id; return renderMazos(); }
    MAZOS.lista = MAZOS.lista.filter(x => x.id !== id);
    for (const p of ['you', 'opp']) if (MAZOS.usados[p] === id) MAZOS.usados[p] = null;
    if (MAZO_VISTO === id) MAZO_VISTO = null;
    BORRAR_PEND = null; guardarMazos(); renderMazos(); renderAll();
  });
  renderDetalleMazo();
}
function usarMazo(p, id) {
  const m = mazoPorId(id); if (!m) return;
  MAZOS.usados[p] = id; guardarMazos();
  const leido = leerMazo(m.texto);
  hacer(() => {
    if (p === 'you' && FORMATS[m.formato] && m.formato !== 'any' && m.formato !== S.fmt) applyFormat(m.formato);
    if (leido.cmd[0]) S.commander[p] = leido.cmd[0].n;
    push(`${pname(p)} usa el mazo «${m.nombre}»`, 'note', [F('note', 'Sus cartas aparecen primero en «+ Carta»', null, leido.cmd[0] && fmt().cmd ? `${leido.cmd[0].n} queda en la zona de mando.` : '')]);
  }, { cerrar: false });
  renderMazos();
  aviso(p === 'you' ? `Usas «${m.nombre}». Ve a la mesa y toca «+ Carta».` : `El rival usa «${m.nombre}»`);
}
function renderDetalleMazo() {
  const box = $('#detalleMazo');
  const m = mazoPorId(MAZO_VISTO);
  if (!m) { box.innerHTML = ''; return; }
  const leido = leerMazo(m.texto);
  const a = analizarMazo(leido, m.formato);
  const max = Math.max(1, ...Object.values(a.curva));
  const probl = a.problemas.length + a.ilegales.length;
  box.innerHTML = `<div class="panel" style="margin-top:20px">
    <div class="fila" style="justify-content:space-between;margin-top:0"><h2 style="margin:0">${esc(m.nombre)}</h2>
      <select id="dmFmt">${Object.entries(FORMATS).map(([k, x]) => `<option value="${k}" ${k === m.formato ? 'selected' : ''}>${esc(x.n)}</option>`).join('')}</select></div>
    <div class="stats">
      <div class="stat"><div class="v">${a.total}</div><div class="l">Cartas</div></div>
      <div class="stat"><div class="v">${a.lands}</div><div class="l">Tierras</div></div>
      <div class="stat"><div class="v">${a.avg.toFixed(2)}</div><div class="l">Coste medio (sin tierras)</div></div>
      <div class="stat"><div class="v">${a.ci.map(c => `<span class="pip ${c}">${c}</span>`).join('') || '—'}</div><div class="l">Identidad de color</div></div>
      <div class="stat"><div class="v" style="color:${probl ? 'var(--err)' : 'var(--ok)'}">${m.formato === 'any' ? '—' : probl || '✓'}</div><div class="l">${m.formato === 'any' ? 'Sin formato' : 'Problemas'}</div></div>
    </div>
    ${a.problemas.map(([t, r]) => `<div class="find err"><span class="s">✕</span>${esc(t)} ${reglaHTML(r)}</div>`).join('')}
    ${a.ilegales.length ? `<div class="find err"><span class="s">✕</span>No legales en ${esc(a.F0.n)}: ${esc(a.ilegales.map(c => c.n).join(', '))}</div>` : ''}
    ${!probl && m.formato !== 'any' ? `<div class="find ok"><span class="s">✓</span>Construcción válida para ${esc(a.F0.n)}</div>` : ''}
    ${leido.bad.length ? `<div class="find warn"><span class="s">!</span>No reconocidas: ${esc(leido.bad.map(b => b.name).join(' · '))}<span class="why">Revisa que el nombre esté en inglés tal como en la carta.</span></div>` : ''}
    ${htmlCombosDeMazo(leido, m.formato)}
    ${htmlCobertura(leido)}
    <h3>Curva de maná (sin tierras)</h3>
    <div class="curva">${Object.keys(a.curva).map(k => `<div class="b"><em>${a.curva[k] || ''}</em><i style="height:${(a.curva[k] / max) * 100}%"></i><b>${k == 7 ? '7+' : k}</b></div>`).join('')}</div>
    <h3>Lista · toca una carta para ver sus reglas</h3>
    <div class="lista-mazo">${[...leido.cmd.map(card => ({ qty: 1, card, cmd: true })), ...leido.main].map(x => `<div data-carta-nombre="${esc(x.card.n)}"><b>${x.qty}</b><span>${esc(x.card.n)}${x.cmd ? ' <span class="chip">comandante</span>' : ''}</span>${manaHTML(x.card.mc)}</div>`).join('')}</div>
    ${leido.side.length ? `<h3>Banquillo</h3><div class="lista-mazo">${leido.side.map(x => `<div data-carta-nombre="${esc(x.card.n)}"><b>${x.qty}</b><span>${esc(x.card.n)}</span>${manaHTML(x.card.mc)}</div>`).join('')}</div>` : ''}
  </div>`;
  box.querySelector('#dmFmt').onchange = e => { m.formato = e.target.value; guardarMazos(); renderMazos(); };
  box.querySelector('#verCombosMazo').onclick = () => verCombosDeMazo(m.id);   // vista-combos.js
  const bc = box.querySelector('#verCobertura'); if (bc) bc.onclick = () => abrirCobertura(m.id);
}
/* ---------- qué entiende Playmat de un mazo (cobertura.js) ---------- */
const COB_ICONO = { si: '✓', parcial: '◐', no: '✋' };
const COB_TIPO = { disparo: 'Disparada', activada: 'Activada', hechizo: 'Al resolverse', 'estática': 'Estática', clave: 'Palabra clave' };
function htmlCobertura(leido) {
  const r = coberturaMazo(leido);
  if (!r.total) return '';
  const pc = n => `${(n / r.total) * 100}%`;
  return `<h3>Qué entiende Playmat</h3>
    <div class="cob-barra" role="img" aria-label="${r.si} solas, ${r.parcial} a medias, ${r.no} a mano"><i class="si" style="width:${pc(r.si)}"></i><i class="parcial" style="width:${pc(r.parcial)}"></i><i class="no" style="width:${pc(r.no)}"></i></div>
    <div class="cob-ley"><span><b>${r.si}</b> lo hace solo</span><span><b>${r.parcial}</b> a medias</span><span><b>${r.no}</b> a mano</span><span class="muted">de ${r.total} habilidades</span></div>
    <p class="chica muted" style="margin:6px 0 0">Lo que no hace solo te lo avisa en la bitácora cuando pasa, para que lo hagas en la mesa.</p>
    <div class="fila" style="margin-top:8px"><button class="btn sec chico" id="verCobertura">Ver carta por carta</button></div>`;
}
function abrirCobertura(id) {
  const m = mazoPorId(id); if (!m) return;
  let todo = false;
  abrirHoja(`Qué entiende Playmat · ${esc(m.nombre)}`, cuerpo => {
    const r = coberturaMazo(leerMazo(m.texto));
    const cartas = r.cartas.filter(c => todo || c.habs.some(h => h.estado !== 'si'));
    cuerpo.innerHTML = `<p class="chica" style="margin:0 0 8px">${COB_ICONO.si} lo hace solo · ${COB_ICONO.parcial} a medias · ${COB_ICONO.no} a mano. Las habilidades van en inglés, como en la carta. Toca el nombre para ver la carta.</p>
      <label class="chica"><input type="checkbox" id="cobTodo" ${todo ? 'checked' : ''}> Mostrar también lo que hace solo</label>
      ${cartas.map(c => `<div class="cob-carta"><div class="cob-nom" data-carta-nombre="${esc(c.card.n)}">${esc(c.card.n)}</div>
        ${c.habs.filter(h => todo || h.estado !== 'si').map(h => `<div class="cob-fila ${h.estado}"><span class="ic" aria-label="${{ si: 'lo hace solo', parcial: 'a medias', no: 'a mano' }[h.estado]}">${COB_ICONO[h.estado]}</span>
          <div><div><span class="chip">${COB_TIPO[h.tipo] || h.tipo}</span> ${esc(h.texto.length > 160 ? h.texto.slice(0, 158) + '…' : h.texto)}</div>${h.motivo ? `<div class="chica muted">${esc(h.motivo)}</div>` : ''}</div></div>`).join('')}</div>`).join('') || '<div class="vacio">Playmat hace solo todas las habilidades de este mazo.</div>'}`;
    cuerpo.querySelector('#cobTodo').onchange = e => { todo = e.target.checked; repintarHoja(); };
  }, { nueva: true });
}
function vistaPreviaImport() {
  const t = $('#mzTexto').value;
  if (!t.trim()) { $('#mzVista').innerHTML = ''; return; }
  const m = leerMazo(t);
  const total = m.main.reduce((s, x) => s + x.qty, 0) + m.cmd.length;
  $('#mzVista').innerHTML = `<div class="find ${m.bad.length ? 'warn' : 'ok'}"><span class="s">${m.bad.length ? '!' : '✓'}</span>
    Reconozco ${total} carta${total === 1 ? '' : 's'}${m.cmd.length ? ` · comandante: <b>${esc(m.cmd.map(c => c.n).join(' + '))}</b>` : ''}${m.side.length ? ` · banquillo: ${m.side.reduce((s, x) => s + x.qty, 0)}` : ''} · leído como ${m.formato === 'csv' ? 'CSV' : 'texto'}
    ${m.bad.length ? `<span class="why">No reconozco: ${esc(m.bad.slice(0, 12).map(b => b.name).join(' · '))}${m.bad.length > 12 ? '…' : ''}</span>` : ''}</div>
    ${!m.cmd.length && total >= 95 ? '<div class="find note"><span class="s">i</span>Parece Commander pero no veo el comandante. Si tu lista no lo marca, escríbelo al principio bajo una línea «Commander».</div>' : ''}`;
}
$('#mzTexto').addEventListener('input', debounce(vistaPreviaImport, 250));
$('#mzArchivo').onchange = async e => {
  const f = e.target.files[0]; if (!f) return;
  $('#mzTexto').value = await f.text();
  $('#mzArchivoNom').textContent = f.name;
  if (!$('#mzNombre').value) $('#mzNombre').value = f.name.replace(/\.(txt|csv|dek|dck)$/i, '').replace(/[_-]+/g, ' ').trim();
  vistaPreviaImport();
};
$('#mzGuardar').onclick = () => {
  const t = $('#mzTexto').value;
  if (!t.trim()) return aviso('Pega o sube una lista primero', 'err');
  const leido = leerMazo(t);
  if (!leido.main.length && !leido.cmd.length) return aviso('No reconocí ninguna carta en esa lista', 'err');
  const m = nuevoMazo($('#mzNombre').value.trim(), t, $('#mzFormato').value || '');
  $('#mzTexto').value = ''; $('#mzNombre').value = ''; $('#mzArchivoNom').textContent = ''; $('#mzVista').innerHTML = '';
  MAZO_VISTO = m.id;
  if (!MAZOS.usados.you) usarMazo('you', m.id); else renderMazos();
  aviso(`Guardado «${m.nombre}»`);
};

/* =========================================================================
   CONSULTA: cartas y reglamento
   ========================================================================= */
function debounce(fn, ms) { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; }
function verConsulta(tab) {
  $$('#consTabs button').forEach(b => b.classList.toggle('on', b.dataset.cons === tab));
  $('#cons-cartas').hidden = tab !== 'cartas';
  $('#cons-reglas').hidden = tab !== 'reglas';
}
$$('#consTabs button').forEach(b => b.onclick = () => verConsulta(b.dataset.cons));
function renderSearch() {
  const q = $('#cardQ').value.trim();
  const res = searchCards(q, 120);
  $('#cardCount').textContent = q ? `${res.length}${res.length >= 120 ? '+' : ''} resultado${res.length === 1 ? '' : 's'}` : '';
  $('#cardResults').innerHTML = q ? (res.length ? res.map(c => cardHTML(c, q)).join('') : '<div class="vacio">Sin resultados.</div>')
    : '<div class="vacio">Escribe un nombre o usa filtros: t: tipo · o: texto · c: color · cmc<=3 · kw: palabra clave · f: formato.</div>';
}
function renderRules() {
  const q = $('#ruleQ').value.trim();
  const res = searchRules(q, 300);
  const glos = /^\d/.test(q) ? [] : searchGlossary(q, 6);
  $('#ruleCount').textContent = q ? `${res.length}${res.length >= 300 ? '+' : ''} reglas` : '';
  $('#ruleResults').innerHTML = q ? (glos.map(g => `<div class="rule"><span class="rn">Glosario</span><b>${esc(g.w)}</b><div class="rt">${markup(g.d, q)}</div></div>`).join('') + res.map(r => ruleHTML(r, q)).join('') || '<div class="vacio">Sin resultados.</div>')
    : '<div class="vacio">Escribe un texto (en inglés: el reglamento oficial está en inglés) o un número de regla.</div>';
}
function irARegla(n) {
  mostrarVista('consulta'); verConsulta('reglas');
  $('#ruleQ').value = n; renderRules();
  setTimeout(() => { const el = $('#r-' + CSS.escape(n)) || $('#r-' + CSS.escape(n + '.')); if (el) { el.classList.add('hi'); el.scrollIntoView({ block: 'center' }); } }, 40);
}
$('#cardQ').addEventListener('input', debounce(renderSearch, 180));
$('#ruleQ').addEventListener('input', debounce(renderRules, 180));
$$('[data-ex]').forEach(b => b.onclick = () => { $('#cardQ').value = b.dataset.ex; renderSearch(); });
$$('[data-rq]').forEach(b => b.onclick = () => { $('#ruleQ').value = b.dataset.rq; renderRules(); });
$('#ruleResults').addEventListener('click', e => { const rn = e.target.closest('.rn'); if (rn && DB.ruleByN.has(rn.textContent)) abrirRegla(rn.textContent); });

/* =========================================================================
   ARRANQUE
   ========================================================================= */
(async function arrancar() {
  if (window.SIN_ARRANQUE) return;                     // la página de pruebas arranca por su cuenta
  const poner = (pct, msg) => { $('#arranqueBarra').style.width = pct + '%'; if (msg) $('#arranqueMsg').textContent = msg; };
  cargarMazosGuardados(); cargarMisCombos();
  try {
    poner(4, 'Descargando el reglamento…');
    indexarReglas(await bajarGz(RUTA_DATOS + 'reglas.json.gz'));
    poner(10, 'Descargando las cartas…');
    const cartas = await bajarGz(RUTA_DATOS + 'cartas.json.gz', (b, t) => poner(10 + 78 * Math.min(1, b / (t || 4.6e6)), `Descargando las cartas… ${(b / 1e6).toFixed(1)} MB`));
    poner(90, `Ordenando ${cartas.length.toLocaleString('es')} cartas…`);
    await new Promise(r => setTimeout(r, 0));
    indexarCartas(cartas);
    if (!cargarMesaGuardada()) mesaNueva();
    $('#creditos').innerHTML = `${DB.cards.length.toLocaleString('es')} cartas y sus rulings, datos de <a href="https://scryfall.com" rel="noopener">Scryfall</a>. ${DB.cartasAl ? `Cartas y legalidad al ${esc(DB.cartasAl)}. ` : ''}Comprehensive Rules vigentes al ${esc(DB.crVersion || '')}. Playmat no es un producto oficial de Wizards of the Coast; Magic: The Gathering y sus cartas son propiedad de Wizards of the Coast.`;
    renderAll(); renderSearch(); renderRules();
    poner(100, 'Listo');
    $('#arranque').hidden = true;
    $('#app').hidden = false;
    mostrarVista(location.hash.slice(1) || 'mesa');
    renderTurno();
    if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
  } catch (e) {
    console.error(e);
    $('#arranqueMsg').innerHTML = `<span class="error">${e.message === 'NO_DS'
      ? 'Este navegador es muy antiguo para abrir la mesa. Usa Safari 16.4 o más nuevo, Chrome, Edge o Firefox.'
      : 'No se pudo abrir la mesa: ' + esc(e.message) + '. Revisa la conexión y vuelve a cargar.'}</span>`;
  }
})();
