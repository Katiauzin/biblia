import { useEffect, useRef, useState } from 'react'
import { Botao } from '@/componentes/Botao'
import type { NotaDoCapitulo } from '@/dados/banco'
import { enderecoLeitura, formatar } from '@/nucleo/referencia'
import { nomeTrecho, type Trecho } from '@/nucleo/trecho'
import css from './Anotacoes.module.css'
import { useDeOnde } from './VoltarAoJogo'

/** Quantas aparecem antes de a pessoa pedir as outras. */
const PRIMEIRAS = 5

/** As anotações da pessoa neste capítulo, no fim da leitura. Sem nenhuma, é só um convite. */
export function Anotacoes({ l, c, notas, aoAbrir, aoIr }: { l: string; c: number; notas: NotaDoCapitulo[]; aoAbrir: (t: Trecho) => void; aoIr: (t: Trecho) => void }) {
  const [todas, setTodas] = useState(false)
  const lista = useRef<HTMLUListElement>(null)
  const nome = formatar({ l, c })
  // Uma só a mais não vale um botão.
  const corte = todas || notas.length <= PRIMEIRAS + 1 ? notas.length : PRIMEIRAS
  const doCapitulo = notas.some((n) => !n.trecho.vs.length)

  // O botão some: quem usa o teclado segue na primeira que apareceu.
  useEffect(() => {
    if (todas) lista.current?.children[PRIMEIRAS]?.querySelector<HTMLElement>('a, button')?.focus({ preventScroll: true })
  }, [todas])

  const anotar = (
    <Botao variante={notas.length ? 'contorno' : 'texto'} icone="nota" className={css.anotar} onClick={() => aoAbrir({ l, c, vs: [] })}>
      Anotar este capítulo
    </Botao>
  )
  if (!notas.length)
    return (
      <section className={css.convite} aria-label={`Suas anotações em ${nome}`} data-anotacoes>
        <p>Quer lembrar de algo de {nome}?</p>
        {anotar}
      </section>
    )
  return (
    <section className={css.anotacoes} aria-labelledby="suas-anotacoes" data-anotacoes>
      <h2 id="suas-anotacoes" tabIndex={-1}>
        Suas anotações em {nome}
      </h2>
      <ul ref={lista}>
        {notas.slice(0, corte).map((n) => (
          <Item key={n.ref} nota={n} aoAbrir={aoAbrir} aoIr={aoIr} />
        ))}
      </ul>
      {corte < notas.length && (
        <Botao variante="texto" className={css.outras} onClick={() => setTodas(true)}>
          Ver mais {notas.length - corte} anotações
        </Botao>
      )}
      <div className={css.pe}>
        {!doCapitulo && anotar}
        <Botao variante="texto" className={css.ver} href="/guardados?ver=anotacoes">
          Ver todas as anotações
        </Botao>
      </div>
    </section>
  )
}

function Item({ nota: { trecho, texto }, aoAbrir, aoIr }: { nota: NotaDoCapitulo; aoAbrir: (t: Trecho) => void; aoIr: (t: Trecho) => void }) {
  const nome = nomeTrecho(trecho)
  const de = useDeOnde()
  const p = useRef<HTMLParagraphElement>(null)
  const [aberta, setAberta] = useState(false)
  const [sobra, setSobra] = useState(false)

  useEffect(() => {
    const e = p.current!
    const vigia = new ResizeObserver(() => setSobra(e.scrollHeight > e.clientHeight + 1))
    if (!aberta) vigia.observe(e)
    return () => vigia.disconnect()
  }, [aberta, texto])

  return (
    <li className={css.item}>
      <div className={css.topo}>
        <h3>
          {trecho.vs.length ? (
            <a
              href={enderecoLeitura({ l: trecho.l, c: trecho.c, v: trecho.vs[0], de })}
              onClick={(e) => {
                if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
                e.preventDefault()
                aoIr(trecho)
              }}
            >
              {nome}
            </a>
          ) : (
            'Capítulo inteiro'
          )}
        </h3>
        <button type="button" aria-label={`Editar anotação em ${nome}`} onClick={() => aoAbrir(trecho)}>
          Editar
        </button>
      </div>
      <p ref={p} className={aberta ? undefined : css.curto}>
        {texto}
      </p>
      {(sobra || aberta) && (
        <button type="button" aria-label={`${aberta ? 'Ver menos' : 'Ver mais'} da anotação em ${nome}`} onClick={() => setAberta(!aberta)}>
          {aberta ? 'Ver menos' : 'Ver mais'}
        </button>
      )}
    </li>
  )
}
