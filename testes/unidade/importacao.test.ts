import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { LIVROS } from '@/nucleo/livros'
import { totalVersiculos } from '@/nucleo/referencia'
import { acharVerso, observacaoDe, textoDasPartes, textoDe } from '@/nucleo/texto'
import type { AjusteDaVersao, Livro, Parte } from '@/nucleo/tipos'
import { BASE, IDS_VERSOES, type IdVersao } from '@/nucleo/versoes'
import bloqueios from '../../conteudo/bloqueios.json'
import { abrirFonte, fichaDaBase, fichaExtra, IDS, importar, lerAjustes, NUMERACAO, RAIZ, sha } from '../../scripts/importar-biblia'
import { lerUsfm, partes } from '../../scripts/usfm'

const feitas = new Map(IDS.map((id) => [id, importar(id)]))
const capitulo = (id: IdVersao, l: string, c: string | number) => feitas.get(id)!.livros.find((x) => x.id === l)!.capitulos[Number(c) - 1]
const verso = (id: IdVersao, ref: string) => {
  const [l, c, v] = ref.split('.')
  return acharVerso(capitulo(id, l, c), Number(v))!
}
const cada = (id: IdVersao, f: (ref: string, p: Parte[]) => void) => {
  for (const l of feitas.get(id)!.livros) l.capitulos.forEach((c, i) => c.versos.forEach((v) => f(`${l.id}.${i + 1}.${v.v}`, v.p)))
}
const de = (chave: 'n' | 'r' | 's' | 'o', p: Parte[]) => p.flatMap((x) => (typeof x === 'object' && chave in x ? [(x as Record<string, string>)[chave]] : []))
const letras = (s: string) => s.replace(/\s/g, '')
const palavras = (s: string): string[] => s.match(/[\p{L}\p{M}\p{N}]+/gu) ?? []
/** O que um programa deixou no fim do versículo: um sinal ou um recado dele. */
const SOBRA = /```\w*\s*$|Aqui está a tradução [^“”]*USFM[^“”]*:\s*$/

/**
 * Lê o arquivo original de outro jeito, sem usar nada do importador: corta nos `\v` e tira os marcadores.
 * Devolve, de cada versículo do arquivo, o texto, as notas e as citações.
 */
function lerOriginal(bruto: string) {
  const saida = new Map<string, { texto: string; notas: string[]; citacoes: string[] }>()
  const semMarcas = (s: string) => s.replace(/\\\+?qs\*?/g, ' ').replace(/\\\+?[a-z]+\d?(?:\*| |$)/g, '')
  bruto
    .split(/^\\c /m)
    .slice(1)
    .forEach((cap) => {
      const c = Number.parseInt(cap, 10)
      for (const trecho of cap.split(/^\\v /m).slice(1)) {
        const v = Number.parseInt(trecho, 10)
        const linhas = trecho.replace(/^\d+/, '').split(/\r?\n/)
        const corpo = linhas.filter((l) => !/^\\(?:sp|qa|s1|ms1|cl|d) /.test(l)).join('\n')
        const notas = [...corpo.matchAll(/\\f (.*?)\\f\*/g)].map((m) => semMarcas(m[1].replace(/^\+ \\fr \S+ /, '')))
        const citacoes = [...corpo.matchAll(/\\x (.*?)\\x\*/g)].map((m) => semMarcas(m[1].replace(/^\+ \\xo \S+ /, '')))
        const texto = corpo.replace(/\\f .*?\\f\*/g, '').replace(/\\x .*?\\x\*/g, '')
        saida.set(`${c}.${v}`, { texto: texto.split('\n').map(semMarcas).join(' '), notas, citacoes })
      }
    })
  return saida
}

/** Quem fala, a letra hebraica, o título de um salmo ou de uma parte: o que a fonte escreve fora dos versículos. */
function lerRotulos(bruto: string) {
  let c = 0
  return bruto.split(/\r?\n/).flatMap((linha) => {
    if (linha.startsWith('\\c ')) c = Number.parseInt(linha.slice(3), 10)
    const m = /^\\(?:sp|qa|s1|d) (.*)$/.exec(linha)
    if (!m) return []
    const semMarcas = (s: string) => s.replace(/\\\+?[a-z]+\d?(?:\*| |$)/g, '')
    return [{ c, texto: semMarcas(m[1].replace(/\\f .*?\\f\*/g, '')), notas: [...m[1].matchAll(/\\f \+ \\fr \S+ (.*?)\\f\*/g)].map((n) => semMarcas(n[1])) }]
  })
}

it('toda versão do app tem o arquivo original', () => {
  expect([...IDS].sort()).toEqual([...IDS_VERSOES].sort())
})

// As marcas, os favoritos e as anotações de quem já usa o app são guardados por estes números. Se um mudar, elas passam para outro texto.
it('a numeração do app é a mesma da primeira versão publicada, com 31.102 versículos', () => {
  expect(sha(JSON.stringify(NUMERACAO)).slice(0, 16)).toBe('04ffe4d3066c0b95')
  expect(Object.values(NUMERACAO).flat().reduce((a, n) => a + n, 0)).toBe(31102)
})

describe.each(IDS)('%s', (id) => {
  const feita = feitas.get(id)!
  const { livros, arquivos, versao } = feita
  const ajustes = lerAjustes(id)

  it('tem só os 66 livros, na ordem, com 1.189 capítulos e a numeração do app', () => {
    expect(livros.map((l) => l.id)).toEqual(LIVROS.map((l) => l.id))
    expect(livros.reduce((a, l) => a + l.capitulos.length, 0)).toBe(1189)
    for (const l of livros) {
      expect(l.capitulos.map((c) => c.versos.length), l.id).toEqual(NUMERACAO[l.id])
      l.capitulos.forEach((c, i) => expect(c.versos.map((v) => v.v), `${l.id} ${i + 1}`).toEqual(Array.from({ length: totalVersiculos(l.id, i + 1) }, (_, k) => k + 1)))
    }
  })

  it('o que está no projeto é o que o importador gera, e cada livro abre com o id certo', () => {
    const pasta = join(RAIZ, 'public/biblia', id)
    expect(readdirSync(pasta)).toEqual([versao])
    expect(readdirSync(join(pasta, versao)).sort()).toEqual(LIVROS.map((l) => `${l.id}.json`).sort())
    for (const [l, json] of arquivos) {
      const arquivo = readFileSync(join(pasta, versao, `${l}.json`), 'utf8')
      expect(arquivo === json, l).toBe(true)
      expect((JSON.parse(arquivo) as Livro).id).toBe(l)
    }
    expect(JSON.parse(readFileSync(join(RAIZ, `src/conteudo/${id}.json`), 'utf8'))).toEqual(id === BASE ? fichaDaBase(feita) : fichaExtra(id, feita))
  })

  it('cada versículo tem as letras e as palavras do arquivo original, com as notas e as citações', () => {
    const fonte = abrirFonte(id)
    const ruins: string[] = []
    let lidos = 0
    for (const l of livros) {
      // A aspa virada é trocada no arquivo, onde ela está sozinha entre dois marcadores.
      let bruto = fonte.get(l.id)!
      for (const a of ajustes.filter((x) => x.tipo === 'aspas' && x.ref.startsWith(`${l.id}.`))) {
        expect(bruto.split(a.de!), a.ref).toHaveLength(2)
        bruto = bruto.replace(a.de!, a.por!)
      }
      const original = lerOriginal(bruto)
      // O que sobrou de um programa só sai do versículo que está registrado.
      for (const a of ajustes.filter((x) => x.tipo === 'sobra' && x.ref.startsWith(`${l.id}.`))) {
        const o = original.get(a.ref.slice(4))!
        expect(o.texto, a.ref).toMatch(SOBRA)
        o.texto = o.texto.replace(SOBRA, '')
      }
      // O erro de digitação também: uma palavra só, e nada mais do versículo muda.
      for (const a of ajustes.filter((x) => x.tipo === 'digitacao' && x.ref.startsWith(`${l.id}.`))) {
        const o = original.get(a.ref.slice(4))!
        expect([o.texto, ...o.notas].join(' ').split(a.de!), a.ref).toHaveLength(2)
        o.texto = o.texto.replace(a.de!, a.por!)
        o.notas = o.notas.map((n) => n.replace(a.de!, a.por!))
      }
      const mudou = ajustes.filter((a) => (a.tipo === 'numero' || a.tipo === 'troca') && a.ref.startsWith(`${l.id}.`))
      const destinos = new Set(mudou.filter((a) => a.tipo === 'numero').map((a) => a.para!))
      // O que mudou de número é conferido no lugar novo, com o que já estava lá.
      const juntos = new Map<string, string[]>()
      for (const chave of original.keys()) {
        const a = mudou.find((x) => x.ref === `${l.id}.${chave}` || (x.tipo === 'troca' && x.para === `${l.id}.${chave}`))
        const para = a ? (a.ref === `${l.id}.${chave}` ? a.para! : a.ref).slice(4) : chave
        juntos.set(para, [...(juntos.get(para) ?? []), chave])
      }
      for (const [chave, pedacos] of juntos) {
        const [c, v] = chave.split('.')
        const p = acharVerso(l.capitulos[Number(c) - 1], Number(v))!.p
        const texto = pedacos.map((x) => original.get(x)!.texto).sort((a, b) => Number(!a.trim()) - Number(!b.trim())).join(' ')
        const notas = pedacos.flatMap((x) => original.get(x)!.notas)
        lidos += pedacos.length
        const ref = `${l.id}.${chave}`
        if (letras(texto) !== letras(textoDasPartes(p))) ruins.push(`${ref} letras`)
        if (palavras(texto).join(' ') !== palavras(textoDasPartes(p)).join(' ')) ruins.push(`${ref} palavras`)
        // A nota de um rótulo é conferida com os rótulos.
        const semRotulos = p.filter((_, i) => !(p[i - 1] && de('s', [p[i - 1]]).length))
        const minhas = de('n', semRotulos).filter((n) => !ajustes.some((a) => a.nota === n) && !/^Na numeração desta versão, este é o versículo \d+\.$/.test(n))
        if (minhas.map(letras).sort().join('|') !== notas.map(letras).sort().join('|')) ruins.push(`${ref} notas`)
        if (de('r', p).map(letras).join('|') !== pedacos.flatMap((x) => original.get(x)!.citacoes).map(letras).join('|')) ruins.push(`${ref} citações`)
        if (!destinos.has(ref) && pedacos.length > 1) ruins.push(`${ref} juntou sem registro`)
      }
    }
    expect(ruins).toEqual([])
    expect(lidos).toBeGreaterThan(31000)
  })

  it('os títulos e os rótulos do arquivo estão todos, na ordem, com a nota', () => {
    const fonte = abrirFonte(id)
    for (const l of livros) {
      const meus = l.capitulos.flatMap((cap, i) => [
        ...(cap.titulo ? [{ c: i + 1, texto: textoDasPartes(cap.titulo) }] : []),
        ...cap.versos.flatMap((v) => de('s', v.p).map((texto) => ({ c: i + 1, texto }))),
      ])
      const deles = lerRotulos(fonte.get(l.id)!)
      const linhas = (rs: { c: number; texto: string }[]) => rs.map((r) => `${r.c} ${letras(r.texto).toLowerCase()}`)
      expect(linhas(meus), l.id).toEqual(linhas(deles))
      expect(l.capitulos.flatMap((cap) => cap.versos.flatMap((v) => de('s', v.p))).filter((r) => r === r.toUpperCase()), l.id).toEqual([])
      const notas = l.capitulos.flatMap((cap) => [cap.titulo ?? [], ...cap.versos.map((v) => v.p)].flatMap((p) => de('n', p).map(letras)))
      for (const n of deles.flatMap((r) => r.notas)) expect(notas, l.id).toContain(letras(n))
    }
  })

  it('espaços no lugar certo, sem marcador', () => {
    const ruins: string[] = []
    cada(id, (ref, p) => {
      const t = textoDasPartes(p)
      if (/\s{2}|[^\S ]|\s[,.;:!?)”’]|[“‘(]\s|[,;:.!?][a-zà-ú(]|[a-zà-ú] -[a-zà-ú]|[a-zà-ú]- [a-zà-ú]|[[\]\\`{}]|^\s|\s$/i.test(t)) ruins.push(`${ref} ${t}`)
      for (const x of [...de('n', p), ...de('r', p), ...de('s', p)]) if (!x || /\s{2}|[\\`{}]|^\s|\s$/.test(x)) ruins.push(`${ref} nota ${x}`)
    })
    expect(ruins).toEqual([])
  })

  // Quatro versículos da Bíblia Portuguesa Mundial terminam com a fala do programa que a traduziu.
  it('nenhum versículo com recado de programa no lugar do texto', () => {
    const ruins: string[] = []
    cada(id, (ref, p) => {
      if (SOBRA.test(textoDasPartes(p)) || /\bUSFM\b|português brasileiro|tradução (?:solicitada|do texto)/i.test(textoDasPartes(p))) ruins.push(ref)
    })
    expect(ruins).toEqual([])
  })

  it('nenhum pedaço de nota logo depois da nota', () => {
    const ruins: string[] = []
    cada(id, (ref, p) => {
      p.forEach((x, i) => {
        const depois = p[i + 1]
        if (typeof x !== 'object' || !('n' in x) || typeof depois !== 'string') return
        const seguinte = palavras(depois).slice(0, 4).join(' ')
        const antes = textoDasPartes(p.slice(0, i))
        const repete = palavras(depois).length > 3 && [antes, x.n].every((s) => palavras(s).join(' ').includes(seguinte))
        // O parêntese que fecha logo depois da nota tem que ter aberto antes dela.
        const solto = /^\s*\)/.test(depois) && antes.split('(').length <= antes.split(')').length
        if (repete || solto) ruins.push(`${ref} ${depois}`)
      })
    })
    expect(ruins).toEqual([])
  })

  it('versículo sem texto só quando está registrado, e a nota dele diz o que há', () => {
    const vazios: string[] = []
    cada(id, (ref, p) => {
      if (textoDasPartes(p).length < 5) vazios.push(ref)
    })
    expect(vazios.sort()).toEqual(ajustes.filter((a) => a.tipo === 'so-na-nota').map((a) => a.ref).sort())
    for (const ref of vazios) {
      expect(textoDe(verso(id, ref))).toBe('')
      // Só a observação e a nota: sem elas, a leitura mostraria um número sozinho.
      expect(verso(id, ref).p, ref).toHaveLength(2)
      expect(observacaoDe(verso(id, ref))).toBe('Nesta versão, este versículo está só na nota.')
      expect(de('n', verso(id, ref).p)).toHaveLength(1)
    }
    const comObservacao: string[] = []
    cada(id, (ref, p) => void (de('o', p).length && comObservacao.push(ref)))
    expect(comObservacao.sort()).toEqual(vazios)
  })

  it('para se faltar ou sobrar registro, ou se o arquivo mudar', () => {
    // Sem o registro de uma troca, de uma nota ou de um recado, o texto entra como está na fonte. Quem acusa são os testes de cima.
    const sinal = ({ ref }: AjusteDaVersao) => lerOriginal(abrirFonte(id).get(ref.slice(0, 3))!).get(ref.slice(4))!.texto.includes('`')
    for (const a of ajustes.filter((x) => ['numero', 'so-na-nota'].includes(x.tipo) || (x.tipo === 'sobra' && sinal(x)))) expect(() => importar(id, undefined, ajustes.filter((x) => x !== a)), a.ref).toThrow()
    const demais = (a: AjusteDaVersao) => () => importar(id, undefined, [...ajustes, a])
    expect(demais({ ref: 'GEN.1.1', tipo: 'sobra', motivo: 'não há nada para tirar' })).toThrow(/não serviram: GEN\.1\.1/)
    expect(demais({ ref: 'GEN.1.1', tipo: 'so-na-nota', motivo: 'este versículo tem texto' })).toThrow(/não serviram: GEN\.1\.1/)
    expect(demais({ ref: 'GEN.1.1', tipo: 'digitacao', de: 'palavra que não há', por: 'outra', motivo: 'não há o que acertar' })).toThrow(/GEN\.1\.1: “palavra que não há” tinha que aparecer uma vez/)
    expect(demais({ ref: 'GEN.1.99', tipo: 'numero', para: 'GEN.1.31', motivo: 'não existe' })).toThrow(/não achei o versículo/)
    const fonte = new Map(abrirFonte(id))
    fonte.set('JUD', fonte.get('JUD')!.replace('\\v 25', '\\v 26'))
    expect(() => importar(id, fonte)).toThrow(/esperava o versículo/)
    fonte.set('JUD', abrirFonte(id).get('JUD')!.replace(/\\v 25[^\\]*/, ''))
    expect(() => importar(id, fonte)).toThrow(/os versículos não são os da numeração do app/)
  })

  it('cada ajuste explica o motivo', () => {
    for (const a of ajustes) expect(a.motivo.length, a.ref).toBeGreaterThan(20)
    for (const a of ajustes.filter((x) => x.tipo === 'digitacao')) {
      // Só entra erro que se vê na palavra: um hífen, um espaço, uma letra ou um "de" repetido.
      expect(Math.abs(a.de!.length - a.por!.length), a.ref).toBeLessThan(4)
      expect(a.motivo, a.ref).toContain(`“${a.de}”. Ficou “${a.por}”.`)
    }
    for (const a of ajustes.filter((x) => x.tipo === 'aspas')) expect(a.por!.replace(/”/g, '“'), a.ref).toBe(a.de)
  })
})

describe('onde a numeração não bate com a do app', () => {
  it.each(['JDG.5.31', '1SA.20.42', '3JN.1.14'])('Nova Bíblia Viva, %s: o versículo a mais entrou inteiro no fim, com nota', (ref) => {
    const a = lerAjustes('onbv').find((x) => x.para === ref)!
    const inicio = /“(.+?)”/.exec(a.nota!)![1]
    expect(textoDe(verso('onbv', ref))).toContain(` ${inicio}`)
    expect(de('n', verso('onbv', ref).p)).toContain(a.nota)
  })
  it('Bíblia Portuguesa Mundial: o fim de Romanos 14 está em Romanos 16:25-27', () => {
    expect(capitulo('bpm', 'ROM', 14).versos).toHaveLength(23)
    expect(capitulo('bpm', 'ROM', 16).versos).toHaveLength(27)
    expect(de('n', verso('bpm', 'ROM.16.25').p)[0]).toContain('14:24-26')
  })
  it('os pares que cada versão traz na ordem contrária dizem isso em uma nota', () => {
    const nota = (id: IdVersao, ref: string) => de('n', verso(id, ref).p).at(-1)
    expect(textoDasPartes(verso('bpm', 'MAT.23.13').p)).toContain('fecham o Reino dos Céus')
    expect(textoDasPartes(verso('bpm', 'MAT.23.14').p)).toContain('casas das viúvas')
    expect([nota('bpm', 'MAT.23.13'), nota('bpm', 'MAT.23.14')]).toEqual(['Na numeração desta versão, este é o versículo 14.', 'Na numeração desta versão, este é o versículo 13.'])
    expect([nota('onbv', 'PHP.1.16'), nota('onbv', 'PHP.1.17')]).toEqual(['Outras traduções trazem esta parte no versículo 17.', 'Outras traduções trazem esta parte no versículo 16.'])
  })
})

describe('o que não é do versículo', () => {
  it('quem fala em Cântico dos Cânticos e a letra do Salmo 119 ficam fora do texto', () => {
    for (const id of IDS) {
      const salmo = capitulo(id, 'PSA', 119).versos.filter((v) => de('s', v.p).length)
      expect(salmo.map((v) => v.v), id).toEqual(Array.from({ length: 22 }, (_, i) => i * 8 + 1))
      for (const v of salmo) expect(textoDe(v)).not.toContain(de('s', v.p)[0])
      expect(capitulo(id, 'SNG', 1).versos.flatMap((v) => de('s', v.p)).length).toBeGreaterThan(2)
    }
  })
  it('o título do salmo fica no título', () => {
    for (const id of IDS) expect(textoDasPartes(capitulo(id, 'PSA', 3).titulo!), id).toMatch(/^Salmo de Davi/)
  })
})

describe('o recado que um programa deixou no fim do versículo', () => {
  const DEPOIS_DE = '\n\\v 1 Um. '
  const RECADO = 'Aqui está a tradução do texto para o português brasileiro, seguindo as suas diretrizes de estilo, tom e formatação USFM:'
  /** O livro de Judas com o recado colado no versículo 1. */
  const comRecado = () => {
    const fonte = new Map(abrirFonte(BASE))
    fonte.set('JUD', fonte.get('JUD')!.replace(/\n\\v 1 [^\n]*/, `${DEPOIS_DE}${RECADO}`))
    return fonte
  }
  const judas = (ajustes: AjusteDaVersao[]) => importar(BASE, comRecado(), ajustes).livros.find((l) => l.id === 'JUD')!.capitulos[0].versos[0]
  it('sai inteiro quando está registrado, e só ele', () => {
    expect(textoDe(judas(lerAjustes(BASE)))).toBe(`Um. ${RECADO}`)
    expect(textoDe(judas([...lerAjustes(BASE), { ref: 'JUD.1.1', tipo: 'sobra', motivo: 'recado do programa no fim do versículo' }]))).toBe('Um.')
  })
})

describe('trechos que não estão em todos os manuscritos', () => {
  const bloqueado = (ref: string) => {
    const [l, c, v] = ref.split('.')
    return bloqueios.some((b) => {
      const [bl, bc, bv] = b.ref.split('.')
      return bl === l && bc === c && Number(v) >= Number(bv) && Number(v) <= (b.ate ?? Number(bv))
    })
  }
  it('todo versículo que a nota diz faltar em parte dos manuscritos fica fora do quiz, dos jogos e do versículo do dia', () => {
    const achados = new Set<string>()
    for (const id of IDS) {
      // No par trocado, a nota fala do número que o versículo tem na versão. O teste seguinte cuida dele.
      const trocados = lerAjustes(id).flatMap((a) => (a.tipo === 'troca' ? [a.ref, a.para!] : []))
      cada(id, (ref, p) => {
        if (trocados.includes(ref)) return
        const v = ref.split('.')[2]
        const falta = new RegExp(`(?:não (?:trazem|contêm)|omitem?) (?:este versículo|esse versículo|o v\\. ${v}\\b|o versículo ${v}\\b)`)
        if (de('o', p).length || de('n', p).some((n) => falta.test(n))) achados.add(ref)
      })
    }
    expect([...achados].filter((ref) => !bloqueado(ref))).toEqual([])
    expect(achados.size).toBeGreaterThan(12)
  })
  it.each(['MAT.23.14', 'ACT.15.34', 'LUK.9.55', 'LUK.9.56', 'LUK.20.30', 'MRK.16.9', 'JHN.8.1'])('%s está na lista', (ref) => expect(bloqueado(ref)).toBe(true))
})

describe('leitor de USFM', () => {
  const cab = '\\id GEN\n\\h Gênesis\n'
  it('separa texto, palavra acrescentada, nota e citação', () => {
    expect(partes('Ele \\add disse \\add* \\f + \\fr 1:1 \\fk disse \\ft Ou: falou \\f* , sim. \\x + \\xo 1:1 \\xt Isaías 7:14 \\x*', 'x')).toEqual([
      'Ele ',
      { a: 'disse' },
      { n: 'Ou: falou', k: 'disse' },
      ', sim.',
      { r: 'Isaías 7:14' },
    ])
    expect(textoDasPartes(partes('eu “ vou ” ( já ) , \\nd Senhor\\nd* ; e  fico', 'x'))).toBe('eu “vou” (já), Senhor; e fico')
  })
  it('junta as linhas de poesia e guarda o rótulo de cima, com a nota dele', () => {
    const { capitulos } = lerUsfm('\\id SNG\n\\c 1\n\\sp Ela \\f + \\fr 1:1 \\ft Uma nota \\f*\n\\q1\n\\v 1 Um,\n\\q2 dois.\n')
    expect(capitulos).toEqual([{ versos: [{ v: 1, p: [{ s: 'Ela' }, { n: 'Uma nota' }, 'Um, dois.'] }] }])
  })
  it.each([
    ['marcador novo', cab + '\\c 1\n\\qm1 texto'],
    ['marcador novo no meio do versículo', cab + '\\c 1\n\\v 1 a \\rq Isaías 7:14 \\rq*'],
    ['capítulo fora de ordem', cab + '\\c 2\n\\v 1 a'],
    ['versículo faltando', cab + '\\c 1\n\\p\n\\v 1 a\n\\v 3 b'],
    ['nota aberta', cab + '\\c 1\n\\v 1 a \\f + \\fr 1:1 \\ft b'],
    ['texto solto', cab + '\\c 1\ntexto'],
    ['texto antes do primeiro versículo', cab + '\\c 1\n\\q1 texto'],
  ])('para com %s', (_, t) => expect(() => lerUsfm(t)).toThrow())
  it('para com rótulo solto ou citação em outro formato', () => {
    expect(() => lerUsfm('\\id SNG\n\\c 1\n\\sp Amada\n')).toThrow(/rótulo sem texto/)
    expect(() => lerUsfm('\\id MAT\n\\c 1\n\\v 1 texto\\x + \\xt Salmos 1:1\\x*\n')).toThrow(/citação em formato/)
  })
})
