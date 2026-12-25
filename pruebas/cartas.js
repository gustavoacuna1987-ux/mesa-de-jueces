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

/* =========================================================================
   GANAR Y PERDER VIDAS (CR 119.9): cada fuente cuenta por separado
   ========================================================================= */
const DE_LA_PILA = () => S.stack.map(o => o.name.split(' — ')[0]);
const mas1 = q => contadoresDe(q)['+1/+1'] || 0;
/** Gana o pierde vidas por una fuente cualquiera, y se disparan las que miran eso. */
const cambiaVida = (p, d) => { cambiarVida(p, d); revisarMuertes([]); };
carta(['Exquisite Blood', 'Bloodthirsty Conqueror'], 'ganas lo mismo que pierde un oponente; lo que pierdes tú no cuenta', l => {
  for (const n of l) {
    mesaCarta(); hay(n); cambiaVida('opp2', -7); igual(DE_LA_PILA(), [n]); resuelve(); igual(vidas(), [47, 40, 33, 40]);
    cambiaVida('you', -3); cambiaVida('opp', 4); cambiaVida('opp', 0); igual(S.stack, []);
  }
});
carta(['Sanguine Bond', 'Vito, Thorn of the Dusk Rose', 'Defiant Bloodlord'], 'un oponente que eliges pierde lo que ganaste', l => {
  for (const n of l) {
    mesaCarta(); hay(n); cambiaVida('you', 5);
    igual(puedeApuntar(n), [pname('opp'), pname('opp2'), pname('opp3')], 'solo oponentes'); apunta(n, pname('opp3')); resuelve(); igual(vidas(), [45, 40, 40, 35]);
    S.life.opp = 0; cambiaVida('you', 1); igual(puedeApuntar(n), [pname('opp2'), pname('opp3')], 'quien quedó en 0 ya no está (CR 800.4a)');
  }
});
carta('Marauding Blight-Priest', 'cada oponente pierde 1, ganes lo que ganes', ([n]) => { mesaCarta(); hay(n); cambiaVida('you', 9); resuelve(); igual(vidas(), [49, 39, 39, 39]); });
carta(['Exquisite Blood', 'Marauding Blight-Priest'], 'Exquisite Blood se dispara una vez por cada oponente que pierde', () => {
  mesaCarta(); hay('Exquisite Blood'); hay('Marauding Blight-Priest'); cambiaVida('you', 1); S.passes = 4; actResolve(); igual(DE_LA_PILA(), Array(3).fill('Exquisite Blood'));
});
carta(['Exquisite Blood', 'Sanguine Bond'], 'sigue solo hasta que no quedan oponentes, y ahí termina', () => {
  mesaCarta(); hay('Exquisite Blood'); hay('Sanguine Bond'); cambiaVida('you', 20); let k = 0;
  while (S.stack.length && k++ < 60) { const o = S.stack[S.stack.length - 1]; if (faltanObjetivos(o)) elegirObjetivos(o.id, [[candidatosObjetivo(o, objetivosPedidos(o)[0])[0]]]); S.passes = 4; actResolve(); }
  igual([vidas(), S.stack.length], [[40 + 20 + 5 * 20, 0, 0, 0], 0]);   // 6 golpes de 20; el último ya no enciende nada: la partida terminó
});
carta(['Bloodthirsty Aerialist', 'Vampire Nighthawk', 'Seraph of Dawn'], 'dos criaturas con vínculo vital son dos disparos; ganar 3 de una vez, uno', () => {
  mesaCarta(); const a = hay('Bloodthirsty Aerialist'), v = hay('Vampire Nighthawk'), s = hay('Seraph of Dawn');
  ataca(v, s); pega(); igual(DE_LA_PILA(), ['Bloodthirsty Aerialist', 'Bloodthirsty Aerialist']); resuelve(); igual([mas1(a), S.life.you], [2, 44]);
  cambiaVida('you', 3); resuelve(); igual(mas1(a), 3);
});
carta('Attended Healer', 'solo la primera vez que ganas vidas en cada turno', ([n]) => {
  mesaCarta(); hay(n); cambiaVida('you', 1); cambiaVida('you', 1); resuelve(); igual(cuantos(/^Cat/), 1);
  S.turn++; S.active = 'opp'; cambiaVida('you', 1); resuelve(); igual(cuantos(/^Cat/), 2, 'en el turno del rival también es la primera');
});
carta('Cat Collector', 'la primera vez, pero solo en tus turnos', ([n]) => {
  mesaCarta(); hay(n); S.active = 'opp'; cambiaVida('you', 1); igual(S.stack, []); S.turn++; S.active = 'you'; cambiaVida('you', 1); cambiaVida('you', 1); resuelve(); igual(cuantos(/^Cat$/), 1);
});
carta(['Vampire Scrivener', 'Wax-Wane Witness'], 'ganar o perder, solo en tu turno', () => {
  mesaCarta(); const v = hay('Vampire Scrivener'), w = hay('Wax-Wane Witness');
  cambiaVida('you', 2); cambiaVida('you', -2); resuelve(); igual([mas1(v), pt(w)], [2, '4/4']); S.active = 'opp'; cambiaVida('you', 2); igual(S.stack, []);
});
carta('Vengeful Warchief', 'el daño de una tierra de dolor también es perder vidas', ([n]) => {
  mesaCarta(); const w = hay(n), t = hay('Caves of Koilos'); activaBien(t, '{W}', { color: 'W' }); igual([S.life.you, DE_LA_PILA()], [39, [n]]); resuelve(); igual(mas1(w), 1);
});
carta('Kavu Predator', 'tantos contadores como vidas ganó el oponente', ([n]) => { mesaCarta(); const k = hay(n); cambiaVida('opp', 4); resuelve(); igual(pt(k), '6/6'); cambiaVida('you', 4); igual(S.stack, []); });
carta('Vilis, Broker of Blood', 'pagar 2 vidas también es perderlas: robas 2 antes de que se resuelva lo que pagaste', ([n]) => {
  mesaCarta('B'); const v = hay(n), o = hay('Serra Angel', 'opp'); activaBien(v, 'Target creature'); igual(S.stack.length, 2); cierto(/Whenever you lose life/.test(S.stack[1].name), DE_LA_PILA().join());
  apunta(n, o); S.passes = 4; actResolve(); igual([S.hand.you.length, S.stack.length, S.life.you], [2, 1, 38]); resuelve(); igual(pt(o), '3/3');
});
carta('Shadowheart, Cleric of War', 'en tu paso final se hace 1 y ese 1 lo repite a cada oponente', ([n]) => { mesaCarta(); hay(n); empieza('end'); resuelve(); igual(vidas(), [39, 38, 38, 38]); });
carta(["Soul's Attendant", 'Soul Warden'], 'ganas 1 cuando entra otra criatura; la de Attendant es opcional', ([a, w]) => {
  mesaCarta(); hay(a); hay(w); disparar(entrar('you', 'Grizzly Bears')); resuelve(); igual(S.life.you, 42);
  disparar(entrar('you', 'Grizzly Bears')); S.stack.find(o => o.name.startsWith(a)).pay = false; resuelve(); igual(S.life.you, 43);
});
carta('Aetherflux Reservoir', 'ganas 1 por cada hechizo lanzado este turno, contándolo a él mismo', ([n]) => {
  mesaCarta('CC', { mano: ['Sol Ring', 'Sol Ring'] }); hay(n); lanzaBien('Sol Ring'); resuelve(); igual(S.life.you, 41); lanzaBien('Sol Ring'); resuelve(); igual(S.life.you, 43);
  igual(activa(elQue(n), '50 damage').lvl, 'err', 'no se paga lo que no se tiene (CR 119.4)'); S.life.you = 55; activaBien(elQue(n), '50 damage'); apunta(n, pname('opp')); resuelve(); igual([S.life.you, S.life.opp], [5, -10]);
});

/* =========================================================================
   OBJETIVOS QUE SON JUGADORES (CR 115.4)
   ========================================================================= */
carta(['Lightning Bolt', 'Lightning Helix'], '3 de daño a cualquier objetivo: un jugador, una criatura o un planeswalker', () => {
  mesaCarta('RRW', { mano: ['Lightning Bolt', 'Lightning Helix'] }); const c = hay('Grizzly Bears', 'opp'), j = hay('Jace Beleren', 'opp'); hay('Sol Ring', 'opp');
  lanzaBien('Lightning Bolt'); igual(puedeApuntar('Lightning Bolt'), ['Grizzly Bears', 'Jace Beleren', ...seatList().map(pname)].sort()); apunta('Lightning Bolt', j); resuelve(); igual([S.bf.opp.includes(j), S.gy.opp], [false, ['Jace Beleren']]);
  lanzaBien('Lightning Helix'); apunta('Lightning Helix', c); resuelve(); igual([S.bf.opp.includes(c), S.life.you], [false, 43]);
});
carta('Sorin Markov', 'con +2 hace 2 de daño y ganas 2', ([n]) => { mesaCarta(); const s = hay(n); activaBien(s, '2 damage'); apunta(n, pname('opp2')); resuelve(); igual([vidas(), lealtadDe(s)], [[42, 40, 38, 40], 6]); });
carta('Goblin Fireslinger', 'apunta a un jugador o a un planeswalker, no a una criatura', ([n]) => {
  mesaCarta(); const g = hay(n), j = hay('Jace Beleren', 'opp'); activaBien(g, '1 damage'); igual(puedeApuntar(n), ['Jace Beleren', ...seatList().map(pname)].sort()); apunta(n, j); resuelve(); igual(lealtadDe(j), 2);
});
carta(["Sovereign's Bite", 'Bump in the Night'], 'pierde 3; Bite apunta a cualquier jugador y además ganas 3', () => {
  mesaCarta('CBB', { mano: ["Sovereign's Bite", 'Bump in the Night'] }); lanzaBien("Sovereign's Bite"); igual(puedeApuntar('Bite').length, 4); apunta('Bite', pname('opp')); resuelve(); igual(vidas(), [43, 37, 40, 40]);
  lanzaBien('Bump in the Night'); igual(puedeApuntar('Bump').length, 3); apunta('Bump', pname('opp')); resuelve(); igual(S.life.opp, 34);
});
carta('Blood Artist', 'cuando muere cualquier criatura, un jugador pierde 1 y ganas 1', ([n]) => { mesaCarta(); hay(n); const b = hay('Grizzly Bears', 'opp'); moverPermanente(b.id, 'gy'); apunta(n, pname('opp3')); resuelve(); igual(vidas(), [41, 40, 40, 39]); });
carta('Triskelion', 'quitar el último contador no la mata (es 1/1); a una Walking Ballista (0/0), sí', ([n]) => {
  mesaCarta(); const t = hay(n); igual(pt(t), '4/4'); for (let i = 0; i < 3; i++) { activaBien(t, '1 damage'); apunta(n, pname('opp')); } resuelve(); igual([pt(t), S.life.opp, S.bf.you.includes(t)], ['1/1', 37, true]);
  igual(activa(t, '1 damage').lvl, 'err', 'sin contadores no se puede pagar');
});

/* =========================================================================
   DIOSES, Y LO QUE DURA HASTA EL FIN DEL TURNO
   ========================================================================= */
carta('Heliod, Sun-Crowned', 'con poca devoción es un encantamiento; con 5 símbolos blancos, una criatura (CR 700.5)', ([n]) => {
  mesaCarta(); const h = hay(n); igual([tipoVivo(h, 'creature'), tipoVivo(h, 'enchantment'), tipoVivo(h, 'god'), ptVivo(h)], [false, true, false, null]);
  hay('Seraph of Dawn'); igual(tipoVivo(h, 'creature'), false, '1 + 2 = 3'); const k = hay('White Knight'); igual([tipoVivo(h, 'creature'), pt(h)], [true, '5/5'], '3 + 2 = 5');
  moverPermanente(k.id, 'gy'); igual(tipoVivo(h, 'creature'), false); hay('White Knight', 'opp'); igual(tipoVivo(h, 'creature'), false, 'las del rival no cuentan');
});
carta('Heliod, Sun-Crowned', 'al ganar vidas, un contador en una criatura o un encantamiento tuyo, también en él; su vínculo vital es para otra', ([n]) => {
  mesaCarta('WC'); const h = hay(n), b = hay('Grizzly Bears'); hay('Sol Ring'); hay('Grizzly Bears', 'opp');
  cambiaVida('you', 1); igual(puedeApuntar(n), ['Grizzly Bears', n].sort()); apunta(n, h); resuelve(); igual(mas1(h), 1);
  hay('Seraph of Dawn'); hay('White Knight'); activaBien(h, 'lifelink'); cierto(tipoVivo(h, 'creature') && !puedeApuntar(n).includes(n), 'otra, no él'); apunta(n, b); resuelve(); cierto(tieneClave(b, 'lifelink'));
});
carta(['Heliod, Sun-Crowned', 'Walking Ballista'], 'con un solo contador Ballista muere antes de recuperarlo; su daño ocurre igual', ([hn, bn]) => {
  mesaCarta('WC'); const h = hay(hn), b = hay(bn); cambiarContadores(b, '+1/+1', 1); activaBien(h, 'lifelink'); apunta(hn, b); resuelve();
  activaBien(b, 'any target'); cierto(!S.bf.you.includes(b), 'murió al pagar (CR 704.5f)'); apunta(bn, pname('opp')); S.passes = 4; actResolve(); igual(S.life.opp, 39);
});
carta(['Athreos, God of Passage', 'Purphoros, God of the Forge'], 'dos colores: cada símbolo cuenta una vez; Purphoros hace 2 a cada oponente y da +1/+0', () => {
  mesaCarta('RCC'); const a = hay('Athreos, God of Passage'); hay('White Knight'); hay('Vampire Nighthawk'); igual(tipoVivo(a, 'creature'), false, '2 + 2 + 2 = 6'); hay('Soul Warden'); igual(pt(a), '5/4', '7');
  const p = hay('Purphoros, God of the Forge'); disparar(entrar('you', 'Grizzly Bears')); resuelve(); igual([vidas(), tipoVivo(p, 'creature')], [[41, 38, 38, 38], false]);
  activaBien(p, '+1/+0'); resuelve(); igual([pt(elQue('Grizzly Bears')), pt(elQue('White Knight'))], ['3/2', '3/2']); const tarde = hay('Grizzly Bears'); igual(pt(tarde), '2/2', 'la que llega después no recibe nada (CR 611.2c)');
});
carta('Overrun', '+3/+3 y arrolladora a las tuyas, y se acaba en la limpieza', ([n]) => {
  mesaCarta('GGGCC', { mano: [n] }); const b = hay('Grizzly Bears'), o = hay('Grizzly Bears', 'opp'); lanzaBien(n); resuelve(); igual([pt(b), tieneClave(b, 'trample'), pt(o)], ['5/5', true, '2/2']);
  empieza('cleanup'); igual([pt(b), tieneClave(b, 'trample')], ['2/2', false]);
});
carta('Vito, Thorn of the Dusk Rose', 'por 5 manás tus criaturas ganan vínculo vital, y el daño lo dispara', ([n]) => {
  mesaCarta('BBCCC'); const v = hay(n), b = hay('Grizzly Bears'); activaBien(v, 'lifelink'); resuelve(); cierto(tieneClave(v, 'lifelink') && tieneClave(b, 'lifelink'));
  ataca(b); pega(); igual(DE_LA_PILA(), [n]); apunta(n, pname('opp2')); resuelve(); igual(vidas(), [42, 38, 38, 40]);
});
carta(['Archangel of Thune', 'Spike Feeder', 'Famished Paladin', 'Resplendent Mentor'], 'un contador a cada criatura tuya, y Paladin se endereza', () => {
  mesaCarta(); const a = hay('Archangel of Thune'), f = hay('Spike Feeder'), p = hay('Famished Paladin'); hay('Resplendent Mentor'); igual(pt(f), '2/2');
  activaBien(f, 'gain 2 life'); p.tapped = true; resuelve(); igual([mas1(a), mas1(f), mas1(p), p.tapped, S.life.you], [1, 2, 1, false, 42]);
  activaBien(p, 'gain 1 life'); cierto(p.tapped); resuelve(); igual([p.tapped, S.life.you], [false, 43]);
  cierto(!habilidadesDePerm(f).some(h => /gain 1 life/.test(h.efecto)), 'Spike Feeder es verde: Mentor no le da nada');
});
carta(['Might Weaver', 'Bolg, Erebor\'s Reckoning'], '«roja o blanca» y «Goblins y Orcos»: cuenta cualquiera de las dos, y siempre criaturas', () => {
  igual(leerOracion('Target red or white creature gains trample until end of turn.').objetivo.filtro.alternativas, [['red', 'creature'], ['white', 'creature']]);
  igual(leerOracion('Other Goblins and Orcs you control get +1/+1 until end of turn.').cada.alternativas, [['goblins'], ['orcs']]);
  igual(leerOracion('You and permanents you control gain hexproof until end of turn.'), null, 'lo que no sabe hacer entero, lo avisa');
});
carta('Katara, Heroic Healer', '«cada OTRA criatura»: ella no recibe el contador', ([n]) => { mesaCarta(); const b = hay('Grizzly Bears'); disparar(entrar('you', n)); resuelve(); igual([mas1(elQue(n)), mas1(b)], [0, 1]); });
carta(['Obliterate', 'Purify', 'Divine Purge'], 'nombran varias clases con «y»: cada una cuenta', () => {
  const mira = (n, mas) => { mesaCarta('WWWWRRCCCCCC', { mano: [n] }); for (const x of ['Grizzly Bears', 'Sol Ring', 'Wastes', 'Sanguine Bond', ...(mas || [])]) hay(x, 'opp'); lanzaBien(n); resuelve(); return S.bf.opp.map(q => q.name).sort(); };
  igual(mira('Obliterate'), ['Sanguine Bond']); igual(mira('Purify'), ['Grizzly Bears', 'Wastes']); igual(mira('Divine Purge', ['Serra Angel']), ['Sanguine Bond', 'Serra Angel', 'Wastes'], 'solo las que cuestan 3 o menos');
});
carta('Teferi, Temporal Pilgrim', 'al robar, su contador es de lealtad de verdad', ([n]) => {
  mesaCarta(); const t = hay(n), c = triggerClauses(t.card).find(x => /loyalty counter/.test(x.effect)), l = lealtadDe(t);
  S.stack.push({ id: uid++, kind: 'trigger', name: n, card: t.card, ctrl: 'you', srcPerm: t.id, effect: c.effect, targets: '' }); resuelve(); igual(lealtadDe(t), l + 1);
});
carta('Ambitious Assault', 'no sabe qué es «modificada»: avisa, no decide', ([n]) => {
  mesaCarta('RCC'); const b = hay('Grizzly Bears'); lanzaBien(n); const e = resuelve(); igual([pt(b), S.hand.you], ['4/2', []]); cierto(/Revisa la condición/.test(mensajes(e)), mensajes(e));
});

/* ---------- copiar, parpadear y enderezar (laboratorio de combos, etapa 2b; copiar.js) ---------- */
/** Elige un modo del disparo que lo espera. */
const eligeModo = trozo => JUGAR.modo(trozo);
/** Pasa por el paso final y resuelve lo que salga. */
const alFinal = () => { empieza('end'); resuelve(); };
carta('Kiki-Jiki, Mirror Breaker', 'la copia entra con prisa, sin legendarias, y se sacrifica al empezar el paso final', ([n]) => {
  mesaCarta(); const k = hay(n), v = hay('Vito, Thorn of the Dusk Rose'), b = hay('Grizzly Bears'), r = hay('Serra Angel', 'opp');
  activaBien(k, 'Create a token'); const o = S.stack[0]; igual(candidatosObjetivo(o, objetivosPedidos(o)[0]).map(x => x.id), [b.id], 'ni las legendarias ni las del rival'); cierto(v && r);
  cambiarContadores(b, '+1/+1', 3); apunta(n, b); resuelve();
  const c = elQue('Grizzly Bears'); igual(enCampo('Grizzly Bears').length, 2); const f = enCampo('Grizzly Bears').find(q => q.token);
  igual([pt(f), tieneClave(f, 'haste'), tieneClave(b, 'haste'), k.tapped, c === b], ['2/2', true, false, true, true], 'copia lo impreso, no los contadores (CR 707.2)');
  alFinal(); igual([enCampo('Grizzly Bears'), S.gy.you, S.alFinal], [[b], [], []]);
  alFinal(); igual(enCampo('Grizzly Bears').length, 1, 'sale una sola vez');
});
carta('Kiki-Jiki, Mirror Breaker', 'copia lo que el original dice: una copia de una copia también tiene prisa, y Brood Monitor trae sus tres fichas', ([n]) => {
  mesaCarta(); const k = hay(n); hay('Brood Monitor'); activaBien(k, 'Create a token'); apunta(n, elQue('Brood Monitor')); resuelve(); igual(enCampo('Eldrazi Scion').length, 3);
  k.tapped = false; activaBien(k, 'Create a token'); apunta(n, enCampo('Brood Monitor').find(q => q.token)); resuelve();
  igual([enCampo('Brood Monitor').filter(q => tieneClave(q, 'haste')).length, enCampo('Eldrazi Scion').length], [2, 6]);
  const guardada = serializar(); restaurar(guardada); igual(enCampo('Brood Monitor').filter(q => tieneClave(q, 'haste')).length, 2, 'al guardar y volver sigue con prisa');
  alFinal(); igual([enCampo('Brood Monitor').length, enCampo('Eldrazi Scion').length], [1, 6]);
});
carta('Kiki-Jiki, Mirror Breaker', 'si le sacan el objetivo no crea nada; si roban la ficha, no la puedes sacrificar', ([n]) => {
  mesaCarta(); const k = hay(n), b = hay('Grizzly Bears'); activaBien(k, 'Create a token'); apunta(n, b); moverPermanente(b.id, 'gy'); resuelve(); igual([S.bf.you.length, (S.alFinal || []).length], [1, 0]);
  const c = hay('Serra Angel'); k.tapped = false; activaBien(k, 'Create a token'); apunta(n, c); resuelve();
  ganarControl(enCampo('Serra Angel').find(q => q.token), 'opp'); alFinal(); igual([enCampo('Serra Angel').length, enCampo('Serra Angel', 'opp').length], [1, 1], 'CR 701.21a');
});
carta('Splinter Twin', 'la criatura encantada se copia a sí misma; la copia no trae el aura y se exilia al final', ([n]) => {
  mesaCarta(); const b = hay('Grizzly Bears'), a = hay(n); unirA(a.id, b.id, { manual: true });
  activaBien(b, 'Create a token'); resuelve(); const f = enCampo('Grizzly Bears').find(q => q.token);
  igual([tieneClave(f, 'haste'), habilidadesDePerm(f).length, enCampo(n).length], [true, 0, 1]);
  b.tapped = false; activaBien(b, 'Create a token'); moverPermanente(b.id, 'gy'); resuelve(); igual(cuantos(/Grizzly/), 2, 'si el original se fue, igual se copia como era (CR 608.2h)');
  alFinal(); igual([cuantos(/Grizzly/), S.gy.you.slice().sort()], [0, ['Grizzly Bears', n]]);
});
carta('Heat Shimmer', 'copia cualquier criatura, y la ficha misma dice que se exilia', ([n]) => {
  mesaCarta('RCC', { mano: [n] }); const r = hay('Serra Angel', 'opp'); lanzaBien(n); apunta(n, r); resuelve();
  const f = elQue('Serra Angel'); igual([f.token, tieneClave(f, 'haste'), tieneClave(f, 'flying'), pt(f)], [true, true, true, '4/4']); alFinal(); igual([cuantos(/Serra/), cuantos(/Serra/, 'opp')], [0, 1]);
});
carta(['Molten Duplication', 'Saheeli Rai'], 'la copia además es un artefacto y gana prisa', () => {
  mesaCarta('RC', { mano: ['Molten Duplication'] }); const b = hay('Grizzly Bears'); lanzaBien('Molten Duplication'); apunta('Molten Duplication', b); resuelve();
  let f = enCampo('Grizzly Bears').find(q => q.token); igual(['artifact', 'creature', 'bear'].map(t => tipoVivo(f, t)), [true, true, true]); cierto(tieneClave(f, 'haste') && !tipoVivo(b, 'artifact')); alFinal(); igual([cuantos(/Grizzly/), S.gy.you], [1, ['Molten Duplication']]);
  S.step = 3; S.stack = []; const s = hay('Saheeli Rai'); activaBien(s, 'Create a token'); apunta('Saheeli', b); resuelve(); f = enCampo('Grizzly Bears').find(q => q.token);
  igual([lealtadDe(s), tieneClave(f, 'haste'), tipoVivo(f, 'artifact')], [1, true, true]); empieza('cleanup'); cierto(tieneClave(f, 'haste'), '«gains haste» sin plazo no se acaba en la limpieza'); alFinal(); igual(cuantos(/Grizzly/), 1);
});
carta('Twinflame', 'una copia por cada objetivo; cada objetivo después del primero cuesta {2}{R}', ([n]) => {
  mesaCarta('RRCCC', { mano: [n] }); const a = hay('Grizzly Bears'), b = hay('Serra Angel'); lanzaBien(n); igual(S.pool.you.length, 3); apunta(n, [a, b]); igual(S.pool.you, '', 'paga {2}{R} por el segundo'); resuelve();
  igual([cuantos(/Grizzly/), cuantos(/Serra/), S.bf.you.filter(q => q.token && tieneClave(q, 'haste')).length], [2, 2, 2]); alFinal(); igual(S.bf.you.map(q => q.id), [a.id, b.id]);
  mesaCarta('RC', { mano: [n] }); hay('Grizzly Bears'); lanzaBien(n); apunta(n, []); resuelve(); igual(S.bf.you.length, 1, 'también se puede lanzar sin objetivos');
});
carta('Dualcaster Mage', 'la copia conserva el objetivo o elige otro; la copia de Twinflame no paga ni cambia de cantidad', ([n]) => {
  mesaCarta('RRRCCC'); S.hand.you = ['Lightning Bolt', n]; const b = hay('Serra Angel', 'opp'); lanzaBien('Lightning Bolt'); apunta('Lightning Bolt', b); lanzaBien(n); S.passes = passesNeeded(); actResolve();
  apunta(n, 'Lightning Bolt'); S.passes = passesNeeded(); actResolve(); const c = S.stack[1]; igual([c.isCopy, faltanObjetivos(c)], [true, true]);
  dejarObjetivos(c.id); igual([c.objetivos[0][0].id, faltanObjetivos(c)], [b.id, false]); resuelve(); igual([b.dano || 0, cuantos(/Serra/, 'opp'), S.gy.you], [6, 0, ['Lightning Bolt']], '3 + 3 a un 4/4');
  mesaCarta('RRRRRCCC'); S.hand.you = ['Twinflame', n]; const x = hay('Grizzly Bears'), y = hay('Memnite'); lanzaBien('Twinflame'); apunta('Twinflame', x); lanzaBien(n); S.passes = passesNeeded(); actResolve();
  apunta(n, 'Twinflame'); S.passes = passesNeeded(); actResolve(); const k = S.stack[1], pool = S.pool.you; igual(objetivosPedidos(k)[0].n, 1, 'un objetivo, como el original (CR 707.10c)');
  apunta('Twinflame (copia)', y); igual(S.pool.you, pool); resuelve(); igual([enCampo('Memnite').length, enCampo('Grizzly Bears').length], [2, 2]);
});
carta('Naru Meha, Master Wizard', 'solo copia hechizos tuyos, y la copia de un hechizo con modos mantiene el modo', ([n]) => {
  mesaCarta('UUUCCCCC'); S.hand.you = ['Izzet Charm', n]; S.pool.you = 'URUUCCCC'; const b = hay('Grizzly Bears', 'opp'); lanzaBien('Izzet Charm'); JUGAR.modo('damage'); apunta('Izzet Charm', b); lanzaBien(n); S.passes = passesNeeded(); actResolve();
  apunta(n, 'Izzet Charm'); S.passes = passesNeeded(); actResolve(); const c = S.stack[1]; igual([c.modos, faltanModos(c)], [S.stack[0].modos, false], 'CR 707.10');
  S.stack[0].ctrl = 'opp'; S.stack.push({ id: uid++, kind: 'trigger', name: n, card: cardByName(n), ctrl: 'you', effect: 'copy target instant or sorcery spell you control.', targets: '' }); const t = S.stack[2]; igual(candidatosObjetivo(t, objetivosPedidos(t)[0]).map(x => x.id), [c.id]);
});
carta('Deceiver Exarch', 'elige el modo al dispararse, y un modo sin objetivos no se puede elegir', ([n]) => {
  mesaCarta(); const w = hay('Wastes'); w.tapped = true; disparar(entrar('you', n)); const o = S.stack[0]; igual([faltanModos(o), faltanObjetivos(o), siguienteDecision().tipo], [true, false, 'modos']);
  igual(elegirModos(o.id, [1]).lvl, 'err', 'el rival no tiene permanentes (CR 700.2b)'); eligeModo('Untap'); apunta(n, w); resuelve(); igual(w.tapped, false);
  const r = hay('Wastes', 'opp'); disparar(entrar('you', n)); eligeModo('Tap target'); apunta(n, r); resuelve(); igual(r.tapped, true);
});
carta(['Pestermite', 'Bounding Krasis'], 'gira o endereza: hace lo contrario de como estaba, y es opcional', l => {
  for (const n of l) { mesaCarta(); const b = hay('Grizzly Bears', 'opp'); for (const quiere of [true, false]) { disparar(entrar('you', n)); apunta(n, b); resuelve(); igual(b.tapped, quiere); }
    disparar(entrar('you', n)); apunta(n, b); S.stack[0].pay = false; resuelve(); igual(b.tapped, false); }
});
carta('Zealous Conscripts', 'toma el control, endereza y da prisa; al terminar el turno se devuelve', ([n]) => {
  mesaCarta(); const r = hay('Serra Angel', 'opp'); r.tapped = true; disparar(entrar('you', n)); apunta(n, r); resuelve(); igual([r.ctrl, r.tapped, tieneClave(r, 'haste')], ['you', false, true]);
  empieza('cleanup'); igual([r.ctrl, tieneClave(r, 'haste')], ['opp', false]);
});
carta(['Village Bell-Ringer', 'Hyrax Tower Scout', 'Corridor Monitor'], 'enderezan tus criaturas, o la que elijas', ([v, h, c]) => {
  mesaCarta(); const a = hay('Grizzly Bears'), w = hay('Wastes'), r = hay('Grizzly Bears', 'opp'), todos = [a, w, r]; todos.forEach(q => { q.tapped = true; });
  disparar(entrar('you', v)); resuelve(); igual(todos.map(q => q.tapped), [false, true, true]);
  disparar(entrar('you', h)); apunta(h, r); resuelve(); igual(r.tapped, false); a.tapped = true; disparar(entrar('you', c)); apunta(c, a); resuelve(); igual(a.tapped, false);
});
carta(['Peregrine Drake', 'Palinchron', 'Great Whale', 'Cloud of Faeries'], '«hasta N tierras»: si hay más giradas, eliges cuáles', l => {
  for (const n of l) {
    const max = { 'Peregrine Drake': 5, 'Cloud of Faeries': 2 }[n] || 7; mesaCarta(); const ts = Array.from({ length: max }, () => hay('Island')); const b = hay('Grizzly Bears'); b.tapped = true;
    const gira = () => ts.forEach(q => { q.tapped = true; }); gira(); disparar(entrar('you', n)); resuelve(); igual([ts.some(q => q.tapped), b.tapped], [false, true], n);
    ts.push(hay('Forest')); gira(); disparar(entrar('you', n)); resuelve(); const d = pendiente('enderezar'); igual(ts.every(q => q.tapped), true);
    igual(cumplirEnderezar(d.id, ts.map(q => q.id)).lvl, 'err', 'son hasta ' + max); cumplirEnderezar(d.id, ts.slice(1).map(q => q.id)); igual([ts[0].tapped, ts.slice(1).some(q => q.tapped), S.pend.length], [true, false, 0]);
  }
  S.pool.you = 'UUCC'; activaBien(hay('Palinchron'), 'Return this'); resuelve(); igual(S.hand.you, ['Palinchron']);
});
carta(['Restoration Angel', 'Felidar Guardian'], 'exilian y devuelven otra carta tuya, como un objeto nuevo', ([r, f]) => {
  mesaCarta(); const b = hay('Grizzly Bears'), a = hay('Serra Angel'), w = hay('Wastes'); cambiarContadores(b, '+1/+1', 2); b.tapped = true;
  disparar(entrar('you', r)); let o = S.stack[0]; igual(candidatosObjetivo(o, objetivosPedidos(o)[0]).map(x => x.id), [b.id], 'ni ángeles ni tierras'); cierto(a);
  apunta(r, b); resuelve(); const n = elQue('Grizzly Bears'); cierto(n.id !== b.id); igual([pt(n), n.tapped, n.sick, S.ex.you], ['2/2', false, true, []]);
  const yo = entrar('you', f); disparar(yo); o = S.stack[0]; const c = candidatosObjetivo(o, objetivosPedidos(o)[0]).map(x => x.id); igual([c.includes(yo.q.id), c.includes(w.id)], [false, true], '«another»: no a sí mismo');
  w.tapped = true; apunta(f, w); resuelve(); igual(elQue('Wastes').tapped, false);
});
carta(['Restoration Angel', 'Eldrazi Displacer'], '«bajo tu control» se queda contigo; «bajo el de su dueño» lo devuelve, y girado', ([r, d]) => {
  mesaCarta(); const x = hay('Grizzly Bears', 'opp'); ganarControl(x, 'you'); disparar(entrar('you', r)); apunta(r, x); resuelve(); let q = elQue('Grizzly Bears'); igual([q.ctrl, q.dueno], ['you', 'opp']);
  S.pool.you = 'CCC'; activaBien(hay(d), 'Exile another'); apunta(d, q); resuelve(); q = elQue('Grizzly Bears', 'opp'); igual([q.tapped, q.dueno, cuantos(/Grizzly/)], [true, undefined, 0]);
  const t = entrar('opp', 'Memnite', { token: true }).q; S.pool.you = 'CCC'; const k = elQue(d); activaBien(k, 'Exile another'); apunta(d, t); resuelve(); igual(cuantos(/Memnite/, 'opp'), 0, 'una ficha exiliada no vuelve (CR 111.7)');
});
carta('Ghostly Flicker', 'salen juntas y vuelven juntas: cada una ve entrar a la otra', ([n]) => {
  mesaCarta('UCC', { mano: [n] }); const a = hay('Soul Warden'), b = hay('Grizzly Bears'); lanzaBien(n); apunta(n, [a, b]); resuelve(); igual([S.bf.you.length, S.life.you, S.gy.you], [2, 41, [n]]);
  mesaCarta('UCC', { mano: [n] }); const c = hay('Soul Warden'), e = hay('Grizzly Bears'); lanzaBien(n); apunta(n, [c, e]); moverPermanente(e.id, 'gy'); resuelve(); igual([S.bf.you.length, S.life.you], [1, 40], 'la que sigue siendo legal igual parpadea');
});
carta(['Deadeye Navigator', 'Silverblade Paladin'], 'emparejadas se dan su habilidad; si una se va, se acaba', ([d, s]) => {
  mesaCarta(); const b = hay('Grizzly Bears'), p = entrar('you', s); disparar(p); resuelve(); igual([parejaDe(b), tieneClave(b, 'double strike'), tieneClave(p.q, 'double strike')], [p.q, true, true]);
  const c = entrar('you', 'Memnite'); disparar(c); igual(S.stack.length, 0, 'ya tiene pareja (CR 702.95d)');
  moverPermanente(b.id, 'gy'); igual([parejaDe(p.q), tieneClave(p.q, 'double strike')], [null, false]);
  const n = entrar('you', d); disparar(n); igual(S.stack.length, 2, 'se dispara la que entra y la que estaba sin pareja'); S.stack.pop(); resuelve(); cumplirEmparejar(pendiente('emparejar').id, c.q.id);
  S.pool.you = 'UC'; activaBien(c.q, 'Exile this creature'); S.stack.length = 1; S.passes = passesNeeded(); actResolve(); const m = elQue('Memnite'); cierto(m.id !== c.q.id); igual([parejaDe(n.q), S.stack.length], [null, 2]);
  S.stack.forEach(o => { o.pay = false; }); resuelve(); igual(parejaDe(m), null, 'es opcional');
});
carta('Eerie Interlude', 'exilia las que quieras y vuelven todas en el paso final', ([n]) => {
  mesaCarta('WCC', { mano: [n] }); const a = hay('Grizzly Bears'), b = hay('Soul Warden'); lanzaBien(n); apunta(n, [a, b]); resuelve(); igual([S.bf.you, S.ex.you.length], [[], 2]); alFinal(); igual([S.bf.you.length, S.ex.you, S.life.you], [2, [], 41]);
});

/* =========================================================================
   MANÁ SIN LÍMITE (laboratorio de combos, etapa 2c)
   ========================================================================= */
/** Cuánto baja la reserva al activar esa habilidad, partiendo de `pool`. */
const cuestaActivar = (q, trozo, pool, mas) => { S.pool.you = pool; activaBien(q, trozo, mas); return pool.length - S.pool.you.length; };
/** Une un aura o un equipo sin lanzarlo. */
const unida = (n, t, p = 'you') => { const a = hay(n, p); unirA(a.id, t.id, { manual: true }); return a; };
/** Resuelve solo lo de arriba. */
const resuelveUno = () => { S.passes = passesNeeded(); return actResolve(); };
carta(['Power Artifact', 'Grim Monolith', 'Basalt Monolith'], 'el artefacto encantado cuesta {2} menos, y nunca menos de un maná', ([n, g, b]) => {
  mesaCarta(); const q = hay(g), z = hay(b); igual(cuestaActivar(q, 'Untap', 'CCCCC'), 4); const a = unida(n, q);
  igual([cuestaActivar(q, 'Untap', 'CCCCC'), cuestaActivar(z, 'Untap', 'CCCCC')], [2, 3], '{4} − {2}; el otro no está encantado');
  a.adj = z.id; igual(cuestaActivar(z, 'Untap', 'CCCCC'), 1, '{3} − {2}'); unida(n, z); igual(cuestaActivar(z, 'Untap', 'CCCCC'), 1, 'con dos, igual queda un maná');
});
carta(['Power Artifact', 'Staff of Domination'], 'un coste de {1} no baja', ([n, s]) => { mesaCarta(); const q = hay(s); unida(n, q); igual([cuestaActivar(q, 'Untap this', 'CCC'), cuestaActivar(q, 'You gain 1', 'CCC')], [1, 1]); });
carta(['Training Grounds', "Biomancer's Familiar", 'Heartstone'], 'rebajan las habilidades de criaturas, solo la parte genérica', ([t, b, h]) => {
  for (const [n, menos] of [[t, 2], [b, 2], [h, 1]]) {
    mesaCarta(); const d = hay('Eldrazi Displacer'), m = hay('Basalt Monolith'), r = hay('Eldrazi Displacer', 'opp'); hay(n); igual(cuestaActivar(d, 'Exile another', 'CCCCC'), 3 - menos, `${n}: {2}{C}`); igual(cuestaActivar(m, 'Untap', 'CCCCC'), 3, 'no es criatura');
    igual(costeDeHabilidad('opp', r, habilidadesDePerm(r)[0], '{2}{C}').coste, n === h ? '{1}{C}' : '{2}{C}', 'Heartstone vale para todos');
    S.pool.you = 'CWW'; const v = hay('Vito, Thorn of the Dusk Rose'); igual(costeDeHabilidad('you', v, habilidadesDePerm(v)[0], '{3}{B}{B}').coste, menos === 2 ? '{1}{B}{B}' : '{2}{B}{B}');
  }
});
carta(['Zirda, the Dawnwaker', 'Basalt Monolith'], 'rebaja lo que activas, menos las habilidades de maná', ([z, b]) => {
  mesaCarta(); const m = hay(b), s = hay('Cascading Cataracts'); hay(z); igual(cuestaActivar(m, 'Untap', 'CCCC'), 1);
  igual(costeDeHabilidad('you', s, habilidadesDePerm(s).find(h => h.tipo === 'mana' && /five/.test(h.efecto)), '{5}').coste, '{5}', 'es de maná'); igual(costeDeHabilidad('opp', m, { texto: '', efecto: '', tipo: 'normal' }, '{3}').coste, '{3}', 'la activa otro');
  S.hand.you = ['Ash Barrens']; S.pool.you = 'CC'; actCiclo('you', 'Ash Barrens'); igual(S.pool.you, 'C', '{1} no baja');
});
carta(['Fluctuator', 'Ash Barrens', 'Basalt Monolith'], 'el ciclo cuesta {2} menos, y puede quedar gratis; lo demás no cambia', ([n, a, b]) => {
  mesaCarta('CCC', { mano: [a] }); hay(n); const m = hay(b); actCiclo('you', a); igual(S.pool.you, 'CCC', '{1} − {2} queda en 0'); S.stack = []; igual(cuestaActivar(m, 'Untap', 'CCC'), 3);
});
carta(['Mirror of Galadriel', 'Éowyn, Lady of Rohan'], '«cuesta {1} menos por cada…» se cuenta al activar; «Equip» también puede costar menos', ([m, e]) => {
  mesaCarta(); const q = hay(m); igual(cuestaActivar(q, 'Scry', 'CCCCCC'), 5); q.tapped = false; hay(e); hay('Ulalek, Fused Atrocity'); hay('Grizzly Bears'); igual(cuestaActivar(q, 'Scry', 'CCCCCC'), 3, 'dos criaturas legendarias');
  const x = hay('Lightning Greaves'), k = hay('Umbral Mantle'), g = hay("Illusionist's Bracers"); cierto(x && k); S.stack = []; S.pool.you = 'CCCC'; equipar('you', g.id, elQue('Grizzly Bears').id); igual(S.pool.you, 'CC', '{3} − {1}');
});
carta(['Rings of Brighthearth', 'Basalt Monolith'], 'al activar puedes pagar {2} para copiar la habilidad; las de maná no', ([n, b]) => {
  mesaCarta('CCCCC'); const r = hay(n), m = hay(b); m.tapped = true; activaBien(m, 'Untap'); igual([S.stack.length, S.stack[1].cost, S.pool.you], [2, '{2}', 'CC']); resuelveUno(); igual([S.pool.you, S.stack.length, S.stack[1].isCopy], ['', 2, true]);
  resuelveUno(); igual([m.tapped, S.stack.length], [false, 1], 'la copia se resuelve primero'); m.tapped = true; resuelveUno(); igual([m.tapped, S.stack.length], [false, 0]);
  activaBien(m, 'Add'); igual([S.stack.length, S.pool.you], [0, 'CCC'], 'es de maná'); activaBien(m, 'Untap'); resuelveUno(); igual([S.stack.length, m.tapped], [1, true], 'sin maná no hay copia'); resuelve(); igual(m.tapped, false); cierto(r);
});
carta(['Rings of Brighthearth', 'Voltaic Key'], 'la copia tiene los mismos objetivos o eliges otros', ([n, k]) => {
  mesaCarta('CCCCCC'); hay(n); const q = hay(k), a = hay('Sol Ring'), z = hay('Basalt Monolith'); a.tapped = z.tapped = true; activaBien(q, 'Untap'); apunta(k, a); resuelveUno(); const c = S.stack[S.stack.length - 1];
  cierto(c.isCopy && faltanObjetivos(c)); apunta('(copia)', z); resuelve(); igual([a.tapped, z.tapped], [false, false]);
  a.tapped = true; q.tapped = false; activaBien(q, 'Untap'); apunta(k, a); resuelveUno(); dejarObjetivos(S.stack[S.stack.length - 1].id); resuelve(); igual(a.tapped, false);
});
carta(['Rings of Brighthearth', 'Solemn Simulacrum'], 'si se va para pagar el coste, ya no copia; y no ve lo que activa un rival', ([n]) => {
  mesaCarta('CCCCCCC'); const r = hay(n), i = hay('Ingenuity Engine'), h = habilidadesDePerm(i).find(x => /Return/.test(x.efecto)); cierto(activarHabilidad('you', i.id, { ...h, sacrificados: [r.id] }).lvl !== 'err'); igual(S.stack.length, 1);
  mesaCarta(); hay(n, 'opp'); const m = hay('Basalt Monolith'); S.pool.you = 'CCC'; activaBien(m, 'Untap'); igual(S.stack.length, 1);
});
carta(['Rings of Brighthearth', 'Ash Barrens'], 'el ciclo es una habilidad activada: también se copia', ([n, a]) => { mesaCarta('CCC', { mano: [a] }); hay(n); actCiclo('you', a); igual([S.stack.length, S.pool.you], [2, 'CC']); resuelveUno(); igual(S.stack.filter(o => o.isCopy).length, 1); });
carta(["Illusionist's Bracers", "Battlemage's Bracers"], 'copian lo que activa la criatura equipada', ([i, b]) => {
  mesaCarta(); const v = hay('Prodigal Pyromancer'), w = hay('Prodigal Pyromancer'), e = unida(i, v); activaBien(w, 'deals 1'); igual(S.stack.length, 1); S.stack = []; activaBien(v, 'deals 1'); apunta('Prodigal', 'Oponente 1'); igual([S.stack.length, S.stack[1].optional], [2, false]);
  resuelveUno(); dejarObjetivos(S.stack[1].id); resuelve(); igual(S.life.opp, 38); cierto(e);
  mesaCarta('C'); const x = hay('Prodigal Pyromancer'); unida(b, x); x.sick = true; activaBien(x, 'deals 1'); igual(S.stack[1].cost, '{1}'); cierto(tieneClave(x, 'haste'));
});
carta(['Crackdown Construct', 'Ceaseless Searblades', 'Verrak, Warped Sengir'], 'otros disparos al activar; si la condición no se entiende, no copia y avisa', ([c, s, v]) => {
  mesaCarta('CCCCCC'); const q = hay(c), m = hay('Basalt Monolith'), t = hay('Wastes'); activaBien(m, 'Add'); activaBien(t, 'Add'); igual(S.stack.length, 0); activaBien(m, 'Untap'); resuelve(); igual(pt(q), '3/3');
  mesaCarta('RRR'); const z = hay(s); activaBien(hay('Basalt Monolith'), 'Add'); igual([S.stack.length, pt(z)], [0, '2/4'], 'no es un Elemental');
  mesaCarta('CCC'); hay(v); activaBien(hay('Basalt Monolith'), 'Untap'); igual(S.stack.length, 2); resuelve(); igual([S.stack.length, S.tally.copies], [0, 0]); cierto(coberturaCarta(cardByName(v)).some(h => h.estado !== 'si'));
});
carta(['Isochron Scepter', 'Dramatic Reversal'], 'graba un instantáneo de valor 2 o menos y lanza copias; la carta sigue en el exilio', ([n, d]) => {
  mesaCarta('CC', { mano: [n, d, 'Lightning Bolt', 'Ulamog, the Defiler', 'Ghostly Flicker'] }); lanzaBien(n); resuelve(); const q = elQue(n); igual(candidatosImpronta(q), [d, 'Lightning Bolt'], 'ni criaturas ni valor 3'); cierto(imprimir(q.id, d).lvl !== 'err'); igual(S.ex.you, [d]);
  const m = hay('Sol Ring'), t = hay('Wastes'), c = hay('Monastery Swiftspear'); m.tapped = t.tapped = true; S.pool.you = 'CC'; activaBien(q, 'copy the exiled'); igual([q.tapped, S.pool.you], [true, '']); resuelve(); const p = pendiente('copiaImpronta');
  cumplirCopiaImpronta(p.id, true); cierto(S.stack.length >= 1 && S.stack[0].isCopy); igual(lanzadosEsteTurno('you').length, 2, 'la copia se lanza'); resuelve(); igual([m.tapped, q.tapped, t.tapped, S.ex.you, S.gy.you], [false, false, true, [d], []]); cierto(c);
  S.pool.you = 'CC'; activaBien(q, 'copy the exiled'); resuelve(); cumplirCopiaImpronta(pendiente('copiaImpronta').id, false); igual([S.stack.length, q.tapped], [0, true], 'es opcional');
  q.tapped = false; S.pool.you = 'CC'; activaBien(q, 'copy the exiled'); moverPermanente(q.id, 'gy'); resuelve(); pendiente('copiaImpronta'); S.pend = []; S.stack = [];
  const v = hay(n); S.pool.you = 'CC'; activaBien(v, 'copy the exiled'); resuelve(); igual(S.pend, [], 'sin carta grabada no hace nada');
});
carta(['Isochron Scepter', 'Lightning Bolt'], 'la copia elige objetivos al lanzarse', ([n, b]) => {
  mesaCarta('CC'); const q = hay(n); moverCarta('you', 'pila', b, 'ex'); q.imprint = b; activaBien(q, 'copy the exiled'); resuelve(); cumplirCopiaImpronta(pendiente('copiaImpronta').id, true); apunta(b, 'Oponente 1'); resuelve(); igual([S.life.opp, S.gy.you], [37, []]);
});
carta(['Priest of Titania', 'Elvish Archdruid', 'Circle of Dreams Druid', "Gaea's Cradle", 'Tolarian Academy', "Serra's Sanctum"], 'cuentan lo suyo en el momento de girar', ([p, a, c, g, t, s]) => {
  mesaCarta(); const P = hay(p), A = hay(a), C = hay(c), G = hay(g), T = hay(t), E = hay(s); hay('Llanowar Elves'); hay('Llanowar Elves', 'opp'); hay('Grizzly Bears'); hay('Sol Ring'); hay('Earthcraft');
  igual(manaDe(P, 'Add'), 'G'.repeat(5), 'todos los Elfos de la mesa'); igual(manaDe(A, 'Add'), 'G'.repeat(4), 'los tuyos'); igual(manaDe(C, 'Add'), 'G'.repeat(5), 'tus criaturas'); igual(manaDe(G, 'Add'), 'G'.repeat(5)); igual(manaDe(T, 'Add'), 'U'); igual(manaDe(E, 'Add'), 'W'); igual(pt(P), '2/2');
});
carta(['Viridian Joiner', 'Marwyn, the Nurturer', 'Bighorner Rancher'], 'según el poder que tiene ahora', ([v, m, b]) => {
  mesaCarta(); const q = hay(v), w = hay(m), r = hay(b); igual([manaDe(q, 'Add'), manaDe(w, 'Add')], ['G', 'G']); cambiarContadores(q, '+1/+1', 2); igual(manaDe(q, 'Add'), 'GGG'); disparar(entrar('you', 'Llanowar Elves')); resuelve(); igual(manaDe(w, 'Add'), 'GG');
  hay('Serra Angel'); igual(manaDe(r, 'Add'), 'GGGG', 'el mayor de tus criaturas'); cambiarContadores(w, '-1/-1', 5); S.pool.you = ''; w.tapped = false; activa(w, 'Add'); igual(S.pool.you, '', 'un poder negativo cuenta como 0 (CR 107.1b)');
});
carta(['Bloom Tender', 'Faeburrow Elder'], 'uno de cada color entre tus permanentes, sin incoloro', ([b, f]) => {
  mesaCarta(); const q = hay(b); hay('Sol Ring'); hay('Island'); igual(manaDe(q, 'For each'), 'G'); hay('Freed from the Real'); igual(manaDe(q, 'For each'), 'UG'); const e = hay(f); igual(manaDe(e, 'For each'), 'WUG');
});
carta(["Karametra's Acolyte", 'Overgrown Battlement', 'Cabal Coffers'], 'devoción, palabras clave y pantanos', ([k, o, c]) => {
  mesaCarta(); const q = hay(k), w = hay(o), z = hay(c); hay('Wall of Omens'); hay('Grizzly Bears'); igual(manaDe(q, 'Add'), 'GGG', 'sus propios símbolos y los demás'); igual(manaDe(w, 'Add'), 'GG', 'dos con defensor');
  hay('Swamp'); hay('Swamp'); S.pool.you = 'CC'; activaBien(z, 'Add'); igual(S.pool.you, 'BB');
});
carta(['Freed from the Real', 'Bloom Tender'], 'gira o endereza a la criatura encantada', ([f, b]) => {
  mesaCarta('UU'); const q = hay(b), a = unida(f, q); activaBien(a, 'Tap'); resuelve(); igual(q.tapped, true); activaBien(a, 'Untap'); resuelve(); igual([q.tapped, S.pool.you], [false, '']);
});
carta(["Pemmin's Aura", 'Claustrophobia', 'Second Wind', 'Sword of the Paruns'], 'la criatura unida se gira, se endereza o gana algo', ([p, c, s, w]) => {
  mesaCarta('UUU'); const q = hay('Grizzly Bears'), a = unida(p, q); q.tapped = true; activaBien(a, 'Untap'); resuelve(); igual(q.tapped, false); activaBien(a, 'flying'); resuelve(); cierto(tieneClave(q, 'flying')); 
  const r = hay('Grizzly Bears', 'opp'), k = entrar('you', c); k.q.adj = r.id; disparar(k); resuelve(); igual([r.tapped, q.tapped], [true, false]); const z = unida(s, r); activaBien(z, 'Untap'); resuelve(); igual(r.tapped, false);
  S.pool.you = 'CCC'; activaBien(unida(w, q), 'tap or untap'); resuelve(); igual(q.tapped, true);
});
carta(['Devoted Druid', 'Vizier of Remedies'], 'el contador es el coste; con Vizier no se pone ninguno', ([d, v]) => {
  mesaCarta(); const q = hay(d); igual(manaDe(q, 'Add'), 'G'); activaBien(q, 'Untap'); igual([pt(q), q.tapped], ['-1/1', true]); resuelve(); igual(q.tapped, false); activaBien(q, 'Untap'); igual(cuantos(/Devoted/), 0, 'con resistencia 0 muere antes de enderezarse'); resuelve();
  mesaCarta(); const w = hay(d), z = hay(v), r = hay(d, 'opp'); w.tapped = true; activaBien(w, 'Untap'); resuelve(); igual([pt(w), w.tapped], ['0/2', false]); ponerContadores(r, '-1/-1', 1, []); igual(pt(r), '-1/1', 'solo tus criaturas');
  ponerContadores(w, '-1/-1', 3, []); igual(contadoresDe(w)['-1/-1'], 2); ponerContadores(w, '+1/+1', 1, []); igual(contadoresDe(w)['+1/+1'], 1); cierto(z); ajustarContador(w.id, '-1/-1', 1); igual(contadoresDe(w)['-1/-1'], 3, 'lo que corriges a mano no se cambia');
});
carta(['Hardened Scales', 'Branching Evolution', 'Winding Constrictor'], 'uno más, el doble, y juntas primero uno más', ([h, b, w]) => {
  mesaCarta(); const q = hay('Grizzly Bears'), pon = (t = '+1/+1') => { const a = contadoresDe(q)[t] || 0; ponerContadores(q, t, 1, []); return contadoresDe(q)[t] - a; }; hay(h); igual([pon(), pon('charge')], [2, 1]); hay(b); igual(pon(), 4, '(1 + 1) × 2'); hay(w); igual([pon(), pon('charge')], [6, 2]);
  const x = entrar('you', 'Walking Ballista'); cierto(x); igual(contadoresDe(x.q)['+1/+1'] || 0, 0, 'entra con 0: no hay nada que aumentar');
  const s = entrar('you', 'Spike Feeder').q; igual(contadoresDe(s)['+1/+1'], 8, 'entra con dos: (2 + 1 + 1) × 2');
});
carta(['Earthcraft', 'Squirrel Nest'], 'el aura le da la habilidad a la tierra; girar una criatura con mareo sirve', ([e, s]) => {
  mesaCarta(); const f = hay('Forest'), k = hay(e), a = unida(s, f), w = hay('Wastes'); igual(manaDe(f, 'Add'), 'G'); f.tapped = false; activaBien(f, 'Create'); resuelve(); const q = enCampo('Squirrel')[0]; igual([f.tapped, pt(q), conMareo(q)], [true, '1/1', true]);
  igual(activa(k, 'Untap target').lvl, 'err', 'hay que elegir'); igual(activa(k, 'Untap target', { girados: [w.id] }).lvl, 'err', 'no es criatura'); activaBien(k, 'Untap target', { girados: [q.id] }); igual(q.tapped, true); apunta(e, f); resuelve(); igual(f.tapped, false);
  igual(activa(k, 'Untap target', { girados: [q.id] }).lvl, 'err', 'ya está girada'); moverPermanente(a.id, 'gy'); cierto(!habilidadesDePerm(f).some(h => /Create/.test(h.efecto)));
});
carta(['Heritage Druid', 'Loam Dryad', 'Sunshot Militia'], 'girar otras: tres Elfos, una criatura que no sea ella, artefactos o criaturas', ([h, l, m]) => {
  mesaCarta(); const q = hay(h), a = hay('Llanowar Elves'), b = hay('Llanowar Elves'), o = hay('Grizzly Bears'); igual(activa(q, 'Add', { girados: [q.id, a.id, o.id] }).lvl, 'err'); activaBien(q, 'Add', { girados: [q.id, a.id, b.id] }); igual([S.pool.you, q.tapped], ['GGG', true]);
  S.pool.you = ''; const d = hay(l); igual(activa(d, 'Add', { girados: [d.id], color: 'R' }).lvl, 'err', '{T} ya la gira'); activaBien(d, 'Add', { girados: [o.id], color: 'R' }); igual([S.pool.you, d.tapped, o.tapped], ['R', true, true]);
  const s = hay(m), r = hay('Sol Ring'); activaBien(s, 'deals 1', { girados: [r.id, s.id] }); resuelve(); igual([r.tapped, S.life.opp], [true, 39]);
});
carta(['Umbral Mantle', 'Staff of Domination', 'Priest of Titania'], 'enderezarse como coste, y crecer', ([u, s, p]) => {
  mesaCarta('CCC'); const q = hay(p); unida(u, q); igual(activa(q, '{Q}').lvl, 'err', 'no está girada'); q.tapped = true; activaBien(q, '{Q}'); igual(q.tapped, false); resuelve(); igual(pt(q), '3/3');
  const f = hay(s); S.pool.you = 'CCCC'; q.tapped = true; activaBien(f, 'Untap target'); apunta(s, q); resuelve(); activaBien(f, 'Untap this'); resuelve(); igual([q.tapped, f.tapped, S.pool.you], [false, false, '']);
});
carta(['Gangrenous Goliath', 'Purple Pentapus'], 'desde el cementerio, girando otras: se eligen y quedan giradas', ([g, p]) => {
  mesaCarta('CCB', { gy: [g, p] }); const cs = [hay('Cabal Archon'), hay('Cabal Archon'), hay('Cabal Archon')], ids = cs.map(q => q.id);
  igual(activarDesdeCementerio('you', g, 0, ids.slice(0, 2)).lvl, 'err', 'pide tres Clérigos'); cierto(activarDesdeCementerio('you', g, 0, ids).lvl !== 'err'); igual(cs.map(q => q.tapped), [true, true, true]); resuelve(); igual([S.hand.you, S.gy.you], [[g], [p]]);
  igual(activarDesdeCementerio('you', p, 0, [ids[0]]).lvl, 'err', 'ya está girado'); cs[0].tapped = false; cierto(activarDesdeCementerio('you', p, 0, [ids[0]]).lvl !== 'err'); igual([cs[0].tapped, S.pool.you], [true, '']);
});
carta(['Mask of Law and Grace', "Hunter's Blowgun", 'Reduce in Stature', 'Alpha Authority'], 'lo que da un aura: las dos protecciones; lo que no se aplica, el mapa lo dice', ([m, b, r, a]) => {
  mesaCarta(); const q = hay('Grizzly Bears'); unida(m, q); igual((caracteristicas(q).claves.get('protection') || []).length, 2); unida(b, q); igual(tieneClave(q, 'deathtouch'), false, 'es solo en tu turno: no se da a ciegas'); unida(a, q); cierto(tieneClave(q, 'hexproof'));
  for (const n of [b, r, a]) cierto(coberturaCarta(cardByName(n)).some(h => h.estado !== 'si'), n);
});
carta(['Greenbelt Guardian', 'Shang-Chi, Martial Mentor'], 'Exhaust y Power-up se usan una sola vez: Playmat avisa que no lo cuenta', ([g, s]) => {
  for (const [n, pool] of [[g, 'GGGG'], [s, 'GGGGGGG']]) { mesaCarta(pool); const q = hay(n), e = activaBien(q, '+1/+1 counters on'); cierto(e.findings.some(f => /límite de veces/.test(f.msg)), n); resuelve(); igual(contadoresDe(q)['+1/+1'], n === g ? 3 : 6, 'Shang-Chi pone el doble'); cierto(coberturaCarta(cardByName(n)).some(h => h.estado !== 'si')); }
});
carta('Hellraiser Goblin', 'da prisa; que deban atacar no lo obliga Playmat, y el mapa lo dice', ([n]) => {
  mesaCarta(); hay(n); cierto(tieneClave(hay('Grizzly Bears'), 'haste')); igual(coberturaCarta(cardByName(n)).map(h => h.estado), ['parcial']);
});

/* =========================================================================
   CEMENTERIO: persistir, inmortal, volver y dejar el campo (laboratorio de combos, etapa 2d)
   ========================================================================= */
/** Muere de verdad (como si lo sacrificaras) y se resuelve todo. */
const muere = q => { moverPermanente(q.id, 'gy'); resuelve(); };
carta(['Kitchen Finks', 'Vizier of Remedies'], 'persistir: vuelve una vez con un -1/-1; con Vizier vuelve sin nada, siempre', ([k, v]) => {
  mesaCarta(); const q = hay(k); q.tapped = true; muere(q); const r = elQue(k); igual([pt(r), r.tapped, conMareo(r), S.life.you, S.gy.you], ['2/1', false, true, 42, []]); cierto(r.id !== q.id, 'es un objeto nuevo');
  muere(r); igual([cuantos(/Finks/), S.gy.you, S.life.you], [0, [k], 42], 'con un -1/-1 ya no vuelve');
  mesaCarta(); hay(v); let x = hay(k); for (let i = 0; i < 3; i++) { muere(x); x = elQue(k); igual([pt(x), S.life.you], ['3/2', 42 + 2 * i]); }
});
carta(['Young Wolf', "Geralf's Messenger"], 'inmortal: vuelve una vez con un +1/+1; entra girado si así entra', ([y, g]) => {
  mesaCarta(); muere(hay(y)); igual(pt(elQue(y)), '2/2'); muere(elQue(y)); igual(S.gy.you, [y]);
  moverPermanente(hay(g).id, 'gy'); resuelveUno(); const q = elQue(g); igual([pt(q), q.tapped], ['4/3', true]); apunta(g, 'Oponente 1'); resuelve(); igual(S.life.opp, 38);
});
carta(['Kitchen Finks', 'Young Wolf'], 'no vuelve si la sacan del cementerio antes, ni si es una ficha; si era de otro, vuelve con su dueño', ([k, y]) => {
  mesaCarta(); moverPermanente(hay(k).id, 'gy'); cierto(S.stack.length === 1); moverDeZona('you', 'gy', 0, 'ex'); resuelve(); igual([S.ex.you, S.bf.you.length], [[k], 0]);
  mesaCarta(); const f = entrar('you', y, { token: true }).q; muere(f); igual([S.bf.you.length, S.gy.you], [0, []]);
  mesaCarta(); const p = hay(y, 'opp'); ganarControl(p, 'you', {}); p.dueno = 'opp'; muere(p); igual([enCampo(y).length, enCampo(y, 'opp').length], [0, 1]);
  mesaCarta(); moverPermanente(hay(k).id, 'ex'); igual(S.stack.length, 0, 'exiliada no es morir'); 
});
carta(['Mikaeus, the Unhallowed', 'Grizzly Bears', 'Pitiless Plunderer', 'Kitchen Finks'], '+1/+1 e inmortal a las que no son Humano; con persistir se alternan los contadores', ([m, b, p, k]) => {
  mesaCarta(); const M = hay(m), o = hay(b), h = hay(p), r = hay(b, 'opp'); igual([pt(M), pt(o), pt(h), pt(r)], ['5/5', '3/3', '1/4', '2/2']); igual([M, o, h, r].map(q => tieneClave(q, 'undying')), [false, true, false, false]);
  muere(o); igual(pt(elQue(b)), '4/4'); cierto(coberturaCarta(cardByName(m)).filter(x => x.estado !== 'si').length === 1, 'solo falta lo del Humano que hace daño');
  mesaCarta(); hay(m); const f = hay(k); cambiarContadores(f, '-1/-1', 1); muere(f); igual(contadoresDe(elQue(k))['+1/+1'], 1); muere(elQue(k)); igual([contadoresDe(elQue(k))['-1/-1'], S.life.you], [1, 44]);
});
carta(['Mikaeus, the Unhallowed', 'Triskelion'], 'vuelve con sus tres contadores y uno más', ([m, t]) => {
  mesaCarta(); hay(m); const q = hay(t); igual([pt(q), contadoresDe(q)['+1/+1']], ['5/5', 3]);
  for (const a of ['Oponente 1', q, q]) { activaBien(q, 'Remove'); const o = S.stack[S.stack.length - 1], s = objetivosPedidos(o)[0]; elegirObjetivos(o.id, [[candidatosObjetivo(o, s).find(c => (a.id ? c.id === a.id : c.p === 'opp'))]]); resuelve(); }
  const r = elQue(t); igual([S.life.opp, r.id !== q.id, pt(r), contadoresDe(r)['+1/+1']], [39, true, '6/6', 4]);
});
carta(['Grizzly Bears', 'Young Wolf'], 'un +1/+1 y un -1/-1 se anulan; si muere en ese momento, se va con los que tenía', ([b, y]) => {
  mesaCarta(); const q = hay(b); cambiarContadores(q, '+1/+1', 3); cambiarContadores(q, '-1/-1', 1); revisarMuertes([]); igual([contadoresDe(q)['+1/+1'], contadoresDe(q)['-1/-1'] || 0, pt(q)], [2, 0, '4/4']);
  const w = hay(y); cambiarContadores(w, '+1/+1', 1); cambiarContadores(w, '-1/-1', 2); revisarMuertes([]); resuelve(); igual([cuantos(/Wolf/), S.gy.you], [0, [y]], 'tenía un +1/+1 al morir (CR 704.3)');
});
carta(['Melira, Sylvok Outcast', 'Kitchen Finks', "Melira's Keepers", 'Solemnity', 'Devoted Druid', 'Triskelion'], 'los contadores que no se pueden poner', ([m, k, mk, s, d, t]) => {
  mesaCarta(); hay(m); const q = hay(k), r = hay('Grizzly Bears', 'opp'), x = hay(d); muere(q); igual(pt(elQue(k)), '3/2'); ponerContadores(r, '-1/-1', 1, []); igual(pt(r), '1/1', 'solo las tuyas'); ponerContadores(elQue(k), '+1/+1', 1, []); igual(pt(elQue(k)), '4/3', 'los +1/+1 sí');
  x.tapped = true; igual(activa(x, 'Untap').lvl, 'err', 'no puede pagar el coste (CR 118.3)');
  mesaCarta(); const w = hay(mk); ponerContadores(w, '+1/+1', 1, []); igual(pt(w), '4/4'); hay(s); const e = entrar('opp', t); cierto(e); igual(pt(e.q), '1/1'); muere(hay(k)); igual(pt(elQue(k)), '3/2');
});
carta(['Gravecrawler', 'Carrion Feeder', 'Blood Artist'], 'se lanza desde el cementerio solo con un Zombi; no puede bloquear', ([g, c, b]) => {
  mesaCarta('BB', { gy: [g] }); hay(b); cierto(lanzarDelCementerio('you', g).lvl === 'err', 'sin Zombi no'); igual([S.gy.you, S.pool.you], [[g], 'BB']); const z = hay(c);
  cierto(lanzarDelCementerio('you', g).lvl !== 'err'); igual([S.gy.you, S.pool.you, S.stack.length], [[], 'B', 1]); moverPermanente(z.id, 'gy'); apunta(b, 'Oponente 1'); resuelve(); igual([enCampo(g).length, S.life.opp], [1, 39], 'el Zombi solo hace falta al empezar');
  cierto(noPuedeBloquear(elQue(g))); cierto(!noPuedeBloquear(elQue(b)));
  mesaCarta('BB', { gy: [g] }); hay(c, 'opp'); cierto(lanzarDelCementerio('you', g).lvl === 'err', 'el Zombi tiene que ser tuyo'); hay(c); S.step = PASO_DE('attack'); cierto(lanzarDelCementerio('you', g).lvl === 'err', 'es criatura: solo en tu fase principal');
  mesaCarta('B', { gy: ['Grizzly Bears'] }); hay(c); cierto(lanzarDelCementerio('you', 'Grizzly Bears').lvl === 'err');
});
carta(['Reassembling Skeleton', 'Retrofitted Transmogrant'], 'vuelven solos del cementerio al campo, girados; con sus contadores', ([r, t]) => {
  mesaCarta('CBCCCB', { gy: [r, t] }); cierto(activarDesdeCementerio('you', r).lvl !== 'err'); resuelve(); igual([elQue(r).tapped, S.gy.you, S.pool.you.length], [true, [t], 4]); cierto(activarDesdeCementerio('you', t).lvl !== 'err'); resuelve(); const q = elQue(t); igual([pt(q), q.tapped, S.pool.you], ['3/3', true, '']);
});
carta(['Reveillark', 'Karmic Guide', 'Grizzly Bears', 'Serra Angel', 'Tarmogoyf'], 'al dejar el campo devuelve hasta dos de fuerza 2 o menos', ([r, k, b, s]) => {
  mesaCarta('', { gy: [k, b, s] }); moverPermanente(hay(r).id, 'gy'); igual(puedeApuntar(r), [b, k], 'ni Serra Angel ni Reveillark, que tienen 4'); apunta(r, [k, b]); resuelveUno(); apunta(k, r); resuelve(); igual([enCampo(r).length, enCampo(k).length, enCampo(b).length, S.gy.you], [1, 1, 1, [s]]);
  S.gy.you = [b]; moverPermanente(elQue(r).id, 'ex'); cierto(S.stack.length === 1, 'también si se exilia'); 
});
carta(['Thragtusk', 'Thalakos Seer', 'Brandywine Farmer', 'Vela the Night-Clad', 'Lightning Greaves'], '«cuando deja el campo»: a cualquier zona, una vez', ([t, s, f, v]) => {
  mesaCarta(); moverPermanente(hay(t).id, 'hand'); resuelve(); igual([cuantos(/Beast/), S.hand.you], [1, [t]]); muere(hay(s)); igual(S.hand.you.length, 2); 
  mesaCarta(); const q = entrar('you', f); disparar(q); resuelve(); igual(cuantos(/Food/), 1); muere(q.q); igual(cuantos(/Food/), 2);
  mesaCarta(); const V = hay(v), b = hay('Grizzly Bears'), o = hay('Grizzly Bears', 'opp'), l = hay('Lightning Greaves'); moverPermanente(l.id, 'gy'); moverPermanente(o.id, 'gy'); igual(S.stack.length, 0, 'ni artefactos ni las del rival'); moverPermanente(b.id, 'ex'); resuelve(); igual(S.life.opp, 39); muere(V); igual(S.life.opp, 38, 'ella misma también');
});
carta(['Murderous Redcap', 'Spikeshot Goblin', 'Skarrgan Skybreaker', 'Juri, Master of the Revue'], 'daño igual a su fuerza, también si ya no está', ([r, s, k, j]) => {
  const alRival = () => { const o = [...S.stack].reverse().find(faltanObjetivos), sp = objetivosPedidos(o)[0]; elegirObjetivos(o.id, [[candidatosObjetivo(o, sp).find(c => c.p === 'opp')]]); };
  mesaCarta(); const e = entrar('you', r); disparar(e); alRival(); resuelve(); igual(S.life.opp, 38); moverPermanente(e.q.id, 'gy'); resuelveUno(); alRival(); resuelve(); igual([S.life.opp, pt(elQue(r))], [37, '1/1'], 'vuelve con un -1/-1: hace 1');
  mesaCarta(); const f = entrar('you', r); disparar(f); alRival(); cambiarContadores(f.q, '+1/+1', 2); moverPermanente(f.q.id, 'ex'); resuelve(); igual(S.life.opp, 36, 'la fuerza que tenía al irse (CR 608.2h)');
  mesaCarta('RCC'); const q = hay(s); cambiarContadores(q, '+1/+1', 3); activaBien(q, 'deals'); alRival(); resuelve(); igual(S.life.opp, 36); const w = hay(k); activaBien(w, 'deals'); alRival(); resuelve(); igual([S.life.opp, cuantos(/Skarrgan/)], [30, 0], '3 más 3 por sed de sangre');
  const J = hay(j); cambiarContadores(J, '+1/+1', 4); moverPermanente(J.id, 'gy'); alRival(); resuelve(); igual(S.life.opp, 25);
});
carta('Warstorm Surge', '«it» es la criatura que entra, no el encantamiento: Playmat avisa', ([n]) => {
  mesaCarta(); hay(n); disparar(entrar('you', 'Serra Angel')); const e = resuelve(); igual(S.life.opp, 40); cierto(e.findings.some(f => /no sabe hacer/.test(f.msg)), mensajes(e));
});
carta(['Baru, Wurmspeaker', 'Imperious Perfect', 'Feline Sovereign', 'Forsaken Monument'], '«… que controlas obtienen +N/+N y tienen…», y los plurales raros', ([b, i, c, f]) => {
  mesaCarta(); hay(b); const w = hay('Craw Wurm'), o = hay('Grizzly Bears'); igual([pt(w), pt(o), tieneClave(w, 'trample'), tieneClave(o, 'trample')], ['8/6', '2/2', true, false]);
  hay(i); const e = hay('Llanowar Elves'); igual([pt(e), pt(elQue(i))], ['2/2', '2/2'], '«Elves» es Elf; ella no se cuenta'); hay(c); hay(f); const g = hay('Savannah Lions'); igual(pt(g), '3/2'); cierto(tieneClave(g, 'protection'));
});
carta(['Bladetusk Boar', 'Grizzly Bears', 'Hill Giant', 'Solemn Simulacrum'], 'intimidar: la bloquean artefactos o las de su color', ([b, g, h, s]) => {
  for (const [n, bien] of [[g, false], [h, true], [s, true]]) { mesaCarta(); const a = hay(b), x = hay(n, 'opp'); ataca(a); S.stack = []; S.step = PASO_DE('block'); igual(actBlock([[x.id, a.id]]).lvl !== 'err', bien, n); }
});
carta(['Appa, Steadfast Guardian', 'Sol Ring'], 'mira desde dónde lanzaste', ([a, s]) => {
  mesaCarta('CC'); hay(a); lanzaBien(s); igual(S.stack.length, 1, 'desde la mano no'); resuelve(); S.ex.you = ['Mind Stone']; actCast('you', 'Mind Stone', { desde: 'ex', gratis: true }); igual(S.stack.length, 2, 'desde el exilio sí');
});
carta(["Death Baron", "Joraga Treespeaker", "Homura, Human Ascendant", 'Ninja Teen'], '«other» vale solo para su grupo; lo del reverso y lo de un nivel que no tiene no se aplica', () => {
  mesaCarta(''); hay('Death Baron'); hay('Reassembling Skeleton'); hay('Carrion Feeder'); hay('Grizzly Bears');
  igual(['Death Baron', 'Reassembling Skeleton', 'Carrion Feeder', 'Grizzly Bears'].map(n => [pt(elQue(n)), tieneClave(elQue(n), 'deathtouch')]), [['2/2', false], ['2/2', true], ['2/2', true], ['2/2', false]]);
  mesaCarta(''); const e = hay('Llanowar Elves'), b = hay('Grizzly Bears'), j = hay('Joraga Treespeaker'); hay('Homura, Human Ascendant'); hay('Ninja Teen');
  igual([pt(b), tieneClave(b, 'flying'), tieneClave(b, 'menace')], ['2/2', false, false], 'ni la Esencia ni el nivel 2');
  igual(habilidadesDePerm(e).filter(h => h.tipo === 'mana').length, 1, 'todavía no es de nivel 5');
});

/* ---------- biblioteca (etapa 2e): moler, robar, ganar y los disparos que lo miran ---------- */
/** Con bibliotecas para los cuatro, como en la mesa de combos: n cartas iguales cada oponente. */
function mesaBiblio(pool, op = {}, n = 20, cartaRival = 'Wastes') { mesaCarta(pool, op); S.combo = { biblioteca: true }; for (const s of seatList().slice(1)) { S.lib[s] = Array(n).fill(cartaRival); S.gy[s] = []; } }
const enBib = () => seatList().map(s => zonaDe('lib', s).length);
const cierraCombo = fn => { try { fn(); } finally { S.combo = null; } };
carta(['Glimpse the Unthinkable', 'Traumatize', 'Bruvac the Grandiloquent'], 'moler: tantas, la mitad, o el doble; si no alcanzan, todas (CR 701.17b)', ([g, t, b]) => cierraCombo(() => {
  mesaBiblio('UB', { mano: [g] }); lanzaBien(g); igual(puedeApuntar(g).length, 4, 'también a ti'); apunta(g, 'Oponente 2'); resuelve(); igual([enBib(), S.gy.opp2.length, S.life.opp2], [[10, 20, 10, 20], 10, 40]);
  mesaBiblio('CCCUU', { mano: [t] }, 21); lanzaBien(t); apunta(t, 'Oponente 1'); resuelve(); igual(enBib(), [10, 11, 21, 21], 'la mitad de 21, hacia abajo: 10');
  mesaBiblio('UB', { mano: [g] }, 15); hay(b); lanzaBien(g); apunta(g, 'Oponente 1'); const e = resuelve(); igual([enBib(), estaFuera('opp')], [[10, 0, 15, 15], false], 'quedarse sin cartas no hace perder'); cierto(/20 en vez de 10/.test(mensajes(e)));
  mesaBiblio('UB', { mano: [g] }); hay(b); lanzaBien(g); S.stack.length && elegirObjetivos(S.stack[0].id, [[candidatosObjetivo(S.stack[0], objetivosPedidos(S.stack[0])[0]).find(c => c.p === 'you')]]); resuelve(); igual(enBib()[0], 0, 'a ti no te lo dobla: 10 de 10');
}));
carta(['Mesmeric Orb', 'Basalt Monolith', 'Grizzly Bears'], 'cada enderezado muele una a quien lo controla; en el paso de enderezar, espera al mantenimiento', ([o, m, b]) => cierraCombo(() => {
  mesaBiblio(''); hay(o); const q = hay(m); activaBien(q, 'Add'); activaBien(q, 'Untap'); resuelveUno(); igual([S.stack.length, q.tapped, enBib()[0]], [1, false, 10]); resuelve(); igual([enBib(), S.gy.you.length], [[9, 20, 20, 20], 1]);
  const x = hay(b, 'opp'); x.tapped = true; enderezarPerm(x); revisarMuertes([]); resuelve(); igual(enBib(), [9, 19, 20, 20]); enderezarPerm(x); revisarMuertes([]); igual(S.stack.length, 0, 'ya estaba enderezado');
  q.tapped = false; const y = hay(b); y.tapped = true; S.active = 'opp3'; S.step = STEPS.length - 1; S.active = 'opp'; const luego = [], st = window.setTimeout; window.setTimeout = f => { luego.push(f); return 0; };
  try { actNoResponse(); igual([S.active, step().k, y.tapped, S.stack.length], ['you', 'untap', false, 0]); actNoResponse(); luego.forEach(f => f()); } finally { window.setTimeout = st; } igual([step().k, S.stack.length], ['upkeep', 1]);
}));
carta(['Altar of the Brood', 'Grizzly Bears'], 'cada otro permanente tuyo que entra muele una a cada oponente', ([a, b]) => cierraCombo(() => {
  mesaBiblio('CG', { mano: [b] }); disparar(entrar('you', a)); igual(S.stack.length, 0, 'ella misma no'); lanzaBien(b); resuelve(); igual(enBib(), [10, 19, 19, 19]); disparar(entrar('opp', b)); resuelve(); igual(enBib(), [10, 19, 19, 19]);
}));
carta(['Mindcrank', 'Lightning Bolt', 'Blood Artist'], 'el rival que pierde vidas muele esa cantidad', ([m, l]) => cierraCombo(() => {
  mesaBiblio('R', { mano: [l] }); hay(m); lanzaBien(l); apunta(l, 'Oponente 3'); resuelve(); igual([enBib(), S.life.opp3], [[10, 20, 20, 17], 37]); cambiarVida('you', -5); revisarMuertes([]); resuelve(); igual(enBib()[0], 10, 'tú no');
}));
carta(['Bloodchief Ascension', 'Goblin Fireslinger', 'Profane Memento'], 'con tres contadores castiga cada carta que va al cementerio de un rival', ([b, g, p]) => cierraCombo(() => {
  mesaBiblio(''); const q = hay(b), t = hay(g); molerCartas('opp', 1); revisarMuertes([]); igual(S.stack.length, 0, 'sin contadores no se dispara (CR 603.4)');
  cambiarContadores(q, contadorDe('quest'), 3); molerCartas('opp', 2); revisarMuertes([]); igual(S.stack.length, 2, 'una vez por carta'); resuelve(); igual([S.life.opp, S.life.you], [36, 44]);
  molerCartas('opp2', 1); revisarMuertes([]); S.stack[0].pay = false; resuelve(); igual([S.life.opp2, S.life.you], [40, 44], 'es opcional'); molerCartas('you', 1); revisarMuertes([]); igual(S.stack.length, 0, 'a tu cementerio no');
  const f = agregarAlCampo('opp', 'Eldrazi Spawn'); f.token = true; moverPermanente(f.id, 'gy'); revisarMuertes([]); igual(S.stack.length, 0, 'una ficha no es una carta (CR 111.1)');
  mesaBiblio(''); const r = hay(b); empieza('end'); igual(S.stack.length, 0, 'nadie perdió vidas'); mesaBiblio(''); const s = hay(b), u = hay(g); activaBien(u, 'deals'); apunta(g, 'Oponente 1'); resuelve(); u.tapped = false; activaBien(u, 'deals'); apunta(g, 'Oponente 1'); resuelve(); empieza('end'); igual(S.stack.length, 1, 'perdió 2'); resuelve(); igual(contadoresDe(s)[contadorDe('quest')], 1);
  mesaBiblio('', {}, 20, 'Grizzly Bears'); hay(p); molerCartas('opp', 2); molerCartas('you', 3); revisarMuertes([]); resuelve(); igual(S.life.you, 42, 'solo criaturas, solo del rival');
}));
carta(['Niv-Mizzet, the Firemind', 'Curiosity', 'Vodalian Wave-Knight'], 'robas y hace 1; ese daño te deja robar otra', ([n, c]) => cierraCombo(() => {
  mesaBiblio(''); const q = hay(n); activaBien(q, 'Draw'); resuelveUno(); igual([S.hand.you.length, S.stack.length], [1, 1]); apunta('Niv-Mizzet', 'Oponente 1'); resuelve(); igual([S.life.opp, S.stack.length], [39, 0]);
  unida(c, q); q.tapped = false; activaBien(q, 'Draw'); resuelveUno(); apunta('Niv-Mizzet', 'Oponente 1'); resuelveUno(); igual([S.life.opp, S.stack.map(o => o.name.split(' — ')[0])], [38, [c]]); S.stack[0].pay = false; resuelve(); igual(S.hand.you.length, 2, 'puedes no robar');
  mesaBiblio(''); const k = hay('Vodalian Wave-Knight'), k2 = hay('Vodalian Wave-Knight'); robar('you', 1); resuelve(); igual(pt(k), '4/4', 'el otro le pone uno'); 
}));
carta(['Laboratory Maniac', 'Jace, Wielder of Mysteries', 'Divination'], 'robar sin biblioteca gana en vez de perder (CR 614.11)', ([l, j, d]) => cierraCombo(() => {
  mesaBiblio('CCU', { lib: [] }); lanzaBien(d); resuelve(); igual([estaFuera('you'), !!S.fin], [true, false], 'sin ellas, pierdes'); 
  for (const n of [l, j]) { mesaBiblio('CCU', { lib: ['Wastes'] }); hay(n); lanzaBien(d); resuelve(); igual([S.fin.gana, S.hand.you, estaFuera('you')], ['you', ['Wastes'], false], n); }
  mesaBiblio('CCU', { lib: [] }); hay(l, 'opp'); lanzaBien(d); resuelve(); igual(!!S.fin, false, 'el del rival no te sirve');
  mesaBiblio('', { lib: Array(9).fill('Wastes') }); const q = hay(j); cambiarContadores(q, LEALTAD, 4); activaBien(q, 'Draw seven'); resuelve(); igual([S.fin || null, S.hand.you.length], [null, 7], 'quedan 2');
  mesaBiblio('', { lib: Array(7).fill('Wastes') }); const r = hay(j); cambiarContadores(r, LEALTAD, 4); activaBien(r, 'Draw seven'); resuelve(); igual(S.fin.gana, 'you'); S.stack = [];
  mesaBiblio(''); const s = hay(j); activaBien(s, 'mills two'); apunta(j, 'Oponente 2'); resuelve(); igual([enBib(), S.hand.you.length], [[9, 20, 18, 20], 1]);
}));
carta(['Nekusar, the Mindrazer', 'Scrawling Crawler', 'Black Widow, Agile Avenger', 'Leela, Sevateem Warrior', 'Notion Thief'], 'los robos de los rivales: cada uno, el segundo del turno, o todos menos el del paso de robar', ([n, c, w, l]) => cierraCombo(() => {
  mesaBiblio(''); hay(n); hay(c); robarCartas('opp2', 1); revisarMuertes([]); igual(S.stack.length, 2); resuelve(); igual(vidas(), [40, 40, 38, 40]); robarCartas('you', 1); revisarMuertes([]); igual(S.stack.length, 0);
  mesaBiblio(''); const q = hay(w); robarCartas('opp', 1); robarCartas('opp3', 1); revisarMuertes([]); igual(S.stack.length, 0); robarCartas('opp', 2); revisarMuertes([]); igual(S.stack.length, 1, 'solo el segundo'); resuelve(); igual([pt(q), S.hand.you.length], ['3/3', 1]);
  mesaBiblio(''); const L = hay(l); S.active = 'opp'; S.step = PASO_DE('draw'); robarCartas('opp', 2); revisarMuertes([]); igual(S.stack.length, 1, 'el primero del paso no cuenta');
}));
carta(['Coastal Piracy', 'Grizzly Bears', 'Bident of Thassa', 'Sword of Body and Mind'], '«cuando hace daño de combate a un jugador»', ([p, b, , s]) => cierraCombo(() => {
  mesaBiblio(''); hay(p); const x = hay(b), y = hay(b); ataca(x, y); pega(); igual(S.stack.length, 2, 'una por criatura'); S.stack[1].pay = false; resuelve(); igual([S.hand.you.length, S.life.opp], [1, 36]);
  hacerDano({ fuente: x, jugador: 'opp', n: 1 }); revisarMuertes([]); igual(S.stack.length, 0, 'no era de combate');
  mesaBiblio(''); const z = hay(b), e = hay(s); unirA(e.id, z.id, { manual: true }); ataca(z); pega(); resuelve(); igual([S.life.opp, cuantos(/Wolf/), enBib()], [36, 1, [10, 10, 20, 20]]);
}));
carta(['Dreadhound', 'Grizzly Bears', 'Centaur Vinecrasher'], '«muere o va al cementerio desde una biblioteca»: cada cosa, una vez', ([d, b, v]) => cierraCombo(() => {
  mesaBiblio('', { lib: ['Wastes', 'Wastes', 'Wastes'] }, 20, 'Grizzly Bears'); hay(d); muere(hay(b)); igual(vidas(), [40, 39, 39, 39]); molerCartas('opp', 2); revisarMuertes([]); resuelve(); igual(vidas(), [40, 37, 37, 37]); molerCartas('you', 2); revisarMuertes([]); igual(S.stack.length, 0, 'Wastes no es criatura');
}));
carta(['Devourer of Memory', 'Glimpse the Unthinkable'], '«una o más cartas»: se dispara una vez por cada vez que mueles', ([d, g]) => cierraCombo(() => {
  mesaBiblio('CUB'); const q = hay(d); molerCartas('you', 3); revisarMuertes([]); igual(S.stack.length, 1); S.stack = []; activaBien(q, 'Mill'); resuelveUno(); igual([S.stack.length, S.gy.you.length], [1, 4]); molerCartas('opp', 2); revisarMuertes([]); igual(S.stack.length, 1, 'las del rival no');
}));
carta(["Thassa's Oracle", 'Leyline of Anticipation', 'Panharmonicon'], 'gana si la devoción al azul alcanza a la biblioteca; si no, deja una arriba', ([o, l]) => cierraCombo(() => {
  const entra = () => { disparar(entrar('you', o)); return resuelve(); };
  mesaBiblio('', { lib: ['Wastes', 'Swamp'] }); entra(); igual(S.fin && S.fin.gana, 'you', 'devoción 2, quedan 2');
  mesaBiblio('', { lib: [] }); entra(); igual(S.fin.gana, 'you'); mesaBiblio('', { lib: [] }); const x = entrar('you', o); disparar(x); moverPermanente(x.q.id, 'gy'); resuelve(); igual(S.fin.gana, 'you', 'sin Oráculo la devoción es 0, y 0 alcanza a 0');
  mesaBiblio('', { lib: ['Wastes', 'Swamp', 'Forest', 'Island'] }); entra(); cierto(!S.fin); const d = pendiente('tomarArriba'); igual(d.cartas, ['Wastes', 'Swamp']); cumplirTomarArriba(d.id, 1, 'arriba'); igual(S.lib.you, ['Swamp', 'Forest', 'Island', 'Wastes']);
  mesaBiblio('', { lib: ['Wastes', 'Swamp', 'Forest', 'Island'] }); hay(l); entra(); igual(S.fin.gana, 'you', 'Leyline suma {U}{U}');
}));
carta(['Demonic Consultation', "Thassa's Oracle"], 'exilia seis y después hasta dar con la que nombraste', ([c]) => cierraCombo(() => {
  const lib = ['Sol Ring', 'Wastes', 'Swamp', 'Forest', 'Island', 'Plains', 'Mind Stone', 'Sol Ring', 'Grizzly Bears'];
  mesaBiblio('B', { lib }); lanzaBien(c); resuelve(); cumplirNombrar(pendiente('nombrar').id, 'Sol Ring'); igual([S.hand.you, S.lib.you, S.ex.you.length], [['Sol Ring'], ['Grizzly Bears'], 7], 'la primera se fue entre las seis');
  mesaBiblio('B', { lib }); lanzaBien(c); resuelve(); const d = pendiente('nombrar'); igual(cumplirNombrar(d.id, 'No Existe').lvl, 'err'); cumplirNombrar(d.id, cartaAjena('you')); igual([S.hand.you, S.lib.you, S.ex.you.length, estaFuera('you')], [[], [], 9, false]);
}));
carta('Tainted Pact', 'de a una: te la quedas, sigues, o termina al repetir nombre', ([t]) => cierraCombo(() => {
  const abre = lib => { mesaBiblio('BC', { lib }); lanzaBien(t); resuelve(); };
  abre(['Wastes', 'Swamp', 'Forest']); cumplirPacto(pendiente('pacto').id, 'seguir'); cumplirPacto(pendiente('pacto').id, 'mano'); igual([S.hand.you, S.ex.you, S.lib.you], [['Swamp'], ['Wastes'], ['Forest']]);
  abre(['Wastes', 'Swamp', 'Wastes', 'Forest']); cumplirPacto(pendiente('pacto').id, 'todo'); igual([S.hand.you, S.ex.you.length, S.lib.you, (S.pend || []).length], [[], 3, ['Forest'], 0]);
  abre(['Wastes', 'Swamp', 'Forest']); cumplirPacto(pendiente('pacto').id, 'todo'); igual([S.ex.you.length, S.lib.you], [3, []]);
}));
carta(['Brain Freeze', 'Dark Ritual', 'Lotus Petal', 'Tendrils of Agony', 'Grapeshot'], 'tormenta: una copia por cada hechizo de antes, de cualquiera; cada copia con su objetivo', ([b, r, p, t]) => cierraCombo(() => {
  mesaBiblio('BUUBB', { mano: [r, p, b] }); lanzaBien(p); lanzaBien(r); S.stack = []; S.priority = 'you'; lanzaBien(b); igual(S.stack.length, 2); apunta(b, 'Oponente 1'); S.priority = 'you'; resuelveUno();
  const copias = S.stack.filter(o => o.isCopy); igual(copias.length, 2); apunta(b, 'Oponente 2'); dejarObjetivos(copias[0].id); resuelve(); igual(enBib(), [10, 14, 17, 20]);
  mesaBiblio('CCBB', { mano: [t] }); lanzaBien(t); apunta(t, 'Oponente 1'); resuelve(); igual(vidas(), [42, 38, 40, 40], 'sin hechizos antes, no hay copias');
  mesaBiblio('BCCBB', { mano: [r, t] }); lanzaBien(r); resuelve(); S.pool.you = 'CCBB'; lanzaBien(t); apunta(t, 'Oponente 1'); const i = S.stack.findIndex(o => o.kind === 'spell'); S.stack.splice(i, 1); resuelveUno(); igual(S.stack.length, 1, 'aunque contrarresten el original'); apunta(t, 'Oponente 1'); resuelve(); igual(S.life.opp, 38);
}));
carta(['Underworld Breach', "Lion's Eye Diamond", 'Brain Freeze', 'Diamond Lion'], 'escape desde el cementerio, y la mano como coste', ([u, l, b, d]) => cierraCombo(() => {
  mesaBiblio('', { gy: [l, 'Wastes', 'Swamp', 'Forest', 'Island'], mano: ['Sol Ring', 'Mind Stone'] }); cierto(lanzarConEscape('you', l, ['Wastes', 'Swamp', 'Forest']).lvl === 'err', 'sin la Brecha no');
  const B = hay(u); igual(escapesDe('you', cardByName(l)), [{ coste: '{0}', n: 3, fuente: u }]); igual(escapesDe('you', cardByName('Wastes')), [], 'las tierras no');
  cierto(lanzarConEscape('you', l, ['Wastes', 'Swamp']).lvl === 'err'); cierto(lanzarConEscape('you', l, ['Wastes', 'Swamp', l]).lvl === 'err', '«otras»'); cierto(lanzarConEscape('you', l, ['Wastes', 'Swamp', 'Forest']).lvl !== 'err');
  igual([S.gy.you, S.ex.you.length], [['Island'], 3]); resuelve(); activaBien(elQue(l), 'Add', { color: 'UUU' }); igual([S.pool.you, S.hand.you, [...S.gy.you].sort()], ['UUU', [], ['Island', "Lion's Eye Diamond", 'Mind Stone', 'Sol Ring']]);
  cierto(lanzarConEscape('you', 'Mind Stone', ['Sol Ring', 'Island', l]).lvl !== 'err'); igual(S.pool.you, 'U'); S.stack = []; empieza('end'); resuelve(); igual(enCampo(u).length, 0); 
  mesaBiblio('', { mano: ['Sol Ring'] }); const D = hay(d); activaBien(D, 'Add', { color: 'RRR' }); igual([S.pool.you, S.hand.you.length, S.gy.you.length], ['RRR', 0, 2]);
}));
carta(["Uro, Titan of Nature's Wrath", 'Woe Strider', 'Underworld Rage-Hound'], 'escape impreso: se queda, y entra con sus contadores', ([u, w]) => cierraCombo(() => {
  const otras = ['Wastes', 'Swamp', 'Forest', 'Island', 'Plains'];
  mesaBiblio('CGU'); lanzaBien(u); resuelve(); igual([enCampo(u).length, S.gy.you, S.life.you], [0, [u], 43], 'desde la mano se sacrifica'); 
  mesaBiblio('GGUU', { gy: [u, ...otras] }); cierto(lanzarConEscape('you', u, otras).lvl !== 'err'); resuelve(); igual([enCampo(u).length, S.gy.you, S.life.you], [1, [], 43]);
  mesaBiblio('CCCBB', { gy: [w, ...otras] }); cierto(lanzarConEscape('you', w, otras.slice(0, 4)).lvl !== 'err'); resuelve(); igual([pt(elQue(w)), S.gy.you], ['5/4', ['Plains']]);
}));
carta(["Painter's Servant", 'Grindstone', 'Sol Ring', 'Grizzly Bears', 'Paladin en-Vec'], 'todo es del color elegido: moler se repite hasta el final', ([p, g, s, b, pal]) => cierraCombo(() => {
  mesaBiblio('CCC', {}, 21); const G = hay(g); activaBien(G, 'mills'); apunta(g, 'Oponente 1'); resuelve(); igual(enBib()[1], 19, 'Wastes no tiene color: no se repite');
  mesaBiblio('CCC', {}, 21); const q = hay(p), H = hay(g), a = hay(s), o = hay(b); igual(siguienteDecision().tipo, 'color'); elegirColor(q.id, 'B'); igual([caracteristicas(a).colores, caracteristicas(o).colores, coloresDeCarta(cardByName('Wastes'))], ['B', 'GB', 'B']); cierto(descriptorVivo(a, 'black')); cierto(!descriptorVivo(a, 'colorless'));
  activaBien(H, 'mills'); apunta(g, 'Oponente 1'); resuelve(); igual([enBib(), S.gy.opp.length], [[10, 0, 21, 21], 21], 'la última vez sale una sola');
  mesaBiblio('CCC', {}, 21, 'Grizzly Bears'); const K = hay(g); activaBien(K, 'mills'); apunta(g, 'Oponente 2'); resuelve(); igual(enBib()[2], 0, 'todas verdes: también'); 
}));
carta(['Maddening Cacophony', 'Shivan Fire', 'Field Research', 'Dismantling Blow'], '«si pagaste el kicker, en vez de eso…»', ([m, s, f, d]) => cierraCombo(() => {
  mesaBiblio('CU', { mano: [m] }, 21); lanzaBien(m); resuelve(); igual(enBib(), [10, 13, 13, 13]); mesaBiblio('CUCCCU', { mano: [m] }, 21); lanzaBien(m, { kicker: ['{3}{U}'] }); resuelve(); igual(enBib(), [10, 10, 10, 10], 'la mitad de 21, hacia arriba: 11');
  for (const [pool, k, dano] of [['R', [], 2], ['RCCCC', ['{4}'], 4]]) { mesaBiblio(pool, { mano: [s] }); const q = hay('Darksteel Colossus', 'opp'); lanzaBien(s, { kicker: k }); apunta(s, q); resuelve(); igual(q.dano, dano); }
  mesaBiblio('CCUCCU', {}); lanzaBien(f, { kicker: ['{2}{U}'] }); resuelve(); igual(S.hand.you.length, 3); mesaBiblio('CCWCCU', {}); const r = hay('Sol Ring', 'opp'); lanzaBien(d, { kicker: ['{2}{U}'] }); apunta(d, r); resuelve(); igual([enCampo('Sol Ring', 'opp').length, S.hand.you.length], [0, 2]);
}));
carta(['Boomer Scrapper', 'Hada Freeblade', 'Roxanne, Starfall Savant', 'Grizzly Bears'], '«cuando entra o ataca» y «esta u otra… entra»', ([b, h, , g]) => {
  mesaCarta(); const q = entrar('you', b); disparar(q); igual(S.stack.length, 1, 'al entrar'); S.stack = []; q.q.sick = false; ataca(q.q); igual(S.stack.length, 1, 'al atacar');
  mesaCarta(); const e = entrar('you', h); disparar(e); igual(S.stack.length, 1, 'ella misma'); S.stack = []; disparar(entrar('you', g)); igual(S.stack.length, 0, 'no es Ally'); disparar(entrar('opp', h)); igual(S.stack.filter(o => o.srcPerm === e.q.id).length, 0, 'la del rival no'); S.stack = []; disparar(entrar('you', h)); igual(S.stack.length, 2, 'las dos');
});
