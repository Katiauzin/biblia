import type { Trecho } from '@/nucleo/trecho'
import { codigoTrecho, lerTrecho } from '@/nucleo/trecho'
import { anotar, type NotaAtual } from './banco'

/**
 * O que está sendo escrito agora, letra por letra. O banco do aparelho grava com um pequeno atraso, e o navegador
 * pode fechar a página antes. Este rascunho grava na hora e é recuperado quando o app abre de novo.
 */
const CHAVE = 'graoagrao.rascunho'

export function guardarRascunho(trecho: Trecho, texto: string, base: NotaAtual) {
  try {
    if (texto.trim()) localStorage.setItem(CHAVE, JSON.stringify({ ref: codigoTrecho(trecho), texto, base }))
    else localStorage.removeItem(CHAVE)
  } catch {}
}

export function largarRascunho() {
  try {
    localStorage.removeItem(CHAVE)
  } catch {}
}

/** Põe no lugar o que ficou por guardar. Devolve verdade se havia algo. */
export async function recuperarRascunho(): Promise<boolean> {
  try {
    const r = JSON.parse(localStorage.getItem(CHAVE) ?? 'null') as { ref: string; texto: string; base: NotaAtual } | null
    const trecho = r && lerTrecho(r.ref)
    if (!trecho || typeof r.texto !== 'string' || typeof r.base?.em !== 'number') {
      largarRascunho()
      return false
    }
    if (!(await anotar(trecho, r.texto, r.base))) return false
    largarRascunho()
    return true
  } catch {
    return false
  }
}
