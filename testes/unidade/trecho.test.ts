import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { TRADUCAO } from '@/dados/biblia'
import { LIVROS } from '@/nucleo/livros'
import type { Livro } from '@/nucleo/tipos'
import { codigoTrecho, compararTrechos, lerTrecho, nomeTrecho, ondeTermina, trechoDe, versosDoTrecho } from '@/nucleo/trecho'

const livro = (l: string) => JSON.parse(readFileSync(`public/biblia/blivre/${TRADUCAO.versao}/${l}.json`, 'utf8')) as Livro

describe('trecho anotado', () => {
  it.each([
    ['JHN.3', 'João 3', []],
    ['JHN.3.16', 'João 3:16', [16]],
    ['JHN.3.16-18,20', 'João 3:16-18, 20', [16, 17, 18, 20]],
    ['PSA.23', 'Salmo 23', []],
    ['1CO.13.4-7', '1 Coríntios 13:4-7', [4, 5, 6, 7]],
  ])('%s vira %s e volta', (codigo, nome, vs) => {
    const t = lerTrecho(codigo)!
    expect(t.vs).toEqual(vs)
    expect(nomeTrecho(t)).toBe(nome)
    expect(codigoTrecho(t)).toBe(codigo)
  })

  it('o mesmo trecho dá o mesmo código, em qualquer ordem de toque', () => {
    expect(codigoTrecho({ l: 'JHN', c: 3, vs: [18, 16, 17, 16, 20] })).toBe('JHN.3.16-18,20')
    expect(codigoTrecho(lerTrecho('JHN.3.17,16,18')!)).toBe('JHN.3.16-18')
  })

  it.each(['', 'JHN', 'JHN.0', 'JHN.22', 'JHN.3.0', 'JHN.3.37', 'JHN.3.18-16', 'JHN.3.16-', 'JHN.3.16,', 'XXX.1.1', 'JHN.3.16.2', 'jhn.3.16', 'JHN.3.16-99', 'JHN.3.<b>'])('recusa %s', (codigo) => {
    expect(lerTrecho(codigo)).toBeNull()
  })

  it('aceita o primeiro e o último capítulo dos 66 livros', () => {
    for (const { id } of LIVROS) for (const c of [1, TRADUCAO.livros.find((l) => l.id === id)!.versiculos.length]) expect(codigoTrecho(lerTrecho(`${id}.${c}`)!)).toBe(`${id}.${c}`)
  })

  it('bloco unido entra inteiro, e o sinal fica nele', () => {
    const cap = livro('MRK').capitulos[4]
    const bloco = cap.versos.find((x) => x.v === 18)!
    const t = trechoDe('MRK', 5, [bloco])
    expect(codigoTrecho(t)).toBe('MRK.5.18-19')
    expect(versosDoTrecho(cap, t)).toEqual([bloco])
    // anotação antiga, só no segundo número do bloco
    expect(ondeTermina(cap, lerTrecho('MRK.5.19')!)).toBe(18)
    expect(ondeTermina(cap, lerTrecho('MRK.5.17-19')!)).toBe(18)
    expect(ondeTermina(cap, lerTrecho('MRK.5')!)).toBeUndefined()
  })

  it('segue a ordem da Bíblia, com o capítulo antes dos versículos', () => {
    const certo = ['GEN.1', 'GEN.1.1', 'GEN.1.1-3', 'GEN.1.2', 'GEN.10.1', 'PSA.2.1', 'JHN.3', 'JHN.3.16', 'REV.22.21']
    const mexido = [...certo].reverse()
    expect(mexido.sort((a, b) => compararTrechos(lerTrecho(a)!, lerTrecho(b)!))).toEqual(certo)
  })
})
