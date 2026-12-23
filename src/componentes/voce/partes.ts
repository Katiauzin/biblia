/** As partes da tela Ajustes, na ordem dela. O id vai no endereço, como em `/ajustes?ver=backup#backup`. */
export const PARTES = [
  { id: 'sem-internet', nome: 'Sem internet' },
  { id: 'versoes', nome: 'Versões' },
  { id: 'backup', nome: 'Backup' },
  { id: 'sobre', nome: 'Sobre' },
] as const

/** A parte que o endereço pede. O `?ver=` fica quando o app aberto é de uma publicação anterior e a página recarrega sem o `#`. */
export const partePedida = () => location.hash.slice(1) || new URLSearchParams(location.search).get('ver')

/** O que já morou em Você. Quem guardou um endereço antigo, como `/voce#backup`, continua chegando. */
const SAIRAM_DE_VOCE = ['ajustes', 'letra', 'apelido', ...PARTES.map((p) => p.id as string)]
export function enderecoNovo(parte: string | null): string | null {
  return parte && SAIRAM_DE_VOCE.includes(parte) ? `/ajustes?ver=${parte}#${parte}` : null
}
