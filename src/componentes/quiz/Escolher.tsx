'use client'
import { useEffect, useRef, type CSSProperties, type ReactNode } from 'react'
import { NIVEIS, NOME_DO_NIVEL, NOME_DO_TEMA, TEMAS, type Nivel, type Tema } from '@/nucleo/perguntas'
import { filtrar, POR_DIA, POR_RODADA, TEMPO, type Filtro, type Modo } from '@/nucleo/quiz'
import { Botao } from '../Botao'
import css from './Escolher.module.css'
import { PERGUNTAS } from './rodada'

export interface Escolha extends Filtro {
  modo: Modo
}
export const confereEscolha = (x: unknown): x is Escolha => {
  const e = x as Escolha
  return Boolean(x) && ['treino', 'tempo', 'dia'].includes(e.modo) && (!e.tema || TEMAS.includes(e.tema)) && (!e.nivel || NIVEIS.includes(e.nivel))
}

const TUDO = { valor: undefined, nome: 'Todos' }
const DOS_TEMAS = [TUDO, ...TEMAS.map((valor) => ({ valor, nome: NOME_DO_TEMA[valor] }))]
const DOS_NIVEIS = [TUDO, ...NIVEIS.map((valor) => ({ valor, nome: NOME_DO_NIVEL[valor] }))]

/** O que jogar. `feito` é o placar do desafio de hoje, se já foi feito; `largado`, se ficou pela metade. `doDia` são as perguntas dele. */
export function Escolher({ escolha, aoMudar, feito, largado, doDia }: { escolha: Escolha; aoMudar: (e: Escolha) => void; feito?: string; largado: boolean; doDia: readonly string[] }) {
  const alto = useRef<HTMLHeadingElement>(null)
  // Quem veio do resultado tocou em um botão que não existe mais: o foco vem para cá.
  useEffect(() => {
    scrollTo({ top: 0, behavior: 'instant' })
    alto.current?.focus({ preventScroll: true })
  }, [])
  const { modo, tema, nivel } = escolha
  const dentro = modo === 'dia' ? doDia : filtrar(PERGUNTAS, escolha).map((p) => p.id)
  return (
    <>
      <h1 ref={alto} tabIndex={-1} className={css.titulo}>
        Como você quer jogar?
      </h1>
      <fieldset className={css.modos}>
        <legend className="so">Modo</legend>
        {(
          [
            ['dia', 'Desafio do dia', feito ? `Feito hoje: ${feito}` : largado ? 'Continue de onde parou' : `${POR_DIA} perguntas, iguais para todos`],
            ['treino', 'Treino', `${POR_RODADA} perguntas, sem pressa`],
            ['tempo', 'Contra o tempo', `${TEMPO} segundos, com pausa para ler`],
          ] as const
        ).map(([valor, nome, apoio]) => (
          <Opcao key={valor} grupo="modo" classe={css.modo} marcada={modo === valor} aoMarcar={() => aoMudar({ ...escolha, modo: valor })}>
            <b>{nome}</b>
            <small>{apoio}</small>
          </Opcao>
        ))}
      </fieldset>
      {modo !== 'dia' && (
        <div className={css.recorte}>
          <Grupo<Tema> titulo="Tema" opcoes={DOS_TEMAS} valor={tema} aoMudar={(v) => aoMudar({ ...escolha, tema: v })} />
          <Grupo<Nivel> titulo="Nível" opcoes={DOS_NIVEIS} valor={nivel} aoMudar={(v) => aoMudar({ ...escolha, nivel: v })} />
        </div>
      )}
      <Fios dentro={new Set(dentro)} />
    </>
  )
}

function Grupo<T extends string>({ titulo, opcoes, valor, aoMudar }: { titulo: string; opcoes: readonly { valor?: T; nome: string }[]; valor?: T; aoMudar: (v?: T) => void }) {
  return (
    <fieldset className={css.grupo}>
      <legend>{titulo}</legend>
      <div>
        {opcoes.map((o) => (
          <Opcao key={o.nome} grupo={titulo} classe={css.opcao} marcada={valor === o.valor} aoMarcar={() => aoMudar(o.valor)}>
            {o.nome}
          </Opcao>
        ))}
      </div>
    </fieldset>
  )
}

const Opcao = ({ grupo, classe, marcada, aoMarcar, children }: { grupo: string; classe: string; marcada: boolean; aoMarcar: () => void; children: ReactNode }) => (
  <label className={classe}>
    <input type="radio" name={`quiz-${grupo}`} checked={marcada} onChange={aoMarcar} />
    <span>{children}</span>
  </label>
)

const TINTAS = ['var(--pau)', 'var(--claro)', 'var(--jenipapo)', 'var(--urucum)']

/** O banco inteiro no tear: cada fio é uma pergunta, na ordem dos temas e dos níveis. Os da partida escolhida viram tecido. */
function Fios({ dentro }: { dentro: ReadonlySet<string> }) {
  // Quanto menos perguntas, mais larga cada uma, para o tecido nunca virar um risco.
  const largura = Math.max(1, (0.8 * (PERGUNTAS.length - dentro.size)) / dentro.size)
  let n = 0
  return (
    <div className={css.fios} aria-hidden="true">
      {PERGUNTAS.map(({ id }) => {
        const vai = dentro.has(id)
        const i = vai ? n++ : 0
        return <i key={id} data-vai={vai || undefined} style={vai ? ({ '--w': largura.toFixed(2), '--n': (i / dentro.size).toFixed(2), '--k': TINTAS[i % 4] } as CSSProperties) : undefined} />
      })}
    </div>
  )
}

/** O que vem na partida, em uma frase, para ninguém começar sem saber. */
function contar(modo: Modo, n: number, feito?: string) {
  if (modo === 'dia') return feito ? 'O próximo desafio chega amanhã.' : 'Cerca de 2 minutos.'
  if (modo === 'tempo') return `Há ${n} perguntas. Responda quantas der.`
  return n > POR_RODADA ? `Há ${n} perguntas. A partida tem ${POR_RODADA}.` : `Há ${n} perguntas, e a partida tem todas.`
}

/** Preso embaixo: quantas perguntas há e o botão que começa. */
export function Comecar({ escolha, feito, largado, aoComecar }: { escolha: Escolha; feito?: string; largado: boolean; aoComecar: () => void }) {
  const dia = escolha.modo === 'dia'
  return (
    <div className={css.comecar}>
      <div>
        <p role="status">{contar(escolha.modo, filtrar(PERGUNTAS, escolha).length, feito)}</p>
        <Botao cheio onClick={aoComecar}>
          {dia && feito ? 'Ver resultado' : dia && largado ? 'Continuar' : 'Começar'}
        </Botao>
      </div>
    </div>
  )
}
