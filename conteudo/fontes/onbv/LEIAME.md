# Biblica® Open Nova Bíblia Viva 2007

**Biblica® Open Nova Bíblia Viva 2007** (`poronbv`), sigla ONBV no app

O aviso que a licença pede, como está no `copr.htm` do arquivo:

> Biblica® Open Nova Bíblia Viva™
> Copyright © 2007, 2010 by Biblica, Inc.
> “Biblica” é uma marca registrada na Oficina de Patentes e Marcas dos Estados Unidos por Biblica, Inc. Usado com permissão.
> “Biblica” is a trademark registered in the United States Patent and Trademark Office by Biblica, Inc. Used with permission.

- The original Work by its copyright holders is available for free at www.biblica.com and open.bible.
- Licença: Creative Commons Atribuição-CompartilhaIgual 4.0 Internacional, https://creativecommons.org/licenses/by-sa/4.0
- Página: https://ebible.org/details.php?id=poronbv
- Arquivo: `poronbv_usfm.zip`, com fontes de 20/05/2025, baixado em 22/12/2026 de https://ebible.org/Scriptures/poronbv_usfm.zip
- SHA-256: `5c6a40e11c423fd0c36f693a30e99ce8cf06587779493bea8691a2cf9d0612fe`

O arquivo está aqui como foi baixado. Não edite.

O que a licença pede, e onde está:

- Manter o título como é: `src/nucleo/versoes.ts`.
- O aviso acima, a frase sobre a obra original e a lista do que mudamos: `src/app/sobre/Versoes.tsx`.
- Publicar o texto mudado com a mesma licença. Vale para `public/biblia/onbv` e está dito na tela Sobre.
- Deixar claro que a Biblica não aprovou as mudanças: também na tela Sobre.

O que muda no texto: os espaços e os erros claros de digitação, cada um registrado em `conteudo/ajustes-onbv.json`. As quebras de parágrafo e de poesia e os estilos de letra não entram. Os três versículos com número diferente do que o app usa (`conteudo/numeracao.json`) e as duas notas que entraram em Filipenses 1:16-17 estão em `conteudo/ajustes-onbv.json`, cada um com o motivo. Se mudar algo, atualize a lista da tela Sobre.

Para gerar os arquivos do app: `npm run biblia`.
