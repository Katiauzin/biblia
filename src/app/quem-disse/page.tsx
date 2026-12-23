import type { Metadata } from 'next'
import { QuemDisse } from '@/componentes/disse/QuemDisse'

export const metadata: Metadata = { title: 'Quem disse?' }

export default function Tela() {
  return <QuemDisse />
}
