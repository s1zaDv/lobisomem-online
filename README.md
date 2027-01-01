# Lobisomem — Narrador presencial

Projeto preparado para deploy na Vercel.

## Estrutura

- `public/`: interface, imagens e áudios originais do narrador presencial.
- `api/sala.js`: endpoint HTTP usado pelo navegador em `/api/sala`.
- `lib/servidor.js` e `lib/presencial.js`: regras do modo presencial.
- `lib/jogo.js` e `lib/ia.js`: motor de jogo e integração opcional com IA recuperados do projeto online.
- `lib/extras.js`: rotinas auxiliares necessárias pelo servidor presencial.

## Deploy

1. Envie o conteúdo desta pasta para um repositório GitHub.
2. Importe o repositório na Vercel.
3. Conecte um banco Neon e confirme que a variável `DATABASE_URL` foi criada no projeto.
4. Para habilitar as falas por IA, configure `IA_KEY` (Groq) e, opcionalmente, `IA_URL` e `IA_MODEL`. Sem chave, o jogo continua funcionando com as falas locais.
5. Faça o deploy.

As tabelas `salas` e `sinais` são criadas automaticamente na primeira chamada da API.

## Observação sobre `extras.js`

O módulo não estava presente em nenhum dos dois arquivos ZIP enviados, mas era importado pelo servidor presencial. Foi reconstruído para atender aos comandos `mesa`, `mover`, `rodada` e `interrogar`, além das funções de áudio espacial. A função `novaConversa` fica intencionalmente sem efeito: a interface já apresenta os eventos, e não foi possível recuperar uma implementação original dessa rotina.

## Contas

As tabelas `contas`, `sessoes`, `amizades` e `convites` também são criadas sozinhas. O e-mail não é verificado e não há recuperação de senha.
