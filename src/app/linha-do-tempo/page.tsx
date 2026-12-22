import type { Metadata } from 'next'
import { LinhaDoTempo } from '@/componentes/ordem/Linha'

export const metadata: Metadata = { title: 'Linha do tempo' }

export default function Tela() {
  return <LinhaDoTempo />
}
