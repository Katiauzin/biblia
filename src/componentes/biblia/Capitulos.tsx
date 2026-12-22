'use client'
import { totalVersiculos } from '@/nucleo/referencia'
import type { InfoLivro } from '@/nucleo/livros'
import { Botao, BotaoIcone } from '../Botao'
import { Chave } from '../Controles'
import { Tecido } from '../Tecido'
import { comCores, estiloDoGrupo, fichaDe } from './cores'
import { andarComSetas } from './setas'
import css from './Capitulos.module.css'

const numeros = (n: number) => Array.from({ length: n }, (_, i) => i + 1)

/** Os capítulos de um livro ou, com `c`, os versículos de um capítulo. */
export function Capitulos({
  livro,
  c,
  atual,
  lidos,
  comVersiculo,
  aoMudarComVersiculo,
  aoVoltar,
  aoCapitulo,
  aoLer,
}: {
  livro: InfoLivro
  c?: number
  /** Capítulo que a pessoa está lendo. */
  atual?: number
  lidos?: ReadonlySet<number>
  comVersiculo: boolean
  aoMudarComVersiculo: (v: boolean) => void
  aoVoltar: () => void
  aoCapitulo: (c: number) => void
  aoLer: (c: number, v?: number) => void
}) {
  const caps = fichaDe(livro.id).versiculos
  const n = c ? totalVersiculos(livro.id, c) : caps.length
  return (
    <div className={`${css.painel} ${comCores}`} style={estiloDoGrupo(livro)} onKeyDown={andarComSetas}>
      <div className={css.topo}>
        <span className={c ? undefined : css.soEstreito}>
          <BotaoIcone rotulo={c && caps.length > 1 ? 'Voltar aos capítulos' : 'Voltar aos livros'} nome="volta" className={css.volta} onClick={aoVoltar} />
        </span>
        <h2 tabIndex={-1} data-titulo>
          {c ? `${livro.singular} ${c}` : livro.nome}
        </h2>
        <span className="sub">
          {n} {c ? 'versículos' : n === 1 ? 'capítulo' : 'capítulos'}
        </span>
      </div>
      <Tecido pesos={caps} cores={(i) => (c ? (c === i + 1 ? 'var(--cor)' : 'var(--palha)') : lidos?.has(i + 1) ? 'var(--cor)' : 'var(--palha)')} altura={24} vao={n > 60 && !c ? 1 : 2} />
      {c ? (
        <Botao variante="ler" cheio className={css.inteiro} onClick={() => aoLer(c)}>
          O capítulo inteiro
        </Botao>
      ) : (
        <>
          <p className={`sub ${css.apoio}`}>{lidos ? 'Os coloridos, com um fio embaixo, você já leu.' : 'Toque em um capítulo.'}</p>
          <Chave rotulo="Escolher também o versículo" ligada={comVersiculo} aoMudar={aoMudarComVersiculo} />
        </>
      )}
      <ol className={css.grade} aria-label={c ? `Versículos de ${livro.singular} ${c}` : `Capítulos de ${livro.nome}`}>
        {numeros(n).map((i) => {
          const lido = !c && lidos?.has(i)
          return (
            <li key={i}>
              <button
                type="button"
                data-celula
                data-n={i}
                className={`${css.celula} ${lido ? css.lido : ''}`}
                aria-current={(!c && atual === i) || undefined}
                onClick={() => (c ? aoLer(c, i) : aoCapitulo(i))}
              >
                <span className="so">{c ? 'Versículo' : 'Capítulo'}</span>
                {i}
                {lido && <span className="so">lido</span>}
              </button>
            </li>
          )
        })}
      </ol>
    </div>
  )
}
