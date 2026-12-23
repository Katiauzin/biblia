import { describe, expect, it } from 'vitest'
import perguntas from '../../conteudo/perguntas-abertas.json'
import dias from '../../conteudo/versiculos-do-dia.json'
import { falhasDaPassagem, falhasDeQuem } from '../../scripts/conferir-fio'
import { PASSAGENS } from '@/dados/fioDoDia'
import { diaCorrido } from '@/nucleo/calendario'
import { fioDoDia, fioQueFica, parteEscolhida, type Fio, type Passagem } from '@/nucleo/fio'

const LISTA: Passagem[] = [
  { ref: 'PSA.23.4', trecho: 'PSA.23.1-6', tipo: 'oracao', quem: 'Salmo de Davi' },
  { ref: 'LUK.16.10', trecho: 'LUK.16.10-13', tipo: 'ensino', quem: 'Jesus ensina os discípulos' },
  { ref: 'PSA.4.8', trecho: 'PSA.4.4-8', tipo: 'oracao', quem: 'Salmo de Davi' },
]
const dia = (n: number) => new Date(2026, 11, 20 + n)
const fio = (x: Partial<Fio>): Fio => ({ dia: 1, ref: 'PSA.23.4', passo: 'ler', em: 1, ...x })

describe('o Fio do dia', () => {
  it('é o mesmo o dia inteiro, e a pergunta combina com o tipo da passagem', () => {
    const manha = fioDoDia(new Date(2026, 11, 23, 6), LISTA, perguntas)
    expect(fioDoDia(new Date(2026, 11, 23, 23, 59), LISTA, perguntas)).toEqual(manha)
    expect(manha.dia).toBe(diaCorrido(new Date(2026, 11, 23)))
    expect([...perguntas[manha.tipo], ...perguntas.qualquer]).toContain(manha.pergunta)
  })
  it('na volta seguinte da lista, a mesma passagem vem com outra pergunta', () => {
    const [a, b] = [fioDoDia(dia(0), LISTA, perguntas), fioDoDia(dia(LISTA.length), LISTA, perguntas)]
    expect(b.ref).toBe(a.ref)
    expect(b.pergunta).not.toBe(a.pergunta)
  })
  it('as perguntas são abertas, curtas e não se repetem', () => {
    const todas = Object.values(perguntas).flat()
    expect(new Set(todas).size).toBe(todas.length)
    for (const p of todas) {
      expect(p).toMatch(/\?$/)
      expect(p.length).toBeLessThanOrEqual(60)
    }
  })
  // A pessoa vê uma por dia: "O que ela pede?" sem a de antes não diz de quem fala.
  it('cada pergunta vale sozinha: diz de que fala e não aponta para outra', () => {
    for (const p of Object.values(perguntas).flat()) {
      expect(p).toMatch(/\b(aqui|trecho)\b/)
      expect(p).not.toMatch(/\b(ela|ele|dela|dele|nela|nele)s?\b|\b(d|n)?(isso|isto|esse|essa)\b/i)
    }
  })
  it('a parte escolhida perde a pontuação solta das pontas; sem escolha, fica o versículo', () => {
    const texto = 'O SENHOR é meu pastor, “nada me faltará.”'
    expect(parteEscolhida(texto, { de: 3, ate: 4 })).toBe('meu pastor')
    expect(parteEscolhida(texto, { de: 5, ate: 7 })).toBe('nada me faltará.')
    expect(parteEscolhida(texto, {})).toBe(texto)
    // A escolha feita em outra versão, mais longa, não corta o texto no lugar errado.
    expect(parteEscolhida(texto, { de: 3, ate: 40 })).toBe(texto)
  })
  it('aspas que ficariam sem par na parte escolhida também saem', () => {
    const texto = 'E disse: “Tenham bom ânimo, porque eu venci o mundo”.'
    expect(parteEscolhida(texto, { de: 5, ate: 9 })).toBe('porque eu venci o mundo.')
    expect(parteEscolhida(texto, { de: 2, ate: 9 })).toBe('Tenham bom ânimo, porque eu venci o mundo.')
    expect(parteEscolhida(texto, { de: 0, ate: 4 })).toBe('E disse: Tenham bom ânimo')
    expect(parteEscolhida(texto, { de: 0, ate: 9 })).toBe(texto)
  })
  it('entre dois aparelhos, vale o que foi mais longe; no mesmo passo, o mais recente', () => {
    expect(fioQueFica(fio({ passo: 'pronto', em: 1 }), fio({ passo: 'pensar', em: 9 })).passo).toBe('pronto')
    expect(fioQueFica(fio({ passo: 'pensar', em: 1 }), fio({ passo: 'orar', em: 0 })).passo).toBe('orar')
    expect(fioQueFica(fio({ de: 1, ate: 2, em: 1 }), fio({ de: 3, ate: 4, em: 9 }))).toMatchObject({ de: 3 })
  })
})

describe('as 90 passagens', () => {
  it('são as dos versículos do dia, na mesma ordem', () => expect(PASSAGENS.map((p) => p.ref)).toEqual(dias))
  it.each(PASSAGENS.map((p) => [p.trecho, p] as const))('%s contém o versículo, começa e termina em frase inteira e não toca em trecho bloqueado', (_, p) => expect(falhasDaPassagem(p).erros).toEqual([]))
  it('a regra pega o que não pode', () => {
    const erros = (ref: string, trecho: string) => falhasDaPassagem({ ref, trecho, tipo: 'ensino', quem: 'Um trecho para ler' }).erros
    expect(erros('JHN.3.16', 'JHN.4.1-6')).toContain('fora do capítulo do versículo')
    expect(erros('JHN.3.16', 'JHN.3.16-17')).toContain('tem menos de 3 ou mais de 12 versículos')
    expect(erros('JHN.8.9', 'JHN.8.7-11')).toContain('toca em trecho bloqueado')
    expect(erros('PSA.4.8', 'PSA.4.1-8')).toEqual([])
    // O versículo do dia está fora do bloqueio, mas a leitura entra nele: por um versículo só, ou pela ponta de um trecho maior.
    expect(erros('MRK.7.15', 'MRK.7.14-16')).toContain('toca em trecho bloqueado')
    expect(erros('JHN.5.6', 'JHN.5.4-9')).toContain('toca em trecho bloqueado')
    expect(erros('JHN.5.6', 'JHN.5.5-9')).not.toContain('toca em trecho bloqueado')
    expect(erros('PHP.1.6', 'PHP.1.5-7')).toContain('começa no meio de uma frase')
    expect(erros('PHP.1.6', 'PHP.1.4-6')).toEqual([])
    expect(erros('ISA.55.10', 'ISA.55.8-10')).toContain('o último versículo não termina a frase')
  })
  it.each(PASSAGENS.map((p) => [p.trecho, p] as const))('%s diz em uma linha quem fala, só com nomes que o livro traz', (_, p) => expect(falhasDeQuem(p)).toEqual([]))
  it('a regra de quem fala pega o que não pode', () => {
    const erros = (trecho: string, quem?: string) => falhasDeQuem({ trecho, quem: quem as string })
    expect(erros('JHN.3.14-17')).toEqual(['não diz quem fala'])
    expect(erros('JHN.3.14-17', 'Jesus conversa com Nicodemos')).toEqual([])
    expect(erros('JHN.3.14-17', 'Jesus conversa com Nicodemos.')).toContain('termina com ponto')
    expect(erros('JHN.3.14-17', 'Jesus conversa com Nicodemos, um chefe dos judeus que veio de noite')).toContain('tem mais de 60 letras')
    expect(erros('JHN.3.14-17', 'Jesus fala — de noite')).toContain('tem travessão ou ponto no meio')
    // Hebreus não diz quem escreveu. Nos Salmos, o nome tem que estar naquele salmo ou no título dele.
    expect(erros('HEB.13.1-6', 'Paulo escreve aos hebreus')).toEqual(['o texto não traz o nome Paulo'])
    expect(erros('PSA.23.1-6', 'Salmo de Davi')).toEqual([])
    expect(erros('PSA.146.5-10', 'Salmo de Davi')).toEqual(['o texto não traz o nome Davi'])
  })
})
