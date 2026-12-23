import type { Metadata } from 'next'
import { VerdadeiroOuFalso } from '@/componentes/vf/VerdadeiroOuFalso'

export const metadata: Metadata = { title: 'Verdadeiro ou falso' }

export default function Tela() {
  return <VerdadeiroOuFalso />
}
