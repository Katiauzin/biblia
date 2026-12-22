/** "3 marcações". Vazio quando não há nenhuma. */
export const conta = (n: number, um: string, varios: string) => (n ? `${n.toLocaleString('pt-BR')} ${n === 1 ? um : varios}` : '')

/** "2 favoritos e 1 anotação", pulando o que está vazio. */
export const listar = (partes: string[]) => new Intl.ListFormat('pt-BR').format(partes.filter(Boolean))

/** "22 de dezembro de 2026 às 14:30" */
export const dataEHora = (quando: number) => new Intl.DateTimeFormat('pt-BR', { dateStyle: 'long', timeStyle: 'short' }).format(quando)
