import { limparAjustes, type Ajustes } from './ajustes'
import { CORES, JOGOS, juntarTextos, NOTA_MAX, type Cor, type Guardado, type Jogo, type Nota } from './guardados'
import { NIVEIS, TEMAS, type Nivel, type Tema } from './perguntas'
import { PLANOS, type IdPlano } from './planos'
import { MEDALHAS } from './progresso'
import { codigo, lerCodigo } from './referencia'
import { codigoTrecho, lerTrecho } from './trecho'

/** As regras do backup. Aqui nada lê nem grava: quem mexe no aparelho é src/dados/backup.ts. */

export type Tabela = keyof Guardado
type Registro = Guardado[Tabela][number]

/** Os campos que formam a chave de cada tabela no aparelho. */
const CHAVE: Record<Tabela, readonly string[]> = {
  marcacoes: ['ref'],
  favoritos: ['ref'],
  notas: ['ref'],
  posicoes: ['livro'],
  leituras: ['cap'],
  respostas: ['id', 'em'],
  partidas: ['jogo', 'em'],
  vistos: ['item'],
  dias: ['dia'],
  planos: ['id'],
  lidosNoPlano: ['plano', 't'],
}
export const TABELAS = Object.keys(CHAVE) as Tabela[]
/** As que já existiam no primeiro backup. As outras podem faltar em um arquivo antigo. */
const DE_SEMPRE: readonly Tabela[] = ['marcacoes', 'favoritos', 'notas', 'posicoes', 'leituras']
export const NADA: Guardado = { marcacoes: [], favoritos: [], notas: [], posicoes: [], leituras: [], respostas: [], partidas: [], vistos: [], dias: [], planos: [], lidosNoPlano: [] }

/** A chave do registro, como o banco do aparelho a quer: um valor ou, quando são dois campos, a lista. */
export function chaveNoBanco(t: Tabela, r: Registro): string | number | (string | number)[] {
  const k = CHAVE[t].map((c) => (r as unknown as Record<string, string | number>)[c])
  return k.length > 1 ? k : k[0]
}
export const quantos = (g: Guardado) => TABELAS.reduce((n, t) => n + g[t].length, 0)

export interface Backup {
  formato: 1
  app: 'grao-a-grao'
  criadoEm: string
  /** `medalhas` são as que a pessoa já ganhou. Pode faltar em um arquivo antigo. */
  dados: Guardado & { ajustes: Ajustes; medalhas?: string[] }
}
const FORMATO = 1
const APP = 'grao-a-grao'
export const TAMANHO_MAX = 20 * 1024 * 1024

export const montarBackup = (g: Guardado, ajustes: Ajustes, agora = new Date(), medalhas: string[] = []): Backup => ({
  formato: FORMATO,
  app: APP,
  criadoEm: agora.toISOString(),
  dados: { ...g, ajustes, ...(medalhas.length && { medalhas }) },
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
  /** Sem valor em um arquivo antigo, que não as trazia. */
  medalhas?: string[]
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
  if (o.formato !== FORMATO || Number.isNaN(criado) || !d || !objeto(d.ajustes) || !TABELAS.every((t) => Array.isArray(d[t]) || (d[t] === undefined && !DE_SEMPRE.includes(t)))) throw new BackupInvalido(INCOMPLETO)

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
    return ((d![tabela] ?? []) as unknown[]).flatMap((item) => {
      const r = objeto(item)
      const bom = r && campos(r)
      if (!bom || typeof r.em !== 'number' || !Number.isFinite(r.em)) {
        ignorados++
        return []
      }
      return [{ ...bom, em: acertar(r.em) }]
    })
  }
  const inteiro = (n: unknown, de: number, ate: number): n is number => Number.isInteger(n) && (n as number) >= de && (n as number) <= ate
  /** Dia corrido possível: do começo do app até um dia depois do backup. */
  const dia = (n: unknown): n is number => inteiro(n, COMECO / DIA, Math.ceil(teto / DIA))
  const trechoValido = (s: unknown) => {
    const t = typeof s === 'string' ? lerTrecho(s) : null
    return t && codigoTrecho(t)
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
      const ref = trechoValido(r.ref)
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
    respostas: ler('respostas', (r) =>
      typeof r.id === 'string' && /^[a-z-]{1,30}-\d{3}$/.test(r.id) && TEMAS.includes(r.tema as Tema) && NIVEIS.includes(r.nivel as Nivel) && typeof r.certa === 'boolean'
        ? { id: r.id, tema: r.tema as Tema, nivel: r.nivel as Nivel, certa: r.certa }
        : null,
    ),
    partidas: ler('partidas', (r) => {
      if (!JOGOS.includes(r.jogo as Jogo) || !dia(r.dia) || !inteiro(r.pontos, 0, 10_000) || !inteiro(r.total, 0, 1000) || !inteiro(r.certas, 0, r.total)) return null
      return {
        jogo: r.jogo as Jogo,
        dia: r.dia,
        pontos: r.pontos,
        certas: r.certas,
        total: r.total,
        ...(typeof r.modo === 'string' && /^[a-z0-9-]{1,20}$/.test(r.modo) && { modo: r.modo }),
        ...(inteiro(r.poucasDicas, 0, r.total) && { poucasDicas: r.poucasDicas }),
      }
    }),
    vistos: ler('vistos', (r) => (typeof r.item === 'string' && /^[a-z]{1,20}\/[a-z0-9-]{1,60}$/.test(r.item) ? { item: r.item } : null)),
    dias: ler('dias', (r) => (dia(r.dia) ? { dia: r.dia } : null)),
    planos: ler('planos', (r) => {
      // O começo pode ser anterior ao app: quem adianta a leitura leva a data para trás.
      const data = (n: unknown): n is number => inteiro(n, COMECO / DIA - 400, teto / DIA + 800)
      if (!PLANOS.includes(r.id as IdPlano) || !data(r.inicio) || !Array.isArray(r.depois)) return null
      return { id: r.id as IdPlano, inicio: r.inicio, ...(data(r.fim) && { fim: r.fim }), depois: [...new Set(r.depois.flatMap((t) => trechoValido(t) ?? []))] }
    }),
    lidosNoPlano: ler('lidosNoPlano', (r) => {
      const t = trechoValido(r.t)
      return t && PLANOS.includes(r.plano as IdPlano) ? { plano: r.plano as IdPlano, t } : null
    }),
  }
  // Um item repetido no arquivo segue as mesmas regras de juntar.
  const { guardado, naoCouberam } = juntar(NADA, lido)
  if (!quantos(guardado)) throw new BackupInvalido('Este backup não traz nada que dê para guardar.')
  const medalhas = Array.isArray(d.medalhas) ? MEDALHAS.map((m) => m.id).filter((id) => (d.medalhas as unknown[]).includes(id)) : undefined
  return { criadoEm, guardado, ajustes: limparAjustes(d.ajustes), medalhas, ignorados: ignorados + naoCouberam.length, datasAcertadas }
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
const primeiro = <T extends { em: number }>(a: T, b: T) => (b.em < a.em ? b : a)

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
    leituras: unir((x) => x.cap, a.leituras, b.leituras, primeiro),
    // Respostas e partidas são história: a mesma nunca conta duas vezes, e nenhuma muda.
    respostas: unir((x) => `${x.id}@${x.em}`, a.respostas, b.respostas, (x) => x),
    partidas: unir((x) => `${x.jogo}@${x.em}`, a.partidas, b.partidas, (x) => x),
    vistos: unir((x) => x.item, a.vistos, b.vistos, maisNovo),
    dias: unir((x) => String(x.dia), a.dias, b.dias, primeiro),
    planos: unir((x) => x.id, a.planos, b.planos, maisNovo),
    lidosNoPlano: unir((x) => `${x.plano}/${x.t}`, a.lidosNoPlano, b.lidosNoPlano, primeiro),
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
const porChave = (t: Tabela, g: Guardado) => new Map(g[t].map((r) => [String(chaveNoBanco(t, r)), r as Registro]))
function iguais(a?: object, b?: object): boolean {
  if (!a || !b) return a === b
  const [x, y] = [a, b] as Record<string, unknown>[]
  return Object.keys({ ...x, ...y }).every((k) => JSON.stringify(x[k]) === JSON.stringify(y[k]))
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
