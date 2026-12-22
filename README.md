# Grão a Grão

App de Bíblia em português do Brasil. A pessoa lê, busca, marca e anota a Bíblia inteira, com ou sem internet. Quiz, jogos, planos e progresso chegam nas próximas etapas.

- **Sem login:** tudo o que a pessoa guarda fica no aparelho dela, com backup em arquivo.
- **Instalável:** funciona como aplicativo no celular e no computador.
- **Texto:** Bíblia Livre, edição porbr2018 do eBible.org, com 66 livros, sob a licença CC BY 3.0 Brasil.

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
| `conteudo/` | texto original, correções, trechos bloqueados e versículos do dia |
| `scripts/` | importação da Bíblia, ícones e uso sem internet |
| `public/biblia/` | texto gerado, um arquivo por livro |
| `src/nucleo/` | regras sem tela: referências, busca, backup |
| `src/dados/` | o que é guardado no aparelho |
| `src/componentes/` e `src/app/` | telas |
| `testes/` | testes de regras e de tela |
| `docs/` | desenho aprovado e planos |

## Texto bíblico

O texto nunca é digitado à mão. `npm run biblia` lê `conteudo/fontes/blivre/porbr2018_usfm.zip`, aplica as correções de `conteudo/correcoes-blivre.json` e gera os arquivos. Cada correção guarda o texto de antes, o de depois e o motivo, e aparece na tela Sobre. Se o original mudar, a importação para em vez de adivinhar.

Para somar outra tradução, inclua a fonte em `conteudo/fontes/`, com a licença, e gere uma pasta própria em `public/biblia/` e uma ficha em `src/conteudo/`. Marcações e anotações usam só livro, capítulo e versículo, então valem para qualquer tradução. Não inclua texto protegido sem autorização.
