import type { Metadata } from 'next'
import { Sala } from '@/componentes/sala/Sala'

export const metadata: Metadata = { title: 'Jogar com amigos' }

export default function Tela() {
  return <Sala />
}
