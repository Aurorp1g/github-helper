/**
 * GitHub Helper - UserCSS 通用编译器
 * 作者：Aurorp1g
 *
 * 将 UserCSS（uso 预处理器）源文件按指定配置编译为纯 CSS，
 * 支持 @advanced / @var 变量、下拉选项块、-rgb / -hsl 派生值，
 * 以及按 @-moz-document 域名拆分输出。
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "fs";
import { dirname, join, resolve } from "path";

const TOKEN_RE = /\/\*\[\[([A-Za-z0-9_-]+)\]\]\*\//g;
const HEADER_END = "==/UserStyle== */";

type VarType = "color" | "text" | "dropdown" | "checkbox" | "select";

interface UserStyleVar {
  name: string;
  type: VarType;
  label: string;
  defaultValue: string;
  options?: Record<string, string[]>;
}

interface OutputRule {
  file: string;
  title?: string;
  include?: string[];
  exclude?: string[];
}

interface Config {
  author?: string;
  options?: Record<string, string>;
  outputs?: OutputRule[];
}

interface Block {
  scope: string;
  content: string;
}

function trimEmpty(lines: string[]): string[] {
  while (lines.length > 0 && lines[0].trim() === "") lines.shift();
  while (lines.length > 0 && lines[lines.length - 1].trim() === "") lines.pop();
  return lines;
}

function dedent(lines: string[]): string[] {
  const meaningful = lines.filter((line) => line.trim() !== "");
  if (meaningful.length === 0) return [];

  const minIndent = Math.min(
    ...meaningful.map((line) => line.length - line.trimStart().length),
  );

  const result = lines.map((line) =>
    line.trim() === "" ? "" : line.slice(minIndent).trimEnd(),
  );
  return trimEmpty(result);
}

function parseOptionBlocks(lines: string[], start: number) {
  const options: Record<string, string[]> = {};
  let index = start;

  while (index < lines.length) {
    const line = lines[index];
    if (line.trim() === "}") return { options, end: index };

    const match = line.match(/^\s*(.*?)\s*"[^"]*"\s*<<<EOT\s*$/);
    if (!match) {
      index += 1;
      continue;
    }

    const key = match[1].trim();
    const content: string[] = [];
    index += 1;

    while (index < lines.length) {
      const current = lines[index];
      const stop = current.indexOf("EOT;");
      if (stop >= 0) {
        const head = current.slice(0, stop);
        if (head.trim() !== "") content.push(head);
        index += 1;
        break;
      }
      content.push(current);
      index += 1;
    }

    options[key] = content;
  }

  throw new Error("选项块未闭合：缺少结束的 }");
}

function parseSelectList(raw: string): Record<string, string[]> {
  const options: Record<string, string[]> = {};

  for (const item of raw.split(",")) {
    const text = item.trim().replace(/^["']|["']$/g, "");
    if (text === "") continue;

    const key = text.split(":")[0].trim();
    options[key] = [key];
  }

  return options;
}

function parseVars(source: string): UserStyleVar[] {
  const lines = source.split(/\r?\n/);
  const vars: UserStyleVar[] = [];

  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index];
    if (line.trim() === HEADER_END) break;

    const advanced = line.match(
      /^@advanced\s+(color|text|dropdown|checkbox)\s+(\S+)\s+"([^"]*)"\s*(.*)$/,
    );
    if (advanced) {
      const [, type, name, label, rest] = advanced;

      if (type === "dropdown" || type === "checkbox") {
        const parsed = parseOptionBlocks(lines, index + 1);
        const options = parsed.options;
        vars.push({
          name,
          type,
          label,
          defaultValue: Object.keys(options)[0] ?? "",
          options,
        });
        index = parsed.end;
      } else {
        vars.push({
          name,
          type: type as VarType,
          label,
          defaultValue: rest.trim(),
        });
      }
      continue;
    }

    const legacy = line.match(
      /^@var\s+(color|text|select|checkbox)\s+(\S+)\s+"([^"]*)"\s+(.+)$/,
    );
    if (legacy) {
      const [, type, name, label, rest] = legacy;

      if (type === "select") {
        const list = rest.match(/\[(.*)\]/);
        const options = parseSelectList(list ? list[1] : "");
        vars.push({
          name,
          type: "select",
          label,
          defaultValue: Object.keys(options)[0] ?? "",
          options,
        });
      } else if (type === "checkbox") {
        const checked = rest.trim().startsWith("1");
        vars.push({
          name,
          type: "checkbox",
          label,
          defaultValue: checked ? "checked" : "unchecked",
          options: { checked: ["1"], unchecked: ["0"] },
        });
      } else {
        vars.push({
          name,
          type: type as VarType,
          label,
          defaultValue: rest.trim(),
        });
      }
    }
  }

  return vars;
}

function hexToRgb(hex: string): string | null {
  const value = hex.trim().replace(/^#/, "");
  if (value.length !== 3 && value.length !== 6) return null;

  const full =
    value.length === 3
      ? value
          .split("")
          .map((char) => char + char)
          .join("")
      : value;

  const red = parseInt(full.slice(0, 2), 16);
  const green = parseInt(full.slice(2, 4), 16);
  const blue = parseInt(full.slice(4, 6), 16);

  if (Number.isNaN(red) || Number.isNaN(green) || Number.isNaN(blue)) return null;
  return `${red}, ${green}, ${blue}`;
}

function hexToHsl(hex: string): string | null {
  const rgb = hexToRgb(hex);
  if (rgb === null) return null;

  const [red, green, blue] = rgb.split(", ").map((value) => Number(value) / 255);
  const max = Math.max(red, green, blue);
  const min = Math.min(red, green, blue);
  const lightness = (max + min) / 2;

  let hue = 0;
  let saturation = 0;

  if (max !== min) {
    const delta = max - min;
    saturation =
      lightness > 0.5 ? delta / (2 - max - min) : delta / (max + min);

    if (max === red) hue = (green - blue) / delta + (green < blue ? 6 : 0);
    else if (max === green) hue = (blue - red) / delta + 2;
    else hue = (red - green) / delta + 4;

    hue /= 6;
  }

  return `${Math.round(hue * 360)}, ${Math.round(saturation * 100)}%, ${Math.round(
    lightness * 100,
  )}%`;
}

function resolveVar(
  name: string,
  vars: Map<string, UserStyleVar>,
  options: Record<string, string>,
): string[] | null {
  const suffix = name.match(/^(.+)-(rgb|hsl)$/);
  if (suffix) {
    const base = vars.get(suffix[1]);
    if (!base || base.type !== "color") return null;
    const color = options[base.name] ?? base.defaultValue;
    const derived = suffix[2] === "rgb" ? hexToRgb(color) : hexToHsl(color);
    return derived === null ? null : [derived];
  }

  const item = vars.get(name);
  if (!item) return null;

  const chosen = options[name] ?? item.defaultValue;

  if (item.options) {
    const value = item.options[chosen];
    if (value === undefined) {
      throw new Error(`变量 ${name} 不存在选项 ${chosen}，可选：${Object.keys(item.options).join(", ")}`);
    }
    return dedent(value);
  }

  return [chosen];
}

function substitute(content: string, vars: Map<string, UserStyleVar>, options: Record<string, string>): string {
  const lines = content.split(/\r?\n/);
  const output: string[] = [];

  for (const line of lines) {
    const standalone = line.trim().match(/^\/\*\[\[([A-Za-z0-9_-]+)\]\]\*\/$/);

    if (standalone) {
      const value = resolveVar(standalone[1], vars, options);
      if (value === null) {
        output.push(line);
        continue;
      }
      const indent = line.slice(0, line.length - line.trimStart().length);
      for (const item of value) {
        output.push(item === "" ? "" : indent + item);
      }
      continue;
    }

    if (line.includes("/*[[")) {
      output.push(
        line.replace(TOKEN_RE, (token, name: string) => {
          const value = resolveVar(name, vars, options);
          if (value === null) return token;
          return value.join(" ");
        }),
      );
      continue;
    }

    output.push(line);
  }

  return output.join("\n");
}

function findClosingBrace(text: string, openIndex: number): number {
  let depth = 0;
  let quote = "";
  let inComment = false;

  for (let index = openIndex; index < text.length; index += 1) {
    const char = text[index];

    if (inComment) {
      if (char === "*" && text[index + 1] === "/") {
        inComment = false;
        index += 1;
      }
      continue;
    }

    if (quote) {
      if (char === "\\") {
        index += 1;
      } else if (char === quote) {
        quote = "";
      }
      continue;
    }

    if (char === "/" && text[index + 1] === "*") {
      inComment = true;
      index += 1;
      continue;
    }

    if (char === '"' || char === "'") {
      quote = char;
      continue;
    }

    if (char === "{") {
      depth += 1;
    } else if (char === "}") {
      depth -= 1;
      if (depth === 0) return index;
    }
  }

  return -1;
}

function extractBlocks(source: string): Block[] {
  const markerIndex = source.indexOf(HEADER_END);
  if (markerIndex < 0) throw new Error(`未找到头部结束标记 ${HEADER_END}`);

  const body = source.slice(markerIndex + HEADER_END.length);
  const blocks: Block[] = [];

  let cursor = 0;
  while (cursor < body.length) {
    const start = body.indexOf("@-moz-document", cursor);
    if (start < 0) break;

    const open = body.indexOf("{", start);
    if (open < 0) break;

    const close = findClosingBrace(body, open);
    if (close < 0) throw new Error("@-moz-document 块未闭合");

    blocks.push({
      scope: body.slice(start, open).trim(),
      content: body.slice(open + 1, close),
    });

    cursor = close + 1;
  }

  if (blocks.length === 0) throw new Error("未找到任何 @-moz-document 块");
  return blocks;
}

function compileBlock(block: Block, vars: Map<string, UserStyleVar>, options: Record<string, string>): string {
  const replaced = substitute(block.content, vars, options);
  return trimEmpty(replaced.split(/\r?\n/)).join("\n");
}

function blockToCss(block: Block, compiled: string, keepScopes: boolean): string {
  if (!keepScopes) return compiled;

  const body = compiled
    .split("\n")
    .map((line) => (line.trim() === "" ? "" : `  ${line}`))
    .join("\n");

  return `${block.scope} {\n${body}\n}`;
}

function matchesRule(scope: string, rule: OutputRule): boolean {
  const text = scope.replace(/\\/g, "");

  const exclude = rule.exclude ?? [];
  if (exclude.some((domain) => text.includes(domain))) return false;

  const include = rule.include ?? [];
  if (include.length === 0) return true;

  return include.some((domain) => text.includes(domain));
}

function buildFile(title: string | undefined, author: string | undefined, contents: string[]): string {
  const banner = title
    ? `/* ${title}${author ? `\n * 作者：${author}` : ""} */\n\n`
    : "";

  return `${banner}${contents.join("\n\n")}\n`;
}

function loadConfig(path: string): Config {
  if (!existsSync(path)) throw new Error(`缺少配置文件 ${path}`);

  let text = "";
  try {
    text = readFileSync(path, "utf-8");
  } catch (error) {
    throw new Error(`配置文件读取失败 ${path}：${(error as Error).message}`);
  }

  try {
    return JSON.parse(text) as Config;
  } catch (error) {
    throw new Error(`配置文件解析失败 ${path}：${(error as Error).message}`);
  }
}

function printHelp(): void {
  console.log(`UserCSS 通用编译器

用法:
  tsx scripts/userstyle.ts <input.user.css> [选项]

选项:
  --out <file.css>      输出到单个文件（缺省时打印到标准输出）
  --out-dir <dir>       拆分模式的输出目录（缺省为当前目录）
  --config <file.json>  读取变量取值与拆分规则
  --keep-scopes         保留 @-moz-document 包裹（供 Stylus 等样式管理器使用）
  --list                列出源文件中的全部变量与可选项
  --quiet               仅输出错误

配置文件:
  {
    "author": "作者名",
    "options": { "变量名": "取值或选项键" },
    "outputs": [
      {
        "file": "github.css",
        "title": "GitHub 界面深色主题",
        "include": ["github.com"],
        "exclude": ["gist.github.com"]
      }
    ]
  }

未指定 outputs 时输出单文件；指定后按 include / exclude 的域名子串匹配拆分。`);
}

function printVars(vars: UserStyleVar[]): void {
  console.log(`变量总数：${vars.length}`);

  for (const item of vars) {
    const optionKeys = item.options ? Object.keys(item.options) : [];
    const suffix = optionKeys.length > 0 ? `  可选：${optionKeys.join(", ")}` : "";
    console.log(`  ${item.name.padEnd(22)}${item.type.padEnd(10)}默认：${item.defaultValue}${suffix}`);
  }
}

interface Args {
  input: string;
  out: string;
  outDir: string;
  config: string;
  keepScopes: boolean;
  list: boolean;
  quiet: boolean;
}

function parseArgs(argv: string[]): Args {
  const args: Args = {
    input: "",
    out: "",
    outDir: "",
    config: "",
    keepScopes: false,
    list: false,
    quiet: false,
  };

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];

    if (arg === "--out") args.out = argv[++index] ?? "";
    else if (arg === "--out-dir") args.outDir = argv[++index] ?? "";
    else if (arg === "--config") args.config = argv[++index] ?? "";
    else if (arg === "--keep-scopes") args.keepScopes = true;
    else if (arg === "--list") args.list = true;
    else if (arg === "--quiet") args.quiet = true;
    else if (arg === "-h" || arg === "--help") {
      printHelp();
      process.exit(0);
    } else if (!arg.startsWith("-") && args.input === "") args.input = arg;
    else throw new Error(`未知参数：${arg}`);
  }

  return args;
}

function main(): void {
  const args = parseArgs(process.argv.slice(2));

  if (args.input === "") {
    printHelp();
    process.exit(1);
  }

  const inputPath = resolve(args.input);
  if (!existsSync(inputPath)) throw new Error(`找不到源文件 ${inputPath}`);

  const source = readFileSync(inputPath, "utf-8");
  const vars = parseVars(source);
  const varMap = new Map(vars.map((item) => [item.name, item]));
  const config = args.config === "" ? {} : loadConfig(resolve(args.config));
  const options = config.options ?? {};

  if (args.list) {
    printVars(vars);
    return;
  }

  for (const key of Object.keys(options)) {
    if (!varMap.has(key)) {
      console.warn(`⚠ 配置中的变量 ${key} 未在源文件中定义，已忽略`);
    }
  }

  const blocks = extractBlocks(source);
  const compiled = blocks.map((block) => compileBlock(block, varMap, options));

  if (!config.outputs || config.outputs.length === 0) {
    const content = args.keepScopes
      ? blocks.map((block, index) => blockToCss(block, compiled[index], true))
      : compiled;

    if (args.out === "") {
      console.log(content.join("\n\n"));
      return;
    }

    const target = resolve(args.out);
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, buildFile(undefined, undefined, content), "utf-8");
    if (!args.quiet) console.log(`✓ 生成 ${target}（${blocks.length} 个块）`);
    return;
  }

  const baseDir = args.outDir === "" ? process.cwd() : resolve(args.outDir);
  const assigned = new Set<Block>();

  for (const rule of config.outputs) {
    const selected = blocks.filter((block) => {
      if (!matchesRule(block.scope, rule)) return false;
      assigned.add(block);
      return true;
    });

    if (selected.length === 0) {
      console.warn(`⚠ ${rule.file} 未匹配到任何块，请检查 include / exclude`);
      continue;
    }

    const contents = selected.map((block) =>
      blockToCss(block, compiled[blocks.indexOf(block)], args.keepScopes),
    );

    const target = join(baseDir, rule.file);
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, buildFile(rule.title, config.author, contents), "utf-8");
    if (!args.quiet) console.log(`✓ 生成 ${target}（${selected.length} 个块）`);
  }

  const skipped = blocks.filter((block) => !assigned.has(block));
  if (skipped.length > 0 && !args.quiet) {
    console.warn(`⚠ ${skipped.length} 个块未纳入任何输出：`);
    for (const block of skipped) {
      console.warn(`   ${block.scope.slice(0, 90)}`);
    }
  }
}

try {
  main();
} catch (error) {
  console.error(`✗ ${(error as Error).message}`);
  process.exit(1);
}