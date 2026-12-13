import * as ScreenOrientation from 'expo-screen-orientation';

/**
 * Screen orientation configuration
 * Controls which orientations are allowed for different parts of the app
 */

export type OrientationLock =
  | 'PORTRAIT'
  | 'PORTRAIT_UP'
  | 'PORTRAIT_DOWN'
  | 'LANDSCAPE'
  | 'LANDSCAPE_LEFT'
  | 'LANDSCAPE_RIGHT'
  | 'ALL'
  | 'ALL_BUT_UPSIDE_DOWN';

export interface OrientationConfig {
  name: string;
  lock: OrientationLock;
  description: string;
}

/**
 * Predefined orientation configurations for different screens
 */
export const ORIENTATION_CONFIGS: Record<string, OrientationConfig> = {
  // Auth screens - portrait only for better UX
  AUTH: {
    name: 'Auth Screens',
    lock: 'PORTRAIT_UP',
    description: 'Auth screens are locked to portrait mode',
  },

  // Main dashboards - allow both orientations
  DASHBOARD: {
    name: 'Dashboard',
    lock: 'ALL_BUT_UPSIDE_DOWN',
    description: 'Dashboards adapt to portrait and landscape',
  },

  // Detail screens - allow both orientations
  DETAIL: {
    name: 'Detail Screen',
    lock: 'ALL_BUT_UPSIDE_DOWN',
    description: 'Detail screens adapt to device orientation',
  },

  // Full app - allow all orientations
  APP: {
    name: 'Full App',
    lock: 'ALL_BUT_UPSIDE_DOWN',
    description: 'App allows all orientations except upside down',
  },

  // Video/media screens - prefer landscape
  MEDIA: {
    name: 'Media Screen',
    lock: 'LANDSCAPE',
    description: 'Media screens prefer landscape orientation',
  },

  // Forms - portrait only
  FORM: {
    name: 'Form Screen',
    lock: 'PORTRAIT_UP',
    description: 'Form screens are locked to portrait for better UX',
  },
};

/**
 * Convert orientation config to expo screen orientation
 */
export const getExpoOrientation = (
  lock: OrientationLock
): ScreenOrientation.OrientationLock => {
  const orientationMap: Record<OrientationLock, ScreenOrientation.OrientationLock> =
    {
      PORTRAIT: ScreenOrientation.OrientationLock.PORTRAIT,
      PORTRAIT_UP: ScreenOrientation.OrientationLock.PORTRAIT_UP,
      PORTRAIT_DOWN: ScreenOrientation.OrientationLock.PORTRAIT_DOWN,
      LANDSCAPE: ScreenOrientation.OrientationLock.LANDSCAPE,
      LANDSCAPE_LEFT: ScreenOrientation.OrientationLock.LANDSCAPE_LEFT,
      LANDSCAPE_RIGHT: ScreenOrientation.OrientationLock.LANDSCAPE_RIGHT,
      ALL: ScreenOrientation.OrientationLock.ALL,
      ALL_BUT_UPSIDE_DOWN: ScreenOrientation.OrientationLock.DEFAULT,
    };

  return orientationMap[lock];
};

/**
 * Hook to manage screen orientation
 * Call this in a useEffect in your screen component
 */
export const useScreenOrientation = (config: OrientationConfig) => {
  const setOrientation = async () => {
    try {
      await ScreenOrientation.lockAsync(getExpoOrientation(config.lock));
    } catch (error) {
      console.error(`Failed to lock orientation to ${config.lock}:`, error);
    }
  };

  const resetOrientation = async () => {
    try {
      await ScreenOrientation.unlockAsync();
    } catch (error) {
      console.error('Failed to unlock orientation:', error);
    }
  };

  return { setOrientation, resetOrientation };
};
