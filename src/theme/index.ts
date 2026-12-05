/**
 * GitHub Helper - 主题注入
 * 作者：Aurorp1g
 */
import githubCss from "./styles/github.css?raw";
import gistCss from "./styles/gist.css?raw";
import statusCss from "./styles/status.css?raw";

const STYLE_ID = "github-helper-theme";

let enabled = false;
let listenersRegistered = false;

function pickThemeCss(hostname: string): string | null {
  if (hostname === "gist.github.com") return gistCss;
  if (hostname === "githubstatus.com" || hostname === "www.githubstatus.com") {
    return statusCss;
  }
  if (hostname === "github.com" || hostname === "www.github.com") {
    return githubCss;
  }
  return null;
}

function mountStyle(): void {
  if (!enabled) return;

  const css = pickThemeCss(window.location.hostname);
  if (!css) return;

  let style = document.getElementById(STYLE_ID) as HTMLStyleElement | null;
  if (!style) {
    style = document.createElement("style");
    style.id = STYLE_ID;
    style.textContent = css;
  }

  const parent = document.head ?? document.documentElement;
  if (!parent) return;

  if (style.parentElement !== parent || style !== parent.lastElementChild) {
    parent.appendChild(style);
  }
}

function registerRemountListeners(): void {
  if (listenersRegistered) return;
  listenersRegistered = true;

  document.addEventListener("DOMContentLoaded", mountStyle, { once: true });
  window.addEventListener("turbo:load", mountStyle);
  window.addEventListener("turbo:render", mountStyle);
}

export function applyTheme(): boolean {
  if (!pickThemeCss(window.location.hostname)) return false;

  enabled = true;
  registerRemountListeners();
  mountStyle();
  return true;
}

export function removeTheme(): void {
  enabled = false;
  document.getElementById(STYLE_ID)?.remove();
}