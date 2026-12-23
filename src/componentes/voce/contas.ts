import { endereco } from '../guardados/endereco'
import { LISTAS, type Lista } from '../guardados/useGuardados'

/** "3 marcações". Vazio quando não há nenhuma. */
export const conta = (n: number, um: string, varios: string) => (n ? `${n.toLocaleString('pt-BR')} ${n === 1 ? um : varios}` : '')

/** "2 favoritos e 1 anotação", pulando o que está vazio. */
export const listar = (partes: string[]) => new Intl.ListFormat('pt-BR').format(partes.filter(Boolean))

/** A linha Guardados do Início e de Você: o que ela diz e a lista que abre, que é a primeira com algo dentro. */
export function resumirGuardados(n: Record<Exclude<Lista, 'decor'>, number> & { decor?: number }) {
  const lista = LISTAS.find((l) => n[l])
  return {
    texto: listar([conta(n.marcacoes, 'marcação', 'marcações'), conta(n.favoritos, 'favorito', 'favoritos'), conta(n.notas, 'anotação', 'anotações'), conta(n.decor ?? 0, 'versículo de cor', 'versículos de cor')]),
    href: lista ? endereco({ lista }) : '/guardados',
  }
}

/** "22 de dezembro de 2026 às 14:30" */
export const dataEHora = (quando: number) => new Intl.DateTimeFormat('pt-BR', { dateStyle: 'long', timeStyle: 'short' }).format(quando)
