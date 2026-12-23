import type { Parte } from '@/nucleo/decor'
import type { IdVersao } from '@/nucleo/versoes'

/** Onde a aba guarda o treino de um versículo, para quem sai no meio e volta. Cada passo tem a chave dele, com o número no fim. */
export const chaveDoTreino = (ref: string) => `graoagrao.decor.${ref}`

export function zerar(chave: string) {
  try {
    sessionStorage.removeItem(chave)
  } catch {
    // Sem a aba, o passo já começa do zero.
  }
}

/** Quem toca em um treino da lista abre a parte dele, mesmo que tenha deixado outra no meio. */
export function abrirTreino({ ref, versao, de, ate }: { ref: string; versao: IdVersao } & Partial<Parte>) {
  const chave = chaveDoTreino(ref)
  try {
    const t = JSON.parse(sessionStorage.getItem(chave) ?? 'null') as { versao?: IdVersao; parte?: Parte } | null
    if (t && t.versao === versao && t.parte?.de === de && t.parte?.ate === ate) return
    sessionStorage.setItem(chave, JSON.stringify({ versao, ...(de !== undefined && { parte: { de, ate } }), passo: -1, feito: 0 }))
  } catch {
    // Sem a aba, o treino abre na parte que a pessoa treinou por último.
  }
}

export const esquecerTreino = (ref: string) => zerar(chaveDoTreino(ref))
