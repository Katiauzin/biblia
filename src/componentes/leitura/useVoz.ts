import { useEffect, useRef, useState } from 'react'
import { CALADA, criarVoz, type Fala, type MotivoVoz, type Voz } from '@/dados/voz'

/** Liga a voz à tela. Sair da tela ou recarregar para a leitura. */
export function useVoz(ritmo: number, aoFalhar: (m: MotivoVoz) => void) {
  const [fala, setFala] = useState<Fala>(CALADA)
  const voz = useRef<Voz | null>(null)
  const falhar = useRef(aoFalhar)
  useEffect(() => {
    falhar.current = aoFalhar
  })

  useEffect(() => {
    const nova = criarVoz({ aoMudar: setFala, aoFalhar: (m) => falhar.current(m) })
    voz.current = nova
    // Pedir a lista já faz o aparelho começar a carregar as vozes.
    if (typeof speechSynthesis !== 'undefined') {
      speechSynthesis.cancel()
      speechSynthesis.getVoices()
    }
    addEventListener('pagehide', nova.parar)
    return () => {
      removeEventListener('pagehide', nova.parar)
      nova.parar()
    }
  }, [])

  useEffect(() => voz.current?.mudarRitmo(ritmo), [ritmo])

  return { fala, voz }
}
