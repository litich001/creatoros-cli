# Creator OS CLI

[English](README.en.md)

面向 AI Agent 和终端的轻量 Creator OS HTTP 客户端。它支持查看服务状态、验证账号访问权限、读取文章和查询已有写作任务，方便接入脚本和自动化流程。

如需完整的 25 位写手、Autopilot 和微信公众号深紫排版源码相关功能，请访问 [Creator OS](https://creatoros.com.cn/) 了解产品与访问方式。

## 快速开始

使用 Node.js 20 或 22+。从检出的目录运行，下列两条命令均无需凭据。

```sh
node bin/creatoros.mjs --version
node bin/creatoros.mjs status --json
```

如需在终端直接使用 `creatoros`，可从检出的目录运行 `npm link`。把获准使用的 API Key 或访问令牌通过密钥管理器注入子进程环境，配置项见 [环境变量样例](examples/creatoros.env.example)。

```sh
creatoros auth status --json
creatoros articles list --json
creatoros articles get example-article --json
creatoros jobs get example-job --json
```

`CREATOROS_URL` 默认为官网。使用 `--url` 可指定另一个可信的 HTTPS 来源或用于本地测试的 loopback HTTP 来源。API Key 优先于访问令牌，凭据仅允许可见 ASCII 字符。公开状态检测会省略认证头。

## Agent 接入

`--json` 在 stdout 输出一行 JSON。成功包含 `ok`、`command`、`data`。失败包含 `ok` 与 `error.code`、`error.message`。退出状态为 0 成功、1 请求或响应失败、2 参数或配置错误、3 认证或权限问题。每次查询最多等待 10 秒，解压后的响应体上限为 5 MiB。

API 请求映射与环境变量说明参见 [HTTP 接口](docs/http.md)。开发与验证见 [贡献指南](CONTRIBUTING.md)，安全报告见 [安全说明](SECURITY.md)。
