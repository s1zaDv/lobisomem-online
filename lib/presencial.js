// Modo presencial: mesmas regras de jogo.js, sem bots, chat ou eventos.
import {randomUUID} from 'node:crypto';
import sala from './jogo.js';
const exigir=(c,m)=>{if(!c)throw new Error(m)};
const embaralharRefs=s=>{s.refs={};s.jogo.assentos.slice(s.jogo.mesa).forEach(a=>s.refs[a.id]=randomUUID().slice(0,6))};

// Chamada do garçom: um papel por vez, na ordem das regras. Papel que está no centro também é chamado.
export function sincronizar(s){
  const g=s.jogo;if(!g||!s.roteiro)return;
  while(s.passo<s.roteiro.length&&!s.segura){
    const papel=s.roteiro[s.passo],vez=g.fila[0];
    if(vez&&g.assentos[vez.id].inicial===papel)return;
    // 1,5 s para quem jogou fechar os olhos; papel sem jogador espera um tempo sorteado, para não denunciar
    s.ate??=Date.now()+(s.agiu?.[papel]?1500:6000+Math.random()*5000);
    if(Date.now()<s.ate)return;
    s.passo++;s.ate=null}
}

export function comandoPresencial(s,i,token,c){
  if(c.tipo==='iniciar'){
    const n=s.jogadores.length;exigir(n>=4,'O modo presencial precisa de 4 a 10 pessoas');
    const {lobos,aldeoes}=s.cfg??{lobos:2,aldeoes:2};
    s.cfg={mesa:n,lobos,aldeoes:Math.min(n+3-lobos,Math.max(0,n-3-lobos,aldeoes))};
    sala.comando(s,token,c);s.segura=null;s.centro={};embaralharRefs(s);
    s.roteiro=['cacador','bruxa','lobisomem','zumbi','vampiro'].filter(p=>s.jogo.baralho.includes(p));s.passo=0;s.ate=null;s.agiu={};return}
  if(c.tipo==='config'){exigir(i===0&&!s.jogo,'Só o anfitrião, antes da partida');
    s.cfg={mesa:10,lobos:Math.min(3,Math.max(1,c.lobos|0)),aldeoes:Math.min(10,Math.max(0,c.aldeoes|0))};return}
  if(c.tipo==='lobby'){sala.comando(s,token,c);s.segura=null;return}
  if(c.tipo==='pronto'){
    exigir(s.segura?.id===i||(i===0&&s.jogadores[s.segura?.id]?.fora),'Não é a sua vez');
    // grava onde o jogador deixou as cartas e troca os códigos, para ninguém rastrear
    for(const m of c.centro??[]){const id=Object.keys(s.refs).find(k=>s.refs[k]===m.ref),num=v=>Math.min(100,Math.max(0,Number(v)||0));if(id)s.centro[id]=[num(m.x),num(m.y)]}
    s.agiu[s.jogo.assentos[s.segura.id].inicial]=true;s.ate=null;s.segura=null;embaralharRefs(s);return}
  exigir(!s.segura,'Espere a vez terminar');
  if(c.tipo==='agir'){
    const g=s.jogo,tipo=g.fila[0]?.tipo;
    exigir(g.assentos[i].inicial===s.roteiro[s.passo],'Espere o garçom chamar você');
    const alvo=c.ref?+Object.keys(s.refs).find(k=>s.refs[k]===c.ref):c.alvo;
    const visto=['bruxa','lobisomem','zumbi'].includes(tipo)?g.assentos[alvo]?.papel:null;
    sala.comando(s,token,{tipo:'agir',acao:c.pular?{pular:true}:{alvo}});
    s.segura={id:i,tipo,alvo:c.pular?null:alvo,visto};return}
  if(c.tipo==='abrir')exigir(s.passo>=s.roteiro.length,'A noite ainda não acabou');
  exigir(['abrir','votar','cacador','forcar'].includes(c.tipo),'Comando indisponível no modo presencial');
  sala.comando(s,token,c);
}

export function verPresencial(s,i,v){
  const g=v.jogo;if(!g||s.modo!=='presencial')return v;
  const minha=s.segura?.id===i,noite=s.passo<s.roteiro?.length;
  if(noite){g.fase='apagao';g.resultado=null;if(s.jogo.assentos[i].inicial!==s.roteiro[s.passo]){g.suaVez=null;g.pi=[]}}
  if(s.segura){g.fase='apagao';g.suaVez=null;g.pi=[];g.resultado=null}
  const escuro=g.fase==='apagao';
  const centro=g.assentos.slice(g.mesa).filter(a=>escuro||a.local==='cemiterio').map(a=>{const[x,y]=s.centro?.[a.id]??[(a.id-g.mesa)*34+16,50];
    return {ref:s.refs[a.id],x,y,pode:g.pi.includes(a.id),papel:v.papeis?.[a.id]??(minha&&s.segura.alvo===a.id?s.segura.visto:null)}}).sort((a,b)=>a.x-b.x||a.y-b.y);
  g.eu.relatorio=g.eu.relatorio.map(t=>t.replace(/Carta \d/g,'uma carta do centro'));
  g.pi=g.pi.filter(id=>id<g.mesa);
  return {...v,noite:null,roteiro:s.roteiro,passo:s.passo,chat:[],evento:null,centro,segurando:minha,visto:minha&&s.segura.alvo<g.mesa?{id:s.segura.alvo,papel:s.segura.visto}:null,
    travado:i===0&&!!s.segura&&!minha&&!!s.jogadores[s.segura.id]?.fora};
}
