/* =========================================================================
   Custodia (Ward, CR 702.21a): «Whenever this permanent becomes the target of a spell or ability an opponent
   controls, counter that spell or ability unless that player pays [cost].» Paso 14 del plan.
   En tu mazo: Ulamog, the Defiler, Roaming Throne y Sire of Seven Deaths.
   ========================================================================= */

/** «Ward {2}» → '{2}'; «Ward—Pay 7 life» → 'Pay 7 life'; '' si la tiene sin coste legible; null si no tiene. */
definirCampo('custodia', (card, x) => { const m = buscarEnFicha(x, /^ward(?:\s*[—–-]\s*|\s+)(.+?)\.?$/i); return m ? m[1].trim() : null; });
const costeCustodia = q => (q && q.card && fichaDe(q.card).custodia) || (q && tieneClave(q, 'ward') ? '' : null);
/** El coste en palabras: «pagar 7 vidas», «sacrificar 2 permanentes», «{2}». */
function costeCustodiaES(c) {
  let m;
  if (!c) return 'su coste de custodia';
  if ((m = c.match(/^pay (\d+) life$/i))) return `pagar ${m[1]} vidas`;
  if ((m = c.match(/^sacrifice (\w+) permanents?$/i))) { const n = NUMW[m[1].toLowerCase()] || +m[1] || 1; return `sacrificar ${n} permanente${n === 1 ? '' : 's'}`; }
  if ((m = c.match(/^discard (\w+) cards?$/i))) { const n = NUMW[m[1].toLowerCase()] || +m[1] || 1; return `descartar ${n} carta${n === 1 ? '' : 's'}`; }
  return c;
}
/**
 * Un objeto de la pila acaba de elegir objetivos: por cada permanente con custodia de un oponente de quien lo
 * controla, se dispara la custodia encima (CR 702.21a). Devuelve los hallazgos para el registro.
 */
function dispararCustodia(o, ids) {
  const f = [];
  if (!o) return f;
  for (const id of ids) {
    const q = buscarPerm(id);
    if (!q || q.ctrl === o.ctrl || !tieneClave(q, 'ward')) continue;   // solo si lo apunta un oponente
    const coste = costeCustodia(q) || '';
    S.stack.push({ id: uid++, kind: 'trigger', name: `${q.name} — custodia`, card: q.card, ctrl: q.ctrl, targets: o.name,
      effect: `Counter that spell or ability unless its controller pays: ${coste || 'ward cost'}.`, custodia: { objetivo: o.id, coste, de: o.ctrl }, srcPerm: q.id, auto: true });
    S.passes = 0;
    f.push(F('warn', `${q.name} tiene custodia: se dispara y contrarresta ${o.name} salvo que ${pname(o.ctrl)} decida ${costeCustodiaES(coste)}`, '702.21a', 'Es una habilidad disparada: va a la pila encima de lo que la apuntó y se resuelve primero.'));
  }
  return f;
}
/** Al resolverse la custodia: ¿pagó quien controla lo que la apuntó? */
registrarResolutor('custodia', o => resolverCustodia(o));
function resolverCustodia(o) {
  const c = o.custodia, obj = S.stack.find(x => x.id === c.objetivo);
  if (!obj) return [F('note', 'Lo que la apuntaba ya no está en la pila: no hay nada que contrarrestar', '608.2b')];
  decisionPendiente(o, { tipo: 'pagaOno', stackId: obj.id, coste: costeCustodiaES(c.coste), costeEn: c.coste, nombre: obj.name, quien: c.de, custodia: true });
  return [F('warn', `${pname(c.de)} decide si paga (${costeCustodiaES(c.coste)}); si no, ${obj.name} se contrarresta`, '702.21a', 'Pagar es opcional y se decide al resolverse la custodia.')];
}
/** Pagó la custodia: Playmat cobra lo que puede (maná de la reserva, vidas o los permanentes a sacrificar). */
function pagarCustodia(d) {
  const c = d.costeEn || '', p = d.quien;
  let m;
  if ((m = c.match(/^sacrifice (\w+) permanents?$/i))) {
    const n = NUMW[m[1].toLowerCase()] || +m[1] || 1, suyos = S.bf[p];
    if (suyos && suyos.length < n) {
      const e = quitarDeLaPila(d.stackId);
      if (e) e.findings.unshift(F('warn', `${pname(p)} tiene ${suyos.length} permanente${suyos.length === 1 ? '' : 's'}: no puede sacrificar ${n}, así que no puede pagar`, '118.3', 'Un coste se paga entero o no se paga.'));
      return e;
    }
    const e = push(`${d.nombre}: ${pname(p)} paga la custodia`, 'ok', [F('ok', 'Pagó: no se contrarresta', '702.21a')]);
    if (!suyos) e.findings.push(F('note', `Playmat no lleva el campo de ${pname(p)}: que sacrifique ${n} permanentes en la mesa`, '701.21a'));
    else if (suyos.length === n) { const nombres = suyos.map(q => q.name); suyos.slice().forEach(q => moverPermanente(q.id, 'gy')); e.findings.push(F('ok', `Sacrifica todo lo que tiene: ${nombres.join(', ')}`, '701.21a')); }
    else { decisionPendiente({ ctrl: p, name: d.fuente }, { tipo: 'sacrificar', p, n, fuente: d.fuente, motivo: 'custodia' }); e.findings.push(F('warn', `${pname(p)} elige ${n} permanentes para sacrificar`, '701.21a')); }
    return e;
  }
  const sinVida = (m = c.match(/^pay (\d+) life$/i)) ? faltaVida(p, +m[1]) : null;
  if (sinVida) {
    const e = quitarDeLaPila(d.stackId);
    if (e) { e.findings.unshift({ ...sinVida, lvl: 'warn' }); e.lvl = worst(e.findings); }
    return e;
  }
  const e = push(`${d.nombre}: ${pname(p)} paga la custodia (${costeCustodiaES(c)})`, 'ok', [F('ok', 'Pagó: no se contrarresta', '702.21a')]);
  if (m) {
    pagarVida(p, +m[1], e.findings);   // costes.js
  } else if (/^(\{[^}]+\})+$/.test(c)) {
    pagarMana(p, c, e, null, 'habilidad');   // costes.js
  } else e.findings.push(F('note', 'Cóbralo en la mesa: Playmat no lleva ese coste', '702.21a'));
  e.lvl = worst(e.findings);
  revisarMuertes(e.findings);   // combate.js
  return e;
}
/** El botón de la hoja: «Sí, paga 7 vidas», «Sí, sacrifica 2 permanentes», «Sí, paga {2}». */
function botonPagaCustodia(c) {
  const t = costeCustodiaES(c);
  if (/^pagar /.test(t)) return 'Sí, paga ' + t.slice(6);
  if (/^sacrificar /.test(t)) return 'Sí, sacrifica ' + t.slice(11);
  if (/^descartar /.test(t)) return 'Sí, descarta ' + t.slice(10);
  return c ? `Sí, paga ${c}` : 'Sí, paga';
}
