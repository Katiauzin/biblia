import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import PASSAGENS from '../../conteudo/passagens.json'
import { TRADUCAO } from '@/dados/biblia'
import { limpar } from '@/nucleo/busca'
import { acharPassagens } from '@/nucleo/passagens'
import { textoDe } from '@/nucleo/texto'
import type { Livro } from '@/nucleo/tipos'
import { lerTrecho, versosDoTrecho } from '@/nucleo/trecho'

const nomes = (t: string) => acharPassagens(t).map((p) => p.nome)

describe('passagens conhecidas', () => {
  it.each(PASSAGENS.flatMap(({ nome, onde }) => onde.map((o) => [nome, o.ref, o.traz] as const)))('%s: %s existe e fala disso', (_, ref, traz) => {
    const t = lerTrecho(ref)
    expect(t).not.toBeNull()
    const { capitulos } = JSON.parse(readFileSync(`public/biblia/blivre/${TRADUCAO.versao}/${t!.l}.json`, 'utf8')) as Livro
    const cap = capitulos[t!.c - 1]
    const texto = limpar((t!.vs.length ? versosDoTrecho(cap, t!) : cap.versos).map(textoDe).join(' '))
    expect(traz.length).toBeGreaterThan(0)
    expect(traz.filter((w) => !texto.includes(limpar(w)))).toEqual([])
  })

  it('cada uma é achada pelos nomes que tem, e em primeiro lugar', () => {
    for (const { nome, outros = [] } of PASSAGENS as { nome: string; outros?: string[] }[]) for (const t of [nome, ...outros]) expect(nomes(t)[0], t).toBe(nome)
    expect(new Set(PASSAGENS.map((p) => p.nome)).size).toBe(PASSAGENS.length)
  })

  it.each([
    ['filho pródigo', 'O filho pródigo'],
    ['FILHO PRODIGO', 'O filho pródigo'],
    ['a parábola do filho pródigo', 'O filho pródigo'],
    ['"filho pródigo"', 'O filho pródigo'],
    ['prodigo', 'O filho pródigo'],
    ['filho prod', 'O filho pródigo'],
    ['samaritano bom', 'O bom samaritano'],
    ['sermão da montanha', 'O sermão da montanha'],
    ['sermao do monte', 'O sermão da montanha'],
    ['10 mandamentos', 'Os dez mandamentos'],
    ['os dez mandamentos', 'Os dez mandamentos'],
    ['pai nosso', 'O Pai Nosso'],
    ['pai-nosso', 'O Pai Nosso'],
    ['arca de noé', 'A arca de Noé'],
    ['davi e golias', 'Davi e Golias'],
    ['davi x golias', undefined],
    ['última ceia', 'A última ceia'],
    ['santa ceia', 'A última ceia'],
    ['natal', 'O nascimento de Jesus'],
    ['reis magos', 'Os reis magos'],
    ['jonas e a baleia', 'Jonas e a baleia'],
  ])('"%s" acha %s', (t, nome) => expect(nomes(t)[0]).toBe(nome))

  // palavras comuns continuam sendo só busca
  it.each(['', 'a', 'jesus', 'filho', 'davi', 'amor', 'fé', 'casa', 'mandamentos', 'de do da', 'filho de deus', 'reino dos céus', 'xilofone', '***'])('"%s" não é nome de passagem', (t) => expect(nomes(t)).toEqual([]))
})
