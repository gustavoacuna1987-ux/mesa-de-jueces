/* =========================================================================
   PESTAÑA COMBOS y la barra de la mesa de combos.
   La lista, «arma el tuyo», el paso a paso y lo que suma cada vuelta.
   Las cuentas y el detector viven en combos.js.
   ========================================================================= */
const VC = { tab: 'lista', ed: null, borrar: null, mazo: null, cortes: new Map() };
const conMana = t => esc(t).replace(/(?:\{[^}]+\})+/g, m => manaHTML(m));
const ZONA_COMBO = { bf: 'En el campo', hand: 'En la mano', gy: 'En el cementerio' };
const guardarCombo = c => { const l = MIS_COMBOS.lista, i = l.findIndex(x => x.id === c.id); if (i >= 0) l[i] = c; else l.unshift(c); guardarMisCombos(); };

/* ---------- la pestaña ---------- */
function estadoComboHTML(c) {
  const f = faltaDeCombo(c);
  if (!f.length) return '<div class="cmb-est si">✓ Playmat hace todo el combo</div>';
  return `<div class="cmb-est no">✋ Una parte va a mano</div><ul class="cmb-falta">${f.map(x => `<li><b>${esc(x.nombre)}</b>: ${esc(x.habs.slice(0, 2).map(h => h.motivo).join(' · '))}${x.habs.length > 2 ? ` y ${x.habs.length - 2} más` : ''}</li>`).join('')}</ul>`;
}
const cartasComboHTML = c => `<div class="cmb-cartas">${c.cartas.map(([n]) => cartaHTML(cardByName(n), { nombre: n, attrs: `data-carta-nombre="${esc(n)}"`, tam: 'normal' })).join('')}</div>`;
function renderCombos() {
  const cont = $('#cmbPag');
  const otra = S.combo ? `<div class="panel cmb-abierto"><p>Tienes abierto <b>${esc(S.combo.nombre)}</b> en la mesa de combos.</p><div class="fila"><button class="btn pri" data-cmb-volver>Volver al combo</button><button class="btn sec" data-cmb-salir>Volver a mi partida</button></div></div>` : '';
  cont.innerHTML = `<h1>Combos</h1><p class="sub">Míralos paso a paso en una mesa aparte: tu partida queda guardada y vuelve igual cuando sales.</p>${otra}
    <div class="seg grande" id="cmbTabs"><button data-t="lista" class="${VC.tab === 'lista' ? 'on' : ''}">Famosos</button><button data-t="mazos" class="${VC.tab === 'mazos' ? 'on' : ''}">Tus mazos</button><button data-t="mios" class="${VC.tab === 'mios' ? 'on' : ''}">Arma el tuyo${MIS_COMBOS.lista.length ? ` (${MIS_COMBOS.lista.length})` : ''}</button></div>
    <div id="cmbCuerpo"></div>`;
  cont.querySelectorAll('#cmbTabs button').forEach(b => b.onclick = () => { VC.tab = b.dataset.t; renderCombos(); });
  const on = (s, fn) => { const e = cont.querySelector(s); if (e) e.onclick = fn; };
  on('[data-cmb-volver]', () => mostrarVista('mesa'));
  on('[data-cmb-salir]', () => { dejarCombo(); renderCombos(); });
  ({ lista: renderListaCombos, mazos: renderCombosDeMazo, mios: renderMisCombos })[VC.tab](cont.querySelector('#cmbCuerpo'));
}
function renderListaCombos(box) {
  const fam = [...new Set(COMBOS.map(c => c.familia))];
  box.innerHTML = fam.map(f => `<h2 class="cmb-fam">${esc(f)}</h2><div class="cmb-lista">${COMBOS.filter(c => c.familia === f).map(c => `<article class="panel cmb">
      ${cartasComboHTML(c)}
      <h3>${esc(c.nombre)}</h3>
      <p class="cmb-gana">${esc(c.gana)}</p>
      <p>${conMana(c.idea)}</p>
      ${estadoComboHTML(c)}
      <div class="fila"><button class="btn pri" data-abrir="${c.id}">Ver paso a paso</button><button class="btn sec" data-cortes="${c.id}">Dónde se corta</button><button class="btn sec" data-copiar="${c.id}">Cambiar cartas</button></div>
    </article>`).join('')}</div>`).join('') + `<p class="muted chica">Por ahora están los que Playmat sabe jugar completos. Para buscar más ideas, la base más grande es <a href="https://commanderspellbook.com" target="_blank" rel="noopener">Commander Spellbook</a> (página externa, en inglés): lo que encuentres ahí lo puedes probar en «Arma el tuyo».</p>`;
  engancharTarjetas(box);
  box.querySelectorAll('[data-copiar]').forEach(b => b.onclick = () => {
    const c = comboPorId(b.dataset.copiar);
    VC.ed = { id: null, nombre: '', cartas: c.cartas.map(x => x.slice()), mana: c.mana || '', vida: c.vida || 0, ...(c.biblioteca ? { biblioteca: c.biblioteca } : {}) }; VC.tab = 'mios'; renderCombos(); $('#v-combos').scrollTop = 0;
  });
}

const engancharTarjetas = box => {
  box.querySelectorAll('[data-abrir]').forEach(b => b.onclick = () => abrirCombo(comboPorId(b.dataset.abrir)));
  box.querySelectorAll('[data-cortes]').forEach(b => b.onclick = () => abrirCortes(comboPorId(b.dataset.cortes)));
};

/* ---------- los de tus mazos (combos-mazo.js) ---------- */
const mazoDeCombos = () => mazoPorId(VC.mazo) || mazoPorId(MAZOS.usados.you) || MAZOS.lista[0] || null;
function renderCombosDeMazo(box) {
  const mz = mazoDeCombos();
  if (!mz) {
    box.innerHTML = '<div class="panel" style="margin-top:16px"><p>Guarda un mazo y aquí verás qué combos de la lista ya tiene y a cuáles les falta una sola carta.</p><div class="fila"><button class="btn pri" id="cmbIrMazos">Ir a Mazos</button></div></div>';
    box.querySelector('#cmbIrMazos').onclick = () => mostrarVista('mazos');
    return;
  }
  const leido = leerMazo(mz.texto), r = combosDeMazo(leido, mz.formato), cmd = new Set(leido.cmd.map(k => k.n)), pl = (n, a, b) => `${n} ${n === 1 ? a : b}`;
  const ayuda = a => a.siempre ? `<li>También necesitas ${conMana(a.pide)}.</li>` : a.faltan ? '' : `<li>Además ocupa ${conMana(a.pide)}: tienes ${a.hay.slice(0, 3).map(esc).join(', ')}${a.hay.length > 3 ? ` y ${a.hay.length - 3} más` : ''}.</li>`;
  const tarjeta = x => {
    const { c, faltan } = x, piezas = piezasDeCombo(c), pide = x.ayudas.find(a => a.faltan), jefe = piezas.find(n => cmd.has(n));
    const notas = [jefe ? `<li><b>${esc(jefe)}</b> es tu comandante: siempre la tienes a mano.</li>` : '', ...x.ayudas.map(a => (a.de.length === 1 && a.siempre && /^sin /.test(a.pide) ? `<li>${esc(a.pide[0].toUpperCase() + a.pide.slice(1))}.</li>` : ayuda(a)))].join('');
    return `<article class="panel cmb">
      <div class="cmb-cartas">${piezas.map(n => cartaHTML(cardByName(n), { nombre: n, attrs: `data-carta-nombre="${esc(n)}"${faltan.includes(n) ? ' data-falta' : ''}`, tam: 'normal' })).join('')}</div>
      <h3>${esc(c.nombre)}</h3><p class="cmb-gana">${esc(c.gana)}</p>
      ${faltan.length ? `<p class="cmb-te-falta">Te falta <b>${esc(faltan[0])}</b> ${manaHTML(cardByName(faltan[0]).mc)}</p>` : pide ? `<p class="cmb-te-falta">Te falta <b>${conMana(pide.pide)}</b></p>` : ''}
      <p>${conMana(c.idea)}</p>${notas ? `<ul class="cmb-falta">${notas}</ul>` : ''}
      <div class="fila"><button class="btn pri" data-abrir="${c.id}">Ver paso a paso</button><button class="btn sec" data-cortes="${c.id}">Dónde se corta</button></div></article>`;
  };
  const grupo = (t, l, vacio) => `<h2 class="cmb-fam">${t}</h2>${l.length ? `<div class="cmb-lista">${l.map(tarjeta).join('')}</div>` : `<p class="muted">${vacio}</p>`}`;
  const n = r.noCaben.length;
  box.innerHTML = `${MAZOS.lista.length > 1 ? `<label class="campo-et" for="cmbMazo">Mazo</label><select id="cmbMazo">${MAZOS.lista.map(m => `<option value="${m.id}" ${m.id === mz.id ? 'selected' : ''}>${esc(m.nombre)}</option>`).join('')}</select>` : `<p class="sub cmb-mz">Mazo: <b>${esc(mz.nombre)}</b></p>`}
    ${grupo(`Ya los tienes${r.tiene.length ? ` (${r.tiene.length})` : ''}`, r.tiene, 'Ninguno de los de la lista, por ahora.')}
    ${grupo(`Te falta una carta${r.falta.length ? ` (${r.falta.length})` : ''}`, r.falta, 'Ninguno queda a una sola carta.')}
    ${n ? `<p class="muted chica">${pl(n, 'combo más queda', 'combos más quedan')} a una carta que no puede ir en este mazo: ${r.noCaben.map(x => `${esc(x.faltan[0])} (${esc(x.porque)})`).join(', ')}.</p>` : ''}
    <p class="muted chica">Se compara con los ${COMBOS.length} combos de «Famosos»: tu mazo puede tener otros que no están en la lista. El banquillo no cuenta. Tu lista no sale de este navegador.</p>`;
  const sel = box.querySelector('#cmbMazo'); if (sel) sel.onchange = () => { VC.mazo = sel.value; renderCombos(); };
  engancharTarjetas(box);
}
/** Desde Mazos: cuántos combos tiene ese mazo, con el botón para verlos. */
function htmlCombosDeMazo(leido, fk) {
  const r = combosDeMazo(leido, fk), a = r.tiene.length, b = r.falta.length;
  return `<h3>Combos</h3><p>De la lista de Playmat, este mazo ya tiene <b>${a}</b> ${a === 1 ? 'completo' : 'completos'}, y a <b>${b}</b> más le${b === 1 ? '' : 's'} falta una sola carta.</p>
    <div class="fila"><button class="btn sec chico" id="verCombosMazo">Ver los combos</button></div>`;
}
function verCombosDeMazo(id) { VC.tab = 'mazos'; VC.mazo = id; mostrarVista('combos'); $('#v-combos').scrollTop = 0; }

/* ---------- dónde se corta (combos-mazo.js) ---------- */
const juntarO = l => l.length < 2 ? l.join('') : `${l.slice(0, -1).join(', ')} o ${l[l.length - 1]}`;
function cortesHTML(c) {
  const g = cortesDeCombo(c), l = pasosDelCombo(c), ini = (c.inicio || []).length, b = n => `<b>${esc(n)}</b>`;
  const nombrePaso = i => (!c.vuelta ? `Paso ${i + 1}` : i < ini ? 'Para empezar' : `Paso ${i - ini + 1} de la vuelta`);
  /** Las cartas que ayudan y son varias se dicen juntas: «uno de los otros Elfos». */
  const juntas = ns => { const u = (c.ayuda || []).filter(a => a.uno && a.de.every(n => ns.includes(n))), en = new Set(u.flatMap(a => a.de)); return [...ns.filter(n => !en.has(n)).map(b), ...u.map(a => b(a.uno))]; };
  const de = (m, k) => m.corta.filter(x => x.k === k).map(x => x.n), hechizo = n => b(n.replace(/^(.+) \((?:copia|ficha)\)$/, 'la copia de $1'));
  const lineas = m => {
    const no = [de(m, 'sacar').length && `sacar ${juntarO(juntas(de(m, 'sacar')))}`, de(m, 'exiliar').length && `exiliar ${juntarO(de(m, 'exiliar').map(b))} (destruirla no basta)`,
      de(m, 'contra').length && `contrarrestar ${juntarO(de(m, 'contra').map(hechizo))}`, de(m, 'cementerio').length && 'exiliar tu cementerio', de(m, 'anular').length && `anular ${juntarO(de(m, 'anular').map(esc))} (pocas cartas lo hacen)`].filter(Boolean);
    const igual = m.sigue.filter(x => !x.sin.length).map(x => x.n), menos = m.sigue.filter(x => x.sin.length);
    return `${no.length ? `<div class="cort no"><span aria-hidden="true">✕</span><div>Lo corta ${no.join('; ')}.${m.pierdes ? ' <b class="mal">Ya no tienes biblioteca: si te lo cortan aquí, pierdes cuando te toque robar.</b>' : ''}</div></div>` : ''}
      ${igual.length ? `<div class="cort si"><span aria-hidden="true">✓</span><div>Sigue aunque saquen ${juntarO(juntas(igual))}.</div></div>` : ''}
      ${menos.map(x => `<div class="cort menos"><span aria-hidden="true">◐</span><div>Sin ${b(x.n)} sigue dando vueltas, pero ya no ${x.sin.join(' ni ')}.</div></div>`).join('')}`;
  };
  return `<p><b>Antes de empezar:</b> sin ${juntarO(piezasDeCombo(c).map(b))} no hay combo. Quitarte una pieza antes es lo más simple para un rival.</p>
    <p><b>Una vez que empiezas,</b> un rival solo puede responder cuando hay algo en la pila. Estos son los momentos:</p>
    ${[...new Set(g.map(m => m.paso))].map(i => `<section class="cort-paso"><h3>${nombrePaso(i)}</h3><p class="chica muted">${conMana(l[i].t)}</p>${g.filter(m => m.paso === i).map(m => `<div class="cort-m"><p>${m.ques.length > 2 ? 'Mientras se resuelve lo que hay en la pila:' : `Con ${juntarO(m.ques.map(esc))} en la pila:`}</p>${lineas(m)}</div>`).join('')}</section>`).join('')}
    <h3>Para leerlo bien</h3>
    <div class="find note"><span class="s">·</span>Girar algo por maná no usa la pila: ahí nadie puede responder ${reglaHTML('605.3b')}</div>
    <div class="find note"><span class="s">·</span>Cuando algo se resuelve en tu turno, la prioridad vuelve primero a ti: puedes seguir antes de que un rival haga algo ${reglaHTML('117.3b')}</div>
    ${c.vuelta ? '<div class="find note"><span class="s">·</span>Si lo cortan después de varias vueltas, el daño, las fichas y las vidas que ya sumaste se quedan. El maná sin usar se pierde al cambiar de paso</div>' : ''}
    <p class="chica muted">«Sacar» es exiliar, destruir o devolver a la mano. Playmat lo calculó jugando el combo y probando cada corte por separado, con los pasos tal como están escritos: con más cartas en la mesa puedes tener otra salida, y un rival también.</p>`;
}
function abrirCortes(c) { abrirHoja(`Dónde se corta · ${esc(c.nombre)}`, cuerpo => {
    if (VC.cortes.has(c.id)) { cuerpo.innerHTML = VC.cortes.get(c.id); return; }
    cuerpo.innerHTML = '<p class="muted">Playmat está jugando el combo para ver dónde se corta…</p>';
    setTimeout(() => { VC.cortes.set(c.id, cortesHTML(c)); if (cuerpo.isConnected) repintarHoja(); }, 60);   // en un teléfono puede tomar un momento
  }, { nueva: true });
}

/* ---------- «arma el tuyo» ---------- */
const nombreCombo = ed => ed.nombre.trim() || ed.cartas.slice(0, 3).map(x => x[0].split(',')[0]).join(' + ');
function renderMisCombos(box) {
  if (!VC.ed) VC.ed = { id: null, nombre: '', cartas: [], mana: '' };
  box.innerHTML = `<div class="dos cmb-dos"><div class="panel" id="cmbEd"></div><div id="cmbMios"></div></div>`;
  renderEditorCombo(box.querySelector('#cmbEd'));
  const mios = box.querySelector('#cmbMios'), l = MIS_COMBOS.lista;
  mios.innerHTML = l.length ? `<h2 class="cmb-fam">Guardados</h2>` + l.map(c => `<article class="panel cmb">${cartasComboHTML(c)}<h3>${esc(c.nombre)}</h3>${estadoComboHTML(c)}
      <div class="fila"><button class="btn pri chico" data-abrir="${c.id}">Probar</button><button class="btn sec chico" data-editar="${c.id}">Editar</button><button class="btn sec chico peligro" data-borrar="${c.id}">${VC.borrar === c.id ? '¿Seguro? Toca otra vez' : 'Borrar'}</button></div></article>`).join('')
    : '<p class="muted">Los combos que guardes quedan aquí, solo en este navegador.</p>';
  mios.querySelectorAll('[data-abrir]').forEach(b => b.onclick = () => abrirCombo(comboPorId(b.dataset.abrir)));
  mios.querySelectorAll('[data-editar]').forEach(b => b.onclick = () => { VC.ed = JSON.parse(JSON.stringify(comboPorId(b.dataset.editar))); renderCombos(); $('#v-combos').scrollTop = 0; });
  mios.querySelectorAll('[data-borrar]').forEach(b => b.onclick = () => {
    if (VC.borrar !== b.dataset.borrar) { VC.borrar = b.dataset.borrar; return renderCombos(); }
    MIS_COMBOS.lista = l.filter(c => c.id !== b.dataset.borrar); VC.borrar = null; if (VC.ed && VC.ed.id === b.dataset.borrar) VC.ed = null;
    guardarMisCombos(); renderCombos();
  });
}
function renderEditorCombo(el) {
  const ed = VC.ed;
  const seUne = n => { const c = cardByName(n); return !!c && (/\bAura\b|\bEquipment\b/.test(c.tl || '')); };
  /** Con una sola criatura en el campo, un aura o equipo recién puesto queda unido a ella (se ve y se cambia en su fila). */
  const unirSolas = () => {
    const cr = ed.cartas.filter(x => x[1] === 'bf' && /\bCreature\b/.test((cardByName(x[0]) || {}).tl || ''));
    if (cr.length === 1) ed.cartas.forEach(x => { if (x[1] === 'bf' && !x[2] && seUne(x[0])) x[2] = cr[0][0]; });
  };
  const fila = ([n, z, une, mas], i) => {
    const mal = coberturaCarta(cardByName(n)).filter(h => h.estado !== 'si');
    const otras = ed.cartas.filter((x, k) => k !== i && x[1] === 'bf' && !seUne(x[0])).map(x => x[0]);
    return `<div class="cmb-fila"><button class="cmb-n" data-carta-nombre="${esc(n)}">${esc(n)}</button>
      <button class="btn sec chico" data-q="${i}" aria-label="Quitar ${esc(n)}">Quitar</button>
      <div class="cmb-op"><select data-z="${i}" aria-label="Dónde parte ${esc(n)}">${Object.entries(ZONA_COMBO).map(([k, t]) => `<option value="${k}" ${k === z ? 'selected' : ''}>${t}</option>`).join('')}</select>
      ${z === 'bf' && seUne(n) ? `<select data-u="${i}" aria-label="A qué va unida ${esc(n)}"><option value="">Sin unir</option>${otras.map(o => `<option ${o === une ? 'selected' : ''}>${esc(o)}</option>`).join('')}</select>` : ''}
      ${z === 'bf' && /\bCreature\b/.test((cardByName(n) || {}).tl || '') ? `<label class="cmb-mas">+1/+1 <input type="number" inputmode="numeric" min="0" max="99" data-c="${i}" value="${+mas || 0}" aria-label="Contadores +1/+1 con que parte ${esc(n)}"></label>` : ''}${mas && typeof mas === 'object' ? `<span class="chica muted">Parte con ${Object.entries(mas).map(([t, k]) => `${k} contadores de ${esc(contadorDe(t))}`).join(', ')}</span>` : ''}</div>
      ${mal.length ? `<div class="cmb-mal">✋ ${esc(mal[0].motivo)}${mal.length > 1 ? ` (y ${mal.length - 1} más)` : ''}</div>` : ''}</div>`;
  };
  el.innerHTML = `<h2>${ed.id ? 'Editar combo' : 'Arma el tuyo'}</h2>
    <label class="campo-et" for="cmbQ">Agrega cartas</label>
    <input type="search" id="cmbQ" placeholder="Nombre en inglés" autocomplete="off"><div id="cmbRes" class="cmb-res"></div>
    ${ed.cartas.length ? ed.cartas.map(fila).join('') : '<p class="vacio">Todavía no hay cartas. Las del campo parten enderezadas y sin mareo de invocación.</p>'}
    <span class="campo-et">Maná para empezar: ${ed.mana ? manaHTML(ed.mana.split('').map(m => `{${m}}`).join('')) : '<span class="muted">nada</span>'}</span>
    <div class="fila cmb-mana">${'WUBRGC'.split('').map(m => `<button class="btn sec chico" data-m="${m}" aria-label="Agregar maná ${m}">${manaHTML(`{${m}}`)}</button>`).join('')}<button class="btn sec chico" data-m="" ${ed.mana ? '' : 'disabled'}>Borrar</button></div>
    <label class="campo-et" for="cmbVida">Tus vidas para empezar</label><input type="number" inputmode="numeric" min="1" id="cmbVida" value="${ed.vida || ''}" placeholder="40">
    <label class="campo-et" for="cmbNom">Nombre</label><input id="cmbNom" value="${esc(ed.nombre)}" placeholder="${esc(ed.cartas.length ? nombreCombo(ed) : 'Se arma con las cartas')}">
    <div class="fila"><button class="btn pri" id="cmbProbar" ${ed.cartas.length ? '' : 'disabled'}>Probar en la mesa</button><button class="btn" id="cmbGuardar" ${ed.cartas.length ? '' : 'disabled'}>Guardar</button>${ed.cartas.length || ed.id ? '<button class="btn sec" id="cmbNuevo">Empezar otro</button>' : ''}</div>`;
  const q = el.querySelector('#cmbQ'), res = el.querySelector('#cmbRes'), otra = () => renderEditorCombo(el);
  q.oninput = debounce(() => {
    const t = q.value.trim();
    const l = t.length < 2 ? [] : searchCards(t, 60).filter(c => !/token|emblem/i.test(c.tl || '')).sort((a, b) => (norm(b.n).startsWith(norm(t)) ? 1 : 0) - (norm(a.n).startsWith(norm(t)) ? 1 : 0)).slice(0, 8);
    res.innerHTML = l.map(c => `<button class="op" data-ag="${esc(c.n)}"><span class="ot">${esc(c.n)}</span><span>${manaHTML(c.mc)}</span><span class="os">${esc(c.tl || '')}</span></button>`).join('') || (t.length < 2 ? '' : '<div class="vacio">Sin resultados. Prueba con el nombre en inglés.</div>');
    res.querySelectorAll('[data-ag]').forEach(b => b.onclick = () => { const c = cardByName(b.dataset.ag); ed.cartas.push([c.n, /\b(?:instant|sorcery)\b/i.test(c.tl) ? 'hand' : 'bf']); unirSolas(); otra(); });
  }, 160);
  el.querySelectorAll('[data-q]').forEach(b => b.onclick = () => { ed.cartas.splice(+b.dataset.q, 1); otra(); });
  el.querySelectorAll('[data-z]').forEach(s => s.onchange = () => { ed.cartas[+s.dataset.z] = [ed.cartas[+s.dataset.z][0], s.value]; otra(); });
  el.querySelectorAll('[data-u]').forEach(s => s.onchange = () => { const x = ed.cartas[+s.dataset.u]; ed.cartas[+s.dataset.u] = [x[0], x[1], s.value, x[3] || 0]; });
  el.querySelectorAll('[data-c]').forEach(s => s.onchange = () => { const x = ed.cartas[+s.dataset.c]; ed.cartas[+s.dataset.c] = [x[0], x[1], x[2] || '', Math.max(0, Math.min(99, Math.floor(+s.value) || 0))]; });
  const vid = el.querySelector('#cmbVida'); vid.onchange = () => { ed.vida = Math.max(0, Math.min(99999, Math.floor(+vid.value) || 0)); };
  el.querySelectorAll('[data-m]').forEach(b => b.onclick = () => { ed.mana = b.dataset.m ? ed.mana + b.dataset.m : ''; otra(); });
  el.querySelector('#cmbNom').onchange = e => { ed.nombre = e.target.value; };
  const listo = () => { ed.nombre = el.querySelector('#cmbNom').value; return { id: ed.id || 'mio-' + Date.now().toString(36), nombre: nombreCombo(ed), cartas: ed.cartas, mana: ed.mana, vida: ed.vida || 0, ...(ed.biblioteca ? { biblioteca: ed.biblioteca } : {}) }; };
  el.querySelector('#cmbProbar').onclick = () => { const c = listo(); if (ed.id) guardarCombo(c); else VC.suelto = c; abrirCombo(c); };
  el.querySelector('#cmbGuardar').onclick = () => { guardarCombo(listo()); VC.ed = null; renderCombos(); aviso('Combo guardado en este navegador'); };
  const nuevo = el.querySelector('#cmbNuevo'); if (nuevo) nuevo.onclick = () => { VC.ed = null; renderCombos(); };
}

/* ---------- entrar y salir ---------- */
const comboAbierto = () => S.combo && (comboPorId(S.combo.id) || (VC.suelto && VC.suelto.id === S.combo.id ? VC.suelto : null));
function abrirCombo(c) {
  clearTimeout(guardarPend); guardarMesa();   // tu partida, tal como está (si ya estabas en un combo, no guarda nada)
  entrarACombo(c); cerrarHoja(); mostrarVista('mesa'); renderAll();
}
function dejarCombo() { salirDeCombo(); cerrarHoja(); renderAll(); aviso('Volviste a tu partida'); }

/* ---------- la barra sobre la mesa ---------- */
function renderBarraCombo() {
  if (comboTerminado()) aviso('Saliste del combo: esta es una partida nueva');
  const b = $('#comboBarra'), c = comboAbierto();
  $('#v-mesa').classList.toggle('con-combo', !!S.combo);
  b.hidden = !S.combo;
  if (!S.combo) return;
  const l = pasosDelCombo(c), i = S.combo.paso, v = COMBO.vuelta, ini = ((c && c.inicio) || []).length;
  const suma = v ? resumenVuelta(v).filter(x => x.k !== 'lanz' || Object.keys(v.gana).length === 1).map(x => x.texto(x.n)).join(', ') : '';
  const fin = finDeCombo(), gano = !!fin && fin.gano, cuesta = v ? costoVuelta(v) : '', acabo = l.length > 0 && i >= l.length;
  const bib = S.combo.biblioteca ? `<div class="cmb-bib"><span>Bibliotecas</span>${seatList().map(s => `<span>${s === 'you' ? 'Tú' : esc(pname(s).replace('Oponente ', 'O'))} <b>${zonaDe('lib', s).length}</b></span>`).join('')}</div>` : '';
  const res = fin && (gano || !v) ? `<div class="cmb-v"><b>${gano ? 'Ganaste.' : 'Listo.'}</b> ${esc(fin.texto)}</div>` : !v ? '' : v.dudas.length
    ? `<div class="cmb-v duda"><b>Parece un bucle, pero falta confirmarlo.</b> ${esc(v.dudas[0])}.</div>`
    : `<div class="cmb-v"><b>↻ Se puede repetir.</b> En cada vuelta: ${conMana(suma)}${v.crece ? ', y en la siguiente más' : ''}.${cuesta ? ` Gasta ${esc(cuesta)}.` : ''} <button class="btn chico" id="cbRep">¿Y si lo repito?</button></div>`;
  b.innerHTML = `<div class="cmb-cab"><b class="cmb-tit">${esc(S.combo.nombre)}</b>
      <button class="btn sec chico" id="cbInfo">Idea</button><button class="btn sec chico" id="cbRei">Reiniciar</button><button class="btn sec chico" id="cbSalir">Salir</button></div>
    ${bib}
    ${gano || acabo ? '' : l.length ? `<div class="cmb-paso"><span><b>${i < ini ? (l.length === ini ? `Paso ${i + 1} de ${ini}` : 'Para empezar') : `Paso ${i - ini + 1} de ${l.length - ini}`}.</b> ${conMana(l[i].t)}</span>
      <span class="cmb-bts"><button class="btn pri" id="cbPaso">Hacer este paso</button>${i === ini ? '<button class="btn" id="cbVuelta">Vuelta entera</button>' : ''}</span></div>`
    : v ? '' : `<div class="cmb-paso"><span>Juega tocando las cartas. Cuando la mesa vuelva a quedar igual y con algo de más, Playmat te avisa que encontraste un bucle.</span></div>`}
    ${res}`;
  const on = (id, fn) => { const e = b.querySelector('#' + id); if (e) e.onclick = fn; };
  on('cbPaso', () => jugarPasos(1));
  on('cbVuelta', () => jugarPasos(l.length - ini));
  on('cbRei', () => { hacer(() => reiniciarCombo(c), { preguntar: false }); aviso('El combo parte de nuevo'); });
  on('cbSalir', dejarCombo);
  on('cbInfo', () => abrirExplicacion(c));
  on('cbRep', () => abrirRepetir(v));
}
/** Hace n pasos escritos. Si uno no calza con la mesa, la deja como estaba y lo dice. */
function jugarPasos(n) {
  let falla = '';
  hacer(() => { try { while (n-- > 0 && !(finDeCombo() || {}).gano) { pasoDeCombo(comboAbierto()); mirarCombo(); } } catch (e) { falla = e.message; } }, { preguntar: false });
  if (falla) { deshacer(); deshacerEnCombo(); renderAll(); aviso(`Este paso no calza con la mesa: ${falla}. Reinicia el combo o sigue a mano.`, 'err'); }
}
function abrirExplicacion(c) {
  abrirHoja(esc(S.combo.nombre), cuerpo => {
    const pasos = (t, l) => (l && l.length ? `<h3>${t}</h3><ol class="cmb-ol">${l.map(p => `<li>${conMana(p.t)}</li>`).join('')}</ol>` : '');
    cuerpo.innerHTML = `${c && c.idea ? `<p>${conMana(c.idea)}</p><p class="cmb-gana">${esc(c.gana)}</p>` : ''}${c ? cartasComboHTML(c) + pasos(c.vuelta ? 'Para empezar' : 'Paso a paso', c.inicio) + pasos('Cada vuelta', c.vuelta) : ''}
      ${c && c.ojo ? `<h3>Ten en cuenta</h3><p>${conMana(c.ojo)}</p>` : ''}${c ? estadoComboHTML(c) : ''}
      <div class="fila">${c && pasosDelCombo(c).length ? '<button class="btn" id="exCor">Dónde se corta</button>' : ''}<button class="btn" id="exBit">Ver lo que ha pasado, con sus reglas</button></div>`;
    const cor = cuerpo.querySelector('#exCor'); if (cor) cor.onclick = () => abrirCortes(c);
    cuerpo.querySelector('#exBit').onclick = () => { cerrarHoja(); verLateral('bitacora'); };
  }, { nueva: true });
}
/** Lo que se juntaría repitiendo la vuelta: cuenta, no cambia la mesa. */
function abrirRepetir(v) {
  const moler = vueltasParaMoler(v), gana = vueltasParaGanar(v) || moler, tope = v.tope;
  let n = Math.max(1, Math.min(gana || 10, tope));
  abrirHoja('¿Y si lo repito?', cuerpo => {
    const pintar = () => {
      const l = resumenVuelta(v), rs = seatList().slice(1), quita = rs.some(s => v.gana['rival|' + s]);
      let bolsa = unoPorVuelta(v) ? n : 0;   // vueltas por repartir: uno por uno, hasta dejarlo en 0
      const quedan = s => {
        if (!unoPorVuelta(v)) return S.life[s] - n * (v.gana['rival|' + s] || 0);
        const d = Math.max(...rs.map(x => v.gana['rival|' + x] || 0)), k = Math.min(bolsa, Math.ceil(Math.max(0, S.life[s]) / d));
        bolsa -= k; return S.life[s] - k * d;
      };
      cuerpo.querySelector('#rpRes').innerHTML = `<ul class="cmb-tot">${l.map(x => `<li>${conMana(x.texto(x.n * n))}</li>`).join('')}</ul>
        ${quita ? `<p>${rs.map(s => { const q = quedan(s); return `${esc(pname(s))}: <b>${q <= 0 ? 'sin vidas' : `${q.toLocaleString('es')} vidas`}</b>`; }).join(' · ')}</p>` : ''}
        ${moler ? `<p>${rs.map(s => { const q = zonaDe('lib', s).length - n * v.gana['molida|' + s]; return `${esc(pname(s))}: <b>${q <= 0 ? 'sin biblioteca' : `${q} en la biblioteca`}</b>`; }).join(' · ')}</p>` : ''}
        ${(comboPorId(S.combo.id) || {}).alRepetir ? `<p>${esc(comboPorId(S.combo.id).alRepetir)}</p>` : ''}
        ${v.gasta.biblioteca ? `<p>Gasta ${(v.gasta.biblioteca * n).toLocaleString('es')} de las ${S.lib.you.length} cartas de tu biblioteca.</p>` : ''}
        ${v.gasta.vida ? `<p>Te cuesta ${(v.gasta.vida * n).toLocaleString('es')} vidas: quedas con ${(S.life.you - v.gasta.vida * n).toLocaleString('es')}.</p>` : ''}`;
    };
    cuerpo.innerHTML = `<label class="campo-et" for="rpN">Vueltas más</label><div class="fila"><input id="rpN" type="number" inputmode="numeric" min="1" value="${n}" style="width:130px">
        ${[...new Set([gana, 10, 100, 1000].filter(x => x && x <= tope))].map(x => `<button class="chip-btn" data-n="${x}">${x === gana ? `${x.toLocaleString('es')}: ganas` : x.toLocaleString('es')}</button>`).join('')}</div>
      <div id="rpRes" class="panel"></div>
      ${v.crece ? '<p class="chica">Cada vuelta suma más que la anterior, así que el total real es mayor que este.</p>' : ''}
      ${tope < Infinity ? `<p class="chica">Gasta algo que se acaba: alcanza para ${tope.toLocaleString('es')} vueltas más.</p>` : ''}
      <h3>En una mesa de verdad</h3>
      <div class="find note"><span class="s">·</span>Muestras una vuelta y dices cuántas veces la repites: un número, no «infinito» ${reglaHTML('733.2a')}</div>
      <div class="find note"><span class="s">·</span>Los demás pueden aceptar o decir en qué momento hacen algo distinto ${reglaHTML('733.2b')}</div>
      <div class="find note"><span class="s">·</span>Si nada en el bucle es opcional y nadie puede cortarlo, la partida es un empate ${reglaHTML('733.4')}</div>
      <p class="chica muted">Es una cuenta: la mesa no cambia.</p>`;
    const inp = cuerpo.querySelector('#rpN'), poner = x => { n = Math.max(1, Math.min(tope, 1e9, Math.floor(x) || 1)); pintar(); };
    inp.oninput = () => poner(+inp.value);
    cuerpo.querySelectorAll('[data-n]').forEach(b => b.onclick = () => { inp.value = b.dataset.n; poner(+b.dataset.n); });
    pintar();
  }, { nueva: true });
}
