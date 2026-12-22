import type { Metadata } from 'next'
import { Caca } from '@/componentes/caca/Caca'

export const metadata: Metadata = { title: 'Caça-palavras' }

export default function Tela() {
  return <Caca />
}
