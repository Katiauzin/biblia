// @vitest-environment happy-dom
import Dexie, { liveQuery } from 'dexie'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { apagarTudo, importar, lerGuardado } from '@/dados/backup'
import { banco, capitulosLidos, contarDia, doCapitulo, marcar, marcarLido, reabrir, ultimaPosicao } from '@/dados/banco'
import { guardarPartida, guardarResposta, itensVistos, marcarVistos, partidaDoDia, perguntasVistas, respondida } from '@/dados/jogo'
import { comecar, lerNosPlanos, marcar as marcarNoPlano, parar } from '@/dados/planos'
import { lerFeitos } from '@/dados/progresso'
import { PADRAO } from '@/nucleo/ajustes'
import { lerBackup, montarBackup, NADA } from '@/nucleo/backup'
import { diaCorrido } from '@/nucleo/calendario'
import type { Pergunta } from '@/nucleo/perguntas'

const p = { id: 'reis-001', tema: 'reis', nivel: 'facil' } as Pergunta
const q = { id: 'reis-002', tema: 'reis', nivel: 'medio' } as Pergunta
const desafio = { jogo: 'quiz', modo: 'dia', pontos: 60, certas: 4, total: 5 } as const

const dias = async () => (await banco.dias.toArray()).map((d) => d.dia)

beforeEach(async () => {
  await banco.open()
  await Promise.all(banco.tables.map((t) => t.clear()))
})
afterEach(() => void vi.useRealTimers())

describe('respostas', () => {
  it('guarda todas, mesmo no mesmo instante, e sabe a última vez de cada pergunta', async () => {
    await Promise.all([guardarResposta(p, true), guardarResposta(p, false), guardarResposta(q, true)])
    const l = await banco.respostas.toArray()
    expect(l).toHaveLength(3)
    const vistas = await perguntasVistas()
    expect([...vistas.keys()].sort()).toEqual(['reis-001', 'reis-002'])
    expect(vistas.get('reis-001')).toBe(Math.max(...l.filter((x) => x.id === p.id).map((x) => x.em)))
    expect(await Promise.all([respondida(p.id, 0), respondida(p.id, Date.now() + 1000), respondida('reis-003', 0)])).toEqual([true, false, false])
  })
  it('a mesma resposta, com a hora do toque, entra uma vez só, mesmo com o relógio acertado no meio', async () => {
    const toque = Date.now() + 40 * 86_400_000
    for (let i = 0; i < 4; i++) await guardarResposta(p, true, toque)
    await guardarResposta(q, true, toque)
    expect((await banco.respostas.toArray()).map((r) => [r.id, r.em])).toEqual([[p.id, toque], [q.id, toque]])
  })
})

/** Sem as missões do dia, que ficam na mesma tabela e têm os próprios testes. */
const jogadas = async () => (await banco.partidas.toArray()).filter((p) => p.jogo !== 'missao')
const contar = async () => (await jogadas()).length

describe('partidas', () => {
  it('o desafio que passa da meia-noite vale para o dia em que começou', async () => {
    const comecou = new Date(2026, 11, 22, 23, 58)
    vi.useFakeTimers({ now: new Date(2026, 11, 23, 0, 3), toFake: ['Date'] })
    await guardarPartida(desafio, comecou)
    expect(await partidaDoDia(diaCorrido(comecou))).toMatchObject({ certas: 4, pontos: 60 })
    expect(await partidaDoDia(diaCorrido(new Date()))).toBeUndefined()
    // Jogou nos dois dias, de uma vez só.
    expect(await dias()).toEqual([diaCorrido(comecou), diaCorrido(new Date())])
  })
  it('a que ficou pela metade e terminou dias depois conta para o dia em que terminou', async () => {
    vi.useFakeTimers({ now: new Date(2026, 11, 24, 20), toFake: ['Date'] })
    expect(await guardarPartida({ jogo: 'memoria', pontos: 20, certas: 6, total: 6 }, new Date(2026, 11, 21, 22))).toBe(true)
    expect(await dias()).toEqual([diaCorrido(new Date())])
    // Com o relógio adiantado no começo e acertado depois, também não inventa um dia.
    await guardarPartida({ jogo: 'linha', pontos: 20, certas: 6, total: 6 }, new Date(2027, 3, 1))
    expect(await dias()).toEqual([diaCorrido(new Date())])
  })
  it('a mesma partida conta uma vez só, com o placar que chegou primeiro; outra partida do mesmo jogo conta', async () => {
    const comecou = new Date(Date.now() - 60_000)
    const treino = { ...desafio, modo: 'treino' }
    // Duas abas terminam ao mesmo tempo.
    expect(await Promise.all([guardarPartida(treino, comecou), guardarPartida({ ...treino, certas: 3, pontos: 45 }, comecou)])).toEqual([true, true])
    expect(await jogadas()).toMatchObject([{ certas: 4, pontos: 60 }])
    await guardarPartida(treino, new Date(comecou.getTime() + 1))
    expect(await contar()).toBe(2)
  })
  it('guardada pela versão anterior, com a hora do fim, não entra de novo', async () => {
    const comecou = new Date(Date.now() - 60_000)
    const treino = { ...desafio, modo: 'treino' }
    await banco.partidas.add({ ...treino, em: Date.now() - 5000, dia: diaCorrido(comecou) })
    await guardarPartida(treino, comecou, true)
    expect(await contar()).toBe(1)
    await guardarPartida({ ...treino, certas: 3 }, comecou, true)
    expect(await contar()).toBe(2)
  })
  it('a que ficou aberta em outra aba não volta depois de apagar tudo ou de substituir. A que começou depois entra, e desfazer solta a de antes', async () => {
    vi.useFakeTimers({ now: new Date(2026, 11, 22, 9), toFake: ['Date'] })
    const memoria = { jogo: 'memoria', pontos: 20, certas: 6, total: 6 } as const
    const comecou = new Date()
    const substituir = () => importar(lerBackup(JSON.stringify(montarBackup({ ...NADA, leituras: [{ cap: 'JHN.3', em: Date.now() }] }, PADRAO))), 'substituir')
    for (const tirar of [apagarTudo, substituir]) {
      vi.setSystemTime(comecou)
      await guardarPartida(memoria, comecou)
      vi.advanceTimersByTime(60_000)
      const desfazer = await tirar()
      expect(await guardarPartida(memoria, comecou, true)).toBe(true)
      expect(await contar()).toBe(0)
      vi.advanceTimersByTime(60_000)
      await guardarPartida(memoria, new Date(), true)
      expect(await contar()).toBe(1)
      await desfazer!()
      await banco.partidas.clear()
      await guardarPartida(memoria, comecou, true)
      expect(await contar()).toBe(1)
    }
  })
  it('no desafio repetido, vale o primeiro resultado; treino não conta como desafio', async () => {
    const hoje = new Date()
    await guardarPartida({ ...desafio, modo: 'treino', certas: 1 }, hoje)
    await guardarPartida(desafio, hoje)
    await guardarPartida({ ...desafio, certas: 5 }, new Date(hoje.getTime() + 60_000))
    expect((await partidaDoDia(diaCorrido(hoje)))?.certas).toBe(4)
    expect(await contar()).toBe(3)
  })
  it('se o aparelho não deixa guardar, avisa com false e não quebra', async () => {
    const espia = vi.spyOn(banco.partidas, 'add').mockRejectedValue(new Error('cheio'))
    expect(await guardarPartida(desafio, new Date())).toBe(false)
    espia.mockRestore()
    expect(await banco.dias.count()).toBe(0)
  })
})

describe('itens vistos', () => {
  it('são separados por jogo e guardam a última vez', async () => {
    await marcarVistos('quem', ['davi', 'rute'])
    await marcarVistos('linha', ['jose'])
    expect([...(await itensVistos('quem')).keys()].sort()).toEqual(['davi', 'rute'])
    expect([...(await itensVistos('linha')).keys()]).toEqual(['jose'])
    expect((await itensVistos('memoria')).size).toBe(0)
  })
})

describe('dias', () => {
  it('ler conta o dia uma vez, e reler um capítulo já lido também conta', async () => {
    vi.useFakeTimers({ now: new Date(2026, 11, 22, 9), toFake: ['Date'] })
    await marcarLido('JHN', 3)
    await marcarLido('JHN', 4)
    vi.setSystemTime(new Date(2026, 11, 24, 9))
    await marcarLido('JHN', 3)
    expect((await banco.dias.toArray()).map((d) => d.dia)).toEqual([diaCorrido(new Date(2026, 11, 22)), diaCorrido(new Date(2026, 11, 24))])
    expect((await banco.leituras.get('JHN.3'))?.em).toBe(new Date(2026, 11, 22, 9).getTime())
  })
  it('desmarcar um capítulo não tira o dia', async () => {
    await contarDia()
    await marcarLido('JHN', 3, false)
    expect(await banco.dias.count()).toBe(1)
  })
  it('quem marcou sem querer e desfez não leu hoje', async () => {
    await marcarLido('PSA', 119)
    expect(await banco.dias.count()).toBe(1)
    await marcarLido('PSA', 119, false)
    expect(await banco.leituras.count()).toBe(0)
    expect(await banco.dias.count()).toBe(0)
  })
  it('desfazer deixa o dia quando houve outra coisa hoje, antes ou depois da marca', async () => {
    const ontem = new Date(2026, 11, 21, 21)
    vi.useFakeTimers({ now: ontem, toFake: ['Date'] })
    await marcarLido('JHN', 2)
    vi.setSystemTime(new Date(2026, 11, 22, 9))
    const depoisDaMarca: (() => Promise<unknown>)[] = [
      () => marcarLido('JHN', 4),
      () => guardarPartida(desafio, new Date()),
      () => banco.lidosNoPlano.put({ plano: 'ano', t: 'GEN.1', em: Date.now() }),
      // Uma partida começada em outro dia e terminada hoje.
      async () => {
        await marcarVistos('quem', ['davi'])
        await guardarPartida({ jogo: 'quem', pontos: 9, certas: 1, total: 3 }, new Date(2026, 11, 20, 9))
      },
    ]
    for (const algo of depoisDaMarca) {
      await marcarLido('JHN', 3)
      vi.advanceTimersByTime(60_000)
      await algo()
      await marcarLido('JHN', 3, false)
      expect(await dias(), String(algo)).toEqual([diaCorrido(ontem), diaCorrido(new Date())])
      await Promise.all([banco.leituras.delete('JHN.4'), banco.partidas.clear(), banco.lidosNoPlano.clear(), banco.vistos.clear(), banco.dias.delete(diaCorrido(new Date()))])
    }
    await contarDia()
    vi.advanceTimersByTime(60_000)
    await marcarLido('JHN', 3)
    await marcarLido('JHN', 3, false)
    expect(await dias()).toHaveLength(2)
  })
  it('desfazer uma marca deixa o dia que uma releitura ou um plano já encerrado também contou, e que não têm registro', async () => {
    vi.useFakeTimers({ now: new Date(2026, 11, 21, 21), toFake: ['Date'] })
    await marcarLido('PSA', 117)
    const outras: (() => Promise<unknown>)[] = [
      () => marcarLido('PSA', 117),
      // Leu no plano e parou de seguir: o plano leva a lista do que foi lido nele.
      async () => {
        await comecar('nt90')
        await marcarNoPlano('nt90', 'MAT.1', true)
        await parar('nt90')
      },
    ]
    for (const outra of outras)
      for (const antes of [true, false]) {
        vi.setSystemTime(new Date(2026, 11, 22, 9))
        if (antes) await outra()
        await marcarLido('PSA', 119)
        vi.advanceTimersByTime(60_000)
        if (!antes) await outra()
        await marcarLido('PSA', 119, false)
        expect(await dias(), `${outra}, ${antes ? 'antes' : 'depois'}`).toEqual([diaCorrido(new Date(2026, 11, 21)), diaCorrido(new Date())])
        await banco.dias.delete(diaCorrido(new Date()))
      }
  })
  it('marcar um trecho do plano e desmarcar não deixa o dia contado, e não segura outra marca que sai', async () => {
    await comecar('nt90')
    await marcarNoPlano('nt90', 'MAT.1', true)
    await marcarLido('PSA', 119)
    await marcarNoPlano('nt90', 'MAT.1', false)
    expect(await dias()).toHaveLength(1)
    await marcarLido('PSA', 119, false)
    expect(await dias()).toEqual([])
  })
  it('desfazer todas as marcas de hoje tira o dia, em qualquer ordem, mesmo que tenham contado em um plano', async () => {
    await banco.planos.put({ id: 'nt90', inicio: diaCorrido(new Date()), depois: [], em: Date.now() })
    for (const ordem of [[3, 4], [4, 3]]) {
      const planos = []
      for (const c of [3, 4]) {
        await marcarLido('JHN', c)
        planos.push(await lerNosPlanos('JHN', c))
      }
      for (const volta of planos) await volta!()
      for (const c of ordem) {
        expect(await dias()).toHaveLength(1)
        await marcarLido('JHN', c, false)
      }
      expect(await dias(), ordem.join()).toEqual([])
    }
  })
  it('o dia guardado antes de o app anotar o que o contou fica', async () => {
    const em = Date.now()
    await banco.leituras.put({ cap: 'JHN.3', em })
    await banco.dias.put({ dia: diaCorrido(new Date()), em })
    await marcarLido('JHN', 3, false)
    expect(await dias()).toHaveLength(1)
  })
  it('desmarcar um capítulo lido ontem não mexe em dia nenhum', async () => {
    vi.useFakeTimers({ now: new Date(2026, 11, 21, 21), toFake: ['Date'] })
    await marcarLido('JHN', 3)
    vi.setSystemTime(new Date(2026, 11, 22, 9))
    await marcarLido('JHN', 3, false)
    expect(await dias()).toEqual([diaCorrido(new Date(2026, 11, 21))])
  })
})

describe('quem já usava o app', () => {
  it('passa para a versão nova sem perder nada e começa com os dias em que leu', async () => {
    banco.close()
    await Dexie.delete('graoagrao')
    const velho = new Dexie('graoagrao')
    velho.version(1).stores({ marcacoes: 'ref, cor, em', favoritos: 'ref, em', notas: 'ref, em', posicoes: 'livro, em', leituras: 'cap, em' })
    const [a, b] = [new Date(2026, 11, 20, 8), new Date(2026, 11, 21, 22)].map(Number)
    await velho.table('leituras').bulkPut([{ cap: 'JHN.1', em: a }, { cap: 'JHN.2', em: a + 60_000 }, { cap: 'JHN.3', em: b }])
    await velho.table('notas').put({ ref: 'JHN.3', texto: 'minha', em: a })
    await velho.table('marcacoes').put({ ref: 'JHN.3.16', cor: 'verde', em: a })
    velho.close()

    await banco.open()
    expect(banco.verno).toBe(3)
    expect(await banco.notas.toArray()).toEqual([{ ref: 'JHN.3', texto: 'minha', em: a }])
    expect(await banco.marcacoes.count()).toBe(1)
    expect(await banco.leituras.count()).toBe(3)
    expect(await banco.dias.toArray()).toEqual([
      { dia: diaCorrido(new Date(a)), em: a },
      { dia: diaCorrido(new Date(b)), em: b },
    ])
  })
})

describe('depois de o iPhone derrubar o banco', () => {
  /** A ligação cai sem o Dexie saber. O erro é o do Safari, que o Dexie não conserta sozinho. */
  const caidas = new WeakSet<IDBDatabase>()
  const cai = () => void caidas.add(banco.backendDB())
  const abrir = IDBDatabase.prototype.transaction
  beforeEach(async () => {
    vi.spyOn(IDBDatabase.prototype, 'transaction').mockImplementation(function (this: IDBDatabase, ...a: Parameters<typeof abrir>) {
      if (caidas.has(this)) throw new DOMException('Connection to Indexed Database server lost. Refresh the page to try again', 'UnknownError')
      return abrir.apply(this, a)
    })
    reabrir()
    await banco.open()
  })
  afterEach(() => void vi.restoreAllMocks())
  it('a leitura tenta de novo, em vez de achar que não há nada', async () => {
    const hoje = diaCorrido(new Date())
    await guardarResposta(p, true)
    await guardarPartida(desafio, new Date())
    await marcarVistos('quem', ['davi'])
    await marcar([{ l: 'JHN', c: 3, v: 16 }], 'verde')
    await banco.posicoes.put({ livro: 'JHN', c: 3, v: 16, em: 1 })
    await marcarLido('JHN', 3)
    const ler = [
      async () => expect((await perguntasVistas()).size).toBe(1),
      async () => expect(await partidaDoDia(hoje)).toMatchObject({ certas: 4 }),
      async () => expect((await itensVistos('quem')).size).toBe(1),
      async () => expect((await doCapitulo('JHN', 3)).marcas.get(16)).toBe('verde'),
      async () => expect(await ultimaPosicao()).toMatchObject({ c: 3 }),
      async () => expect((await capitulosLidos('JHN')).has(3)).toBe(true),
      async () => expect((await lerFeitos(hoje)).capitulos).toBe(1),
      async () => expect((await lerGuardado()).leituras).toHaveLength(1),
    ]
    for (const f of ler) {
      cai()
      await f()
    }
    // Ao voltar, a tela pede tudo de uma vez.
    cai()
    await Promise.all(ler.map((f) => f()))
  })
  it('quem estava de olho no banco continua vendo as mudanças', async () => {
    cai()
    const vistos: number[] = []
    const olho = liveQuery(() => perguntasVistas()).subscribe((m) => vistos.push(m.size))
    await vi.waitFor(() => expect(vistos).toEqual([0]))
    await guardarResposta(p, true)
    await vi.waitFor(() => expect(vistos).toEqual([0, 1]))
    olho.unsubscribe()
  })
})
