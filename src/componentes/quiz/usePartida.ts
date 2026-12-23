'use client'
import { useEffect, useLayoutEffect, useRef } from 'react'
import { foiApagada, guardarPartida, guardarResposta, mostrarGuardada, partidaDoDia, perguntasVistas, procurarUltima, respondida } from '@/dados/jogo'
import { useAoAbrir, useNaAba } from '@/dados/naAba'
import { errou } from '@/dados/rever'
import { tocar as som } from '@/dados/som'
import { diaCorrido } from '@/nucleo/calendario'
import type { Filtro, Modo } from '@/nucleo/quiz'
import { avisar } from '../Avisos'
import { useRelogio } from '../jogo/useRelogio'
import { CHAVE, deOutroDia, ficouParaTras, largarDesafio, type Rodada } from './aba'
import { comecar, completa, confere, contas, esgotou, montada, passarTempo, responder, seguir } from './rodada'

/** Depois de cada passo, a tela ignora toques por um instante: o segundo de um toque duplo cairia no botão novo. */
const TRAVA = 400

/** `outro`: este desafio já tinha terminado em outra aba, com outro resultado, e é o de lá que vale. */
type Destino = 'guardou' | 'nao' | 'outro'

/** Guarda a partida completa. `deNovo`: ela já pode ter sido guardada antes de a tela abrir. */
async function guardarFim(r: Rodada, deNovo = false): Promise<Destino> {
  if (!completa(r)) return 'guardou'
  // O tempo acabou sem nenhuma resposta: não há partida.
  if (!r.toques.length) {
    mostrarGuardada()
    return 'guardou'
  }
  const { certas, total, pontos } = contas(r)
  const quando = new Date(r.em)
  // Os pontos do desafio valem uma vez.
  if (r.modo === 'dia') procurarUltima()
  const valeu = r.modo === 'dia' ? await partidaDoDia(diaCorrido(quando)) : undefined
  if (valeu) mostrarGuardada(valeu)
  if (valeu) return valeu.certas === certas && valeu.pontos === pontos ? 'guardou' : 'outro'
  return (await guardarPartida({ jogo: 'quiz', modo: r.modo, certas, total, pontos }, quando, deNovo)) ? 'guardou' : 'nao'
}

async function guardarUltima(r: Rodada) {
  const i = r.toques.length - 1
  const { pergunta, certa } = montada(r)[i]
  // Sem a hora do toque, vale qualquer resposta desta partida. Se ela começou com o relógio adiantado, qualquer uma.
  if (!r.tocou && (await respondida(pergunta.id, r.em > Date.now() ? 0 : r.em))) return
  await guardarResposta(pergunta, r.toques[i] === certa, r.tocou)
}

/** Recarregar logo depois do toque corta a gravação no meio: ao abrir a tela, guarda o que faltou. */
async function conferir(r: Rodada): Promise<Destino> {
  if (foiApagada(r.em)) return 'guardou'
  if (r.toques.length) await guardarUltima(r)
  return guardarFim(r, true)
}

/** A partida desta aba: nenhuma (nulo), em andamento ou no resultado. Sem valor enquanto lê a aba. `hoje` é nulo até a tela montar. */
export function usePartida(soDesafio: boolean, hoje: number | null) {
  const [naAba, mudar, esquecer] = useNaAba<Rodada | null>(CHAVE, () => null, (x): x is Rodada => confere(x) && !ficouParaTras(x))
  // Quem pediu o desafio não quer o treino que ficou pela metade, nem o resultado de outro dia ou o que não valeu. Quem não pediu escolhe o que jogar.
  const rodada = naAba && (soDesafio ? naAba.modo !== 'dia' || naAba.valeOutro || deOutroDia(naAba, hoje) : naAba.largada) ? null : naAba
  const trava = useRef(0)
  const saiu = useRef(false)
  const comecando = useRef(false)
  /** A partida como está agora, mesmo que a tela ainda não tenha se redesenhado: em aparelho lento, o relógio bate duas vezes entre um desenho e outro. */
  const viva = useRef(rodada)
  useLayoutEffect(() => void (viva.current = rodada), [rodada])

  /** Mostra o resultado que valeu, no lugar do que a pessoa acabou de fazer. */
  function verOQueValeu() {
    avisar('Você já tinha feito este desafio em outra aba. Vale o primeiro resultado.')
    esquecer()
    history.replaceState(null, '', '/quiz?modo=dia')
  }
  function terminou({ em, naoGuardou = false }: Rodada, foi: Destino) {
    // O resultado que valeu só está à mão se o desafio é o de hoje.
    const valeOutro = foi === 'outro' && diaCorrido(new Date(em)) === diaCorrido(new Date())
    if (!valeOutro && naoGuardou === (foi === 'nao')) return
    mudar((r) => (r?.em === em ? { ...r, valeOutro, naoGuardou: foi === 'nao' } : r))
    if (valeOutro && viva.current?.fim) verOQueValeu()
  }

  /** Um passo da partida. A última resposta, ou o fim do tempo, guarda a partida, antes mesmo de a pessoa ver o resultado. */
  function andar(passo: (r: Rodada) => Rodada, travar = true) {
    const antes = viva.current
    const nova = antes && passo(antes)
    if (!antes || !nova || nova === antes || saiu.current) return
    viva.current = nova
    const i = nova.toques.length - 1
    if (i >= antes.toques.length) {
      const { pergunta, certa } = montada(nova)[i]
      som(nova.toques[i] === certa ? 'certo' : 'quase')
      if (nova.toques[i] !== certa) void errou(`quiz/${pergunta.id}`)
    } else if (nova.fim && !antes.fim) som('fim')
    if (travar || esgotou(nova)) trava.current = performance.now() + TRAVA
    mudar(nova)
    void (async () => {
      if (nova.toques.length > antes.toques.length) await guardarUltima(nova)
      if (!completa(antes) && completa(nova)) terminou(nova, await guardarFim(nova))
    })()
  }

  useAoAbrir(naAba, (r) => r && void conferir(r).then((foi) => terminou(r, foi)))

  const revelada = Boolean(rodada && !rodada.fim && (rodada.aberta || esgotou(rodada)))
  useRelogio(Boolean(rodada?.modo === 'tempo' && !rodada.fim && !revelada), (ms) => andar((r) => passarTempo(r, ms), false))

  // Enter segue de qualquer lugar da tela, menos de cima de um botão ou link, que têm a ação deles.
  const adiante = () => (viva.current?.valeOutro ? verOQueValeu() : andar(seguir))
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
      som('comeca')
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
