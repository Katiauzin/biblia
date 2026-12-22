'use client'
import { useEffect, useRef, useState } from 'react'
import { cortarNome, limparNome, nomesRepetidos, NOMES, QUANTAS, RELOGIOS, RODADAS, rodadasPossiveis, type Montagem } from '@/nucleo/grupo'
import { NIVEIS, NOME_DO_NIVEL, NOME_DO_TEMA, TEMAS } from '@/nucleo/perguntas'
import { Botao } from '../Botao'
import { Escolha } from '../Controles'
import { Campo } from '../jogo/Campo'
import { Pano } from './equipe'
import css from './Montar.module.css'
import { Topo } from './Topo'
import { BANCO } from './useGrupo'

const contar = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`

/** Quem joga e como. Vem com o que o grupo escolheu da última vez. */
export function Montar({ inicial, aoComecar }: { inicial: Montagem; aoComecar: (m: Montagem) => void }) {
  const [m, setM] = useState(inicial)
  const [tentou, setTentou] = useState(false)
  const lista = useRef<HTMLOListElement>(null)
  const alto = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    scrollTo({ top: 0, behavior: 'instant' })
    alto.current?.focus({ preventScroll: true })
  }, [])
  const mudar = (parte: Partial<Montagem>) => setM((antes) => ({ ...antes, ...parte }))
  const nomear = (i: number, nome: string) => mudar({ nomes: m.nomes.map((x, j) => (j === i ? nome : x)) })

  const { quantas, tema, nivel } = m
  const repetidos = nomesRepetidos(m.nomes.slice(0, quantas))
  const cabem = rodadasPossiveis(BANCO, { tema, nivel }, quantas)
  const rodadas = Math.min(m.rodadas, cabem)
  const doNivel = nivel && `nível ${NOME_DO_NIVEL[nivel].toLowerCase()}`
  const recorte = tema ? `${NOME_DO_TEMA[tema]}${doNivel ? ` no ${doNivel}` : ''}` : `o ${doNivel}`

  const comecar = () => {
    // No iPhone, tocar em Começar não tira o foco do campo: o nome chega aqui como foi digitado.
    const nomes = m.nomes.map((n, i) => limparNome(n) || NOMES[i])
    const iguais = nomesRepetidos(nomes.slice(0, quantas))
    if (!iguais.length) return aoComecar({ ...m, nomes })
    mudar({ nomes })
    setTentou(true)
    lista.current?.querySelectorAll('input')[iguais[0]].focus()
  }

  return (
    <Campo cor="jenipapo" largura={9999}>
      <div className={css.montar}>
        <header className={css.capa}>
          <Topo />
          <div className={css.titulo}>
            <h1 ref={alto} tabIndex={-1}>
              Modo grupo
            </h1>
            <p>Cada equipe responde na sua vez, no mesmo aparelho. Os pontos são só do grupo e não entram no seu progresso.</p>
          </div>
          <div className={css.panos} aria-hidden="true">
            {NOMES.map((n, i) => (
              <Pano key={n} equipe={i} grande className={i < quantas ? '' : css.fora} />
            ))}
          </div>
        </header>
        <form
          className={css.folha}
          onSubmit={(e) => {
            e.preventDefault()
            comecar()
          }}
        >
          <div className={css.campos}>
            <section>
              <h2>Equipes</h2>
              <Escolha titulo="Quantas equipes?" opcoes={QUANTAS.map((n) => ({ valor: n, nome: String(n) }))} valor={quantas} aoMudar={(n) => mudar({ quantas: n })} />
              <ol className={css.nomes} ref={lista}>
                {m.nomes.slice(0, quantas).map((nome, i) => {
                  const igual = repetidos.includes(i)
                  return (
                    <li key={i}>
                      <Pano equipe={i} className={css.amostra} />
                      <input
                        value={nome}
                        aria-label={`Nome da equipe ${i + 1}`}
                        aria-invalid={igual || undefined}
                        aria-describedby={igual ? `igual-${i}` : undefined}
                        autoComplete="off"
                        enterKeyHint={i < quantas - 1 ? 'next' : 'done'}
                        onKeyDown={(e) => {
                          // O Enter do teclado do celular passa para o próximo nome. Ele não começa a partida com os outros por preencher.
                          if (e.key !== 'Enter' || e.nativeEvent.isComposing) return
                          e.preventDefault()
                          const campos = lista.current!.querySelectorAll('input')
                          if (i < quantas - 1) campos[i + 1].focus()
                          else e.currentTarget.blur()
                        }}
                        onFocus={(e) => e.target.select()}
                        onChange={(e) => nomear(i, cortarNome(e.target.value))}
                        onBlur={() => nomear(i, limparNome(nome) || NOMES[i])}
                      />
                      {igual && (
                        <p id={`igual-${i}`} role={tentou ? 'alert' : undefined}>
                          Outra equipe já tem este nome.
                        </p>
                      )}
                    </li>
                  )
                })}
              </ol>
            </section>
            <section>
              <h2>Partida</h2>
              <Escolha titulo="Rodadas" opcoes={RODADAS.map((n) => ({ valor: n, nome: String(n) }))} valor={m.rodadas} aoMudar={(n) => mudar({ rodadas: n })} />
              <Escolha titulo="Nível" opcoes={[{ valor: '', nome: 'Todos' }, ...NIVEIS.map((n) => ({ valor: n, nome: NOME_DO_NIVEL[n] }))]} valor={nivel ?? ''} aoMudar={(n) => mudar({ nivel: NIVEIS.find((x) => x === n) })} />
              <div className={css.temas}>
                <Escolha titulo="Tema" opcoes={[{ valor: '', nome: 'Todos' }, ...TEMAS.map((t) => ({ valor: t, nome: NOME_DO_TEMA[t] }))]} valor={tema ?? ''} aoMudar={(t) => mudar({ tema: TEMAS.find((x) => x === t) })} />
              </div>
              <Escolha titulo="Relógio para cada resposta" opcoes={RELOGIOS.map((n) => ({ valor: n, nome: n ? `${n} s` : 'Desligado' }))} valor={m.relogio} aoMudar={(n) => mudar({ relogio: n })} />
            </section>
          </div>
          <div className={css.rodape}>
            <p role="status">
              {rodadas < m.rodadas && (
                <strong>
                  Com {quantas} equipes, {recorte} {rodadas ? `dá para ${contar(rodadas, 'rodada', 'rodadas')}` : 'não tem uma pergunta para cada uma'}.{' '}
                </strong>
              )}
              {rodadas ? `São ${rodadas * quantas} perguntas, ${rodadas} para cada equipe.` : 'Escolha outro tema ou outro nível.'}
            </p>
            {rodadas ? (
              <Botao cheio type="submit">
                Começar a partida
              </Botao>
            ) : (
              <Botao cheio onClick={() => mudar({ nivel: undefined })}>
                Usar todos os níveis
              </Botao>
            )}
          </div>
        </form>
      </div>
    </Campo>
  )
}
