/** Contas de rolagem da leitura. A tela inteira rola, com o cabeçalho preso no topo. */

const calmo = () => document.documentElement.dataset.calmo === 'true'

export const elementoDoVerso = (v: number) => document.querySelector<HTMLElement>(`[data-v="${v}"]`)

/** Altura do que está preso na base da tela: folha dos versículos ou controles da voz. Quem cobre o texto leva data-cobre. */
export const alturaCoberta = () => Math.max(0, ...[...document.querySelectorAll<HTMLElement>('[data-cobre]')].map((e) => (e.closest('dialog') ?? e).offsetHeight))

const cabecalho = () => document.querySelector('[data-cabecalho]')
/** Em tela estreita e baixa, o cabeçalho rola com o texto enquanto há versículo escolhido. */
export const cabecalhoSolto = () => cabecalho() !== null && getComputedStyle(cabecalho()!).position === 'static'

/** Parte da tela em que o texto aparece, sem o cabeçalho e sem o que cobre a base. */
export function areaLivre() {
  const topo = Math.max(0, cabecalho()?.getBoundingClientRect().bottom ?? 0)
  return { topo, base: innerHeight - alturaCoberta() }
}

const rolar = (dy: number, suave: boolean) => {
  if (Math.abs(dy) > 1) scrollBy({ top: dy, behavior: suave && !calmo() ? 'smooth' : 'instant' })
}

/** Onde o versículo começa para quem lê: no rótulo em cima dele, como a letra do Salmo 119, se houver. Com pouco espaço, como na voz em uma tela muito pequena, vale mais o texto. */
function comecoDoVerso(e: HTMLElement) {
  const { top } = e.getBoundingClientRect()
  const { topo, base } = areaLivre()
  const antes = e.previousElementSibling
  const rotulo = antes?.matches('[data-rotulo]') ? antes.getBoundingClientRect().top : top
  return top - rotulo < (base - topo) / 4 ? rotulo : top
}

/** Põe o versículo logo abaixo do cabeçalho, com o rótulo dele. `parte` desce dentro dele, de 0 a 1. */
export function irAoVerso(v: number, suave = false, parte = 0, folga = 16) {
  const e = elementoDoVerso(v)
  if (!e) return
  if (!parte) return rolar(comecoDoVerso(e) - areaLivre().topo - folga, suave)
  voltarAoVerso(v, parte, folga, suave)
}

/** Deixa um ponto do versículo a uma distância do cabeçalho, sem olhar o rótulo. */
export function voltarAoVerso(v: number, parte: number, folga: number, suave = false) {
  const r = elementoDoVerso(v)?.getBoundingClientRect()
  if (r) rolar(r.top + r.height * parte - areaLivre().topo - folga, suave)
}

/** Move só o necessário para o versículo aparecer inteiro. */
export function mostrarVerso(v: number) {
  const e = elementoDoVerso(v)
  if (!e) return
  const r = e.getBoundingClientRect()
  const { topo, base } = areaLivre()
  const sobra = r.bottom - base + 20
  const ateOComeco = comecoDoVerso(e) - topo - 16
  if (r.top < topo) rolar(ateOComeco, true)
  else if (sobra > 0) rolar(Math.min(sobra, ateOComeco), true)
}

/** Põe o começo do versículo abaixo do cabeçalho, se ele acabou de voltar e o cobriu. */
export function descobrirVerso(v: number) {
  const y = elementoDoVerso(v)?.getBoundingClientRect().top ?? -1
  const { topo } = areaLivre()
  if (y >= 0 && y < topo) rolar(y - topo - 16, true)
}

export function naTela(v: number, inteiro = false) {
  const r = elementoDoVerso(v)?.getBoundingClientRect()
  if (!r) return false
  const { topo, base } = areaLivre()
  return inteiro ? r.top >= topo && r.bottom <= base : r.bottom > topo && r.top < base
}
