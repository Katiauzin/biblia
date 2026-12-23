import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ate, minutos, quais } from '@/componentes/planos/fichas'
import { banco, contarDia, marcarLido } from '@/dados/banco'
import { comecar, hojeNoPlano, lerNosPlanos, lerPlanos, marcar, parar, parteDoPlano, PLANOS_DE_LEITURA, planosCompletos, seguir, trechosDo, type Andamento } from '@/dados/planos'
import { guardarPartida } from '@/dados/jogo'
import { diaCorrido } from '@/nucleo/calendario'
import { feitasNoDia } from '@/nucleo/missoes'
import type { IdPlano } from '@/nucleo/planos'

const COMECOU = new Date(2026, 11, 22, 9)
const HOJE = diaCorrido(COMECOU)
const em = (dias: number) => vi.setSystemTime(new Date(2026, 11, 22 + dias, 9))
const plano = (id: IdPlano) => PLANOS_DE_LEITURA.find((p) => p.id === id)!
const dia = (id: IdPlano, n: number) => plano(id).dias[n - 1].t
const aberto = async (id: IdPlano) => (await lerPlanos()).ativos.find((a) => a.plano.id === id)!
const hoje = async (id: IdPlano, dias = 0) => hojeNoPlano(await aberto(id), HOJE + dias)
const ler = async (id: IdPlano, ts: string[]) => {
  for (const t of ts) await marcar(id, t, true)
}
const guardados = async (id: IdPlano) => new Map((await banco.lidosNoPlano.where('plano').equals(id).toArray()).map((x) => [x.t, x.em]))

beforeEach(async () => {
  vi.useFakeTimers({ now: COMECOU, toFake: ['Date'] })
  await banco.open()
  await Promise.all(banco.tables.map((t) => t.clear()))
})
afterEach(() => {
  vi.restoreAllMocks()
  vi.useRealTimers()
})

describe('começar, marcar e parar', () => {
  it('começa hoje, no dia 1, e o desfazer tira o plano', async () => {
    const desfazer = await comecar('nt90')
    expect(await hoje('nt90')).toMatchObject({ dia: 1, faltam: dia('nt90', 1), feito: false, parados: 0, fim: HOJE + 89 })
    await desfazer!()
    expect((await lerPlanos()).ativos).toEqual([])
  })
  it('começar de novo guarda a hora de cada recomeço, e escolher o ritmo não a muda', async () => {
    const voltas = async () => (await lerPlanos()).ativos[0].ativo.voltas
    await comecar('nt90')
    expect(await voltas()).toBeUndefined()
    em(1)
    await comecar('nt90')
    const primeira = Date.now()
    expect(await voltas()).toEqual([primeira])
    em(2)
    await comecar('nt90')
    expect(await voltas()).toEqual([primeira, Date.now()])
    const { ativo } = (await lerPlanos()).ativos[0]
    em(9)
    await seguir('nt90', 'ritmo', ativo)
    expect(await voltas()).toEqual(ativo.voltas)
  })
  it('marca e desmarca à mão. Marcar conta o dia e o capítulo, e desmarcar tira os dois', async () => {
    await comecar('nt90')
    const [a] = dia('nt90', 1)
    await marcar('nt90', a, true)
    expect((await hoje('nt90')).faltam).not.toContain(a)
    expect((await banco.dias.toArray()).map((d) => d.dia)).toEqual([HOJE])
    expect((await banco.leituras.toArray()).map((x) => x.cap)).toEqual([a])
    await marcar('nt90', a, false)
    expect(await banco.leituras.count()).toBe(0)
    expect((await hoje('nt90')).faltam).toContain(a)
    expect((await guardados('nt90')).size).toBe(0)
  })
  it('desmarcar no plano não tira o capítulo que a pessoa leu na Bíblia, nem o que outro plano ainda marca', async () => {
    await comecar('nt90')
    await comecar('ano')
    const [a] = dia('nt90', 1)
    await marcarLido('MAT', 1)
    em(1)
    await marcar('nt90', a, true)
    await marcar('nt90', a, false)
    expect((await banco.leituras.toArray()).map((x) => x.cap)).toEqual([a])
    const b = dia('nt90', 1)[1]
    await marcar('nt90', b, true)
    vi.setSystemTime(Date.now() + 5000)
    await marcar('ano', b, true)
    await marcar('nt90', b, false)
    expect(await banco.leituras.get(b)).toBeDefined()
  })
  it('marcado no plano e depois lido na Bíblia, o capítulo é da Bíblia: desmarcar no plano não o tira', async () => {
    await comecar('nt90')
    const [a] = dia('nt90', 1)
    await marcar('nt90', a, true)
    expect(await banco.leituras.get(a)).toMatchObject({ doPlano: true })
    await marcarLido('MAT', 1)
    await marcar('nt90', a, false)
    expect(await banco.leituras.toArray()).toEqual([{ cap: a, em: COMECOU.getTime() }])
  })
  it('uma parte de capítulo não vale o capítulo inteiro, e o Desfazer tira o capítulo que a marca pôs', async () => {
    await comecar('salmos30')
    const parte = trechosDo(plano('salmos30')).find((t) => t.startsWith('PSA.119.'))!
    await marcar('salmos30', parte, true)
    expect(await banco.leituras.count()).toBe(0)
    const inteiro = dia('salmos30', 1)[0]
    const desfazer = await marcar('salmos30', inteiro, true)
    expect(await banco.leituras.count()).toBe(1)
    await desfazer!()
    expect(await banco.leituras.count()).toBe(0)
  })
  it('parar o plano não apaga os capítulos lidos', async () => {
    await comecar('nt90')
    await ler('nt90', dia('nt90', 1))
    await parar('nt90')
    expect(await banco.leituras.count()).toBe(dia('nt90', 1).length)
  })
  it('marcar de novo não muda a hora em que leu', async () => {
    await comecar('nt90')
    const [a] = dia('nt90', 1)
    await marcar('nt90', a, true)
    em(1)
    await marcar('nt90', a, true)
    expect((await guardados('nt90')).get(a)).toBe(COMECOU.getTime())
  })
  it('parar limpa o plano. O desfazer devolve tudo, e o que foi lido nesse meio-tempo em outro plano fica', async () => {
    await comecar('nt90')
    await comecar('ano')
    await ler('nt90', dia('nt90', 1))
    const antes = await guardados('nt90')
    const desfazer = await parar('nt90')
    expect((await guardados('nt90')).size).toBe(0)
    await marcar('ano', 'GEN.1', true)
    await desfazer!()
    expect(await guardados('nt90')).toEqual(antes)
    expect((await guardados('ano')).has('GEN.1')).toBe(true)
    expect((await lerPlanos()).ativos).toHaveLength(2)
  })
  it('vem primeiro o plano lido por último ou, sem leitura, o que começou por último', async () => {
    await comecar('nt90')
    vi.advanceTimersByTime(60_000)
    await comecar('ano')
    expect((await lerPlanos()).ativos.map((a) => a.plano.id)).toEqual(['ano', 'nt90'])
    vi.advanceTimersByTime(60_000)
    await marcar('nt90', 'MAT.1', true)
    expect((await lerPlanos()).ativos.map((a) => a.plano.id)).toEqual(['nt90', 'ano'])
  })
  it('se o aparelho não deixa guardar, devolve nulo e não quebra', async () => {
    vi.spyOn(banco.planos, 'put').mockRejectedValue(new Error('cheio'))
    expect(await comecar('nt90')).toBeNull()
    expect((await lerPlanos()).ativos).toEqual([])
    vi.spyOn(banco.planos, 'toArray').mockRejectedValue(new Error('bloqueado'))
    expect(await lerPlanos()).toEqual({ ativos: [], completos: new Set() })
  })
})

describe('o capítulo lido na Bíblia conta nos planos', () => {
  beforeEach(async () => {
    await comecar('ano')
    await comecar('nt90')
    await comecar('salmos30')
  })
  it('em todos os planos em andamento que têm o capítulo, e desfaz só o que marcou', async () => {
    await marcar('ano', 'MAT.1', true)
    const desfazer = await lerNosPlanos('MAT', 1)
    expect((await guardados('nt90')).has('MAT.1')).toBe(true)
    expect((await guardados('salmos30')).size).toBe(0)
    await desfazer!()
    expect((await guardados('nt90')).size).toBe(0)
    expect((await guardados('ano')).has('MAT.1')).toBe(true)
  })
  it('capítulo inteiro: todas as partes', async () => {
    await lerNosPlanos('PSA', 119)
    expect([...(await guardados('salmos30')).keys()].sort()).toEqual(['PSA.119.1-88', 'PSA.119.89-176'])
    expect([...(await guardados('ano')).keys()]).toEqual(['PSA.119'])
  })
  it('só uma parte: a que a pessoa foi ler', async () => {
    expect(parteDoPlano('PSA', 119, 89)).toBe('PSA.119.89-176')
    expect(parteDoPlano('PSA', 119, 1)).toBe('PSA.119.1-88')
    expect(parteDoPlano('PSA', 119, 40)).toBeUndefined()
    expect(parteDoPlano('MAT', 5, 1)).toBeUndefined()
    await lerNosPlanos('PSA', 119, 'PSA.119.89-176')
    expect([...(await guardados('salmos30')).keys()]).toEqual(['PSA.119.89-176'])
    expect((await guardados('ano')).size).toBe(0)
  })
  it('sem nada para marcar, não há o que desfazer', async () => {
    await lerNosPlanos('MAT', 1)
    expect(await lerNosPlanos('MAT', 1)).toBeNull()
    await parar('ano')
    expect(await lerNosPlanos('GEN', 1)).toBeNull()
  })
})

describe('marcar um trecho sem querer e desmarcar', () => {
  const dias = async () => (await banco.dias.toArray()).map((d) => d.dia)
  const missoes = async (d = 0) => feitasNoDia(await banco.partidas.toArray(), HOJE + d)
  const [a, b] = dia('nt90', 1)
  beforeEach(async () => void (await comecar('nt90')))
  const NADA = { dias: [], missoes: [] }
  const LEU = { dias: [HOJE], missoes: ['ler'] }
  const conta = async () => ({ dias: await dias(), missoes: await missoes() })

  it('o dia sai e a missão de ler volta a esperar, à mão ou pelo Desfazer', async () => {
    await marcar('nt90', a, true)
    expect(await conta()).toEqual(LEU)
    await marcar('nt90', a, false)
    expect(await conta()).toEqual(NADA)
    const desfazer = await marcar('nt90', a, true)
    expect(await conta()).toEqual(LEU)
    await desfazer!()
    expect(await conta()).toEqual(NADA)
    // O aviso ainda estava na tela depois de desmarcar à mão.
    await desfazer!()
    expect(await conta()).toEqual(NADA)
  })
  it('vale também para o capítulo que a Bíblia marcou em vários planos', async () => {
    await comecar('ano')
    const desfazer = await lerNosPlanos('MAT', 1)
    expect(await conta()).toEqual(LEU)
    await desfazer!()
    expect(await conta()).toEqual(NADA)
  })
  it('desfazer a desmarcação conta de novo', async () => {
    await marcar('nt90', a, true)
    const desfazer = await marcar('nt90', a, false)
    await desfazer!()
    expect(await conta()).toEqual(LEU)
  })
  it('com outro trecho ou capítulo lido hoje, o dia e a missão ficam, em qualquer ordem', async () => {
    await marcar('nt90', a, true)
    await marcar('nt90', b, true)
    await marcar('nt90', a, false)
    expect(await conta()).toEqual(LEU)
    await marcarLido('JHN', 3)
    await marcar('nt90', b, false)
    expect(await conta()).toEqual(LEU)
    await marcar('nt90', b, true)
    await marcarLido('JHN', 3, false)
    expect(await conta()).toEqual(LEU)
    await marcar('nt90', b, false)
    expect(await conta()).toEqual(NADA)
  })
  it('quem jogou hoje fica com o dia e com a missão de jogar', async () => {
    await marcar('nt90', a, true)
    await guardarPartida({ jogo: 'memoria', pontos: 10, certas: 6, total: 6 }, new Date())
    await marcar('nt90', a, false)
    expect(await conta()).toEqual({ dias: [HOJE], missoes: ['jogar'] })
  })
  it('sem as três missões, sai também o prêmio pelas três', async () => {
    await marcar('nt90', a, true)
    await guardarPartida({ jogo: 'memoria', pontos: 10, certas: 6, total: 6 }, new Date())
    await guardarPartida({ jogo: 'licao', modo: 'comeco-1-luz', pontos: 40, certas: 6, total: 6 }, new Date())
    expect((await banco.partidas.toArray()).some((p) => p.modo === 'todas')).toBe(true)
    await marcar('nt90', a, false)
    expect((await banco.partidas.toArray()).filter((p) => p.jogo === 'missao').map((p) => p.modo).sort()).toEqual(['jogar', 'licao'])
  })
  it('reler um capítulo de outro dia não deixa registro, e ainda assim conta', async () => {
    await banco.leituras.add({ cap: 'JHN.3', em: COMECOU.getTime() - 5 * 86_400_000 })
    await marcarLido('JHN', 3)
    await marcar('nt90', a, true)
    await marcar('nt90', a, false)
    expect(await conta()).toEqual(LEU)
    await marcarLido('PSA', 117)
    await marcarLido('PSA', 117, false)
    expect(await conta()).toEqual(LEU)
  })
  it('desmarcar o que foi lido em outro dia não mexe em hoje nem naquele dia', async () => {
    await marcar('nt90', a, true)
    em(1)
    await contarDia(new Date(), true)
    await marcar('nt90', a, false)
    expect(await dias()).toEqual([HOJE, HOJE + 1])
    expect(await missoes()).toEqual(['ler'])
  })
  it('quem leu, parou ou recomeçou o plano leu: desmarcar outra coisa depois não tira o dia', async () => {
    for (const largar of [parar, comecar]) {
      await marcar('nt90', a, true)
      await largar('nt90')
      await comecar('ano')
      await marcar('ano', 'GEN.1', true)
      await marcar('ano', 'GEN.1', false)
      expect(await conta()).toEqual(LEU)
      await Promise.all(banco.tables.map((t) => t.clear()))
      await comecar('nt90')
    }
  })
  it('com o plano já encerrado em outra aba, não há o que contar', async () => {
    await parar('nt90')
    await marcar('nt90', a, true)
    expect(await conta()).toEqual(NADA)
  })
  it('se o aparelho não guarda uma parte, não guarda nenhuma', async () => {
    vi.spyOn(banco.dias, 'put').mockRejectedValue(new Error('cheio'))
    expect(await marcar('nt90', a, true)).toBeNull()
    expect((await guardados('nt90')).size).toBe(0)
    expect(await conta()).toEqual(NADA)
  })
})

describe('depois de uma pausa', () => {
  beforeEach(async () => {
    await comecar('nt90')
    await ler('nt90', dia('nt90', 1))
    em(5)
  })
  it('as três formas de seguir partem do mesmo ponto, e o desfazer volta a ele', async () => {
    const base = (await aberto('nt90')).ativo
    expect(await hoje('nt90', 5)).toMatchObject({ dia: 2, parados: 4 })
    await seguir('nt90', 'hoje', base)
    expect(await hoje('nt90', 5)).toMatchObject({ dia: 6, parados: 0, fim: HOJE + 89 })
    const desfazer = await seguir('nt90', 'data', base)
    expect(await hoje('nt90', 5)).toMatchObject({ parados: 0, fim: HOJE + 89 })
    expect((await aberto('nt90')).ativo.depois).toEqual([])
    await seguir('nt90', 'ritmo', base)
    expect(await hoje('nt90', 5)).toMatchObject({ dia: 2, parados: 0, fim: HOJE + 93 })
    await desfazer!()
    expect((await aberto('nt90')).ativo).toEqual(base)
  })
  it('quem lê o dia inteiro sem escolher continuou de onde parou, e a pergunta não volta amanhã', async () => {
    await ler('nt90', dia('nt90', 2))
    expect(await hoje('nt90', 5)).toMatchObject({ dia: 2, feito: true })
    expect(await hoje('nt90', 6)).toMatchObject({ dia: 3, parados: 0, fim: HOJE + 93 })
  })
  it('leu hoje um pedaço do dia em que parou e escolheu seguir a partir de hoje: a leitura de hoje é a do calendário', async () => {
    const [a] = dia('nt90', 2)
    await marcar('nt90', a, true)
    await seguir('nt90', 'hoje', (await aberto('nt90')).ativo)
    expect(await hoje('nt90', 5)).toMatchObject({ dia: 6, feito: false, faltam: dia('nt90', 6), fim: HOJE + 89 })
  })
  it('manteve a data e parou de novo: pode escolher outra vez, e quem só lê a de hoje continua com a mesma data', async () => {
    await seguir('nt90', 'data', (await aberto('nt90')).ativo)
    em(6)
    expect(await hoje('nt90', 6)).toMatchObject({ parados: 0 })
    em(12)
    const h = await hoje('nt90', 12)
    expect(h).toMatchObject({ parados: 6, fim: HOJE + 89 })
    await ler('nt90', h.trechos)
    expect(await hoje('nt90', 12)).toMatchObject({ feito: true, parados: 0, fim: HOJE + 89 })
    em(15)
    await seguir('nt90', 'ritmo', (await aberto('nt90')).ativo)
    expect((await aberto('nt90')).ativo.fim).toBeUndefined()
    expect(await hoje('nt90', 15)).toMatchObject({ parados: 0 })
  })
  it('ler um trecho de "Ler depois" não conta como a leitura de hoje', async () => {
    await seguir('nt90', 'hoje', (await aberto('nt90')).ativo)
    const [a] = (await aberto('nt90')).ativo.depois
    await marcar('nt90', a, true)
    expect(await hoje('nt90', 5)).toMatchObject({ dia: 6, feito: false, faltam: dia('nt90', 6), lidos: dia('nt90', 1).length + 1 })
  })
})

it('ler por conta própria um trecho lá da frente não conta como a leitura de hoje', async () => {
  await comecar('nt90')
  for (const t of dia('nt90', 60)) await lerNosPlanos(t.split('.')[0], Number(t.split('.')[1]))
  expect(await hoje('nt90')).toMatchObject({ dia: 1, feito: false, faltam: dia('nt90', 1), lidos: dia('nt90', 60).length })
  await ler('nt90', dia('nt90', 1))
  expect(await hoje('nt90')).toMatchObject({ dia: 1, feito: true, adiante: dia('nt90', 2) })
})

describe('planos completos', () => {
  const completar = (id: IdPlano, menos = 0) => banco.lidosNoPlano.bulkPut(trechosDo(plano(id)).slice(menos).map((t) => ({ plano: id, t, em: COMECOU.getTime() })))
  it('conta quando todos os trechos foram lidos', async () => {
    await comecar('salmos30')
    await completar('salmos30', 1)
    expect(await planosCompletos()).toBe(0)
    const desfazer = await marcar('salmos30', trechosDo(plano('salmos30'))[0], true)
    expect(await planosCompletos()).toBe(1)
    expect(await hoje('salmos30')).toMatchObject({ terminou: true })
    await desfazer!()
    expect(await planosCompletos()).toBe(0)
  })
  it('começar de novo parte do zero e não apaga o que já foi completado', async () => {
    await comecar('salmos30')
    await completar('salmos30')
    em(40)
    await comecar('salmos30')
    expect(await hoje('salmos30', 40)).toMatchObject({ dia: 1, lidos: 0, terminou: false, parados: 0 })
    expect((await lerPlanos()).completos).toEqual(new Set(['salmos30']))
    const [a, b] = dia('salmos30', 1)
    await ler('salmos30', [a, b])
    await marcar('salmos30', a, false)
    expect(await hoje('salmos30', 40)).toMatchObject({ lidos: 1 })
    expect(await planosCompletos()).toBe(1)
    await parar('salmos30')
    expect(await planosCompletos()).toBe(1)
    await comecar('salmos30')
    expect(await hoje('salmos30', 40)).toMatchObject({ lidos: 0 })
  })
})

describe('os textos', () => {
  it('juntam os capítulos seguidos', () => {
    expect(quais(['MAT.5'])).toBe('Mateus 5')
    expect(quais(['MAT.5', 'MAT.6'])).toBe('Mateus 5 e 6')
    expect(quais(dia('salmos30', 1))).toBe('Salmos 1 a 8 e Provérbios 1')
    expect(quais(['PSA.118', 'PSA.119.1-88', 'PRO.25'])).toBe('Salmo 118, Salmo 119:1-88 e Provérbios 25')
    expect(quais(['GEN.49', 'GEN.50', 'EXO.1'])).toBe('Gênesis 49 e 50 e Êxodo 1')
  })
  it('dizem o tempo e a data como se fala', () => {
    expect([1, 10, 59, 60, 61, 150, 121].map(minutos)).toEqual(['1 minuto', '10 minutos', '59 minutos', '1 hora', '1 hora e 1 minuto', '2 horas e 30 minutos', '2 horas e 1 minuto'])
    expect(ate(HOJE, HOJE)).toBe('hoje')
    expect(ate(HOJE + 9, HOJE)).toBe('31 de dezembro')
    expect(ate(HOJE + 10, HOJE)).toBe('1º de janeiro')
    expect(ate(HOJE + 368, HOJE)).toBe('25 de dezembro de 2027')
  })
})

it('todo plano cabe na tela: a leitura de cada dia se calcula depressa, mesmo mantendo a data', async () => {
  await comecar('ano')
  em(300)
  await seguir('ano', 'data', (await aberto('ano')).ativo)
  const a: Andamento = await aberto('ano')
  // Tempo de processador, e não de relógio: outro programa pesado na máquina não muda a conta.
  const gasto = (t?: NodeJS.CpuUsage) => process.cpuUsage(t).user / 1000
  const t = process.cpuUsage()
  expect(hojeNoPlano(a, HOJE + 300).faltam.length).toBeGreaterThan(5)
  expect(gasto(t)).toBeLessThan(200)
  // A tela pergunta de novo a cada toque. Mesmo em um celular simples, isso não pode pesar.
  await marcar('ano', 'GEN.1', true)
  const depois = await aberto('ano')
  const t2 = process.cpuUsage()
  for (let i = 0; i < 10; i++) hojeNoPlano(depois, HOJE + 300)
  expect(gasto(t2)).toBeLessThan(100)
})
