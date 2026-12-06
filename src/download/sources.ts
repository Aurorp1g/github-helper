/**
 * GitHub Helper - 高速下载加速源
 * 数据移植自 XIU2/UserScript 的 GithubEnhanced-High-Speed-Download（GPL-3.0）
 */

export type AcceleratorSource = readonly [
  url: string,
  label: string,
  description: string,
  archiveUrl?: string,
];

export const RAW_SOURCES: AcceleratorSource[] = [
  ["https://raw.githubusercontent.com", "Github 原生", "[日本 东京]\n\n - 缓存：无（或很短）"],
  [
    "https://wget.la/https://raw.githubusercontent.com",
    "香港 1",
    "[中国香港、中国台湾、日本、美国等]（CDN 不固定） - 该公益加速源由 [ucdn.me] 提供\n\n - 缓存：无（或很短）",
  ],
  [
    "https://hk.gh-proxy.org/https://raw.githubusercontent.com",
    "香港 2",
    "[中国香港] - 该公益加速源由 [gh-proxy.com] 提供\n\n - 缓存：有（官方注明 2 小时）",
  ],
  [
    "https://ghfast.top/https://raw.githubusercontent.com",
    "韩国",
    "[日本、韩国、新加坡、美国、德国等]（CDN 不固定） - 该公益加速源由 [ghproxy.link] 提供\n\n - 缓存：无（或很短）",
  ],
  [
    "https://gh.catmak.name/https://raw.githubusercontent.com",
    "韩国",
    "[韩国 首尔] - 该公益加速源由 [gh.catmak.name] 提供",
  ],
  [
    "https://fastly.jsdelivr.net/gh",
    "日本 1",
    "[日本 东京] - 该公益加速源由 [JSDelivr CDN] 提供\n\n - 缓存：有\n - 不支持大小超过 50 MB 的文件\n - 不支持版本号格式的分支名（如 v1.2.3）",
  ],
  [
    "https://cdn.gh-proxy.org/https://raw.githubusercontent.com",
    "日本 2",
    "[Fastly CDN] - 该公益加速源由 [gh-proxy.com] 提供\n\n - 缓存：有",
  ],
  [
    "https://g.blfrp.cn/https://raw.githubusercontent.com",
    "日本 3",
    "[日本 东京] - 该公益加速源由 [g.blfrp.cn] 提供",
  ],
];

export const CLONE_SOURCES: AcceleratorSource[] = [
  [
    "https://gitclone.com",
    "国内",
    "[中国 国内] - 该公益加速源由 [GitClone] 提供\n\n - 缓存：有\n - 首次比较慢，缓存后较快",
  ],
  [
    "https://wget.la/https://github.com",
    "香港",
    "[中国香港、中国台湾、日本、美国等]（CDN 不固定） - 该公益加速源由 [ucdn.me] 提供",
  ],
  [
    "https://hk.gh-proxy.org/https://github.com",
    "香港",
    "[中国香港] - 该公益加速源由 [gh-proxy.com] 提供",
  ],
  [
    "https://ghfast.top/https://github.com",
    "韩国",
    "[日本、韩国、新加坡、美国、德国等]（CDN 不固定） - 该公益加速源由 [ghproxy] 提供",
  ],
  [
    "https://githubfast.com",
    "韩国",
    "[韩国] - 该公益加速源由 [Github Fast] 提供",
  ],
];

export const CLONE_SSH_SOURCES: AcceleratorSource[] = [
  [
    "ssh://git@ssh.github.com:443/",
    "Github 原生",
    "[日本、新加坡等] - Github 官方提供的 443 端口的 SSH（依然是 SSH 协议），适用于限制访问 22 端口的网络环境",
  ],
];

export const DOWNLOAD_SOURCES: AcceleratorSource[] = [
  [
    "https://gh.h233.eu.org/https://github.com",
    "美国",
    "[美国 Cloudflare CDN] - 该公益加速源由 [@X.I.U/XIU2] 提供",
  ],
  [
    "https://gh.ddlc.top/https://github.com",
    "美国",
    "[美国 Cloudflare CDN] - 该公益加速源由 [@mtr-static-official] 提供",
  ],
  [
    "https://gh-proxy.org/https://github.com",
    "美国",
    "[美国 Cloudflare CDN] - 该公益加速源由 [gh-proxy.com] 提供",
  ],
  [
    "https://cdn.gh-proxy.org/https://github.com",
    "其他",
    "[Fastly CDN] - 该公益加速源由 [gh-proxy.com] 提供",
  ],
  [
    "https://edgeone.gh-proxy.org/https://github.com",
    "其他",
    "[edgeone] - 该公益加速源由 [gh-proxy.com] 提供",
  ],
  [
    "https://cors.isteed.cc/github.com",
    "美国",
    "[美国 Cloudflare CDN] - 该公益加速源由 [@Lufs's] 提供",
  ],
  [
    "https://ghproxy.it/https://github.com",
    "美国",
    "[美国 洛杉矶] - 该公益加速源由 [@yionchilau] 提供",
  ],
  [
    "https://github.boki.moe/https://github.com",
    "美国",
    "[美国 Cloudflare CDN] - 该公益加速源由 [blog.boki.moe] 提供",
  ],
  [
    "https://gh.jasonzeng.dev/https://github.com",
    "美国",
    "[美国 Cloudflare CDN] - 该公益加速源由 [gh.jasonzeng.dev] 提供",
  ],
  [
    "https://gh.monlor.com/https://github.com",
    "美国",
    "[美国 Cloudflare CDN] - 该公益加速源由 [gh.monlor.com] 提供",
  ],
  [
    "https://github.geekery.cn/https://github.com",
    "美国",
    "[美国 Cloudflare CDN] - 该公益加速源由 [github.geekery.cn] 提供",
  ],
  [
    "https://github.ednovas.xyz/https://github.com",
    "美国",
    "[美国 Cloudflare CDN] - 该公益加速源由 [github.ednovas.xyz] 提供",
  ],
  [
    "https://ghfile.geekertao.top/https://github.com",
    "美国",
    "[美国 Cloudflare CDN] - 该公益加速源由 [ghfile.geekertao.top] 提供",
  ],
  [
    "https://ghp.keleyaa.com/https://github.com",
    "美国",
    "[美国 Cloudflare CDN] - 该公益加速源由 [ghp.keleyaa.com] 提供",
  ],
  [
    "https://gh.chjina.com/https://github.com",
    "美国",
    "[美国 Cloudflare CDN] - 该公益加速源由 [gh.chjina.com] 提供",
  ],
  [
    "https://ghpxy.hwinzniej.top/https://github.com",
    "美国",
    "[美国 Cloudflare CDN] - 该公益加速源由 [ghpxy.hwinzniej.top] 提供",
  ],
  [
    "https://cdn.crashmc.com/https://github.com",
    "美国",
    "[美国 Cloudflare CDN] - 该公益加速源由 [cdn.crashmc.com] 提供",
  ],
  [
    "https://git.yylx.win/https://github.com",
    "美国",
    "[美国 Cloudflare CDN] - 该公益加速源由 [git.yylx.win] 提供",
  ],
  [
    "https://gitproxy.mrhjx.cn/https://github.com",
    "美国",
    "[美国 Cloudflare CDN] - 该公益加速源由 [gitproxy.mrhjx.cn] 提供",
  ],
  [
    "https://ghproxy.cxkpro.top/https://github.com",
    "美国",
    "[美国 Cloudflare CDN] - 该公益加速源由 [ghproxy.cxkpro.top] 提供",
  ],
  [
    "https://gh.xxooo.cf/https://github.com",
    "美国",
    "[美国 Cloudflare CDN] - 该公益加速源由 [gh.xxooo.cf] 提供",
  ],
  [
    "https://gh.idayer.com/https://github.com",
    "美国",
    "[美国 Cloudflare CDN] - 该公益加速源由 [gh.idayer.com] 提供",
  ],
  [
    "https://down.npee.cn/?https://github.com",
    "美国",
    "[美国 Cloudflare CDN] - 该公益加速源由 [npee社区] 提供",
  ],
  [
    "https://raw.ihtw.moe/github.com",
    "美国",
    "[美国 Cloudflare CDN] - 该公益加速源由 [raw.ihtw.moe] 提供",
  ],
  [
    "https://xget.xi-xu.me/gh",
    "美国",
    "[美国 Cloudflare CDN] - 该公益加速源由 [github.com/xixu-me/Xget] 提供",
  ],
  [
    "https://gh.zwy.one/https://github.com",
    "美国",
    "[美国 洛杉矶] - 该公益加速源由 [gh.zwy.one] 提供",
  ],
  [
    "https://ghproxy.monkeyray.net/https://github.com",
    "美国",
    "[美国 洛杉矶] - 该公益加速源由 [ghproxy.monkeyray.net] 提供",
  ],
  [
    "https://ghproxy.net/https://github.com",
    "其他",
    "[法国] - 该公益加速源由 [ghproxy.net] 提供\n\n提示：希望大家尽量多使用美国节点（每次随机 负载均衡），\n避免流量都集中到亚洲公益节点，减少成本压力，公益才能更持久~",
  ],
  [
    "https://ghfast.top/https://github.com",
    "其他",
    "[日本、韩国、新加坡、美国、德国等]（CDN 不固定） - 该公益加速源由 [ghproxy.link] 提供\n\n提示：希望大家尽量多使用美国节点（每次随机 负载均衡），\n避免流量都集中到亚洲公益节点，减少成本压力，公益才能更持久~",
  ],
  [
    "https://wget.la/https://github.com",
    "其他",
    "[中国香港、中国台湾、日本、美国等]（CDN 不固定） - 该公益加速源由 [ucdn.me] 提供\n\n提示：希望大家尽量多使用美国节点（每次随机 负载均衡），\n避免流量都集中到亚洲公益节点，减少成本压力，公益才能更持久~",
  ],
];

const CUSTOM_RAW_DESCRIPTION =
  "[由你自定义的 Raw 加速源]\n\n提示：可在 GitHub Helper 弹窗的「自定义加速源」中修改。";

const CUSTOM_CLONE_DESCRIPTION =
  "[由你自定义的 Git Clone 加速源]\n\n提示：可在 GitHub Helper 弹窗的「自定义加速源」中修改。";

const CUSTOM_DOWNLOAD_DESCRIPTION =
  "[由你自定义的 Release/Code(ZIP) 加速源地址]\n\n提示：可在 GitHub Helper 弹窗的「自定义加速源」中修改。";

export function buildRawSources(customRawUrl: string): AcceleratorSource[] {
  const list = RAW_SOURCES.slice();
  const custom = customRawUrl.trim();
  if (custom) {
    list.splice(1, 0, [custom, "自定义", CUSTOM_RAW_DESCRIPTION]);
  }
  return list;
}

export function buildCloneSources(customCloneUrl: string): AcceleratorSource[] {
  const list = CLONE_SOURCES.slice();
  const custom = customCloneUrl.trim();
  if (custom) {
    list.unshift([custom, "自定义", CUSTOM_CLONE_DESCRIPTION]);
  }
  return list;
}

export function buildDownloadSources(customDownloadUrl: string): AcceleratorSource[] {
  const pool = DOWNLOAD_SOURCES.slice();
  const custom = customDownloadUrl.trim();
  const count = custom ? 5 : 6;

  for (let i = pool.length - 1; i >= pool.length - count; i -= 1) {
    const index = Math.floor((i + 1) * Math.random());
    const temp = pool[index];
    pool[index] = pool[i];
    pool[i] = temp;
  }

  const picked = pool.slice(pool.length - count);
  if (custom) {
    return [[custom, "自定义", CUSTOM_DOWNLOAD_DESCRIPTION], ...picked];
  }
  return picked;
}