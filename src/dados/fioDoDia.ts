import passagens from '../../conteudo/fio-do-dia.json'
import perguntas from '../../conteudo/perguntas-abertas.json'
import { fioDoDia, type Passagem } from '@/nucleo/fio'

/** O conteúdo do Fio do dia. Fica fora de dados/fio.ts, para o Início não precisar baixar tudo. */
export const PASSAGENS = passagens as Passagem[]
export const fioDe = (d: Date) => fioDoDia(d, PASSAGENS, perguntas)
