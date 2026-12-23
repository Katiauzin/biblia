import { TRADUCAO } from '@/dados/biblia'
import { banco, insistir, posicoesRecentes, type Leitura, type Posicao } from '@/dados/banco'
import { useConsulta } from '@/dados/consulta'
import { totalCapitulos, totalVersiculos, vizinhos } from '@/nucleo/referencia'

export interface Retomada {
  l: string
  c: number
  /** Versículo onde parou. Sem ele, o capítulo é novo. */
  v?: number
  /** Capítulo que a pessoa acabou de terminar. */
  lido?: { l: string; c: number }
}

/** Letras que sobram na última tela de um capítulo. Medido na leitura: de 200 em celular pequeno a 850 em tela larga. */
const UMA_TELA = 900

/** Quantas letras faltam, pela média do livro. Conta o próprio versículo. */
function falta({ livro, c, v }: Posicao): number {
  const { letras, versiculos } = TRADUCAO.livros.find((x) => x.id === livro)!
  return ((totalVersiculos(livro, c) - v + 1) * letras) / versiculos.reduce((a, b) => a + b)
}

/**
 * A posição guardada é o versículo do topo da tela, e não o último lido. Por isso, terminou quem marcou o capítulo
 * como lido depois de parar ali, ou parou onde o resto do capítulo já lido cabe na tela.
 */
function terminou(p: Posicao, lidos: Leitura[]): boolean {
  const lido = lidos.find((x) => x.cap === `${p.livro}.${p.c}`)
  return Boolean(lido && (lido.em >= p.em || falta(p) <= UMA_TELA))
}

/** De onde seguir em cada livro, do mais recente ao mais antigo. Capítulo terminado leva ao próximo. */
export function retomadas(posicoes: Posicao[], lidos: Leitura[]): Retomada[] {
  const lista: Retomada[] = []
  for (const p of posicoes) {
    const { livro: l, c, v } = p
    if (!(c >= 1 && c <= totalCapitulos(l))) continue
    const acabou = terminou(p, lidos)
    const { depois } = vizinhos(l, c)
    // Livro terminado só aparece se foi a última leitura: aí a pessoa pode seguir para o próximo.
    if (acabou && depois?.l !== l && lista.length) continue
    const r = !acabou ? { l, c, v: Math.max(1, v) } : depois ? { ...depois, lido: { l, c } } : { l, c, lido: { l, c } }
    if (!lista.some((x) => x.l === r.l && x.c === r.c)) lista.push(r)
  }
  return lista
}

export async function emAndamento(): Promise<Retomada[]> {
  try {
    const [posicoes, lidos] = await Promise.all([posicoesRecentes(), insistir(() => banco.leituras.toArray())])
    return retomadas(posicoes, lidos).slice(0, 3)
  } catch {
    // Sem acesso ao banco, como em algumas abas privadas: a tela mostra por onde começar.
    return []
  }
}

/** Ainda não fez nada neste aparelho: não leu, não jogou, não começou um plano nem guardou um versículo de cor. Sem valor enquanto lê o aparelho. */
export const useNova = () =>
  useConsulta(
    () =>
      insistir(() => Promise.all([banco.posicoes, banco.leituras, banco.partidas, banco.dias, banco.planos, banco.rever].map((t) => t.count())))
        .then((n) => !n.some(Boolean))
        .catch(() => true),
    [],
    true,
  )
