/* =====================================================================
   Pedidos de serviço, compartimentos (inspeções) e militares (aniversários
   e ausências). Carregado entre o index.html e o nuvem.js.
   Coleções novas no banco: pedidos, compartimentos, discrepancias,
   militares, ausencias. Não há dados reais neste arquivo.
   ===================================================================== */
window.DV=(()=>{
'use strict';
const NOVAS=['pedidos','compartimentos','discrepancias','militares','ausencias'];
const PS_SIT=['Em delineamento','Aguardando recurso','Recurso indicado','Satisfeito','Cancelado'];
const PS_ETAPAS=PS_SIT.slice(0,4);
const PS_COR={'Em delineamento':'#00ccff','Aguardando recurso':'#1b75bc','Recurso indicado':'#89c765','Satisfeito':'#00a65d','Cancelado':'#ff6666'}; // cores da legenda da planilha original
const PS_LEG={'Em delineamento':'EM DELINEAMENTO','Aguardando recurso':'AGU RECURSO','Recurso indicado':'RECURSO INDICADO','Satisfeito':'PS SATISFEITO','Cancelado':'PS CANCELADO'};
const DISC_ST=['Pendente','Em andamento','Prontificada'];
const MOTIVOS=['Férias','Paternidade','Luto','Licença particular','Curso','Destaque','Dispensa médica','Outro'];
const LIC='Licença particular',LIC_ST=['Solicitada','Autorizada','Não autorizada'];
const COR_MOT={'Férias':'#1565c0','Paternidade':'#00838f','Luto':'#455a64',[LIC]:'#c77c02','Curso':'#2e7d32','Destaque':'#6a1b9a','Dispensa médica':'#c62828','Outro':'#78909c'};
const POSTOS=['CF','CC','CT','1T','2T','GM','SO','1SG','2SG','3SG','CB','MN'];
const FERIAS_DIAS=30,FERIAS_LIMITE='-11-30';
const pode=()=>{try{if(!podeEditar()){toast('Seu acesso é somente consulta.');return false}}catch(e){}return true};
const quem=()=>{try{return nomeUsuario()}catch(e){return''}};
const plural=(n,s,p)=>n+' '+(n===1?s:p);
const reais=v=>vazioN(v)?'':Number(v).toLocaleString('pt-BR',{style:'currency',currency:'BRL'}).replace(/\u00a0/g,' ');
const cmpTxt=(a,b)=>String(a||'').localeCompare(String(b||''),'pt-BR',{numeric:true});

/* ---------- base: novas coleções convivem com dados e cópias antigas ---------- */
const _vazio=window.vazio,_normalizar=window.normalizar;
let ligado=false;
window.vazio=function(){ligarNuvem();const v=_vazio();NOVAS.forEach(c=>v[c]=[]);return v};
window.normalizar=function(d){
 // cópia de segurança antiga (sem estas partes) não apaga o que já existe na nuvem
 const falta=NOVAS.filter(c=>!Array.isArray(d[c])),s=_normalizar(d);
 falta.forEach(c=>s[c]=(S&&S[c]||[]).slice());return s;
};
// chamado pelo próprio nuvem.js ao iniciar (vazio() é a primeira coisa que ele faz), antes de ouvir o banco
function ligarNuvem(){
 if(ligado)return;
 try{NOVAS.forEach(c=>{if(!COLS.includes(c))COLS.push(c);if(!enviado[c])enviado[c]=new Map()})}catch(e){return}
 ligado=true;
 Object.assign(ROT_COL,{pedidos:'Pedido de serviço',compartimentos:'Compartimento',discrepancias:'Discrepância',militares:'Militar',ausencias:'Ausência'});
 const _descr=window.descrAlt,_irPara=window.irPara;
 window.descrAlt=function(x){
  const o=x.o;
  if(x.c==='pedidos')return{nome:'PS '+o.numero,det:o.servico+' · '+o.situacao};
  if(x.c==='compartimentos')return{nome:o.nome,det:nomeMilId(o.responsavelId)&&'Responsável: '+nomeMilId(o.responsavelId)};
  if(x.c==='discrepancias')return{nome:nomeComp(o.compartimentoId),det:o.descricao+' · '+o.status};
  if(x.c==='militares')return{nome:nomeMil(o),det:''};
  if(x.c==='ausencias')return{nome:nomeMilId(o.militarId)||'Ausência',det:motivo(o)+' · '+brc(o.inicio)+' a '+brc(o.fim)};
  return _descr(x);
 };
 window.irPara=function(c,id){
  if(!NOVAS.includes(c))return _irPara(c,id);
  fechar();
  if(c==='pedidos')ir('pedidos','todos');
  else if(c==='militares')ir('militares','lista');
  else if(c==='ausencias')ir('militares','ausencias');
  else ir('compartimentos','todos');
 };
}

/* ---------- militares: utilitários ---------- */
const mil=id=>S.militares.find(m=>m.id===id);
const embarcado=m=>m.situacao!=='Desembarcado';
const nomeMil=m=>m?[[m.posto,m.especialidade].filter(Boolean).join('-'),m.nome].filter(Boolean).join(' '):'';
const nomeMilId=id=>nomeMil(mil(id));
const ordPosto=p=>{const i=POSTOS.indexOf(String(p||'').toUpperCase().replace(/[^A-Z0-9]/g,''));return i<0?99:i};
const ordMil=(a,b)=>ordPosto(a.posto)-ordPosto(b.posto)||cmpTxt(a.nome,b.nome);
const ativos=()=>S.militares.filter(embarcado).sort(ordMil);
const foneZap=t=>{let d=String(t||'').replace(/\D/g,'').replace(/^0+/,'');if(d.length===10||d.length===11)d='55'+d;return d.length>=12?d:''};
const nascTxt=n=>!n?'':n.length===5?n.slice(3)+'/'+n.slice(0,2):br(n);
function lerNasc(t){ // dd/mm ou dd/mm/aaaa → MM-DD ou AAAA-MM-DD; null se inválida
 t=String(t||'').trim();if(!t)return'';
 let m=t.match(/^(\d{4})-(\d{2})-(\d{2})/);if(m)t=m[3]+'/'+m[2]+'/'+m[1];
 m=t.match(/^(\d{1,2})[\/.\-](\d{1,2})(?:[\/.\-](\d{2}|\d{4}))?$/);if(!m)return null;
 const d=+m[1],me=+m[2];let y=m[3];
 if(y&&y.length===2)y=(+y>new Date().getFullYear()%100?'19':'20')+y;
 const x=new Date(y?+y:2000,me-1,d,12);if(x.getMonth()!==me-1||x.getDate()!==d)return null;
 return(y?y+'-':'')+String(me).padStart(2,'0')+'-'+String(d).padStart(2,'0');
}
function fazAnos(m,iso){ // 29/02 é lembrado em 28/02 nos anos não bissextos
 if(!m.nascimento)return false;
 const md=m.nascimento.slice(-5),y=+iso.slice(0,4),bis=new Date(y,1,29).getMonth()===1;
 return iso.slice(5)===(md==='02-29'&&!bis?'02-28':md);
}
const idade=(m,iso)=>m.nascimento&&m.nascimento.length===10?+iso.slice(0,4)-+m.nascimento.slice(0,4):null;
const anivEm=iso=>ativos().filter(m=>fazAnos(m,iso));
function proxAniv(n){const l=[];for(let i=0;i<=n;i++){const d=desloc(i);anivEm(d).forEach(m=>l.push({d,m,i}))}return l}

/* ---------- ausências: utilitários ---------- */
const motivo=a=>a.motivo==='Outro'&&a.motivoOutro?a.motivoOutro:a.motivo;
const vale=a=>a.motivo!==LIC||(a.situacao||'Autorizada')==='Autorizada';
const nDias=a=>dd(a.inicio,a.fim)+1;
const cruza=(a,i,f)=>a.inicio<=f&&i<=a.fim;
const ausentesEm=iso=>S.ausencias.filter(a=>vale(a)&&a.inicio<=iso&&iso<=a.fim&&mil(a.militarId)&&embarcado(mil(a.militarId))).sort((a,b)=>ordMil(mil(a.militarId),mil(b.militarId)));
// nos textos que saem do app, motivos pessoais viram só "ausente"
let discreto=false,semNiver=false;
const motivoPub=a=>discreto&&!['Férias','Curso','Destaque'].includes(a.motivo)?'ausente':motivo(a);
const periodo=a=>a.inicio===a.fim?brc(a.inicio):brc(a.inicio)+' a '+brc(a.fim);
const cicloDe=iso=>+iso.slice(0,4)+(iso.slice(4)>FERIAS_LIMITE?1:0); // férias a partir de 1º/12 contam para o ano seguinte
const anoFerias=a=>Number(a.exercicio)||cicloDe(a.inicio);
function ferias(militarId,ano,exceto){
 const H=hoje(),lim=ano+FERIAS_LIMITE,l=S.ausencias.filter(a=>a.militarId===militarId&&a.motivo==='Férias'&&a.id!==exceto&&anoFerias(a)===ano).sort((a,b)=>a.inicio.localeCompare(b.inicio));
 let total=0,gozados=0,fora=0;
 l.forEach(a=>{total+=nDias(a);if(a.inicio<=H)gozados+=dd(a.inicio,a.fim<H?a.fim:H)+1;if(a.fim>lim)fora+=dd(a.inicio>lim?a.inicio:desloc(1,lim),a.fim)+1});
 const noPrazo=total-fora;
 return{l,total,gozados,fora,noPrazo,falta:Math.max(0,FERIAS_DIAS-noPrazo),excede:Math.max(0,total-FERIAS_DIAS)};
}
function licencas(militarId,exceto){
 const de=desloc(-365),t=S.ausencias.filter(a=>a.militarId===militarId&&a.motivo===LIC&&a.id!==exceto).sort((a,b)=>b.inicio.localeCompare(a.inicio));
 const u=t.filter(a=>a.inicio>=de),aut=u.filter(vale);
 return{todas:t,pedidos:u.length,aut:aut.length,neg:u.filter(a=>a.situacao==='Não autorizada').length,dias:aut.reduce((n,a)=>n+nDias(a),0),ultima:t.find(vale)||null};
}
function mediaLic(){const l=ativos();if(!l.length)return{ped:0,dias:0};const x=l.map(m=>licencas(m.id));return{ped:x.reduce((n,k)=>n+k.pedidos,0)/l.length,dias:x.reduce((n,k)=>n+k.dias,0)/l.length}}
const aDecidir=()=>S.ausencias.filter(a=>a.motivo===LIC&&a.situacao==='Solicitada'&&mil(a.militarId)).sort((a,b)=>a.inicio.localeCompare(b.inicio));

/* ---------- compartimentos: utilitários ---------- */
const comp=id=>S.compartimentos.find(c=>c.id===id);
const nomeComp=id=>(comp(id)||{}).nome||'Compartimento excluído';
const pendD=d=>d.status!=='Prontificada';
const vencD=d=>pendD(d)&&d.prazo&&d.prazo<hoje();
const ordDisc=(a,b)=>(a.prazo||'9').localeCompare(b.prazo||'9')||(PO[a.prioridade]??1)-(PO[b.prioridade]??1);
const discDe=id=>S.discrepancias.filter(d=>d.compartimentoId===id&&pendD(d)).sort(ordDisc);
const ordConves=c=>{const s=String(c||'');if(/principal/i.test(s))return 1;const m=s.match(/\d+/);if(!m)return 50;return m[0].length>1&&m[0][0]==='0'?1-Number(m[0]):Number(m[0])};
const ordComp=(a,b)=>ordConves(a.conves)-ordConves(b.conves)||cmpTxt(a.nome,b.nome);

/* ---------- formulários ---------- */
Object.assign(filtro,{pedidos:'andamento',compartimentos:'todos',militares:'lista'});
SCHEMA.pedidos={nome:'pedido de serviço',campos:[
 {k:'numero',l:'PPSS (nº do pedido)',req:1},
 {k:'situacao',l:'Situação',t:'sel',o:PS_SIT,def:PS_SIT[0]},
 {k:'servico',l:'Serviço',t:'area',req:1},
 {k:'omps',l:'OMPS',dl:'omps'},
 {k:'orcamento',l:'Orçamento (R$)',t:'num'},
 {k:'msgPricol',l:'MSG PRICOL'},
 {k:'aprov',l:'APROV/REP'},
 {k:'msgOrcamento',l:'MSG Orçamento'},
 {k:'indicacao',l:'Indicação de REC'},
 {k:'empenho',l:'Empenho'},
 {k:'satisfeito',l:'Satisfeito (MSG)'},
 {k:'reparoId',l:'Ligado ao reparo',t:'rep'},
 {k:'txtOrcamento',l:'Texto da MSG de orçamento',t:'area'},
 {k:'txtIndicacao',l:'Texto da MSG de indicação de recurso',t:'area'},
 {k:'obs',l:'Observações',t:'area'}]};
SCHEMA.compartimentos={nome:'compartimento',campos:[
 {k:'nome',l:'Compartimento',req:1,full:1},
 {k:'conves',l:'Convés',dl:'conves'},
 {k:'responsavelId',l:'Responsável',t:'mil'},
 {k:'ultimaInspecao',l:'Última inspeção',t:'date'},
 {k:'obs',l:'Observações',t:'area'}]};
SCHEMA.discrepancias={nome:'discrepância',fem:1,campos:[
 {k:'compartimentoId',l:'Compartimento',t:'comp',req:1,full:1},
 {k:'descricao',l:'Discrepância observada',t:'area',req:1},
 {k:'providencia',l:'O que deve ser feito',t:'area'},
 {k:'prazo',l:'Prazo de prontificação',t:'date',req:1,def:()=>desloc(7)},
 {k:'prioridade',l:'Prioridade',t:'sel',o:PRIOR,def:'Média'},
 {k:'dataInspecao',l:'Data da inspeção',t:'date',def:()=>hoje()},
 {k:'status',l:'Situação',t:'sel',o:DISC_ST,def:DISC_ST[0]}]};
SCHEMA.militares={nome:'militar',campos:[
 {k:'nome',l:'Nome de guerra',req:1},
 {k:'posto',l:'Posto / graduação',dl:'postos'},
 {k:'especialidade',l:'Especialidade'},
 {k:'nascimento',l:'Aniversário (dd/mm ou dd/mm/aaaa)',t:'nasc'},
 {k:'nomeCompleto',l:'Nome completo',full:1},
 {k:'telefone',l:'WhatsApp (com DDD)',t:'tel'},
 {k:'email',l:'E-mail',t:'email'},
 {k:'funcao',l:'Função / incumbência'},
 {k:'nip',l:'NIP'},
 {k:'embarque',l:'Data de embarque',t:'date'},
 {k:'situacao',l:'Situação',t:'sel',o:['Embarcado','Desembarcado'],def:'Embarcado'},
 {k:'emergencia',l:'Contato de emergência',full:1},
 {k:'obs',l:'Observações',t:'area'}]};
const DLS={omps:()=>S.pedidos.map(p=>p.omps),conves:()=>S.compartimentos.map(c=>c.conves),postos:()=>POSTOS};
const opcMil=(v,vaz)=>`<option value="">${vaz||'— sem responsável —'}</option>`+S.militares.filter(m=>embarcado(m)||m.id===v).sort(ordMil).map(m=>`<option value="${esc(m.id)}" ${m.id===v?'selected':''}>${esc(nomeMil(m))}</option>`).join('');
EXT.campo=(c,id,v)=>{
 if(c.t==='mil')return`<select id="${id}">${opcMil(v)}</select>`;
 if(c.t==='comp')return`<select id="${id}"><option value="">— escolha —</option>${S.compartimentos.slice().sort(ordComp).map(x=>`<option value="${esc(x.id)}" ${x.id===v?'selected':''}>${esc(x.nome)}</option>`).join('')}</select>`;
 if(c.t==='nasc')return`<input id="${id}" value="${esc(nascTxt(v))}" placeholder="Ex.: 15/08/1998" autocomplete="off">`;
 if(c.t==='tel'||c.t==='email')return`<input id="${id}" type="${c.t}" value="${esc(v)}" autocomplete="off">`;
 if(DLS[c.dl])return`<input id="${id}" value="${esc(v)}" list="dx-${c.dl}" autocomplete="off"><datalist id="dx-${c.dl}">${[...new Set(DLS[c.dl]().filter(Boolean))].map(x=>`<option value="${esc(x)}">`).join('')}</datalist>`;
 return'';
};
const gravar=(col,pre,v,obj,novo)=>{if(novo){v.id=pre+uid();S[col].push(v);return v}return Object.assign(obj,v)};
EXT.salvar.pedidos=(v,obj,novo)=>{
 if(S.pedidos.some(p=>p!==obj&&norm(p.numero)===norm(v.numero))){toast('Já existe o pedido '+v.numero);return false}
 const ant=obj.situacao,o=gravar('pedidos','ps-',v,obj,novo);
 if(novo)o.historico=[{data:hoje(),texto:'Pedido registrado',por:quem()}];
 else if(ant!==o.situacao)(o.historico=o.historico||[]).push({data:hoje(),texto:'[Situação: '+ant+' → '+o.situacao+']',por:quem()});
 delete o.conferir;
};
EXT.salvar.compartimentos=(v,obj,novo)=>{gravar('compartimentos','cp-',v,obj,novo)};
EXT.salvar.discrepancias=(v,obj,novo)=>{
 const o=gravar('discrepancias','di-',v,obj,novo);
 if(pendD(o))o.concluidaEm='';else if(!o.concluidaEm)o.concluidaEm=hoje();
 const c=comp(o.compartimentoId);
 if(c&&o.dataInspecao&&o.dataInspecao>(c.ultimaInspecao||''))c.ultimaInspecao=o.dataInspecao;
};
EXT.salvar.militares=(v,obj,novo)=>{
 const n=lerNasc(v.nascimento);
 if(n===null){toast('Aniversário inválido. Use dd/mm ou dd/mm/aaaa');$('#f_nascimento').focus();return false}
 v.nascimento=n;gravar('militares','mi-',v,obj,novo);
};
const _excluir=window.excluir;
window.excluir=function(col,id){
 if(!NOVAS.includes(col))return _excluir(col,id);
 const o=S[col].find(x=>x.id===id);if(!o)return;
 let nome=o.nome,mais='';
 if(col==='pedidos')nome='PS '+o.numero+' — '+o.servico;
 if(col==='discrepancias')nome=o.descricao;
 if(col==='ausencias')nome=nomeMilId(o.militarId)+' — '+motivo(o)+' '+periodo(o);
 if(col==='compartimentos'){const n=S.discrepancias.filter(d=>d.compartimentoId===id).length;if(n)mais='\n\nIsso também apaga '+plural(n,'discrepância registrada','discrepâncias registradas')+' nele.'}
 if(col==='militares'){nome=nomeMil(o);const n=S.ausencias.filter(a=>a.militarId===id).length;mais='\n\nIsso também apaga '+plural(n,'ausência dele','ausências dele')+' e o tira dos compartimentos. Se ele só desembarcou, prefira Editar → Situação: Desembarcado.'}
 if(!confirm('Excluir “'+nome+'”? Não dá para desfazer.'+mais))return false;
 S[col]=S[col].filter(x=>x.id!==id);
 if(col==='compartimentos')S.discrepancias=S.discrepancias.filter(d=>d.compartimentoId!==id);
 if(col==='militares'){S.ausencias=S.ausencias.filter(a=>a.militarId!==id);S.compartimentos.forEach(c=>{if(c.responsavelId===id)c.responsavelId=''})}
 salvar();render();toast('Excluído');
};

/* ---------- navegação, painel e agenda ---------- */
const emAnd=p=>!['Satisfeito','Cancelado'].includes(p.situacao);
EXT.nav=nav=>{
 const pos=k=>nav.findIndex(x=>x[0]===k)+1,pd=S.discrepancias.filter(pendD);
 nav.splice(pos('aquisicoes'),0,['pedidos','Pedidos de serviço',S.pedidos.filter(emAnd).length]);
 nav.splice(pos('equipamentos'),0,['compartimentos','Compartimentos',pd.length,pd.some(vencD)?1:0],['militares','Militares',aDecidir().length,1]);
};
const liAus=(a,fim)=>`<li><i style="width:9px;height:9px;border-radius:50%;background:${COR_MOT[a.motivo]||'#78909c'};flex:none"></i><b>${esc(nomeMilId(a.militarId))}</b><small>${esc(motivo(a))} · ${fim?'até '+brc(a.fim):periodo(a)}</small></li>`;
const blocoAus=(l,t)=>`<h2 style="margin:14px 0 0">👤 ${t} <span class="d">${l.length}</span></h2>`+(l.length?`<ul class="aus">${l.map(a=>liAus(a,1)).join('')}</ul>`:'<p class="hint" style="margin:4px 0 0">Ninguém ausente.</p>');
EXT.painelHoje=()=>S.militares.length?blocoAus(ausentesEm(hoje()),'Ausentes hoje'):'';
EXT.painelDia=iso=>S.militares.length?blocoAus(ausentesEm(iso),'Ausentes neste dia')+`<div class="acts ed" style="margin-top:8px"><button class="btn sm" onclick="DV.ausencia(null,{inicio:'${iso}',fim:'${iso}'})">+ Ausência neste dia</button></div>`:'';
EXT.celDia=iso=>{const l=ausentesEm(iso);return l.length?`<small class="ausn" title="${esc(l.map(a=>nomeMilId(a.militarId)+' — '+motivo(a)).join('\n'))}">👤 ${l.length}</small>`:''};
EXT.legenda='<span><i style="background:#ad1457"></i>Aniversário</span><span>👤 Militares ausentes</span>';
EXT.kpis=kpi=>{
 const an=S.pedidos.filter(emAnd),rec=an.filter(p=>p.situacao==='Aguardando recurso').length,pd=S.discrepancias.filter(pendD),v=pd.filter(vencD).length,au=ausentesEm(hoje()).length,px=proxAniv(365)[0];
 return kpi(an.length,'Pedidos de serviço em andamento',rec+' aguardando recurso','',"ir('pedidos','andamento')")+
  kpi(pd.length,'Discrepâncias pendentes',v?plural(v,'vencida','vencidas'):'nenhuma vencida',v?'k-red':'k-grn',"ir('compartimentos','pendentes')")+
  kpi(au,'Militares ausentes hoje','de '+ativos().length+' na divisão','k-pur',"ir('militares','ausencias')")+
  kpi(px?brc(px.d):'—','Próximo aniversário',px?esc(nomeMil(px.m)):'nenhuma data cadastrada','k-amb',"ir('militares','lista')");
};
EXT.atencao=()=>{
 const an=cicloDe(hoje()),l=[];
 aDecidir().forEach(a=>l.push({c:'amb',tag:'Licença',t:nomeMilId(a.militarId)+' pediu licença',s:periodo(a)+' · '+plural(nDias(a),'dia','dias')+' · aguardando a sua decisão',go:"ir('militares','licencas')"}));
 S.discrepancias.filter(vencD).sort(ordDisc).forEach(d=>l.push({c:'red',tag:'Vencida',t:nomeComp(d.compartimentoId)+': '+d.descricao,s:'Prazo era '+br(d.prazo)+(nomeMilId((comp(d.compartimentoId)||{}).responsavelId)?' · '+nomeMilId(comp(d.compartimentoId).responsavelId):''),go:"ir('compartimentos','vencidas')"}));
 if(dias(an+FERIAS_LIMITE)<=120){const f=ativos().filter(m=>ferias(m.id,an).falta);if(f.length)l.push({c:'amb',tag:'Férias',t:plural(f.length,'militar ainda não fecha','militares ainda não fecham')+' 30 dias de férias',s:'Limite 30/11/'+an,go:"ir('militares','ferias')"})}
 return l;
};
const _eventosDia=window.eventosDia,_proximos=window.proximos,_resumo=window.resumoTexto,_ficha=window.ficha,_dialogo=window.dialogoHoje;
window.eventosDia=function(iso){
 const a=(semNiver?[]:anivEm(iso)).map(m=>({k:'niver',id:m.id,hora:'',titulo:'🎂 Aniversário: '+nomeMil(m),tipo:'Aniversário',cor:'#ad1457',sit:'Previsto',obs:!discreto&&idade(m,iso)?idade(m,iso)+' anos':''}));
 const p=S.discrepancias.filter(d=>pendD(d)&&d.prazo===iso).map(d=>({k:'disc',id:d.id,hora:'',titulo:nomeComp(d.compartimentoId)+': '+d.descricao,tipo:'Prazo de discrepância',cor:COR_AG['Prazo'],sit:'Previsto',obs:nomeMilId((comp(d.compartimentoId)||{}).responsavelId)}));
 return[...a,..._eventosDia(iso).concat(p).sort((x,y)=>(x.sit!=='Previsto')-(y.sit!=='Previsto')||(x.hora||'99').localeCompare(y.hora||'99'))];
};
window.proximos=function(n,de){
 const l=_proximos(n,de),i=desloc(de),f=desloc(n);
 S.ausencias.forEach(a=>{const m=mil(a.militarId);if(m&&embarcado(m)&&vale(a)&&a.inicio>=i&&a.inicio<=f)l.push({d:a.inicio,e:{k:'aus',hora:'',titulo:nomeMil(m)+' — '+motivoPub(a),tipo:'Ausência',cor:COR_MOT[a.motivo]||'#78909c',sit:'Previsto',span:a.fim>a.inicio?{ini:a.inicio,fim:a.fim}:null}})});
 return l.sort((a,b)=>a.d.localeCompare(b.d));
};
window.resumoTexto=function(x){
 discreto=true;
 try{
  let t=_resumo(x);const au=ausentesEm(hoje()),an=S.pedidos.filter(emAnd),pd=S.discrepancias.filter(pendD),v=pd.filter(vencD).length,L=[];
  if(S.militares.length)t=t.replace('\n\n*🗓️ PRÓXIMOS',()=>'\n\n*👤 AUSENTES HOJE ('+au.length+')*\n'+(au.length?au.map(a=>'• '+nomeMilId(a.militarId)+' — '+motivoPub(a)+' até '+brc(a.fim)).join('\n'):'Ninguém.')+'\n\n*🗓️ PRÓXIMOS');
  if(an.length)L.push('','*🧾 PEDIDOS DE SERVIÇO EM ANDAMENTO ('+an.length+')*',...PS_SIT.slice(0,3).map(s=>[s,an.filter(p=>p.situacao===s).length]).filter(k=>k[1]).map(k=>'• '+k[0]+': '+k[1]));
  if(pd.length)L.push('','*🔎 DISCREPÂNCIAS PENDENTES: '+pd.length+'*'+(v?' ('+plural(v,'vencida','vencidas')+')':''));
  return t+(L.length?'\n'+L.join('\n'):'');
 }finally{discreto=false}
};
window.ficha=function(m){discreto=true;try{return _ficha(m)}finally{discreto=false}};
window.dialogoHoje=function(){
 semNiver=true;try{_dialogo()}finally{semNiver=false} // o aniversário tem destaque próprio logo abaixo
 if(!S.militares.length)return;
 const b=document.querySelector('#dlgb .dhoje');if(!b)return;
 const H=hoje(),n=anivEm(H),px=proxAniv(7).filter(x=>x.i>0),au=ausentesEm(H);let h='';
 if(n.length)h+=`<div class="banner" style="background:#fce4ec;border:1px solid #f48fb1;margin:0 0 12px"><div>🎂 <b>Hoje é aniversário de ${n.map(m=>esc(nomeMil(m))+(idade(m,H)?' ('+idade(m,H)+' anos)':'')).join(', ')}.</b></div></div>`;
 if(px.length)h+=`<h3>🎂 Aniversários nos próximos 7 dias</h3><ul class="aus">${px.map(x=>`<li><b>${brc(x.d)}</b> ${esc(nomeMil(x.m))} <small>${x.i===1?'amanhã':sem(x.d)}</small></li>`).join('')}</ul>`;
 h+=`<h3>👤 Ausentes hoje (${au.length})</h3>${au.length?`<ul class="aus">${au.map(a=>liAus(a,1)).join('')}</ul>`:'<p class="vaz">Ninguém ausente.</p>'}`;
 b.insertAdjacentHTML('afterbegin',h);
};
EXT.busca=()=>{
 const f=(c,x)=>S[c].filter(o=>!q||(txtObj(o)+' '+norm(x?x(o):'')).includes(norm(q)));
 const p=f('pedidos'),c=f('compartimentos',o=>nomeMilId(o.responsavelId)+' '+discDe(o.id).map(d=>d.descricao).join(' ')),m=f('militares',nomeMil);
 return(p.length?`<div class="sec">Pedidos de serviço (${p.length})</div><div class="cards">${p.map(cardPS).join('')}</div>`:'')+
  (c.length?`<div class="sec">Compartimentos (${c.length})</div><div class="cards">${c.map(cardComp).join('')}</div>`:'')+
  (m.length?`<div class="sec">Militares (${m.length})</div><div class="cards">${m.map(cardMil).join('')}</div>`:'');
};

/* ---------- aba: pedidos de serviço ---------- */
const chavePS=p=>{const m=String(p.numero||'').match(/^\s*([\d.]+)\s*\/\s*(\d+)/);if(!m)return[9999,1e9];const y=+m[2];return[y<100?2000+y:y,parseFloat(m[1])]};
const ordPS=(a,b)=>{const x=chavePS(a),y=chavePS(b);return x[0]-y[0]||x[1]-y[1]||cmpTxt(a.numero,b.numero)};
EXT.vistas.pedidos=()=>{
 const all=S.pedidos.filter(bate),defs=[['andamento','Em andamento',emAnd],...PS_SIT.map(s=>[s,s,p=>p.situacao===s]),['todos','Todos',()=>true]];
 const l=all.filter((defs.find(d=>d[0]===filtro.pedidos)||defs[0])[2]).sort(ordPS),soma=l.reduce((n,p)=>n+(Number(p.orcamento)||0),0),conf=S.pedidos.filter(p=>p.conferir).length;
 return`<div class="bar">${chips('pedidos',defs,all)}<span class="sp"></span><button class="btn pri ed" onclick="editar('pedidos')">+ Novo pedido</button></div>
 <div class="bar"><span class="hint" style="margin:0">${plural(l.length,'pedido','pedidos')} neste filtro${soma?' · orçamentos somam <b>'+reais(soma)+'</b>':''}</span><span class="sp"></span>
 ${S.pedidos.length?`<button class="btn" onclick="DV.odsPedidos()">📊 Extrair planilha (.ods)</button>`:''}<button class="btn ed" onclick="DV.importar('pedidos')">📥 Importar planilha</button></div>
 ${conf?`<div class="banner amb ed"><div><b>${plural(conf,'pedido','pedidos')} com situação a conferir.</b> A planilha não trazia a cor da legenda, então a situação foi deduzida pelas colunas preenchidas. Use “Atualizar” para corrigir ou confirmar.</div><button class="btn sm" onclick="DV.confirmarTodos()">Está tudo certo</button></div>`:''}`+
 (l.length?`<div class="cards">${l.map(cardPS).join('')}</div>`:vazioMsg(S.pedidos.length?'Nenhum pedido neste filtro.':'Nenhum pedido de serviço ainda.<br>Traga a sua planilha de controle ou cadastre o primeiro.',S.pedidos.length?'':`<button class="btn pri ed" onclick="DV.importar('pedidos')">📥 Importar a planilha</button>`));
};
function cardPS(p){
 const i=PS_ETAPAS.indexOf(p.situacao),h=p.historico||[],u=h.length>1?h[h.length-1]:null,r=S.reparos.find(x=>x.id===p.reparoId);
 const kv=[['MSG PRICOL',p.msgPricol],['APROV/REP',p.aprov],['MSG Orçamento',p.msgOrcamento],['Indicação de REC',p.indicacao],['Empenho',p.empenho],['Satisfeito',p.satisfeito]].filter(x=>x[1]);
 const txt=[['Texto da MSG de orçamento',p.txtOrcamento],['Texto da indicação de recurso',p.txtIndicacao]].filter(x=>x[1]);
 return`<article class="card ps ${emAnd(p)?'':'done'}" style="--c:${PS_COR[p.situacao]||'#78909c'}">
  <div class="ch"><div><h3>PS ${esc(p.numero)}</h3><div class="sub">${[p.omps,reais(p.orcamento)].filter(Boolean).map(esc).join(' · ')}</div></div><span>${st(p.situacao)}</span></div>
  <p>${esc(p.servico)}</p>
  ${i<0?'':`<div class="steps">${['Delineam.','Agu. recurso','Rec. indicado','Satisfeito'].map((s,k)=>`<div class="${k<=i?'ok':''}"><i></i><span>${s}</span></div>`).join('')}</div>`}
  ${p.conferir?'<div class="meta"><span style="color:var(--amb)">Situação deduzida na importação: conferir</span></div>':''}
  ${kv.length?`<dl class="kv">${kv.map(([k,v])=>`<dt>${k}</dt><dd>${esc(v)}</dd>`).join('')}</dl>`:''}
  ${r?`<div class="meta"><span>🔧 ${esc(r.equipamento)}</span></div>`:''}
  ${p.obs?`<div class="last">${esc(p.obs)}</div>`:''}
  ${u?`<div class="last"><b>${brc(u.data)}</b>${esc(u.texto)}${u.por?`<small style="color:var(--mut)"> — ${esc(u.por)}</small>`:''}</div>`:''}
  ${txt.map(([k,v])=>`<details><summary>${k}</summary><div class="msg">${esc(v)}</div></details>`).join('')}
  ${h.length>2?`<details><summary>Histórico (${h.length})</summary><ol class="hist">${h.map(x=>`<li><b>${br(x.data)}</b> — ${esc(x.texto)}${x.por?`<small style="color:var(--mut)"> (${esc(x.por)})</small>`:''}</li>`).join('')}</ol></details>`:''}
  <div class="acts ed"><button class="btn sm pri" onclick="DV.atualizarPS('${esc(p.id)}')">Atualizar</button><button class="btn sm" onclick="editar('pedidos','${esc(p.id)}')">Editar</button><button class="btn sm ghost" style="color:var(--red)" onclick="excluir('pedidos','${esc(p.id)}')">Excluir</button></div>
 </article>`;
}
function atualizarPS(id){
 if(!pode())return;const p=S.pedidos.find(x=>x.id===id);
 abrir('Atualizar — PS '+p.numero,`<label><span>Situação</span><select id="p_s">${PS_SIT.map(s=>`<option ${s===p.situacao?'selected':''}>${s}</option>`).join('')}</select></label>
  <label><span>Data</span><input type="date" id="p_d" value="${hoje()}"></label>
  <label class="full"><span>O que aconteceu?</span><textarea id="p_t" rows="3" placeholder="Ex.: chegou a MSG de indicação de recurso R041417Z/JUL/2026"></textarea></label>
  <label><span>Orçamento (R$)</span><input id="p_o" type="number" step="any" inputmode="decimal" value="${esc(p.orcamento??'')}"></label>
  <label><span>MSG Orçamento</span><input id="p_mo" value="${esc(p.msgOrcamento||'')}"></label>
  <label><span>Indicação de REC</span><input id="p_i" value="${esc(p.indicacao||'')}"></label>
  <label><span>Empenho</span><input id="p_e" value="${esc(p.empenho||'')}"></label>
  <label><span>Satisfeito (MSG)</span><input id="p_f" value="${esc(p.satisfeito||'')}"></label>`,()=>{
  const s=$('#p_s').value,t=$('#p_t').value.trim();let x=t;
  if(s!==p.situacao)x=(t?t+' ':'')+'[Situação: '+p.situacao+' → '+s+']';
  p.situacao=s;p.orcamento=$('#p_o').value===''?'':Number($('#p_o').value);p.msgOrcamento=$('#p_mo').value.trim();p.indicacao=$('#p_i').value.trim();p.empenho=$('#p_e').value.trim();p.satisfeito=$('#p_f').value.trim();
  if(x)(p.historico=p.historico||[]).push({data:$('#p_d').value||hoje(),texto:x,por:quem()});
  delete p.conferir;salvar();render();toast('PS '+p.numero+' atualizado');
 });
}
function confirmarTodos(){if(!pode()||!confirm('Confirmar a situação de todos os pedidos marcados para conferir?'))return;S.pedidos.forEach(p=>{delete p.conferir});salvar();render()}

/* ---------- aba: compartimentos ---------- */
EXT.vistas.compartimentos=()=>{
 const all=S.compartimentos.filter(c=>!q||(txtObj(c)+' '+norm(nomeMilId(c.responsavelId)+' '+discDe(c.id).map(d=>d.descricao).join(' '))).includes(norm(q)));
 const defs=[['todos','Todos',()=>true],['pendentes','Com discrepância',c=>discDe(c.id).length],['vencidas','Prazo vencido',c=>discDe(c.id).some(vencD)],['semresp','Sem responsável',c=>!mil(c.responsavelId)]];
 const l=all.filter((defs.find(d=>d[0]===filtro.compartimentos)||defs[0])[2]).sort(ordComp);
 const g=[...new Set(l.map(c=>c.conves||'Sem convés informado'))];
 return`<div class="bar">${chips('compartimentos',defs,all)}<span class="sp"></span><button class="btn pri ed" ${S.compartimentos.length?'':'disabled'} onclick="editar('discrepancias')">+ Discrepância</button></div>
 <div class="bar"><button class="btn" onclick="DV.avisos()">📨 Avisar responsáveis</button><button class="btn ed" onclick="DV.distribuir()">👤 Distribuir responsáveis</button><span class="sp"></span>${S.compartimentos.length?'<button class="btn" onclick="DV.odsComp()">📊 Extrair (.ods)</button>':''}<button class="btn ed" onclick="DV.importar('compartimentos')">📥 Importar relação</button><button class="btn ed" onclick="editar('compartimentos')">+ Compartimento</button></div>`+
 (l.length?g.map(k=>`<div class="sec">${esc(k)}</div><div class="cards">${l.filter(c=>(c.conves||'Sem convés informado')===k).map(cardComp).join('')}</div>`).join(''):vazioMsg(S.compartimentos.length?'Nenhum compartimento neste filtro.':'Nenhum compartimento cadastrado ainda.',S.compartimentos.length?'':`<button class="btn pri ed" onclick="DV.importar('compartimentos')">📥 Importar a relação</button>`));
};
function liDisc(d){
 return`<li><div class="bd"><b>${esc(d.descricao)}</b>${d.providencia?`<small>➜ ${esc(d.providencia)}</small>`:''}<small>${d.prioridade==='Alta'?'<span class="late">Alta</span> · ':''}${d.status==='Em andamento'?'Em andamento · ':''}<span class="${vencD(d)?'late':''}">Prazo ${br(d.prazo)}${vencD(d)?' · vencido há '+plural(-dias(d.prazo),'dia','dias'):''}</span></small></div><div class="ea ed"><button class="btn sm grn" onclick="DV.pronta('${esc(d.id)}')">✓ Pronto</button><button class="btn sm" onclick="editar('discrepancias','${esc(d.id)}')">Editar</button></div></li>`;
}
function cardComp(c){
 const p=discDe(c.id),f=S.discrepancias.filter(d=>d.compartimentoId===c.id&&!pendD(d)).sort((a,b)=>(b.concluidaEm||'').localeCompare(a.concluidaEm||'')),m=mil(c.responsavelId),au=m&&ausentesEm(hoje()).find(a=>a.militarId===m.id);
 return`<article class="card comp ${p.some(vencD)?'venc':p.length?'pend':''}">
  <div class="ch"><div><h3>${esc(c.nome)}</h3><div class="sub">${esc(c.conves||'')}</div></div>${p.length?`<span class="st s-pendente">${plural(p.length,'pendência','pendências')}</span>`:''}</div>
  <div class="meta"><span>${m?'👤 '+esc(nomeMil(m)):'<span class="late">Sem responsável</span>'}</span>${au?`<span style="color:var(--pur)">ausente até ${brc(au.fim)}</span>`:''}<span>${c.ultimaInspecao?'Inspecionado em '+br(c.ultimaInspecao):'Sem inspeção registrada'}</span></div>
  ${c.obs?`<p>${esc(c.obs)}</p>`:''}
  ${p.length?`<ul class="disc">${p.map(liDisc).join('')}</ul>`:''}
  ${f.length?`<details><summary>Prontificadas (${f.length})</summary><ul class="hist">${f.map(d=>`<li><b>${br(d.concluidaEm)}</b> — ${esc(d.descricao)} <button class="lnk ed" style="margin:0;font-size:12.5px" onclick="editar('discrepancias','${esc(d.id)}')">editar</button></li>`).join('')}</ul></details>`:''}
  <div class="acts"><button class="btn sm pri ed" onclick="editar('discrepancias',null,{compartimentoId:'${esc(c.id)}'})">+ Discrepância</button>${p.length?`<button class="btn sm" onclick="DV.avisos('${esc(m?m.id:'')}')">📨 Avisar</button>`:''}<button class="btn sm ed" onclick="DV.inspecionado('${esc(c.id)}')">✓ Inspecionado hoje</button><button class="btn sm ed" onclick="editar('compartimentos','${esc(c.id)}')">Editar</button></div>
 </article>`;
}
function pronta(id){if(!pode())return;const d=S.discrepancias.find(x=>x.id===id);d.status='Prontificada';d.concluidaEm=hoje();salvar();render();toast('Discrepância prontificada')}
function inspecionado(id){if(!pode())return;const c=comp(id);c.ultimaInspecao=hoje();salvar();render();toast('Inspeção de hoje registrada')}
function distribuir(){
 if(!pode())return;
 if(!ativos().length){abrir('Distribuir responsáveis','<p class="full" style="margin:0">Primeiro cadastre os militares da divisão. Depois, volte aqui e escolha o responsável de cada compartimento.</p>',()=>{setTimeout(()=>ir('militares','lista'),0)},{ok:'Ir para Militares'});return}
 const l=S.compartimentos.slice().sort(ordComp);
 abrir('Distribuir responsáveis',`<div class="full rol"><table class="tab">${l.map(c=>`<tr><td><b>${esc(c.nome)}</b><br><small style="color:var(--mut)">${esc(c.conves||'')}</small></td><td><select data-c="${esc(c.id)}">${opcMil(c.responsavelId)}</select></td></tr>`).join('')}</table></div>`,()=>{
  document.querySelectorAll('#dlgb select[data-c]').forEach(s=>{const c=comp(s.dataset.c);if(c&&(c.responsavelId||'')!==s.value)c.responsavelId=s.value});
  salvar();render();toast('Responsáveis atualizados');
 });
}

/* ---------- avisos aos responsáveis (WhatsApp / e-mail) ---------- */
function gruposAviso(){
 const g=new Map();
 S.discrepancias.filter(pendD).forEach(d=>{const c=comp(d.compartimentoId);if(!c)return;const k=mil(c.responsavelId)?c.responsavelId:'';if(!g.has(k))g.set(k,[]);g.get(k).push(d)});
 return g;
}
function textoDisc(l){
 const L=[];[...new Set(l.map(d=>d.compartimentoId))].map(comp).sort(ordComp).forEach(c=>{
  L.push('','*'+c.nome+'*'+(c.conves?' ('+c.conves+')':''));
  l.filter(d=>d.compartimentoId===c.id).sort(ordDisc).forEach((d,i)=>{L.push((i+1)+'. '+d.descricao);if(d.providencia)L.push('   O que fazer: '+d.providencia);L.push('   Prazo: *'+br(d.prazo)+'*'+(vencD(d)?' (VENCIDO)':''))});
 });
 return L;
}
function textoAviso(k){
 const g=gruposAviso(),h=new Date().getHours(),s=h<12?'Bom dia':h<18?'Boa tarde':'Boa noite',as=quem()&&quem()!=='Administrador'?['',quem()]:[];
 if(k==='__geral'){
  const L=['*DISCREPÂNCIAS DOS COMPARTIMENTOS*','_Situação em '+br(hoje())+'_'];
  [...g.keys()].sort((a,b)=>!a-!b||ordMil(mil(a)||{},mil(b)||{})).forEach(x=>{L.push('','👤 *'+(x?nomeMilId(x):'SEM RESPONSÁVEL DEFINIDO')+'*',...textoDisc(g.get(x)).slice(1))});
  return L.join('\n');
 }
 const l=g.get(k)||[],um=new Set(l.map(d=>d.compartimentoId)).size===1;
 return[s+(k?', '+nomeMilId(k):'')+'.','',(l.length===1?'Na inspeção foi observada a discrepância abaixo':'Nas inspeções foram observadas as discrepâncias abaixo')+(k?(um?' no compartimento sob sua responsabilidade.':' nos compartimentos sob sua responsabilidade.'):'.')+' Peço providenciar a correção até o prazo indicado.',...textoDisc(l),'','Quando prontificar, me avise para eu dar baixa. Se algo impedir o prazo (material, apoio externo), me informe antes do vencimento.',...as].join('\n');
}
function avisos(k){
 const g=gruposAviso();
 if(!g.size){abrir('Avisar responsáveis','<p class="full" style="margin:0">Não há discrepâncias pendentes. ✅</p>',null,{cancel:'Fechar'});return}
 const ks=[...g.keys()].sort((a,b)=>!a-!b||ordMil(mil(a)||{},mil(b)||{}));if(k===undefined||!g.has(k))k=ks[0];
 abrir('Avisar responsáveis',`<label class="full"><span>Para quem</span><select id="av_k" onchange="DV.avisoTexto()">${ks.map(x=>`<option value="${esc(x)}" ${x===k?'selected':''}>${esc(x?nomeMilId(x):'Sem responsável definido')} (${g.get(x).length})</option>`).join('')}<option value="__geral">Resumo geral, todos os responsáveis</option></select></label>
  <div class="full" id="av_n"></div>
  <textarea id="resumoTxt" class="full" aria-label="Texto do aviso"></textarea>
  <div class="full acts"><button type="button" class="btn grn" onclick="DV.enviar('zap')">💬 WhatsApp</button><button type="button" class="btn" onclick="DV.enviar('mail')">✉️ E-mail</button><button type="button" class="btn" onclick="copiar(document.getElementById('resumoTxt').value)">📋 Copiar texto</button></div>
  <p class="hint full" style="margin:0">Pode ajustar o texto antes de enviar. O aplicativo abre a mensagem pronta e você confirma o envio.</p>`,null,{cancel:'Fechar'});
 avisoTexto();
}
function avisoTexto(){
 const k=$('#av_k').value,m=mil(k),n=[];
 $('#resumoTxt').value=textoAviso(k);
 if(m){const a=ausentesEm(hoje()).find(x=>x.militarId===k);
  if(a)n.push('⚠️ '+nomeMil(m)+' está ausente até '+br(a.fim)+' ('+motivo(a)+').');
  if(!foneZap(m.telefone))n.push('Sem WhatsApp cadastrado: o aplicativo vai pedir para escolher a conversa.');
  if(!m.email)n.push('Sem e-mail cadastrado: preencha o destinatário na mensagem.')}
 $('#av_n').innerHTML=n.length?`<div class="banner amb" style="margin:0"><div>${n.map(esc).join('<br>')}</div></div>`:'';
}
function enviar(tipo){
 const k=$('#av_k').value,t=$('#resumoTxt').value,m=mil(k);
 if(tipo==='zap'){window.open('https://wa.me/'+(m?foneZap(m.telefone):'')+'?text='+encodeURIComponent(t),'_blank','noopener');return}
 const para=k==='__geral'?[...gruposAviso().keys()].map(mil).filter(x=>x&&x.email).map(x=>x.email):m&&m.email?[m.email]:[];
 const url='mailto:'+para.map(encodeURIComponent).join(',').replace(/%40/g,'@')+'?subject='+encodeURIComponent('Discrepâncias de compartimentos: '+br(hoje()))+'&body='+encodeURIComponent(t.replace(/\*/g,'').replace(/^_(.*)_$/gm,'$1').replace(/\n/g,'\r\n'));
 if(url.length>1900)toast('Texto longo: se o e-mail abrir cortado, use Copiar texto e cole');
 const a=document.createElement('a');a.href=url;a.id='av_mail';document.body.appendChild(a);a.click();a.remove();
}

/* ---------- aba: militares ---------- */
let anoFer=null;
EXT.vistas.militares=()=>{
 const f=filtro.militares,ch=(k,l,n)=>`<button class="chip ${f===k?'on':''}" onclick="ir('militares','${k}')">${l}${n!=null?` <i>${n}</i>`:''}</button>`;
 const h=`<div class="bar">${ch('lista','Militares',ativos().length)}${ch('ausencias','Ausências')}${ch('ferias','Férias')}${ch('licencas','Licença particular',aDecidir().length||null)}<span class="sp"></span><button class="btn ed" ${S.militares.length?'':'disabled'} onclick="DV.ausencia()">+ Ausência</button><button class="btn pri ed" onclick="editar('militares')">+ Militar</button></div>`;
 if(!S.militares.length)return h+vazioMsg('Nenhum militar cadastrado ainda.<br>Cadastre um a um ou importe uma relação em planilha.','<button class="btn pri ed" onclick="DV.importar(\'militares\')">📥 Importar relação</button> <button class="btn ed" onclick="DV.modelo()">Baixar planilha modelo</button>');
 return h+({ausencias:vAusencias,ferias:vFerias,licencas:vLicencas}[f]||vMilitares)();
};
function vMilitares(){
 const l=S.militares.filter(m=>!q||(txtObj(m)+' '+norm(nomeMil(m))).includes(norm(q))).sort(ordMil),a=l.filter(embarcado),d=l.filter(m=>!embarcado(m));
 return`<div class="bar"><span class="sp"></span><button class="btn" onclick="DV.odsMil()">📊 Extrair (.ods)</button><button class="btn ed" onclick="DV.modelo()">Planilha modelo</button><button class="btn ed" onclick="DV.importar('militares')">📥 Importar relação</button></div>`+
 (a.length?`<div class="cards">${a.map(cardMil).join('')}</div>`:vazioMsg('Nenhum militar encontrado.'))+(d.length?`<details style="margin-top:16px"><summary>Desembarcados (${d.length})</summary><div class="cards" style="margin-top:10px">${d.map(cardMil).join('')}</div></details>`:'');
}
function cardMil(m){
 const H=hoje(),au=ausentesEm(H).find(a=>a.militarId===m.id),px=S.ausencias.filter(a=>a.militarId===m.id&&vale(a)&&a.inicio>H).sort((a,b)=>a.inicio.localeCompare(b.inicio))[0],cs=S.compartimentos.filter(c=>c.responsavelId===m.id).sort(ordComp),n=cs.reduce((t,c)=>t+discDe(c.id).length,0),z=foneZap(m.telefone);
 return`<article class="card ${embarcado(m)?'':'done'}"><div class="ch"><div><h3>${esc(nomeMil(m))}</h3><div class="sub">${[m.nomeCompleto,m.funcao].filter(Boolean).map(esc).join(' · ')}</div></div>${au?'<span class="st s-ausente">Ausente</span>':''}</div>
  ${au?`<div class="last"><b>${esc(motivo(au))}</b>${periodo(au)}</div>`:''}
  <div class="meta">${m.nascimento?`<span>🎂 ${nascTxt(m.nascimento)}</span>`:''}${m.telefone?`<span>${z?`<a href="https://wa.me/${z}" target="_blank" rel="noopener">💬 ${esc(m.telefone)}</a>`:esc(m.telefone)}</span>`:''}${m.email?`<span>✉️ ${esc(m.email)}</span>`:''}${m.nip?`<span>NIP ${esc(m.nip)}</span>`:''}${m.embarque?`<span>Embarcou em ${br(m.embarque)}</span>`:''}</div>
  ${cs.length?`<div class="peds"><span>🚪 ${cs.map(c=>esc(c.nome)).join('; ')}${n?` <em class="late">· ${plural(n,'pendência','pendências')}</em>`:''}</span></div>`:''}
  ${px?`<div class="peds"><span class="ag">📅 ${esc(motivo(px))}: ${periodo(px)}</span></div>`:''}
  ${m.emergencia?`<div class="meta"><span>Emergência: ${esc(m.emergencia)}</span></div>`:''}${m.obs?`<p>${esc(m.obs)}</p>`:''}
  <div class="acts ed"><button class="btn sm pri" onclick="DV.ausencia(null,{militarId:'${esc(m.id)}'})">+ Ausência</button><button class="btn sm" onclick="editar('militares','${esc(m.id)}')">Editar</button></div></article>`;
}
const linhaAus=a=>`<tr><td><b>${esc(nomeMilId(a.militarId))}</b></td><td>${esc(motivo(a))}${a.motivo===LIC?'<br>'+st(a.situacao||'Autorizada'):''}</td><td>${br(a.inicio)}${a.fim>a.inicio?' a '+br(a.fim):''}</td><td class="r">${nDias(a)}</td><td>${esc(a.obs||'')}</td><td class="r"><button class="btn sm ed" onclick="DV.ausencia('${esc(a.id)}')">Editar</button></td></tr>`;
const tabAus=l=>`<div class="panel rol"><table class="tab"><tr><th>Militar</th><th>Motivo</th><th>Período</th><th class="r">Dias</th><th>Obs.</th><th></th></tr>${l.map(linhaAus).join('')}</table></div>`;
function vAusencias(){
 const H=hoje(),l=S.ausencias.filter(a=>mil(a.militarId)&&(!q||norm(nomeMilId(a.militarId)+' '+motivo(a)+' '+(a.obs||'')).includes(norm(q)))).sort((a,b)=>a.inicio.localeCompare(b.inicio));
 const s=(t,x,v)=>`<div class="sec">${t} (${x.length})</div>`+(x.length?tabAus(x):`<p class="hint">${v}</p>`);
 const p=l.filter(a=>a.fim<H).reverse();
 return s('Ausentes hoje',l.filter(a=>vale(a)&&a.inicio<=H&&H<=a.fim),'Ninguém ausente hoje.')+s('Próximas',l.filter(a=>a.fim>=H&&!(vale(a)&&a.inicio<=H)),'Nenhuma ausência programada.')+(p.length?`<details><summary>Encerradas (${p.length})</summary>${tabAus(p)}</details>`:'');
}
function vFerias(){
 const at=cicloDe(hoje()),ano=anoFer||at,lim=ano+FERIAS_LIMITE,l=ativos().filter(bate).map(m=>({m,f:ferias(m.id,ano)})),ok=l.filter(x=>!x.f.falta).length;
 return`<div class="bar">${[at-1,at,at+1].map(y=>`<button class="chip ${y===ano?'on':''}" onclick="DV.anoFerias(${y})">${y}</button>`).join('')}<span class="hint" style="margin:0">Cada militar deve somar ${FERIAS_DIAS} dias até 30/11/${ano}${dias(lim)>=0?' (faltam '+dias(lim)+' dias)':''}. ${ok} de ${l.length} fechados.</span></div>
 <div class="panel rol"><table class="tab"><tr><th>Militar</th><th>Períodos</th><th class="r">Gozados</th><th class="r">Marcados até 30/11</th><th class="r">Falta marcar</th><th></th></tr>${l.map(({m,f})=>`<tr><td><b>${esc(nomeMil(m))}</b></td><td>${f.l.map(a=>`<a href="#" onclick="DV.ausencia('${esc(a.id)}');return false">${periodo(a)}</a> (${nDias(a)})`).join('<br>')||'<span style="color:var(--mut)">nenhum</span>'}</td><td class="r">${f.gozados}</td><td class="r">${f.noPrazo} de ${FERIAS_DIAS}${f.fora?`<br><span class="late">${f.fora} após 30/11</span>`:''}${f.excede?`<br><span class="late">passa ${f.excede}</span>`:''}</td><td class="r">${f.falta?`<b class="late">${f.falta}</b>`:'<span style="color:var(--grn);font-weight:600">✓ completo</span>'}</td><td class="r"><button class="btn sm ed" onclick="DV.ausencia(null,{militarId:'${esc(m.id)}',motivo:'Férias',exercicio:${ano}})">+ Período</button></td></tr>`).join('')}</table></div>`;
}
function subsidio(a){ // o que ajuda a decidir um pedido de licença
 const x=licencas(a.militarId,a.id),md=mediaLic(),L=[];
 L.push(x.pedidos?`Fez ${plural(x.pedidos,'outro pedido','outros pedidos')} em 12 meses: ${plural(x.aut,'autorizado','autorizados')} (${plural(x.dias,'dia','dias')})${x.neg?', '+plural(x.neg,'negado','negados'):''}.`:'Nenhum outro pedido nos últimos 12 meses.');
 if(x.ultima)L.push('Última autorizada: '+periodo(x.ultima)+'/'+x.ultima.fim.slice(0,4)+'.');
 L.push('Média da divisão em 12 meses: '+num(md.ped.toFixed(1))+' pedido(s) e '+num(md.dias.toFixed(1))+' dia(s) por militar.');
 if(a.inicio&&a.fim){const o=[...new Set(S.ausencias.filter(b=>b.id!==a.id&&b.militarId!==a.militarId&&vale(b)&&mil(b.militarId)&&embarcado(mil(b.militarId))&&cruza(b,a.inicio,a.fim)).map(b=>nomeMilId(b.militarId)))];L.push(o.length?'No mesmo período já estarão ausentes: '+o.join(', ')+'.':'Ninguém mais estará ausente no período.')}
 return L;
}
function dadosLic(){return ativos().concat(S.militares.filter(m=>!embarcado(m)&&licencas(m.id).pedidos)).map(m=>({m,x:licencas(m.id)})).sort((a,b)=>b.x.dias-a.x.dias||b.x.pedidos-a.x.pedidos||ordMil(a.m,b.m))}
function vLicencas(){
 const p=aDecidir(),l=dadosLic().filter(({m})=>!q||norm(nomeMil(m)).includes(norm(q))),mx=Math.max(1,...l.map(y=>y.x.dias)),md=mediaLic();
 return(p.length?`<div class="sec">Aguardando decisão (${p.length})</div><div class="cards" style="margin-bottom:14px">${p.map(a=>`<article class="card rep"><div class="ch"><div><h3>${esc(nomeMilId(a.militarId))}</h3><div class="sub">${periodo(a)} · ${plural(nDias(a),'dia','dias')}</div></div>${st('Solicitada')}</div>${a.obs?`<p>${esc(a.obs)}</p>`:''}<ul class="hist" style="margin:0">${subsidio(a).map(t=>`<li>${esc(t)}</li>`).join('')}</ul><div class="acts ed"><button class="btn sm grn" onclick="DV.decidir('${esc(a.id)}','Autorizada')">✓ Autorizar</button><button class="btn sm red" onclick="DV.decidir('${esc(a.id)}','Não autorizada')">Não autorizar</button><button class="btn sm" onclick="DV.ausencia('${esc(a.id)}')">Editar</button></div></article>`).join('')}</div>`:'')+
 `<div class="bar"><span class="hint" style="margin:0">Últimos 12 meses e pedidos futuros. Média da divisão: ${num(md.dias.toFixed(1))} dia(s) por militar.</span><span class="sp"></span><button class="btn" onclick="DV.resumoLic()">📋 Resumo em texto</button><button class="btn" onclick="DV.odsLic()">📊 Extrair (.ods)</button></div>
 <div class="panel rol"><table class="tab"><tr><th>Militar</th><th class="r">Pedidos</th><th class="r">Autorizados</th><th class="r">Negados</th><th style="min-width:130px">Dias autorizados</th><th>Última licença</th><th>Histórico</th></tr>${l.map(({m,x})=>`<tr><td><b>${esc(nomeMil(m))}</b></td><td class="r">${x.pedidos}</td><td class="r">${x.aut}</td><td class="r">${x.neg}</td><td><b>${x.dias}</b><div class="gauge" style="margin-top:4px"><i style="width:${x.dias/mx*100}%;background:var(--navy2)"></i></div></td><td>${x.ultima?br(x.ultima.inicio):'—'}</td><td>${x.todas.length?`<details><summary>${plural(x.todas.length,'registro','registros')}</summary>${x.todas.map(a=>`<div style="margin-top:4px"><a href="#" onclick="DV.ausencia('${esc(a.id)}');return false">${br(a.inicio)}</a> · ${plural(nDias(a),'dia','dias')} · ${esc(a.situacao||'Autorizada')}${a.obs?'<br><small>'+esc(a.obs)+'</small>':''}</div>`).join('')}</details>`:'—'}</td></tr>`).join('')}</table></div>`;
}
function decidir(id,s){if(!pode())return;const a=S.ausencias.find(x=>x.id===id);a.situacao=s;a.decididoEm=hoje();a.decididoPor=quem();salvar();render();toast('Licença: '+s.toLowerCase())}
function resumoLic(){
 const l=dadosLic().filter(y=>y.x.pedidos),md=mediaLic();
 const t=['*LICENÇA PARTICULAR: RESUMO DOS ÚLTIMOS 12 MESES*','_Situação em '+br(hoje())+'_','Média da divisão: '+num(md.dias.toFixed(1))+' dia(s) por militar','',...(l.length?l.map(({m,x})=>'• *'+nomeMil(m)+'*: '+plural(x.pedidos,'pedido','pedidos')+', '+plural(x.dias,'dia autorizado','dias autorizados')+(x.neg?', '+plural(x.neg,'negado','negados'):'')+(x.ultima?' (última em '+br(x.ultima.inicio)+')':'')):['Nenhum pedido no período.'])].join('\n');
 abrir('Resumo de licença particular',`<textarea id="resumoTxt" class="full" readonly>${esc(t)}</textarea>`,()=>{copiar($('#resumoTxt').value);return false},{ok:'📋 Copiar texto',cancel:'Fechar'});
}
function ausencia(id,pre){
 if(!pode())return;
 if(!ativos().length){toast('Cadastre primeiro os militares');return}
 const a=id?S.ausencias.find(x=>x.id===id):Object.assign({motivo:'Férias',inicio:hoje(),fim:hoje()},pre||{});
 abrir(id?'Editar ausência':'Nova ausência',`<label class="full"><span>Militar *</span><select id="x_m" onchange="DV.ausInfo()">${opcMil(a.militarId,'— escolha —')}</select></label>
  <label><span>Motivo</span><select id="x_t" onchange="DV.ausInfo()">${MOTIVOS.map(m=>`<option ${m===a.motivo?'selected':''}>${m}</option>`).join('')}</select></label>
  <label id="x_lo"><span>Qual motivo? *</span><input id="x_o" value="${esc(a.motivoOutro||'')}"></label>
  <label id="x_le"><span>Férias do ano (limite 30/11)</span><input id="x_e" type="number" inputmode="numeric" min="2000" max="2100" value="${esc(a.exercicio||(a.motivo==='Férias'?cicloDe(a.inicio):''))}" oninput="this.dataset.m=1;DV.ausInfo()" ${a.exercicio?'data-m="1"':''}></label>
  <label id="x_ls"><span>Situação do pedido</span><select id="x_s">${LIC_ST.map(s=>`<option ${s===(id?a.situacao||'Autorizada':a.situacao||'Solicitada')?'selected':''}>${s}</option>`).join('')}</select></label>
  <label style="grid-column:1"><span>Primeiro dia *</span><input id="x_i" type="date" value="${esc(a.inicio)}" onchange="const f=document.getElementById('x_f');if(f.value<this.value)f.value=this.value;DV.ausInfo()"></label>
  <label><span>Último dia *</span><input id="x_f" type="date" value="${esc(a.fim)}" onchange="DV.ausInfo()"></label>
  <label class="full"><span>Observações</span><textarea id="x_b" rows="2">${esc(a.obs||'')}</textarea></label>
  <div class="full last" id="x_n" data-id="${esc(id||'')}"></div>`,()=>{
  const v=lerAus();
  if(!v.militarId){toast('Escolha o militar');return false}
  if(!v.inicio||!v.fim){toast('Preencha as duas datas');return false}
  if(v.fim<v.inicio){toast('O último dia é anterior ao primeiro');return false}
  if(v.motivo==='Outro'&&!v.motivoOutro){toast('Escreva qual é o motivo');return false}
  const c=S.ausencias.find(b=>b!==a&&b.militarId===v.militarId&&vale(b)&&cruza(b,v.inicio,v.fim));
  if(vale(v)&&c&&!confirm(nomeMilId(v.militarId)+' já tem ausência nesse período: '+motivo(c)+' de '+br(c.inicio)+' a '+br(c.fim)+'. Registrar mesmo assim?'))return false;
  if(id)Object.assign(a,v);else{v.id='au-'+uid();S.ausencias.push(v)}
  salvar();render();toast('Ausência registrada');
 },{del:id?()=>excluir('ausencias',id):null});
 ausInfo();
}
function lerAus(){
 const t=$('#x_t').value;
 return{militarId:$('#x_m').value,motivo:t,motivoOutro:t==='Outro'?$('#x_o').value.trim():'',inicio:$('#x_i').value,fim:$('#x_f').value,exercicio:t==='Férias'?Number($('#x_e').value)||cicloDe($('#x_i').value||hoje()):'',situacao:t===LIC?$('#x_s').value:'',obs:$('#x_b').value.trim()};
}
function ausInfo(){
 const t=$('#x_t').value,i=$('#x_i').value,e=$('#x_e');
 if(i&&t==='Férias'&&!e.dataset.m)e.value=cicloDe(i);
 $('#x_lo').style.display=t==='Outro'?'':'none';$('#x_le').style.display=t==='Férias'?'':'none';$('#x_ls').style.display=t===LIC?'':'none';
 const v=lerAus(),id=$('#x_n').dataset.id,L=[];v.id=id;
 const ok=v.inicio&&v.fim&&v.fim>=v.inicio;if(ok)L.push('<b>'+plural(nDias(v),'dia','dias')+'</b>, contando o primeiro e o último.');
 if(v.militarId&&t==='Férias'&&ok){
  const f=ferias(v.militarId,v.exercicio,id),n=f.total+nDias(v);
  L.push(`Férias de ${v.exercicio}: já tem ${f.total}, com este período ficam <b>${n} de ${FERIAS_DIAS}</b>${n<FERIAS_DIAS?', faltando '+(FERIAS_DIAS-n):n>FERIAS_DIAS?`. <span class="late">Passa ${n-FERIAS_DIAS} do total</span>`:', completo'}.`);
  if(v.fim>v.exercicio+FERIAS_LIMITE)L.push(`<span class="late">Este período passa do limite de 30/11/${v.exercicio}.</span>`);
 }
 if(v.militarId&&t===LIC)subsidio(v).forEach(x=>L.push(esc(x)));
 $('#x_n').innerHTML=L.join('<br>');$('#x_n').style.display=L.length?'':'none';
}

/* ---------- importação de planilhas (.ods / .xlsx) ---------- */
const arq=document.createElement('input');arq.type='file';arq.id='arqPlan';arq.accept='.ods,.xlsx,.xls,.csv';arq.style.display='none';document.body.appendChild(arq);
let impCol='';
arq.addEventListener('change',()=>{const f=arq.files[0];arq.value='';if(f)lerPlanilha(f)});
function importar(c){if(!pode())return;impCol=c;arq.click()}
const MAPA={
 pedidos:[['numero',/^(ppss?|ps|n|no|numero|pedido)\b/],['situacao',/^situacao/],['servico',/^servico/],['msgPricol',/pricol/],['aprov',/^aprov/],['omps',/^omps/],['msgOrcamento',/^msg.*orcamento/],['orcamento',/^orcamento/],['indicacao',/^indicacao/],['empenho',/^empenho/],['satisfeito',/^satisfeito/],['obs',/^obs/]],
 compartimentos:[['nome',/^(compartimento|nome)/],['conves',/^conves/],['resp',/^respons/],['obs',/^obs/]],
 militares:[['nomeCompleto',/^nome completo/],['nome',/^(nome de guerra|nome|militar|guerra)/],['posto',/^(posto|grad|p\/g)/],['especialidade',/^(espec|esp\b|quadro)/],['nascimento',/^(aniver|nasc|data de nasc|dt.*nasc)/],['telefone',/^(tel|cel|whats|fone|contato$)/],['email',/^e-?mail/],['funcao',/^(func|incumb)/],['nip',/^nip/],['embarque',/embarque/],['emergencia',/emerg/],['obs',/^obs/]]};
const isoDe=d=>{const x=new Date(d.getTime()+432e5);return x.toISOString().slice(0,10)}; // meia-noite local ou UTC cai no mesmo dia
async function lerPlanilha(f){
 try{
  const wb=XLSX.read(await f.arrayBuffer(),{type:'array',cellDates:true,sheetStubs:true});let achou=null;
  for(const n of wb.SheetNames){
   const ws=wb.Sheets[n];if(!ws['!ref'])continue;const R=XLSX.utils.decode_range(ws['!ref']),cel=(r,c)=>ws[XLSX.utils.encode_cell({r,c})];
   const txt=x=>!x||x.v==null?'':String(x.t==='d'?br(isoDe(x.v)):x.t==='n'&&!x.w?x.v:x.w||x.v).trim();
   for(let r=R.s.r;r<=Math.min(R.e.r,R.s.r+15)&&!achou;r++){
    const m={};for(let c=R.s.c;c<=Math.min(R.e.c,60);c++){const t=norm(txt(cel(r,c)));if(!t)continue;const k=MAPA[impCol].find(([k,re])=>!(k in m)&&re.test(t));if(k)m[k[0]]=c}
    if((impCol==='pedidos'?'numero':'nome') in m&&Object.keys(m).length>1){
     const L=[];for(let i=r+1;i<=Math.min(R.e.r,r+3000);i++){const o={};Object.keys(m).forEach(k=>{const x=cel(i,m[k]);o[k]=k==='orcamento'&&x&&x.t==='n'?x.v:k==='embarque'&&x&&x.t==='d'?isoDe(x.v):txt(x);const n=x&&x.c&&x.c.map(y=>y.t).join('\n').trim();if(n)o['c_'+k]=n});L.push(o)}
     achou=L;
    }
   }
   if(achou)break;
  }
  if(!achou)throw new Error('não encontrei o cabeçalho esperado ('+{pedidos:'PPSS, SERVIÇO…',compartimentos:'COMPARTIMENTO, Convés',militares:'NOME DE GUERRA, POSTO…'}[impCol]+')');
  prepararImp(achou);
 }catch(e){alert('Não foi possível ler a planilha: '+e.message)}
}
const vz=v=>v===''||v==null||/^[-–]+$/.test(v);
const lerReais=v=>{if(typeof v==='number')return Math.round(v*100)/100;const s=String(v||'').replace(/[^\d,.]/g,'');if(!s)return'';const n=Number(/,\d{1,2}$/.test(s)?s.replace(/\./g,'').replace(',','.'):s.replace(/,/g,''));return isNaN(n)?'':n};
function prepararImp(L){
 const col=impCol,itens=[],av=[],vistos=new Set();
 L.forEach(o=>{
  let v,k;
  if(col==='pedidos'){
   if(!o.numero||!/\d/.test(o.numero))return; // pula a legenda e linhas vazias
   const s=PS_SIT.find(x=>norm(x)===norm(o.situacao)||norm(PS_LEG[x])===norm(o.situacao));
   const ped=/^solicita/i.test(o.c_indicacao||'');
   const ded=!vz(o.satisfeito)?'Satisfeito':!vz(o.empenho)||(!vz(o.indicacao)&&!ped)?'Recurso indicado':!vz(o.indicacao)||!vz(o.orcamento)||!vz(o.msgOrcamento)||o.c_msgOrcamento?'Aguardando recurso':'Em delineamento';
   v={numero:o.numero,situacao:s||ded,servico:o.servico||'',omps:o.omps||'',orcamento:lerReais(o.orcamento),msgPricol:o.msgPricol||'',aprov:o.aprov||'',msgOrcamento:o.msgOrcamento||'',indicacao:o.indicacao||'',empenho:o.empenho||'',satisfeito:o.satisfeito||'',txtOrcamento:o.c_msgOrcamento||'',txtIndicacao:o.c_indicacao||'',obs:o.obs||''};
   if(!s)v.conferir=true;k=norm(v.numero);
  }else if(col==='compartimentos'){
   const n=String(o.nome||'').replace(/^[\s\-–•]+/,'');if(!n)return;
   v={nome:n,conves:o.conves||'',obs:o.obs||''};k=norm(n)+'|'+norm(v.conves);
   if(o.resp){const r=norm(o.resp),m=S.militares.filter(x=>norm(nomeMil(x))===r||norm(x.nome)===r||norm(x.posto+' '+x.nome)===r);if(m.length===1)v.responsavelId=m[0].id;else av.push('Responsável não localizado: '+o.resp+' ('+n+')')}
  }else{
   const n=o.nome||o.nomeCompleto;if(!n)return;
   const na=lerNasc(o.nascimento);if(na===null)av.push('Aniversário não entendido: '+o.nascimento+' ('+n+')');
   const em=/^\d{4}-/.test(o.embarque||'')?o.embarque:lerNasc(o.embarque);
   v={nome:n,posto:o.posto||'',especialidade:o.especialidade||'',nascimento:na||'',nomeCompleto:o.nomeCompleto||'',telefone:o.telefone||'',email:o.email||'',funcao:o.funcao||'',nip:o.nip||'',embarque:em&&em.length===10?em:'',emergencia:o.emergencia||'',obs:o.obs||'',situacao:'Embarcado'};
   k=norm(v.nome)+'|'+norm(v.posto);
  }
  if(vistos.has(k)){av.push('Linha repetida ignorada: '+(v.numero||v.nome));return}vistos.add(k);
  const ch=x=>col==='pedidos'?norm(x.numero):col==='compartimentos'?norm(x.nome)+'|'+norm(x.conves):norm(x.nome)+'|'+norm(x.posto);
  itens.push({v,ex:S[col].find(x=>ch(x)===k)});
 });
 const nv=itens.filter(x=>!x.ex),ja=itens.length-nv.length,rot={pedidos:['pedido','pedidos'],compartimentos:['compartimento','compartimentos'],militares:['militar','militares']}[col];
 if(!itens.length){alert('A planilha foi lida, mas não há linhas para importar.');return}
 abrir('Importar '+rot[1],`<div class="full"><p style="margin-top:0"><b>${plural(nv.length,rot[0]+' novo',rot[1]+' novos')}</b>${ja?' · '+ja+' já cadastrado(s): só os campos vazios serão completados, nada é sobrescrito':''}.</p>
  ${av.length?`<div class="banner amb"><div>${av.map(esc).join('<br>')}</div></div>`:''}
  <div class="rol"><table class="tab">${itens.map(({v,ex})=>`<tr><td><b>${esc(col==='pedidos'?v.numero:col==='militares'?nomeMil(v):v.nome)}</b>${ex?' <small style="color:var(--mut)">já existe</small>':''}</td><td>${col==='pedidos'?esc(v.servico)+'<br><small style="color:var(--mut)">'+esc([v.omps,reais(v.orcamento)].filter(Boolean).join(' · '))+'</small>':col==='militares'?esc([nascTxt(v.nascimento),v.telefone,v.email].filter(Boolean).join(' · ')):esc(v.conves)}</td>${col==='pedidos'?`<td>${st(v.situacao)}</td>`:''}</tr>`).join('')}</table></div></div>`,()=>{
  const pre={pedidos:'ps-',compartimentos:'cp-',militares:'mi-'}[col];
  itens.forEach(({v,ex})=>{
   if(ex){Object.keys(v).forEach(k=>{if(!['situacao','conferir'].includes(k)&&vazioN(ex[k])&&!vazioN(v[k]))ex[k]=v[k]});return}
   v.id=pre+uid();if(col==='pedidos')v.historico=[{data:hoje(),texto:'Importado da planilha de controle',por:quem()}];S[col].push(v);
  });
  salvar();render();toast(plural(nv.length,rot[0]+' importado',rot[1]+' importados'));
 },{ok:'Importar'});
}

/* ---------- planilhas .ods formatadas ---------- */
const XE=s=>String(s??'').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g,'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const par=t=>String(t).split(/\r?\n/).map(l=>`<text:p>${XE(l)}</text:p>`).join('');
/* abas: [{nome, larg:[cm], cab:[..], linhas:[[célula]]}]; célula = texto | número | {v,t:'$'|'d',cor,letra,b,nota} */
function ods(arquivo,abas){
 const est=new Map(),sty=(o)=>{const k=JSON.stringify(o);if(!est.has(k))est.set(k,'c'+(est.size+1));return est.get(k)};
 const cel=x=>{
  if(x===null||typeof x!=='object')x={v:x};
  const v=x.v,num0=typeof v==='number',t=x.t==='d'?(v?'d':''):x.t==='$'?(num0?'$':''):num0?'n':'';
  const s=sty({cor:x.cor||'',letra:x.letra||'',b:x.b?1:0,h:x.h?1:0,l:x.l===0?0:1,f:t}),nt=x.nota?`<office:annotation>${par(x.nota)}</office:annotation>`:'';
  if(v===''||v==null)return`<table:table-cell table:style-name="${s}">${nt}</table:table-cell>`;
  const a=t==='$'?`office:value-type="currency" office:currency="BRL" office:value="${v}"`:t==='d'?`office:value-type="date" office:date-value="${v}"`:t==='n'?`office:value-type="float" office:value="${v}"`:'office:value-type="string"';
  return`<table:table-cell table:style-name="${s}" ${a}>${nt}${par(t==='$'?reais(v):t==='d'?br(v):v)}</table:table-cell>`;
 };
 const cols=[],corpo=abas.map((ab,i)=>`<table:table table:name="${XE(ab.nome)}" table:style-name="ta">${ab.larg.map((w,j)=>{cols.push(`<style:style style:name="k${i}_${j}" style:family="table-column"><style:table-column-properties style:column-width="${w}cm"/></style:style>`);return`<table:table-column table:style-name="k${i}_${j}" table:default-cell-style-name="Default"/>`}).join('')}<table:table-header-rows><table:table-row table:style-name="r">${ab.cab.map(c=>cel({v:c,cor:'#808080',letra:'#ffffff',b:1,h:1})).join('')}</table:table-row></table:table-header-rows>${ab.linhas.map(l=>`<table:table-row table:style-name="r">${l.length?l.map(cel).join(''):'<table:table-cell/>'}</table:table-row>`).join('')}</table:table>`).join('');
 const NS='xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0" xmlns:style="urn:oasis:names:tc:opendocument:xmlns:style:1.0" xmlns:text="urn:oasis:names:tc:opendocument:xmlns:text:1.0" xmlns:table="urn:oasis:names:tc:opendocument:xmlns:table:1.0" xmlns:fo="urn:oasis:names:tc:opendocument:xmlns:xsl-fo-compatible:1.0" xmlns:number="urn:oasis:names:tc:opendocument:xmlns:datastyle:1.0" office:version="1.2"',XM='<?xml version="1.0" encoding="UTF-8"?>\n';
 const est2=[...est].map(([k,n])=>{const o=JSON.parse(k);return`<style:style style:name="${n}" style:family="table-cell" style:parent-style-name="Default"${o.f==='$'?' style:data-style-name="nr"':o.f==='d'?' style:data-style-name="nd"':''}><style:table-cell-properties fo:wrap-option="wrap" style:vertical-align="${o.h?'middle':'top'}" fo:padding="0.08cm"${o.l?' fo:border="0.5pt solid #999999"':''}${o.cor?` fo:background-color="${o.cor}"`:''}/>${o.h?'<style:paragraph-properties fo:text-align="center"/>':''}<style:text-properties fo:font-size="10pt"${o.b?' fo:font-weight="bold"':''}${o.letra?` fo:color="${o.letra}"`:''}/></style:style>`}).join('');
 const content=XM+`<office:document-content ${NS}><office:automatic-styles><number:currency-style style:name="nr" number:language="pt" number:country="BR"><number:currency-symbol number:language="pt" number:country="BR">R$</number:currency-symbol><number:text> </number:text><number:number number:decimal-places="2" number:min-integer-digits="1" number:grouping="true"/></number:currency-style><number:date-style style:name="nd"><number:day number:style="long"/><number:text>/</number:text><number:month number:style="long"/><number:text>/</number:text><number:year number:style="long"/></number:date-style><style:style style:name="ta" style:family="table" style:master-page-name="Default"><style:table-properties table:display="true"/></style:style><style:style style:name="r" style:family="table-row"><style:table-row-properties style:use-optimal-row-height="true"/></style:style>${cols.join('')}${est2}</office:automatic-styles><office:body><office:spreadsheet>${corpo}</office:spreadsheet></office:body></office:document-content>`;
 const styles=XM+`<office:document-styles ${NS}><office:styles><style:default-style style:family="table-cell"><style:text-properties style:font-name="Arial" fo:font-family="Arial" fo:font-size="10pt" fo:language="pt" fo:country="BR"/></style:default-style><style:style style:name="Default" style:family="table-cell"/></office:styles><office:automatic-styles><style:page-layout style:name="pm"><style:page-layout-properties fo:page-width="29.7cm" fo:page-height="21cm" style:print-orientation="landscape" fo:margin="1cm" style:scale-to-X="1" style:scale-to-Y="0"/></style:page-layout></office:automatic-styles><office:master-styles><style:master-page style:name="Default" style:page-layout-name="pm"/></office:master-styles></office:document-styles>`;
 const man=XM+'<manifest:manifest xmlns:manifest="urn:oasis:names:tc:opendocument:xmlns:manifest:1.0" manifest:version="1.2"><manifest:file-entry manifest:full-path="/" manifest:version="1.2" manifest:media-type="application/vnd.oasis.opendocument.spreadsheet"/><manifest:file-entry manifest:full-path="content.xml" manifest:media-type="text/xml"/><manifest:file-entry manifest:full-path="styles.xml" manifest:media-type="text/xml"/></manifest:manifest>';
 const C=XLSX.CFB,z=C.utils.cfb_new({fileType:'zip'}),b=s=>new TextEncoder().encode(s);
 [['mimetype','application/vnd.oasis.opendocument.spreadsheet'],['content.xml',content],['styles.xml',styles],['META-INF/manifest.xml',man]].forEach(([n,t])=>C.utils.cfb_add(z,'/'+n,b(t)));
 const out=C.write(z,{fileType:'zip',type:'array'});
 baixar(arquivo,new Blob([out instanceof Uint8Array?out:new Uint8Array(out)],{type:'application/vnd.oasis.opendocument.spreadsheet'}));
 toast('Planilha salva na pasta de Downloads');
}
const D=v=>({v:v||'',t:'d'});
function linhasPS(){return S.pedidos.slice().sort(ordPS).map(p=>[{v:p.numero,cor:PS_COR[p.situacao],b:1},PS_LEG[p.situacao]||p.situacao,p.servico,p.msgPricol,p.aprov,p.omps,{v:p.orcamento,t:'$'},{v:p.msgOrcamento,nota:p.txtOrcamento},{v:p.indicacao,nota:p.txtIndicacao},p.empenho,p.satisfeito,p.obs])}
function odsPedidos(){
 const leg=PS_SIT.map(s=>['','',{v:PS_LEG[s],cor:PS_COR[s],b:1}].map((x,i)=>i<2?{v:'',l:0}:x));
 ods('Pedidos-de-servico-F44-'+hoje()+'.ods',[{nome:'Pedidos de serviço',larg:[2.4,3.4,7,4.2,4.2,1.9,3,4.2,4.2,2.9,4.2,5],cab:['PPSS','SITUAÇÃO','SERVIÇO','MSG PRICOL','APROV/REP','OMPS','ORÇAMENTO','MSG Orçamento','Indicação de REC','EMPENHO','SATISFEITO','Observações'],linhas:[...linhasPS(),[],...leg]}]);
}
const abaDisc=()=>({nome:'Discrepâncias',larg:[6.5,3,4,6.5,6.5,2.4,2.4,2.6,2.8,3.2],cab:['COMPARTIMENTO','CONVÉS','RESPONSÁVEL','DISCREPÂNCIA','O QUE DEVE SER FEITO','INSPEÇÃO','PRAZO','PRIORIDADE','SITUAÇÃO','PRONTIFICADA EM'],
 linhas:S.discrepancias.slice().sort((a,b)=>pendD(b)-pendD(a)||ordDisc(a,b)).map(d=>{const c=comp(d.compartimentoId)||{};return[c.nome||'',c.conves||'',nomeMilId(c.responsavelId),d.descricao,d.providencia||'',D(d.dataInspecao),D(d.prazo),d.prioridade,vencD(d)?{v:'VENCIDA',cor:'#ff6666',b:1}:d.status,D(d.concluidaEm)]})});
const abaComp=()=>({nome:'Compartimentos',larg:[9,3.2,5,2.8,3,6],cab:['COMPARTIMENTO','CONVÉS','RESPONSÁVEL','ÚLTIMA INSPEÇÃO','PENDÊNCIAS','OBSERVAÇÕES'],linhas:S.compartimentos.slice().sort(ordComp).map(c=>[c.nome,c.conves||'',nomeMilId(c.responsavelId),D(c.ultimaInspecao),discDe(c.id).length,c.obs||''])});
const odsComp=()=>ods('Compartimentos-F44-'+hoje()+'.ods',[abaDisc(),abaComp()]);
const CAB_MIL=['POSTO/GRAD','ESPECIALIDADE','NOME DE GUERRA','NOME COMPLETO','ANIVERSÁRIO','WHATSAPP','E-MAIL','FUNÇÃO','NIP','EMBARQUE','EMERGÊNCIA','OBSERVAÇÕES'],LARG_MIL=[2.6,3.4,4,7,2.8,3.6,5.5,4.5,2.8,2.6,5,5];
const linhaAusOds=a=>[nomeMilId(a.militarId),motivo(a),D(a.inicio),D(a.fim),nDias(a),a.motivo===LIC?a.situacao||'Autorizada':a.motivo==='Férias'?'Férias de '+anoFerias(a):'',a.obs||''];
function odsMil(){
 const y=cicloDe(hoje()),au=S.ausencias.filter(a=>mil(a.militarId)).sort((a,b)=>b.inicio.localeCompare(a.inicio));
 ods('Militares-F44-'+hoje()+'.ods',[{nome:'Militares',larg:LARG_MIL,cab:CAB_MIL,linhas:S.militares.slice().sort(ordMil).map(m=>[m.posto,m.especialidade,m.nome,m.nomeCompleto,nascTxt(m.nascimento),m.telefone,m.email,m.funcao,m.nip,D(m.embarque),m.emergencia,m.obs])},
  {nome:'Ausências',larg:[5,4,2.6,2.6,1.6,3.6,8],cab:['MILITAR','MOTIVO','PRIMEIRO DIA','ÚLTIMO DIA','DIAS','SITUAÇÃO','OBSERVAÇÕES'],linhas:au.map(linhaAusOds)},
  {nome:'Férias '+y,larg:[5,8,2.4,3.4,3],cab:['MILITAR','PERÍODOS','GOZADOS','MARCADOS ATÉ 30/11','FALTA MARCAR'],linhas:ativos().map(m=>{const f=ferias(m.id,y);return[nomeMil(m),f.l.map(a=>br(a.inicio)+' a '+br(a.fim)+' ('+nDias(a)+')').join('\n'),f.gozados,f.noPrazo,f.falta]})}]);
}
function odsLic(){
 ods('Licenca-particular-F44-'+hoje()+'.ods',[{nome:'Resumo 12 meses',larg:[6,2.4,2.8,2.4,3.4,3.4],cab:['MILITAR','PEDIDOS','AUTORIZADOS','NEGADOS','DIAS AUTORIZADOS','ÚLTIMA LICENÇA'],linhas:dadosLic().map(({m,x})=>[nomeMil(m),x.pedidos,x.aut,x.neg,x.dias,D(x.ultima&&x.ultima.inicio)])},
  {nome:'Todos os pedidos',larg:[5,4,2.6,2.6,1.6,3.6,8],cab:['MILITAR','MOTIVO','PRIMEIRO DIA','ÚLTIMO DIA','DIAS','SITUAÇÃO','OBSERVAÇÕES'],linhas:S.ausencias.filter(a=>a.motivo===LIC&&mil(a.militarId)).sort((a,b)=>b.inicio.localeCompare(a.inicio)).map(linhaAusOds)}]);
}
const modelo=()=>ods('Modelo-militares.ods',[{nome:'Militares',larg:LARG_MIL,cab:CAB_MIL,linhas:[]}]);
// planilha geral (vai ao Chefe de Máquinas): sem os dados pessoais dos militares
EXT.planilha=(add,Dt)=>{
 add('Pedidos de serviço',['PPSS','Situação','Serviço','MSG PRICOL','APROV/REP','OMPS','Orçamento (R$)','MSG Orçamento','Indicação de REC','Empenho','Satisfeito','Observações'],S.pedidos.slice().sort(ordPS).map(p=>[p.numero,p.situacao,p.servico,p.msgPricol,p.aprov,p.omps,vazioN(p.orcamento)?'':Number(p.orcamento),p.msgOrcamento,p.indicacao,p.empenho,p.satisfeito,p.obs]),[14,20,50,20,20,10,16,20,20,16,20,40]);
 add('Discrepâncias',['Compartimento','Convés','Responsável','Discrepância','O que deve ser feito','Inspeção','Prazo','Prioridade','Situação','Prontificada em'],S.discrepancias.slice().sort((a,b)=>pendD(b)-pendD(a)||ordDisc(a,b)).map(d=>{const c=comp(d.compartimentoId)||{};return[c.nome||'',c.conves||'',nomeMilId(c.responsavelId),d.descricao,d.providencia||'',Dt(d.dataInspecao),Dt(d.prazo),d.prioridade,vencD(d)?'VENCIDA':d.status,Dt(d.concluidaEm)]}),[40,16,24,50,50,12,12,11,14,14]);
};

return{atualizarPS,confirmarTodos,pronta,inspecionado,distribuir,avisos,avisoTexto,enviar,ausencia,ausInfo,decidir,resumoLic,importar,odsPedidos,odsComp,odsMil,odsLic,modelo,anoFerias:y=>{anoFer=y;render()},_:{lerNasc,cicloDe,ferias,licencas,foneZap,lerReais,ordConves}};
})();
