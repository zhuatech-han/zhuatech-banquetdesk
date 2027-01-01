[中文](README.md) | [English](README.en.md)

# BanquetDesk · Private dining and banquet reservations

[ZhiHua Technology (Shanghai Rujing Zhihua Information Technology Co., Ltd.)](https://www.zhuatech.cn/) · v1.1.0 · Spring Boot 4, Vue 3 and MySQL 8.4

Guests choose dining rooms by date and party size. Hosts take phone bookings against the same availability, record deposits, and scan the group’s code on arrival.

**Source available for non-commercial study.** For licensing and customization contact [han@zhuatech.cn](mailto:han@zhuatech.cn) or [jack@zhuatech.cn](mailto:jack@zhuatech.cn). WhatsApp [+86 17521234993](https://wa.me/8617521234993).

![Room selection by party size](docs/images/rooms.png)

## Find a room

Filter by date, area or reception team. The recommendation uses the fewest rooms that fit the group, then minimizes unused places. The server rechecks every room before saving. A conflict in one room rejects the whole booking.

![Dining calendar](docs/images/apply.png)

<img src="docs/images/mobile.png" width="224" alt="Dining periods"> <img src="docs/images/phone-rooms.png" width="224" alt="Private rooms"> <img src="docs/images/form.png" width="224" alt="Multiple rooms">

## Deposits and arrival

Pending orders reserve their rooms. After approval guests receive a code immediately if no deposit is due. Otherwise the restaurant records an offline deposit within a configurable window. The hold ends by the end of service. The host scans the QR image or enters the 12-character code once for the whole group. Guests can leave one review after checkout.

<img src="docs/images/pending.png" width="224" alt="Pending review"> <img src="docs/images/pass.png" width="224" alt="Booking code"> <img src="docs/images/inside.png" width="224" alt="Seated"> <img src="docs/images/departed.png" width="224" alt="Checked out">

![Reception desk](docs/images/desk.png)

![Verify party size and rooms](docs/images/verify.png)

## Set up service

Publish or copy a dining period, specify room capacities and reserve rooms for walk-ins. Share a booking link by QR or restrict a session to staff entry. Set per-person prices for weekdays, weekends and manually marked holidays. Menu items and event services are priced by quantity. Deposits and full refunds are recorded separately from the estimate.

![Dining periods](docs/images/manage.png)

![Rooms and rates](docs/images/editor.png)

![Block rooms](docs/images/reserve.png)

![Record offline deposit](docs/images/payment.png)

## Reports and access

View totals by date, dining period, team and booking status. Only aggregates are included in the CSV. Separate permissions control approval, reception, reports and export.

![Attendance and deposits](docs/images/stats.png)

![Restaurant settings](docs/images/site.png)

<img src="docs/images/invite.png" width="280" alt="Dining invitation">

Copy a dining invitation with the time, address and room names. It omits the guest’s name, phone number and check-in code.

<details>
<summary>Front desk, restricted numbers, staff access and audit screenshots</summary>

![Guest feedback](docs/images/rating.png)



#### Front desk booking

![Front desk booking](docs/images/counter.png)

#### Restricted numbers

![Restricted numbers](docs/images/blocks.png)

#### Sign-in

![Sign-in](docs/images/login.png)

#### Staff accounts

![Staff accounts](docs/images/accounts.png)

Search by name or account and filter by status. View or edit an employee without losing your place in the list.

![Employee details](docs/images/staff-detail.png)

![Edit employee](docs/images/staff-edit.png)

<img src="docs/images/staff-phone.png" width="224" alt="Staff list"> <img src="docs/images/staff-view.png" width="224" alt="Details"> <img src="docs/images/staff-form.png" width="224" alt="Edit">

#### Roles

![Roles](docs/images/roles.png)

#### Create a role

![Create a role](docs/images/permission.png)

#### Departments

![Departments](docs/images/orgs.png)

#### Menu settings

![Menu settings](docs/images/menus.png)

#### Audit log

![Audit log](docs/images/audit.png)

</details>

## Installation

Use Node.js 24.19, Docker Compose v2 and BuildKit. Allow access to npm, Maven Central and container registries. Run from the repository root on a fresh installation.

```sh
node scripts/init-env.js
docker compose config --quiet
docker compose up -d --build --wait --wait-timeout 180
curl -fsS http://127.0.0.1:4342/api/health
```

After the health check returns UP, open the [dining periods](http://127.0.0.1:4342/#apply), [my reservations](http://127.0.0.1:4342/#mine), [staff desk](http://127.0.0.1:4342/#desk), [restricted numbers](http://127.0.0.1:4342/#blocks) or [console](http://127.0.0.1:4342/admin.html). Sign in as admin using ADMIN_PASSWORD in the local `.env` and change it. Existing accounts retain their passwords.

[Configuration](.env.example) covers WEB_PORT, COOKIE_SECURE, initial admin and MySQL passwords and ENGINE_SECRET. First startup provisions zhuatech_banquetdesk with four reception teams, four roles, seven menus and no dining periods or orders. Publish your first service from [dining periods](http://127.0.0.1:4342/#manage) after signing in.

## Architecture and directory

| Module | Purpose |
| --- | --- |
| [frontend/src](frontend/src) and [public](public) | Vue 3, Vite and local Wind assets for participants, staff and administrators |
| [backend](backend) | Java 21, Spring Boot 4, Spring Security, BCrypt, JPA and JDBC. A site lock serializes writes to entries, reporting rows and audit records within a transaction |
| [entries.js](entries.js) and [engine.js](engine.js) | Internal Node.js 24 service for room assignment, pricing, approvals, single-use passes and participant isolation. The UI polls every six seconds |
| [Database migrations](backend/src/main/resources/db/migration) | Flyway V1–V4 create the directory, site snapshot, entries, audit records, attendance constraints, room keys and indexes |
| [compose.yaml](compose.yaml) and [scripts](scripts) | Nginx, API, rules service and MySQL. Secret generation, backup and restore |

## Verification and deployment

Use an isolated empty database for [tests](test). They create staff accounts and sample entries. Docker builds check Vue formatting, lint, compilation and backend tests. Screenshots are saved locally under review/enterprise.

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

- Use same-origin HTTPS with COOKIE_SECURE enabled and isolate internal services. Check `docker compose ps` and `docker compose logs --tail=80 backend` if startup fails. Run `npm run backup` before upgrades. Start MySQL alone in a fresh project and run `node scripts/database.js restore-new FILE.sql` with the matching checksum. Verify before switching over. See the [operations guide in Chinese](docs/operations.md).
- Access to personal bookings depends on a 30-day cookie in the original browser. Each group uses one pass for joint entry and exit. Verify identity at the desk. Possession of a pass or phone number does not establish identity.
- Single-site learning edition. Includes web-based reviews and local QR decoding. No online payments, SMS or WeChat notifications, ID or face verification, POS integration or multi-site synchronization. Review permissions are assigned by team. The snapshot grows with history. Restrict access, define retention rules and keep configuration and backups private.

## Support and terms

Include versions, steps and sanitized screenshots in [issues](https://github.com/zhuatech-han/zhuatech-banquetdesk/issues). Include regression tests with contributions. Report security concerns privately to [han@zhuatech.cn](mailto:han@zhuatech.cn).

The source is available for personal study, technical research and non-commercial exchange. Commercial use, enterprise deployment and custom development require prior written authorization. Provided as is without warranty under the [ZhuaTech Non-Commercial Source License](LICENSE). [Third-party terms](vendor/README.md) remain in effect. Design process adapted from [unslop](https://github.com/heydamir/unslop) by Damir Sokolovsky (@heydamir), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).
