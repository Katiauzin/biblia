import { useEffect, useRef, useState, type MouseEvent } from 'react'
import { tocar as som } from '@/dados/som'
import { Icone } from '../Icone'
import css from './Embaralhado.module.css'
import { useDesliza } from './gestos'

/** Diz para a linha quanto os pedaços ocupam. Em tela baixa, os que já subiram saem de baixo: vale a altura do começo. */
function medirBanco(banco: HTMLElement | null) {
  if (!banco) return
  let largura = 0
  let alto = 0
  const olho = new ResizeObserver(() => {
    alto = Math.max(banco.offsetWidth === largura ? alto : 0, banco.offsetHeight)
    largura = banco.offsetWidth
    banco.parentElement!.style.setProperty('--banco', `${alto}px`)
  })
  olho.observe(banco)
  return () => olho.disconnect()
}

/**
 * A linha do versículo e os pedaços dele, soltos embaixo. Um toque põe, outro tira. `ordem` é como os pedaços aparecem,
 * `postos` os que já estão na linha e `firmes` quantos deles, do começo, já foram conferidos.
 * Quem usa a mesa põe um botão com `data-conferir`: o foco vai para ele depois do último pedaço.
 */
export function useMesa({ certos, ordem, postos, firmes, mudar }: { certos: readonly string[]; ordem: readonly number[]; postos: readonly number[]; firmes: number; mudar: (x: { postos: number[]; firmes: number }) => void }) {
  const caixa = useRef<HTMLDivElement>(null)
  const marcar = useDesliza(caixa)
  const [disse, setDisse] = useState('')

  /** Para onde vai o foco de quem usa o teclado: o botão que ele tocou sai do lugar. */
  const focar = useRef<string>(null)
  useEffect(() => {
    if (!focar.current) return
    document.querySelector<HTMLElement>(focar.current)?.focus()
    focar.current = null
  }, [postos])

  function por(n: number, e: MouseEvent) {
    som('toque')
    marcar()
    const novos = [...postos, n]
    const livres = ordem.filter((x) => !novos.includes(x))
    if (!e.detail) focar.current = livres.length ? `[data-livre="${livres.find((x) => ordem.indexOf(x) > ordem.indexOf(n)) ?? livres[0]}"]` : '[data-conferir]'
    mudar({ postos: novos, firmes })
    setDisse(`${certos[n]}, no lugar ${novos.length} de ${ordem.length}`)
  }
  function devolver(n: number, e: MouseEvent) {
    som('toque')
    marcar()
    if (!e.detail) focar.current = `[data-livre="${n}"]`
    mudar({ postos: postos.filter((x) => x !== n), firmes: Math.min(firmes, postos.indexOf(n)) })
    setDisse(`${certos[n]} voltou`)
  }
  /** Depois de conferir: ficam os `bons` primeiros, e os outros voltam para baixo. */
  function recuar(bons: number, e: MouseEvent) {
    marcar()
    if (!e.detail) focar.current = `[data-livre="${ordem.find((x) => !postos.slice(0, bons).includes(x))}"]`
    mudar({ postos: postos.slice(0, bons), firmes: bons })
  }

  const mesa = (
    <div ref={caixa} className={css.mesa}>
      <ol className={css.linha} aria-label="Linha do versículo">
        {postos.map((n, i) => (
          <li key={n} data-d={n}>
            <button type="button" className={css.pedaco} data-firme={i < firmes} aria-label={`Tirar: ${certos[n]}`} onClick={(e) => devolver(n, e)}>
              {i < firmes && <Icone nome="certo" tamanho={16} traco={3.4} />}
              {certos[n]}
            </button>
          </li>
        ))}
      </ol>
      <div ref={medirBanco} role="group" aria-label="Pedaços do versículo" className={css.banco}>
        {ordem.map((n) =>
          postos.includes(n) ? (
            <span key={n} className={`${css.pedaco} ${css.saiu}`} aria-hidden="true">
              {certos[n]}
            </span>
          ) : (
            <button key={n} type="button" data-d={n} data-livre={n} className={css.pedaco} onClick={(e) => por(n, e)}>
              {certos[n]}
            </button>
          ),
        )}
      </div>
    </div>
  )
  return { mesa, disse, recuar }
}
