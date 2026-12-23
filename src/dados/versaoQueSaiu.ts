import { CHAVE_AJUSTES, liaNaQueSaiu } from '@/nucleo/ajustes'
import { temAposentada } from './biblia'

/**
 * Quem lia em uma versão que saiu do app encontra outras palavras debaixo das próprias marcações, e fica sabendo uma vez só.
 * O aparelho guarda `falta` até a pessoa fechar o aviso, e `viu` depois.
 */
const CHAVE = 'graoagrao.versaoQueSaiu'

const ler = (chave: string) => {
  try {
    return localStorage.getItem(chave)
  } catch {
    return null
  }
}
const guardar = (o: 'falta' | 'viu') => {
  try {
    localStorage.setItem(CHAVE, o)
  } catch {}
}

/** A pessoa trouxe um backup do tempo da outra versão. */
export const faltaContarDaTroca = () => void (ler(CHAVE) === 'viu' || guardar('falta'))
export const viuATroca = () => guardar('viu')

/** Guarda a resposta quando é sim: logo os ajustes mudam, e os livros da outra versão saem do aparelho. */
export async function precisaContarDaTroca(): Promise<boolean> {
  const ja = ler(CHAVE)
  if (ja) return ja === 'falta'
  let lia: boolean | undefined
  try {
    lia = liaNaQueSaiu(JSON.parse(ler(CHAVE_AJUSTES) ?? 'null'))
  } catch {}
  // Quem nunca mexeu nos ajustes não tem versão escolhida, mas os livros dela estão aqui.
  if (!(lia ?? (await temAposentada()))) return false
  guardar('falta')
  return true
}
