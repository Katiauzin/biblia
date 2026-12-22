'use client'
import { useEffect } from 'react'
import { guardarPartida, itensVistos } from '@/dados/jogo'
import { useNaAba } from '@/dados/naAba'
import { menosVistos } from '@/nucleo/acaso'
import { mesa, type Par } from '@/nucleo/jogos'
import { confereMemoria, pontosDaMemoria, type Memoria as Regra } from '@/nucleo/memoria'
import PARES from '../../../conteudo/jogos/pares.json'
import { Barra } from '../jogo/Barra'
import { Campo } from '../jogo/Campo'
import { Resultado } from '../jogo/Resultado'
import { useTitulo, useUmToqueSo } from '../ordem/gestos'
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

  useEffect(() => {
    if (p !== null) return
    let vivo = true
    void itensVistos('memoria').then((vistos) => vivo && mudar({ cartas: mesa(menosVistos(TODOS, vistos), QUANTOS), abertas: [], achados: [], jogadas: 0, inicio: Date.now(), fim: false }))
    return () => void (vivo = false)
  }, [p, mudar])

  const jogar = (novo: Partida) => {
    mudar(novo)
    if (novo.achados.length < QUANTOS || p?.achados.length === QUANTOS) return
    void guardarPartida({ jogo: 'memoria', pontos: pontosDaMemoria(novo.jogadas), certas: QUANTOS, total: QUANTOS }, new Date(novo.inicio)).then((guardou) => mudar((x) => x && { ...x, guardou }))
  }

  if (p?.fim)
    return (
      // Quem termina e sai para outra tela do app começa outra partida quando volta. Quem vai ler encontra o resultado aqui.
      <div className={css.fim} onClickCapture={(e) => (e.target as Element).closest('a:not([href^="/ler"])') && esquecer()}>
        <Campo cor="jenipapo">
          <Resultado titulo={`Você achou os ${QUANTOS} pares`} pesos={p.cartas.flatMap((c) => c.texto.split(' ').map((w) => w.length))} novo={{ nome: 'Jogar de novo', aoTocar: () => mudar(null) }} guardou={p.guardou}>
            <p>
              Foram {p.jogadas} jogadas. Você ganhou {pontosDaMemoria(p.jogadas)} pontos.
            </p>
            <ListaDeTrechos titulo="Os pares desta partida" itens={p.achados.map(parDe).map((x) => ({ texto: x.personagem, apoio: x.acontecimento, ref: x.ref }))} />
          </Resultado>
        </Campo>
      </div>
    )
  return p ? (
    <Mesa key={p.inicio} p={p} jogar={jogar} verResultado={() => mudar({ ...p, fim: true })} sair={esquecer} h1={h1} />
  ) : (
    <Campo cor="jenipapo">
      <Barra titulo="Memória" />
      <h1 className={css.titulo}>Ache os {QUANTOS} pares</h1>
    </Campo>
  )
}
