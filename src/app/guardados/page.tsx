import type { Metadata } from 'next'
import { Suspense } from 'react'
import { Abrindo, Guardados } from '@/componentes/guardados/Guardados'
import { Pagina } from '@/componentes/Pagina'

export const metadata: Metadata = { title: 'Guardados' }

export default function Tela() {
  return (
    <Pagina largura={9999}>
      <Suspense fallback={<Abrindo />}>
        <Guardados />
      </Suspense>
    </Pagina>
  )
}
