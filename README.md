# dsh-plugin-next-steps-ui

> **DeepSeek Harness (`dsh`) 原生 Cordis + React 版三态决策卡插件（推进 / 挂起 / 修改 + 零 Token 挂起池）**
>
> Companion `dsh` plugin for the AGY (Antigravity) version: [Alimumu/next-steps-ui](https://github.com/Alimumu/next-steps-ui) — zero third-party runtime dependencies, zero build step required.

---

## 核心特性

1. **原生内嵌 `dsh` 对话流**：通过 `tool.call.toolview` 槽位接管 `propose_next_steps` 工具渲染，自适应明暗主题。
2. **三态零摩擦路由**：
   - `▶ 推进`：直接调用 `session.prompt(..., 'queue')` 把指令送入当前会话；
   - `⏸ 挂起`：走 `/next-steps-ui` Owner 认证 RPC 通道写盘，**零模型 Token 消耗、零上下文污染**；
   - `✎ 修改`：原地展开输入框，改完回车即发；
   - `挂起池`：卡片内一键切换查看所有挂起项，支持 `▶ 唤醒` 或 `✕ 移除`。
3. **零配置自动触发**：通过 `ctx.systemPrompt.section()` 自动挂载 3 行收尾指令，无需手改 `~/.dsh/AGENTS.md`。
4. **每轮兜底入口（0.1.4）**：模型未调用工具的已完成回合，在 `conversation.chat.turnTail` 渲染紧凑的「✨ 生成建议」行，点击即请求模型补一张卡片，保证每轮对话都有下一步建议入口。
5. **可与 Antigravity / Obsidian 共享同一挂起池**：支持 `dataDir` 与 `markdownMirror` 配置，让 `AGY` 与 `dsh` 双端读写同一份 `parked.json` 与 Obsidian `parked-steps.md`。

---

## 本地安装到 `dsh` Desktop Profile

0. 克隆本仓库：

```bash
git clone https://github.com/Alimumu/dsh-plugin-next-steps-ui.git
```

1. 在 `~/.dsh/profiles/desktop/package.json` 中加入依赖与 bundle：

```json
{
  "dependencies": {
    "dsh-plugin-next-steps-ui": "file:/path/to/dsh-plugin-next-steps-ui"
  },
  "dsh": {
    "profile": {
      "bundles": [
        "dsh-plugin-next-steps-ui"
      ]
    }
  }
}
```

2. （可选）在 `~/.dsh/profiles/desktop/cordis.patch.yml` 中配置与 Obsidian / AGY 共享路径：

```yaml
- id: next-steps-ui
  name: dsh-plugin-next-steps-ui
  config:
    markdownMirror: /path/to/your/vault/parked-steps.md
```

3. 在 `~/.dsh/profiles/desktop` 目录执行 `pnpm install` 并重启 / 热重载 DeepSeek Harness。

## License

[MIT + No Capture License (MITNC-1.1)](./LICENSE) (`LicenseRef-MITNC-1.1`)
