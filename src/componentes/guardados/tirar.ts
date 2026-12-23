import type { MouseEvent } from 'react'
import { apagar, banco, gravar, insistir } from '@/dados/banco'
import { refDeCor } from '@/dados/rever'
import { avisar } from '../Avisos'
import { esquecerTreino } from '../decor/treinos'
import { voltarAtras } from '../voltarAtras'
import type { Lista } from './useGuardados'

const FEITO: Record<Lista, string> = { marcacoes: 'Marcação apagada', favoritos: 'Tirado dos favoritos', notas: 'Anotação apagada', decor: 'Tirado dos versículos de cor' }

/** Tira o versículo de Guardar de cor, de Para rever e do treino que ficou no meio. */
async function apagarDeCor(item: string) {
  const antes = await insistir(() => banco.rever.get(item)).catch(() => undefined)
  if (!antes || !(await gravar(() => banco.rever.delete(antes.item)))) return null
  esquecerTreino(refDeCor(item))
  // Entre apagar e desfazer, a pessoa pode ter começado de novo: vale o que ela fez por último.
  return () => gravar(async () => void ((await banco.rever.get(antes.item)) ?? (await banco.rever.put(antes))))
}

/** Um por vez: em aparelho lento, um segundo toque no mesmo botão diria que não deu para apagar. */
let apagando = false

/** `ref` é o versículo ou o trecho, e em Guardar de cor é o treino. Apaga o item em que o botão está e oferece o Desfazer. Quem usa o teclado continua no item vizinho, e não volta para o começo da página. */
export async function tirar(e: MouseEvent<HTMLButtonElement>, lista: Lista, ref: string) {
  const li = e.currentTarget.closest('li')!
  const todos = [...document.querySelectorAll('[data-item]:not([hidden])')]
  const i = todos.indexOf(li)
  const vizinho = (todos[i + 1] ?? todos[i - 1])?.querySelector('a') ?? document.querySelector<HTMLElement>('h1')
  // Um clique do teclado ou do leitor de tela não tem número de toques.
  const focar = e.detail === 0
  if (apagando) return
  apagando = true
  const desfazer = await (lista === 'decor' ? apagarDeCor(ref) : apagar(lista, ref))
  apagando = false
  if (!desfazer) return void avisar('Não deu para apagar. Tente de novo.')
  vizinho?.focus({ preventScroll: true })
  avisar(FEITO[lista], {
    rotulo: 'Desfazer',
    fazer: () => void voltarAtras(desfazer),
    focar,
  })
}
