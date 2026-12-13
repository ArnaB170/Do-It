/**
 * The WebView rules shared by every web page the app embeds (scene view, wallpaper maker).
 * No React Native imports, so the navigation rule is unit-tested.
 *
 * - Navigation: only the exact origin of EXPO_PUBLIC_WEB_URL. react-native-webview opens URLs that fail
 *   `originWhitelist` in the phone's browser and matches it by prefix, so the whitelist lets everything
 *   through to onShouldStartLoadWithRequest, which does the exact check and blocks the rest outright.
 * - No file access, no mixed content, incognito (no cookies or storage kept), no shared or third-party
 *   cookies, no new windows, no zoom/scroll/selection/link previews.
 * - Nothing about the user is ever sent: callers only post scene data.
 */
import { isAllowedUrl, type EmbedTarget } from "./embed-url";

export function lockedWebViewProps(target: EmbedTarget) {
  return {
    originWhitelist: ["*"],
    onShouldStartLoadWithRequest: (req: { url: string }) => isAllowedUrl(req.url, target.origin),
    setSupportMultipleWindows: false,
    javaScriptCanOpenWindowsAutomatically: false,
    allowFileAccess: false,
    allowFileAccessFromFileURLs: false,
    allowUniversalAccessFromFileURLs: false,
    mixedContentMode: "never" as const,
    incognito: true,
    sharedCookiesEnabled: false,
    thirdPartyCookiesEnabled: false,
    scrollEnabled: false,
    bounces: false,
    overScrollMode: "never" as const,
    setBuiltInZoomControls: false,
    allowsLinkPreview: false,
    allowsBackForwardNavigationGestures: false,
    textInteractionEnabled: false,
    showsHorizontalScrollIndicator: false,
    showsVerticalScrollIndicator: false,
    allowsInlineMediaPlayback: false,
    mediaPlaybackRequiresUserAction: true,
  };
}

/** True when a message really came from the embedded page's origin. */
export const fromTarget = (url: string | undefined, target: EmbedTarget) => !!url && isAllowedUrl(url, target.origin) && url !== "about:blank";
