import type { Metadata } from 'next'
import { Memoria } from '@/componentes/memoria/Memoria'

export const metadata: Metadata = { title: 'Memória' }

export default function Tela() {
  return <Memoria />
}
