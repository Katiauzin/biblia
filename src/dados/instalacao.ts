import { useSyncExternalStore } from 'react'

/** Evento do Chrome, do Edge e de outros, que permite instalar com um botão nosso. */
interface EventoInstalar extends Event {
  prompt(): Promise<unknown>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

/** `botao`: dá para instalar agora. `apple`: só pelo menu do iPhone ou do iPad. `menu`: só pelo menu do navegador. */
export type Instalacao = 'instalado' | 'botao' | 'apple' | 'menu'

const CHAVE = 'graoagrao.convite'
const PAUSA = 30 * 86_400_000

let evento: EventoInstalar | null = null
let instalou = false
let adiadoEm: number | null = null
const ouvintes = new Set<() => void>()
const mudou = () => ouvintes.forEach((f) => f())
const assinar = (f: () => void) => {
  ouvintes.add(f)
  return () => ouvintes.delete(f)
}

function lerAdiado(): number {
  if (adiadoEm === null) {
    try {
      adiadoEm = Number(localStorage.getItem(CHAVE)) || 0
    } catch {
      adiadoEm = 0
    }
  }
  return adiadoEm
}

/** "Agora não": o convite volta só depois de 30 dias. */
export function adiarConvite() {
  adiadoEm = Date.now()
  try {
    localStorage.setItem(CHAVE, String(adiadoEm))
  } catch {}
  mudou()
}

/** O iPad se apresenta como Mac, mas tem tela de toque. */
export const ehApple = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1)

export const abertoComoApp = () =>
  matchMedia('(display-mode: standalone), (display-mode: fullscreen), (display-mode: minimal-ui)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true

const agora = (): Instalacao => (instalou || abertoComoApp() ? 'instalado' : evento ? 'botao' : ehApple() ? 'apple' : 'menu')

/** Como instalar neste aparelho. `null` antes de o app abrir nele. */
export const useInstalacao = () => useSyncExternalStore(assinar, agora, () => null)
export const useConviteAdiado = () =>
  useSyncExternalStore(
    assinar,
    () => Date.now() - lerAdiado() < PAUSA,
    () => true,
  )

/** Abre a janela de instalação do aparelho. Cada evento só serve uma vez. */
export async function instalar() {
  const e = evento
  if (!e) return
  evento = null
  try {
    await e.prompt()
    if ((await e.userChoice).outcome === 'accepted') instalou = true
    else adiarConvite()
  } finally {
    mudou()
  }
}

let escutando = false
/** O evento chega uma vez só, logo ao abrir o site. Por isso a escuta começa quando este arquivo é importado. */
export function escutarInstalacao() {
  if (escutando || typeof window === 'undefined') return
  escutando = true
  addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault()
    evento = e as EventoInstalar
    mudou()
  })
  addEventListener('appinstalled', () => {
    evento = null
    instalou = true
    mudou()
  })
}
escutarInstalacao()
