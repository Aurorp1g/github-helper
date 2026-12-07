/**
 * GitHub Helper - 内容脚本消息发送
 * 作者：Aurorp1g
 * 扩展被更新、重载或禁用后，旧页面里的内容脚本会失去 chrome.runtime，
 * 此时调用 chrome.runtime.xxx 会抛出 TypeError（Cannot read properties of undefined），
 * 因此所有运行时 API 调用都需要先检测上下文并安全降级。
 */

type InvalidatedHandler = () => void;

const invalidatedHandlers = new Set<InvalidatedHandler>();
let invalidated = false;

export function isExtensionContextAlive(): boolean {
  try {
    return typeof chrome !== "undefined" && Boolean(chrome.runtime?.id);
  } catch {
    return false;
  }
}

export function onExtensionContextInvalidated(handler: InvalidatedHandler): void {
  if (invalidated) {
    handler();
    return;
  }
  invalidatedHandlers.add(handler);
}

export function notifyExtensionContextInvalidated(): void {
  if (invalidated) return;
  invalidated = true;
  invalidatedHandlers.forEach(handler => {
    try {
      handler();
    } catch (error) {
      console.warn("[GitHub Helper] 处理扩展上下文失效时出错", error);
    }
  });
}

export function safeSendMessage<T = unknown>(
  message: unknown,
  callback?: (response: T, error: string | null) => void
): boolean {
  if (!isExtensionContextAlive()) {
    notifyExtensionContextInvalidated();
    return false;
  }

  try {
    chrome.runtime.sendMessage(message, (response: T) => {
      let error: string | null = null;
      try {
        error = chrome.runtime?.lastError?.message ?? null;
      } catch {
        error = "Extension context invalidated";
      }
      if (error && /context invalidated/i.test(error)) {
        notifyExtensionContextInvalidated();
      }
      callback?.(response, error);
    });
    return true;
  } catch {
    notifyExtensionContextInvalidated();
    return false;
  }
}

export function safeRuntimeGetURL(path: string): string | null {
  if (!isExtensionContextAlive()) {
    notifyExtensionContextInvalidated();
    return null;
  }

  try {
    return chrome.runtime.getURL(path);
  } catch {
    notifyExtensionContextInvalidated();
    return null;
  }
}

export function addRuntimeMessageListener(
  listener: (message: any, sender: any, sendResponse: (response?: any) => void) => unknown
): boolean {
  if (!isExtensionContextAlive()) {
    notifyExtensionContextInvalidated();
    return false;
  }

  try {
    chrome.runtime.onMessage.addListener(listener);
    return true;
  } catch {
    notifyExtensionContextInvalidated();
    return false;
  }
}

export function removeRuntimeMessageListener(
  listener: (message: any, sender: any, sendResponse: (response?: any) => void) => unknown
): void {
  try {
    chrome.runtime?.onMessage?.removeListener(listener);
  } catch {
    // 上下文已失效时监听器随之失效，无需处理
  }
}