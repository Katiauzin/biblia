'use client'
import { useLiveQuery } from 'dexie-react-hooks'
import Link from 'next/link'
import type { CSSProperties } from 'react'
import { banco } from '@/dados/banco'
import { semana, type DiaDaSemana } from '@/dados/progresso'
import css from './Semana.module.css'

const COMO: Record<DiaDaSemana['como'], string> = { foi: 'com leitura ou jogo', fio: 'dia de pausa', agora: 'ainda dá tempo', vem: 'ainda vai chegar' }
/** O pano de cada dia e a listra que passa nele. */
const CORES = [
  ['mate', 'acafrao'],
  ['acafrao', 'pau'],
  ['urucum', 'anil'],
  ['mate', 'urucum'],
  ['acafrao', 'mate'],
  ['pau', 'acafrao'],
  ['anil', 'urucum'],
]

/** Os dias da semana com leitura ou jogo, e uma frase curta, no Início. Leva ao progresso. */
export function Semana({ hoje }: { hoje: Date | null }) {
  const dias = useLiveQuery(() => banco.dias.toCollection().primaryKeys().catch(() => []), [])
  const pronto = hoje && dias
  // Antes de saber, guarda o lugar com o mesmo tamanho, sem mostrar nada. A data é a mesma em qualquer fuso.
  const s = semana(pronto ? dias : [], pronto ? hoje : new Date(1970, 0, 1))
  return (
    <section className={css.semana} data-pronto={Boolean(pronto)}>
      <h2>
        <Link href="/voce">{s.titulo}</Link>
      </h2>
      <p className="sub">{s.apoio}</p>
      <ol>
        {s.dias.map((d, i) => (
          <li key={d.nome} data-como={d.como} data-hoje={d.hoje} style={{ '--k': `var(--${CORES[i][0]})`, '--x': `var(--${CORES[i][1]})`, '--i': i } as CSSProperties}>
            <i aria-hidden="true" />
            <span aria-hidden="true">{d.curto}</span>
            <span className="so">
              {d.hoje && 'Hoje, '}
              {d.nome}, {COMO[d.como]}
            </span>
          </li>
        ))}
      </ol>
    </section>
  )
}
