'use client'
import Link from 'next/link'
import { useEffect, useLayoutEffect, useRef, useState, type Ref } from 'react'
import { flushSync } from 'react-dom'
import { parteFeita, pontoDe, revisaoQueFalta, TOTAL_LICOES, UNIDADES, useLicoes, useNoMeio } from '@/dados/trilha'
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
/** A parte de onde a pessoa saiu para uma lição, quando não era a da vez: voltando, ela encontra a mesma parte aberta. */
let saiuDe: string | undefined
/** A parte que o endereço pede, como em `/trilha?ver=exilio#exilio`, pelo id dela ou de uma lição. */
function pedida() {
  const id = location.hash.slice(1) || new URLSearchParams(location.search).get('ver')
  return UNIDADES.find((u) => u.id === id)?.id ?? pontoDe(id)?.unidade.id
}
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
  const daVez = (proxima ?? revisao)?.unidade.id
  // O que a pessoa abriu ou recolheu. Sem isso, só a parte da vez fica aberta.
  const [chegou] = useState(() => pedida() ?? saiuDe)
  const [mexidas, setMexidas] = useState<Readonly<Record<string, boolean>>>(() => (chegou ? { [chegou]: true } : {}))
  const estaAberta = (id: string) => mexidas[id] ?? id === daVez
  const abrir = (id: string, sim = true) => setMexidas((m) => ({ ...m, [id]: sim }))
  useEffect(() => {
    saiuDe = undefined
    const ir = () => {
      const id = pedida()
      if (!id) return
      flushSync(() => abrir(id))
      document.getElementById(id)!.scrollIntoView()
    }
    addEventListener('hashchange', ir)
    return () => removeEventListener('hashchange', ir)
  }, [])
  const faltaFio = PARTE_DE_CADA.some(([id]) => (feitas.get(id)?.fios ?? 0) < 3)
  // Quem chega pela primeira vez começa pela apresentação: a primeira lição está logo abaixo dela.
  const visivel = useAbrirPerto(agora, chegou !== undefined && chegou !== daVez ? chegou : feitas.size > 0, proxima ? (estaAberta(proxima.unidade.id) ? proxima.licao.id : proxima.unidade.id) : undefined)
  return (
    <>
      <div className={css.abertura}>
        <p>
          {!proxima ? (
            <>
              Você fez todas as lições.{' '}
              {revisao ? (
                <>
                  Ainda tem a <Link href={endereco(revisao.id)} onClick={pedirCortina}>revisão da parte {revisao.parte + 1}</Link>, {revisao.unidade.titulo}.
                </>
              ) : (
                `Dá para refazer a que quiser${faltaFio ? ' e ganhar mais fios' : ''}.`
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
        <Parte
          key={u.id}
          u={u}
          n={n}
          feitas={feitas}
          noMeio={noMeio}
          proxima={proxima?.licao.id}
          agora={agora}
          aberta={estaAberta(u.id)}
          aoTocar={() => abrir(u.id, !estaAberta(u.id))}
          aoSair={() => void (saiuDe = u.id === daVez ? undefined : u.id)}
        />
      ))}
      {proxima && visivel !== 'sim' && (
        <button
          type="button"
          className={css.volta}
          data-de={visivel}
          onClick={() => {
            flushSync(() => abrir(proxima.unidade.id))
            irAte(agora.current, true)
          }}
        >
          <Icone nome={visivel} tamanho={20} />
          <span>Próxima: {proxima.licao.titulo}</span>
        </button>
      )}
    </>
  )
}

interface DaParte {
  u: Unidade
  n: number
  feitas: Feitas
  noMeio: ReadonlySet<string>
  proxima?: string
  agora: Ref<HTMLLIElement>
  aberta: boolean
  aoTocar: () => void
  aoSair: () => void
}
const emFios = (n: number) => (n === 1 ? '1 fio' : `${n} fios`)

function Parte({ u, n, feitas, noMeio, proxima, agora, aberta, aoTocar, aoSair }: DaParte) {
  const situacao = situacoes(u, feitas)
  const revisao = idDaRevisao(u.id)
  const completa = parteFeita(u, feitas)
  // As primeiras já feitas são as faixas do pano. O que falta vem embaixo dele, no fio.
  const falta = situacao.findIndex((s) => s !== 'feita')
  const prontas = completa ? u.licoes : u.licoes.slice(0, falta)
  const resto = u.licoes.slice(prontas.length)
  const revista = completa && feitas.has(revisao)
  const pontos = [...u.licoes.map((l) => l.id), revisao]
  const ganhos = pontos.reduce((soma, id) => soma + (feitas.get(id)?.fios ?? 0), 0)
  return (
    <section
      id={u.id}
      className={css.parte}
      data-aberta={aberta}
      style={coresDe(n)}
      aria-labelledby={`${u.id}-nome`}
      onClick={(e) => {
        if ((e.target as Element).closest('a')) aoSair()
      }}
    >
      <div className={css.pano}>
        <div className={css.nome}>
          <h2>
            <button type="button" aria-expanded={aberta} onClick={aoTocar}>
              <span>
                <small>Parte {n + 1}</small> <span id={`${u.id}-nome`}>{u.titulo}</span>
                {!aberta && !revista && pontos.some((id) => noMeio.has(id)) && <small>Você começou uma lição daqui</small>}
                {!aberta && completa && !revista && <small>A revisão já abriu</small>}
              </span>{' '}
              {!aberta && <span className={css.ganhos}>{ganhos ? emFios(ganhos) : `${u.licoes.length} lições`}</span>}
              <Icone nome={aberta ? 'sobe' : 'desce'} tamanho={22} />
            </button>
          </h2>
          {aberta && <p>{u.resumo}</p>}
        </div>
        {!aberta && (
          <div className={css.tecidos} aria-hidden="true">
            {pontos.map((id) => (
              <i key={id} data-fios={feitas.get(id)?.fios} />
            ))}
          </div>
        )}
        {aberta && prontas.length > 0 && (
          <ul aria-label="Lições feitas">
            {prontas.map((l) => (
              <Faixa key={l.id} id={l.id} titulo={l.titulo} apoio={nomeTrecho(lerTrecho(l.ref)!)} fios={feitas.get(l.id)!.fios} />
            ))}
            {revista && <Faixa id={revisao} titulo="Revisão" apoio="Esta parte está completa" fios={feitas.get(revisao)!.fios} />}
          </ul>
        )}
      </div>
      {aberta && !revista && (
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

const Fios = ({ n }: { n: number }) => <span className={css.fios}>{emFios(n)}</span>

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
/** Mostra a parte desde o nome até a lição de agora. Quando não cabe, põe a lição a um terço da tela, com a última faixa feita à vista. */
function irAte(e: HTMLElement | null, suave = false) {
  if (!e) return
  const { top, bottom } = e.getBoundingClientRect()
  const alto = document.querySelector('[data-topo]')!.getBoundingClientRect().height
  const nome = e.closest('section')!.getBoundingClientRect().top
  const cabe = alto + bottom - nome <= innerHeight - 90
  // Se tudo isso já está na tela, nada se mexe.
  if ((cabe ? nome : top) >= alto && bottom <= innerHeight - 90) return
  const sobra = innerHeight - (bottom - top)
  scrollBy({ top: cabe ? nome - alto : top - Math.max(alto + 12, sobra / 2.6), behavior: suave && semCalma() ? 'smooth' : 'instant' })
}

/**
 * Abre a tela já perto da lição de agora, ou da parte que a pessoa pediu, e diz se a de agora está à vista ou para que lado ficou.
 * `id` é o da lição ou, com a parte dela recolhida, o da parte.
 */
function useAbrirPerto(alvo: { current: HTMLElement | null }, ir: boolean | string, id?: string): 'sim' | 'sobe' | 'desce' {
  const [visivel, setVisivel] = useState<'sim' | 'sobe' | 'desce'>('sim')
  useLayoutEffect(() => {
    // Quem volta encontra a lição de agora, e não o pixel em que a tela estava.
    history.scrollRestoration = 'manual'
    scrollTo({ top: 0, behavior: 'instant' })
    const chegar = () => (typeof ir === 'string' ? document.getElementById(ir)!.scrollIntoView({ behavior: 'instant' }) : ir && irAte(alvo.current))
    chegar()
    let mexeu = false
    const mexer = () => void (mexeu = true)
    const gestos = ['wheel', 'touchmove', 'keydown', 'pointerdown'] as const
    gestos.forEach((g) => addEventListener(g, mexer, { passive: true }))
    // Com a letra do app no lugar da provisória, as alturas mudam um pouco.
    void document.fonts?.ready.then(() => mexeu || chegar())
    return () => {
      mexeu = true
      gestos.forEach((g) => removeEventListener(g, mexer))
      history.scrollRestoration = 'auto'
    }
  }, [alvo, ir])
  useEffect(() => {
    const e = alvo.current ?? (id && document.getElementById(id))
    if (!e) return
    const vigia = new IntersectionObserver(([x]) => setVisivel(x.isIntersecting ? 'sim' : x.boundingClientRect.top < 0 ? 'sobe' : 'desce'), { rootMargin: '-60px 0px -90px' })
    vigia.observe(e)
    return () => vigia.disconnect()
  }, [alvo, id])
  return visivel
}

