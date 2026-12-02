const DAYS=['Lun','Mar','Mié','Jue','Vie'],DAYS_FULL=['Lunes','Martes','Miércoles','Jueves','Viernes'];
const TZ='America/Monterrey';
const PER=10,TIMES=new Array(20).fill(''),ENDS=new Array(20).fill(''),REC={M:'',V:''},P=20,KEY='relevo.v2';
let CFG={M:{ini:'07:00',dur:50,n:8,rec:3,recDur:30},V:{ini:'14:10',dur:50,n:0,rec:3,recDur:30},periodo:'',perI:'',perP:''};
const hm=m=>String(Math.floor(m/60)).padStart(2,'0')+':'+String(m%60).padStart(2,'0'),mmn=t=>{const [h,m]=t.split(':').map(Number);return h*60+m};
function buildTimes(){for(const sh of ['M','V']){const c=CFG[sh];let t=mmn(c.ini);REC[sh]='';
  for(let k=0;k<PER;k++){const p=(sh==='V'?PER:0)+k;if(k>=c.n){TIMES[p]='';ENDS[p]='';continue}
    if(c.rec>0&&c.recDur>0&&k===c.rec){REC[sh]=hm(t)+'–'+hm(t+c.recDur);t+=c.recDur}
    TIMES[p]=hm(t);t+=c.dur;ENDS[p]=hm(t)}}}
const shiftOf=p=>p<PER?'M':'V',valid=p=>p%PER<CFG[shiftOf(p)].n;buildTimes();
const RC=p=>REC[shiftOf(p)],isRecAfter=p=>{const c=CFG[shiftOf(p)];return c.rec>0&&c.recDur>0&&c.rec<c.n&&p%PER===c.rec-1},turnoP=p=>p<PER?'Matutino':'Vespertino',covers=(t,p)=>!t.turno||t.turno==='Ambos'||t.turno===turnoP(p);
function seeded(s){return()=>(s=(s*1664525+1013904223)%4294967296)/4294967296}
function generate(st){st._err='';for(let s=1;s<500;s++){const r=gen1(st,s);if(r)return r}return null}
const capOf=t=>{const b=t.maxf||t.base;return b?b+(t.exa||0):null};
const nombLabel=t=>({medio:'Medio tiempo · 20 h',tres:'Tres cuartos de tiempo · 30 h',tc:'Tiempo completo · 40 h',asig:'Por horas de asignatura'})[t.nomb]||'Nombramiento sin definir';
const baseFor=(st,g)=>{const cat=(st.catalog||[]).filter(x=>x.sem===(st.gsem||{})[g]&&(!x.sp||x.sp===(st.gspec||{})[g]));return [...(cat.length?cat.map(x=>({n:x.n,h:x.h})):st.subjects),...(st.sm||[]).filter(x=>x.spec&&x.spec===(st.gspec||{})[g]&&x.sem===(st.gsem||{})[g]).map(x=>({n:x.n,h:x.h}))]};
const subsFor=(st,g)=>{const own=(st.gsub||{})[g],L=own&&own.length?own.map(x=>({n:x.n,h:x.h})):baseFor(st,g);if((st.gtutor||{})[g]&&!L.some(x=>x.n==='Tutoría'))L.push({n:'Tutoría',h:1});return L};function gen1(st,seed){const GT=st.gt||{};st._w=[];
  const rnd=seeded(seed*7919),load={};st.teachers.forEach(t=>load[t.id]=0);const jobs=[];
  for(const g of st.groups)for(const s of subsFor(st,g)){
    if(!(s.h>0))continue;if(s.n==='Tutoría'){const tt=(st.gtutor||{})[g];if(!tt||!(tt in load))continue;load[tt]+=s.h;jobs.push({g,s:s.n,t:tt,h:s.h});continue}
    const el=st.teachers.filter(t=>t.subjects.includes(s.n)&&(!GT[g]||!t.turno||t.turno==='Ambos'||t.turno===GT[g]));if(!el.length){st._err='La materia "'+s.n+'" del grupo '+g+' no tiene ningún maestro que la imparta en el turno '+(GT[g]||'Matutino')+'. Revisa las materias y el turno del maestro en Configurar → Maestros.';return null}
    const cp=t=>capOf(t)||40,ok=el.filter(t=>!capOf(t)||load[t.id]+s.h<=capOf(t));if(!ok.length)st._w.push(g+' · '+s.n);const pool=ok.length?ok:el;pool.sort((a,b)=>load[a.id]/cp(a)-load[b.id]/cp(b)||rnd()-.5);const mn=load[pool[0].id]/cp(pool[0]),pf=pool.find(t=>(t.prefs||[]).includes(g)&&load[t.id]/cp(t)<=mn+.12),ch=pf||pool[0];load[ch.id]+=s.h;jobs.push({g,s:s.n,t:ch.id,h:s.h});
  }
  jobs.sort((a,b)=>load[b.t]-load[a.t]||rnd()-.5);
  const gb=new Set,tb=new Set,sd={},td={},out=[];
  for(const j of jobs)for(let k=0;k<j.h;k++){
    let best=null,bs=1e9;
    for(let d=0;d<5;d++)for(let p=(GT[j.g]==='Vespertino'?PER:0);p<(GT[j.g]==='Vespertino'?2*PER:PER);p++){if(!valid(p))continue;
      if(gb.has(j.g+'|'+d+'|'+p)||tb.has(j.t+'|'+d+'|'+p))continue;
      const sc=(sd[j.g+'|'+j.s+'|'+d]||0)*100+(td[j.t+'|'+d]||0)*3+rnd()*8+p*.6;if(sc<bs){bs=sc;best=[d,p]}
    }
    if(!best){const tn=(st.teachers.find(x=>x.id===j.t)||{}).name||'un maestro';st._err='No hay hora libre para colocar "'+j.s+'" del grupo '+j.g+' con '+tn+'. Casi siempre significa que hay más horas de clase que horas disponibles para ese maestro: asigna más maestros a esa materia o reduce horas.';return null}
    const [d,p]=best;gb.add(j.g+'|'+d+'|'+p);tb.add(j.t+'|'+d+'|'+p);
    sd[j.g+'|'+j.s+'|'+d]=(sd[j.g+'|'+j.s+'|'+d]||0)+1;td[j.t+'|'+d]=(td[j.t+'|'+d]||0)+1;
    out.push({g:j.g,s:j.s,t:j.t,d,p});
  }
  return out;
}
function seedState(logo){
  const wd=new Date().getDay();
  const st={school:'',logo:logo||'',real:true,
    subjects:[{n:'Matemáticas',h:5},{n:'Español',h:5},{n:'Inglés',h:3},{n:'Ciencias',h:4},{n:'Historia',h:3},{n:'Geografía',h:2},{n:'Educación Física',h:2},{n:'Artes',h:2},{n:'Informática',h:2},{n:'Formación Cívica',h:2}],
    teachers:[['Ana Ramírez','Matemáticas'],['Luis Torres','Matemáticas'],['Marta López','Español'],['Hugo Mendoza','Español'],['Sofía Hernández','Inglés'],['Diego Cruz','Inglés'],['Laura García','Ciencias'],['Raúl Ortiz','Ciencias'],['Paola Salinas','Historia,Geografía'],['Iván Vega','Geografía,Formación Cívica'],['Rosa Soto','Formación Cívica,Historia'],['Carlos Ríos','Educación Física'],['Elena Luna','Artes'],['Jorge Peña','Informática']].map((x,i)=>({id:'t'+(i+1),name:x[0],subjects:x[1].split(',')})),
    groups:['1A','1B','2A','2B','3A','3B'],schedule:[],status:{},declined:{},makeup:[],
    users:[{id:'u0',name:'Dirección',user:'admin',pass:'admin',role:'admin'},{id:'u1',name:'Ana Ramírez',user:'ana',pass:'1234',role:'teacher',tid:'t1'}],
    sess:null,clock:{d:Math.min(Math.max(wd-1,0),4),p:2},me:'t1'};
  st.schedule=generate(st)||[];return st;
}
function loadState(){try{const r=localStorage.getItem(KEY);if(r)return JSON.parse(r)}catch(e){}return null}
function save(){try{localStorage.setItem('planify.v1',JSON.stringify({school:S.school,logo:S.logo,subjects:S.subjects}))}catch(e){}}
let S=(function(){let l={};try{l=JSON.parse(localStorage.getItem('planify.v1'))||{}}catch(e){}const b=seedState();return{school:l.school||'',logo:l.logo||'',real:true,subjects:[],teachers:[],groups:[],schedule:[],status:{},declined:{},makeup:[],users:[],sess:null,prof:null,clock:b.clock,me:''}})();
let ui={tab:'me',kind:'g',sel:'',msg:null,confirm:null,off:false,reg:false};
const $=s=>document.querySelector(s);
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const tname=id=>(S.teachers.find(t=>t.id===id)||{name:'?'}).name;
const at=(g,d,p)=>S.schedule.find(e=>e.g===g&&e.d===d&&e.p===p);
const tat=(t,d,p)=>S.schedule.find(e=>e.t===t&&e.d===d&&e.p===p);
const stat=t=>S.status[S.clock.d+'|'+S.clock.p+'|'+t]||'ok';
const hoursOf=t=>S.schedule.filter(e=>e.t===t).length;
const U=()=>S.sess&&S.prof?{name:S.prof.name,role:S.prof.rol,tid:S.prof.rol==='admin'?null:S.prof.id}:null;
const isAdmin=()=>{const u=U();return !!u&&u.role==='admin'};
const meId=()=>{const u=U();return u&&u.tid?u.tid:(u&&u.role==='admin'?'':S.me)};
function groupState(g){const {d,p}=S.clock,e=at(g,d,p);if(S.gt[g]&&S.gt[g]!==turnoP(p))return{k:'off'};if(!e)return{k:'free'};const s=stat(e.t);return{k:s==='ok'?'ok':s,e}}
function offers(){
  const {d,p}=S.clock,out=[];
  for(const g of S.groups){
    if(['ok','off'].includes(groupState(g).k))continue;
    for(const t of S.teachers){
      if(tat(t.id,d,p)||stat(t.id)!=='ok'||!covers(t,p))continue;
      const fut=S.schedule.filter(e=>e.t===t.id&&e.g===g&&(e.d>d||(e.d===d&&e.p>p))).sort((a,b)=>a.d-b.d||a.p-b.p)[0];
      const key=d+'|'+p+'|'+g+'|'+t.id;
      if(fut&&!S.declined[key])out.push({g,t:t.id,e:fut,key});
    }
  }
  return out;
}
function acceptOffer(key){
  const o=offers().find(x=>x.key===key);if(!o)return;
  const {d,p}=S.clock,m=at(o.g,d,p),e=o.e,od=e.d,op=e.p;
  if(m){if(!tat(m.t,od,op)){m.d=od;m.p=op}else{S.schedule=S.schedule.filter(x=>x!==m);S.makeup.push({g:m.g,s:m.s,t:m.t})}}
  e.d=d;e.p=p;save();toast('Listo: adelantaste '+e.s+' con '+e.g+'. Esa hora queda libre en tu horario.');
}
function regen(){
  const r=generate(S);
  if(r){S.schedule=r;deriveAssign();S.makeup=[];S.status={};S.declined={};const h=S.teachers.map(t=>hoursOf(t.id));
    ui.msg={ok:1,t:'Horario generado sin choques. Carga por maestro: de '+Math.min(...h)+' a '+Math.max(...h)+' horas a la semana.'+(S._w&&S._w.length?' ⚠ '+S._w.length+' asignación(es) superan el límite de horas de algún maestro; revisa Maestros → Horas.':'')}}
  else ui.msg={ok:0,t:(S._err||'No se pudo repartir sin choques.')+' Además revisa que las horas no pasen de '+(DAYS.length*CFG.M.n)+' por grupo y que cada turno tenga horas en Jornada y receso.'};
  save();return !!r;
}
const chip=(k,t)=>`<span class="chip ${k}">${esc(t)}</span>`;
const hourLabel=p=>`${p%PER+1}ª hora · ${TIMES[p]}`;
const logoImg=()=>S.logo?`<img src="${S.logo}" alt="Logo de ${esc(S.school)}">`:'';

function vTop(){
  const u=U();
  return `<div class="brand">${logoImg()}<div><b>Planify</b><br><span>${esc(S.school||'')}</span></div></div>
  <div class="row">${u?`<small>${esc(u.name)}</small><button class="btn small ghost" data-act="logout">Salir</button>`:''}</div>`;
}
function vLogin(){
  const m=ui.msg?`<div class="msg${ui.msg.ok?'':' bad'}">${esc(ui.msg.t)}</div>`:'';
  const dM=regDisc.filter(d=>!d.usa_especialidad),dE=regDisc.filter(d=>d.usa_especialidad);
  const hint=regDisc.length?'':'Escribe la clave del plantel en el paso 1 y aquí aparecerán las opciones.';
  if(ui.reg)return `<div class="card hero login"><div class="logo">${logoImg()}<b>Crear mi cuenta</b><small>Son 4 pasos sencillos. Al final Dirección aprobará tu acceso.</small></div>${m}
    <div class="stepbox"><h4><span class="num">1</span> Tu plantel</h4>
    <div class="field"><label for="rc">Clave del plantel (CCT)</label><input type="text" id="rc" autocapitalize="characters" placeholder="Ejemplo: 28DCT0436Y"><small>Te la da Dirección. Al escribirla, abajo aparecen las disciplinas de tu escuela.</small><div id="rcs" class="rcs" aria-live="polite">${regDisc.length?'✅ Plantel encontrado: '+regDisc.length+' disciplina(s) disponibles.':''}</div></div></div>
    <div class="stepbox"><h4><span class="num">2</span> Tus datos</h4>
    <div class="field"><label for="rn">Nombre y apellido</label><input type="text" id="rn" autocomplete="name"></div>
    <div class="field"><label for="rt">¿En qué turno das clase?</label><select id="rt" class="f"><option>Matutino</option><option>Vespertino</option><option>Ambos</option></select></div></div>
    <div class="stepbox"><h4><span class="num">3</span> Lo que enseñas</h4><small class="need">Es <b>obligatorio</b> elegir al menos una: <b>materias</b> o <b>especialidad</b>. Puedes elegir las dos.</small>
    <div class="field"><label for="rd">📚 Disciplina de tus <b class="k">materias</b></label><select id="rd" class="f"><option value="">${dM.length?'No doy materias, o elige una':'—'}</option>${dM.map(d=>`<option value="${d.id}">${esc(d.nombre)}</option>`).join('')}</select><small id="rdh">${dM.length||!regDisc.length?hint:'Tu escuela aún no creó disciplinas de materias.'}</small></div>
    <div class="field"><label for="re">🛠️ Tu <b class="k">especialidad</b> (módulos)</label><select id="re" class="f"><option value="">${dE.length?'No doy especialidad, o elige una':'—'}</option>${dE.map(d=>`<option value="${d.id}">${esc(d.nombre)}</option>`).join('')}</select><small id="reh">${dE.length||!regDisc.length?hint:'Tu escuela aún no creó especialidades.'}</small></div>
    <small>Si das más disciplinas, Dirección las agrega después en tu perfil. Tus materias y grupos salen del horario que genera Dirección.</small></div>
    <div class="stepbox"><h4><span class="num">4</span> Tu acceso</h4>
    <div class="field"><label for="ru">Correo institucional</label><input type="text" id="ru" autocapitalize="none" autocomplete="email" inputmode="email"></div>
    <div class="field"><label for="rp">Crea una contraseña</label><input type="password" id="rp" autocomplete="new-password"><small>Tu contraseña debe tener:</small>${pwList('pwl-rp','')}</div></div>
    <small>Tu <b class="k">tope de horas</b> (20, 30 o 40 h según tu nombramiento, normativa DGETI) lo fija Dirección.</small>
    <button class="btn primary big" data-act="reg">Enviar mi solicitud →</button><button class="btn ghost" data-act="toreg">Ya tengo cuenta, iniciar sesión</button></div>`;
  return `<div class="card hero login"><div class="logo">${logoImg()}<b>Planify</b><small>Bienvenido. Escribe tus datos para entrar.</small></div>${m}
    <div class="field"><label for="lc">1. Clave del plantel (CCT)</label><input type="text" id="lc" autocapitalize="characters" placeholder="Ejemplo: 28DCT0436Y"></div><div class="field"><label for="lu">2. Tu correo</label><input type="text" id="lu" autocapitalize="none" autocomplete="email" inputmode="email"></div>
    <div class="field"><label for="lp">3. Tu contraseña</label><input type="password" id="lp" autocomplete="current-password"></div>
    <button class="btn primary big" data-act="login">Entrar →</button><div class="or">o</div><button class="btn" data-act="toreg">🆕 Soy nuevo: pedir mi acceso</button><button class="btn ghost" data-act="forgot">🔑 Olvidé mi contraseña</button>
    </div>`;
}
function vClock(){
  const {d,p}=S.clock;
  return `<div class="clock"><div class="clock-main">
    <div class="clock-now"><span class="mono">${DAYS[d]} ${TIMES[p]}</span><small>${p%PER+1}ª hora · ${turnoP(p)} · hora local (Nuevo León)</small></div></div>
    ${ui.off?'<div class="off">Fuera de horario de clases. Se muestra la última hora.</div>':''}</div>`;
}
function vAlert(){
  const t=meId(),mine=offers().filter(o=>o.t===t);if(!mine.length)return '';
  const o=mine[0];
  return `<div class="card alert" role="alert"><div class="row"><h3>🔔 Alerta de cobertura${mine.length>1?' ('+mine.length+')':''}</h3>${chip('bad','Urgente')}</div>
    <div><b>${esc(o.g)} se quedó sin maestro ahora</b><br><small>¿Adelantar tu clase de ${esc(o.e.s)} (${DAYS[o.e.d]} ${TIMES[o.e.p]}) a esta hora? Tu hora original quedará libre.</small></div>
    <div class="row"><button class="btn primary" data-act="acc" data-key="${esc(o.key)}">Adelantar clase</button><button class="btn" data-act="dec" data-key="${esc(o.key)}">No puedo</button></div></div>`;
}
function vMe(){
  const {d,p}=S.clock,id=meId(),t=S.teachers.find(x=>x.id===id)||S.teachers[0]||{id:'',name:'—',subjects:[]};
  const e=tat(t.id,d,p),s=stat(t.id);
  const seg=items=>`<div class="seg">${items.map(([v,l,c])=>`<button class="btn${s===v?' on '+c:''}" data-act="set" data-v="${v}" data-t="${t.id}">${l}</button>`).join('')}</div>`;
  let now;
  if(e){
    const note=s==='ok'?'Confirmado. Se avisa a dirección que entras.':s==='meeting'?'Marcaste junta. Tu grupo queda sin maestro.':'Marcaste que no asistirás. Tu grupo queda sin maestro.';
    const near=offers().filter(o=>o.g===e.g).length;
    now=`<div class="card hero"><div class="row"><small class="mono">${hourLabel(p)}</small>${chip(s==='ok'?'ok':s==='meeting'?'warn':'bad',s==='ok'?'Entras':s==='meeting'?'En junta':'Ausente')}</div>
      <div><div class="big">${esc(e.g)} · ${esc(e.s)}</div><small>${note}${s!=='ok'?` Se avisó a ${near} maestro(s) en sala de maestros.`:''}</small></div>
      ${seg([['ok','Voy a entrar',''],['meeting','Tengo junta','warn'],['absent','No asistiré','bad']])}</div>`;
  }else{
    now=`<div class="card hero"><div class="row"><small class="mono">${hourLabel(p)}</small>${chip(s==='ok'?'info':'warn',s==='ok'?'Descanso':'No disponible')}</div>
      <div><div class="big">Hora libre · descanso</div><small>${s==='ok'?'Si algún grupo se queda sin maestro, te llegará una alerta para adelantar tu clase.':'No recibirás alertas de cobertura esta hora.'}</small></div>
      ${seg([['ok','Estoy disponible',''],['meeting','Tengo junta / ocupado','warn']])}</div>`;
  }
  let nx;
  if(!valid(p+1)||p+1>=P)nx='Fin de la jornada de hoy.';
  else{const x=tat(t.id,d,p+1);nx=`<b>${hourLabel(p+1)}</b> → ${x?`<b>${esc(x.g)}</b> · ${esc(x.s)}`:'<b>Hora libre</b> (descanso en sala de maestros)'}`;}
  const next=`<div class="card"><div class="row"><h3>Sigue</h3>${isRecAfter(p)?chip('warn','Receso '+RC(p)):''}</div><p>${nx}</p></div>`;
  const agenda=`<div class="card"><h3>Mi día · ${DAYS_FULL[d]}</h3><div class="list">${visFor(t).map(i=>[TIMES[i],i]).map(([tm,i])=>{
    const x=tat(t.id,d,i);
    return `<div class="li day-row${i===p?' now':''}"><span class="t mono">${tm}</span><div style="flex:1">${x?`<b>${esc(x.g)}</b> · ${esc(x.s)}`:'<span class="muted">Libre · descanso</span>'}</div>${i===p?chip('info','Ahora'):''}</div>`
      +(isRecAfter(i)?`<div class="li day-row rec"><span class="t mono">${RC(i).slice(0,5)}</span><div style="flex:1"><b>Receso</b> · ${RC(i)}</div>${chip('warn','Descanso')}</div>`:'');}).join('')}</div>
    <small>${hoursOf(t.id)} horas a la semana asignadas.</small></div>`;
  const pick=isAdmin()?`<div class="card"><div class="field"><label for="me">Ver como maestro / maestra</label><select id="me" class="f">${S.teachers.map(x=>`<option value="${x.id}"${x.id===t.id?' selected':''}>${esc(x.name)} · ${esc(x.subjects.join(', '))}</option>`).join('')}</select></div></div>`:'';
  return `<div class="hello"><h1>Buen día, ${esc(((U()||{}).name||'').split(' ')[0])}</h1><small>Este es tu panorama de hoy, ${DAYS_FULL[d]}.</small></div>`+emptyMe()+pick+now+next+agenda+misMat()+misPref()+misHoras()+mfaCard();
}
function vSchool(){
  const {d,p}=S.clock,rows=S.groups.map(g=>({g,st:groupState(g)})).filter(r=>r.st.k!=='off'),bad=rows.filter(r=>r.st.k!=='ok').length,free=S.teachers.filter(t=>!tat(t.id,d,p)&&covers(t,p));
  const line=r=>{const st=r.st,n=offers().filter(o=>o.g===r.g).length;
    if(st.k==='ok')return `<div class="li"><div><b>${esc(r.g)}</b> · ${esc(st.e.s)}<br><small>${esc(tname(st.e.t))}</small></div>${chip('ok','En clase')}</div>`;
    if(st.k==='free')return `<div class="li"><div><b>${esc(r.g)}</b> · sin clase asignada<br><small>${n} maestro(s) con aviso de cobertura</small></div>${chip('bad','Sin maestro')}</div>`;
    return `<div class="li"><div><b>${esc(r.g)}</b> · ${esc(st.e.s)}<br><small>${esc(tname(st.e.t))} ${st.k==='meeting'?'está en junta':'no asistirá'} · ${n} maestro(s) avisados</small></div>${chip('bad','Sin maestro')}</div>`};
  return `${pasos()}${emptyLive()}<div class="card"><div class="row"><div><h2>En vivo</h2><small>Grupos con o sin maestro en este momento.</small></div><small class="mono">${DAYS[d]} ${TIMES[p]}</small></div>
    <div class="row"><div><div class="big">${rows.length-bad} de ${rows.length}</div><small>grupos con maestro</small></div>${bad?chip('bad',bad+' sin cubrir'):chip('ok','Todo cubierto')}</div></div>
    <div class="card"><div class="list">${rows.map(line).join('')}</div></div>
    <div class="card"><h3>Sala de maestros (${free.length})</h3><div class="subs">${free.length?free.map(t=>`<span class="chip ${stat(t.id)==='ok'?'info':'warn'}">${esc(t.name)}${stat(t.id)==='ok'?'':' · junta'}</span>`).join(''):'<small>Nadie libre esta hora.</small>'}</div></div>
    ${S.makeup.length?`<div class="card"><h3>Clases por reponer</h3><div class="list">${S.makeup.map(m=>`<div class="li"><div><b>${esc(m.g)}</b> · ${esc(m.s)}<br><small>${esc(tname(m.t))}</small></div>${chip('warn','Pendiente')}</div>`).join('')}</div></div>`:''}`;
}
function vTable(){
  const kind=ui.kind,opts=kind==='g'?S.groups.map(g=>[g,'Grupo '+g]):S.teachers.map(t=>[t.id,t.name]);
  if(!opts.find(o=>o[0]===ui.sel))ui.sel=opts[0]?opts[0][0]:'';
  const cell=(d,p)=>{const e=kind==='g'?at(ui.sel,d,p):tat(ui.sel,d,p),now=S.clock.d===d&&S.clock.p===p;
    return `<td data-d="${d}" class="${now?'now':''}${isAdmin()&&kind==='g'?' ed':''}"${isAdmin()&&kind==='g'?` data-act="cell" data-d="${d}" data-p="${p}"`:''}>${e?`<b>${esc(e.s)}</b><span>${esc(kind==='g'?tname(e.t).split(' ').slice(-1)[0]:e.g)}</span>`:'<span>·</span>'}</td>`};
  return `${emptyTable()}<div class="card"><div><h2>Horarios</h2><small>${isAdmin()&&ui.kind==='g'?'Toca una celda para cambiarla o dejarla libre.':'Consulta el horario de un grupo o de un maestro.'}</small></div><div class="row">
    <div class="field" style="flex:1;min-width:130px"><label for="kind">Ver por</label><select id="kind" class="f"><option value="g"${kind==='g'?' selected':''}>Grupo</option><option
