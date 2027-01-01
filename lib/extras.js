// Recursos auxiliares do bar: mapa, movimento, garçom, interrogatório e áudio espacial.
// Este módulo não veio em nenhum dos dois ZIPs originais; foi reconstruído a partir
// dos comandos e dos dados que a interface presencial envia/espera receber.

const exigir = (condicao, mensagem) => {
  if (!condicao) throw new Error(mensagem);
};

const limitar = (valor, minimo, maximo) => Math.min(maximo, Math.max(minimo, valor));

const PISTAS = [
  'Ouvi uma cadeira arrastar perto da janela.',
  'Alguém derrubou um copo, não vi quem.',
  'Acho que foram passos do lado esquerdo... ou direito.',
  'A porta rangeu uma vez. Talvez o vento.',
  'Tinha alguém respirando perto do balcão. Ou era eu.'
];

export function comandoExtra(s, id, c) {
  exigir(s && s.jogadores?.[id], 'Jogador inválido');

  if (c.tipo === 'mesa') {
    exigir(!s.jogo || s.jogo.fase === 'argumentacao', 'Não é possível mudar o bar agora');
    if (c.mapa !== undefined) {
      const mapa = Number(c.mapa);
      exigir(Number.isInteger(mapa) && mapa >= 0 && mapa <= 5, 'Mapa inválido');
      s.mapa = mapa;
    }
    if (c.vivo !== undefined) s.vivo = !!c.vivo;
    if (!s.vivo) s.pos = {};
    return;
  }

  if (c.tipo === 'mover') {
    exigir(s.jogo?.fase === 'argumentacao' && s.vivo, 'O bar não está aberto para circulação');
    const x = Number(c.x), y = Number(c.y);
    exigir(Number.isFinite(x) && Number.isFinite(y), 'Posição inválida');
    (s.pos ??= {})[id] = [limitar(x, 0, 240), limitar(y, 0, 200)];
    return;
  }

  if (c.tipo === 'rodada') {
    exigir(s.jogo?.fase === 'argumentacao', 'O garçom só atende durante a conversa');
    const garcom = s.garcom ??= {};
    exigir(!garcom[id], 'Você já pagou uma rodada nesta conversa');
    garcom[id] = PISTAS[Math.floor(Math.random() * PISTAS.length)];
    return;
  }

  if (c.tipo === 'interrogar') {
    exigir(s.jogo?.fase === 'argumentacao', 'Só é possível interrogar durante a conversa');
    exigir(Number.isInteger(c.para) && c.para >= 0 && c.para < s.jogadores.length && c.para !== id,
      'Escolha outra pessoa para interrogar');
    exigir(!s.interro?.ate || s.interro.ate <= Date.now(), 'Já existe um interrogatório em andamento');
    const usados = s.interrogou ??= [];
    exigir(!usados.includes(id), 'Você já interrogou alguém nesta partida');
    usados.push(id);
    s.interro = { de: id, para: c.para, ate: Date.now() + 20000 };
    return;
  }

  throw new Error('Comando auxiliar desconhecido');
}

// O evento já é narrado pela interface; não acrescentamos uma fala artificial
// para não alterar o conteúdo do chat ou influenciar a votação.
export function novaConversa(_s) {}

// Retorna os jogadores que conseguem ouvir a fala de `id` quando o bar está vivo.
// As posições usam as mesmas coordenadas do palco (aprox. 240 x 200).
export function quemOuve(s, id, posicoes) {
  if (!Array.isArray(posicoes) || !posicoes[id]) return [id];
  const origem = posicoes[id];
  const alcance = 78;
  const resultado = [];
  for (let k = 0; k < posicoes.length; k++) {
    const p = posicoes[k];
    if (!p) continue;
    const dx = Number(p[0]) - Number(origem[0]);
    const dy = Number(p[1]) - Number(origem[1]);
    if (Number.isFinite(dx) && Number.isFinite(dy) && Math.hypot(dx, dy) <= alcance) resultado.push(k);
  }
  if (!resultado.includes(id)) resultado.push(id);
  return resultado;
}
