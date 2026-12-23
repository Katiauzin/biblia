# Grão a Grão: desenho do app

> **Decisão de 23/12/2026:** a Bíblia Livre saiu do app. A versão principal, que os jogos, a Trilha e o versículo do dia usam, agora é a Nova Bíblia Viva (`onbv`), e a segunda é a Bíblia Portuguesa Mundial (`bpm`). Onde este documento fala da Bíblia Livre e das correções dela, vale esta nota. O resto continua.

Aprovado em 22/12/2026, com as quatro recomendações: nome Grão a Grão, visual do protótipo, 8 versículos completados com nota e início da etapa 1.

- Protótipo (maquete com dados de exemplo): https://claude.ai/artifact/Qfbi4nhXAU3aiF49p6RNTi
- Telas no Figma: https://www.figma.com/design/W2RluVXg6aKI5slHQJBq3T

## Para que serve

App de Bíblia em português do Brasil, com leitura, quiz e minigames. A pessoa abre todo dia, aprende brincando e volta ao texto bíblico.

- **Público:** jovens e adultos, de iniciantes a quem já lê bastante.
- **Tom:** linguagem simples e acolhedora. Nada soa como cobrança.
- **Neutralidade:** o app não toma partido em temas doutrinários. Diz "66 livros desta edição", porque o número varia entre as tradições.

## Fora desta versão

Login, ranking online, chat, anúncios, pagamentos, IA respondendo teologia e notificações diárias (precisam de servidor).

## O que faria o projeto fracassar

- Escrever versículo de memória ou mudar o texto sem avisar.
- Fazer a pessoa se sentir culpada por parar.
- Perder marcações ou anotações de alguém.
- Dizer "pronto para usar sem internet" quando ainda falta algo.

## Telas

| Tela | Conteúdo | Etapa |
|---|---|---|
| Início | versículo do dia, continuar lendo, convite para instalar | 1 |
| Início | desafio diário, dias da semana, plano em andamento | 4 |
| Bíblia | livros, capítulos, busca por palavra ou referência | 1 |
| Leitura | texto, 5 cores, favoritos, anotações, letra, tema, voz | 1 |
| Guardados | marcações, favoritos e anotações em lista | 1 |
| Você | ajustes, uso sem internet, backup, Sobre | 1 |
| Você | pontos, níveis, medalhas, acertos por tema | 4 |
| Jogar | quiz | 2 |
| Jogar | Quem sou eu?, Complete o versículo, Linha do tempo | 3 |
| Jogar | demais jogos e modo grupo | 5 |
| Planos | os 3 planos e as 3 formas de seguir após uma pausa | 4 |
| Compartilhar | versículo como imagem | 5 |

Uma aba só aparece no menu quando a etapa dela fica pronta.

## Texto bíblico

- **Fonte:** Bíblia Livre, edição porbr2018 do eBible.org, em USFM. O arquivo original fica no projeto, com data e SHA-256. A construção do app nunca baixa o texto da internet.
- **Licença:** CC BY 3.0 Brasil, como dizem as páginas oficiais da edição. Autores: Diego Santos, Mario Sérgio e Marco Teles, fevereiro de 2018.
- **Tamanho conferido:** 66 livros, 1.189 capítulos, 31.101 versículos marcados.
- **Correções:** ficam em uma lista visível e testada, separada do original. O versículo é trocado inteiro, nunca emendado. Cada um mostra uma nota e aparece na tela Sobre.

| Versículos | O que acontece no original | O que o app faz |
|---|---|---|
| At 2:38; Mc 12:36; Lc 7:28, 14:4, 14:5, 21:1; Cl 2:2 | cortados no meio | texto da revisão anterior, com nota |
| At 28:29 | vazio, com nota de que parte dos manuscritos não o traz | texto da revisão anterior, com nota neutra |
| Dt 5:14; 1Rs 12:32; 2Cr 28:9 | cortados nas duas revisões | ficam como estão, com aviso |
| Mt 5:44; 27:35; Lc 9:56; Rm 5:1; 1Co 13:10; 1Tm 5:17 | uma nota do tradutor, ou um pedaço dela, entrou no meio do versículo | a nota vai para o lugar das notas |
| Jr 17:5; 17:23; Lm 1:19; Ez 22:10; Mc 14:70; Rm 16:20 | um sinal da nota ficou solto no versículo | o sinal sai do texto |
| Fim de 14 cartas | uma observação antiga sobre a carta vem junto do último versículo | aparece à parte, e não vai em copiar, compartilhar, voz e busca |
| Mc 5:19 | o texto está dentro do versículo 18 | aparece como "18-19", e a busca por 5:19 abre ali |

A revisão anterior vem do projeto público open-bibles (Bíblia Livre, Textus Receptus, fevereiro de 2018, CC BY 3.0 BR). Erros de digitação do original aparecem como estão. Só ajustamos espaços perto de pontuação e de hífen.

- **Trechos bloqueados:** versículos com falha no arquivo ou que não aparecem em todos os manuscritos antigos ficam em uma lista única, fora de quiz, jogos e versículo do dia.
- **Outras traduções:** cada uma tem pasta e ficha próprias (licença, autores, livros). Marcações e notas usam só livro, capítulo e versículo, então valem para qualquer tradução.

## Estrutura de dados

Todo versículo tem um código único no padrão USFM, como `JHN.3.16`. Ele liga leitura, busca, marcações, quiz e jogos.

```ts
type Ref = { l: string; c: number; v: number }
type Parte = string | { a: string } | { o: string } | { n: string; k?: string } | { r: string }  // texto, palavra acrescentada, observação sobre a carta, nota, citação de outro trecho
type Versiculo = { v: number; ate?: number; p: Parte[]; aviso?: 'revisao' | 'cortado' }
type Capitulo = { titulo?: Parte[]; versos: Versiculo[] }
type Livro = { id: string; capitulos: Capitulo[] }
```

**Vem com o app:** textos bíblicos (um arquivo por livro), ficha da tradução, correções, bloqueios, versículos do dia; depois, perguntas e conteúdo dos jogos. Tudo em JSON, separado do código.

**Fica no aparelho (IndexedDB):** marcações, favoritos, anotações, posição em cada livro, capítulos lidos. Etapas seguintes somam respostas, partidas, planos, dias ativos e medalhas. Letra, tema, voz e animações ficam no `localStorage`, porque precisam valer antes de a tela aparecer.

**Backup:** um arquivo com formato, data e todos os dados. O app confere tudo antes de importar, mostra um resumo e junta com o que já existe. Substituir é opção à parte. Duas anotações diferentes no mesmo versículo viram uma só, com os dois textos.

## Caminhos considerados

1. **Site estático com leitura no aparelho (escolhido).** O Next.js gera arquivos prontos, um service worker guarda o app e o texto fica no cache do aparelho. Funciona sem internet de verdade, é barato e não coleta dados. Em troca, não há lembretes nem sincronização.
2. **Páginas no servidor, uma por capítulo.** Melhor para aparecer no Google, mas 1.189 páginas pesam no uso sem internet e repetem o que o aparelho já tem.
3. **App nativo.** Dá notificações e lojas, mas foge do pedido e exige publicar duas vezes.

## Uso sem internet

- O app inteiro é guardado na primeira visita. Os 66 livros vêm logo depois, com barra de progresso. Se o aparelho estiver em modo de economia de dados, o app pergunta antes.
- "Pronto para usar sem internet" só aparece com os 66 livros conferidos no aparelho.
- Versão nova: aviso "Nova versão disponível" com botão. Nunca recarrega sozinho no meio da leitura.
- iPhone: o Safari pode apagar dados de quem usa só pela aba, e o app instalado guarda em separado. O convite para instalar vem cedo e explica como levar o backup.

## Visual "Trama"

O texto vira tecido: cada passagem gera uma faixa de listras com a largura real das palavras ou dos versículos.

- **Letras:** Andada Pro na leitura, Gabarito na interface.
- **Tintas:** açafrão `#F5B82E`, urucum `#F5814A`, pau-brasil `#A81E57`, anil `#2450A8`, mate `#17694A`, jenipapo `#12313A`, algodão `#E1EAE8`, folha `#FBFCFB`.
- **Escuro:** folha `#132C35`, tela `#0C2027`.
- **Leitura:** um versículo por linha, porque o original não tem parágrafos. Há opção de texto corrido.
- **Animação:** só quando responde a um toque ou abre a tela. "Reduzir animações" desliga tudo e acompanha o ajuste do aparelho.
- **Conforto:** contraste AA, alvos de toque de 44 px ou mais, tudo funciona pelo teclado.

## Quiz, jogos, planos e progresso (etapas 2 a 5)

- **Perguntas:** 150 em 7 temas e 3 níveis. Campos: id, tema, nível, pergunta, 4 alternativas, resposta, explicação, referência e trecho que comprova. Uma IA escreve e outra confere no texto; recomenda-se revisão humana antes de divulgar.
- **Repetição:** primeiro as nunca vistas, depois as respondidas há mais tempo. A posição da certa é sorteada.
- **Pontos:** 10, 15 e 20 por nível. Nunca negativos.
- **Desafio diário:** 5 perguntas, iguais para todos no dia.
- **Sequência:** até 2 dias de pausa não quebram. Total de dias e melhor marca nunca diminuem.
- **Planos:** continuar de onde parou, manter a data final ou seguir a partir de hoje.
- **Jogos:** cada um guarda o que precisa e a referência. O texto do versículo vem sempre da Bíblia do app.

## Etapas

1. Leitura, busca, marcações, backup, Sobre e uso sem internet.
2. Quiz com 150 perguntas e testes automáticos.
3. Quem sou eu?, Complete o versículo e Linha do tempo.
4. Progresso, planos e desafio diário.
5. Demais jogos, modo grupo e compartilhamento.

Ao fim de cada etapa: testes, app aberto em tamanho de celular, correções e uma lista do que testar.

## Anotações (pedido do usuário em 22/12/2026)

Pedido: "conseguir fazer anotações, dentro da área Bíblia, naquela parte, e ter algo com todas elas". Já havia anotação em um versículo e uma lista em Guardados. O que muda:

- **Anotar qualquer parte:** um versículo, vários (seguidos ou não) ou o capítulo inteiro. A anotação fica no trecho escolhido, e não só no primeiro versículo.
- **Na leitura:** o sinal aparece no fim do trecho anotado. No fim do capítulo há a seção "Suas anotações", com todas as daquele capítulo e o botão "Anotar este capítulo".
- **Todas juntas:** a lista Anotações, em Guardados, passa a ser um caderno. O texto da pessoa vem primeiro e o trecho bíblico depois, curto. Tem busca nas anotações, data, ordem por mais recentes ou pela Bíblia (com o nome do livro separando) e os botões Editar, Compartilhar e Apagar.
- **Nova anotação:** botão no caderno que deixa escolher o trecho e escrever ali mesmo.
- **Caminho curto:** a tela Bíblia mostra os botões Anotações e Guardados, com as quantidades.

Dados: a chave da anotação é o código do trecho, em `src/nucleo/trecho.ts`: `JHN.3` (capítulo), `JHN.3.16` ou `JHN.3.16-18,20`. As anotações antigas, de um versículo, continuam valendo sem conversão. Cada trecho tem uma anotação. O backup continua no formato 1 e aceita os trechos.

Fica de fora: anotação solta, sem trecho bíblico, e texto com formatação.
