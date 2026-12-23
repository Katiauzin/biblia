import Link from 'next/link'
import { MEDALHAS } from '@/nucleo/progresso'
import css from './Novidades.module.css'
import { Pano } from './Pano'

const PANOS = 3

/** O aviso de medalha nova. Várias de uma vez cabem em um só. */
export const MedalhaNova = ({ ids, aoIr }: { ids: readonly string[]; aoIr: () => void }) => (
  <>
    <span className={css.panos}>
      {ids.slice(0, PANOS).map((id) => (
        <Pano key={id} id={id} />
      ))}
    </span>
    <p>
      {ids.length > 1 ? (
        <b>{ids.length} medalhas novas</b>
      ) : (
        <>
          Medalha nova
          <b>{MEDALHAS.find((m) => m.id === ids[0])?.nome}</b>
        </>
      )}
    </p>
    <Link href="/voce?ver=medalhas#medalhas" onClick={aoIr}>
      Ver
    </Link>
  </>
)
