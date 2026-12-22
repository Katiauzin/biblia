'use client'
import Link from 'next/link'
import { useEffect, useRef, useState } from 'react'
import { infoLivro, LIVROS } from '@/nucleo/livros'
import { enderecoLeitura, formatar, lerCodigo } from '@/nucleo/referencia'
import css from './sobre.module.css'

interface Conserto {
  ref: string
  de: string
  para: string
}

/** A lista é comprida: só vem quando a pessoa abre este bloco. */
export function Digitacao() {
  const caixa = useRef<HTMLDivElement>(null)
  const [lista, setLista] = useState<Conserto[]>()

  useEffect(() => {
    const bloco = caixa.current?.closest('details')
    const abriu = () => bloco?.open && void import('../../../conteudo/digitacao-blivre.json').then((m) => setLista(m.default))
    abriu()
    bloco?.addEventListener('toggle', abriu)
    return () => bloco?.removeEventListener('toggle', abriu)
  }, [])

  return (
    <div ref={caixa}>
      {LIVROS.map(({ id }) => ({ id, daqui: lista?.filter((d) => d.ref.startsWith(id)) ?? [] }))
        .filter(({ daqui }) => daqui.length)
        .map(({ id, daqui }) => (
          <details key={id} className={css.digitacao}>
            <summary>
              <h4>{infoLivro(id)!.nome}</h4>
              <span>{daqui.length}</span>
            </summary>
            <ul>
              {daqui.map((d, i) => (
                <li key={i}>
                  <Link href={enderecoLeitura(lerCodigo(d.ref)!)}>{formatar(lerCodigo(d.ref)!)}</Link>
                  <span>
                    {d.de.trim() === d.para.trim() ? (
                      'Tinha um espaço no meio de uma palavra'
                    ) : (
                      <>
                        Estava “{d.de.trim()}”, ficou “<strong>{d.para.trim()}</strong>”
                      </>
                    )}
                  </span>
                </li>
              ))}
            </ul>
          </details>
        ))}
    </div>
  )
}
