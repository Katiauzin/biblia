import type { Pergunta } from '@/nucleo/perguntas'
import { TEMPO, type Modo } from '@/nucleo/quiz'
import { pesosDasPalavras } from '@/nucleo/texto'
import { Resultado } from '../jogo/Resultado'
import css from './Fim.module.css'

/** O fim da partida. O título acolhe quem acertou tudo e quem não acertou nenhuma. */
export function Fim({
  modo,
  certas,
  total,
  pontos,
  erradas,
  perguntas,
  novo,
  aoMudar,
  guardou = true,
}: {
  modo: Modo
  certas: number
  total: number
  pontos: number
  erradas: readonly Pergunta[]
  /** As que apareceram: o tecido é feito com as palavras delas. */
  perguntas: readonly Pergunta[]
  novo: { nome: string; aoTocar: () => void }
  /** Leva à escolha de tema e nível. */
  aoMudar?: () => void
  guardou?: boolean
}) {
  const titulo = !total ? 'O tempo passou voando' : !certas ? 'Você foi até o fim' : certas === total && total > 1 ? `Você acertou todas as ${total}` : `Você acertou ${certas} de ${total}`
  const texto = !total
    ? 'Que tal um treino, sem relógio?'
    : !certas
      ? 'É uma boa hora para reler os trechos.'
      : `Você ganhou ${pontos} pontos${modo === 'tempo' ? ` em ${TEMPO} segundos` : ''}.`
  // Só as palavras maiores, para cada listra do tecido aparecer.
  const pesos = pesosDasPalavras(perguntas.map((p) => p.pergunta).join(' ')).filter((letras) => letras > 3)
  return (
    <div className={css.fim}>
      <Resultado titulo={titulo} pesos={pesos} reler={erradas.map((p) => ({ texto: p.pergunta, apoio: `Resposta: ${p.resposta}`, ref: p.referencia }))} novo={novo} guardou={guardou}>
        <p>{texto} O tecido desta partida foi feito com as palavras das perguntas.</p>
        {aoMudar && (
          <button type="button" className={css.mudar} onClick={aoMudar}>
            Mudar tema ou nível
          </button>
        )}
      </Resultado>
    </div>
  )
}
