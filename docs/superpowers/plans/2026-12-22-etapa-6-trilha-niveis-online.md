# Etapa 6: Trilha, níveis, jogos novos, sala online e mais versões da Bíblia

> **Para quem executa:** uma tarefa por agente, cada um só nos arquivos dele. As regras, o armazenamento e o servidor já existem e estão testados: leia e use, não refaça.

**Pedido:** mais jogos, mais conteúdo, jogar com amigos pela internet, um esquema de níveis que dê vontade de ler, jogar e fazer as lições, e mais versões da Bíblia.

**Vale tudo o que está em** `docs/superpowers/plans/2026-12-22-etapas-2-a-5-telas.md`: a tabela "O que já existe", as "Regras que valem para tudo" e "Onde dói, se der errado". Leia inteiro antes de começar.

## O que já existe de novo

| Precisa de | Use |
|---|---|
| Níveis com nome, tecidos | `src/nucleo/niveis.ts`: `subida(pontos)`, `nomeDoNivel`, `panosDe`, `NIVEIS_COM_NOME`, `PANOS` |
| Pontos de agora, ao vivo | `usePontos()` em `src/dados/progresso.ts` |
| Tecido de um nível | `<PanoDoNivel id parte>` em `src/componentes/progresso/PanoDoNivel.tsx` |
| Missões do dia | `src/nucleo/missoes.ts`. São guardadas sozinhas por `guardarPartida`, `marcarLido` e a leitura de um plano |
| Trilha: caminho, fios, revisão, pontos | `src/nucleo/trilha.ts`, conteúdo em `conteudo/trilha.json` (12 partes, 60 lições) |
| Guardar um jogo novo | `guardarPartida({ jogo, modo, pontos, certas, total }, inicio)`; os ids estão em `src/nucleo/guardados.ts` |
| Conteúdo novo | `conteudo/jogos/{afirmacoes,falas,palavras,pistas,quadros}.json`, formatos em `src/nucleo/jogos.ts` |
| Fala solta de um versículo | da palavra `de` até a `ate`; veja `falaSolta` em `scripts/montar-salas.ts` |
| Sala online | regras em `src/nucleo/sala.ts`, servidor em `src/servidor/salas.ts`, endereço `/api/sala` |
| Apelido e tecido escolhidos | `useAjustes()` e `mudarAjustes({ apelido, pano })` |
| Menu, lista de jogos, capas, rotas de volta | prontos em `Navegacao.tsx`, `jogar/lista.ts`, `jogar/Capa.tsx`, `nucleo/origens.ts` |

`conteudo/` ainda vai receber mais itens dos mesmos formatos: nenhuma tela ou teste depende de quantos são nem de um item em especial.

## Pontos

| O quê | Pontos | `certas` e `total` |
|---|---|---|
| Capítulo lido | 10 | |
| Lição, primeira vez | 40, mais 2 por exercício certo de primeira | certos de primeira e exercícios |
| Lição refeita, revisão de uma parte | 10 (a revisão, na primeira vez, vale como uma lição) | idem |
| Missão do dia: ler, lição, jogar | 15 cada, e 30 a mais pelas três | |
| Verdadeiro ou falso, 10 frases | 5, 8, 10 por nível | certas e 10 |
| Quem disse?, 8 falas | 10, 15, 20 por nível | certas e 8 |
| Palavra do dia, 6 tentativas | 40, 35, 30, 25, 20, 15 pela tentativa; `modo: 'dia'`. Outra palavra, depois da do dia: 10, `modo: 'treino'` | 1 ou 0, e 1 |
| Cruzadinha, 7 palavras | 5 por palavra, 2 se usou a dica dela | sem dica, e 7 |
| Grupos de quatro | 10 por grupo achado, mais 10 sem engano | grupos achados, e 4 |
| Sala online | 10, mais 3 por resposta certa | certas e perguntas |

## Tarefas

Cada uma entrega a tela, os testes de tela (`testes/tela/<nome>.spec.ts`, com axe nos dois temas) e testes de unidade para regra nova.

1. **Frases e falas:** `/verdadeiro-ou-falso` e `/quem-disse`. `src/componentes/vf/*`, `src/componentes/disse/*`.
2. **Palavra do dia e Cruzadinha:** `/palavra-do-dia` e `/cruzadinha`. `src/componentes/palavra/*`, `src/componentes/cruzada/*`, `src/nucleo/palavra.ts`, `src/nucleo/cruzada.ts`.
3. **Grupos de quatro e a tela Jogar:** `/grupos-de-quatro` e `/jogar`. `src/componentes/grupos/*`, `src/componentes/jogar/*`.
4. **Trilha e lição:** `/trilha` e `/licao?l=ID`. `src/componentes/trilha/*`, `src/dados/trilha.ts`.
5. **Níveis, missões, Início e Você:** `src/componentes/progresso/*`, `src/componentes/inicio/Inicio.tsx`, `src/componentes/voce/*`, `src/componentes/jogo/Resultado.tsx`, o caminho até os Planos.
6. **Sala online:** `/sala`. `src/componentes/sala/*`, `src/dados/sala.ts`.
7. **Versões da Bíblia** (só as completas, a pedido: Nova Bíblia Viva e Bíblia Portuguesa Mundial, além da Bíblia Livre): `scripts/importar-*`, `scripts/usfm.ts`, `src/dados/biblia.ts`, `src/dados/busca*`, `src/componentes/leitura/*`, `src/componentes/biblia/*`, a parte das versões em `src/app/sobre`.
8. **Pendências:** o dia que fica contado ao desmarcar um trecho do plano; a janela do versículo em tela muito pequena; as dúvidas de digitação da Bíblia Livre, com as outras versões como prova; a privacidade da sala em Sobre.

## Revisão

- [ ] Revisores que não escreveram o código usam o app inteiro em tamanho de celular e tentam quebrar; outro confere cada achado.
- [ ] Todos os testes, construção, sala com várias pessoas no endereço de teste, sem internet no endereço publicado, troca a partir da versão no ar.
