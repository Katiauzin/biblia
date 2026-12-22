import type { Metadata } from 'next'
import { Suspense } from 'react'
import { Pagina } from '@/componentes/Pagina'
import { Cabecalho } from '@/componentes/biblia/Cabecalho'
import { TelaBiblia } from './TelaBiblia'

export const metadata: Metadata = { title: 'Bíblia' }

export default function Tela() {
  return (
    <Pagina largura={1080}>
      <Suspense fallback={<Cabecalho />}>
        <TelaBiblia />
      </Suspense>
    </Pagina>
  )
}
