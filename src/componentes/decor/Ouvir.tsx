'use client'
import { useEffect, useState } from 'react'
import { useAjustes } from '@/dados/ajustes'
import type { MotivoVoz } from '@/dados/voz'
import { Botao } from '../Botao'
import { SemVoz } from '../leitura/Ouvir'
import { useVoz } from '../leitura/useVoz'

/** Lê um texto com a voz do aparelho. */
export function Ouvir({ texto }: { texto: string }) {
  const { voz: ritmo } = useAjustes()
  const [semVoz, setSemVoz] = useState<MotivoVoz | null>(null)
  const { fala, voz } = useVoz(ritmo, setSemVoz)
  const lendo = fala.estado === 'preparando' || fala.estado === 'falando'
  // Quem escolhe outra parte não continua ouvindo a de antes.
  useEffect(() => () => voz.current?.parar(), [texto, voz])
  const tocar = () => {
    setSemVoz(null)
    void voz.current?.tocar([{ v: 1, texto }], 1, ritmo)
  }
  return (
    <>
      <Botao variante="contorno" icone={lendo ? 'pausa' : 'som'} onClick={lendo ? () => voz.current?.parar() : tocar}>
        {lendo ? 'Parar' : 'Ouvir'}
      </Botao>
      {fala.falhou && <p role="alert">A voz parou. Toque em Ouvir de novo.</p>}
      {semVoz && <SemVoz motivo={semVoz} aoTentar={tocar} aoFechar={() => setSemVoz(null)} />}
    </>
  )
}
