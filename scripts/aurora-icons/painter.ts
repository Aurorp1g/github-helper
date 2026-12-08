// colored console output

/**
 * 是否输出 ANSI 颜色，与 Vite 内置的 picocolors 判定保持一致：
 * - 设置 `NO_COLOR` 时关闭（https://no-color.org）
 * - 设置 `FORCE_COLOR` 时强制开启
 * - 其余情况跟随 stdout 是否为 TTY，并忽略 `TERM=dumb`
 * 这样在终端里保留颜色，在 CI / 管道 / 被捕获的日志里自动去色。
 */
const useColor =
  !process.env.NO_COLOR &&
  (!!process.env.FORCE_COLOR ||
    (process.stdout.isTTY === true && process.env.TERM !== 'dumb'));

const paint = (code: number) => (value: string) =>
  useColor ? `\x1b[${code}m${value}\x1b[0m` : value;

export const red = paint(31);
export const green = paint(32);
export const yellow = paint(33);