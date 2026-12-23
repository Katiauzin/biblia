import { BASE, IDS_VERSOES, type IdVersao } from './versoes'

/**
 * O que a pessoa errou ou guardou de cor volta em outro dia, cada vez mais tarde. Nada aqui vira dívida:
 * são poucos por dia, e nenhuma tela diz que algo está atrasado.
 */

/** De quantos em quantos dias um item volta. Depois do último, sai da lista. */
export const INTERVALOS = [1, 3, 7, 15, 30] as const
export const POR_DIA = 5

/** `item` é o lugar dele no conteúdo: quiz/reis-001, vf/criacao-01, decor/JHN.3.16, licao/comeco-1-luz/3. */
export interface Revisao {
  item: string
  /** Quantas vezes seguidas acertou em dias diferentes: o índice do próximo intervalo. */
  passo: number
  /** Dia corrido em que ele volta. */
  vence: number
  em: number
  /** Dia corrido em que a pessoa o reviu por último: conta no limite do dia. */
  visto?: number
  /** Só em decor/: até que passo do Guardar de cor a pessoa chegou, de 0 a 4, e com que versão treinou. Em um versículo longo, `de` e `ate` são a primeira e a última palavra da parte escolhida. */
  decor?: { feito: number; versao: IdVersao; de?: number; ate?: number }
  /** A pessoa tirou da lista, ou ele já passou por todos os intervalos. Fica guardado para outro aparelho não trazer de volta. */
  fora?: true
}

/** Os de hoje: os que esperam há mais tempo primeiro. Os que a pessoa já reviu hoje contam no limite. */
export const deHoje = (itens: readonly Revisao[], hoje: number, max = POR_DIA) =>
  itens.filter((r) => !r.fora && r.vence <= hoje).sort((a, b) => a.vence - b.vence || a.em - b.em || (a.item < b.item ? -1 : 1)).slice(0, Math.max(0, max - itens.filter((r) => r.visto === hoje).length))

/** Como o item fica depois de revisto. Quem errou vê de novo amanhã. */
export function depois(r: Revisao, certa: boolean, hoje: number, em: number): Revisao {
  if (!certa) return { ...r, passo: 0, vence: hoje + INTERVALOS[0], em, visto: hoje }
  const passo = r.passo + 1
  return passo >= INTERVALOS.length ? { ...r, passo, vence: hoje, em, visto: hoje, fora: true } : { ...r, passo, vence: hoje + INTERVALOS[passo], em, visto: hoje }
}

/** Um item que a pessoa errou agora. Se já estava na lista, volta ao começo dela. */
export const errado = (item: string, hoje: number, em: number): Revisao => ({ item, passo: 0, vence: hoje + INTERVALOS[0], em })

export const ITEM = /^[a-z]{1,20}\/[A-Za-z0-9.,/-]{1,70}$/

/** As perguntas cuja última resposta foi errada, para começar a lista de quem já jogava. As mais recentes, sem passar de `max`. */
export function errosDoQuiz(respostas: readonly { id: string; em: number; certa: boolean }[], hoje: number, max = 20): Revisao[] {
  const ultima = new Map<string, { id: string; em: number; certa: boolean }>()
  for (const r of respostas) if ((ultima.get(r.id)?.em ?? -Infinity) <= r.em) ultima.set(r.id, r)
  return [...ultima.values()].filter((r) => !r.certa).sort((a, b) => b.em - a.em).slice(0, max).map((r) => ({ item: `quiz/${r.id}`, passo: 0, vence: hoje, em: r.em }))
}

/**
 * Um versículo guardado de cor em uma versão que saiu do app continua na lista, com o passo e o dia de voltar, agora no texto da versão principal.
 * A parte escolhida sai: ela era contada nas palavras do outro texto.
 */
export const naVersaoDoApp = (r: Revisao): Revisao => (r.decor && !IDS_VERSOES.includes(r.decor.versao) ? { ...r, decor: { feito: r.decor.feito, versao: BASE } } : r)

/** Entre dois registros do mesmo item, o mais recente. O passo do Guardar de cor nunca volta atrás. */
export function qualFica(a: Revisao, b: Revisao): Revisao {
  const [novo, velho] = b.em > a.em ? [b, a] : [a, b]
  const mesmo = novo.decor && velho.decor && novo.decor.versao === velho.decor.versao && novo.decor.de === velho.decor.de && novo.decor.ate === velho.decor.ate
  return mesmo && velho.decor!.feito > novo.decor!.feito ? { ...novo, decor: velho.decor } : novo
}
