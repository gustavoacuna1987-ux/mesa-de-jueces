/* Pruebas de la Mesa de Jueces. Corren en el navegador (y en GitHub Actions con Chrome sin ventana).
   Al terminar, el título de la página pasa a «CI:OK …» o «CI:FALLA …» (lo lee pruebas/correr-chrome.py). */
'use strict';
const RESULTADOS = [];
function prueba(nombre, fn) { RESULTADOS.push({ nombre, fn }); }
function igual(a, b, msg) { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${msg || 'distintos'}: esperaba ${JSON.stringify(b)} y obtuve ${JSON.stringify(a)}`); }
function cierto(v, msg) { if (!v) throw new Error(msg || 'esperaba verdadero'); }
const espera = ms => new Promise(r => setTimeout(r, ms));
async function hasta(cond, ms = 20000, msg = 'tiempo agotado') { const t0 = Date.now(); while (!cond()) { if (Date.now() - t0 > ms) throw new Error(msg); await espera(50); } }

/* ---------- ayudas ---------- */
function mesaUlalek() {
  S.fmt = 'commander'; mesaNueva();
  for (const n of ['Ulalek, Fused Atrocity', 'Echoes of Eternity', 'Echoes of Eternity']) agregarAlCampo('you', n);
  agregarAMano('you', 'Glaring Fleshraker');
}
const peor = e => e.lvl;

/* =========================================================================
   DATOS
   ========================================================================= */
prueba('Los datos cargan: cartas, reglas y búsqueda por nombre', () => {
  cierto(DB.cards.length > 30000, 'pocas cartas: ' + DB.cards.length);
  cierto(DB.rules.length > 3000, 'pocas reglas');
  igual(cardByName('ulalek, fused atrocity').n, 'Ulalek, Fused Atrocity');
  igual(cardByName('Fire // Ice').n.split(' // ')[0], 'Fire');
  cierto(DB.ruleByN.has('603.3b'), 'falta la regla 603.3b');
});

/* =========================================================================
   SIMULADOR DE PILA (comportamiento de la v5)
   ========================================================================= */
prueba('Simulador: Ulalek + 2× Echoes → Glaring Fleshraker da 7 disparos, 84 de daño y 35 órdenes (como la v5)', () => {
  Object.assign(PZ, { perms: ['Ulalek, Fused Atrocity', 'Echoes of Eternity', 'Echoes of Eternity'], spell: 'Glaring Fleshraker', seats: 4, life: 40, budget: 0 });
  const r = construirPila();
  igual(r.pila.length, 7, 'disparos');
  igual(r.pila.filter(x => x.optional).length, 3, 'opcionales (Ulalek)');
  const res = simular(r.pila, 0, 4000);
  igual(res.dmg, 84, 'daño con el orden de partida');
  igual(permutacionesDistintas(r.pila).length, 35, 'órdenes distintos');
  const todos = permutacionesDistintas(r.pila).map(p => simular(p, 0, 2500).dmg);
  igual(Math.max(...todos), 570, 'mejor orden');
  igual(Math.min(...todos), 84, 'peor orden');
});

/* =========================================================================
   MOTOR EN LA MESA
   ========================================================================= */
prueba('Mesa: lanzar Glaring Fleshraker pone 7 disparos sobre el hechizo y vaciar la pila da 84', () => {
  mesaUlalek();
  const e = actCast('you', 'Glaring Fleshraker');
  cierto(e.lvl !== 'err', 'el lanzamiento no debía ser ilegal');
  igual(S.stack.length, 8, 'objetos en la pila');
  igual(S.stack[0].kind, 'spell', 'el hechizo queda al fondo');
  actResolveAll(5000);
  igual(S.stack.length, 0, 'pila vacía');
  igual(S.tally.dmg.opp, 84, 'daño a cada oponente');
  igual(S.life.opp, 40 - 84, 'vidas del oponente');
});
prueba('Timing: criatura fuera de la fase principal es ilegal (CR 117.1a)', () => {
  mesaUlalek(); S.step = 4;   // inicio del combate
  const e = actCast('you', 'Glaring Fleshraker');
  igual(e.lvl, 'err');
  cierto(e.findings.some(f => f.rule === '117.1a'), 'debía citar 117.1a');
  igual(S.stack.length, 0, 'no debe quedar en la pila');
});
prueba('Tierras: la segunda tierra del turno es ilegal (CR 305.2)', () => {
  S.fmt = 'modern'; mesaNueva();
  agregarAMano('you', 'Wastes'); agregarAMano('you', 'Wastes');
  igual(actLand('you', 'Wastes').lvl === 'err', false, 'la primera era legal');
  const e = actLand('you', 'Wastes');
  igual(e.lvl, 'err');
  cierto(e.findings.some(f => f.rule === '305.2'));
});
prueba('Instantáneo en combate con prioridad: legal', () => {
  S.fmt = 'modern'; mesaNueva(); S.step = 5;
  agregarAMano('you', 'Lightning Bolt');
  cierto(actCast('you', 'Lightning Bolt').lvl !== 'err');
});
prueba('probar() no cambia nada y anticipa el veredicto', () => {
  mesaUlalek(); S.step = 4;
  const antes = serializar();
  const v = probar(() => actCast('you', 'Glaring Fleshraker'));
  igual(v.lvl, 'err'); igual(v.regla, '117.1a');
  igual(serializar(), antes, 'el estado cambió');
});
prueba('Muere: el permanente va al cementerio; una ficha deja de existir (CR 111.7)', () => {
  S.fmt = 'modern'; mesaNueva();
  const q = agregarAlCampo('you', 'Glaring Fleshraker');
  moverPermanente(q.id, 'gy');
  igual(S.gy.you, ['Glaring Fleshraker']);
  const t = agregarAlCampo('you', 'Eldrazi Spawn'); t.token = true;
  const e = moverPermanente(t.id, 'gy');
  igual(S.gy.you.length, 1, 'la ficha no queda en el cementerio');
  cierto(e.findings.some(f => f.rule === '111.7'));
});
prueba('Habilidades activadas: maná de Sol Ring y de Wastes', () => {
  const h = habilidadesActivadas(cardByName('Sol Ring'));
  igual(h.length, 1); igual(h[0].tipo, 'mana'); igual(manaQueAgrega(h[0].efecto), 'CC');
  igual(manaQueAgrega(habilidadesActivadas(cardByName('Wastes'))[0].efecto), 'C');
  S.fmt = 'modern'; mesaNueva();
  const w = agregarAlCampo('you', 'Wastes');
  activarHabilidad('you', w.id, habilidadesActivadas(w.card)[0]);
  igual(S.pool.you, 'C'); igual(w.tapped, true);
  igual(S.stack.length, 0, 'el maná no usa la pila');
});
prueba('Contrarrestar: el hechizo sale de la pila y va al cementerio (CR 701.6a)', () => {
  S.fmt = 'modern'; mesaNueva();
  agregarAMano('you', 'Lightning Bolt');
  actCast('you', 'Lightning Bolt');
  quitarDeLaPila(S.stack[0].id);
  igual(S.stack.length, 0); igual(S.gy.you, ['Lightning Bolt']);
});

/* =========================================================================
   GUARDAR Y DESHACER
   ========================================================================= */
prueba('Guardar y restaurar la mesa conserva cartas, pila y vidas', () => {
  mesaUlalek(); actCast('you', 'Glaring Fleshraker'); S.life.opp = 33;
  const txt = serializar();
  mesaNueva();
  restaurar(txt);
  igual(S.stack.length, 8); igual(S.life.opp, 33);
  igual(S.bf.you[0].card.n, 'Ulalek, Fused Atrocity');
  cierto(S.stack[0].card === cardByName('Glaring Fleshraker'), 'la carta del hechizo se recupera de la base');
});
prueba('Deshacer vuelve al estado anterior y rehacer lo repite', () => {
  mesaUlalek(); MESA.deshacer = []; MESA.rehacer = [];
  marcarDeshacer(); actCast('you', 'Glaring Fleshraker');
  igual(S.stack.length, 8);
  cierto(deshacer()); igual(S.stack.length, 0); igual(S.hand.you, ['Glaring Fleshraker']);
  cierto(rehacer()); igual(S.stack.length, 8);
});

/* =========================================================================
   MAZOS: ManaBox, Moxfield, Arena, CSV
   ========================================================================= */
const MANABOX_TXT = `Commander
1 Ulalek, Fused Atrocity (MH3) 208 *F*

Deck
1 Echoes of Eternity (MH3) 4
1 Sol Ring (C21) 263
30 Wastes (OGW) 184

Sideboard
1 Glaring Fleshraker (MH3) 7

Maybeboard
1 Kozilek, the Great Distortion (OGW) 4`;
prueba('ManaBox (texto): comandante, mazo, banquillo; ignora el maybeboard y las marcas de foil', () => {
  const m = leerMazo(MANABOX_TXT);
  igual(m.formato, 'texto');
  igual(m.cmd.map(c => c.n), ['Ulalek, Fused Atrocity']);
  igual(m.main.map(x => [x.qty, x.card.n]), [[1, 'Echoes of Eternity'], [1, 'Sol Ring'], [30, 'Wastes']]);
  igual(m.side.map(x => x.card.n), ['Glaring Fleshraker']);
  igual(m.bad, []);
  igual(formatoSugerido(m), 'commander');
});
prueba('ManaBox (texto, «// COMMANDER»): la línea en blanco cierra el comandante y lo que sigue es el mazo', () => {
  const m = leerMazo(`// COMMANDER\n1 Ulalek, Fused Atrocity (M3C) 143 *F*\n\n1 Desolation Twin (PBFZ) 6s *F*\n1 Timeless Lotus (PDMU) 239p\n1 Snow-Covered Island (KHM) 278 *F*\n1 Sol Ring (M3C) 305\n \n`);
  igual(m.cmd.map(c => c.n), ['Ulalek, Fused Atrocity']);
  igual(m.main.map(x => x.card.n), ['Desolation Twin', 'Timeless Lotus', 'Snow-Covered Island', 'Sol Ring']);
  igual(m.side, []); igual(m.bad, []);
});
prueba('ManaBox (CSV): columnas Name y Quantity, comillas y foil', () => {
  const csv = `Name,Set code,Set name,Collector number,Foil,Rarity,Quantity,ManaBox ID,Scryfall ID,Purchase price
"Ulalek, Fused Atrocity",MH3,Modern Horizons 3,208,foil,mythic,1,101,aaa,12.5
Sol Ring,C21,Commander 2021,263,normal,uncommon,1,102,bbb,1
Wastes,OGW,Oath of the Gatewatch,184,normal,common,30,103,ccc,0.1`;
  const m = leerMazo(csv);
  igual(m.formato, 'csv');
  igual(m.main.map(x => [x.qty, x.card.n]), [[1, 'Ulalek, Fused Atrocity'], [1, 'Sol Ring'], [30, 'Wastes']]);
  igual(m.bad, []);
});
prueba('CSV con columna de sección: el comandante se reconoce', () => {
  const m = leerMazo(`Count,Name,Board\n1,"Ulalek, Fused Atrocity",Commander\n1,Sol Ring,Mainboard\n2,Island,Sideboard`);
  igual(m.cmd.map(c => c.n), ['Ulalek, Fused Atrocity']);
  igual(m.main.length, 1); igual(m.side[0].qty, 2);
});
prueba('Arena: la línea en blanco separa el banquillo', () => {
  const m = leerMazo(`Deck\n4 Lightning Bolt (2X2) 117\n20 Mountain\n\nSideboard\n2 Pyroblast`);
  igual(m.main.map(x => x.qty), [4, 20]); igual(m.side.map(x => x.card.n), ['Pyroblast']);
  const m2 = leerMazo(`4 Lightning Bolt\n20 Mountain\n\n2 Pyroblast`);
  igual(m2.side.map(x => x.card.n), ['Pyroblast']);
});
prueba('Texto plano con líneas en blanco entre grupos grandes: todo es mazo', () => {
  const m = leerMazo(`1 Sol Ring\n1 Arcane Signet\n\n20 Wastes\n10 Island`);
  igual(m.side.length, 0); igual(m.main.reduce((s, x) => s + x.qty, 0), 32);
});
prueba('Moxfield: «1x», etiquetas y nombres de doble cara', () => {
  const m = leerMazo(`1x Sol Ring (C21) 263 #ramp\n1 Fire // Ice\n1 Delver of Secrets // Insectile Aberration\n1 Carta Que No Existe`);
  igual(m.main.length, 3); igual(m.bad.map(b => b.name), ['Carta Que No Existe']);
});
prueba('Análisis de Commander: identidad de color y singleton', () => {
  const m = leerMazo(`Commander\n1 Ulalek, Fused Atrocity\nDeck\n2 Sol Ring\n10 Wastes\n1 Lightning Bolt`);
  const a = analizarMazo(m, 'commander');
  cierto(a.problemas.some(p => p[1] === '903.5b'), 'singleton');
  cierto(!a.problemas.some(p => p[1] === '903.4'), 'Ulalek tiene los cinco colores: Lightning Bolt cabe');
  const m2 = leerMazo(`Commander\n1 Kozilek, the Great Distortion\nDeck\n1 Lightning Bolt`);
  cierto(analizarMazo(m2, 'commander').problemas.some(p => p[1] === '903.4'), 'Kozilek es incoloro: Bolt no cabe');
});

/* =========================================================================
   LA PÁGINA COMPLETA (en un marco): cargar, ejemplo, lanzar, analizar, aplicar
   ========================================================================= */
async function pruebaPagina() {
  const f = document.createElement('iframe');
  document.body.appendChild(f);
  localStorage.removeItem('mdj.mesa.v1');
  f.src = '../web/index.html#mesa';
  await hasta(() => f.contentWindow && f.contentWindow.document.querySelector('#app') && !f.contentWindow.document.querySelector('#app').hidden, 60000, 'la página no terminó de cargar');
  const w = f.contentWindow, d = w.document;
  const W = expr => w.eval(expr);   // const/let de la página no cuelgan de window
  w.cargarEjemplo('ulalek');
  igual(W('S').hand.you, ['Glaring Fleshraker'], 'mano del ejemplo');
  d.querySelector('[data-mano="you"]').click();
  await hasta(() => !d.querySelector('#hoja').hidden);
  const lanzar = d.querySelector('[data-op="lanzar"]');
  cierto(lanzar && !lanzar.classList.contains('malo'), 'la opción Lanzar debía estar disponible');
  lanzar.click();
  igual(W('S').stack.length, 8, 'pila tras lanzar');
  cierto(d.querySelector('#aAnalizar'), 'falta el botón Analizar el orden');
  d.querySelector('#aAnalizar').click();
  await hasta(() => d.querySelector('#pzImpacto .pzbig'));
  cierto(/\b84\b/.test(d.querySelector('#pzImpacto .pzbig').textContent), 'el análisis debía mostrar 84');
  d.querySelector('[data-pztab="rank"]').click();
  d.querySelector('#pzRankGo').click();
  await hasta(() => d.querySelector('#pzAplicarMejor'));
  cierto(/Mejor posible: 570/.test(d.querySelector('#pzRankOut').textContent), 'el mejor orden debía dar 570');
  d.querySelector('#pzAplicarMejor').click();
  igual(d.querySelector('#hoja').hidden, true, 'la hoja se cierra al aplicar');
  const tope = W('S').stack[W('S').stack.length - 1];
  igual(tope.card.n, 'Ulalek, Fused Atrocity', 'con el mejor orden, Ulalek queda arriba');
  w.actResolveAll(20000);
  igual(W('S').stack.length, 0, 'la pila se vacía');
  igual(W('S').tally.dmg.opp, 570, 'daño real en la mesa con el mejor orden');
  cierto(w.deshacer(), 'deshacer'); w.renderAll();
  igual(W('S').stack.length, 8, 'deshacer vuelve a antes de vaciar… (la pila ordenada)');
  // bitácora con reglas clicables
  cierto(d.querySelectorAll('#panelBitacora .regla').length > 0, 'la bitácora cita reglas');
  d.querySelector('#panelBitacora .regla').click();
  await hasta(() => !d.querySelector('#hoja').hidden && /Regla/.test(d.querySelector('#hojaTitulo').textContent));
  w.cerrarHoja();
  // importar un mazo de ManaBox y usarlo
  w.mostrarVista('mazos');
  d.querySelector('#mzTexto').value = MANABOX_TXT;
  d.querySelector('#mzGuardar').click();
  cierto(W('MAZOS').lista.some(m => m.nombre === 'Ulalek, Fused Atrocity'), 'el mazo se guardó con el nombre del comandante');
  w.mostrarVista('mesa');
  cierto(d.querySelector('[data-mazo-de="you"]'), 'aparece el botón Mazo en la mesa');
  localStorage.removeItem('mdj.mesa.v1'); localStorage.removeItem('mdj.mazos.v1');
  f.remove();
}

/* =========================================================================
   CORRER
   ========================================================================= */
(async function correr() {
  const lista = document.getElementById('lista');
  let fallas = 0;
  const anotar = (nombre, err) => {
    const li = document.createElement('li');
    li.className = err ? 'mal' : 'ok';
    li.textContent = (err ? '✕ ' : '✓ ') + nombre + (err ? ' — ' + err.message : '');
    lista.appendChild(li);
    if (err) { fallas++; console.error(nombre, err); }
  };
  try {
    indexarReglas(await bajarGz(RUTA_DATOS + 'reglas.json.gz'));
    indexarCartas(await bajarGz(RUTA_DATOS + 'cartas.json.gz'));
  } catch (e) { anotar('Cargar los datos', e); }
  for (const p of RESULTADOS) { try { await p.fn(); anotar(p.nombre); } catch (e) { anotar(p.nombre, e); } }
  try { await pruebaPagina(); anotar('Página completa: ejemplo → lanzar → analizar → mejor orden (570) → deshacer → importar mazo'); }
  catch (e) { anotar('Página completa', e); }
  const total = RESULTADOS.length + 1;
  document.getElementById('res').textContent = fallas ? `${fallas} de ${total} pruebas fallaron` : `Las ${total} pruebas pasaron`;
  document.getElementById('res').className = fallas ? 'mal' : 'ok';
  const lineas = [...lista.children].map(li => li.textContent);
  document.title = (fallas ? 'CI:FALLA ' : 'CI:OK ') + lineas.join(' · ');
})();
