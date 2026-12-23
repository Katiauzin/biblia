'use client'
import { useSearchParams } from 'next/navigation'
import { useEffect, useRef, useState, type MouseEvent, type ReactNode } from 'react'
import { useConsulta } from '@/dados/consulta'
import { useNaAba } from '@/dados/naAba'
import { diaCorrido } from '@/nucleo/calendario'
import { useAgora } from '../inicio/useAgora'
import { Barra } from '../jogo/Barra'
import { Campo } from '../jogo/Campo'
import { Retorno } from '../jogo/Retorno'
import { CHAVE, type Rodada } from './aba'
import { desafioFeito, perguntasDoDia } from './desafio'
import { Comecar, confereEscolha, Escolher, type Escolha } from './Escolher'
import { Fim } from './Fim'
import { Pergunta } from './Pergunta'
import css from './Quiz.module.css'
import { FiosDoTempo, Relogio } from './Relogio'
import { contas, montada } from './rodada'
import { usePartida } from './usePartida'

const LARGURA = 760
const semPedido = () => history.replaceState(null, '', '/quiz')

export function Quiz() {
  const pedido = useSearchParams().get('modo') === 'dia'
  const agora = useAgora()
  const hoje = agora && diaCorrido(agora)
  const { rodada, revelada, jogar, tocar, adiante, fechar, sair, travado, largado, retomar } = usePartida(pedido, hoje)
  const feito = useConsulta(async () => (hoje === null ? undefined : desafioFeito(hoje)), [hoje], hoje === null ? undefined : false)
  const [guardada, escolher] = useNaAba<Escolha | null>(`${CHAVE}.escolha`, () => null, confereEscolha)

  const [querDia, setQuerDia] = useState(false)

  const pronto = rodada !== undefined && guardada !== undefined && feito !== undefined && hoje !== null
  const direto = pronto && pedido && !rodada && !feito
  const comeca = useRef(jogar)
  useEffect(() => void (comeca.current = jogar))
  useEffect(() => {
    if (direto) void comeca.current('dia').then(semPedido)
  }, [direto])
  // O pedido já foi atendido. Se ficasse no endereço, a virada do dia trocaria o resultado pelo desafio seguinte.
  const atendido = pronto && pedido && Boolean(rodada)
  const retoma = useRef(retomar)
  useEffect(() => void (retoma.current = retomar))
  useEffect(() => {
    if (!atendido) return
    retoma.current()
    semPedido()
  }, [atendido])

  const segurar = (e: MouseEvent) => {
    // Quem usa teclado ou leitor de tela não toca duas vezes sem querer.
    if (!e.detail || !travado()) return
    e.preventDefault()
    e.stopPropagation()
  }
  const campo = (cor: 'acafrao' | 'jenipapo', dentro: ReactNode, retorno?: ReactNode) => (
    <div className={css.quiz} onClickCapture={segurar}>
      <Campo cor={cor} largura={LARGURA} retorno={retorno}>
        {dentro}
      </Campo>
    </div>
  )

  if (!pronto || direto) return campo('acafrao', <Abertura />)

  // Com o desafio feito, a tela já abre no treino, a não ser que a pessoa toque no desafio para rever o resultado.
  const escolha: Escolha = guardada && (guardada.modo !== 'dia' || !feito || querDia) ? guardada : { ...guardada, modo: feito ? 'treino' : 'dia' }
  const mudarEscolha = (e: Escolha) => {
    setQuerDia(e.modo === 'dia')
    escolher(e)
  }
  const treinar = {
    nome: 'Fazer um treino',
    aoTocar() {
      escolher({ ...escolha, modo: 'treino' })
      fechar()
      semPedido()
    },
  }

  if (!rodada && pedido && feito) return campo('jenipapo', <Fim {...feito} modo="dia" perguntas={perguntasDoDia(hoje)} novo={treinar} />)

  if (!rodada) {
    const placar = feito ? `${feito.certas} de ${feito.total}` : undefined
    const comecarEscolha = () => {
      if (escolha.modo !== 'dia') void jogar(escolha.modo, escolha)
      else if (feito) history.replaceState(null, '', '/quiz?modo=dia')
      else if (largado) retomar()
      else void jogar('dia')
    }
    return campo(
      'acafrao',
      <>
        <Barra titulo="Quiz" />
        <Escolher escolha={escolha} aoMudar={mudarEscolha} feito={placar} largado={largado} doDia={perguntasDoDia(hoje).map((p) => p.id)} />
      </>,
      <Comecar escolha={escolha} feito={placar} largado={largado} aoComecar={comecarEscolha} />,
    )
  }

  const { modo, filtro, toques, questoes, resta } = rodada
  const conta = contas(rodada)
  const perguntas = montada(rodada)

  if (rodada.fim)
    return campo(
      'jenipapo',
      <Fim
        {...conta}
        modo={modo}
        perguntas={perguntas.slice(0, Math.max(1, conta.total)).map((q) => q.pergunta)}
        guardou={!rodada.naoGuardou}
        aoMudar={modo === 'dia' ? undefined : fechar}
        novo={modo !== 'dia' ? { nome: 'Jogar de novo', aoTocar: () => void jogar(modo, filtro) } : feito || diaCorrido(new Date(rodada.em)) === hoje ? treinar : { nome: 'Fazer o desafio de hoje', aoTocar: () => void jogar('dia') }}
      />,
    )

  const i = toques.length - (rodada.aberta ? 1 : 0)
  const { pergunta, certa } = perguntas[i]
  const acertou = toques[i] === certa
  const pontos = (
    <span key={conta.pontos} className={conta.pontos ? css.pontos : undefined}>
      {conta.pontos} pontos
    </span>
  )
  return campo(
    'acafrao',
    <>
      {modo === 'tempo' ? (
        <>
          <Barra aoSair={sair} titulo={`${conta.pontos} pontos`}>
            <Relogio resta={resta} parado={revelada} />
          </Barra>
          <FiosDoTempo resta={resta} />
        </>
      ) : (
        <Barra aoSair={sair} passos={passos(rodada, i, perguntas.map((q) => q.certa))}>
          {pontos}
        </Barra>
      )}
      <Pergunta key={`${rodada.em}-${i}`} questao={perguntas[i]} toque={toques[i]} revelada={revelada} aoTocar={tocar} />
    </>,
    revelada && (
      <Retorno key={i} referencia={pergunta.referencia} acertou={acertou} seguir={{ nome: resta > 0 && toques.length < questoes.length ? 'Próxima' : 'Ver resultado', aoTocar: () => void adiante() }}>
        {rodada.aberta ? <span className="so">{acertou ? 'Certo.' : `Não foi essa. A resposta é ${pergunta.resposta}.`} </span> : <b>O tempo acabou, e esta não conta. </b>}
        {pergunta.explicacao}
      </Retorno>
    ),
  )
}

const passos = ({ toques, questoes }: Rodada, agora: number, certas: number[]) => questoes.map((_, i) => (i < toques.length ? (toques[i] === certas[i] ? 'certa' : 'errada') : i === agora ? 'agora' : 'falta'))

const Abertura = () => (
  <>
    <Barra titulo="Quiz" />
    <h1 className="so">Quiz</h1>
  </>
)

/** Enquanto o app abre no aparelho. */
export const Abrindo = () => (
  <Campo cor="acafrao" largura={LARGURA}>
    <Abertura />
  </Campo>
)
