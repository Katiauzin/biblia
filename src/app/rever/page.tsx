import type { Metadata } from 'next'
import { Rever } from '@/componentes/rever/Rever'

export const metadata: Metadata = { title: 'Para rever hoje' }

export default function Tela() {
  return <Rever />
}
