import { describe, expect, it } from 'vitest'
import { confere, FALAS, noMeio, novaPartida, porId, TODAS_AS_FALAS, totais } from '@/componentes/disse/partida'
import { comSemente } from '@/nucleo/acaso'
import { falaSolta, palavrasDe } from '@/nucleo/jogos'
import { NIVEIS } from '@/nucleo/perguntas'
import { PONTOS } from '@/nucleo/quiz'
import { textoDaRef } from '../../scripts/conferir-jogos'

const nada = new Map<string, number>()
const hoje = new Date('2026-12-22T09:00:00')
const nova = (semente = 1, vistos: ReadonlyMap<string, number> = nada) => novaPartida(vistos, hoje, comSemente(semente))

describe('a fala solta', () => {
  it('vai de uma palavra à outra, sem a vírgula nem as aspas das pontas', () => {
    const t = 'E ela disse: “vem, amigo, e come?”, e ele, porém, foi.'
    expect(falaSolta(t, 3, 6)).toBe('Vem, amigo, e come?')
    expect(falaSolta(t, 3, 4)).toBe('Vem, amigo')
    expect(falaSolta(t, 7, 10)).toBe('E ele, porém, foi')
  })
  it.each(TODAS_AS_FALAS.map((f) => [f.id, f] as const))('%s: é um pedaço do versículo, letra por letra', (_, f) => {
    const texto = palavrasDe(textoDaRef(f.ref)).join(' ')
    const fala = falaSolta(texto, f.de, f.ate)
    expect(texto).toContain(fala.slice(1))
    expect(fala).toMatch(/^\p{Lu}.*[\p{L}\p{N}?!]$/u)
  })
})

describe('quem disse?', () => {
  it('8 falas, das fáceis às difíceis, de versículos diferentes, e a mesma pessoa no máximo duas vezes', () => {
    for (let s = 0; s < 200; s++) {
      const l = nova(s).itens.map((i) => porId(i.id))
      expect(l).toHaveLength(FALAS)
      const niveis = l.map((f) => NIVEIS.indexOf(f.nivel))
      expect(niveis).toEqual([...niveis].sort())
      expect(new Set(niveis).size).toBe(3)
      expect(new Set(l.map((f) => f.ref)).size).toBe(FALAS)
      for (const f of l) expect(l.filter((x) => x.quem === f.quem).length).toBeLessThanOrEqual(2)
    }
  })
  it('os 4 nomes de cada fala, com o certo nos quatro lugares e nunca três vezes seguidas no mesmo', () => {
    const lugares = new Set<number>()
    for (let s = 0; s < 100; s++) {
      const { itens } = nova(s)
      for (const i of itens) expect([...i.nomes].sort()).toEqual([porId(i.id).quem, ...porId(i.id).outros].sort())
      const l = itens.map((i) => i.nomes.indexOf(porId(i.id).quem))
      l.forEach((x) => lugares.add(x))
      for (let i = 2; i < l.length; i++) expect(l[i] === l[i - 1] && l[i] === l[i - 2]).toBe(false)
    }
    expect([...lugares].sort()).toEqual([0, 1, 2, 3])
  })
  it('sem repetir as vistas há pouco', () => {
    const vistos = new Map<string, number>()
    for (let n = 0; n < Math.floor(TODAS_AS_FALAS.length / FALAS / 2); n++) {
      const ids = nova(n, vistos).itens.map((i) => i.id)
      expect(ids.filter((id) => vistos.has(id))).toEqual([])
      ids.forEach((id, i) => vistos.set(id, 1000 * n + i + 1))
    }
  })
  it('10, 15 e 20 por nível; quem não acerta não perde nada', () => {
    const { itens } = nova()
    const todas = itens.map((i) => ({ ...i, escolhido: porId(i.id).quem }))
    const soma = itens.reduce((s, i) => s + PONTOS[porId(i.id).nivel], 0)
    expect(totais(todas)).toEqual({ pontos: soma, certas: 8, total: 8 })
    expect(totais([{ ...todas[0], escolhido: porId(todas[0].id).outros[0] }, ...todas.slice(1)])).toEqual({ pontos: soma - 10, certas: 7, total: 8 })
    expect(totais(itens)).toEqual({ pontos: 0, certas: 0, total: 8 })
  })
  it('o artigo fica minúsculo no meio da frase, e o nome próprio não muda', () => {
    expect(['O diabo', 'Os magos do oriente', 'A rainha de Sabá', 'Um dos marinheiros', 'Uma serva', 'Adão', 'Oseias', 'Asa', 'O anjo Gabriel'].map(noMeio)).toEqual(['o diabo', 'os magos do oriente', 'a rainha de Sabá', 'um dos marinheiros', 'uma serva', 'Adão', 'Oseias', 'Asa', 'o anjo Gabriel'])
  })
  it('recusa a partida estragada ou de outra versão do app', () => {
    const p = nova()
    const volta = (x: unknown) => confere(JSON.parse(JSON.stringify(x)))
    const [um, ...resto] = p.itens
    expect(volta(p)).toBe(true)
    expect(volta({ ...p, atual: 1, itens: [{ ...um, escolhido: um.nomes[3] }, ...resto] })).toBe(true)
    for (const ruim of [null, 'x', {}, { ...p, atual: 9 }, { ...p, atual: 1 }, { ...p, inicio: 'ontem' }, { ...p, itens: resto }, { ...p, itens: [{ ...um, id: 'nada' }, ...resto] }, { ...p, itens: [{ ...um, nomes: ['a', 'b', 'c', 'd'] }, ...resto] }, { ...p, itens: [{ ...um, escolhido: 'outro' }, ...resto] }])
      expect(volta(ruim)).toBe(false)
  })
})
