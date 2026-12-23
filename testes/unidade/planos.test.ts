import { describe, expect, it } from 'vitest'
import { comMinutos } from '../../scripts/gerar-planos'
import { sha } from '../../scripts/importar-biblia'
import planosJson from '@/conteudo/planos.json'
import { TRADUCAO } from '@/dados/biblia'
import { leituraDeHoje, manterData, minutosMantendo, noMeuRitmo, repartir, seguirDeHoje, type Plano, type PlanoAtivo } from '@/nucleo/planos'
import { sequencia } from '@/nucleo/sequencia'
import { lerTrecho } from '@/nucleo/trecho'

const planos = planosJson as Plano[]
const [ano, nt90, salmos30] = planos
const caps = (ids: string[]) => TRADUCAO.livros.filter((l) => ids.includes(l.id)).flatMap((l) => l.versiculos.map((_, i) => `${l.id}.${i + 1}`))

describe('os três planos', () => {
  it('os minutos de cada dia são os do texto importado', () => expect(comMinutos(planos)).toEqual(planos))
  it('pôr os minutos não mexe na divisão nem no texto dos trechos', () => {
    const dias = [{ t: ['PSA.119.1-88', 'PRO.1'], m: 99 }, { t: ['3JN.1'], m: 99 }]
    const [feito] = comMinutos([{ id: 'ano', dias }])
    expect(feito.dias.map((d) => d.t)).toEqual(dias.map((d) => d.t))
    expect(feito.dias[0].m).toBeGreaterThan(5)
    expect(feito.dias[1].m).toBeGreaterThanOrEqual(1)
    expect(feito.dias.map((d) => d.m)).not.toContain(99)
  })
  // Quem já segue um plano não pode ver a leitura de amanhã mudar porque a versão da Bíblia mudou. Estas somas são da divisão publicada em dezembro de 2026.
  it.each([
    ['ano', '9bf320d4191abed1'],
    ['nt90', '1faf1a65087947e0'],
    ['salmos30', '75e441c8823824fe'],
  ])('%s: a leitura de cada dia continua a mesma', (id, soma) => {
    expect(sha(JSON.stringify(planos.find((p) => p.id === id)!.dias.map((d) => d.t))).slice(0, 16)).toBe(soma)
  })
  it('Bíblia em 1 ano: 365 dias, os 1.189 capítulos em ordem, uma vez cada', () => {
    expect(ano.dias).toHaveLength(365)
    expect(ano.dias.flatMap((d) => d.t)).toEqual(caps(TRADUCAO.livros.map((l) => l.id)))
  })
  it('Novo Testamento em 90 dias: os 260 capítulos em ordem', () => {
    expect(nt90.dias).toHaveLength(90)
    expect(nt90.dias.flatMap((d) => d.t)).toEqual(caps(TRADUCAO.livros.slice(39).map((l) => l.id)))
  })
  it('Salmos e Provérbios em 30 dias: tudo, com o Salmo 119 em duas partes', () => {
    expect(salmos30.dias).toHaveLength(30)
    const t = salmos30.dias.flatMap((d) => d.t)
    expect([...t].sort()).toEqual([...caps(['PSA', 'PRO']).filter((x) => x !== 'PSA.119'), 'PSA.119.1-88', 'PSA.119.89-176'].sort())
    expect(lerTrecho('PSA.119.89-176')!.vs).toHaveLength(88)
  })
  it('todo dia tem leitura, e nenhum pesa muito mais que os outros', () => {
    for (const p of planos) {
      const media = p.dias.reduce((s, d) => s + d.m, 0) / p.dias.length
      // Como a divisão é fixa, um texto mais comprido muda os minutos: a comparação é com a média do próprio plano.
      expect(media, p.id).toBeGreaterThan(9)
      expect(media, p.id).toBeLessThan(13)
      for (const d of p.dias) {
        expect(d.t.length).toBeGreaterThan(0)
        expect(d.m / media, `${p.id} ${d.t[0]}`).toBeGreaterThan(2 / 3)
        expect(d.m / media, `${p.id} ${d.t[0]}`).toBeLessThan(3 / 2)
      }
    }
  })
  it('reparte em partes parecidas, mesmo nos extremos', () => {
    expect(repartir([1, 1, 1, 1], 2)).toEqual([2, 2])
    expect(repartir([5, 1, 1, 1, 1, 1], 2)).toEqual([1, 5])
    expect(repartir([1, 2], 5)).toEqual([1, 1])
    expect(repartir([], 3)).toEqual([])
    expect(repartir([1], 0)).toEqual([])
  })
})

/** Plano pequeno: 5 dias, 2 trechos por dia, 10 minutos. */
const p: Plano = { id: 'ano', dias: [1, 3, 5, 7, 9].map((c) => ({ t: [`GEN.${c}`, `GEN.${c + 1}`], m: 10 })) }
const D = 20_000
const meio = (d: number) => new Date(1970, 0, 1 + d, 12).getTime()
const novo: PlanoAtivo = { id: 'ano', inicio: D, depois: [], em: 0 }
const lidos = (x: Record<number, number[]>) => new Map(Object.entries(x).flatMap(([d, cs]) => cs.map((c) => [`GEN.${c}`, meio(D + Number(d))] as const)))

describe('a leitura de hoje', () => {
  it('dia 1, sem nada lido', () => {
    expect(leituraDeHoje(p, novo, new Map(), D)).toMatchObject({ dia: 1, faltam: ['GEN.1', 'GEN.2'], feito: false, terminou: false, parados: 0, fim: D + 4, lidos: 0, total: 10 })
  })
  it('metade lida: falta a outra metade', () => {
    expect(leituraDeHoje(p, novo, lidos({ 0: [1] }), D)).toMatchObject({ dia: 1, faltam: ['GEN.2'], feito: false })
  })
  it('terminou a de hoje: feito, com a próxima para quem quiser adiantar', () => {
    expect(leituraDeHoje(p, novo, lidos({ 0: [1, 2] }), D)).toMatchObject({ dia: 1, feito: true, faltam: [], adiante: ['GEN.3', 'GEN.4'], fim: D + 4 })
  })
  it('amanhã vem a seguinte', () => {
    expect(leituraDeHoje(p, novo, lidos({ 0: [1, 2] }), D + 1)).toMatchObject({ dia: 2, feito: false, parados: 0, fim: D + 4 })
  })
  it('leu adiantado: pula o que já leu', () => {
    expect(leituraDeHoje(p, novo, lidos({ 0: [1, 2, 3, 4] }), D + 1)).toMatchObject({ dia: 3, parados: 0, fim: D + 3 })
  })
  it('parou 3 dias: continua de onde parou, e a tela sabe quantos ficaram', () => {
    const r = leituraDeHoje(p, novo, lidos({ 0: [1, 2] }), D + 4)
    expect(r).toMatchObject({ dia: 2, faltam: ['GEN.3', 'GEN.4'], parados: 3, fim: D + 7 })
  })
  it('no meu ritmo: nada fica para trás e a data final anda', () => {
    const l = lidos({ 0: [1, 2] })
    const a = noMeuRitmo(p, novo, l, D + 4)
    expect(leituraDeHoje(p, a, l, D + 4)).toMatchObject({ dia: 2, parados: 0, fim: D + 7 })
    expect(leituraDeHoje(p, a, lidos({ 0: [1, 2], 4: [3, 4] }), D + 5)).toMatchObject({ dia: 3, parados: 0 })
  })
  it('manter a data: reparte o que falta entre os dias que restam, sem mudar durante o dia', () => {
    const l = lidos({ 0: [1, 2] })
    expect(minutosMantendo(p, novo, l, D + 3)).toBe(20)
    const a = { ...manterData(p, novo), em: meio(D + 3) }
    expect(leituraDeHoje(p, a, l, D + 3)).toMatchObject({ faltam: ['GEN.3', 'GEN.4', 'GEN.5', 'GEN.6'], minutos: 20, parados: 0, fim: D + 4 })
    expect(leituraDeHoje(p, a, lidos({ 0: [1, 2], 3: [3, 4] }), D + 3)).toMatchObject({ trechos: ['GEN.3', 'GEN.4', 'GEN.5', 'GEN.6'], faltam: ['GEN.5', 'GEN.6'], feito: false })
    expect(leituraDeHoje(p, a, lidos({ 0: [1, 2], 3: [3, 4, 5, 6] }), D + 3)).toMatchObject({ feito: true })
    expect(leituraDeHoje(p, a, lidos({ 0: [1, 2], 3: [3, 4, 5, 6] }), D + 4)).toMatchObject({ faltam: ['GEN.7', 'GEN.8', 'GEN.9', 'GEN.10'], dia: 5 })
  })
  it('manteve a data e parou de novo: a tela sabe, até a pessoa ler ou escolher outra vez', () => {
    const l = lidos({ 0: [1, 2] })
    const a = { ...manterData(p, novo), em: meio(D + 1) }
    expect(leituraDeHoje(p, a, l, D + 1).parados).toBe(0)
    expect(leituraDeHoje(p, a, l, D + 2).parados).toBe(0)
    expect(leituraDeHoje(p, a, l, D + 4)).toMatchObject({ parados: 2, minutos: 40, fim: D + 4 })
    expect(leituraDeHoje(p, a, lidos({ 0: [1, 2], 3: [3] }), D + 4).parados).toBe(0)
    expect(leituraDeHoje(p, { ...a, em: meio(D + 4) }, l, D + 4).parados).toBe(0)
  })
  it('data final que já passou: volta ao ritmo da pessoa, e não oferece manter', () => {
    const l = lidos({ 0: [1, 2] })
    expect(minutosMantendo(p, novo, l, D + 9)).toBeNull()
    expect(leituraDeHoje(p, manterData(p, novo), l, D + 9)).toMatchObject({ dia: 2, faltam: ['GEN.3', 'GEN.4'] })
  })
  it('seguir a de hoje: o que ficou vai para depois, sem contar como lido', () => {
    const l = lidos({ 0: [1, 2] })
    const a = seguirDeHoje(p, novo, l, D + 3)
    expect(a.depois).toEqual(['GEN.3', 'GEN.4', 'GEN.5', 'GEN.6'])
    expect(leituraDeHoje(p, a, l, D + 3)).toMatchObject({ dia: 4, faltam: ['GEN.7', 'GEN.8'], parados: 0, lidos: 2, fim: D + 4 })
    // ler depois conta normalmente
    expect(leituraDeHoje(p, a, lidos({ 0: [1, 2], 3: [3] }), D + 3)).toMatchObject({ lidos: 3 })
  })
  it('seguir a de hoje depois de ler hoje um pedaço do dia em que parou: a leitura de hoje ainda é a do calendário', () => {
    const l = lidos({ 0: [1, 2], 3: [3] })
    const a = seguirDeHoje(p, novo, l, D + 3)
    expect(leituraDeHoje(p, a, new Map([...l].map(([t, em]) => [t, a.depois.includes(t) ? 0 : em])), D + 3)).toMatchObject({ dia: 4, feito: false, faltam: ['GEN.7', 'GEN.8'], lidos: 3 })
  })
  it('terminou tudo', () => {
    const l = lidos({ 0: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10] })
    expect(leituraDeHoje(p, novo, l, D)).toMatchObject({ terminou: true, feito: true, lidos: 10, adiante: [], parados: 0 })
    expect(leituraDeHoje(p, novo, l, D + 30)).toMatchObject({ terminou: true, feito: true, parados: 0 })
  })
})

describe('sequência de dias', () => {
  const s = (dias: number[], hoje: number) => sequencia(dias, hoje)
  it('começa em zero, sem susto', () => expect(s([], 10)).toEqual({ atual: 0, maior: 0, total: 0, hoje: false, voltou: false }))
  it('dias seguidos', () => expect(s([8, 9, 10], 10)).toMatchObject({ atual: 3, hoje: true }))
  it('hoje ainda sem nada não é pausa', () => expect(s([8, 9], 10)).toMatchObject({ atual: 2, hoje: false }))
  it('até 2 dias vazios não interrompem', () => {
    expect(s([5, 6, 9], 9)).toMatchObject({ atual: 3 })
    expect(s([5, 6], 9)).toMatchObject({ atual: 2, voltou: false })
  })
  it('3 dias vazios: a sequência recomeça, mas o total e a maior ficam', () => {
    expect(s([4, 5, 6], 10)).toEqual({ atual: 0, maior: 3, total: 3, hoje: false, voltou: true })
    expect(s([4, 5, 6, 10], 10)).toEqual({ atual: 1, maior: 3, total: 4, hoje: true, voltou: false })
  })
  it('dia repetido, fora de ordem ou no futuro não atrapalha', () => expect(s([9, 8, 9, 99], 9)).toMatchObject({ atual: 2, total: 2 }))
  it('dia sim, dia não por 20 dias: 10 na sequência', () => expect(s(Array.from({ length: 10 }, (_, i) => i * 2), 19)).toMatchObject({ atual: 10 }))
})
