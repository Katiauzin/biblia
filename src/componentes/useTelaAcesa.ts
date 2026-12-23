import { useEffect, useRef } from 'react'

/** Quanto a tela espera por um toque ou por uma rolagem. Depois disso, vale o ajuste do aparelho. */
const ESPERA = 5 * 60_000
/** Pedir de novo a cada pixel rolado, em um aparelho que não deixa, só gastaria bateria. */
const DESCANSO = 1000
const GESTOS = ['pointerdown', 'pointerup', 'touchmove', 'wheel', 'keydown'] as const

/**
 * O celular não apaga a tela enquanto a pessoa lê. Onde o aparelho não tem isso, ou não deixa, nada muda.
 * `rolaSozinha` é quando a página anda sem ninguém: a rolagem deixa de contar, e só o toque segura a tela.
 */
export function useTelaAcesa(rolaSozinha = false) {
  const sozinha = useRef(rolaSozinha)
  useEffect(() => {
    sozinha.current = rolaSozinha
  }, [rolaSozinha])

  useEffect(() => {
    if (!('wakeLock' in navigator)) return
    let trava: WakeLockSentinel | undefined
    let apagar: ReturnType<typeof setTimeout>
    let pedido = -DESCANSO
    let vivo = true

    const soltar = () => {
      void trava?.release().catch(() => {})
      trava = undefined
    }
    const acender = async () => {
      if (document.hidden) return
      clearTimeout(apagar)
      apagar = setTimeout(soltar, ESPERA)
      const agora = performance.now()
      // O navegador solta sozinho quando a pessoa sai para outro app.
      if ((trava && !trava.released) || agora - pedido < DESCANSO) return
      pedido = agora
      const nova = await navigator.wakeLock.request('screen').catch(() => undefined)
      soltar()
      trava = nova
      if (!vivo) soltar()
    }
    const rolou = () => sozinha.current || void acender()

    void acender()
    GESTOS.forEach((g) => addEventListener(g, acender, { passive: true }))
    addEventListener('scroll', rolou, { passive: true })
    document.addEventListener('visibilitychange', acender)
    return () => {
      vivo = false
      clearTimeout(apagar)
      soltar()
      GESTOS.forEach((g) => removeEventListener(g, acender))
      removeEventListener('scroll', rolou)
      document.removeEventListener('visibilitychange', acender)
    }
  }, [])
}
