/** A procedural ISO container illustration. The serial is the matched shipping record. */
export function Container({ serial }: { serial: string }) {
  return (
    <svg className="freight" viewBox="0 0 640 440" role="img" aria-label={'Container ' + serial}>
      <defs>
        <linearGradient id="ocean" x1="0" x2="1" y1="0" y2="1">
          <stop stopColor="#239884" />
          <stop offset=".54" stopColor="#107562" />
          <stop offset="1" stopColor="#063e39" />
        </linearGradient>
        <linearGradient id="door">
          <stop stopColor="#0d514d" />
          <stop offset="1" stopColor="#072724" />
        </linearGradient>
        <linearGradient id="rib">
          <stop stopColor="#051a18" stopOpacity=".4" />
          <stop offset=".22" stopColor="#06292a" stopOpacity=".44" />
          <stop offset=".81" stopColor="#112928" stopOpacity=".18" />
          <stop offset="1" stopColor="#abffec" stopOpacity=".41" />
        </linearGradient>
        <linearGradient id="rail">
          <stop stopColor="#9cc5bd" />
          <stop offset=".47" stopColor="#d8e6e3" />
          <stop offset="1" stopColor="#3b5350" />
        </linearGradient>
        <linearGradient id="lid" x1="0" x2="1" y1="0" y2="1">
          <stop stopColor="#5ec4b3" />
          <stop offset="1" stopColor="#288071" />
        </linearGradient>
        <pattern id="roofline" width="17" height="90" patternUnits="userSpaceOnUse">
          <rect y="6" rx="3" x="3" width="10" height="78" fill="url(#rib)" />
        </pattern>
        <pattern id="ribs" width="17" height="180" patternUnits="userSpaceOnUse">
          <path d="M1 12 4 7H12L15 12V168L12 173H4L1 168Z" fill="url(#rib)" />
        </pattern>
        <pattern
          id="stripes"
          width="9"
          height="9"
          patternUnits="userSpaceOnUse"
          patternTransform="rotate(32)"
        >
          <path d="M0 0H4V9H0Z" fill="#fdc068" />
        </pattern>
      </defs>
      <g fill="none" stroke="#90d5c6" strokeWidth=".8" opacity=".32">
        <path d="M3 285 456 152 638 241 178 386Z" strokeDasharray="5 6" />
        <path d="M16 305 172 386 628 246M38 278V100M445 166V17M596 247V88" />
        <path d="m67 365 86 43 438-133" />
      </g>
      <g className="cargoFloat">
        <g transform="matrix(1 -.288 1.65 .81 45 147)">
          <rect width="402" height="90" fill="url(#lid)" />
          <rect x="7" width="388" height="90" fill="url(#roofline)" opacity=".72" />
          <rect x="2" y="2" width="398" height="86" fill="none" stroke="#95e5d6" />
        </g>
        <g transform="matrix(1 .49 0 1 45 147)">
          <rect width="149" height="180" fill="url(#door)" />
          {[5, 76].map((x) => (
            <g key={x} transform={'translate(' + x + ' 7)'}>
              <rect
                x="0"
                y="0"
                width="67"
                height="163"
                rx="1"
                fill="#06493e"
                stroke="#072621"
                strokeWidth="4"
              />
              {[8, 46, 87, 127].map((y) => (
                <rect key={y} x="4" y={y} width="59" height="29" fill="url(#door)" stroke="#51867d" rx="2" />
              ))}
              {[12, 51].map((v) => (
                <g key={v}>
                  <rect x={v} y="-1" width="5" height="167" fill="url(#rail)" />
                  {[2, 44, 124, 158].map((y) => (
                    <rect key={y} x={v - 2} y={y} width="9" height="5" fill="#86aaa2" stroke="#485e5c" />
                  ))}
                  <rect x={v - 8} y="108" width="20" height="4" rx="1" fill="#b5cbc3" />
                </g>
              ))}
              <rect x="23" y="54" width="22" height="16" fill="#e2ece3" />
              <path d="M26 58h16m-16 4h11m-11 4h15" stroke="#406f63" />
            </g>
          ))}
          <path d="M0 0H149V180H0Z" fill="none" stroke="#42917e" strokeWidth="3" />
        </g>
        <g transform="matrix(1 -.288 0 1 194 220)">
          <rect width="402" height="180" fill="url(#ocean)" />
          <rect width="389" x="7" height="180" fill="url(#ribs)" />
          <rect x="1" y="1" width="400" height="178" fill="none" stroke="#469d8d" strokeWidth="2" />
          <path d="M6 4H397M6 175H397" stroke="#0a483c" strokeWidth="5" />
          <path d="M4 3H396" stroke="#c7ffff" strokeOpacity=".53" />
          {[0, 389].map((x) =>
            [0, 168].map((y) => (
              <g key={x + '-' + y}>
                <rect x={x} y={y} width="13" height="12" rx="2" fill="#628b80" />
                <rect x={x + 3} y={y + 4} width="7" height="4" rx="2" fill="#152a24" />
              </g>
            )),
          )}
          {[19, 355].map((x) => (
            <rect key={x} x={x} y="7" height="12" width="28" fill="url(#stripes)" />
          ))}
          <text x="30" y="102" fill="#e1fff6" fontSize="39" fontFamily="var(--mono)" letterSpacing="2">
            {serial}
          </text>
          <rect x="332" y="125" width="44" height="27" fill="#dedacf" />
          {Array.from({ length: 14 }, (_, i) => (
            <path key={i} d={`M${336 + i * 2.7} 129v18`} stroke="#254644" strokeWidth={1 + (i % 3) * 0.55} />
          ))}
          <path d="M27 150h32m8 0h18m5 0h8M303 44h65" stroke="#beddd2" strokeWidth="2" opacity=".65" />
          <path className="scanBeam" d="M15 5V175" stroke="#94ffe0" strokeWidth="3" />
        </g>
      </g>
    </svg>
  )
}
