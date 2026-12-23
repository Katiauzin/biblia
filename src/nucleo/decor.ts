import { embaralhar, type Acaso } from './acaso'
import { miolo, palavrasDe } from './jogos'

/** Guardar de cor: o mesmo versículo em quatro passos, cada um com menos apoio. */

export const PASSOS_DE_COR = ['completar', 'montar', 'letras', 'decor'] as const
/** Mais do que isto não cabe em uma sentada: a tela oferece uma parte. */
export const MAX_PALAVRAS = 30

const fecha = (p: string) => /[.!?;:,][”’)]*$/.test(p)

/**
 * O versículo em pedaços de 3 a 6 palavras, cortados na pontuação quando dá. Devolve onde cada pedaço começa,
 * como os cortes do Versículo embaralhado: [4, 9] são três pedaços.
 */
export function cortes(texto: string): number[] {
  const palavras = palavrasDe(texto)
  const n = palavras.length
  if (n < 7) return n > 1 ? [Math.ceil(n / 2)] : []
  const saida: number[] = []
  let i = 0
  while (n - i > 6) {
    // O corte não pode deixar menos de 3 palavras no fim.
    const ate = Math.min(6, n - i - 3)
    const naPontuacao = [6, 5, 4, 3].find((k) => k <= ate && fecha(palavras[i + k - 1]))
    i += naPontuacao ?? Math.min(ate, n - i <= 9 ? Math.ceil((n - i) / 2) : 5)
    saida.push(i)
  }
  return saida
}

/** De uma palavra a outra, contadas do zero e com as duas dentro, como `de` e `ate` em Revisao. */
export interface Parte {
  de: number
  ate: number
}
/** Uma parte menor do que isto se junta à vizinha, mesmo passando um pouco do que cabe: "E disse:" sozinho não é o que alguém quer guardar. */
const MIN_PALAVRAS = 6

/** Um versículo comprido em frases que cabem em uma sentada. Juntas, elas são o versículo inteiro. */
export function partes(texto: string): Parte[] {
  const palavras = palavrasDe(texto)
  const saida: Parte[] = []
  const conta = (p: Parte) => p.ate - p.de + 1
  const por = (p: Parte) => {
    const antes = saida.at(-1)
    if (antes && (conta(antes) < MIN_PALAVRAS || (conta(p) < MIN_PALAVRAS && conta(antes) + conta(p) <= MAX_PALAVRAS))) antes.ate = p.ate
    else saida.push(p)
  }
  for (let de = 0; de < palavras.length; ) {
    const fim = palavras.findIndex((p, i) => i >= de && /[.!?;:][”’)]*$/.test(p))
    let ate = fim < 0 ? palavras.length - 1 : fim
    // Uma frase que não cabe é cortada na última vírgula que cabe, ou antes de um "e" ou "que", sem deixar um resto pequeno demais.
    if (ate - de >= MAX_PALAVRAS) {
      const max = Math.min(de + MAX_PALAVRAS - 1, ate - MIN_PALAVRAS)
      const ultima = (serve: (i: number) => boolean) => palavras.findLastIndex((_, i) => i <= max && i >= de + MIN_PALAVRAS - 1 && serve(i))
      const virgula = ultima((i) => fecha(palavras[i]))
      const ligacao = ultima((i) => /^(e|que|para|porque|mas|quando|como)$/.test(palavras[i + 1]))
      ate = virgula >= 0 ? virgula : ligacao >= 0 ? ligacao : max
    }
    por({ de, ate })
    de = ate + 1
  }
  if (saida.length > 1 && conta(saida.at(-1)!) < MIN_PALAVRAS) saida.splice(-2, 2, { de: saida.at(-2)!.de, ate: palavras.length - 1 })
  return saida
}

/** O pedaço do versículo que a pessoa escolheu guardar. Sem parte, ele inteiro. */
export const daParte = (texto: string, p?: Partial<Parte>) => (p?.de === undefined || p.ate === undefined ? texto : palavrasDe(texto).slice(p.de, p.ate + 1).join(' '))

/**
 * As palavras que faltam no passo 1: de 3 a 5, com mais de 3 letras, todas diferentes e nunca duas seguidas, na ordem do texto.
 * As que aparecem uma vez só vêm antes: "fiel", duas vezes no versículo, só entra quando não há outra.
 */
export function faltas(texto: string, acaso: Acaso = Math.random): number[] {
  const palavras = palavrasDe(texto).map((p) => miolo(p).toLocaleLowerCase('pt-BR'))
  const quantas = palavras.length <= 10 ? 3 : palavras.length <= 20 ? 4 : 5
  const comMais = (letras: number) => palavras.flatMap((p, i) => (p.length > letras ? [i] : []))
  // "Que é a fé?" só tem palavras curtas: aí elas servem.
  const longas = [3, 1, 0].map(comMais).find((l) => l.length) ?? []
  const soUma = (i: number) => palavras.indexOf(palavras[i]) === palavras.lastIndexOf(palavras[i])
  let saida: number[] = []
  // Um sorteio pode começar por palavras que barram as vizinhas: vale o que achar mais.
  for (let vez = 0; vez < 20 && saida.length < quantas; vez++) {
    const achou: number[] = []
    for (const i of [...embaralhar(longas.filter(soUma), acaso), ...embaralhar(longas.filter((i) => !soUma(i)), acaso)])
      if (achou.length < quantas && !achou.some((x) => Math.abs(x - i) < 2 || palavras[x] === palavras[i])) achou.push(i)
    if (achou.length > saida.length) saida = achou
  }
  return saida.sort((a, b) => a - b)
}

/** Cada palavra só com a primeira letra. A pontuação fica, para dar o ritmo. */
export const primeirasLetras = (texto: string) =>
  palavrasDe(texto).map((p) => {
    const m = miolo(p)
    const [antes, fim] = m ? [p.slice(0, p.indexOf(m)), p.slice(p.indexOf(m) + m.length)] : ['', p]
    return { antes, letra: [...m][0] ?? '', resto: [...m].length - 1, depois: fim, palavra: p }
  })

/** Ver uma palavra em cada dez não muda nada: a pessoa lembrou do versículo. */
export const lembrou = (vistas: number, texto: string) => vistas * 10 <= palavrasDe(texto).length

/** Daqui a quantos dias o versículo guardado volta, em palavras. */
export const quandoVolta = (dias: number) =>
  dias <= 0 ? 'Ele está na sua lista de rever hoje.' : `Ele volta ${dias === 1 ? 'amanhã' : `daqui a ${dias} dias`}, para você lembrar.`

/** Onde a pessoa está em um versículo, para as listas. `feito` é o último passo por que ela passou. O número é o que ela vê no alto de cada passo. */
export const situacao = (feito: number) => (feito >= PASSOS_DE_COR.length ? 'Guardado de cor' : `Próximo passo: ${feito + 1} de ${PASSOS_DE_COR.length}`)
