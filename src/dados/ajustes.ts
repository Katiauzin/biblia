import { useSyncExternalStore } from 'react'
import { CHAVE_AJUSTES, limparAjustes, PADRAO, TAMANHOS, type Ajustes } from '@/nucleo/ajustes'

export * from '@/nucleo/ajustes'

let atual: Ajustes | null = null
const ouvintes = new Set<() => void>()

export function lerAjustes(): Ajustes {
  if (atual) return atual
  try {
    atual = limparAjustes(JSON.parse(localStorage.getItem(CHAVE_AJUSTES) ?? '{}'))
  } catch {
    atual = PADRAO
  }
  return atual
}

/** Põe tema, letra e animações na página. O mesmo que PARTIDA faz antes de a tela aparecer. */
export function aplicarAjustes(a: Ajustes = lerAjustes()) {
  const h = document.documentElement
  const pede = (q: string) => typeof matchMedia === 'function' && matchMedia(q).matches
  const escuro = a.tema === 'escuro' || (a.tema === 'auto' && pede('(prefers-color-scheme: dark)'))
  h.dataset.tema = escuro ? 'escuro' : 'claro'
  h.dataset.calmo = String(a.animacoes === 'reduzir' || pede('(prefers-reduced-motion: reduce)'))
  h.style.setProperty('--letra', `${a.letra}px`)
  const { linha, margem } = TAMANHOS.find((t) => t.id === a.tamanho)!
  h.style.setProperty('--entrelinha', String(linha))
  h.style.setProperty('--margem-texto', `${margem}px`)
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', escuro ? '#132C35' : '#FBFCFB')
}

export function mudarAjustes(parte: Partial<Ajustes>) {
  atual = limparAjustes({ ...lerAjustes(), ...parte })
  try {
    localStorage.setItem(CHAVE_AJUSTES, JSON.stringify(atual))
  } catch {}
  aplicarAjustes(atual)
  ouvintes.forEach((f) => f())
}

const assinar = (f: () => void) => {
  ouvintes.add(f)
  return () => ouvintes.delete(f)
}

export const useAjustes = () => useSyncExternalStore(assinar, lerAjustes, () => PADRAO)

/** Acompanha mudanças do aparelho e de outras abas. */
export function vigiarAjustes() {
  const refaz = () => aplicarAjustes()
  const outraAba = (e: StorageEvent) => {
    if (e.key !== CHAVE_AJUSTES) return
    atual = null
    refaz()
    ouvintes.forEach((f) => f())
  }
  const qs = ['(prefers-color-scheme: dark)', '(prefers-reduced-motion: reduce)'].map((q) => matchMedia(q))
  refaz()
  qs.forEach((q) => q.addEventListener('change', refaz))
  addEventListener('storage', outraAba)
  return () => {
    qs.forEach((q) => q.removeEventListener('change', refaz))
    removeEventListener('storage', outraAba)
  }
}
