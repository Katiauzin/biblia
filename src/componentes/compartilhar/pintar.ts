import { LETRA_REF, LINHA_REF, type Composicao, type Formato, type Fundo, type Medir } from '@/nucleo/imagem'

type Tela = CanvasRenderingContext2D
type Tinta = 'acafrao' | 'urucum' | 'pau' | 'mate' | 'jenipapo' | 'algodao' | 'claro'

/** As tintas de base.css, que são iguais nos dois temas. */
const tinta = (nome: Tinta) => getComputedStyle(document.documentElement).getPropertyValue(`--${nome}`).trim()

/** As imagens de public/pano. Sem elas, o tecido sai liso, mas sai. */
export type Pano = Record<'trama' | 'dobras' | 'franja', HTMLImageElement>

export async function prepararPano(): Promise<Pano | undefined> {
  const abrir = (nome: string) =>
    new Promise<HTMLImageElement>((ok, erro) => {
      const i = new Image()
      i.onload = () => ok(i)
      i.onerror = erro
      i.src = `/pano/${nome}.png`
    })
  const todas = Promise.all(['trama', 'dobras', 'franja'].map(abrir)).then(
    ([trama, dobras, franja]) => ({ trama, dobras, franja }),
    () => undefined,
  )
  return Promise.race([todas, new Promise<undefined>((ok) => setTimeout(ok, 4000))])
}

/** Parte `total` na proporção das palavras: o começo e o tamanho de cada pedaço. */
function repartir(pesos: readonly number[], total: number) {
  const soma = pesos.reduce((a, b) => a + b, 0)
  let x = 0
  return pesos.map((p) => {
    const de = x
    x += (total * p) / soma
    return [de, x - de] as const
  })
}

/** Meio pixel a mais em cada listra: sem ele, uma linha clara aparece entre duas vizinhas. */
const SOBRA = 0.6
/** A largura média de uma listra, no mínimo. Mais fina que isto, vira risco. */
const FINA = 9
/** O quadrado da trama na imagem: um fio fica com 10 px. */
const TRAMA = 200
const FRANJA = { w: 240, h: 75 }
const SOMBRA = 'rgb(10 16 30 / 0.5)'

/** Quantos pontos de verdade tem cada px das contas. Na miniatura é um quarto: ela sai do mesmo desenho, sem o peso dele. */
let ponto = 1
const folhas: HTMLCanvasElement[] = []
function folha(w: number, h: number): Tela {
  const c = Object.assign(document.createElement('canvas'), { width: Math.ceil(w * ponto), height: Math.ceil(h * ponto) })
  folhas.push(c)
  const t = c.getContext('2d')!
  t.scale(ponto, ponto)
  return t
}
/** Põe uma folha em cima da outra. */
const colar = (t: Tela, f: Tela) => t.drawImage(f.canvas, 0, 0, f.canvas.width / ponto, f.canvas.height / ponto)
/** As medidas da sombra não acompanham a escala da tela. */
function sombrear(t: Tela, cor: string, blur: number, y: number) {
  t.shadowColor = cor
  t.shadowBlur = blur * ponto
  t.shadowOffsetY = y * ponto
}
/** O Safari tem um limite de memória para todos os canvas juntos, e demora a esvaziar os que ninguém mais usa. */
const guardarFolhas = () => folhas.splice(0).forEach((c) => (c.width = 0))

/** Enche a tela com um desenho que se repete a cada `w` por `h`. */
function repetir(t: Tela, desenho: CanvasImageSource & { width: number; height: number }, w: number, h: number, de: [number, number, number, number]) {
  const [x, y, l, a] = de
  t.save()
  t.translate(x, y)
  t.scale(w / desenho.width, h / desenho.height)
  t.fillStyle = t.createPattern(desenho, 'repeat')!
  t.fillRect(0, 0, (l * desenho.width) / w, (a * desenho.height) / h)
  t.restore()
}

/** A trama e as dobras, só por cima do que já está pintado. */
function virarPano(t: Tela, pano: Pano | undefined, w: number, h: number) {
  if (!pano) return
  t.globalCompositeOperation = 'source-atop'
  repetir(t, pano.trama, TRAMA, TRAMA, [0, 0, w, h])
  t.drawImage(pano.dobras, 0, 0, w, h)
  t.globalCompositeOperation = 'source-over'
}

/** Recorta a ponta de baixo em franja, com a sombra da última carreira. */
function franjar(t: Tela, pano: Pano | undefined, w: number, h: number) {
  if (!pano) return
  const y = h - FRANJA.h
  const s = t.createLinearGradient(0, y - 22, 0, y + 6)
  s.addColorStop(0, 'rgb(10 16 30 / 0)')
  s.addColorStop(0.7, 'rgb(10 16 30 / 0.34)')
  s.addColorStop(1, 'rgb(10 16 30 / 0)')
  t.fillStyle = s
  t.fillRect(0, y - 22, w, 28)
  const corte = folha(w, h)
  corte.fillRect(0, 0, w, y + 3)
  repetir(corte, pano.franja, FRANJA.w, FRANJA.h, [0, y, w, FRANJA.h])
  t.globalCompositeOperation = 'destination-in'
  colar(t, corte)
  t.globalCompositeOperation = 'source-over'
}

const TECIDOS: Record<Fundo['id'], (t: Tela, pesos: readonly number[], w: number, h: number, pano?: Pano) => void> = {
  /** Listras penduradas, que pesam no meio como uma rede. */
  rede(t, pesos, w, h, pano) {
    const cores = (['acafrao', 'pau', 'algodao', 'urucum'] as const).map(tinta)
    const reto = folha(w, h)
    repartir(pesos, w).forEach(([x, d], i) => {
      reto.fillStyle = cores[i % 4]
      reto.fillRect(x, 0, d + SOBRA, h)
    })
    virarPano(reto, pano, w, h)
    franjar(reto, pano, w, h)
    // Cada coluna estica até a curva: os fios deitados pesam junto com o pano.
    const barriga = Math.min(90, h * 0.22)
    const passo = 2 / ponto
    for (let x = 0; x < w; x += passo) t.drawImage(reto.canvas, x * ponto, 0, 2, reto.canvas.height, x, 0, passo, h - barriga * (2 * (x / w) - 1) ** 2)
  },

  /** Um xadrez: os fios em pé de uma cor, os deitados de outra, um por cima e um por baixo. */
  trama(t, pesos, w, h, pano) {
    // Um pouco a mais em cada fio: a palavra de uma letra não vira um risco.
    const p = pesos.slice(0, 22).map((x) => x + 1.5)
    const emPe = (['mate', 'algodao', 'mate', 'acafrao'] as const).map(tinta)
    const cruzam = (['mate', 'jenipapo', 'mate', 'urucum'] as const).map(tinta)
    repartir(p, w).forEach(([x, d], i) => {
      t.fillStyle = emPe[i % 4]
      t.fillRect(x, 0, d + SOBRA, h)
    })
    const deitados = folha(w, h)
    repartir(p, h).forEach(([y, d], i) => {
      deitados.fillStyle = cruzam[i % 4]
      deitados.fillRect(0, y, w, d + SOBRA)
    })
    // trama.png tem 20 fios em pé e 24 deitados: aqui ficam só as casas em que o deitado passa por cima.
    const casas = folha(160, 160)
    for (let i = 0; i < 20; i++) for (let j = 0; j < 24; j++) if ((i + j) % 2) casas.fillRect(i * 8, (j * 160) / 24, 8, 160 / 24)
    deitados.globalCompositeOperation = 'destination-in'
    repetir(deitados, casas.canvas, TRAMA, TRAMA, [0, 0, w, h])
    colar(t, deitados)
    virarPano(t, pano, w, h)
    franjar(t, pano, w, h)
  },

  /** A barra de um pano, com os cordões soltos do tamanho das palavras. */
  franja(t, pesos, w, h, pano) {
    const cores = (['pau', 'acafrao', 'pau', 'claro', 'urucum'] as const).map(tinta)
    const barra = h * 0.62
    const maior = Math.max(...pesos)
    const cordoes = 45
    for (let i = 0; i < cordoes; i++) {
      const x = (w / cordoes) * (i + 0.5)
      const fim = barra + (h - barra) * (0.3 + 0.7 * (pesos[i % pesos.length] / maior)) - 6
      cordao(t, cores[i % 5], x, barra - 6, x + 5 * Math.sin(i * 2.4), fim)
    }
    const p = [...pesos, ...pesos].slice(0, barra / FINA)
    const reto = folha(w, barra)
    repartir(p, barra).forEach(([y, d], i) => {
      reto.fillStyle = cores[i % 5]
      reto.fillRect(0, y, w, d + SOBRA)
    })
    virarPano(reto, pano, w, barra)
    t.save()
    sombrear(t, SOMBRA, 14, 5)
    colar(t, reto)
    t.restore()
  },

  /** Um novelo no canto: cada volta é uma palavra. */
  novelo(t, pesos, w, h) {
    const cores = (['jenipapo', 'acafrao', 'algodao', 'pau'] as const).map(tinta)
    const raio = Math.min(h, w * 0.92)
    const p = pesos.slice(0, raio / FINA)
    repartir(p, raio).forEach(([de, d], i) => {
      const r = raio - de
      t.beginPath()
      t.arc(w, 0, r, Math.PI / 2, Math.PI)
      t.lineTo(w, 0)
      t.fillStyle = cores[i % 4]
      t.fill()
      // A torção do fio, e o fio redondo: escuro nas beiradas, claro no meio.
      const voltas = Math.max(6, Math.round((r * Math.PI) / 2 / Math.min(14, d * 0.6)))
      t.beginPath()
      for (let k = 0; k < voltas; k++) {
        const a = Math.PI / 2 + ((k + 0.5) / voltas) * (Math.PI / 2)
        const b = a + Math.min(d * 0.8, 20) / r
        t.moveTo(w + r * Math.cos(a), r * Math.sin(a))
        t.lineTo(w + (r - d) * Math.cos(b), (r - d) * Math.sin(b))
      }
      t.lineWidth = 2
      t.strokeStyle = 'rgb(10 16 30 / 0.22)'
      t.stroke()
      const g = t.createRadialGradient(w, 0, Math.max(0, r - d), w, 0, r)
      for (const [onde, cor] of [
        [0, 'rgb(10 16 30 / 0.5)'],
        [0.3, 'rgb(10 16 30 / 0)'],
        [0.62, 'rgb(255 255 255 / 0.2)'],
        [0.8, 'rgb(10 16 30 / 0)'],
        [1, 'rgb(10 16 30 / 0.42)'],
      ] as const)
        g.addColorStop(onde, cor)
      t.beginPath()
      t.arc(w, 0, r, Math.PI / 2, Math.PI)
      t.lineTo(w, 0)
      t.fillStyle = g
      t.fill()
    })
  },
}

/** Um cordão torcido, que pende de (x, y). */
function cordao(t: Tela, cor: string, x: number, y: number, x2: number, y2: number) {
  const fio = (largura: number, estilo: string, dx = 0, traco: number[] = []) => {
    t.beginPath()
    t.moveTo(x + dx, y)
    t.quadraticCurveTo(x + dx, (y + y2) / 2, x2 + dx, y2)
    t.setLineDash(traco)
    t.lineWidth = largura
    t.strokeStyle = estilo
    t.stroke()
  }
  t.save()
  t.lineCap = 'round'
  sombrear(t, 'rgb(10 16 30 / 0.35)', 6, 3)
  fio(11, cor)
  t.shadowColor = 'transparent'
  t.lineCap = 'butt'
  fio(9, 'rgb(255 255 255 / 0.22)', -1, [4, 5])
  fio(3.5, 'rgb(10 16 30 / 0.26)', 3.6)
  t.restore()
}

/** O chão: um pano de uma cor só, com a trama bem de leve para não disputar com o texto. */
function pintarChao(t: Tela, fundo: Fundo, w: number, h: number, pano?: Pano) {
  t.fillStyle = tinta(fundo.cor)
  t.fillRect(0, 0, w, h)
  if (!pano) return
  t.globalAlpha = 0.16
  repetir(t, pano.trama, TRAMA, TRAMA, [0, 0, w, h])
  t.globalAlpha = 1
}

/** O chão e o tecido, que vai do alto até `alto`. `comBarra`: um pedaço do mesmo tecido no pé. `escala`: a da tela, que já vem com ela. */
export function pintarTecido(t: Tela, fundo: Fundo, pesos: readonly number[], w: number, h: number, alto: number, pano?: Pano, { comBarra = false, escala = 1 } = {}) {
  ponto = escala
  pintarChao(t, fundo, w, h, pano)
  const por = (alto: number) => {
    const c = folha(w, alto)
    TECIDOS[fundo.id](c, pesos, w, alto, pano)
    sombrear(t, SOMBRA, 26, 10)
    colar(t, c)
    sombrear(t, 'transparent', 0, 0)
  }
  por(alto)
  if (comBarra) {
    t.save()
    t.translate(w, h)
    t.rotate(Math.PI)
    t.beginPath()
    t.rect(0, 0, w, fundo.id === 'franja' ? 110 : 190)
    t.clip()
    por(fundo.id === 'novelo' ? 190 : fundo.id === 'franja' ? 260 : 150)
    t.restore()
  }
  guardarFolhas()
}

/** Os nomes das letras do app, para o canvas. */
export interface Letras {
  texto: string
  ref: string
}

/** Espera as letras chegarem: sem isto, a primeira imagem sairia com a letra do aparelho. */
export async function prepararLetras(): Promise<Letras> {
  const estilo = getComputedStyle(document.documentElement)
  const [ler, ui] = ['--fonte-ler', '--fonte-ui'].map((v) => estilo.getPropertyValue(v).trim())
  // Só a primeira da lista: a segunda é a reserva, que pode não existir no aparelho, e aí o pedido inteiro falha.
  const pedidos = [`400 40px ${ler.split(',')[0]}`, `400 40px ${ui.split(',')[0]}`, `600 40px ${ui.split(',')[0]}`].map((f) => document.fonts.load(f))
  await Promise.race([Promise.allSettled(pedidos), new Promise((ok) => setTimeout(ok, 4000))])
  return { texto: `${ler}, Georgia, serif`, ref: `${ui}, system-ui, sans-serif` }
}

/** Mede com a letra em 100 px e devolve a largura em tamanho 1. */
export function medidas(l: Letras): { texto: Medir; ref: Medir } {
  const t = document.createElement('canvas').getContext('2d')!
  const em = (letra: string) => (s: string) => {
    t.font = letra
    return t.measureText(s).width / 100
  }
  return { texto: em(`400 100px ${l.texto}`), ref: em(`600 100px ${l.ref}`) }
}

/** A imagem inteira, com o nome da versão embaixo da referência, como as licenças pedem. A prévia e o arquivo saem daqui. */
export function pintar(t: Tela, f: Formato, fundo: Fundo, c: Composicao, pesos: readonly number[], letras: Letras, pano: Pano | undefined, credito: string) {
  // No Status, uma barra do mesmo tecido fecha o pé, na faixa em que o aplicativo põe os botões dele.
  pintarTecido(t, fundo, pesos, f.w, f.h, c.tecido, pano, { comBarra: f.id === 'status' })
  t.fillStyle = tinta(fundo.letra)
  t.textBaseline = 'alphabetic'
  t.font = `400 ${c.corpo}px ${letras.texto}`
  c.linhas.forEach((l, i) => t.fillText(l, c.lado, c.yTexto + c.entre * (i + 0.5) + c.corpo * 0.3))
  t.font = `600 ${LETRA_REF}px ${letras.ref}`
  c.ref.forEach((l, i) => t.fillText(l, c.lado, c.yRef + LINHA_REF * i + 44))
  t.font = `400 38px ${letras.ref}`
  t.fillText(credito, c.lado, c.fim - 8, f.w - 2 * c.lado)
}
