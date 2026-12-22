import { describe, expect, it } from 'vitest'
import { comSemente } from '@/nucleo/acaso'
import { mesa, type Par } from '@/nucleo/jogos'
import { confereMemoria, pontosDaMemoria, tempoDeLer, virar, type Memoria } from '@/nucleo/memoria'

const PARES: Par[] = ['Noé', 'Rute', 'Davi'].map((personagem, i) => ({ id: `p${i}`, personagem, acontecimento: `aconteceu ${i}`, ref: 'GEN.6.14' }))
const nova = (): Memoria => ({ cartas: mesa(PARES, 3, comSemente(4)), abertas: [], achados: [], jogadas: 0 })
const onde = (m: Memoria, par: string) => m.cartas.flatMap((c, i) => (c.par === par ? [i] : []))

describe('memória', () => {
  const [a, b] = onde(nova(), 'p0')
  const [c] = onde(nova(), 'p1')

  it('a primeira carta abre e ainda não conta jogada', () => {
    expect(virar(nova(), a)).toMatchObject({ abertas: [a], jogadas: 0 })
  })
  it('duas que combinam viram par na hora', () => {
    expect(virar(virar(nova(), a), b)).toMatchObject({ abertas: [], achados: ['p0'], jogadas: 1 })
  })
  it('duas que não combinam ficam abertas, e o próximo toque fecha as duas e abre a nova', () => {
    const m = virar(virar(nova(), a), c)
    expect(m).toMatchObject({ abertas: [a, c], achados: [], jogadas: 1 })
    expect(virar(m, b)).toMatchObject({ abertas: [b], jogadas: 1 })
  })
  it('tocar em uma das duas abertas só fecha', () => {
    const m = virar(virar(nova(), a), c)
    expect(virar(m, c)).toMatchObject({ abertas: [], jogadas: 1 })
  })
  it('tocar de novo na carta aberta ou em um par achado não muda nada', () => {
    const uma = virar(nova(), a)
    expect(virar(uma, a)).toBe(uma)
    const par = virar(uma, b)
    expect(virar(par, a)).toBe(par)
    expect(virar(par, 99)).toBe(par)
  })

  it('30 pontos até 10 jogadas, 1 a menos por jogada depois, e nunca menos de 10', () => {
    expect([6, 10, 11, 14, 29, 30, 31, 80].map(pontosDaMemoria)).toEqual([30, 30, 29, 26, 11, 10, 10, 10])
  })
  it('texto comprido fica aberto por mais tempo', () => {
    expect(tempoDeLer('Noé')).toBe(1400)
    expect(tempoDeLer('a'.repeat(44))).toBeGreaterThan(1900)
    expect(tempoDeLer('a'.repeat(44))).toBeLessThan(2600)
  })
})

describe('partida guardada na aba', () => {
  it('aceita a que combina com o conteúdo de agora', () => {
    const m = virar(nova(), 0)
    expect(confereMemoria(JSON.parse(JSON.stringify(m)), PARES, 3)).toBe(true)
  })
  it('recusa a de outra versão, a estragada e a vazia', () => {
    const m = nova()
    expect(confereMemoria(null, PARES, 3)).toBe(false)
    expect(confereMemoria({ cartas: 'x' }, PARES, 3)).toBe(false)
    expect(confereMemoria({ ...m, cartas: m.cartas.slice(1) }, PARES, 3)).toBe(false)
    expect(confereMemoria({ ...m, cartas: m.cartas.map((c) => ({ ...c, texto: 'mudou' })) }, PARES, 3)).toBe(false)
    expect(confereMemoria({ ...m, abertas: [40] }, PARES, 3)).toBe(false)
    expect(confereMemoria({ ...m, achados: ['quem'] }, PARES, 3)).toBe(false)
    expect(confereMemoria({ ...m, jogadas: '2' }, PARES, 3)).toBe(false)
  })
})
