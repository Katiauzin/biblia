import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { comSemente } from '@/nucleo/acaso'
import {
  acertosDasEquipes,
  acertou,
  colocacao,
  EXTRAS,
  lerMontagem,
  lerPartida,
  limparNome,
  maximo,
  MONTAGEM,
  naFrente,
  nomesRepetidos,
  NOMES,
  novaPartida,
  paraGuardar,
  rodadasPossiveis,
  responder,
  seguir,
  semAcerto,
  vezAtual,
  type Partida,
} from '@/nucleo/grupo'
import { NIVEIS, TEMAS, type Pergunta } from '@/nucleo/perguntas'

const BANCO = JSON.parse(readFileSync('conteudo/perguntas.json', 'utf8')) as Pergunta[]
const EQUIPES = ['Anil', 'Mate', 'Urucum', 'Açafrão', 'Algodão', 'Pau-brasil']
const nada = new Map<string, number>()
const nova = (n: number, resto: Partial<Parameters<typeof novaPartida>[1]> = {}, semente = 1, vistas: ReadonlyMap<string, number> = nada) =>
  novaPartida(BANCO, { equipes: EQUIPES.slice(0, n), rodadas: 3, relogio: 0, ...resto }, vistas, comSemente(semente))

/** Joga do começo ao fim. `acerta` diz se a equipe acerta a vez. Devolve as telas por onde passou. */
function jogar(p: Partida, acerta: (v: { equipe: number; rodada: number; extra: boolean }) => boolean | null) {
  const telas: string[] = []
  for (let passos = 0; p.etapa !== 'fim'; passos++) {
    if (passos > 1000) throw new Error('a partida não termina')
    telas.push(p.etapa)
    if (p.etapa !== 'pergunta') {
      p = seguir(p)
      continue
    }
    const v = vezAtual(p)
    const a = acerta(v)
    p = responder(p, a === null ? null : a ? v.questao.certa : (v.questao.certa + 1) % 4)
  }
  return { p, telas }
}

describe('sorteio da partida', () => {
  it('todas as equipes recebem o mesmo número de perguntas, do mesmo nível em cada rodada, sem repetir', () => {
    for (let n = 2; n <= 6; n++)
      for (const rodadas of [3, 5, 10] as const)
        for (const nivel of [undefined, ...NIVEIS])
          for (const tema of [undefined, ...TEMAS]) {
            const p = nova(n, { rodadas, nivel, tema }, n * rodadas)
            const cabem = rodadasPossiveis(BANCO, { nivel, tema }, n)
            expect(p.rodadas).toBe(Math.min(rodadas, cabem))
            expect(p.questoes).toHaveLength(p.rodadas * n)
            for (let r = 0; r < p.rodadas; r++) expect(new Set(p.questoes.slice(r * n, r * n + n).map((q) => q.pergunta.nivel)).size).toBe(1)
            expect(p.questoes.every((q) => (!tema || q.pergunta.tema === tema) && (!nivel || q.pergunta.nivel === nivel))).toBe(true)
            expect(p.extras).toHaveLength(EXTRAS)
            for (const r of p.extras) {
              expect(r).toHaveLength(n)
              expect(new Set(r.map((q) => q.pergunta.nivel)).size).toBe(1)
            }
            const ids = [...p.questoes, ...p.extras.flat()].map((q) => q.pergunta.id)
            expect(new Set(ids).size).toBe(ids.length)
          }
  })
  it('sem escolher o nível, vai do fácil ao difícil', () => {
    const niveis = (rodadas: 3 | 5 | 10) => nova(2, { rodadas }).questoes.filter((_, i) => i % 2 === 0).map((q) => q.pergunta.nivel)
    expect(niveis(3)).toEqual(['facil', 'medio', 'dificil'])
    expect(niveis(5)).toEqual(['facil', 'facil', 'medio', 'medio', 'dificil'])
    expect(niveis(10)).toEqual([...Array(4).fill('facil'), ...Array(3).fill('medio'), ...Array(3).fill('dificil')])
  })
  it('recorte pequeno diminui as rodadas, e pode não dar nenhuma', () => {
    // Cinco cartas fáceis não chegam para seis equipes.
    const faceis = BANCO.filter((p) => p.tema === 'cartas' && p.nivel === 'facil')
    const banco = BANCO.filter((p) => !faceis.slice(5).includes(p))
    expect(rodadasPossiveis(banco, { tema: 'cartas', nivel: 'facil' }, 6)).toBe(0)
    expect(novaPartida(banco, { equipes: EQUIPES, rodadas: 3, relogio: 0, tema: 'cartas', nivel: 'facil' }, nada, comSemente(1)).questoes).toEqual([])
    const conta = (nivel: string) => banco.filter((p) => p.tema === 'cartas' && p.nivel === nivel).length
    expect(rodadasPossiveis(banco, { tema: 'cartas' }, 6)).toBe(NIVEIS.reduce((s, n) => s + Math.floor(conta(n) / 6), 0))
  })
  it('prefere o que o aparelho não viu há pouco', () => {
    const faceis = BANCO.filter((p) => p.nivel === 'facil')
    const vistas = new Map(faceis.slice(0, 40).map((p, i) => [p.id, 1000 + i]))
    const p = nova(2, { nivel: 'facil', rodadas: 5 }, 9, vistas)
    expect(p.questoes.some((q) => vistas.has(q.pergunta.id))).toBe(false)
  })
})

describe('a vez de cada um', () => {
  it('passa o aparelho, pergunta e mostra o placar no fim de cada rodada', () => {
    const { p, telas } = jogar(nova(3), ({ equipe }) => equipe === 0)
    const rodada = ['passar', 'pergunta', 'resposta', 'passar', 'pergunta', 'resposta', 'passar', 'pergunta', 'resposta']
    // Depois da última rodada, o resultado já é o placar.
    expect(telas).toEqual([...rodada, 'placar', ...rodada, 'placar', ...rodada])
    expect(p.respostas).toHaveLength(9)
  })
  it('responder só vale na pergunta, e só uma vez', () => {
    let p = nova(2)
    expect(responder(p, 0)).toBe(p)
    p = responder(seguir(p), 0)
    expect(responder(p, 1)).toBe(p)
    expect(p.respostas).toEqual([0])
  })
  it('cada vez começa com o relógio cheio', () => {
    let p = seguir(nova(2, { relogio: 30 }))
    expect(p.resta).toBe(30_000)
    p = responder({ ...p, resta: 4000 }, null)
    expect(acertou(p, 0)).toBe(false)
    p = seguir(p)
    expect(p).toMatchObject({ etapa: 'passar', resta: 30_000 })
  })
  it('na resposta, a vez ainda é de quem respondeu', () => {
    let p = seguir(nova(2))
    expect(vezAtual(p).equipe).toBe(0)
    p = responder(p, 0)
    expect(vezAtual(p).equipe).toBe(0)
    p = seguir(p)
    expect(vezAtual(p).equipe).toBe(1)
  })
})

describe('colocação', () => {
  it('soma 10, 15 e 20, e quem empata fica no mesmo lugar', () => {
    const { p } = jogar(nova(4), ({ equipe, rodada }) => equipe === 3 || (equipe < 2 && rodada === 0))
    expect(colocacao(p)).toEqual([
      { equipe: 3, pontos: 45, lugar: 1, ganhou: 20 },
      { equipe: 0, pontos: 10, lugar: 2, ganhou: 0 },
      { equipe: 1, pontos: 10, lugar: 2, ganhou: 0 },
      { equipe: 2, pontos: 0, lugar: 4, ganhou: 0 },
    ])
    expect(naFrente(p)).toEqual([3])
  })
  it('cada acerto vira um pedaço da coluna, e a pergunta extra não', () => {
    const { p } = jogar(nova(3), ({ equipe, rodada, extra }) => extra || equipe === 0 || (equipe === 1 && rodada !== 1))
    expect(acertosDasEquipes(p)).toEqual([[10, 15, 20], [10, 20], []])
    const { p: empate } = jogar(nova(2), () => true)
    expect(acertosDasEquipes(empate)).toEqual([[10, 15, 20], [10, 15, 20]])
    expect(maximo(empate)).toBe(45)
  })
  it('o que cada uma ganhou é só da última rodada', () => {
    let p = nova(2)
    while (p.etapa !== 'placar' || vezAtual(p).rodada < 1) p = p.etapa === 'pergunta' ? responder(p, vezAtual(p).questao.certa) : seguir(p)
    expect(colocacao(p).map((c) => [c.pontos, c.ganhou])).toEqual([[25, 15], [25, 15]])
  })
})

describe('desempate', () => {
  it('só as empatadas em primeiro respondem, e a extra não muda os pontos', () => {
    const extras: number[] = []
    const { p, telas } = jogar(nova(4), ({ equipe, rodada, extra }) => {
      if (extra) extras.push(equipe)
      return extra ? equipe === 2 : equipe > 0 || rodada === 0
    })
    expect(extras).toEqual([1, 2, 3])
    expect(telas.filter((t) => t === 'placar')).toHaveLength(3)
    expect(naFrente(p)).toEqual([2])
    expect(colocacao(p)).toMatchObject([
      { equipe: 2, pontos: 45, lugar: 1 },
      { equipe: 1, pontos: 45, lugar: 2 },
      { equipe: 3, pontos: 45, lugar: 2 },
      { equipe: 0, pontos: 10, lugar: 4 },
    ])
  })
  it('quem errou na extra sai, e as que seguem empatadas continuam', () => {
    const vezes: number[] = []
    const { p } = jogar(nova(3), ({ equipe, rodada, extra }) => {
      if (!extra) return true
      vezes.push(equipe)
      return rodada === 3 ? equipe !== 1 : equipe === 2
    })
    expect(vezes).toEqual([0, 1, 2, 0, 2])
    // Quem resistiu mais tempo no desempate fica na frente.
    expect(colocacao(p).map((c) => [c.equipe, c.lugar])).toEqual([[2, 1], [0, 2], [1, 3]])
  })
  it('se ninguém acerta a extra, todas seguem; depois de 3, a vitória é dividida', () => {
    for (const extraCerta of [true, false]) {
      const { p, telas } = jogar(nova(3), ({ equipe, extra }) => (extra ? extraCerta : equipe < 2))
      expect(p.respostas).toHaveLength(9 + EXTRAS * 2)
      expect(telas.at(-1)).toBe('resposta')
      expect(naFrente(p)).toEqual([0, 1])
      expect(colocacao(p).map((c) => c.lugar)).toEqual([1, 1, 3])
    }
  })
  it('sem ninguém pontuar, também termina', () => {
    const { p } = jogar(nova(6), () => null)
    expect(naFrente(p)).toEqual([0, 1, 2, 3, 4, 5])
  })
  it('para reler vem o que não foi acertado, também nas extras', () => {
    const { p } = jogar(nova(2), ({ equipe, rodada, extra }) => (extra ? equipe === 0 : rodada > 0))
    expect(semAcerto(p).map((q) => q.pergunta.id)).toEqual([p.questoes[0], p.questoes[1], p.extras[0][1]].map((q) => q.pergunta.id))
  })
})

describe('guardar e abrir', () => {
  const abrir = (x: unknown) => lerPartida(JSON.parse(JSON.stringify(x)), BANCO)
  it('volta igual em qualquer ponto da partida', () => {
    let p = nova(3, { relogio: 60, tema: 'reis' })
    for (let i = 0; p.etapa !== 'fim'; i++) {
      expect(abrir(paraGuardar(p))).toEqual(p)
      p = p.etapa === 'pergunta' ? responder(p, i % 3 ? i % 4 : null) : seguir(p)
    }
    expect(abrir(paraGuardar(p))).toEqual(p)
  })
  it('recusa o que está estragado ou veio de outra versão', () => {
    const p = responder(seguir(nova(2)), 1)
    const bom = paraGuardar(p)
    expect(abrir(bom)).toEqual(p)
    const ruins: unknown[] = [
      null,
      7,
      'oi',
      {},
      { ...bom, versao: 0 },
      { ...bom, equipes: ['Só uma'] },
      { ...bom, equipes: ['Anil', 5] },
      { ...bom, equipes: ['Anil', 'anil'] },
      { ...bom, rodadas: 99 },
      { ...bom, relogio: 7 },
      { ...bom, resta: 'x' },
      { ...bom, etapa: 'outra' },
      { ...bom, etapa: 'fim' },
      { ...bom, etapa: 'placar' },
      { ...bom, respostas: [] },
      { ...bom, respostas: [9] },
      { ...bom, respostas: Array(40).fill(0) },
      { ...bom, questoes: bom.questoes.slice(1) },
      { ...bom, questoes: [['nao-existe', [0, 1, 2, 3]], ...bom.questoes.slice(1)] },
      { ...bom, questoes: [[bom.questoes[0][0], [0, 0, 2, 3]], ...bom.questoes.slice(1)] },
      { ...bom, extras: 3 },
      { ...bom, extras: [[]] },
    ]
    for (const x of ruins) expect(abrir(x), JSON.stringify(x)?.slice(0, 80)).toBeNull()
  })
  it('a montagem aceita só o que existe e completa o resto', () => {
    expect(lerMontagem(null)).toEqual(MONTAGEM)
    expect(lerMontagem({ quantas: 9, nomes: ['  Os   Leões ', 3], rodadas: 4, nivel: 'x', tema: 'reis', relogio: 60 })).toEqual({ ...MONTAGEM, nomes: ['Os Leões', ...NOMES.slice(1)], tema: 'reis', relogio: 60 })
    expect(lerMontagem(JSON.parse(JSON.stringify(MONTAGEM)))).toEqual(MONTAGEM)
  })
})

describe('nomes', () => {
  it('tira espaço sobrando e para em 20 letras', () => {
    expect(limparNome('  Os   filhos  do trovão de Zebedeu ')).toBe('Os filhos do trovão')
    expect(limparNome('   ')).toBe('')
    // Uma figurinha não é cortada no meio.
    expect(limparNome('a'.repeat(19) + '👨‍👩‍👧')).toBe('a'.repeat(19) + '👨‍👩‍👧')
  })
  it('acha os iguais, com ou sem acento e maiúscula', () => {
    expect(nomesRepetidos(['Anil', 'Açafrão', 'acafrao ', 'Mate'])).toEqual([2])
    expect(nomesRepetidos(EQUIPES)).toEqual([])
    expect(nomesRepetidos(['🦁', '🐑'])).toEqual([])
  })
})
