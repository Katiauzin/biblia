import { limparAjustes, type Ajustes } from './ajustes'
import { CORES, juntarTextos, NOTA_MAX, type Cor, type Guardado, type Nota } from './guardados'
import { codigo, lerCodigo } from './referencia'
import { codigoTrecho, lerTrecho } from './trecho'

/** As regras do backup. Aqui nada lê nem grava: quem mexe no aparelho é src/dados/backup.ts. */

export type Tabela = keyof Guardado
type Registro = Guardado[Tabela][number]

/** A chave de cada tabela no aparelho. */
const CHAVE = { marcacoes: 'ref', favoritos: 'ref', notas: 'ref', posicoes: 'livro', leituras: 'cap' } as const
export const TABELAS = Object.keys(CHAVE) as Tabela[]
export const NADA: Guardado = { marcacoes: [], favoritos: [], notas: [], posicoes: [], leituras: [] }
export const quantos = (g: Guardado) => TABELAS.reduce((n, t) => n + g[t].length, 0)

export interface Backup {
  formato: 1
  app: 'grao-a-grao'
  criadoEm: string
  dados: Guardado & { ajustes: Ajustes }
}
const FORMATO = 1
const APP = 'grao-a-grao'
export const TAMANHO_MAX = 20 * 1024 * 1024

export const montarBackup = (g: Guardado, ajustes: Ajustes, agora = new Date()): Backup => ({
  formato: FORMATO,
  app: APP,
  criadoEm: agora.toISOString(),
  dados: { ...g, ajustes },
})

/** Com a data do aparelho, não a de Londres. */
export function nomeDoArquivo(d = new Date()): string {
  const dois = (n: number) => String(n).padStart(2, '0')
  return `${APP}-${d.getFullYear()}-${dois(d.getMonth() + 1)}-${dois(d.getDate())}.json`
}

/** O arquivo não serve. A mensagem já é a que aparece na tela. */
export class BackupInvalido extends Error {}
const OUTRO = 'Este arquivo não é um backup do Grão a Grão.'
const INCOMPLETO = 'Este backup está incompleto. O arquivo pode ter sido cortado ou alterado.'

export interface BackupLido {
  /** Nulo quando o relógio do aparelho estava errado ao fazer o backup. */
  criadoEm: number | null
  guardado: Guardado
  ajustes: Ajustes
  /** Itens com defeito, que ficaram de fora. */
  ignorados: number
  /** Itens bons com data impossível, que foi acertada. */
  datasAcertadas: number
}

const DIA = 86_400_000
/** O app não existia antes disso. */
const COMECO = Date.UTC(2026, 0, 1)

const objeto = (x: unknown) => (typeof x === 'object' && x && !Array.isArray(x) ? (x as Record<string, unknown>) : null)

/**
 * Confere o arquivo inteiro antes de qualquer gravação.
 * Estrutura errada recusa tudo. Um item com defeito fica de fora e é contado.
 * Data impossível não derruba o item: um relógio errado não pode custar a anotação de ninguém.
 */
export function lerBackup(texto: string, agora = Date.now()): BackupLido {
  if (!texto.trim()) throw new BackupInvalido('Este arquivo está vazio.')
  let x: unknown
  try {
    x = JSON.parse(texto)
  } catch {
    throw new BackupInvalido(texto.includes(`"${APP}"`) ? INCOMPLETO : OUTRO)
  }
  const o = objeto(x)
  if (o?.app !== APP) throw new BackupInvalido(OUTRO)
  if (typeof o.formato === 'number' && o.formato > FORMATO) throw new BackupInvalido('Este backup é de uma versão mais nova do app. Atualize o app e tente de novo.')
  const d = objeto(o.dados)
  const criado = typeof o.criadoEm === 'string' ? Date.parse(o.criadoEm) : NaN
  if (o.formato !== FORMATO || Number.isNaN(criado) || !d || !objeto(d.ajustes) || !TABELAS.every((t) => Array.isArray(d[t]))) throw new BackupInvalido(INCOMPLETO)

  let ignorados = 0
  let datasAcertadas = 0
  const criadoEm = criado >= COMECO && criado <= agora + DIA ? criado : null
  // Nada pode ser mais novo do que o próprio backup. O dia de folga cobre relógios um pouco diferentes.
  const teto = (criadoEm ?? agora) + DIA
  const acertar = (em: number) => {
    if (em >= COMECO && em <= teto) return em
    datasAcertadas++
    return criadoEm ?? COMECO
  }
  /** Copia só os campos conhecidos. O resto do arquivo não passa daqui. */
  function ler<T>(tabela: Tabela, campos: (r: Record<string, unknown>) => T | null): (T & { em: number })[] {
    return (d![tabela] as unknown[]).flatMap((item) => {
      const r = objeto(item)
      const bom = r && campos(r)
      if (!bom || typeof r.em !== 'number' || !Number.isFinite(r.em)) {
        ignorados++
        return []
      }
      return [{ ...bom, em: acertar(r.em) }]
    })
  }
  const versiculo = (s: unknown) => {
    const r = typeof s === 'string' ? lerCodigo(s) : null
    return r && codigo(r)
  }

  const lido: Guardado = {
    marcacoes: ler('marcacoes', (r) => {
      const ref = versiculo(r.ref)
      return ref && CORES.includes(r.cor as Cor) ? { ref, cor: r.cor as Cor } : null
    }),
    favoritos: ler('favoritos', (r) => {
      const ref = versiculo(r.ref)
      return ref ? { ref } : null
    }),
    notas: ler('notas', (r) => {
      const trecho = typeof r.ref === 'string' ? lerTrecho(r.ref) : null
      const ref = trecho && codigoTrecho(trecho)
      const nota = typeof r.texto === 'string' ? r.texto.trim() : ''
      return ref && nota && nota.length <= NOTA_MAX ? { ref, texto: nota } : null
    }),
    posicoes: ler('posicoes', (r) => {
      const p = typeof r.livro === 'string' && typeof r.c === 'number' && typeof r.v === 'number' ? lerCodigo(`${r.livro}.${r.c}.${r.v}`) : null
      return p && { livro: p.l, c: p.c, v: p.v }
    }),
    leituras: ler('leituras', (r) => {
      const p = typeof r.cap === 'string' ? lerCodigo(`${r.cap}.1`) : null
      return p && { cap: `${p.l}.${p.c}` }
    }),
  }
  // Um item repetido no arquivo segue as mesmas regras de juntar.
  const { guardado, naoCouberam } = juntar(NADA, lido)
  if (!quantos(guardado)) throw new BackupInvalido('Este backup não traz nada que dê para guardar.')
  return { criadoEm, guardado, ajustes: limparAjustes(d.ajustes), ignorados: ignorados + naoCouberam.length, datasAcertadas }
}

function unir<T>(chave: (x: T) => string, a: T[], b: T[], regra: (a: T, b: T) => T): T[] {
  const m = new Map(a.map((x) => [chave(x), x]))
  for (const x of b) {
    const tem = m.get(chave(x))
    m.set(chave(x), tem ? regra(tem, x) : x)
  }
  return [...m.values()]
}
const maisNovo = <T extends { em: number }>(a: T, b: T) => (b.em > a.em ? b : a)

/**
 * Soma o backup ao que já está no aparelho. Repetir com o mesmo backup não muda mais nada.
 * Quando duas anotações juntas passariam de NOTA_MAX, a do aparelho fica como está e a do
 * backup volta em `naoCouberam`, para a tela mostrar o texto inteiro. Nada é cortado.
 */
export function juntar(a: Guardado, b: Guardado): { guardado: Guardado; naoCouberam: Nota[] } {
  const naoCouberam: Nota[] = []
  const guardado: Guardado = {
    marcacoes: unir((x) => x.ref, a.marcacoes, b.marcacoes, maisNovo),
    favoritos: unir((x) => x.ref, a.favoritos, b.favoritos, maisNovo),
    posicoes: unir((x) => x.livro, a.posicoes, b.posicoes, maisNovo),
    leituras: unir((x) => x.cap, a.leituras, b.leituras, (x, y) => (y.em < x.em ? y : x)),
    notas: unir((x) => x.ref, a.notas, b.notas, (x, y) => {
      if (x.texto.includes(y.texto)) return x
      // A mais antiga vem primeiro. Assim dois aparelhos que trocam backups chegam ao mesmo texto.
      const texto = y.em < x.em ? juntarTextos(y.texto, x.texto) : juntarTextos(x.texto, y.texto)
      if (texto === null) {
        naoCouberam.push(y)
        return x
      }
      return { ref: x.ref, texto, em: Math.max(x.em, y.em) }
    }),
  }
  return { guardado, naoCouberam }
}

/** Um item que entra, muda ou sai. Sem `antes`, é novo. Sem `depois`, sai. */
export interface Mudanca {
  tabela: Tabela
  chave: string
  antes?: Registro
  depois?: Registro
}
const porChave = (t: Tabela, g: Guardado) => new Map(g[t].map((r) => [(r as unknown as Record<string, string>)[CHAVE[t]], r as Registro]))
function iguais(a?: object, b?: object): boolean {
  if (!a || !b) return a === b
  const [x, y] = [a, b] as Record<string, unknown>[]
  return Object.keys({ ...x, ...y }).every((k) => x[k] === y[k])
}

export const diferencas = (antes: Guardado, depois: Guardado): Mudanca[] =>
  TABELAS.flatMap((tabela) => {
    const a = porChave(tabela, antes)
    const b = porChave(tabela, depois)
    return [...new Set([...a.keys(), ...b.keys()])].filter((k) => !iguais(a.get(k), b.get(k))).map((chave) => ({ tabela, chave, antes: a.get(chave), depois: b.get(chave) }))
  })

/** Volta atrás, menos no que a pessoa mexeu depois. */
export function inverter(mudancas: Mudanca[], atual: Guardado): Mudanca[] {
  const agora = Object.fromEntries(TABELAS.map((t) => [t, porChave(t, atual)]))
  return mudancas.filter((m) => iguais(agora[m.tabela].get(m.chave), m.depois)).map((m) => ({ ...m, antes: m.depois, depois: m.antes }))
}
