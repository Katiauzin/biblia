import type { Metadata } from 'next'
import { Suspense } from 'react'
import { Abrindo } from '@/componentes/leitura/Estados'
import { Pagina } from '@/componentes/Pagina'
import { Leitor } from './Leitor'

export const metadata: Metadata = { title: 'Leitura' }

export default function Tela() {
  return (
    <Pagina sozinha largura={1400}>
      <Suspense fallback={<Abrindo />}>
        <Leitor />
      </Suspense>
    </Pagina>
  )
}
