import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { LIVROS } from '@/nucleo/livros'
import { acharVerso, numeroDe, textoDasPartes, textoDe } from '@/nucleo/texto'
import type { Livro, Parte } from '@/nucleo/tipos'
import bloqueios from '../../conteudo/bloqueios.json'
import { abrirFonte, importar, lerCorrecoes, lerDigitacao, RAIZ } from '../../scripts/importar-biblia'
import { lerUsfm, partes } from '../../scripts/usfm'

const { livros, arquivos, ficha } = importar()
const consertados = new Set(lerDigitacao().map((d) => d.ref))
const verso = (ref: string) => {
  const [l, c, v] = ref.split('.')
  return acharVerso(livros.find((x) => x.id === l)!.capitulos[Number(c) - 1], Number(v))!
}
const notas = (p: Parte[]) => p.flatMap((x) => (typeof x === 'object' && 'n' in x ? [x.n] : []))
const observacao = (p: Parte[]) => p.flatMap((x) => (typeof x === 'object' && 'o' in x ? [x.o] : []))
const palavras = (s: string): string[] => s.match(/\p{L}+/gu) ?? []
const bloqueado = (ref: string) => {
  const [l, c, v] = ref.split('.')
  return bloqueios.some((b) => {
    const [bl, bc, bv] = b.ref.split('.')
    return bl === l && bc === c && Number(v) >= Number(bv) && Number(v) <= (b.ate ?? Number(bv))
  })
}
const cada = (f: (ref: string, texto: string, p: Parte[]) => void) => {
  for (const l of livros) l.capitulos.forEach((c, i) => c.versos.forEach((v) => f(`${l.id}.${i + 1}.${v.v}`, textoDe(v), v.p)))
}

describe('texto importado', () => {
  it('tem os 66 livros, na ordem, com 1.189 capítulos e 31.101 versículos marcados', () => {
    expect(livros.map((l) => l.id)).toEqual(LIVROS.map((l) => l.id))
    expect(livros.reduce((a, l) => a + l.capitulos.length, 0)).toBe(1189)
    let n = 0
    cada(() => n++)
    expect(n).toBe(31101)
  })

  it('o que está no projeto é o que o importador gera', () => {
    const pasta = join(RAIZ, 'public/biblia/blivre')
    expect(readdirSync(pasta)).toEqual([ficha.versao])
    for (const [id, json] of arquivos) expect(readFileSync(join(pasta, ficha.versao, `${id}.json`), 'utf8') === json, id).toBe(true)
    expect(JSON.parse(readFileSync(join(RAIZ, 'src/conteudo/blivre.json'), 'utf8'))).toEqual(JSON.parse(JSON.stringify(ficha)))
  })

  it('nenhum versículo vazio, com marcador ou com sobra de nota', () => {
    const ruins: string[] = []
    cada((ref, t, p) => {
      if (t.length < 5 || /\\|\bN4\b|\bRP\b|\bSBL\b|\bNA\b|\bLit\.|trad\. alt|Comparar com|no início do versículo|[[\]{}]|\d/.test(t) || p.some((x) => typeof x === 'object' && 'a' in x && /^ou:/i.test(x.a))) ruins.push(`${ref} ${t}`)
    })
    expect(ruins).toEqual([])
  })

  // Em Mateus 27:35 e Lucas 9:56 o fim da nota aparecia de novo depois dela; em outros quatro, só o parêntese.
  it('nenhum pedaço de nota logo depois da nota', () => {
    const ruins: string[] = []
    cada((ref, _, p) => {
      p.forEach((x, i) => {
        const depois = p[i + 1]
        if (typeof x !== 'object' || !('n' in x) || typeof depois !== 'string') return
        const seguinte = palavras(depois).slice(0, 4).join(' ')
        const antes = textoDasPartes(p.slice(0, i))
        const repete = palavras(depois).length > 3 && [antes, x.n].every((s) => palavras(s).join(' ').includes(seguinte))
        if (repete || /^\s*[)\]”’]/.test(depois)) ruins.push(`${ref} ${depois}`)
      })
    })
    expect(ruins).toEqual([])
  })

  it('espaços no lugar certo', () => {
    const ruins: string[] = []
    cada((ref, t) => {
      if (/ {2}| [,.;:!?)”’]|[“‘(] |[,;:.!?][a-zà-ú(]|[a-zà-ú] -[a-zà-ú]|[a-zà-ú]- [a-zà-ú]/i.test(t)) ruins.push(`${ref} ${t}`)
    })
    expect(ruins).toEqual([])
  })

  it('só mexe em espaços: as letras são as mesmas do original, fora das correções e dos consertos de digitação', () => {
    const corrigidas = new Set(lerCorrecoes().map((c) => c.ref))
    const fonte = abrirFonte()
    const so = (s: string) => s.replace(/\s/g, '')
    const ruins: string[] = []
    const { livros } = importar(fonte, undefined, [])
    for (const l of livros) {
      let c = 0
      for (const linha of fonte.get(l.id)!.split(/\r?\n/)) {
        if (linha.startsWith('\\c ')) c++
        const m = /^\\v (\d+) (.*)$/.exec(linha)
        if (!m) continue
        const ref = `${l.id}.${c}.${m[1]}`
        if (corrigidas.has(ref)) continue
        const cru = m[2].replace(/\\(f|rq) .*?\\\1\*/g, '').replace(/\\add\*?/g, '')
        const { p } = acharVerso(l.capitulos[c - 1], Number(m[1]))!
        if (so(cru) !== so(textoDasPartes(p) + observacao(p).join(''))) ruins.push(ref)
      }
    }
    expect(ruins).toEqual([])
  })
})

describe('correções', () => {
  it.each(['MRK.12.36', 'LUK.7.28', 'LUK.14.4', 'LUK.14.5', 'LUK.21.1', 'ACT.2.38', 'COL.2.2', 'ACT.28.29'])('%s vem da revisão anterior, com nota', (ref) => {
    const v = verso(ref)
    expect(v.aviso).toBe('revisao')
    expect(textoDe(v)).toMatch(/[.?]$/)
    expect(notas(v.p).at(-1)).toMatch(/Texto da revisão anterior da Bíblia Livre\.$/)
  })
  it.each(['DEU.5.14', '1KI.12.32', '2CH.28.9'])('%s fica como está, com aviso', (ref) => {
    const v = verso(ref)
    expect(v.aviso).toBe('cortado')
    expect(notas(v.p).at(-1)).toMatch(/está cortado/)
  })
  it.each([
    ['DEU.28.26', 'E o teu será por alimento', 'E o teu corpo morto será por alimento'],
    ['JOS.5.6', 'a seus pais que não as daria, terra', 'a seus pais que nos daria, terra'],
    ['1SA.27.9', 'Davi aquela terra', 'Davi atacava aquela terra'],
    ['1KI.7.2', 'cinco côvados de comprimento', 'cem côvados de comprimento'],
    ['PSA.4.3', 'separou para o fiel', 'separou para si o fiel'],
    ['PSA.143.7', 'não escondas de mim', 'não escondas tua face de mim'],
    ['JER.14.10', 'e detiveram seus pés', 'e não detiveram seus pés'],
    ['JER.52.11', 'Mas Zedequias porém cegou os olhos', 'Mas a Zedequias cegou os olhos'],
    ['JHN.14.8', 'mostra-nos ao Pai', 'mostra-nos o Pai'],
  ])('%s: troca só as palavras que mudavam o sentido, com nota', (ref, de, para) => {
    const c = ficha.correcoes.find((c) => c.ref === ref)!
    expect(c.tipo).toBe('sentido')
    expect(c.antes.split(de)).toHaveLength(2)
    expect(c.depois).toBe(c.antes.replace(de, para))
    expect(textoDe(verso(ref))).toContain(para)
    expect(verso(ref).aviso).toBeUndefined()
    expect(notas(verso(ref).p)).toEqual([expect.stringMatching(/^No arquivo original desta edição, (está|faltam?) .*“.+”\.$/)])
  })
  it('notas que entraram no texto voltaram para o lugar delas', () => {
    expect(textoDe(verso('ROM.5.1'))).toMatch(/^Portanto, visto que somos justificados pela fé, temos paz com Deus,/)
    expect(textoDe(verso('MAT.5.44'))).toMatch(/orai pelos que vos maltratam e vos perseguem,$/)
    expect(textoDe(verso('1CO.13.10'))).toBe('Mas quando vier o que é completo, então o que é em parte será aniquilado.')
    expect(notas(verso('1CO.13.10').p)).toEqual(['Ou: perfeito'])
    expect(textoDe(verso('1TI.5.17'))).toMatch(/^Os presbíteros que lideram bem /)
    expect(notas(verso('1TI.5.17').p)).toEqual(['Ou: anciãos'])
    expect(textoDe(verso('LUK.9.56'))).toMatch(/mas sim para salvá-las\. E foram para outra aldeia\.$/)
    expect(notas(verso('LUK.9.56').p)[0]).toMatch(/salvá-las\.” no início do versículo$/)
    expect(textoDe(verso('MAT.27.35')).match(/lançaram sortes/g)).toHaveLength(1)
    expect(verso('MAT.27.35').p.at(-1)).toEqual({ r: 'Salmos 22:18' })
  })
  it.each(['JER.17.5', 'JER.17.23', 'LAM.1.19', 'EZK.22.10'])('%s: o parêntese voltou para a nota', (ref) => {
    expect(textoDe(verso(ref))).not.toContain(')')
    expect(notas(verso(ref).p)[0]).toMatch(/\([^()]+\)$/)
  })
  it('o versículo corrigido fica fora de quiz, jogos e versículo do dia', () => {
    expect(lerCorrecoes().filter((c) => !bloqueado(c.ref)).map((c) => c.ref)).toEqual([])
  })
  it('Marcos 5:19 abre no bloco 18-19', () => {
    expect(verso('MRK.5.19')).toBe(verso('MRK.5.18'))
    expect(numeroDe(verso('MRK.5.19'))).toBe('18-19')
    expect(ficha.livros.find((l) => l.id === 'MRK')!.versiculos[4]).toBe(43)
  })
  it('para se a fonte mudar ou se sobrar correção', () => {
    const c = lerCorrecoes()
    expect(() => importar(undefined, [{ ...c[0], de: 'outro texto' }, ...c.slice(1)])).toThrow(/não bate/)
    expect(() => importar(undefined, [...c, { ...c[0], ref: 'GEN.1.999' }])).toThrow(/sem versículo/)
  })
  it('a lista publicada mostra antes e depois', () => {
    expect(ficha.correcoes).toHaveLength(33)
    for (const c of ficha.correcoes) expect(c.motivo.length).toBeGreaterThan(20)
  })
})

describe('erros de digitação do original', () => {
  const sem = importar(undefined, undefined, []).livros
  const textos = (ls: Livro[]) => new Map(ls.flatMap((l) => l.capitulos.flatMap((c, i) => c.versos.map((v) => [`${l.id}.${i + 1}.${v.v}`, textoDe(v)] as const))))
  it('só os versículos da lista mudam', () => {
    const [antes, depois] = [textos(sem), textos(livros)]
    expect([...antes].filter(([ref, t]) => depois.get(ref) !== t).map(([ref]) => ref).sort()).toEqual([...consertados].sort())
  })
  it('cada conserto é curto e nunca troca o versículo', () => {
    for (const { ref, de, para } of lerDigitacao()) {
      expect(Math.abs(palavras(de).length - palavras(para).length), ref).toBeLessThanOrEqual(4)
      expect(de.length, ref).toBeLessThanOrEqual(80)
    }
  })
  it('troca só o pedaço, mesmo em palavra acrescentada, e para se ele não aparecer uma vez só', () => {
    const um = (de: string, para: string) => importar(undefined, undefined, [{ ref: 'GEN.1.1', de, para }]).livros[0].capitulos[0].versos[0]
    const original = textoDe(sem[0].capitulos[0].versos[0])
    const palavra = palavras(original)[0]!
    expect(textoDe(um(palavra, 'XX'))).toBe(original.replace(palavra, 'XX'))
    expect(() => um('não está aqui', 'x')).toThrow(/uma vez só/)
    expect(() => um('e', 'x')).toThrow(/uma vez só/)
    expect(() => importar(undefined, undefined, [{ ref: 'GEN.1.999', de: 'a', para: 'b' }])).toThrow(/sem versículo/)
  })
})

describe('observação no fim das cartas', () => {
  const cartas = bloqueios.filter((b) => b.motivo.includes('observação sobre a carta')).map((b) => b.ref)
  it('está nas 14 cartas da lista de bloqueios, e só nelas', () => {
    const achadas: string[] = []
    cada((ref, _, p) => observacao(p).length && achadas.push(ref))
    expect(achadas).toEqual(cartas)
    expect(cartas).toHaveLength(14)
  })
  it.each(cartas)('%s: aparece na leitura, mas não é do versículo', (ref) => {
    const { p } = verso(ref)
    expect(observacao(p)).toHaveLength(1)
    expect(observacao(p)[0]).toMatch(/escrita (de|da|em) /i)
    expect(textoDe(verso(ref))).not.toMatch(/escrita|enviada/i)
    expect(textoDe(verso(ref))).toMatch(/[.!]$/)
  })
  it('para se a observação sumir do original', () => {
    const fonte = abrirFonte()
    fonte.set('2CO', fonte.get('2CO')!.replace(/\\add A Segunda Carta[^\\]*\\add\*/, ''))
    expect(() => importar(fonte)).toThrow(/2CO\.13\.14.*observação/)
  })
})

describe('trechos que não estão em todos os manuscritos', () => {
  /** Quantas palavras do versículo a nota diz que faltam em parte dos manuscritos. */
  const faltam = (texto: string, p: Parte[]) =>
    notas(p).reduce((soma, n) => {
      if (/não contém (todo )?o versículo/.test(n)) return soma + palavras(texto).length
      for (const [, q] of n.matchAll(/não cont[éê]m:? “([^”]+)”/g)) {
        const [de, ate] = q.replace(/[[\]]/g, '').split(' (...) ')
        soma += palavras(ate ? texto.slice(texto.indexOf(de)) : de).length
      }
      return soma
    }, 0)
  it('todo versículo com metade ou mais nessa situação está na lista de bloqueios', () => {
    const livres: string[] = []
    cada((ref, t, p) => {
      if (faltam(t, p) * 2 >= palavras(t).length && !bloqueado(ref)) livres.push(ref)
    })
    expect(livres).toEqual([])
  })
  it.each(['ACT.15.34', 'LUK.9.55', 'LUK.9.56', 'LUK.20.30'])('%s está na lista', (ref) => expect(bloqueado(ref)).toBe(true))
})

describe('leitor de USFM', () => {
  const cab = '\\id GEN\n\\h Gênesis\n'
  it('separa texto, acréscimo, nota e citação', () => {
    expect(partes('disse -lhes : \\add Ele \\add* veio \\f + \\fr 1:1 \\fk veio \\ft lit. foi \\f* , sim. \\rq Isaías 7:14 \\rq*', 'x')).toEqual([
      'disse-lhes: ',
      { a: 'Ele' },
      ' veio',
      { n: 'lit. foi', k: 'veio' },
      ', sim.',
      { r: 'Isaías 7:14' },
    ])
    expect(textoDasPartes(partes('retê \\add -la \\add* ; eu “ vou ”', 'x'))).toBe('retê-la; eu “vou”')
    expect(textoDasPartes(partes('Vem!E vai.(Fim) ao meio- dia, vendo- \\add o \\add* , diz - e fica', 'x'))).toBe('Vem! E vai. (Fim) ao meio-dia, vendo-o, diz - e fica')
  })
  it.each([
    ['marcador novo', cab + '\\c 1\n\\q1 texto'],
    ['capítulo fora de ordem', cab + '\\c 2\n\\v 1 a'],
    ['versículo faltando', cab + '\\c 1\n\\p\n\\v 1 a\n\\v 3 b'],
    ['nota aberta', cab + '\\c 1\n\\v 1 a \\f + \\fr 1:1 \\ft b'],
    ['texto solto', cab + '\\c 1\ntexto'],
  ])('para com %s', (_, t) => expect(() => lerUsfm(t)).toThrow())
})

it('todo arquivo do livro abre como JSON com o id certo', () => {
  for (const { id } of LIVROS) {
    const f = join(RAIZ, 'public/biblia/blivre', ficha.versao, `${id}.json`)
    expect(existsSync(f)).toBe(true)
    expect((JSON.parse(readFileSync(f, 'utf8')) as Livro).id).toBe(id)
  }
})
