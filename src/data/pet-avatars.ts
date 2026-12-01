import type { Species } from '../types'

export type SamplePetAvatar = {
  id: string
  label: string
  species: Species
  emoji: string
  url: string
}

function svgToDataUri(svg: string): string {
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg.trim())}`
}

const DOG_AVATARS: SamplePetAvatar[] = [
  {
    id: 'dog-aspin',
    label: 'Aspin',
    species: 'dog',
    emoji: '🐶',
    url: svgToDataUri(`
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120">
        <rect width="120" height="120" rx="60" fill="#fef3c7"/>
        <ellipse cx="32" cy="54" rx="16" ry="26" transform="rotate(-14 32 54)" fill="#92400e"/>
        <ellipse cx="88" cy="54" rx="16" ry="26" transform="rotate(14 88 54)" fill="#92400e"/>
        <circle cx="60" cy="64" r="34" fill="#d97706"/>
        <ellipse cx="60" cy="76" rx="20" ry="15" fill="#fef3c7"/>
        <circle cx="46" cy="58" r="4.5" fill="#1c1917"/>
        <circle cx="74" cy="58" r="4.5" fill="#1c1917"/>
        <circle cx="47.5" cy="56.5" r="1.5" fill="#fff"/>
        <circle cx="75.5" cy="56.5" r="1.5" fill="#fff"/>
        <ellipse cx="60" cy="70" rx="7" ry="5" fill="#1c1917"/>
        <path d="M53 78 Q60 85 67 78" fill="none" stroke="#1c1917" stroke-width="2.5" stroke-linecap="round"/>
      </svg>
    `),
  },
  {
    id: 'dog-golden',
    label: 'Golden',
    species: 'dog',
    emoji: '🐕',
    url: svgToDataUri(`
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120">
        <rect width="120" height="120" rx="60" fill="#ecfdf5"/>
        <ellipse cx="29" cy="58" rx="15" ry="25" transform="rotate(-10 29 58)" fill="#d97706"/>
        <ellipse cx="91" cy="58" rx="15" ry="25" transform="rotate(10 91 58)" fill="#d97706"/>
        <circle cx="60" cy="63" r="34" fill="#f59e0b"/>
        <ellipse cx="60" cy="74" rx="22" ry="16" fill="#fde68a"/>
        <circle cx="47" cy="57" r="4.5" fill="#1c1917"/>
        <circle cx="73" cy="57" r="4.5" fill="#1c1917"/>
        <circle cx="48.5" cy="55.5" r="1.5" fill="#fff"/>
        <circle cx="74.5" cy="55.5" r="1.5" fill="#fff"/>
        <ellipse cx="60" cy="69" rx="7.5" ry="5.5" fill="#292524"/>
        <path d="M52 78 Q60 86 68 78" fill="none" stroke="#292524" stroke-width="2.5" stroke-linecap="round"/>
        <ellipse cx="60" cy="84" rx="5" ry="4" fill="#f43f5e"/>
      </svg>
    `),
  },
  {
    id: 'dog-spotted',
    label: 'Spotted',
    species: 'dog',
    emoji: '🐶',
    url: svgToDataUri(`
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120">
        <rect width="120" height="120" rx="60" fill="#e0f2fe"/>
        <ellipse cx="30" cy="55" rx="15" ry="25" transform="rotate(-15 30 55)" fill="#57534e"/>
        <ellipse cx="90" cy="55" rx="15" ry="25" transform="rotate(15 90 55)" fill="#78350f"/>
        <circle cx="60" cy="64" r="34" fill="#fafaf9"/>
        <circle cx="46" cy="57" r="11" fill="#78350f" opacity="0.85"/>
        <circle cx="46" cy="57" r="4.5" fill="#1c1917"/>
        <circle cx="74" cy="57" r="4.5" fill="#1c1917"/>
        <circle cx="47.5" cy="55.5" r="1.5" fill="#fff"/>
        <circle cx="75.5" cy="55.5" r="1.5" fill="#fff"/>
        <ellipse cx="60" cy="70" rx="7" ry="5" fill="#1c1917"/>
        <path d="M53 78 Q60 84 67 78" fill="none" stroke="#1c1917" stroke-width="2.5" stroke-linecap="round"/>
      </svg>
    `),
  },
  {
    id: 'dog-shiba',
    label: 'Shiba',
    species: 'dog',
    emoji: '🐕',
    url: svgToDataUri(`
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120">
        <rect width="120" height="120" rx="60" fill="#fce7f3"/>
        <polygon points="30,52 38,22 55,40" fill="#ea580c"/>
        <polygon points="90,52 82,22 65,40" fill="#ea580c"/>
        <polygon points="35,48 40,29 50,41" fill="#fed7aa"/>
        <polygon points="85,48 80,29 70,41" fill="#fed7aa"/>
        <circle cx="60" cy="66" r="33" fill="#ea580c"/>
        <path d="M29 72 Q60 56 91 72 Q86 98 60 99 Q34 98 29 72 Z" fill="#fff7ed"/>
        <circle cx="47" cy="60" r="4" fill="#1c1917"/>
        <circle cx="73" cy="60" r="4" fill="#1c1917"/>
        <circle cx="48.2" cy="58.8" r="1.3" fill="#fff"/>
        <circle cx="74.2" cy="58.8" r="1.3" fill="#fff"/>
        <ellipse cx="60" cy="71" rx="6.5" ry="4.5" fill="#1c1917"/>
        <path d="M53 79 Q60 85 67 79" fill="none" stroke="#1c1917" stroke-width="2.4" stroke-linecap="round"/>
      </svg>
    `),
  },
]

const CAT_AVATARS: SamplePetAvatar[] = [
  {
    id: 'cat-puspin',
    label: 'Puspin',
    species: 'cat',
    emoji: '🐱',
    url: svgToDataUri(`
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120">
        <rect width="120" height="120" rx="60" fill="#fef3c7"/>
        <polygon points="28,56 35,22 55,40" fill="#f97316"/>
        <polygon points="92,56 85,22 65,40" fill="#f97316"/>
        <polygon points="34,51 38,30 50,41" fill="#fed7aa"/>
        <polygon points="86,51 82,30 70,41" fill="#fed7aa"/>
        <circle cx="60" cy="67" r="33" fill="#fb923c"/>
        <path d="M40 76 Q60 66 80 76 Q75 97 60 99 Q45 97 40 76 Z" fill="#fff7ed"/>
        <circle cx="46" cy="62" r="4.5" fill="#1c1917"/>
        <circle cx="74" cy="62" r="4.5" fill="#1c1917"/>
        <circle cx="47.5" cy="60.5" r="1.5" fill="#fff"/>
        <circle cx="75.5" cy="60.5" r="1.5" fill="#fff"/>
        <polygon points="56,70 64,70 60,75" fill="#f43f5e"/>
        <path d="M53 79 Q57 83 60 79 Q63 83 67 79" fill="none" stroke="#1c1917" stroke-width="2.2" stroke-linecap="round"/>
      </svg>
    `),
  },
  {
    id: 'cat-tabby',
    label: 'Tabby',
    species: 'cat',
    emoji: '🐈',
    url: svgToDataUri(`
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120">
        <rect width="120" height="120" rx="60" fill="#ecfdf5"/>
        <polygon points="28,56 35,22 55,40" fill="#78716c"/>
        <polygon points="92,56 85,22 65,40" fill="#78716c"/>
        <polygon points="34,51 38,30 50,41" fill="#d6d3d1"/>
        <polygon points="86,51 82,30 70,41" fill="#d6d3d1"/>
        <circle cx="60" cy="67" r="33" fill="#a8a29e"/>
        <path d="M52 38 L55 47 M60 36 L60 47 M68 38 L65 47" stroke="#57534e" stroke-width="3.2" stroke-linecap="round"/>
        <ellipse cx="60" cy="78" rx="17" ry="12" fill="#f5f5f4"/>
        <circle cx="46" cy="62" r="4.5" fill="#065f46"/>
        <circle cx="74" cy="62" r="4.5" fill="#065f46"/>
        <circle cx="47.5" cy="60.5" r="1.5" fill="#fff"/>
        <circle cx="75.5" cy="60.5" r="1.5" fill="#fff"/>
        <polygon points="56,70 64,70 60,75" fill="#fb7185"/>
        <path d="M53 79 Q57 83 60 79 Q63 83 67 79" fill="none" stroke="#292524" stroke-width="2.2" stroke-linecap="round"/>
      </svg>
    `),
  },
  {
    id: 'cat-tuxedo',
    label: 'Tuxedo',
    species: 'cat',
    emoji: '🐱',
    url: svgToDataUri(`
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120">
        <rect width="120" height="120" rx="60" fill="#e0e7ff"/>
        <polygon points="28,56 35,22 55,40" fill="#1e293b"/>
        <polygon points="92,56 85,22 65,40" fill="#1e293b"/>
        <polygon points="34,51 38,30 50,41" fill="#475569"/>
        <polygon points="86,51 82,30 70,41" fill="#475569"/>
        <circle cx="60" cy="67" r="33" fill="#1e293b"/>
        <path d="M36 74 Q60 62 84 74 Q79 98 60 99 Q41 98 36 74 Z" fill="#f8fafc"/>
        <circle cx="46" cy="61" r="4.5" fill="#facc15"/>
        <circle cx="74" cy="61" r="4.5" fill="#facc15"/>
        <circle cx="46" cy="61" r="2.2" fill="#0f172a"/>
        <circle cx="74" cy="61" r="2.2" fill="#0f172a"/>
        <polygon points="56,70 64,70 60,75" fill="#fb7185"/>
        <path d="M53 79 Q57 83 60 79 Q63 83 67 79" fill="none" stroke="#1e293b" stroke-width="2.2" stroke-linecap="round"/>
      </svg>
    `),
  },
  {
    id: 'cat-siamese',
    label: 'Siamese',
    species: 'cat',
    emoji: '🐈',
    url: svgToDataUri(`
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120">
        <rect width="120" height="120" rx="60" fill="#f3e8ff"/>
        <polygon points="28,56 35,22 55,40" fill="#44403c"/>
        <polygon points="92,56 85,22 65,40" fill="#44403c"/>
        <circle cx="60" cy="67" r="33" fill="#fef3c7"/>
        <ellipse cx="60" cy="70" rx="22" ry="17" fill="#57534e"/>
        <circle cx="46" cy="62" r="4.5" fill="#38bdf8"/>
        <circle cx="74" cy="62" r="4.5" fill="#38bdf8"/>
        <circle cx="46" cy="62" r="2" fill="#0f172a"/>
        <circle cx="74" cy="62" r="2" fill="#0f172a"/>
        <polygon points="56,70 64,70 60,75" fill="#292524"/>
        <path d="M53 79 Q57 83 60 79 Q63 83 67 79" fill="none" stroke="#f5f5f4" stroke-width="2" stroke-linecap="round"/>
      </svg>
    `),
  },
]

export function getSampleAvatars(species: Species): SamplePetAvatar[] {
  return species === 'cat' ? CAT_AVATARS : DOG_AVATARS
}

export function getDefaultSampleAvatar(species: Species): SamplePetAvatar {
  return getSampleAvatars(species)[0]
}
