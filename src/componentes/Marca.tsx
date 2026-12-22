import { useId } from 'react'

/** O grão tecido: símbolo do Grão a Grão. O mesmo desenho de scripts/icones.mjs. */
export function Marca({ tamanho = 48 }: { tamanho?: number }) {
  const id = useId()
  return (
    <svg width={tamanho} height={tamanho} viewBox="0 0 64 64" aria-hidden="true" focusable="false">
      <rect width="64" height="64" rx="14" fill="#F5B82E" />
      <clipPath id={id}>
        <path d="M32 6C49 17 51 41 32 58 13 41 15 17 32 6Z" />
      </clipPath>
      <g clipPath={`url(#${id})`}>
        <path d="M13 0h8.2v64H13z" fill="#A81E57" />
        <path d="M21 0h4.2v64H21z" fill="#FBFCFB" />
        <path d="M25 0h7v64h-7z" fill="#12313A" />
        <path d="M34 0h5.2v64H34z" fill="#A81E57" />
        <path d="M39 0h12v64H39z" fill="#F5814A" />
      </g>
    </svg>
  )
}
