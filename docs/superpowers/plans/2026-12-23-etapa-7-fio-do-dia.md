# Etapa 7: Fio do dia, Guardar de cor, Rever e um Início que tem fim

Veio de uma pesquisa sobre os melhores apps de Bíblia, jogos cristãos e devocionais. O que se aproveita é a ideia, nunca a aparência, os nomes, os ícones ou os textos deles.

**O que muda para a pessoa:** hoje o versículo do dia só pode ser lido, compartilhado ou favoritado. Passa a ser o começo de um momento curto (ler, pensar, orar), que pode virar um versículo guardado de cor, que volta em outro dia. O Início mostra um bloco só, e ele acaba.

## Regras para todas as telas

- Português simples, sem culpa, sem cobrança. Nunca "atrasado", "faltam", "incompleto", "dominado", "esquecido" ou "você deve". Sem travessão, rótulo em maiúsculas, ponto no meio ou seta em botão.
- Neutro entre igrejas. As perguntas não afirmam nada sobre o texto. Nada de "o que Deus está lhe dizendo?".
- Nunca escrever versículo de memória. O texto vem sempre da Bíblia do aparelho.
- **Atrás do texto bíblico, fundo liso.** Trama só na borda, no botão ou no que informa.
- Texto da Bíblia na letra da leitura; pergunta nossa na letra dos títulos, em outro lugar da tela. Ninguém pode confundir uma com a outra.
- Orar e pensar não valem pontos, e nada da oração é escrito nem guardado.
- Alvos de 44 px, foco visível, teclado, leitor de tela, `prefers-reduced-motion` e a opção do app. Cabe em 320 px, 390 px, deitado e no computador; e com a letra a 200% (195 px).
- Nenhuma tela espera para sempre pelo aparelho: `useConsulta` e `semEsperar`.
- Um toque duplo não pula etapa (`useUmToqueSo`). Sair no meio e voltar continua de onde parou.

## O que já está pronto (não mudar sem combinar)

| Onde | O que |
|---|---|
| `src/nucleo/fio.ts` | `PASSOS` (ler, pensar, orar, pronto), `Fio`, `fioDoDia`, `parteEscolhida`, `fioQueFica` |
| `src/dados/fioDoDia.ts` | `PASSAGENS`, `fioDe(data)`: passagem, tipo e pergunta do dia |
| `src/dados/fio.ts` | `useFio(dia)`, `guardarFio(f)`: no fim, conta o dia e a missão de ler |
| `src/nucleo/decor.ts` | `cortes`, `faltas`, `primeirasLetras`, `MAX_PALAVRAS`, `PASSOS_DE_COR` |
| `src/nucleo/rever.ts` | `INTERVALOS` 1, 3, 7, 15, 30; `POR_DIA` 5; `Revisao`; `deHoje`; `depois` |
| `src/dados/rever.ts` | `useRever`, `lerDeHoje`, `errou`, `revisto`, `tirarDaLista`, `guardarPassoDeCor`, `itemDeCor` |
| banco, versão 3 | tabelas `fios` e `rever`, já no backup e na junção de aparelhos |

Itens de `rever`: `quiz/<id>`, `vf/<id>`, `lacuna/<id>`, `disse/<id>`, `licao/<id da lição>/<número do exercício, do zero>`, `decor/<código do versículo>`.

## 1. Fio do dia: `/fio`

X no alto à esquerda, três pontos de costura que mostram o passo, um botão grande embaixo. Sem relógio, sem pontos.

1. **Ler.** A passagem inteira (4 a 12 versículos), na versão e na letra que a pessoa usa. O versículo do dia com o destaque que a leitura já usa. "Ouvir" no alto (`useVoz`). No fim, o link "Abrir o capítulo". Botão "Continuar".
2. **Pensar.** O versículo do dia grande, com as palavras tocáveis. "Toque onde começa e onde termina a parte que chamou sua atenção." A escolha vira um retalho. Para leitor de tela e teclado, os pedaços entre pontuações em uma lista de escolha. Embaixo, a pergunta. "Escrever" abre um campo opcional que guarda como anotação da passagem (`anotar`, com rascunho). "Continuar" funciona sem escolher nem escrever.
3. **Orar.** Fundo escuro e parado. A parte escolhida grande (sem escolha, o versículo). "Obrigado por...", "Me ajuda com...", "Hoje quero lembrar de...". Apoio: "Com estas palavras ou com as suas. Se preferir, fique um minuto em silêncio." Botão "Terminar".

**Fim:** a parte em um pano, "Leve esta frase com você", e as saídas "Guardar de cor", "Compartilhar" e "Voltar ao Início".
**No Início:** o botão principal do versículo passa a ser "Ler, pensar e orar", com "uns 3 minutos". A referência vira o link que abre a Bíblia. Feito: a parte escolhida, "Feito hoje" e "Reler". No meio: "Continuar". Quem abre o app em outro dia não vê o fio de ontem.

## 2. Guardar de cor: `/de-cor?ref=JHN.3.16`

Um passo por vez, e dá para parar em qualquer um. Sem digitar, sem porcentagem, sem placar, sem pontos.

- **Abertura:** o versículo inteiro, "Leia uma vez, em voz alta se puder", com "Ouvir". Botão "Começar". Com mais de 30 palavras, oferece as partes (frases) para escolher.
- **1, Completar:** faltam de 3 a 5 palavras, soltas embaixo como retalhos. Errou, o retalho volta; depois de dois erros, o certo ganha uma borda.
- **2, Montar:** os pedaços para pôr na ordem, com a peça do Versículo embaralhado.
- **3, Primeira letra:** cada palavra vira a primeira letra e um risco. A pessoa diz e toca nas que não vieram. "Precisei ver 2 palavras", sem julgamento.
- **4, De cor:** um pano cobre o texto. "Diga o versículo e depois levante o pano." Sobe pedaço por pedaço. "Lembrei" ou "Quero treinar mais", e nenhum tira nada.
- **O bordado** do versículo, uma listra por palavra, cresce a cada passo: riscado, metade, cheio, com franja.
- **Fim:** o versículo, "Ler o capítulo", "Compartilhar" e "Ele volta amanhã, para você lembrar".
- **Entradas:** no menu do versículo na leitura; no fim do Fio do dia; em "Para guardar", no fim da lição; em Jogar, parte "Versículos", com a lista da pessoa e seis sugestões de até 20 palavras.
- **Guardados** ganha a aba "De cor".
- Treina na versão que a pessoa lê, e guarda qual foi. Respeita `conteudo/bloqueios.json` nas sugestões.
- Não entra em `JOGOS`: a medalha dos jogos, a missão e a sala usam essa lista.

## 3. Para rever hoje: `/rever`

- No máximo 5 por dia, um por vez, com as telas que já existem. Abertura: "Isto você já viu. Vamos passar a agulha de novo?"
- Acertou: a explicação de sempre e "Volta daqui a 7 dias" (no último, "Este já ficou"). Errou: a resposta, o versículo e "Ler na Bíblia", e "Volta amanhã". Em cada item, "Tirar da lista".
- Fim: "Costura reforçada", com os versículos e "Ler" em cada um. Conta o dia e a missão de jogar.
- Quiz, Verdadeiro ou falso, Complete, Quem disse e lição chamam `errou()` no primeiro erro de cada item.

## 4. Início com um bloco só

Quem volta vê: versículo do dia; **Para hoje**; sua semana; atalhos Planos e Guardados; instalar e livros no aparelho só enquanto fizerem falta.

**Para hoje:** até 4 linhas: Ler (o trecho do plano, ou onde parou), Lição, Jogar e Rever (só quando há). A primeira por fazer fica aberta, com pano, uma frase e botão grande; as outras em uma linha tocável. Feita, vira um retalho pronto e a próxima abre. Com as três missões feitas: "Por hoje está costurado. Até amanhã.", com o link "Quero mais" para Jogar. Nada fica travado.

**Primeira visita:** versículo do dia e "Por onde começar", com três saídas: "Ler a Bíblia aos poucos", "Aprender com lições curtas" e "Brincar", e o link "Ver os 66 livros".

Saem como blocos: Continuar lendo, Missões, cartão da Trilha. Tudo continua a um toque. Meta: até 1.300 px para quem volta, em 390 px.

## 5. Acabamento que veio da pesquisa

- Leitura: tela acesa por 5 minutos desde o último toque ou rolagem; quatro tamanhos prontos (Compacto, Padrão, Grande, Baixa visão) acima do controle fino; "uns 4 minutos" ao lado do capítulo; "Anterior" mais leve do que "Próximo"; na voz, voltar um versículo e repetir o trecho.
- Você: engrenagem no alto que leva a `/ajustes` (Ajustes, Sem internet, Versões, Backup, Sobre). Você fica só com o progresso. Os endereços antigos (`/voce#backup` e parecidos) continuam funcionando.
- Medalha também para 7 dias no total, para quem lê só aos domingos.
- Lembrar de guardar uma cópia: um cartão no fim do Início só com 10 anotações ou 30 dias, e de novo a cada 60 dias com coisa nova. "Seu pano está grande. Quer guardar uma cópia?" "Agora não" some por 30 dias.
- Jogar: no alto, "Jogar de novo" com os dois últimos, e "Jogue quanto quiser. Aqui não tem vidas, espera nem anúncio."
- Trilha: aberta a parte da vez; as outras recolhidas em uma faixa com nome e fios.
- Lição: menos vazio entre a pergunta e as alternativas.
- Início: "Cada listra é uma palavra do versículo" só nas três primeiras visitas; depois, ao tocar no pano.

## Depois

"Onde está?" (achar o lugar do versículo) e as brincadeiras de sala do Modo grupo.
