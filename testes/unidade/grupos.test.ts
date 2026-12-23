import { describe, expect, it } from 'vitest'
import { confere, conferir, embaralharRetalhos, emFileiras, escolherQuadro, novaPartida, porId, pronto, QUADROS, tocar, totais, verUm, type Partida } from '@/componentes/grupos/partida'
import { comSemente } from '@/nucleo/acaso'
import { NIVEIS } from '@/nucleo/perguntas'

const nada = new Map<string, number>()
const nova = (semente = 1, vistos: ReadonlyMap<string, number> = nada) => novaPartida(vistos, new Date('2026-12-22T09:00:00'), comSemente(semente))
const itens = (p: Partida, g: number) => porId(p.id).grupos[g].itens
const escolher = (p: Partida, l: readonly string[]) => l.reduce(tocar, { ...p, escolhidos: [] })
const achar = (p: Partida, g: number) => conferir(escolher(p, itens(p, g)))!.p

describe('grupos de quatro', () => {
  it('traz os 16 do quadro, fora da ordem do arquivo', () => {
    const p = nova()
    const todos = [0, 1, 2, 3].flatMap((g) => itens(p, g))
    expect([...p.ordem].sort()).toEqual([...todos].sort())
    expect(p.ordem).not.toEqual(todos)
  })
  it('começa pelos nunca vistos, do fácil ao difícil', () => {
    const vistos = new Map<string, number>()
    const niveis = QUADROS.map((_, i) => {
      const q = escolherQuadro(QUADROS, vistos, comSemente(i))
      expect(vistos.has(q.id)).toBe(false)
      vistos.set(q.id, i + 1)
      return NIVEIS.indexOf(q.nivel)
    })
    expect(niveis).toEqual([...niveis].sort())
    // Todos vistos: volta o que apareceu há mais tempo, seja qual for o nível.
    expect(escolherQuadro(QUADROS, vistos, comSemente(1)).id).toBe([...vistos][0][0])
  })
  it('escolhe até quatro, e tocar de novo solta', () => {
    const p = nova()
    const [a, b, c, d, e] = p.ordem
    const cheio = escolher(p, [a, b, c, d])
    expect(cheio.escolhidos).toEqual([a, b, c, d])
    expect(tocar(cheio, e)).toBe(cheio)
    expect(tocar(cheio, b).escolhidos).toEqual([a, c, d])
    expect(tocar(p, 'ninguém')).toBe(p)
    expect(conferir(escolher(p, [a, b, c]))).toBeNull()
  })
  it('achou: os quatro saem da mesa e viram faixa', () => {
    const p = nova()
    const r = conferir(escolher(p, itens(p, 2)))!
    expect(r.como).toBe('achou')
    expect(r.p.faixas).toEqual([{ g: 2 }])
    expect(r.p.ordem).toHaveLength(12)
    expect(r.p.ordem.some((x) => itens(p, 2).includes(x))).toBe(false)
    expect(r.p.escolhidos).toEqual([])
    expect(totais(r.p)).toEqual({ pontos: 10, certas: 1, total: 4 })
  })
  it('três de quatro: falta uma. A mesma combinação, em outra ordem, não é outro engano', () => {
    const p = nova()
    const quase = [...itens(p, 0).slice(0, 3), itens(p, 1)[0]]
    const r = conferir(escolher(p, quase))!
    expect(r.como).toBe('falta-uma')
    expect(r.p.escolhidos).toEqual(quase)
    const deNovo = conferir(escolher(r.p, [...quase].reverse()))!
    expect(deNovo).toEqual({ p: { ...r.p, escolhidos: [...quase].reverse() }, como: 'repetida' })
    expect(conferir(escolher(p, [...itens(p, 0).slice(0, 2), ...itens(p, 1).slice(0, 2)]))!.como).toBe('nao')
  })
  it('vale 10 por grupo, e 10 a mais sem engano', () => {
    const tudo = [3, 1, 0, 2].reduce(achar, nova())
    expect(pronto(tudo)).toBe(true)
    expect(totais(tudo)).toEqual({ pontos: 50, certas: 4, total: 4 })
    const p = nova()
    const comEngano = conferir(escolher(p, [...itens(p, 0).slice(0, 3), itens(p, 1)[0]]))!.p
    expect(totais([0, 1, 2, 3].reduce(achar, comEngano))).toEqual({ pontos: 40, certas: 4, total: 4 })
  })
  it('o grupo que a pessoa pediu para ver não pontua', () => {
    const p = nova()
    const um = verUm(p)
    expect(um.faixas).toEqual([{ g: 0, viu: true }])
    expect(totais(um).pontos).toBe(0)
    expect(totais([1, 2, 3].reduce(achar, um))).toEqual({ pontos: 40, certas: 3, total: 4 })
    const todos = verUm(verUm(verUm(um)))
    expect(totais(todos)).toEqual({ pontos: 0, certas: 0, total: 4 })
    expect(verUm(todos)).toBe(todos)
  })
  it('mostra o grupo que a pessoa parece estar montando, e não solta os outros escolhidos', () => {
    const p = nova()
    const r = verUm(escolher(p, [itens(p, 1)[0], ...itens(p, 3).slice(0, 2)]))
    expect(r.faixas).toEqual([{ g: 3, viu: true }])
    expect(r.escolhidos).toEqual([itens(p, 1)[0]])
  })
  it('embaralhar muda a ordem e não perde ninguém', () => {
    const p = nova()
    for (let s = 0; s < 30; s++) {
      const r = embaralharRetalhos(p, comSemente(s))
      expect(r.ordem).not.toEqual(p.ordem)
      expect([...r.ordem].sort()).toEqual([...p.ordem].sort())
    }
  })
  it('recusa a partida estragada ou de outra versão do app', () => {
    const p = nova()
    const volta = (x: unknown) => confere(JSON.parse(JSON.stringify(x)))
    const tudo = [0, 1, 2, 3].reduce(achar, p)
    for (const boa of [p, escolher(p, p.ordem.slice(0, 3)), achar(p, 2), verUm(p), { ...tudo, fim: true, guardou: false }]) expect(volta(boa)).toBe(true)
    for (const ruim of [
      null,
      'x',
      {},
      { ...p, id: 'outro' },
      { ...p, inicio: 'ontem' },
      { ...p, ordem: p.ordem.slice(1) },
      { ...p, ordem: p.ordem.map((x, i) => (i ? x : 'ninguém')) },
      { ...p, escolhidos: ['ninguém'] },
      { ...p, enganos: undefined },
      { ...p, faixas: [{ g: 0 }] },
      { ...tudo, faixas: [{ g: 0 }, { g: 0 }, { g: 1 }, { g: 2 }] },
      { ...tudo, faixas: [{ g: 0 }, { g: 7 }, { g: 1 }, { g: 2 }] },
      { ...p, fim: true },
    ])
      expect(volta(ruim)).toBe(false)
  })
})

describe('as fileiras de retalhos', () => {
  it('no máximo quatro por fileira, e nada passa da largura', () => {
    for (let s = 0; s < 60; s++) {
      const acaso = comSemente(s)
      const larguras = Array.from({ length: 4 + 4 * Math.floor(acaso() * 4) }, () => 40 + Math.floor(acaso() * 110))
      const quantos = emFileiras(larguras, 300, 7)
      expect(quantos.reduce((a, b) => a + b)).toBe(larguras.length)
      let de = 0
      for (const n of quantos) {
        const f = larguras.slice(de, (de += n))
        expect(n).toBeLessThanOrEqual(4)
        expect(f.reduce((a, b) => a + b) + (n - 1) * 7).toBeLessThanOrEqual(300)
      }
    }
  })
  it('usa o menor número de fileiras e não deixa um retalho sozinho sem precisar', () => {
    expect(emFileiras(Array(16).fill(60), 300, 7)).toEqual([4, 4, 4, 4])
    expect(emFileiras([...Array(12).fill(80), 80], 300, 7)).toEqual([3, 3, 3, 2, 2].sort((a, b) => b - a))
    expect(emFileiras([400, 80, 80], 300, 7)).toEqual([1, 2])
    expect(emFileiras([], 300, 7)).toEqual([])
  })
})
