import Link from 'next/link'
import type { ReactNode } from 'react'
import { Etiqueta } from '@/componentes/versoes/Etiqueta'
import { enderecoLeitura, formatar, lerCodigo } from '@/nucleo/referencia'
import type { AjusteDaVersao } from '@/nucleo/tipos'
import { infoVersao, type IdVersao } from '@/nucleo/versoes'
import daBpm from '../../../conteudo/ajustes-bpm.json'
import daOnbv from '../../../conteudo/ajustes-onbv.json'
import css from './sobre.module.css'
import { VerSecao } from './VerSecao'

const EM_TODAS = [
  'As quebras de parágrafo e de poesia ficaram de fora: na leitura, cada versículo começa em uma linha.',
  'As letras especiais do original, como o itálico, viraram letra comum.',
  'As notas do tradutor abrem no sinal que aparece no meio do versículo.',
  'Quem está falando, em Cântico dos Cânticos, e as letras hebraicas do Salmo 119 aparecem em cima do versículo. Eles não vão junto quando você copia, compartilha ou ouve.',
  'Os nomes dos cinco livros dos Salmos e os títulos compridos dos livros ficaram de fora.',
  'Fora o que está nesta lista, só acertamos espaços.',
]

/** As versões do app: quem fez, a licença e o que mudou. O aviso da Biblica tem que aparecer como ela escreveu. */
export const Versoes = () => (
  <section id="versoes" className={`${css.bloco} ${css.versoes}`} aria-labelledby="texto">
    <VerSecao nome="versoes" />
    <h2 id="texto">Texto bíblico</h2>
    <p>As duas versões estão completas, com os 66 livros. Os jogos, a Trilha e o versículo do dia usam a Nova Bíblia Viva. Até dezembro de 2026, o app usava outra tradução. Na leitura, você troca de versão na etiqueta que fica em cima do texto.</p>

    <Versao id="onbv" ajustes={daOnbv as AjusteDaVersao[]} mais={['Acertamos erros claros de digitação, como um hífen que faltava. Cada um está nesta lista.']}>
      <div className={css.aviso}>
        <p>Biblica® Open Nova Bíblia Viva™</p>
        <p>Copyright © 2007, 2010 by Biblica, Inc.</p>
        <p>“Biblica” é uma marca registrada na Oficina de Patentes e Marcas dos Estados Unidos por Biblica, Inc. Usado com permissão.</p>
        <p lang="en">“Biblica” is a trademark registered in the United States Patent and Trademark Office by Biblica, Inc. Used with permission.</p>
      </div>
      <dl className={css.ficha}>
        <dt>Licença</dt>
        <dd>
          <a href="https://creativecommons.org/licenses/by-sa/4.0/deed.pt-br">Creative Commons Atribuição-CompartilhaIgual 4.0 Internacional</a>. O texto que está no app, com as mudanças daqui de baixo, tem a mesma licença. Os trechos dele nos jogos, nas lições e nas imagens também.
        </dd>
        <dt>Obra original</dt>
        <dd>
          <span lang="en">
            The original Work by its copyright holders is available for free at <a href="https://www.biblica.com">www.biblica.com</a> and <a href="https://open.bible">open.bible</a>.
          </span>{' '}
          Isto é: quem tem os direitos oferece a obra original de graça nesses dois endereços.
        </dd>
        <dt>Fonte</dt>
        <dd>
          <a href="https://ebible.org/details.php?id=poronbv">eBible.org</a>, baixada em 22 de dezembro de 2026
        </dd>
      </dl>
      <p>A Biblica não participou das mudanças abaixo nem deste app.</p>
    </Versao>

    <Versao id="bpm" ajustes={daBpm as AjusteDaVersao[]} mais={['Os livros que não fazem parte dos 66, como Tobias e Macabeus, ficaram de fora.', 'As passagens parecidas que o texto cita aparecem pequenas, no meio do versículo.', 'As letras hebraicas do Salmo 119 vinham escritas só com maiúsculas.']}>
      <dl className={css.ficha}>
        <dt>Licença</dt>
        <dd>Domínio público: qualquer pessoa pode usar e copiar.</dd>
        <dt>Situação</dt>
        <dd>
          É um rascunho, ainda em revisão. O arquivo original trazia recados de um programa de inteligência artificial no meio do texto, sinal de que ele foi usado na tradução. Se você encontrar um erro no texto, quem cuida da tradução pede que escreva para <span className={css.endereco}>porbrbsl@eBible.org</span>.
        </dd>
        <dt>Fonte</dt>
        <dd>
          <a href="https://ebible.org/details.php?id=porbrbsl">eBible.org</a>, baixada em 22 de dezembro de 2026
        </dd>
      </dl>
    </Versao>
  </section>
)

function Versao({ id, ajustes, mais = [], children }: { id: IdVersao; ajustes: AjusteDaVersao[]; mais?: string[]; children: ReactNode }) {
  const { nome, curto } = infoVersao(id)
  return (
    <article className={css.outra}>
      <Etiqueta versao={id} />
      <h3>{nome}</h3>
      {children}
      <details className={css.grupo}>
        <summary>
          <h4>
            O que mudou <span className="so">na {curto}</span>
          </h4>
          <span>{EM_TODAS.length + mais.length + ajustes.length}</span>
        </summary>
        <ul className={css.mudancas}>
          {[...mais, ...EM_TODAS].map((m) => (
            <li key={m}>{m}</li>
          ))}
          {ajustes.map((a) => (
            <Mudanca key={a.ref} a={a} />
          ))}
        </ul>
      </details>
    </article>
  )
}

/** O número de antes pode não existir no app: o caminho leva para onde o texto ficou. */
function Mudanca({ a }: { a: AjusteDaVersao }) {
  const onde = lerCodigo(('para' in a && a.para) || a.ref)!
  return (
    <li>
      <Link href={enderecoLeitura(onde)}>{formatar(onde)}</Link> {a.motivo}
    </li>
  )
}
