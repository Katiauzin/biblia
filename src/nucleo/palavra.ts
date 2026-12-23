import { comSemente } from './acaso'

/** Palavra do dia: 5 letras, 6 tentativas. Aqui as palavras chegam sem acento e em maiúsculas, como `naGrade` devolve. */
export const LETRAS = 5
export const TENTATIVAS = 6
/** Pela tentativa em que a pessoa descobriu. */
export const PONTOS = [40, 35, 30, 25, 20, 15] as const
/** Outra palavra, depois da do dia. */
export const PONTOS_TREINO = 10

/** A letra está no lugar certo, em outro lugar da palavra ou fora dela. */
export type Casa = 'certa' | 'perto' | 'fora'

/** Uma letra que a palavra tem uma vez só marca uma casa só, mesmo que a pessoa a tenha posto em duas. */
export function conferir(tentativa: string, palavra: string): Casa[] {
  const r: Casa[] = [...tentativa].map((x, i) => (x === palavra[i] ? 'certa' : 'fora'))
  const sobram = [...palavra].filter((_, i) => r[i] !== 'certa')
  return r.map((casa, i) => {
    const k = casa === 'certa' ? -1 : sobram.indexOf(tentativa[i])
    if (k < 0) return casa
    sobram.splice(k, 1)
    return 'perto'
  })
}

/** O melhor que já se sabe de cada letra, para o teclado. */
export function letrasConhecidas(tentativas: readonly string[], palavra: string): Map<string, Casa> {
  const vale = { certa: 2, perto: 1, fora: 0 }
  const m = new Map<string, Casa>()
  for (const t of tentativas)
    conferir(t, palavra).forEach((casa, i) => {
      const antes = m.get(t[i])
      if (!antes || vale[casa] > vale[antes]) m.set(t[i], casa)
    })
  return m
}

const SEMENTE = 20261222
/** 22 de dezembro de 2026, em dias corridos: o primeiro dia da primeira volta pela lista. */
const INICIO = 20809

/**
 * A ordem dos dias. Cada palavra entra em um lugar sorteado, e a que estava lá vai para o fim da fila.
 * O sorteio de cada uma só depende das anteriores: uma palavra nova no fim da lista muda um dia só, e os outros ficam como eram.
 * Embaralhar tudo de novo mudaria todos. Depois de uma volta inteira, a ordem recomeça.
 */
export function ordemDosDias(quantas: number): number[] {
  const acaso = comSemente(SEMENTE)
  const r: number[] = []
  for (let i = 0; i < quantas; i++) {
    const j = Math.floor(acaso() * (i + 1))
    r.push(r[j])
    r[j] = i
  }
  return r
}

/** O item de um dia corrido e os dos dias seguintes. */
export function doDia<T>(lista: readonly T[], dia: number, quantos = 1): T[] {
  const n = lista.length
  const ordem = ordemDosDias(n)
  return Array.from({ length: Math.min(quantos, n) }, (_, i) => lista[ordem[(((dia - INICIO + i) % n) + n) % n]])
}

const QUADRADO: Record<Casa, string> = { certa: '🟨', perto: '🟪', fora: '⬜' }

/** O resultado para mandar a alguém: mostra o caminho, sem a palavra. */
export function textoDoResultado({ dia, tentativas, palavra, endereco }: { dia: string; tentativas: readonly string[]; palavra: string; endereco: string }): string {
  const descobriu = tentativas.at(-1) === palavra
  return [
    `Palavra do dia, ${dia}`,
    descobriu ? `Descobri em ${tentativas.length} de ${TENTATIVAS} tentativas.` : 'Desta vez não descobri. E você?',
    '',
    ...tentativas.map((t) => conferir(t, palavra).map((c) => QUADRADO[c]).join('')),
    '',
    `${QUADRADO.certa} lugar certo, ${QUADRADO.perto} outro lugar, ${QUADRADO.fora} fora`,
    `Grão a Grão: ${endereco}`,
  ].join('\n')
}
