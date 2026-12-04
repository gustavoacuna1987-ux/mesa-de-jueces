/* =========================================================================
   PESTAÑA ESTADÍSTICAS (etapa 3)
   Lo exacto (tierras en la mano, ver una carta) se muestra al tiro. Lo simulado
   (mulligan, maná por turno, colores, lanzar cartas) se calcula solo cuando se
   aprieta «Simular», con la barra de avance a la vista.
   ========================================================================= */
const EST = { id: null, modo: null, empiezas: true, min: 2, max: 5, r: null, firma: '', avance: 0, ocupado: false };
const PARTIDAS_EST = 10000, TURNOS_EST = 10;
const UMBRALES_EST = [2, 3, 4, 5, 6, 7, 8, 10];

const pctEst = x => (x > 0 && x < 0.005 ? '<1 %' : x > 0.995 && x < 1 ? '>99 %' : `${Math.round(x * 100)} %`);
const pct1Est = x => `${(x * 100).toLocaleString('es', { maximumFractionDigits: 1 })} %`;
/** Celda de la tabla de calor: más dorado = más probable (una sola tinta, de tenue a intensa). */
function celdaCalor(p, tip) {
  const fuerte = p >= 0.6;
  return `<td class="calor ${fuerte ? 'fuerte' : ''}" style="--p:${(6 + p * 84).toFixed(1)}%" data-tip="${esc(tip)}">${pctEst(p)}</td>`;
}
const mazoEst = () => mazoPorId(EST.id);
function clavesEst() { const mz = mazoEst(); return mz && Array.isArray(mz.claves) ? mz.claves : []; }
function guardarClavesEst(l) { const mz = mazoEst(); if (mz) { mz.claves = l; guardarMazos(); } }
const opcionesEst = () => ({ partidas: PARTIDAS_EST, turnos: TURNOS_EST, regla: { min: EST.min, max: EST.max }, multijugador: EST.modo === 'multi', empiezas: EST.empiezas, claves: clavesEst() });
const firmaEst = () => JSON.stringify([EST.id, opcionesEst()]);

function renderEstadisticas() {
  const cont = $('#estPag');
  if (!MAZOS.lista.length) {
    cont.innerHTML = `<h1>Estadísticas</h1><p class="sub">Qué tan seguido tu mazo hace lo que necesitas: tierras en la mano, maná por turno, colores y cuándo puedes lanzar tus cartas clave.</p>
      <div class="panel"><p>Primero importa un mazo (sirve la exportación de ManaBox).</p><button class="btn pri" data-est-ir="mazos">Ir a Mazos</button></div>`;
    cont.querySelector('[data-est-ir]').onclick = () => mostrarVista('mazos');
    return;
  }
  if (!mazoEst()) { EST.id = (mazoPorId(MAZOS.usados.you) || MAZOS.lista[0]).id; EST.modo = null; EST.r = null; }
  const mz = mazoEst();
  if (EST.modo === null) EST.modo = (FORMATS[mz.formato] || FORMATS.any).seats > 2 ? 'multi' : 'uno';
  const leido = leerMazo(mz.texto);
  const pm = perfilMazo(leido);
  const r = EST.r && EST.firma === firmaEst() ? EST.r : null;
  const multi = EST.modo === 'multi';
  const roboT1 = multi || !EST.empiezas;

  /* ---------- controles ---------- */
  const opMin = [0, 1, 2, 3, 4].map(n => `<option ${n === EST.min ? 'selected' : ''}>${n}</option>`).join('');
  const opMax = [3, 4, 5, 6, 7].map(n => `<option ${n === EST.max ? 'selected' : ''}>${n}</option>`).join('');
  const ctrl = `<div class="panel est-ctrl">
    <div class="est-campos">
      <div><label class="campo-et" for="estMazo">Mazo</label><select id="estMazo">${MAZOS.lista.map(m => `<option value="${m.id}" ${m.id === EST.id ? 'selected' : ''}>${esc(m.nombre)}</option>`).join('')}</select></div>
      <div><span class="campo-et">Partida</span><div class="seg" id="estModo"><button data-m="multi" class="${multi ? 'on' : ''}">Commander (4 jugadores)</button><button data-m="uno" class="${multi ? '' : 'on'}">1 contra 1</button></div></div>
      ${multi ? '' : `<div><span class="campo-et">Turno 1</span><div class="seg" id="estEmp"><button data-e="1" class="${EST.empiezas ? 'on' : ''}">Empiezas</button><button data-e="0" class="${EST.empiezas ? '' : 'on'}">Empieza el rival</button></div></div>`}
      <div><span class="campo-et">Te quedas con la mano si trae</span><span class="est-regla">entre <select id="estMin" aria-label="Mínimo de tierras">${opMin}</select> y <select id="estMax" aria-label="Máximo de tierras">${opMax}</select> tierras</span></div>
    </div>
    <div class="fila est-sim">
      <button class="btn pri" id="estSim" ${EST.ocupado ? 'disabled' : ''}>${r ? 'Volver a simular' : `Simular ${PARTIDAS_EST.toLocaleString('es')} partidas`}</button>
      <div class="est-barra" ${EST.ocupado ? '' : 'hidden'}><i style="width:${Math.round(EST.avance * 100)}%"></i></div>
      <span class="muted chica">${EST.ocupado ? 'Simulando…' : r ? `Listo: ${r.partidas.toLocaleString('es')} partidas simuladas en este navegador.` : 'Lo exacto ya está abajo; lo simulado aparece al apretar el botón.'}</span>
    </div></div>`;

  /* ---------- A. mano inicial (exacto) ---------- */
  const dist = distribucionTierras(pm.total, pm.tierras, 7);
  const enRegla = k => k >= EST.min && k <= EST.max;
  const pJugable = dist.reduce((s, p, k) => s + (enRegla(k) ? p : 0), 0);
  const maxP = Math.max(...dist);
  const barras = dist.map((p, k) => `<div class="eb ${enRegla(k) ? 'dentro' : ''}" data-tip="${k} tierra${k === 1 ? '' : 's'}: ${pct1Est(p)}">
      <span class="ev">${p === maxP ? pctEst(p) : ''}</span><i style="height:${Math.max(1.5, p / maxP * 100)}%"></i><b>${k}</b></div>`).join('');
  const mull = r ? `<p class="est-nota">Simulando con tu regla (mulligan de Londres${multi ? ', el primero gratis' : ''}): te quedas con <b>7 cartas en ${pctEst(r.tamMano[7] / r.partidas)}</b> de las partidas, con 6 en ${pctEst(r.tamMano[6] / r.partidas)} y con 5 o menos en ${pctEst((r.tamMano[5] + r.tamMano.menos) / r.partidas)}.</p>`
    : `<p class="est-nota muted">Simula para ver cuántas veces harías mulligan con esta regla.</p>`;
  const panelMano = `<section class="panel est-p">
    <h2>Mano inicial</h2>
    <div class="est-hero"><span class="v">${pctEst(pJugable)}</span><span class="l">de las manos de 7 traen entre ${EST.min} y ${EST.max} tierras</span></div>
    <div class="est-barras" role="img" aria-label="Probabilidad de 0 a 7 tierras en la mano inicial">${barras}</div>
    <div class="est-eje">tierras en la mano · <span class="est-ley"><i class="dentro"></i>dentro de tu regla</span> <span class="est-ley"><i></i>fuera (mulligan)</span></div>
    ${mull}
    <details class="est-tabla-alt"><summary>Ver como tabla</summary><table class="est-t"><tr><th>Tierras</th>${dist.map((_, k) => `<th>${k}</th>`).join('')}</tr><tr><td>Probabilidad</td>${dist.map(p => `<td>${pct1Est(p)}</td>`).join('')}</tr></table></details>
    <p class="muted chica">Exacto: ${pm.tierras} tierras en ${pm.total} cartas${leido.cmd.length ? ' (sin el comandante, que empieza en la zona de mando)' : ''}.</p>
  </section>`;

  /* ---------- B. colores ---------- */
  const filasCol = pm.colores.map(c => `<tr><th><span class="mc"><span class="pip ${c}">${c}</span></span> ${NOMBRE_COLOR[c]}</th><td class="num">${pm.fuentes[c]}</td>${[2, 3, 4].map(T => r ? celdaCalor(r.colores[c][T] / r.partidas, `${NOMBRE_COLOR[c]}: fuente en juego al empezar el turno ${T} en ${pct1Est(r.colores[c][T] / r.partidas)} de las partidas`) : '<td class="muted">—</td>').join('')}</tr>`).join('');
  const panelColores = `<section class="panel est-p">
    <h2>Colores</h2>
    <p class="muted chica">Fuentes: tierras y aceleradores que pueden dar ese color. Porcentaje: tener una en juego al empezar el turno.</p>
    <div class="est-scroll"><table class="est-t"><tr><th>Color</th><th class="num">Fuentes</th><th>Turno 2</th><th>Turno 3</th><th>Turno 4</th></tr>${filasCol}</table></div>
  </section>`;

  /* ---------- C. maná por turno ---------- */
  const turnos = Array.from({ length: TURNOS_EST }, (_, i) => i + 1);
  let panelMana;
  if (r) {
    const mitad = n => turnos.find(T => probManaAlMenos(r, T, n) >= 0.5);
    const t7 = mitad(7);
    panelMana = `<section class="panel est-p est-ancho">
      <h2>Maná al empezar cada turno</h2>
      <div class="est-hero"><span class="v">${t7 ? 'turno ' + t7 : 'después del 10'}</span><span class="l">la mitad de las veces ya tienes 7 maná o más (promedio en el turno 5: ${manaPromedio(r, 5).toLocaleString('es', { maximumFractionDigits: 1 })})</span></div>
      <div class="est-scroll"><table class="est-t est-calor">
        <tr><th>Turno</th>${turnos.map(T => `<th>${T}</th>`).join('')}</tr>
        <tr class="prom"><td>Promedio</td>${turnos.map(T => `<td>${manaPromedio(r, T).toLocaleString('es', { maximumFractionDigits: 1 })}</td>`).join('')}</tr>
        ${UMBRALES_EST.map(n => `<tr><td>${n}+ maná</td>${turnos.map(T => celdaCalor(probManaAlMenos(r, T, n), `Turno ${T}: ${n} maná o más en ${pct1Est(probManaAlMenos(r, T, n))} de las partidas`)).join('')}</tr>`).join('')}
      </table></div>
      <p class="muted chica">Cuenta tus tierras (las que entran giradas, desde el turno siguiente) y ${pm.aceleradores} aceleradores (Sol Ring, Signets, Talismanes…) lanzados apenas se puede. Más dorado = más probable.</p>
    </section>`;
  } else panelMana = `<section class="panel est-p est-ancho"><h2>Maná al empezar cada turno</h2><p class="muted">Simula para ver con cuánto maná llegas a cada turno, contando tierras y ${pm.aceleradores} aceleradores.</p></section>`;

  /* ---------- D. cartas clave ---------- */
  const claves = clavesEst();
  const noTierras = [...new Set(leido.main.filter(x => !isType(x.card, 'land')).map(x => x.card.n))].sort();
  const sugeridas = leido.main.filter(x => !isType(x.card, 'land') && !claves.includes(x.card.n)).sort((a, b) => (b.card.cmc || 0) - (a.card.cmc || 0)).slice(0, 4).map(x => x.card.n);
  const copias = n => leido.main.filter(x => x.card.n === n).reduce((s, x) => s + x.qty, 0);
  const colsT = [4, 6, 8];
  const filaClave = (nombre, card, esCmd) => {
    const ver = colsT.map(T => `<td class="num">${esCmd ? 'siempre' : pctEst(probVer(pm.total, copias(nombre), cartasVistas(T, roboT1)))}</td>`).join('');
    const key = esCmd ? '__cmd' : nombre;
    const lanz = colsT.map(T => r && r.lanzar[key] ? celdaCalor(probLanzarHasta(r, key, T), `${nombre}: la puedes lanzar a más tardar en el turno ${T} en ${pct1Est(probLanzarHasta(r, key, T))} de las partidas`) : '<td class="muted">—</td>').join('');
    const med = r && r.lanzar[key] ? (turnoConProb(r, key, 0.5) ? `turno ${turnoConProb(r, key, 0.5)}` : 'después del 10') : '—';
    return `<tr><th><button class="est-carta" data-carta-nombre="${esc(nombre)}">${esc(nombre)}</button> ${card && card.mc ? manaHTML(card.mc) : ''}${esCmd ? '<span class="chip">comandante</span>' : `<button class="est-quitar" data-quitar="${esc(nombre)}" aria-label="Quitar ${esc(nombre)}">×</button>`}</th>${ver}${lanz}<td class="num">${med}</td></tr>`;
  };
  const filasClave = [...(leido.cmd[0] ? [filaClave(leido.cmd[0].n, leido.cmd[0], true)] : []), ...claves.map(n => filaClave(n, cardByName(n), false))].join('');
  const panelClaves = `<section class="panel est-p est-ancho">
    <h2>Cartas clave</h2>
    <p class="muted chica">«La ves» es exacto: estar entre las cartas que robaste. «La lanzas» es simulado: tenerla en la mano y el maná para pagarla (sin revisar colores).</p>
    <div class="fila"><input id="estClaveQ" list="estClaveL" placeholder="Agrega una carta de tu mazo" autocomplete="off" style="max-width:360px"><datalist id="estClaveL">${noTierras.map(n => `<option value="${esc(n)}">`).join('')}</datalist><button class="btn sec" id="estClaveAdd">Agregar</button></div>
    ${sugeridas.length && claves.length < 3 ? `<div class="fila chips"><span class="muted chica">Sugeridas:</span>${sugeridas.map(n => `<button class="chip-btn" data-sug="${esc(n)}">${esc(n)}</button>`).join('')}</div>` : ''}
    <div class="est-scroll"><table class="est-t est-claves">
      <tr><th rowspan="2">Carta</th><th colspan="3" class="grupo">La ves antes del…</th><th colspan="3" class="grupo">La lanzas a más tardar en el…</th><th rowspan="2">La mitad de las veces</th></tr>
      <tr>${colsT.map(T => `<th>turno ${T}</th>`).join('')}${colsT.map(T => `<th>turno ${T}</th>`).join('')}</tr>
      ${filasClave || `<tr><td colspan="8" class="muted">Agrega las cartas que más te importan.</td></tr>`}
    </table></div>
  </section>`;

  const supuestos = `<section class="panel est-p est-ancho est-sup"><h2>Cómo se calcula</h2><ul>
    <li>Partida en solitario y sin interacción: nadie te destruye nada ni te contrarresta.</li>
    <li>Juegas una tierra por turno si tienes; la primera, si puedes, una que entra girada.</li>
    <li>Los aceleradores se lanzan apenas alcanza el maná; las criaturas de maná sirven desde el turno siguiente.</li>
    <li>${multi ? 'En Commander todos roban en su primer turno (CR 103.8c) y el primer mulligan es gratis (CR 103.5c).' : EST.empiezas ? 'Empiezas tú: no robas en tu primer turno (CR 103.8a).' : 'Empieza el rival: robas en tu primer turno.'}</li>
    <li>Nunca bajas de 5 cartas con el mulligan. Al fondo van primero las tierras que sobran o los hechizos más caros.</li>
    <li>Cada partida se baraja de nuevo; volver a simular da números casi iguales (difieren en décimas).</li></ul></section>`;

  cont.innerHTML = `<h1>Estadísticas</h1><p class="sub">${esc(mz.nombre)} · ${pm.total} cartas en la biblioteca · ${pm.tierras} tierras · ${pm.aceleradores} aceleradores de maná</p>
    ${ctrl}<div class="est-grid">${panelMano}${panelColores}${panelMana}${panelClaves}${supuestos}</div>`;

  /* ---------- eventos ---------- */
  const cambiar = fn => { fn(); if (EST.r) simularEst(); else renderEstadisticas(); };
  cont.querySelector('#estMazo').onchange = e => { EST.id = e.target.value; EST.modo = null; EST.r = null; renderEstadisticas(); };
  cont.querySelectorAll('#estModo [data-m]').forEach(b => b.onclick = () => cambiar(() => { EST.modo = b.dataset.m; }));
  cont.querySelectorAll('#estEmp [data-e]').forEach(b => b.onclick = () => cambiar(() => { EST.empiezas = b.dataset.e === '1'; }));
  cont.querySelector('#estMin').onchange = e => cambiar(() => { EST.min = +e.target.value; if (EST.max < EST.min) EST.max = EST.min; });
  cont.querySelector('#estMax').onchange = e => cambiar(() => { EST.max = +e.target.value; if (EST.min > EST.max) EST.min = EST.max; });
  cont.querySelector('#estSim').onclick = () => simularEst();
  const agregar = n => {
    const card = cardByName(n);
    if (!card || !noTierras.includes(card.n)) { aviso('Esa carta no está en el mazo (o es una tierra)', 'err'); return; }
    if (!claves.includes(card.n)) cambiar(() => guardarClavesEst([...claves, card.n]));
  };
  const inp = cont.querySelector('#estClaveQ');
  cont.querySelector('#estClaveAdd').onclick = () => agregar(inp.value.trim());
  inp.onkeydown = e => { if (e.key === 'Enter') agregar(inp.value.trim()); };
  inp.onchange = () => { if (noTierras.includes(inp.value)) agregar(inp.value); };
  cont.querySelectorAll('[data-sug]').forEach(b => b.onclick = () => agregar(b.dataset.sug));
  cont.querySelectorAll('[data-quitar]').forEach(b => b.onclick = () => cambiar(() => guardarClavesEst(claves.filter(n => n !== b.dataset.quitar))));
}
const NOMBRE_COLOR = { W: 'Blanco', U: 'Azul', B: 'Negro', R: 'Rojo', G: 'Verde', C: 'Incoloro' };

async function simularEst() {
  if (EST.ocupado) return;
  const mz = mazoEst();
  if (!mz) return;
  EST.ocupado = true; EST.avance = 0; renderEstadisticas();
  const pm = perfilMazo(leerMazo(mz.texto));
  const firma = firmaEst();
  try {
    const semilla = (Math.random() * 2 ** 31) >>> 0;
    EST.r = await simularPorPartes(pm, { ...opcionesEst(), semilla }, f => {
      EST.avance = f;
      const b = document.querySelector('.est-barra i'); if (b) b.style.width = Math.round(f * 100) + '%';
    });
    EST.firma = firma;
  } finally { EST.ocupado = false; renderEstadisticas(); }
}

/* Globo con el detalle al pasar el mouse (o tocar, en el teléfono). */
(function globoEst() {
  const pag = $('#estPag');
  if (!pag) return;
  const tip = document.createElement('div');
  tip.className = 'est-tip'; tip.hidden = true; document.body.appendChild(tip);
  const mostrar = el => {
    tip.textContent = el.dataset.tip; tip.hidden = false;
    const r = el.getBoundingClientRect(), w = tip.offsetWidth;
    tip.style.left = Math.max(8, Math.min(innerWidth - w - 8, r.left + r.width / 2 - w / 2)) + 'px';
    tip.style.top = Math.max(8, r.top - tip.offsetHeight - 8) + 'px';
  };
  pag.addEventListener('pointerover', e => { const el = e.target.closest('[data-tip]'); if (el && e.pointerType === 'mouse') mostrar(el); });
  pag.addEventListener('pointerout', e => { if (e.target.closest('[data-tip]')) tip.hidden = true; });
  pag.addEventListener('click', e => { const el = e.target.closest('[data-tip]'); if (el) mostrar(el); else tip.hidden = true; });
  $('#v-estadisticas').addEventListener('scroll', () => { tip.hidden = true; }, { passive: true });
})();
