import type { Metadata } from 'next'
import { Suspense } from 'react'
import { DeCor } from '@/componentes/decor/DeCor'

export const metadata: Metadata = { title: 'Guardar de cor' }

export default function Tela() {
  return (
    <Suspense fallback={<main />}>
      <DeCor />
    </Suspense>
  )
}
