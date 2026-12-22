import type { Achada, Grade } from './jogos'

/** Onde a linha termina: na casa mais perto do dedo, só na horizontal, na vertical ou na diagonal. `y` e `x` são medidos em casas, desde o canto da grade. */
export function prender(lado: number, de: number, y: number, x: number): number {
  const [l, c] = [Math.floor(de / lado), de % lado]
  // Dedo fora da grade vale como na borda: quem marca uma palavra da última linha não a perde ao escorregar para baixo.
  const dentro = (p: number) => Math.min(lado, Math.max(0, p))
  const [dl, dc] = [dentro(y) - l - 0.5, dentro(x) - c - 0.5]
  if (Math.max(Math.abs(dl), Math.abs(dc)) < 0.5) return de
  const giro = (Math.round(Math.atan2(dl, dc) / (Math.PI / 4)) * Math.PI) / 4
  const [ul, uc] = [Math.round(Math.sin(giro)), Math.round(Math.cos(giro))]
  const ateABorda = (u: number, p: number) => (u > 0 ? lado - 1 - p : u < 0 ? p : lado)
  const n = Math.min(Math.round((dl * ul + dc * uc) / (ul * ul + uc * uc)), ateABorda(ul, l), ateABorda(uc, c))
  return de + n * (ul * lado + uc)
}

/** As casas de uma ponta à outra. Nulo quando as duas não estão em linha. */
export function casasEntre(lado: number, de: number, ate: number): number[] | null {
  const dl = Math.floor(ate / lado) - Math.floor(de / lado)
  const dc = (ate % lado) - (de % lado)
  const n = Math.max(Math.abs(dl), Math.abs(dc))
  if (dl && dc && Math.abs(dl) !== Math.abs(dc)) return null
  return Array.from({ length: n + 1 }, (_, i) => de + (n ? (i * (dl * lado + dc)) / n : 0))
}

/** A palavra escondida entre as duas pontas, em qualquer sentido. */
export const acharPalavra = (g: Grade, de: number, ate: number): Achada | undefined =>
  g.palavras.find(({ casas }) => {
    const [a, b] = [casas[0], casas[casas.length - 1]]
    return (a === de && b === ate) || (a === ate && b === de)
  })

/** 3 por palavra, ou 1 quando a pessoa pediu a dica dela. */
export const pontosDaCaca = (achadas: readonly string[], dicas: readonly string[]) => achadas.reduce((n, p) => n + (dicas.includes(p) ? 1 : 3), 0)
