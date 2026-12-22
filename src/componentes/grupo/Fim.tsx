'use client'
import { Fragment, useEffect, useRef, useState, type CSSProperties } from 'react'
import { colocacao, naFrente, semAcerto, type Partida } from '@/nucleo/grupo'
import { lerTrecho, nomeTrecho } from '@/nucleo/trecho'
import { Botao } from '../Botao'
import { Campo } from '../jogo/Campo'
import { useEnderecoDoTrecho } from '../jogo/Retorno'
import { Colunas } from './Colunas'
import { CORES, daEquipe, emPontos, listar, maiuscula } from './equipe'
import css from './Fim.module.css'
import texto from './Placar.module.css'

/** Quantas perguntas para reler aparecem de começo. Uma partida grande pode ter dezenas. */
const POUCAS = 5
const FIOS = 30

/** O fim: quem venceu, o pódio com todas as equipes e o que vale reler. */
export function Fim({ partida, aoRepetir, aoTrocar, aoSair }: { partida: Partida; aoRepetir: () => void; aoTrocar: () => void; aoSair: () => void }) {
  const venceram = naFrente(partida)
  const nomes = venceram.map((e) => partida.equipes[e])
  const { pontos } = colocacao(partida)[0]
  const noDesempate = venceram.length === 1 && partida.respostas.length > partida.questoes.length
  const reler = semAcerto(partida)
  const [todas, setTodas] = useState(false)
  const alto = useRef<HTMLHeadingElement>(null)
  const endereco = useEnderecoDoTrecho()
  useEffect(() => {
    scrollTo({ top: 0, behavior: 'instant' })
    alto.current?.focus({ preventScroll: true })
  }, [])
  // O jenipapo é a cor desta tela: um fio dele apagaria pedaços do texto.
  const cores = venceram.flatMap((e) => [`var(--${CORES[e].cor})`, CORES[e].fios.find((f) => f !== 'var(--jenipapo)')!])
  return (
    <Campo cor="jenipapo" largura={1200}>
      <div className={css.festa} aria-hidden="true">
        {Array.from({ length: FIOS }, (_, i) => (
          <i key={i} style={{ '--x': (i * 61.8) % 100, '--n': (i * 7) % 10, '--k': cores[i % cores.length], '--g': `${((i * 47) % 140) - 70}deg` } as CSSProperties} />
        ))}
      </div>
      <div className={css.tela}>
        <div className={`${texto.texto} ${css.titulo}`}>
          <h1 ref={alto} tabIndex={-1}>
            {nomes.length === 1
              ? `${maiuscula(daEquipe(nomes[0]))} venceu!`.split(' ').map((p, i) => <Fragment key={i}>{i > 0 && ' '}{p.includes('-') ? <span className={css.inteiro}>{p}</span> : p}</Fragment>)
              : 'Vitória dividida!'}
          </h1>
          <p>
            {nomes.length === 1
              ? `${emPontos(pontos)}${noDesempate ? ', com o primeiro lugar decidido no desempate' : ` em ${partida.rodadas} ${partida.rodadas === 1 ? 'rodada' : 'rodadas'}`}.`
              : `${listar(nomes)} chegaram juntas ao primeiro lugar, com ${emPontos(pontos)}.`}
          </p>
        </div>
        <Colunas partida={partida} modo="podio" />
        <div className={`${texto.acao} ${css.acoes}`}>
          <Botao variante="claro" cheio onClick={aoRepetir}>
            Jogar de novo com as mesmas equipes
          </Botao>
          <Botao variante="contorno" cheio onClick={aoTrocar}>
            Trocar equipes
          </Botao>
          <Botao variante="texto" cheio href="/jogar" onClick={aoSair}>
            Escolher outro jogo
          </Botao>
        </div>
      </div>
      {reler.length > 0 && (
        <section className={css.reler}>
          <h2>Para reler</h2>
          <ul>
            {(todas ? reler : reler.slice(0, POUCAS)).map(({ pergunta: p }) => (
              <li key={p.id}>
                <p>{p.pergunta}</p>
                <p className={css.resposta}>Resposta: {p.resposta}</p>
                <Botao variante="contorno" href={endereco(p.referencia)} className={css.ler}>
                  Ler {nomeTrecho(lerTrecho(p.referencia)!)}
                </Botao>
              </li>
            ))}
          </ul>
          {!todas && reler.length > POUCAS && (
            <Botao variante="contorno" cheio onClick={() => setTodas(true)}>
              Ver mais {reler.length - POUCAS}
            </Botao>
          )}
        </section>
      )}
    </Campo>
  )
}
