import { lerAjustes } from './ajustes'

/**
 * Os sons dos jogos, feitos por scripts/sons/gerar.py e guardados em public/sons. Não depende do React.
 * Som é enfeite: nada aqui espera, avisa ou dá erro. Se o navegador não deixar, o app segue calado.
 */
export const SONS = ['toque', 'certo', 'quase', 'junta', 'costura', 'licao', 'nivel', 'medalha', 'contagem', 'comeca', 'fim'] as const
export type Som = (typeof SONS)[number]
/** Os de festa, do menor ao maior. Tocam um de cada vez: o maior cala o menor, e o menor não entra por cima do maior. */
const FESTA: readonly Som[] = ['fim', 'licao', 'medalha', 'nivel']

/** Som que chega depois disto não combina mais com o que a pessoa fez, e não toca. Em milissegundos. */
const ATRASO = 350
/** O mesmo som pedido duas vezes seguidas, como o React faz em desenvolvimento, toca uma vez só. */
const REPETIDO = 50
/** Sem som por este tempo, o áudio do aparelho é solto, para não gastar bateria. */
const DESCANSO = 30_000
/** Folga para dois sons juntos não distorcerem. */
const VOLUME = 0.7

let mesa: { ctx: AudioContext; saida: GainNode } | null = null
let calado = false
/** O contexto demora a dizer que parou. Um som começado nesse meio ficaria preso e sairia bem depois. */
let dormindo = false
let descanso: ReturnType<typeof setTimeout> | undefined
const buscas = new Map<Som, Promise<AudioBuffer>>()
const prontos = new Map<Som, AudioBuffer>()
const pedidos = new Map<Som, number>()
const tocando = new Set<{ festa: number; abaixar: () => void }>()

/** No iPhone, `ambient` toca por cima da música de outro app e respeita a chave de silencioso. Não mexe se outra parte já escolheu. */
function sessao(de: string, para: string) {
  try {
    const s = (navigator as { audioSession?: { type: string } }).audioSession
    if (s?.type === de) s.type = para
  } catch {}
}

function podeTocar() {
  const lendo = typeof speechSynthesis !== 'undefined' && (speechSynthesis.speaking || speechSynthesis.pending)
  return !calado && !lendo && !document.hidden && lerAjustes().sons
}

/** Um contexto só, para o app inteiro. */
function abrir() {
  if (mesa) return mesa.ctx
  // Antes do primeiro toque na tela o navegador não deixa, e o Chrome reclama no console.
  if (typeof AudioContext === 'undefined' || navigator.userActivation?.hasBeenActive === false) return null
  sessao('auto', 'ambient')
  const ctx = new AudioContext()
  const saida = ctx.createGain()
  saida.gain.value = VOLUME
  saida.connect(ctx.destination)
  mesa = { ctx, saida }
  // Quem sai do app no meio de um som não o ouve do bolso, nem ouve o resto quando volta.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) silenciar()
  })
  return ctx
}

function descansar() {
  clearTimeout(descanso)
  if (!mesa) return
  dormindo = true
  void mesa.ctx.suspend().catch(() => {})
  sessao('ambient', 'auto')
}

/** Baixa o que está tocando e, em seguida, solta o áudio do aparelho. */
function silenciar() {
  if (!mesa) return
  tocando.forEach((x) => x.abaixar())
  clearTimeout(descanso)
  descanso = setTimeout(descansar, 200)
}

/** Devolve a espera, ou nada se já estava acordado. Uma ligação e a tela bloqueada também param o contexto. */
function acordar(ctx: AudioContext) {
  clearTimeout(descanso)
  descanso = setTimeout(descansar, DESCANSO)
  if (ctx.state === 'running' && !dormindo) return null
  dormindo = false
  sessao('auto', 'ambient')
  return ctx.resume()
}

function buscar(ctx: AudioContext, nome: Som) {
  const ja = buscas.get(nome)
  if (ja) return ja
  const nova = (async () => {
    const r = await fetch(`/sons/${nome}.m4a`)
    if (!r.ok) throw new Error(`${r.status}`)
    const som = await ctx.decodeAudioData(await r.arrayBuffer())
    prontos.set(nome, som)
    return som
  })()
  buscas.set(nome, nova)
  // Se faltou internet, a próxima vez tenta de novo.
  nova.catch(() => buscas.delete(nome))
  return nova
}

function soar(nome: Som, som: AudioBuffer) {
  const { ctx, saida } = mesa!
  const festa = FESTA.indexOf(nome)
  if (festa >= 0) {
    const outras = [...tocando].filter((x) => x.festa >= 0)
    if (outras.some((x) => x.festa >= festa)) return
    outras.forEach((x) => x.abaixar())
  }
  const f = ctx.createBufferSource()
  const volume = ctx.createGain()
  f.buffer = som
  f.connect(volume).connect(saida)
  const este = {
    festa,
    // Sai baixando: cortar de repente estala.
    abaixar() {
      volume.gain.setTargetAtTime(0, ctx.currentTime, 0.03)
      f.stop(ctx.currentTime + 0.15)
      tocando.delete(este)
    },
  }
  f.onended = () => tocando.delete(este)
  tocando.add(este)
  f.start()
}

/** Toca um som, se der. Pode ser chamada de qualquer lugar, e volta na hora. */
export function tocar(nome: Som) {
  try {
    const pedido = performance.now()
    // O botão dos ajustes pede um som a cada mudança: ao desligar, é aqui que o que ainda toca se cala.
    if (!lerAjustes().sons) return silenciar()
    if (!podeTocar() || pedido - (pedidos.get(nome) ?? -Infinity) < REPETIDO) return
    const ctx = abrir()
    if (!ctx) return
    pedidos.set(nome, pedido)
    const espera = acordar(ctx)
    const pronto = prontos.get(nome)
    if (pronto && !espera) return soar(nome, pronto)
    void Promise.all([buscar(ctx, nome), espera])
      .then(([som]) => {
        if (performance.now() - pedido < ATRASO && podeTocar()) soar(nome, som)
      })
      .catch(() => {})
  } catch {}
}

/**
 * Espera o primeiro toque da pessoa na tela, que é quando o navegador libera o som, e já deixa todos carregados.
 * Chame uma vez, no Guardiao. Devolve como desfazer.
 */
export function prepararSons() {
  const gestos = ['pointerup', 'mousedown', 'touchend', 'keydown']
  const escuta = { capture: true, passive: true }
  const soltar = () => gestos.forEach((g) => removeEventListener(g, destravar, escuta))
  function destravar() {
    try {
      // Quem deixou os sons desligados não gasta internet com eles. Se ligar depois, o próximo toque prepara.
      if (!lerAjustes().sons || calado) return
      const ctx = abrir()
      if (!ctx) return
      void Promise.resolve(acordar(ctx))
        .then(async () => {
          soltar()
          // Liberado, volta a dormir até o primeiro som: quem só lê não fica com o áudio aberto.
          if (!pedidos.size) descansar()
          // Um de cada vez, com a tela já respondida.
          for (const nome of SONS) {
            await new Promise<void>((ok) => (typeof requestIdleCallback === 'function' ? requestIdleCallback(() => ok(), { timeout: 2000 }) : setTimeout(ok, 60)))
            await buscar(ctx, nome).catch(() => {})
          }
        })
        .catch(() => {})
    } catch {}
  }
  gestos.forEach((g) => addEventListener(g, destravar, escuta))
  return soltar
}

/**
 * Para quem lê em voz alta com áudio gravado: `true` cala os sons e solta o áudio do aparelho, `false` libera.
 * A voz do próprio aparelho não precisa disto, `tocar` percebe sozinha.
 */
export function calarSons(sim: boolean) {
  calado = sim
  if (sim) silenciar()
}
