// The carton is a separate BOM item, so it sits beside the mechanical assembly.
export function Carton() {
  return (
    <svg viewBox="0 0 100 104" className="carton" aria-hidden="true">
      <path d="M4 28 49 6 96 24 52 49Z" fill="#edc894" />
      <path d="M4 28 52 49 52 99 5 76Z" fill="#cf955c" />
      <path d="M96 24 52 49 52 99 95 73Z" fill="#99633c" />
      <path d="M21 19 67 41 67 57 77 51 77 35 32 14Z" fill="#ffda9d" opacity=".8" />
      <path d="M51 48 94 24M5 28 51 48V98" fill="none" stroke="#ffe0af" strokeWidth="1.5" />
      <g transform="matrix(1 .46 0 1 11 40)">
        <rect width="25" height="17" rx="1" fill="#fff6ec" />
        <path stroke="#574837" strokeWidth="1.5" d="M3 3v8m3-8v8m2-8v8m4-8v8m2-8v8m3-8v8m4-8v8" />
      </g>
      <path d="M81 63v13m-4-7 4-6 4 2m4-7v13m-4-7 4-6 4 2" fill="none" stroke="#4b3529" strokeWidth="2" />
    </svg>
  )
}
