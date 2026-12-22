// Steam 游戏保护 · DSH Host 插件
// 当 Steam 正在运行游戏时，拦截可能结束游戏 / Steam 进程的 shell 命令。
import { execFileSync } from 'node:child_process';

export const name = 'steam-game-guard';
export const inject = ['tools'];

/** 看起来像“结束进程”的命令片段 */
export const KILL_RE = /(stop-process|taskkill|\btskill\b|\bpkill\b|\bkillall\b|\bkill\s+-|\bkill\s+\d|terminateprocess|\.kill\s*\(|killprocess|结束进程|强行结束|强杀)/i;

/** 能执行任意代码 / shell 的命令类工具 */
const CODE_TOOL_RE = /(pwsh|powershell|shell|terminal|bash|exec|run_code)/i;

/** 常驻后台的 Steam 组件 / 壁纸进程，不算“在玩游戏” */
const HELPER_RE = /^(wallpaper(32|64)?|wallpaper_engine|steamwebhelper|steamservice|gameoverlayui|steam)$/i;

/** 从命令文本中提取明确点名的进程名（-Name / /IM） */
export function extractTargets(argsText) {
  const out = [];
  const s = String(argsText || '');
  for (const m of s.matchAll(/(?:^|[\s'"`])-Name\s+['"]?([A-Za-z0-9_.\-]+)/gi)) out.push(m[1]);
  for (const m of s.matchAll(/\/IM\s+['"]?([A-Za-z0-9_.\-]+)/gi)) out.push(m[1]);
  return out;
}

/** 把一个进程列表解析成 {steam, games}（纯函数，供测试） */
export function classifyProcesses(processes) {
  const list = Array.isArray(processes) ? processes : (processes ? [processes] : []);
  const steam = list.some((p) => /^steam(\.exe)?$/i.test(String(p.Name || p.name || '')));
  const games = list
    .filter((p) => {
      const exe = String(p.ExecutablePath || p.executablePath || '');
      return /[\\/]steamapps[\\/]common[\\/]/i.test(exe);
    })
    .map((p) => String(p.Name || p.name || '').replace(/\.exe$/i, ''))
    .filter((n) => n && !HELPER_RE.test(n));
  return { steam, games: [...new Set(games)] };
}

let cache = { at: 0, data: null };

/**
 * 读取当前进程表 + Steam RunningAppID 并分类（带 2 秒缓存）。
 * RunningAppID 非 0 表示 Steam 当前有游戏在运行。
 */
export function detectProcesses() {
  const now = Date.now();
  if (cache.data && now - cache.at < 2000) return cache.data;
  let data = { steam: false, games: [], runningAppID: 0, appName: '' };
  try {
    const script = "$ErrorActionPreference='SilentlyContinue';"
      + "$rid=[int](Get-ItemProperty 'HKCU:\\Software\\Valve\\Steam' -Name RunningAppID).RunningAppID;"
      + "$nm=[string](Get-ItemProperty ('HKCU:\\Software\\Valve\\Steam\\Apps\\'+$rid) -Name Name).Name;"
      + "$ps=@(Get-CimInstance Win32_Process | Select-Object ProcessId,Name,ExecutablePath);"
      + "[pscustomobject]@{ RunningAppID=$rid; AppName=$nm; Processes=$ps } | ConvertTo-Json -Compress -Depth 4";
    const raw = execFileSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', script],
      { encoding: 'utf8', timeout: 8000, windowsHide: true, maxBuffer: 8 * 1024 * 1024 });
    const parsed = JSON.parse(String(raw || '').replace(/^\uFEFF/, '').trim() || '{}');
    const c = classifyProcesses(parsed.Processes || []);
    const rid = Number(parsed.RunningAppID) || 0;
    const appName = String(parsed.AppName || '').trim();
    data = { ...c, runningAppID: rid, appName };
    if (rid > 0 && data.games.length === 0 && appName) data.games = [appName];
  } catch {
    data = { steam: false, games: [], runningAppID: 0, appName: '', error: true };
  }
  cache = { at: now, data };
  return data;
}

/** 纯判定逻辑（供测试）：返回拦截原因或 undefined */
export function evaluateGuard(toolName, argsText, state) {
  if (!CODE_TOOL_RE.test(String(toolName || ''))) return undefined;
  if (!KILL_RE.test(String(argsText || ''))) return undefined;
  if (!state) return undefined;

  const games = state.games || [];
  const runningAppID = Number(state.runningAppID) || 0;
  if (runningAppID === 0 && (games.length === 0 || !state.steam)) return undefined;

  const protectedNames = new Set(games.map((g) => g.toLowerCase().replace(/\.exe$/, '')));
  protectedNames.add('steam');
  protectedNames.add('steamwebhelper');

  const targets = extractTargets(argsText).map((t) => t.toLowerCase().replace(/\.exe$/, ''));
  const hasWildcard = targets.some((t) => t.includes('*') || t.includes('?'));
  // 命令明确只点名了其它进程（例如 QQ）时放行
  if (targets.length > 0 && !hasWildcard && targets.every((t) => !protectedNames.has(t))) {
    return undefined;
  }

  const names = games.length ? games.join('、') : (state.appName || 'Steam 游戏');
  return `⛔ 用户正在用 Steam 玩游戏（${names}），禁止结束游戏或 Steam 进程。这条命令可能关闭游戏，已被 Steam 游戏保护插件拦截。请不要结束任何相关进程；如果确实需要重启其它程序，请先让用户保存并退出游戏，或手动操作。`;
}

export function apply(ctx) {
  const dispose = ctx.tools.guard((exec) => {
    const toolName = String(exec.name || '');
    if (!CODE_TOOL_RE.test(toolName)) return undefined;
    let argsText;
    try {
      argsText = typeof exec.arguments === 'string' ? exec.arguments : JSON.stringify(exec.arguments);
    } catch {
      argsText = String(exec.arguments);
    }
    if (!KILL_RE.test(argsText)) return undefined;
    const state = detectProcesses();
    return evaluateGuard(toolName, argsText, state);
  });
  ctx.effect(() => dispose);
}
