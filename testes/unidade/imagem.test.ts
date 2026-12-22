import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { compor, FORMATOS, FUNDOS, limparEscolha, MAIOR, MENOR, nomeDoArquivo, pesosDoTecido, quebrar, type Formato } from '@/nucleo/imagem'

/** Cada letra ocupa meia letra de largura. Dá para fazer as contas de cabeça. */
const meia = (s: string) => s.length / 2
const medir = { texto: meia, ref: meia }
const palavras = (n: number, letras = 5) => Array.from({ length: n }, () => 'a'.repeat(letras)).join(' ')
const [quadrado, retrato, status] = FORMATOS

describe('quebra de linha', () => {
  it('não passa da largura e não perde nem troca palavra', () => {
    const texto = 'um dois três quatro cinco seis sete oito nove dez onze doze'
    const linhas = quebrar(texto, 8, meia)
    expect(linhas.join(' ')).toBe(texto)
    for (const l of linhas) expect(meia(l)).toBeLessThanOrEqual(8)
  })

  it('o que cabe em uma linha fica em uma linha', () => {
    expect(quebrar('Curto assim.', 6, meia)).toEqual(['Curto assim.'])
  })

  it('não deixa uma palavra sozinha no fim', () => {
    // Enchendo cada linha até o limite, sobraria só "fim." na segunda.
    expect(quebrar('aaa bbb ccc fim.', 5.5, meia)).toEqual(['aaa bbb', 'ccc fim.'])
    for (let n = 4; n < 60; n++) expect(quebrar(palavras(n, 4), 13, meia).at(-1), `${n} palavras`).toContain(' ')
  })

  it('equilibrar as linhas não gasta uma linha a mais', () => {
    for (let n = 2; n < 60; n++) {
      const cabem = Math.floor((13 * 2 + 1) / 5)
      expect(quebrar(palavras(n, 4), 13, meia)).toHaveLength(Math.ceil(n / cabem))
    }
  })

  it('não corta no hífen, e o travessão nunca começa uma linha', () => {
    expect(quebrar('ele deu-lhe pão', 4, meia)).toEqual(['ele', 'deu-lhe', 'pão'])
    for (let w = 3; w < 14; w++) for (const l of quebrar('aaa bbb — ccc ddd - eee fff', w, meia)) expect(l).not.toMatch(/^[—–-]/)
  })
})

describe('tamanho da letra', () => {
  const cabe = (texto: string, f: Formato, ref = 'João 3:16') => {
    const c = compor(texto, ref, f, medir)
    if (!c) return null
    for (const l of c.linhas) expect(meia(l) * c.corpo).toBeLessThanOrEqual(f.w - 2 * c.lado + 0.01)
    // Ordem de cima para baixo, sem um pedaço em cima do outro, e nada na área que o aplicativo cobre.
    expect(c.tecido).toBeGreaterThanOrEqual(f.topo)
    expect(c.tecido).toBeLessThan(c.yTexto)
    expect(c.yTexto + c.linhas.length * c.entre).toBeLessThan(c.yRef)
    expect(c.fim).toBeLessThanOrEqual(f.h - f.base)
    expect(c.linhas.join(' ')).toBe(texto)
    return c
  }

  it('versículo curto fica grande e comprido diminui, até o mínimo legível', () => {
    for (const f of FORMATOS) {
      const corpos = [2, 8, 20, 40, 70].map((n) => cabe(palavras(n), f)!.corpo)
      expect(corpos[0]).toBe(MAIOR)
      expect(corpos).toEqual([...corpos].sort((a, b) => b - a))
      expect(corpos.at(-1)).toBeLessThan(corpos[1])
      expect(corpos.at(-1)).toBeGreaterThanOrEqual(MENOR)
    }
  })

  it('palavra comprida diminui a letra, em vez de sair da imagem', () => {
    const c = cabe('a'.repeat(20), quadrado)!
    expect(c.linhas).toHaveLength(1)
    expect(c.corpo).toBeLessThan(MAIOR)
  })

  it('não cabe: devolve nulo, nunca um texto cortado. O Status leva mais que o Quadrado', () => {
    const ate = (f: Formato) => {
      let n = 1
      while (cabe(palavras(n), f)) n++
      expect(compor(palavras(n * 2), 'João 3:16', f, medir)).toBeNull()
      return n
    }
    const [q, r, s] = [quadrado, retrato, status].map(ate)
    expect(q).toBeGreaterThan(60)
    expect(r).toBeGreaterThan(q)
    expect(s).toBeGreaterThan(r)
  })

  it('referência comprida quebra em mais linhas e continua dentro', () => {
    const ref = `Cântico dos Cânticos 2:${Array.from({ length: 20 }, (_, i) => i * 2 + 1).join(', ')}`
    const c = cabe(palavras(10), quadrado, ref)!
    expect(c.ref.length).toBeGreaterThan(1)
    expect(c.ref.join(' ')).toBe(ref)
  })

  it('o texto maior deixa menos tecido, mas sempre sobra tecido', () => {
    const [a, b] = [5, 70].map((n) => cabe(palavras(n), quadrado)!.tecido)
    expect(a).toBeGreaterThan(b)
    expect(b).toBeGreaterThan(quadrado.h * 0.1)
  })
})

describe('tecido', () => {
  it('versículo de duas palavras repete as listras, e o comprido não vira risco fino', () => {
    expect(pesosDoTecido('Jesus chorou.').slice(0, 4)).toEqual([5, 7, 5, 7])
    expect(pesosDoTecido('Jesus chorou.').length).toBeGreaterThanOrEqual(12)
    expect(pesosDoTecido(palavras(20))).toHaveLength(20)
    expect(pesosDoTecido(palavras(300)).length).toBeLessThanOrEqual(60)
  })

  it('a letra tem contraste AA sobre todos os fundos', () => {
    const base = readFileSync('src/estilos/base.css', 'utf8')
    const luz = (tinta: string) => {
      const cor = new RegExp(`--${tinta}: #([0-9a-f]{6})`).exec(base)![1]
      const [r, g, b] = [0, 2, 4].map((i) => parseInt(cor.slice(i, i + 2), 16) / 255).map((x) => (x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4))
      return 0.2126 * r + 0.7152 * g + 0.0722 * b
    }
    for (const f of FUNDOS) {
      const [claro, escuro] = [luz(f.cor), luz(f.letra)].sort((a, b) => b - a)
      expect((claro + 0.05) / (escuro + 0.05), f.nome).toBeGreaterThanOrEqual(4.5)
    }
  })
})

it('nome do arquivo sem acento, espaço nem sinal', () => {
  expect(nomeDoArquivo('João 3:16')).toBe('joao-3-16.png')
  expect(nomeDoArquivo('1 Coríntios 13:4-7, 13')).toBe('1-corintios-13-4-7-13.png')
  expect(nomeDoArquivo('Êxodo 20:15')).toBe('exodo-20-15.png')
  expect(nomeDoArquivo(`Salmo 119:${Array.from({ length: 80 }, (_, i) => i * 2 + 1).join(', ')}`).length).toBeLessThanOrEqual(64)
})

it('a escolha guardada só vale se for conhecida', () => {
  const padrao = { fundo: 'rede', formato: 'quadrado' }
  expect(limparEscolha({ fundo: 'novelo', formato: 'status' })).toEqual({ fundo: 'novelo', formato: 'status' })
  expect(limparEscolha({ fundo: 'outro', formato: 'status' })).toEqual({ fundo: 'rede', formato: 'status' })
  for (const x of [null, undefined, 3, 'a', [], {}]) expect(limparEscolha(x)).toEqual(padrao)
})
