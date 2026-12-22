import type { Metadata } from 'next'
import { Pagina } from '@/componentes/Pagina'

export const metadata: Metadata = { title: 'Guardados' }

export default function Tela() {
  return (
    <Pagina>
      <h1 style={{ padding: 24 }}>Guardados</h1>
    </Pagina>
  )
}
