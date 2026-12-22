import { useEffect, useState, type MouseEvent } from 'react'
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

  return (
    <button
      type="button"
      data-celula
      className={`${css.carta} ${frente ? css.aberta : ''} ${errada ? css.errada : ''} ${par ? css.par : ''}`}
      aria-label={frente ? `Carta ${numero}${par ? `, par ${par}` : ''}: ${carta.texto}` : `Carta ${numero}, fechada`}
      onClick={aoTocar}
    >
      <span className={css.dentro}>
        <span className={css.verso} />
        <span className={`${css.frente} ${frente || fechando ? css[carta.lado] : ''}`}>
          {(frente || fechando) && (
            <>
              <small>
                {par ? (
                  <>
                    <Icone nome="certo" tamanho={15} traco={4} />
                    Par {par}
                  </>
                ) : (
                  LADO[carta.lado]
                )}
              </small>
              <span className={css.texto}>{carta.texto}</span>
              {par > 0 && <span className={css.fio} />}
            </>
          )}
        </span>
      </span>
    </button>
  )
}
