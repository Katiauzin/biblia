import { describe, expect, it } from 'vitest'
import { comSemente, embaralhar, menosVistos } from '@/nucleo/acaso'
import { NIVEIS, TEMAS, type Pergunta } from '@/nucleo/perguntas'
import { montar, novaRodada, pontosDe, POR_DIA, rodadaDoDia } from '@/nucleo/quiz'

/** 150 perguntas de mentira, com 51 fáceis, 59 médias e 40 difíceis, como o banco de verdade. */
const banco: Pergunta[] = Array.from({ length: 150 }, (_, i) => ({
  id: `x-${String(i).padStart(3, '0')}`,
  tema: TEMAS[i % 7],
  nivel: NIVEIS[i < 51 ? 0 : i < 110 ? 1 : 2],
  pergunta: `P${i}?`,
  alternativas: ['a', 'b', 'c', 'd'].map((x) => x + i),
  resposta: `c${i}`,
  explicacao: 'E.',
  referencia: 'JHN.3.16',
  evidencia: 'e',
  fato: `f${i}`,
}))
const ids = (q: { pergunta: Pergunta }[]) => q.map((x) => x.pergunta.id)

describe('acaso', () => {
  it('a mesma semente dá a mesma ordem, e nada se perde', () => {
    expect(embaralhar(banco, comSemente(7))).toEqual(embaralhar(banco, comSemente(7)))
    expect(embaralhar(banco, comSemente(7))).not.toEqual(embaralhar(banco, comSemente(8)))
    expect(new Set(embaralhar(banco, comSemente(7)))).toEqual(new Set(banco))
  })
  it('cada lugar recebe cada item com a mesma frequência', () => {
    const acaso = comSemente(1)
    const vezes = [0, 0, 0, 0]
    for (let i = 0; i < 8000; i++) vezes[embaralhar([0, 1, 2, 3], acaso).indexOf(0)]++
    for (const n of vezes) expect(Math.abs(n - 2000)).toBeLessThan(200)
  })
  it('primeiro o nunca visto, depois o visto há mais tempo', () => {
    const l = ['a', 'b', 'c', 'd'].map((id) => ({ id }))
    const r = menosVistos(l, new Map([['a', 300], ['c', 100], ['d', 200]]), comSemente(3)).map((x) => x.id)
    expect(r).toEqual(['b', 'c', 'd', 'a'])
  })
})

describe('rodadas', () => {
  it('as alternativas mudam de lugar, a certa continua certa e nunca fica 3 vezes seguidas no mesmo lugar', () => {
    for (let s = 0; s < 200; s++) {
      const q = montar(banco.slice(0, 30), comSemente(s))
      for (const x of q) {
        expect(x.alternativas[x.certa]).toBe(x.pergunta.resposta)
        expect([...x.alternativas].sort()).toEqual([...x.pergunta.alternativas].sort())
      }
      expect(q.some((x, i) => i > 1 && x.certa === q[i - 1].certa && x.certa === q[i - 2].certa)).toBe(false)
    }
  })
  it('a certa cai em todos os lugares por igual', () => {
    const vezes = [0, 0, 0, 0]
    for (let s = 0; s < 400; s++) for (const x of montar(banco.slice(0, 10), comSemente(s))) vezes[x.certa]++
    for (const n of vezes) expect(Math.abs(n - 1000)).toBeLessThan(120)
  })
  it('treino: 10 do filtro, da mais fácil para a mais difícil, sem repetir as recentes', () => {
    const vistas = new Map(banco.filter((p) => p.tema === 'reis').slice(0, 8).map((p, i) => [p.id, 1000 + i]))
    const q = novaRodada(banco, 'treino', { tema: 'reis' }, vistas, comSemente(5))
    expect(q).toHaveLength(10)
    expect(q.every((x) => x.pergunta.tema === 'reis')).toBe(true)
    expect(ids(q).filter((id) => vistas.has(id))).toEqual([])
    const n = q.map((x) => NIVEIS.indexOf(x.pergunta.nivel))
    expect(n).toEqual([...n].sort())
  })
  it('treino com poucas perguntas usa as que há, sem repetir', () => {
    const q = novaRodada(banco, 'treino', { tema: 'reis', nivel: 'dificil' }, new Map(), comSemente(5))
    expect(q.length).toBeGreaterThan(3)
    expect(new Set(ids(q)).size).toBe(q.length)
  })
  it('contra o tempo entrega todas as do filtro', () => {
    expect(novaRodada(banco, 'tempo', {}, new Map(), comSemente(5))).toHaveLength(150)
  })
  it('do dia: 5 por dia, iguais para todos, com todos os níveis, e o banco inteiro passa antes de repetir', () => {
    const vistas = new Set<string>()
    for (let d = 20_000; d < 20_030; d++) {
      const q = rodadaDoDia(banco, d)
      expect(q).toEqual(rodadaDoDia([...banco].reverse(), d))
      expect(q).toHaveLength(POR_DIA)
      expect(q[0].pergunta.nivel).toBe('facil')
      expect(q[4].pergunta.nivel).toBe('dificil')
      ids(q).forEach((id) => vistas.add(id))
    }
    expect(vistas.size).toBe(150)
    expect(ids(rodadaDoDia(banco, 20_030))).toEqual(ids(rodadaDoDia(banco, 20_000)))
  })
  it('pontos: 10, 15 e 20, e erro nunca tira', () => {
    expect(pontosDe([{ nivel: 'facil', certa: true }, { nivel: 'medio', certa: true }, { nivel: 'dificil', certa: true }, { nivel: 'dificil', certa: false }])).toBe(45)
  })
})
