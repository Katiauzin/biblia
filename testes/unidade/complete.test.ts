import { describe, expect, it } from 'vitest'
import { confere, LACUNAS, novaPartida, porId, tamanhoDaLetra, totais } from '@/componentes/complete/partida'
import { comSemente } from '@/nucleo/acaso'
import { comVao, type Lacuna } from '@/nucleo/jogos'
import { NIVEIS } from '@/nucleo/perguntas'
import { lerTrecho, textoDoTrecho } from '@/nucleo/trecho'
import { capitulo } from '../../scripts/conferir-perguntas'

const nada = new Map<string, number>()
const hoje = new Date('2026-12-22T09:00:00')
const nova = (semente = 1, vistos: ReadonlyMap<string, number> = nada, banco?: readonly Lacuna[]) => novaPartida(vistos, hoje, comSemente(semente), banco)
const doTexto = (ref: string) => {
  const t = lerTrecho(ref)!
  return textoDoTrecho(capitulo(t.l, t.c), t)
}

describe('complete o versículo', () => {
  it('nenhum item se repete, e cada nível dá para mais de uma partida', () => {
    expect(new Set(LACUNAS.map((l) => l.id)).size).toBe(LACUNAS.length)
    const porPartida = nova().itens.length / NIVEIS.length
    for (const n of NIVEIS) expect(new Set(LACUNAS.filter((l) => l.nivel === n).map((l) => l.ref)).size, n).toBeGreaterThanOrEqual(porPartida * 2)
  })
  it.each(LACUNAS.map((l) => [l.id, l] as const))('%s: o vão no texto real é a palavra do item', (_, l) => {
    const texto = doTexto(l.ref)
    const v = comVao(texto, l.i)
    expect(v.palavra).toBe(l.palavra)
    expect(v.antes + v.palavra + v.depois).toBe(texto.split(/\s+/).join(' '))
  })
  it('traz 2 fáceis, 2 médios e 2 difíceis, nessa ordem, sem repetir referência', () => {
    for (let s = 0; s < 60; s++) {
      const l = nova(s).itens.map((i) => porId(i.id))
      expect(l.map((x) => x.nivel)).toEqual(['facil', 'facil', 'medio', 'medio', 'dificil', 'dificil'])
      expect(new Set(l.map((x) => x.ref)).size).toBe(6)
    }
  })
  it('dois itens do mesmo versículo nunca caem na mesma partida', () => {
    const um = (nivel: Lacuna['nivel'], n: number, ref: string): Lacuna => ({ ...LACUNAS[0], id: `${nivel}-${n}`, nivel, ref })
    const banco = (['facil', 'medio', 'dificil'] as const).flatMap((nivel, i) => [um(nivel, 1, 'GEN.1.1'), um(nivel, 2, 'GEN.1.1'), um(nivel, 3, `EXO.${i + 1}.1`), um(nivel, 4, `EXO.${i + 1}.2`), um(nivel, 5, `EXO.${i + 1}.3`)])
    for (let s = 0; s < 60; s++) {
      const refs = nova(s, nada, banco).itens.map((x) => banco.find((l) => l.id === x.id)!.ref)
      expect(new Set(refs).size).toBe(6)
    }
  })
  it('primeiro os que a pessoa não viu; com todos vistos, volta o mais antigo', () => {
    const faceis = LACUNAS.filter((l) => l.nivel === 'facil')
    const vistos = new Map(LACUNAS.map((l, i) => [l.id, i + 1]))
    vistos.delete(faceis[7].id)
    const [a, b] = nova(5, vistos).itens
    expect([a.id, b.id]).toEqual([faceis[7].id, faceis[0].id])
  })
  it('a certa aparece nos quatro lugares e nunca três vezes seguidas no mesmo', () => {
    const lugares = new Set<number>()
    for (let s = 0; s < 100; s++) {
      const l = nova(s).itens.map((i) => i.palavras.indexOf(porId(i.id).palavra))
      l.forEach((x) => lugares.add(x))
      for (let i = 2; i < 6; i++) expect(l[i] === l[i - 1] && l[i] === l[i - 2]).toBe(false)
    }
    expect([...lugares].sort()).toEqual([0, 1, 2, 3])
  })
  it('10, 15 e 20 por nível; quem não acerta não perde nada', () => {
    const { itens } = nova()
    const resposta = (certas: number[]) => totais(itens.map((x, i) => ({ ...x, escolhida: certas.includes(i) ? porId(x.id).palavra : porId(x.id).outras[0] })))
    expect(resposta([0, 1, 2, 3, 4, 5])).toEqual({ pontos: 90, certas: 6, total: 6 })
    expect(resposta([0, 2, 4])).toEqual({ pontos: 45, certas: 3, total: 6 })
    expect(resposta([])).toEqual({ pontos: 0, certas: 0, total: 6 })
    expect(totais(itens)).toEqual({ pontos: 0, certas: 0, total: 6 })
  })
  it('quanto mais comprido o versículo, menor a letra', () => {
    const t = [30, 80, 120, 181].map(tamanhoDaLetra)
    expect(t).toEqual([...t].sort((a, b) => b - a))
    expect(new Set(t).size).toBe(4)
  })
  it('recusa a partida estragada ou de outra versão do app', () => {
    const p = nova()
    const volta = (x: unknown) => confere(JSON.parse(JSON.stringify(x)))
    expect(volta(p)).toBe(true)
    const [um, ...resto] = p.itens
    expect(volta({ ...p, atual: 1, itens: [{ ...um, escolhida: um.palavras[0] }, ...resto] })).toBe(true)
    for (const ruim of [
      null,
      7,
      {},
      { ...p, atual: 7 },
      { ...p, atual: -1 },
      { ...p, inicio: null },
      { ...p, itens: resto },
      { ...p, itens: [{ ...um, id: 'nada' }, ...resto] },
      { ...p, itens: [{ ...um, palavras: ['a', 'b', 'c', 'd'] }, ...resto] },
      { ...p, itens: [{ ...um, escolhida: 'outra' }, ...resto] },
      // Está na segunda sem ter respondido a primeira.
      { ...p, atual: 1 },
    ])
      expect(volta(ruim)).toBe(false)
  })
})
