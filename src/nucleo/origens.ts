/** As telas que mandam a pessoa ler e recebem de volta. A chave vai no endereço da leitura, em `de`, e é também a rota. */
const NOMES = {
  quiz: 'Voltar ao quiz',
  'quem-sou-eu': 'Voltar ao jogo',
  complete: 'Voltar ao jogo',
  'linha-do-tempo': 'Voltar ao jogo',
  embaralhado: 'Voltar ao jogo',
  'ordem-dos-livros': 'Voltar ao jogo',
  memoria: 'Voltar ao jogo',
  'caca-palavras': 'Voltar ao jogo',
  grupo: 'Voltar ao modo grupo',
  planos: 'Voltar ao plano',
} as const
export type Origem = keyof typeof NOMES

export const lerOrigem = (s: string | null | undefined): Origem | undefined => (s && Object.hasOwn(NOMES, s) ? (s as Origem) : undefined)
export const origemDaRota = (rota: string) => lerOrigem(rota.slice(1))
export const volta = (o: Origem) => ({ href: `/${o}`, nome: NOMES[o] })
