import type { Metadata } from 'next'
import { Suspense } from 'react'
import { Pagina } from '@/componentes/Pagina'
import { Leitor } from './Leitor'

export const metadata: Metadata = { title: 'Leitura' }

export default function Tela() {
  return (
    <Pagina sozinha>
      <Suspense>
        <Leitor />
      </Suspense>
    </Pagina>
  )
}
