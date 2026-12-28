export default function Scenery() {
  return (
    <svg className="landscape" viewBox="0 0 500 500" aria-hidden="true">
      <defs>
        <linearGradient id="sky" x2="0" y2="1">
          <stop stopColor="#b7d9c2" />
          <stop offset=".6" stopColor="#fff0c5" />
        </linearGradient>
        <linearGradient id="water" x2=".3" y2="1">
          <stop stopColor="#ffe293" />
          <stop offset="1" stopColor="#87c6ad" />
        </linearGradient>
        <path
          id="fir"
          d="M0 0L-8 28 -4 26 -13 46 -7 44 -16 63 -2 60 -2 72 2 72 2 60 16 63 7 44 13 46 4 26 8 28Z"
        />
        <filter id="grain">
          <feTurbulence
            type="fractalNoise"
            baseFrequency=".65"
            numOctaves="3"
            stitchTiles="stitch"
          />
        </filter>
      </defs>
      <rect width="500" height="500" fill="url(#sky)" />
      <circle cx="301" cy="161" r="86" fill="#f9b65e" />
      <path
        fill="#fff3cd"
        d="M0 154Q37 155 55 148T102 146Q127 132 157 150L247 154ZM340 119L390 115Q401 99 423 108Q451 81 500 116Z"
      />
      <path
        fill="#93b69c"
        d="M0 205L78 164 101 172 172 108 242 175 264 162 333 222 431 147 500 185V330H0"
      />
      <path
        fill="#f8ecc3"
        d="M118 157L172 108 228 162 184 137 189 148 163 130 151 146 148 140Z"
      />
      <path
        fill="#679980"
        d="M0 183L76 211 148 171 278 254 322 231 400 176 447 192 500 149V330H0"
      />
      <path
        fill="#39806b"
        d="M0 173Q65 187 150 235T326 275Q410 210 500 214V341H0"
      />
      <path fill="#236452" d="M0 240Q84 211 197 268T500 240V323H0" />
      <path fill="url(#water)" d="M0 294H500V500H0Z" />
      <path
        fill="#fff1c8"
        d="M160 299H388L249 304 356 306 277 311 331 316 215 319 287 314 243 310 298 306Z"
      />
      <path
        fill="#164f42"
        d="M0 244Q77 300 202 319Q86 333 208 353L0 426ZM500 223Q460 284 323 321Q448 328 283 356L500 410Z"
      />
      <path
        fill="#0e4038"
        d="M500 284Q460 340 321 361T127 402Q490 420 206 500H500ZM0 312Q84 349 192 363Q-25 404 151 434T206 500H0Z"
      />
      {[0, 1].map((side) => (
        <g key={side} transform={side ? "translate(500) scale(-1 1)" : ""}>
          {Array.from({ length: 35 }, (_, i) => {
            const x = i * 5.5,
              s = (1 - x / 200) * (0.28 + ((i * 7) % 13) / 19);
            return (
              <use
                key={i}
                href="#fir"
                transform={`translate(${x} ${255 + x * 0.34 - s * 61}) scale(${s})`}
                fill="#164f42"
              />
            );
          })}
          {[45, 69, 95, 115, 144].map((x, i) => (
            <use
              key={x}
              href="#fir"
              fill="#082f2b"
              transform={`translate(${x} ${[228, 166, 264, 242, 306][i] + side * 33}) scale(${[2.6, 3.6, 2.2, 2.8, 1.5][i]})`}
            />
          ))}
        </g>
      ))}
      <path
        fill="#082f2b"
        d="M0 323Q139 392 230 500H0ZM500 328Q464 376 325 500H500Z"
      />
      <path
        d="M191 78q12 -4 21 7q4 -11 15 -12M236 107q9 -2 15 5q5 -9 13 -8M155 87q7 -1 12 5q3 -6 10 -7"
        fill="none"
        stroke="#153d35"
        strokeWidth="3"
        strokeLinecap="round"
      />
      <rect width="500" height="500" filter="url(#grain)" opacity=".13" />
    </svg>
  );
}
