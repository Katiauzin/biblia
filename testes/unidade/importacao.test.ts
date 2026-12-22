import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { LIVROS } from '@/nucleo/livros'
import { acharVerso, numeroDe, textoDasPartes, textoDe } from '@/nucleo/texto'
import type { Livro, Parte } from '@/nucleo/tipos'
import { abrirFonte, importar, lerCorrecoes, RAIZ } from '../../scripts/importar-biblia'
import { lerUsfm, partes } from '../../scripts/usfm'

const { livros, arquivos, ficha } = importar()
const verso = (ref: string) => {
  const [l, c, v] = ref.split('.')
  return acharVerso(livros.find((x) => x.id === l)!.capitulos[Number(c) - 1], Number(v))!
}
const notas = (p: Parte[]) => p.flatMap((x) => (typeof x === 'object' && 'n' in x ? [x.n] : []))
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
    cada((ref, t) => {
      if (t.length < 5 || /\\|\bN4\b|\bRP\b|\bSBL\b|\bNA\b|\bLit\.|trad\. alt|Comparar com|\[|\]|\d/.test(t)) ruins.push(`${ref} ${t}`)
    })
    expect(ruins).toEqual([])
  })

  it('espaços no lugar certo', () => {
    const ruins: string[] = []
    cada((ref, t) => {
      if (/ {2}| [,.;:!?)”’]|[“‘(] |[,;:][a-zà-ú]|[a-zà-ú] -[a-zà-ú]/i.test(t)) ruins.push(`${ref} ${t}`)
    })
    expect(ruins).toEqual([])
  })

  it('só mexe em espaços: as letras são as mesmas do original, fora das correções', () => {
    const corrigidas = new Set(lerCorrecoes().map((c) => c.ref))
    const fonte = abrirFonte()
    const so = (s: string) => s.replace(/\s/g, '')
    const ruins: string[] = []
    for (const l of livros) {
      let c = 0
      for (const linha of fonte.get(l.id)!.split(/\r?\n/)) {
        if (linha.startsWith('\\c ')) c++
        const m = /^\\v (\d+) (.*)$/.exec(linha)
        if (!m) continue
        const ref = `${l.id}.${c}.${m[1]}`
        if (corrigidas.has(ref)) continue
        const cru = m[2].replace(/\\(f|rq) .*?\\\1\*/g, '').replace(/\\add\*?/g, '')
        if (so(cru) !== so(textoDe(verso(ref)))) ruins.push(ref)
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
  it('notas que entraram no texto voltaram para o lugar delas', () => {
    expect(textoDe(verso('ROM.5.1'))).toMatch(/^Portanto, visto que somos justificados pela fé, temos paz com Deus,/)
    expect(textoDe(verso('MAT.5.44'))).toMatch(/orai pelos que vos maltratam e vos perseguem,$/)
    expect(textoDe(verso('1CO.13.10'))).toBe('Mas quando vier o que é completo, então o que é em parte será aniquilado.')
    expect(notas(verso('1CO.13.10').p)).toEqual(['Ou: perfeito'])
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
    expect(ficha.correcoes).toHaveLength(15)
    for (const c of ficha.correcoes) expect(c.motivo.length).toBeGreaterThan(20)
  })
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
