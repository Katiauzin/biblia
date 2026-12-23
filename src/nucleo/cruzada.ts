import { comSemente, embaralhar, type Acaso } from './acaso'
import { naGrade } from './jogos'

/** Cruzadinha: palavras que se cruzam em uma grade que cabe em 320 px de largura. */
export const QUANTAS = 7
export const LADO = 10

/** Uma palavra no lugar dela. `l` e `c` são a linha e a coluna da primeira letra. */
export interface Posta {
  palavra: string
  l: number
  c: number
  /** Na horizontal. Falso é na vertical, de cima para baixo. */
  deitada: boolean
}
type Solta = Posta & { letras: string }

const passo = (p: { deitada: boolean }) => (p.deitada ? [0, 1] : [1, 0])
/** As casas de uma palavra, da primeira à última letra. */
export const casasDa = (p: Posta) => [...naGrade(p.palavra)].map((_, i) => (p.l + passo(p)[0] * i) * LADO + p.c + passo(p)[1] * i)

/** O pano enquanto se tece. A posição ainda pode ser negativa: tudo desliza para o canto no fim. */
class Tear {
  casas = new Map<string, { letra: string; deitada: boolean; empe: boolean }>()
  palavras: Solta[] = []
  cruzamentos = 0
  /** Menor linha, menor coluna, maior linha e maior coluna. */
  borda = [0, 0, -1, -1]

  bordaCom(p: Solta): number[] {
    const [dl, dc] = passo(p)
    const fim = [p.l + dl * (p.letras.length - 1), p.c + dc * (p.letras.length - 1)]
    if (!this.palavras.length) return [p.l, p.c, ...fim]
    const [a, b, y, z] = this.borda
    return [Math.min(a, p.l), Math.min(b, p.c), Math.max(y, fim[0]), Math.max(z, fim[1])]
  }

  /** Quantas vezes a palavra cruzaria as outras ali. Nulo quando não pode: letra diferente, fora do tamanho ou encostada em outra. */
  cabe(p: Solta): number | null {
    const [a, b, y, z] = this.bordaCom(p)
    if (y - a >= LADO || z - b >= LADO) return null
    const [dl, dc] = passo(p)
    const em = (i: number, lado = 0) => this.casas.get(`${p.l + dl * i + dc * lado},${p.c + dc * i + dl * lado}`)
    if (em(-1) || em(p.letras.length)) return null
    let cruza = 0
    for (let i = 0; i < p.letras.length; i++) {
      const casa = em(i)
      if (casa) {
        if (casa.letra !== p.letras[i] || (p.deitada ? casa.deitada : casa.empe)) return null
        cruza++
      } else if (em(i, 1) || em(i, -1)) return null
    }
    return cruza
  }

  por(p: Solta, cruza: number) {
    this.borda = this.bordaCom(p)
    const [dl, dc] = passo(p)
    ;[...p.letras].forEach((letra, i) => {
      const onde = `${p.l + dl * i},${p.c + dc * i}`
      const casa = this.casas.get(onde) ?? { letra, deitada: false, empe: false }
      if (p.deitada) casa.deitada = true
      else casa.empe = true
      this.casas.set(onde, casa)
    })
    this.palavras.push(p)
    this.cruzamentos += cruza
  }

  /** O melhor lugar para a palavra: mais cruzamentos e menos pano novo. Nulo quando ela não cruza com nada. */
  lugar(palavra: string, acaso: Acaso): [Solta, number] | null {
    const letras = naGrade(palavra)
    let melhor: [Solta, number] | null = null
    let nota = -Infinity
    for (const [onde, casa] of this.casas) {
      if (casa.deitada && casa.empe) continue
      const [l, c] = onde.split(',').map(Number)
      const deitada = !casa.deitada
      for (let i = 0; i < letras.length; i++) {
        if (letras[i] !== casa.letra) continue
        const p = { palavra, letras, deitada, l: deitada ? l : l - i, c: deitada ? c - i : c }
        const cruza = this.cabe(p)
        if (!cruza) continue
        const [a, b, y, z] = this.bordaCom(p)
        const n = cruza * 12 - (y - a + 1) * (z - b + 1) + acaso() * 10
        if (n > nota) [melhor, nota] = [[p, cruza], n]
      }
    }
    return melhor
  }
}

/** Quanto a grade é boa de jogar no celular: bem cruzada, com bastante letra e baixa, porque o teclado fica embaixo. */
function nota({ cruzamentos, casas, borda: [a, b, y, z] }: Tear) {
  const altura = Math.min(y - a, z - b) + 1
  return cruzamentos * 6 + casas.size * 0.6 - Math.max(0, altura - 6) * 6
}

/** Encosta no canto, deita a grade se ela for mais alta que larga e põe as palavras em ordem de leitura. */
function arrumar({ palavras, borda: [a, b, y, z] }: Tear): Posta[] {
  const virar = y - a > z - b
  return palavras
    .map(({ palavra, l, c, deitada }) => (virar ? { palavra, l: c - b, c: l - a, deitada: !deitada } : { palavra, l: l - a, c: c - b, deitada }))
    .sort((p, q) => Number(q.deitada) - Number(p.deitada) || p.l - q.l || p.c - q.c)
}

/**
 * Monta a grade com `quantas` palavras da lista, todas ligadas. A mesma semente e a mesma lista dão sempre a mesma grade.
 * A lista vem com as preferidas na frente (as que a pessoa ainda não viu): só procura mais longe quando as primeiras não se cruzam.
 */
export function montarCruzada(lista: readonly { palavra: string }[], semente: number, quantas = QUANTAS): Posta[] {
  const acaso = comSemente(semente)
  const vistas = new Set<string>()
  const palavras = lista.map((x) => x.palavra).filter((p) => naGrade(p).length <= LADO && !vistas.has(naGrade(p)) && vistas.add(naGrade(p)))
  for (let janela = quantas * 2; ; janela += quantas) {
    let melhor: Tear | undefined
    for (let vez = 0; vez < 60; vez++) {
      const t = new Tear()
      let fila = embaralhar(palavras.slice(0, janela), acaso)
      const primeira = fila.shift()
      if (primeira) t.por({ palavra: primeira, letras: naGrade(primeira), l: 0, c: 0, deitada: true }, 0)
      // Quem não coube agora pode caber depois de entrar outra.
      for (let entrou = true; entrou && t.palavras.length < quantas; ) {
        entrou = false
        const ficam: string[] = []
        for (const w of fila) {
          const onde = t.palavras.length < quantas ? t.lugar(w, acaso) : null
          if (onde) {
            t.por(...onde)
            entrou = true
          } else ficam.push(w)
        }
        fila = ficam
      }
      if (t.palavras.length === quantas && (!melhor || nota(t) > nota(melhor))) melhor = t
    }
    if (melhor) return arrumar(melhor)
    if (janela >= palavras.length) throw new Error('Não deu para montar a cruzadinha com estas palavras')
  }
}

/** Uma casa da grade: a letra certa e as palavras que passam por ela, pela posição na lista. */
export interface Casa {
  letra: string
  deitada?: number
  empe?: number
  /** O número que aparece no canto, onde começa uma palavra. */
  numero?: number
}
export interface Montada {
  casas: ReadonlyMap<number, Casa>
  linhas: number
  colunas: number
  /** Na ordem das postas. */
  palavras: { palavra: string; deitada: boolean; numero: number; casas: number[] }[]
}

/** Numera como nas cruzadinhas de papel: da esquerda para a direita e de cima para baixo. */
export function ler(postas: readonly Posta[]): Montada {
  const casas = new Map<number, Casa>()
  postas.forEach((p, n) => {
    const letras = naGrade(p.palavra)
    casasDa(p).forEach((k, i) => casas.set(k, { ...casas.get(k), letra: letras[i], [p.deitada ? 'deitada' : 'empe']: n }))
  })
  const comecos = [...new Set(postas.map((p) => p.l * LADO + p.c))].sort((a, b) => a - b)
  comecos.forEach((k, i) => (casas.get(k)!.numero = i + 1))
  const todas = [...casas.keys()]
  return {
    casas,
    linhas: Math.max(...todas.map((k) => Math.floor(k / LADO))) + 1,
    colunas: Math.max(...todas.map((k) => k % LADO)) + 1,
    palavras: postas.map((p) => ({ palavra: p.palavra, deitada: p.deitada, numero: casas.get(p.l * LADO + p.c)!.numero!, casas: casasDa(p) })),
  }
}

/** 5 por palavra, ou 2 quando a pessoa pediu uma letra dela. */
export const pontosDaCruzada = (quantas: number, comLetra: number) => (quantas - comLetra) * 5 + comLetra * 2
