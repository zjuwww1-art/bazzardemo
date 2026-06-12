// 战斗演算器 —— 纯函数，无副作用，可单测、可服务端复算
import type {
  Loadout, ItemRuntime, SideRuntime, BattleState,
  BattleEvent, BattleResult, ItemDef, Effect,
} from './types'
import { getItem } from '../data/items'

const DT = 0.1            // tick 间隔（秒）
const MAX_T = 30          // 最大时长
const EPS = 1e-6

function initSide(side: 'A' | 'B', loadout: Loadout): SideRuntime {
  const items: ItemRuntime[] = loadout.items.map((s) => ({
    def: getItem(s.id),
    slot: s.slot,
    owner: side,
    progress: 0,
    triggers: 0,
  }))
  // 按 slot 排序，便于"按位置从左到右"触发
  items.sort((a, b) => a.slot - b.slot)
  return {
    side,
    loadout,
    hp: loadout.maxHp,
    maxHp: loadout.maxHp,
    shield: 0,
    poison: 0,
    burn: 0,
    hasteStacks: 0,
    hasteRemaining: 0,
    slowStacks: 0,
    slowRemaining: 0,
    items,
    lastPeriodicHealAt: {},
  }
}

function tickRate(side: SideRuntime): number {
  const h = side.hasteRemaining > 0 ? side.hasteStacks : 0
  const s = side.slowRemaining > 0 ? side.slowStacks : 0
  const r = 1 + 0.3 * (h - s)
  return Math.max(0.3, Math.min(2.5, r))
}

// 根据被动光环计算实际冷却
function effectiveCooldown(item: ItemRuntime, side: SideRuntime): number {
  if (item.def.cooldown <= 0) return Infinity // passive-only
  let cd = item.def.cooldown
  // 找相邻 passive
  for (const other of side.items) {
    if (other === item) continue
    if (!other.def.passive) continue
    if (other.def.passive.kind !== 'adjacentCdReduce') continue
    if (!isAdjacent(other, item)) continue
    if (!item.def.tags.includes(other.def.passive.tag)) continue
    cd *= (1 - other.def.passive.percent)
  }
  return cd
}

// 两个物品是否相邻（考虑 size）
function isAdjacent(a: ItemRuntime, b: ItemRuntime): boolean {
  const aEnd = a.slot + a.def.size - 1
  const bEnd = b.slot + b.def.size - 1
  return aEnd + 1 === b.slot || bEnd + 1 === a.slot
}

// 找相邻同 tag 物品（用于独孤九剑）
function findAdjacentByTag(item: ItemRuntime, side: SideRuntime, tag: string): ItemRuntime[] {
  return side.items.filter((o) =>
    o !== item && isAdjacent(o, item) && o.def.tags.includes(tag)
  )
}

function applyDamage(
  state: BattleState,
  from: 'A' | 'B',
  to: 'A' | 'B',
  amount: number,
  pierce: boolean,
  log: BattleEvent[],
) {
  const target = state[to]
  if (target.hp <= 0) return
  let remain = amount
  // 北冥神功：受击转护盾
  for (const it of target.items) {
    if (it.def.passive?.kind === 'damageToShield') {
      const gain = Math.min(amount * it.def.passive.percent, it.def.passive.cap - Math.min(target.shield, it.def.passive.cap))
      if (gain > 0) {
        target.shield += gain
        log.push({ t: round(state.t), kind: 'shield', side: to, amount: gain })
      }
    }
  }
  if (!pierce && target.shield > 0) {
    const absorbed = Math.min(target.shield, remain)
    target.shield -= absorbed
    remain -= absorbed
  }
  if (remain > 0) {
    target.hp = Math.max(0, target.hp - remain)
  }
  log.push({ t: round(state.t), kind: 'damage', from, to, amount, pierce })
}

function applyEffects(
  item: ItemRuntime,
  effects: Effect[],
  state: BattleState,
  log: BattleEvent[],
) {
  const self = state[item.owner]
  const enemy = state[item.owner === 'A' ? 'B' : 'A']
  for (const e of effects) {
    switch (e.kind) {
      case 'damage':
        applyDamage(state, item.owner, enemy.side, e.amount, !!e.pierce, log)
        break
      case 'heal': {
        const before = self.hp
        self.hp = Math.min(self.maxHp, self.hp + e.amount)
        log.push({ t: round(state.t), kind: 'heal', side: self.side, amount: self.hp - before })
        break
      }
      case 'shield':
        self.shield += e.amount
        log.push({ t: round(state.t), kind: 'shield', side: self.side, amount: e.amount })
        break
      case 'poison':
        enemy.poison += e.stacks
        log.push({ t: round(state.t), kind: 'poison', side: enemy.side, stacks: e.stacks })
        break
      case 'burn':
        enemy.burn += e.stacks
        log.push({ t: round(state.t), kind: 'burn', side: enemy.side, stacks: e.stacks })
        break
      case 'haste':
        self.hasteStacks = Math.max(self.hasteStacks, e.stacks)
        self.hasteRemaining = Math.max(self.hasteRemaining, e.duration)
        log.push({ t: round(state.t), kind: 'haste', side: self.side, stacks: e.stacks, duration: e.duration })
        break
      case 'slow':
        enemy.slowStacks = Math.max(enemy.slowStacks, e.stacks)
        enemy.slowRemaining = Math.max(enemy.slowRemaining, e.duration)
        log.push({ t: round(state.t), kind: 'slow', side: enemy.side, stacks: e.stacks, duration: e.duration })
        break
      case 'triggerAdjacentTag': {
        const adj = findAdjacentByTag(item, self, e.tag)
        for (const a of adj) {
          // 触发其 effects，但不重置自身 cooldown，也不递归再触发
          const passThru = a.def.effects.filter((x) => x.kind !== 'triggerAdjacentTag')
          applyEffects(a, passThru, state, log)
          a.triggers += 1
          log.push({ t: round(state.t), kind: 'trigger', side: a.owner, slot: a.slot, itemId: a.def.id })
        }
        break
      }
    }
  }
}

function applyDots(state: BattleState, log: BattleEvent[]) {
  for (const side of [state.A, state.B] as const) {
    let poisonDmg = 0
    let burnDmg = 0
    if (side.poison > 0) {
      poisonDmg = side.poison
      side.hp = Math.max(0, side.hp - poisonDmg)
    }
    if (side.burn > 0) {
      burnDmg = side.burn
      side.hp = Math.max(0, side.hp - burnDmg)
    }
    if (poisonDmg > 0 || burnDmg > 0) {
      log.push({ t: round(state.t), kind: 'dot', side: side.side, poisonDmg, burnDmg })
    }
  }
}

function applyPeriodicHeals(state: BattleState, log: BattleEvent[]) {
  for (const side of [state.A, state.B] as const) {
    for (const it of side.items) {
      const p = it.def.passive
      if (p?.kind !== 'periodicHeal') continue
      const last = side.lastPeriodicHealAt[it.slot] ?? 0
      if (state.t - last >= p.interval - EPS) {
        side.lastPeriodicHealAt[it.slot] = state.t
        const before = side.hp
        side.hp = Math.min(side.maxHp, side.hp + p.amount)
        log.push({ t: round(state.t), kind: 'heal', side: side.side, amount: side.hp - before })
      }
    }
  }
}

function round(t: number): number {
  return Math.round(t * 10) / 10
}

function isWholeSecond(t: number): boolean {
  return Math.abs(t - Math.round(t)) < DT / 2
}

export function simulate(A: Loadout, B: Loadout): BattleResult {
  const state: BattleState = {
    t: 0,
    A: initSide('A', A),
    B: initSide('B', B),
  }
  const log: BattleEvent[] = []

  while (state.A.hp > 0 && state.B.hp > 0 && state.t < MAX_T - EPS) {
    state.t = round(state.t + DT)

    // 1. DOT 整秒结算
    if (isWholeSecond(state.t)) {
      applyDots(state, log)
      applyPeriodicHeals(state, log)
      if (state.A.hp <= 0 || state.B.hp <= 0) break
    }

    // 2. 推进 buff 剩余时间
    for (const side of [state.A, state.B] as const) {
      if (side.hasteRemaining > 0) side.hasteRemaining = Math.max(0, side.hasteRemaining - DT)
      if (side.slowRemaining > 0) side.slowRemaining = Math.max(0, side.slowRemaining - DT)
    }

    // 3. 收集本 tick 触发的物品（按 A 先 B 后，slot 升序）
    const triggered: ItemRuntime[] = []
    for (const side of [state.A, state.B] as const) {
      const rate = tickRate(side)
      for (const it of side.items) {
        if (it.def.cooldown <= 0) continue
        it.progress += DT * rate
        const cd = effectiveCooldown(it, side)
        if (it.progress >= cd - EPS) {
          it.progress -= cd
          triggered.push(it)
        }
      }
    }

    // 4. 执行触发
    for (const it of triggered) {
      log.push({ t: state.t, kind: 'trigger', side: it.owner, slot: it.slot, itemId: it.def.id })
      it.triggers += 1
      applyEffects(it, it.def.effects, state, log)
      if (state.A.hp <= 0 || state.B.hp <= 0) break
    }
  }

  let winner: 'A' | 'B' | 'draw'
  let reason: string
  if (state.A.hp <= 0 && state.B.hp <= 0) {
    winner = 'draw'; reason = '同归于尽'
  } else if (state.A.hp <= 0) {
    winner = 'B'; reason = 'A 力竭'
  } else if (state.B.hp <= 0) {
    winner = 'A'; reason = 'B 力竭'
  } else {
    // 超时按 hp% 比
    const ra = state.A.hp / state.A.maxHp
    const rb = state.B.hp / state.B.maxHp
    if (Math.abs(ra - rb) < 0.01) { winner = 'draw'; reason = '平局' }
    else if (ra > rb) { winner = 'A'; reason = '超时胜（残血更厚）' }
    else { winner = 'B'; reason = '超时胜（残血更厚）' }
  }
  log.push({ t: round(state.t), kind: 'end', winner, reason })

  return {
    log,
    winner,
    duration: round(state.t),
    finalHpA: Math.round(state.A.hp),
    finalHpB: Math.round(state.B.hp),
  }
}
