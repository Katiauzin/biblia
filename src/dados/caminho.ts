/**
 * De onde a pessoa veio, para o Voltar do app voltar no histórico em vez de abrir a tela de novo.
 * O Safari só conta isso (window.navigation) a partir do 26.2, e no app instalado do iPhone não há o voltar do navegador.
 * Por isso cada passo guarda no histórico qual é a tela de antes e quantos passos atrás ela está.
 */
interface Antes {
  rota: string
  passos: number
}

/** A rota na tela. Vazia só enquanto a página abre. */
let rota = ''
/** A rota de onde a pessoa acabou de chegar, até o passo novo ser anotado. */
let chegouDe: string | null = null
let atual: Antes | null = null

export function lembrarRota(r: string) {
  if (r === rota) return
  chegouDe = rota
  rota = r
}

/** Chame a cada passo de uma tela que tem o botão Voltar. Quem volta a um passo encontra o que ficou anotado nele. */
export function anotarAntes() {
  lembrarRota(location.pathname)
  const { antes } = (history.state ?? {}) as { antes?: Antes | null }
  if (antes !== undefined) atual = antes
  // Sem rota anterior, a pessoa abriu o app direto aqui: não há para onde voltar.
  else if (chegouDe !== null) atual = chegouDe ? { rota: chegouDe, passos: 1 } : null
  else atual &&= { ...atual, passos: atual.passos + 1 }
  chegouDe = null
  if (antes === undefined) history.replaceState({ ...history.state, antes: atual }, '')
}

/** O que o passo seguinte, dentro da mesma tela, leva anotado. Sem esperar a tela se redesenhar, um Voltar tocado logo em seguida já acerta. */
export const umAdiante = () => {
  const antes = history.state?.antes as Antes | null | undefined
  return antes && { ...antes, passos: antes.passos + 1 }
}

/** A última tela que não é esta, ou nulo se não dá para saber. */
export function telaDeAntes(): Antes | null {
  const nav = window.navigation as Navigation | undefined
  if (!nav?.currentEntry) return (history.state?.antes as Antes | undefined) ?? null
  const aqui = nav.currentEntry.index
  const e = nav.entries().findLast((e) => e.index < aqui && e.url && new URL(e.url).pathname !== location.pathname)
  return e ? { rota: new URL(e.url!).pathname, passos: aqui - e.index } : null
}
