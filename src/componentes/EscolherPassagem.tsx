'use client'
import { useLiveQuery } from 'dexie-react-hooks'
import { useEffectEvent, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { banco, ultimaPosicao } from '@/dados/banco'
import { filtrarLivros } from '@/nucleo/busca'
import { infoLivro } from '@/nucleo/livros'
import { formatar, interpretar, totalCapitulos } from '@/nucleo/referencia'
import { Botao } from './Botao'
import { Campo } from './biblia/Campo'
import { Capitulos } from './biblia/Capitulos'
import { ListaLivros, LivrosAchados, type Lidos } from './biblia/ListaLivros'
import css from './EscolherPassagem.module.css'

export interface Passagem {
  l: string
  c: number
  v?: number
}
/** O que está aberto: um livro ou, com `c`, os versículos de um capítulo. */
export interface Aberto {
  l: string
  c?: number
}

/** Capítulos lidos de cada livro. Sem acesso aos dados do aparelho, a escolha funciona do mesmo jeito. */
function useLidos(): Lidos {
  const linhas = useLiveQuery(() => banco.leituras.toArray().catch(() => []))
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
 * Livro, capítulo e, se a pessoa quiser, versículo. Usado em /biblia e na folha que abre pelo título da leitura.
 * `tela` é só para /biblia, onde o que está aberto fica no endereço e o campo de cima já acha os livros.
 */
export function EscolherPassagem({
  inicial,
  aoEscolher,
  tela,
}: {
  inicial?: { l: string; c?: number }
  aoEscolher: (p: Passagem) => void
  tela?: { aberto: Aberto | null; aoAbrir: (a: Aberto | null) => void }
}) {
  const raiz = useRef<HTMLDivElement>(null)
  const [meu, setMeu] = useState<Aberto | null>(inicial && infoLivro(inicial.l) ? { l: inicial.l } : null)
  const aberto = tela ? tela.aberto : meu
  const abrir = tela ? tela.aoAbrir : setMeu
  const [filtro, setFiltro] = useState('')
  const [comVersiculo, setComVersiculo] = useState(queriaVersiculo)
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
    if (totalCapitulos(l) === 1) return aoEscolher({ l, c: 1 })
    if (!aberto) rolagem.current = rolador(raiz.current!).scrollTop
    abrir({ l })
  }

  const achados = filtro.trim() ? filtrarLivros(filtro) : null
  const pedido = interpretar(filtro)
  const direto = pedido?.tipo === 'ok' && pedido.c ? { l: pedido.l, c: pedido.c, v: pedido.v } : null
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
          {direto ? (
            <Botao variante="ler" cheio onClick={() => aoEscolher(direto)}>
              Ir para {formatar(direto)}
            </Botao>
          ) : !achados ? (
            <ListaLivros {...lista} />
          ) : achados.length ? (
            <LivrosAchados livros={achados} {...lista} />
          ) : (
            <div className={css.vazio}>
              <p>Nenhum livro começa com “{filtro.trim()}”.</p>
              <Botao variante="suave" onClick={() => setFiltro('')}>
                Ver os 66 livros
              </Botao>
            </div>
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
              aoMudarComVersiculo={(v) => setComVersiculo((queriaVersiculo = v))}
              aoVoltar={() => abrir(aberto?.c ? { l: livro.id } : null)}
              aoCapitulo={(c) => (comVersiculo ? abrir({ l: livro.id, c }) : aoEscolher({ l: livro.id, c }))}
              aoLer={(c, v) => aoEscolher({ l: livro.id, c, v })}
            />
          </div>
        )}
      </div>
    </div>
  )
}
