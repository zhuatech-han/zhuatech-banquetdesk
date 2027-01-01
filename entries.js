/* 知华科技（上海如静知华信息科技有限公司） · https://www.zhuatech.cn/ · 商业授权微信 zhuatech / zhuatech2 */
import { randomUUID, randomBytes } from 'node:crypto'
const date = (n) => new Date(n + 28800000).toISOString().slice(0, 10)
const valid = (v, m = '请检查填写内容') => {
  if (!v) throw Error(m)
}
const clean = (v, max, min = 1) => {
  valid(
    typeof v === 'string' &&
      v.trim().length >= min &&
      v.trim().length <= max &&
      !/[\x00-\x1f]/.test(v),
  )
  return v.trim()
}
function mobile(v) {
  valid(typeof v === 'string' && /^1[3-9]\d{9}$/.test(v), '请填写正确的手机号')
  return v
}

const live = (t) => ['held', 'pending', 'approved'].includes(t.status)
const occupies = (t) =>
  ['held', 'pending', 'approved', 'inside', 'departed'].includes(t.status)
const canGate = (r) => r === 'admin' || r === 'gate' || r.endsWith('+gate')
const team = (role, t) => role === 'admin' || role.split('+')[0] === t.service
const review = (role, t) =>
  role === 'admin' || (t.mode === 'team' && team(role, t))
const badge = () => randomBytes(6).toString('hex').toUpperCase()

export const initial = () => ({ seq: 0, events: [], entries: [], blocks: [] })
export function advance(q, now) {
  let changed = false
  for (const t of q.entries)
    if (live(t) && now >= (t.status === 'held' ? t.until : t.end)) {
      t.status = 'expired'
      if (t.until && !t.net) t.reason = '锁房超时，包间已释放'
      delete t.pass
      t.version++
      changed = true
    }
  return changed
}
const num = (n, max, min = 1) => Number.isSafeInteger(n) && n >= min && n <= max
const forEvent = (q, e) => q.entries.filter((t) => t.eventId === e.id)
const guests = (rows) => rows.reduce((n, t) => n + t.size, 0)

const open = (e, now) => !e.paused && e.open <= now && now < e.close
const taken = (rows) => rows.filter(occupies).flatMap((x) => x.roomIds)
function issue(t, now, operator) {
  t.approver = operator
  t.reviewed = now
  if (t.due) {
    t.status = 'held'
    t.until = Math.min(t.end, now + t.hold * 60000)
  } else {
    t.status = 'approved'
    t.pass = badge()
  }
}
function publish(q, b, site, now) {
  const {
    service,
    start,
    end,
    open,
    close,
    rooms,
    prices,
    deposit,
    hold,
    extras = [],
    holiday = false,
    internal = false,
    limit,
    mode,
  } = b
  const venue = clean(b.venue, 60)
  valid(Object.hasOwn(site.services, service) && typeof service === 'string')
  valid(
    [open, close, start, end].every((n) => num(n, 253402214399999)) &&
      open < close &&
      close > now &&
      start < end &&
      close <= end &&
      start <= end - 60000,
    '请核对预订和餐段起止时间',
  )
  valid(
    Array.isArray(rooms) &&
      num(rooms.length, 48) &&
      num(limit, Math.min(6, rooms.length)),
    '请核对包间数量和单笔上限',
  )
  const inventory = rooms.map((r) => {
    valid(num(r.places, 500), '包间容量须为 1–500 人')
    return { name: clean(r.name, 18), places: r.places }
  })
  const unique = (arr) =>
    new Set(
      arr.map((x) => x.name.normalize('NFKC').toLowerCase().replace(/\s/g, '')),
    ).size === arr.length
  valid(unique(inventory), '包间名称重复')
  valid(
    typeof holiday === 'boolean' &&
      typeof internal === 'boolean' &&
      num(hold, 180) &&
      num(deposit, 99999999, 0) &&
      Array.isArray(prices) &&
      prices.length === 3 &&
      prices.every((x) => num(x, 999999, 0)),
    '请核对餐标、定金和保留时间',
  )
  valid(Array.isArray(extras) && extras.length <= 12)
  const options = extras.map((x) => {
    valid(num(x.price, 9999999, 0))
    return { name: clean(x.name, 24), price: x.price }
  })
  valid(unique(options), '附加项目名称重复')
  const rate = holiday
    ? 2
    : [0, 6].includes(new Date(start + 28800000).getUTCDay())
      ? 1
      : 0
  valid(['auto', 'team', 'admin'].includes(mode))
  valid(
    !q.events.some(
      (x) =>
        x.venue.normalize('NFKC').toLowerCase().replace(/\s/g, '') ===
          venue.normalize('NFKC').toLowerCase().replace(/\s/g, '') &&
        x.start < end &&
        x.end > start,
    ),
    '该餐区已有重叠餐段',
  )
  const id = 'E' + String(q.events.length + 1).padStart(4, '0')
  q.events.unshift({
    id,
    version: 1,
    title: clean(b.title, 48),
    venue,
    intro: clean(b.intro, 240),
    reserved: [],
    rooms: inventory,
    prices: prices.slice(),
    price: prices[rate],
    rate,
    holiday,
    internal,
    deposit,
    hold,
    extras: options,
    service,
    start,
    end,
    open,
    close,
    capacity: inventory.length,
    limit,
    mode,
    paused: false,
  })
  return id
}
function identity(b, site, e) {
  const name = clean(b.name, 20),
    phone = mobile(b.phone)

  const list = b.roomIds
  valid(
    Array.isArray(list) &&
      list.length &&
      list.length <= e.limit &&
      list.every((n) => num(n, e.capacity)) &&
      new Set(list).size === list.length,
    '请选择有效且不重复的包间',
  )
  const ids = list.slice().sort((a, b) => a - b)
  const size = b.size,
    places = ids.reduce((n, id) => n + e.rooms[id - 1].places, 0)
  valid(
    num(size, Math.min(1000, places), ids.length),
    '请按包间容量核对用餐人数',
  )
  const quantities = b.quantities ?? e.extras.map(() => 0)
  valid(
    Array.isArray(quantities) &&
      quantities.length === e.extras.length &&
      quantities.every((n) => num(n, 99, 0)),
    '请核对加订数量',
  )
  const items = e.extras
    .map((x, i) => ({ ...x, qty: quantities[i] }))
    .filter((x) => x.qty)
  const quote = size * e.price + items.reduce((n, x) => n + x.price * x.qty, 0)
  return {
    name,
    phone,
    company: clean(b.company ?? '', 50, site.companyRequired ? 1 : 0),
    remark: clean(b.remark ?? '', 100, 0),
    roomIds: ids,
    rooms: ids.map((id) => e.rooms[id - 1].name),
    size,
    items,
    quote,
    price: e.price,
    due: e.deposit,
    hold: e.hold,
  }
}
function lookup(q, b, now) {
  const pass = clean(b.pass, 12, 12).toUpperCase()
  const t = q.entries.find((v) => v.pass === pass && v.status === 'approved')
  valid(t && now < t.end, '预订码无效或已使用')
  valid(now >= t.start - 1800000, '用餐前 30 分钟开始核销')
  valid(!q.blocks.some((x) => x.phone === t.phone), '已限制到店')
  return t
}
// All writes run against an isolated snapshot under the Spring transaction's store lock.
export function change(q, b, owner, site, role, now, operator) {
  const { op } = b

  if (['publish', 'toggle', 'reserve', 'settle', 'refund'].includes(op))
    valid(role === 'admin', '需要管理员权限')
  if (op === 'publish') return publish(q, b, site, now)
  if (op === 'toggle' || op === 'reserve') {
    const e = q.events.find((x) => x.id === b.id)
    valid(e && e.version === b.version && now < e.close, '餐段已更新或已截止')
    if (op === 'toggle') e.paused = !e.paused
    else {
      valid(
        Array.isArray(b.reserved) &&
          new Set(b.reserved).size === b.reserved.length &&
          b.reserved.every((n) => num(n, e.capacity)),
        '请核对留房',
      )
      const occupied = new Set(taken(forEvent(q, e)))
      valid(!b.reserved.some((n) => occupied.has(n)), '该包间已有预订')
      e.reserved = b.reserved.slice().sort((a, b) => a - b)
    }
    e.version++
    return e.id
  }
  if (op === 'block' || op === 'unblock') {
    valid(role === 'admin')
    if (op === 'unblock') {
      const index = q.blocks.findIndex((v) => v.id === b.id)
      valid(index >= 0, '记录已更新')
      return q.blocks.splice(index, 1)[0].id
    }
    const phone = mobile(b.phone)
    valid(!q.blocks.some((x) => x.phone === phone), '已在限制名单中')
    const block = {
      id: randomUUID(),
      phone,
      reason: clean(b.reason, 80),
      at: now,
      operator,
    }
    q.blocks.unshift(block)
    for (const t of q.entries)
      if (t.phone === phone && live(t)) {
        t.status = 'revoked'
        t.reason = '预订已撤销，请联系现场'
        t.version++
        t.reviewed = now
        t.approver = operator
        delete t.pass
      }

    return block.id
  }

  if (op === 'apply' || op === 'counter') {
    const offline = op === 'counter'
    valid(
      offline ? canGate(role) : owner && b.agree === true,
      '请先确认预订授权',
    )
    const e = q.events.find((x) => x.id === b.eventId)
    valid(e && (!e.internal || offline) && open(e, now), '预订未开放')
    valid(
      e.version === b.eventVersion && site.version === b.siteVersion,
      '设置已更新，请核对餐段',
    )
    valid(
      typeof b.request === 'string' &&
        /^[a-f0-9]{32}$/.test(b.request) &&
        !q.entries.some((t) => t.request === b.request),
      '请勿重复提交',
    )
    const t = identity(b, site, e)
    valid(!q.blocks.some((x) => x.phone === t.phone), '请联系餐厅')
    const rows = forEvent(q, e)
    valid(
      !rows.some((x) => x.phone === t.phone && (occupies(x) || live(x))),
      '该手机号已预订',
    )
    const busy = new Set([...taken(rows), ...e.reserved])
    valid(
      t.roomIds.every((x) => !busy.has(x)),
      '所选包间已被占用，请重新选择',
    )
    Object.assign(t, {
      id: randomUUID(),
      code: 'T' + String(++q.seq).padStart(6, '0'),
      at: now,
      request: b.request,
      owner: offline ? null : owner,
      version: 1,
      source: offline ? '现场' : '线上',
      service: e.service,
      host: site.hosts[e.service],
      createdBy: operator,
      eventId: e.id,
      title: e.title,
      venue: e.venue,
      start: e.start,
      end: e.end,
      day: date(e.start),
      mode: e.mode,
      net: 0,
    })
    if (t.mode === 'auto') issue(t, now, '系统')
    else t.status = 'pending'
    q.entries.unshift(t)
    return t.code
  }
  if (op === 'verify') {
    valid(canGate(role))
    return lookup(q, b, now).code
  }
  const t = q.entries.find((v) => v.id === b.id)
  valid(t && t.version === b.version, '记录已变化，请刷新')

  if (op === 'rate') {
    valid(
      owner &&
        t.owner === owner &&
        t.status === 'departed' &&
        !t.rating &&
        num(b.stars, 5),
      '仅可评价本人已离店且未评价的订单',
    )
    t.rating = { stars: b.stars, note: clean(b.note ?? '', 120, 0), at: now }
  } else if (op === 'settle') {
    valid(
      t.status === 'held' && t.due > 0 && !t.net && now < t.until,
      '当前不可登记定金',
    )
    t.net = t.due
    t.paidAt = now
    t.status = 'approved'
    t.pass = badge()
  } else if (op === 'refund') {
    valid(
      t.net > 0 && ['revoked', 'expired', 'cancelled'].includes(t.status),
      '当前不可退定金登记',
    )
    t.net = 0
    t.refunded = now
  } else if (op === 'cancel') {
    valid(owner && t.owner === owner && live(t), '不可取消')
    t.status = 'cancelled'
    delete t.pass
  } else if (['approve', 'reject', 'revoke'].includes(op)) {
    valid(review(role, t), '无审核权限')
    valid(
      op === 'revoke'
        ? ['held', 'approved'].includes(t.status)
        : t.status === 'pending',
      '当前状态不可审核',
    )
    if (op === 'approve') {
      issue(t, now, operator)
    } else {
      delete t.pass
      t.reason = clean(b.reason, 80)
      t.status = op === 'reject' ? 'rejected' : 'revoked'
    }
    t.approver = operator
    t.reviewed = now
  } else if (op === 'enter') {
    valid(canGate(role) && t.net === t.due, '请核对到店权限和收定金记录')
    valid(
      t.status === 'approved' && t.start - 1800000 <= now && now < t.end,
      '不在可到店时段',
    )
    valid(
      t.source === '现场' ? b.checked === true : lookup(q, b, now) === t,
      '请核对预订凭证',
    )
    t.status = 'inside'
    t.arrived = now
    t.entryBy = operator
    delete t.pass
  } else if (op === 'leave') {
    valid(canGate(role) && t.status === 'inside', '该预订人未到店')
    t.status = 'departed'
    t.departed = now
    t.exitBy = operator
  } else throw Error('无效操作')
  t.version++

  return t.code
}
export function snapshot(q, owner, role, site, now) {
  const entries = []
  const events = q.events
    .filter((e) => !e.internal || canGate(role) || team(role, e))
    .map((e) => {
      const rows = forEvent(q, e),
        occupied = taken(rows)
      return {
        ...e,
        occupied,
        left: e.capacity - e.reserved.length - occupied.length,
        active: open(e, now),
        checked:
          role === 'admin' ? guests(rows.filter((x) => x.arrived)) : undefined,
      }
    })
  for (const t of q.entries) {
    const mine = !!owner && t.owner === owner
    const managed =
      team(role, t) ||
      (canGate(role) &&
        (['approved', 'inside', 'departed'].includes(t.status) ||
          t.source === '现场'))
    if (!mine && !managed) continue
    const {
      owner: cookie,
      request,
      pass,
      createdBy,
      approver,
      entryBy,
      exitBy,
      ...v
    } = t
    entries.push({
      ...v,

      mine,
      managed,
      reviewable: review(role, t),
      ...(mine && t.status === 'approved' ? { pass } : {}),
      ...(managed ? { createdBy, approver, entryBy, exitBy } : {}),
    })
  }
  return {
    site,
    now,
    entries,
    events,
    blocks: role === 'admin' ? q.blocks : [],
    scope: role,
  }
}
