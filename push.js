/* Planify · activar notificaciones. Cargar después de etapa2.js */
let pushOn=false;
const u8=s=>Uint8Array.from(atob(s.replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0));
const soporta='serviceWorker' in navigator&&'PushManager' in window&&'Notification' in window;
const tarjetaPush=()=>pushOn?'':`<div class="card" data-inline="1"><h3>Notificaciones</h3><small>${soporta?'Actívalas en este dispositivo para recibir avisos con la app cerrada.':'Este navegador no permite avisos. En iPhone, primero instala Planify en la pantalla de inicio.'}</small>${soporta?'<button class="btn primary" data-act="push">Activar notificaciones</button>':''}</div>`;
const mePush=vMe,schoolPush=vSchool;
vMe=()=>tarjetaPush()+mePush();
vSchool=()=>tarjetaPush()+schoolPush();
async function suscribir(){
  const reg=await navigator.serviceWorker.ready;
  let sub=await reg.pushManager.getSubscription();
  if(!sub){const k=(await sb.rpc('push_publica')).data;if(!k)throw new Error('Falta la llave pública');
    sub=await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:u8(k)})}
  const j=sub.toJSON(),r=await sb.rpc('guardar_push',{p_endpoint:j.endpoint,p_p256dh:j.keys.p256dh,p_auth:j.keys.auth});
  if(r.error||r.data!=='ok')throw new Error(r.error?r.error.message:r.data);
  pushOn=true;render();
}
document.addEventListener('click',async ev=>{
  if(ev.target.closest('[data-act="logout"]')&&soporta){pushOn=false;const s=await(await navigator.serviceWorker.ready).pushManager.getSubscription();if(s)s.unsubscribe();return}
  if(!ev.target.closest('[data-act="push"]'))return;
  try{if(await Notification.requestPermission()!=='granted'){toast('Permite las notificaciones en los ajustes del navegador.');return}
    await suscribir();toast('Notificaciones activadas.')}catch(e){toast(es(e.message))}
},true);
const revisar=setInterval(()=>{if(S.sess&&soporta&&Notification.permission==='granted'){clearInterval(revisar);suscribir().catch(()=>{})}},3000);
