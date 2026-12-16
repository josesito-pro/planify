/* Planify · panel del dueño de la plataforma: aprobar o rechazar escuelas nuevas */
const sb = supabase.createClient(
  'https://rscorenutlyzflzgsbhm.supabase.co',
  'sb_publishable_7Og4mvxWwdrNz3KujOa9cQ__Ws5gK9p'
);
const $ = s => document.querySelector(s);
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
let msg = null, confirmId = null, rows = [], idle;

function bump() {
  clearTimeout(idle);
  idle = setTimeout(async () => { await sb.auth.signOut(); msg = { ok: 0, t: 'Sesión cerrada por inactividad.' }; pantalla(); }, 15 * 60 * 1000);
}
['click', 'keydown', 'touchstart'].forEach(e => document.addEventListener(e, bump));

function aviso() { return msg ? '<div class="msg' + (msg.ok ? '' : ' bad') + '">' + esc(msg.t) + '</div>' : ''; }

function vLogin() {
  return '<div class="card hero login"><div class="logo"><img class="biglogo" src="planify-logo.png" alt="Planify"><b>Panel de la plataforma</b></div>' + aviso() +
    '<div class="field"><label for="u">Correo</label><input type="text" id="u" autocomplete="email" inputmode="email" autocapitalize="none"></div>' +
    '<div class="field"><label for="p">Contraseña</label><input type="password" id="p" autocomplete="current-password"></div>' +
    '<button class="btn primary big" data-a="entrar">Entrar</button></div>';
}

function fecha(t) {
  try { return new Date(t).toLocaleString('es-MX', { dateStyle: 'medium', timeStyle: 'short' }); } catch (e) { return ''; }
}

function vLista() {
  const pen = rows.filter(r => r.estado === 'pendiente'), otras = rows.filter(r => r.estado !== 'pendiente');
  const card = r => '<div class="li" style="flex-wrap:wrap"><div style="flex:1 1 100%"><b>' + esc(r.escuela) + '</b> <span class="chip info mono">' + esc(r.cct) + '</span>' +
    '<br><small>Administrador: ' + esc(r.nombre) + ' · ' + esc(r.email) + '</small>' +
    '<br><small>Zona horaria: ' + esc(r.zona_horaria) + ' · Enviada: ' + esc(fecha(r.created_at)) + '</small></div>' +
    (r.estado === 'pendiente'
      ? '<div class="row" style="width:100%"><button class="btn small primary" data-a="ap" data-id="' + esc(r.id) + '">' + (confirmId === 'a' + r.id ? 'Toca otra vez para aprobar' : 'Aprobar') + '</button>' +
        '<button class="btn small ghost" data-a="rj" data-id="' + esc(r.id) + '">' + (confirmId === 'r' + r.id ? 'Toca otra vez para rechazar' : 'Rechazar') + '</button></div>'
      : '<span class="chip ' + (r.estado === 'aprobada' ? 'ok' : 'warn') + '">' + esc(r.estado) + '</span>') + '</div>';
  return aviso() +
    '<div class="card"><h2>Solicitudes pendientes (' + pen.length + ')</h2>' +
    '<small class="need">Antes de aprobar, confirma por otro medio (llamada o mensaje a un directivo que conozcas) que la persona sí es de esa escuela. La clave (CCT) es pública y cualquiera podría escribir la de otro plantel.</small>' +
    (pen.length ? '<div class="list">' + pen.map(card).join('') + '</div>' : '<small>No hay solicitudes pendientes.</small>') + '</div>' +
    (otras.length ? '<div class="card"><h3>Anteriores</h3><div class="list">' + otras.map(card).join('') + '</div></div>' : '');
}

async function cargar() {
  const r = await sb.from('school_requests').select('*').order('created_at', { ascending: false });
  rows = r.data || [];
  if (r.error) msg = { ok: 0, t: 'No se pudieron cargar las solicitudes: ' + r.error.message };
}

async function pantalla() {
  const { data: { session } } = await sb.auth.getSession();
  $('#salir').hidden = !session;
  if (!session) { $('#main').innerHTML = vLogin(); return; }
  const ok = await sb.rpc('is_platform_admin');
  if (!ok.data) {
    await sb.auth.signOut();
    msg = { ok: 0, t: 'Esta cuenta no es administradora de la plataforma.' };
    $('#salir').hidden = true; $('#main').innerHTML = vLogin(); return;
  }
  await cargar();
  $('#main').innerHTML = vLista();
  bump();
}

document.addEventListener('click', async ev => {
  const b = ev.target.closest('[data-a]'); if (!b) return;
  const a = b.dataset.a, id = b.dataset.id;
  try {
    if (a === 'entrar') {
      const email = $('#u').value.trim(), password = $('#p').value;
      if (!email || !password) { msg = { ok: 0, t: 'Escribe tu correo y tu contraseña.' }; $('#main').innerHTML = vLogin(); return; }
      const { error } = await sb.auth.signInWithPassword({ email, password });
      msg = error ? { ok: 0, t: 'El correo o la contraseña no coinciden.' } : null;
      await pantalla();
    } else if (a === 'ap' || a === 'rj') {
      const k = (a === 'ap' ? 'a' : 'r') + id;
      if (confirmId !== k) { confirmId = k; $('#main').innerHTML = vLista(); return; }
      confirmId = null;
      const r = await sb.rpc(a === 'ap' ? 'approve_school' : 'reject_school', { p_id: id });
      msg = r.error ? { ok: 0, t: r.error.message } : (r.data === 'ok' ? { ok: 1, t: a === 'ap' ? 'Escuela aprobada. Ya puede entrar su administrador.' : 'Solicitud rechazada.' } : { ok: 0, t: r.data });
      await pantalla();
    }
  } catch (e) { msg = { ok: 0, t: 'Error de conexión: ' + e.message }; pantalla(); }
});
$('#salir').addEventListener('click', async () => { await sb.auth.signOut(); msg = null; pantalla(); });
pantalla();
