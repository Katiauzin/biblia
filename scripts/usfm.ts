import type { Capitulo, Livro, Parte, Versiculo } from '../src/nucleo/tipos'

/** Os marcadores que existem nas fontes do app. Um marcador novo para a importação. */
/** Identificação, nomes do livro e a divisão dos Salmos em cinco livros: não são do texto. */
const CABECALHO = new Set(['id', 'ide', 'h', 'toc1', 'toc2', 'toc3', 'mt1', 'mt2', 'mt3', 'cl', 'ms1'])
/** Parágrafo, verso de poesia e item de lista. O app mostra um versículo por linha: daqui sai só o texto. */
const PARAGRAFO = /^(?:p|m|mi|nb|b|lh|lf|(?:pi|li|q)\d?)$/
/** O que a edição escreve antes de um trecho: quem fala em Cântico dos Cânticos, a letra hebraica no Salmo 119. */
const ROTULO = new Set(['sp', 'qa', 's1'])
/** Só mudam o jeito da letra: o nome de Deus, as palavras de Jesus, itálico, nome de livro, hebraico. */
const LETRA = /\\\+?(?:nd|wj|it|bk|wh)(?:\*| |$)/g

type Bruto = { t: string } | { a: string } | { o: string } | { s: string } | { n: string; k?: string } | { r: string }

const junta = (s: string) => s.replace(/\s+/g, ' ')

function fatia(comLetras: string, onde: string): Bruto[] {
  // `\qs` cerca o "Selá", que fecha a linha de um salmo.
  const texto = comLetras.replace(LETRA, '').replace(/\\qs(?:\*| )/g, ' ')
  const saida: Bruto[] = []
  let i = 0
  while (i < texto.length) {
    const j = texto.indexOf('\\', i)
    if (j < 0) {
      saida.push({ t: texto.slice(i) })
      break
    }
    if (j > i) saida.push({ t: texto.slice(i, j) })
    // Dois não existem no USFM: `\obs`, que o importador põe em volta da observação que fecha algumas cartas, e `\rot`, em volta de um rótulo.
    const m = /^\\(add|obs|rot|f|x|rq)\b/.exec(texto.slice(j))
    if (!m) throw new Error(`${onde}: marcador desconhecido perto de "${texto.slice(j, j + 20)}"`)
    const fecha = `\\${m[1]}*`
    const fim = texto.indexOf(fecha, j)
    if (fim < 0) throw new Error(`${onde}: falta ${fecha}`)
    const dentro = texto.slice(j + m[0].length, fim)
    if (m[1] === 'add' || m[1] === 'obs' || m[1] === 'rot') {
      if (dentro.includes('\\')) throw new Error(`${onde}: marcador dentro de \\${m[1]}`)
      saida.push(m[1] === 'add' ? { a: dentro } : m[1] === 'obs' ? { o: dentro } : { s: junta(dentro).trim() })
    } else if (m[1] === 'rq') {
      saida.push({ r: junta(dentro).trim() })
    } else if (m[1] === 'x') {
      const x = /^\s*\+\s*\\xo\s+[\d:.-]+\s*\\xt\s([^\\]*)$/.exec(dentro)
      if (!x) throw new Error(`${onde}: citação em formato inesperado: ${dentro}`)
      saida.push({ r: junta(x[1]).trim() })
    } else {
      const f = /^\s*\+\s*\\fr\s+[\d:.-]+\s*(?:\\fk\s+([^\\]*))?(\\(?:ft|xt)\s.*)$/s.exec(dentro)
      // Dentro da nota, as partes que são citação ou referência viram texto corrido.
      const n = f && junta(f[2].replace(/\\(?:ft|fqa?|xt)\s/g, '')).trim()
      if (!f || !n || n.includes('\\')) throw new Error(`${onde}: nota em formato inesperado: ${dentro}`)
      const k = junta(f[1] ?? '').trim()
      saida.push(k ? { n, k } : { n })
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
    if ('n' in b || 'r' in b || 's' in b) {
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

/** Um rótulo e, às vezes, a nota dele. */
function rotular(resto: string) {
  const nota = resto.indexOf('\\f ')
  const [nome, depois] = nota < 0 ? [resto, ''] : [resto.slice(0, nota), resto.slice(nota)]
  return `\\rot ${nome.trim()}\\rot* ${depois}`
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
  let verso: { v: number; bruto: string } | undefined
  let rotulo = ''
  /** O versículo só termina no seguinte: na poesia e nas listas, ele segue nas linhas de baixo. */
  const fechar = () => {
    if (!verso || !atual) return
    const ref = `${id}.${capitulos.length}.${verso.v}`
    const { bruto, ate, aviso } = ajustar(ref, verso.bruto.trim())
    atual.versos.push({ v: verso.v, ...(ate ? { ate } : {}), p: partes(bruto, ref), ...(aviso ? { aviso } : {}) })
    verso = undefined
  }
  const semRotulo = () => {
    if (rotulo) throw new Error(`${id} ${capitulos.length}: rótulo sem texto depois: ${rotulo}`)
  }
  for (const linha of linhas) {
    if (!linha.trim()) continue
    const m = /^\\([a-z]+\d?)\s*(.*)$/.exec(linha)
    if (!m) throw new Error(`${id}: linha fora de marcador: ${linha.slice(0, 60)}`)
    const [, marca, resto] = m
    if (CABECALHO.has(marca)) {
      if (marca === 'id') id = resto.slice(0, 3)
      if (marca === 'h') nome = resto.trim()
    } else if (marca === 'c') {
      fechar()
      semRotulo()
      if (Number(resto) !== capitulos.length + 1) throw new Error(`${id}: capítulo ${resto} fora de ordem`)
      atual = { versos: [] }
      capitulos.push(atual)
    } else if (ROTULO.has(marca) || (marca === 'd' && id === 'PSA' && capitulos.length === 119)) {
      if (!atual || !resto.trim()) throw new Error(`${id} ${capitulos.length}: rótulo fora do lugar`)
      semRotulo()
      rotulo = rotular(resto)
    } else if (marca === 'd') {
      if (!atual || atual.titulo || atual.versos.length || verso) throw new Error(`${id} ${capitulos.length}: título fora do lugar`)
      atual.titulo = partes(resto, `${id}.${capitulos.length}.título`)
    } else if (marca === 'v') {
      fechar()
      const n = /^(\d+)\s+(.*)$/.exec(resto)
      if (!n || !atual) throw new Error(`${id}: versículo sem número: ${resto.slice(0, 40)}`)
      const v = Number(n[1])
      const antes = atual.versos.at(-1)
      const esperado = antes ? (antes.ate ?? antes.v) + 1 : 1
      if (v !== esperado) throw new Error(`${id}.${capitulos.length}.${v}: esperava o versículo ${esperado}`)
      verso = { v, bruto: rotulo + n[2] }
      rotulo = ''
    } else if (PARAGRAFO.test(marca)) {
      if (!resto.trim()) continue
      if (!verso) throw new Error(`${id} ${capitulos.length}: texto fora de versículo em \\${marca}`)
      verso.bruto += ` ${rotulo}${resto}`
      rotulo = ''
    } else {
      throw new Error(`${id}: marcador desconhecido \\${marca}`)
    }
  }
  fechar()
  semRotulo()
  return { id, nome, capitulos }
}
