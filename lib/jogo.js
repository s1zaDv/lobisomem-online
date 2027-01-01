import {randomInt,randomUUID} from 'node:crypto';
const __crypto={randomInt,randomUUID};
const __motor=(()=>{
const { randomInt }=__crypto;

const REGRAS = {
  mesa: 7,
  baralho: ['lobisomem','lobisomem','cacador','bruxa','vampiro','zumbi','mumia','esqueleto','aldeao','aldeao'],
  ordem: ['cacador','bruxa','lobisomem','zumbi','vampiro'],
  monstros: ['mumia','esqueleto','vampiro','zumbi'],
};

const exigir = (c, m) => { if (!c) throw new Error(m); };
const embaralhar = a => { for (let i = a.length - 1; i > 0; i--) { const j = randomInt(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };

function criarPartida(nomes, papeis = embaralhar([...REGRAS.baralho])) {
  const mesa = nomes.length - 3; exigir(mesa >= 4 && mesa <= 10, 'De 4 a 10 jogadores');
  exigir(papeis.length === nomes.length, 'Distribuição inválida');
  const assentos = nomes.map((nome, id) => ({ id, nome, local: id < mesa ? 'mesa' : 'cemiterio', papel: papeis[id], inicial: papeis[id], relatorio: [] }));
  const fila = REGRAS.ordem.flatMap(t => assentos.filter(a => a.local === 'mesa' && a.papel === t).map(a => ({ id: a.id, tipo: t })));
  return { fase: 'apagao', mesa, baralho: [...new Set(papeis)], assentos, fila, sequestrado: null, votos: {}, resultado: null };
}

const presente = a => a.local === 'mesa' || a.local === 'cemiterio';
const joga = a => a?.local === 'mesa';

function agir(s, id, acao = {}) {
  const turno = s.fila[0];
  exigir(s.fase === 'apagao' && turno?.id === id, 'Fora do turno');
  const eu = s.assentos[id];
  const alvo = (i, soCemiterio = true) => {
    const a = s.assentos[i];
    exigir(a && i !== id && presente(a) && (!soCemiterio || a.local === 'cemiterio'), 'Alvo inválido');
    return a;
  };
  const anotar = t => eu.relatorio.push(t);
  const trocar = (a, b) => { [a.papel, b.papel] = [b.papel, a.papel]; };
  let extra = null;

  const pedidos = acao.pular ? [] : [acao.alvo, ...(acao.trocar ?? [])];
  exigir(pedidos.every(Number.isInteger), 'Alvo inválido');
  const vazio = pedidos.some(i => i >= s.mesa && s.assentos[i] && !presente(s.assentos[i]));
  if (vazio) anotar('Não havia carta ali. Sua ação não teve efeito.');
  if (!acao.pular && !vazio) switch (turno.tipo) {
    case 'cacador': {
      const a = alvo(acao.alvo);
      a.local = 'saco'; s.sequestrado = a.id;
      anotar(`Você sequestrou ${a.nome}.`);
      break;
    }
    case 'bruxa': {
      const a = alvo(acao.alvo, false);
      anotar(`${a.nome} é ${a.papel}.`);
      break;
    }
    case 'lobisomem': {
      const a = alvo(acao.alvo);
      let msg = `${a.nome} era ${a.papel}.`;
      if (acao.trocar) {
        const [x, y] = acao.trocar.map(i => alvo(i));
        exigir(x !== y, 'Troca inválida');
        const visto = a.papel;
        trocar(x, y);
        const fim = [a, x, y].find(c => (c === x || c === y || (a !== x && a !== y)) && c.papel === visto);
        msg += ` Você trocou ${x.nome} e ${y.nome}; esse papel terminou com ${fim.nome}.`;
      }
      anotar(msg);
      break;
    }
    case 'zumbi': {
      const a = alvo(acao.alvo);
      a.local = 'devorado'; eu.papel = eu.sabe = a.papel;
      anotar(`Você devorou ${a.nome} e agora é ${a.papel}.`);
      s.fila = s.fila.filter((t, i) => i === 0 || t.id !== a.id);
      if (REGRAS.ordem.includes(eu.papel) && !(eu.papel === 'cacador' && s.sequestrado !== null)) extra = { id, tipo: eu.papel };
      break;
    }
    case 'vampiro': {
      const a = alvo(acao.alvo, false);
      trocar(eu, a);
      eu.sabe = eu.papel;
      anotar(`Você trocou de consciência com ${a.nome}.`);
      a.relatorio.push(`Sua consciência foi trocada. Agora você é ${a.papel}.`);
      break;
    }
  }
  s.fila.shift();
  if (extra) s.fila.unshift(extra);
  if (!s.fila.length) s.fase = 'argumentacao';
  return s;
}

function abrirVotacao(s) { exigir(s.fase === 'argumentacao', 'Fase inválida'); s.fase = 'votacao'; return s; }

function votar(s, id, alvo) {
  exigir(s.fase === 'votacao' && joga(s.assentos[id]) && !(id in s.votos), 'Voto inválido');
  exigir(alvo === null || (Number.isInteger(alvo) && alvo !== id && s.assentos[alvo]?.local === 'mesa'), 'Alvo inválido');
  s.votos[id] = alvo;
  if (Object.keys(s.votos).length === s.assentos.filter(joga).length) apurar(s);
  return s;
}

function apurar(s) {
  const votos = Object.values(s.votos), n = {};
  for (const v of votos) if (v !== null) n[v] = (n[v] || 0) + 1;
  const max = Math.max(0, ...Object.values(n));
  const top = Object.keys(n).filter(k => n[k] === max);
  const abst = votos.filter(v => v === null).length;
  const eleito = abst * 2 > votos.length || top.length !== 1 ? null : s.assentos[top[0]];
  let vencedor;
  if (!eleito) vencedor = s.assentos.some(a => a.local === 'mesa' && a.papel === 'lobisomem') ? 'lobisomens' : 'cidade';
  else if (eleito.papel === 'lobisomem') vencedor = 'aldeoes';
  else vencedor = REGRAS.monstros.includes(eleito.papel) ? 'monstros' : 'lobisomens';
  s.resultado = { vencedor, executado: eleito?.id ?? null };
  const cacador = s.assentos.find(a => joga(a) && a.papel === 'cacador' && a.id !== eleito?.id);
  s.fase = ['lobisomens','monstros'].includes(vencedor) && s.sequestrado !== null && cacador ? 'cacador' : 'fim';
}

function decidirCacador(s, id, revelar) {
  exigir(s.fase === 'cacador' && s.assentos[id]?.papel === 'cacador' && joga(s.assentos[id]), 'Ação inválida');
  if (revelar) s.resultado.vencedor = s.assentos[s.sequestrado].papel === 'lobisomem' ? 'cacador' : 'lobisomens';
  s.fase = 'fim';
  return s;
}

// Único dado que pode sair do servidor para um jogador
function visao(s, id) {
  const eu = s.assentos[id];
  const oculto = s.fase === 'apagao';
  return {
    fase: s.fase, mesa: s.mesa, baralho: s.baralho,
    assentos: s.assentos.map(({ id, nome, local }) => ({ id, nome, local: oculto ? (id < s.mesa ? 'mesa' : 'cemiterio') : local })),
    eu: { id, papel: s.fase === 'fim' ? eu.papel : eu.sabe ?? eu.inicial, relatorio: s.fase === 'fim' ? [...eu.relatorio] : eu.relatorio.filter(t => !t.startsWith('Sua consciência')) },
    decide: s.fase === 'cacador' && joga(eu) && eu.papel === 'cacador',
    suaVez: oculto && s.fila[0]?.id === id ? s.fila[0].tipo : null,
    pi: oculto && s.fila[0]?.id === id ? s.assentos.filter(a => a.id !== id && (a.id >= s.mesa || presente(a)) && (['bruxa','vampiro'].includes(s.fila[0].tipo) || a.id >= s.mesa)).map(a => a.id) : [],
    resultado: s.fase === 'fim' ? s.resultado : null,
  };
}

return {REGRAS,criarPartida,agir,abrirVotacao,votar,decidirCacador,visao};})();
const __frases=(()=>{
const l = s => s.split('|');
const ABRE = l('|Olha, |Sendo sincero, |Escutem: |Tá bom, |Juro por tudo, |Vou falar logo: |Calma aí, |Pra ser direto, |Gente, |Depois desse apagão, |Antes que me acusem, |Pensem comigo: |Sem enrolação, |Meu copo tá de prova: |Não queria falar, mas |Já que perguntaram, |Ó, |Prestem atenção: |Do meu lado da mesa, ');
const FECHA = l('.|, acreditem se quiser.|, e não mudo minha versão.|. Alguém contesta?|, podem anotar.|... é o que eu sei.|. Agora é com vocês.|, por mais estranho que pareça.|. Quero ouvir o resto.|, palavra de quem paga a conta.|. Pensem bem antes de votar.|, e tem gente aqui que sabe disso.|. Não tenho motivo pra inventar.|, se não for isso eu pago a rodada.|. Simples assim.');
const CORPO = {
  aldeao: l('eu sou só aldeão|não fiz nada no escuro|sou aldeão e não vi coisa nenhuma|passei o apagão segurando minha caneca|não tenho poder nenhum|só ouvi passos e fiquei na minha|minha carta é de aldeão|fui dos que não mexeram em ninguém|sou gente comum, sem truque|no breu eu nem levantei da cadeira|não tenho informação pra dar, sou aldeão|fiquei parado esperando a luz voltar'),
  cacador: l('sou o caçador e peguei {alvo}|{alvo} está no meu saco, fui eu|cacei no escuro e levei {alvo}|meu alvo no apagão foi {alvo}|quem sumiu comigo foi {alvo}, sou o caçador|a câmera do meu quarto mostra {alvo}|arrastei {alvo} enquanto ninguém via|guardei {alvo} comigo por precaução|o caçador aqui escolheu {alvo}|se procuram {alvo}, está bem amarrado comigo'),
  bruxa: l('sou a bruxa e vi que {alvo} é {papel}|espiei {alvo}: é {papel}|minha magia mostrou {papel} em {alvo}|olhei só uma pessoa, {alvo}, e era {papel}|{alvo} é {papel}, eu vi|como bruxa, li {alvo} e apareceu {papel}|a visão foi clara, {alvo} é {papel}|escolhi {alvo} e dei de cara com {papel}|podem desconfiar de mim, mas {alvo} é {papel}|meu feitiço caiu em {alvo}, que é {papel}'),
  zumbi: l('sou o zumbi e devorei {alvo}|{alvo} não existe mais, eu comi|meu jantar no escuro foi {alvo}|mordi {alvo} e herdei o que tinha|fui eu quem sumiu com {alvo}, a fome falou|escolhi {alvo} pro lanche da noite|o que restou de {alvo} está em mim|avancei em {alvo} quando a luz caiu|provei {alvo} e mudei por dentro|não procurem {alvo}, já digeri'),
  vampiro: l('sou o vampiro e troquei com {alvo}|minha mente foi parar em {alvo} e voltou diferente|fiz a troca com {alvo}|quem acha que é {alvo} pode estar enganado, mexi ali|usei meu poder em {alvo}|a consciência de {alvo} passou por mim|troquei de lugar por dentro com {alvo}|mordi a alma de {alvo}, por assim dizer|{alvo} e eu já não somos os mesmos|meu truque de vampiro foi em {alvo}'),
  lobisomem: l('eu uivei nesse escuro, sou lobisomem|podem votar em mim, sou o lobo|senti cheiro de sangue e gostei|as garras são minhas mesmo|confesso, sou lobisomem|fui eu que rosnei no apagão|a lua me pegou, sou o lobo|quem arranhou a mesa fui eu'),
  acusa: l('{alvo} tá estranho demais|meu voto vai em {alvo}|{alvo}, sua história não fecha|eu desconfio de {alvo}|tem coisa errada com {alvo}|{alvo} falou pouco pra quem não deve nada|alguém mais reparou em {alvo}?|a versão de {alvo} parece ensaiada|{alvo} tá querendo conduzir a mesa|eu não engoli o que {alvo} contou|se for pra apostar, aposto em {alvo}|{alvo} mudou de cara quando a luz voltou'),
  defesa: l('não fui eu, vocês estão olhando pro lado errado|me acusar é jogar o voto fora|se eu cair, o culpado sai rindo|minha história é a mesma desde o começo|calma, não tenho nada a esconder|quem me aponta tá com pressa demais|podem revirar o que eu disse, não muda|estão me usando de cortina de fumaça|votem em mim e vão se arrepender|prefiro que expliquem essa suspeita primeiro'),
  pergunta: l('{alvo}, o que você fez no apagão?|{alvo}, qual é o seu papel?|{alvo}, por que tanto silêncio?|{alvo}, alguém confirma sua história?|{alvo}, você viu alguma coisa?|{alvo}, se não é lobo, quem é?|{alvo}, repete sua versão pra gente?|{alvo}, em quem você votaria agora?'),
};

return {ABRE,FECHA,CORPO};})();
const __bot=(()=>{
// Recebe apenas visao() e o chat público: nunca o estado da partida.
const { randomInt }=__crypto;
const { CORPO }=__frases;
const { REGRAS }=__motor;

const um = a => a[randomInt(a.length)];
const NOME = { lobisomem:'lobisomem', cacador:'caçador', bruxa:'bruxa', vampiro:'vampiro', zumbi:'zumbi', mumia:'múmia', esqueleto:'esqueleto', aldeao:'aldeão' };
const outros = v => v.assentos.filter(a => a.id !== v.eu.id && a.local === 'mesa');

function criarBot() {
  return { tipo: um(['agressivo','cauteloso','manipulador','ingenuo']), alegacao: null, falas: 0, agressivo: randomInt(20, 70), blefe: randomInt(100) };
}

function acaoNoturna(v) {
  if (!v.pi.length) return { pular: true };
  const acao = { alvo: um(v.pi) };
  if (v.suaVez === 'lobisomem' && v.pi.length > 1) acao.trocar = v.pi.slice(0, 2);
  return acao;
}

function inventar(bot, v) {
  const meu = v.eu.papel;
  let papel = meu;
  if (meu === 'lobisomem') papel = bot.blefe > 90 ? 'lobisomem' : /* blefe duplo */ um(['aldeao','aldeao','cacador','bruxa','zumbi','vampiro']);
  else if (['mumia','esqueleto','vampiro','zumbi'].includes(meu)) papel = bot.blefe > 50 ? 'lobisomem' : um(['bruxa','vampiro','aldeao']);
  else if (meu === 'cacador' && bot.blefe > 60) papel = 'aldeao'; // esconde a habilidade
  if (!v.baralho.includes(papel)) papel = um(v.baralho.filter(p => p !== 'lobisomem').concat(v.baralho.every(p => p === 'lobisomem') ? ['lobisomem'] : []));
  const cem = v.assentos.filter(a => a.id >= v.mesa);
  const alvo = um(['cacador','zumbi'].includes(papel) ? cem : outros(v));
  if (papel === 'bruxa' && meu === 'bruxa')
    for (const a of v.assentos) for (const n of v.eu.relatorio)
      if (n.startsWith(`${a.nome} é `)) return { papel, alvo: a.id, visto: n.slice(a.nome.length + 3, -1) };
  return { papel, alvo: alvo.id, visto: um(Object.keys(NOME)) };
}

function falar(bot, v, chat, resposta = null) {
  const usadas = new Set(chat.map(m => m.corpo));
  const rival = chat.findLast(m => m.alegacao && m.de !== v.eu.id && m.alegacao.papel === bot.alegacao?.papel && ['bruxa','cacador','vampiro','zumbi'].includes(m.alegacao.papel));
  let tipo, alvo, alegacao = null;
  if (resposta === 'defesa') { tipo = 'defesa'; alvo = v.eu.id; bot.falas++; }
  else if (resposta === 'repete' && bot.alegacao) { alegacao = bot.alegacao; tipo = alegacao.papel; alvo = alegacao.alvo; }
  else if (bot.falas++ === 0) { alegacao = bot.alegacao = inventar(bot, v); tipo = alegacao.papel; alvo = alegacao.alvo; }
  else if (rival) { tipo = 'acusa'; alvo = rival.de; }
  else { tipo = randomInt(100) < bot.agressivo ? 'acusa' : 'pergunta'; alvo = um(outros(v)).id; }
  const livres = CORPO[tipo].filter(c => !usadas.has(c));
  const corpo = um(livres.length ? livres : CORPO[tipo]);
  let meio = corpo.replace('{alvo}', v.assentos[alvo]?.nome).replace('{papel}', NOME[alegacao?.visto]);
  const abre = randomInt(3) ? '' : um(['Olha, ', 'Sendo sincero, ', 'Escutem: ', 'Vou falar logo: ', 'Pra ser direto, ']);
  if (!abre) meio = meio[0].toUpperCase() + meio.slice(1);
  const fim = meio.endsWith('?') ? '' : '.';
  return { de: v.eu.id, corpo, texto: abre + meio + fim, alegacao, acusa: tipo === 'acusa' ? alvo : null };
}

function votoBot(v, chat, tipo = 'cauteloso') {
  const peso = { agressivo: [1.8, 3, .8], cauteloso: [.8, 3, 2.2], manipulador: [1.4, 2, 1.2], ingenuo: [1, 5, 1.2] }[tipo];
  const p = Object.fromEntries(outros(v).map(a => [a.id, Math.random()]));
  const soma = (id, n) => { if (id in p) p[id] += n; };
  for (const m of chat) {
    if (m.acusa != null) soma(m.acusa, peso[0]);
    if (m.defende != null) soma(m.defende, -1);
    const a = m.alegacao;
    if (a?.papel === 'bruxa' && a.visto === 'lobisomem' && m.de !== v.eu.id) soma(a.alvo, peso[1]);
    if (a?.papel === 'lobisomem') soma(m.de, 2);
  }
  const versoes = {};
  for (const m of chat) if (m.alegacao) (versoes[m.de] ??= new Set()).add(m.alegacao.papel);
  for (const [de, set] of Object.entries(versoes)) {
    if (set.size > 1) soma(+de, 3); // mudou a história
    const papel = [...set].at(-1);
    if (['bruxa','cacador','vampiro','zumbi'].includes(papel) && Object.values(versoes).filter(x => x.has(papel)).length > 1) soma(+de, 1);
  }
  for (const nota of v.eu.relatorio) for (const a of outros(v)) if (nota === `${a.nome} é lobisomem.`) soma(a.id, 20);
  const [id, pontos] = Object.entries(p).sort((a, b) => b[1] - a[1])[0];
  return pontos < peso[2] + .5 ? null : Number(id);
}

function reagir(v, chat) {
  const eu = v.eu.id, n = i => v.assentos[i].nome, meu = chat.find(m => m.de === eu && m.alegacao)?.alegacao;
  const ditas = new Set(chat.map(m => m.texto)), recente = [...chat].reverse();
  const msg = (op, acusa = null) => { const t = op.filter(x => !ditas.has(x)); return t.length ? { de: eu, texto: um(t), corpo: '', alegacao: null, acusa } : null; };
  const ataque = recente.find(m => m.acusa === eu && m.de !== eu);
  if (ataque && !chat.slice(chat.indexOf(ataque)).some(m => m.de === eu)) { const q = n(ataque.de); return msg([`${q}, por que eu? Minha versão é a mesma desde o começo.`, `Calma, ${q}. Me acusar não explica o que você fez no escuro.`, `${q}, você está errado sobre mim. E essa pressa me preocupa.`, `Não fui eu, ${q}. Pergunte a quem quiser.`], ataque.de); }
  const virou = v.assentos.find(a => a.id !== eu && new Set(chat.filter(m => m.de === a.id && m.alegacao).map(m => m.alegacao.papel)).size > 1);
  if (virou) { const x = msg([`${virou.nome} já contou duas histórias diferentes. Qual vale?`, `Reparem: ${virou.nome} mudou de versão.`, `${virou.nome}, antes você disse outra coisa.`], virou.id); if (x) return x; }
  const rival = meu && !['aldeao','lobisomem'].includes(meu.papel) && recente.find(m => m.de !== eu && m.alegacao?.papel === meu.papel);
  if (rival) { const q = n(rival.de), c = NOME[meu.papel]; return msg([`Espera. ${q} disse que é ${c}, mas só existe um, e sou eu.`, `${q} está mentindo: a carta de ${c} é minha.`, `Dois dizendo ${c}? Eu garanto a minha história, ${q}.`], rival.de); }
  const visao = recente.find(m => m.de !== eu && m.alegacao?.visto === 'lobisomem' && m.alegacao.alvo !== eu && m.alegacao.alvo < v.mesa);
  if (visao) { const a = n(visao.alegacao.alvo), q = n(visao.de); return msg([`Se ${q} fala a verdade, ${a} precisa se explicar agora.`, `${q} apontou ${a} como lobo. Alguém confirma?`, `${a}, ${q} diz que viu o seu lobo. O que responde?`], visao.alegacao.alvo); }
  const calado = recente.find(m => m.de !== eu && m.alegacao?.papel === 'aldeao');
  if (calado) { const q = n(calado.de); return msg([`${q}, você diz que é aldeão. Não ouviu nada no apagão?`, `Aldeão é fácil de dizer, ${q}. Tem algo que sustente isso?`, `${q}, se não fez nada, de quem você desconfia?`]); }
  return msg(['Ninguém se contradisse ainda. Prestem atenção em quem muda a história.', 'Vamos comparar as versões antes de votar.', 'Alguém aqui está confortável demais.']);
}

return {criarBot,acaoNoturna,falar,votoBot,reagir};})();
const __entender=(()=>{
const limpa = t => t.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
const PAPEL = { lobisomem:'lobisomem', lobo:'lobisomem', cacador:'cacador', cacadora:'cacador', bruxa:'bruxa', vampiro:'vampiro', zumbi:'zumbi', mumia:'mumia', esqueleto:'esqueleto', aldeao:'aldeao', aldea:'aldeao' };
const P = `(${Object.keys(PAPEL).join('|')})`;

function entender(texto, de, assentos) {
  const t = limpa(texto);
  const citados = assentos.filter(a => a.id !== de && new RegExp(`\\b${limpa(a.nome)}\\b`).test(t));
  const r = { alegacao: null, acusa: null, defende: null, pergunta: false, para: citados[0]?.id ?? null };
  const nome = citados[0] && limpa(citados[0].nome), alvo = r.para;
  r.pergunta = t.includes('?') || /^(quem|qual|por que|pq|o que|oq)\b/.test(t);
  const eu = t.match(new RegExp(`(?<!nao )\\b(?:sou|era|virei|minha carta e)\\s+(?:o |a |um |uma |so |apenas )*${P}`));
  const visto = nome && t.match(new RegExp(`\\b${nome}\\s+(?:e|era)\\s+(?:o |a |um |uma )?${P}`));
  const feito = nome && [['cacador', 'sequestrei|cacei|peguei'], ['zumbi', 'devorei|comi'], ['vampiro', 'troquei']].find(([, v]) => new RegExp(`\\b(${v})\\b`).test(t));
  if (visto && !r.pergunta && /\b(vi|olhei|espiei|sou (a )?bruxa)\b/.test(t)) r.alegacao = { papel: 'bruxa', alvo, visto: PAPEL[visto[1]] };
  else if (eu) r.alegacao = { papel: PAPEL[eu[1]], alvo, visto: null };
  else if (feito) r.alegacao = { papel: feito[0], alvo, visto: null };
  if (nome && !r.pergunta) {
    if (new RegExp(`confio (no |na |em )?${nome}|${nome} (e inocente|nao (e|esta) (o |um )?(lobo|lobisomem|mentindo))`).test(t)) r.defende = alvo;
    else if (visto?.[1].startsWith('lob') || /\b(lobo|lobisomem|mentindo|mentiu|mentiros\w*|suspeit\w*|desconfio|voto|votem|estranh\w*)\b/.test(t)) r.acusa = alvo;
  }
  return r;
}

return {entender};})();
const __sala=(()=>{
// Lógica pura da sala: o estado é JSON e vai para o Neon.
const { randomUUID, randomInt }=__crypto;
const m=__motor;
const b=__bot;
const { entender }=__entender;

const BOTS = ['Zeca','Nair','Tião','Lurdes','Bento','Cida','Juca','Rosa','Dito','Neide','Chico','Olga','Nando','Lia'];
const exigir = (c, msg) => { if (!c) throw new Error(msg); };

function entrar(sala, nome) {
  nome = String(nome ?? '').trim().slice(0, 16);
  exigir(!sala.jogo && sala.jogadores.length < (sala.cfg?.mesa ?? 7), 'Sala cheia ou em jogo');
  exigir(/^[\p{L}\d ]+$/u.test(nome) && !/^carta/i.test(nome) && !sala.jogadores.some(j => j.nome.toLowerCase() === nome.toLowerCase()), 'Nome inválido ou repetido');
  const j = { nome, token: randomUUID() };
  sala.jogadores.push(j);
  return j.token;
}
const novaSala = () => ({ codigo: randomUUID().slice(0, 6).toUpperCase(), jogadores: [], jogo: null, chat: [] });

const botDe = (s, id) => s.jogadores[id]?.bot;
const fala = (s, id, resposta) => s.chat.push(b.falar(botDe(s, id), m.visao(s.jogo, id), s.chat, resposta));

function replicas(s, de) {
  s.chat.slice(de).forEach(x => { if (x.acusa != null && botDe(s, x.de) && botDe(s, x.acusa)) fala(s, x.acusa, 'defesa'); });
}
function avancar(s) {
  const g = s.jogo;
  while (g.fase === 'apagao' && botDe(s, g.fila[0].id)) { const { id } = g.fila[0]; m.agir(g, id, b.acaoNoturna(m.visao(g, id))); }
  if (g.fase === 'argumentacao' && !s.chat.length) {
    const bots = s.jogadores.flatMap((j, i) => j.bot ? [i] : []);
    bots.forEach(id => fala(s, id));
    bots.slice(0, 4).forEach(id => { const r = b.reagir(m.visao(g, id), s.chat); if (r) s.chat.push(r); });
    replicas(s, bots.length);
  }
  if (g.fase === 'votacao') s.jogadores.forEach((j, id) => j.bot && g.fase === 'votacao' && !(id in g.votos) && m.votar(g, id, b.votoBot(m.visao(g, id), s.chat, j.bot.tipo)));
  if (g.fase === 'cacador') { const id = g.assentos.findIndex(a => a.local === 'mesa' && a.papel === 'cacador'); if (botDe(s, id)) m.decidirCacador(g, id, true); }
}

function comando(s, token, c) {
  const id = s.jogadores.findIndex(j => j.token === token);
  exigir(id >= 0, 'Você não está nesta sala');
  const host = () => exigir(id === 0, 'Só o anfitrião pode fazer isso');
  const humanos = () => s.jogadores.filter(j => !j.bot).length;
  if (c.tipo === 'pular') {
    exigir(s.jogo && s.jogo.fase !== 'fim', 'O final não pode ser pulado');
    if (!s.pulos.includes(id)) s.pulos.push(id);
    return s;
  }
  if (c.tipo === 'grito') {
    const agora = Date.now();
    if (!s.opcoes?.voz || !s.opcoes.grito || s.silencioAte > agora) return s;
    (s.gritos ??= {})[id] = agora;
    if (Object.values(s.gritos).filter(t => agora - t < 3000).length >= Math.min(2, humanos())) { s.silencioAte = agora + 20000; s.gritos = {}; }
    return s;
  }
  if (c.tipo === 'config') {
    host(); exigir(!s.jogo, 'Partida em andamento');
    const mesa = +c.mesa, lobos = +c.lobos, min = Math.max(0, mesa - 3 - lobos), aldeoes = Math.min(mesa + 3 - lobos, Math.max(min, +c.aldeoes));
    exigir([mesa, lobos, aldeoes].every(Number.isInteger) && mesa >= 4 && mesa <= 10 && lobos >= 1 && lobos <= 3, 'Use 4 a 10 jogadores e 1 a 3 lobisomens');
    exigir(mesa >= s.jogadores.length, 'Já há mais gente na sala');
    s.cfg = { mesa, lobos, aldeoes };
    return s;
  }
  if (c.tipo === 'iniciar') {
    host(); exigir(!s.jogo, 'Partida em andamento');
    const livres = BOTS.filter(n => !s.jogadores.some(j => j.nome === n));
    const { mesa, lobos, aldeoes } = s.cfg ?? { mesa: 7, lobos: 2, aldeoes: 2 };
    while (s.jogadores.length < mesa) s.jogadores.push({ nome: livres.splice(randomInt(livres.length), 1)[0], bot: b.criarBot() });
    const esp = ['cacador','bruxa','vampiro','zumbi','mumia','esqueleto'];
    for (let i = 5; i > 0; i--) { const j = randomInt(i + 1); [esp[i], esp[j]] = [esp[j], esp[i]]; }
    const cartas = [...Array(lobos).fill('lobisomem'), ...Array(aldeoes).fill('aldeao'), ...esp.slice(0, mesa + 3 - lobos - aldeoes)];
    for (let i = cartas.length - 1; i > 0; i--) { const j = randomInt(i + 1); [cartas[i], cartas[j]] = [cartas[j], cartas[i]]; }
    s.jogo = m.criarPartida([...s.jogadores.map(j => j.nome), 'Carta 1', 'Carta 2', 'Carta 3'], cartas);
    s.chat = []; s.pulos = []; s.partida = randomUUID().slice(0, 8);
  } else if (c.tipo === 'lobby') {
    host(); s.jogo = null; s.chat = []; s.jogadores = s.jogadores.filter(j => !j.bot);
    return s;
  } else {
    exigir(s.jogo, 'A partida não começou');
    if (c.tipo === 'agir') m.agir(s.jogo, id, c.acao);
    else if (c.tipo === 'forcar') { host(); exigir(s.jogo.fase === 'apagao', 'Fase inválida'); exigir(s.jogadores[s.jogo.fila[0].id].fora, 'Só é possível pular quem perdeu a conexão'); m.agir(s.jogo, s.jogo.fila[0].id, { pular: true }); }
    else if (c.tipo === 'abrir') { host(); m.abrirVotacao(s.jogo); }
    else if (c.tipo === 'votar') m.votar(s.jogo, id, c.alvo);
    else if (c.tipo === 'cacador') m.decidirCacador(s.jogo, id, !!c.revelar);
    else if (c.tipo === 'falar') {
      exigir(['argumentacao','votacao'].includes(s.jogo.fase), 'Silêncio no apagão');
      const texto = String(c.texto ?? '').trim().slice(0, 200);
      exigir(texto, 'Mensagem vazia');
      const e = entender(texto, id, s.jogo.assentos);
      s.chat.push({ de: id, texto, ...e });
      // responde quem foi citado; senão, um bot ao acaso
      const bots = s.jogadores.flatMap((j, i) => j.bot ? [i] : []);
      const quem = botDe(s, e.para) ? e.para : bots[randomInt(bots.length || 1)];
      if (botDe(s, quem)) {
        const direto = e.para === quem && (e.acusa === quem ? 'defesa' : e.pergunta ? 'repete' : null);
        const r = !direto && b.reagir(m.visao(s.jogo, quem), s.chat);
        if (r) s.chat.push(r); else fala(s, quem, direto || 'defesa');
        replicas(s, s.chat.length - 1);
      }
    } else exigir(false, 'Comando desconhecido');
  }
  avancar(s);
  return s;
}

function visaoSala(s, token) {
  const id = s.jogadores.findIndex(j => j.token === token);
  const humanos = s.jogadores.filter(j => !j.bot).length;
  return { cfg: s.cfg ?? { mesa: 7, lobos: 2, aldeoes: 2 }, codigo: s.codigo, host: id === 0, eu: id, bots: s.jogadores.map(j => !!j.bot), partida: s.partida,
    opcoes: s.opcoes ?? {}, silencio: Math.max(0, (s.silencioAte ?? 0) - Date.now()),
    pulos: s.pulos?.length ?? 0, precisa: Math.min(4, humanos), nomes: s.jogadores.map(j => j.nome),
    chat: s.chat.map(({ de, texto, alegacao, acusa }) => ({ de, texto, diz: alegacao?.papel, acusa })),
    papeis: s.jogo?.fase === 'fim' ? s.jogo.assentos.map(a => a.papel) : null,
    votos: s.jogo?.fase === 'fim' ? s.jogo.votos : null,
    noite: s.jogo?.fase === 'fim' ? s.jogo.assentos.map(a => ({ inicial: a.inicial, notas: a.relatorio })) : null,
    jogo: s.jogo && { ...m.visao(s.jogo, id), votou: id in s.jogo.votos } };
}

return {entrar,novaSala,comando,visaoSala};})();
export default __sala;
