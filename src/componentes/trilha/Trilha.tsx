'use client'
import Link from 'next/link'
import { useEffect, useLayoutEffect, useRef, useState, type Ref } from 'react'
import { parteFeita, revisaoQueFalta, TOTAL_LICOES, UNIDADES, useLicoes, useNoMeio } from '@/dados/trilha'
import type { Partida } from '@/nucleo/guardados'
import { lerTrecho, nomeTrecho } from '@/nucleo/trecho'
import { feitasNaTrilha, idDaRevisao, proximaLicao, QUANTOS_NA_REVISAO, situacoes, type Unidade } from '@/nucleo/trilha'
import { Botao } from '../Botao'
import { Icone } from '../Icone'
import { pedirCortina } from '../jogo/Cortina'
import { Tecido } from '../Tecido'
import { coresDe, cor, pontoFinal, temaDe } from './tema'
import css from './Trilha.module.css'

type Feitas = ReturnType<typeof feitasNaTrilha>
const endereco = (id: string) => `/licao?l=${id}`
const PARTE_DE_CADA = UNIDADES.flatMap((u, n) => u.licoes.map((l) => [l.id, n] as const))

/** O caminho pela história da Bíblia. Cada parte é um pano que cresce uma faixa a cada lição. */
export function Trilha() {
  const partidas = useLicoes()
  const agora = useRef<HTMLLIElement>(null)
  const feitas = partidas && feitasNaTrilha(partidas)
  const quantas = feitas && PARTE_DE_CADA.filter(([id]) => feitas.has(id)).length
  return (
    <div className={css.trilha}>
      <header className={css.topo} data-topo>
        <div className={css.linha}>
          <h1>Trilha</h1>
          <p>{quantas !== undefined && `${quantas} de ${TOTAL_LICOES} lições`}</p>
        </div>
        <Tecido pesos={PARTE_DE_CADA.map(() => 1)} cores={(i) => (feitas?.has(PARTE_DE_CADA[i][0]) ? cor(temaDe(PARTE_DE_CADA[i][1]).cor) : 'var(--apagado)')} altura={20} vao={1} />
      </header>
      {partidas && feitas && <Caminho partidas={partidas} feitas={feitas} agora={agora} />}
    </div>
  )
}

function Caminho({ partidas, feitas, agora }: { partidas: readonly Partida[]; feitas: Feitas; agora: Ref<HTMLLIElement> & { current: HTMLLIElement | null } }) {
  const proxima = proximaLicao(UNIDADES, partidas)
  const noMeio = useNoMeio()
  const revisao = proxima ? undefined : revisaoQueFalta(feitas)
  const faltaFio = PARTE_DE_CADA.some(([id]) => (feitas.get(id)?.fios ?? 0) < 3)
  // Quem chega pela primeira vez começa pela apresentação: a primeira lição está logo abaixo dela.
  const visivel = useAbrirPerto(agora, feitas.size > 0, proxima?.licao.id)
  return (
    <>
      <div className={css.abertura}>
        <p>
          {!proxima ? (
            <>
              Você fez todas as lições.{' '}
              {revisao ? (
                <>
                  Falta a <Link href={endereco(revisao.id)} onClick={pedirCortina}>revisão da parte {revisao.parte + 1}</Link>, {revisao.unidade.titulo}.
                </>
              ) : (
                `Dá para refazer a que quiser${faltaFio ? ' e ganhar os fios que faltam' : ''}.`
              )}
            </>
          ) : (
            <>
              {feitas.size ? 'A próxima é ' : 'A história da Bíblia, do começo à igreja. A primeira é '}
              <b>{proxima.licao.titulo}</b>
              {pontoFinal(proxima.licao.titulo)}
            </>
          )}
        </p>
        <p className="sub">Cada lição leva uns cinco minutos e põe de 1 a 3 fios no tecido.</p>
      </div>
      {UNIDADES.map((u, n) => (
        <Parte key={u.id} u={u} n={n} feitas={feitas} noMeio={noMeio} proxima={proxima?.licao.id} agora={agora} />
      ))}
      {proxima && visivel !== 'sim' && (
        <button type="button" className={css.volta} data-de={visivel} onClick={() => irAte(agora.current, true)}>
          <Icone nome={visivel} tamanho={20} />
          <span>Próxima: {proxima.licao.titulo}</span>
        </button>
      )}
    </>
  )
}

function Parte({ u, n, feitas, noMeio, proxima, agora }: { u: Unidade; n: number; feitas: Feitas; noMeio: ReadonlySet<string>; proxima?: string; agora: Ref<HTMLLIElement> }) {
  const situacao = situacoes(u, feitas)
  const revisao = idDaRevisao(u.id)
  const completa = parteFeita(u, feitas)
  // As primeiras já feitas são as faixas do pano. O que falta vem embaixo dele, no fio.
  const falta = situacao.findIndex((s) => s !== 'feita')
  const prontas = completa ? u.licoes : u.licoes.slice(0, falta)
  const resto = u.licoes.slice(prontas.length)
  const revista = completa && feitas.has(revisao)
  return (
    <section className={css.parte} style={coresDe(n)} aria-labelledby={u.id}>
      <div className={css.pano}>
        <div className={css.nome}>
          <p>Parte {n + 1}</p>
          <h2 id={u.id}>{u.titulo}</h2>
          <p>{u.resumo}</p>
        </div>
        {prontas.length > 0 && (
          <ul aria-label="Lições feitas">
            {prontas.map((l) => (
              <Faixa key={l.id} id={l.id} titulo={l.titulo} apoio={nomeTrecho(lerTrecho(l.ref)!)} fios={feitas.get(l.id)!.fios} />
            ))}
            {revista && <Faixa id={revisao} titulo="Revisão" apoio="Esta parte está completa" fios={feitas.get(revisao)!.fios} />}
          </ul>
        )}
      </div>
      {!revista && (
        <ol className={css.fio} start={prontas.length + 1} aria-label={prontas.length ? 'O que falta nesta parte' : 'Lições desta parte'}>
          {resto.map((l, k) => {
            const i = prontas.length + k
            const ref = nomeTrecho(lerTrecho(l.ref)!)
            const comecar = noMeio.has(l.id) ? 'Continuar' : 'Começar'
            if (l.id === proxima)
              return (
                <li key={l.id} ref={agora} className={css.agora}>
                  <Ponta n={i + 1} />
                  <div className={css.retalho}>
                    <h3>{l.titulo}</h3>
                    <p>{ref}</p>
                    <Botao cheio href={endereco(l.id)} onClick={pedirCortina}>
                      {comecar}
                    </Botao>
                  </div>
                </li>
              )
            const feita = feitas.get(l.id)
            const texto = (
              <>
                <Ponta n={i + 1} />
                <span className={css.texto}>
                  <b>{l.titulo}</b>
                  <span>{ref}</span>
                </span>
              </>
            )
            if (situacao[i] === 'depois') return <li key={l.id} className={css.depois}>{texto}</li>
            return (
              <li key={l.id}>
                <Link href={endereco(l.id)} onClick={pedirCortina}>
                  {texto}
                  {feita ? <Fios n={feita.fios} /> : <span className={css.comecar}>{comecar}</span>}
                </Link>
              </li>
            )
          })}
          {completa ? (
            <li>
              <Link href={endereco(revisao)} onClick={pedirCortina}>
                <Ponta />
                <span className={css.texto}>
                  <b>Revisão</b>
                  <span>{QUANTOS_NA_REVISAO} exercícios da parte inteira</span>
                </span>
                <span className={css.comecar}>{noMeio.has(revisao) ? 'Continuar' : 'Começar'}</span>
              </Link>
            </li>
          ) : (
            <li className={css.depois}>
              <Ponta />
              <span className={css.texto}>
                <b>Revisão</b>
                <span>Abre com as {u.licoes.length} lições feitas</span>
              </span>
            </li>
          )}
        </ol>
      )}
    </section>
  )
}

/** O ponto em que a lição prende no fio. Na revisão, a franja que arremata o pano. */
const Ponta = ({ n }: { n?: number }) => (
  <span className={css.ponta} aria-hidden="true">
    {n ?? (
      <svg viewBox="0 0 24 22" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round">
        <path d="M2 4h20M4 4v14M8 4v11M12 4v15M16 4v11M20 4v14" />
      </svg>
    )}
  </span>
)

const Fios = ({ n }: { n: number }) => <span className={css.fios}>{n === 1 ? '1 fio' : `${n} fios`}</span>

/** Uma faixa já tecida: os fios ganhos atravessam o pano. */
const Faixa = ({ id, titulo, apoio, fios }: { id: string; titulo: string; apoio: string; fios: 1 | 2 | 3 }) => (
  <li data-fios={fios}>
    <Link href={endereco(id)} onClick={pedirCortina}>
      <span className={css.texto}>
        <b>{titulo}</b>
        <span>{apoio}</span>
      </span>
      <Fios n={fios} />
    </Link>
  </li>
)

const semCalma = () => document.documentElement.dataset.calmo !== 'true'
/** Põe a lição de agora a um terço da tela, com a última faixa feita à vista. */
function irAte(e: HTMLElement | null, suave = false) {
  if (!e) return
  const { top, bottom } = e.getBoundingClientRect()
  const alto = document.querySelector('[data-topo]')!.getBoundingClientRect().height
  const sobra = innerHeight - (bottom - top)
  // Se ela já está inteira na tela, nada se mexe.
  if (top >= alto && bottom <= innerHeight - 90) return
  scrollBy({ top: top - Math.max(alto + 12, sobra / 2.6), behavior: suave && semCalma() ? 'smooth' : 'instant' })
}

/** Abre a tela já perto da lição de agora, e diz se ela está à vista ou para que lado ficou. */
function useAbrirPerto(alvo: { current: HTMLElement | null }, ir: boolean, id?: string): 'sim' | 'sobe' | 'desce' {
  const [visivel, setVisivel] = useState<'sim' | 'sobe' | 'desce'>('sim')
  useLayoutEffect(() => {
    // Quem volta encontra a lição de agora, e não o pixel em que a tela estava.
    history.scrollRestoration = 'manual'
    scrollTo({ top: 0, behavior: 'instant' })
    if (ir) irAte(alvo.current)
    let mexeu = false
    const mexer = () => void (mexeu = true)
    const gestos = ['wheel', 'touchmove', 'keydown', 'pointerdown'] as const
    gestos.forEach((g) => addEventListener(g, mexer, { passive: true }))
    // Com a letra do app no lugar da provisória, as alturas mudam um pouco.
    void document.fonts?.ready.then(() => mexeu || !ir || irAte(alvo.current))
    return () => {
      mexeu = true
      gestos.forEach((g) => removeEventListener(g, mexer))
      history.scrollRestoration = 'auto'
    }
  }, [alvo, ir])
  useEffect(() => {
    const e = alvo.current
    if (!e) return
    const vigia = new IntersectionObserver(([x]) => setVisivel(x.isIntersecting ? 'sim' : x.boundingClientRect.top < 0 ? 'sobe' : 'desce'), { rootMargin: '-60px 0px -90px' })
    vigia.observe(e)
    return () => vigia.disconnect()
  }, [alvo, id])
  return visivel
}

