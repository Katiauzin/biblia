'use client'
import { useRef } from 'react'
import { useSecao } from '@/componentes/useSecao'

/** Marca onde a parte começa, para um link de fora abrir a tela já nela. */
export function VerSecao({ nome }: { nome: string }) {
  const marca = useRef<HTMLSpanElement>(null)
  useSecao(nome, marca)
  return <span ref={marca} />
}
