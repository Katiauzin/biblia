import type { Aberto, Passagem } from '../EscolherPassagem'
import { infoLivro } from '@/nucleo/livros'
import { totalCapitulos } from '@/nucleo/referencia'

/** O que cada passo do histórico guarda, além do endereço, para o voltar deixar tudo como estava. */
export interface Marca {
  /** A pessoa veio da lista de livros: voltar é voltar no histórico. */
  daLista?: boolean
  /** O que ela tocou antes de ir para a leitura. */
  escolhido?: Passagem
  /** Rolagem e quantidade de resultados na tela. */
  y?: number
  mostrados?: number
}

export const lerMarca = (): Marca | undefined => (typeof history === 'undefined' ? undefined : history.state?.grao)

/** Anota no passo atual. Com o estado do Next junto, ele não redesenha nada. */
export const marcar = (m: Marca) => history.replaceState({ ...history.state, grao: { ...lerMarca(), ...m } }, '')

/** Troca o endereço sem carregar de novo. O Next vê a mudança e atualiza useSearchParams. */
export function trocarEndereco(mudar: (s: URLSearchParams) => void, novo = false, marca: Marca = {}) {
  const s = new URLSearchParams(location.search)
  mudar(s)
  const url = String(s) ? `/biblia?${s}` : '/biblia'
  history[novo ? 'pushState' : 'replaceState']({ grao: marca }, '', url)
}

/** Lê ?l=JHN&c=3. Endereço estranho abre a lista. */
export function lerAberto(s: URLSearchParams): Aberto | null {
  const l = s.get('l')?.toUpperCase() ?? ''
  const c = Number(s.get('c'))
  if (!infoLivro(l)) return null
  return Number.isInteger(c) && c >= 1 && c <= totalCapitulos(l) ? { l, c } : { l }
}
