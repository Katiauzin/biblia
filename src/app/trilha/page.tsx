import type { Metadata } from 'next'
import { Pagina } from '@/componentes/Pagina'
import { Trilha } from '@/componentes/trilha/Trilha'

export const metadata: Metadata = { title: 'Trilha' }

export default function Tela() {
  return (
    <Pagina largura={760}>
      <Trilha />
    </Pagina>
  )
}
