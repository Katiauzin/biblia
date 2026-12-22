/** Leitura em voz alta com a voz do próprio aparelho. Não depende do React. */

export type EstadoVoz = 'parada' | 'preparando' | 'falando' | 'pausada'
export type MotivoVoz = 'sem-suporte' | 'sem-voz'

export interface Fala {
  estado: EstadoVoz
  /** Versículo que está sendo lido. */
  v: number | null
  /** Quanto do versículo já foi lido, de 0 a 1. Ajuda a acompanhar os mais longos na tela. */
  ja: number
  /** Parou sozinha, mesmo depois de tentar de novo. */
  falhou?: boolean
}
export const CALADA: Fala = { estado: 'parada', v: null, ja: 0 }

interface Pedaco {
  v: number
  ja: number
  texto: string
}

/** O Chrome corta falas de mais de 15 segundos. Pedaços curtos cabem nesse tempo até na velocidade mais lenta. */
const LIMITE = 160

/** Corta de preferência no fim da frase, depois na vírgula, depois no espaço. Nunca no meio de uma palavra. */
export function dividir(texto: string, max = LIMITE): string[] {
  const saida: string[] = []
  let resto = texto.trim()
  while (resto.length > max) {
    const trecho = resto.slice(0, max + 1)
    const corte = [/^.*[.!?;:][”’)"]*(?=\s)/s, /^.*,[”’)"]*(?=\s)/s, /^.*(?=\s)/s].map((r) => r.exec(trecho)?.[0].length ?? 0).find((n) => n > max / 4) ?? max
    saida.push(resto.slice(0, corte).trim())
    resto = resto.slice(corte).trim()
  }
  if (resto) saida.push(resto)
  return saida
}

/** Brasil antes de Portugal, voz guardada no aparelho antes de voz que precisa de internet. */
export function escolherVoz(vozes: readonly SpeechSynthesisVoice[], comInternet = true): SpeechSynthesisVoice | null {
  const nota = (x: SpeechSynthesisVoice) => (/^pt[-_]br/i.test(x.lang) ? 2 : 0) + (x.localService ? (comInternet ? 1 : 4) : 0)
  return vozes.filter((x) => /^pt\b|^pt_/i.test(x.lang)).sort((a, b) => nota(b) - nota(a))[0] ?? null
}

/** Em muitos aparelhos a lista de vozes chega um pouco depois, e nem todos avisam. */
function esperarVozes(s: SpeechSynthesis, prazo = 2500): Promise<SpeechSynthesisVoice[]> {
  return new Promise((ok) => {
    const inicio = Date.now()
    const olhar = setInterval(() => {
      const lista = s.getVoices()
      if (!lista.length && Date.now() - inicio < prazo) return
      clearInterval(olhar)
      ok(lista)
    }, 100)
  })
}

export function criarVoz({ aoMudar, aoFalhar }: { aoMudar: (f: Fala) => void; aoFalhar: (m: MotivoVoz) => void }) {
  const s = typeof speechSynthesis === 'undefined' ? null : speechSynthesis
  let pedacos: Pedaco[] = []
  let i = 0
  let ritmo = 1
  let estado: EstadoVoz = 'parada'
  let vozes: readonly SpeechSynthesisVoice[] = []
  let voz: SpeechSynthesisVoice | null = null
  let falhas = 0
  let inicio = 0
  let vigia: ReturnType<typeof setInterval> | undefined
  /** Cada fala tem a sua vez. Aviso que chega de uma fala antiga é ignorado. */
  let vez = 0
  /** O Chrome esquece de avisar o fim se ninguém guardar a fala. */
  let atual: SpeechSynthesisUtterance | null = null

  const mudar = (e: EstadoVoz, falhou = false) => {
    estado = e
    const p = pedacos[i]
    aoMudar(p ? { estado: e, v: p.v, ja: p.ja, falhou } : { ...CALADA, estado: e })
  }
  const calar = () => {
    vez++
    atual = null
    s?.cancel()
  }

  function falar() {
    const ocupada = s!.speaking || s!.pending || s!.paused
    if (ocupada) {
      calar()
      s!.resume()
    }
    const minha = ++vez
    const u = new SpeechSynthesisUtterance(pedacos[i].texto)
    u.voice = voz
    u.lang = voz!.lang
    u.rate = ritmo
    u.onend = () => {
      if (minha !== vez) return
      falhas = 0
      if (++i >= pedacos.length) return parar()
      mudar('falando')
      falar()
    }
    u.onerror = () => minha === vez && tropecar()
    atual = u
    inicio = Date.now()
    const dizer = () => minha === vez && atual && s!.speak(atual)
    // Falar logo depois de cancelar se perde em alguns navegadores.
    if (ocupada) setTimeout(dizer, 80)
    else dizer()
  }

  /** Tenta de novo, depois com outra voz, e só então avisa. */
  function tropecar() {
    if (++falhas === 2) voz = escolherVoz(vozes.filter((x) => x !== voz)) ?? voz
    if (falhas < 3) return falar()
    falhas = 0
    calar()
    mudar('pausada', true)
  }

  /** A tela bloqueada e alguns navegadores calam a voz sem avisar. */
  function vigiar() {
    if (estado !== 'falando' || document.hidden) return
    const passou = Date.now() - inicio
    const calou = !s!.speaking && !s!.pending && passou > 2500
    if (calou || passou > (pedacos[i].texto.length * 120) / ritmo + 6000) tropecar()
  }

  function parar() {
    clearInterval(vigia)
    if (typeof document !== 'undefined') document.removeEventListener('visibilitychange', vigiar)
    if (estado === 'parada') return
    calar()
    pedacos = []
    mudar('parada')
  }

  async function tocar(versos: readonly { v: number; texto: string }[], desde: number, novoRitmo: number) {
    parar()
    if (!s) return aoFalhar('sem-suporte')
    ritmo = novoRitmo
    vozes = s.getVoices()
    if (!vozes.length) {
      const minha = ++vez
      mudar('preparando')
      vozes = await esperarVozes(s)
      if (minha !== vez) return
    }
    voz = escolherVoz(vozes, navigator.onLine !== false)
    if (!voz) {
      mudar('parada')
      return aoFalhar('sem-voz')
    }
    i = 0
    falhas = 0
    pedacos = versos
      .filter((x) => x.v >= desde)
      .flatMap(({ v, texto }) => {
        let lido = 0
        return dividir(texto).map((t) => {
          const p = { v, texto: t, ja: lido / texto.length }
          lido += t.length + 1
          return p
        })
      })
    if (!pedacos.length) return mudar('parada')
    mudar('falando')
    falar()
    vigia = setInterval(vigiar, 2000)
    document.addEventListener('visibilitychange', vigiar)
  }

  return {
    tocar,
    parar,
    /** Cancela em vez de usar a pausa do navegador, que no Android não volta. Continua do começo do pedaço. */
    pausar() {
      if (estado !== 'falando') return
      calar()
      mudar('pausada')
    },
    continuar() {
      if (estado !== 'pausada') return
      mudar('falando')
      falar()
    },
    mudarRitmo(n: number) {
      if (n === ritmo) return
      ritmo = n
      if (estado === 'falando') falar()
    },
  }
}

export type Voz = ReturnType<typeof criarVoz>
