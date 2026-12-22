import { useEffect, useState, type CSSProperties, type MouseEvent } from 'react'
import type { Memoria } from '@/nucleo/memoria'
import { Icone } from '../Icone'
import css from './Carta.module.css'

const LADO = { personagem: 'Quem', acontecimento: 'O que viveu' }
const VIRANDO = 340

/** `par` é o número do par achado, ou 0. O que está escrito só entra na página depois que a carta abre. */
export function Carta({ numero, carta, par, aberta, errada, aoTocar }: { numero: number; carta: Memoria['cartas'][number]; par: number; aberta: boolean; errada: boolean; aoTocar: (e: MouseEvent) => void }) {
  const frente = aberta || par > 0
  // A carta que se fecha leva o texto até terminar de virar.
  const [antes, setAntes] = useState(frente)
  const [fechando, setFechando] = useState(false)
  if (frente !== antes) {
    setAntes(frente)
    setFechando(!frente)
  }
  useEffect(() => {
    if (!fechando) return
    const t = setTimeout(() => setFechando(false), VIRANDO)
    return () => clearTimeout(t)
  }, [fechando])
  const alto = par ? `Par ${par}` : LADO[carta.lado]

  return (
    <button
      type="button"
      data-celula
      className={`${css.carta} ${frente ? css.aberta : ''} ${errada ? css.errada : ''} ${par ? css.par : ''}`}
      aria-label={`Carta ${numero}, ${frente ? `${alto}: ${carta.texto}` : 'fechada'}`}
      onClick={aoTocar}
    >
      <span className={css.dentro}>
        <span className={css.verso} />
        <span className={`${css.frente} ${frente || fechando ? css[carta.lado] : ''}`}>
          {(frente || fechando) && (
            <>
              <small>
                {par > 0 && <Icone nome="certo" tamanho={15} traco={4} />}
                {alto}
              </small>{' '}
              <span className={css.texto} style={{ '--l': Math.max(...carta.texto.split(' ').map((w) => w.length)) } as CSSProperties}>
                {carta.texto}
              </span>
              {par > 0 && <span className={css.fio} />}
            </>
          )}
        </span>
      </span>
    </button>
  )
}
