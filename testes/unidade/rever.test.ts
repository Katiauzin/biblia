import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { banco } from '@/dados/banco'
import { guardarFio } from '@/dados/fio'
import { errou, guardarPassoDeCor, lerDeHoje, revisto, tirarDaLista } from '@/dados/rever'
import { diaCorrido } from '@/nucleo/calendario'
import { deHoje, depois, errado, errosDoQuiz, INTERVALOS, qualFica, type Revisao } from '@/nucleo/rever'

const HOJE = diaCorrido(new Date())
const r = (item: string, x: Partial<Revisao> = {}): Revisao => ({ item, passo: 0, vence: HOJE, em: 1, ...x })
beforeEach(() => Promise.all(banco.tables.map((t) => t.clear())))

describe('o que volta outro dia', () => {
  it('acertando sempre, volta em 1, 3, 7, 15 e 30 dias e depois sai em silêncio', () => {
    let x = errado('quiz/reis-001', 100, 1)
    const voltas: number[] = [x.vence - 100]
    let hoje = x.vence
    while (!(x = depois(x, true, hoje, 1)).fora) {
      voltas.push(x.vence - hoje)
      hoje = x.vence
    }
    expect(voltas).toEqual([...INTERVALOS])
  })
  it('errou: volta amanhã e recomeça', () => {
    expect(depois(r('a', { passo: 3 }), false, 100, 5)).toMatchObject({ passo: 0, vence: 101, em: 5 })
  })
  it('no máximo cinco por dia, os que esperam há mais tempo primeiro, sem os que saíram', () => {
    const lista = [r('a', { vence: HOJE + 1 }), r('b', { fora: true }), ...[5, 2, 4, 1, 3, 6].map((n) => r(`x${n}`, { vence: HOJE - n }))]
    expect(deHoje(lista, HOJE).map((x) => x.item)).toEqual(['x6', 'x5', 'x4', 'x3', 'x2'])
  })
  it('a lista de quem já jogava começa com as perguntas erradas por último', () => {
    const q = (id: string, em: number, certa: boolean) => ({ id, em, certa })
    expect(errosDoQuiz([q('a-001', 1, false), q('a-001', 2, true), q('b-001', 1, true), q('b-001', 3, false), q('c-001', 2, false)], HOJE).map((x) => x.item)).toEqual(['quiz/b-001', 'quiz/c-001'])
  })
  it('ao juntar aparelhos, vale o mais recente, e o passo de cor não volta atrás', () => {
    const d = (feito: number, em: number) => r('decor/JHN.3.16', { em, decor: { feito, versao: 'blivre' } })
    expect(qualFica(d(4, 1), d(2, 9))).toMatchObject({ em: 9, decor: { feito: 4 } })
    expect(qualFica(r('a', { em: 1 }), r('a', { em: 9, fora: true })).fora).toBe(true)
  })
})

describe('no aparelho', () => {
  it('o erro de agora só volta amanhã; revisto, diz quando volta', async () => {
    await errou('vf/criacao-01')
    expect(await lerDeHoje(() => true)).toEqual([])
    await banco.rever.update('vf/criacao-01', { vence: HOJE })
    expect((await lerDeHoje(() => true)).map((x) => x.item)).toEqual(['vf/criacao-01'])
    expect(await lerDeHoje(() => false)).toEqual([])
    expect(await revisto('vf/criacao-01', true)).toMatchObject({ passo: 1, vence: HOJE + 3 })
  })
  it('quem tira da lista não vê mais, até errar de novo', async () => {
    await banco.rever.put(r('quiz/reis-001'))
    await tirarDaLista('quiz/reis-001')
    expect(await lerDeHoje(() => true)).toEqual([])
    await errou('quiz/reis-001')
    expect((await banco.rever.get('quiz/reis-001'))!.fora).toBeUndefined()
  })
  it('de cor: só depois do quarto passo entra na lista, e refazer um passo não o tira', async () => {
    await guardarPassoDeCor('JHN.3.16', 2, 'blivre')
    expect(await banco.rever.get('decor/JHN.3.16')).toMatchObject({ fora: true, decor: { feito: 2 } })
    await guardarPassoDeCor('JHN.3.16', 4, 'blivre')
    expect(await banco.rever.get('decor/JHN.3.16')).toMatchObject({ vence: HOJE + 1, decor: { feito: 4 } })
    expect((await banco.rever.get('decor/JHN.3.16'))!.fora).toBeUndefined()
    await banco.rever.update('decor/JHN.3.16', { passo: 2, vence: HOJE + 7 })
    await guardarPassoDeCor('JHN.3.16', 1, 'blivre')
    expect(await banco.rever.get('decor/JHN.3.16')).toMatchObject({ passo: 2, vence: HOJE + 7, decor: { feito: 4 } })
    // Em outra versão, as palavras são outras: começa de novo.
    await guardarPassoDeCor('JHN.3.16', 1, 'onbv')
    expect(await banco.rever.get('decor/JHN.3.16')).toMatchObject({ fora: true, decor: { feito: 1, versao: 'onbv' } })
  })
  it('o Fio do dia conta o dia e a missão de ler uma vez, só no fim', async () => {
    const f = { dia: HOJE, ref: 'JHN.3.16', versao: 'blivre' as const }
    await guardarFio({ ...f, passo: 'pensar' })
    expect(await banco.dias.count()).toBe(0)
    await guardarFio({ ...f, passo: 'pronto', de: 1, ate: 3 })
    await guardarFio({ ...f, passo: 'ler', de: 1, ate: 3 })
    expect(await banco.fios.get(HOJE)).toMatchObject({ passo: 'pronto', de: 1, ate: 3 })
    expect((await banco.dias.toArray()).map((d) => [d.dia, d.soMarcas])).toEqual([[HOJE, undefined]])
    expect((await banco.partidas.toArray()).map((p) => [p.jogo, p.modo, p.dia])).toEqual([['missao', 'ler', HOJE]])
  })
  it('começado antes da meia-noite e terminado depois, conta no dia em que começou', async () => {
    await guardarFio({ dia: HOJE - 1, ref: 'JHN.3.16', passo: 'pronto' })
    expect((await banco.dias.toArray()).map((d) => d.dia)).toEqual([HOJE - 1])
    expect((await banco.partidas.toArray()).map((p) => p.dia)).toEqual([HOJE - 1])
  })
})
