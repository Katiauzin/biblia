/** Onde a aba guarda o treino de um versículo, para quem sai no meio e volta. Cada passo tem a chave dele, com o número no fim. */
export const chaveDoTreino = (ref: string) => `graoagrao.decor.${ref}`

export function zerar(chave: string) {
  try {
    sessionStorage.removeItem(chave)
  } catch {
    // Sem a aba, o passo já começa do zero.
  }
}

export const esquecerTreino = (ref: string) => zerar(chaveDoTreino(ref))
