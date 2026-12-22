'use client'
import { useLiveQuery } from 'dexie-react-hooks'
import { useEffectEvent, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { banco, insistir, ultimaPosicao } from '@/dados/banco'
import { infoLivro } from '@/nucleo/livros'
import { interpretar, sugerirLivros, totalCapitulos } from '@/nucleo/referencia'
import { Botao } from './Botao'
import { Atalhos, destinos } from './biblia/Atalhos'
import { Campo } from './biblia/Campo'
import { Capitulos } from './biblia/Capitulos'
import { ListaLivros, LivrosAchados, type Lidos } from './biblia/ListaLivros'
import css from './EscolherPassagem.module.css'

export interface Passagem {
  l: string
  c: number
  v?: number
  /** O último versículo, quando a pessoa digita um trecho. */
  ate?: number
}
/** O que está aberto: um livro ou, com `c`, os versículos de um capítulo. */
export interface Aberto {
  l: string
  c?: number
}

/** Capítulos lidos de cada livro. Sem acesso aos dados do aparelho, a escolha funciona do mesmo jeito. */
function useLidos(): Lidos {
  const linhas = useLiveQuery(() => insistir(() => banco.leituras.toArray()).catch(() => []))
  return useMemo(() => {
    const m = new Map<string, Set<number>>()
    for (const { cap } of linhas ?? []) {
      const [l, c] = cap.split('.')
      if (!m.get(l)?.add(Number(c))) m.set(l, new Set([Number(c)]))
    }
    return m
  }, [linhas])
}

function rolador(e: HTMLElement): Element {
  for (let p = e.parentElement; p; p = p.parentElement) if (/auto|scroll/.test(getComputedStyle(p).overflowY) && p !== document.body) return p
  return document.documentElement
}

let queriaVersiculo = false

/**
 * Livro, capítulo e, se a pessoa quiser, versículo. Usado em /biblia, na folha que abre pelo título da leitura e na anotação nova.
 * `comVersiculoInicial` abre com a chave do versículo ligada. Sem ele, vale a última escolha da pessoa.
 * `tela` é só para /biblia, onde o que está aberto fica no endereço e o campo de cima já acha os livros.
 */
export function EscolherPassagem({
  inicial,
  aoEscolher,
  comVersiculoInicial,
  tela,
}: {
  inicial?: { l: string; c?: number }
  aoEscolher: (p: Passagem) => void
  comVersiculoInicial?: boolean
  tela?: { aberto: Aberto | null; aoAbrir: (a: Aberto | null) => void }
}) {
  const raiz = useRef<HTMLDivElement>(null)
  const [meu, setMeu] = useState<Aberto | null>(inicial && infoLivro(inicial.l) ? { l: inicial.l } : null)
  const aberto = tela ? tela.aberto : meu
  const abrir = tela ? tela.aoAbrir : setMeu
  const [filtro, setFiltro] = useState('')
  const [comVersiculo, setComVersiculo] = useState(comVersiculoInicial ?? queriaVersiculo)
  const lidos = useLidos()
  // Em tela larga, a coluna dos capítulos nunca fica vazia: começa no último livro lido.
  const sugerido = useLiveQuery(async () => (tela ? ((await ultimaPosicao().catch(() => undefined))?.livro ?? 'GEN') : undefined), [Boolean(tela)])
  const livro = infoLivro(aberto?.l ?? sugerido ?? '')

  const antes = useRef<string | null>(null)
  const rolagem = useRef<number | null>(null)
  const chave = aberto ? `${aberto.l}.${aberto.c ?? ''}` : ''

  /** Depois de trocar de lista para capítulos e de volta: foco e rolagem onde a pessoa espera. */
  const ajeitar = useEffectEvent((de: string | null) => {
    const r = raiz.current!
    const doLivro = (l?: string) => r.querySelector<HTMLElement>(`[data-l="${l}"]`)
    const doCapitulo = (c?: number | string) => r.querySelector<HTMLElement>(`[data-n="${c}"]`)
    const duasColunas = Boolean(tela && aberto && doLivro('GEN')?.offsetParent)
    const mostrar = (e: HTMLElement | null, focar = true) => {
      e?.scrollIntoView({ block: duasColunas ? 'nearest' : 'center' })
      if (focar) e?.focus({ preventScroll: true })
    }

    if (de === null) {
      // Ao abrir: mostra o capítulo atual ou, na volta da leitura, o que a pessoa tinha tocado.
      if (!inicial || aberto?.c) return
      const e = aberto ? (aberto.l === inicial.l ? doCapitulo(inicial.c) : null) : doLivro(inicial.l)
      // Quem está digitando continua no campo.
      if (tela) return document.activeElement?.tagName === 'INPUT' ? undefined : mostrar(e)
      // A folha em volta só aparece depois deste efeito.
      requestAnimationFrame(() => mostrar(e, false))
    } else if (!aberto) {
      const e = doLivro(de.split('.')[0])
      if (rolagem.current === null) return mostrar(e)
      rolador(r).scrollTop = rolagem.current
      e?.focus({ preventScroll: true })
    } else if (de.startsWith(`${aberto.l}.`) && !aberto.c) {
      mostrar(doCapitulo(de.split('.')[1]))
    } else {
      if (!duasColunas) rolador(r).scrollTop = 0
      r.querySelector<HTMLElement>('[data-titulo]')?.focus({ preventScroll: true })
    }
  })
  useLayoutEffect(() => {
    if (antes.current !== chave) ajeitar(antes.current)
    antes.current = chave
  }, [chave])

  const abrirLivro = (l: string) => {
    const soUm = totalCapitulos(l) === 1
    if (soUm && !comVersiculo) return aoEscolher({ l, c: 1 })
    if (!aberto) rolagem.current = rolador(raiz.current!).scrollTop
    abrir(soUm ? { l, c: 1 } : { l })
  }

  const procurado = filtro.trim()
  const achados = procurado ? sugerirLivros(procurado) : null
  const pedido = interpretar(procurado)
  const [direto] = destinos(pedido)
  const referencia = direto || pedido?.tipo === 'fora'
  const enviarFiltro = () => {
    if (direto) aoEscolher(direto)
    else if (achados?.length) abrirLivro(achados[0].id)
  }
  const lista = { lidos, atual: aberto?.l ?? inicial?.l, aoAbrir: abrirLivro }

  return (
    <div ref={raiz} className={`${css.raiz} ${tela ? '' : css.naFolha}`} data-aberto={aberto ? '' : undefined}>
      <div className={css.colunas}>
        <div className={css.lista}>
          {!tela && (
            <form
              className={css.filtro}
              onSubmit={(e) => {
                e.preventDefault()
                enviarFiltro()
              }}
            >
              <Campo rotulo="Achar um livro pelo nome" exemplo="Nome do livro" valor={filtro} aoMudar={setFiltro} tecla="go" />
            </form>
          )}
          {!tela && (
            <Atalhos
              pedido={pedido}
              recado={achados?.length === 0 && !referencia ? `Nenhum livro começa com “${procurado}”.` : undefined}
              fala={achados?.length ? `${achados.length} ${achados.length === 1 ? 'livro' : 'livros'}` : undefined}
              aoLer={aoEscolher}
              aoAbrirLivro={abrirLivro}
            />
          )}
          {referencia ? null : !achados ? (
            <ListaLivros {...lista} />
          ) : achados.length ? (
            <LivrosAchados livros={achados} {...lista} />
          ) : (
            <Botao variante="suave" onClick={() => setFiltro('')}>
              Ver os 66 livros
            </Botao>
          )}
        </div>
        {livro && (
          <div className={css.capitulos}>
            <Capitulos
              livro={livro}
              c={aberto?.c}
              atual={inicial?.l === livro.id ? inicial.c : undefined}
              lidos={lidos.get(livro.id)}
              comVersiculo={comVersiculo}
              aoMudarComVersiculo={(v) => {
                setComVersiculo(v)
                if (comVersiculoInicial === undefined) queriaVersiculo = v
              }}
              aoVoltar={() => abrir(aberto?.c && totalCapitulos(livro.id) > 1 ? { l: livro.id } : null)}
              aoCapitulo={(c) => (comVersiculo ? abrir({ l: livro.id, c }) : aoEscolher({ l: livro.id, c }))}
              aoLer={(c, v) => aoEscolher({ l: livro.id, c, v })}
            />
          </div>
        )}
      </div>
    </div>
  )
}
