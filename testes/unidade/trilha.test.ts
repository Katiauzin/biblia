import { beforeEach, describe, expect, it, vi } from 'vitest'
import TRILHA from '../../conteudo/trilha.json'
import { banco, contarDia, marcarLido } from '@/dados/banco'
import { guardarPartida } from '@/dados/jogo'
import { marcar as marcarNoPlano, comecar } from '@/dados/planos'
import { pontosDe } from '@/dados/progresso'
import { comSemente } from '@/nucleo/acaso'
import { limparAjustes } from '@/nucleo/ajustes'
import { diaCorrido } from '@/nucleo/calendario'
import type { Partida } from '@/nucleo/guardados'
import { diasCompletos, feitasNoDia } from '@/nucleo/missoes'
import { ETAPAS, NIVEIS_COM_NOME, nomeDoNivel, panosDe, PANOS, subida } from '@/nucleo/niveis'
import { feitasNaTrilha, idDaRevisao, montarRevisao, pontosDaLicao, proximaLicao, situacoes, type Unidade } from '@/nucleo/trilha'
import { conferirTrilha } from '../../scripts/conferir-trilha'

const UNIDADES = TRILHA as Unidade[]
const licao = (modo: string, em: number, mais: Partial<Partida> = {}): Partida => ({ jogo: 'licao', modo, em, dia: 1, pontos: 54, certas: 7, total: 7, ...mais })

describe('o conteúdo da Trilha', () => {
  it('60 lições sem erro', () => {
    expect(conferirTrilha(UNIDADES)).toEqual([])
    expect(UNIDADES.flatMap((u) => u.licoes)).toHaveLength(60)
  })
  it('todo id cabe no backup, também o da revisão', () => {
    for (const id of UNIDADES.flatMap((u) => [idDaRevisao(u.id), ...u.licoes.map((l) => l.id)])) expect(id).toMatch(/^[a-z0-9-]{1,20}$/)
  })
})

describe('o caminho', () => {
  const [a, b] = UNIDADES
  it('a primeira que falta é a de agora, e uma feita pode ser refeita', () => {
    expect(situacoes(a, new Map())).toEqual(['agora', 'depois', 'depois', 'depois', 'depois'])
    expect(situacoes(a, new Map([[a.licoes[0].id, 1], [a.licoes[2].id, 1]]))).toEqual(['feita', 'agora', 'feita', 'depois', 'depois'])
  })
  it('segue na parte em que a pessoa está, depois vai para as outras, e termina', () => {
    expect(proximaLicao(UNIDADES, [])).toMatchObject({ unidade: { id: a.id }, i: 0 })
    expect(proximaLicao(UNIDADES, [licao(b.licoes[0].id, 5), licao(a.licoes[0].id, 1)])).toMatchObject({ unidade: { id: b.id }, i: 1 })
    expect(proximaLicao(UNIDADES, b.licoes.map((l, i) => licao(l.id, i)))).toMatchObject({ unidade: { id: UNIDADES[2].id }, i: 0 })
    const todas = UNIDADES.flatMap((u) => u.licoes)
    expect(proximaLicao(UNIDADES, todas.slice(1).map((l, i) => licao(l.id, i)))).toMatchObject({ licao: { id: todas[0].id } })
    expect(proximaLicao(UNIDADES, todas.map((l, i) => licao(l.id, i)))).toBeNull()
  })
  it('fica o melhor resultado, e refazer vale menos', () => {
    expect(feitasNaTrilha([licao('x', 1, { certas: 4 }), licao('x', 2), licao('x', 3, { certas: 1 })]).get('x')).toEqual({ fios: 3, vezes: 3 })
    expect([pontosDaLicao(7, false), pontosDaLicao(7, true)]).toEqual([54, 10])
    // Feita pela primeira vez em dois aparelhos: a segunda vale como refeita.
    expect(pontosDe({ leituras: [], partidas: [licao('x', 1), licao('x', 2), licao('x', 3, { pontos: 10 }), licao('y', 4)] })).toBe(54 + 10 + 10 + 54)
  })
  it('a revisão tem dez exercícios da parte inteira', () => {
    const r = montarRevisao(a, comSemente(3))
    expect(r).toHaveLength(10)
    for (const l of a.licoes) expect(l.passos.filter((p) => r.includes(p))).toHaveLength(2)
  })
})

describe('os níveis', () => {
  it('trinta nomes e trinta tecidos diferentes, seis por etapa', () => {
    expect(new Set(NIVEIS_COM_NOME.map((n) => n.nome)).size).toBe(30)
    expect(new Set(PANOS).size).toBe(30)
    for (const e of ETAPAS) expect(NIVEIS_COM_NOME.filter((n) => n.etapa === e)).toHaveLength(6)
  })
  it('contam quanto falta e o que vem', () => {
    expect(subida(0)).toMatchObject({ nivel: 1, nome: 'Semente', falta: 100, parte: 0, proximo: { nome: 'Broto', pano: 'broto' } })
    expect(subida(200)).toMatchObject({ nivel: 2, parte: 0.5 })
    expect(panosDe(100)).toEqual(['semente', 'broto'])
  })
  it('não acabam no último nome', () => {
    expect(nomeDoNivel(30)).toBe('Tapeçaria')
    expect(nomeDoNivel(31)).toBe('Tapeçaria 2')
    expect(subida(50 * 30 * 29).proximo).toEqual({ nome: 'Tapeçaria 2' })
    expect(panosDe(1e6)).toHaveLength(30)
  })
  it('apelido e tecido entram nos ajustes, e um valor estranho não', () => {
    expect(limparAjustes({ apelido: '  Ana\u202e ', pano: 'broto' })).toMatchObject({ apelido: 'Ana', pano: 'broto' })
    expect(limparAjustes({ apelido: 5, pano: '<b>' })).toMatchObject({ apelido: '', pano: 'semente' })
  })
})

describe('as missões do dia', () => {
  beforeEach(async () => {
    vi.useRealTimers()
    await Promise.all(banco.tables.map((t) => t.clear()))
  })
  const missoes = async () => (await banco.partidas.toArray()).filter((p) => p.jogo === 'missao')
  const hoje = () => diaCorrido(new Date())
  const jogar = (jogo: Partida['jogo'], modo?: string) => guardarPartida({ jogo, ...(modo && { modo }), pontos: 10, certas: 1, total: 1 }, new Date())

  it('ler, uma lição e um jogo valem 15 cada um, uma vez por dia, e mais 30 as três', async () => {
    await marcarLido('JHN', 3)
    await marcarLido('JHN', 4)
    expect(feitasNoDia(await missoes(), hoje())).toEqual(['ler'])
    await jogar('licao', 'comeco-1-luz')
    await jogar('memoria')
    await jogar('caca')
    const m = await missoes()
    expect(m.map((p) => [p.modo, p.pontos]).sort()).toEqual([['jogar', 15], ['ler', 15], ['licao', 15], ['todas', 30]])
    expect(feitasNoDia(m, hoje())).toEqual(['ler', 'licao', 'jogar'])
    expect(diasCompletos(m)).toBe(1)
  })
  it('jogar com amigos vale como jogar, e a leitura de um plano vale como ler', async () => {
    await jogar('sala')
    await comecar('salmos30')
    await marcarNoPlano('salmos30', 'PSA.1', true)
    expect(feitasNoDia(await missoes(), hoje())).toEqual(['ler', 'jogar'])
  })
  it('reler um capítulo de outro dia também vale', async () => {
    await banco.leituras.add({ cap: 'JHN.3', em: Date.now() - 5 * 86_400_000 })
    await marcarLido('JHN', 3)
    expect(feitasNoDia(await missoes(), hoje())).toEqual(['ler'])
  })
  it('quem marcou sem querer e desfez não leu: a missão volta a esperar, e o dia sai', async () => {
    await marcarLido('JHN', 3)
    await marcarLido('JHN', 3, false)
    expect(await missoes()).toEqual([])
    expect(await banco.dias.count()).toBe(0)
    // Com outra leitura no mesmo dia, ela continua feita.
    await marcarLido('JHN', 3)
    await marcarLido('JHN', 4)
    await marcarLido('JHN', 3, false)
    expect(feitasNoDia(await missoes(), hoje())).toEqual(['ler'])
  })
  it('dois aparelhos juntos não somam a mesma missão duas vezes', () => {
    const m = (em: number, modo = 'ler'): Partida => ({ jogo: 'missao', modo, dia: 5, em, pontos: 15, certas: 1, total: 1 })
    expect(pontosDe({ leituras: [], partidas: [m(1), m(2), m(3, 'jogar')] })).toBe(30)
  })
  it('contar o dia não cumpre missão nenhuma', async () => {
    await contarDia()
    expect(await missoes()).toEqual([])
  })
})
