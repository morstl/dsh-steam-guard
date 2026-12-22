# Steam 游戏保护 · dsh-steam-guard

一个 DeepSeek Harness（DSH）Host 插件：当用户在 Steam 上玩游戏时，拦住 AI 代理发出的「结束进程」命令，防止游戏被误杀、未保存进度丢失。

## 它解决什么

AI 代理在帮你排查或重启程序时，可能会跑 `taskkill`、`Stop-Process` 之类的命令，把正在运行的游戏一起带走。这个插件在工具执行的最后一道关口检查：

- 当前是否有 Steam 游戏在运行（`HKCU\Software\Valve\Steam\RunningAppID` 非 0，或进程可执行文件位于 `steamapps\common\` 下）
- 命令是否包含结束进程的写法（`Stop-Process`、`taskkill`、`kill`、`TerminateProcess` 等）
- 命令是否点名了别的进程（例如只关 `QQ` 就放行）

命中就拒绝执行并返回原因，告诉 AI 当前在玩哪个游戏、不要关闭它。

## 安装

```powershell
dsh plugin --profile <profile> add <this-repo>
```

或在 DSH 桌面版的插件管理里通过 **添加本地插件** 选择本目录。

安装后在「插件」里能看到「Steam 游戏保护」/「Steam game guard」。

## 行为说明

| 场景 | 结果 |
| --- | --- |
| 没开游戏（即使 Steam 开着） | 不干预 |
| 正在玩 Steam 游戏，AI 要 `Get-Process xxx \| Stop-Process` | 拒绝并说明原因 |
| 正在玩 Steam 游戏，AI 明确只关 `QQ` | 放行 |
| 普通命令（不含结束进程写法） | 不干预 |
| 非代码/终端类工具 | 不检查 |

## 限制

- 只能拦经由 DSH 工具发出的命令，管不到手动在任务管理器里结束进程。
- 只识别 Steam 游戏（进程可执行文件位于 `steamapps\common\` 或 `RunningAppID` 非 0）；非 Steam 启动的游戏识别不到。
- 用 `Wallpaper Engine` 等常驻后台进程会被排除，不算「在玩游戏」。
- 这是防误操作的护栏，不是安全沙箱。

## 文件

- `index.js` — 守卫逻辑（`classifyProcesses` / `evaluateGuard` / `detectProcesses` 可独立测试）
- `package.json` — 插件清单
- `cordis.patch.yml` — DSH 挂载配置
- `locale/` — 中英文插件标题与描述
- `icon.svg` — 图标
- `docs/DETAIL.md` — 插件详情页

## License

MIT
