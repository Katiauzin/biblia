'use client'
import { useEffect, useId, useRef, useState } from 'react'
import { LIVROS, NOME_TESTAMENTO, type InfoLivro, type Testamento } from '@/nucleo/livros'
import { Tecido } from '../Tecido'
import { comCores, estiloDoGrupo, fichaDe, tinta } from './cores'
import { andarComSetas } from './setas'
import css from './ListaLivros.module.css'

const TESTAMENTOS = (['AT', 'NT'] as const).map((id) => {
  const livros = LIVROS.filter((l) => l.testamento === id)
  return { id, livros, grupos: [...new Set(livros.map((l) => l.grupo))].map((nome) => ({ nome, livros: livros.filter((l) => l.grupo === nome) })) }
})
const MAIOR = Math.max(...LIVROS.map((l) => fichaDe(l.id).letras))

export type Lidos = ReadonlyMap<string, ReadonlySet<number>>
interface Comum {
  lidos: Lidos
  /** Livro aberto agora. */
  atual?: string
  aoAbrir: (l: string) => void
}

function Livro({ livro, lidos, atual, aoAbrir }: Comum & { livro: InfoLivro }) {
  const { letras, versiculos } = fichaDe(livro.id)
  const meus = lidos.get(livro.id)
  const n = versiculos.length
  return (
    <li>
      <button type="button" className={css.livro} data-celula data-l={livro.id} aria-current={atual === livro.id || undefined} style={estiloDoGrupo(livro)} onClick={() => aoAbrir(livro.id)}>
        {livro.nome}
        <span className="so">
          {n} {n === 1 ? 'capítulo' : 'capítulos'}
          {meus && `, ${meus.size} ${meus.size === 1 ? 'lido' : 'lidos'}`}
        </span>
        {/* O comprimento acompanha o tamanho do livro; cada fio é um capítulo. */}
        <span className={css.fios} style={{ width: `${Math.max(5, Math.sqrt(letras / MAIOR) * 100)}%` }}>
          <Tecido pesos={versiculos} cores={(i) => (meus?.has(i + 1) ? 'var(--cor)' : 'var(--palha)')} altura={10} vao={n > 100 ? 0 : 1} />
        </span>
      </button>
    </li>
  )
}

/** Os livros achados pelo nome, sem divisões. */
export function LivrosAchados({ livros, ...resto }: Comum & { livros: InfoLivro[] }) {
  return (
    <ul className={`${css.grade} ${comCores}`} onKeyDown={andarComSetas}>
      {livros.map((l) => (
        <Livro key={l.id} livro={l} {...resto} />
      ))}
    </ul>
  )
}

/** Os 66 livros, por testamento e grupo, com o salto entre os dois testamentos sempre à mão. */
export function ListaLivros(props: Comum) {
  const id = useId()
  const [onde, setOnde] = useState<Testamento>('AT')
  const novo = useRef<HTMLElement>(null)

  useEffect(() => {
    // Conta como "Novo Testamento" quando ele passa do meio da tela.
    const o = new IntersectionObserver(([e]) => setOnde(e.isIntersecting ? 'NT' : 'AT'), { rootMargin: '-50% 0px -49% 0px' })
    o.observe(novo.current!)
    return () => o.disconnect()
  }, [])

  const ir = (t: Testamento) => {
    const h = document.getElementById(id + t)!
    h.closest('section')!.scrollIntoView({ behavior: document.documentElement.dataset.calmo === 'true' ? 'auto' : 'smooth', block: 'start' })
    h.focus({ preventScroll: true })
  }

  return (
    <div className={comCores} onKeyDown={andarComSetas}>
      <nav className={css.salto} aria-label="Testamentos">
        {TESTAMENTOS.map((t) => (
          <button key={t.id} type="button" aria-current={onde === t.id || undefined} onClick={() => ir(t.id)}>
            {NOME_TESTAMENTO[t.id]}
          </button>
        ))}
      </nav>
      {TESTAMENTOS.map((t) => (
        <section key={t.id} ref={t.id === 'NT' ? novo : undefined} className={css.testamento} aria-labelledby={id + t.id}>
          <div className={css.faixa}>
            <Tecido pesos={t.livros.map((l) => fichaDe(l.id).letras)} cores={(i) => tinta(t.livros[i].grupo)} altura={44} vao={2} />
          </div>
          <div className={css.cabeca}>
            <h2 id={id + t.id} tabIndex={-1}>
              {NOME_TESTAMENTO[t.id]}
            </h2>
            <span className="sub">{t.livros.length} livros</span>
          </div>
          {t.grupos.map(({ nome: grupo, livros }) => (
            <div key={grupo} className={css.grupo}>
              {/* "Atos" e "Apocalipse" são grupo e livro ao mesmo tempo: o nome aparece uma vez só. */}
              <h3 id={id + grupo.replaceAll(' ', '-')} className={livros[0].nome === grupo ? 'so' : undefined}>
                {grupo}
              </h3>
              <ul className={css.grade} aria-labelledby={id + grupo.replaceAll(' ', '-')}>
                {livros.map((l) => (
                  <Livro key={l.id} livro={l} {...props} />
                ))}
              </ul>
            </div>
          ))}
        </section>
      ))}
    </div>
  )
}
