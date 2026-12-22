/** Copia para a área de transferência. */
export async function copiar(texto: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(texto)
    return true
  } catch {
    return false
  }
}

export type Envio = 'enviado' | 'cancelado' | 'copiado' | 'falhou'

/** Abre o compartilhamento do aparelho. Onde ele não existe, copia o texto. */
export async function enviarTexto(texto: string): Promise<Envio> {
  if (typeof navigator.share === 'function') {
    try {
      await navigator.share({ text: texto })
      return 'enviado'
    } catch (e) {
      if (e instanceof DOMException && e.name === 'AbortError') return 'cancelado'
    }
  }
  return (await copiar(texto)) ? 'copiado' : 'falhou'
}
