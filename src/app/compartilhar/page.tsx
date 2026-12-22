import type { Metadata } from 'next'
import { Suspense } from 'react'
import { Compartilhar } from '@/componentes/compartilhar/Compartilhar'
import { Pagina } from '@/componentes/Pagina'

export const metadata: Metadata = { title: 'Compartilhar' }

export default function Tela() {
  return (
    <Pagina sozinha largura={1120}>
      <Suspense>
        <Compartilhar />
      </Suspense>
    </Pagina>
  )
}
