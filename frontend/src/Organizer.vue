<!-- 知华科技（上海如静知华信息科技有限公司） · https://www.zhuatech.cn/ · 商业授权微信 zhuatech / zhuatech2 -->
<script setup>
import RoomMap from "./RoomMap.vue";
import QrcodeVue from "qrcode.vue";
const invite = ref(null),
  target = ref("");
function share(e) {
  target.value = location.origin + location.pathname + "#apply/" + e.id;
  invite.value.showModal();
}
import { ref, watch } from "vue";
const props = defineProps({
  s: { type: Object, required: true },
  busy: Boolean,
  message: { type: String, default: "" },
});
const emit = defineEmits(["change"]);
const draft = ref(null),
  plan = ref(null),
  reserved = ref([]);
function editRooms(e) {
  plan.value = { id: e.id, version: e.version };
  reserved.value = e.reserved.slice();
}
const fmt = (n) => new Date(n + 28800000).toISOString().slice(0, 16);
const stamp = (v) => Date.parse(v + "+08:00");
function create(e) {
  const now = props.s.now;
  draft.value = {
    title: e?.title || "",
    intro: e?.intro || "",
    venue: e?.venue || "二楼包间",
    rooms: e
      ? e.rooms.map((r) => ({ ...r }))
      : [
          ["听雨", 4],
          ["临江", 6],
          ["观澜", 6],
          ["竹影", 8],
          ["松风", 8],
          ["月白", 10],
          ["桂香", 12],
          ["映雪", 12],
          ["云水厅", 20],
        ].map(([name, places]) => ({ name, places })),
    prices: e ? e.prices.map((n) => n / 100) : [168, 198, 218],
    holiday: false,
    internal: e?.internal || false,
    extras: e
      ? e.extras.map((x) => ({ ...x, price: x.price / 100 }))
      : [
          { name: "茶歇拼盘", price: 88 },
          { name: "鲜花布置", price: 260 },
        ],
    deposit: e ? e.deposit / 100 : 200,
    hold: e?.hold || 30,
    service: e?.service || "A",
    mode: e?.mode || "auto",
    open: fmt(now),
    close: fmt(now + 86400000),
    start: fmt(now + 86400000),
    end: fmt(now + 93600000),

    limit: e?.limit || 2,
  };
}
function publish() {
  const data = {
    ...draft.value,
    op: "publish",
    prices: draft.value.prices.map((n) => Math.round(n * 100)),
    deposit: Math.round(draft.value.deposit * 100),
    extras: draft.value.extras.map((x) => ({
      ...x,
      price: Math.round(x.price * 100),
    })),
  };
  for (const k of ["open", "close", "start", "end"]) data[k] = stamp(data[k]);
  emit("change", data);
}
watch(
  () => props.message,
  (v) => {
    if (v === "留房已更新") plan.value = null;
    if (v === "餐段已发布") draft.value = null;
  },
);
</script>
<template>
  <form v-if="draft" class="panel stack editor" @submit.prevent="publish">
    <div class="row between">
      <h1>发布餐段</h1>
      <button type="button" class="link" @click="draft = null">返回管理</button>
    </div>
    <div class="pair">
      <label
        >餐段名称<input required v-model.trim="draft.title" maxlength="48"
      /></label>
      <label
        >餐区<input required v-model.trim="draft.venue" maxlength="60"
      /></label>
      <label
        >接待组<select v-model="draft.service">
          <option v-for="(v, k) in s.site.services" :key="k" :value="k">
            {{ v }}
          </option>
        </select></label
      >
      <label
        >审核方式<select v-model="draft.mode">
          <option value="team">接待组审核</option>
          <option value="auto">自动确认</option>
          <option value="admin">管理员审核</option>
        </select></label
      >
    </div>
    <label
      >餐段说明<input required maxlength="240" v-model.trim="draft.intro"
    /></label>
    <h2>用餐与预订时间（北京时间）</h2>
    <div class="pair">
      <label
        v-for="(v, k) in {
          open: '开放预订',
          close: '截止预订',
          start: '餐段开始',
          end: '餐段结束',
        }"
        :key="k"
        >{{ v }}<input required type="datetime-local" v-model="draft[k]"
      /></label>
    </div>
    <div class="row">
      <label
        ><input type="checkbox" v-model="draft.internal" />仅限前台代订</label
      ><label
        ><input type="checkbox" v-model="draft.holiday" />按节假日计价</label
      >
    </div>
    <h2>餐标与定金</h2>
    <div class="pair">
      <label v-for="(label, i) in ['工作日', '周末', '节假日']" :key="i"
        >{{ label }}（元/人）<input
          type="number"
          min="0"
          max="9999.99"
          step=".01"
          v-model.number="draft.prices[i]"
          required
      /></label>
      <label
        >每单定金（元）<input
          type="number"
          min="0"
          max="999999.99"
          step=".01"
          v-model.number="draft.deposit"
          required
      /></label>
      <label
        >待付保留（分钟）<input
          type="number"
          min="1"
          max="180"
          v-model.number="draft.hold"
          required
      /></label>
      <label
        >每单最多预订（间）<input
          type="number"
          min="1"
          :max="Math.min(6, draft.rooms.length)"
          v-model.number="draft.limit"
          required
      /></label>
    </div>
    <div class="row between">
      <h2>包间与容量 · {{ draft.rooms.length }} 间</h2>
      <button
        type="button"
        @click="draft.rooms.push({ name: '', places: 8 })"
        :disabled="draft.rooms.length >= 48"
      >
        添加包间
      </button>
    </div>
    <div class="pair">
      <div v-for="(r, i) in draft.rooms" :key="i" class="config-row">
        <input
          required
          maxlength="18"
          :aria-label="'包间名称' + (i + 1)"
          placeholder="包间名称"
          v-model.trim="r.name"
        />
        <input
          type="number"
          :aria-label="'容量' + (i + 1)"
          min="1"
          max="500"
          v-model.number="r.places"
          required
        /><span>位</span>
        <button
          type="button"
          class="link"
          :disabled="draft.rooms.length <= 1"
          @click="
            draft.rooms.splice(i, 1);
            draft.limit = Math.min(draft.limit, draft.rooms.length);
          "
        >
          移除
        </button>
      </div>
    </div>
    <div class="row between">
      <h2>加订菜品与服务</h2>
      <button
        type="button"
        @click="draft.extras.push({ name: '', price: 0 })"
        :disabled="draft.extras.length >= 12"
      >
        添加项目
      </button>
    </div>
    <div class="pair">
      <div v-for="(x, i) in draft.extras" :key="i" class="config-row">
        <input
          required
          maxlength="24"
          :aria-label="'项目名称' + (i + 1)"
          placeholder="项目名称"
          v-model.trim="x.name"
        />
        <input
          type="number"
          :aria-label="'单价' + (i + 1)"
          min="0"
          max="99999.99"
          step=".01"
          v-model.number="x.price"
          required
        /><span>元</span>
        <button type="button" class="link" @click="draft.extras.splice(i, 1)">
          移除
        </button>
      </div>
    </div>
    <div class="row between">
      <span class="muted"
        >共 {{ draft.rooms.reduce((a, x) => a + Number(x.places), 0) }} 位</span
      ><button class="primary" :disabled="busy">确认发布</button>
    </div>
  </form>
  <section v-else class="stack">
    <div class="row between">
      <h1>餐段管理</h1>
      <button class="primary" @click="create()">新建餐段</button>
    </div>
    <article class="panel stack" v-for="e in s.events" :key="e.id">
      <div class="row between">
        <h2>{{ e.id }}　{{ e.title }}</h2>
        <a :href="(e.internal ? '#counter/' : '#apply/') + e.id"
          >{{ e.internal ? "仅前台代订" : "预订页" }} ›</a
        >
      </div>
      <p>
        {{ fmt(e.start).replace("T", " ") }} 至
        {{ fmt(e.end).replace("T", " ") }}　{{ e.venue }}　{{
          ["工作日", "周末", "节假日"][e.rate]
        }}
        ¥{{ (e.price / 100).toFixed(2) }} / 人　定金 ¥{{
          (e.deposit / 100).toFixed(2)
        }}
        / 单
      </p>
      <div class="row">
        <b>余房 {{ e.left }} / {{ e.capacity }} 间</b
        ><span>保留 {{ e.reserved.length }} 间</span
        ><span>到店 {{ e.checked }} 人</span
        ><span>{{
          e.close <= s.now
            ? "已截止"
            : e.paused
              ? "已暂停"
              : e.active
                ? "预订中"
                : "未开放"
        }}</span>
      </div>
      <div class="row">
        <button v-if="!e.internal" @click="share(e)">预订二维码</button
        ><button @click="create(e)">复制新建</button>
        <template v-if="e.close > s.now">
          <button
            :disabled="busy"
            @click="
              emit('change', { op: 'toggle', id: e.id, version: e.version })
            "
          >
            {{ e.paused ? "恢复预订" : "暂停预订" }}
          </button>
          <button @click="editRooms(e)">设置留房</button></template
        >
      </div>
      <div v-if="plan?.id === e.id" class="stack">
        <RoomMap :show="e" v-model="reserved" manage />
        <div class="row">
          <button
            :disabled="
              busy ||
              plan.version !== e.version ||
              reserved.some((n) => e.occupied.includes(n))
            "
            class="primary"
            @click="emit('change', { ...plan, op: 'reserve', reserved })"
          >
            保存留房</button
          ><button @click="plan = null">取消</button>
          <span v-if="plan.version !== e.version"
            >餐段设置已变化，请重新打开</span
          >
        </div>
      </div>
    </article>
    <p v-if="!s.events.length" class="empty">尚未发布餐段</p>
    <dialog ref="invite" aria-label="预订二维码">
      <div class="stack">
        <div class="row between">
          <h2>预订二维码</h2>
          <button class="link" @click="invite.close()">关闭</button>
        </div>
        <div class="qr">
          <QrcodeVue :value="target" :size="216" level="M" :margin="4" /><a
            :href="target"
            >{{ target }}</a
          >
        </div>
      </div>
    </dialog>
  </section>
</template>

<style scoped>
.config-row {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(60px, 30%) auto auto;
  gap: 8px;
  align-items: center;
}
.config-row input {
  min-width: 0;
  width: 100%;
  padding-inline: 8px;
}
@media (max-width: 760px) {
  .editor .pair {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
