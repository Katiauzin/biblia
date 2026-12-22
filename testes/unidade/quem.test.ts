import { describe, expect, it } from 'vitest'
import { abrirDica, confere, descobriu, novaPartida, PERSONAGENS, pontosDe, porId, responder, SEGUIDOS, totais, type Rodada } from '@/componentes/quem/partida'
import { comSemente } from '@/nucleo/acaso'

const nada = new Map<string, number>()
const nova = (semente = 1, vistos = nada) => novaPartida(vistos, new Date('2026-12-22T09:00:00'), comSemente(semente))
const rodada = (): Rodada => nova().rodadas[0]
const certo = (r: Rodada) => porId(r.id).nome
const errado = (r: Rodada) => r.nomes.find((n) => n !== certo(r) && !r.fora.includes(n))!

describe('quem sou eu?', () => {
  it('traz 3 personagens diferentes, cada um com os seus 6 nomes', () => {
    for (let s = 0; s < 50; s++) {
      const p = nova(s)
      expect(new Set(p.rodadas.map((r) => r.id)).size).toBe(SEGUIDOS)
      for (const r of p.rodadas) expect([...r.nomes].sort()).toEqual([certo(r), ...porId(r.id).outros].sort())
    }
  })
  it('o certo aparece em todos os lugares', () => {
    const lugares = new Set(Array.from({ length: 80 }, (_, s) => nova(s).rodadas[0]).map((r) => r.nomes.indexOf(certo(r))))
    expect(lugares.size).toBe(6)
  })
  it('primeiro quem a pessoa não viu; com todos vistos, volta quem ela viu há mais tempo', () => {
    const todosMenos = new Map(PERSONAGENS.slice(2).map((p, i) => [p.id, i + 1]))
    const ids = nova(3, todosMenos).rodadas.map((r) => r.id)
    expect(ids.slice(0, 2).sort()).toEqual(PERSONAGENS.slice(0, 2).map((p) => p.id).sort())
    expect(ids[2]).toBe(PERSONAGENS[2].id)
  })
  it('vale 10, 8, 6, 4 e 2, conforme a dica', () => {
    let r = rodada()
    for (const v of [10, 8, 6, 4, 2]) {
      expect(pontosDe(responder(r, certo(r)))).toBe(v)
      r = abrirDica(r)
    }
    expect(r.abertas).toBe(5)
  })
  it('nome errado sai, abre a próxima dica e baixa o valor', () => {
    const r = rodada()
    const n = errado(r)
    const d = responder(r, n)
    expect(d).toMatchObject({ abertas: 2, fora: [n], fim: false })
    expect(responder(d, n)).toBe(d)
    expect(pontosDe(responder(d, certo(d)))).toBe(8)
  })
  it('na última dica, o erro encerra sem pontos', () => {
    let r = rodada()
    for (let i = 0; i < 4; i++) r = abrirDica(r)
    r = responder(r, errado(r))
    expect(r).toMatchObject({ abertas: 5, fim: true })
    expect(descobriu(r)).toBe(false)
    expect(pontosDe(r)).toBe(0)
  })
  it('depois do fim, nada mais muda', () => {
    const r = responder(rodada(), certo(rodada()))
    expect(responder(r, errado(r))).toBe(r)
    expect(abrirDica(r)).toBe(r)
  })
  it('soma a partida e conta as descobertas com 1 ou 2 dicas', () => {
    const [a, b, c] = nova().rodadas
    const comTres = abrirDica(abrirDica(c))
    expect(totais([responder(a, certo(a)), responder(abrirDica(b), certo(b)), responder(comTres, certo(c))])).toEqual({ pontos: 24, certas: 3, total: 3, poucasDicas: 2 })
    expect(totais([a, b, c])).toEqual({ pontos: 0, certas: 0, total: 3, poucasDicas: 0 })
  })
  it('recusa a partida estragada ou de outra versão do app', () => {
    const p = nova()
    const volta = (x: unknown) => confere(JSON.parse(JSON.stringify(x)))
    expect(volta(p)).toBe(true)
    expect(volta({ ...p, atual: 2, rodadas: p.rodadas.map((r) => responder(r, certo(r))), guardou: false })).toBe(true)
    for (const ruim of [
      null,
      [],
      'x',
      {},
      { ...p, atual: 4 },
      { ...p, inicio: 'ontem' },
      { ...p, rodadas: p.rodadas.slice(1) },
      { ...p, rodadas: [{ ...p.rodadas[0], id: 'ninguem' }, ...p.rodadas.slice(1)] },
      { ...p, rodadas: [{ ...p.rodadas[0], nomes: ['a', 'b', 'c', 'd', 'e', 'f'] }, ...p.rodadas.slice(1)] },
      { ...p, rodadas: [{ ...p.rodadas[0], abertas: 9 }, ...p.rodadas.slice(1)] },
      { ...p, rodadas: [{ ...p.rodadas[0], fora: undefined }, ...p.rodadas.slice(1)] },
    ])
      expect(volta(ruim)).toBe(false)
  })
})
