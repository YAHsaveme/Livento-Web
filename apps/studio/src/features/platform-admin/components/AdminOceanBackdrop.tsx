export function AdminOceanBackdrop() {
  return (
    <div className="platform-admin__ocean-backdrop" aria-hidden="true">
      <div className="platform-admin__ocean-aurora" />
      <svg
        className="platform-admin__ocean-svg"
        viewBox="0 0 1600 900"
        preserveAspectRatio="none"
        focusable="false"
      >
        <defs>
          <linearGradient id="pa-wave-far" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="var(--pa-wave-far-start)" />
            <stop offset="1" stopColor="var(--pa-wave-far-end)" />
          </linearGradient>
          <linearGradient id="pa-wave-mid" x1="0" y1="0" x2="1" y2="0.8">
            <stop offset="0" stopColor="var(--pa-wave-mid-start)" />
            <stop offset="0.58" stopColor="var(--pa-wave-mid-mid)" />
            <stop offset="1" stopColor="var(--pa-wave-mid-end)" />
          </linearGradient>
          <linearGradient id="pa-wave-near" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="var(--pa-wave-near-start)" />
            <stop offset="1" stopColor="var(--pa-wave-near-end)" />
          </linearGradient>
        </defs>
        <g className="platform-admin__wave platform-admin__wave--far">
          <path
            d="M-120 585 C140 430 310 650 560 520 C790 400 985 590 1195 480 C1375 385 1540 420 1730 525 L1730 920 L-120 920 Z"
            fill="url(#pa-wave-far)"
          />
          <path
            className="platform-admin__wave-foam platform-admin__wave-foam--far"
            d="M-120 585 C140 430 310 650 560 520 C790 400 985 590 1195 480 C1375 385 1540 420 1730 525"
          />
        </g>
        <g className="platform-admin__wave platform-admin__wave--mid">
          <path
            d="M-140 675 C105 500 310 765 545 615 C770 470 940 690 1165 555 C1360 435 1555 510 1740 625 L1740 920 L-140 920 Z"
            fill="url(#pa-wave-mid)"
          />
          <path
            className="platform-admin__wave-foam platform-admin__wave-foam--mid"
            d="M-140 675 C105 500 310 765 545 615 C770 470 940 690 1165 555 C1360 435 1555 510 1740 625"
          />
        </g>
        <g className="platform-admin__wave platform-admin__wave--near">
          <path
            d="M-160 780 C80 625 285 825 515 705 C735 590 940 790 1150 680 C1360 570 1540 650 1760 735 L1760 920 L-160 920 Z"
            fill="url(#pa-wave-near)"
          />
          <path
            className="platform-admin__wave-foam platform-admin__wave-foam--near"
            d="M-160 780 C80 625 285 825 515 705 C735 590 940 790 1150 680 C1360 570 1540 650 1760 735"
          />
        </g>
      </svg>
      <div className="platform-admin__ocean-light" />
    </div>
  );
}
