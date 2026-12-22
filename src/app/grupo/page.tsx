import type { Metadata } from 'next'
import { Grupo } from '@/componentes/grupo/Grupo'

export const metadata: Metadata = { title: 'Modo grupo' }

export default function Tela() {
  return <Grupo />
}
