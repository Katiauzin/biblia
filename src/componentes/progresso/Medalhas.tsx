import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { ganhas, proximas, useAnunciadas } from '@/dados/progresso'
import { MEDALHAS, type Feitos, type Medalha } from '@/nucleo/progresso'
import { Botao } from '../Botao'
import { Folha } from '../Folha'
import { Icone } from '../Icone'
import css from './Medalhas.module.css'
import { Pano } from './Pano'

const PROXIMAS = 3
const numero = (n: number) => n.toLocaleString('pt-BR')

/** As medalhas da pessoa e as mais próximas. Tocar em uma abre a lista inteira, com como cada uma foi feita. */
export function Medalhas({ feitos }: { feitos: Feitos }) {
  const tem = ganhas(feitos, useAnunciadas())
  /** A medalha em que a lista abre. Vazio abre no começo. */
  const [aberta, setAberta] = useState<string>()
  const secao = useRef<HTMLElement>(null)
  const depois = proximas(feitos, tem, PROXIMAS)

  // Quem vem do aviso de medalha nova chega direto aqui. A seção só existe depois de ler o aparelho.
  useEffect(() => {
    if (location.hash === '#medalhas') secao.current?.scrollIntoView()
  }, [])

  return (
    <section ref={secao} id="medalhas" className={css.medalhas} aria-labelledby="titulo-medalhas">
      <div className={css.topo}>
        <h2 id="titulo-medalhas">Medalhas</h2>
        {tem.length > 0 && (
          <span>
            {tem.length} de {MEDALHAS.length}
          </span>
        )}
      </div>
      {tem.length > 0 ? (
        <ul className={css.ganhas}>
          {MEDALHAS.filter((m) => tem.includes(m.id)).map((m, i) => (
            <li key={m.id}>
              <button type="button" onClick={() => setAberta(m.id)} style={{ '--i': i } as CSSProperties}>
                <Pano id={m.id} className={css.tece} />
                {m.nome}
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p>Cada medalha é um tecido diferente. A primeira vem com um capítulo.</p>
      )}
      {depois.length > 0 && (
        <>
          <h3>{tem.length ? 'As próximas' : 'Para começar'}</h3>
          <ul className={css.lista}>
            {depois.map((m) => (
              <Item key={m.id} m={m} feitos={feitos} />
            ))}
          </ul>
        </>
      )}
      <Botao variante="contorno" cheio onClick={() => setAberta('')}>
        Ver todas
      </Botao>
      {aberta !== undefined && <Todas feitos={feitos} tem={tem} em={aberta} aoFechar={() => setAberta(undefined)} />}
    </section>
  )
}

function Item({ m, feitos, ganha = false }: { m: Medalha; feitos: Feitos; ganha?: boolean }) {
  const [feito, meta] = m.conta(feitos)
  return (
    <li data-medalha={m.id}>
      <Pano id={m.id} parte={ganha ? 1 : feito / meta} />
      <div>
        <b>{m.nome}</b>
        <p>{m.como}</p>
        {ganha ? (
          <p className={css.ganha}>
            <Icone nome="certo" tamanho={18} traco={3} />
            Conquistada
          </p>
        ) : (
          feito > 0 && (
            <p className={css.conta}>
              Já {feito === 1 ? 'foi' : 'foram'} {numero(feito)} de {numero(meta)}
            </p>
          )
        )}
      </div>
    </li>
  )
}

function Todas({ feitos, tem, em, aoFechar }: { feitos: Feitos; tem: string[]; em: string; aoFechar: () => void }) {
  const lista = useRef<HTMLUListElement>(null)
  useEffect(() => {
    if (!em) return
    // A folha só abre depois deste efeito.
    const quadro = requestAnimationFrame(() => {
      const item = lista.current?.querySelector<HTMLElement>(`[data-medalha="${em}"]`)
      item?.scrollIntoView({ block: 'center' })
      if (item) item.dataset.olhar = 'true'
    })
    return () => cancelAnimationFrame(quadro)
  }, [em])
  return (
    <Folha titulo="Todas as medalhas" aoFechar={aoFechar}>
      {/* Nada aqui dentro recebe foco: sem isto, o teclado não rola a lista. */}
      <ul ref={lista} className={`${css.lista} ${css.todas}`} tabIndex={0}>
        {MEDALHAS.map((m) => (
          <Item key={m.id} m={m} feitos={feitos} ganha={tem.includes(m.id)} />
        ))}
      </ul>
    </Folha>
  )
}
