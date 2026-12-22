import { diaCorrido } from './calendario'

export const PLANOS = ['ano', 'nt90', 'salmos30'] as const
export type IdPlano = (typeof PLANOS)[number]

/** Um dia do plano: os trechos, como GEN.1 ou PSA.119.1-88, e os minutos de leitura. */
export interface DiaDoPlano {
  t: string[]
  m: number
}
export interface Plano {
  id: IdPlano
  dias: DiaDoPlano[]
}

/** O que fica guardado de cada plano começado. */
export interface PlanoAtivo {
  id: IdPlano
  /** Dia corrido em que o plano contaria como dia 1. Quem segue no próprio ritmo leva esta data para a frente. */
  inicio: number
  /** Só para quem escolheu manter a data final. */
  fim?: number
  /** Trechos que a pessoa deixou para ler depois. Nunca contam como lidos. */
  depois: string[]
  /** Quando começou ou, se já escolheu como seguir depois de uma pausa, quando escolheu. */
  em: number
  /**
   * A hora de cada vez em que a pessoa começou o plano de novo. A última diz em que volta ela está, e as outras já passaram.
   * Falta em quem está na primeira volta e em quem recomeçou antes de o app guardar isto.
   */
  voltas?: number[]
}

/** Trecho lido e quando, em milissegundos. */
export type Lidos = ReadonlyMap<string, number>

export interface Hoje {
  /** O dia do plano, a partir de 1. No plano terminado, o último. */
  dia: number
  trechos: string[]
  /** Os de hoje que ainda não foram lidos. */
  faltam: string[]
  minutos: number
  feito: boolean
  terminou: boolean
  /** A próxima leitura, para quem já fez a de hoje e quer adiantar. */
  adiante: string[]
  /** Dias do plano que ficaram para trás no calendário ou, para quem mantém a data final, dias sem ler. Zero para quem segue no próprio ritmo. */
  parados: number
  /** Dia corrido em que termina, seguindo assim. */
  fim: number
  lidos: number
  total: number
}

/** Divide os pesos em n partes seguidas, o mais parecidas possível. Devolve quantos itens há em cada parte. */
export function repartir(pesos: readonly number[], n: number): number[] {
  const k = Math.min(n, pesos.length)
  if (k < 1) return []
  const soma = [0]
  for (const p of pesos) soma.push(soma.at(-1)! + p)
  const alvo = soma.at(-1)! / k
  const N = pesos.length
  let antes = new Float64Array(N + 1).fill(Infinity)
  antes[0] = 0
  const de: Int32Array[] = []
  for (let parte = 1; parte <= k; parte++) {
    const agora = new Float64Array(N + 1).fill(Infinity)
    const veio = new Int32Array(N + 1)
    for (let i = parte; i <= N - (k - parte); i++) {
      for (let j = i - 1; j >= parte - 1; j--) {
        const d = soma[i] - soma[j] - alvo
        if (d > 0 && d * d >= agora[i]) break
        const custo = antes[j] + d * d
        if (custo < agora[i]) {
          agora[i] = custo
          veio[i] = j
        }
      }
    }
    de.push(veio)
    antes = agora
  }
  const r: number[] = []
  for (let i = N, parte = k; parte > 0; parte--) {
    const j = de[parte - 1][i]
    r.unshift(i - j)
    i = j
  }
  return r
}

const doDia = (ms: number) => diaCorrido(new Date(ms))

const divisoes = new Map<IdPlano, { chave: string; n: number }>()
/** Quantos trechos ler hoje para acabar em `dias` dias. A conta é pesada e só muda de um dia para o outro: fica guardada, e o toque não espera por ela. */
function parteDeHoje(id: IdPlano, abertos: readonly { x: string; m: number }[], dias: number): number {
  const chave = `${dias} ${abertos.map((a) => a.x).join()}`
  let r = divisoes.get(id)
  if (r?.chave !== chave) divisoes.set(id, (r = { chave, n: repartir(abertos.map((a) => a.m), dias)[0] }))
  return r.n
}

/** A leitura de hoje. Ler adiantado ou fora de ordem conta, e nada aparece como atraso. */
export function leituraDeHoje(plano: Plano, ativo: PlanoAtivo, lidos: Lidos, hoje: number): Hoje {
  const depois = new Set(ativo.depois)
  const todos = plano.dias.flatMap((d) => d.t)
  const feito = (t: string) => lidos.has(t) || depois.has(t)
  const nLidos = todos.filter((t) => lidos.has(t)).length
  const completo = (d: DiaDoPlano) => d.t.every(feito)
  const abertos = plano.dias.filter((d) => !completo(d)).length
  const proximo = plano.dias.findIndex((d) => !completo(d))
  const base = { lidos: nLidos, total: todos.length, adiante: plano.dias[proximo]?.t.filter((t) => !feito(t)) ?? [] }
  /** Terminou o dia do plano hoje: o próximo é só para quem quiser adiantar. */
  const acabouHoje = plano.dias.findLastIndex((d) => completo(d) && d.t.some((t) => lidos.has(t) && doDia(lidos.get(t)!) === hoje))

  if (ativo.fim !== undefined && ativo.fim >= hoje) {
    const abertosAntes = plano.dias.flatMap((d) => {
      const t = d.t.filter((x) => !depois.has(x) && !(lidos.has(x) && doDia(lidos.get(x)!) < hoje))
      return t.map((x) => ({ x, m: d.m / d.t.length }))
    })
    if (abertosAntes.length) {
      const n = parteDeHoje(plano.id, abertosAntes, ativo.fim - hoje + 1)
      const parte = abertosAntes.slice(0, n)
      const faltam = parte.map((a) => a.x).filter((x) => !lidos.has(x))
      const dia = Math.min(plano.dias.length, plano.dias.length - (ativo.fim - hoje))
      // A cada dia sem ler, os que restam ficam maiores: quem parou de novo pode escolher outra vez.
      const parados = faltam.length ? Math.max(0, hoje - doDia(Math.max(ativo.em, ...lidos.values())) - 1) : 0
      return { ...base, dia: Math.max(1, dia), trechos: parte.map((a) => a.x), faltam, minutos: Math.max(1, Math.round(parte.reduce((s, a) => s + a.m, 0))), feito: !faltam.length, terminou: !abertos, parados, fim: ativo.fim }
    }
  }

  const i = acabouHoje >= 0 || proximo < 0 ? Math.max(acabouHoje, proximo < 0 ? plano.dias.length - 1 : 0) : proximo
  const d = plano.dias[i]
  const faltam = d.t.filter((t) => !feito(t))
  const noCalendario = hoje - ativo.inicio
  return {
    ...base,
    dia: i + 1,
    trechos: d.t,
    faltam,
    minutos: d.m,
    feito: !faltam.length,
    terminou: !abertos,
    parados: abertos && acabouHoje < 0 ? Math.max(0, Math.min(noCalendario, plano.dias.length) - proximo) : 0,
    fim: hoje + abertos - (acabouHoje >= 0 ? 0 : 1),
  }
}

/** Recomeçar de onde parou: a data final anda, e nada fica para trás. */
export const noMeuRitmo = (plano: Plano, a: PlanoAtivo, lidos: Lidos, hoje: number): PlanoAtivo => ({ ...a, fim: undefined, inicio: hoje - leituraDeHoje(plano, { ...a, fim: undefined }, lidos, hoje).dia + 1 })

/** Manter a data final: o que falta é repartido entre os dias que restam. */
export const manterData = (plano: Plano, a: PlanoAtivo): PlanoAtivo => ({ ...a, fim: a.fim ?? a.inicio + plano.dias.length - 1 })

/** Seguir a leitura de hoje: o que ficou para trás vai para "Ler depois", mesmo o que foi lido hoje, que não é a leitura de hoje. */
export function seguirDeHoje(plano: Plano, a: PlanoAtivo, lidos: Lidos, hoje: number): PlanoAtivo {
  const atras = plano.dias.slice(0, Math.max(0, hoje - a.inicio)).flatMap((d) => d.t)
  return { ...a, fim: undefined, depois: [...new Set([...a.depois, ...atras.filter((t) => !(lidos.has(t) && doDia(lidos.get(t)!) < hoje))])] }
}

/** Minutos por dia, se a pessoa mantiver a data final. Nulo quando a data já passou. */
export function minutosMantendo(plano: Plano, a: PlanoAtivo, lidos: Lidos, hoje: number): number | null {
  const fim = a.inicio + plano.dias.length - 1
  if (fim < hoje) return null
  const falta = plano.dias.reduce((s, d) => s + d.m * (d.t.filter((t) => !lidos.has(t) && !a.depois.includes(t)).length / d.t.length), 0)
  return Math.max(1, Math.round(falta / (fim - hoje + 1)))
}
