// 战斗系统类型定义

export type Tier = 1 | 2 | 3
export type Category = '剑' | '掌' | '暗器' | '丹药' | '内功' | '轻功'

export type Effect =
  | { kind: 'damage'; amount: number; pierce?: boolean }
  | { kind: 'heal'; amount: number }
  | { kind: 'shield'; amount: number }
  | { kind: 'poison'; stacks: number }
  | { kind: 'burn'; stacks: number }
  | { kind: 'haste'; stacks: number; duration: number }
  | { kind: 'slow'; stacks: number; duration: number }
  // 触发相邻同 tag 物品再次触发（用于"独孤九剑"）
  | { kind: 'triggerAdjacentTag'; tag: string }

export type Passive =
  // 相邻 tag 物品冷却减少百分比
  | { kind: 'adjacentCdReduce'; tag: string; percent: number }
  // 每 N 秒自动回血
  | { kind: 'periodicHeal'; interval: number; amount: number }
  // 受击时把伤害一部分转护盾，上限 cap
  | { kind: 'damageToShield'; percent: number; cap: number }

export interface ItemDef {
  id: string
  name: string
  tier: Tier
  size: 1 | 2
  category: Category
  cooldown: number // 秒；passive-only 物品填 0
  effects: Effect[]
  passive?: Passive
  tags: string[]
  desc: string
}

// 玩家上传的"武林档案"
export interface Loadout {
  playerId: string
  nickname: string
  tier: number
  round: number
  maxHp: number
  // slot: 物品的起始格位置（0..7）；size=2 占 slot 和 slot+1
  items: Array<{ id: string; slot: number }>
}

// 战斗中物品的运行时状态
export interface ItemRuntime {
  def: ItemDef
  slot: number
  owner: 'A' | 'B'
  progress: number // 当前冷却进度（秒）
  triggers: number // 触发次数统计
}

// 玩家运行时状态
export interface SideRuntime {
  side: 'A' | 'B'
  loadout: Loadout
  hp: number
  maxHp: number
  shield: number
  poison: number
  burn: number
  // buff: {stacks, remaining}
  hasteStacks: number
  hasteRemaining: number
  slowStacks: number
  slowRemaining: number
  items: ItemRuntime[]
  lastPeriodicHealAt: Record<number, number> // slot -> 上次回血的时间
}

export interface BattleState {
  t: number
  A: SideRuntime
  B: SideRuntime
}

// 战斗日志事件（用于回放和调试）
export type BattleEvent =
  | { t: number; kind: 'trigger'; side: 'A' | 'B'; slot: number; itemId: string }
  | { t: number; kind: 'damage'; from: 'A' | 'B'; to: 'A' | 'B'; amount: number; pierce: boolean }
  | { t: number; kind: 'heal'; side: 'A' | 'B'; amount: number }
  | { t: number; kind: 'shield'; side: 'A' | 'B'; amount: number }
  | { t: number; kind: 'poison'; side: 'A' | 'B'; stacks: number }
  | { t: number; kind: 'burn'; side: 'A' | 'B'; stacks: number }
  | { t: number; kind: 'haste'; side: 'A' | 'B'; stacks: number; duration: number }
  | { t: number; kind: 'slow'; side: 'A' | 'B'; stacks: number; duration: number }
  | { t: number; kind: 'dot'; side: 'A' | 'B'; poisonDmg: number; burnDmg: number }
  | { t: number; kind: 'end'; winner: 'A' | 'B' | 'draw'; reason: string }

export interface BattleResult {
  log: BattleEvent[]
  winner: 'A' | 'B' | 'draw'
  duration: number
  finalHpA: number
  finalHpB: number
}
