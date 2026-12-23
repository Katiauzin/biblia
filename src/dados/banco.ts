import Dexie, { type EntityTable, type Table } from 'dexie'
import { useSyncExternalStore } from 'react'
import { diaCorrido } from '@/nucleo/calendario'
import type { Fio } from '@/nucleo/fio'
import type { PlanoAtivo } from '@/nucleo/planos'
import { aoCumprir, type Missao } from '@/nucleo/missoes'
import { diasDasLeituras } from '@/nucleo/progresso'
import { codigo } from '@/nucleo/referencia'
import { errosDoQuiz, naVersaoDoApp, type Revisao } from '@/nucleo/rever'
import type { Ref } from '@/nucleo/tipos'
import { codigoTrecho, compararTrechos, lerTrecho, type Trecho } from '@/nucleo/trecho'
import { juntarTextos, NOTA_MAX, type Cor, type DiaAtivo, type Favorito, type Leitura, type LidoNoPlano, type Marcacao, type Nota, type Partida, type Posicao, type Resposta, type Visto } from '@/nucleo/guardados'

export * from '@/nucleo/guardados'

class Banco extends Dexie {
  marcacoes!: EntityTable<Marcacao, 'ref'>
  favoritos!: EntityTable<Favorito, 'ref'>
  notas!: EntityTable<Nota, 'ref'>
  posicoes!: EntityTable<Posicao, 'livro'>
  leituras!: EntityTable<Leitura, 'cap'>
  respostas!: Table<Resposta, [string, number]>
  partidas!: Table<Partida, [string, number]>
  vistos!: EntityTable<Visto, 'item'>
  dias!: EntityTable<DiaAtivo, 'dia'>
  planos!: EntityTable<PlanoAtivo, 'id'>
  lidosNoPlano!: Table<LidoNoPlano, [string, string]>
  fios!: EntityTable<Fio, 'dia'>
  rever!: EntityTable<Revisao, 'item'>
  constructor() {
    super('graoagrao')
    this.version(1).stores({
      marcacoes: 'ref, cor, em',
      favoritos: 'ref, em',
      notas: 'ref, em',
      posicoes: 'livro, em',
      leituras: 'cap, em',
    })
    this.version(2)
      .stores({
        respostas: '[id+em], em',
        partidas: '[jogo+em], [jogo+dia], em',
        vistos: 'item',
        dias: 'dia',
        planos: 'id',
        lidosNoPlano: '[plano+t], plano',
      })
      // Quem já lia no app começa com os dias em que terminou capítulos.
      .upgrade(async (t) => t.table('dias').bulkPut(diasDasLeituras(await t.table<Leitura>('leituras').toArray())))
    this.version(3)
      .stores({ fios: 'dia', rever: 'item, vence' })
      // As perguntas do quiz que a pessoa errou por último já são o começo da lista de rever.
      .upgrade(async (t) => t.table('rever').bulkPut(errosDoQuiz(await t.table<Resposta>('respostas').toArray(), diaCorrido(new Date()))))
    // Vale para toda leitura, e assim nenhuma tela procura o texto de uma versão que não existe mais.
    // O Dexie também chama com nada, quando o item pedido não existe.
    this.rever.hook('reading', (r?: Revisao) => r && naVersaoDoApp(r))
  }
}

export const banco = new Banco()

let aberturas = 0
/** Depois de uma falha ao abrir, o Dexie só tenta de novo se for fechado antes. */
export function reabrir() {
  aberturas++
  banco.close({ disableAutoOpen: false })
}

/**
 * Lê ou grava, com uma segunda tentativa. O iPhone derruba a ligação com o banco quando o app fica em segundo plano,
 * e a primeira coisa que a tela pede ao voltar falha.
 */
export async function insistir<T>(f: () => PromiseLike<T>): Promise<T> {
  const antes = aberturas
  try {
    return await f()
  } catch {
    // Quando várias leituras falham juntas, só a primeira reabre: fechar de novo derrubaria a segunda tentativa dela.
    if (aberturas === antes) reabrir()
    return f()
  }
}

/** O que está guardado ajuda, mas a tela não espera por ele: sem resposta logo, segue com a reserva. */
export const semEsperar = <T,>(p: Promise<T>, reserva: T) => Promise.race([p.catch(() => reserva), new Promise<T>((ok) => setTimeout(ok, 1500, reserva))])

let falhou = false
const ouvintes = new Set<() => void>()
export const naoGuarda = () => falhou
/** Verdade quando o navegador não deixa guardar nada, como em algumas abas privadas. */
export const useNaoGuarda = () =>
  useSyncExternalStore(
    (f) => {
      ouvintes.add(f)
      return () => ouvintes.delete(f)
    },
    naoGuarda,
    () => false,
  )

let pediu = false
/** Toda gravação passa por aqui, em uma transação só. Devolve false se o aparelho não deixou guardar. */
export async function gravar(f: () => Promise<unknown>): Promise<boolean> {
  try {
    await insistir(f)
    if (falhou) {
      falhou = false
      ouvintes.forEach((o) => o())
    }
    if (!pediu) {
      pediu = true
      void navigator.storage?.persist?.().catch(() => false)
    }
    return true
  } catch {
    if (!banco.isOpen()) reabrir()
    falhou = true
    ouvintes.forEach((o) => o())
    return false
  }
}

/** Pinta os versículos. Sem cor, tira a marcação. */
export const marcar = (refs: Ref[], cor: Cor | null) =>
  gravar(() => {
    const ids = refs.map(codigo)
    const em = Date.now()
    return cor ? banco.marcacoes.bulkPut(ids.map((ref) => ({ ref, cor, em }))) : banco.marcacoes.bulkDelete(ids)
  })

export const favoritar = (refs: Ref[], sim: boolean) =>
  gravar(() => {
    const ids = refs.map(codigo)
    const em = Date.now()
    return sim ? banco.favoritos.bulkPut(ids.map((ref) => ({ ref, em }))) : banco.favoritos.bulkDelete(ids)
  })

export type NotaAtual = Pick<Nota, 'texto' | 'em'>
export const SEM_NOTA: NotaAtual = { texto: '', em: 0 }

/**
 * Guarda a anotação de um trecho e devolve como ela ficou. Texto vazio apaga. Nulo se não deu para guardar.
 * `base` é a anotação que a pessoa estava vendo: se ela mudou em outra aba nesse meio-tempo, as duas são juntadas.
 * Quando não cabem juntas, nada muda e a resposta é nula: cortar seria perder.
 * `em` é a data de uma anotação que volta como era. Sem ele, ou se as duas foram juntadas, a data é a de agora.
 */
export async function anotar(trecho: Trecho, texto: string, base?: NotaAtual, em?: number): Promise<NotaAtual | null> {
  const ref = codigoTrecho(trecho)
  const meu = texto.trim()
  let ficou: NotaAtual | null = SEM_NOTA
  const deu = await gravar(() =>
    banco.transaction('rw', banco.notas, async () => {
      const la = await banco.notas.get(ref)
      const novo = base && la && la.texto !== base.texto ? juntarTextos(la.texto, meu) : meu
      if (novo === null || novo.length > NOTA_MAX) return void (ficou = null)
      if (!novo) return banco.notas.delete(ref)
      if (novo === la?.texto) return void (ficou = { texto: novo, em: la.em })
      ficou = { texto: novo, em: (novo === meu && em) || Date.now() }
      return banco.notas.put({ ref, ...ficou })
    }),
  )
  return deu ? ficou : null
}

export const guardarPosicao = (l: string, c: number, v: number) => gravar(() => banco.posicoes.put({ livro: l, c, v, em: Date.now() }))

/**
 * Conta o dia em que a pessoa leu ou jogou. Vale a primeira vez de cada dia.
 * `marca`: foi um capítulo ou um trecho de plano marcado como lido, que ela ainda pode desfazer. Qualquer outra coisa conta o dia de vez.
 */
export async function contarDia(quando = new Date(), marca = false) {
  const dia = diaCorrido(quando)
  const ja = await banco.dias.get(dia)
  if (!ja) await banco.dias.put({ dia, em: quando.getTime(), ...(marca && { soMarcas: true }) })
  else if (ja.soMarcas && !marca) await banco.dias.put({ dia, em: ja.em })
}

/** Guarda uma missão do dia que a pessoa acabou de cumprir. Precisa de uma transação que alcance `partidas`. */
export async function cumprir(qual: Missao, quando = new Date()) {
  const dia = diaCorrido(quando)
  const deHoje = await banco.partidas.where('[jogo+dia]').equals(['missao', dia]).toArray()
  let em = quando.getTime()
  for (const { modo, pontos } of aoCumprir(deHoje, qual)) {
    while (await banco.partidas.get(['missao', em])) em++
    await banco.partidas.add({ jogo: 'missao', modo, dia, em, pontos, certas: 1, total: 1 })
  }
}

/** A primeira hora do dia. */
export const manha = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()

/** O que há guardado com a data de hoje. Uma missão não entra: ela só conta que outra coisa foi feita. */
async function deHoje(agora: Date, tabelas: unknown[]): Promise<boolean> {
  const n = (t: Table) => t.filter((x: { em: number; jogo?: string }) => x.em >= manha(agora) && x.jogo !== 'missao').count()
  return (await Promise.all(tabelas.map((t) => n(t as Table)))).some(Boolean)
}
/** As tabelas que `descontarLeitura` olha e muda. */
export const DO_DIA = [banco.leituras, banco.lidosNoPlano, banco.dias, banco.partidas, banco.respostas, banco.vistos, banco.fios]
/**
 * Quem marcou uma leitura sem querer e desfez não leu: a missão de ler volta a esperar, se não sobrou outra leitura de hoje,
 * e o dia sai, se só marcas o contaram e não sobrou nenhuma. Chame depois de tirar a marca, na mesma transação.
 */
export async function descontarLeitura(agora: Date) {
  const hoje = await banco.dias.get(diaCorrido(agora))
  // O Fio do dia vale como leitura, e não é marca: nada o desfaz.
  const fio = (await banco.fios.get(diaCorrido(agora)))?.passo === 'pronto'
  const fez = fio || (await deHoje(agora, [banco.leituras, banco.lidosNoPlano, banco.partidas, banco.respostas, banco.vistos]))
  // O dia foi contado de vez, e nada de hoje está guardado: a pessoa releu um capítulo, ou leu em um plano que depois parou.
  if (hoje && !hoje.soMarcas && !fez) return
  if (!fio && !(await deHoje(agora, [banco.leituras, banco.lidosNoPlano])))
    await banco.partidas
      .where('[jogo+dia]')
      .equals(['missao', diaCorrido(agora)])
      .filter((p) => p.modo === 'ler' || p.modo === 'todas')
      .delete()
  if (hoje?.soMarcas && !fez) await banco.dias.delete(hoje.dia)
}

export const marcarLido = (l: string, c: number, sim = true) =>
  gravar(() =>
    banco.transaction('rw', DO_DIA, async () => {
      const cap = `${l}.${c}`
      const agora = new Date()
      const lida = await banco.leituras.get(cap)
      if (sim) {
        if (!lida) await banco.leituras.add({ cap, em: agora.getTime() })
        else if (lida.doPlano) await banco.leituras.put({ cap, em: lida.em })
        // Reler o que foi lido em outro dia não deixa registro: conta o dia de vez.
        await cumprir('ler', agora)
        return contarDia(agora, !lida || lida.em >= manha(agora))
      }
      await banco.leituras.delete(cap)
      if (lida && lida.em >= manha(agora)) await descontarLeitura(agora)
    }),
  )

type Tabela = 'marcacoes' | 'favoritos' | 'notas'
/** Apaga e devolve como desfazer. */
export async function apagar(tabela: Tabela, ref: string): Promise<(() => Promise<boolean>) | null> {
  const antes = await insistir(() => banco.table(tabela).get(ref)).catch(() => undefined)
  if (!antes || !(await gravar(() => banco[tabela].delete(ref)))) return null
  return async () => {
    const la = await insistir(() => banco.table(tabela).get(ref)).catch(() => undefined)
    if (!la) return gravar(() => banco.table(tabela).put(antes))
    // Entre apagar e desfazer, a pessoa guardou outra coisa aqui. A anotação nova fica junto com a que volta.
    const trecho = tabela === 'notas' && lerTrecho(ref)
    return !trecho || Boolean(await anotar(trecho, (antes as Nota).texto, SEM_NOTA))
  }
}

export interface DoCapitulo {
  marcas: Map<number, Cor>
  favoritos: Set<number>
  /** Na ordem do capítulo: a do capítulo inteiro vem primeiro. */
  notas: NotaDoCapitulo[]
}
export interface NotaDoCapitulo extends Nota {
  trecho: Trecho
}
export const VAZIO: DoCapitulo = { marcas: new Map(), favoritos: new Set(), notas: [] }

/** Tudo o que a pessoa guardou em um capítulo. */
export async function doCapitulo(l: string, c: number): Promise<DoCapitulo> {
  const p = `${l}.${c}.`
  const v = (ref: string) => Number(ref.slice(p.length))
  const [m, f, n, doTodo] = await insistir(() =>
    Promise.all([
      banco.marcacoes.where('ref').startsWith(p).toArray(),
      banco.favoritos.where('ref').startsWith(p).toArray(),
      banco.notas.where('ref').startsWith(p).toArray(),
      banco.notas.get(`${l}.${c}`),
    ]),
  )
  return {
    marcas: new Map(m.map((x) => [v(x.ref), x.cor])),
    favoritos: new Set(f.map((x) => v(x.ref))),
    notas: [...(doTodo ? [doTodo] : []), ...n]
      .flatMap((x) => {
        const trecho = lerTrecho(x.ref)
        return trecho ? [{ ...x, trecho }] : []
      })
      .sort((a, b) => compararTrechos(a.trecho, b.trecho)),
  }
}

/** Onde a pessoa parou em cada livro, do mais recente ao mais antigo. Uma hora que ainda vai chegar é de quando o relógio do aparelho estava errado: vai para o fim. */
export async function posicoesRecentes(): Promise<Posicao[]> {
  const todas = await insistir(() => banco.posicoes.orderBy('em').reverse().toArray())
  const agora = Date.now()
  return [...todas.filter((p) => p.em <= agora), ...todas.filter((p) => p.em > agora)]
}

/** Última posição de leitura, de qualquer livro. */
export const ultimaPosicao = async (): Promise<Posicao | undefined> => (await posicoesRecentes())[0]

export async function capitulosLidos(l: string): Promise<Set<number>> {
  const p = `${l}.`
  return new Set((await insistir(() => banco.leituras.where('cap').startsWith(p).toArray())).map((x) => Number(x.cap.slice(p.length))))
}

/** Compara dois códigos, de versículo ou de trecho, na ordem da Bíblia. */
export function naOrdem(a: { ref: string }, b: { ref: string }): number {
  const x = lerTrecho(a.ref)
  const y = lerTrecho(b.ref)
  if (!x || !y) return x ? -1 : y ? 1 : 0
  return compararTrechos(x, y)
}
