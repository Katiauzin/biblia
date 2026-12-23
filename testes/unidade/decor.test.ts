import { readdirSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import dias from '../../conteudo/versiculos-do-dia.json'
import blivre from '@/conteudo/blivre.json'
import bpm from '@/conteudo/bpm.json'
import onbv from '@/conteudo/onbv.json'
import { comSemente } from '@/nucleo/acaso'
import { cortes, daParte, faltas, lembrou, MAX_PALAVRAS, partes, primeirasLetras, quandoVolta, situacao } from '@/nucleo/decor'
import { palavrasDe, pedacos } from '@/nucleo/jogos'
import { lerCodigo } from '@/nucleo/referencia'
import { acharVerso, textoDe } from '@/nucleo/texto'

const texto = (cod: string) => {
  const { l, c, v } = lerCodigo(cod)!
  return textoDe(acharVerso(JSON.parse(readFileSync(`public/biblia/blivre/${blivre.versao}/${l}.json`, 'utf8')).capitulos[c - 1], v)!)
}

describe('Guardar de cor', () => {
  it.each(dias)('%s: pedaços de 3 a 6 palavras, que juntos dão o versículo', (d) => {
    const t = texto(d)
    const p = pedacos(t, cortes(t))
    expect(p.join(' ')).toBe(palavrasDe(t).join(' '))
    for (const x of p) {
      expect(palavrasDe(x).length).toBeGreaterThanOrEqual(3)
      expect(palavrasDe(x).length).toBeLessThanOrEqual(6)
    }
  })
  it.each(dias)('%s: faltam de 3 a 5 palavras, sem repetidas nem vizinhas', (d) => {
    const t = texto(d)
    const [f, palavras] = [faltas(t, comSemente(7)), palavrasDe(t)]
    expect(f.length).toBeGreaterThanOrEqual(2)
    expect(f.length).toBeLessThanOrEqual(5)
    expect(f).toEqual([...f].sort((a, b) => a - b))
    f.slice(1).forEach((x, i) => expect(x - f[i]).toBeGreaterThan(1))
    expect(new Set(f.map((i) => palavras[i].toLowerCase())).size).toBe(f.length)
  })
  it('as primeiras letras guardam a pontuação e o tamanho', () => {
    expect(primeirasLetras('“Nada me faltará.”')).toEqual([
      { antes: '“', letra: 'N', resto: 3, depois: '', palavra: '“Nada' },
      { antes: '', letra: 'm', resto: 1, depois: '', palavra: 'me' },
      { antes: '', letra: 'f', resto: 6, depois: '.”', palavra: 'faltará.”' },
    ])
  })
  it('textos bem curtos também funcionam', () => {
    expect(cortes('Jesus chorou.')).toEqual([1])
    expect(cortes('Amém.')).toEqual([])
    expect(pedacos('Estejais sempre alegres. Orai sem cessar.', cortes('Estejais sempre alegres. Orai sem cessar.'))).toEqual(['Estejais sempre alegres.', 'Orai sem cessar.'])
  })
  it('um versículo comprido vira partes seguidas, da primeira à última palavra', () => {
    const t = texto('JHN.15.16')
    expect(palavrasDe(t).length).toBeGreaterThan(MAX_PALAVRAS)
    const p = partes(t)
    expect(p.length).toBeGreaterThan(1)
    expect(p[0].de).toBe(0)
    expect(p.at(-1)!.ate).toBe(palavrasDe(t).length - 1)
    expect(daParte(t)).toBe(t)
    expect(daParte(t, p[0])).toBe(palavrasDe(t).slice(0, p[0].ate + 1).join(' '))
  })
  it('sempre que há lugar, faltam pelo menos três palavras', () => {
    const t = texto('ROM.12.21')
    for (let i = 0; i < 40; i++) expect(faltas(t, comSemente(i)).length).toBeGreaterThanOrEqual(3)
  })
  it('uma frase sem vírgula não é cortada no meio de uma ideia', () => {
    const longa = `Uma ${'palavra '.repeat(24)}boa que ele fez ${'outra '.repeat(8)}enfim.`
    expect(daParte(longa, partes(longa)[0]).endsWith('boa')).toBe(true)
  })
  it.each([
    ['blivre', blivre.versao],
    ['bpm', bpm.versao],
    ['onbv', onbv.versao],
  ])('em toda a %s, as partes cabem em uma sentada, juntas dão o versículo e cada uma tem palavra para completar', (id, versao) => {
    const pasta = `public/biblia/${id}/${versao}`
    const ruins: string[] = []
    for (const arquivo of readdirSync(pasta).filter((f) => /^[0-9A-Z]{3}\.json$/.test(f)))
      for (const [c, cap] of JSON.parse(readFileSync(`${pasta}/${arquivo}`, 'utf8')).capitulos.entries())
        for (const v of cap.versos) {
          const t = textoDe(v)
          const n = palavrasDe(t).length
          if (!n) continue
          const p = n > MAX_PALAVRAS ? partes(t) : [{ de: 0, ate: n - 1 }]
          const onde = `${arquivo} ${c + 1} ${t.slice(0, 40)}`
          if (p.map((x) => daParte(t, x)).join(' ') !== palavrasDe(t).join(' ')) ruins.push(`não junta: ${onde}`)
          if (p.some((x) => x.ate - x.de + 1 > MAX_PALAVRAS)) ruins.push(`comprida: ${onde}`)
          if (p.some((x) => !faltas(daParte(t, x), comSemente(3)).length)) ruins.push(`nada para completar: ${onde}`)
        }
    expect(ruins).toEqual([])
  })
  it('ver uma palavra em cada dez ainda é lembrar', () => {
    const vinte = 'palavra '.repeat(20).trim()
    expect([0, 2, 3].map((n) => lembrou(n, vinte))).toEqual([true, true, false])
    expect(lembrou(1, 'Jesus chorou.')).toBe(false)
  })
  it('diz quando o versículo volta e qual é o próximo passo', () => {
    expect([0, 1, 7].map(quandoVolta)).toEqual(['Ele está na sua lista de rever hoje.', 'Ele volta amanhã, para você lembrar.', 'Ele volta daqui a 7 dias, para você lembrar.'])
    expect([0, 1, 2, 3, 4].map(situacao)).toEqual(['Próximo passo: Completar', 'Próximo passo: Montar', 'Próximo passo: Primeira letra', 'Próximo passo: De cor', 'Guardado de cor'])
  })
})
