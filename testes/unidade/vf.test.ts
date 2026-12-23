import { describe, expect, it } from 'vitest'
import { AFIRMACOES, confere, FRASES, novaPartida, porId, totais, VALE } from '@/componentes/vf/partida'
import { comSemente } from '@/nucleo/acaso'
import { porNivel, type Afirmacao } from '@/nucleo/jogos'
import { NIVEIS } from '@/nucleo/perguntas'

const nada = new Map<string, number>()
const hoje = new Date('2026-12-22T09:00:00')
const nova = (semente = 1, vistos: ReadonlyMap<string, number> = nada, banco?: readonly Afirmacao[]) => novaPartida(vistos, hoje, comSemente(semente), banco)

describe('verdadeiro ou falso', () => {
  it('10 frases, das fáceis às difíceis, de 4 a 6 verdadeiras, cada uma de um trecho', () => {
    const quantas = new Set<number>()
    for (let s = 0; s < 200; s++) {
      const l = nova(s).itens.map((i) => porId(i.id))
      expect(l).toHaveLength(FRASES)
      const niveis = l.map((a) => NIVEIS.indexOf(a.nivel))
      expect(niveis).toEqual([...niveis].sort())
      expect(new Set(niveis).size).toBe(3)
      expect(new Set(l.map((a) => a.ref)).size).toBe(FRASES)
      quantas.add(l.filter((a) => a.verdade).length)
    }
    expect([...quantas].sort()).toEqual([4, 5, 6])
  })
  it('sem repetir as vistas há pouco: várias partidas seguidas, todas novas', () => {
    const vistos = new Map<string, number>()
    for (let n = 0; n < Math.floor(AFIRMACOES.length / FRASES / 2); n++) {
      const ids = nova(n, vistos).itens.map((i) => i.id)
      expect(ids.filter((id) => vistos.has(id))).toEqual([])
      ids.forEach((id, i) => vistos.set(id, 1000 * n + i + 1))
    }
  })
  it('com todas já vistas, monta a partida com as de há mais tempo', () => {
    const vistos = new Map(AFIRMACOES.map((a, i) => [a.id, i + 1]))
    const ids = nova(3, vistos).itens.map((i) => i.id)
    expect(ids).toHaveLength(FRASES)
    expect(ids).toContain(AFIRMACOES[0].id)
  })
  it('5, 8 e 10 por nível; quem não acerta não perde nada', () => {
    expect(VALE).toEqual({ facil: 5, medio: 8, dificil: 10 })
    const { itens } = nova()
    const todas = itens.map((i) => ({ ...i, disse: porId(i.id).verdade }))
    const soma = itens.reduce((s, i) => s + VALE[porId(i.id).nivel], 0)
    expect(totais(todas)).toEqual({ pontos: soma, certas: 10, total: 10 })
    expect(totais([{ ...todas[0], disse: !todas[0].disse }, ...todas.slice(1)])).toEqual({ pontos: soma - 5, certas: 9, total: 10 })
    expect(totais(itens)).toEqual({ pontos: 0, certas: 0, total: 10 })
  })
  it('recusa a partida estragada ou de outra versão do app', () => {
    const p = nova()
    const volta = (x: unknown) => confere(JSON.parse(JSON.stringify(x)))
    const [um, ...resto] = p.itens
    expect(volta(p)).toBe(true)
    expect(volta({ ...p, atual: 1, itens: [{ ...um, disse: false }, ...resto] })).toBe(true)
    for (const ruim of [null, 7, {}, { ...p, atual: 11 }, { ...p, atual: 1 }, { ...p, inicio: null }, { ...p, itens: resto }, { ...p, itens: [{ id: 'nada' }, ...resto] }, { ...p, itens: [{ ...um, disse: 'sim' }, ...resto] }])
      expect(volta(ruim)).toBe(false)
  })
})

describe('porNivel', () => {
  const item = (id: number, nivel: Afirmacao['nivel'], x = 0) => ({ id, nivel, x })
  const quantos = { facil: 2, medio: 1, dificil: 1 }
  it('segue a ordem da fila e devolve do mais fácil ao mais difícil', () => {
    const fila = [item(1, 'dificil'), item(2, 'facil'), item(3, 'dificil'), item(4, 'medio'), item(5, 'facil'), item(6, 'facil')]
    expect(porNivel(fila, quantos, () => true).map((i) => i.id)).toEqual([2, 5, 4, 1])
  })
  it('falta um nível: completa com os outros, primeiro os que combinam', () => {
    const fila = [item(1, 'facil', 1), item(2, 'facil', 1), item(3, 'facil', 2), item(4, 'facil', 2), item(5, 'dificil', 2)]
    expect(porNivel(fila, quantos, (a, antes) => antes.every((b) => b.x !== a.x)).map((i) => i.id)).toEqual([1, 3, 2, 4])
    expect(porNivel(fila.slice(0, 2), quantos, () => true)).toHaveLength(2)
  })
})
