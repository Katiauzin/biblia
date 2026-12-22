import type { Metadata } from 'next'
import { VersiculoEmbaralhado } from '@/componentes/ordem/Embaralhado'

export const metadata: Metadata = { title: 'Versículo embaralhado' }

export default function Tela() {
  return <VersiculoEmbaralhado />
}
