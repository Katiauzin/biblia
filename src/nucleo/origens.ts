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
  'palavra-do-dia': 'Voltar ao jogo',
  'verdadeiro-ou-falso': 'Voltar ao jogo',
  'quem-disse': 'Voltar ao jogo',
  'grupos-de-quatro': 'Voltar ao jogo',
  cruzadinha: 'Voltar ao jogo',
  licao: 'Voltar à lição',
  trilha: 'Voltar à Trilha',
  sala: 'Voltar à sala',
  grupo: 'Voltar ao modo grupo',
  planos: 'Voltar ao plano',
  rever: 'Voltar para rever',
  fio: 'Voltar ao versículo de hoje',
  'de-cor': 'Voltar ao versículo',
} as const
type Tela = keyof typeof NOMES
/** A lição leva junto qual é, como `licao.comeco-1-luz`, e a volta abre a mesma. */
export type Origem = Tela | `licao.${string}`

export const lerOrigem = (s: string | null | undefined): Origem | undefined => (s && (Object.hasOwn(NOMES, s) || /^licao\.[a-z0-9-]{1,40}$/.test(s)) ? (s as Origem) : undefined)
export const origemDaRota = (rota: string) => lerOrigem(rota.slice(1))
export function volta(o: Origem) {
  const [tela, l] = o.split('.') as [Tela, string?]
  return { rota: `/${tela}`, href: `/${tela}${l ? `?l=${l}` : ''}`, nome: NOMES[tela] }
}
