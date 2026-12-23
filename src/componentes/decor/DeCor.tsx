'use client'
import { useSearchParams } from 'next/navigation'
import { useEffect } from 'react'
import { anotarAntes } from '@/dados/caminho'
import { codigo, lerCodigo } from '@/nucleo/referencia'
import { useUmToqueSo } from '../ordem/gestos'
import { Lista } from './Lista'
import { Treino } from './Treino'

/** /de-cor?ref=JHN.3.16 treina um versículo. Sem `ref`, a lista dos que a pessoa guarda e algumas sugestões. */
export function DeCor() {
  const pedido = useSearchParams().get('ref')
  const onde = pedido ? lerCodigo(pedido.toUpperCase()) : null
  const cod = onde ? codigo(onde) : ''
  useEffect(anotarAntes, [cod])
  useUmToqueSo()
  return onde ? <Treino key={cod} onde={onde} /> : <Lista perdido={Boolean(pedido)} />
}
