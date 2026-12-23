import type { Metadata } from 'next'
import { Pagina } from '@/componentes/Pagina'
import { Voce } from '@/componentes/voce/Voce'

export const metadata: Metadata = { title: 'Você' }

export default function Tela() {
  return (
    <Pagina largura={9999}>
      <Voce />
    </Pagina>
  )
}
