# Etapas 2 a 5: telas dos jogos, planos, progresso, grupo e imagem

> **Para quem executa:** uma tarefa por agente, cada um só nos arquivos dele. As regras, o conteúdo e o armazenamento já existem e estão testados: leia e use, não refaça.

**Objetivo:** abrir o app todo dia, aprender brincando e voltar ao texto bíblico.

**Desenho:** `docs/superpowers/specs/2026-12-22-grao-a-grao-design.md`. **Protótipo aprovado:** `docs/superpowers/specs/2026-12-22-prototipo.html` (funções `T.quiz`, `T.quem`, `T.linha`, `T.planos`, `T.voce`, `T.compartilhar` e o CSS no começo do arquivo). O visual vem dali.

## O que já existe

| Precisa de | Use |
|---|---|
| Moldura de um jogo | `<Campo cor retorno largura>` em `src/componentes/jogo/Campo.tsx` |
| Alto do jogo (sair, passos, pontos ou relógio) | `<Barra sair aoSair passos titulo>` |
| Alternativas | `<Pecas>` e `<Peca estado selo tecla>` |
| Explicação, "Ler na Bíblia" e seguir | `<Retorno referencia acertou seguir>` |
| Fim da partida | `<Resultado titulo pesos reler novo guardou>`, dentro de `<Campo cor="jenipapo">` |
| Enfeite que se tece na resposta | `<Urdume>`, `<Fio>`, `<Tecido>` |
| Partida que sobrevive a ir ler e voltar | `useNaAba(chave, inicial, confere)` em `src/dados/naAba.ts` |
| Relógio que para com o app escondido | `useRelogio(correndo, aoPassar)` e `emMinutos(ms)` |
| Texto de um versículo | `useTextos(refs)` ou `textoDaBiblia(ref)` em `src/componentes/jogo/useTextos.ts` |
| Link para a leitura com volta | `useEnderecoDoTrecho()` em `Retorno.tsx`. A leitura mostra "Voltar ao jogo" |
| Guardar | `src/dados/jogo.ts`: `guardarResposta`, `guardarPartida`, `perguntasVistas`, `partidaDoDia`, `itensVistos`, `marcarVistos` |
| Não repetir | `menosVistos(lista, vistos)` em `src/nucleo/acaso.ts` |
| Regras | `src/nucleo/quiz.ts`, `jogos.ts`, `planos.ts`, `sequencia.ts`, `progresso.ts`, `calendario.ts` |
| Conteúdo | `conteudo/perguntas.json`, `conteudo/jogos/*.json`, `src/conteudo/planos.json` |
| Menu, tela Jogar, rotas | `Navegacao.tsx`, `src/componentes/jogar/lista.ts`, `src/nucleo/origens.ts` (não mude) |

## Regras que valem para tudo

- **Texto da tela:** português simples, frases curtas, sem culpa. Nunca "você falhou", "errou feio", "perdeu". Para erro: "Não foi essa". Sem travessão, sem ponto no meio (·), sem seta em botão, sem caixa alta, sem jargão. Mesmo nome para a mesma ação em todo lugar.
- **Texto bíblico:** só o que vem da Bíblia do app. Nunca escreva um versículo no código nem na tela de memória.
- **Neutro entre denominações.**
- **Cor nunca fala sozinha:** certo, errado e escolhido sempre têm também palavra, forma ou ícone.
- **Toque:** alvo de 44 px ou mais. Dois toques rápidos contam um só.
- **Teclado:** tudo funciona sem mouse, com foco visível. Depois de cada passo, o foco vai para um lugar que faz sentido, nunca para o nada.
- **Leitor de tela:** cada tela tem um `h1`; mudança importante é anunciada (`role="status"`).
- **Reduzir animações:** com `data-calmo="true"` nada se move. Animação feita em JavaScript precisa conferir isso.
- **Arrastar sempre tem alternativa** por botões.
- **Tamanhos:** 320×568, 390×844, 844×390 deitado e 1280×800. Sem rolagem para o lado. Letra do navegador a 200% não corta nada.
- **Dois temas:** o campo colorido é igual nos dois; o resto usa as variáveis de `src/estilos/base.css`. Nenhuma cor nova sem necessidade.
- **Sem internet:** funciona inteiro. Se o livro ainda não está no aparelho e não há internet, a tela explica e oferece "Tentar de novo".
- **Se o aparelho não guarda:** joga do mesmo jeito.
- **Ir ler e voltar, recarregar, fechar e abrir a tela:** a partida continua onde estava, na mesma aba. Uma partida terminada não conta de novo ao recarregar.
- **A partida só é guardada uma vez,** no fim. Quem sai no meio não perde nem ganha nada.
- **Datas:** `diaCorrido(new Date())` do aparelho. Virar a meia-noite no meio não quebra nada.
- Código em português, no estilo dos arquivos vizinhos: curto, sem camada a mais, comentário só para o que o código não mostra. CSS em `.module.css`. Nenhuma dependência nova.

## Regras de cada jogo

| Jogo | Partida | Pontos | `certas` e `total` |
|---|---|---|---|
| Quiz, treino | 10 perguntas (ou as que houver no filtro), tema e nível à escolha | 10, 15, 20 por nível | acertos e perguntas |
| Quiz, contra o tempo | 90 s de relógio, que para na explicação | 10, 15, 20 | acertos e respondidas |
| Quiz, desafio do dia | 5 perguntas iguais para todos na data | 10, 15, 20, uma vez por dia | acertos e 5 |
| Quem sou eu? | 3 personagens | 10, 8, 6, 4, 2 pela dica em que acertou | descobertos e 3; `poucasDicas` = com 1 ou 2 dicas |
| Complete o versículo | 6 versículos, do mais fácil ao mais difícil | 10, 15, 20 | acertos e 6 |
| Linha do tempo | 1 história, embaralhada | `pontosDaLinha` da primeira conferida, de 0 a 10 | no lugar certo na primeira conferida, e acontecimentos |
| Versículo embaralhado | 5 versículos | 10, 15, 20 de primeira; metade, para baixo, depois; 0 se pediu a resposta | montados sem pedir a resposta, e 5 |
| Ordem dos livros | 90 s, ou sem relógio (5 grupos) | 10 por grupo sem engano, 5 com engano | grupos completos, e grupos começados |
| Memória | 6 pares | 30 menos 1 por jogada além de 10, no mínimo 10 | 6 e 6 |
| Caça-palavras | 8 palavras de um tema, grade 10×10 | 3 por palavra; 1 se usou a dica dela | achadas e 8 |

O modo grupo tem placar próprio e não entra em pontos, sequência nem medalhas da pessoa.

## Onde dói, se der errado

- Voltar da leitura e achar outra partida, ou a mesma contada duas vezes.
- Toque duplo que responde a próxima sem querer: depois de seguir, a tela ignora toques por um instante.
- Botão de responder que muda de lugar debaixo do dedo.
- Texto comprido (alternativa, acontecimento, versículo) que corta ou empurra o botão para fora em 320 px.
- Retorno preso embaixo que tapa o que a pessoa acabou de responder.
- Partida guardada por uma versão antiga do app na aba: `confere` recusa e começa outra.
- Conteúdo pequeno: com tudo já visto, volta o que foi visto há mais tempo, sem travar.

## Tarefas

Cada tarefa entrega: a tela, os testes de tela (`testes/tela/<nome>.spec.ts`, com axe nos dois temas) e testes de unidade para regra nova (`testes/unidade/<nome>.test.ts`).

1. **Quiz:** `src/app/quiz`, `src/componentes/quiz/*`, `quiz.spec.ts`. Inclui `CartaoDoDesafio`.
2. **Quem sou eu? e Complete o versículo:** `src/app/quem-sou-eu`, `src/app/complete`, `src/componentes/quem/*`, `src/componentes/complete/*`, `quem.spec.ts`, `complete.spec.ts`.
3. **Linha do tempo, Ordem dos livros e Versículo embaralhado:** `src/app/linha-do-tempo`, `src/app/ordem-dos-livros`, `src/app/embaralhado`, `src/componentes/ordem/*`, `ordem.spec.ts`.
4. **Memória e Caça-palavras:** `src/app/memoria`, `src/app/caca-palavras`, `src/componentes/memoria/*`, `src/componentes/caca/*`, `memoria.spec.ts`, `caca.spec.ts`.
5. **Planos:** `src/app/planos`, `src/componentes/planos/*`, `src/dados/planos.ts`, `planos.spec.ts`, e o fim da leitura (`src/componentes/leitura/Fim.tsx`). Inclui `CartaoDoPlano`.
6. **Progresso:** `src/componentes/progresso/*`, `src/dados/progresso.ts`, `src/componentes/voce/Voce.tsx`, `voce.module.css`, `src/componentes/inicio/Inicio.tsx`, `progresso.spec.ts`.
7. **Modo grupo:** `src/app/grupo`, `src/componentes/grupo/*`, `src/nucleo/grupo.ts`, `grupo.spec.ts`.
8. **Compartilhar como imagem:** `src/app/compartilhar`, `src/componentes/compartilhar/*`, `src/nucleo/imagem.ts`, `imagem.spec.ts`, e os dois botões que levam até ela (`src/componentes/leitura/Acoes.tsx`, `src/componentes/inicio/VersiculoDoDia.tsx`).

## Revisão

- [ ] Revisores que não escreveram o código jogam em tamanho de celular e tentam quebrar; outro confere cada achado.
- [ ] Testes, construção, sem internet no endereço publicado, e a lista do que testar.
