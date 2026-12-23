'use client'
import Link from 'next/link'
import { useEffect, useRef, useState, type CSSProperties, type MouseEvent, type Ref } from 'react'
import historias from '../../../conteudo/jogos/linhas.json'
import { guardarPartida, itensVistos, marcarVistos } from '@/dados/jogo'
import { useAoAbrir, useNaAba } from '@/dados/naAba'
import { tocar as som } from '@/dados/som'
import { menosVistos } from '@/nucleo/acaso'
import { pontosDaLinha, type Linha } from '@/nucleo/jogos'
import { ehOrdem, embaralharLinha, mover } from '@/nucleo/ordem'
import { pesosDasPalavras } from '@/nucleo/texto'
import { lerTrecho, nomeTrecho } from '@/nucleo/trecho'
import { Botao } from '../Botao'
import { Icone } from '../Icone'
import { Capa } from '../jogar/Capa'
import { Barra } from '../jogo/Barra'
import { Campo } from '../jogo/Campo'
import { Resultado } from '../jogo/Resultado'
import { Retorno, useEnderecoDoTrecho } from '../jogo/Retorno'
import { useAoDeixar } from '../quem/toques'
import { semCalma, useDesliza, useUmToqueSo } from './gestos'
import css from './Linha.module.css'
import { Painel } from './Painel'
import { useArrasto } from './useArrasto'
import { useTitulo } from './useTitulo'

const HISTORIAS: readonly Linha[] = historias
const historia = (id: string) => HISTORIAS.find((h) => h.id === id)

interface Partida {
  id: string
  /** Os acontecimentos na ordem da tela. O certo é 0, 1, 2... */
  ordem: number[]
  /** A ordem da primeira conferida: é a que vale pontos. */
  primeira?: number[]
  /** A ordem da última conferida: mostra o que já estava no lugar. */
  conferida?: number[]
  fim?: 'montou' | 'viu'
  resultado?: boolean
  guardou?: boolean
  em: number
}

/** Sem partida, a pessoa está escolhendo a história. */
function confere(x: unknown): x is Partida | null {
  const p = x as Partida
  const n = historia(p?.id)?.eventos.length ?? 0
  return Boolean(p) && n > 0 && ehOrdem(p.ordem, n) && typeof p.em === 'number' && [p.primeira, p.conferida].every((o) => o === undefined || ehOrdem(o, n)) && (!p.fim || Boolean(p.primeira))
}

const noLugar = (ordem: readonly number[]) => ordem.filter((e, i) => e === i).length

type Mudar = (f: (p: Partida | null) => Partida | null) => void
const guardar = (p: Partida, primeira: number[], mudar: Mudar, deNovo = false) =>
  void guardarPartida({ jogo: 'linha', pontos: pontosDaLinha(primeira), certas: noLugar(primeira), total: primeira.length }, new Date(p.em), deNovo).then((ok) => ok === (p.guardou !== false) || mudar((a) => a && { ...a, guardou: ok }))

export function LinhaDoTempo() {
  const [p, mudar, esquecer] = useNaAba<Partida | null>('graoagrao.linha', () => null, confere)
  const h1 = useTitulo(p?.resultado)
  useUmToqueSo()
  useAoDeixar(() => p?.fim && esquecer())
  useAoAbrir(p, (x) => x?.fim && guardar(x, x.primeira!, mudar, true))

  function comecar(id: string) {
    void marcarVistos('linha', [id])
    mudar({ id, ordem: embaralharLinha(historia(id)!.eventos.length), em: Date.now() })
  }
  if (p?.resultado) return <Fim p={p} outra={() => mudar(null)} />
  return p ? <Jogo p={p} mudar={mudar} h1={h1} /> : <Escolha pronta={p === null} comecar={comecar} h1={h1} />
}

function Escolha({ pronta, comecar, h1 }: { pronta: boolean; comecar: (id: string) => void; h1: Ref<HTMLHeadingElement> }) {
  const [fila, setFila] = useState<{ vistos: ReadonlyMap<string, number>; sorteada: Linha }>()
  useEffect(() => {
    let vivo = true
    void itensVistos('linha').then((vistos) => vivo && setFila({ vistos, sorteada: menosVistos(HISTORIAS, vistos)[0] }))
    return () => void (vivo = false)
  }, [])
  const { vistos, sorteada } = fila ?? {}
  return (
    <Campo cor="mate">
      <Barra titulo="Linha do tempo" />
      {pronta && vistos && sorteada && (
        <div className={css.escolha}>
          <div className={css.capa}>
            <Capa de="linha" />
          </div>
          <h1 ref={h1} tabIndex={-1}>
            {sorteada.titulo}
          </h1>
          <p>{sorteada.eventos.length} acontecimentos fora de ordem. Ponha do primeiro ao último.</p>
          <Botao variante="claro" cheio onClick={() => comecar(sorteada.id)}>
            Começar
          </Botao>
          <h2>Ou escolha outra história</h2>
          <ul>
            {HISTORIAS.filter((h) => h !== sorteada).map((h) => (
              <li key={h.id}>
                <button type="button" onClick={() => comecar(h.id)}>
                  <span>
                    {h.titulo}
                    <small>{h.fonte.replace('Conforme ', '')}</small>
                  </span>
                  {vistos.has(h.id) && <em>Já vista</em>}
                  <Icone nome="avanca" tamanho={20} />
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </Campo>
  )
}

function Jogo({ p, mudar, h1 }: { p: Partida; mudar: Mudar; h1: Ref<HTMLHeadingElement> }) {
  const { titulo, fonte, eventos } = historia(p.id)!
  const { ordem, conferida, fim } = p
  const lista = useRef<HTMLOListElement>(null)
  const marcar = useDesliza(lista)
  const endereco = useEnderecoDoTrecho()
  const [disse, setDisse] = useState('')
  const troca = (parte: Partial<Partida>) => mudar((a) => a && { ...a, ...parte })

  function levar(de: number, para: number) {
    marcar()
    if (de === para) return
    som('toque')
    troca({ ordem: mover(ordem, de, para) })
    setDisse(`Agora no lugar ${para + 1} de ${ordem.length}: ${eventos[ordem[de]].texto}`)
  }
  const { arrasto, pegar, desvio } = useArrasto(lista, levar)

  /** O botão usado: depois da troca, o foco continua no mesmo acontecimento. */
  const focar = useRef<{ evento: number; passo: number }>(null)
  useEffect(() => {
    const f = focar.current
    focar.current = null
    if (!f) return
    const [sobe, desce] = lista.current!.querySelectorAll<HTMLButtonElement>(`[data-d="${f.evento}"] button`)
    const [quer, outro] = f.passo < 0 ? [sobe, desce] : [desce, sobe]
    ;(quer.disabled ? outro : quer).focus()
  }, [ordem])
  function passo(i: number, passo: number, e: MouseEvent) {
    if (arrasto) return
    if (!e.detail) focar.current = { evento: ordem[i], passo }
    levar(i, i + passo)
  }

  function terminar(como: 'montou' | 'viu', primeira: number[]) {
    marcar()
    troca({ fim: como, primeira, ordem: eventos.map((_, i) => i) })
    scrollTo({ top: 0, behavior: semCalma() ? 'smooth' : 'instant' })
    guardar(p, primeira, mudar)
  }
  function conferir() {
    if (arrasto) return
    const primeira = p.primeira ?? ordem
    const certo = noLugar(ordem) === eventos.length
    som(certo ? 'certo' : 'quase')
    if (certo) terminar('montou', primeira)
    else troca({ primeira, conferida: ordem })
  }

  function verResultado() {
    som('fim')
    troca({ resultado: true })
  }

  const certos = conferida ? noLugar(conferida) : 0
  const mexeu = conferida?.some((e, i) => e !== ordem[i])
  /** O lugar em que cada um está agora, contando o que passa por ele. */
  const lugar = (i: number) => (arrasto ? (i === arrasto.de ? arrasto.para : i + Math.sign(desvio(i))) : i) + 1

  return (
    <Campo
      cor="mate"
      retorno={
        fim ? (
          <Retorno acertou={fim === 'montou'} seguir={{ nome: 'Ver resultado', aoTocar: verResultado }}>
            {fim === 'montou' ? 'Tudo na ordem' : 'Esta é a ordem'}, {fonte.replace('Conforme', 'conforme')}. Toque em um acontecimento para ler.
          </Retorno>
        ) : (
          <Painel
            acoes={
              <>
                {conferida && (
                  <Botao variante="contorno" onClick={() => arrasto || terminar('viu', p.primeira!)}>
                    Ver a ordem
                  </Botao>
                )}
                <Botao onClick={conferir}>Conferir ordem</Botao>
              </>
            }
          >
            {!conferida
              ? 'Arraste pelo número ou use os botões.'
              : mexeu
                ? 'Quando quiser, confira de novo.'
                : certos
                  ? `${certos} de ${ordem.length} no lugar. Mova os outros e confira de novo.`
                  : 'Nenhum no lugar ainda. Mova e confira de novo.'}
          </Painel>
        )
      }
    >
      <Barra titulo="Linha do tempo" />
      <h1 ref={h1} tabIndex={-1} className={css.titulo}>
        {titulo}
      </h1>
      <p className="so" role="status">
        {disse}
      </p>
      <ol ref={lista} className={css.fio} data-fim={fim} data-arrasta={arrasto ? '' : undefined}>
        {ordem.map((e, i) => {
          const { texto, ref } = eventos[e]
          const certo = !fim && conferida?.[i] === e && e === i
          const y = desvio(i)
          return (
            <li key={e} data-d={e} data-certo={certo || Boolean(fim)} data-pega={arrasto?.de === i ? '' : undefined} style={{ '--n': i, ...(y && { transform: `translateY(${y}px)` }) } as CSSProperties}>
              <span className={css.numero} onPointerDown={fim ? undefined : (x) => pegar(x, i)}>
                {lugar(i)}
              </span>
              {fim ? (
                <Link href={endereco(ref)} className={css.peca}>
                  <span>
                    {texto}
                    <small>{nomeTrecho(lerTrecho(ref)!)}</small>
                  </span>
                  <Icone nome="avanca" tamanho={20} />
                </Link>
              ) : (
                <div className={css.peca}>
                  <span>
                    {texto}
                    {certo && (
                      <em>
                        <Icone nome="certo" tamanho={16} traco={3.4} />
                        No lugar
                      </em>
                    )}
                  </span>
                  <span className={css.setas}>
                    <button type="button" aria-label={`Subir: ${texto}`} disabled={!i} onClick={(x) => passo(i, -1, x)}>
                      <Icone nome="sobe" tamanho={22} traco={2.6} />
                    </button>
                    <button type="button" aria-label={`Descer: ${texto}`} disabled={i === ordem.length - 1} onClick={(x) => passo(i, 1, x)}>
                      <Icone nome="desce" tamanho={22} traco={2.6} />
                    </button>
                  </span>
                </div>
              )}
            </li>
          )
        })}
      </ol>
    </Campo>
  )
}

function Fim({ p, outra }: { p: Partida; outra: () => void }) {
  const { titulo, eventos } = historia(p.id)!
  const primeira = p.primeira!
  const certos = noLugar(primeira)
  const pontos = pontosDaLinha(primeira)
  return (
    <Campo cor="jenipapo">
      <Resultado
        titulo={certos === eventos.length ? 'Tudo no lugar de primeira' : p.fim === 'montou' ? 'Você pôs a história em ordem' : 'Agora você conhece a ordem'}
        pesos={eventos.flatMap((e) => pesosDasPalavras(e.texto))}
        reler={primeira.flatMap((e, i) => (e === i ? [] : [e])).sort((a, b) => a - b).slice(0, 3).map((e) => ({ texto: eventos[e].texto, ref: eventos[e].ref }))}
        novo={{ nome: 'Jogar outra história', aoTocar: outra }}
        guardou={p.guardou}
      >
        <p>
          {titulo}. {certos && certos < eventos.length ? `Na primeira conferida, ${certos} de ${eventos.length} ${certos > 1 ? 'estavam' : 'estava'} no lugar, e a ordem` : 'Sua primeira ordem'} valeu {pontos} {pontos === 1 ? 'ponto' : 'pontos'}.
        </p>
      </Resultado>
    </Campo>
  )
}
