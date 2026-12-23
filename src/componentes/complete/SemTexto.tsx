'use client'
import { useEffect, useState } from 'react'
import { Botao } from '../Botao'
import css from './complete.module.css'

/** No lugar do jogo, quando um livro não está no aparelho e a internet não responde. */
export function SemTexto({ tentar }: { tentar: () => void }) {
  const [tentando, setTentando] = useState(false)
  useEffect(() => {
    if (!tentando) return
    const t = setTimeout(() => setTentando(false), 1500)
    return () => clearTimeout(t)
  }, [tentando])
  return (
    <div className={css.sem}>
      <div role="alert">
        <h1>Falta baixar o texto deste jogo</h1>
        <p>Os versículos desta partida ainda não estão neste aparelho, e a internet não respondeu.</p>
      </div>
      <Botao
        variante="claro"
        cheio
        onClick={() => {
          setTentando(true)
          tentar()
        }}
      >
        {tentando ? 'Procurando...' : 'Tentar de novo'}
      </Botao>
      <Botao variante="contorno" cheio href="/jogar">
        Escolher outro jogo
      </Botao>
    </div>
  )
}
