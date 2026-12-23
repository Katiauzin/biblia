import { cortes, partes } from '@/nucleo/decor'
import type { Fio } from '@/nucleo/fio'
import { palavrasDe } from '@/nucleo/jogos'

/** De uma palavra a outra do versículo, contadas do zero e com as duas dentro. */
export interface Parte {
  de: number
  ate: number
}
/** `aberta`: a pessoa já disse onde começa, e falta dizer onde termina. */
export interface Escolha extends Parte {
  aberta?: boolean
}

/** O primeiro toque marca uma ponta, e o segundo, a outra. O terceiro começa de novo. */
export const tocar = (e: Escolha | undefined, i: number): Escolha => (e?.aberta ? { de: Math.min(e.de, i), ate: Math.max(e.ate, i) } : { de: i, ate: i, aberta: true })

/** O versículo em partes, da pontuação à pontuação. Juntas, são ele inteiro. */
export function partesDe(texto: string): Parte[] {
  const palavras = palavrasDe(texto)
  const saida: Parte[] = []
  let de = 0
  palavras.forEach((p, i) => {
    const fim = i === palavras.length - 1
    // Uma palavra sozinha, como "guarda,", segue com as vizinhas.
    if (!fim && (i === de || !/[.!?;:,][”’)]*$/.test(p))) return
    if (fim && i === de && saida.length) saida.at(-1)!.ate = i
    else saida.push({ de, ate: i })
    de = i + 1
  })
  if (saida.length > 1) return saida
  const pontas = [0, ...cortes(texto), palavras.length]
  return pontas.slice(1).map((ate, i) => ({ de: pontas[i], ate: ate - 1 }))
}

/** A frase em que está a palavra `i`. É o que leva quem toca uma vez só e segue: uma palavra solta, como "o", não diz nada. */
export const fraseDe = (texto: string, i: number): Parte => partes(texto).find((p) => i <= p.ate)!

/** A data de um dia corrido, no calendário da pessoa. */
export function dataDo(dia: number) {
  const d = new Date(dia * 86_400_000)
  return new Date(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate())
}

const PAUSA = 60 * 60_000
/** Quem passa da meia-noite com o fio na mão termina o mesmo. `daqui` é o dia em que esta tela foi aberta: quem chega de novo encontra o de hoje. */
export const continua = (f: Fio, hoje: number, agora: number, daqui: unknown) => f.dia === hoje || (f.dia === hoje - 1 && daqui === f.dia && agora - f.em < PAUSA)
