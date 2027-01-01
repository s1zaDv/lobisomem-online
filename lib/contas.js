// Contas (e-mail e senha, sem verificação de e-mail), amizades e convites.
import {randomUUID,randomBytes,scryptSync,timingSafeEqual,createHash} from 'node:crypto';
const exigir=(c,m)=>{if(!c)throw new Error(m)};
const hash=t=>createHash('sha256').update(String(t)).digest('hex');
const cifrar=(senha,sal=randomBytes(16).toString('hex'))=>sal+':'+scryptSync(senha,sal,32).toString('hex');
const confere=(senha,guardada)=>timingSafeEqual(Buffer.from(cifrar(senha,guardada.split(':')[0])),Buffer.from(guardada));
const nomeOk=n=>{n=String(n??'').trim();exigir(n.length<=16&&/^[\p{L}\d ]+$/u.test(n)&&!/^carta/i.test(n),'Nome: até 16 letras ou números');return n};

export async function prepararContas(q){
  await q`create table if not exists contas(id uuid primary key,email text not null unique,senha text not null,nome text not null,foto text,falhas int not null default 0,travada timestamptz,criada timestamptz not null default now())`;
  await q`create table if not exists sessoes(hash text primary key,conta uuid not null references contas on delete cascade,criada timestamptz not null default now())`;
  await q`create index if not exists sessoes_conta on sessoes(conta)`;
  await q`create table if not exists amizades(de uuid references contas on delete cascade,para uuid references contas on delete cascade,aceita boolean not null default false,primary key(de,para))`;
  await q`create index if not exists amizades_para on amizades(para)`;
  await q`create table if not exists convites(para uuid references contas on delete cascade,de uuid references contas on delete cascade,codigo text not null,criado timestamptz not null default now(),primary key(para,de))`;
  await q`create index if not exists convites_de on convites(de)`;
}
export async function idDaSessao(q,sessao){
  if(!sessao)return null;
  const [l]=await q`select conta from sessoes where hash=${hash(sessao)} and criada>now()-interval '90 days'`;
  return l?.conta??null;
}
async function abrirSessao(q,id){const sessao=randomBytes(24).toString('hex');await q`insert into sessoes(hash,conta) values(${hash(sessao)},${id})`;return {sessao}}

export async function contas(q,c,lerSala){
  const email=String(c.email??'').trim().toLowerCase(),senha=String(c.senha??'');
  if(c.tipo==='conta.criar'){
    exigir(/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)&&email.length<=120,'E-mail inválido');
    exigir(senha.length>=6&&senha.length<=100,'A senha precisa ter de 6 a 100 caracteres');
    const id=randomUUID(),nome=nomeOk(c.nome);
    const [novo]=await q`insert into contas(id,email,senha,nome) values(${id},${email},${cifrar(senha)},${nome}) on conflict(email) do nothing returning id`;
    exigir(novo,'Esse e-mail já tem conta. Use Entrar.');
    return abrirSessao(q,id);
  }
  if(c.tipo==='conta.entrar'){
    const [l]=await q`select id,senha,coalesce(travada>now(),false) as travada from contas where email=${email}`;
    exigir(!l?.travada,'Muitas tentativas. Espere 15 minutos.');
    if(!l||!confere(senha,l.senha)){
      if(l)await q`update contas set falhas=(falhas+1)%10,travada=case when falhas>=9 then now()+interval '15 minutes' end where id=${l.id}`;
      throw new Error('E-mail ou senha errados');
    }
    await q`update contas set falhas=0,travada=null where id=${l.id}`;
    return abrirSessao(q,l.id);
  }
  const eu=await idDaSessao(q,c.sessao);
  if(!eu)return {erro:'Entre na sua conta de novo',deslogar:true};
  const outro=/^[0-9a-f-]{36}$/i.test(c.id)?c.id:null;
  if(c.tipo==='conta.sair'){await q`delete from sessoes where hash=${hash(c.sessao)}`;return {}}
  if(c.tipo==='conta.avisos')return {convites:await q`select v.de,o.nome,v.codigo from convites v join contas o on o.id=v.de where v.para=${eu} and v.criado>now()-interval '15 minutes'`};
  if(c.tipo==='conta.dispensar'){await q`delete from convites where para=${eu} and de=${outro}`;return {}}
  if(c.tipo==='conta.fotos'){const ids=(c.ids??[]).filter(i=>/^[0-9a-f-]{36}$/i.test(i)).slice(0,10);
    return {fotos:ids.length?await q`select id,foto from contas where id=any(${ids}::uuid[])`:[]}}
  if(c.tipo==='conta.perfil'){
    const nome=nomeOk(c.nome),foto=c.foto||null;
    exigir(!foto||foto.length<=40000&&/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(foto),'Foto inválida');
    await q`update contas set nome=${nome},foto=coalesce(${foto},foto) where id=${eu}`;return {ok:true};
  }
  if(c.tipo==='conta.amigo'){
    const [a]=await q`select id from contas where email=${email}`;
    exigir(a&&a.id!==eu,'Não achei outra conta com esse e-mail');
    // se a pessoa já tinha pedido, aceita; senão cria o pedido
    const ok=await q`update amizades set aceita=true where de=${a.id} and para=${eu} returning de`;
    if(!ok.length)await q`insert into amizades(de,para) values(${eu},${a.id}) on conflict do nothing`;
    return {ok:true};
  }
  if(c.tipo==='conta.aceitar'){await q`update amizades set aceita=true where de=${outro} and para=${eu}`;return {}}
  if(c.tipo==='conta.remover'){await q`delete from amizades where (de=${eu} and para=${outro}) or (de=${outro} and para=${eu})`;return {}}
  if(c.tipo==='conta.convidar'){
    const codigo=String(c.codigo??'').toUpperCase(),sala=await lerSala(codigo);
    exigir(sala&&sala.s.jogadores.some(j=>j.token===c.token),'Entre numa sala para convidar');
    const [amigo]=await q`select 1 from amizades where aceita and ((de=${eu} and para=${outro}) or (de=${outro} and para=${eu}))`;
    exigir(amigo,'Vocês ainda não são amigos');
    await q`insert into convites(para,de,codigo) values(${outro},${eu},${codigo}) on conflict(para,de) do update set codigo=excluded.codigo,criado=now()`;
    return {ok:true};
  }
  if(c.tipo==='conta.eu'){
    const [p]=await q`select id,email,nome,foto from contas where id=${eu}`;
    const amigos=await q`select o.id,o.nome,o.foto,a.aceita,a.para=${eu} as recebido from amizades a join contas o on o.id=case when a.de=${eu} then a.para else a.de end where a.de=${eu} or a.para=${eu} order by o.nome`;
    return {eu:p,amigos};
  }
  throw new Error('Comando de conta desconhecido');
}
