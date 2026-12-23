'use client'
import { lerAjustes, useAjustes } from '@/dados/ajustes'
import { carregarCapitulo } from '@/dados/biblia'
import type { NotaDoCapitulo } from '@/dados/banco'
import { acharVerso } from '@/nucleo/texto'
import { codigoTrecho, textoDoTrecho, trechoDe, type Trecho } from '@/nucleo/trecho'
import { EscolherPassagem, type Passagem } from '../EscolherPassagem'
import { Folha } from '../Folha'
import { useCapitulo } from '../inicio/useCapitulo'
import { Anotacao } from '../leitura/Anotacao'
import css from './Escrever.module.css'

/** O que está sendo escrito. Sem trecho, a pessoa ainda vai escolher, a partir de `inicial`. */
export interface Alvo {
  trecho?: Trecho
  inicial?: { l: string; c: number }
}

/** Escolher o trecho e escrever, sem sair dos Guardados. Fica fora das listas: nada do que muda nelas fecha a folha. */
export function Escrever({ alvo, notas, aoEscolher, aoFechar }: { alvo: Alvo; notas: readonly NotaDoCapitulo[]; aoEscolher: (t: Trecho) => void; aoFechar: () => void }) {
  if (alvo.trecho) return <NoTrecho trecho={alvo.trecho} notas={notas} aoFechar={aoFechar} />

  const escolher = async ({ l, c, v, ate = v }: Passagem) => {
    if (!v) return aoEscolher({ l, c, vs: [] })
    const vs = Array.from({ length: ate! - v + 1 }, (_, i) => v + i)
    // Um bloco unido, como Marcos 5:18-19, entra inteiro.
    const versos = await carregarCapitulo(l, c, lerAjustes().versao)
      .then((cap) => vs.flatMap((x) => acharVerso(cap, x) ?? []))
      .catch(() => [])
    aoEscolher(versos.length ? trechoDe(l, c, versos) : { l, c, vs })
  }
  return (
    <Folha titulo="Onde você quer anotar?" aoFechar={aoFechar} className={css.folha}>
      <p className={css.como}>Escolha o livro e o capítulo. Depois, um versículo ou o capítulo inteiro.</p>
      <EscolherPassagem inicial={alvo.inicial} comVersiculoInicial aoEscolher={(p) => void escolher(p)} />
    </Folha>
  )
}

function NoTrecho({ trecho, notas, aoFechar }: { trecho: Trecho; notas: readonly NotaDoCapitulo[]; aoFechar: () => void }) {
  const { versao } = useAjustes()
  const { cap } = useCapitulo(trecho.vs.length ? trecho.l : undefined, trecho.c, versao)
  const ref = codigoTrecho(trecho)
  return <Anotacao trecho={trecho} atual={notas.find((n) => n.ref === ref)} citacao={cap && textoDoTrecho(cap, trecho)} aoFechar={aoFechar} />
}
