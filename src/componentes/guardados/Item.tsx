'use client'
import Link from 'next/link'
import { memo } from 'react'
import { NOME_COR } from '@/dados/banco'
import { referenciaDe } from '@/nucleo/citacao'
import { enderecoLeitura, formatar } from '@/nucleo/referencia'
import { observacaoDe, textoDe } from '@/nucleo/texto'
import type { Versiculo } from '@/nucleo/tipos'
import { nomeTrecho, type Trecho } from '@/nucleo/trecho'
import { BotaoIcone } from '../Botao'
import { Icone } from '../Icone'
import { TextoDoVerso } from '../inicio/TextoDoVerso'
import css from './Item.module.css'
import { tirar } from './tirar'
import type { Guardado } from './useGuardados'

interface Props {
  item: Guardado
  lista: 'marcacoes' | 'favoritos'
  verso?: Versiculo
  /** O livro não abriu. */
  falhou: boolean
  aoEditar: (t: Trecho) => void
}

/** Um versículo marcado ou favorito, com o que a pessoa anotou nele. */
export const Item = memo(function Item({ item, lista, verso, falhou, aoEditar }: Props) {
  const { l, c } = item.onde
  const ref = verso ? referenciaDe(l, c, [verso]) : formatar(item.onde)
  return (
    <li className={css.item} data-item={item.ref} style={item.cor && { borderColor: `var(--f-${item.cor})` }}>
      <div className={css.topo}>
        <h2>
          <Link href={enderecoLeitura(item.onde)}>{ref}</Link>
        </h2>
        {item.cor && (
          <span className={css.cor} style={{ background: `var(--m-${item.cor})` }}>
            {NOME_COR[item.cor]}
          </span>
        )}
        <BotaoIcone
          className={css.apaga}
          rotulo={lista === 'marcacoes' ? `Apagar marcação de ${ref}` : `Tirar ${ref} dos favoritos`}
          nome="apaga"
          onClick={(e) => void tirar(e, lista, item.ref)}
        />
      </div>
      {falhou ? (
        <p className="sub">Este texto ainda não está no aparelho.</p>
      ) : (
        <blockquote className={css.texto}>{verso && (textoDe(verso) ? <TextoDoVerso verso={verso} /> : <i>{observacaoDe(verso)}</i>)}</blockquote>
      )}
      {item.notas.map((n) => {
        const trecho = nomeTrecho(n.trecho)
        // Anotação de um trecho maior: diz qual é e fica curta, porque se repete nos outros versículos dele.
        const maior = n.trecho.vs.length > 1 && trecho !== ref
        return (
          <div key={n.ref} className={css.nota}>
            <Icone nome="nota" tamanho={20} />
            <div>
              {maior ? <h3>Anotação em {trecho}</h3> : <span className="so">Anotação: </span>}
              <p className={maior ? css.curta : undefined}>{n.texto}</p>
              <button type="button" aria-label={`Editar anotação em ${trecho}`} onClick={() => aoEditar(n.trecho)}>
                Editar
              </button>
            </div>
          </div>
        )
      })}
    </li>
  )
})
