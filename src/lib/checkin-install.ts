export type BeforeInstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
};

export type InstallPromptMode =
  | 'hidden'
  | 'native'
  | 'android-fallback'
  | 'ios'
  | 'ios-inapp';

const IOS_IN_APP =
  /FBAN|FBAV|FB_IAB|FBIOS|Instagram|Messenger|WhatsApp|Line\/|Twitter|TikTok|LinkedInApp|Snapchat|GSA\/|MicroMessenger|Barcelona/i;

export function isIosDevice(
  ua = typeof navigator === 'undefined' ? '' : navigator.userAgent,
  touchPoints = typeof navigator === 'undefined' ? 0 : navigator.maxTouchPoints,
): boolean {
  if (/iPhone|iPad|iPod/i.test(ua)) return true;
  return /Macintosh/i.test(ua) && touchPoints > 1;
}

export function isAndroidDevice(ua = typeof navigator === 'undefined' ? '' : navigator.userAgent): boolean {
  return /Android/i.test(ua);
}

export function isIosInAppBrowser(ua = typeof navigator === 'undefined' ? '' : navigator.userAgent): boolean {
  if (!isIosDevice(ua)) return false;
  if (IOS_IN_APP.test(ua)) return true;
  const safariFamily = /Safari|CriOS|FxiOS|EdgiOS|OPiOS|DuckDuckGo/i.test(ua);
  return /AppleWebKit/i.test(ua) && !safariFamily;
}

export function isMobileInstallSurface(
  width = typeof window === 'undefined' ? 0 : window.innerWidth,
  ua = typeof navigator === 'undefined' ? '' : navigator.userAgent,
): boolean {
  return width <= 820 || isIosDevice(ua) || isAndroidDevice(ua);
}

export function resolveInstallPromptMode(options: {
  hubVisible: boolean;
  standalone: boolean;
  dismissed: boolean;
  installed: boolean;
  hasNativePrompt: boolean;
  width?: number;
  ua?: string;
}): InstallPromptMode {
  if (!options.hubVisible || options.standalone || options.dismissed || options.installed) return 'hidden';
  if (options.hasNativePrompt) return 'native';
  const ua = options.ua ?? (typeof navigator === 'undefined' ? '' : navigator.userAgent);
  if (isIosDevice(ua)) return isIosInAppBrowser(ua) ? 'ios-inapp' : 'ios';
  if (isMobileInstallSurface(options.width, ua)) return 'android-fallback';
  return 'hidden';
}
