'use client'
import { useRouter } from 'next/navigation'
import { useEffect, useRef, useState } from 'react'
import { tocar as som } from '@/dados/som'
import { seguir, vezAtual, type Montagem, type Partida } from '@/nucleo/grupo'
import { Botao } from '../Botao'
import { Folha } from '../Folha'
import { Campo } from '../jogo/Campo'
import { Continuar } from './Continuar'
import { Fim } from './Fim'
import css from './Grupo.module.css'
import { Montar } from './Montar'
import { Passar } from './Passar'
import { Placar } from './Placar'
import { useGrupo } from './useGrupo'
import { Vez } from './Vez'

/** Depois de cada passo, a tela ignora toques por este tempo: o segundo toque de um toque duplo não anda de novo. */
const ESPERA = 350

export function Grupo() {
  const { guardado, aberta, guarda, mudar, abrir, comecar, responder } = useGrupo()
  const [travada, setTravada] = useState(false)
  const [saindo, setSaindo] = useState(false)
  /** A pessoa quer montar outra. A partida guardada só sai quando a nova começa. */
  const [outra, setOutra] = useState(false)
  const solta = useRef<ReturnType<typeof setTimeout>>(undefined)
  /** O sorteio lê o que já foi visto, e em aparelho lento isso demora mais que a espera. */
  const sorteando = useRef(false)
  const router = useRouter()
  useEffect(() => () => clearTimeout(solta.current), [])

  const travar = () => {
    setTravada(true)
    clearTimeout(solta.current)
    solta.current = setTimeout(() => setTravada(false), ESPERA)
  }
  const andar = (f: (p: Partida) => Partida = seguir) => {
    if (travada || !guardado?.partida) return
    travar()
    const nova = f(guardado.partida)
    if (nova.etapa === 'fim') som('fim')
    mudar({ partida: nova })
  }
  const jogar = async (m: Montagem) => {
    if (travada || sorteando.current) return
    sorteando.current = true
    travar()
    som('comeca')
    await comecar(m)
    sorteando.current = false
    setOutra(false)
  }

  if (!guardado)
    return (
      <Campo cor="jenipapo">
        <h1 className="so">Modo grupo</h1>
      </Campo>
    )

  const { partida, montagem } = guardado
  const tela = () => {
    if (!partida || !aberta) {
      if (partida && partida.etapa !== 'fim' && !outra)
        return (
          <Continuar
            partida={partida}
            aoContinuar={() => {
              // Quem volta depois de um tempo recebe o aparelho de novo antes de o relógio andar.
              andar((p) => (p.etapa === 'pergunta' ? { ...p, etapa: 'passar' } : p))
              abrir(true)
            }}
            aoTrocar={() => {
              travar()
              setOutra(true)
            }}
          />
        )
      return <Montar inicial={montagem} aoComecar={jogar} />
    }
    const comum = { partida, aoSair: () => setSaindo(true), aoSeguir: () => andar() }
    // Cada vez é uma tela nova: o foco, a rolagem e as animações recomeçam.
    const vez = `${partida.etapa}-${partida.respostas.length}`
    switch (partida.etapa) {
      case 'passar':
        return <Passar key={vez} {...comum} />
      case 'placar':
        return <Placar key={vez} {...comum} />
      case 'fim':
        return (
          <Fim
            partida={partida}
            aoRepetir={() => jogar(montagem)}
            aoTrocar={() => {
              travar()
              mudar({ partida: null })
              abrir(false)
            }}
            aoSair={() => abrir(false)}
          />
        )
      default: {
        const { questao } = vezAtual(partida)
        return (
          <Vez
            key={questao.pergunta.id}
            {...comum}
            parado={saindo}
            aoResponder={(escolha) => {
              // O relógio que acaba vale mesmo com a tela travada.
              if (travada && escolha !== null) return
              travar()
              som(escolha === questao.certa ? 'certo' : 'quase')
              responder(escolha, questao.pergunta.id)
            }}
            aoGastar={(resta) => mudar({ partida: { ...partida, resta } })}
          />
        )
      }
    }
  }

  return (
    <div className={`${css.palco} ${partida && aberta ? css.grande : ''}`} data-travada={travada}>
      {tela()}
      {saindo && (
        <Folha titulo="Sair da partida?" aoFechar={() => setSaindo(false)}>
          <p>{guarda ? 'A partida fica guardada neste aparelho. Quando voltarem ao Modo grupo, vocês podem continuar de onde pararam ou começar outra.' : 'Este aparelho não deixou guardar a partida. Se vocês saírem agora, o placar se perde.'}</p>
          <div className={css.sair}>
            <Botao cheio onClick={() => setSaindo(false)}>
              Continuar jogando
            </Botao>
            <Botao
              variante="contorno"
              cheio
              onClick={() => {
                abrir(false)
                router.push('/jogar')
              }}
            >
              Sair
            </Botao>
          </div>
        </Folha>
      )}
    </div>
  )
}
