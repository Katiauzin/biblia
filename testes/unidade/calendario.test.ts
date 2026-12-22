import { afterEach, describe, expect, it } from 'vitest'
import { diaCorrido, doDia, porExtenso, saudacao } from '@/nucleo/calendario'

const fusoDaMaquina = process.env.TZ
const noFuso = <T,>(tz: string, f: () => T): T => {
  process.env.TZ = tz
  return f()
}
afterEach(() => {
  if (fusoDaMaquina === undefined) delete process.env.TZ
  else process.env.TZ = fusoDaMaquina
})

describe('diaCorrido', () => {
  it('só muda à meia-noite da pessoa', () => {
    const d = diaCorrido(new Date(2026, 11, 22, 0, 0, 0))
    expect(diaCorrido(new Date(2026, 11, 22, 23, 59, 59))).toBe(d)
    expect(diaCorrido(new Date(2026, 11, 23, 0, 0, 0))).toBe(d + 1)
  })

  it('segue sem salto na virada do ano e em ano bissexto', () => {
    expect(diaCorrido(new Date(2027, 0, 1)) - diaCorrido(new Date(2026, 11, 31))).toBe(1)
    expect(diaCorrido(new Date(2028, 2, 1)) - diaCorrido(new Date(2028, 1, 28))).toBe(2)
    expect(diaCorrido(new Date(2029, 0, 1)) - diaCorrido(new Date(2028, 0, 1))).toBe(366)
  })

  it.each([
    ['America/Sao_Paulo', 2018, 10, 4], // em 2018 o relógio pulou a meia-noite
    ['America/Sao_Paulo', 2019, 1, 16],
    ['America/New_York', 2026, 2, 8],
    ['America/New_York', 2026, 10, 1],
  ])('não pula nem repete dia no horário de verão: %s %i/%i/%i', (tz, a, m, d) => {
    noFuso(tz, () => {
      const dias = [-1, 0, 1, 2].map((n) => diaCorrido(new Date(a, m, d + n, 12)))
      expect(dias).toEqual([0, 1, 2, 3].map((n) => dias[0] + n))
      // Um dia de 23 ou 25 horas continua sendo um dia só.
      expect(diaCorrido(new Date(a, m, d, 1, 30))).toBe(diaCorrido(new Date(a, m, d, 23, 30)))
    })
  })

  it('usa a data do lugar onde a pessoa está', () => {
    const instante = Date.UTC(2026, 11, 23, 2, 30)
    const sp = noFuso('America/Sao_Paulo', () => diaCorrido(new Date(instante)))
    const lisboa = noFuso('Europe/Lisbon', () => diaCorrido(new Date(instante)))
    const toquio = noFuso('Asia/Tokyo', () => diaCorrido(new Date(instante)))
    expect(lisboa).toBe(sp + 1)
    expect(toquio).toBe(sp + 1)
    // Na mesma data, o dia é o mesmo em qualquer fuso.
    const mesmoDia = ['America/Sao_Paulo', 'Asia/Tokyo', 'Pacific/Kiritimati', 'Pacific/Pago_Pago'].map((tz) => noFuso(tz, () => diaCorrido(new Date(2026, 11, 22, 9))))
    expect(new Set(mesmoDia).size).toBe(1)
  })
})

describe('doDia', () => {
  const lista = ['a', 'b', 'c']
  it('percorre a lista inteira e recomeça, também antes de 1970', () => {
    for (const inicio of [new Date(2026, 11, 30), new Date(1969, 11, 30)]) {
      const vistos = [0, 1, 2, 3].map((n) => doDia(lista, new Date(inicio.getFullYear(), inicio.getMonth(), inicio.getDate() + n)))
      expect(new Set(vistos.slice(0, 3)).size).toBe(3)
      expect(vistos[3]).toBe(vistos[0])
    }
  })
  it('lista vazia não quebra', () => expect(doDia([], new Date())).toBeUndefined())
})

describe('porExtenso e saudacao', () => {
  it('escreve a data como se fala', () => {
    expect(porExtenso(new Date(2026, 11, 22))).toBe('terça-feira, 22 de dezembro')
    expect(porExtenso(new Date(2027, 0, 1))).toBe('sexta-feira, 1º de janeiro')
    expect(porExtenso(new Date(2027, 0, 31))).toBe('domingo, 31 de janeiro')
  })
  it.each([
    [0, 'Boa noite'],
    [4, 'Boa noite'],
    [5, 'Bom dia'],
    [11, 'Bom dia'],
    [12, 'Boa tarde'],
    [17, 'Boa tarde'],
    [18, 'Boa noite'],
    [23, 'Boa noite'],
  ])('%i horas: %s', (h, texto) => expect(saudacao(new Date(2026, 11, 22, h))).toBe(texto))
})
