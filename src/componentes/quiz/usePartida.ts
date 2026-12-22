'use client'
import { useEffect, useLayoutEffect, useRef } from 'react'
import { guardarPartida, guardarResposta, partidaDoDia, perguntasVistas } from '@/dados/jogo'
import { useNaAba } from '@/dados/naAba'
import { diaCorrido } from '@/nucleo/calendario'
import type { Filtro, Modo } from '@/nucleo/quiz'
import { useRelogio } from '../jogo/useRelogio'
import { CHAVE, deOutroDia, largarDesafio, type Rodada } from './aba'
import { comecar, completa, confere, contas, esgotou, montada, passarTempo, responder, seguir } from './rodada'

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

/** A partida desta aba: nenhuma (nulo), em andamento ou no resultado. Sem valor enquanto lê a aba. `hoje` é nulo até a tela montar. */
export function usePartida(soDesafio: boolean, hoje: number | null) {
  const [naAba, mudar, esquecer] = useNaAba<Rodada | null>(CHAVE, () => null, confere)
  // Quem pediu o desafio não quer o treino que ficou pela metade, nem o resultado de outro dia. Quem não pediu escolhe o que jogar.
  const rodada = naAba && (soDesafio ? naAba.modo !== 'dia' || deOutroDia(naAba, hoje) : naAba.largada) ? null : naAba
  const trava = useRef(0)
  const saiu = useRef(false)
  const comecando = useRef(false)
  /** A partida como está agora, mesmo que a tela ainda não tenha se redesenhado: em aparelho lento, o relógio bate duas vezes entre um desenho e outro. */
  const viva = useRef(rodada)
  useLayoutEffect(() => void (viva.current = rodada), [rodada])

  /** Um passo da partida. A última resposta, ou o fim do tempo, guarda a partida, antes mesmo de a pessoa ver o resultado. */
  function andar(passo: (r: Rodada) => Rodada, travar = true) {
    const antes = viva.current
    const nova = antes && passo(antes)
    if (!antes || !nova || nova === antes || saiu.current) return
    viva.current = nova
    if (travar || esgotou(nova)) trava.current = performance.now() + TRAVA
    mudar(nova)
    void guardar(antes, nova).then((deu) => deu || mudar((r) => r && { ...r, naoGuardou: true }))
  }

  const revelada = Boolean(rodada && !rodada.fim && (rodada.aberta || esgotou(rodada)))
  useRelogio(Boolean(rodada?.modo === 'tempo' && !rodada.fim && !revelada), (ms) => andar((r) => passarTempo(r, ms), false))

  // Enter segue de qualquer lugar da tela, menos de cima de um botão ou link, que têm a ação deles.
  const adiante = () => andar(seguir)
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
      if (comecando.current) return
      comecando.current = true
      const vistas = modo === 'dia' ? new Map<string, number>() : await perguntasVistas()
      comecando.current = false
      trava.current = performance.now() + TRAVA
      mudar(comecar(modo, filtro, vistas, new Date()))
    },
    tocar: (lugar: number) => andar((r) => responder(r, lugar)),
    adiante,
    /** Tira a partida da tela, para escolher outra. */
    fechar: () => mudar(null),
    /** O desafio que ficou pela metade quando a pessoa saiu pelo X. */
    largado: Boolean(naAba?.largada && !deOutroDia(naAba, hoje)),
    retomar() {
      if (!naAba?.largada) return
      trava.current = performance.now() + TRAVA
      mudar({ ...naAba, largada: false })
    },
    /** Sai do jogo sem guardar nada. */
    sair() {
      saiu.current = true
      if (rodada?.modo === 'dia') largarDesafio()
      else esquecer()
    },
    travado: () => performance.now() < trava.current,
  }
}
