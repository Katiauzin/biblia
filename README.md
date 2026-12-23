# Grão a Grão

App de Bíblia em português do Brasil. A pessoa lê, busca, marca e anota a Bíblia inteira, com ou sem internet. Quiz, jogos, planos e progresso chegam nas próximas etapas.

- **Sem login:** tudo o que a pessoa guarda fica no aparelho dela, com backup em arquivo.
- **Instalável:** funciona como aplicativo no celular e no computador.
- **Texto:** duas versões completas, com 66 livros cada uma. A Biblica® Open Nova Bíblia Viva 2007 (CC BY-SA 4.0) é a dos jogos e vem para o aparelho sozinha. A Bíblia Portuguesa Mundial (domínio público) vem quando a pessoa pede. As fontes e licenças estão em `conteudo/fontes/`.

## Rodar

Precisa do Node 22 ou mais novo.

```bash
npm install
```

```bash
npm run dev
```

O modo de desenvolvimento não guarda o app para uso sem internet. Para testar isso, monte e sirva a versão final:

```bash
npm run build && npm run servir
```

## Conferir

```bash
npm run conferir
```

Confere tipos, estilo do código e regras, incluindo o texto bíblico inteiro contra o arquivo original. Os testes de tela usam a versão montada:

```bash
npm run build && npm run testar:tela
```

## Onde fica cada coisa

| Pasta | O que tem |
|---|---|
| `conteudo/` | texto original, ajustes de cada versão, numeração, trechos bloqueados, perguntas, jogos e versículos do dia |
| `scripts/` | importação da Bíblia, ícones e uso sem internet |
| `public/biblia/` | texto gerado, um arquivo por livro |
| `src/nucleo/` | regras sem tela: referências, busca, backup |
| `src/dados/` | o que é guardado no aparelho |
| `src/componentes/` e `src/app/` | telas |
| `testes/` | testes de regras e de tela |
| `docs/` | desenho aprovado e planos |

## Texto bíblico

O texto nunca é digitado à mão. `npm run biblia` lê o arquivo original de cada versão em `conteudo/fontes/` e gera os arquivos do app. A importação só acerta espaços. O que tem número diferente do que o app usa (`conteudo/numeracao.json`), ou sobrou no original, está em `conteudo/ajustes-*.json` com o motivo, e também aparece na tela Sobre. Se o original mudar, a importação para em vez de adivinhar.

O que as perguntas, os jogos e a Trilha põem entre aspas tem que estar na Nova Bíblia Viva, palavra por palavra. `npm run citacoes` confere.

Para somar outra tradução, inclua a fonte em `conteudo/fontes/`, com a licença, e o nome dela em `scripts/importar-biblia.ts` (`FONTES`), `src/nucleo/versoes.ts` e `src/dados/biblia.ts`. A importação gera uma pasta própria em `public/biblia/` e uma ficha em `src/conteudo/`. Marcações e anotações usam só livro, capítulo e versículo, então valem para qualquer tradução. Não inclua texto protegido sem autorização.
