// Conta, amigos, convites e fotos (independente do resto da interface).
(()=>{
const no=(tag,texto,pai,clique)=>{const e=document.createElement(tag);e.textContent=texto;if(clique)e.onclick=clique;pai?.append(e,' ');return e};
const api=async c=>{
  let d;try{d=await(await fetch('/api/sala',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({sessao:localStorage.sessao,...c})})).json()}
  catch{d={erro:'Sem conexão com o servidor.'}}
  if(d.deslogar)delete localStorage.sessao;return d};
const dlg=no('dialog','',document.body),botao=document.createElement('button');
dlg.style.cssText='max-height:85vh;overflow:auto;z-index:80';botao.textContent='👤 Minha conta';
document.getElementById('porta').before(botao);
const faixa=no('div','',null);faixa.style.cssText='position:fixed;left:.5rem;right:.5rem;bottom:.5rem;z-index:95;background:#000;border:3px solid #ffd23f;padding:.6rem;text-align:center';faixa.hidden=true;document.body.append(faixa);
const img=(src,pai)=>{const i=no('img','',pai);i.src=src;i.alt='';i.style.cssText='width:2.4rem;height:2.4rem;object-fit:cover;border-radius:50%;vertical-align:middle;image-rendering:auto';return i};
const campo=(tipo,dica,valor='')=>{const i=no('input','',dlg);i.type=tipo;i.placeholder=dica;i.ariaLabel=dica;i.value=valor;i.style.width='100%';return i};
const reduzir=arquivo=>new Promise((ok,falha)=>{const i=new Image(),url=URL.createObjectURL(arquivo);
  i.onload=()=>{const c=document.createElement('canvas'),m=Math.min(i.width,i.height);c.width=c.height=128;c.getContext('2d').drawImage(i,(i.width-m)/2,(i.height-m)/2,m,m,0,0,128,128);URL.revokeObjectURL(url);ok(c.toDataURL('image/jpeg',.8))};
  i.onerror=falha;i.src=url});
const usarNome=n=>{const c=document.getElementById('nome');if(c&&n)c.value=n};
let aviso='';
async function abrir(){
  const d=localStorage.sessao?await api({tipo:'conta.eu'}):{};
  dlg.textContent='';no('h2',d.eu?'Minha conta':'Entrar ou criar conta',dlg);
  const msg=no('p',aviso||d.erro||'',dlg);aviso='';msg.setAttribute('role','status');
  const fazer=async(c,ok='')=>{const r=await api(c);if(r.erro){msg.textContent=r.erro;return}if(r.sessao)localStorage.sessao=r.sessao;aviso=ok;await abrir()};
  if(!d.eu){
    const e=campo('email','E-mail'),s=campo('password','Senha (6 ou mais)'),n=campo('text','Nome no jogo (só para criar)',document.getElementById('nome').value);
    no('button','Entrar',dlg,()=>fazer({tipo:'conta.entrar',email:e.value,senha:s.value}));
    no('button','Criar conta',dlg,()=>fazer({tipo:'conta.criar',email:e.value,senha:s.value,nome:n.value},'Conta criada.'));
    no('p','Anote sua senha: ainda não há como recuperar.',dlg);
  }else{
    usarNome(d.eu.nome);let foto=null;
    const previa=d.eu.foto?img(d.eu.foto,dlg):img('data:image/gif;base64,R0lGODlhAQABAAAAACw=',dlg);
    const arq=campo('file','Foto de perfil');arq.accept='image/*';
    arq.onchange=async()=>{try{foto=await reduzir(arq.files[0]);previa.src=foto;msg.textContent='Toque em Salvar perfil.'}catch{msg.textContent='Não consegui abrir essa foto. Escolha um JPG ou PNG.'}};
    const n=campo('text','Nome no jogo',d.eu.nome);
    no('button','Salvar perfil',dlg,()=>fazer({tipo:'conta.perfil',nome:n.value,foto},'Perfil salvo.'));
    no('h2','Amigos',dlg);
    const e=campo('email','E-mail do amigo');
    no('button','Adicionar',dlg,()=>fazer({tipo:'conta.amigo',email:e.value},'Pedido enviado ou aceito.'));
    const sala=JSON.parse(sessionStorage.sala||'null');
    for(const a of d.amigos){
      const l=no('p','',dlg);if(a.foto)img(a.foto,l);l.append(' '+a.nome+' ');
      if(!a.aceita&&a.recebido)no('button','Aceitar',l,()=>fazer({tipo:'conta.aceitar',id:a.id}));
      else if(!a.aceita)l.append('(aguardando) ');
      else if(sala)no('button','Convidar',l,()=>fazer({tipo:'conta.convidar',id:a.id,codigo:sala.codigo,token:sala.token},'Convite enviado para '+a.nome+'.'));
      no('button','Remover',l,()=>{if(confirm('Remover '+a.nome+'?'))fazer({tipo:'conta.remover',id:a.id})});
    }
    if(!d.amigos.length)no('p','Adicione alguém pelo e-mail para convidar.',dlg);
    no('button','Sair da conta',dlg,async()=>{await api({tipo:'conta.sair'});delete localStorage.sessao;abrir()});
  }
  no('button','Fechar',dlg,()=>dlg.close());
  if(!dlg.open)dlg.showModal();
}
botao.onclick=abrir;window.abrirConta=abrir;
const cache={},pedidas=new Set();
window.fotoDe=(id,pai)=>{
  if(!id||!localStorage.sessao)return;
  if(cache[id])return img(cache[id],pai);
  const alvo=no('span','',pai);alvo.dataset.foto=id;
  if(!pedidas.has(id)){pedidas.add(id);api({tipo:'conta.fotos',ids:[id]}).then(d=>{for(const f of d.fotos??[])if(f.foto){cache[f.id]=f.foto;document.querySelectorAll(`[data-foto="${f.id}"]`).forEach(x=>{x.textContent='';img(f.foto,x)})}})}
};
async function convites(){
  botao.hidden=!!window.emJogo;
  if(!localStorage.sessao||sessionStorage.sala||document.hidden)return;
  const c=(await api({tipo:'conta.avisos'})).convites?.[0];faixa.hidden=!c;if(!c)return;
  faixa.textContent='';no('p',`${c.nome} te chamou para a sala ${c.codigo}`,faixa);
  const dispensar=()=>{faixa.hidden=true;return api({tipo:'conta.dispensar',id:c.de})};
  no('button','Entrar na sala',faixa,async()=>{const d=await api({tipo:'conta.eu'});await dispensar();usarNome(d.eu?.nome);document.getElementById('codigo').value=c.codigo;document.getElementById('entrar').click()});
  no('button','Agora não',faixa,dispensar);
}
setInterval(convites,6000);
setTimeout(async()=>{convites();if(localStorage.sessao)usarNome((await api({tipo:'conta.eu'})).eu?.nome)},100);
})();
