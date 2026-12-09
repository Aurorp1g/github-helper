/**
 * GitHub Helper - 看板娘台词库
 * 作者：Aurorp1g
 *
 * 全部为本地规则生成，不依赖网络与模型。
 */

import type { PageContext } from "./context";

function pick(list: string[]): string {
  return list[(Math.random() * list.length) | 0];
}

export function greetingLine(page: PageContext | null): string {
  if (page?.isLateNight) return "凌晨了，早点睡吧";
  if (page?.isWeekend) return "周末还在写代码，真爱";
  if (page?.repo) return `又来看 ${page.repo.name} 了`;
  if (page?.kind === "dashboard") return "欢迎回来～";
  const hour = page?.hour ?? 12;
  if (hour < 9) return "早上好，今天也加油";
  if (hour < 12) return "上午好呀";
  return "来逛逛 GitHub 吧";
}

export function pageLine(page: PageContext | null): string | null {
  if (!page) return null;
  const repo = page.repo;

  switch (page.kind) {
    case "repo":
      if (repo?.stars) return `${repo.name} 已经有 ${repo.stars} star 了`;
      if (repo?.openIssues) return `${repo.openIssues} 个 issue 在等你`;
      if (repo?.language) return `又是 ${repo.language} 项目`;
      return repo ? `${repo.name}，看着不错` : null;
    case "issues":
      return `${repo?.name ?? "这个仓库"} 的 issue 列表`;
    case "issue":
      return "这个 issue 有点意思";
    case "pull":
      return "又要 review 了";
    case "pulls":
      return "一堆 PR 等着 merge";
    case "commits":
      return "提交记录真长";
    case "commit":
      return "这次改了啥";
    case "code":
      return `${repo?.name ?? "这段"} 的代码`;
    case "releases":
      return "又有新版本了";
    case "profile":
      return repo ? `来看看 ${repo.owner} 的主页` : null;
    case "search":
      return "在找什么宝藏？";
    case "notifications":
      return "有未读消息哦";
    case "notfound":
      return "404，页面走丢了";
    case "settings":
      return "在调设置呀";
    default:
      return null;
  }
}

export function timeLine(page: PageContext | null): string | null {
  if (!page) return null;
  const { hour, weekday, isWeekend, isLateNight } = page;

  if (isLateNight) return "夜深了，早点睡";
  if (hour >= 22) return "这个点还在写代码？";
  if (hour === 11 || hour === 12) return "该吃午饭了";
  if (hour === 18 || hour === 19) return "晚饭时间到了";
  if (weekday === 1 && hour < 12) return "周一，先摸五分钟鱼";
  if (weekday === 5 && hour >= 15) return "周五了，稳住";
  if (isWeekend) return "周末也在写代码";
  return null;
}

export function clickLine(page: PageContext | null, zone: "head" | "body"): string {
  if (zone === "head") {
    return pick(["别摸头啦", "头发要乱了", "痒痒的", "摸头会长高的"]);
  }

  if (page?.kind === "pull") return "这个 PR 会过的";
  if (page?.kind === "issue") return "先去复现一下吧";
  if (page?.kind === "code") return "这行代码有猫腻";
  return pick(["别戳我", "有事吗", "我跳！", "轻点儿"]);
}

export function idleLine(): string {
  return pick(["有人在吗", "代码写累了吧", "要不要喝口水", "我先歇会儿"]);
}

export function sleepLine(): string {
  return pick(["z z z", "别关我…", "梦里也是 commit", "PR 绿了吗…", "再睡五分钟"]);
}

export function scrollFastLine(): string {
  return pick(["慢点，头晕", "划这么快找什么", "刹车！"]);
}

export function longReadmeLine(): string {
  return pick(["这文档真长", "README 比代码还多", "读完记得喝水"]);
}

export function visitLine(visits: number): string {
  return `第 ${visits} 次见面了`;
}