# JoinParty offline integration test

年会大屏离线验证及原 Windows 抽奖系统接口联调。

## 2026-12-24 厂商新版

- `original/`：来自 https://xcx.joinparty.cn/ 的前端源码快照；保留厂商原代码、演示头像数据及背景图片。
- 新增 P 键奖项/区域选择面板，星河旅程、舞台光效、超宽屏构图。默认 9216×1728（16:3）。
- 后端配置从 `original/api-config.js` 移至 `original/js/api.js`；旧配置已不再被网页引用。
- 2026-12-21 上一版仍可通过提交 [65fefe7](https://github.com/zinianly-aide/joinparty-offline-test/tree/65fefe79d67b5aacceacb3f3f0795439d8668f4d) 下载。
- `mock/`、`server.py`、`start_windows.bat` 仍为 2026-12-18 旧测试版本，不代表新版协议后台。

## 启动最新前端

提前安装 Python 3.10+，解压仓库，Windows 双击 `start_integration.bat`；macOS/Linux 执行：

```sh
python3 -m http.server 8090 --bind 127.0.0.1 --directory original
```

打开 http://127.0.0.1:8090/ （默认使用演示数据）。本仓库仅同步前端和非音频资源，未包含厂商站点的 MP3 文件，故不是完整有声离线交付包。如需自定义音频，请将有使用授权的音频放入本地 `original/sounds/`，并按 `config.js` 中的文件名和开关配置；不依赖公网下载音频。

## 接口联调（仅测试环境）

1. 编辑 `original/js/api.js` 中的 config，或使用 URL 参数 `?api=` 临时指定测试后台。例如：

   http://127.0.0.1:8090/?api=http%3A%2F%2F127.0.0.1%3A8080

   如果后端路由以 /api 开头，应在 baseUrl 中包含 /api。URL 参数将保存在浏览器中；`?api=` 留空恢复代码配置中的地址。正式配置不应开启演示名单。跨端口访问需后台允许对应 CORS 来源。

2. 对接模式下在待机照片墙按 P 打开控制面板，选择后端奖项及区域、关闭面板，数字 1–9 或 0 设置本轮人数（0 代表 10）。Enter 第一次开始滚动，第二次调用 POST /draw 请求结果。
3. **注意本版不再支持上个版本的 watch 模式。** 原 Windows 程序独立开奖时，不要直接使用本版连接正式后台；需先确认并恢复只读结果模式。厂商新版 `js/api.js` 默认没有认证头配置。
4. 新版主接口包括 /status、/prizes、/areas、/pool、/prize/select、/draw、/winners、/photo；/settings、/files 是可选扩展。V1.0 协议的单人、资格检查、缺照片、撤销及重置等接口未在新版大屏客户端封装，须由实际后端或管理端确认。

## 旧 Mock 演示

双击 `start_windows.bat` 或运行 `python3 server.py` 后访问 http://127.0.0.1:8080/mock/ 。仅三个旧模拟接口，使用虚拟人员；不要与真实后台同时占用 8080。

## 12-24 验证与待验收

- 厂商新版静态前端的 33 个 JS 文件通过语法检查。使用独立模拟后台已验证 P 键选择奖项/区域、区域照片墙数据刷新、剩余数量展示、开奖中的 P 键切换限制及正确的模拟请求字段。
- 实际 Windows 后端未联调，新域名 /api/status 与 /api/admin 返回 404。
- 需厂商恢复原系统只读开奖模式，处理异步 code 202、认证、轮次状态/异常恢复及本轮区域和人数的完整锁定。
- 当前翻牌时长仍以每位数字计算，整轮 3 秒未实现；模拟 2 人、6 位工号实测约 11.1 秒。
- 照片不重复、已中奖头像排除、背景裁切、2000 人真实照片墙性能及完整离线音频资源仍待正式验收。
- 不提交真实员工资料、接口密钥或生产数据。原厂资源权利归相应权利人。
