import { comSemente, embaralhar, menosVistos, type Acaso } from './acaso'
import { NIVEIS, type Nivel, type Pergunta, type Tema } from './perguntas'

export const PONTOS: Record<Nivel, number> = { facil: 10, medio: 15, dificil: 20 }
export const POR_DIA = 5
export const POR_RODADA = 10
/** Segundos do modo contra o tempo. */
export const TEMPO = 90

export type Modo = 'treino' | 'tempo' | 'dia'

/** A pergunta como aparece na tela, com as alternativas em ordem sorteada. */
export interface Questao {
  pergunta: Pergunta
  alternativas: string[]
  /** O lugar da certa, de 0 a 3. */
  certa: number
}

export interface Filtro {
  tema?: Tema
  nivel?: Nivel
}

export const filtrar = (banco: readonly Pergunta[], { tema, nivel }: Filtro) => banco.filter((p) => (!tema || p.tema === tema) && (!nivel || p.nivel === nivel))

/** Sorteia o lugar das alternativas. A certa nunca fica 3 vezes seguidas no mesmo lugar. */
export function montar(perguntas: readonly Pergunta[], acaso: Acaso = Math.random): Questao[] {
  const lugares: number[] = []
  return perguntas.map((pergunta) => {
    const [a, b] = lugares.slice(-2)
    const livres = pergunta.alternativas.map((_, i) => i).filter((i) => !(a === b && i === a))
    const certa = livres[Math.floor(acaso() * livres.length)]
    lugares.push(certa)
    const alternativas = embaralhar(pergunta.alternativas.filter((x) => x !== pergunta.resposta), acaso)
    alternativas.splice(certa, 0, pergunta.resposta)
    return { pergunta, alternativas, certa }
  })
}

/** Uma rodada nova: evita o que a pessoa viu há pouco. No treino vem da mais fácil para a mais difícil. */
export function novaRodada(banco: readonly Pergunta[], modo: 'treino' | 'tempo', filtro: Filtro, vistas: ReadonlyMap<string, number>, acaso: Acaso = Math.random): Questao[] {
  const fila = menosVistos(filtrar(banco, filtro), vistas, acaso)
  if (modo === 'tempo') return montar(fila, acaso)
  return montar(porNivel(fila.slice(0, POR_RODADA)), acaso)
}

const porNivel = (l: readonly Pergunta[]) => [...l].sort((a, b) => NIVEIS.indexOf(a.nivel) - NIVEIS.indexOf(b.nivel))

/**
 * As 5 perguntas do dia, iguais para todos. O banco é repartido como cartas, da mais fácil para a mais difícil:
 * cada dia recebe de todos os níveis, com temas diferentes, e a mesma pergunta só volta quando o banco inteiro já passou.
 */
export function rodadaDoDia(banco: readonly Pergunta[], dia: number): Questao[] {
  const dias = Math.floor(banco.length / POR_DIA)
  if (!dias) return montar(banco, comSemente(dia))
  const baralho = porNivel(embaralhar([...banco].sort((a, b) => (a.id < b.id ? -1 : 1)), comSemente(2026)))
  const maos: Pergunta[][] = Array.from({ length: dias }, () => [])
  for (let i = 0; i < POR_DIA; i++) {
    const monte = baralho.slice(i * dias, (i + 1) * dias)
    for (const mao of maos) {
      const k = monte.findIndex((p) => mao.every((x) => x.tema !== p.tema))
      mao.push(...monte.splice(Math.max(0, k), 1))
    }
  }
  return montar(maos[((dia % dias) + dias) % dias], comSemente(dia))
}

export const pontosDe = (respostas: readonly { nivel: Nivel; certa: boolean }[]) => respostas.reduce((s, r) => s + (r.certa ? PONTOS[r.nivel] : 0), 0)
