'use client'
import { useEffect, useRef } from 'react'
import { guardarPartida, guardarResposta, partidaDoDia, perguntasVistas } from '@/dados/jogo'
import { useNaAba } from '@/dados/naAba'
import { diaCorrido } from '@/nucleo/calendario'
import type { Filtro, Modo } from '@/nucleo/quiz'
import { useRelogio } from '../jogo/useRelogio'
import { CHAVE, type Rodada } from './aba'
import { comecar, completa, confere, contas, esgotou, montada, responder, seguir } from './rodada'

/** Depois de cada passo, a tela ignora toques por um instante: o segundo de um toque duplo cairia no botão novo. */
const TRAVA = 400

async function guardar(antes: Rodada, r: Rodada): Promise<boolean> {
  const i = antes.toques.length
  if (r.toques.length > i) {
    const { pergunta, certa } = montada(r)[i]
    await guardarResposta(pergunta, r.toques[i] === certa)
  }
  if (completa(antes) || !completa(r) || !r.toques.length) return true
  const { certas, total, pontos } = contas(r)
  const quando = new Date(r.em)
  // Outra aba pode ter terminado o mesmo desafio: os pontos dele valem uma vez.
  if (r.modo === 'dia' && (await partidaDoDia(diaCorrido(quando)))) return true
  return guardarPartida({ jogo: 'quiz', modo: r.modo, certas, total, pontos }, quando)
}

/** A partida desta aba: nenhuma (nulo), em andamento ou no resultado. Sem valor enquanto lê a aba. */
export function usePartida(soDesafio: boolean) {
  const [naAba, mudar, esquecer] = useNaAba<Rodada | null>(CHAVE, () => null, confere)
  // Quem pediu o desafio não quer o treino que ficou pela metade.
  const rodada = soDesafio && naAba && naAba.modo !== 'dia' ? null : naAba
  const trava = useRef(0)
  const saiu = useRef(false)

  /** Um passo da partida. A última resposta, ou o fim do tempo, guarda a partida, antes mesmo de a pessoa ver o resultado. */
  function andar(nova: Rodada, travar = true) {
    if (!rodada || nova === rodada || saiu.current) return
    if (travar) trava.current = performance.now() + TRAVA
    mudar(nova)
    void guardar(rodada, nova).then((deu) => deu || mudar((r) => r && { ...r, naoGuardou: true }))
  }

  const revelada = Boolean(rodada && !rodada.fim && (rodada.aberta || esgotou(rodada)))
  useRelogio(Boolean(rodada?.modo === 'tempo' && !rodada.fim && !revelada), (ms) => {
    if (!rodada) return
    const nova = { ...rodada, resta: Math.max(0, rodada.resta - ms) }
    andar(nova, esgotou(nova))
  })

  // Enter segue de qualquer lugar da tela, menos de cima de um botão ou link, que têm a ação deles.
  const adiante = () => rodada && andar(seguir(rodada))
  const segue = useRef(adiante)
  useEffect(() => void (segue.current = adiante))
  useEffect(() => {
    if (!revelada) return
    const f = (e: KeyboardEvent) => {
      if (e.key === 'Enter' && !e.repeat && !(e.target instanceof Element && e.target.closest('a, button'))) segue.current()
    }
    addEventListener('keydown', f)
    return () => removeEventListener('keydown', f)
  }, [revelada])

  return {
    rodada,
    /** A resposta está na tela: a pessoa respondeu ou o tempo acabou. */
    revelada,
    async jogar(modo: Modo, filtro: Filtro = {}) {
      const vistas = modo === 'dia' ? new Map<string, number>() : await perguntasVistas()
      trava.current = performance.now() + TRAVA
      mudar(comecar(modo, filtro, vistas, new Date()))
    },
    tocar: (lugar: number) => rodada && andar(responder(rodada, lugar)),
    adiante,
    /** Tira a partida da tela, para escolher outra. */
    fechar: () => mudar(null),
    /** Sai do jogo sem guardar nada. */
    sair() {
      saiu.current = true
      esquecer()
    },
    travado: () => performance.now() < trava.current,
  }
}
