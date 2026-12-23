'use client'
import { useState } from 'react'
import { Botao } from '../Botao'
import { Folha } from '../Folha'
import css from './decor.module.css'

/** Uma espiada no versículo inteiro, por cima do passo. Quem fecha continua de onde estava. */
export function VerVersiculo({ texto, referencia }: { texto: string; referencia: string }) {
  const [aberto, setAberto] = useState(false)
  return (
    <>
      <Botao variante="contorno" onClick={() => setAberto(true)}>
        Ver o versículo
      </Botao>
      {aberto && (
        <Folha titulo={referencia} aoFechar={() => setAberto(false)}>
          <blockquote className={css.espiada}>{texto}</blockquote>
        </Folha>
      )}
    </>
  )
}
