'use strict';
/* =====================================================================
   Camada de nuvem (Firebase): login, sincronização entre aparelhos,
   uso sem internet e gestão de usuários. Carregada depois do app.
   ===================================================================== */
const COLS=['reparos','aquisicoes','estoque','manual','agenda','equipamentos','codeq'];
const CFG=window.FIREBASE_CONFIG||{};
const configurado=!!(CFG.apiKey&&CFG.projectId&&!/COLE_AQUI/.test(CFG.apiKey+CFG.projectId));
const ADMIN=String(window.ADMIN_EMAIL||'').trim().toLowerCase();
const DIV=window.DIVISAO||'f44';
let fbApp=null,auth=null,db=null,usuario=null,perfil=null,iniciado=false,primeiraCarga=false,usandoMemoria=false;
let unsubs=[],usuariosLista=[],enviadoCfg='',renderAgendado=false;
const enviado={},carregou={},doServidor={},pend={};
COLS.forEach(c=>{enviado[c]=new Map()});

const ehAdmin=()=>!!usuario&&(String(usuario.email||'').toLowerCase()===ADMIN||(!!perfil&&perfil.papel==='admin'));
const podeEditar=()=>ehAdmin()||(!!perfil&&['admin','editor'].includes(perfil.papel));
const nomeUsuario=()=>(perfil&&perfil.nome)||(usuario&&usuario.email)||'';
const limpar=o=>JSON.parse(JSON.stringify(o));
const chave=o=>JSON.stringify(Object.assign({},o,{_por:undefined,_em:undefined,_uid:undefined}));
const refDiv=(...p)=>FB.doc(db,'divisoes',DIV,...p);
const PAPEIS={leitor:'Leitor — só consulta',editor:'Editor — consulta e lança',admin:'Administrador — tudo, inclusive usuários'};

/* ---------- telas de login / carregamento ---------- */
function telaLogin(msg,semForm){
 const el=document.getElementById('login');el.style.display='flex';
 el.innerHTML=`<div class="lg-box"><img src="emblema.png" alt=""><h1>Fragata Independência</h1><p class="lg-sub">Controle da Divisão</p>
  ${semForm?'':`<form id="lgf" autocomplete="on"><input type="email" id="lg_e" placeholder="E-mail" autocomplete="username" required>
  <input type="password" id="lg_s" placeholder="Senha" autocomplete="current-password" required>
  <button class="btn pri" id="lg_b">Entrar</button></form>
  <button type="button" class="lnk" onclick="esqueci()">Esqueci minha senha</button>`}
  <div class="lg-msg">${msg||''}</div></div>`;
 const f=document.getElementById('lgf');
 if(f)f.addEventListener('submit',async ev=>{ev.preventDefault();
  const b=document.getElementById('lg_b');b.disabled=true;b.textContent='Entrando…';
  try{await FB.signInWithEmailAndPassword(auth,$('#lg_e').value.trim(),$('#lg_s').value)}
  catch(e){b.disabled=false;b.textContent='Entrar';
   const m={'auth/invalid-credential':'E-mail ou senha incorretos.','auth/wrong-password':'E-mail ou senha incorretos.','auth/user-not-found':'E-mail ou senha incorretos.',
    'auth/too-many-requests':'Muitas tentativas. Aguarde alguns minutos.','auth/network-request-failed':'Sem internet. O primeiro login neste aparelho precisa de conexão.',
    'auth/user-disabled':'Usuário desativado.'}[e.code]||('Não foi possível entrar ('+(e.code||e.message)+').');
   document.querySelector('.lg-msg').textContent=m}});
}
function telaCarregando(msg){
 const el=document.getElementById('login');el.style.display='flex';
 el.innerHTML=`<div class="lg-box"><img src="emblema.png" alt=""><h1>Fragata Independência</h1><p class="lg-sub">${esc(msg||'Carregando os dados…')}</p><div class="spin"></div>
 <div class="lg-msg" id="lg_aviso"></div><button type="button" class="lnk" onclick="sair()">Sair</button></div>`;
 setTimeout(()=>{const a=document.getElementById('lg_aviso');if(a&&!primeiraCarga)a.textContent=navigator.onLine?'Está demorando… verifique a conexão.':'Sem internet. Se for o primeiro acesso neste aparelho, é preciso conexão.'},8000);
}
function esconderLogin(){document.getElementById('login').style.display='none'}
window.esqueci=async function(){
 const e=($('#lg_e')&&$('#lg_e').value.trim())||prompt('Seu e-mail:');if(!e)return;
 try{await FB.sendPasswordResetEmail(auth,e)}catch(x){}
 const m=document.querySelector('.lg-msg');if(m)m.textContent='Se esse e-mail estiver cadastrado, chegará um link para criar nova senha.';
};
window.sair=async function(){try{await FB.signOut(auth)}catch(e){}};

/* ---------- início ---------- */
function iniciarNuvem(){
 S=vazio();S.config.modoRede=false;
 if(!configurado){telaLogin('<b>Configuração pendente.</b><br>Preencha o arquivo <b>config.js</b> com os dados do seu projeto Firebase.',true);return}
 fbApp=FB.initializeApp(CFG);
 auth=FB.getAuth(fbApp);
 try{db=FB.initializeFirestore(fbApp,{localCache:FB.persistentLocalCache({tabManager:FB.persistentMultipleTabManager()}),experimentalAutoDetectLongPolling:true})}
 catch(e){usandoMemoria=true;db=FB.initializeFirestore(fbApp,{localCache:FB.memoryLocalCache(),experimentalAutoDetectLongPolling:true})}
 telaCarregando('Conectando…');
 FB.onAuthStateChanged(auth,u=>{
  unsubs.forEach(f=>{try{f()}catch(e){}});unsubs=[];
  usuario=u;perfil=null;iniciado=false;primeiraCarga=false;tab='painel';
  COLS.forEach(c=>{enviado[c].clear();carregou[c]=false;doServidor[c]=false;pend[c]=false;S[c]=[]});carregou.config=false;
  if(!u){fechar();telaLogin('');return}
  telaCarregando();ouvirPerfil();
 });
 window.addEventListener('online',()=>{atualizarStatus();renderMain()});
 window.addEventListener('offline',()=>{atualizarStatus();renderMain()});
 window.addEventListener('beforeunload',e=>{if(usandoMemoria&&COLS.some(c=>pend[c])){e.preventDefault();e.returnValue=''}});
}
function ouvirPerfil(){
 unsubs.push(FB.onSnapshot(FB.doc(db,'perfis',usuario.uid),{includeMetadataChanges:true},s=>{
  perfil=s.exists()?s.data():null;
  if(!perfil&&ehAdmin()&&!s.metadata.fromCache)
   FB.setDoc(FB.doc(db,'perfis',usuario.uid),{email:usuario.email,nome:'Administrador',papel:'admin',criadoEm:new Date().toISOString()}).catch(()=>{});
  if(!perfil&&!ehAdmin()){if(!s.metadata.fromCache)semAcesso();return}
  document.body.classList.toggle('ro',!podeEditar());
  if(!iniciado){iniciado=true;ouvirDados()}else agendarRender();
 },e=>{if(ehAdmin()&&!iniciado){iniciado=true;ouvirDados()}else semAcesso()}));
}
function semAcesso(){
 telaLogin(`<b>${esc(usuario?usuario.email:'')}</b> ainda não tem acesso.<br>Peça ao administrador para liberar o seu usuário.<br><br><button class="btn" onclick="sair()">Sair</button>`,true);
}
function ouvirDados(){
 COLS.forEach(c=>{
  unsubs.push(FB.onSnapshot(FB.collection(db,'divisoes',DIV,c),{includeMetadataChanges:true},snap=>{
   pend[c]=snap.metadata.hasPendingWrites;doServidor[c]=doServidor[c]||!snap.metadata.fromCache;
   const mudou=!carregou[c]||snap.docChanges().length>0;
   if(primeiraCarga&&mudou)avisarAoVivo(c,snap);
   if(mudou)aplicarRemoto(c,snap);
   carregou[c]=true;
   if(!primeiraCarga)aposCarga();else if(mudou)agendarRender();else atualizarStatus();
  },erroLeitura));
 });
 unsubs.push(FB.onSnapshot(refDiv('meta','config'),s=>{
  if(s.exists()){const v=s.data();['titulo','subtitulo','popupHoje','patches'].forEach(k=>{if(v[k]!==undefined)S.config[k]=v[k]})}
  enviadoCfg=JSON.stringify(cfgNuvem());carregou.config=true;
  if(!primeiraCarga)aposCarga();else agendarRender();
 },erroLeitura));
 if(ehAdmin())ouvirUsuarios();
 setTimeout(()=>{if(!primeiraCarga&&usuario)concluirCarga()},10000);
}
function erroLeitura(e){
 if(e&&e.code==='permission-denied'){if(!ehAdmin())semAcesso();else toast('Sem permissão de leitura. Confira as regras do Firestore.')}
 else console.warn(e);
}
function aplicarRemoto(c,snap){
 const porId=new Map(S[c].map(o=>[o.id,o])),novos=[],vistos=new Set();
 snap.docs.forEach(d=>{
  const v=d.data();v.id=v.id||d.id;vistos.add(v.id);
  const o=porId.get(v.id);
  if(o){Object.keys(o).forEach(k=>{if(!(k in v))delete o[k]});Object.assign(o,v);novos.push(o)}else novos.push(v);
  enviado[c].set(v.id,chave(o||v));
 });
 [...enviado[c].keys()].forEach(id=>{if(!vistos.has(id))enviado[c].delete(id)});
 S[c].length=0;novos.forEach(o=>S[c].push(o));
}
const cfgNuvem=()=>({titulo:S.config.titulo||'Fragata Independência',subtitulo:S.config.subtitulo||'',popupHoje:S.config.popupHoje!==false,patches:S.config.patches||[]});
function aposCarga(){
 if(COLS.every(c=>carregou[c])&&carregou.config)concluirCarga();
}
function concluirCarga(){
 if(primeiraCarga)return;primeiraCarga=true;
 esconderLogin();render();
 const tem=COLS.some(c=>S[c].length);
 if(tem&&podeEditar()&&COLS.every(c=>doServidor[c])&&aplicarPatches(S))salvar();
 visitaAnterior=lsGet(chaveVisita())||null;
 inicioSessao=new Date().toISOString();
 novidadesSessao=visitaAnterior?alteracoes(visitaAnterior):[];
 lsSet(chaveVisita(),inicioSessao);
 render();
 if(tem&&(S.config.popupHoje!==false||novidadesSessao.length))setTimeout(dialogoHoje,200);
}
function agendarRender(){
 if(renderAgendado)return;renderAgendado=true;
 setTimeout(function tentar(){
  const a=document.activeElement;
  if(a&&a.closest&&a.closest('#app')&&/INPUT|TEXTAREA|SELECT/.test(a.tagName)){setTimeout(tentar,800);return}
  renderAgendado=false;render();
 },60);
}

/* ---------- novidades: o que outras pessoas alteraram ---------- */
let visitaAnterior=null,inicioSessao=null,novidadesSessao=[],filaAvisos=[],timerAviso=null;
const chaveVisita=()=>'f44.visita.'+(usuario?usuario.uid:'');
const ehMeu=o=>o._uid?o._uid===usuario.uid:(o._por||'')===nomeUsuario();
const ROT_COL={reparos:'Reparo',aquisicoes:'Aquisição',estoque:'Estoque',manual:'Dado de manual',agenda:'Agenda',equipamentos:'Equipamento',codeq:'CODEQ'};
function alteracoes(desde){
 const l=[];
 COLS.forEach(c=>S[c].forEach(o=>{if(o._em&&(!desde||o._em>desde)&&!ehMeu(o))l.push({c,o})}));
 return l.sort((a,b)=>b.o._em.localeCompare(a.o._em));
}
function descrAlt({c,o}){
 let nome=o.item||o.titulo||o.nome||o.equipamento||'',det='';
 if(c==='reparos'){const u=ultimo(o);det=u?u.texto:o.status}
 else if(c==='equipamentos')det=o.situacao+(o.obs?' — '+o.obs:'');
 else if(c==='agenda')det=br(o.data)+(o.hora?' '+o.hora:'')+' · '+(o.feito||'Previsto');
 else if(c==='estoque'){det=temSaldo(o)?'Saldo '+num(saldo(o))+' '+o.unidade:''}
 else if(c==='aquisicoes')det=o.status;
 else if(c==='manual'){nome=o.equipamento;det=o.parametro+': '+o.valor+(o.unidade?' '+o.unidade:'')}
 else if(c==='codeq')det=o.codigo;
 return{nome,det};
}
function irPara(c,id){
 fechar();
 if(c==='agenda'){const a=S.agenda.find(x=>x.id===id);if(a){calSel=a.data;calMes=null}ir('agenda')}
 else if(c==='reparos')ir('reparos','todos');
 else if(c==='aquisicoes')ir('aquisicoes','todas');
 else if(c==='estoque')ir('estoque','todos');
 else if(c==='codeq')ir('manual','__codeq');
 else ir(c);
}
function listaAlt(l,max,marcarNovas){
 return `<ul class="att">${l.slice(0,max).map(x=>{const d=descrAlt(x),novo=marcarNovas&&visitaAnterior&&x.o._em>visitaAnterior&&x.o._em<=inicioSessao;
  return `<li onclick="irPara('${x.c}','${x.o.id}')"><span class="tag ${novo?'red':'blu'}">${novo?'Novo':ROT_COL[x.c]}</span><div><b>${esc(d.nome)}</b>${d.det?`<small style="display:block">${esc(d.det)}</small>`:''}<small style="display:block;font-size:12px">${novo?esc(ROT_COL[x.c])+' · ':''}por ${esc(x.o._por||'?')} · ${dt(x.o._em)}</small></div></li>`}).join('')}</ul>`;
}
function painelNovidades(){
 if(!primeiraCarga)return'';
 const desde=new Date(Date.now()-7*864e5).toISOString(),l=alteracoes(desde);
 if(!l.length)return'';
 const novas=novidadesSessao.length;
 return `<div class="panel"><h2>🔔 Alterações de outras pessoas <span class="d">últimos 7 dias${novas?' · '+novas+' desde a sua última visita':''}</span></h2>
  ${listaAlt(l,6,true)}${l.length>6?`<details><summary>Ver todas (${l.length})</summary>${listaAlt(l.slice(6),200,true)}</details>`:''}</div>`;
}
function avisarAoVivo(c,snap){
 snap.docChanges().forEach(ch=>{
  if(ch.type==='removed')return;
  const v=ch.doc.data();
  if(v._em&&inicioSessao&&v._em>inicioSessao&&!ehMeu(v))filaAvisos.push({c,o:v});
 });
 if(!filaAvisos.length)return;
 clearTimeout(timerAviso);
 timerAviso=setTimeout(()=>{
  const f=filaAvisos;filaAvisos=[];
  const x=f[0],d=descrAlt(x);
  toast('🔔 '+(x.o._por||'Alguém')+' alterou '+ROT_COL[x.c].toLowerCase()+': '+d.nome+(f.length>1?' (+'+(f.length-1)+')':''));
 },400);
}
window.irPara=irPara;
// painel de novidades no topo do Painel
const _vPainel=vPainel;
window.vPainel=function(){return painelNovidades()+_vPainel()};
// novidades no resumo do dia
const _dialogoHoje=dialogoHoje;
window.dialogoHoje=function(){
 _dialogoHoje();
 if(!novidadesSessao.length)return;
 const b=document.getElementById('dlgb');
 b.insertAdjacentHTML('afterbegin',`<div class="full dhoje"><h3>🔔 Desde a sua última visita (${dt(visitaAnterior)})</h3>${listaAlt(novidadesSessao,8,false)}${novidadesSessao.length>8?`<p class="hint" style="margin:4px 0 0">+ ${novidadesSessao.length-8} outras — veja no Painel.</p>`:''}</div>`);
};

/* ---------- gravação: envia só o que mudou ---------- */
window.salvar=function(){
 if(!db||!primeiraCarga||!usuario)return;
 if(!podeEditar()){toast('Seu acesso é somente leitura.');return}
 const agora=new Date().toISOString(),quem=nomeUsuario();
 COLS.forEach(c=>{
  const vistos=new Set();
  S[c].forEach(o=>{
   if(!o.id)o.id=c.slice(0,2)+'-'+uid();
   vistos.add(o.id);
   const antes=enviado[c].get(o.id),k=chave(o);
   if(antes===k)return;
   if(c==='reparos'&&Array.isArray(o.historico)){
    let n=0;try{n=antes?(JSON.parse(antes).historico||[]).length:0}catch(e){}
    o.historico.forEach((h,i)=>{if(i>=n&&!h.por)h.por=quem});
   }
   o._por=quem;o._uid=usuario.uid;o._em=agora;
   enviado[c].set(o.id,chave(o));
   FB.setDoc(refDiv(c,o.id),limpar(o)).catch(erroGravar);
  });
  [...enviado[c].keys()].forEach(id=>{if(!vistos.has(id)){enviado[c].delete(id);FB.deleteDoc(refDiv(c,id)).catch(erroGravar)}});
 });
 const cf=JSON.stringify(cfgNuvem());
 if(cf!==enviadoCfg){enviadoCfg=cf;FB.setDoc(refDiv('meta','config'),cfgNuvem()).catch(erroGravar)}
 atualizarStatus();
};
function erroGravar(e){
 if(e&&e.code==='permission-denied')toast('Sem permissão para salvar. A alteração foi desfeita.');
 else console.warn(e);
}

/* ---------- status de sincronização ---------- */
function atualizarStatus(){
 const b=$('#stArq');if(!b)return;
 if(!usuario){b.textContent='';return}
 const p=COLS.some(c=>pend[c]);
 if(!navigator.onLine){b.className='starq pend';b.textContent=p?'📴 Sem internet · alterações guardadas no aparelho':'📴 Sem internet · dados do aparelho'}
 else if(p){b.className='starq pend';b.textContent='⏳ Enviando…'}
 else{b.className='starq ok';b.textContent='☁ Sincronizado'}
 b.title='Clique para detalhes';
}
window.statusArq=atualizarStatus;
window.salvarArquivo=function(){
 const p=COLS.some(c=>pend[c]);
 abrir('Sincronização',`<div class="full">
  <p><b>Usuário:</b> ${esc(nomeUsuario())} (${esc(usuario.email)}) · ${esc((PAPEIS[ehAdmin()?'admin':(perfil&&perfil.papel)]||'').split(' — ')[0])}</p>
  <p><b>Conexão:</b> ${navigator.onLine?'com internet':'sem internet'} · <b>Alterações aguardando envio:</b> ${p?'sim':'nenhuma'}</p>
  <p class="hint">Tudo o que você lança fica guardado neste aparelho na hora e é enviado à nuvem assim que houver internet. Os outros aparelhos recebem em seguida.${usandoMemoria?' <b>Atenção:</b> neste navegador o armazenamento offline não está disponível; não feche a página sem internet com alterações pendentes.':''}</p></div>`,null,{cancel:'Fechar'});
};

/* ---------- avisos no topo ---------- */
window.banners=function(){
 let h='';
 if(primeiraCarga&&ehAdmin()&&COLS.every(c=>!S[c].length)&&COLS.every(c=>doServidor[c]))
  h+=`<div class="banner amb"><div><b>O banco de dados está vazio.</b> Importe o arquivo dados-F44.json para trazer tudo o que você já tinha.</div><button class="btn sm pri" onclick="$('#arqDados').click()">📂 Importar dados-F44.json</button></div>`;
 if(!navigator.onLine)h+=`<div class="banner amb"><div><b>📴 Sem internet.</b> Você está vendo os dados guardados neste aparelho. O que lançar agora será enviado quando a conexão voltar.</div></div>`;
 if(usuario&&!podeEditar())h+=`<div class="banner" style="background:#e3f2fd;border:1px solid #90caf9"><div>Seu acesso é <b>somente consulta</b>.</div></div>`;
 const ub=lsGet('f44.ultimoBackup');
 if(ehAdmin()&&COLS.some(c=>S[c].length)&&(!ub||(Date.now()-new Date(ub))/864e5>=30))
  h+=`<div class="banner amb"><div><b>Cópia de segurança:</b> ${ub?'a última foi há '+Math.floor((Date.now()-new Date(ub))/864e5)+' dias':'ainda não há nenhuma'}. Guarde uma por mês, para o caso de algo ser apagado por engano.</div><button class="btn sm" onclick="backup()">Baixar cópia</button></div>`;
 return h;
};

/* ---------- ajustes ---------- */
window.vAjustes=function(){
 const pa=ehAdmin()?'admin':(perfil&&perfil.papel)||'leitor';
 let h=`<div class="set">
 <div class="panel"><h2>👤 Sua conta</h2>
  <p><b>${esc(nomeUsuario())}</b><br>${esc(usuario.email)}<br>${esc(PAPEIS[pa]||pa)}</p>
  ${ehAdmin()?`<label>Seu posto e nome (aparece nos andamentos)<input value="${esc(perfil&&perfil.nome||'')}" onchange="FB.updateDoc(FB.doc(db,'perfis',usuario.uid),{nome:this.value.trim()||'Administrador'}).then(()=>toast('Nome atualizado')).catch(()=>toast('Não foi possível salvar o nome'))"></label>`:''}
  <div class="acts"><button class="btn" onclick="trocarSenha()">Trocar senha</button><button class="btn" onclick="sair()">Sair</button></div>
 </div>`;
 if(podeEditar())h+=`<div class="panel"><h2>Identificação</h2>
  <label>Título<input value="${esc(S.config.titulo)}" onchange="S.config.titulo=this.value||'Fragata Independência';salvar();render()"></label>
  <label>Subtítulo<input value="${esc(S.config.subtitulo)}" onchange="S.config.subtitulo=this.value;salvar();render()"></label>
  <label style="display:flex;gap:8px;align-items:center;color:var(--txt)"><input type="checkbox" ${S.config.popupHoje!==false?'checked':''} onchange="S.config.popupHoje=this.checked;salvar()" style="margin:0"> Mostrar o resumo do dia ao abrir</label>
 </div>`;
 if(ehAdmin()){
  const lista=usuariosLista.slice().sort((a,b)=>String(a.nome||a.email).localeCompare(String(b.nome||b.email),'pt-BR'));
  h+=`<div class="panel" style="grid-column:1/-1"><h2>👥 Usuários<span class="sp"></span><button class="btn sm pri" onclick="novoUsuario()">+ Novo usuário</button></h2>
  <table class="mini" style="font-size:13.5px">${lista.map(u=>`<tr><td><b>${esc(u.nome||'')}</b><br><span style="color:var(--mut)">${esc(u.email||'')}</span></td>
   <td>${u.uid===usuario.uid?esc((PAPEIS[u.papel]||u.papel).split(' — ')[0])+' (você)':`<select onchange="mudarPapel('${u.uid}',this.value)" style="font-size:13px;padding:5px">${Object.keys(PAPEIS).map(k=>`<option value="${k}" ${u.papel===k?'selected':''}>${PAPEIS[k].split(' — ')[0]}</option>`).join('')}</select>`}</td>
   <td>${u.uid===usuario.uid?'':`<button class="btn sm ghost" style="color:var(--red)" onclick="removerAcesso('${u.uid}')">Remover acesso</button>`}</td></tr>`).join('')||'<tr><td>Nenhum usuário além de você.</td></tr>'}</table>
  <p class="hint" style="margin-top:10px">Leitor só consulta. Editor consulta e lança. Administrador também gerencia usuários.</p></div>`;
 }
 h+=`<div class="panel"><h2>📤 Exportar</h2>
  <p>Planilha com uma aba para cada parte, para mandar ao Chefe de Máquinas.</p>
  <div class="acts"><button class="btn pri" onclick="planilha('ods')">Planilha LibreOffice (.ods)</button><button class="btn" onclick="planilha('xlsx')">Excel (.xlsx)</button></div>
  ${ehAdmin()?`<p style="margin-top:12px">Cópia de segurança de tudo (arquivo .json). Guarde uma por mês.</p><div class="acts"><button class="btn" onclick="backup()">Baixar cópia (.json)</button></div>`:''}
 </div>
 <div class="panel"><h2>📱 Instalar como aplicativo</h2>
  <p><b>iPhone:</b> abra o endereço no Safari → botão Compartilhar → “Adicionar à Tela de Início”.</p>
  <p><b>Android:</b> no Chrome, menu ⋮ → “Instalar app” (ou “Adicionar à tela inicial”).</p>
  <p><b>Computador:</b> no Chrome ou Edge aparece um ícone de instalar na barra de endereço. No Firefox, salve o endereço nos favoritos.</p>
  <p class="hint">Depois do primeiro acesso com internet, o aplicativo abre e funciona sem conexão.</p>
 </div>`;
 if(ehAdmin())h+=`<div class="panel"><h2>📥 Importar</h2>
  <p>Substitui os dados da nuvem pelo conteúdo de um arquivo dados-F44.json ou de uma cópia de segurança.</p>
  <div class="acts"><button class="btn" onclick="$('#arqDados').click()">📂 Importar arquivo…</button></div>
 </div>
 <div class="panel"><h2>Zona de perigo</h2><p>Apaga todos os dados da nuvem, para todos os usuários. Baixe uma cópia antes.</p><button class="btn danger" onclick="apagarTudo()">Apagar todos os dados</button></div>`;
 return h+'</div>';
};
window.trocarSenha=async function(){
 try{await FB.sendPasswordResetEmail(auth,usuario.email);toast('Enviamos um link para '+usuario.email+' para criar a nova senha.')}
 catch(e){toast('Não foi possível enviar agora. Tente com internet.')}
};
function ouvirUsuarios(){
 unsubs.push(FB.onSnapshot(FB.collection(db,'perfis'),s=>{usuariosLista=s.docs.map(d=>Object.assign({uid:d.id},d.data()));if(tab==='ajustes')agendarRender()},()=>{}));
}
window.novoUsuario=function(){
 abrir('Novo usuário',`
  <label class="full"><span>Posto e nome *</span><input id="u_n" placeholder="Ex.: 2SG-EL Silva"></label>
  <label class="full"><span>E-mail *</span><input id="u_e" type="email" placeholder="email@exemplo.com"></label>
  <label><span>Acesso</span><select id="u_p">${Object.keys(PAPEIS).map(k=>`<option value="${k}" ${k==='editor'?'selected':''}>${PAPEIS[k]}</option>`).join('')}</select></label>
  <label><span>Senha provisória * (mín. 6)</span><input id="u_s" type="text" autocomplete="off"></label>
  <details class="full"><summary>O usuário já foi criado no console do Firebase?</summary><label style="margin-top:8px"><span>Cole o UID dele (Authentication → Usuários)</span><input id="u_u" autocomplete="off"></label></details>
  <p class="hint full" style="margin:0">Passe a senha provisória pessoalmente. No primeiro acesso, a pessoa pode criar a própria senha em ⚙ Ajustes → Trocar senha.</p>`,
 ()=>{
  const nome=$('#u_n').value.trim(),email=$('#u_e').value.trim().toLowerCase(),papel=$('#u_p').value,senha=$('#u_s').value,uidEx=$('#u_u').value.trim();
  if(!nome||!email){toast('Preencha nome e e-mail');return false}
  if(!uidEx&&senha.length<6){toast('A senha provisória precisa de pelo menos 6 caracteres');return false}
  if(!navigator.onLine){toast('Criar usuários exige internet');return false}
  const btn=document.querySelector('#dlga button[type=submit]');btn.disabled=true;btn.textContent='Criando…';
  (async()=>{
   try{
    let u=uidEx;
    if(!u){
     const app2=FB.initializeApp(CFG,'cadastro-'+Date.now());
     const a2=FB.initializeAuth(app2,{persistence:FB.inMemoryPersistence});
     const cr=await FB.createUserWithEmailAndPassword(a2,email,senha);u=cr.user.uid;
     await FB.signOut(a2);await FB.deleteApp(app2);
    }
    await FB.setDoc(FB.doc(db,'perfis',u),{email,nome,papel,criadoEm:new Date().toISOString(),criadoPor:nomeUsuario()});
    fechar();toast('Usuário criado: '+nome);
   }catch(e){
    btn.disabled=false;btn.textContent='Salvar';
    const m={'auth/email-already-in-use':'Esse e-mail já tem conta no Firebase. Abra “O usuário já foi criado no console?” e cole o UID dele.',
     'auth/invalid-email':'E-mail inválido.','auth/weak-password':'Senha fraca (mínimo 6 caracteres).',
     'auth/operation-not-allowed':'O login por e-mail e senha não está ativado no Firebase.','permission-denied':'Sem permissão (confira as regras do Firestore).'}[e.code];
    alert(m||('Não foi possível criar: '+(e.code||e.message)));
   }
  })();
  return false;
 },{ok:'Salvar'});
};
window.mudarPapel=function(u,p){FB.updateDoc(FB.doc(db,'perfis',u),{papel:p}).then(()=>toast('Acesso alterado')).catch(e=>toast('Não foi possível alterar ('+(e.code||'')+')'))};
window.removerAcesso=function(u){
 const x=usuariosLista.find(z=>z.uid===u);
 if(!confirm('Remover o acesso de '+(x&&(x.nome||x.email))+'? A pessoa não conseguirá mais ver os dados.'))return;
 FB.deleteDoc(FB.doc(db,'perfis',u)).then(()=>toast('Acesso removido')).catch(e=>toast('Não foi possível remover ('+(e.code||'')+')'));
};

/* ---------- cópia, importação e apagar ---------- */
window.backup=function(){
 const d=Object.assign({},S,{config:Object.assign({},S.config,{exportadoEm:new Date().toISOString(),exportadoPor:nomeUsuario()})});
 lsSet('f44.ultimoBackup',new Date().toISOString());
 baixar('backup-F44-'+hoje()+'.json',JSON.stringify(d,null,1),'application/json');
 renderMain();toast('Cópia salva na pasta de Downloads');
};
async function importarNuvem(f){
 if(!f)return;
 if(!ehAdmin()){toast('Só o administrador pode importar');return}
 if(!navigator.onLine){toast('Importar exige internet');return}
 let d;
 try{d=JSON.parse(await f.text());if(!d||!Array.isArray(d.reparos))throw new Error('o arquivo não parece ser do controle da F44')}
 catch(e){alert('Não foi possível ler o arquivo: '+e.message);return}
 d=normalizar(d);aplicarPatches(d);
 const existentes=COLS.reduce((n,c)=>n+S[c].length,0);
 if(existentes&&!confirm('A nuvem já tem '+existentes+' registros. Substituir TUDO pelo conteúdo do arquivo?\n\nIsso vale para todos os usuários.'))return;
 const ops=[];
 COLS.forEach(c=>{
  const ids=new Set(d[c].map(o=>o.id));
  S[c].forEach(o=>{if(!ids.has(o.id))ops.push(b=>b.delete(refDiv(c,o.id)))});
  d[c].forEach(o=>{if(!o.id)o.id=c.slice(0,2)+'-'+uid();const x=limpar(o);ops.push(b=>b.set(refDiv(c,x.id),x))});
 });
 const cfg={titulo:d.config.titulo||'Fragata Independência',subtitulo:d.config.subtitulo||'',popupHoje:d.config.popupHoje!==false,patches:d.config.patches||[]};
 ops.push(b=>b.set(refDiv('meta','config'),cfg));
 toast('Importando '+ops.length+' registros…');
 try{
  for(let i=0;i<ops.length;i+=400){const b=FB.writeBatch(db);ops.slice(i,i+400).forEach(f=>f(b));await b.commit()}
  toast('Importação concluída');
 }catch(e){alert('A importação parou no meio: '+(e.code||e.message)+'. Tente de novo com internet estável.')}
}
window.abrirArquivo=importarNuvem;
window.restaurar=importarNuvem;
window.apagarTudo=async function(){
 if(!ehAdmin())return;
 if(!confirm('Apagar TODOS os dados da nuvem, para todos os usuários?'))return;
 if(prompt('Para confirmar, digite APAGAR')!=='APAGAR')return;
 const ops=[];COLS.forEach(c=>S[c].forEach(o=>ops.push(b=>b.delete(refDiv(c,o.id)))));
 try{for(let i=0;i<ops.length;i+=400){const b=FB.writeBatch(db);ops.slice(i,i+400).forEach(f=>f(b));await b.commit()}toast('Dados apagados')}
 catch(e){alert('Não foi possível apagar tudo: '+(e.code||e.message))}
};
window.dialogoAbrir=function(){};

/* ---------- somente leitura: bloqueia ações de edição ---------- */
['editar','andamento','mov','avancar','concluirEv','mudarSit','delMov','excluir'].forEach(n=>{
 const f=window[n];
 window[n]=function(){if(!podeEditar()){toast('Seu acesso é somente consulta.');return false}return f.apply(this,arguments)};
});

/* ---------- aplicativo instalável e offline ---------- */
if('serviceWorker' in navigator&&location.protocol==='https:')navigator.serviceWorker.register('sw.js').catch(()=>{});

iniciarNuvem();
