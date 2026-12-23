import { carregarCapitulo } from '@/dados/biblia'
import { deCorDe, exercicioDe, licaoDe } from '@/dados/itensDeRever'
import { daParte } from '@/nucleo/decor'
import { codigo } from '@/nucleo/referencia'
import type { Revisao } from '@/nucleo/rever'
import { acharVerso, textoDe } from '@/nucleo/texto'
import type { Capitulo } from '@/nucleo/tipos'
import { codigoTrecho, lerTrecho, textoDoTrecho, trechoDe, versosDoTrecho, type Trecho } from '@/nucleo/trecho'
import { semAspasSoltas } from '../trilha/aula'

/** O trecho que o item abre na Bíblia. Pôr na ordem e ligar os pares valem pelo trecho da lição. */
export function trechoDoItem(item: string): string {
  const e = exercicioDe(item)
  return e && 'ref' in e ? e.ref : (licaoDe(item)?.licao?.ref ?? codigo(deCorDe(item)!))
}

/** A parte do trecho que decide a resposta: quase sempre um versículo só. */
export function ondeDecide(cap: Capitulo, t: Trecho, evidencia: string): Trecho {
  const vs = versosDoTrecho(cap, t)
  for (let n = 1; n <= vs.length; n++)
    for (let i = 0; i + n <= vs.length; i++) {
      const parte = trechoDe(t.l, t.c, vs.slice(i, i + n))
      if (textoDoTrecho(cap, parte).includes(evidencia)) return parte
    }
  return t
}

export interface Verso {
  ref: string
  texto: string
}
/** O versículo do item, com o texto da Bíblia do app. */
export function versoDoItem(cap: Capitulo, { item, decor }: Pick<Revisao, 'item' | 'decor'>): Verso {
  const e = exercicioDe(item)
  if (!e) {
    const verso = acharVerso(cap, deCorDe(item)!.v)
    return { ref: trechoDoItem(item), texto: verso ? daParte(textoDe(verso), decor) : '' }
  }
  const inteiro = lerTrecho(!('ref' in e) ? licaoDe(item)!.licao!.levar : trechoDoItem(item))!
  const t = 'evidencia' in e ? ondeDecide(cap, inteiro, e.evidencia) : inteiro
  return { ref: codigoTrecho(t), texto: semAspasSoltas(textoDoTrecho(cap, t)) }
}

/** Os versículos do que foi revisto, sem repetir. Sem o livro no aparelho e sem internet, fica só a referência. */
export async function versosDe(lista: readonly Revisao[]): Promise<Verso[]> {
  const todos = await Promise.all(
    lista.map(async (r) => {
      const ref = trechoDoItem(r.item)
      const { l, c } = lerTrecho(ref)!
      const cap = await carregarCapitulo(l, c, r.decor?.versao).catch(() => null)
      return cap ? versoDoItem(cap, r) : { ref, texto: '' }
    }),
  )
  return [...new Map(todos.map((v) => [v.ref, v])).values()]
}
