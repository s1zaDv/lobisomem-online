// Liga o jogo e as contas ao Postgres. `q` é a consulta por template do Neon.
import {tratar} from './servidor.js';
import {contas,prepararContas,idDaSessao} from './contas.js';
let pronto;
export function preparar(q){
  return pronto??=(async()=>{
    await q`create table if not exists salas(codigo text primary key,estado jsonb not null,v int not null default 0,criada timestamptz default now())`;
    await q`create table if not exists sinais(id serial,codigo text,para int,de int,dados jsonb)`;
    await prepararContas(q);
  })().catch(e=>{pronto=null;throw e});
}
export async function atender(c,q){
  await preparar(q);
  const db={
    criar:s=>q`insert into salas(codigo,estado) values(${s.codigo},${JSON.stringify(s)})`,
    apagar:async x=>{await q`delete from sinais where codigo=${x}`;await q`delete from convites where codigo=${x}`;return q`delete from salas where codigo=${x}`},
    ler:async x=>{const [l]=await q`select estado,v from salas where codigo=${x}`;return l&&{s:l.estado,v:l.v}},
    gravar:async(s,v)=>(await q`update salas set estado=${JSON.stringify(s)},v=v+1 where codigo=${s.codigo} and v=${v} returning v`).length>0,
    sinal:(x,para,de,d)=>q`insert into sinais(codigo,para,de,dados) values(${x},${para},${de},${JSON.stringify(d)})`,
    sinais:async(x,para)=>(await q`delete from sinais where codigo=${x} and para=${para} returning id,de,dados`).sort((a,b)=>a.id-b.id).map(({de,dados})=>({de,dados}))};
  if(String(c.tipo).startsWith('conta.'))return contas(q,c,db.ler);
  // o id da conta vem sempre do banco, nunca do navegador
  c.contaId=['criar','entrar'].includes(c.tipo)?await idDaSessao(q,c.sessao):null;
  return tratar(c,db);
}
