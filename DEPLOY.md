# 部署到 Cloudflare Pages（支持 Tag 版本自动部署）

本项目是**纯静态 H5 文件**，已内置 GitHub Actions 工作流（`.github/workflows/deploy.yml`），实现**推送 `v*` 版本标签时自动部署到 Cloudflare Pages**。

---

## 方式一：Tag 发布自动部署（推荐）

### 1. 在 Cloudflare 创建 Pages 项目与 API Token
1. 登录 [Cloudflare Dashboard](https://dash.cloudflare.com/) → **Workers & Pages** → **Create** → **Pages** → 选择 **Direct Upload**，创建名为 `cat-aowu-arcade` 的项目（首次可随便上传一次或先建好项目）。
2. 在项目的 **Custom domains（自定义域）** 中绑定你的子域名（如 `cat.你的域名.com`），CF 会自动配置 DNS 和 HTTPS。
3. 前往 **My Profile → API Tokens → Create Token**：
   * 选择 **Create Custom Token**
   * 权限选择：**Account → Cloudflare Pages → Edit**
   * 创建并复制生成的 Token。

### 2. 在 GitHub 仓库配置 2 个 Secrets
将 `Z:\CatAowuArcade` 推送到你的 GitHub 仓库后，进入仓库的 **Settings → Secrets and variables → Actions → New repository secret**，添加：
* `CLOUDFLARE_ACCOUNT_ID`：`<你的 Cloudflare Account ID>`（在 Cloudflare 控制台首页右侧或 URL 中查看）
* `CLOUDFLARE_API_TOKEN`：刚才创建的 API Token

### 3. 以后每次发版只需打 Tag 推送
```bash
git tag v1.0.0
git push origin v1.0.0
```
推送后 GitHub Actions 会自动打包 `index.html`、`style.css`、`js/`、`assets/` 并部署到 Cloudflare Pages（也可以在 GitHub Actions 页面手动点 **Run workflow** 触发）。

---

## 方式二：临时手动拖拽上传
如果只是想先快速上线看效果，也可以直接登录 Cloudflare Pages → **Direct Upload**，把 `Z:\CatAowuArcade` 文件夹拖进去（无需构建命令），几秒即可上线。
