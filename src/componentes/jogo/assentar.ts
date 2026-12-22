/** O que sobra entre a última alternativa e o retorno. */
const FOLGA = 6
/** O que sobra no alto da tela. A barra tem quase isso em cima do botão de sair, que é o primeiro da tela. */
const RESPIRO = 10

/**
 * Depois da resposta, o retorno entra embaixo e cobre parte da tela. Rola só o que falta para as alternativas aparecerem
 * acima dele, sem esconder em cima a certa, a escolhida e o `foco`, se houver. Onde ele não fica preso, rola até ele.
 * Se as alternativas já saíram da tela, como em Quem sou eu?, `pecas` é o jogo inteiro. Chame ao desenhar a resposta.
 * Devolve o que desfaz os ajustes, para a próxima pergunta.
 */
export function assentar(pecas: HTMLElement, { foco, behavior = 'instant' }: { foco?: Element | null; behavior?: ScrollBehavior } = {}) {
  const campo = pecas.closest('main')!
  const retorno = campo.lastElementChild!
  const preso = getComputedStyle(retorno).position === 'sticky'
  const naPagina = (e: Element) => {
    const { top, bottom } = e.getBoundingClientRect()
    return { de: top + scrollY, ate: bottom + scrollY }
  }
  const medir = () => {
    const vistas = [...pecas.querySelectorAll('[data-estado]')].filter((e) => e.getClientRects().length).map(naPagina)
    const alvos = [...pecas.querySelectorAll('[data-estado="certa"], [data-estado="errada"]')].map(naPagina)
    if (foco) alvos.push(naPagina(foco))
    const { height } = campo.getBoundingClientRect()
    const fim = Math.max(0, height - innerHeight)
    return {
      fim,
      falta: preso ? Math.max(...vistas.map((v) => v.ate)) + FOLGA - innerHeight + retorno.getBoundingClientRect().height : fim,
      teto: Math.min(...alvos.map((a) => a.de)) - RESPIRO,
    }
  }
  let m = medir()
  // Não cabe tudo: ficam só a certa e a escolhida.
  if (preso && m.falta > m.teto) {
    pecas.dataset.so = 'marcadas'
    m = medir()
  }
  let topo = Math.max(0, Math.min(m.falta, m.teto, m.fim))
  // A barra do alto fica inteira ou sai inteira, com o relógio. Para sair, a tela ganha a altura dela, e quem cresce é o tecido.
  const barra = Math.min(...[campo.querySelector('h1')!, pecas].map((e) => naPagina(e).de))
  if (topo <= RESPIRO) topo = Math.min(topo, naPagina(campo.querySelector('a, button')!).de)
  else if (topo < barra) {
    campo.style.minHeight = `calc((100dvh + ${barra}px) / var(--vezes, 1))`
    m = medir()
    topo = Math.min(m.fim, m.teto)
  }
  scrollTo({ top: topo, behavior })
  return () => {
    delete pecas.dataset.so
    campo.style.minHeight = ''
  }
}
