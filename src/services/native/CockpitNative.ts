import { NativeModules, Platform } from 'react-native';

export interface CockpitMediaState {
  available: boolean;
  title: string;
  artist: string;
  playing: boolean;
}

interface CockpitNativeModule {
  lockPortrait(): Promise<void>;
  lockLandscape(): Promise<void>;
  unlockOrientation(): Promise<void>;
  getMediaState(): Promise<CockpitMediaState>;
  togglePlay(): Promise<boolean>;
  skipNext(): Promise<boolean>;
  skipPrevious(): Promise<boolean>;
  openNotificationAccessSettings(): Promise<void>;
  isNotificationAccessGranted(): Promise<boolean>;
}

const cockpitModule: CockpitNativeModule | undefined =
  Platform.OS === 'android' ? NativeModules.CockpitModule : undefined;

const UNAVAILABLE_MEDIA_STATE: CockpitMediaState = {
  available: false,
  title: '',
  artist: '',
  playing: false,
};

/** Wrapper tipado do módulo nativo CockpitModule (Android). */
export const CockpitNative = {
  async lockPortrait(): Promise<void> {
    if (cockpitModule) {
      try {
        await cockpitModule.lockPortrait();
      } catch {
        // Activity pode ter mudado durante a troca de aba.
      }
    }
  },

  async lockLandscape(): Promise<void> {
    if (cockpitModule) {
      try {
        await cockpitModule.lockLandscape();
      } catch {
        // Activity pode ter mudado durante a troca de aba.
      }
    }
  },

  async unlockOrientation(): Promise<void> {
    if (cockpitModule) {
      try {
        await cockpitModule.unlockOrientation();
      } catch {
        // Activity pode ter mudado durante a troca de aba.
      }
    }
  },

  async getMediaState(): Promise<CockpitMediaState> {
    if (!cockpitModule) {
      return UNAVAILABLE_MEDIA_STATE;
    }
    return cockpitModule.getMediaState();
  },

  async togglePlay(): Promise<boolean> {
    if (!cockpitModule) {
      return false;
    }
    return cockpitModule.togglePlay();
  },

  async skipNext(): Promise<boolean> {
    if (!cockpitModule) {
      return false;
    }
    return cockpitModule.skipNext();
  },

  async skipPrevious(): Promise<boolean> {
    if (!cockpitModule) {
      return false;
    }
    return cockpitModule.skipPrevious();
  },

  async openNotificationAccessSettings(): Promise<void> {
    if (cockpitModule) {
      try {
        await cockpitModule.openNotificationAccessSettings();
      } catch {
        // ROM sem tela de acesso a notificações.
      }
    }
  },

  async isNotificationAccessGranted(): Promise<boolean> {
    if (!cockpitModule) {
      return false;
    }
    return cockpitModule.isNotificationAccessGranted();
  },
};

export default CockpitNative;
