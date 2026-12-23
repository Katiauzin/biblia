import { beforeEach, describe, expect, it, vi } from 'vitest'
import PLANOS from '@/conteudo/planos.json'
import { apagarTudo, importar } from '@/dados/backup'
import { banco } from '@/dados/banco'
import { ganhas, feitosDe, guardarMedalhas, lerFeitos, medalhasGuardadas, medalhasNovas, planosLidos, pontosDe, proximas, semana, type Base } from '@/dados/progresso'
import { lerBackup, montarBackup, NADA } from '@/nucleo/backup'
import { PADRAO } from '@/nucleo/ajustes'
import { diaCorrido } from '@/nucleo/calendario'
import type { Partida, Resposta } from '@/nucleo/guardados'
import { MEDALHAS, type Feitos } from '@/nucleo/progresso'

const TERCA = new Date(2026, 11, 22, 9)
const hoje = diaCorrido(TERCA)
const vazio: Base = { leituras: [], respostas: [], partidas: [], dias: [], notas: [], lidosNoPlano: [] }
const nada: Feitos = { capitulos: 0, livros: [], dias: 0, maiorSequencia: 0, certas: 0, perguntas: 0, desafios: 0, jogos: 0, comPoucasDicas: 0, planos: 0, anotacoes: 0, licoes: 0, missoes: 0, salas: 0, palavras: 0 }
const partida = (p: Partial<Partida>): Partida => ({ jogo: 'quiz', em: 1, dia: hoje, pontos: 0, certas: 0, total: 5, ...p })
const resposta = (id: string, certa: boolean): Resposta => ({ id, em: 1, tema: 'reis', nivel: 'facil', certa })

describe('pontos e feitos', () => {
  it('somam as partidas e 10 por capítulo lido', () => {
    expect(pontosDe(vazio)).toBe(0)
    expect(pontosDe({ leituras: [{ cap: 'JHN.3', em: 1 }, { cap: 'JHN.4', em: 1 }], partidas: [partida({ pontos: 45 }), partida({ pontos: 9 })] })).toBe(74)
  })

  it('o desafio do dia vale uma vez por dia, mesmo quando dois aparelhos se juntam: vale o primeiro', () => {
    const [cedo, tarde, ontem] = [partida({ modo: 'dia', em: 5, pontos: 70 }), partida({ modo: 'dia', em: 9, pontos: 45 }), partida({ modo: 'dia', em: 2, dia: hoje - 1, pontos: 20 })]
    const outras = [partida({ modo: 'treino', pontos: 100 }), partida({ modo: 'treino', pontos: 100 }), partida({ jogo: 'livros', modo: 'dia', pontos: 1 }), partida({ jogo: 'livros', modo: 'dia', pontos: 1 })]
    expect(pontosDe({ leituras: [], partidas: [cedo, tarde, ontem, ...outras] })).toBe(292)
    expect(pontosDe({ leituras: [], partidas: [tarde, ...outras, cedo, ontem] })).toBe(292)
  })

  it('sem nada guardado, tudo é zero', () => expect(feitosDe(vazio, hoje)).toEqual(nada))

  it('contam o que cada medalha olha', () => {
    const f = feitosDe(
      {
        leituras: [1, 2, 3, 4].map((c) => ({ cap: `RUT.${c}`, em: 1 })),
        respostas: [resposta('p1', false), resposta('p1', true), resposta('p2', true)],
        partidas: [partida({ modo: 'dia' }), partida({ modo: 'dia', em: 2 }), partida({ modo: 'dia', dia: hoje - 1 }), partida({ modo: 'treino' }), partida({ jogo: 'quem', poucasDicas: 2 }), partida({ jogo: 'quem', poucasDicas: 1 }), partida({ jogo: 'licao', modo: 'comeco-1-luz' }), partida({ jogo: 'licao', modo: 'comeco-1-luz', em: 9 }), partida({ jogo: 'licao', modo: 'revisao-comeco' }), partida({ jogo: 'missao', modo: 'todas' }), partida({ jogo: 'missao', modo: 'ler' }), partida({ jogo: 'sala' }), partida({ jogo: 'palavra', modo: 'dia', certas: 1 }), partida({ jogo: 'palavra', modo: 'dia', certas: 0, dia: hoje - 1 })],
        dias: [{ dia: hoje, em: 1 }, { dia: hoje - 1, em: 1 }, { dia: hoje - 20, em: 1 }],
        notas: { length: 3 },
        lidosNoPlano: [],
      },
      hoje,
    )
    // O desafio repetido no mesmo dia conta um só.
    expect(f).toEqual({ capitulos: 4, livros: ['RUT'], dias: 3, maiorSequencia: 2, certas: 2, perguntas: 2, desafios: 2, jogos: 3, comPoucasDicas: 3, planos: 0, anotacoes: 3, licoes: 1, missoes: 1, salas: 1, palavras: 1 })
  })

  it('plano completo é plano com todos os trechos lidos, e os lidos de um não valem para o outro', () => {
    const salmos = PLANOS.find((p) => p.id === 'salmos30')!.dias.flatMap((d) => d.t)
    const lidos = salmos.map((t) => ({ plano: 'salmos30' as const, t, em: 1 }))
    expect(planosLidos(lidos)).toBe(1)
    expect(planosLidos(lidos.slice(1))).toBe(0)
    expect(planosLidos(lidos.map((x) => ({ ...x, plano: 'ano' as const })))).toBe(0)
  })

  it('lidos direto do aparelho, dão o mesmo resultado', async () => {
    await banco.leituras.bulkPut([{ cap: 'JUD.1', em: 1 }])
    await banco.notas.put({ ref: 'JHN.3', texto: 'uma ideia', em: 1 })
    await banco.dias.put({ dia: hoje, em: 1 })
    expect(await lerFeitos(hoje)).toEqual({ ...nada, capitulos: 1, livros: ['JUD'], dias: 1, maiorSequencia: 1, anotacoes: 1 })
  })
})

describe('próximas medalhas', () => {
  it('para quem chega, as que pedem menos de verdade: um capítulo e uma lição, e não um livro inteiro', () => expect(proximas(nada, [], 3).map((m) => m.id)).toEqual(['primeiro-fio', 'primeira-licao', 'com-amigos']))
  it('depois, as mais perto de completar, sem as já ganhas', () => {
    const f = { ...nada, capitulos: 20, maiorSequencia: 6, dias: 10 }
    expect(proximas(f, ganhas(f, []), 3).map((m) => m.id)).toEqual(['primeira-licao', 'sete-dias', 'com-amigos'])
  })
})

describe('medalha nova', () => {
  let guardado: Map<string, string>
  beforeEach(() => {
    guardado = new Map()
    vi.stubGlobal('localStorage', { getItem: (k: string) => guardado.get(k) ?? null, setItem: (k: string, v: string) => void guardado.set(k, v), removeItem: (k: string) => void guardado.delete(k) })
    vi.stubGlobal('document', { documentElement: { dataset: {}, style: { setProperty() {} } }, querySelector: () => null })
  })
  // Cada teste usa medalhas diferentes, porque o módulo lembra as desta visita.
  it('é contada uma vez só, mesmo depois de abrir de novo', () => {
    const f = { ...nada, capitulos: 1, dias: 1 }
    expect(medalhasNovas(f)).toEqual(['primeiro-fio'])
    expect(medalhasNovas(f)).toEqual([])
    expect(medalhasNovas({ ...f, capitulos: 25 })).toEqual(['novelo'])
  })
  it('fica com a pessoa se ela apagar uma anotação depois', () => {
    const f = { ...nada, anotacoes: 10 }
    expect(medalhasNovas(f)).toEqual(['anotacoes'])
    const depois = { ...f, anotacoes: 9 }
    expect(medalhasNovas(depois)).toEqual([])
    expect(ganhas(depois, ['anotacoes'])).toEqual(['anotacoes'])
    expect(medalhasNovas(f)).toEqual([])
  })
  it('apagar tudo apaga a lista, e desfazer não avisa de novo', () => {
    const f = { ...nada, certas: 50, perguntas: 50 }
    expect(medalhasNovas(f)).toEqual(['cinquenta-certas'])
    expect(medalhasNovas(nada)).toEqual([])
    expect(guardado.size).toBe(0)
    expect(ganhas(nada, ['cinquenta-certas'])).toEqual([])
    expect(medalhasNovas(f)).toEqual([])
    expect([...guardado.values()][0]).toContain('cinquenta-certas')
  })
  it('sem onde guardar, não avisa: repetiria a cada vez que o app abrisse', () => {
    vi.stubGlobal('localStorage', {
      getItem: () => null,
      setItem: () => {
        throw new DOMException('bloqueado', 'QuotaExceededError')
      },
    })
    expect(medalhasNovas({ ...nada, jogos: 8 })).toEqual([])
  })
  it('vai no backup e volta dele, sem aviso de medalha nova e sem ids inventados', async () => {
    const levar = (medalhas: string[], g = { ...NADA, dias: [{ dia: hoje, em: TERCA.getTime() }] }) => lerBackup(JSON.stringify(montarBackup(g, PADRAO, TERCA, medalhas)), TERCA.getTime())
    expect(levar(['desafios', 'inventada', 'poucas-dicas']).medalhas).toEqual(['desafios', 'poucas-dicas'])
    expect(levar([]).medalhas).toBeUndefined()
    guardarMedalhas(['tear'])
    const desfazer = await importar(levar(['desafios']), 'juntar')
    expect(medalhasGuardadas()).toEqual(['tear', 'desafios'])
    expect(medalhasNovas({ ...nada, dias: 1 })).toEqual([])
    await desfazer!()
    expect(medalhasGuardadas()).toEqual(['tear'])
    await importar(levar(['desafios']), 'substituir')
    expect(medalhasGuardadas()).toEqual(['desafios'])
  })
  it('apagar tudo e desfazer devolve até a de anotações que a pessoa já apagou', async () => {
    guardarMedalhas(['anotacoes'])
    const desfazer = await apagarTudo()
    expect(medalhasGuardadas()).toEqual([])
    await desfazer!()
    expect(medalhasGuardadas()).toEqual(['anotacoes'])
  })
  it('todas têm id sem vírgula, que é o que separa a lista guardada', () => expect(MEDALHAS.filter((m) => m.id.includes(','))).toEqual([]))
})

describe('semana', () => {
  const de = (...atras: number[]) => semana(atras.map((n) => hoje - n), TERCA)
  it('vai de segunda a domingo e diz o que cada dia tem', () => {
    const s = de(1, 9)
    expect(s.dias.map((d) => d.curto)).toEqual(['seg', 'hoje', 'qua', 'qui', 'sex', 'sáb', 'dom'])
    expect(s.dias.map((d) => d.como)).toEqual(['foi', 'agora', 'vem', 'vem', 'vem', 'vem', 'vem'])
    expect(s.dias[0].nome).toBe('segunda-feira')
    const domingo = semana([hoje], new Date(2026, 11, 27, 23, 30))
    expect(domingo.dias.map((d) => d.como)).toEqual(['fio', 'foi', 'fio', 'fio', 'fio', 'fio', 'agora'])
    expect(domingo.dias[6].curto).toBe('hoje')
    expect(semana([], new Date(2026, 11, 28)).dias[0]).toMatchObject({ curto: 'hoje', como: 'agora' })
  })
  it('hoje com leitura ou jogo é tecido', () => expect(de(0).dias[1]).toMatchObject({ curto: 'hoje', como: 'foi', hoje: true }))

  const frase = (...atras: number[]) => {
    const { titulo, apoio } = de(...atras)
    return [titulo, apoio]
  }
  it('a frase muda com a situação', () => {
    expect(frase()).toEqual(['Sua semana', 'Um capítulo ou um jogo já vira tecido.'])
    expect(frase(0)).toEqual(['Seu primeiro dia', 'Hoje já virou tecido.'])
    expect(frase(1)).toEqual(['Vamos continuar?', 'Um capítulo, uma lição ou um jogo já conta para hoje.'])
    expect(frase(1, 2, 4)).toEqual(['Sequência de 3 dias', 'Um capítulo, uma lição ou um jogo já conta para hoje.'])
    expect(frase(0, 1, 20, 21, 22)).toEqual(['Sequência de 2 dias', 'Hoje já virou tecido.'])
    expect(frase(0, 1, 2)).toEqual(['Sequência de 3 dias', 'É a sua maior até aqui.'])
  })
  it('quem volta depois de uma pausa ouve só as boas-vindas, antes e depois de ler', () => {
    expect(frase(30, 31)).toEqual(['Que bom ver você de novo', 'Um capítulo, uma lição ou um jogo já conta para hoje.'])
    expect(frase(0, 30, 31)).toEqual(['Que bom ver você de novo', 'Hoje já virou tecido.'])
  })
})
