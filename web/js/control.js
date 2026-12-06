/* =========================================================================
   GANAR EL CONTROL (paso 7 de PLAN.md)
   - De un permanente (Hideous Taskmaster): cambia de lado de la mesa (CR 613.1b, capa 2);
     «hasta el fin del turno» vuelve en la limpieza (514.2). Si deja el campo, va a las
     zonas de su dueño (400.3, 108.3).
   - De un jugador (Emrakul, the Promised End): durante su próximo turno tú decides por él
     (CR 722) y después juega un turno extra (500.7).
   ========================================================================= */

/** Pasa un permanente al lado de `nuevo`. hastaFin: vuelve a quien lo tenía en la limpieza. */
function ganarControl(q, nuevo, { hastaFin = false, fuente = '' } = {}) {
  const antes = q.ctrl;
  if (antes === nuevo || !S.bf[nuevo]) return [];
  S.bf[antes] = S.bf[antes].filter(x => x !== q);
  if (!q.dueno) q.dueno = antes;
  q.ctrl = nuevo;
  q.sick = true;   // no estuvo bajo tu control desde el inicio de tu turno (CR 302.6)
  q.attacking = false; q.blocking = null;
  S.bf[nuevo].push(q);
  if (hastaFin) S.controlHastaFin = [...(S.controlHastaFin || []), { id: q.id, a: antes, fuente }];
  return [F('ok', `${nuevo === 'you' ? 'Ganas' : pname(nuevo) + ' gana'} el control de ${q.name}${hastaFin ? ' hasta el fin del turno' : ''}`, '613.1b',
    'Pasa a tu lado de la mesa, pero sigue siendo de su dueño: si deja el campo, va a sus zonas (CR 108.3).')];
}
/** En la limpieza: lo prestado «hasta el fin del turno» vuelve (CR 514.2). */
function finDelTurnoControl(f) {
  const lista = S.controlHastaFin || [];
  if (!lista.length) return;
  S.controlHastaFin = [];
  for (const x of lista) {
    const q = buscarPerm(x.id);
    if (!q || q.ctrl === x.a) continue;
    S.bf[q.ctrl] = S.bf[q.ctrl].filter(y => y !== q);
    q.ctrl = x.a; q.attacking = false; q.blocking = null;
    if (q.dueno === x.a) delete q.dueno;
    S.bf[x.a].push(q);
    if (f) f.push(F('note', `${q.name} vuelve ${x.a === 'you' ? 'a ti' : 'a ' + pname(x.a)}: termina el efecto de ${x.fuente}`, '514.2'));
  }
}

/* ---------- controlar a un jugador (Emrakul, the Promised End) ---------- */
function controlarJugador(o) {
  const sobre = OPP(o.ctrl), fuente = o.card ? o.card.n : o.name.split(' — ')[0];
  S.controlJugador = { de: o.ctrl, sobre, fuente, estado: 'esperando' };
  const f = [F('ok', `${o.ctrl === 'you' ? 'Controlarás' : pname(o.ctrl) + ' controlará'} a ${pname(sobre)} durante su próximo turno`, '722.1',
    'Tomas todas sus decisiones y ves lo que él puede ver (su mano). No puedes hacerle conceder ni usar sus cartas fuera del juego.')];
  f.push(F('note', `Después de ese turno, ${pname(sobre)} juega un turno extra`, '500.7'));
  if (S.seats > 2) f.push(F('note', 'En mesa de 3 o 4 se elige a qué oponente; Playmat usa al Oponente 1', '722.1'));
  return f;
}
/** Al pasar de turno: ¿quién juega? Tras el turno controlado, el mismo jugador repite (turno extra). */
function quienSigue(f) {
  const cj = S.controlJugador;
  if (cj && cj.estado === 'activo' && S.active === cj.sobre) {
    S.controlJugador = null;
    if (f) f.push(F('note', `${pname(cj.sobre)} juega un turno extra (por ${cj.fuente}); ya no lo controlas`, '500.7'));
    return S.active;
  }
  return OPP(S.active);
}
/** Al empezar un turno: si es el del jugador que vas a controlar, empieza el control. */
function alEmpezarTurnoControl(f) {
  const cj = S.controlJugador;
  if (cj && cj.estado === 'esperando' && S.active === cj.sobre) {
    cj.estado = 'activo';
    if (f) f.push(F('warn', `Este turno controlas a ${pname(cj.sobre)} (por ${cj.fuente}): tú decides todo lo que él haría`, '722.1', 'Puedes ver su mano. Sus hechizos y habilidades siguen siendo suyos.'));
  }
}
const controlaAhora = () => (S.controlJugador && S.controlJugador.estado === 'activo' ? S.controlJugador : null);
