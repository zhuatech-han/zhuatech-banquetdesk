[中文](README.md) | [English](README.en.md)

# BanquetDesk · 知华餐厅包间与宴会预订系统

[知华科技（上海如静知华信息科技有限公司）](https://www.zhuatech.cn/) · v1.1.0 · Spring Boot 4、Vue 3、MySQL 8.4

顾客按日期、人数挑选包间，也可以一单预订多间。前台接电话代订时看到同一份房态，能核对加订项目、登记定金并扫码接待。

**源码公开，仅限非商业学习交流。商业授权或深度定制开发请联系知华科技**，微信 zhuatech / zhuatech2，邮箱 [han@zhuatech.cn](mailto:han@zhuatech.cn)。[使用手册](docs/operations.md) · [授权与联系](#授权与联系)

![按用餐人数推荐包间](docs/images/rooms.png)

## 选餐段与包间

按日期、餐区或接待组查找餐段。推荐时优先减少包间数，再选空位最少的组合。每单最多订 6 间。若有一间被抢先预订，整单退回重选，其他包间仍可预订。

![用餐日期与余房](docs/images/apply.png)

<img src="docs/images/mobile.png" width="224" alt="手机选餐段"> <img src="docs/images/phone-rooms.png" width="224" alt="手机选包间"> <img src="docs/images/form.png" width="224" alt="多包间预订">

## 定金与接待

待审订单占用包间。免定金订单通过后即发码，需定金的订单在管理员登记实收后发码，超时释放包间。顾客在原浏览器查看预订码，接待员在用餐前 30 分钟起核销。离店后可评价一次。截图使用模拟订单。

<img src="docs/images/pending.png" width="224" alt="待审核"> <img src="docs/images/pass.png" width="224" alt="预订码"> <img src="docs/images/inside.png" width="224" alt="已到店"> <img src="docs/images/departed.png" width="224" alt="已离店">

![接待工作台](docs/images/desk.png)

![核对人数与包间](docs/images/verify.png)

## 餐段与宴会管理

同一餐区排期不可重叠。支持复制餐段、分享预订二维码、暂停预订和留房，也可把某个餐段设为仅前台代订。按用餐日套用工作日、周末或指定节假日餐标。菜品、鲜花、投影等按加订数量计入预计费用。定金按单登记，与预计费用分开显示。

![餐段管理](docs/images/manage.png)

![配置包间与餐标](docs/images/editor.png)

![设置留房](docs/images/reserve.png)

![登记线下定金](docs/images/payment.png)

## 统计与权限

按用餐日期、餐段编号、接待组和状态核对预订、到店、离店与净收定金。CSV 仅导出汇总。审核、接待、报表和导出可分别授权。

![运营概览](docs/images/stats.png)

![门店设置](docs/images/site.png)

<img src="docs/images/invite.png" width="280" alt="用餐邀请">

可复制用餐邀请，分享时间、餐厅地址和包间。邀请中不含顾客姓名、手机号和核销码。

<details>
<summary>前台代订、限制名单、员工权限及审计截图</summary>

![用餐评价](docs/images/rating.png)



#### 前台代订

![前台代订](docs/images/counter.png)

#### 限制名单

![限制名单](docs/images/blocks.png)

#### 员工登录

![员工登录](docs/images/login.png)

#### 员工账号

![员工账号](docs/images/accounts.png)

按姓名、账号或状态查找员工。查看详情、修改资料后，列表保留原筛选和页码。

![员工详情](docs/images/staff-detail.png)

![编辑员工](docs/images/staff-edit.png)

<img src="docs/images/staff-phone.png" width="224" alt="手机员工列表"> <img src="docs/images/staff-view.png" width="224" alt="手机详情"> <img src="docs/images/staff-form.png" width="224" alt="手机编辑">

#### 角色权限

![角色权限](docs/images/roles.png)

#### 新增角色

![新增角色](docs/images/permission.png)

#### 部门管理

![部门管理](docs/images/orgs.png)

#### 菜单管理

![菜单管理](docs/images/menus.png)

#### 审计日志

![审计日志](docs/images/audit.png)

</details>

## 安装与启动

需要 Node.js 24.19、Docker Compose v2、BuildKit，以及访问镜像仓库、Maven Central 和 npm 的网络。在项目根目录执行一次初始化。

```sh
node scripts/init-env.js
docker compose config --quiet
docker compose up -d --build --wait --wait-timeout 180
curl -fsS http://127.0.0.1:4342/api/health
```

健康检查返回 UP 后访问 [在线预订](http://127.0.0.1:4342/#apply)、[我的预订](http://127.0.0.1:4342/#mine)、[接待工作台](http://127.0.0.1:4342/#desk)、[限制名单](http://127.0.0.1:4342/#blocks) 或 [运营管理](http://127.0.0.1:4342/admin.html)。用 admin 和本机 `.env` 的 ADMIN_PASSWORD 登录工作台，首次登录后修改密码。已有库不会重置口令。

[配置模板](.env.example)列出 WEB_PORT、COOKIE_SECURE、管理员初始密码、数据库密码和 ENGINE_SECRET。首次启动自动初始化 zhuatech_banquetdesk，含四个接待组、四个角色和七项菜单，初始餐段和预订为空。请先进入[餐段管理](http://127.0.0.1:4342/#manage)发布首个餐段。

## 架构与目录

| 目录或文件 | 职责 |
| --- | --- |
| [frontend/src](frontend/src) · [public](public) | Vue 3、Vite、Wind 本地样式，预订人、员工和运营管理页面 |
| [backend](backend) | Java 21、Spring Boot 4、Spring Security、BCrypt、JPA 和 JDBC。锁定站点记录，包间、订单、报表及审计在同一事务提交 |
| [entries.js](entries.js) · [engine.js](engine.js) | Node.js 24 内部规则服务，校验包间、餐标与定金、审核权限、一次性预订码和预订人身份范围。页面每 6 秒更新 |
| [数据库迁移](backend/src/main/resources/db/migration) | Flyway V1–V4 建立组织账号、门店、预订记录、审计、出入约束、包间联合主键和索引 |
| [compose.yaml](compose.yaml) · [scripts](scripts) | Nginx 反向代理、后端、内部规则服务、MySQL。随机配置、备份及新库恢复 |

## 验证与部署

在独立空库运行 [测试](test)，会创建模拟订单和员工。前端格式、ESLint、构建和后端测试由 Docker 构建执行。验收输出在本机 review/enterprise 下。

```sh
npm ci --ignore-scripts
npm run verify
npx playwright install chromium
WEB_PORT=15632 node scripts/init-env.js .env.qa
docker compose -p banquetdeskqa --env-file .env.qa up -d --build --wait --wait-timeout 180
CHANNEL=chromium QUEUE_TEST_ENV=.env.qa npm run test:enterprise
CHANNEL=chromium QUEUE_TEST_ENV=.env.qa node test/console.js
docker compose -p banquetdeskqa --env-file .env.qa stop
```

- 对外部署前配置同源 HTTPS 并启用 COOKIE_SECURE，隔离数据库和内部服务。升级前执行 `npm run backup`，在新库按[运维手册](docs/operations.md)恢复校验。启动失败查看 `docker compose ps` 和 `docker compose logs --tail=80 backend`。
- 预订人身份依赖原浏览器 30 天 Cookie，整单到店和离店。预订码及自报手机号无法证明本人身份，到店须另行核对。历史记录随门店快照增长，需评估容量、保留期限和访问控制。禁止提交私有配置、客户资料或备份。
- 单站点学习版，按接待组授权审核。未接入在线支付、微信或短信通知、实名或人脸核验、收银系统和跨站点同步。照片识码在浏览器本地完成。

## 授权与联系

[问题反馈](https://github.com/zhuatech-han/zhuatech-banquetdesk/issues)请附版本、复现步骤和脱敏截图。贡献代码请附回归测试。安全问题请私下联系 [han@zhuatech.cn](mailto:han@zhuatech.cn)。

源码公开、非商业使用。软件按现状提供，使用条件及免责声明见 [LICENSE](LICENSE)，第三方版权与许可见 [Wind 资源说明](vendor/README.md)。界面设计流程参考 [unslop](https://github.com/heydamir/unslop)，Damir Sokolovsky（@heydamir），[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)。

本项目由知华科技（上海如静知华信息科技有限公司）提供公开源码学习版本，主要用于个人学习、技术研究与非商业交流。未经书面授权不得商用。企业信息化建设、中小企业数字化转型、中小企业 AI 转型、私有化部署、软件外包、软件项目外包、软件实施、FDE 外包、OPC 技术支持及深度定制开发，请访问知华科技官网 <https://www.zhuatech.cn/>，或添加微信 zhuatech、zhuatech2 咨询。

**商业授权或深度定制开发请联系知华科技**

| 微信 zhuatech | 微信 zhuatech2 |
| --- | --- |
| <img src="public/brand/wechat-zhuatech.png" width="180" alt="微信 zhuatech"> | <img src="public/brand/wechat-zhuatech2.png" width="180" alt="微信 zhuatech2"> |
