import type { Metadata } from 'next'
import { Grupos } from '@/componentes/grupos/Grupos'

export const metadata: Metadata = { title: 'Grupos de quatro' }

export default function Tela() {
  return <Grupos />
}
