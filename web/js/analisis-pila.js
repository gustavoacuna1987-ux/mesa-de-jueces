/* =========================================================================
   INTERFAZ
   ========================================================================= */
const corto = n => String(n).split(',')[0].split(' ')[0].replace(/[^\wÁÉÍÓÚáéíóúñÑ]/g, '');

function pzRecalc() {
  if (!PZ.pila.length) return;
  const volver = fotoConIdentidad();
  PZ.res = simular(PZ.pila, PZ.mana, 8000, true);
  volver();
  pzRenderPila(); pzRenderImpacto(); pzRenderPanel();
}

function pzRenderPila() {
  const box = $('#pzPila');
  if (!PZ.pila.length) { box.innerHTML = '<div class="empty">No hay disparos que ordenar.</div>'; return; }
  box.innerHTML = PZ.pila.map((t, i) => `
    <div class="pzitem${t.optional ? ' opt' : ''}" draggable="true" data-i="${i}">
      <div class="pzord">${i + 1}º</div>
      <div class="pzbody">
        <div class="pzn">${esc(t.fuente)}</div>
        <div class="pzc">${esc(t.cond)}</div>
        ${t.efecto ? `<div class="pze">${esc(t.efecto.slice(0, 110))}</div>` : ''}
        ${t.optional ? `<label class="pzpay"><input type="checkbox" data-pzpay="${i}"${t.pay ? ' checked' : ''}> pagar ${esc(t.cost)}</label>` : ''}
      </div>
      <div class="pzmove">
        <button class="btn sm" data-pzup="${i}"${i === 0 ? ' disabled' : ''}>▲</button>
        <button class="btn sm" data-pzdown="${i}"${i === PZ.pila.length - 1 ? ' disabled' : ''}>▼</button>
      </div>
    </div>`).join('') +
    `<div class="pzspell"><b>${esc(PZ.spellObj.nombre)}</b><span class="tiny muted">el hechizo original — siempre al fondo, resuelve último</span></div>`;

  $$('[data-pzup]').forEach(e => e.onclick = () => { const i = +e.dataset.pzup; [PZ.pila[i - 1], PZ.pila[i]] = [PZ.pila[i], PZ.pila[i - 1]]; pzRecalc(); });
  $$('[data-pzdown]').forEach(e => e.onclick = () => { const i = +e.dataset.pzdown; [PZ.pila[i + 1], PZ.pila[i]] = [PZ.pila[i], PZ.pila[i + 1]]; pzRecalc(); });
  $$('[data-pzpay]').forEach(e => e.onchange = () => { PZ.pila[+e.dataset.pzpay].pay = e.checked; pzRecalc(); });

  let drag = null;
  $$('#pzPila .pzitem').forEach(el => {
    el.addEventListener('dragstart', e => { drag = +el.dataset.i; el.classList.add('dragging'); e.dataTransfer.effectAllowed = 'move'; });
    el.addEventListener('dragend', () => { el.classList.remove('dragging'); $$('.pzitem').forEach(x => x.classList.remove('over')); });
    el.addEventListener('dragover', e => { e.preventDefault(); el.classList.add('over'); });
    el.addEventListener('dragleave', () => el.classList.remove('over'));
    el.addEventListener('drop', e => {
      e.preventDefault();
      const to = +el.dataset.i;
      if (drag === null || drag === to) return;
      const [m] = PZ.pila.splice(drag, 1);
      PZ.pila.splice(to, 0, m);
      drag = null; pzRecalc();
    });
  });
}

function pzRenderImpacto() {
  const r = PZ.res;
  const opps = PZ.seats - 1;
  $('#pzImpacto').innerHTML = `
    <div class="pzbig ${r.vidas <= 0 ? 'letal' : ''}">
      <div class="v">${r.dmg}</div>
      <div class="l">de daño a <b>cada</b> oponente${opps > 1 ? ` (${opps})` : ''}<br>
        <span class="tiny">${PZ.life} → <b>${r.vidas}</b> ${r.vidas <= 0 ? '· LETAL' : ''}</span></div>
    </div>
    <div class="tgrid" style="margin-top:10px">
      <div><span class="tv">${r.total}</span><span class="tl">permanentes finales</span></div>
      <div><span class="tv">${r.tally.tokens}</span><span class="tl">fichas creadas</span></div>
      <div><span class="tv">${r.tally.copies}</span><span class="tl">copias</span></div>
      <div><span class="tv">${r.pasos}</span><span class="tl">resoluciones</span></div>
      <div><span class="tv">${r.pagos}</span><span class="tl">pagos de Ulalek u otros</span></div>
      <div><span class="tv">${r.mana} de ${PZ.mana}</span><span class="tl">maná usado</span></div>
    </div>
    ${r.dmgBase ? `<div class="find ${r.dmgExtra ? 'ok' : 'note'}" style="margin-top:9px">
      <b>${r.dmgBase}</b> disparos de daño base${r.dmgExtra ? ` <b>+ ${r.dmgExtra}</b> amplificados = <b>${r.dmgBase + r.dmgExtra}</b> (×${((r.dmgBase + r.dmgExtra) / r.dmgBase).toFixed(2)})` : ' (sin amplificadores en mesa)'}
      <span class="why">${r.dmgExtra ? 'La primera habilidad de Echoes of Eternity hace que cada disparo de un permanente incoloro tuyo se dispare una vez más, por cada Echoes.' : ''} Mira la pestaña <b>Desglose</b> para verlo entrada por entrada.</span></div>` : ''}
    ${r.truncado ? '<div class="find warn" style="margin-top:8px">Se alcanzó el tope de resoluciones: el resultado es un mínimo, no el total.</div>' : ''}
    <div class="sep"></div>
    <h3>Campo final</h3>
    <div class="tiny">${r.campo.map(([n, c]) => `<span class="chip" style="margin:2px 2px 0 0">${c > 1 ? c + '× ' : ''}${esc(n)}</span>`).join('')}</div>`;
}

/* ---------- panel de análisis ---------- */

function pzRenderPanel() {
  const box = $('#pzPanel');
  if (!PZ.res) { box.innerHTML = ''; return; }
  if (PZ.tab === 'rank') return pzRank(box);
  if (PZ.tab === 'ab') return pzAB(box);
  if (PZ.tab === 'curva') return pzCurva(box);
  if (PZ.tab === 'play') return pzPlay(box);
  if (PZ.tab === 'desglose') return pzDesglose(box);
}

function pzRank(box) {
  box.innerHTML = `<div class="row"><button class="btn pri" id="pzRankGo">Probar todos los órdenes</button>
    <span class="tiny muted" id="pzRankInfo"></span></div><div id="pzRankOut"></div>`;
  const perms = permutacionesDistintas(PZ.pila);
  $('#pzRankInfo').textContent = `${perms.length} órdenes distintos${perms.length >= 400 ? ' (tope 400)' : ''}`;
  $('#pzRankGo').onclick = () => {
    const t0 = performance.now();
    const res = perms.map(p => ({ p, r: simular(p, PZ.mana, 8000) }));
    res.sort((a, b) => b.r.dmg - a.r.dmg);
    const actual = PZ.pila.map(x => x.firma).join('>');
    const pos = res.findIndex(x => x.p.map(y => y.firma).join('>') === actual);
    const max = res[0].r.dmg, min = res[res.length - 1].r.dmg;
    $('#pzRankOut').innerHTML = `
      <div class="find ${pos === 0 ? 'ok' : 'warn'}" style="margin:10px 0">
        Tu orden actual queda <b>${pos + 1}º de ${res.length}</b> con <b>${PZ.res.dmg}</b> de daño.
        Mejor posible con ${PZ.mana} de maná: <b>${max}</b> · peor: <b>${min}</b>${max > min && min ? ` · diferencia ×${(max / min).toFixed(2)}` : ''}
        <span class="why">Calculado en ${Math.round(performance.now() - t0)} ms.</span>
      </div>
      <table class="pztab"><thead><tr><th>#</th><th>Orden (1º → último)</th><th>Daño</th><th>Perm.</th></tr></thead><tbody>
      ${res.slice(0, 12).map((x, i) => `<tr class="${x.p.map(y => y.firma).join('>') === actual ? 'yo' : ''}">
        <td>${i + 1}</td>
        <td>${x.p.map(y => `<span class="mini">${esc(corto(y.fuente))}</span>`).join('')}</td>
        <td><b>${x.r.dmg}</b></td><td>${x.r.total}</td></tr>`).join('')}
      ${res.length > 12 ? `<tr class="sep2"><td colspan="4" class="tiny muted">… ${res.length - 13} más …</td></tr>
        <tr><td>${res.length}</td><td>${res[res.length-1].p.map(y => `<span class="mini">${esc(corto(y.fuente))}</span>`).join('')}</td><td><b>${min}</b></td><td>${res[res.length-1].r.total}</td></tr>` : ''}
      </tbody></table>
      <div class="row" style="margin-top:10px"><button class="btn pri" id="pzAplicarMejor">Usar el mejor orden en la mesa</button></div>`;
    $('#pzAplicarMejor').onclick = () => { PZ.pila = res[0].p.map(x => ({ ...x })); aplicarOrdenEnMesa(); };
  };
}

function pzAB(box) {
  const tarjeta = (g, k) => g ? `<div class="pzab">
      <div class="row" style="justify-content:space-between"><b>Orden ${k}</b><span class="tiny muted">${g.r.pagos} pago(s) · ${g.r.mana} maná</span></div>
      <div class="pzabv">${g.r.dmg}</div>
      <div class="tiny muted">${g.p.map(y => corto(y.fuente)).join(' → ')}</div>
    </div>` : `<div class="pzab vacio">Orden ${k} sin guardar</div>`;
  const dif = (PZ.guardA && PZ.guardB) ? PZ.guardB.r.dmg - PZ.guardA.r.dmg : null;
  box.innerHTML = `
    <div class="row"><button class="btn" id="pzGuardA">Guardar como A</button><button class="btn" id="pzGuardB">Guardar como B</button>
      <button class="btn sm" id="pzLimpiaAB">limpiar</button></div>
    <div class="grid2" style="margin-top:10px">${tarjeta(PZ.guardA, 'A')}${tarjeta(PZ.guardB, 'B')}</div>
    ${dif !== null ? `<div class="find ${dif === 0 ? 'note' : dif > 0 ? 'ok' : 'err'}" style="margin-top:10px">
      ${dif === 0 ? 'Ambos órdenes dan exactamente el mismo daño.'
        : `El orden <b>${dif > 0 ? 'B' : 'A'}</b> hace <b>${Math.abs(dif)}</b> de daño más${PZ.guardA.r.mana === PZ.guardB.r.mana ? ' con el mismo maná' : ` (${PZ.guardA.r.mana} vs ${PZ.guardB.r.mana} maná)`}.`}
      </div>` : ''}`;
  $('#pzGuardA').onclick = () => { PZ.guardA = { p: PZ.pila.map(x => ({ ...x })), r: PZ.res }; pzRenderPanel(); };
  $('#pzGuardB').onclick = () => { PZ.guardB = { p: PZ.pila.map(x => ({ ...x })), r: PZ.res }; pzRenderPanel(); };
  $('#pzLimpiaAB').onclick = () => { PZ.guardA = PZ.guardB = null; pzRenderPanel(); };
}

function pzCurva(box) {
  const pts = [];
  for (let b = 0; b <= 4; b++) pts.push({ b: b * 2, r: simular(PZ.pila, b * 2, 8000) });
  box.innerHTML = `<p class="tiny muted" style="margin:0 0 10px">Cuánto daño hace este orden según el maná que te quede después de pagar el hechizo (cada pago de Ulalek cuesta {C}{C}).</p>
    <table class="pztab"><thead><tr><th>Maná que queda</th><th>Pagos</th><th>Daño</th><th>Ganancia</th></tr></thead><tbody>
    ${pts.map((p, i) => `<tr class="${p.b === PZ.mana ? 'yo' : ''}"><td>${p.b}</td><td>${p.r.pagos}</td><td><b>${p.r.dmg}</b></td>
      <td class="tiny muted">${p.r.truncado ? 'tope alcanzado' : i ? `+${p.r.dmg - pts[i-1].r.dmg}${pts[i-1].r.dmg ? ` (×${(p.r.dmg / pts[i-1].r.dmg).toFixed(2)})` : ''}` : '—'}</td></tr>`).join('')}
    </tbody></table>
    ${pts.some(p => p.r.truncado) ? '<div class="find warn" style="margin-top:8px">Las filas marcadas <b>tope alcanzado</b> se cortaron por límite de cómputo: ese daño es un mínimo, no el total. Con tanto maná la cadena crece más rápido de lo que se puede simular en el navegador.</div>' : ''}`;
}

function pzPlay(box) {
  const tr = PZ.res.traza;
  if (!tr.length) { box.innerHTML = '<div class="empty">Sin traza.</div>'; return; }
  PZ.playIdx = Math.min(PZ.playIdx, tr.length - 1);
  const s = tr[PZ.playIdx];
  box.innerHTML = `
    <div class="row"><button class="btn sm" id="pzPrev">◀</button>
      <button class="btn pri sm" id="pzPlayBtn">${PZ.playTimer ? '❚❚ pausa' : '▶ reproducir'}</button>
      <button class="btn sm" id="pzNext">▶</button>
      <input type="range" id="pzSlider" min="0" max="${tr.length - 1}" value="${PZ.playIdx}" class="grow" style="padding:0">
      <span class="tiny muted">${PZ.playIdx + 1}/${tr.length}</span></div>
    <div class="pzstep">
      <div class="tiny muted">paso ${s.n}</div>
      <div class="pzn">${s.tipo === 'trigger' ? '⚡ ' : ''}${esc(s.nombre)}${s.esCopia ? ' <span class="chip">copia</span>' : ''}${s.pago ? ' <span class="chip" style="border-color:var(--acc);color:var(--acc2)">pagó {C}{C}</span>' : ''}</div>
      <div class="tgrid" style="margin-top:8px">
        <div><span class="tv">${s.pila}</span><span class="tl">quedan en la pila</span></div>
        <div><span class="tv">${s.campo}</span><span class="tl">permanentes</span></div>
        <div><span class="tv">${s.dmg}</span><span class="tl">daño acumulado</span></div>
        <div><span class="tv">${s.delta > 0 ? '+' + s.delta : s.nuevos > 0 ? '+' + s.nuevos + ' perm' : '—'}</span><span class="tl">en este paso</span></div>
      </div>
    </div>
    <div class="pzspark">${tr.map((x, i) => `<i class="${i === PZ.playIdx ? 'on' : ''}" style="height:${Math.max(2, (x.dmg / Math.max(1, PZ.res.dmg)) * 100)}%" title="paso ${x.n}: ${x.dmg}"></i>`).join('')}</div>`;
  const ir = i => { PZ.playIdx = Math.max(0, Math.min(tr.length - 1, i)); pzRenderPanel(); };
  $('#pzPrev').onclick = () => ir(PZ.playIdx - 1);
  $('#pzNext').onclick = () => ir(PZ.playIdx + 1);
  $('#pzSlider').oninput = e => ir(+e.target.value);
  $('#pzPlayBtn').onclick = () => {
    if (PZ.playTimer) { clearInterval(PZ.playTimer); PZ.playTimer = null; pzRenderPanel(); return; }
    PZ.playTimer = setInterval(() => {
      if (PZ.playIdx >= tr.length - 1) { clearInterval(PZ.playTimer); PZ.playTimer = null; pzRenderPanel(); return; }
      PZ.playIdx++; pzRenderPanel();
    }, 260);
    pzRenderPanel();
  };
}

function pzDesglose(box) {
  const r = PZ.res;
  const ent = r.audit.filter(a => a.dmgBase > 0);
  if (!ent.length) { box.innerHTML = '<div class="empty">Ningún disparo de daño en esta cadena.</div>'; return; }
  const amps = [...new Set(ent.flatMap(a => a.amp))];
  const mult = (r.dmgBase + r.dmgExtra) / r.dmgBase;
  let acum = 0;
  box.innerHTML = `
    <div class="find ok" style="margin-bottom:10px">
      Cada disparo de daño se multiplica <b>×${mult.toFixed(2)}</b>${amps.length ? ` por <b>${Math.round(mult - 1)}× ${esc(amps[0])}</b>` : ''}.
      <span class="why">Por ejemplo, la primera habilidad de Echoes of Eternity hace que la habilidad disparada de un permanente incoloro que controles se dispare una vez más. Con dos Echoes en mesa, cada habilidad se dispara tres veces (ruling oficial de la carta).</span>
    </div>
    <table class="pztab"><thead><tr><th>#</th><th>Entra al campo</th><th>Base</th><th>Amplif.</th><th>Total</th><th>Acumulado</th></tr></thead><tbody>
    ${ent.map((a, i) => { acum += a.dmgBase + a.dmgExtra; return `<tr>
      <td>${i + 1}</td>
      <td class="tiny">${esc(a.quien.slice(0, 30))}</td>
      <td>${a.dmgBase}</td>
      <td class="tiny" style="color:var(--acc2)">+${a.dmgExtra}</td>
      <td><b>${a.dmgBase + a.dmgExtra}</b></td>
      <td class="tiny muted">${acum}</td></tr>`; }).join('')}
    <tr style="border-top:2px solid var(--line2)"><td></td><td><b>Total</b></td>
      <td><b>${r.dmgBase}</b></td><td style="color:var(--acc2)"><b>+${r.dmgExtra}</b></td>
      <td><b style="color:var(--err)">${r.dmg}</b></td><td class="tiny muted">a cada oponente</td></tr>
    </tbody></table>
    <p class="tiny muted" style="margin-top:10px">Los permanentes entran <b>de a uno</b> conforme se resuelve cada hechizo (CR 608.1 y 608.3a). El k-ésimo que entra es visto por los k−1 que ya estaban, de ahí la progresión 0, 1, 2, 3… Multiplicado por la amplificación da el total.</p>`;
}

/* =========================================================================
   DESDE LA MESA: abre el análisis con los disparos que hay en la pila y
   devuelve a la mesa el orden elegido (CR 603.3b).
   ========================================================================= */
const firmaObj = o => (o.card ? o.card.n : '') + '|' + (o.effect || '');

function abrirAnalisis() {
  const a = disparosAnalizables();
  if (!a) return toast('No hay disparos simultáneos que ordenar');
  PZ.perms = S.bf.you.filter(q => q.card && q.card.o && !q.token).map(q => q.card.n);
  PZ.spell = a.spell.card.n;
  PZ.seats = S.seats;
  PZ.life = S.life[seatList()[1]] || fmt().life;
  PZ.mana = (S.pool.you || '').replace(/[^WUBRGC]/gi, '').length;   // lo que quedó en tu reserva tras pagar el hechizo
  PZ.res = null; PZ.guardA = PZ.guardB = null; PZ.playIdx = 0;
  const volver = fotoConIdentidad();
  const r = construirPila();
  volver();
  if (r.error) return toast(r.error);
  PZ.spellObj = r.spell;
  // mismo orden que tienen ahora en la mesa: [0] = el de arriba
  const libres = new Map();
  for (const it of r.pila) { if (!libres.has(it.firma)) libres.set(it.firma, []); libres.get(it.firma).push(it); }
  const ordenado = [];
  for (const o of a.trigs.slice().reverse()) {
    const l = libres.get(firmaObj(o));
    if (l && l.length) { const it = l.shift(); it.pay = o.optional ? !!o.pay : it.pay; ordenado.push(it); }
  }
  PZ.pila = [...ordenado, ...[...libres.values()].flat()];
  PZ.distinto = r.pila.length !== a.trigs.length;
  abrirHoja('Analizar el orden de los disparos', cuerpo => {
    cuerpo.innerHTML = `
      <p class="sub chica">Al lanzar <b>${esc(PZ.spell)}</b> se dispararon <b>${a.trigs.length}</b> habilidades a la vez. Cuando son tuyas, tú eliges el orden ${reglaHTML('603.3b')}. Muévelas aquí (arriba = se resuelve primero) y mira cómo cambia el resultado. El cálculo usa tus permanentes y supone que nadie responde.</p>
      ${PZ.distinto ? '<div class="find warn"><span class="s">!</span>La pila de la mesa no coincide del todo con la simulación (hay objetos agregados a mano). El resultado es orientativo.</div>' : ''}
      <div class="an">
        <div>
          <h3>Orden de los disparos</h3>
          <div id="pzPila"></div>
          <div class="fila"><label class="chica">Maná que te queda para pagar disparos <input type="number" id="pzMana" inputmode="numeric" min="0" max="12" value="${PZ.mana}" style="width:76px"></label></div>
          <p class="tiny muted" style="margin:4px 0 0">Sale de tu reserva en la mesa, después de pagar el hechizo. Cada Ulalek decide y paga {C}{C} al resolverse ${reglaHTML('603.5')}; las copias que salen en la cadena se pagan mientras alcance.</p>
          <div class="fila"><button class="btn pri" id="pzUsar">Usar este orden en la mesa</button></div>
        </div>
        <div>
          <h3>Resultado con este orden</h3>
          <div id="pzImpacto"></div>
          <div class="sep"></div>
          <div class="seg" id="pzTabs">
            <button data-pztab="rank">Ranking</button><button data-pztab="ab">A / B</button><button data-pztab="curva">Maná extra</button><button data-pztab="play">Paso a paso</button><button data-pztab="desglose">Desglose</button>
          </div>
          <div id="pzPanel" style="margin-top:10px"></div>
        </div>
      </div>`;
    cuerpo.querySelectorAll('[data-pztab]').forEach(b => {
      b.classList.toggle('on', b.dataset.pztab === PZ.tab);
      b.onclick = () => { PZ.tab = b.dataset.pztab; cuerpo.querySelectorAll('[data-pztab]').forEach(x => x.classList.toggle('on', x === b)); pzRenderPanel(); };
    });
    cuerpo.querySelector('#pzMana').onchange = e => { PZ.mana = Math.max(0, Math.min(12, +e.target.value || 0)); pzRecalc(); };
    cuerpo.querySelector('#pzUsar').onclick = () => aplicarOrdenEnMesa();
    pzRecalc();
  }, { ancha: true, nueva: true });
}

/** Reordena en la pila de la mesa los disparos del hechizo según PZ.pila. */
function aplicarOrdenEnMesa() {
  const a = disparosAnalizables();
  if (!a) { toast('Ya no hay disparos que ordenar en la mesa'); return; }
  hacer(() => {
    const libres = new Map();
    for (const o of a.trigs) { const f = firmaObj(o); if (!libres.has(f)) libres.set(f, []); libres.get(f).push(o); }
    const arribaPrimero = [];
    for (const it of PZ.pila) {
      const l = libres.get(it.firma);
      if (l && l.length) { const o = l.shift(); if (o.optional) o.pay = !!it.pay; arribaPrimero.push(o); }
    }
    const todo = [...[...libres.values()].flat(), ...arribaPrimero];   // los que no calzan quedan arriba, como estaban
    const pos = a.trigs.map(o => S.stack.indexOf(o)).sort((x, y) => x - y);
    const abajoPrimero = todo.slice().reverse();
    pos.forEach((i, k) => { S.stack[i] = abajoPrimero[k]; });
    push(`Ordenas los ${a.trigs.length} disparos de ${a.spell.name}`, 'ok', [
      F('ok', 'Si varios disparos tuyos van a la pila a la vez, tú eliges en qué orden', '603.3b', 'Con mesa multijugador, primero pone los suyos el jugador activo y luego el resto en orden de turno (APNAP).'),
    ]);
  });
  toast('Orden aplicado en la mesa');
}
