# JoinParty offline integration test

年会大屏离线验证及原 Windows 抽奖系统接口联调。

## 最新版：2026-12-21

- `original/`：厂商公开交付前端的最新快照；保留原厂代码，包含新增的 `api-config.js`、`js/api.js`、`js/backend.js`。
- `start_integration.bat`：启动最新原生 API 适配版，静态 HTTP 服务监听 127.0.0.1:8090。
- `mock/`、`server.py`、`start_windows.bat`：保留 2026-12-18 的旧测试版（固定顺序模拟数据，三个旧接口），不代表最新协议的 Mock 后端。

## 对接实际 Windows 后端

1. 提前安装 Python 3.10+，下载、解压仓库。
2. 双击 `start_integration.bat`。macOS/Linux 也可执行：

   ```sh
   python3 -m http.server 8090 --bind 127.0.0.1 --directory original
   ```

3. 编辑本地 `original/api-config.js`（示例，按实际后端端口及前缀调整）：

   ```js
   baseUrl: 'http://127.0.0.1:8080',
   drawMode: 'watch',
   settingsOnServer: false,
   ```

   - `watch`：原 Windows 系统负责开奖，大屏第二次 Enter 读取最近一轮结果，不调用 POST /draw。
   - `draw`：厂商默认模式；第二次 Enter 由大屏调用 POST /draw。仅在确认大屏应触发后端开奖且使用测试数据时选择。
   - `settingsOnServer: false`：如果实际后端未实现 /settings、/files/{key} 等扩展接口，则保留本地配置。
   - 如果实际接口为 /api/status 等，baseUrl 应包含 /api 前缀。

4. 打开 http://127.0.0.1:8090/ 。也可临时指定地址，例如：

   http://127.0.0.1:8090/?api=http%3A%2F%2F127.0.0.1%3A8080

   URL 参数会保存在本机浏览器，优先于配置文件；若曾指定过旧地址，请使用新地址的 ?api= 参数覆盖。?api= 留空切回演示模式。

5. 先使用独立测试奖池检查状态、奖项、分页、照片、已中奖人员同步；使用浏览器开发者工具 Network 查看真实返回结果。跨端口请求需后端允许来源 http://127.0.0.1:8090，并正确处理 OPTIONS（需要时允许相应方法和请求头）。
6. 断外网验证：保留本地或局域网后端的网络连接，检查资源、照片、开奖和重启恢复。静态文件可离线服务，不代表任意远程 API 在断网后仍能访问。

## 旧 Mock 演示（非正式联调）

双击 `start_windows.bat`，或运行 `python3 server.py` 后访问 http://127.0.0.1:8080/mock/ 。
旧版接口：GET /api/pool、POST /api/draw、GET /api/winners。2000 名虚拟人员，固定顺序，状态保存在本地 mock-state.json。
停止服务后可用 `python server.py --reset` 清空模拟记录。不要与使用 8080 的真实后端同时启动。

## 范围及待验收

- 当前仓库含厂商大屏前端，不包含厂商线上 /api/admin 的服务端实现。
- 最新前端的 API 客户端有原生状态、奖池、人员、校验、区域、奖项、选择奖项、开奖、中奖名单、照片、缺照及扩展配置接口。是否完全符合实际后台响应仍需联调。
- 真实后台未实测；需特别验证异步开奖（code 202）、超时重试/同一 roundId、revision 冲突、撤销及刷新恢复、图片授权和缓存。厂商当前 JS 将非 200 业务码视为错误。
- 不提交真实员工资料、照片、接口密钥或生产数据；授权头若需要配置，应仅在本地测试副本设置。原厂资源权利归相应权利人。
