import type { Metadata } from 'next'
import { Jogar } from '@/componentes/jogar/Jogar'
import { Pagina } from '@/componentes/Pagina'

export const metadata: Metadata = { title: 'Jogar' }

export default function Tela() {
  return (
    <Pagina largura={1200}>
      <Jogar />
    </Pagina>
  )
}
