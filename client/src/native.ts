import { App } from "@capacitor/app";
import { Capacitor } from "@capacitor/core";
import { StatusBar, Style } from "@capacitor/status-bar";

/** Android back closes a sheet first, then leaves the page, then the app. */
export function installNativeShell(): void {
  if (!Capacitor.isNativePlatform()) return;
  void StatusBar.setOverlaysWebView({ overlay: true }).catch(() => undefined);
  void StatusBar.setStyle({ style: Style.Dark }).catch(() => undefined);
  void StatusBar.setBackgroundColor({ color: "#140e0c" }).catch(() => undefined);
  void App.addListener("backButton", () => {
    const sheet = new CustomEvent("cw-back", { cancelable: true });
    window.dispatchEvent(sheet);
    if (sheet.defaultPrevented) return;
    const path = window.location.pathname;
    if (path !== "/" && path !== "") {
      window.history.back();
      return;
    }
    void App.exitApp();
  });
}
