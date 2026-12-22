import type { Capitulo, Livro, Parte, Versiculo } from '../src/nucleo/tipos'

/** Só os marcadores que existem nesta fonte. Um marcador novo para a importação. */
const CABECALHO = new Set(['id', 'ide', 'h', 'toc1', 'toc2', 'toc3', 'mt1'])

type Bruto = { t: string } | { a: string } | { o: string } | { n: string; k?: string } | { r: string }

const junta = (s: string) => s.replace(/\s+/g, ' ')

function fatia(texto: string, onde: string): Bruto[] {
  const saida: Bruto[] = []
  let i = 0
  while (i < texto.length) {
    const j = texto.indexOf('\\', i)
    if (j < 0) {
      saida.push({ t: texto.slice(i) })
      break
    }
    if (j > i) saida.push({ t: texto.slice(i, j) })
    // `\obs` não existe no USFM: o importador põe em volta da observação que fecha algumas cartas.
    const m = /^\\(add|obs|f|rq)\b/.exec(texto.slice(j))
    if (!m) throw new Error(`${onde}: marcador desconhecido perto de "${texto.slice(j, j + 20)}"`)
    const fecha = `\\${m[1]}*`
    const fim = texto.indexOf(fecha, j)
    if (fim < 0) throw new Error(`${onde}: falta ${fecha}`)
    const dentro = texto.slice(j + m[0].length, fim)
    if (m[1] === 'add' || m[1] === 'obs') {
      if (dentro.includes('\\')) throw new Error(`${onde}: marcador dentro de \\${m[1]}`)
      saida.push(m[1] === 'add' ? { a: dentro } : { o: dentro })
    } else if (m[1] === 'rq') {
      saida.push({ r: junta(dentro).trim() })
    } else {
      const f = /^\s*\+\s*\\fr\s+[\d:.-]+\s*(?:\\fk\s+([^\\]*))?\\ft\s([^\\]*)$/.exec(dentro)
      if (!f) throw new Error(`${onde}: nota em formato inesperado: ${dentro}`)
      const k = junta(f[1] ?? '').trim()
      saida.push(k ? { n: junta(f[2]).trim(), k } : { n: junta(f[2]).trim() })
    }
    i = fim + fecha.length
  }
  return saida
}

const FECHA = /^[,.;:!?)”’\]]/
const ABRE = /[“‘([]$/
/** O original separa o pronome do verbo ("disse -lhes"). */
const PRONOME = /^-(?:me|te|se|lhes?|[oa]s?|l[oa]s?|n[oa]s?|vos)(?![a-zà-ú])/i
/** E parte palavras logo depois do hífen ("meio- dia", "vendo- o"). */
const HIFEN = /[a-zà-ú]-$/i

/** Acerta só os espaços: um entre palavras e depois de pontuação, nenhum antes dela nem em volta do hífen de uma palavra. */
export function partes(texto: string, onde: string): Parte[] {
  const saida: Parte[] = []
  let espaco = false
  let ultimo = ''
  for (const b of fatia(texto, onde)) {
    if ('n' in b || 'r' in b) {
      saida.push(b)
      continue
    }
    const bruto = junta('t' in b ? b.t : 'a' in b ? b.a : b.o)
    if (bruto.startsWith(' ')) espaco = true
    let nucleo = bruto.trim()
    if (!nucleo) continue
    nucleo = nucleo
      .replace(/ ([,.;:!?)”’\]])/g, '$1')
      .replace(/([“‘([]) /g, '$1')
      .replace(/([,;:.!?])(?=[a-zà-ú(])/gi, '$1 ')
      .replace(/([a-zà-ú]-) (?=[a-zà-ú])/gi, '$1')
      .replace(/([a-zà-ú]) (-[a-zà-ú]+)/gi, (tudo, letra, resto) => (PRONOME.test(resto) ? letra + resto : tudo))
    const cola = !ultimo || FECHA.test(nucleo) || ABRE.test(ultimo) || PRONOME.test(nucleo) || HIFEN.test(ultimo)
    const sep = espaco && !cola ? ' ' : ''
    if ('t' in b) {
      const antes = saida.at(-1)
      if (typeof antes === 'string') saida[saida.length - 1] = antes + sep + nucleo
      else saida.push(sep + nucleo)
    } else {
      if (sep) {
        const antes = saida.at(-1)
        if (typeof antes === 'string') saida[saida.length - 1] = antes + sep
        else saida.push(sep)
      }
      saida.push('a' in b ? { a: nucleo } : { o: nucleo })
    }
    ultimo = nucleo
    espaco = bruto.endsWith(' ')
  }
  return saida
}

export interface VersoBruto {
  v: number
  texto: string
}

/** Lê um livro inteiro. `ajustar` recebe o texto bruto de cada versículo e pode trocá-lo. */
export function lerUsfm(
  texto: string,
  ajustar: (ref: string, bruto: string) => { bruto: string } & Partial<Pick<Versiculo, 'ate' | 'aviso'>> = (_, bruto) => ({ bruto }),
): Livro & { nome: string } {
  const linhas = texto.replace(/^\uFEFF/, '').split(/\r?\n/)
  const capitulos: Capitulo[] = []
  let id = ''
  let nome = ''
  let atual: Capitulo | undefined
  for (const linha of linhas) {
    if (!linha.trim()) continue
    const m = /^\\([a-z]+\d?)\s*(.*)$/.exec(linha)
    if (!m) throw new Error(`${id}: linha fora de marcador: ${linha.slice(0, 60)}`)
    const [, marca, resto] = m
    if (CABECALHO.has(marca)) {
      if (marca === 'id') id = resto.slice(0, 3)
      if (marca === 'h') nome = resto.trim()
    } else if (marca === 'c') {
      if (Number(resto) !== capitulos.length + 1) throw new Error(`${id}: capítulo ${resto} fora de ordem`)
      atual = { versos: [] }
      capitulos.push(atual)
    } else if (marca === 'p') {
      if (resto.trim()) throw new Error(`${id}: texto solto em \\p`)
    } else if (marca === 'd') {
      if (!atual || atual.titulo || atual.versos.length) throw new Error(`${id} ${capitulos.length}: título fora do lugar`)
      atual.titulo = partes(resto, `${id}.${capitulos.length}.título`)
    } else if (marca === 'v') {
      const n = /^(\d+)\s+(.*)$/.exec(resto)
      if (!n || !atual) throw new Error(`${id}: versículo sem número: ${resto.slice(0, 40)}`)
      const v = Number(n[1])
      const antes = atual.versos.at(-1)
      const esperado = antes ? (antes.ate ?? antes.v) + 1 : 1
      const ref = `${id}.${capitulos.length}.${v}`
      if (v !== esperado) throw new Error(`${ref}: esperava o versículo ${esperado}`)
      const { bruto, ate, aviso } = ajustar(ref, n[2].trim())
      atual.versos.push({ v, ...(ate ? { ate } : {}), p: partes(bruto, ref), ...(aviso ? { aviso } : {}) })
    } else {
      throw new Error(`${id}: marcador desconhecido \\${marca}`)
    }
  }
  return { id, nome, capitulos }
}
