'use client'
import { useEffect, useLayoutEffect, useRef, type CSSProperties } from 'react'
import { acertou, proximaEtapa, vezAtual, type Partida } from '@/nucleo/grupo'
import { PONTOS } from '@/nucleo/quiz'
import { pesosDasPalavras } from '@/nucleo/texto'
import { Campo } from '../jogo/Campo'
import { assentar } from '../jogo/assentar'
import { Peca, Pecas } from '../jogo/Pecas'
import { Retorno } from '../jogo/Retorno'
import { Urdume } from '../jogo/Urdume'
import { emMinutos, useRelogio } from '../jogo/useRelogio'
import { CORES, daEquipe, emPontos } from './equipe'
import { Topo } from './Topo'
import css from './Vez.module.css'

const SEGUIR = { passar: 'Próxima equipe', placar: 'Ver o placar', fim: 'Ver o resultado', pergunta: '', resposta: '' }

/** A pergunta de uma equipe e a resposta com a explicação. O relógio só anda enquanto a pergunta espera. */
export function Vez({
  partida,
  parado,
  aoSair,
  aoSeguir,
  aoResponder,
  aoGastar,
}: {
  partida: Partida
  parado: boolean
  aoSair: () => void
  aoSeguir: () => void
  aoResponder: (escolha: number | null) => void
  aoGastar: (resta: number) => void
}) {
  const { equipe, extra, questao } = vezAtual(partida)
  const { pergunta, alternativas, certa } = questao
  const { relogio, resta } = partida
  const nome = partida.equipes[equipe]
  const i = partida.respostas.length - 1
  const respondeu = partida.etapa === 'resposta'
  const escolha = respondeu ? partida.respostas[i] : undefined
  const pontos = PONTOS[pergunta.nivel]
  const alto = useRef<HTMLHeadingElement>(null)
  const pecas = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!respondeu) alto.current?.focus({ preventScroll: true })
    // eslint-disable-next-line react-hooks/exhaustive-deps -- só ao abrir a pergunta: depois, quem recebe o foco é a explicação
  }, [])

  // A explicação entra embaixo. Se ela cobrir as alternativas, a tela rola até elas aparecerem de novo.
  useLayoutEffect(() => {
    if (!respondeu) return void scrollTo({ top: 0, behavior: 'instant' })
    return assentar(pecas.current!, { behavior: document.documentElement.dataset.calmo === 'true' ? 'instant' : 'smooth' })
  }, [respondeu])

  // Guarda um passo por segundo, e não a cada batida do relógio.
  const gasto = useRef(0)
  useRelogio(relogio > 0 && !respondeu && !parado, (ms) => {
    gasto.current += ms
    if (gasto.current < Math.min(1000, resta)) return
    const falta = Math.max(0, resta - gasto.current)
    gasto.current = 0
    // O zero também é guardado: o relógio mostra 0:00 quando o tempo acaba.
    aoGastar(falta)
    if (!falta) aoResponder(null)
  })

  useEffect(() => {
    if (respondeu || parado) return
    const tecla = (e: KeyboardEvent) => {
      if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return
      const n = Number(e.key) - 1
      if (n in alternativas) aoResponder(n)
    }
    addEventListener('keydown', tecla)
    return () => removeEventListener('keydown', tecla)
  })

  const letras = pergunta.pergunta.length
  return (
    <Campo
      cor={CORES[equipe].cor}
      largura={900}
      retorno={
        respondeu && (
          <Retorno referencia={pergunta.referencia} acertou={acertou(partida, i)} seguir={{ nome: SEGUIR[proximaEtapa(partida)], aoTocar: aoSeguir }}>
            {acertou(partida, i) ? (
              <b>{extra ? `Certo para ${daEquipe(nome)}.` : `Mais ${emPontos(pontos)} para ${daEquipe(nome)}.`}</b>
            ) : (
              escolha === null && <b>O tempo acabou.</b>
            )}{' '}
            {pergunta.explicacao}
          </Retorno>
        )
      }
    >
      <Topo equipe={equipe} nome={nome} aoSair={aoSair}>
        {relogio > 0 ? (
          <span role="timer" className={css.relogio} data-fim={!respondeu && resta <= 10_000}>
            <span className="so">Faltam </span>
            {emMinutos(resta)}
          </span>
        ) : extra ? (
          'Desempate'
        ) : (
          emPontos(pontos)
        )}
      </Topo>
      {relogio > 0 && (
        <>
          <div className={css.fio} aria-hidden="true">
            <i style={{ '--resta': resta / (relogio * 1000) } as CSSProperties} />
          </div>
          <span className="so" role="status">
            {!respondeu && resta <= 10_000 && 'Faltam 10 segundos'}
          </span>
        </>
      )}
      <h1 ref={alto} tabIndex={-1} className={css.pergunta} data-letras={letras < 46 ? 'poucas' : letras > 90 ? 'muitas' : undefined}>
        {pergunta.pergunta}
      </h1>
      <Urdume pesos={pesosDasPalavras(pergunta.pergunta)} pronto={respondeu} cores={CORES[equipe].fios} />
      <div ref={pecas} className={css.alternativas}>
        <Pecas rotulo="Alternativas">
          {alternativas.map((a, n) => {
            const estado = !respondeu ? 'livre' : n === certa ? 'certa' : n === escolha ? 'errada' : 'fora'
            const selo = estado === 'certa' ? (escolha === certa ? 'Certo' : 'Resposta') : estado === 'errada' ? 'Não foi essa' : undefined
            return (
              <Peca key={a} estado={estado} selo={selo} tecla={n + 1} disabled={respondeu} onClick={() => aoResponder(n)}>
                {a}
              </Peca>
            )
          })}
        </Pecas>
      </div>
    </Campo>
  )
}
