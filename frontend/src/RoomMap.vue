<!-- 知华科技（上海如静知华信息科技有限公司） · https://www.zhuatech.cn/ · 商业授权微信 zhuatech / zhuatech2 -->
<script setup>
import { computed } from "vue";
const props = defineProps({
  show: { type: Object, required: true },
  modelValue: { type: Array, required: true },
  manage: Boolean,
  size: { type: Number, default: 0 },
});
const emit = defineEmits(["update:modelValue"]);
const locked = computed(
  () =>
    new Set([
      ...props.show.occupied,
      ...(props.manage ? [] : props.show.reserved),
    ]),
);
const conflict = computed(() =>
  props.modelValue.some((n) => locked.value.has(n)),
);
const places = computed(() =>
  props.modelValue.reduce((n, id) => n + props.show.rooms[id - 1].places, 0),
);
function pick(id) {
  const list = props.modelValue;
  if (list.includes(id))
    emit(
      "update:modelValue",
      list.filter((n) => n !== id),
    );
  else if (props.manage || list.length < props.show.limit)
    emit(
      "update:modelValue",
      [...list, id].sort((a, b) => a - b),
    );
}
// For equal room counts prefer the smallest adequate capacity, then the first listed rooms.
const match = computed(() => {
  if (
    props.manage ||
    !props.show.active ||
    !Number.isInteger(props.size) ||
    props.size < 1 ||
    props.size > 1000
  )
    return [];
  const plan = Array.from({ length: props.show.limit + 1 }, () => new Map());
  plan[0].set(0, []);
  props.show.rooms.forEach((r, i) => {
    if (locked.value.has(i + 1)) return;
    for (let k = props.show.limit; k > 0; k--)
      for (const [n, ids] of plan[k - 1]) {
        if (n < props.size && !plan[k].has(n + r.places))
          plan[k].set(n + r.places, [...ids, i + 1]);
      }
  });
  for (const group of plan) {
    const best = Math.min(...[...group.keys()].filter((n) => n >= props.size));
    if (group.has(best)) return group.get(best);
  }
  return [];
});
</script>
<template>
  <div class="inventory">
    <div v-if="!manage && show.active && show.left" class="suggest">
      <span v-if="!size">请填写人数</span>
      <template v-else-if="match.length"
        ><span
          >推荐
          <b>{{ match.map((id) => show.rooms[id - 1].name).join("、") }}</b> ·
          {{ match.reduce((n, id) => n + show.rooms[id - 1].places, 0) }}
          位</span
        >
        <button
          type="button"
          class="link"
          @click="emit('update:modelValue', match.slice())"
        >
          选用推荐
        </button></template
      >
      <span v-else class="warn">余房无法容纳，请更换餐段</span>
    </div>
    <div class="rooms">
      <button
        v-for="(room, i) in show.rooms"
        :key="i"
        type="button"
        :aria-label="room.name + ' · ' + room.places + '位'"
        :aria-pressed="modelValue.includes(i + 1)"
        :class="{
          picked: modelValue.includes(i + 1),
          taken: locked.has(i + 1),
        }"
        :disabled="
          !modelValue.includes(i + 1) &&
          (locked.has(i + 1) ||
            (!manage && (!show.active || modelValue.length >= show.limit)))
        "
        @click="pick(i + 1)"
      >
        <svg viewBox="0 0 52 52" aria-hidden="true">
          <circle
            cx="26"
            cy="26"
            r="16"
            fill="none"
            stroke="currentColor"
            stroke-width="1.6"
          />
          <path
            v-for="n in Math.min(room.places, 10)"
            :key="n"
            d="M22 5 Q26 3 30 5"
            fill="none"
            stroke="currentColor"
            stroke-width="3.5"
            stroke-linecap="round"
            :transform="
              'rotate(' + (360 * n) / Math.min(room.places, 10) + ' 26 26)'
            "
          />
          <text
            x="26"
            y="31"
            text-anchor="middle"
            fill="currentColor"
            font-size="14"
          >
            {{ room.places }}
          </text>
        </svg>
        <span
          ><b>{{ room.name }}</b
          ><small>{{
            locked.has(i + 1)
              ? show.reserved.includes(i + 1)
                ? "已留房"
                : "已预订"
              : modelValue.includes(i + 1)
                ? manage
                  ? "留房"
                  : "已选"
                : room.places + " 位"
          }}</small></span
        >
      </button>
    </div>
    <div class="summary" aria-live="polite">
      <b
        >{{ manage ? "留房" : "已选" }} {{ modelValue.length }} 间 ·
        {{ places }} 位</b
      ><button
        v-if="modelValue.length"
        type="button"
        class="link"
        @click="emit('update:modelValue', [])"
      >
        清空
      </button>
    </div>
    <p class="warn" v-if="conflict">房态已变化，请取消冲突的包间</p>
    <p class="warn" v-else-if="!manage && modelValue.length && size > places">
      还差 {{ size - places }} 个餐位
    </p>
    <p class="warn" v-else-if="!manage && modelValue.length > size">
      每间至少安排 1 人
    </p>
  </div>
</template>
<style scoped>
.inventory {
  display: grid;
  gap: 12px;
  min-width: 0;
}
.rooms {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 12px;
}
.inventory .rooms button {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 12px;
  height: auto;
  min-width: 0;
  white-space: normal;
  text-align: left;
  justify-content: flex-start;
  color: #163652;
  border: 1px solid #c4d4e3;
  border-radius: 8px;
  background: white;
  line-height: 1.5;
}
.rooms svg {
  width: 48px;
  flex: none;
  color: #4379a9;
}
.rooms b,
.rooms small {
  display: block;
  overflow-wrap: anywhere;
}
.rooms small {
  font-size: 13px;
  color: #486179;
}
.rooms b {
  font-size: 15px;
  font-weight: 500;
}
.inventory .rooms button.taken {
  background: #f3f5f7;
  border-color: #e0e6eb;
  opacity: 1;
  color: #627384;
}
.taken svg,
.taken small {
  color: #687989;
}
.inventory .rooms button.picked {
  background: #0064c7;
  border-color: #0064c7;
  color: white;
}
.picked small,
.picked svg {
  color: white;
}
.inventory .rooms button.picked.taken {
  background: #984716;
}
.suggest,
.summary {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 8px;
  line-height: 1.6;
}
.suggest {
  padding: 4px 12px;
  min-height: 44px;
  background: #edf5ff;
  color: #164d80;
  border-radius: 4px;
}
.summary {
  min-height: 32px;
}
@media (hover: hover) {
  .inventory .rooms button:enabled:hover {
    outline: 2px solid #1473c7;
    outline-offset: 1px;
  }
}
@media (max-width: 620px) {
  .rooms {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 8px;
  }
  .inventory .rooms button {
    gap: 8px;
    padding: 8px;
  }
  .rooms svg {
    width: 36px;
  }
  .rooms b {
    font-size: 14px;
  }
  .inventory .rooms span {
    min-width: 0;
  }
  .suggest {
    font-size: 13px;
  }
}
</style>
