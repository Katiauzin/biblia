import { useMemo, useSyncExternalStore } from 'react'

/** Dia e hora locais. Como texto, a tela só redesenha quando a hora, o dia ou o fuso mudam. */
const ler = () => {
  const d = new Date()
  return [d.getFullYear(), d.getMonth(), d.getDate(), d.getHours()].join()
}

function assinar(f: () => void) {
  const minuto = setInterval(f, 60_000)
  document.addEventListener('visibilitychange', f)
  addEventListener('pageshow', f)
  return () => {
    clearInterval(minuto)
    document.removeEventListener('visibilitychange', f)
    removeEventListener('pageshow', f)
  }
}

/** A hora cheia de agora, ou null antes de o app abrir no aparelho. Acompanha a virada do dia. */
export function useAgora(): Date | null {
  const texto = useSyncExternalStore(assinar, ler, () => '')
  return useMemo(() => {
    if (!texto) return null
    const [a, m, d, h] = texto.split(',').map(Number)
    return new Date(a, m, d, h)
  }, [texto])
}
