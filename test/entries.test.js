/* 知华科技（上海如静知华信息科技有限公司） · https://www.zhuatech.cn/ · 商业授权微信 zhuatech / zhuatech2 */
import assert from 'node:assert/strict'
import test from 'node:test'
import { randomBytes } from 'node:crypto'
import { initial, change, snapshot, advance } from '../entries.js'
import { loadSite, validateSite } from '../config.js'
const at = Date.parse('2026-10-02T23:30:00+08:00')
const event = {
  title: '家庭宴',
  service: 'A',
  venue: '一楼',
  hold: 15,
  intro: '晚餐',
  start: at,
  end: at + 7200000,
  open: at - 60000,
  close: at + 3600000,
  prices: [12000, 15000, 18000],
  rooms: Array.from({ length: 16 }, (_, i) => ({
    name: '雅间' + (i + 1),
    places: 6,
  })),
  limit: 2,
  deposit: 0,
  mode: 'auto',
}
function setup(opts = {}) {
  const q = initial(),
    site = loadSite()
  const write = (op, data = {}, role = 'admin', now = at, owner = 'mine') =>
    change(q, { ...data, op }, owner, site, role, now, 'tester')
  const read = (owner = 'mine', role = 'guest') =>
    snapshot(q, owner, role, site, at)
  const apply = (n = 1, extra = {}) => {
    write(
      'apply',
      {
        name: '陈',
        phone: '1380000000' + n,
        agree: true,
        size: 4,
        roomIds: [1],
        eventId: 'E0001',
        eventVersion: 1,
        siteVersion: 1,
        request: randomBytes(16).toString('hex'),
        ...extra,
      },
      'guest',
    )
    return q.entries[0]
  }
  write('publish', { ...event, ...opts })
  return { q, write, read, apply, e: q.events[0] }
}
const ref = (t) => ({ id: t.id, version: t.version })
for (const [name, patch] of Object.entries({
  空主题: { title: ' ' },
  错误日期: { close: at },
  负金额: { deposit: -1 },
  小数分: { deposit: 0.01 },
  未知分组: { service: 'Z' },
  超限: { limit: 7 },
  空场地: { venue: '' },
  非法审核: { mode: 'bad' },
  无包间: { rooms: [] },
  重复包间: {
    rooms: [
      { name: '西厅', places: 2 },
      { name: '西 厅', places: 6 },
    ],
  },
  非法容量: { rooms: [{ name: '西厅', places: 2.5 }], limit: 1 },
  错误价格: { prices: [1, -1, 1] },
  保留超时: { hold: 181 },
  非法加订: { extras: [{ name: '茶', price: -1 }] },
  非法模式: { internal: 1 },
  开始晚于结束: { start: at + 7200001 },
}))
  test(name, () => assert.throws(() => setup(patch)))
for (const [name, patch] of Object.entries({
  未授权: { agree: false },
  无效手机: { phone: '123' },
  无效姓名: { name: '' },
  人数超限: { size: 7 },
  无人数: { size: 0 },
  小数人数: { size: 3.5 },
  人数不足: { size: 1, roomIds: [1, 2] },
  错误加订: { quantities: [1] },
  备注过长: { remark: '字'.repeat(101) },
  未选包间: { roomIds: [] },
  重复房: { roomIds: [1, 1] },
  无效房: { roomIds: [0] },
  越界: { roomIds: [17] },
  小数房: { roomIds: [2.5] },
  非数字: { roomIds: ['2'] },
  超限预订: { roomIds: [1, 2, 3] },
  餐段版本过期: { eventVersion: 0 },
  设置过期: { siteVersion: 0 },
  餐段不存在: { eventId: 'E9999' },
}))
  test(name, () => assert.throws(() => setup().apply(1, patch)))
test('去重与隔离', () => {
  const { apply, read, write } = setup(),
    t = apply()
  assert.throws(() => apply())
  assert.equal(read('else').entries.length, 0)
  assert.equal(read(null, 'gate').entries[0].pass, undefined)
  assert.equal(read().entries[0].owner, undefined)
  assert.throws(() => write('cancel', ref(t), 'guest', at, 'else'))
})

test('同厅时间重叠', () => {
  const { write } = setup()
  assert.throws(() => write('publish', event))
  assert.throws(() => write('publish', { ...event, venue: ' 一楼 ' }))
  write('publish', { ...event, start: event.end, end: event.end + 3600000 })
})
test('不同餐区同房号', () => {
  const { write, apply } = setup()
  write('publish', { ...event, venue: '二楼' })
  apply()
  assert(apply(1, { eventId: 'E0002' }).pass)
})
test('同手机号单场一笔有效订单', () => {
  const { apply } = setup()
  apply()
  assert.throws(() => apply(1, { roomIds: [2] }))
})
test('留房禁售与撤销', () => {
  const { write, e, apply, read } = setup()
  write('reserve', { ...ref(e), reserved: [1] })
  assert.equal(read().events[0].left, 15)
  assert.throws(() => apply(2, { eventVersion: 2 }))
  write('reserve', { ...ref(e), reserved: [] })
  assert(apply(2, { eventVersion: 3 }).pass)
})
test('不能覆盖已售房', () => {
  const { write, e, apply } = setup()
  apply()
  assert.throws(() => write('reserve', { ...ref(e), reserved: [1] }))
})
test('留房权限及版本', () => {
  const { e, write } = setup()
  const b = { ...ref(e), reserved: [5] }
  assert.throws(() => write('reserve', b, 'gate'))
  write('reserve', b)
  assert.throws(() => write('reserve', b))
})
test('原子校验避免部分占房', () => {
  const { apply, read } = setup()
  apply()
  assert.throws(() => apply(2, { roomIds: [2, 1] }))
  assert.equal(read().events[0].left, 15)
  assert(apply(2, { roomIds: [2] }).pass)
})
test('多包间收定金，忽略客户端金额', () => {
  const { apply, write } = setup({ deposit: 20000 }),
    t = apply(1, { roomIds: [16, 2], due: 1, net: 1 })
  assert.deepEqual(t.roomIds, [2, 16])
  assert.equal(t.due, 20000)
  assert.equal(t.net, 0)
  assert(!t.pass)
  assert.throws(() => write('settle', ref(t), 'gate'))
  write('settle', ref(t))
  assert(t.pass)
  assert.equal(t.net, t.due)
  assert.throws(() => write('settle', ref(t)))
})
test('超时释放后可重订', () => {
  const { apply, write, q } = setup({ deposit: 100 })
  const t = apply()
  assert.equal(t.until, at + 900000)
  assert(!advance(q, t.until - 1))
  assert.throws(() => write('settle', ref(t), 'admin', t.until))
  assert(advance(q, t.until))
  assert.equal(t.status, 'expired')
  assert.equal(apply(2).status, 'held')
})
test('临近闭餐不延长付款', () => {
  const { apply } = setup({ deposit: 100, close: at + 60000, end: at + 90000 })
  assert.equal(apply().until, at + 90000)
})
test('取消后退定金防重', () => {
  const { apply, write } = setup({ deposit: 8800 }),
    t = apply()
  write('settle', ref(t))
  const pass = t.pass
  write('cancel', ref(t), 'guest')
  assert.throws(() => write('verify', { pass }))
  write('refund', ref(t))
  assert.equal(t.net, 0)
  assert.throws(() => write('refund', ref(t)))
  assert.equal(apply(2).status, 'held')
})
test('审核隔离与超时起算', () => {
  const { apply, write } = setup({ mode: 'team', deposit: 3000 }),
    t = apply()
  assert(!t.pass)
  assert.throws(() => write('approve', ref(t), 'B'))
  write('approve', ref(t), 'A', at + 1000)
  assert.equal(t.until, at + 901000)
  assert(!t.pass)
})
test('管理员审核驳回释放', () => {
  const { apply, write } = setup({ mode: 'admin' }),
    t = apply()
  assert.throws(() => write('approve', ref(t), 'A'))
  write('reject', { ...ref(t), reason: '资料不全' })
  assert.equal(apply(2).status, 'pending')
})
test('提前半小时到店，离店不重售', () => {
  const { apply, write } = setup({ start: at + 1800000 }),
    t = apply(),
    pass = t.pass
  assert.throws(() => write('verify', { pass }, 'gate', at - 1))
  assert.equal(write('verify', { pass }, 'gate'), t.code)
  write('enter', { ...ref(t), pass }, 'gate')
  assert.throws(() => write('verify', { pass }))
  write('leave', ref(t), 'gate', event.end)
  assert.throws(() => apply(2))
})
test('暂停不影响已确认预订', () => {
  const { e, apply, write } = setup(),
    t = apply()
  write('toggle', ref(e))
  assert.throws(() => apply(2, { roomIds: [2], eventVersion: 2 }))
  assert.equal(write('verify', { pass: t.pass }), t.code)
})
test('限制名单撤销并保密', () => {
  const { apply, write, read } = setup(),
    t = apply()
  write('block', { phone: t.phone, reason: '内部记录' })
  assert(!t.pass)
  assert(!JSON.stringify(read()).includes('内部记录'))
  assert.throws(() => apply())
})
test('失效订单不得到店', () => {
  const { apply, q, write } = setup(),
    t = apply(),
    pass = t.pass
  advance(q, event.end)
  assert.throws(() => write('enter', { ...ref(t), pass }))
  assert(!t.pass)
})
test('重复组名', () => {
  const s = loadSite()
  s.services.B = s.services.A
  assert.throws(() => validateSite(s))
})
test('禁止非管理人员排期', () =>
  assert.throws(() => setup().write('publish', event, 'A')))

test('工作日每人计价并加订服务，忽略伪造金额', () => {
  const t = setup({ extras: [{ name: '投影', price: 5600 }] }).apply(1, {
    size: 8,
    roomIds: [1, 2],
    quantities: [2],
    quote: 1,
  })
  assert.equal(t.quote, 107200)
  assert.deepEqual(t.rooms, ['雅间1', '雅间2'])
})
test('北京时间跨周末按开餐日计价', () => {
  assert.equal(setup({ start: at + 1800000 }).apply().quote, 60000)
  assert.equal(
    setup({ start: at + 1800000, holiday: true }).apply().quote,
    72000,
  )
})
test('仅代订餐段不对游客开放', () => {
  const { apply, read, write } = setup({ internal: true })
  assert.equal(read().events.length, 0)
  assert.throws(() => apply())
  assert.equal(read(null, 'gate').events.length, 1)
  write(
    'counter',
    {
      roomIds: [1],
      size: 2,
      eventId: 'E0001',
      eventVersion: 1,
      siteVersion: 1,
      name: '周',
      phone: '13800000001',
      request: randomBytes(16).toString('hex'),
    },
    'gate',
  )
  assert.equal(read().entries.length, 0)
})
test('只能本人离店后评价一次', () => {
  const { apply, write } = setup(),
    t = apply(),
    rate = () => write('rate', { ...ref(t), stars: 5, note: '满意' }, 'guest')
  assert.throws(rate)
  write('enter', { ...ref(t), pass: t.pass }, 'gate')
  write('leave', ref(t), 'gate')
  assert.throws(() =>
    write('rate', { ...ref(t), stars: 2 }, 'guest', at, 'else'),
  )
  assert.throws(() => write('rate', { ...ref(t), stars: 6 }, 'guest'))
  rate()
  assert.equal(t.rating.stars, 5)
  assert.throws(rate)
})
test('按餐段配置定金时限', () =>
  assert.equal(setup({ hold: 45, deposit: 200 }).apply().until, at + 2700000))
test('附加项目数量上限', () =>
  assert.throws(() =>
    setup({ extras: [{ name: '投影', price: 1 }] }).apply(1, {
      quantities: [100],
    }),
  ))
