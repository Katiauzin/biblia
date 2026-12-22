'use client'
import { useEffect, useReducer, useRef, useState, type CSSProperties } from 'react'
import { comecar, hojeNoPlano, lerPlanos, parar, planoEmUso, PLANOS_DE_LEITURA, usarPlano, usePlanos, type Andamento, type Desfazer, type MeusPlanos } from '@/dados/planos'
import { diaCorrido } from '@/nucleo/calendario'
import type { IdPlano, Plano } from '@/nucleo/planos'
import { avisar } from '../Avisos'
import { Botao } from '../Botao'
import { Folha } from '../Folha'
import { Icone } from '../Icone'
import { useAgora } from '../inicio/useAgora'
import { Fio } from '../jogo/Fio'
import { Tecido } from '../Tecido'
import { conta } from '../voce/contas'
import { voltarAtras } from '../voltarAtras'
import { Faixa } from './Faixa'
import { ate, chegou, enderecoDoTrecho, FICHAS, listras, minutos, minutosPorDia, nomeDoTrecho, porExtenso, quais } from './fichas'
import css from './Planos.module.css'
import { Seguir } from './Seguir'
import { Trechos } from './Trechos'

const tinta = (id: IdPlano) => ({ '--b': `var(--${FICHAS[id].cor})` }) as CSSProperties

function comDesfazer(texto: string, desfazer: Desfazer) {
  avisar(texto, { rotulo: 'Desfazer', fazer: () => void voltarAtras(desfazer) })
}

export function Planos() {
  const agora = useAgora()
  const meus = usePlanos()
  const [, redesenhar] = useReducer((n: number) => n + 1, 0)
  /** A pessoa acabou de começar, parar ou trocar de plano. Dois toques seguidos contam um só. */
  const trocando = useRef(false)
  const atual = meus && planoEmUso(meus.ativos)
  const qual = atual && `${atual.plano.id} ${atual.ativo.em}`

  // O plano mudou por um toque: a tela volta ao alto, e o foco vai para o título dele.
  useEffect(() => {
    if (!trocando.current) return
    scrollTo({ top: 0 })
    ;(document.getElementById('plano') ?? document.querySelector('h1'))?.focus({ preventScroll: true })
  }, [qual])

  const espera = useRef<ReturnType<typeof setTimeout>>(undefined)
  const travar = () => {
    clearTimeout(espera.current)
    trocando.current = true
  }
  const soltar = () => (espera.current = setTimeout(() => (trocando.current = false), 500))
  async function trocar(fazer: () => Promise<Desfazer | null>, feito: string) {
    travar()
    const desfazer = await fazer()
    if (desfazer) comDesfazer(feito, desfazer)
    else avisar('Este aparelho não deixou guardar o plano. Se a aba for privada, abra o app em uma aba comum.')
    soltar()
  }
  const aoComecar = (id: IdPlano) => {
    if (trocando.current) return
    usarPlano(id)
    void trocar(() => comecar(id), 'Plano começado')
  }
  const aoEncerrar = (id: IdPlano) => {
    if (!trocando.current) void trocar(() => parar(id), 'Plano encerrado')
  }
  // A pessoa acabou de confirmar em uma folha: este toque nunca é o segundo de dois.
  const aoParar = (id: IdPlano) => void trocar(() => parar(id), 'Plano parado')
  const aoAbrir = (id: IdPlano) => {
    travar()
    soltar()
    usarPlano(id)
    redesenhar()
  }

  const hoje = agora && diaCorrido(agora)
  return (
    <div className={css.planos} data-vazio={!atual} aria-busy={!meus}>
      <header className={css.alto}>
        <h1 tabIndex={-1}>Planos de leitura</h1>
        {meus && !atual && <p>Um pouco por dia, no seu ritmo. Cada listra é um livro ou um dia, e ganha cor conforme você lê.</p>}
      </header>
      {!meus || hoje === null ? (
        <div className={css.espera} />
      ) : atual ? (
        <EmAndamento key={atual.plano.id} a={atual} meus={meus} hoje={hoje} aoComecar={aoComecar} aoEncerrar={aoEncerrar} aoParar={aoParar} aoAbrir={aoAbrir} />
      ) : (
        <ul className={css.ofertas}>
          {PLANOS_DE_LEITURA.map((p) => (
            <li key={p.id} style={tinta(p.id)}>
              <Tecido pesos={listras(p).map((x) => x.peso)} cores={FICHAS[p.id].fios} altura={96} tecer className={css.pano} />
              <div>
                <h2>{FICHAS[p.id].nome}</h2>
                <p>{FICHAS[p.id].sobre}</p>
                <p>
                  <b>Cerca de {minutos(minutosPorDia(p))} por dia</b>
                  {meus.completos.has(p.id) && <span className={css.jaLeu}>Você já completou este plano</span>}
                </p>
                <Comecar p={p} aoComecar={aoComecar} variante="claro" />
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

const Comecar = ({ p, aoComecar, variante }: { p: Plano; aoComecar: (id: IdPlano) => void; variante: 'claro' | 'contorno' }) => (
  <Botao variante={variante} className={css.comecar} aria-label={`Começar ${FICHAS[p.id].nome}`} onClick={() => aoComecar(p.id)}>
    Começar
  </Botao>
)

function EmAndamento({
  a,
  meus,
  hoje,
  aoComecar,
  aoEncerrar,
  aoParar,
  aoAbrir,
}: {
  a: Andamento
  meus: MeusPlanos
  hoje: number
  aoComecar: (id: IdPlano) => void
  aoEncerrar: (id: IdPlano) => void
  aoParar: (id: IdPlano) => void
  aoAbrir: (id: IdPlano) => void
}) {
  const [parando, setParando] = useState(false)
  const { plano, ativo, lidos } = a
  const { id } = plano
  const h = hojeNoPlano(a, hoje)
  const { nome } = FICHAS[id]

  // O último trecho leva junto a lista em que ele estava: o foco vai para o título, e o aviso traz o desfazer.
  const terminou = useRef(h.terminou)
  useEffect(() => {
    if (h.terminou && !terminou.current) document.getElementById('plano')?.focus({ preventScroll: true })
    terminou.current = h.terminou
  }, [h.terminou])
  async function aoMarcar(t: string, desfazer: Desfazer) {
    const agora = (await lerPlanos()).ativos.find((x) => x.plano === plano)
    if (agora && hojeNoPlano(agora, hoje).terminou) comDesfazer(`${nomeDoTrecho(t)} marcado como lido`, desfazer)
  }

  const lidoHoje = (t: string) => diaCorrido(new Date(lidos.get(t)!)) === hoje
  /** O que foi lido hoje continua na lista, para quem quiser desmarcar. */
  const depois = ativo.depois.filter((t) => !lidos.has(t) || lidoHoje(t))
  const faltaDepois = depois.filter((t) => !lidos.has(t))
  const outros = meus.ativos.filter((x) => x !== a)
  const novos = PLANOS_DE_LEITURA.filter((p) => !meus.ativos.some((x) => x.plano === p))

  return (
    <>
      <section className={css.cartao} style={tinta(id)} aria-labelledby="plano">
        {h.terminou ? (
          <Chegou a={a} faltam={faltaDepois} aoComecar={() => aoComecar(id)} aoEncerrar={() => aoEncerrar(id)} />
        ) : (
          <>
            <div>
              <h2 id="plano" tabIndex={-1}>
                {nome}
              </h2>
              <p>
                Dia {h.dia} de {plano.dias.length}, cerca de {minutos(h.minutos)}
              </p>
              <p className={css.data}>Termina {h.fim === hoje ? 'hoje' : `em ${ate(h.fim, hoje)}`}</p>
            </div>
            <Faixa plano={plano} lidos={lidos} faltam={h.faltam} className={css.progresso} />
            <div>
              <p className={css.hoje} role="status">
                {h.feito ? (
                  <>
                    <Icone nome="certo" tamanho={24} traco={3.2} />
                    Leitura de hoje feita
                  </>
                ) : (
                  `Hoje: ${quais(h.trechos)}`
                )}
              </p>
              {/* Mesmo lugar e mesmo tamanho antes e depois: a lista embaixo não anda enquanto a pessoa marca. */}
              <Botao variante="claro" cheio href={enderecoDoTrecho(h.feito ? h.adiante[0] : h.faltam[0])} onClick={() => usarPlano(id)}>
                {h.feito ? 'Adiantar a leitura de amanhã' : `Ler ${nomeDoTrecho(h.faltam[0])}`}
              </Botao>
            </div>
            {h.feito && <Fio />}
          </>
        )}
      </section>

      <div className={css.resto}>
        {!h.terminou && (
          <>
            <Seguir a={a} hoje={hoje} />
            <section className={css.bloco}>
              <h2>Leitura de hoje</h2>
              <Trechos id={id} ts={h.trechos} lidos={lidos} aoMarcar={aoMarcar} />
            </section>
          </>
        )}
        {depois.length > 0 && <Depois id={id} ts={depois} lidos={lidos} falta={faltaDepois.length} />}
        {(!h.terminou || faltaDepois.length > 0) && (
          <div className={css.parar}>
            <Botao variante="texto" onClick={() => setParando(true)}>
              Parar este plano
            </Botao>
          </div>
        )}
        {outros.length > 0 && (
          <section className={css.outros}>
            <h2>Também em andamento</h2>
            <ul>
              {outros.map((x) => (
                <Outro key={x.plano.id} a={x} hoje={hoje} aoAbrir={() => aoAbrir(x.plano.id)} />
              ))}
            </ul>
          </section>
        )}
        {novos.length > 0 && (
          <section className={css.outros}>
            <h2>Começar outro plano</h2>
            <ul>
              {novos.map((p) => (
                <li key={p.id} className={css.oferta}>
                  <Tecido pesos={listras(p).map((x) => x.peso)} cores={FICHAS[p.id].fios} altura={36} />
                  <span>
                    <b>{FICHAS[p.id].nome}</b>
                    <small>{meus.completos.has(p.id) ? 'Você já completou este plano' : `Cerca de ${minutos(minutosPorDia(p))} por dia`}</small>
                  </span>
                  <Comecar p={p} aoComecar={aoComecar} variante="contorno" />
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>

      {parando && (
        <Folha titulo="Parar este plano?" aoFechar={() => setParando(false)}>
          <p>{nome} sai desta tela. Se você começar de novo, ele volta ao dia 1. O que você leu na Bíblia continua marcado lá.</p>
          <div className={css.botoes}>
            <Botao
              cheio
              onClick={() => {
                setParando(false)
                aoParar(id)
              }}
            >
              Parar o plano
            </Botao>
            <Botao variante="contorno" cheio onClick={() => setParando(false)}>
              Continuar no plano
            </Botao>
          </div>
        </Folha>
      )}
    </>
  )
}

/** O plano chegou ao fim. O que ficou em "Ler depois" ainda pode completar o plano. */
function Chegou({ a, faltam, aoComecar, aoEncerrar }: { a: Andamento; faltam: string[]; aoComecar: () => void; aoEncerrar: () => void }) {
  const { plano, lidos } = a
  const [de, foi] = [Math.min(...lidos.values()), Math.max(...lidos.values())].map((ms) => new Date(ms))
  const quando = [de, foi].map(diaCorrido)
  return (
    <>
      <div>
        <h2 id="plano" tabIndex={-1} className={css.completo}>
          {faltam.length ? 'Você chegou ao último dia' : 'Plano completo'}
        </h2>
        <p>{FICHAS[plano.id].nome}</p>
        <p className={css.data}>
          {faltam.length
            ? `${conta(faltam.length, 'trecho ficou', 'trechos ficaram')} em Ler depois. Com ${faltam.length === 1 ? 'ele' : 'eles'}, o plano fica completo.`
            : quando[0] === quando[1]
              ? `Lido em ${porExtenso(quando[0], true)}`
              : `De ${porExtenso(quando[0], de.getFullYear() !== foi.getFullYear())} a ${porExtenso(quando[1], true)}`}
        </p>
      </div>
      <div className={css.progresso}>
        {faltam.length ? (
          <Faixa plano={plano} lidos={lidos} faltam={faltam} />
        ) : (
          <Tecido pesos={listras(plano).map((x) => x.peso)} cores={['var(--acafrao)', 'var(--claro)', 'var(--urucum)', 'var(--acafrao)', 'var(--jenipapo)']} altura={160} tecer />
        )}
      </div>
      {faltam.length ? (
        <Botao variante="claro" cheio href={enderecoDoTrecho(faltam[0])} onClick={() => usarPlano(plano.id)}>
          Ler {nomeDoTrecho(faltam[0])}
        </Botao>
      ) : (
        <div className={css.botoes}>
          <Botao variante="claro" cheio onClick={aoEncerrar}>
            Encerrar o plano
          </Botao>
          <Botao variante="contorno" cheio onClick={aoComecar}>
            Começar de novo
          </Botao>
        </div>
      )}
    </>
  )
}

const POUCOS = 5
function Depois({ id, ts, lidos, falta }: { id: IdPlano; ts: string[]; lidos: Andamento['lidos']; falta: number }) {
  const [todos, setTodos] = useState(false)
  const lista = useRef<HTMLDivElement>(null)
  return (
    <section className={css.bloco} ref={lista}>
      <h2 tabIndex={-1}>Ler depois</h2>
      <p className="sub">{falta ? `${conta(falta, 'trecho guardado', 'trechos guardados')} para quando você quiser` : 'Tudo lido'}</p>
      <Trechos id={id} ts={todos ? ts : ts.slice(0, POUCOS)} lidos={lidos} />
      {!todos && ts.length > POUCOS && (
        <Botao
          variante="contorno"
          cheio
          className={css.mais}
          onClick={() => {
            // O foco vai para o primeiro que apareceu: o botão some.
            setTodos(true)
            requestAnimationFrame(() => lista.current?.querySelectorAll<HTMLElement>('input')[POUCOS]?.focus({ preventScroll: true }))
          }}
        >
          Mostrar todos os {ts.length}
        </Botao>
      )}
    </section>
  )
}

function Outro({ a, hoje, aoAbrir }: { a: Andamento; hoje: number; aoAbrir: () => void }) {
  const h = hojeNoPlano(a, hoje)
  return (
    <li style={tinta(a.plano.id)}>
      <button type="button" className={css.outro} onClick={aoAbrir}>
        <Faixa plano={a.plano} lidos={a.lidos} faltam={h.faltam} />
        <span>
          <b>{FICHAS[a.plano.id].nome}</b>
          <small>{h.terminou ? chegou(h) : h.feito ? 'Leitura de hoje feita' : `Dia ${h.dia}. Hoje: ${quais(h.trechos)}`}</small>
        </span>
        <Icone nome="avanca" tamanho={20} />
      </button>
    </li>
  )
}
