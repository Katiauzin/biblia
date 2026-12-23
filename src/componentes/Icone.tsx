const TRACOS = {
  inicio: 'M3 11 12 3l9 8M6 9v12h12V9',
  biblia: 'M4 4h6l2 2 2-2h6v15h-6l-2 2-2-2H4zM12 6v15',
  jogar: 'M4 4h7v7H4zM13 13h7v7h-7zM16.5 3v8M12.5 7h8M4 13l7 7M11 13l-7 7',
  planos: 'M4 5h16M4 12h10M4 19h6',
  trilha: 'M4 4h5v5H4zM15 15h5v5h-5zM9 6.5h7a3 3 0 0 1 0 6H8a3 3 0 0 0 0 6h7',
  voce: 'M5 21V10M10 21V4M15 21v-7M20 21V7',
  volta: 'M15 4 7 12l8 8',
  avanca: 'M9 4l8 8-8 8',
  fecha: 'M5 5l14 14M19 5 5 19',
  envia: 'M12 15V3M7 8l5-5 5 5M4 14v7h16v-7',
  baixa: 'M12 3v12M7 10l5 5 5-5M4 14v7h16v-7',
  som: 'M4 9v6h4l6 5V4L8 9zM17.5 8.5a5 5 0 0 1 0 7',
  pausa: 'M7 5v14M17 5v14',
  certo: 'M4 12l6 6L20 6',
  sobe: 'M5 15l7-7 7 7',
  desce: 'M5 9l7 7 7-7',
  favorito: 'M12 20 4 12V6h6l2 2 2-2h6v6z',
  nota: 'M4 4h16v12l-5 5H4zM8 9h8M8 13h5',
  copia: 'M8 8h12v12H8zM4 16V4h12',
  troca: 'M8 4v16M4 8l4-4 4 4M16 20V4M12 16l4 4 4-4',
  busca: 'M4 4h12v12H4zM16 16l5 5',
  apaga: 'M4 7h16M9 7V4h6v3M6 7l1 14h10l1-14',
  marca: 'M5 3h14v18l-7-6-7 6z',
  aviso: 'M12 4v10M12 18v2.5',
  mais: 'M12 5v14M5 12h14',
  agulha: 'M3 21 15.4 8.600M15.400 8.600c-1.100-1.700 2.700-5.500 4.400-4.400s-2.700 5.500-4.400 4.400zM18.200 5.800c4.200 4.800-4.700 6-3.200 10 .9 2.500 3.600 1.700 5.500 4.200',
  engrenagem:
    'M10.3 5.2V2.2h3.4v3l1.9.8 2.1-2.1 2.4 2.4L18 8.4l.8 1.9h3v3.4h-3l-.8 1.9 2.1 2.1-2.4 2.4-2.1-2.1-1.9.8v3h-3.4v-3l-1.9-.8-2.1 2.1-2.4-2.4L6 15.6l-.8-1.9h-3v-3.4h3L6 8.4 3.9 6.3l2.4-2.4L8.4 6zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z',
} as const

export type NomeIcone = keyof typeof TRACOS

/** Sempre decorativo: quem usa dá o nome acessível ao botão. */
export function Icone({ nome, tamanho = 24, traco = 2.2, cheio = false }: { nome: NomeIcone; tamanho?: number; traco?: number; cheio?: boolean }) {
  return (
    <svg width={tamanho} height={tamanho} viewBox="0 0 24 24" fill={cheio ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth={traco} aria-hidden="true" focusable="false">
      <path d={TRACOS[nome]} />
    </svg>
  )
}
