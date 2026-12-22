'use client'
import Link from 'next/link'
import { Fragment, memo, useState } from 'react'
import type { NotaDoCapitulo } from '@/dados/banco'
import { enviarTexto } from '@/dados/compartilhar'
import type { Pedaco } from '@/nucleo/busca'
import { infoLivro } from '@/nucleo/livros'
import { enderecoLeitura } from '@/nucleo/referencia'
import type { Capitulo } from '@/nucleo/tipos'
import { nomeTrecho, versosDoTrecho, type Trecho } from '@/nucleo/trecho'
import { avisar } from '../Avisos'
import { estiloDoGrupo } from '../biblia/cores'
import { TextoDoVerso } from '../inicio/TextoDoVerso'
import css from './Anotada.module.css'
import { tirar } from './tirar'

/** Mais do que isso ocuparia a tela toda no celular. */
const comprida = (t: string) => t.length > 700 || t.split('\n').length > 14

interface Props {
  nota: NotaDoCapitulo
  nome: readonly Pedaco[]
  texto: readonly Pedaco[]
  dia: string
  cap?: Capitulo
  /** O livro não abriu. */
  falhou: boolean
  /** Embaixo do nome do livro, o do trecho desce um nível. */
  Titulo: 'h2' | 'h3'
  aoEditar: (t: Trecho) => void
}

const comMarca = (p: readonly Pedaco[]) => p.map((x, i) => (x.marca ? <mark key={i}>{x.t}</mark> : x.t))

/** Uma anotação do caderno: o que a pessoa escreveu e, embaixo, o trecho da Bíblia em poucas linhas. */
export const Anotada = memo(function Anotada({ nota, nome, texto, dia, cap, falhou, Titulo, aoEditar }: Props) {
  const { trecho } = nota
  const { l, c, vs } = trecho
  const ref = nomeTrecho(trecho)
  const [toda, setToda] = useState(false)
  // Quem procurou precisa ver a palavra achada, onde quer que ela esteja.
  const cortar = !toda && comprida(nota.texto) && !texto.some((p) => p.marca)

  const compartilhar = async () => {
    const recado = { enviado: '', cancelado: '', copiado: 'Texto copiado. Cole onde quiser.', falhou: 'Não deu para compartilhar. Tente de novo.' }[await enviarTexto(`${nota.texto}\n\n${ref}`)]
    if (recado) avisar(recado)
  }

  return (
    <>
      {/* Na tela, o trecho fica embaixo do texto. Aqui ele vem antes porque é o título: assim o leitor de tela diz primeiro de onde é a anotação. */}
      <div className={css.trecho} style={estiloDoGrupo(infoLivro(l)!)}>
        <Titulo>
          <Link href={enderecoLeitura({ l, c, v: vs[0] })} prefetch={false}>
            {comMarca(nome)}
          </Link>
        </Titulo>
        {vs.length > 0 && (falhou ? <p className="sub">Este texto ainda não está no aparelho.</p> : <blockquote>{cap && <Citacao cap={cap} trecho={trecho} />}</blockquote>)}
      </div>
      <p className={css.dia}>{dia}</p>
      <p className={`${css.texto} ${cortar ? css.cortado : ''}`}>{comMarca(texto)}</p>
      {cortar && (
        <button type="button" className={css.mais} onClick={() => setToda(true)}>
          Ver a anotação toda
        </button>
      )}
      <div className={css.acoes}>
        <button type="button" aria-label={`Editar anotação em ${ref}`} onClick={() => aoEditar(trecho)}>
          Editar
        </button>
        <button type="button" aria-label={`Compartilhar anotação em ${ref}`} onClick={() => void compartilhar()}>
          Compartilhar
        </button>
        <button type="button" aria-label={`Apagar anotação de ${ref}`} onClick={(e) => void tirar(e, 'notas', nota.ref)}>
          Apagar
        </button>
      </div>
    </>
  )
})

/** O começo do trecho. A folha de estilo corta em três linhas; quatro versículos sempre passam disso ou acabam antes. */
function Citacao({ cap, trecho }: { cap: Capitulo; trecho: Trecho }) {
  const versos = versosDoTrecho(cap, trecho)
  return (
    <>
      {versos.slice(0, 4).map((x, i, l) => (
        <Fragment key={x.v}>
          {i > 0 && ((l[i - 1].ate ?? l[i - 1].v) + 1 === x.v ? ' ' : ' [...] ')}
          <TextoDoVerso verso={x} />
        </Fragment>
      ))}
      {versos.length > 4 && ' ...'}
    </>
  )
}
