/** Estado opcional de mídia fornecido pela integração do cockpit. */
export interface CockpitMediaState {
  title: string;
  artist: string;
  playing: boolean;
  available: boolean;
}

/** Props opcionais para integração do controle de mídia. */
export interface CockpitMediaProps {
  mediaState?: CockpitMediaState;
  onMediaToggle?: () => void;
  onMediaNext?: () => void;
  onMediaPrev?: () => void;
  onEnableMedia?: () => void;
}
