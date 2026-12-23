import type { Metadata } from 'next'
import { Palavra } from '@/componentes/palavra/Palavra'

export const metadata: Metadata = { title: 'Palavra do dia' }

export default function Tela() {
  return <Palavra />
}
