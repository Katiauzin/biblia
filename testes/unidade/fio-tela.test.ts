import { describe, expect, it } from 'vitest'
import { continua, dataDo, fraseDe, partesDe, tocar } from '@/componentes/fio/regras'
import { PASSAGENS } from '@/dados/fioDoDia'
import { diaCorrido } from '@/nucleo/calendario'
import type { Fio } from '@/nucleo/fio'
import { palavrasDe } from '@/nucleo/jogos'
import { IDS_VERSOES } from '@/nucleo/versoes'
import { versiculo } from '../tela/texto'

const HORA = 60 * 60_000

describe('escolher a parte com o dedo', () => {
  it('o primeiro toque começa, o segundo termina, em qualquer ordem', () => {
    const um = tocar(undefined, 5)
    expect(um).toEqual({ de: 5, ate: 5, aberta: true })
    expect(tocar(um, 9)).toEqual({ de: 5, ate: 9 })
    expect(tocar(um, 2)).toEqual({ de: 2, ate: 5 })
  })
  it('dois toques na mesma palavra escolhem só ela, e o toque seguinte recomeça', () => {
    const so = tocar(tocar(undefined, 3), 3)
    expect(so).toEqual({ de: 3, ate: 3 })
    expect(tocar(so, 7)).toEqual({ de: 7, ate: 7, aberta: true })
  })
})

describe('quem toca uma vez só e segue', () => {
  const frase = (t: string, i: number) => {
    const { de, ate } = fraseDe(t, i)
    return palavrasDe(t).slice(de, ate + 1).join(' ')
  }
  it('leva a frase em que tocou, e não a palavra', () => {
    const texto = 'O caminho de Deus é perfeito; a palavra do Senhor é verdadeira. Ele protege todos os que nele se refugiam.'
    expect(frase(texto, 2)).toBe('O caminho de Deus é perfeito;')
    expect(frase(texto, 6)).toBe('a palavra do Senhor é verdadeira.')
    expect(frase(texto, 17)).toBe('Ele protege todos os que nele se refugiam.')
    expect(frase('Pois, onde estiver o seu tesouro, ali estará também o seu coração.', 3)).toBe('Pois, onde estiver o seu tesouro, ali estará também o seu coração.')
  })
  it.each(PASSAGENS.map((p) => p.ref))('toda palavra de %s cai em uma frase de quatro palavras ou mais', (ref) => {
    const [l, c, v] = ref.split('.')
    for (const id of IDS_VERSOES) {
      const t = versiculo(l, Number(c), Number(v), id)
      palavrasDe(t).forEach((_, i) => {
        const { de, ate } = fraseDe(t, i)
        expect(i >= de && i <= ate).toBe(true)
        expect(ate - de, frase(t, i)).toBeGreaterThanOrEqual(3)
      })
    }
  })
})

describe('as partes da lista, para quem usa o teclado ou o leitor de tela', () => {
  const texto = 'Eis que venho sem demora; guarda, porém, o que tens, para que ninguém o tome.'
  it('cortam na pontuação, sem deixar uma palavra sozinha', () => {
    const p = palavrasDe(texto)
    expect(partesDe(texto).map(({ de, ate }) => p.slice(de, ate + 1).join(' '))).toEqual(['Eis que venho sem demora;', 'guarda, porém,', 'o que tens,', 'para que ninguém o tome.'])
  })
  it('sem pontuação no meio, ainda há o que escolher', () => expect(partesDe('um dois três quatro cinco seis sete oito').length).toBeGreaterThan(1))
  it.each(PASSAGENS.map((p) => p.ref))('juntas, são o versículo %s inteiro', (ref) => {
    const [l, c, v] = ref.split('.')
    for (const id of IDS_VERSOES) {
      const t = versiculo(l, Number(c), Number(v), id)
      const partes = partesDe(t)
      expect(partes[0].de).toBe(0)
      expect(partes.at(-1)!.ate).toBe(palavrasDe(t).length - 1)
      partes.slice(1).forEach((p, i) => expect(p.de).toBe(partes[i].ate + 1))
      for (const p of partes) expect(p.ate).toBeGreaterThan(p.de)
    }
  })
})

describe('o fio de que dia', () => {
  const hoje = diaCorrido(new Date(2026, 11, 23))
  const fio = (x: Partial<Fio>): Fio => ({ dia: hoje, ref: 'PSA.23.4', passo: 'pensar', em: 0, ...x })
  it('o de hoje continua a qualquer hora', () => expect(continua(fio({}), hoje, 20 * HORA, undefined)).toBe(true))
  it('quem passou da meia-noite com a tela aberta termina o que começou', () => expect(continua(fio({ dia: hoje - 1 }), hoje, HORA / 6, hoje - 1)).toBe(true))
  it('quem chega em outro dia, ou volta horas depois, encontra o de hoje', () => {
    expect(continua(fio({ dia: hoje - 1 }), hoje, HORA / 6, undefined)).toBe(false)
    expect(continua(fio({ dia: hoje - 1 }), hoje, 8 * HORA, hoje - 1)).toBe(false)
    expect(continua(fio({ dia: hoje - 2 }), hoje, HORA / 6, hoje - 2)).toBe(false)
  })
  it('do dia corrido de volta para a data', () => {
    for (const d of [new Date(2026, 11, 31), new Date(2027, 0, 1), new Date(2028, 1, 29)]) expect(dataDo(diaCorrido(d))).toEqual(d)
  })
})
