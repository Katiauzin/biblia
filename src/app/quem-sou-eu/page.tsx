import type { Metadata } from 'next'
import { Quem } from '@/componentes/quem/Quem'

export const metadata: Metadata = { title: 'Quem sou eu?' }

export default function Tela() {
  return <Quem />
}
