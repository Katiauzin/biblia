# Bíblia Portuguesa Mundial

**Bíblia Portuguesa Mundial** (`porbrbsl`), sigla BPM no app

- Licença: domínio público
- Aviso dos autores no `copr.htm`: “Este é um rascunho de tradução da Bíblia Sagrada e ainda em revisão. Por favor, relate problemas e sugestões de melhoria para porbrbsl@eBible.org.” Antes se chamava “Bíblia Sagrada livre para o mundo”.
- Página: https://ebible.org/details.php?id=porbrbsl
- Arquivo: `porbrbsl_usfm.zip`, com fontes de 13/10/2026, baixado em 22/12/2026 de https://ebible.org/Scriptures/porbrbsl_usfm.zip
- SHA-256: `d8ce1748dd5321ad021b477018ec90cd4ba1f6a92b18a1494766d356315c9691`

O arquivo está aqui como foi baixado. Não edite.

O texto ainda muda na origem. Para trocar por um arquivo mais novo, confira o SHA-256 em `scripts/importar-biblia.ts` e rode os testes de `testes/unidade/importacao.test.ts`: eles comparam cada versículo com o original.

O que muda no texto: só os espaços. As quebras de parágrafo e de poesia e os estilos de letra não entram. Os outros 15 livros que o arquivo traz ficam de fora. Números diferentes dos que o app usa (`conteudo/numeracao.json`), o que sobrou de um programa no texto e versículos que só existem em nota estão em `conteudo/ajustes-bpm.json`, cada um com o motivo. A tela Sobre (`src/app/sobre/Versoes.tsx`) mostra essa lista.

Para gerar os arquivos do app: `npm run biblia`.
