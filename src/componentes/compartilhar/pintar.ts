import { LETRA_REF, LINHA_REF, type Composicao, type Formato, type Fundo, type Medir } from '@/nucleo/imagem'

type Tela = CanvasRenderingContext2D
/** A licença do texto pede o nome da edição. */
const CREDITO = 'Bíblia Livre (BLIVRE)'
type Tinta = 'acafrao' | 'urucum' | 'pau' | 'mate' | 'jenipapo' | 'algodao' | 'claro'
/** Quanto a listra `i` de `n` já se teceu, de 0 a 1. */
type Passo = (i: number, n: number) => number

/** As tintas de base.css, que são iguais nos dois temas. */
const tinta = (nome: Tinta) => getComputedStyle(document.documentElement).getPropertyValue(`--${nome}`).trim()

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

const TECIDOS: Record<Fundo['id'], (t: Tela, pesos: readonly number[], w: number, h: number, passo: Passo) => void> = {
  /** Listras penduradas, que pesam no meio como uma rede. */
  rede(t, pesos, w, h, passo) {
    const cores = (['acafrao', 'pau', 'algodao', 'urucum'] as const).map(tinta)
    const barriga = Math.min(90, h * 0.22)
    t.save()
    t.beginPath()
    t.moveTo(0, 0)
    t.lineTo(w, 0)
    t.lineTo(w, h - barriga)
    t.quadraticCurveTo(w / 2, h + barriga, 0, h - barriga)
    t.clip()
    repartir(pesos, w).forEach(([x, d], i) => {
      t.fillStyle = cores[i % 4]
      t.fillRect(x, 0, d + SOBRA, h * passo(i, pesos.length))
    })
    t.restore()
  },

  /** Fios em pé e deitados, um por cima e um por baixo. */
  trama(t, pesos, w, h, passo) {
    // Um pouco a mais em cada fio: a palavra de uma letra não vira um risco.
    const p = pesos.slice(0, 22).map((x) => x + 1.5)
    const emPe = repartir(p, w)
    const deitados = repartir(p, h)
    const cores = [null, 'algodao', null, 'acafrao'] as const
    const cruzam = [null, 'jenipapo', null, 'urucum'] as const
    emPe.forEach(([x, d], i) => {
      const cor = cores[i % 4]
      if (!cor) return
      t.fillStyle = tinta(cor)
      const a = h * passo(i, p.length)
      t.fillRect(x, i % 4 === 1 ? 0 : h - a, d + SOBRA, a)
    })
    deitados.forEach(([y, d], j) => {
      const cor = cruzam[j % 4]
      if (!cor) return
      t.fillStyle = tinta(cor)
      const ate = w * passo(j, p.length)
      emPe.forEach(([x, l], i) => {
        const porBaixo = cores[i % 4] && (i % 4 === 1) === (j % 4 === 1)
        if (!porBaixo && x < ate) t.fillRect(x, y, Math.min(l + SOBRA, ate - x), d)
      })
    })
  },

  /** A barra de um pano, com os fios soltos do tamanho das palavras. */
  franja(t, pesos, w, h, passo) {
    const cores = (['pau', 'acafrao', 'pau', 'claro', 'urucum'] as const).map(tinta)
    const barra = h * 0.62
    const p = [...pesos, ...pesos].slice(0, barra / FINA)
    repartir(p, barra).forEach(([y, d], i) => {
      t.fillStyle = cores[i % 5]
      const a = w * passo(i, p.length)
      t.fillRect(i % 2 ? w - a : 0, y, a, d + SOBRA)
    })
    const maior = Math.max(...pesos)
    const fios = 45
    for (let i = 0; i < fios; i++) {
      t.fillStyle = cores[i % 5]
      const comprido = (h - barra) * (0.3 + 0.7 * (pesos[i % pesos.length] / maior))
      t.fillRect((w / fios) * (i + 0.5) - 5, barra, 10, comprido * passo(i, fios))
    }
  },

  /** Um novelo no canto: cada volta é uma palavra. */
  novelo(t, pesos, w, h, passo) {
    const cores = (['jenipapo', 'acafrao', 'algodao', 'pau'] as const).map(tinta)
    const raio = Math.min(h, w * 0.92)
    const p = pesos.slice(0, raio / FINA)
    repartir(p, raio).forEach(([de], i) => {
      t.fillStyle = cores[i % 4]
      t.beginPath()
      t.arc(w, 0, (raio - de) * passo(i, p.length), 0, Math.PI * 2)
      t.fill()
    })
  },
}

export function pintarTecido(t: Tela, fundo: Fundo, pesos: readonly number[], w: number, h: number, alto: number, avanco = 1, comBarra = false) {
  const passo: Passo = (i, n) => 1 - (1 - Math.min(1, Math.max(0, avanco * 1.6 - (0.6 * i) / n))) ** 3
  t.fillStyle = tinta(fundo.cor)
  t.fillRect(0, 0, w, h)
  TECIDOS[fundo.id](t, pesos, w, alto, passo)
  if (!comBarra) return
  const novelo = fundo.id === 'novelo'
  t.save()
  t.translate(w, h)
  t.rotate(Math.PI)
  t.beginPath()
  t.rect(0, 0, w, novelo ? 190 : 110)
  t.clip()
  TECIDOS[fundo.id](t, pesos, w, novelo ? 190 : 260, passo)
  t.restore()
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

/** A imagem inteira. A prévia e o arquivo saem daqui. `avanco` vai de 0 a 1 enquanto o tecido se forma. */
export function pintar(t: Tela, f: Formato, fundo: Fundo, c: Composicao, pesos: readonly number[], letras: Letras, avanco = 1) {
  // No Status, uma barra do mesmo tecido fecha o pé, na faixa em que o aplicativo põe os botões dele.
  pintarTecido(t, fundo, pesos, f.w, f.h, c.tecido, avanco, f.id === 'status')
  t.fillStyle = tinta(fundo.letra)
  t.textBaseline = 'alphabetic'
  t.font = `400 ${c.corpo}px ${letras.texto}`
  c.linhas.forEach((l, i) => t.fillText(l, c.lado, c.yTexto + c.entre * (i + 0.5) + c.corpo * 0.3))
  t.font = `600 ${LETRA_REF}px ${letras.ref}`
  c.ref.forEach((l, i) => t.fillText(l, c.lado, c.yRef + LINHA_REF * i + 44))
  t.font = `400 38px ${letras.ref}`
  t.fillText(CREDITO, c.lado, c.fim - 8)
}
