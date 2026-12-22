import type { NotaDoCapitulo } from '@/dados/banco'
import { diaCorrido } from '@/nucleo/calendario'
import { destacar, limpar, podeBuscar, termosDe, type Pedaco } from '@/nucleo/busca'
import { interpretar } from '@/nucleo/referencia'
import { nomeTrecho } from '@/nucleo/trecho'

/** O nome do trecho e o texto da pessoa, divididos no que casou com a busca e no resto. Sem busca, inteiros. */
export interface Achada {
  nome: readonly Pedaco[]
  texto: readonly Pedaco[]
}

const prontas = new WeakMap<NotaDoCapitulo, { inteira: Achada; limpo: string }>()
const inteiro = (t: string, marca = false): Pedaco[] => [{ t, marca }]

/** O texto sem acento, maiúscula nem pontuação fica pronto na primeira vez: são muitas anotações a cada letra digitada. */
function preparar(nota: NotaDoCapitulo) {
  let p = prontas.get(nota)
  if (!p) {
    const nome = nomeTrecho(nota.trecho)
    const limpo = limpar(`${nome} ${nota.texto}`)
    prontas.set(nota, (p = { inteira: { nome: inteiro(nome), texto: inteiro(nota.texto) }, limpo }))
  }
  return p
}

/** "Jo 15:6" acha também quem anotou em João 15:5-7 ou no capítulo inteiro. */
function porReferencia(busca: string): ((n: NotaDoCapitulo) => boolean) | undefined {
  const p = interpretar(busca)
  if (p?.tipo !== 'ok' || !p.c) return
  const { v, ate = v } = p
  const livros = [p.l, ...p.outros]
  return ({ trecho: { l, c, vs } }) => livros.includes(l) && c === p.c && (!v || !vs.length || vs.some((x) => x >= v && x <= ate!))
}

/** As anotações achadas, com o que casou em cada uma. Nulo quando ainda não há o que procurar, como uma letra só. */
export function procurar(notas: readonly NotaDoCapitulo[], busca: string): ReadonlyMap<NotaDoCapitulo, Achada> | null {
  const naReferencia = porReferencia(busca)
  if (!naReferencia && !podeBuscar(busca)) return null
  const termos = termosDe(busca)
  const achadas = new Map<NotaDoCapitulo, Achada>()
  for (const nota of notas) {
    const { inteira, limpo } = preparar(nota)
    const noTexto = termos.every((t) => limpo.includes(t))
    const noNome = naReferencia?.(nota)
    if (!noTexto && !noNome) continue
    achadas.set(nota, {
      nome: noNome ? inteiro(inteira.nome[0].t, true) : destacar(inteira.nome[0].t, termos),
      texto: noTexto ? destacar(nota.texto, termos) : inteira.texto,
    })
  }
  return achadas
}

export const semBusca = (nota: NotaDoCapitulo): Achada => preparar(nota).inteira

const noAno = new Intl.DateTimeFormat('pt-BR', { day: 'numeric', month: 'long' })
const comAno = new Intl.DateTimeFormat('pt-BR', { day: 'numeric', month: 'long', year: 'numeric' })

/** "Hoje", "Ontem", "12 de dezembro" ou, de outro ano, "12 de dezembro de 2025". */
export function quando(em: number, agora: Date): string {
  const d = new Date(em)
  const dias = diaCorrido(agora) - diaCorrido(d)
  if (Number.isNaN(dias)) return ''
  if (dias === 0) return 'Hoje'
  if (dias === 1) return 'Ontem'
  return (d.getFullYear() === agora.getFullYear() ? noAno : comAno).format(d).replace(/^1 /, '1º ')
}
