import { formatar, trechos } from './referencia'
import { textoDe } from './texto'
import type { Versiculo } from './tipos'
import { BASE, infoVersao } from './versoes'

/** "João 3:16-18, 20", com os números reais dos blocos escolhidos. */
export function referenciaDe(l: string, c: number, versos: Versiculo[], curto = false): string {
  const numeros = versos.flatMap((x) => Array.from({ length: (x.ate ?? x.v) - x.v + 1 }, (_, i) => x.v + i))
  return `${formatar({ l, c }, curto)}:${trechos(numeros)}`
}

/** Texto pronto para copiar ou enviar, com a referência e o nome da tradução. */
export function citar(l: string, c: number, versos: Versiculo[], traducao: string = infoVersao(BASE).curto): string {
  const o = [...versos].sort((a, b) => a.v - b.v)
  let texto = ''
  o.forEach((x, i) => {
    const antes = o[i - 1]
    texto += (antes ? ((antes.ate ?? antes.v) + 1 === x.v ? ' ' : ' [...] ') : '') + textoDe(x)
  })
  // Um versículo que a versão só traz em nota não tem texto, e o espaço dele sobraria.
  return `${texto.replace(/ {2,}/g, ' ').trim()}\n\n${referenciaDe(l, c, o)} (${traducao})`
}
