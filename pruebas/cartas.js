/* Una prueba por carta (etapa 4 de «Ordenar el motor», PLAN.md): qué se juega y cómo debe quedar la mesa.
   Lo esperado sale de leer la carta y el reglamento, no de lo que responde el motor.
   Las ayudas (igual, cierto, mesaConBiblioteca, resolver1…) están en pruebas.js, que corre esta lista. */
'use strict';
const CARTAS = [];
/** nombres: la carta o cartas que prueba; que: la jugada y su resultado, en simple. */
function carta(nombres, que, fn) {
  const l = [].concat(nombres);
  CARTAS.push({ nombre: `Carta: ${l.length > 3 ? `${l.slice(0, 2).join(', ')} y ${l.length - 2} más` : l.join(', ')} — ${que}`,
    fn: () => { for (const n of l) cierto((cardByName(n) || {}).n && cardByName(n).n.split(' // ')[0] === n, 'no existe ' + n); return fn(l); } });
}

/* ---------- ayudas ---------- */
const BIB = ['Wastes', 'Matter Reshaper', 'Swamp', 'Sol Ring', 'Forest', 'Island', 'Plains', 'Mountain', 'Cultivate', 'Wastes'];
/** Mesa de Commander de 4, en tu fase principal, con esa reserva. */
function mesaCarta(pool = '', { lib = BIB, mano = [], gy = [] } = {}) {
  mesaConBiblioteca(lib); S.pool.you = pool; S.hand.you = mano.slice(); S.gy.you = gy.slice(); S.pend = [];
}
/** Pone un permanente que ya estaba (sin mareo y sin sus disparos de entrar). */
const hay = (n, p = 'you') => { const q = agregarAlCampo(p, n); q.sick = false; return q; };
/** Lanza de la mano y exige que se pueda. */
const lanzaBien = (n, o) => { const e = lanza(n, o); cierto(e.lvl !== 'err', `${n}: ${mensajes(e)}`); return e; };
/** Resuelve hasta vaciar la pila o hasta que haya que decidir algo. */
function resuelve(max = 40) { let e = null; while (S.stack.length && !(S.pend || []).length && max-- > 0) { S.passes = passesNeeded(); e = actResolve(); } return e; }
const enCampo = (n, p = 'you') => S.bf[p].filter(q => q.name.replace(/ \((?:ficha|copia)\)$/, '') === n);
const elQue = (n, p = 'you') => { const q = enCampo(n, p)[0]; cierto(q, `${n} no está en el campo de ${p}: ${S.bf[p].map(x => x.name).join(', ')}`); return q; };
const cuantos = (re, p = 'you') => S.bf[p].filter(q => re.test(q.name)).length;
const vidas = () => seatList().map(s => S.life[s]);
const pt = q => `${poderDe(q)}/${resistenciaDe(q)}`;
const pendiente = tipo => { const d = (S.pend || []).find(x => x.tipo === tipo); cierto(d, `falta decidir «${tipo}»: ${(S.pend || []).map(x => x.tipo).join()} · pila ${S.stack.map(o => o.name).join(' < ')}`); return d; };
/** Activa la habilidad cuyo texto contiene `trozo`. */
function activa(q, trozo, mas = {}) {
  const h = habilidadesDePerm(q).find(x => `${x.coste}: ${x.efecto}`.includes(trozo));
  cierto(h, `${q.name} no tiene «${trozo}»: ${habilidadesDePerm(q).map(x => `${x.coste}: ${x.efecto}`).join(' / ')}`);
  const { color = null, ...resto } = mas;
  return activarHabilidad('you', q.id, { ...h, ...resto }, color);
}
const activaBien = (q, trozo, mas) => { const e = activa(q, trozo, mas); cierto(e.lvl !== 'err', `${q.name}: ${mensajes(e)}`); return e; };
/** Lo que agrega al girarla: la reserva que queda, partiendo de cero, con la carta enderezada. */
function manaDe(q, trozo, color) { S.pool.you = ''; q.tapped = false; activaBien(q, trozo, { color }); return S.pool.you; }
/** Elige objetivos del objeto de la pila cuyo nombre contiene `trozo`: un grupo por objetivo pedido. */
function apunta(trozo, ...grupos) {
  const o = [...S.stack].reverse().find(x => x.name.includes(trozo) && faltanObjetivos(x));
  cierto(o, `nadie espera objetivos con «${trozo}»: ${S.stack.map(x => x.name).join(' < ')}`);
  const sp = objetivosPedidos(o);
  const e = elegirObjetivos(o.id, sp.map((s, i) => [].concat(grupos[i] || []).map(q => {
    const c = candidatosObjetivo(o, s).find(x => (q.id ? x.id === q.id : x.nombre === q));
    cierto(c, `${q.name || q} no es un objetivo legal de ${o.name}`); return c;
  })));
  cierto(e.lvl !== 'err', mensajes(e)); return o;
}
const puedeApuntar = trozo => { const o = S.stack.find(x => x.name.includes(trozo) && faltanObjetivos(x)); return o ? candidatosObjetivo(o, objetivosPedidos(o)[0]).map(c => c.nombre).sort() : null; };
/** Llega de verdad a ese paso del turno de `quien`, con sus disparos. */
function empieza(k, quienJuega = 'you') {
  S.active = quienJuega; S.priority = quienJuega; S.stack = []; S.step = PASO_DE(k) - 1;
  const st = window.setTimeout, luego = [];   // los disparos del paso van en un setTimeout de 0: aquí, apenas avanza
  window.setTimeout = f => { luego.push(f); return 0; };
  try { actNoResponse(); luego.forEach(f => f()); } finally { window.setTimeout = st; }
  igual(step().k, k);
}
/** Ataca con esas criaturas; deja los disparos en la pila. */
function ataca(...qs) { S.stack = []; S.step = PASO_DE('attack'); const e = actAttack(qs.map(q => q.id)); cierto(e.lvl !== 'err', mensajes(e)); return e; }
/** Sin bloqueos ni más disparos, hasta el daño. */
const pega = () => pasarHasta('damage');
const busca = n => { const e = cumplirBusqueda(pendiente('buscar').id, n); return e; };
const paraBuscar = () => [...new Set(candidatosBusqueda(pendiente('buscar')).map(c => c.n))].sort();

/* =========================================================================
   LO QUE CUESTA CADA CARTA: con el maná justo se lanza y no sobra nada; con uno menos, no
   ========================================================================= */
const COSTES_CARTA = {
  'Sol Ring': 'C', 'World Map': 'C', 'Arcane Signet': 'CC', 'Lightning Greaves': 'CC', 'Aetheric Amplifier': 'CCC', 'Basalt Monolith': 'CCC', 'Chromatic Lantern': 'CCC',
  "Herald's Horn": 'CCC', "Urza's Incubator": 'CCC', 'Hedron Archive': 'CCCC', 'Thran Dynamo': 'CCCC', 'Solemn Simulacrum': 'CCCC', 'Roaming Throne': 'CCCC',
  'Forsaken Monument': 'CCCCC', 'Timeless Lotus': 'CCCCC', 'Dreamstone Hedron': 'CCCCCC', 'Ingenuity Engine': 'CCCCCCC', 'All Is Dust': 'CCCCCCC',
  'Ancient Stirrings': 'G', 'Awakening Zone': 'CCG', "Garruk's Uprising": 'CCG', 'Path of Annihilation': 'CCCG', 'Sowing Mycospawn': 'CCCG', 'Basking Broodscale': 'CG',
  'Hope-Ender Coatl': 'CCU', "Kozilek's Unsealing": 'CCU', "Ugin's Binding": 'CCU', 'Imprisoned in the Moon': 'CCU', 'Mutated Cultist': 'CCB', 'Snapping Voidcraw': 'CGU',
  'Sire of Stagnation': 'CCCCUB', "Titans' Vanguard": 'CCCRG', 'Hideous Taskmaster': 'CCCCCCR', 'World Breaker': 'CCCCCCG', 'Ulalek, Fused Atrocity': 'WUBRG',
  'Matter Reshaper': 'CCC', 'Glaring Fleshraker': 'CCC', 'It That Heralds the End': 'CC', 'Wastescape Battlemage': 'CC', 'Eldrazi Confluence': 'CCCC', 'Echoes of Eternity': 'CCCCCC',
  'Conduit of Ruin': 'CCCCCC', 'Ugin, the Ineffable': 'CCCCCC', 'Devourer of Destiny': 'CCCCCCC', 'Nulldrifter': 'CCCCCCC', 'Sire of Seven Deaths': 'CCCCCCC',
  'Spawnbed Protector': 'CCCCCCC', 'Twins of Discord': 'CCCCCCC', 'Ugin, Eye of the Storms': 'CCCCCCC', 'Eldrazi Conscription': 'CCCCCCCC', "Ulamog's Crusher": 'CCCCCCCC',
  'Artisan of Kozilek': 'CCCCCCCCC', 'Desolation Twin': 'CCCCCCCCCC', 'Ulamog, the Ceaseless Hunger': 'CCCCCCCCCC', 'Ulamog, the Defiler': 'CCCCCCCCCC',
  'Pathrazer of Ulamog': 'CCCCCCCCCCC', 'Emrakul, the Promised End': 'CCCCCCCCCCCCC', 'Everflowing Chalice': '',
};
for (const [n, pool] of Object.entries(COSTES_CARTA)) CARTAS.push({ nombre: `Coste: ${n} se paga con ${pool || 'nada'}`, fn: () => {
  mesaCarta(pool); hay('Grizzly Bears'); hay('Grizzly Bears', 'opp');
  lanzaBien(n); igual(S.pool.you, '', 'no sobra ni falta');
  cierto(S.stack.some(o => o.kind === 'spell' && o.name === n), 'queda en la pila');
  if (pool.length < 2) return;   // con la reserva vacía Playmat no cobra: supone que pagas en la mesa
  mesaCarta(pool.slice(1)); hay('Grizzly Bears'); hay('Grizzly Bears', 'opp');
  const v = probar(() => { S.hand.you.push(n); return lanzarDesdeMano('you', n); });
  cierto(v.lvl !== 'ok', `con uno menos (${pool.slice(1)}) no debía estar bien`);
} });
/* Lo incoloro de verdad: {C} no se paga con colores (CR 107.4c) */
carta(['Matter Reshaper', 'Glaring Fleshraker', 'It That Heralds the End', 'Wastescape Battlemage', 'Eldrazi Confluence', 'Echoes of Eternity', 'Devourer of Destiny'], '{C} no se paga con maná de color', l => {
  for (const n of l) { mesaCarta('GGGGGGG'); hay('Grizzly Bears'); cierto(probar(() => { S.hand.you.push(n); return lanzarDesdeMano('you', n); }).lvl !== 'ok', n); }
});

/* =========================================================================
   TIERRAS Y PIEDRAS DE MANÁ
   ========================================================================= */
carta(['Plains', 'Island', 'Swamp', 'Mountain', 'Forest', 'Wastes', 'Snow-Covered Plains', 'Snow-Covered Island', 'Snow-Covered Swamp', 'Snow-Covered Mountain', 'Snow-Covered Forest'], 'se juega y da su maná', l => {
  l.forEach((n, i) => {
    mesaCarta(); S.hand.you = [n]; cierto(actLand('you', n).lvl !== 'err'); igual(S.hand.you, []);
    const q = elQue(n); cierto(!q.tapped); activaBien(q, 'Add');
    igual(S.pool.you, 'WUBRGCWUBRG'[i], n); cierto(q.tapped);
  });
});
carta(['Adarkar Wastes', 'Underground River', 'Sulfurous Springs', 'Karplusan Forest', 'Brushland', 'Caves of Koilos', 'Shivan Reef', 'Llanowar Wastes', 'Battlefield Forge', 'Yavimaya Coast'], '{C} gratis; cualquiera de sus dos colores hace 1 de daño', l => {
  const COL = ['WU', 'UB', 'BR', 'RG', 'GW', 'WB', 'UR', 'BG', 'RW', 'GU'];
  l.forEach((n, i) => {
    mesaCarta(); S.hand.you = [n]; actLand('you', n); const q = elQue(n);
    igual([manaDe(q, 'Add {C}'), S.life.you], ['C', 40], n);
    igual([manaDe(q, 'deals 1 damage', COL[i][0]), S.life.you], [COL[i][0], 39], n);
    igual([manaDe(q, 'deals 1 damage', COL[i][1]), S.life.you], [COL[i][1], 38], n);
  });
});
carta(['Talisman of Progress', 'Talisman of Dominance', 'Talisman of Indulgence', 'Talisman of Impulse', 'Talisman of Unity', 'Talisman of Hierarchy', 'Talisman of Creativity', 'Talisman of Resilience', 'Talisman of Conviction', 'Talisman of Curiosity'], 'cuesta 2; {C} gratis; sus colores hacen 1 de daño', l => {
  const COL = ['WU', 'UB', 'BR', 'RG', 'GW', 'WB', 'UR', 'BG', 'RW', 'GU'];
  l.forEach((n, i) => {
    mesaCarta('CC'); lanzaBien(n); igual(S.pool.you, ''); resuelve(); const q = elQue(n);
    igual([manaDe(q, 'Add {C}'), S.life.you], ['C', 40], n);
    igual([manaDe(q, 'deals 1 damage', COL[i][0]), S.life.you], [COL[i][0], 39], n);
    igual([manaDe(q, 'deals 1 damage', COL[i][1]), S.life.you], [COL[i][1], 38], n);
  });
});
carta(['Temple of Enlightenment', 'Temple of Deceit', 'Temple of Malice', 'Temple of Abandon', 'Temple of Plenty', 'Temple of Silence', 'Temple of Epiphany', 'Temple of Malady', 'Temple of Triumph', 'Temple of Mystery'], 'entra girado, adivina 1 y da sus dos colores', l => {
  const COL = ['WU', 'UB', 'BR', 'RG', 'GW', 'WB', 'UR', 'BG', 'RW', 'GU'];
  l.forEach((n, i) => {
    mesaCarta(); S.hand.you = [n]; actLand('you', n); const q = elQue(n); cierto(q.tapped, n);
    resuelve(); cumplirAdivinar(pendiente('adivinar').id, [{ nombre: 'Wastes', destino: 'fondo' }]);
    igual([S.lib.you[0], S.lib.you.length], ['Matter Reshaper', 10], n);
    igual([manaDe(q, 'Add', COL[i][0]), manaDe(q, 'Add', COL[i][1]), S.life.you], [COL[i][0], COL[i][1], 40], n);
  });
});
carta(['Flooded Strand', 'Polluted Delta', 'Bloodstained Mire', 'Wooded Foothills', 'Windswept Heath', 'Marsh Flats', 'Scalding Tarn', 'Verdant Catacombs', 'Arid Mesa', 'Misty Rainforest'], '1 vida y se sacrifica; busca cualquiera de sus dos tipos, básica o no, y entra enderezada', l => {
  const T = [['Plains', 'Island'], ['Island', 'Swamp'], ['Swamp', 'Mountain'], ['Mountain', 'Forest'], ['Forest', 'Plains'], ['Plains', 'Swamp'], ['Island', 'Mountain'], ['Swamp', 'Forest'], ['Mountain', 'Plains'], ['Forest', 'Island']];
  l.forEach((n, i) => {
    mesaCarta('', { lib: ['Plains', 'Island', 'Swamp', 'Mountain', 'Forest', 'Wastes', 'Sol Ring'] }); const q = hay(n);
    activaBien(q, 'Search'); igual([S.life.you, S.gy.you, S.bf.you.length], [39, [n], 0], n);
    resuelve(); igual(paraBuscar(), T[i].slice().sort(), n);
    busca(T[i][0]); cierto(!elQue(T[i][0]).tapped, n); igual(S.lib.you.length, 6, n);
  });
  mesaCarta('', { lib: ['Breeding Pool', 'Wastes'] }); activaBien(hay('Misty Rainforest'), 'Search'); resuelve(); igual(paraBuscar(), ['Breeding Pool'], 'no básica con el tipo');
});
carta(['Bountiful Landscape', 'Contaminated Landscape', 'Deceptive Landscape', 'Foreboding Landscape', 'Perilous Landscape', 'Seething Landscape', 'Shattered Landscape', 'Sheltering Landscape', 'Tranquil Landscape', 'Twisted Landscape'], 'da {C}; se sacrifica por una de sus tres básicas, girada; ciclo con sus tres colores', l => {
  const B = { W: 'Plains', U: 'Island', B: 'Swamp', R: 'Mountain', G: 'Forest' }, COL = ['GUR', 'WUB', 'WBG', 'BGU', 'URW', 'UBR', 'RWB', 'RGW', 'GWU', 'BRG'];
  l.forEach((n, i) => {
    const lib = ['Plains', 'Island', 'Swamp', 'Mountain', 'Forest', 'Wastes', 'Breeding Pool'], q = (mesaCarta('', { lib }), hay(n));
    igual(manaDe(q, 'Add {C}'), 'C', n); q.tapped = false;
    activaBien(q, 'Search'); igual(S.gy.you, [n]); resuelve();
    igual(paraBuscar(), [...COL[i]].map(c => B[c]).sort(), n);
    busca(B[COL[i][0]]); cierto(elQue(B[COL[i][0]]).tapped, n + ': entra girada');
    mesaCarta(COL[i], { mano: [n], lib }); const e = actCiclo('you', n); cierto(e.lvl !== 'err', mensajes(e));
    igual([S.pool.you, S.gy.you], ['', [n]], n); resuelve(); igual(S.hand.you, ['Plains'], n);
  });
});
carta('Ash Barrens', 'da {C}; ciclo de tierra básica {1} trae una básica a la mano', () => {
  mesaCarta(); igual(manaDe(hay('Ash Barrens'), 'Add {C}'), 'C');
  mesaCarta('C', { mano: ['Ash Barrens'], lib: ['Breeding Pool', 'Forest', 'Wastes', 'Sol Ring'] });
  actCiclo('you', 'Ash Barrens'); igual([S.pool.you, S.gy.you], ['', ['Ash Barrens']]); resuelve();
  igual(paraBuscar(), ['Forest', 'Wastes']); busca('Wastes'); igual(S.hand.you, ['Wastes']);
});
carta(['Command Tower', 'Arcane Signet', 'Path of Ancestry'], 'dan los colores del comandante, no {C}', l => {
  for (const n of l) {
    mesaCarta(); const q = hay(n); if (n === 'Path of Ancestry') cierto(q.tapped, 'entra girada');
    igual([...'WUBRG'].map(c => manaDe(q, 'Add', c)).join(''), 'WUBRG', n); q.tapped = false; cierto(activa(q, 'Add', { color: 'C' }).lvl === 'err' || S.pool.you !== 'C', n + ' no da {C}');
    S.commander.you = 'Glaring Fleshraker'; q.tapped = false; igual(opcionesDeMana(habilidadesDePerm(q)[0].efecto, 'you').filter(c => 'WUBRG'.includes(c)), [], n + ' con comandante incoloro');
  }
});
carta('Opal Palace', '{C}, o {1} por un color; el comandante entra con un contador por cada vez lanzado', () => {
  mesaCarta(); const q = hay('Opal Palace'); igual(manaDe(q, 'Add {C}'), 'C');
  mesaCarta('CCCCC'); activaBien(hay('Opal Palace'), 'Add one mana', { color: 'W' }); igual([...S.pool.you].sort().join(''), 'CCCCW');
  cierto(lanzarComandante('you').lvl !== 'err'); resuelve(); const u = elQue('Ulalek, Fused Atrocity');
  igual([contadoresDe(u)['+1/+1'], pt(u)], [1, '3/6'], 'primera vez: 1 contador');
});
carta('Exotic Orchard', 'da los colores que podrían dar las tierras del rival', () => {
  mesaCarta(); const q = hay('Exotic Orchard'); hay('Forest', 'opp'); hay('Shivan Reef', 'opp');
  igual(manaDe(q, 'Add', 'G'), 'G'); igual(manaDe(q, 'Add', 'R'), 'R');
  igual([...coloresDelRival('you')].filter(c => c !== 'C').sort().join(''), 'GRU');
});
carta('Eldrazi Temple', '{C}, o {C}{C} solo para lo Eldrazi incoloro', () => {
  mesaCarta(); const q = hay('Eldrazi Temple'); igual(manaDe(q, 'Add {C}'), 'C');
  mesaCarta('C'); activaBien(hay('Eldrazi Temple'), 'Add {C}{C}'); lanzaBien('Matter Reshaper'); igual(reservaCompleta('you').length || 0, 0, 'C + {C}{C} pagan {2}{C}');
  mesaCarta('CC'); activaBien(hay('Eldrazi Temple'), 'Add {C}{C}'); cierto(probar(() => { S.hand.you.push('Solemn Simulacrum'); return lanzarDesdeMano('you', 'Solemn Simulacrum'); }).lvl !== 'ok', 'Solemn no es Eldrazi');
});
carta('Shrine of the Forsaken Gods', '{C}{C} solo con siete tierras', () => {
  mesaCarta(); const q = hay('Shrine of the Forsaken Gods'); for (let i = 0; i < 5; i++) hay('Wastes');
  igual(activa(q, 'Add {C}{C}').lvl, 'err', 'con seis no'); hay('Wastes'); q.tapped = false; activaBien(q, 'Add {C}{C}');
  S.pool.you = 'CC'; lanzaBien('Solemn Simulacrum'); igual(S.pool.you, '', 'sirve para cualquier hechizo incoloro');
});
carta('Corrupted Crossroads', 'pagas 1 vida: un color, solo para hechizos con vacío', () => {
  mesaCarta('CC'); activaBien(hay('Corrupted Crossroads'), 'Add one mana', { color: 'U' }); igual(S.life.you, 39);
  lanzaBien('Hope-Ender Coatl'); igual(S.pool.you, '');
  mesaCarta(''); activaBien(hay('Corrupted Crossroads'), 'Add one mana', { color: 'G' }); cierto(probar(() => { S.hand.you.push('Ancient Stirrings'); return lanzarDesdeMano('you', 'Ancient Stirrings'); }).lvl !== 'ok', 'Stirrings no tiene vacío');
});
carta(['Secluded Courtyard', 'Unclaimed Territory'], 'eliges un tipo; su maná de color sirve para criaturas de ese tipo', l => {
  for (const n of l) {
    mesaCarta('C'); S.hand.you = [n]; actLand('you', n); const q = elQue(n); igual(siguienteDecision().tipo, 'tipo', n); elegirTipo(q.id, 'Eldrazi');
    activaBien(q, 'Add one mana', { color: 'G' }); lanzaBien('Basking Broodscale'); igual(S.pool.you, '', n);
    mesaCarta(''); const r = hay(n); elegirTipo(r.id, 'Eldrazi'); activaBien(r, 'Add one mana', { color: 'G' });
    cierto(probar(() => { S.hand.you.push('Llanowar Elves'); return lanzarDesdeMano('you', 'Llanowar Elves'); }).lvl !== 'ok', n + ': un Elfo no');
  }
});
carta('Cascading Cataracts', 'indestructible; {5}: cinco manás de colores a elección', () => {
  mesaCarta('CCCCC'); const q = hay('Cascading Cataracts'); activaBien(q, 'five mana', { color: 'WUBRG' }); igual([...S.pool.you].sort().join(''), 'BGRUW');
  resolverTexto('Destroy target land.', 'ability', { objetivos: [[oId(q)]] }); cierto(S.bf.you.includes(q), 'no se destruye'); igual(manaDe(q, 'Add {C}'), 'C');
});
carta('Tendo Ice Bridge', 'entra con un contador; el color lo gasta y después solo da {C}', () => {
  mesaCarta(); S.hand.you = ['Tendo Ice Bridge']; actLand('you', 'Tendo Ice Bridge'); const q = elQue('Tendo Ice Bridge');
  igual(contadoresDe(q).charge || contadoresDe(q).carga, 1); igual(manaDe(q, 'any color', 'R'), 'R');
  q.tapped = false; igual(activa(q, 'any color', { color: 'R' }).lvl, 'err'); igual(manaDe(q, 'Add {C}'), 'C');
});
carta("Ugin's Labyrinth", 'exilia una incolora de 7 o más: da {C}{C}; girarla devuelve la carta', () => {
  mesaCarta('', { mano: ["Ugin's Labyrinth", 'Ulamog, the Defiler', 'Matter Reshaper'] }); actLand('you', "Ugin's Labyrinth"); resuelve();
  const q = elQue("Ugin's Labyrinth"); igual(candidatosImpronta(q), ['Ulamog, the Defiler'], 'Reshaper vale 3'); imprimir(q.id, 'Ulamog, the Defiler');
  igual(S.ex.you, ['Ulamog, the Defiler']); igual(manaDe(q, 'Add {C}'), 'CC'); q.tapped = false; activaBien(q, 'Return'); resuelve();
  igual([S.ex.you, S.hand.you.slice().sort()], [[], ['Matter Reshaper', 'Ulamog, the Defiler']]); igual(manaDe(q, 'Add {C}'), 'C');
});
carta("Inventors' Fair", 'con tres artefactos: 1 vida en tu mantenimiento y puedes buscar un artefacto', () => {
  mesaCarta(); const q = hay("Inventors' Fair"); hay('Sol Ring'); hay('World Map'); empieza('upkeep'); resuelve(); igual(S.life.you, 40, 'con dos no');
  hay('Hedron Archive'); empieza('upkeep'); resuelve(); igual(S.life.you, 41);
  S.step = 3; q.tapped = false; S.pool.you = 'CCCC'; igual(manaDe(q, 'Add {C}'), 'C'); q.tapped = false; S.pool.you = 'CCCC'; activaBien(q, 'Search'); resuelve();
  igual(paraBuscar(), ['Sol Ring']); busca('Sol Ring'); igual([S.hand.you.filter(n => n === 'Sol Ring').length, S.gy.you], [1, ["Inventors' Fair"]]);
});
carta('Reliquary Tower', 'sin máximo de mano: no se descarta en la limpieza', () => {
  mesaCarta(); igual(manaDe(hay('Reliquary Tower'), 'Add {C}'), 'C');
  const aviso = () => { S.hand.you = Array(9).fill('Wastes'); S.active = 'you'; S.priority = 'you'; S.stack = []; S.partida.fase = 'jugando'; S.partida.turnos = {}; S.step = PASO_DE('cleanup') - 1; return actNoResponse().findings.some(x => x.rule === '514.1'); };
  igual(aviso(), false); mesaCarta(); igual(aviso(), true, 'sin la torre sí avisa');
});
carta('Tomb of the Spirit Dragon', '{2}: 1 vida por cada criatura incolora tuya', () => {
  mesaCarta('CC'); const q = hay('Tomb of the Spirit Dragon'); hay('Matter Reshaper'); hay('Basking Broodscale'); hay('Llanowar Elves'); hay('Sol Ring'); hay('Matter Reshaper', 'opp');
  activaBien(q, 'gain 1 life'); resuelve(); igual([S.life.you, S.pool.you], [42, '']);
});
carta('Spawning Bed', '{6} y sacrificarla: tres Scion 1/1 que dan {C}', () => {
  mesaCarta('CCCCCC'); const q = hay('Spawning Bed'); activaBien(q, 'Create three'); igual(S.gy.you, ['Spawning Bed']); resuelve();
  igual(S.bf.you.map(x => [/Scion/.test(x.name), pt(x), !!x.token]), Array(3).fill([true, '1/1', true]));
  activaBien(S.bf.you[0], 'Add {C}'); igual([S.pool.you, S.bf.you.length, S.gy.you.length], ['C', 2, 1]);
});
carta('Tectonic Edge', 'destruye una no básica si un rival tiene cuatro tierras', () => {
  mesaCarta('C'); const q = hay('Tectonic Edge'); hay('Forest', 'opp'); hay('Forest', 'opp'); const r = hay('Shivan Reef', 'opp');
  cierto(probar(() => activa(q, 'Destroy')).lvl !== 'ok', 'con tres avisa'); hay('Forest', 'opp'); activaBien(q, 'Destroy');
  igual(puedeApuntar('Tectonic'), ['Shivan Reef']); apunta('Tectonic', r); resuelve(); igual([S.gy.opp, S.gy.you, S.pool.you], [['Shivan Reef'], ['Tectonic Edge'], '']);
});
carta(['Sol Ring', 'Thran Dynamo', 'Hedron Archive', 'Dreamstone Hedron', 'Basalt Monolith', 'Timeless Lotus', 'Worn Powerstone', 'Mind Stone'], 'se resuelve y da su maná; Lotus y Powerstone entran giradas', l => {
  const M = ['CC', 'CCC', 'CC', 'CCC', 'CCC', 'WUBRG', 'CC', 'C'];
  l.forEach((n, i) => { mesaCarta('CCCCCC'); lanzaBien(n); resuelve(); const q = elQue(n); igual(q.tapped, /Lotus|Powerstone/.test(n), n); igual([...manaDe(q, 'Add')].sort().join(''), [...M[i]].sort().join(''), n); });
});
carta(['Hedron Archive', 'Dreamstone Hedron'], 'sacrificarlas: dos y tres cartas', l => {
  l.forEach((n, i) => { mesaCarta('CC' + 'C'.repeat(i)); activaBien(hay(n), 'Draw'); igual([S.pool.you, S.gy.you], ['', [n]]); resuelve(); igual(S.hand.you, BIB.slice(0, 2 + i), n); });
});
carta('Basalt Monolith', 'no se endereza sola; {3} la endereza', () => {
  mesaCarta(); const q = hay('Basalt Monolith'), w = hay('Wastes'); q.tapped = w.tapped = true;
  S.active = 'opp'; S.priority = 'opp'; S.seats = 2; S.step = STEPS.length - 1; actNoResponse(); igual([S.active, w.tapped, q.tapped], ['you', false, true]);
  S.step = 3; S.stack = []; S.pool.you = 'CCC'; activaBien(q, 'Untap'); resuelve(); igual([q.tapped, S.pool.you], [false, '']);
});
carta('Chromatic Lantern', 'tus tierras dan cualquier color; ella también', () => {
  mesaCarta(); const l = hay('Chromatic Lantern'), w = hay('Wastes'), r = hay('Wastes', 'opp');
  igual([manaDe(w, 'any color', 'U'), manaDe(l, 'any color', 'R')], ['U', 'R']); igual(habilidadesDePerm(r).length, 1, 'las del rival no');
});
carta('Aetheric Amplifier', 'da un color; {4} dobla los contadores de un permanente', () => {
  mesaCarta(); const a = hay('Aetheric Amplifier'); igual(manaDe(a, 'any color', 'B'), 'B'); a.tapped = false;
  const u = hay('Ugin, Eye of the Storms'); S.pool.you = 'CCCC'; const h = habilidadesDePerm(a).find(x => x.modos);
  cierto(activarHabilidad('you', a.id, { ...h, efecto: h.modos[0], texto: h.modos[0], modos: undefined, objetivoId: u.id }).lvl !== 'err'); resuelve(); igual([lealtadDe(u), S.pool.you], [14, '']);
});
carta('Everflowing Chalice', 'dos veces el multikicker: {4} y da {C}{C}', () => {
  mesaCarta('CCCC'); lanzaBien('Everflowing Chalice', { multikicker: 2 }); igual(S.pool.you, ''); resuelve(); igual(manaDe(elQue('Everflowing Chalice'), 'Add'), 'CC');
});
carta('World Map', '{1}: una básica; {3}: cualquier tierra; a la mano', () => {
  for (const [p, t, l] of [['C', 'basic land', ['Forest', 'Wastes']], ['CCC', 'a land card', ['Eldrazi Temple', 'Forest', 'Wastes']]]) {
    mesaCarta(p, { lib: ['Sol Ring', 'Eldrazi Temple', 'Forest', 'Wastes'] }); activaBien(hay('World Map'), t); resuelve(); igual(paraBuscar(), l); busca(l[0]); igual([S.hand.you, S.gy.you, S.pool.you], [[l[0]], ['World Map'], '']);
  }
});

/* =========================================================================
   ARTEFACTOS Y ENCANTAMIENTOS
   ========================================================================= */
carta(["Herald's Horn", "Urza's Incubator"], 'eliges un tipo: sus criaturas cuestan 1 y 2 menos', l => {
  l.forEach((n, i) => {
    mesaCarta('CCCCCC'); lanzaBien(n); resuelve(); const q = elQue(n); igual(siguienteDecision().tipo, 'tipo'); elegirTipo(q.id, 'Eldrazi');
    S.pool.you = 'CCCCCC'; lanzaBien("Matter Reshaper"); igual(S.pool.you, 'C'.repeat(4 + i), n + ': {2}{C} baja'); S.stack = [];
    S.pool.you = 'CCCC'; lanzaBien('Solemn Simulacrum'); igual(S.pool.you, '', n + ': un Gólem no');
  });
});
carta("Herald's Horn", 'en tu mantenimiento, una criatura del tipo elegido arriba va a tu mano', () => {
  mesaCarta('', { lib: ['Matter Reshaper', 'Wastes'] }); hay("Herald's Horn").tipo = 'Eldrazi'; empieza('upkeep'); resuelve(); cumplirTomarArriba(pendiente('tomarArriba').id, 0, 'hand'); igual([S.hand.you, S.lib.you], [['Matter Reshaper'], ['Wastes']]);
});
carta('Lightning Greaves', 'equipar {0}: prisa y manto', () => {
  mesaCarta('CC'); lanzaBien('Lightning Greaves'); resuelve(); const g = elQue('Lightning Greaves'), r = agregarAlCampo('you', 'Matter Reshaper'); r.sick = true;
  cierto(equipar('you', g.id, r.id).lvl !== 'err'); resuelve(); igual([g.adj, tieneClave(r, 'haste'), tieneClave(r, 'shroud'), S.pool.you], [r.id, true, true, '']);
  ataca(r); pega(); igual(S.life.opp, 37);
});
carta('Forsaken Monument', 'incoloras +2/+2, un {C} extra al girar, 2 vidas por hechizo incoloro', () => {
  mesaCarta(); hay('Forsaken Monument'); const r = hay('Matter Reshaper'), e = hay('Llanowar Elves'), o = hay('Matter Reshaper', 'opp');
  igual([pt(r), pt(e), pt(o)], ['5/4', '1/1', '3/2']); igual([manaDe(hay('Sol Ring'), 'Add'), manaDe(hay('Wastes'), 'Add')], ['CCC', 'CC']);
  S.pool.you = 'CCCG'; lanzaBien('Glaring Fleshraker'); resuelve(); igual(S.life.you, 42); lanzaBien('Ancient Stirrings'); resuelve(); igual(S.life.you, 42, 'Stirrings es verde');
});
carta('Ingenuity Engine', 'cascada; {1} y sacrificar un artefacto: otro vuelve a la mano', () => {
  mesaCarta('CCCCCCC', { lib: ['Wastes', 'Sol Ring', 'Forest'] }); lanzaBien('Ingenuity Engine'); resuelve(); igual(pendiente('cascada').carta, 'Sol Ring'); cumplirCascada(pendiente('cascada').id, true); resuelve();
  igual([S.bf.you.map(q => q.name).sort(), S.lib.you.slice().sort()], [['Ingenuity Engine', 'Sol Ring'], ['Forest', 'Wastes']]);
  const m = hay('World Map'), i = elQue('Ingenuity Engine'), s = elQue('Sol Ring'); S.pool.you = 'C';
  const h = habilidadesDePerm(i).find(x => /Return/.test(x.efecto)); cierto(activarHabilidad('you', i.id, { ...h, sacrificados: [m.id] }).lvl !== 'err'); igual(S.gy.you, ['World Map']);
  apunta('Ingenuity', s); resuelve(); igual([S.hand.you, S.pool.you], [['Sol Ring'], '']);
});
carta('Awakening Zone', 'un Spawn 0/1 en tu mantenimiento, no en el del rival', () => {
  mesaCarta(); hay('Awakening Zone'); empieza('upkeep'); resuelve(); igual(cuantos(/Spawn/), 1); igual(pt(S.bf.you.find(q => /Spawn/.test(q.name))), '0/1');
  empieza('upkeep', 'opp'); resuelve(); igual(cuantos(/Spawn/), 1);
});
carta("Garruk's Uprising", 'roba si tienes una de fuerza 4+, y con cada una que entra; da arrolladora', () => {
  mesaCarta('CCG'); const c = hay('Conduit of Ruin'); lanzaBien("Garruk's Uprising"); resuelve(); igual(S.hand.you.length, 1); cierto(tieneClave(c, 'trample'));
  S.pool.you = 'CCCCCC'; lanzaBien('Matter Reshaper'); resuelve(); igual(S.hand.you.length, 1, 'fuerza 3 no'); 
  S.pool.you = 'CCCC'; lanzaBien('Roaming Throne'); resuelve(); S.pend = []; igual(S.hand.you.length, 2);
  mesaCarta('CCG'); hay('Matter Reshaper'); lanzaBien("Garruk's Uprising"); resuelve(); igual(S.hand.you.length, 0);
});
carta('Path of Annihilation', 'dos Spawn al entrar; tus Eldrazi dan maná; 4 vidas con criaturas de 7 o más', () => {
  mesaCarta('CCCG'); const r = hay('Matter Reshaper'); lanzaBien('Path of Annihilation'); resuelve(); igual(cuantos(/Spawn/), 2); igual(manaDe(r, 'any color', 'G'), 'G');
  S.pool.you = 'CCCCCCCCCCC'; lanzaBien('Conduit of Ruin'); resuelve(); S.pend = []; resuelve(); igual(S.life.you, 40, 'Conduit vale 6');
  S.pool.you = 'CCCCCCC'; lanzaBien('Sire of Seven Deaths'); resuelve(); igual(S.life.you, 44);
});
carta("Kozilek's Unsealing", 'criatura de 4 a 6: dos Spawn; de 7 o más: tres cartas', () => {
  mesaCarta('CCCC'); hay("Kozilek's Unsealing"); lanzaBien('Roaming Throne'); resuelve(); igual([cuantos(/Spawn/), S.hand.you.length], [2, 0]);
  S.pend = []; S.pool.you = 'CCCCCCC'; lanzaBien('Sire of Seven Deaths'); resuelve(); igual([cuantos(/Spawn/), S.hand.you.length], [2, 3]);
  S.pool.you = 'CCC'; lanzaBien('Matter Reshaper'); resuelve(); igual([cuantos(/Spawn/), S.hand.you.length], [2, 3], 'de 3, nada');
  S.pool.you = 'CCCCCCC'; lanzaBien('All Is Dust'); igual(S.stack.length, 1, 'no es criatura');
});
carta('Echoes of Eternity', 'copia tus hechizos incoloros y dobla los disparos incoloros', () => {
  mesaCarta('CCCCCCCCCC'); hay('Echoes of Eternity'); lanzaBien('Desolation Twin'); resuelve(); igual([cuantos(/Desolation Twin/), S.bf.you.filter(q => q.token && pt(q) === '10/10').length], [2, 3], 'el disparo va dos veces y la copia es una ficha');
  mesaCarta('CCCCG'); hay('Echoes of Eternity'); lanzaBien('Ancient Stirrings'); igual(S.stack.length, 1, 'un hechizo verde no se copia');
});
carta('Imprisoned in the Moon', 'lo encantado es una tierra incolora que da {C}', () => {
  mesaCarta('CCU'); const u = hay('Ulamog, the Defiler', 'opp'); lanzaBien('Imprisoned in the Moon'); 
  if (S.stack.some(faltanObjetivos)) apunta('Imprisoned', u); resuelve(); const a = elQue('Imprisoned in the Moon'); if (a.adj !== u.id) unirA(a.id, u.id);
  igual([tipoVivo(u, 'land'), tipoVivo(u, 'creature'), descriptorVivo(u, 'colorless')], [true, false, true]); igual(habilidadesDePerm(u).map(h => h.efecto.replace(/\.$/, '')), ['Add {C}']); igual(tieneClave(u, 'ward'), false);
});
carta('Eldrazi Conscription', '+10/+10, arrolladora y aniquilador 2', () => {
  mesaCarta('CCCCCCCC'); const r = hay('Matter Reshaper'); [1, 2, 3].forEach(() => hay('Forest', 'opp')); lanzaBien('Eldrazi Conscription');
  if (S.stack.some(faltanObjetivos)) apunta('Conscription', r); resuelve(); const a = elQue('Eldrazi Conscription'); if (a.adj !== r.id) unirA(a.id, r.id);
  igual([pt(r), tieneClave(r, 'trample')], ['13/12', true]); ataca(r); resuelve(); igual(pendiente('sacrificar').n, 2); cumplirSacrificar(pendiente('sacrificar').id, S.bf.opp.slice(0, 2).map(q => q.id)); igual(S.gy.opp, ['Forest', 'Forest']); pega(); igual(S.life.opp, 27);
});

/* =========================================================================
   INSTANTÁNEOS, CONJUROS Y PLANESWALKERS
   ========================================================================= */
carta('All Is Dust', 'cada jugador sacrifica lo que tenga color', () => {
  mesaCarta('CCCCCCC'); for (const p of ['you', 'opp']) for (const n of ['Llanowar Elves', 'Sol Ring', 'Forest', 'Basking Broodscale']) hay(n, p); const d = hay('Darksteel Colossus', 'opp');
  lanzaBien('All Is Dust'); resuelve(); igual(S.bf.you.map(q => q.name).sort(), ['Basking Broodscale', 'Forest', 'Sol Ring'], 'las tierras y lo que tiene vacío no tienen color'); cierto(S.bf.opp.includes(d));
  igual([S.gy.opp, S.gy.you.slice().sort()], [['Llanowar Elves'], ['All Is Dust', 'Llanowar Elves']]);
});
carta('Ancient Stirrings', 'de las cinco de arriba, una incolora a la mano', () => {
  mesaCarta('G', { lib: ['Cultivate', 'Sol Ring', 'Forest', 'Llanowar Elves', 'Divination', 'Wastes'] }); lanzaBien('Ancient Stirrings'); resuelve(); const d = pendiente('tomarArriba'); igual([d.cartas.length, d.elegibles], [5, [1, 2]]);
  cumplirTomarArriba(d.id, 1, 'hand'); igual([S.hand.you, S.lib.you[0], S.lib.you.length, S.gy.you], [['Sol Ring'], 'Wastes', 5, ['Ancient Stirrings']]);
});
carta('Eldrazi Confluence', 'tres modos en orden: +3/−3, parpadear y Scion', () => {
  mesaCarta('CCCC'); const o = hay('Grizzly Bears', 'opp'), s = hay('Solemn Simulacrum'); lanzaBien('Eldrazi Confluence'); const c = S.stack[S.stack.length - 1]; elegirModos(c.id, [0, 1, 2]); apunta('Confluence', o, s);
  S.passes = passesNeeded(); actResolve(); igual([S.gy.opp, cuantos(/Scion/)], [['Grizzly Bears'], 1], 'el Oso queda 5/−1 y muere');
  const n = elQue('Solemn Simulacrum'); cierto(n !== s && n.tapped, 'vuelve girado'); cierto(S.stack.some(x => /Solemn/.test(x.name)), 'y se dispara al entrar'); igual(S.gy.you, ['Eldrazi Confluence']);
});
carta("Ugin's Binding", 'devuelve a la mano algo que no es tierra y no controlas; desde el cementerio, todo', () => {
  mesaCarta('CCU'); hay('Forest', 'opp'); const e = hay('Llanowar Elves', 'opp'); hay('Sol Ring'); lanzaBien("Ugin's Binding"); igual(puedeApuntar("Ugin's Binding"), ['Llanowar Elves']); apunta("Ugin's Binding", e); resuelve(); igual([S.hand.opp, S.gy.you], [['Llanowar Elves'], ["Ugin's Binding"]]);
  hay('Grizzly Bears', 'opp'); hay('Sol Ring', 'opp'); S.pool.you = 'CCCCCCC'; lanzaBien('Sire of Seven Deaths'); resuelve(); cumplirExiliarCementerio(pendiente('exiliarCementerio').id, true); resuelve(); igual([S.bf.opp.map(q => q.name), S.ex.you, S.hand.opp.length], [['Forest'], ["Ugin's Binding"], 3]);
});
carta('Ugin, Eye of the Storms', 'exilia al lanzarlo y con cada incoloro; +2, 0 y −11', () => {
  mesaCarta('CCCCCCC'); const e = hay('Llanowar Elves', 'opp'), g = hay('Grizzly Bears', 'opp'); hay('Sol Ring', 'opp'); lanzaBien('Ugin, Eye of the Storms'); igual(puedeApuntar('Ugin'), ['Grizzly Bears', 'Llanowar Elves']); apunta('Ugin', e); resuelve(); igual(S.ex.opp, ['Llanowar Elves']);
  const u = elQue('Ugin, Eye of the Storms'); igual(lealtadDe(u), 7); activaBien(u, 'You gain 3 life'); resuelve(); igual([lealtadDe(u), S.life.you, S.hand.you.length], [9, 43, 1]);
  igual(activa(u, 'Add {C}{C}{C}').lvl, 'err', 'una por turno'); S.turn++; S.pool.you = ''; activaBien(u, 'Add {C}{C}{C}'); resuelve(); igual([lealtadDe(u), S.pool.you], [9, 'CCC']);
  lanzaBien('Matter Reshaper'); apunta('Ugin', g); resuelve(); igual(S.ex.opp, ['Llanowar Elves', 'Grizzly Bears']);
  S.turn++; igual(activa(u, 'Search').lvl, 'err', 'con 9 no alcanza'); ajustarContador(u.id, LEALTAD, 2); S.lib.you = ['Sol Ring', 'Forest', 'Cultivate', 'Matter Reshaper']; activaBien(u, 'Search'); resuelve(); const d = (S.pend || [])[0];
  cierto(cumplirBuscarVarias(d.id, ['Cultivate']).lvl === 'err', 'Cultivate tiene color'); cumplirBuscarVarias(d.id, ['Sol Ring', 'Matter Reshaper']); igual(S.gy.you.includes('Ugin, Eye of the Storms'), true); S.pool.you = ''; cierto(lanzarGratis('you', 'Sol Ring').lvl !== 'err'); resuelve(); elQue('Sol Ring');
});
carta('Ugin, the Ineffable', 'rebaja 2 lo incoloro; +1 deja un Espíritu con carta; −3 destruye algo con color', () => {
  mesaCarta('CCCCCC'); lanzaBien('Ugin, the Ineffable'); resuelve(); const u = elQue('Ugin, the Ineffable'); igual(lealtadDe(u), 4);
  activaBien(u, 'Exile the top'); resuelve(); const s = S.bf.you.find(q => /Spirit/.test(q.name)); igual([lealtadDe(u), pt(s), S.ex.you, S.lib.you.length], [5, '2/2', ['Wastes'], 9]); moverPermanente(s.id, 'gy'); resuelve(); igual([S.hand.you, S.ex.you], [['Wastes'], []]);
  S.pool.you = 'CC'; lanzaBien('Solemn Simulacrum'); igual(S.pool.you, '', 'de 4 a 2'); S.stack = []; S.turn++; const g = hay('Grizzly Bears', 'opp'); hay('Sol Ring', 'opp'); activaBien(u, 'Destroy'); igual(puedeApuntar('Ugin'), ['Grizzly Bears']); apunta('Ugin', g); resuelve(); igual([lealtadDe(u), S.gy.opp], [2, ['Grizzly Bears']]);
});

/* =========================================================================
   CRIATURAS
   ========================================================================= */
carta('Ulalek, Fused Atrocity', 'pagas {C}{C} y se copia el hechizo Eldrazi', () => {
  mesaCarta('CCCCC'); const u = hay('Ulalek, Fused Atrocity'); igual(pt(u), '2/5'); lanzaBien('Matter Reshaper'); resuelve(); igual([enCampo('Matter Reshaper').length, enCampo('Matter Reshaper').filter(q => q.token).length, S.pool.you], [2, 1, '']);
  S.pool.you = 'CCCCCC'; lanzaBien('Solemn Simulacrum'); igual(S.stack.length, 1, 'Solemn no es Eldrazi');
});
carta('Artisan of Kozilek', 'al lanzarlo, una criatura del cementerio vuelve al campo; aniquilador 2', () => {
  mesaCarta('CCCCCCCCC', { gy: ['Matter Reshaper', 'Sol Ring'] }); lanzaBien('Artisan of Kozilek'); igual(puedeApuntar('Artisan'), ['Matter Reshaper']); apunta('Artisan', 'Matter Reshaper'); resuelve(); elQue('Matter Reshaper'); const a = elQue('Artisan of Kozilek'); igual([pt(a), S.gy.you, caracteristicas(a).claves.get('annihilator')], ['10/9', ['Sol Ring'], [2]]);
});
carta('Basking Broodscale', 'adaptar 1 una sola vez; con el contador, un Spawn', () => {
  mesaCarta('CGCG'); const b = hay('Basking Broodscale'); activaBien(b, 'Adapt'); resuelve(); igual([pt(b), cuantos(/Spawn/)], ['3/3', 1]); activaBien(b, 'Adapt'); resuelve(); igual([pt(b), cuantos(/Spawn/)], ['3/3', 1]);
});
carta('Conduit of Ruin', 'al lanzarlo deja arriba una incolora de 7 o más; tu primera criatura cuesta 2 menos', () => {
  mesaCarta('CCCCCC', { lib: ['Wastes', 'Sire of Seven Deaths', 'Matter Reshaper', 'World Breaker', 'Craterhoof Behemoth'] }); lanzaBien('Conduit of Ruin'); resuelve(); igual(paraBuscar(), ['Sire of Seven Deaths', 'World Breaker']); busca('World Breaker'); igual([S.lib.you[0], S.lib.you.length], ['World Breaker', 5]); resuelve();
  S.pool.you = 'CCC'; lanzaBien('Matter Reshaper'); igual(S.pool.you, '', 'Conduit fue la primera del turno'); S.stack = []; S.turn++; S.pool.you = 'CCCCCC'; lanzaBien('Matter Reshaper'); igual(S.pool.you, 'CCCCC'); S.stack = []; lanzaBien('Glaring Fleshraker'); igual(S.pool.you, 'CC', 'la segunda, entera');
});
carta('Desolation Twin', 'dos 10/10', () => { mesaCarta('CCCCCCCCCC'); lanzaBien('Desolation Twin'); resuelve(); igual(S.bf.you.map(q => [pt(q), !!q.token]), [['10/10', true], ['10/10', false]]); });
carta('Devourer of Destiny', 'al lanzarlo exilia algo con color; 6/6', () => {
  mesaCarta('CCCCCCC'); const e = hay('Llanowar Elves', 'opp'); hay('Sol Ring', 'opp'); lanzaBien('Devourer of Destiny'); igual(puedeApuntar('Devourer'), ['Llanowar Elves']); apunta('Devourer', e); resuelve(); igual([S.ex.opp, pt(elQue('Devourer of Destiny'))], [['Llanowar Elves'], '6/6']);
});
carta('Emrakul, the Promised End', 'baja 1 por cada tipo en tu cementerio; vuela, arrolla y controlas al rival', () => {
  mesaCarta('CCCCCCC', { gy: ['Divination', 'Lightning Bolt', 'Solemn Simulacrum', 'Wastes', 'All Is Dust'] });   // conjuro, instantáneo, artefacto, criatura, tierra y kindred: 6
  lanzaBien('Emrakul, the Promised End'); igual(S.pool.you, '', '13 − 6'); if (S.stack.some(faltanObjetivos)) apunta('Emrakul', 'Oponente 1'); resuelve(); igual(S.controlJugador && S.controlJugador.estado, 'esperando'); const q = elQue('Emrakul, the Promised End');
  igual([pt(q), tieneClave(q, 'flying'), tieneClave(q, 'trample')], ['13/13', true, true]);
});
carta('Glaring Fleshraker', 'cada hechizo incoloro crea un Spawn y cada incolora que entra hace 1 a cada rival', () => {
  mesaCarta('CCCG'); hay('Glaring Fleshraker'); lanzaBien('Matter Reshaper'); resuelve(); igual([vidas(), cuantos(/Spawn/)], [[40, 38, 38, 38], 1]); lanzaBien('Llanowar Elves'); resuelve(); igual([vidas(), cuantos(/Spawn/)], [[40, 38, 38, 38], 1], 'un Elfo verde no');
});
carta('Hideous Taskmaster', 'toma una criatura del rival hasta el fin del turno; 7/2 con arrolladora, prisa y aniquilador 1', () => {
  mesaCarta('CCCCCCR'); const g = hay('Grizzly Bears', 'opp'); g.tapped = true; lanzaBien('Hideous Taskmaster'); apunta('Taskmaster', g); resuelve(); const t = elQue('Hideous Taskmaster');
  igual([g.ctrl, g.tapped, tieneClave(g, 'haste'), pt(t), caracteristicas(t).claves.get('annihilator')], ['you', false, true, '7/2', [1]]); S.stack = []; S.pend = []; ataca(t, g); pega(); igual(S.life.opp, 31, '7 + 2, los dos con prisa');
});
carta('Hope-Ender Coatl', 'destello; al lanzarla contrarresta salvo que paguen {1}; vuela', () => {
  mesaCarta('CCU'); S.active = 'opp'; S.stack = [{ id: uid++, kind: 'spell', name: 'Cultivate', card: cardByName('Cultivate'), ctrl: 'opp', targets: '' }]; S.priority = 'you'; lanzaBien('Hope-Ender Coatl'); apunta('Coatl', 'Cultivate'); resuelve(); cumplirPagaOno(pendiente('pagaOno').id, false); resuelve(); igual(S.gy.opp, ['Cultivate']); const c = elQue('Hope-Ender Coatl'); igual([pt(c), tieneClave(c, 'flying')], ['2/2', true]);
});
carta('It That Heralds the End', 'tus otras incoloras +1/+1; lo incoloro de 7 o más cuesta 1 menos', () => {
  mesaCarta('CCCCCC'); const i = hay('It That Heralds the End'), r = hay('Matter Reshaper'), e = hay('Llanowar Elves'); igual([pt(i), pt(r), pt(e)], ['2/2', '4/3', '1/1']); lanzaBien('Sire of Seven Deaths'); igual(S.pool.you, ''); S.stack = []; S.pool.you = 'CCCCCC'; lanzaBien('Dreamstone Hedron'); igual(S.pool.you, '', 'de 6 no baja');
});
carta('Matter Reshaper', 'al morir muestra la de arriba: de 3 o menos puede ir al campo; si no, a la mano', () => {
  mesaCarta('', { lib: ['Sol Ring', 'Wastes'] }); moverPermanente(hay('Matter Reshaper').id, 'gy'); resuelve(); cumplirTomarArriba(pendiente('tomarArriba').id, 0, 'bf'); elQue('Sol Ring'); igual(S.lib.you, ['Wastes']);
  mesaCarta('', { lib: ['Ulamog, the Defiler', 'Wastes'] }); moverPermanente(hay('Matter Reshaper').id, 'gy'); resuelve(); if ((S.pend || []).length) cumplirTomarArriba(pendiente('tomarArriba').id, 0, 'hand'); igual([S.hand.you, S.bf.you.length], [['Ulamog, the Defiler'], 0]);
});
carta('Mutated Cultist', 'quita contadores y rebaja el próximo hechizo en esa cantidad; toque mortal', () => {
  mesaCarta('CCBCCCC'); const u = hay('Ugin, the Ineffable', 'opp'); lanzaBien('Mutated Cultist'); igual(S.pool.you, 'CCCC'); resuelve(); cumplirContadores(pendiente('contadores').id, null, u.id); resuelve(); igual(S.gy.opp, ['Ugin, the Ineffable'], 'sin lealtad se va'); igual(tieneClave(elQue('Mutated Cultist'), 'deathtouch'), true);
  lanzaBien('Conduit of Ruin'); igual(S.pool.you, 'CC', 'de 6 a 2'); 
});
carta('Nulldrifter', 'roba dos al lanzarla; 4/4 voladora; por evocar {2}{U} se sacrifica', () => {
  mesaCarta('CCCCCCC'); lanzaBien('Nulldrifter'); resuelve(); const n = elQue('Nulldrifter'); igual([S.hand.you.length, pt(n), tieneClave(n, 'flying'), caracteristicas(n).claves.get('annihilator')], [2, '4/4', true, [1]]);
  mesaCarta('CCU'); lanzaBien('Nulldrifter', { evocar: true }); igual(S.pool.you, ''); resuelve(); igual([S.hand.you.length, S.bf.you.length, S.gy.you], [2, 0, ['Nulldrifter']]);
});
carta(['Pathrazer of Ulamog', "Ulamog's Crusher"], 'atacan con aniquilador 3 y 2', l => {
  l.forEach((n, i) => { mesaCarta(); const q = hay(n); for (let k = 0; k < 4; k++) hay('Forest', 'opp'); ataca(q); resuelve(); igual(pendiente('sacrificar').n, 3 - i); cumplirSacrificar(pendiente('sacrificar').id, S.bf.opp.slice(0, 3 - i).map(x => x.id)); pega(); igual([S.life.opp, S.bf.opp.length], [31 + i, 1 + i], n); });
});
carta('Roaming Throne', '4/4 con custodia {2}; dobla los disparos de tus criaturas del tipo elegido', () => {
  mesaCarta('CCCC'); lanzaBien('Roaming Throne'); resuelve(); const t = elQue('Roaming Throne'); elegirTipo(t.id, 'Eldrazi'); igual([pt(t), tipoVivo(t, 'Eldrazi'), tipoVivo(t, 'Golem'), costeCustodia(t) != null], ['4/4', true, true, true]);
  hay('Glaring Fleshraker'); S.pool.you = 'CCC'; lanzaBien('Matter Reshaper'); resuelve(); igual([cuantos(/Spawn/), S.life.opp], [2, 34], 'dos Spawn y Reshaper: tres entradas, dobles');
});
carta('Sire of Seven Deaths', '7/7 con vigilancia, amenaza, vínculo vital y las demás; custodia 7 vidas', () => {
  mesaCarta(); const s = hay('Sire of Seven Deaths'); igual(['reach', 'first strike', 'vigilance', 'menace', 'trample', 'lifelink'].filter(k => !tieneClave(s, k)), []); cierto(/7/.test(costeCustodiaES(costeCustodia(s)))); ataca(s); igual(s.tapped, false); pega(); igual([S.life.you, S.life.opp], [47, 33]);
});
carta('Sire of Stagnation', 'cuando un rival juega una tierra, exilia dos y robas dos', () => {
  mesaCarta(); hay('Sire of Stagnation'); S.active = 'opp'; S.priority = 'opp'; S.hand.opp = ['Forest']; S.partida.mazo.opp = 'x'; S.lib.opp = ['Sol Ring', 'Island', 'Swamp']; actLand('opp', 'Forest'); resuelve(); if ((S.pend || []).length) cumplirExilioRival(S.pend[0].id, {});
  igual([S.hand.you.length, S.ex.opp, S.lib.opp], [2, ['Sol Ring', 'Island'], ['Swamp']]); S.active = 'you'; S.priority = 'you'; S.hand.you = ['Forest']; actLand('you', 'Forest'); igual(S.stack.length, 0, 'las tuyas no');
});
carta('Snapping Voidcraw', '{C}{C}; o {3}{C}: robas una', () => {
  mesaCarta(); const v = hay('Snapping Voidcraw'); igual(manaDe(v, 'Add'), 'CC'); v.tapped = false; S.pool.you = 'CCCC'; activaBien(v, 'Draw'); resuelve(); igual([S.hand.you, S.pool.you], [['Wastes'], '']); v.tapped = false; v.sick = true; igual(activa(v, 'Add').lvl, 'err', 'con mareo no');
});
carta('Solemn Simulacrum', 'al entrar trae una básica girada; al morir robas', () => {
  mesaCarta('CCCC', { lib: ['Sol Ring', 'Breeding Pool', 'Mountain', 'Wastes'] }); lanzaBien('Solemn Simulacrum'); resuelve(); igual(paraBuscar(), ['Mountain', 'Wastes']); busca('Mountain'); cierto(elQue('Mountain').tapped); moverPermanente(elQue('Solemn Simulacrum').id, 'gy'); resuelve(); igual(S.hand.you.length, 1);
});
carta('Sowing Mycospawn', 'al lanzarlo trae cualquier tierra; con kicker {1}{C} también exilia una', () => {
  mesaCarta('CCCGCC', { lib: ['Sol Ring', 'Eldrazi Temple', 'Forest'] }); const r = hay('Shivan Reef', 'opp'); lanzaBien('Sowing Mycospawn', { kicker: ['{1}{C}'] }); igual(S.pool.you, ''); apunta('Mycospawn', r); resuelve(); if (!S.ex.opp.length) { busca('Eldrazi Temple'); resuelve(); } else { resuelve(); busca('Eldrazi Temple'); resuelve(); }
  igual([S.ex.opp, elQue('Eldrazi Temple').tapped, pt(elQue('Sowing Mycospawn'))], [['Shivan Reef'], false, '3/3']);
});
carta('Spawnbed Protector', 'en tu paso final: un Eldrazi del cementerio a la mano y dos Scion', () => {
  mesaCarta('', { gy: ['Matter Reshaper', 'Solemn Simulacrum', 'All Is Dust'] }); hay('Spawnbed Protector'); empieza('end'); igual(puedeApuntar('Spawnbed'), ['Matter Reshaper']); apunta('Spawnbed', 'Matter Reshaper'); resuelve(); igual([S.hand.you, cuantos(/Scion/)], [['Matter Reshaper'], 2]);
  mesaCarta(); hay('Spawnbed Protector'); empieza('end'); if (S.stack.some(faltanObjetivos)) apunta('Spawnbed', []); resuelve(); igual(cuantos(/Scion/), 2, 'sin objetivo igual crea los Scion'); empieza('end', 'opp'); resuelve(); igual(cuantos(/Scion/), 2, 'solo en tu paso final');
});
carta("Titans' Vanguard", 'al lanzarla y al atacar, +1/+1 a cada incolora tuya', () => {
  mesaCarta('CCCRG'); const r = hay('Matter Reshaper'), e = hay('Llanowar Elves'); lanzaBien("Titans' Vanguard"); resuelve(); const t = elQue("Titans' Vanguard"); igual([pt(r), pt(e), pt(t)], ['4/3', '1/1', '5/5']); t.sick = false; ataca(t); resuelve(); igual([pt(r), pt(t), tieneClave(t, 'trample')], ['5/4', '6/6', true]); pega(); igual(S.life.opp, 34);
});
carta('Twins of Discord', 'sed de sangre 2 para tus otras incoloras; al atacar, par o impar no bloquea', () => {
  mesaCarta('CCC'); const t = hay('Twins of Discord'); anotarDano('opp', 1); lanzaBien('Matter Reshaper'); resuelve(); igual(pt(elQue('Matter Reshaper')), '5/4'); const g = hay('Grizzly Bears', 'opp'), s = hay('Matter Reshaper', 'opp');
  ataca(t); resuelve(); cumplirParidad(pendiente('paridad').id, true); igual([!!noPuedeBloquear(g), !!noPuedeBloquear(s)], [true, false]);
});
carta('Ulamog, the Ceaseless Hunger', 'al lanzarlo exilia dos permanentes; indestructible; al atacar, 20 cartas', () => {
  mesaCarta('CCCCCCCCCC'); const a = hay('Forest', 'opp'), b = hay('Darksteel Colossus', 'opp'); lanzaBien('Ulamog, the Ceaseless Hunger'); apunta('Ulamog', [a, b]); resuelve(); igual(S.ex.opp.slice().sort(), ['Darksteel Colossus', 'Forest']); const u = elQue('Ulamog, the Ceaseless Hunger'); igual([pt(u), tieneClave(u, 'indestructible')], ['10/10', true]);
  u.sick = false; S.seats = 2; S.partida.mazo.opp = 'x'; S.lib.opp = Array(30).fill('Wastes'); S.ex.opp = []; ataca(u); resuelve(); if ((S.pend || []).length) cumplirExilioRival(S.pend[0].id, {}); igual([S.ex.opp.length, S.lib.opp.length], [20, 10]);
});
carta('Ulamog, the Defiler', 'exilia media biblioteca y entra con tantos contadores como el mayor valor exiliado', () => {
  mesaCarta('CCCCCCCCCC'); S.partida.mazo.opp = 'x'; S.lib.opp = ['Sol Ring', 'Craterhoof Behemoth', 'Wastes', 'Kozilek, Butcher of Truth', 'Wastes']; lanzaBien('Ulamog, the Defiler'); if (S.stack.some(faltanObjetivos)) apunta('Ulamog', 'Oponente 1'); resuelve(); if ((S.pend || []).length) { cumplirExilioRival(S.pend[0].id, {}); resuelve(); }
  igual([S.ex.opp.length, S.lib.opp.length], [3, 2], 'la mitad de 5, hacia arriba'); const u = elQue('Ulamog, the Defiler'); igual([pt(u), caracteristicas(u).claves.get('annihilator'), costeCustodia(u) != null], ['15/15', [8], true]);
});
carta('Wastescape Battlemage', 'kicker {G}: exilia artefacto o encantamiento; {1}{U}: devuelve una criatura', () => {
  mesaCarta('CCGCU'); const s = hay('Sol Ring', 'opp'), g = hay('Grizzly Bears', 'opp'); hay('Sol Ring'); lanzaBien('Wastescape Battlemage', { kicker: ['{G}', '{1}{U}'] }); igual(S.pool.you, '');
  for (const o of S.stack.filter(faltanObjetivos)) { const q = /exile/i.test(o.effect) ? s : g; elegirObjetivos(o.id, [candidatosObjetivo(o, objetivosPedidos(o)[0]).filter(c => c.id === q.id)]); } resuelve(); igual([S.ex.opp, S.hand.opp, pt(elQue('Wastescape Battlemage'))], [['Sol Ring'], ['Grizzly Bears'], '2/2']);
  mesaCarta('CC'); hay('Sol Ring', 'opp'); lanzaBien('Wastescape Battlemage'); igual(S.stack.length, 1, 'sin kicker no se dispara');
});
carta('World Breaker', 'al lanzarlo exilia artefacto, encantamiento o tierra; vuelve del cementerio por {2}{C} y una tierra', () => {
  mesaCarta('CCCCCCG'); const f = hay('Forest', 'opp'); hay('Grizzly Bears', 'opp'); lanzaBien('World Breaker'); igual(puedeApuntar('World Breaker'), ['Forest']); apunta('World Breaker', f); resuelve(); const w = elQue('World Breaker'); igual([S.ex.opp, pt(w), tieneClave(w, 'reach')], [['Forest'], '5/7', true]);
  moverPermanente(w.id, 'gy'); const t = hay('Wastes'); S.pool.you = 'CCC'; cierto(activarDesdeCementerio('you', 'World Breaker', 0, [t.id]).lvl !== 'err'); resuelve(); igual([S.hand.you, S.gy.you, S.pool.you], [['World Breaker'], ['Wastes'], '']);
});

/* =========================================================================
   FICHAS CON COLOR Y HABILIDADES QUE DA UN AURA O UN EQUIPO
   ========================================================================= */
carta('Herd Baloth', 'su Bestia es verde y 4/4 (CR 111.3)', ([n]) => {
  mesaCarta(); disparar(cambiarContadores(hay(n), '+1/+1', 1)); resuelve();
  const b = elQue('Beast'); igual([caracteristicas(b).colores, pt(b)], ['G', '4/4']);
});
carta(['Herd Baloth', 'Ivy Lane Denizen', 'Glaring Fleshraker'], 'una ficha verde dispara lo verde y no lo incoloro', () => {
  mesaCarta(); hay('Glaring Fleshraker'); hay('Ivy Lane Denizen'); const h = hay('Herd Baloth');
  disparar(cambiarContadores(h, '+1/+1', 1)); S.passes = passesNeeded(); actResolve();
  igual(S.stack.map(o => o.name.split(' — ')[0]), ['Ivy Lane Denizen']);
});
carta(['Awakening Zone', 'Glaring Fleshraker'], 'sus Eldrazi Spawn siguen siendo incoloros', () => {
  mesaCarta(); hay('Awakening Zone'); hay('Glaring Fleshraker'); empieza('upkeep'); resuelve(1);
  igual([caracteristicas(elQue('Eldrazi Spawn')).colores, S.stack.map(o => o.name.split(' — ')[0])], ['', ['Glaring Fleshraker']]);
});
carta(['Presence of Gond', 'Midnight Guard'], 'la criatura encantada gana la habilidad de crear Elfos, y la pierde sin el aura', () => {
  mesaCarta(); const g = hay('Midnight Guard'), a = hay('Presence of Gond'); igual(habilidadesDePerm(g).length, 0);
  unirA(a.id, g.id); activaBien(g, 'Elf Warrior'); cierto(g.tapped); resuelve();
  igual([caracteristicas(elQue('Elf Warrior')).colores, g.tapped], ['G', false], 'entra el Elfo y se endereza');
  moverPermanente(a.id, 'gy'); igual(habilidadesDePerm(g).length, 0);
});
