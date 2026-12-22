import { readFile } from 'node:fs/promises'
import type { Metadata } from 'next'
import { Pagina } from '@/componentes/Pagina'
import { Voce } from '@/componentes/voce/Voce'
import { TRADUCAO } from '@/dados/biblia'
import type { Livro } from '@/nucleo/tipos'

export const metadata: Metadata = { title: 'Você' }

/** Salmo 121:1-2: curto e com palavra em itálico. Entra na página ao montar o site, então a amostra nunca espera. */
async function amostra() {
  const livro = JSON.parse(await readFile(`public/biblia/${TRADUCAO.id}/${TRADUCAO.versao}/PSA.json`, 'utf8')) as Livro
  return livro.capitulos[120].versos.slice(0, 2)
}

export default async function Tela() {
  return (
    <Pagina largura={9999}>
      <Voce amostra={await amostra()} />
    </Pagina>
  )
}
