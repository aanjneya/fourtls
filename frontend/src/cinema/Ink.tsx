import { type CSSProperties } from 'react'

// Pen paths use a common grid. The last strokes add the details after the silhouette is readable.
const paths = {
  factory: [
    'M6 69L7 36 31 21 32 35 56 21 56 36 84 23 85 69Z',
    'M65 30L67 8 77 9 79 25M15 66L15 51 35 51 36 67',
    'M45 47L54 47 54 56 45 56Z M63 47L74 47 74 56 63 56Z M21 57L29 57 M5 74L53 73',
  ],
  buyer: [
    'M32 13C27 26 34 44 45 46Q61 44 60 17M28 22Q20 5 41 6Q65 1 66 21L53 15Q43 21 30 20',
    'M38 43L36 51 15 58Q9 60 8 73L84 72Q82 59 74 56L55 52 54 43M36 51L45 61 55 52M29 55L35 65 45 61 56 66 61 54',
    'M38 26L39 26M52 26L53 26M41 36Q44 39 49 36M22 66L22 72M69 65L69 72',
  ],
  crane: [
    'M6 69Q46 66 86 69M22 66L30 20L40 19L50 67M20 22L83 9L86 16L20 27Z',
    'M31 19L32 7 62 12M25 51L43 32 30 28M42 61L26 48M72 21L72 37M63 22L63 37',
    'M52 39L83 37 84 54 52 56Z M58 43L58 52M65 42V51M72 42V50M78 42V50',
  ],
  sea: [
    'M6 45L85 39Q79 55 69 60L21 62Q12 56 6 45Z',
    'M16 43L15 25 36 24 37 42M20 24L19 15 31 14 31 22M42 40L42 25 75 23 76 39 M56 25L56 40',
    'M6 69Q17 62 27 68T48 67T69 66T87 66 M20 32L31 31M45 51L70 48',
  ],
  parcel: [
    'M9 22L45 6 83 21 82 57 47 74 10 57Z',
    'M10 23L47 38 82 22M47 38L47 73M28 15L65 30 65 43 70 40 74 39 74 25 37 11',
    'M19 48L19 36 35 42 35 54ZM24 41L24 48M28 42L28 50',
  ],
  rotor: [
    'M28 23C47 8 68 19 67 39C65 66 36 73 25 54Q19 37 28 23Z',
    'M39 17L61 10C87 6 95 45 67 54L50 62M37 39L11 46C4 48 6 59 13 59L40 51C50 49 48 35 37 39Z',
    'M12 46Q21 50 14 58M31 40C30 17 58 22 58 38Q56 56 38 54M53 14Q80 23 66 51',
  ],
  pdf: [
    'M17 8L57 6 76 24 75 70 18 73Z M56 7L55 26 75 24',
    'M28 20L46 19M27 29L39 28M28 60L61 59',
    'M28 54L28 39Q45 34 39 44L29 46M46 39L46 53Q59 52 56 44Q54 38 46 39M63 53L62 38 71 38M63 45L69 45',
  ],
  sheet: [
    'M13 9L76 7 78 71 14 73Z M15 25L75 24',
    'M27 28L28 70M48 27L49 70M16 40L74 39M17 55L75 54',
    'M21 17L35 16M55 32L69 32 M32 48L40 47 M56 48L67 47M54 62L69 62',
  ],
  mail: [
    'M7 28L8 65 85 64 84 24M8 28L45 6 83 25',
    'M19 34L19 16 70 15 70 34 M8 28L46 49 84 25 M10 64L34 44M83 64L57 42',
    'M30 25L59 24M30 32L49 32',
  ],
  check: [
    'M72 18C58 0 18 8 12 33C5 73 63 89 78 51Q82 42 79 32',
    'M28 38L41 52Q64 25 84 12L43 57 28 38',
    'M6 14L12 20M22 5L24 12M5 30L9 31',
  ],
  question: [
    'M17 29C15 5 64 -4 73 18C83 42 39 36 44 54',
    'M22 27C23 11 57 2 65 19Q68 26 59 30M44 65C52 59 55 72 46 74Q37 72 44 65Z',
    'M9 14L15 17M71 48L80 57M75 41L87 43',
  ],
  clock: [
    'M46 11C24 10 12 23 13 42C16 82 77 84 80 43Q81 13 46 11Z',
    'M46 21V42L61 49M5 25L13 13 20 9M76 10L87 24M28 67L25 74M65 68L68 74',
    'M22 42L25 42M68 40L72 40M46 61L46 65M46 42L48 42',
  ],
  alert: [
    'M40 11Q46 3 51 12L86 64Q88 69 79 69L11 71Q2 71 7 63Z',
    'M43 28L48 27 46 49 44 49Z M44 56Q50 54 48 61Q41 64 44 56Z',
    'M7 38L16 25M68 20L79 36',
  ],
}
export type SymbolName = keyof typeof paths

export function Ink({ name, className = '' }: { name: SymbolName; className?: string }) {
  return (
    <svg
      className={'ink ' + className}
      viewBox="0 0 92 80"
      fill="none"
      stroke="currentColor"
      aria-hidden="true"
    >
      {paths[name].map((d, i) => (
        <path
          key={i}
          pathLength={1}
          strokeWidth={i === 2 ? 2.45 : 3.4}
          d={d}
          style={{ '--delay': i * 0.18 + 's' } as CSSProperties}
        />
      ))}
    </svg>
  )
}

export function Scratch({ type = 'loop' }: { type?: 'loop' | 'pointer' | 'underline' | 'burst' | 'cross' }) {
  const marks = {
    loop: ['M174 12C131 -4 38 3 13 32C-17 68 42 94 122 90C225 86 225 23 146 13Q85 1 36 22'],
    pointer: ['M7 13C80 -7 129 10 142 44Q152 73 190 77', 'M169 57L193 77 167 91'],
    underline: ['M5 54Q78 10 194 24Q69 47 26 70L171 57'],
    burst: ['M103 18L114 3M124 26L149 12M138 46L177 49M62 50L13 65M71 30L39 15M101 67L108 94'],
    cross: ['M57 8Q112 42 143 94L61 14', 'M58 90Q94 41 143 6L68 90'],
  }
  return (
    <svg
      viewBox="0 0 200 100"
      preserveAspectRatio="none"
      className={'scratch ' + type}
      fill="none"
      stroke="currentColor"
      aria-hidden="true"
    >
      {marks[type].map((d, i) => (
        <path
          d={d}
          key={i}
          pathLength={1}
          vectorEffect="non-scaling-stroke"
          style={{ '--delay': i * 0.08 + 's' } as CSSProperties}
        />
      ))}
    </svg>
  )
}
