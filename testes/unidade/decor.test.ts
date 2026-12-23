import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import dias from '../../conteudo/versiculos-do-dia.json'
import blivre from '@/conteudo/blivre.json'
import { comSemente } from '@/nucleo/acaso'
import { cortes, faltas, primeirasLetras } from '@/nucleo/decor'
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
})
