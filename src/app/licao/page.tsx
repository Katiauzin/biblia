import type { Metadata } from 'next'
import { Suspense } from 'react'
import { Licao } from '@/componentes/trilha/Licao'

export const metadata: Metadata = { title: 'Lição' }

export default function Tela() {
  return (
    <Suspense fallback={<main />}>
      <Licao />
    </Suspense>
  )
}
