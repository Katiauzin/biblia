import { describe, expect, it } from 'vitest'
import sugestoes from '@/conteudo/sugestoes-de-cor.json'
import { falhasDaSugestao, montarSugestoes } from '../../scripts/montar-sugestoes-de-cor'

const livro = (ref: string) => ref.split('.')[0]

describe('as sugestões do Guardar de cor', () => {
  it('são 60, sem repetir, e o arquivo é o que o script gera', () => {
    expect(sugestoes).toEqual(montarSugestoes())
    expect(new Set(sugestoes).size).toBe(60)
  })
  it.each(sugestoes)('%s é curto, já está no app, se entende sozinho e não é trecho bloqueado', (ref) => expect(falhasDaSugestao(ref)).toEqual([]))
  it('vêm de muitos livros, e nenhum toma conta', () => {
    const vezes = Map.groupBy(sugestoes, livro)
    expect(vezes.size).toBeGreaterThanOrEqual(25)
    for (const l of vezes.values()) expect(l.length).toBeLessThanOrEqual(12)
  })
  it('seis seguidas nunca cansam: no máximo duas do mesmo livro, e nunca uma atrás da outra', () => {
    sugestoes.forEach((ref, i) => {
      expect(livro(ref), ref).not.toBe(livro(sugestoes[i + 1] ?? ''))
      for (const l of Map.groupBy(sugestoes.slice(i, i + 6), livro).values()) expect(l.length, `a partir de ${ref}`).toBeLessThanOrEqual(2)
    })
  })
  it('a regra pega o que não pode', () => {
    expect(falhasDaSugestao('JHN.3.99').join()).toContain('referência não existe')
    expect(falhasDaSugestao('JHN.3.16')).toContain('tem mais de 20 palavras')
    expect(falhasDaSugestao('JHN.8.36')).toContain('começa no meio da conversa')
    expect(falhasDaSugestao('EPH.4.26')).toContain('não termina a frase')
    expect(falhasDaSugestao('JHN.8.7').join()).toContain('bloqueado')
    expect(falhasDaSugestao('GEN.1.7')).toContain('o app ainda não usa este versículo')
  })
})
