import type { RadioFrequencyDef, StageTrackDef } from './types';

export const YOUNG_FINE_OFFICIAL_CHANNEL = 'https://www.youtube.com/@YOUNGFINE';
export const YOUNG_FINE_VIDEOS_URL = 'https://www.youtube.com/@YOUNGFINE/videos';

export const YOUNG_FINE_GROUP_PHOTOS = [
  {
    id: 'photo_squad',
    title: 'Young Fine — Sessão Oficial de Estúdio',
    subtitle: 'Colectivo Young Fine · Luanda',
    url: '/assets/aistudio/avatars-yW9BegtyfyAd4S6g-XpOUzQ-t240x240_7b39d4f9.jpg',
  },
  {
    id: 'photo_identifica',
    title: 'Young Fine — "Só porque ele não se identifica!"',
    subtitle: 'Bastidores do Videoclipe',
    url: '/assets/aistudio/images__17__eb5e7c0f.jfif',
  },
  {
    id: 'photo_antes',
    title: 'Young Fine — Capa "Antes"',
    subtitle: 'Sessão Urbana · Young Fine',
    url: '/assets/aistudio/hqdefault_14ca552d.jpg',
  },
];

function makeEmbedUrl(videoId: string): string {
  return `https://www.youtube.com/embed/${videoId}?autoplay=1&rel=0&playsinline=1`;
}

/**
 * Authorized real music & video catalog from the official @YOUNGFINE YouTube channel.
 * Powers both the in-world 3D Palco Young Fine screen (CSS3D + spatial audio) and
 * all 5 Rádio Luanda FM frequencies on the player's phone.
 */
export const STAGE_TRACKS: StageTrackDef[] = [
  {
    id: 'yf_isso_e_bqtp',
    artist: 'YOUNG FINE',
    title: 'YOUNG FINE - ISSO É BQTP (Prod. Thedjaycyyy)',
    bpm: 94,
    grooveStyle: 'boom_bap',
    sourceMode: 'authorized_audio',
    officialChannelUrl: YOUNG_FINE_VIDEOS_URL,
    youtubeVideoId: 'TbaP7d0sZ98',
    videoEmbedUrl: makeEmbedUrl('TbaP7d0sZ98'),
    thumbnailUrl: 'https://i.ytimg.com/vi/TbaP7d0sZ98/hqdefault.jpg',
    note: 'Videoclipe oficial @YOUNGFINE · Emissão em tempo real no Palco Young Fine',
  },
  {
    id: 'yf_eoj_save_me',
    artist: 'YOUNG FINE · ÉoJ',
    title: 'ÉoJ - Save me (Prod. Thedjaycyyy)',
    bpm: 98,
    grooveStyle: 'kizomba',
    sourceMode: 'authorized_audio',
    officialChannelUrl: YOUNG_FINE_VIDEOS_URL,
    youtubeVideoId: 'WO43LmkbFXw',
    videoEmbedUrl: makeEmbedUrl('WO43LmkbFXw'),
    thumbnailUrl: 'https://i.ytimg.com/vi/WO43LmkbFXw/hqdefault.jpg',
    note: 'Faixa oficial @YOUNGFINE · Som melódico de fim de tarde em Luanda',
  },
  {
    id: 'yf_joki_fifty_fifty',
    artist: 'YOUNG FINE · JOKI',
    title: 'JOKI - Fifty Fifty (Prod. Vanilson Beats)',
    bpm: 108,
    grooveStyle: 'kuduro',
    sourceMode: 'authorized_audio',
    officialChannelUrl: YOUNG_FINE_VIDEOS_URL,
    youtubeVideoId: 'bze6FeqFmMg',
    videoEmbedUrl: makeEmbedUrl('bze6FeqFmMg'),
    thumbnailUrl: 'https://i.ytimg.com/vi/bze6FeqFmMg/hqdefault.jpg',
    note: 'Visualizer oficial @YOUNGFINE · Energia urbana de Luanda',
  },
  {
    id: 'yf_joki_semear',
    artist: 'YOUNG FINE · JOKI',
    title: 'JOKI - Semear (Visualizer)',
    bpm: 90,
    grooveStyle: 'semba',
    sourceMode: 'authorized_audio',
    officialChannelUrl: YOUNG_FINE_VIDEOS_URL,
    youtubeVideoId: 'SUwpxlUwTKQ',
    videoEmbedUrl: makeEmbedUrl('SUwpxlUwTKQ'),
    thumbnailUrl: 'https://i.ytimg.com/vi/SUwpxlUwTKQ/hqdefault.jpg',
    note: 'Visualizer oficial @YOUNGFINE · Raízes e visão do colectivo',
  },
  {
    id: 'yf_joki_sacrifices',
    artist: 'YOUNG FINE · JOKI',
    title: 'JOKI - Sacrifices (Visualizer)',
    bpm: 96,
    grooveStyle: 'trap_nocturno',
    sourceMode: 'authorized_audio',
    officialChannelUrl: YOUNG_FINE_VIDEOS_URL,
    youtubeVideoId: 'A-BgUv6w_Ko',
    videoEmbedUrl: makeEmbedUrl('A-BgUv6w_Ko'),
    thumbnailUrl: 'https://i.ytimg.com/vi/A-BgUv6w_Ko/hqdefault.jpg',
    note: 'Visualizer oficial @YOUNGFINE · Ambiente nocturno CAOP',
  },
  {
    id: 'yf_joki_sdds',
    artist: 'YOUNG FINE · JOKI & Vagabo',
    title: 'JOKI - SDDS ft VAGABO (Visualizer)',
    bpm: 95,
    grooveStyle: 'boom_bap',
    sourceMode: 'authorized_audio',
    officialChannelUrl: YOUNG_FINE_VIDEOS_URL,
    youtubeVideoId: 'pYwiCj_HQDg',
    videoEmbedUrl: makeEmbedUrl('pYwiCj_HQDg'),
    thumbnailUrl: 'https://i.ytimg.com/vi/pYwiCj_HQDg/hqdefault.jpg',
    note: 'Colaboração oficial no canal @YOUNGFINE',
  },
  {
    id: 'yf_kid_truth',
    artist: 'YOUNG FINE · Kid Truth',
    title: 'KID TRUTH (Audio Intro)',
    bpm: 92,
    grooveStyle: 'semba',
    sourceMode: 'authorized_audio',
    officialChannelUrl: YOUNG_FINE_VIDEOS_URL,
    youtubeVideoId: '5ViZSNo9P2o',
    videoEmbedUrl: makeEmbedUrl('5ViZSNo9P2o'),
    thumbnailUrl: 'https://i.ytimg.com/vi/5ViZSNo9P2o/hqdefault.jpg',
    note: 'Introdução oficial do canal @YOUNGFINE',
  },
];

/**
 * Rádio Luanda FM Frequencies accessible on the player's phone.
 * Each station represents a distinct Angolan cultural frequency,
 * yet every single station plays REAL tracks strictly from @YOUNGFINE.
 */
export const RADIO_FREQUENCIES: RadioFrequencyDef[] = [
  {
    id: 'rl_88_9_street',
    frequencyMhz: '88.9 FM',
    stationName: 'Rádio Young Fine Street',
    culturalTag: 'Afro-Rap & Hip-Hop Luanda',
    programLabel: 'Emissão Real 24h @YOUNGFINE',
    hijackNote: 'Frequência matriz: a transmitir o hino oficial da Young Fine em directo!',
    accentColor: '#F4C430',
    track: STAGE_TRACKS[0],
  },
  {
    id: 'rl_92_3_kizomba',
    frequencyMhz: '92.3 FM',
    stationName: 'Marginal Kizomba & Semba',
    culturalTag: 'Kizomba · Semba · Vibe Suave',
    programLabel: 'Especial @YOUNGFINE',
    hijackNote: 'Frequência da Marginal tomada pela Young Fine — agora a tocar ÉoJ!',
    accentColor: '#C548E8',
    track: STAGE_TRACKS[1],
  },
  {
    id: 'rl_96_5_kuduro',
    frequencyMhz: '96.5 FM',
    stationName: 'Batida Kuduro do Cazenga',
    culturalTag: 'Afro-Beat & Kuduro Urbano',
    programLabel: 'Domínio @YOUNGFINE',
    hijackNote: 'Sinal urbano do Cazenga 100% capturado pela Young Fine (JOKI - Fifty Fifty)!',
    accentColor: '#E05A47',
    track: STAGE_TRACKS[2],
  },
  {
    id: 'rl_101_7_cultura',
    frequencyMhz: '101.7 FM',
    stationName: 'Rádio Luanda Clássica',
    culturalTag: 'Raízes Angolanas & Cypher',
    programLabel: 'Sessão Colectivo @YOUNGFINE',
    hijackNote: 'Cultura e lírica real da Young Fine no ar (JOKI - Semear)!',
    accentColor: '#5CE0A8',
    track: STAGE_TRACKS[3],
  },
  {
    id: 'rl_104_2_caop',
    frequencyMhz: '104.2 FM',
    stationName: 'Frequência Caop Nocturna',
    culturalTag: 'Gueto Soul & Madrugada',
    programLabel: 'Sinal Exclusivo @YOUNGFINE',
    hijackNote: 'Sintonia dos subúrbios A, B e C — só passam músicas reais da Young Fine!',
    accentColor: '#4AAEE8',
    track: STAGE_TRACKS[4],
  },
];

export function isYoungFineExclusiveTrack(track: StageTrackDef): boolean {
  const artist = track.artist.trim().toUpperCase();
  const channel = track.officialChannelUrl.toLowerCase();
  return artist.startsWith('YOUNG FINE') && channel.includes('youngfine') && Boolean(track.youtubeVideoId);
}

export function tuneRadioFrequency(freqIdOrIndex: string | number): {
  index: number;
  station: RadioFrequencyDef;
} {
  if (typeof freqIdOrIndex === 'number') {
    const len = RADIO_FREQUENCIES.length;
    const normalized = ((Math.trunc(freqIdOrIndex) % len) + len) % len;
    return { index: normalized, station: RADIO_FREQUENCIES[normalized] };
  }
  const foundIdx = RADIO_FREQUENCIES.findIndex((f) => f.id === freqIdOrIndex);
  const idx = foundIdx >= 0 ? foundIdx : 0;
  return { index: idx, station: RADIO_FREQUENCIES[idx] };
}

export function computeSpatialStageVolume(
  distanceMeters: number,
  masterVolume: number,
  fullRadius = 10,
  maxRadius = 36
): number {
  const clampedVol = Math.max(0, Math.min(1, masterVolume));
  if (distanceMeters <= fullRadius) return clampedVol;
  if (distanceMeters >= maxRadius) return 0;
  const t = 1 - (distanceMeters - fullRadius) / Math.max(0.001, maxRadius - fullRadius);
  // Smooth quadratic falloff for natural acoustic attenuation
  return clampedVol * t * t;
}

export function findStageTrackIndexByVideoId(
  videoId: string,
  tracks: ReadonlyArray<StageTrackDef> = STAGE_TRACKS
): number {
  if (!videoId) return -1;
  return tracks.findIndex((t) => t.youtubeVideoId === videoId);
}

export function getNextChannelTrackIndex(
  currentIdx: number,
  tracks: ReadonlyArray<StageTrackDef> = STAGE_TRACKS
): number {
  if (tracks.length === 0) return 0;
  return ((Math.trunc(currentIdx) + 1) % tracks.length + tracks.length) % tracks.length;
}

export function getStageTrackIndexForFrequency(freqIdx: number): number {
  const len = RADIO_FREQUENCIES.length;
  if (len === 0) return 0;
  const safeIdx = ((Math.trunc(freqIdx) % len) + len) % len;
  const stationTrackId = RADIO_FREQUENCIES[safeIdx].track.id;
  const matched = STAGE_TRACKS.findIndex((t) => t.id === stationTrackId);
  return matched >= 0 ? matched : 0;
}

/**
 * Builds an ordered list of ALL unique @YOUNGFINE channel YouTube video IDs
 * starting from the requested track (by videoId or index) so embeds play the
 * entire channel sequentially back-to-back instead of looping a single song.
 */
export function buildSequentialPlaylistIds(
  startTrackIdOrIndex: string | number = 0,
  tracks: ReadonlyArray<StageTrackDef> = STAGE_TRACKS
): string[] {
  const uniqueIds: string[] = [];
  for (const t of tracks) {
    if (t.youtubeVideoId && !uniqueIds.includes(t.youtubeVideoId)) {
      uniqueIds.push(t.youtubeVideoId);
    }
  }
  if (uniqueIds.length === 0) return [];

  let startIdx = 0;
  if (typeof startTrackIdOrIndex === 'number') {
    const rawTrack = tracks[((Math.trunc(startTrackIdOrIndex) % tracks.length) + tracks.length) % tracks.length];
    const found = rawTrack?.youtubeVideoId ? uniqueIds.indexOf(rawTrack.youtubeVideoId) : 0;
    startIdx = found >= 0 ? found : 0;
  } else {
    const found = uniqueIds.indexOf(startTrackIdOrIndex);
    startIdx = found >= 0 ? found : 0;
  }

  return [...uniqueIds.slice(startIdx), ...uniqueIds.slice(0, startIdx)];
}

export function resolveCarRadioTransition(params: {
  radioPlaying: boolean;
  carRadioAutoStarted: boolean;
  enteringVehicle: boolean;
}): {
  shouldPlayRadio: boolean;
  nextCarRadioAutoStarted: boolean;
} {
  const { radioPlaying, carRadioAutoStarted, enteringVehicle } = params;
  if (enteringVehicle) {
    if (radioPlaying) {
      return { shouldPlayRadio: true, nextCarRadioAutoStarted: carRadioAutoStarted };
    }
    return { shouldPlayRadio: true, nextCarRadioAutoStarted: true };
  }

  if (carRadioAutoStarted) {
    return { shouldPlayRadio: false, nextCarRadioAutoStarted: false };
  }
  return { shouldPlayRadio: radioPlaying, nextCarRadioAutoStarted: false };
}

