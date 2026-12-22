'use client'
import Link from 'next/link'
import { memo, type MouseEvent } from 'react'
import { apagar, NOME_COR } from '@/dados/banco'
import { referenciaDe } from '@/nucleo/citacao'
import { enderecoLeitura, formatar } from '@/nucleo/referencia'
import type { Versiculo } from '@/nucleo/tipos'
import { avisar } from '../Avisos'
import { BotaoIcone } from '../Botao'
import { Icone } from '../Icone'
import { TextoDoVerso } from '../inicio/TextoDoVerso'
import css from './Item.module.css'
import type { Guardado, Lista } from './useGuardados'

const APAGAR: Record<Lista, { rotulo: (ref: string) => string; feito: string }> = {
  marcacoes: { rotulo: (r) => `Apagar marcação de ${r}`, feito: 'Marcação apagada' },
  favoritos: { rotulo: (r) => `Tirar ${r} dos favoritos`, feito: 'Tirado dos favoritos' },
  notas: { rotulo: (r) => `Apagar anotação de ${r}`, feito: 'Anotação apagada' },
}

interface Props {
  item: Guardado
  lista: Lista
  verso?: Versiculo
  /** O livro não abriu. */
  falhou: boolean
  aoEditar: (item: Guardado) => void
}

export const Item = memo(function Item({ item, lista, verso, falhou, aoEditar }: Props) {
  const { l, c } = item.onde
  const ref = verso ? referenciaDe(l, c, [verso]) : formatar(item.onde)

  async function tirar(e: MouseEvent<HTMLButtonElement>) {
    // Quem usa o teclado continua no item vizinho, e não volta para o começo da página.
    const li = e.currentTarget.closest('li')!
    const vizinho = (li.nextElementSibling ?? li.previousElementSibling)?.querySelector('a') ?? document.querySelector<HTMLElement>('h1')
    const desfazer = await apagar(lista, item.ref)
    if (!desfazer) return void avisar('Não deu para apagar. Tente de novo.')
    vizinho?.focus({ preventScroll: true })
    avisar(APAGAR[lista].feito, {
      rotulo: 'Desfazer',
      fazer: () => void desfazer().then((deu) => deu || avisar('Não deu para desfazer.')),
    })
  }

  return (
    <li className={css.item} style={item.cor && { borderColor: `var(--f-${item.cor})` }}>
      <div className={css.topo}>
        <h2>
          <Link href={enderecoLeitura(item.onde)}>{ref}</Link>
        </h2>
        {item.cor && (
          <span className={css.cor} style={{ background: `var(--m-${item.cor})` }}>
            {NOME_COR[item.cor]}
          </span>
        )}
        <BotaoIcone className={css.apaga} rotulo={APAGAR[lista].rotulo(ref)} nome="apaga" onClick={tirar} />
      </div>
      {falhou ? (
        <p className="sub">Este texto ainda não está no aparelho.</p>
      ) : (
        <blockquote className={css.texto}>{verso && <TextoDoVerso verso={verso} />}</blockquote>
      )}
      {item.nota && (
        <div className={css.nota}>
          <Icone nome="nota" tamanho={20} />
          <div>
            <p>
              <span className="so">Anotação: </span>
              {item.nota}
            </p>
            {verso && (
              <button type="button" aria-label={`Editar anotação em ${ref}`} onClick={() => aoEditar(item)}>
                Editar
              </button>
            )}
          </div>
        </div>
      )}
    </li>
  )
})
