import type { MouseEvent } from 'react'
import { apagar } from '@/dados/banco'
import { avisar } from '../Avisos'
import { voltarAtras } from '../voltarAtras'
import type { Lista } from './useGuardados'

const FEITO: Record<Lista, string> = { marcacoes: 'Marcação apagada', favoritos: 'Tirado dos favoritos', notas: 'Anotação apagada' }

/** Um por vez: em aparelho lento, um segundo toque no mesmo botão diria que não deu para apagar. */
let apagando = false

/** Apaga o item em que o botão está e oferece o Desfazer. Quem usa o teclado continua no item vizinho, e não volta para o começo da página. */
export async function tirar(e: MouseEvent<HTMLButtonElement>, lista: Lista, ref: string) {
  const li = e.currentTarget.closest('li')!
  const todos = [...document.querySelectorAll('[data-item]:not([hidden])')]
  const i = todos.indexOf(li)
  const vizinho = (todos[i + 1] ?? todos[i - 1])?.querySelector('a') ?? document.querySelector<HTMLElement>('h1')
  // Um clique do teclado ou do leitor de tela não tem número de toques.
  const focar = e.detail === 0
  if (apagando) return
  apagando = true
  const desfazer = await apagar(lista, ref)
  apagando = false
  if (!desfazer) return void avisar('Não deu para apagar. Tente de novo.')
  vizinho?.focus({ preventScroll: true })
  avisar(FEITO[lista], {
    rotulo: 'Desfazer',
    fazer: () => void voltarAtras(desfazer),
    focar,
  })
}
