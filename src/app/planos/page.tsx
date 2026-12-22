import type { Metadata } from 'next'
import { Pagina } from '@/componentes/Pagina'
import { Planos } from '@/componentes/planos/Planos'

export const metadata: Metadata = { title: 'Planos' }

export default function Tela() {
  return (
    <Pagina largura={9999}>
      <Planos />
    </Pagina>
  )
}
