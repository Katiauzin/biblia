import type { Metadata } from 'next'
import { Cruzada } from '@/componentes/cruzada/Cruzada'

export const metadata: Metadata = { title: 'Cruzadinha' }

export default function Tela() {
  return <Cruzada />
}
