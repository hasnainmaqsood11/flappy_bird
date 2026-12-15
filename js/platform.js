/**
 * platform.js
 * Detects the Android app wrapper (the WebView appends this marker to its
 * user agent) so web-only features can be switched off inside the APK.
 */

export const IS_ANDROID_APP = /\bFlappySkyAndroid\b/.test(navigator.userAgent);

if (IS_ANDROID_APP) document.documentElement.classList.add('is-app');
