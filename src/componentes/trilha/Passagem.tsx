import { useEffect, useRef } from 'react'
import { numeroDe } from '@/nucleo/texto'
import type { Capitulo } from '@/nucleo/tipos'
import { lerTrecho, nomeTrecho, versosDoTrecho } from '@/nucleo/trecho'
import { Folha } from '../Folha'
import { TextoDoVerso } from '../inicio/TextoDoVerso'
import css from './Passagem.module.css'

/** O trecho da lição, um versículo por linha, na letra dos ajustes. `realce` são os trechos que a pessoa pediu para ver. */
export function Passagem({ cap, trecho, realce = [] }: { cap: Capitulo; trecho: string; realce?: readonly string[] }) {
  const pedidos = realce.flatMap((r) => versosDoTrecho(cap, lerTrecho(r)!))
  return (
    <div className={css.passagem}>
      {versosDoTrecho(cap, lerTrecho(trecho)!).map((x) => (
        <p key={x.v} data-v={x.v} data-realce={pedidos.includes(x) || undefined}>
          <b>{numeroDe(x)}</b>
          <TextoDoVerso verso={x} />
        </p>
      ))}
    </div>
  )
}

/** O trecho por cima do exercício: fechar devolve a pessoa ao mesmo lugar. */
export function FolhaDoTrecho({ cap, trecho, realce, aoFechar }: { cap: Capitulo; trecho: string; realce?: readonly string[]; aoFechar: () => void }) {
  const caixa = useRef<HTMLDivElement>(null)
  const nome = nomeTrecho(lerTrecho(trecho)!)
  useEffect(() => {
    const e = caixa.current!.querySelector<HTMLElement>('[data-realce]')
    const rola = caixa.current!.parentElement!
    // Um versículo antes, para a pessoa ver de onde ele vem.
    const antes = e?.previousElementSibling ?? e
    if (antes) rola.scrollTop += antes.getBoundingClientRect().top - rola.getBoundingClientRect().top - 12
  }, [])
  return (
    <Folha titulo={nome} aoFechar={aoFechar}>
      {/* Recebe o foco para rolar com as setas do teclado: aqui não há botão nenhum. */}
      <div ref={caixa} role="group" aria-label={nome} tabIndex={0}>
        <Passagem cap={cap} trecho={trecho} realce={realce} />
      </div>
    </Folha>
  )
}
