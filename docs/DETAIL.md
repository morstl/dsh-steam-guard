# Steam 游戏保护

当用户在 Steam 上玩游戏时，防止 AI 代理意外结束游戏或 Steam 进程导致未保存的进度丢失。

## 怎么工作

- 插件在 DSH 根作用域注册工具守卫（`ctx.tools.guard`）。
- 只有当 AI 准备执行**代码 / shell 类工具**（如 `pwsh`、`bash`、`cua_run_code`），且命令里出现结束进程的写法（`Stop-Process`、`taskkill`、`kill`、`TerminateProcess`、`.kill(` 等）时才会触发检查。
- 检查当前进程列表：
  - Steam 是否有游戏进程在运行（可执行文件位于任意 Steam 库的 `steamapps\common\...` 下）。
  - 如果有，**拦截**该命令并返回原因，提示当前正在哪个游戏里，让 AI 不要关闭它。
- 命令明确只针对其它进程（例如 `Stop-Process -Name QQ`）时放行。
- 没有游戏运行时完全不干预（只是字符串匹配，几乎零开销）。

## 不覆盖的情况

- 只能拦住经由 DSH 工具发出的命令，管不到用户手动在任务管理器里关进程，或其它程序自己退出。
- 游戏不是通过 Steam 启动 / 不在 `steamapps\common` 下的第三方游戏不会被识别。
- 如果系统拒绝返回某个进程的 `ExecutablePath`，该进程不会被识别。
- 这是防误操作的护栏，不是安全沙箱；不要把它当成对恶意代码的防护。
