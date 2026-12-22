import { Botao } from '@/componentes/Botao'
import { Pagina } from '@/componentes/Pagina'

export default function Inicio() {
  return (
    <Pagina>
      <h1 style={{ padding: 24 }}>Início</h1>
      <Botao href="/ler?l=JHN&c=3">Ler João 3</Botao>
    </Pagina>
  )
}
