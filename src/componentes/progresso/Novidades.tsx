'use client'
import { liveQuery } from 'dexie'
import { usePathname } from 'next/navigation'
import { useEffect, useRef, useState } from 'react'
import { banco } from '@/dados/banco'
import { comecarCalado, lerDosPontos, nivelNovo } from '@/dados/nivel'
import { lerFeitos, medalhasNovas, pontosDe } from '@/dados/progresso'
import { tocar as som } from '@/dados/som'
import { emJogo } from '../jogar/lista'
import { enfileirar, type Novidade } from './fila'
import { MedalhaNova } from './MedalhaNova'
import { NivelNovo } from './NivelNovo'
import css from './Novidades.module.css'

/** Espera a tela da partida ou do fim do capítulo assentar, e junta o que chega em duas gravações seguidas. */
const RESPIRO = 700
const DURA = 7000
/** Tempo de ler o aviso. Depois dele, qualquer toque o fecha. */
const VISTO = 1500

const emUso = (e: HTMLElement | null) => Boolean(e?.matches(':focus-within') || (matchMedia('(hover: hover)').matches && e?.matches(':hover')))

/**
 * Avisa, em qualquer tela, quando a pessoa sobe de nível ou ganha uma medalha, um aviso de cada vez. Fica no alto, porque embaixo estão os botões de seguir.
 * No meio de um jogo não aparece: as respostas do quiz não contam aqui, só a partida terminada.
 */
export function Novidades() {
  const [fila, setFila] = useState<readonly Novidade[]>([])
  /** A pessoa seguiu adiante em um jogo com outro aviso na fila: ele espera ela sair de lá. */
  const [segura, setSegura] = useState(false)
  const caixa = useRef<HTMLDivElement>(null)
  const jogando = emJogo(usePathname())
  if (segura && !jogando) setSegura(false)

  useEffect(() => {
    let espera: ReturnType<typeof setTimeout>
    const olhar = async () => {
      // Uma aba escondida não gasta o aviso, e uma folha aberta ficaria por cima dele.
      if (document.visibilityState === 'hidden') return
      // Na partida com amigos ninguém para o relógio: os pontos da partida anterior podem chegar no meio de uma pergunta.
      if (document.querySelector('dialog:modal, [data-sem-avisos]')) return marcar()
      const [feitos, dados] = await Promise.all([lerFeitos(), lerDosPontos()])
      const [nivel, medalhas] = [nivelNovo(pontosDe(dados)), medalhasNovas(feitos)]
      if (!nivel && !medalhas.length) return
      setSegura(false)
      setFila((f) => enfileirar(f, nivel, medalhas))
    }
    const marcar = () => {
      clearTimeout(espera)
      espera = setTimeout(() => void olhar().catch(() => {}), RESPIRO)
    }
    let primeira = true
    const vigia = liveQuery(() => Promise.all([banco.leituras, banco.partidas, banco.dias, banco.notas, banco.lidosNoPlano].map((t) => t.count()))).subscribe({
      next: () => {
        // Quem abre o app direto em um jogo espera a partida acabar. O nível de antes dela já fica anotado.
        if (primeira && jogando) void lerDosPontos().then((d) => comecarCalado(pontosDe(d)), () => {})
        else marcar()
        primeira = false
      },
      error: () => {},
    })
    const voltou = () => !jogando && marcar()
    document.addEventListener('visibilitychange', voltou)
    return () => {
      clearTimeout(espera)
      vigia.unsubscribe()
      document.removeEventListener('visibilitychange', voltou)
    }
  }, [jogando])

  const naTela = segura ? undefined : fila[0]
  const passar = () => setFila((f) => f.slice(1))
  useEffect(() => {
    if (!naTela) return
    som(naTela.tipo === 'nivel' ? 'nivel' : 'medalha')
    let t: ReturnType<typeof setTimeout>
    const fechar = () => void (emUso(caixa.current) ? (t = setTimeout(fechar, 2000)) : setFila((f) => f.slice(1)))
    t = setTimeout(fechar, DURA)
    // Quem segue para outro capítulo ou joga de novo não leva o aviso junto: ele cobriria o título, o relógio e o botão de sair.
    const seguiu = () => {
      setFila((f) => f.slice(1))
      setSegura(true)
    }
    const visto = setTimeout(() => addEventListener('click', seguiu), VISTO)
    return () => {
      clearTimeout(t)
      clearTimeout(visto)
      removeEventListener('click', seguiu)
    }
  }, [naTela])

  return (
    <div className={css.alto} aria-live="polite">
      {naTela && (
        <div key={JSON.stringify(naTela)} ref={caixa} className={css.nova} data-tipo={naTela.tipo} onKeyDown={(e) => e.key === 'Escape' && passar()}>
          {naTela.tipo === 'nivel' ? <NivelNovo nivel={naTela.nivel} aoIr={passar} /> : <MedalhaNova ids={naTela.ids} aoIr={passar} />}
        </div>
      )}
    </div>
  )
}
