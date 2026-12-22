# Etapa 1: leitura, busca e uso sem internet

> **Para agentes:** usar superpowers:subagent-driven-development ou superpowers:executing-plans. Os passos usam `- [ ]`.

**Objetivo:** app instalável em que a pessoa lê, busca, marca e guarda a Bíblia inteira, com ou sem internet.

**Arquitetura:** site estático do Next.js (`output: 'export'`). O texto vem do USFM original por um importador testado e vira um JSON por livro. O service worker guarda o app; o próprio app guarda os livros no Cache Storage. Dados da pessoa ficam no IndexedDB.

**Ferramentas:** Next 16.5, React 19.3, TypeScript 6, Dexie 4, Serwist 9, Vitest 5, Playwright 1.63.

**Especificação:** `docs/superpowers/specs/2026-12-22-grao-a-grao-design.md`

## Regras gerais

- Texto da interface em português simples. Sem culpa, sem termos técnicos, sem tomar partido.
- Nenhum versículo digitado à mão no código: o texto vem sempre de `public/biblia/`.
- Cores e letras só por variáveis de `src/estilos/base.css`.
- Alvo de toque mínimo de 44 px, contraste AA, foco visível, tudo pelo teclado.
- Animação respeita `data-calmo` no `<html>`.
- Nomes de código em português, sem acento.
- Cada tarefa termina com `npm run conferir` (tipos, lint e testes) sem erro.

## Foco da revisão

1. **Referência fora do comum:** "Jo 3.16", "1 co 13", "sl 23,1-3", "Jó 3", "Judas 5", "João 99:1". Deve abrir ou explicar o que existe.
2. **Versículo unido:** Marcos 5:19 em busca, link, marcação e voz. Deve abrir o bloco 18-19.
3. **Sem espaço ou com dados bloqueados** (navegação privada). A leitura continua, e o app avisa que não consegue guardar.
4. **Backup estranho:** arquivo de outro app, cortado, de formato futuro ou com HTML nas anotações. Nada muda no aparelho, e a mensagem diz o motivo.
5. **Internet cai no meio do download dos livros.** O app continua de onde parou e não diz "pronto" antes da hora.

## Arquivos

```
conteudo/fontes/blivre/   original em zip, versículos da revisão anterior, LEIAME
conteudo/                 correcoes-blivre.json, bloqueios.json, versiculos-do-dia.json
scripts/                  usfm.ts, importar-biblia.ts, montar-sw.ts, servir.mjs, icones.mjs
public/biblia/blivre/     <versao>/<LIVRO>.json (gerado e versionado)
src/conteudo/blivre.json  ficha da tradução (gerada)
src/nucleo/               regras puras: livros, referencia, texto, busca, backup
src/dados/                biblia, banco, ajustes, instalacao
src/componentes/          peças de interface
src/app/                  telas
src/sw/                   service worker
testes/unidade, testes/tela
```

## Tarefa 1: base do projeto

- [ ] `package.json` com `dev`, `biblia`, `build` (next build + montar-sw), `servir`, `testar`, `testar:tela`, `conferir`.
- [ ] `src/estilos/base.css` com as variáveis dos dois temas, tiradas do protótipo.
- [ ] Letras locais por `next/font/local` a partir de `@fontsource-variable/andada-pro` e `gabarito`.
- [ ] Peças: `Icone`, `Botao`, `Tecido`, `Folha`, `Aviso`, `Navegacao`, `Chave`, `Escolha`.

## Tarefa 2: importador

**Produz:** `lerUsfm(texto: string): LivroUsfm`, `npm run biblia`, `src/conteudo/blivre.json`, `public/biblia/blivre/<versao>/*.json`.

- [ ] Testes: 66 livros, 1.189 capítulos, 31.101 marcas; SHA-256 do zip; rodar de novo dá arquivos idênticos.
- [ ] Testes dos casos da tabela de correções da especificação, um por um.
- [ ] Teste: nenhum versículo vazio; nenhum marcador `\` sobra; nenhuma sigla de nota (`N4`, `RP`, `SBL`) no texto.
- [ ] Teste: cada correção exige o texto original exato (`de`); se a fonte mudar, a importação para.

## Tarefa 3: regras de referência e texto

**Produz:**

```ts
codigo(r: Ref): string; lerCodigo(s: string): Ref | null
formatar(r: Ref & { ate?: number }, curto?: boolean): string        // "Salmo 23:2", "Jo 3:16-18"
interpretar(texto: string): Pedido | null
type Pedido = { tipo: 'ok'; l: string; c?: number; v?: number; ate?: number; outros?: string[] }
            | { tipo: 'fora'; mensagem: string; l: string }
textoDe(v: Versiculo): string; normalizar(s: string): string
```

- [ ] Testes: `Jo 3.16`, `João 3,16`, `joao 3 16`, `1co13`, `I Coríntios 13:4-7`, `sl 23`, `Salmo 23`, `Jó 3` → JOB, `Jo 3` → JHN com sugestão de Jó, `Judas 5` → capítulo 1 versículo 5, `João 99` → "João tem 21 capítulos.", `amor` → null, `atos` → livro.

## Tarefa 4: dados no aparelho

**Produz:** `src/dados/biblia.ts` (`carregarLivro`, `acharVerso`, `baixarTudo`, `situacao`), `src/dados/banco.ts` (tabelas e ações), `src/dados/ajustes.ts` (`useAjustes`, `mudar`).

- [ ] Testes com `fake-indexeddb`: marcar, trocar cor, desmarcar, favoritar, anotar, apagar anotação vazia, posição por livro.
- [ ] Teste: `baixarTudo` retoma de onde parou e só conta livro com conteúdo conferido.

## Tarefa 5: uso sem internet (provar antes das telas)

- [ ] `montar-sw.ts` gera `out/sw.js` com a lista do app, sem os livros.
- [ ] Teste de tela: abrir, esperar "pronto", desligar a rede, abrir `/`, `/biblia`, `/ler?l=REV&c=22` e buscar. Tudo funciona.
- [ ] Teste de tela: nova versão mostra o aviso e só troca com o toque.

## Tarefa 6: leitura (`/ler?l=JHN&c=3&v=16`)

- [ ] Texto com número, palavras acrescentadas em itálico, título dos Salmos, notas em folha própria.
- [ ] Toque seleciona; outro toque soma versículos; ações: 5 cores, favoritar, anotar, copiar, compartilhar texto.
- [ ] Faixa do capítulo mostra lido e marcado. Abre onde a pessoa parou.
- [ ] Folha "Letra e tema"; voz por versículo, com aviso se não houver voz em português.
- [ ] Capítulo anterior e próximo, também com as setas do teclado; marca o capítulo como lido ao chegar ao fim.

## Tarefa 7: livros e busca (`/biblia?q=`)

- [ ] A Bíblia inteira, navegável: escolher livro, capítulo e, se quiser, versículo.
- [ ] Livros por testamento e grupo; capítulos em grade, com os lidos preenchidos.
- [ ] Na leitura, tocar no título ("João 15") abre a mesma escolha, sem sair do texto.
- [ ] Um campo só: referência mostra "Ir para"; palavra busca em toda a Bíblia, sem ligar para acento.
- [ ] Busca em Web Worker, com filtro por testamento e livro, termos destacados e total de resultados.
- [ ] Meta: resposta em menos de 150 ms depois de preparada.

## Tarefa 8: Início e Guardados

- [ ] Versículo do dia: 90 referências conferidas, uma por dia, iguais para todos.
- [ ] Continuar lendo, com a faixa do capítulo; convite para instalar; andamento do download.
- [ ] `/guardados`: marcações por cor, favoritos e anotações, com "Desfazer" ao apagar.

## Tarefa 9: Você, backup e Sobre

- [ ] Ajustes, uso sem internet, espaço usado.
- [ ] Exportar por compartilhamento ou arquivo; importar com resumo, juntar ou substituir.
- [ ] Sobre: créditos, licença, lista de correções com antes e depois, fontes das letras.

## Tarefa 10: revisão e publicação

- [ ] Revisores separados: defeitos de código, uso no celular e acessibilidade, fidelidade do texto.
- [ ] Capturas em 360×640, 390×844 e 1280×900, nos dois temas.
- [ ] Publicar uma prévia na Vercel e conferir uso sem internet no endereço real.
