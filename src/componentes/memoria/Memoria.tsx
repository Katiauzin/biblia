'use client'
import { useEffect } from 'react'
import { guardarPartida, itensVistos } from '@/dados/jogo'
import { useAoAbrir, useNaAba } from '@/dados/naAba'
import { tocar as som } from '@/dados/som'
import { menosVistos } from '@/nucleo/acaso'
import { mesa, type Par } from '@/nucleo/jogos'
import { confereMemoria, pontosDaMemoria, type Memoria as Regra } from '@/nucleo/memoria'
import PARES from '../../../conteudo/jogos/pares.json'
import { Barra } from '../jogo/Barra'
import { Campo } from '../jogo/Campo'
import { Resultado } from '../jogo/Resultado'
import { useUmToqueSo } from '../ordem/gestos'
import { useTitulo } from '../ordem/useTitulo'
import { useAoDeixar } from '../quem/toques'
import { ListaDeTrechos } from './ListaDeTrechos'
import css from './Memoria.module.css'
import { Mesa } from './Mesa'

const QUANTOS = 6
const TODOS = PARES as Par[]

export interface Partida extends Regra {
  inicio: number
  /** O resultado está na tela. */
  fim: boolean
  guardou?: boolean
}

const confere = (x: unknown): x is Partida | null => x === null || (confereMemoria(x, TODOS, QUANTOS) && Number.isFinite((x as Partida).inicio) && (!(x as Partida).fim || x.achados.length === QUANTOS))

export const parDe = (id: string) => TODOS.find((p) => p.id === id)!

export function Memoria() {
  // Nulo enquanto as cartas ainda não foram distribuídas.
  const [p, mudar, esquecer] = useNaAba<Partida | null>('graoagrao.memoria', () => null, confere)
  const h1 = useTitulo(p?.fim)
  useUmToqueSo()
  // Quem termina e sai para outra tela do app começa outra partida quando volta. Quem vai ler encontra o resultado aqui.
  useAoDeixar(() => p?.achados.length === QUANTOS && esquecer())

  useEffect(() => {
    if (p !== null) return
    let vivo = true
    void itensVistos('memoria').then((vistos) => vivo && mudar({ cartas: mesa(menosVistos(TODOS, vistos), QUANTOS), abertas: [], achados: [], jogadas: 0, inicio: Date.now(), fim: false }))
    return () => void (vivo = false)
  }, [p, mudar])

  const guardar = (x: Partida, deNovo = false) =>
    void guardarPartida({ jogo: 'memoria', pontos: pontosDaMemoria(x.jogadas), certas: QUANTOS, total: QUANTOS }, new Date(x.inicio), deNovo).then((ok) => ok === (x.guardou !== false) || mudar((a) => a && { ...a, guardou: ok }))
  useAoAbrir(p, (x) => x?.achados.length === QUANTOS && guardar(x, true))
  const jogar = (novo: Partida) => {
    mudar(novo)
    if (novo.achados.length === QUANTOS && p?.achados.length !== QUANTOS) guardar(novo)
  }

  if (p?.fim)
    return (
      <Campo cor="jenipapo">
        <Resultado titulo={`Você achou os ${QUANTOS} pares`} pesos={p.cartas.flatMap((c) => c.texto.split(' ').map((w) => w.length))} novo={{ nome: 'Jogar de novo', aoTocar: () => mudar(null) }} guardou={p.guardou}>
          <p>
            Foram {p.jogadas} jogadas. Você ganhou {pontosDaMemoria(p.jogadas)} pontos.
          </p>
          <ListaDeTrechos titulo="Os pares desta partida" itens={p.achados.map(parDe).map((x) => ({ texto: x.personagem, apoio: x.acontecimento, ref: x.ref }))} />
        </Resultado>
      </Campo>
    )
  const verResultado = () => {
    som('fim')
    mudar({ ...p!, fim: true })
  }
  return p ? (
    <Mesa key={p.inicio} p={p} jogar={jogar} verResultado={verResultado} h1={h1} />
  ) : (
    <Campo cor="jenipapo">
      <Barra titulo="Memória" />
      <h1 className={css.titulo}>Ache os {QUANTOS} pares</h1>
    </Campo>
  )
}
