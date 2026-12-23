import { liaNaQueSaiu, limparAjustes, type Ajustes } from './ajustes'
import { diaCorrido } from './calendario'
import { fioQueFica, PASSOS, type Passo } from './fio'
import { ATIVIDADES, CORES, juntarTextos, NOTA_MAX, type Atividade, type Cor, type Guardado, type Leitura, type LidoNoPlano, type Nota } from './guardados'
import { NIVEIS, TEMAS, type Nivel, type Tema } from './perguntas'
import { PLANOS, type IdPlano, type PlanoAtivo } from './planos'
import { diasDasLeituras, MEDALHAS } from './progresso'
import { codigo, lerCodigo } from './referencia'
import { INTERVALOS, ITEM, naVersaoDoApp, qualFica } from './rever'
import { codigoTrecho, lerTrecho } from './trecho'
import { IDS_VERSOES, type IdVersao } from './versoes'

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
  fios: ['dia'],
  rever: ['item'],
}
export const TABELAS = Object.keys(CHAVE) as Tabela[]
/** As que já existiam no primeiro backup. As outras podem faltar em um arquivo antigo. */
const DE_SEMPRE: readonly Tabela[] = ['marcacoes', 'favoritos', 'notas', 'posicoes', 'leituras']
export const NADA: Guardado = { marcacoes: [], favoritos: [], notas: [], posicoes: [], leituras: [], respostas: [], partidas: [], vistos: [], dias: [], planos: [], lidosNoPlano: [], fios: [], rever: [] }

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
  /** Feito quando a pessoa lia em uma versão que saiu do app. O arquivo que não diz a versão é do tempo em que só havia aquela. */
  daQueSaiu: boolean
  /** Itens com defeito, que ficaram de fora. */
  ignorados: number
  /** Itens bons com data impossível. Ela é acertada ou, quando diz qual é o item, fica como está. */
  datasAcertadas: number
}

const DIA = 86_400_000
/** O app não existia antes disso. A hora exata marca também os trechos de um plano já terminado que a pessoa começou de novo. */
export const COMECO = Date.UTC(2026, 0, 1)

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
  // Se o backup parece vir do futuro, o relógio errado pode ser o deste aparelho: vale o mais adiantado dos dois.
  const teto = Math.min((criadoEm ?? Math.max(criado, agora)) + DIA, 8.64e15)
  const inteiro = (n: unknown, de: number, ate: number): n is number => Number.isInteger(n) && (n as number) >= de && (n as number) <= ate

  let acertou = false
  const possivel = (em: number) => em >= COMECO && em <= teto
  const doBackup = criadoEm ?? COMECO + 1
  function hora(tabela: Tabela, r: Record<string, unknown>): number | null {
    const { em } = r
    if (typeof em !== 'number' || !Number.isFinite(em)) return null
    if (possivel(em)) return em
    acertou = true
    // A hora de uma resposta ou partida diz qual ela é. Mesmo errada, fica: outra hora faria dela uma segunda partida, aqui ou em qualquer aparelho que já a tenha.
    if (CHAVE[tabela].includes('em') || tabela === 'dias') return em
    // Um lugar de leitura sem data certa não passa na frente dos outros.
    return tabela === 'posicoes' ? COMECO + 1 : doBackup
  }
  const diaPossivel = (n: unknown): n is number => inteiro(n, COMECO / DIA, Math.ceil(teto / DIA))
  /** Um dia impossível passa a ser o da hora do item ou, se ela também não serve, o do backup. */
  function doDia(em: number): number {
    acertou = true
    return Math.max(COMECO / DIA, diaCorrido(new Date(possivel(em) ? em : doBackup)))
  }
  /** Copia só os campos conhecidos. O resto do arquivo não passa daqui. */
  function ler<T>(tabela: Tabela, campos: (r: Record<string, unknown>, em: number) => T | null): (T & { em: number })[] {
    return ((d![tabela] ?? []) as unknown[]).flatMap((item) => {
      acertou = false
      const r = objeto(item)
      const em = r && hora(tabela, r)
      const bom = r && em !== null && campos(r, em)
      if (!bom) {
        ignorados++
        return []
      }
      if (acertou) datasAcertadas++
      return [{ ...bom, em }]
    })
  }
  const trechoValido = (s: unknown) => {
    const t = typeof s === 'string' ? lerTrecho(s) : null
    return t && codigoTrecho(t)
  }
  const versiculo = (s: unknown) => {
    const r = typeof s === 'string' ? lerCodigo(s) : null
    return r && codigo(r)
  }

  /** A primeira e a última palavra de uma escolha, quando fazem sentido. */
  const palavras = (r: Record<string, unknown>) => (inteiro(r.de, 0, 200) && inteiro(r.ate, r.de, 200) ? { de: r.de, ate: r.ate } : {})

  const leituras = ler('leituras', (r) => {
    const p = typeof r.cap === 'string' ? lerCodigo(`${r.cap}.1`) : null
    return p && { cap: `${p.l}.${p.c}`, ...(r.doPlano === true && { doPlano: true as const }) }
  })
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
    leituras,
    respostas: ler('respostas', (r) =>
      typeof r.id === 'string' && /^[a-z-]{1,30}-\d{3}$/.test(r.id) && TEMAS.includes(r.tema as Tema) && NIVEIS.includes(r.nivel as Nivel) && typeof r.certa === 'boolean'
        ? { id: r.id, tema: r.tema as Tema, nivel: r.nivel as Nivel, certa: r.certa }
        : null,
    ),
    partidas: ler('partidas', (r, em) => {
      if (!ATIVIDADES.includes(r.jogo as Atividade) || !Number.isInteger(r.dia) || !inteiro(r.pontos, 0, 10_000) || !inteiro(r.total, 0, 1000) || !inteiro(r.certas, 0, r.total)) return null
      const possivel = diaPossivel(r.dia)
      return {
        jogo: r.jogo as Atividade,
        dia: possivel ? (r.dia as number) : doDia(em),
        pontos: r.pontos,
        certas: r.certas,
        total: r.total,
        // O desafio de um dia que não existiu vira um jogo comum: os pontos ficam, e ele não toma o lugar do desafio de outro dia.
        ...(typeof r.modo === 'string' && /^[a-z0-9-]{1,20}$/.test(r.modo) && (possivel || r.modo !== 'dia') && { modo: r.modo }),
        ...(inteiro(r.poucasDicas, 0, r.total) && { poucasDicas: r.poucasDicas }),
      }
    }),
    vistos: ler('vistos', (r) => (typeof r.item === 'string' && /^[a-z]{1,20}\/[a-z0-9-]{1,60}$/.test(r.item) ? { item: r.item } : null)),
    // O primeiro formato não trazia os dias. Eles saem das leituras, como na atualização do banco do aparelho.
    dias: d.dias
      ? ler('dias', (r) => {
          if (!Number.isInteger(r.dia)) return null
          // Um dia impossível também fica: trocado pelo dia do backup, cada backup traria um dia a mais.
          acertou ||= !diaPossivel(r.dia)
          return { dia: r.dia as number, ...(r.soMarcas === true && { soMarcas: true as const }) }
        })
      : diasDasLeituras(leituras),
    planos: ler('planos', (r, em) => {
      // O começo pode ser anterior ao app: quem adianta a leitura leva a data para trás.
      const data = (n: unknown): n is number => inteiro(n, COMECO / DIA - 400, teto / DIA + 800)
      if (!PLANOS.includes(r.id as IdPlano) || !Number.isInteger(r.inicio) || !Array.isArray(r.depois)) return null
      // A hora em que recomeçou diz qual é a volta e fica como está, mesmo adiantada.
      const voltas = Array.isArray(r.voltas) ? [...new Set(r.voltas.filter((n): n is number => Number.isSafeInteger(n) && n >= 0))] : []
      return { id: r.id as IdPlano, inicio: data(r.inicio) ? r.inicio : doDia(em), ...(data(r.fim) && { fim: r.fim }), ...(voltas.length && { voltas }), depois: [...new Set(r.depois.flatMap((t) => trechoValido(t) ?? []))] }
    }),
    lidosNoPlano: ler('lidosNoPlano', (r) => {
      const t = trechoValido(r.t)
      return t && PLANOS.includes(r.plano as IdPlano) ? { plano: r.plano as IdPlano, t } : null
    }),
    fios: ler('fios', (r, em) => {
      const ref = versiculo(r.ref)
      if (!ref || !Number.isInteger(r.dia) || !PASSOS.includes(r.passo as Passo)) return null
      return { dia: diaPossivel(r.dia) ? r.dia : doDia(em), ref, passo: r.passo as Passo, ...(IDS_VERSOES.includes(r.versao as IdVersao) && { versao: r.versao as IdVersao }), ...palavras(r) }
    }),
    rever: ler('rever', (r, em) => {
      if (typeof r.item !== 'string' || !ITEM.test(r.item) || !inteiro(r.passo, 0, INTERVALOS.length) || !Number.isInteger(r.vence)) return null
      const x = objeto(r.decor)
      // Um dia que nunca chegaria esconderia o item para sempre.
      const vence = inteiro(r.vence, COMECO / DIA, Math.ceil(teto / DIA) + INTERVALOS.at(-1)!) ? r.vence : doDia(em)
      const decor = x && inteiro(x.feito, 0, 4) && typeof x.versao === 'string' && { feito: x.feito, versao: x.versao as IdVersao, ...palavras(x) }
      if (r.item.startsWith('decor/') && !decor) return null
      return naVersaoDoApp({ item: r.item, passo: r.passo, vence, em, ...(diaPossivel(r.visto) && { visto: r.visto }), ...(decor && { decor }), ...(r.fora === true && { fora: true as const }) })
    }),
  }
  // Um item repetido no arquivo segue as mesmas regras de juntar.
  const { guardado, naoCouberam } = juntar(NADA, lido)
  if (!quantos(guardado)) throw new BackupInvalido('Este backup não traz nada que dê para guardar.')
  const medalhas = Array.isArray(d.medalhas) ? MEDALHAS.map((m) => m.id).filter((id) => (d.medalhas as unknown[]).includes(id)) : undefined
  return { criadoEm, guardado, ajustes: limparAjustes(d.ajustes), medalhas, daQueSaiu: liaNaQueSaiu(d.ajustes) ?? true, ignorados: ignorados + naoCouberam.length, datasAcertadas }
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

const voltaDeAgora = (p?: PlanoAtivo) => p?.voltas?.at(-1)
/** `p` ficou em uma volta que a pessoa já encerrou em `outro`. Quem recomeçou nos dois aparelhos, cada um por si, está na mesma. */
const jaPassou = (p: PlanoAtivo | undefined, outro?: PlanoAtivo) =>
  outro?.voltas !== undefined && (p?.voltas === undefined || outro.voltas.slice(0, -1).includes(voltaDeAgora(p)!))

/** O plano de quem está na volta mais nova. Na mesma volta, a escolha mais recente de como seguir. */
function planoQueFica(a: PlanoAtivo, b: PlanoAtivo): PlanoAtivo {
  const fica = jaPassou(a, b) ? b : jaPassou(b, a) ? a : maisNovo(a, b)
  if (!fica.voltas) return fica
  const encerradas = [a, b].flatMap((p) => p.voltas?.slice(0, -1) ?? [])
  return { ...fica, voltas: [...new Set(encerradas)].sort((x, y) => x - y).concat(voltaDeAgora(fica)!) }
}

/** O que `meu` leu em um plano antes desta hora é de uma volta que já passou. */
function comecoDaVolta(id: IdPlano, meu: Guardado, outro: Guardado): number {
  const [m, o] = [meu, outro].map((g) => g.planos.find((p) => p.id === id))
  if (m?.voltas || o?.voltas) return jaPassou(m, o) ? voltaDeAgora(o)! : -Infinity
  // Nenhum dos dois guardou quando recomeçou. Os trechos com a hora COMECO contam que houve uma volta antes desta,
  // e ela começou, no mais tardar, na hora mais antiga que veio depois deles. Na dúvida, conta como lido.
  const lados = [meu, outro].flatMap((g) => {
    const plano = g.planos.find((p) => p.id === id)
    const lidos = g.lidosNoPlano.filter((x) => x.plano === id).map((x) => x.em)
    return plano ? [{ em: plano.em, lidos, deNovo: lidos.includes(COMECO) }] : []
  })
  if (!lados.length || !lados.reduce(maisNovo).deNovo) return -Infinity
  return Math.min(...lados.filter((l) => l.deNovo).flatMap((l) => [l.em, ...l.lidos.filter((em) => em !== COMECO)]))
}
/** Os trechos lidos em `meu`. Os de uma volta que já passou só provam que foram lidos um dia. */
const lidosNaVolta = (meu: Guardado, outro: Guardado): LidoNoPlano[] => {
  const desde = new Map(PLANOS.map((id) => [id, comecoDaVolta(id, meu, outro)]))
  return meu.lidosNoPlano.map((x) => (x.em < desde.get(x.plano)! ? { ...x, em: COMECO } : x))
}

/** Cada leitura, da Bíblia e dos planos, e quando foi. */
const horas = (leituras: Leitura[], nosPlanos: LidoNoPlano[]): [string, number][] => [...leituras.map((x): [string, number] => [x.cap, x.em]), ...nosPlanos.map((x): [string, number] => [`${x.plano}/${x.t}`, x.em])]

/**
 * Soma o backup ao que já está no aparelho. Repetir com o mesmo backup não muda mais nada.
 * Quando duas anotações juntas passariam de NOTA_MAX, a do aparelho fica como está e a do
 * backup volta em `naoCouberam`, para a tela mostrar o texto inteiro. Nada é cortado.
 */
export function juntar(a: Guardado, b: Guardado): { guardado: Guardado; naoCouberam: Nota[] } {
  const naoCouberam: Nota[] = []
  // Quem leu na Bíblia em um dos aparelhos leu, mesmo que no outro só tenha marcado no plano.
  const leituras = unir((x) => x.cap, a.leituras, b.leituras, (x, y) => ({ cap: x.cap, em: primeiro(x, y).em, ...(x.doPlano && y.doPlano && { doPlano: true as const }) }))
  const lidosNoPlano = unir((x) => `${x.plano}/${x.t}`, lidosNaVolta(a, b), lidosNaVolta(b, a), (x, y) => (x.em === COMECO ? y : y.em === COMECO ? x : primeiro(x, y)))
  // Uma leitura que passou a ter data mais antiga não prova mais que a pessoa leu naquele dia. O dia fica de vez.
  const quando = new Map(horas(leituras, lidosNoPlano))
  const semProva = new Set([a, b].flatMap((g) => horas(g.leituras, g.lidosNoPlano)).flatMap(([k, em]) => (quando.get(k) === em ? [] : [diaCorrido(new Date(em))])))
  const guardado: Guardado = {
    marcacoes: unir((x) => x.ref, a.marcacoes, b.marcacoes, maisNovo),
    favoritos: unir((x) => x.ref, a.favoritos, b.favoritos, maisNovo),
    posicoes: unir((x) => x.livro, a.posicoes, b.posicoes, maisNovo),
    leituras,
    // Respostas e partidas são história: a mesma nunca conta duas vezes, e nenhuma muda.
    respostas: unir((x) => `${x.id}@${x.em}`, a.respostas, b.respostas, (x) => x),
    partidas: unir((x) => `${x.jogo}@${x.em}`, a.partidas, b.partidas, (x) => x),
    vistos: unir((x) => x.item, a.vistos, b.vistos, maisNovo),
    // Se em um dos lados outra coisa também contou o dia, desfazer uma marca não o tira mais.
    dias: unir((x) => String(x.dia), a.dias, b.dias, (x, y) => ({ dia: x.dia, em: Math.min(x.em, y.em), ...(x.soMarcas && y.soMarcas && { soMarcas: true as const }) })).map((x) => (x.soMarcas && semProva.has(x.dia) ? { dia: x.dia, em: x.em } : x)),
    planos: unir((x) => x.id, a.planos, b.planos, planoQueFica),
    lidosNoPlano,
    fios: unir((x) => String(x.dia), a.fios, b.fios, fioQueFica),
    rever: unir((x) => x.item, a.rever, b.rever, qualFica),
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
