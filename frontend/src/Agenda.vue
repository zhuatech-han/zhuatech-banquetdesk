<!-- 知华科技（上海如静知华信息科技有限公司） · https://www.zhuatech.cn/ · 商业授权微信 zhuatech / zhuatech2 -->
<script setup>
import { ref, computed, onMounted, onUnmounted, nextTick } from "vue";
import QrcodeVue from "qrcode.vue";
import jsQR from "jsqr";
import RoomMap from "./RoomMap.vue";
import Organizer from "./Organizer.vue";
const s = ref(),
  me = ref(),
  busy = ref(false),
  error = ref(""),
  msg = ref(""),
  query = ref(""),
  dayFilter = ref(""),
  filter = ref(""),
  pass = ref(""),
  login = ref(""),
  password = ref(""),
  dialog = ref(),
  op = ref(""),
  f = ref({}),
  current = ref(),
  route = ref("apply");

const phases = {
  held: "待付定金",
  pending: "待审核",
  approved: "待到店",
  inside: "在店",
  departed: "已离店",
  rejected: "已驳回",
  revoked: "已撤销",
  cancelled: "已取消",
  expired: "已过期",
};
const actions = {
  rate: "评价",
  apply: "提交预订",
  counter: "代登记",
  cancel: "取消预订",
  settle: "登记定金",
  refund: "退定金登记",
  approve: "通过",
  reject: "驳回",
  revoke: "撤销订单",
  enter: "确认到店",
  leave: "登记离店",
  block: "限制预订",
  unblock: "解除限制",
};

const when = (n) =>
  new Date(n + 28800000).toISOString().slice(0, 16).replace("T", " ");
const hour = (n) => when(n).slice(-5);

const range = (t) =>
  hour(t.start) +
  " – " +
  (when(t.end).slice(0, 10) === when(t.start).slice(0, 10)
    ? hour(t.end)
    : when(t.end));
const money = (c) => "¥" + (c / 100).toFixed(2);
const cost = (t) =>
  !t.due
    ? "免定金"
    : (t.refunded
        ? "已退定金"
        : t.net
          ? ["expired", "cancelled", "revoked"].includes(t.status)
            ? "待退定金"
            : "已收定金"
          : ["expired", "cancelled", "revoked", "rejected"].includes(t.status)
            ? "未收定金"
            : "待付定金") +
      " " +
      money(t.due);
const draft = ref({}),
  activeId = ref(""),
  eventFilter = ref(""),
  category = ref(""),
  diningDay = ref("");
const staff = computed(() =>
  ["desk", "blocks", "counter", "manage"].includes(route.value),
);
const selected = computed(() =>
  s.value?.events.find(
    (x) =>
      x.id === activeId.value && (!x.internal || route.value === "counter"),
  ),
);
const catalog = computed(() =>
  s.value.events
    .filter(
      (x) =>
        x.end > s.value.now &&
        (!x.internal || route.value === "counter") &&
        (!diningDay.value || when(x.start).startsWith(diningDay.value)) &&
        (!category.value || category.value === x.service) &&
        [x.title, x.venue, x.intro]
          .join(" ")
          .toLowerCase()
          .includes(query.value.trim().toLowerCase()),
    )
    .sort((a, b) => a.start - b.start),
);
const roomNames = (t) => t.rooms.join("、");
const places = computed(() =>
  draft.value.roomIds.reduce(
    (n, id) => n + (selected.value.rooms[id - 1]?.places || 0),
    0,
  ),
);
const total = computed(
  () =>
    selected.value.price * Number(draft.value.size) +
    selected.value.extras.reduce(
      (a, x, i) => a + x.price * (draft.value.quantities[i] || 0),
      0,
    ),
);
const conflict = computed(() =>
  draft.value.roomIds.some(
    (n) =>
      selected.value.occupied.includes(n) ||
      selected.value.reserved.includes(n),
  ),
);
function reset() {
  draft.value = {
    name: "",
    company: "",
    phone: "",
    roomIds: [],
    size: 6,
    remark: "",
    quantities: [],
    agree: false,
    request: Array.from(crypto.getRandomValues(new Uint8Array(16)), (x) =>
      x.toString(16).padStart(2, "0"),
    ).join(""),
  };
}
function availability(e) {
  if (s.value.now >= e.close) return "已截止";
  if (e.paused) return "暂停预订";
  if (s.value.now < e.open) return "即将开放";
  if (!e.left) return "已满订";
  return "余 " + e.left + " 间";
}
async function manage(data) {
  await run(async () => {
    s.value = await api("change", data);
    msg.value =
      data.op === "publish"
        ? "餐段已发布"
        : data.op === "reserve"
          ? "留房已更新"
          : "已更新";
  });
}
const all = computed(() =>
  s.value.entries.filter((t) => (staff.value ? t.managed : t.mine)),
);
const rows = computed(() =>
  all.value.filter(
    (t) =>
      (!eventFilter.value || eventFilter.value === t.eventId) &&
      (!dayFilter.value || t.day === dayFilter.value) &&
      [
        t.name,
        t.company,
        t.host,
        t.code,
        t.phone,
        t.title,
        t.eventId,
        roomNames(t),
      ]
        .join(" ")
        .toLowerCase()
        .includes(query.value.trim().toLowerCase()),
  ),
);
const list = computed(() =>
  rows.value.filter((t) => !filter.value || filter.value === t.status),
);
const present = computed(() =>
  all.value
    .filter((t) => t.status === "inside")
    .reduce((a, t) => a + t.size, 0),
);
const mask = (v) => v.slice(0, 3) + "****" + v.slice(-4);
function nav() {
  dialog.value?.close();
  const [k, key] = location.hash.slice(1).split("/");
  activeId.value = key || "";
  eventFilter.value = category.value = "";
  route.value = ["desk", "manage", "mine", "blocks", "counter"].includes(k)
    ? k
    : "apply";
  query.value =
    filter.value =
    dayFilter.value =
    pass.value =
    error.value =
    msg.value =
      "";
  current.value = null;
  f.value = {};
  reset();
  window.scrollTo(0, 0);
}
const invitation = ref(),
  card = ref(null),
  copied = ref("");
function invite(t) {
  copied.value = "";
  card.value = {
    venue: t.venue,
    period: t.day + "　" + range(t),
    title: t.title,
    rooms: roomNames(t),
    address: s.value.site.address,
    restaurant: s.value.site.name,
  };
  invitation.value.showModal();
}
async function shareText() {
  const x = card.value;
  try {
    await navigator.clipboard.writeText(
      [
        x.restaurant + " · " + x.title,
        x.period,
        x.address,
        x.venue + " · " + x.rooms,
      ].join("\n"),
    );
    copied.value = "已复制";
  } catch {
    copied.value = "请长按选择邀请内容";
  }
}
let seq = 0,
  timer;
async function api(path, data) {
  const r = await fetch(
    "/api/" + path,
    data
      ? {
          method: "POST",
          headers: { "Content-Type": "application/json", "X-Queue": "1" },
          body: JSON.stringify(data),
        }
      : {},
  );
  const v = await r.json().catch(() => ({}));
  if (!r.ok)
    throw Error(
      v.error ||
        (r.status === 429 ? "操作频繁，请稍后重试" : "请求未完成，请刷新重试"),
    );
  return v;
}
async function sync() {
  const token = ++seq;
  const data = await api("state");
  if (token !== seq) return;
  if (!me.value || data.signedIn !== (me.value.login !== "guest")) {
    const user = await api("me");
    if (token !== seq) return;
    me.value = user;
    if (!data.signedIn && staff.value) {
      reset();
      pass.value = "";
      dialog.value?.close();
      current.value = null;
      f.value = {};
    }
  }
  if (
    s.value &&
    s.value.site.version !== data.site.version &&
    ["apply", "counter"].includes(route.value)
  ) {
    draft.value.agree = false;
    msg.value = "门店设置已更新，请核对预订资料";
  }
  s.value = data;
  if (!draft.value.request) reset();
}
async function run(fn) {
  if (busy.value) return;
  busy.value = true;
  error.value = msg.value = "";
  seq++;
  try {
    await fn();
  } catch (e) {
    error.value = e.message;
    await sync().catch(() => {});
  } finally {
    busy.value = false;
  }
}
async function sign(out = false) {
  await run(async () => {
    await api(
      out ? "logout" : "login",
      out ? {} : { login: login.value, password: password.value },
    );
    password.value = "";
    me.value = null;
    reset();
    pass.value = "";
    await sync();
  });
}
onMounted(() => {
  nav();
  window.addEventListener("hashchange", nav);
  run(sync);
  timer = setInterval(() => {
    if (!busy.value && !document.hidden)
      sync().catch(() => {
        error.value = "连接中断，请刷新";
      });
  }, 6000);
});
onUnmounted(() => {
  clearInterval(timer);
  window.removeEventListener("hashchange", nav);
});

async function submit() {
  await run(async () => {
    const counter = route.value === "counter";
    s.value = await api("change", {
      ...draft.value,
      quantities: selected.value.extras.map(
        (_, i) => draft.value.quantities[i] || 0,
      ),
      eventId: selected.value.id,
      eventVersion: selected.value.version,

      op: counter ? "counter" : "apply",
      siteVersion: s.value.site.version,
    });
    reset();
    location.hash = counter ? "desk" : "mine";
  });
}
async function show(action, t = {}) {
  error.value = msg.value = "";
  op.value = action;
  current.value = t;
  f.value = {
    op: action,
    stars: 5,
    note: "",
    id: t.id,
    version: t.version,
    reason: "",
    phone: t.phone || "",

    siteVersion: s.value.site.version,
    checked: t.source === "现场",
  };
  if (action === "enter") f.value.pass = pass.value;
  await nextTick();
  dialog.value.showModal();
}
function verify() {
  return run(async () => {
    const data = await api("change", { op: "verify", pass: pass.value });
    s.value = data;
    await show(
      "enter",
      data.entries.find((v) => v.code === data.match),
    );
  });
}
async function scan(e) {
  const file = e.target.files[0];
  e.target.value = "";
  if (!file) return;
  pass.value = "";
  try {
    const pic = await createImageBitmap(file);
    const canvas = document.createElement("canvas"),
      ratio = Math.min(1, 1600 / Math.max(pic.width, pic.height));
    canvas.width = pic.width * ratio;
    canvas.height = pic.height * ratio;
    const ctx = canvas.getContext("2d");
    ctx.drawImage(pic, 0, 0, canvas.width, canvas.height);
    pic.close();
    const result = jsQR(
      ctx.getImageData(0, 0, canvas.width, canvas.height).data,
      canvas.width,
      canvas.height,
    );
    if (!/^[A-F0-9]{12}$/.test(result?.data)) throw Error();
    pass.value = result.data;
  } catch {
    error.value = "未识别预订码，请重新拍摄或手动输入";
    return;
  }
  await verify();
}
async function save() {
  await run(async () => {
    const data = { ...f.value };
    s.value = await api("change", data);
    dialog.value.close();
    filter.value = query.value = pass.value = "";
    msg.value = {
      approve: "已通过",
      enter: "已登记到店",
      leave: "已登记离店",
      block: "已限制预订",
      unblock: "已解除限制",
      reject: "已驳回",
      revoke: "已撤销订单",
      cancel: "已取消预订",
      rate: "已评价",
      settle: "定金已登记",
      refund: "已登记退定金",
    }[data.op];
  });
}
const navigationOpen = ref(false);
</script>
<template>
  <header @keydown.esc="navigationOpen = false" @click="navigationOpen = false">
    <div class="wrap row">
      <button
        class="menu-toggle"
        aria-controls="product-menu"
        aria-label="导航菜单"
        :aria-expanded="navigationOpen"
        @click.stop="navigationOpen = !navigationOpen"
      >
        <i class="next-icon next-icon-menu next-medium" aria-hidden="true"></i>
      </button>
      <a href="#apply" class="brand row"
        ><img :src="'/brand/logo.jpg'" alt="" />知华科技</a
      ><b>餐厅预订</b>
      <nav id="product-menu" class="row" :class="{ open: navigationOpen }">
        <a
          v-for="(label, k) in {
            apply: '在线预订',
            mine: '我的预订',
            desk: '接待工作台',
          }"
          :key="k"
          :href="'#' + k"
          :class="{ chosen: route === k }"
          >{{ label }}</a
        >
        <a
          v-if="s?.admin"
          href="#manage"
          :class="{ chosen: route === 'manage' }"
          >餐段管理</a
        ><a
          v-if="s?.admin"
          href="#blocks"
          :class="{ chosen: route === 'blocks' }"
          >限制名单</a
        >
        <a v-if="me?.menus.length" href="/admin.html">运营管理</a
        ><button v-if="s?.signedIn" class="link" @click="sign(true)">
          退出
        </button>
      </nav>
    </div>
    <div v-if="navigationOpen" class="menu-shade"></div>
  </header>
  <main class="wrap">
    <div
      v-if="
        error &&
        !dialog?.open &&
        (!selected || !['apply', 'counter'].includes(route))
      "
      role="alert"
    >
      {{ error }} <button class="link" @click="run(sync)">刷新</button>
    </div>
    <p v-if="msg" role="status">{{ msg }}</p>
    <template v-if="s">
      <form
        v-if="staff && !s.signedIn"
        class="sign stack"
        @submit.prevent="sign()"
      >
        <h1>员工登录</h1>
        <label
          >账号<input
            v-model.trim="login"
            autocomplete="username"
            required /></label
        ><label
          >密码<input
            v-model="password"
            type="password"
            autocomplete="current-password"
            required
        /></label>
        <button class="primary" :disabled="busy">登录</button>
      </form>
      <p
        v-else-if="
          staff &&
          ((!s.review && !s.gate) ||
            (['blocks', 'manage'].includes(route) && !s.admin) ||
            (route === 'counter' && !s.gate))
        "
      >
        暂无此操作权限
        <a v-if="me?.menus.length" href="/admin.html">运营管理</a>
      </p>

      <Organizer
        v-else-if="route === 'manage'"
        :s="s"
        :busy="busy"
        :message="msg"
        @change="manage"
      />
      <section
        v-else-if="['apply', 'counter'].includes(route) && !selected"
        class="stack"
      >
        <div class="row between">
          <div>
            <h1>{{ staff ? "前台代订" : s.site.name }}</h1>
            <p class="muted">{{ s.site.address }}　{{ s.site.phone }}</p>
          </div>
          <div class="row">
            <input
              type="date"
              aria-label="用餐日期"
              v-model="diningDay"
            /><button v-if="diningDay" class="link" @click="diningDay = ''">
              全部日期</button
            ><input
              type="search"
              v-model="query"
              placeholder="搜索餐段或餐区"
              aria-label="搜索餐段"
            /><select aria-label="接待组" v-model="category">
              <option value="">全部接待组</option>
              <option v-for="(v, k) in s.site.services" :key="k" :value="k">
                {{ v }}
              </option>
            </select>
          </div>
        </div>
        <div class="panel program">
          <a
            v-for="e in catalog"
            :key="e.id"
            :href="'#' + route + '/' + e.id"
            class="session"
          >
            <div class="calendar">
              <span>{{ when(e.start).slice(5, 7) }} 月</span
              ><b>{{ when(e.start).slice(8, 10) }}</b
              ><small
                >周{{
                  "日一二三四五六"[new Date(e.start + 28800000).getUTCDay()]
                }}</small
              >
            </div>
            <div>
              <small>{{ s.site.services[e.service] }}　·　{{ e.id }}</small>
              <h2>{{ e.title }}</h2>
              <p>{{ range(e) }}　{{ e.venue }}</p>
              <small>{{ e.intro }}</small>
            </div>
            <div class="capacity">
              <b>{{ availability(e) }}</b
              ><progress
                :value="e.capacity - e.left"
                :max="e.capacity"
                aria-label="非空包间"
              ></progress
              ><small
                >{{ e.price ? money(e.price) + " / 人" : "到店点餐" }} · 共
                {{ e.capacity }} 间</small
              >
            </div>
            <span class="go"
              >{{ e.active && e.left ? "选择包间" : "餐段详情" }} ›</span
            ></a
          >
          <p v-if="!catalog.length" class="empty">
            暂无符合条件的餐段 <a v-if="s.admin" href="#manage">发布餐段</a>
          </p>
        </div>
      </section>
      <section v-else-if="['apply', 'counter'].includes(route)" class="booking">
        <aside>
          <div class="agenda">
            <small
              >{{ selected.id }}　{{ s.site.services[selected.service] }}</small
            >
            <h1>{{ selected.title }}</h1>
            <p>
              {{ when(selected.start).slice(0, 10) }}　{{ range(selected) }}
            </p>
            <p>{{ selected.venue }}</p>
          </div>
          <details class="mobileInfo">
            <summary>餐段说明与预订须知</summary>
            <p>{{ selected.intro }}</p>
            <p>
              预订时间　{{ when(selected.open) }} 至
              {{ when(selected.close) }}（北京时间）
            </p>
            <p>{{ s.site.hosts[selected.service] }}　{{ s.site.phone }}</p>
            <p>{{ s.site.notice }}</p>
          </details>
          <div class="aside-info">
            <b>{{ selected.intro }}</b>
            <p>预订时间（北京时间）</p>
            {{ when(selected.open) }} 至 {{ when(selected.close) }}
            <p>
              联系人　{{ s.site.hosts[selected.service] }} {{ s.site.phone }}
            </p>
            <p>{{ s.site.notice }}</p>
          </div>
        </aside>
        <form class="application stack" @submit.prevent="submit">
          <div class="row between">
            <h1>{{ staff ? "前台代订" : "选择包间" }}</h1>
            <a :href="'#' + route">返回列表</a>
          </div>
          <div class="row between">
            <label class="diner"
              >用餐人数
              <input
                required
                type="number"
                min="1"
                max="1000"
                v-model.number="draft.size"
              />
              人</label
            >
            <span
              >{{ availability(selected) }} · 每单限
              {{ selected.limit }} 间</span
            >
          </div>
          <RoomMap
            :show="selected"
            :size="Number(draft.size)"
            v-model="draft.roomIds"
          />
          <template v-if="selected.active && selected.left">
            <div class="row between">
              <b
                >{{ ["工作日", "周末", "节假日"][selected.rate] }} ·
                {{
                  selected.price ? money(selected.price) + " / 人" : "到店点餐"
                }}</b
              ><span
                >{{ selected.mode === "auto" ? "自动确认" : "需审核" }} ·
                {{
                  selected.deposit
                    ? "定金 " + money(selected.deposit)
                    : "免定金"
                }}</span
              >
            </div>
            <div v-if="selected.extras.length" class="pair">
              <label class="add-item" v-for="(x, i) in selected.extras" :key="i"
                ><span
                  >{{ x.name }} <small>{{ money(x.price) }}</small></span
                ><input
                  type="number"
                  min="0"
                  max="99"
                  placeholder="0"
                  :aria-label="x.name + '数量'"
                  v-model.number="draft.quantities[i]"
              /></label>
            </div>
            <div class="row between subtotal" v-if="total">
              <span>预计费用</span
              ><b class="blue" aria-live="polite">{{ money(total) }}</b>
            </div>
            <h2>预订人信息</h2>
            <div class="pair">
              <label
                >姓名<input
                  v-model.trim="draft.name"
                  required
                  maxlength="20"
                  autocomplete="name"
                  placeholder="预订人姓名"
              /></label>
              <label
                >手机号<input
                  v-model.trim="draft.phone"
                  type="tel"
                  required
                  pattern="1[3-9][0-9]{9}"
                  autocomplete="tel"
                  placeholder="11 位手机号"
              /></label>
              <label v-if="s.site.companyRequired"
                >单位<input
                  v-model.trim="draft.company"
                  required
                  maxlength="50"
              /></label>
            </div>
            <label
              >用餐备注<input
                placeholder="口味、忌口或布置要求（选填）"
                maxlength="100"
                v-model.trim="draft.remark" /></label
            ><label v-if="!staff" class="consent"
              ><input
                v-model="draft.agree"
                type="checkbox"
                required
              />同意将姓名和手机号用于预订与到店核销</label
            >
            <div class="row between">
              <span
                >预计费用　<strong>{{
                  total ? money(total) : "到店结算"
                }}</strong></span
              >
              <button
                class="primary"
                :disabled="
                  busy ||
                  !draft.roomIds.length ||
                  conflict ||
                  draft.size > places ||
                  draft.size < draft.roomIds.length
                "
              >
                {{ staff ? "确认代订" : "确认预订" }}
              </button>
            </div>
            <p v-if="selected.deposit" class="muted">
              确认后 {{ selected.hold }} 分钟内线下付定金，最迟至餐段结束
            </p>
          </template>
          <p v-if="error" role="alert">{{ error }}</p>
        </form>
      </section>
      <section v-else-if="route === 'blocks'" class="panel stack">
        <div class="row between">
          <h1>限制名单</h1>
          <button class="primary" @click="show('block')">添加限制</button>
        </div>
        <div v-for="x in s.blocks" :key="x.id" class="row record">
          <b>{{ x.phone }}</b
          ><span>{{ x.reason }}</span
          ><span>{{ when(x.at) }} · {{ x.operator }}</span
          ><button @click="show('unblock', x)">解除限制</button>
        </div>
        <p v-if="!s.blocks.length" class="empty">暂无限制记录</p>
      </section>

      <template v-else>
        <div class="row between heading">
          <h1>{{ staff ? "接待工作台" : "我的预订" }}</h1>
          <div class="row">
            <button class="link" :disabled="busy" @click="run(sync)">
              刷新</button
            ><a v-if="staff && s.gate" class="primary" href="#counter"
              >前台代订</a
            ><a v-else-if="!staff" href="#apply">选择包间</a>
          </div>
        </div>
        <form v-if="staff && s.gate" class="check row" @submit.prevent="verify">
          <div>
            <b>到店核销</b><small>全部在店 {{ present }} 人</small>
          </div>
          <input
            v-model.trim="pass"
            aria-label="预订码"
            autocomplete="off"
            placeholder="扫描或输入 12 位预订码"
            required
            maxlength="12"
          />
          <button class="primary" :disabled="busy">核验</button>
          <label class="file"
            >拍照识码<input
              type="file"
              accept="image/*"
              capture="environment"
              @change="scan"
          /></label>
        </form>
        <div v-if="staff" class="tools row">
          <input
            v-model="query"
            type="search"
            aria-label="搜索预订人"
            placeholder="姓名、手机、餐段、包间或订单号"
          /><input
            v-model="dayFilter"
            type="date"
            aria-label="餐段日期"
          /><select aria-label="按餐段筛选" v-model="eventFilter">
            <option value="">全部餐段</option>
            <option v-for="e in s.events" :key="e.id" :value="e.id">
              {{ e.id }} · {{ e.title }}
            </option></select
          ><button
            class="link"
            @click="query = eventFilter = dayFilter = filter = ''"
          >
            重置
          </button>
        </div>
        <div v-if="staff" class="tabs row">
          <button
            v-for="(v, k) in { '': '全部', ...phases }"
            :key="k"
            :class="{ chosen: k === filter }"
            @click="filter = k"
          >
            {{ v }} {{ rows.filter((t) => !k || t.status === k).length }}
          </button>
        </div>
        <div :class="staff ? 'records' : 'passes'">
          <article
            v-for="t in list"
            :key="t.id"
            :data-code="t.code"
            :class="staff ? 'record' : 'ticket'"
          >
            <div class="top row">
              <b>{{ t.code }}</b
              ><span :class="['state', t.status]">{{ phases[t.status] }}</span
              ><span v-if="staff" class="muted">{{ t.source }}</span>
            </div>
            <p v-if="t.status === 'held'" class="warn">
              请在 {{ when(t.until) }} 前线下付定金
            </p>
            <div v-if="!staff && t.pass" class="qr">
              <QrcodeVue :value="t.pass" :size="172" level="M" :margin="4" />
              <strong>{{ t.pass }}</strong>
              <p>{{ t.venue }}</p>
              <small>{{ s.site.notice }}</small>
            </div>
            <div class="details">
              <div>
                <h2>
                  {{ t.name }} <span>{{ t.size }} 人</span>
                </h2>
                <p>
                  {{ staff ? t.phone : mask(t.phone) }}
                </p>
                <p v-if="t.due" class="fee">{{ cost(t) }}</p>
                <p class="roomnames">{{ roomNames(t) }}</p>
              </div>
              <div>
                <b>{{ t.day }}　{{ range(t) }}</b>
                <p>{{ t.eventId }} · {{ t.title }}</p>
                <p>{{ t.venue }}</p>
                <p v-if="t.quote">预计 {{ money(t.quote) }}</p>
                <p v-for="x in t.items" :key="x.name">
                  {{ x.name }} × {{ x.qty }}
                </p>
                <p v-if="t.remark">备注　{{ t.remark }}</p>
                <p v-if="t.rating" class="blue">
                  {{ t.rating.stars }} 分　{{ t.rating.note }}
                </p>
                <p v-if="staff && t.source === '现场'">
                  代订　{{ t.createdBy }}
                </p>
                <p v-if="t.company">单位　{{ t.company }}</p>
              </div>
              <div v-if="t.reviewed || t.arrived || t.reason" class="times">
                <p v-if="t.reviewed">
                  审核 {{ when(t.reviewed).slice(5) }} {{ t.approver }}
                </p>
                <p v-if="t.arrived">
                  到店 {{ when(t.arrived).slice(5) }} {{ t.entryBy }}
                </p>
                <p v-if="t.departed">
                  离店 {{ when(t.departed).slice(5) }} {{ t.exitBy }}
                </p>
                <p v-if="t.reason" class="warn">{{ t.reason }}</p>
                <p v-if="t.status === 'inside' && s.now >= t.end" class="warn">
                  超时在店
                </p>
              </div>
              <div v-if="staff" class="row controls">
                <button
                  class="link"
                  v-if="t.status === 'approved'"
                  @click="invite(t)"
                >
                  用餐邀请</button
                ><button
                  v-if="s.admin && t.status === 'held'"
                  @click="show('settle', t)"
                >
                  登记定金
                </button>
                <button
                  v-if="
                    s.admin &&
                    t.net &&
                    ['expired', 'cancelled', 'revoked'].includes(t.status)
                  "
                  @click="show('refund', t)"
                >
                  退定金登记
                </button>
                <template v-if="t.reviewable && t.status === 'pending'"
                  ><button class="primary" @click="show('approve', t)">
                    通过</button
                  ><button @click="show('reject', t)">驳回</button></template
                >
                <button
                  v-if="t.reviewable && ['held', 'approved'].includes(t.status)"
                  @click="show('revoke', t)"
                >
                  撤销订单
                </button>
                <button
                  v-if="
                    s.gate && t.status === 'approved' && t.source === '现场'
                  "
                  class="primary"
                  :disabled="t.start - 1800000 > s.now"
                  @click="show('enter', t)"
                >
                  核对到店
                </button>
                <button
                  v-if="s.gate && t.status === 'inside'"
                  class="primary"
                  @click="show('leave', t)"
                >
                  登记离店
                </button>
              </div>
            </div>
            <button
              class="link"
              v-if="!staff && t.status === 'departed' && !t.rating"
              @click="show('rate', t)"
            >
              用餐评价
            </button>
            <div
              v-if="
                !staff && ['held', 'pending', 'approved'].includes(t.status)
              "
              class="row bottom"
            >
              <button
                class="link"
                v-if="t.status === 'approved'"
                @click="invite(t)"
              >
                用餐邀请</button
              ><button class="link" @click="show('cancel', t)">取消预订</button>
            </div>
          </article>
        </div>
        <p v-if="!list.length" class="empty">
          {{ staff ? "暂无符合条件的预订人" : "暂无预订" }}
          <a v-if="!staff" href="#apply">在线预订</a>
        </p></template
      >
    </template>
  </main>
  <dialog ref="invitation" aria-label="用餐邀请" @close="card = null">
    <div v-if="card" class="stack">
      <div class="row between">
        <h2>用餐邀请</h2>
        <button class="link" @click="invitation.close()">关闭</button>
      </div>
      <div class="invite-card">
        <p>{{ card.restaurant }}</p>
        <h1>{{ card.title }}</h1>
        <p>{{ card.period }}</p>
        <b>{{ card.venue }} · {{ card.rooms }}</b>
        <p>{{ card.address }}</p>
      </div>
      <div class="row between">
        <small role="status">{{ copied }}</small
        ><button class="primary" @click="shareText">复制邀请</button>
      </div>
    </div>
  </dialog>
  <dialog
    ref="dialog"
    aria-labelledby="action-title"
    @close="
      error = '';
      current = null;
      f = {};
      pass = '';
    "
  >
    <form v-if="current && s" class="stack" @submit.prevent="save">
      <div class="row between">
        <h2 id="action-title">
          {{
            op === "enter"
              ? current.source === "现场"
                ? "核对预订人"
                : "预订码有效"
              : actions[op]
          }}
        </h2>
        <button type="button" class="link" @click="dialog.close()">关闭</button>
      </div>
      <div v-if="current.code" class="summary">
        <h2>{{ current.name }} · {{ current.size }} 人</h2>
        <p>
          {{ current.code }}　{{ staff ? current.phone : mask(current.phone) }}
        </p>
        <p>{{ current.day }}　{{ range(current) }}</p>
        <p>{{ current.title }} · {{ current.venue }}</p>
        <p v-if="current.company">{{ current.company }}</p>
        <p class="roomnames">{{ roomNames(current) }}</p>
        <p v-if="current.remark">{{ current.remark }}</p>
        <p v-if="current.quote">预计 {{ money(current.quote) }}</p>
        <p v-if="current.due">{{ cost(current) }}</p>
      </div>
      <p v-if="['settle', 'refund'].includes(op)" class="warn">
        请确认已在线下完成{{
          op === "settle" ? "收定金" : "退定金"
        }}，系统仅记录金额
      </p>
      <p v-if="op === 'enter' && current.due !== current.net" class="warn">
        请先由管理员登记定金
      </p>
      <template v-if="op === 'rate'"
        ><label
          >评分<select v-model.number="f.stars">
            <option v-for="n in [5, 4, 3, 2, 1]" :value="n" :key="n">
              {{ n }} 分
            </option>
          </select></label
        ><label
          >用餐感受<input
            maxlength="120"
            v-model.trim="f.note" /></label></template
      ><template v-if="op === 'block'"
        ><label
          >限制手机号<input
            v-model.trim="f.phone"
            required
            pattern="1[3-9][0-9]{9}"
        /></label>
        <p class="warn">
          未到店的有效订单将被撤销，已收定金订单请另行退定金
        </p></template
      >
      <p v-if="op === 'unblock'">{{ current.phone }}　{{ current.reason }}</p>
      <label v-if="['reject', 'revoke', 'block'].includes(op)"
        >{{ op === "block" ? "内部原因" : "告知预订人的原因"
        }}<input v-model.trim="f.reason" maxlength="80" required
      /></label>
      <p v-if="error" role="alert">{{ error }}</p>
      <button
        class="primary"
        :disabled="busy || (op === 'enter' && current.due !== current.net)"
      >
        {{ op === "enter" ? "确认到店" : "确认" + actions[op] }}
      </button>
    </form>
  </dialog>
</template>
