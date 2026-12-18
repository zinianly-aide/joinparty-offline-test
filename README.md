# JoinParty offline integration test

本仓库用于年会大屏离线验证与原 Windows 抽奖系统接口联调。

- `original/`：2026-12-18 厂商交付网站前端快照，保留原有逻辑。
- `mock/`：本地 Mock 接口联调版，非厂商正式接口实现。
- `server.py`：Python 标准库本地测试服务，模拟 2000 人奖池，固定顺序返回测试结果。
- `setup_test.py`：生成联调适配版。
- `start_windows.bat`：Windows 启动脚本。

## 本地运行

安装 Python 3.10+ 后，Windows 双击 `start_windows.bat`；macOS 执行 `python3 server.py`。

- 原版：http://127.0.0.1:8080/original/
- 联调版：http://127.0.0.1:8080/mock/

Mock 接口：GET /api/pool、POST /api/draw、GET /api/winners。
测试数据保存在本地 mock-state.json（不纳入 Git）。停止服务后执行 `python server.py --reset` 清除模拟记录。

## 范围与限制

仅供离线测试及接口联调；原厂资源权利归相应权利人，不另行声明开源授权。正式接口协议、Windows 浏览器全流程及实际断网演出尚未验收。不得将 Mock 结果用于正式活动，不提交真实员工资料、照片、接口密钥或生产数据。

## 2026-12-18 同步说明

- 同步厂商最新的 11 个前端资源文件，包括音效上传、超宽屏布局、照片律动及同屏去重。
- Mock 联调版基于新的原版重新生成，保留原先的 3 个模拟接口。
- 本地静态资源响应、JS 语法校验和 Mock API 回归测试通过。
- 厂商正式 13 个接口尚未接入；实际 Windows 浏览器翻牌及现场性能待验收。
