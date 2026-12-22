import type { Metadata } from 'next'
import { Complete } from '@/componentes/complete/Complete'

export const metadata: Metadata = { title: 'Complete o versículo' }

export default function Tela() {
  return <Complete />
}
