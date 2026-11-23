import React, { useId } from 'react';

/**
 * Glossy 5-point star icon for the overlapping LV 1 badge and celebration.
 */
export function StarBadgeIcon({ earned = false, size = 28, delayMs = 0 }) {
  const uid = useId();
  const gradId = `goldStarGrad-${uid.replace(/:/g, '')}`;
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 36 36"
      fill="none"
      className={`phonics-star-svg ${earned ? 'is-earned' : 'is-unearned'}`}
      style={{ '--star-delay': `${delayMs}ms` }}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={gradId} x1="6" y1="4" x2="30" y2="33" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFF07C" />
          <stop offset="48%" stopColor="#FFD400" />
          <stop offset="100%" stopColor="#FF9F1C" />
        </linearGradient>
      </defs>
      <path
        d="M18 3.2L22.15 11.6L31.42 12.95L24.71 19.49L26.3 28.72L18 24.36L9.7 28.72L11.29 19.49L4.58 12.95L13.85 11.6L18 3.2Z"
        fill={earned ? `url(#${gradId})` : '#432174'}
        stroke={earned ? '#FFF7B2' : '#5D3499'}
        strokeWidth="2"
        strokeLinejoin="round"
      />
      {earned && (
        <path
          d="M15.2 10.6L18 5.8L20.1 10.4"
          stroke="#FFFFFF"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeOpacity="0.85"
        />
      )}
    </svg>
  );
}

/**
 * Vibrant 2D cosmic backdrop with swirling purple nebula ribbons,
 * twinkling stars, and animated diagonal shooting meteors.
 */
export function CosmicBackgroundArt() {
  const stars = [
    { x: '11%', y: '10%', s: 14, delay: '0s', color: '#FFD400' },
    { x: '86%', y: '8%', s: 12, delay: '0.7s', color: '#FFFFFF' },
    { x: '76%', y: '18%', s: 16, delay: '1.3s', color: '#FFD400' },
    { x: '24%', y: '19%', s: 10, delay: '1.9s', color: '#29B6F6' },
    { x: '91%', y: '34%', s: 13, delay: '0.4s', color: '#FFD400' },
    { x: '8%', y: '44%', s: 11, delay: '1.1s', color: '#FFFFFF' },
    { x: '93%', y: '62%', s: 15, delay: '1.6s', color: '#FFD400' },
    { x: '14%', y: '70%', s: 10, delay: '0.9s', color: '#FF9F1C' },
    { x: '82%', y: '76%', s: 12, delay: '2.1s', color: '#FFFFFF' }
  ];

  return (
    <div className="phonics-cosmic-bg" aria-hidden="true">
      {/* Swirling Purple Nebula Ribbons */}
      <svg
        className="phonics-nebula-svg"
        viewBox="0 0 430 880"
        preserveAspectRatio="xMidYMid slice"
        fill="none"
      >
        <defs>
          <radialGradient id="nebulaGlowA" cx="0.2" cy="0.18" r="0.55">
            <stop offset="0%" stopColor="#9D34FF" stopOpacity="0.34" />
            <stop offset="100%" stopColor="#22114A" stopOpacity="0" />
          </radialGradient>
          <radialGradient id="nebulaGlowB" cx="0.85" cy="0.72" r="0.5">
            <stop offset="0%" stopColor="#FF2A85" stopOpacity="0.22" />
            <stop offset="100%" stopColor="#22114A" stopOpacity="0" />
          </radialGradient>
        </defs>

        <rect width="430" height="880" fill="url(#nebulaGlowA)" />
        <rect width="430" height="880" fill="url(#nebulaGlowB)" />

        {/* Swirling translucent space ribbons */}
        <path
          d="M-40 165 C65 110, 145 210, 260 155 C340 118, 395 160, 470 120 L470 205 C390 250, 325 202, 245 240 C135 292, 55 198, -40 250 Z"
          fill="#5D24A8"
          fillOpacity="0.28"
        />
        <path
          d="M-30 510 C80 460, 175 555, 290 495 C365 458, 410 495, 465 470 L465 555 C385 590, 330 545, 255 585 C140 640, 65 545, -30 595 Z"
          fill="#6C2BC2"
          fillOpacity="0.24"
        />
        <circle cx="385" cy="112" r="44" fill="#4C1D8F" fillOpacity="0.45" />
        <circle cx="372" cy="100" r="10" fill="#37126B" fillOpacity="0.65" />
        <circle cx="398" cy="122" r="7" fill="#37126B" fillOpacity="0.55" />
        <circle cx="52" cy="635" r="24" fill="#4A1E8A" fillOpacity="0.45" />
        <circle cx="46" cy="629" r="5" fill="#341263" fillOpacity="0.6" />
      </svg>

      {/* Twinkling 4-point Stars */}
      {stars.map((star, idx) => (
        <svg
          key={idx}
          className="phonics-twinkle-star"
          style={{
            left: star.x,
            top: star.y,
            width: `${star.s}px`,
            height: `${star.s}px`,
            animationDelay: star.delay
          }}
          viewBox="0 0 24 24"
          fill="none"
        >
          <path
            d="M12 1L14.5 9.5L23 12L14.5 14.5L12 23L9.5 14.5L1 12L9.5 9.5L12 1Z"
            fill={star.color}
          />
        </svg>
      ))}

      {/* 3 Diagonal Shooting Meteors with Hot-Pink & Orange-Yellow Trails */}
      <div className="phonics-meteor phonics-meteor-1" />
      <div className="phonics-meteor phonics-meteor-2" />
      <div className="phonics-meteor phonics-meteor-3" />
    </div>
  );
}

/**
 * Cute 2D vector cartoon striped cat sitting next to its food bowl.
 */
export function CartoonCatIllustration({ isSpeaking = false, isExcited = false }) {
  return (
    <svg
      viewBox="0 0 260 154"
      className={`phonics-cat-svg ${isSpeaking ? 'is-speaking' : ''} ${isExcited ? 'is-excited' : ''}`}
      role="img"
      aria-label="A friendly striped cartoon cat sitting next to its food bowl"
    >
      <defs>
        <linearGradient id="catFur" x1="65" y1="22" x2="145" y2="132" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFB84D" />
          <stop offset="100%" stopColor="#F58220" />
        </linearGradient>
        <linearGradient id="bowlGrad" x1="158" y1="98" x2="232" y2="138" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#29B6F6" />
          <stop offset="100%" stopColor="#0288D1" />
        </linearGradient>
      </defs>

      {/* Soft pastel floor mat */}
      <ellipse cx="132" cy="134" rx="108" ry="13" fill="#F1E8FF" />

      {/* Sparkles when celebrating */}
      {isExcited && (
        <g className="cat-celebration-sparkles">
          <path d="M36 30L39 38L47 41L39 44L36 52L33 44L25 41L33 38Z" fill="#FFD400" />
          <path d="M222 36L224.5 42.5L231 45L224.5 47.5L222 54L219.5 47.5L213 45L219.5 42.5Z" fill="#FF2A85" />
          <circle cx="176" cy="28" r="4.5" fill="#29B6F6" />
        </g>
      )}

      {/* Curled Striped Tail */}
      <path
        className="cat-tail"
        d="M66 117 C36 116, 26 88, 42 74 C52 65, 64 72, 58 84 C54 91, 46 95, 55 103"
        stroke="#F58220"
        strokeWidth="12"
        strokeLinecap="round"
        fill="none"
      />
      <path
        className="cat-tail"
        d="M36 96 C40 93, 45 92, 49 94"
        stroke="#C8550A"
        strokeWidth="3.5"
        strokeLinecap="round"
      />
      <path
        className="cat-tail"
        d="M36 81 C41 80, 46 81, 49 84"
        stroke="#C8550A"
        strokeWidth="3.5"
        strokeLinecap="round"
      />

      {/* Cat Body */}
      <ellipse cx="98" cy="103" rx="34" ry="30" fill="url(#catFur)" stroke="#8B3A0E" strokeWidth="2.8" />
      {/* Cream Belly Patch */}
      <ellipse cx="101" cy="109" rx="18" ry="18" fill="#FFF2D6" />
      {/* Body Tabby Stripes */}
      <path d="M68 95 C75 94, 80 96, 84 99" stroke="#C8550A" strokeWidth="4" strokeLinecap="round" />
      <path d="M66 106 C73 105, 78 107, 82 110" stroke="#C8550A" strokeWidth="4" strokeLinecap="round" />

      {/* Cute Paws */}
      <ellipse cx="86" cy="129" rx="11" ry="7.5" fill="#FFF2D6" stroke="#8B3A0E" strokeWidth="2.5" />
      <ellipse cx="113" cy="129" rx="11" ry="7.5" fill="#FFF2D6" stroke="#8B3A0E" strokeWidth="2.5" />

      {/* Pink Collar & Golden Bell */}
      <path d="M77 80 Q99 90 121 80" stroke="#FF2A85" strokeWidth="6.5" strokeLinecap="round" fill="none" />
      <circle cx="100" cy="87" r="6" fill="#FFD400" stroke="#8B3A0E" strokeWidth="2" />
      <circle cx="99" cy="85.5" r="1.6" fill="#FFF9C4" />

      {/* Cat Head Group */}
      <g className="cat-head">
        {/* Left & Right Ears */}
        <path d="M66 47 L60 18 L86 33 Z" fill="#F58220" stroke="#8B3A0E" strokeWidth="2.8" strokeLinejoin="round" />
        <path d="M68 42 L65 25 L80 34 Z" fill="#FF8AB5" />
        <path d="M132 47 L138 18 L112 33 Z" fill="#F58220" stroke="#8B3A0E" strokeWidth="2.8" strokeLinejoin="round" />
        <path d="M130 42 L133 25 L118 34 Z" fill="#FF8AB5" />

        {/* Head Oval */}
        <ellipse cx="99" cy="56" rx="37" ry="30" fill="url(#catFur)" stroke="#8B3A0E" strokeWidth="2.8" />

        {/* Forehead Tabby Stripes */}
        <path d="M99 28 V38" stroke="#C8550A" strokeWidth="4" strokeLinecap="round" />
        <path d="M89 30 L92 38" stroke="#C8550A" strokeWidth="3.5" strokeLinecap="round" />
        <path d="M109 30 L106 38" stroke="#C8550A" strokeWidth="3.5" strokeLinecap="round" />

        {/* Side Cheek Stripes */}
        <path d="M65 55 L73 56" stroke="#C8550A" strokeWidth="3" strokeLinecap="round" />
        <path d="M66 63 L74 62" stroke="#C8550A" strokeWidth="3" strokeLinecap="round" />
        <path d="M133 55 L125 56" stroke="#C8550A" strokeWidth="3" strokeLinecap="round" />
        <path d="M132 63 L124 62" stroke="#C8550A" strokeWidth="3" strokeLinecap="round" />

        {/* Big Friendly Eyes */}
        <circle cx="85" cy="54" r="6.2" fill="#1E103D" />
        <circle cx="87.2" cy="51.8" r="2.2" fill="#FFFFFF" />
        <circle cx="83" cy="56.4" r="1" fill="#FFFFFF" />

        <circle cx="113" cy="54" r="6.2" fill="#1E103D" />
        <circle cx="115.2" cy="51.8" r="2.2" fill="#FFFFFF" />
        <circle cx="111" cy="56.4" r="1" fill="#FFFFFF" />

        {/* Rosy Cheeks */}
        <ellipse cx="75" cy="64" rx="5.5" ry="3.2" fill="#FF77A9" fillOpacity="0.65" />
        <ellipse cx="123" cy="64" rx="5.5" ry="3.2" fill="#FF77A9" fillOpacity="0.65" />

        {/* Cute Nose & Happy Smile */}
        <path d="M95.5 60.5 L102.5 60.5 L99 65 Z" fill="#FF2A85" />
        <path d="M92 67 Q95.5 71 99 66.5 Q102.5 71 106 67" stroke="#8B3A0E" strokeWidth="2.4" strokeLinecap="round" fill="none" />

        {/* Whiskers */}
        <path d="M54 57 L71 59 M53 65 L70 64" stroke="#8B3A0E" strokeWidth="2" strokeLinecap="round" />
        <path d="M144 57 L127 59 M145 65 L128 64" stroke="#8B3A0E" strokeWidth="2" strokeLinecap="round" />
      </g>

      {/* Food Bowl with Kibble */}
      <g>
        {/* Mound of yummy kibble */}
        <ellipse cx="194" cy="104" rx="28" ry="11" fill="#9A5022" stroke="#5E2B0D" strokeWidth="2.2" />
        <circle cx="182" cy="100" r="5" fill="#B8642D" />
        <circle cx="194" cy="97" r="5.5" fill="#C97338" />
        <circle cx="206" cy="100" r="5" fill="#B8642D" />
        <circle cx="188" cy="103" r="4.5" fill="#A55522" />
        <circle cx="200" cy="103" r="4.5" fill="#A55522" />

        {/* Glossy Cyan Bowl */}
        <path
          d="M161 104 Q194 114 227 104 L234 128 Q194 139 154 128 Z"
          fill="url(#bowlGrad)"
          stroke="#1E103D"
          strokeWidth="2.8"
          strokeLinejoin="round"
        />
        {/* Bowl Rim & Heart Emblem */}
        <path d="M163 107 Q194 116 225 107" stroke="#81D4FA" strokeWidth="3" strokeLinecap="round" fill="none" />
        <path
          d="M194 124 C194 124 187 119.8 187 115.6 C187 113.5 188.6 112 190.5 112 C191.9 112 193.2 112.9 194 114.1 C194.8 112.9 196.1 112 197.5 112 C199.4 112 201 113.5 201 115.6 C201 119.8 194 124 194 124 Z"
          fill="#FFD400"
        />
      </g>
    </svg>
  );
}

/**
 * Curved cartoon purple-lavender planet surface with craters along the bottom edge.
 */
export function PlanetSurfaceScene() {
  return (
    <svg
      className="phonics-planet-svg"
      viewBox="0 0 430 116"
      preserveAspectRatio="none"
      fill="none"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="planetFill" x1="215" y1="10" x2="215" y2="116" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#7C43BD" />
          <stop offset="35%" stopColor="#5B2E91" />
          <stop offset="100%" stopColor="#3B1969" />
        </linearGradient>
      </defs>

      {/* Main Curved Planet Horizon */}
      <path
        d="M-12 46 Q215 -14 442 46 L442 120 L-12 120 Z"
        fill="url(#planetFill)"
        stroke="#9D34FF"
        strokeOpacity="0.65"
        strokeWidth="3"
      />
      {/* Top Rim Highlight */}
      <path
        d="M18 42 Q215 -4 412 42"
        stroke="#C58BFF"
        strokeOpacity="0.45"
        strokeWidth="3"
        strokeLinecap="round"
        fill="none"
      />

      {/* Cartoon Craters */}
      <ellipse cx="95" cy="76" rx="28" ry="11" fill="#411C70" />
      <ellipse cx="95" cy="78" rx="22" ry="7" fill="#351560" />

      <ellipse cx="222" cy="54" rx="20" ry="8" fill="#462078" />
      <ellipse cx="222" cy="55.5" rx="14" ry="5" fill="#381766" />

      <ellipse cx="332" cy="74" rx="34" ry="13" fill="#411C70" />
      <ellipse cx="332" cy="76" rx="26" ry="8.5" fill="#32145A" />

      <ellipse cx="395" cy="56" rx="14" ry="6" fill="#462078" />
      <ellipse cx="165" cy="96" rx="16" ry="6.5" fill="#381766" />
    </svg>
  );
}

/**
 * Colorful 2D cartoon Rocket Ship + Cute Chibi Astronaut positioned bottom-left,
 * slightly overlapping the lower-left edge of the central game card.
 */
export function RocketAndAstronautScene({ isCelebrating = false }) {
  return (
    <div
      className={`phonics-foreground-duo ${isCelebrating ? 'is-celebrating' : ''}`}
      aria-hidden="true"
    >
      {/* Rocket Ship (White, Hot Pink, Golden Yellow, Sky Cyan) */}
      <svg className="phonics-rocket-svg" viewBox="0 0 92 126" fill="none">
        {/* Flame Thruster */}
        <g className="rocket-flame">
          <path d="M36 94 Q46 124 56 94 Z" fill="#FF9F1C" />
          <path d="M40 94 Q46 114 52 94 Z" fill="#FFD400" />
        </g>

        {/* Left & Right Hot-Pink Fins */}
        <path d="M27 64 L10 88 L29 86 Z" fill="#FF2A85" stroke="#22114A" strokeWidth="2.6" strokeLinejoin="round" />
        <path d="M65 64 L82 88 L63 86 Z" fill="#FF2A85" stroke="#22114A" strokeWidth="2.6" strokeLinejoin="round" />

        {/* Rocket Body */}
        <path
          d="M46 10 C64 26 68 58 63 90 L29 90 C24 58 28 26 46 10 Z"
          fill="#FFFFFF"
          stroke="#22114A"
          strokeWidth="2.8"
          strokeLinejoin="round"
        />

        {/* Hot-Pink Nose Cone */}
        <path
          d="M46 10 C54 18 59 27 61.5 36 L30.5 36 C33 27 38 18 46 10 Z"
          fill="#FF2A85"
          stroke="#22114A"
          strokeWidth="2.6"
          strokeLinejoin="round"
        />

        {/* Golden Trim Stripe */}
        <rect x="29" y="79" width="34" height="9" rx="3" fill="#FFD400" stroke="#22114A" strokeWidth="2.2" />

        {/* Sky-Cyan Porthole Window */}
        <circle cx="46" cy="56" r="12" fill="#29B6F6" stroke="#22114A" strokeWidth="2.8" />
        <circle cx="46" cy="56" r="8.5" fill="#81D4FA" />
        <path d="M41 52 Q44 49 48 51" stroke="#FFFFFF" strokeWidth="2.2" strokeLinecap="round" />

        {/* Exhaust Nozzle */}
        <path d="M36 90 L56 90 L53 96 L39 96 Z" fill="#5B2E91" stroke="#22114A" strokeWidth="2.2" />
      </svg>

      {/* Cute Chibi Cartoon Astronaut (Lime-Green & Cyan Accents) */}
      <svg className="phonics-astronaut-svg" viewBox="0 0 88 106" fill="none">
        {/* Lime-Green Backpack */}
        <rect x="14" y="48" width="16" height="28" rx="6" fill="#8BC34A" stroke="#22114A" strokeWidth="2.6" />

        {/* Antenna */}
        <path d="M46 14 L46 6" stroke="#29B6F6" strokeWidth="3" strokeLinecap="round" />
        <circle cx="46" cy="5" r="4" fill="#FFD400" stroke="#22114A" strokeWidth="2" />

        {/* Waving Right Arm */}
        <path d="M62 56 Q76 48 78 36" stroke="#FFFFFF" strokeWidth="10" strokeLinecap="round" />
        <path d="M62 56 Q76 48 78 36" stroke="#22114A" strokeWidth="2.6" strokeLinecap="round" fill="none" />
        <circle cx="78" cy="35" r="5.5" fill="#8BC34A" stroke="#22114A" strokeWidth="2.4" />

        {/* Left Arm */}
        <path d="M30 58 Q20 64 21 73" stroke="#FFFFFF" strokeWidth="9.5" strokeLinecap="round" />
        <circle cx="21" cy="73" r="5" fill="#8BC34A" stroke="#22114A" strokeWidth="2.4" />

        {/* Legs & Boots */}
        <rect x="31" y="76" width="11" height="16" rx="5" fill="#FFFFFF" stroke="#22114A" strokeWidth="2.5" />
        <rect x="49" y="76" width="11" height="16" rx="5" fill="#FFFFFF" stroke="#22114A" strokeWidth="2.5" />
        <ellipse cx="36.5" cy="93" rx="8" ry="5" fill="#8BC34A" stroke="#22114A" strokeWidth="2.4" />
        <ellipse cx="54.5" cy="93" rx="8" ry="5" fill="#8BC34A" stroke="#22114A" strokeWidth="2.4" />

        {/* Torso Suit */}
        <rect x="27" y="48" width="38" height="32" rx="13" fill="#FFFFFF" stroke="#22114A" strokeWidth="2.8" />
        {/* Cyan Belt */}
        <rect x="28" y="67" width="36" height="6" rx="3" fill="#29B6F6" />
        {/* Chest Control Panel */}
        <rect x="36" y="54" width="20" height="11" rx="4" fill="#8BC34A" stroke="#22114A" strokeWidth="2" />
        <circle cx="42" cy="59.5" r="2.2" fill="#FFD400" />
        <circle cx="50" cy="59.5" r="2.2" fill="#FF2A85" />

        {/* Big Chibi Helmet */}
        <circle cx="46" cy="32" r="22" fill="#FFFFFF" stroke="#22114A" strokeWidth="2.8" />
        {/* Glossy Dark Visor */}
        <rect x="30" y="20" width="32" height="23" rx="11" fill="#1D1148" stroke="#29B6F6" strokeWidth="2.4" />
        {/* Visor Reflection */}
        <path d="M35 25 Q40 22 46 23" stroke="#81D4FA" strokeWidth="2.4" strokeLinecap="round" />
        {/* Cute Smiling Eyes & Cheeks inside Visor */}
        <path d="M37 32 Q39.5 28.5 42 32" stroke="#FFD400" strokeWidth="2.4" strokeLinecap="round" fill="none" />
        <path d="M50 32 Q52.5 28.5 55 32" stroke="#FFD400" strokeWidth="2.4" strokeLinecap="round" fill="none" />
        <circle cx="35.5" cy="35.5" r="2.3" fill="#FF2A85" fillOpacity="0.8" />
        <circle cx="56.5" cy="35.5" r="2.3" fill="#FF2A85" fillOpacity="0.8" />
        <path d="M43 35.5 Q46 38.5 49 35.5" stroke="#FFFFFF" strokeWidth="2" strokeLinecap="round" fill="none" />
      </svg>
    </div>
  );
}

/**
 * Playful star & confetti celebration overlay on earning 3 stars.
 */
export function ConfettiBurst({ active = false }) {
  if (!active) return null;

  const pieces = [
    { x: '12%', delay: '0ms', color: '#FFD400', shape: 'star', rot: '18deg' },
    { x: '22%', delay: '80ms', color: '#FF2A85', shape: 'dot', rot: '-24deg' },
    { x: '34%', delay: '40ms', color: '#29B6F6', shape: 'pill', rot: '35deg' },
    { x: '46%', delay: '120ms', color: '#8BC34A', shape: 'star', rot: '-12deg' },
    { x: '56%', delay: '30ms', color: '#FFD400', shape: 'pill', rot: '42deg' },
    { x: '68%', delay: '90ms', color: '#9D34FF', shape: 'star', rot: '-30deg' },
    { x: '78%', delay: '50ms', color: '#FF9F1C', shape: 'dot', rot: '22deg' },
    { x: '88%', delay: '140ms', color: '#29B6F6', shape: 'star', rot: '-18deg' },
    { x: '28%', delay: '170ms', color: '#FF2A85', shape: 'star', rot: '28deg' },
    { x: '62%', delay: '160ms', color: '#8BC34A', shape: 'pill', rot: '-40deg' }
  ];

  return (
    <div className="phonics-confetti-layer" aria-hidden="true">
      {pieces.map((p, i) => (
        <span
          key={i}
          className={`phonics-confetti-piece is-${p.shape}`}
          style={{
            left: p.x,
            '--piece-color': p.color,
            '--piece-delay': p.delay,
            '--piece-rot': p.rot
          }}
        />
      ))}
    </div>
  );
}
