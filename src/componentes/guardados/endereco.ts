import type { Lista } from './useGuardados'

/** Como cada lista aparece no endereço. */
export const VER: Record<Lista, string> = { marcacoes: 'marcacoes', favoritos: 'favoritos', notas: 'anotacoes', decor: 'de-cor' }

/** O que está na tela: a lista e, dentro dela, a cor, a ordem e a busca. */
export interface Recorte {
  lista: Lista
  cor?: string
  ordem?: string
  q?: string
}

export function endereco({ lista, cor, ordem, q }: Recorte) {
  const s = new URLSearchParams({ ver: VER[lista] })
  if (cor) s.set('cor', cor)
  if (ordem) s.set('ordem', ordem)
  if (q) s.set('q', q)
  return `/guardados?${s}`
}
