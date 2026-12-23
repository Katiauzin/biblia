import { existsSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { completa, confere, contas, descobriu, ficouParaTras, type Rodada } from '@/componentes/palavra/guardada'
import { apagar, conhecida, escrever, idDe, outraPalavra, PALAVRAS, palavraDeHoje, tentar } from '@/componentes/palavra/partida'
import aceitas from '@/conteudo/palavras-aceitas.json'
import { comSemente } from '@/nucleo/acaso'
import { diaCorrido } from '@/nucleo/calendario'
import { naGrade } from '@/nucleo/jogos'
import { conferir, doDia, LETRAS, letrasConhecidas, ordemDosDias, PONTOS, TENTATIVAS, textoDoResultado } from '@/nucleo/palavra'
import { textoDe } from '@/nucleo/texto'
import type { Livro, Traducao } from '@/nucleo/tipos'
import { deCincoLetras, textoCorrido } from '../../scripts/montar-palavras'

const sinais = (t: string, p: string) => conferir(t, p).map((c) => ({ certa: 'c', perto: 'p', fora: '-' })[c]).join('')
const HOJE = new Date('2026-12-22T09:00:00')

describe('conferir uma tentativa', () => {
  it('certa, em outro lugar e fora', () => {
    expect(sinais('PEDRA', 'PEDRA')).toBe('ccccc')
    expect(sinais('PRATO', 'PEDRA')).toBe('cpp--')
    expect(sinais('LIMBO', 'PEDRA')).toBe('-----')
  })
  it('letra repetida só marca quantas vezes a palavra a tem', () => {
    expect(sinais('CARRO', 'PEDRA')).toBe('-p-c-')
    expect(sinais('RARAS', 'PEDRA')).toBe('pp---')
    expect(sinais('CASAS', 'GRACA')).toBe('pp-p-')
    expect(sinais('AAAAA', 'GRACA')).toBe('--c-c')
  })
  it('o teclado guarda o melhor que já se sabe de cada letra', () => {
    const m = letrasConhecidas(['PRATO', 'CARRO', 'PEDRA'], 'PEDRA')
    expect(Object.fromEntries(m)).toEqual({ P: 'certa', R: 'certa', A: 'certa', T: 'fora', O: 'fora', C: 'fora', E: 'certa', D: 'certa' })
    expect(letrasConhecidas(['PRATO'], 'PEDRA').get('A')).toBe('perto')
  })
})

describe('a palavra de cada dia', () => {
  it('uma volta passa por todas, sem repetir', () => {
    for (const n of [1, 2, 7, 60, 366, 500]) expect([...ordemDosDias(n)].sort((a, b) => a - b)).toEqual(Array.from({ length: n }, (_, i) => i))
    const dia = diaCorrido(HOJE)
    expect(new Set(doDia(PALAVRAS, dia, PALAVRAS.length)).size).toBe(PALAVRAS.length)
    expect(doDia(PALAVRAS, dia + PALAVRAS.length)).toEqual(doDia(PALAVRAS, dia))
  })
  it('não sai na ordem do alfabeto', () => {
    const letras = doDia(PALAVRAS, diaCorrido(HOJE), 12).map((x) => idDe(x.palavra)[0])
    expect([...letras].sort()).not.toEqual(letras)
  })
  it('uma palavra a mais no fim da lista muda no máximo um dia', () => {
    for (const n of [10, 100, 366]) {
      const [antes, depois] = [ordemDosDias(n), ordemDosDias(n + 1)]
      expect(antes.filter((x, i) => x !== depois[i]).length, String(n)).toBeLessThanOrEqual(1)
    }
    const [antes, depois] = [ordemDosDias(300), ordemDosDias(340)]
    expect(antes.filter((x, i) => x !== depois[i]).length).toBeLessThanOrEqual(40)
  })
  it('é a mesma a qualquer hora do dia, e funciona com o relógio atrasado', () => {
    expect(palavraDeHoje(new Date('2026-12-22T23:59:00')).palavra).toBe(palavraDeHoje(new Date('2026-12-22T00:01:00')).palavra)
    expect(palavraDeHoje(new Date('2001-01-01T12:00:00')).palavra).toBeTruthy()
  })
})

describe('palavras aceitas', () => {
  it('só letras de A a Z, 5 em cada, em ordem e sem repetir', () => {
    expect(aceitas.filter((x) => !/^[A-Z]{5}$/.test(x))).toEqual([])
    expect(aceitas).toEqual([...new Set(aceitas)].sort())
  })
  it('todas as da lista do jogo valem', () => {
    expect(PALAVRAS.filter((x) => !conhecida(naGrade(x.palavra)) || naGrade(x.palavra).length !== LETRAS)).toEqual([])
  })
  it('todas as de 5 letras da Bíblia do app valem', () => {
    const { versao } = JSON.parse(readFileSync('src/conteudo/blivre.json', 'utf8')) as Traducao
    for (const l of ['GEN', 'PSA', 'JHN']) {
      const arquivo = `public/biblia/blivre/${versao}/${l}.json`
      expect(existsSync(arquivo)).toBe(true)
      const livro = JSON.parse(readFileSync(arquivo, 'utf8')) as Livro
      const palavras = livro.capitulos.flatMap((c) => c.versos.flatMap((v) => deCincoLetras(textoDe(v))))
      expect(palavras.length).toBeGreaterThan(500)
      expect(palavras.filter((x) => !conhecida(x))).toEqual([])
    }
  })
  it('o texto da fonte entra sem cabeçalho, nota nem marcador', () => {
    const usfm = '\\id GEN Texto\n\\h Livro\n\\c 1\n\\v 1 No \\nd Senhor\\nd* havia\\f + \\fr 1:1 \\ft outra coisa\\f* festa, chamá-lo e disse-lhe; \\add ação\\add*.'
    expect(deCincoLetras(textoCorrido(usfm))).toEqual(['HAVIA', 'FESTA', 'DISSE'])
  })
})

const joga = (r: Rodada, ...l: string[]) => l.reduce((a, t) => tentar([...t].reduce(escrever, a)) as Rodada, r)
const nova = (palavra = 'graça'): Rodada => ({ modo: 'dia', em: HOJE.getTime(), palavra, ref: 'PRO.3.4', tentativas: [], letras: '', vista: false })

describe('uma partida', () => {
  it('escreve até 5 letras e apaga', () => {
    const r = [...'PEDRAS'].reduce(escrever, nova())
    expect(r.letras).toBe('PEDRA')
    expect(apagar(r).letras).toBe('PEDR')
    expect(apagar(nova())).toEqual(nova())
  })
  it('palavra curta, repetida ou desconhecida não gasta tentativa', () => {
    expect(tentar({ ...nova(), letras: 'PED' })).toMatch(/5 letras/)
    expect(tentar({ ...nova(), letras: 'XQZWK' })).toBe('Essa palavra não está na lista.')
    expect(tentar({ ...joga(nova(), 'PEDRA'), letras: 'PEDRA' })).toMatch(/já tentou/)
  })
  it('vale 40, 35, 30, 25, 20 e 15, pela tentativa; o acento não conta', () => {
    const erradas = ['PEDRA', 'MUNDO', 'TERRA', 'CASAS', 'FESTA']
    PONTOS.forEach((pontos, i) => {
      const r = joga(nova(), ...erradas.slice(0, i), 'GRACA')
      expect(descobriu(r)).toBe(true)
      expect(contas(r)).toEqual({ pontos, certas: 1, total: 1 })
    })
    expect(contas({ ...joga(nova(), 'PEDRA', 'GRACA'), modo: 'treino' })).toEqual({ pontos: 10, certas: 1, total: 1 })
  })
  it('sem descobrir nas 6, termina sem pontos', () => {
    const r = joga(nova(), 'PEDRA', 'MUNDO', 'TERRA', 'CASAS', 'FESTA', 'NOITE')
    expect(r.tentativas).toHaveLength(TENTATIVAS)
    expect(completa(r)).toBe(true)
    expect(contas(r)).toEqual({ pontos: 0, certas: 0, total: 1 })
    expect(tentar(r)).toBe(r)
    expect(escrever(r, 'A')).toBe(r)
  })
  it('a de treino não repete as vistas nem adianta a dos próximos dias', () => {
    const vistos = new Map<string, number>()
    const guardadas = doDia(PALAVRAS, diaCorrido(HOJE), 20).map((x) => x.palavra)
    const acaso = comSemente(5)
    for (let i = 0; i < 40; i++) {
      const r = outraPalavra(vistos, HOJE, acaso)
      expect(vistos.has(idDe(r.palavra))).toBe(false)
      expect(guardadas).not.toContain(r.palavra)
      vistos.set(idDe(r.palavra), i + 1)
    }
    const todas = new Map(PALAVRAS.map((x, i) => [idDe(x.palavra), i + 1]))
    expect(outraPalavra(todas, HOJE, acaso).palavra).toBeTruthy()
  })
  it('recusa o que ficou estragado, e larga a de outro dia', () => {
    const r = joga(nova(), 'PEDRA')
    expect(confere(JSON.parse(JSON.stringify(r)))).toBe(true)
    for (const ruim of [null, 'x', [], { ...r, palavra: 'gra' }, { ...r, ref: 'XXX.1.1' }, { ...r, tentativas: ['pedra'] }, { ...r, tentativas: Array(7).fill('PEDRA') }, { ...r, letras: 7 }, { ...r, em: null }, { ...r, modo: 'outro' }]) expect(confere(ruim)).toBe(false)
    const as = (h: string) => new Date(`2026-12-${h}`).getTime()
    expect(ficouParaTras({ ...r, em: as('22T23:50:00') }, new Date('2026-12-23T00:20:00'))).toBe(false)
    expect(ficouParaTras({ ...r, em: as('22T23:50:00') }, new Date('2026-12-23T08:00:00'))).toBe(true)
    expect(ficouParaTras({ ...r, em: as('22T08:00:00') }, new Date('2026-12-22T23:00:00'))).toBe(false)
  })
})

describe('o resultado para mandar', () => {
  const tentativas = ['CARRO', 'PRAGA', 'GRACA']
  const texto = textoDoResultado({ dia: '22 de dezembro', tentativas, palavra: 'GRACA', endereco: 'https://exemplo/palavra-do-dia' })
  it('mostra o caminho em quadradinhos e não conta a palavra', () => {
    const quadros = texto.split('\n').filter((l) => /^[🟨🟪⬜]+$/u.test(l))
    expect(quadros.map((l) => [...l].length)).toEqual([5, 5, 5])
    expect(quadros[2]).toBe('🟨🟨🟨🟨🟨')
    expect(texto).toContain('Descobri em 3 de 6 tentativas.')
    expect(texto).not.toMatch(/gra[cç]a|carro|praga/i)
    expect(texto).not.toMatch(/[—–·→]/)
  })
  it('quem não descobriu manda do mesmo jeito', () => {
    expect(textoDoResultado({ dia: '22 de dezembro', tentativas: Array(6).fill('CARRO'), palavra: 'GRACA', endereco: '' })).not.toContain('Descobri')
  })
})
