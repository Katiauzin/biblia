import Link from 'next/link'
import { NIVEIS_COM_NOME, nomeDoNivel } from '@/nucleo/niveis'
import css from './Novidades.module.css'
import { PanoDoNivel } from './PanoDoNivel'

/** A chegada a um nível: a barra acaba de se tecer, e o tecido que ele libera desenrola. */
export function NivelNovo({ nivel, aoIr }: { nivel: number; aoIr: () => void }) {
  const tecido = NIVEIS_COM_NOME[nivel - 1]
  return (
    <>
      <span className={css.panos}>
        <PanoDoNivel id={(tecido ?? NIVEIS_COM_NOME.at(-1)!).pano} />
      </span>
      <p>
        Você chegou ao nível {nivel}
        <b>{nomeDoNivel(nivel)}</b>
        {tecido && <span className={css.detalhe}>O tecido dele agora é seu.</span>}
      </p>
      <Link href="/voce?ver=tecidos#tecidos" onClick={aoIr}>
        Ver
      </Link>
      <i className={css.fita} aria-hidden="true" />
    </>
  )
}
