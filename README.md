# Darlink2026.github.io

Darlink 官方网站：https://darlink2026.github.io

这里放的是 Darlink App 前端的一份拷贝，开发在 Darlink 仓库里进行，不要直接改这里的页面。

## 更新网站

```bash
tools/sync-from-darlink.sh /path/to/Darlink <分支或提交，默认 main>
git add -A && git commit -m "Sync frontend" && git push
```

脚本会：

- 取 Darlink 仓库指定分支已提交的 `frontend/`，放到本仓库根目录（未提交的改动不会带过来）；
- 在每个 HTML 页面最前面加载 `darlink-pages.js`；
- 生成 `index.html`（跳到 `landing-v14.html`）、`/app`、`/v14` 和 `404.html`；
- 在 `version.json` 里记下来源分支和提交。

## 接口怎么连到服务器

GitHub Pages 只能放静态文件。App 原本的 `/api`、`/chat`、`/personas`、`/profile`、`/distill`
请求由 `darlink-pages.js` 转发到服务器当前的公网地址；地址读自
https://alitaxky.icu/darlink/backend.json（服务器上的 `darlink-publish-url` 会自动更新它）。

服务器后端需要：

- CORS 允许 `https://darlink2026.github.io`；
- `.env` 里 `DARLINK_ALLOWED_RETURN_HOSTS` 含 `darlink2026.github.io`，知乎登录后才能跳回本站。

测试别的后端：在任意页面地址后加 `?api=https://你的服务器`，用 `?api=reset` 恢复。
