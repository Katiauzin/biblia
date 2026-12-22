'use client'
import { useSearchParams } from 'next/navigation'
import { memo, useDeferredValue, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import type { NotaDoCapitulo } from '@/dados/banco'
import { infoLivro } from '@/nucleo/livros'
import { totalCapitulos } from '@/nucleo/referencia'
import { compararTrechos, type Trecho } from '@/nucleo/trecho'
import { comCores, estiloDoGrupo, fichaDe } from '../biblia/cores'
import { Campo } from '../biblia/Campo'
import { Botao } from '../Botao'
import { useAgora } from '../inicio/useAgora'
import { Tecido } from '../Tecido'
import { Anotada } from './Anotada'
import css from './Caderno.module.css'
import { Faltam, Ordem } from './Partes'
import { procurar, quando, semBusca, type Achada } from './procurar'
import { capituloAberto, useLivros } from './useGuardados'

const anotacoes = (n: number) => `${n} ${n === 1 ? 'anotação' : 'anotações'}`

/** Na primeira vez, o começo aparece logo e o resto vem em seguida. Na volta da leitura, tudo de uma vez, para a rolagem achar o lugar. */
const COMECO = 20
let jaAbriu = false

interface Props {
  notas: readonly NotaDoCapitulo[]
  ordem?: string
  /** O código do trecho da anotação que acabou de ser feita aqui. */
  nova?: string
  aoMostrar: () => void
  aoNova: () => void
  aoEditar: (t: Trecho) => void
}

/** Tudo o que a pessoa escreveu, com busca, na ordem das mais recentes ou da Bíblia. */
export function Caderno({ notas, ordem, nova, aoMostrar, aoNova, aoEditar }: Props) {
  const agora = useAgora()
  const [texto, digitar, gravar] = useBuscaNoEndereco()
  const busca = useDeferredValue(texto.trim())
  const naOrdem = useMemo(() => (ordem ? [...notas].sort((a, b) => compararTrechos(a.trecho, b.trecho)) : notas), [notas, ordem])
  const [comeco] = useState(() => (jaAbriu || busca ? naOrdem : naOrdem.slice(0, COMECO)))
  const lista = useDeferredValue(naOrdem, comeco)
  const achadas = useMemo(() => (busca ? procurar(lista, busca) : null), [lista, busca])
  const { pronto, falhas, tentar } = useLivros(useMemo(() => naOrdem.filter((n) => n.trecho.vs.length).map((n) => n.trecho.l), [naOrdem]))
  useEffect(() => {
    jaAbriu = true
  }, [])
  // Quem acabou de escrever vê onde a anotação ficou, em qualquer ordem.
  useEffect(() => {
    const li = nova && document.querySelector(`[data-item="${nova}"]`)
    if (!li) return
    li.scrollIntoView({ block: 'center' })
    li.querySelector('a')!.focus({ preventScroll: true })
    aoMostrar()
  }, [nova, lista, aoMostrar])

  return (
    // O endereço só acompanha a busca depois de uma pausa. Quem sai antes leva a busca inteira.
    <div className={comCores} onClickCapture={gravar}>
      <div className={css.topo}>
        <Botao icone="mais" onClick={aoNova}>
          Nova anotação
        </Botao>
        <form
          role="search"
          onSubmit={(e) => {
            e.preventDefault()
            // No celular, a tecla de buscar só fecha o teclado: o que foi achado já está na tela.
            ;(document.activeElement as HTMLElement | null)?.blur()
          }}
        >
          <Campo rotulo="Procurar nas suas anotações" exemplo="Procurar nas anotações" valor={texto} aoMudar={digitar} />
        </form>
        <Ordem lista="notas" ordem={ordem} q={texto} />
      </div>
      {/* Fica sempre na página, para o leitor de tela anunciar cada total. */}
      <p role="status" className={css.total}>
        {busca && (!achadas ? 'Digite pelo menos duas letras.' : achadas.size ? `${anotacoes(achadas.size)} com “${busca}”` : `Nenhuma anotação com “${busca}”`)}
      </p>
      {achadas?.size === 0 && (
        <div className={css.nada}>
          <p>Tente uma palavra só ou apenas o começo dela. Também dá para procurar pelo livro ou pelo capítulo.</p>
          <Botao variante="contorno" onClick={() => digitar('')}>
            Ver todas
          </Botao>
        </div>
      )}
      {falhas.size > 0 && <Faltam aoTentar={tentar} />}
      <div style={pronto ? undefined : { visibility: 'hidden' }}>
        <Lista notas={lista} achadas={achadas} separada={Boolean(ordem)} agora={agora} falhas={falhas} aoEditar={aoEditar} />
      </div>
    </div>
  )
}

interface DaLista {
  notas: readonly NotaDoCapitulo[]
  achadas: ReadonlyMap<NotaDoCapitulo, Achada> | null
  /** Com o nome de cada livro em cima das anotações dele. */
  separada: boolean
  agora: Date | null
  /** Muda também quando um livro abre. */
  falhas: ReadonlySet<string>
  aoEditar: (t: Trecho) => void
}

/** Só redesenha quando a lista muda, e não a cada letra digitada. */
const Lista = memo(function Lista({ notas, achadas, separada, agora, falhas, aoEditar }: DaLista) {
  // As que a busca não achou continuam na página, escondidas: mostrar centenas de volta fica imediato.
  const itens = (notas: readonly NotaDoCapitulo[], Titulo: 'h2' | 'h3') => (
    <ul>
      {notas.map((nota) => {
        const { l, c } = nota.trecho
        const achada = achadas?.get(nota)
        return (
          <li key={nota.ref} className={css.item} data-item={nota.ref} hidden={Boolean(achadas && !achada)}>
            <Anotada nota={nota} {...(achada ?? semBusca(nota))} dia={agora ? quando(nota.em, agora) : ''} cap={capituloAberto(l, c)} falhou={falhas.has(l)} Titulo={Titulo} aoEditar={aoEditar} />
          </li>
        )
      })}
    </ul>
  )
  if (!separada) return itens(notas, 'h2')
  return porLivro(notas).map(([l, doLivro]) => <DoLivro key={l} l={l} achadas={achadas ? doLivro.filter((n) => achadas.has(n)) : doLivro} itens={itens(doLivro, 'h3')} />)
})

function porLivro(lista: readonly NotaDoCapitulo[]): [string, NotaDoCapitulo[]][] {
  const m = new Map<string, NotaDoCapitulo[]>()
  for (const n of lista) {
    const { l } = n.trecho
    if (!m.get(l)?.push(n)) m.set(l, [n])
  }
  return [...m]
}

/** O nome do livro e um fio por capítulo. Os de cor forte têm anotação. */
function DoLivro({ l, achadas, itens }: { l: string; achadas: readonly NotaDoCapitulo[]; itens: ReactNode }) {
  const livro = infoLivro(l)!
  const caps = new Set(achadas.map((n) => n.trecho.c))
  return (
    <section className={css.livro} aria-labelledby={`livro-${l}`} hidden={!achadas.length} style={estiloDoGrupo(livro)}>
      <div className={css.nome}>
        <h2 id={`livro-${l}`}>{livro.nome}</h2>
        <span className="sub">{anotacoes(achadas.length)}</span>
        <Tecido pesos={fichaDe(l).versiculos} cores={(i) => (caps.has(i + 1) ? 'var(--cor)' : 'var(--palha)')} altura={10} vao={totalCapitulos(l) > 100 ? 0 : 1} />
      </div>
      {itens}
    </section>
  )
}

/** O campo responde na hora; o endereço acompanha logo depois, porque o Safari limita as trocas seguidas. */
function useBuscaNoEndereco() {
  const params = useSearchParams()
  const [texto, setTexto] = useState(params.get('q') ?? '')
  const escrito = useRef(texto)
  const relogio = useRef<ReturnType<typeof setTimeout>>(undefined)

  const gravar = (t = texto) => {
    clearTimeout(relogio.current)
    if (t === escrito.current) return
    escrito.current = t
    const s = new URLSearchParams(location.search)
    if (t) s.set('q', t)
    else s.delete('q')
    history.replaceState(null, '', `${location.pathname}?${s}`)
  }
  const digitar = (t: string) => {
    setTexto(t)
    clearTimeout(relogio.current)
    relogio.current = setTimeout(() => gravar(t), 300)
  }
  useEffect(() => () => clearTimeout(relogio.current), [])

  // Voltar, avançar ou tocar em "Anotações" também mudam a busca.
  useLayoutEffect(() => {
    const real = new URLSearchParams(location.search).get('q') ?? ''
    if (real === escrito.current) return
    escrito.current = real
    setTexto(real)
  }, [params])

  return [texto, digitar, () => gravar()] as const
}
