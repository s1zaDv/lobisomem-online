import {randomUUID} from 'node:crypto';
import sala from './jogo.js';
import {comandoExtra,novaConversa,quemOuve} from './extras.js';
import {falaIA} from './ia.js';
import {comandoPresencial,verPresencial,sincronizar} from './presencial.js';
const exigir=(c,m)=>{if(!c)throw new Error(m)};
const PAPO=['{b}, tá quieto demais hoje, hein?','{b}, o que achou dessa história toda?','{b}, não gostei do seu olhar agora.','Alguém mais ouviu aquele barulho, {b}?'];
const VOLTA=['Quieto nada, tô reparando.','Sei lá, tem coisa mal contada.','Olha quem fala.','Ouvi sim, e não gostei.'];

const COR=/^#[0-9a-f]{6}$/i,limpar=v=>Object.fromEntries(Object.entries(v??{}).filter(([k,x])=>['pele','roupa','calca','cab','olho','corte','barba','chapeu','oculos','marca','capa','joia','altura','corpo','jeito'].includes(k)&&(COR.test(x)||Number.isInteger(x)&&x>=0&&x<8)));
const EVENTOS=['tempestade','neblina','apagao','sino','lua','forasteiro'];
export async function tratar(c,db){
  if(c.tipo==='criar'){
    const s=sala.novaSala();s.opcoes={voz:!!c.voz,grito:!!c.grito};
    const token=sala.entrar(s,c.nome||'Você');s.jogadores[0].look=limpar(c.visual);s.jogadores[0].conta=c.contaId;await db.criar(s);
    return {token,codigo:s.codigo,sala:sala.visaoSala(s,token)};
  }
  const codigo=String(c.codigo??'').toUpperCase();
  const mudar=async fn=>{for(let i=0;i<6;i++){const l=await db.ler(codigo);exigir(l,'Sala não encontrada');const antes=JSON.stringify(l.s),r=fn(l.s);if(JSON.stringify(l.s)===antes||await db.gravar(l.s,l.v))return [l.s,r]}throw new Error('Mesa ocupada, tente de novo')};
  if(c.tipo==='fechar'){const l=await db.ler(codigo);exigir(l&&l.s.jogadores[0].token===c.token,'Só o anfitrião fecha a sala');await db.apagar(codigo);return {}}
  if(c.tipo==='sair'){await mudar(s=>{const i=s.jogadores.findIndex(j=>j.token===c.token);if(i<1)return;
    if(!s.jogo){s.jogadores.splice(i,1);s.vistos={};s.sairam=[]}else if(!(s.sairam??=[]).includes(i))s.sairam.push(i)});return {}}
  if(c.tipo==='entrar'){const [s,token]=await mudar(s=>{
    if(!s.jogo){const t=sala.entrar(s,c.nome);Object.assign(s.jogadores.at(-1),{look:limpar(c.visual),conta:c.contaId});return t}
    // partida em andamento: só recupera o lugar quem saiu ou caiu, pelo mesmo nome
    const norm=t=>String(t??'').trim().toLocaleLowerCase('pt-BR'),agora=Date.now(),visto=s.vistos??={};
    const i=s.jogadores.findIndex((j,k)=>norm(j.nome)===norm(c.nome)&&((s.sairam??[]).includes(k)||(!j.bot&&agora-(visto[k]??agora)>30000)));
    exigir(norm(c.nome)&&i>=0,'Partida em andamento. Para voltar, use o mesmo nome de antes.');
    const token=randomUUID();s.jogadores[i]={nome:s.jogadores[i].nome,token,look:s.jogadores[i].look,conta:c.contaId??s.jogadores[i].conta};
    s.sairam=(s.sairam??[]).filter(k=>k!==i);visto[i]=agora;return token});return {token,codigo,sala:sala.visaoSala(s,token)}}
  const eu=s=>{const i=s.jogadores.findIndex(j=>j.token===c.token);exigir(i>=0,'Você não está nesta sala');return i};
  const ver=s=>{const i=eu(s),co=s.cochichos??[];const v=sala.visaoSala(s,c.token);v.chat=v.chat.map((m,k)=>s.chat[k].ouv&&!s.chat[k].ouv.includes(i)?{de:m.de,texto:'(longe demais para ouvir)',acusa:null}:m);
    return verPresencial(s,i,{...v,visuais:s.jogadores.map(j=>j.look??null),contas:s.jogadores.map(j=>j.conta??null),placar:s.jogo?.fase==='fim'?s.placar??null:null,comeca:s.jogo?.fase==='argumentacao'?s.comeca??null:null,modo:s.modo??'padrao',mapa:s.mapa??0,vivo:!!s.vivo,pos:s.pos??{},objetos:s.objetos??[],garcom:s.garcom?.[i]??null,interro:s.interro?.ate>Date.now()?s.interro:null,cochichos:co.filter(x=>x.de===i||x.para===i),cochichou:co.filter(x=>x.de!==i&&x.para!==i).map(x=>[x.de,x.para])})};

  if(c.tipo==='modo'){const [s]=await mudar(s=>{exigir(eu(s)===0&&!s.jogo,'Só o anfitrião, antes da partida');s.modo=c.modo==='presencial'?'presencial':'padrao';s.cfg={lobos:2,aldeoes:2,...s.cfg,mesa:s.modo==='presencial'?10:Math.max(7,s.jogadores.length)}});return {sala:ver(s)}}

  if(c.tipo==='visual'){const [s]=await mudar(s=>{const i=eu(s);if(!s.jogo||s.jogo.fase==='fim')s.jogadores[i].look=limpar(c.visual)});return {sala:ver(s)}}
  if(['mesa','mover','rodada','interrogar'].includes(c.tipo)){const [s]=await mudar(s=>{comandoExtra(s,eu(s),c)});return {sala:ver(s)}}
  if(c.tipo==='sinal'){const [s]=await mudar(()=>{}),de=eu(s);exigir(s.opcoes.voz&&s.jogadores[c.para]&&JSON.stringify(c.dados).length<20000,'Sinal inválido');await db.sinal(codigo,c.para,de,c.dados);return {}}
  if(c.tipo==='polir'){
    const [s]=await mudar(()=>{});const ouvinte=eu(s),m=s.chat[c.i];exigir(m,'Fala inexistente');
    if(m.ouv&&!m.ouv.includes(ouvinte))return {polido:{i:c.i,texto:'(longe demais para ouvir)'}};
    if(!s.jogadores[m.de].bot||m.ia)return {polido:{i:c.i,texto:m.texto}};
    const p=s.chat.slice(Math.max(0,c.i-2),c.i).findLast(x=>!s.jogadores[x.de].bot);
    const t=await falaIA(s,m.de,`${p?`responda diretamente ao que ${s.jogadores[p.de].nome} disse: "${p.texto}". `:''}Sua ideia de fala: "${m.texto}". Adapte sem fugir do assunto; se ela acusa alguém, mantenha o acusado.`,c.i);
    const [novo]=await mudar(n=>{const x=n.chat[c.i];if(n.partida===s.partida&&x&&!x.ia&&t){x.texto=t;x.ia=true}});
    return {polido:{i:c.i,texto:novo.chat[c.i]?.texto??m.texto}};
  }
  if(c.tipo==='cochichar'){
    const texto=String(c.texto??'').trim().slice(0,160);
    const [s,de]=await mudar(s=>{const de=eu(s),co=s.cochichos??=[];
      exigir(['argumentacao','votacao'].includes(s.jogo?.fase),'Agora não dá para cochichar');
      exigir(texto&&Number.isInteger(c.para)&&c.para!==de&&s.jogadores[c.para],'Cochicho inválido');
      exigir(co.filter(x=>x.de===de).length<3,'Você já cochichou 3 vezes');co.push({de,para:c.para,texto});return de});
    if(!s.jogadores[c.para].bot)return {sala:ver(s)};
    const t=await falaIA(s,c.para,`responder em segredo ao cochicho de ${s.jogadores[de].nome}: "${texto}"`)??'Aqui não. Fala na mesa.';
    const [n]=await mudar(n=>{if(n.partida===s.partida)n.cochichos.push({de:c.para,para:de,texto:t})});
    return {sala:ver(n)};
  }
  const [s]=await mudar(s=>{
    let cmd=c;
    if(c.tipo==='revanche'||c.tipo==='lobby'){exigir(eu(s)===0&&(c.tipo==='lobby'||s.jogo?.fase==='fim'),'A partida ainda não acabou');
      // quem saiu não volta para a próxima mesa
      s.jogadores=s.jogadores.filter((j,k)=>!(s.sairam??[]).includes(k));s.sairam=[];s.vistos={};
      if(c.tipo==='revanche'){sala.comando(s,c.token,{tipo:'lobby'});s.segura=null;cmd={...c,tipo:'iniciar'}}}
    const i=eu(s),agora=Date.now(),visto=s.vistos??={};
    if(!(agora-visto[i]<10000))visto[i]=agora;
    s.jogadores.forEach((j,k)=>{if(!j.bot)j.fora=agora-(visto[k]??agora)>30000});
    if(cmd.tipo!=='estado'&&cmd.tipo!=='retomar'){const it=s.interro;exigir(!(cmd.tipo==='falar'&&it?.ate>agora&&i!==it.de&&i!==it.para),'Silêncio: interrogatório em andamento');const n0=s.chat.length;if(s.modo==='presencial'&&cmd.tipo!=='sair')comandoPresencial(s,i,c.token,cmd);else sala.comando(s,c.token,cmd);
      if(s.vivo&&cmd.tipo==='falar'&&s.chat[n0]){const P=s.jogadores.map((j,k)=>s.pos?.[k]??[120+92*Math.cos(Math.PI/2+k*2*Math.PI/s.jogadores.length),141+47*Math.sin(Math.PI/2+k*2*Math.PI/s.jogadores.length)]);s.chat[n0].ouv=quemOuve(s,i,P)}if(cmd.tipo==='reiniciar'||cmd.tipo==='iniciar')s.sairam=[];if(cmd.tipo==='iniciar'){s.cochichos=[];s.papos=0}if(['falar','iniciar'].includes(cmd.tipo))s.ultima=agora}
    else if(c.papo&&s.jogo?.fase==='argumentacao'&&agora-(s.ultima??0)>25000&&(s.papos??0)<6){
      const bots=s.jogadores.flatMap((j,k)=>j.bot?[k]:[]);
      if(bots.length>1){const a=bots.splice(Math.random()*bots.length|0,1)[0],b=bots[Math.random()*bots.length|0],k=Math.random()*PAPO.length|0;
        // sem acusa/alegacao: conversa não altera a votação
        for(const [de,texto] of [[a,PAPO[k].replace('{b}',s.jogadores[b].nome)],[b,VOLTA[k]]])s.chat.push({de,texto,acusa:null,alegacao:null});
        s.ultima=agora;s.papos=(s.papos??0)+1}}
    if(s.modo==='presencial')sincronizar(s);
    // evento sorteado sem olhar as cartas de ninguém
    if(!s.jogo||s.jogo.fase==='apagao')s.evento=null;
    else if(s.modo!=='presencial'&&s.jogo.fase==='argumentacao'&&!s.evento){s.evento={id:EVENTOS[Math.random()*EVENTOS.length|0]};
      if(s.evento.id==='forasteiro')s.evento.fala=`Vi alguém se mexendo perto de ${s.jogadores[Math.random()*s.jogadores.length|0].nome}... acho.`;novaConversa(s)}
    if(cmd.tipo==='iniciar'){s.interrogou=[];s.interro=null;s.garcom={};s.pos={};
      s.jogadores.forEach(j=>{if(j.bot){const n=k=>Math.random()*k|0;j.look={corte:n(7),barba:n(4),chapeu:n(4),oculos:n(3),altura:n(3),corpo:n(3)}}})}
      if(cmd.tipo==='iniciar'){const h=s.jogadores.flatMap((j,k)=>j.bot?[]:[k]);s.comeca=h[Math.random()*h.length|0]}
    if(s.jogo?.fase==='fim'&&s.placarDe!==s.partida){s.placarDe=s.partida;s.placar??={};const v=s.jogo.resultado.vencedor;
      s.jogadores.forEach((j,k)=>{if(j.bot)return;const p=s.jogo.assentos[k].papel,mau=['mumia','esqueleto','vampiro','zumbi'].includes(p);
        const ganhou=v==='lobisomens'?p==='lobisomem':v==='monstros'?mau:!mau&&p!=='lobisomem';
        s.placar[j.nome]=(s.placar[j.nome]??0)+(ganhou?1:0)})}
  });
  return {sala:ver(s),sinais:await db.sinais(codigo,eu(s))};
}
