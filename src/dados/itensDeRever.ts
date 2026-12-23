import afirmacoes from '../../conteudo/jogos/afirmacoes.json'
import falas from '../../conteudo/jogos/falas.json'
import lacunas from '../../conteudo/jogos/lacunas.json'
import perguntas from '../../conteudo/perguntas.json'
import type { Afirmacao, Fala, Lacuna } from '@/nucleo/jogos'
import type { Pergunta } from '@/nucleo/perguntas'
import { lerCodigo } from '@/nucleo/referencia'
import type { Passo } from '@/nucleo/trilha'
import { refDeCor } from './rever'
import { pontoDe } from './trilha'

/** As perguntas dos jogos têm os mesmos campos dos exercícios da lição: para rever, todas viram um deles. */
const DOS_JOGOS = new Map<string, Passo>([
  ...(perguntas as Pergunta[]).map(({ id, referencia, ...p }): [string, Passo] => [`quiz/${id}`, { ...p, t: 'escolha', alternativas: [...p.alternativas], ref: referencia }]),
  ...(afirmacoes as Afirmacao[]).map((a): [string, Passo] => [`vf/${a.id}`, { ...a, t: 'vf' }]),
  ...(lacunas as Lacuna[]).map((l): [string, Passo] => [`lacuna/${l.id}`, { ...l, t: 'lacuna' }]),
  ...(falas as Fala[]).map((f): [string, Passo] => [`disse/${f.id}`, { ...f, t: 'disse' }]),
])

/** A lição de um item de lição, e o versículo de um item de cor. */
export const licaoDe = (item: string) => (item.startsWith('licao/') ? pontoDe(item.split('/')[1]) : undefined)
export const deCorDe = (item: string) => (item.startsWith('decor/') ? lerCodigo(refDeCor(item)) : null)

export const exercicioDe = (item: string): Passo | undefined => licaoDe(item)?.licao?.passos[Number(item.split('/')[2])] ?? DOS_JOGOS.get(item)

/** O que saiu do conteúdo do app não aparece mais. */
export const existe = (item: string) => Boolean(exercicioDe(item) ?? deCorDe(item))
