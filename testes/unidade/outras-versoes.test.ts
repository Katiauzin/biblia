import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { LIVROS } from '@/nucleo/livros'
import { totalVersiculos } from '@/nucleo/referencia'
import { acharVerso, textoDasPartes, textoDe } from '@/nucleo/texto'
import type { Parte } from '@/nucleo/tipos'
import { RAIZ } from '../../scripts/importar-biblia'
import { abrirOutra, importarOutra, lerAjustesDaVersao, OUTRAS, type Outra } from '../../scripts/importar-outras'
import { lerUsfm } from '../../scripts/usfm'

const feitas = new Map(OUTRAS.map(({ id }) => [id, importarOutra(id)]))
const capitulo = (id: Outra, l: string, c: string | number) => feitas.get(id)!.livros.find((x) => x.id === l)!.capitulos[Number(c) - 1]
const verso = (id: Outra, ref: string) => {
  const [l, c, v] = ref.split('.')
  return acharVerso(capitulo(id, l, c), Number(v))!
}
const cada = (id: Outra, f: (ref: string, p: Parte[]) => void) => {
  for (const l of feitas.get(id)!.livros) l.capitulos.forEach((c, i) => c.versos.forEach((v) => f(`${l.id}.${i + 1}.${v.v}`, v.p)))
}
const de = (chave: 'n' | 'r' | 's', p: Parte[]) => p.flatMap((x) => (typeof x === 'object' && chave in x ? [(x as Record<string, string>)[chave]] : []))
const letras = (s: string) => s.replace(/\s/g, '')
const palavras = (s: string): string[] => s.match(/[\p{L}\p{M}\p{N}]+/gu) ?? []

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
        const texto = corpo.replace(/\\f .*?\\f\*/g, '').replace(/\\x .*?\\x\*/g, '').replace(/```\w*/g, '')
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

describe.each(OUTRAS.map((o) => o.id))('%s', (id) => {
  const { livros, arquivos, ficha } = feitas.get(id)!
  const ajustes = lerAjustesDaVersao(id)

  it('tem só os 66 livros, com os capítulos e os versículos da Bíblia Livre', () => {
    expect(livros.map((l) => l.id)).toEqual(LIVROS.map((l) => l.id))
    for (const l of livros) l.capitulos.forEach((c, i) => expect(c.versos.map((v) => v.v), `${l.id} ${i + 1}`).toEqual(Array.from({ length: totalVersiculos(l.id, i + 1) }, (_, k) => k + 1)))
    expect(livros.reduce((a, l) => a + l.capitulos.length, 0)).toBe(1189)
  })

  it('o que está no projeto é o que o importador gera', () => {
    const pasta = join(RAIZ, 'public/biblia', id)
    expect(readdirSync(pasta)).toEqual([ficha.versao])
    for (const [l, json] of arquivos) expect(readFileSync(join(pasta, ficha.versao, `${l}.json`), 'utf8') === json, l).toBe(true)
    expect(JSON.parse(readFileSync(join(RAIZ, `src/conteudo/${id}.json`), 'utf8'))).toEqual(ficha)
  })

  it('cada versículo tem as letras e as palavras do arquivo original, com as notas e as citações', () => {
    const fonte = abrirOutra(id)
    const ruins: string[] = []
    let lidos = 0
    for (const l of livros) {
      const original = lerOriginal(fonte.get(l.id)!)
      const mudou = ajustes.filter((a) => (a.tipo === 'numero' || a.tipo === 'troca') && a.ref.startsWith(`${l.id}.`))
      const destinos = new Set(mudou.filter((a) => a.tipo === 'numero').map((a) => a.para!))
      // O que mudou de número é conferido no lugar novo, com o que já estava lá.
      const juntos = new Map<string, string[]>()
      for (const chave of original.keys()) {
        const a = mudou.find((x) => x.ref === `${l.id}.${chave}` || (x.tipo === 'troca' && x.para === `${l.id}.${chave}`))
        const para = a ? (a.ref === `${l.id}.${chave}` ? a.para! : a.ref).slice(4) : chave
        juntos.set(para, [...(juntos.get(para) ?? []), chave])
      }
      for (const [chave, partes] of juntos) {
        const [c, v] = chave.split('.')
        const p = acharVerso(l.capitulos[Number(c) - 1], Number(v))!.p
        const texto = partes.map((x) => original.get(x)!.texto).sort((a, b) => Number(!a.trim()) - Number(!b.trim())).join(' ')
        const notas = partes.flatMap((x) => original.get(x)!.notas)
        lidos += partes.length
        const ref = `${l.id}.${chave}`
        if (letras(texto) !== letras(textoDasPartes(p))) ruins.push(`${ref} letras`)
        if (palavras(texto).join(' ') !== palavras(textoDasPartes(p)).join(' ')) ruins.push(`${ref} palavras`)
        // A nota de um rótulo é conferida com os rótulos.
        const semRotulos = p.filter((_, i) => !(p[i - 1] && de('s', [p[i - 1]]).length))
        const minhas = de('n', semRotulos).filter((n) => !ajustes.some((a) => a.nota === n) && !/^Na numeração desta versão, este é o versículo \d+\.$/.test(n))
        if (minhas.map(letras).sort().join('|') !== notas.map(letras).sort().join('|')) ruins.push(`${ref} notas`)
        if (de('r', p).map(letras).join('|') !== partes.flatMap((x) => original.get(x)!.citacoes).map(letras).join('|')) ruins.push(`${ref} citações`)
        if (!destinos.has(ref) && partes.length > 1) ruins.push(`${ref} juntou sem registro`)
      }
    }
    expect(ruins).toEqual([])
    expect(lidos).toBeGreaterThan(31000)
  })

  it('os pares que cada versão traz na ordem contrária dizem isso em uma nota, e o par trocado diz a mesma coisa que a Bíblia Livre no mesmo número', () => {
    const nota = (ref: string) => de('n', verso(id, ref).p).at(-1)
    if (id === 'bpm') {
      expect(textoDasPartes(verso(id, 'MAT.23.13').p)).toContain('fecham o Reino dos Céus')
      expect(textoDasPartes(verso(id, 'MAT.23.14').p)).toContain('casas das viúvas')
      expect([nota('MAT.23.13'), nota('MAT.23.14')]).toEqual(['Na numeração desta versão, este é o versículo 14.', 'Na numeração desta versão, este é o versículo 13.'])
    } else expect([nota('PHP.1.16'), nota('PHP.1.17')]).toEqual(['A Bíblia Livre traz esta parte no versículo 17.', 'A Bíblia Livre traz esta parte no versículo 16.'])
  })

  it('os títulos e os rótulos do arquivo estão todos, na ordem, com a nota', () => {
    const fonte = abrirOutra(id)
    for (const l of livros) {
      const meus = l.capitulos.flatMap((cap, i) => [
        ...(cap.titulo ? [{ c: i + 1, texto: textoDasPartes(cap.titulo) }] : []),
        ...cap.versos.flatMap((v) => de('s', v.p).map((texto) => ({ c: i + 1, texto }))),
      ])
      const deles = lerRotulos(fonte.get(l.id)!)
      expect(meus.map((r) => `${r.c} ${letras(r.texto)}`), l.id).toEqual(deles.map((r) => `${r.c} ${letras(r.texto)}`))
      const notas = l.capitulos.flatMap((cap) => [cap.titulo ?? [], ...cap.versos.map((v) => v.p)].flatMap((p) => de('n', p).map(letras)))
      for (const n of deles.flatMap((r) => r.notas)) expect(notas, l.id).toContain(letras(n))
    }
  })

  it('espaços no lugar certo, sem marcador e sem sobra', () => {
    const ruins: string[] = []
    cada(id, (ref, p) => {
      const t = textoDasPartes(p)
      if (/\s{2}|[^\S ]|\s[,.;:!?)”’]|[“‘(]\s|[,;:.!?][a-zà-ú(]|[a-zà-ú] -[a-zà-ú]|[a-zà-ú]- [a-zà-ú]|[\\`{}]|^\s|\s$/i.test(t)) ruins.push(`${ref} ${t}`)
      for (const x of [...de('n', p), ...de('r', p), ...de('s', p)]) if (!x || /\s{2}|[\\`{}]|^\s|\s$/.test(x)) ruins.push(`${ref} nota ${x}`)
    })
    expect(ruins).toEqual([])
  })

  it('versículo sem texto só quando está registrado, e a nota dele diz o que há', () => {
    const vazios: string[] = []
    cada(id, (ref, p) => {
      if (!textoDasPartes(p)) vazios.push(ref)
    })
    expect(vazios.sort()).toEqual(ajustes.filter((a) => a.tipo === 'so-na-nota').map((a) => a.ref).sort())
    for (const ref of vazios) {
      expect(verso(id, ref).p[0]).toHaveProperty('o')
      expect(de('n', verso(id, ref).p)).toHaveLength(1)
    }
  })

  it('para se faltar ou sobrar registro, ou se o arquivo mudar', () => {
    expect(() => importarOutra(id, undefined, ajustes.slice(1))).toThrow()
    expect(() => importarOutra(id, undefined, [...ajustes, { ref: 'GEN.1.1', tipo: 'sobra', motivo: 'não existe' }])).toThrow(/não serviram/)
    const fonte = new Map(abrirOutra(id))
    fonte.set('JUD', fonte.get('JUD')!.replace('\\v 25', '\\v 26'))
    expect(() => importarOutra(id, fonte)).toThrow(/esperava o versículo/)
  })

  it('cada ajuste explica o motivo', () => {
    for (const a of ajustes) expect(a.motivo.length, a.ref).toBeGreaterThan(20)
  })
})

describe('onde a numeração não bate com a da Bíblia Livre', () => {
  it.each(['JDG.5.31', '1SA.20.42', '3JN.1.14'])('Nova Bíblia Viva, %s: o versículo a mais entrou inteiro no fim, com nota', (ref) => {
    const a = lerAjustesDaVersao('onbv').find((x) => x.para === ref)!
    const inicio = /“(.+?)”/.exec(a.nota!)![1]
    expect(textoDe(verso('onbv', ref))).toContain(` ${inicio}`)
    expect(de('n', verso('onbv', ref).p)).toContain(a.nota)
  })
  it('Bíblia Portuguesa Mundial: o fim de Romanos 14 está em Romanos 16:25-27', () => {
    expect(capitulo('bpm', 'ROM', 14).versos).toHaveLength(23)
    expect(capitulo('bpm', 'ROM', 16).versos).toHaveLength(27)
    expect(de('n', verso('bpm', 'ROM.16.25').p)[0]).toContain('14:24-26')
  })
})

describe('o que não é do versículo', () => {
  it('quem fala em Cântico dos Cânticos e a letra do Salmo 119 ficam fora do texto', () => {
    for (const { id } of OUTRAS) {
      const salmo = capitulo(id, 'PSA', 119).versos.filter((v) => de('s', v.p).length)
      expect(salmo.map((v) => v.v), id).toEqual(Array.from({ length: 22 }, (_, i) => i * 8 + 1))
      for (const v of salmo) expect(textoDe(v)).not.toContain(de('s', v.p)[0])
      expect(capitulo(id, 'SNG', 1).versos.flatMap((v) => de('s', v.p)).length).toBeGreaterThan(2)
    }
  })
  it('o título do salmo fica no título', () => {
    for (const { id } of OUTRAS) expect(textoDasPartes(capitulo(id, 'PSA', 3).titulo!), id).toMatch(/^Salmo de Davi/)
  })
  it('para com rótulo solto ou citação em outro formato', () => {
    expect(() => lerUsfm('\\id SNG\n\\c 1\n\\sp Amada\n')).toThrow(/rótulo sem texto/)
    expect(() => lerUsfm('\\id MAT\n\\c 1\n\\v 1 texto\\x + \\xt Salmos 1:1\\x*\n')).toThrow(/citação em formato/)
  })
})
