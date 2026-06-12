// 转动 + 结算 —— 纯函数
import { SYMBOLS, SymbolDef } from '../data/symbols'

export const COLS = 5
export const ROWS = 4
export const CELLS = COLS * ROWS // 20

export type Cell = { id: string; row: number; col: number; index: number }

export interface SpinPayout {
  cells: (string | null)[]    // 20 格，null = 被吃
  perCellGain: number[]        // 每格本次产出（结算顺序）
  perCellExplain: string[]     // 每格说明（tooltip 用）
  total: number                // 本局总收入
}

// 简易种子 RNG，便于 UI 回放（可选）
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0
  return function () {
    a = (a + 0x6D2B79F5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

// 从池子里随机抽 20 个铺到 5x4
export function spin(pool: string[], rng: () => number = Math.random): string[] {
  const out: string[] = []
  if (pool.length === 0) return Array(CELLS).fill('copper')
  for (let i = 0; i < CELLS; i++) {
    out.push(pool[Math.floor(rng() * pool.length)])
  }
  return out
}

// 算 8 方相邻索引
export function neighborsOf(index: number): number[] {
  const r = Math.floor(index / COLS), c = index % COLS
  const out: number[] = []
  for (let dr = -1; dr <= 1; dr++) {
    for (let dc = -1; dc <= 1; dc++) {
      if (dr === 0 && dc === 0) continue
      const nr = r + dr, nc = c + dc
      if (nr < 0 || nr >= ROWS || nc < 0 || nc >= COLS) continue
      out.push(nr * COLS + nc)
    }
  }
  return out
}

interface RuntimeCounter {
  // 全局历史出现次数（用于 periodic 类）
  globalAppear: Record<string, number>
  // 全局局数（用于 oncePerN 类）
  rentRound: number
}

export function settle(
  layout: string[],
  rng: () => number,
  counter: RuntimeCounter,
): SpinPayout {
  // 1. 先复制 layout，便于"消除"
  const cells: (string | null)[] = layout.slice()

  // 2. 处理 devour（消除类）先于其他结算
  const eaten = new Set<number>()
  const devourPays: Record<number, number> = {}
  const devourExplain: Record<number, string> = {}
  layout.forEach((id, i) => {
    const def = SYMBOLS[id]
    if (def.effect.kind !== 'devour') return
    const mult = def.effect.mult
    let sum = 0
    const eatList: string[] = []
    for (const ni of neighborsOf(i)) {
      const nid = layout[ni]
      const nd = SYMBOLS[nid]
      if (!nd) continue
      sum += nd.base
      eatList.push(nd.name)
      eaten.add(ni)
      cells[ni] = null
    }
    const pay = sum * mult
    devourPays[i] = pay
    devourExplain[i] = `搜身 ${eatList.length} 个 → 基础和 ${sum} ×${mult} = ${pay} 两`
  })

  // 3. 结算所有未被消除的格子
  const perCellGain: number[] = Array(CELLS).fill(0)
  const perCellExplain: string[] = Array(CELLS).fill('')

  // 累积本局出现次数
  const thisSpinAppear: Record<string, number> = {}
  layout.forEach((id) => { thisSpinAppear[id] = (thisSpinAppear[id] ?? 0) + 1 })

  // masterAura 全场加成统计
  let allianceBonus = 0
  let allianceTag = ''
  layout.forEach((id, i) => {
    if (eaten.has(i)) return
    const def = SYMBOLS[id]
    if (def.effect.kind === 'masterAura') {
      allianceBonus = def.effect.bonus
      allianceTag = def.effect.tag
    }
  })

  layout.forEach((id, i) => {
    if (eaten.has(i)) {
      perCellGain[i] = 0
      perCellExplain[i] = '已被吞噬'
      return
    }
    const def = SYMBOLS[id]
    let gain = def.base
    const parts: string[] = [`基础 ${def.base}`]

    const e = def.effect
    switch (e.kind) {
      case 'none':
        break
      case 'adjBonus': {
        let count = 0
        for (const ni of neighborsOf(i)) {
          const nid = layout[ni]
          if (!nid || eaten.has(ni)) continue
          if (SYMBOLS[nid].tags.includes(e.tag)) count++
        }
        const add = count * e.bonus
        gain += add
        if (count > 0) parts.push(`相邻「${e.tag}」×${count} → ${add >= 0 ? '+' : ''}${add}`)
        break
      }
      case 'adjPercent': {
        let count = 0
        for (const ni of neighborsOf(i)) {
          const nid = layout[ni]
          if (!nid || eaten.has(ni)) continue
          if (SYMBOLS[nid].tags.includes(e.tag)) count++
        }
        const mult = 1 + count * e.percent
        gain = Math.round(gain * mult)
        if (count > 0) parts.push(`相邻「${e.tag}」×${count} → ×${mult.toFixed(2)}`)
        break
      }
      case 'crit': {
        const roll = rng()
        if (roll < e.prob) {
          gain = gain * e.multiplier
          parts.push(`暴击 ×${e.multiplier}（${(e.prob*100).toFixed(0)}% 命中）`)
        }
        break
      }
      case 'periodic': {
        counter.globalAppear[id] = (counter.globalAppear[id] ?? 0) + 1
        if (counter.globalAppear[id] % e.everyN === 0) {
          gain = e.bigPay
          parts.length = 0
          parts.push(`第 ${counter.globalAppear[id]} 次出现 → ${e.bigPay} 两`)
        }
        break
      }
      case 'adjPair': {
        let count = 0
        for (const ni of neighborsOf(i)) {
          const nid = layout[ni]
          if (!nid || eaten.has(ni)) continue
          if (SYMBOLS[nid].tags.includes(e.tag)) count++
        }
        if (count > 0) {
          gain += count * e.add
          parts.push(`相邻「${e.tag}」×${count} → +${count * e.add}`)
        }
        break
      }
      case 'lonely': {
        // 算"独占场"：除自己外没有其他非空符号
        let others = 0
        cells.forEach((cid, ci) => {
          if (ci === i) return
          if (cid !== null) others++
        })
        if (others === 0) {
          gain = e.lonelyPay
          parts.length = 0
          parts.push(`独占场 → ${e.lonelyPay} 两`)
        } else {
          gain = 0
          parts.push(`场上还有 ${others} 个其他符号 → 不产出`)
        }
        break
      }
      case 'oncePerN': {
        if (counter.rentRound % e.n === 0) {
          gain = e.bigPay
          parts.length = 0
          parts.push(`第 ${counter.rentRound} 局触发 → ${e.bigPay} 两`)
        }
        break
      }
      case 'devour': {
        gain = devourPays[i] ?? 0
        parts.length = 0
        parts.push(devourExplain[i] ?? '搜身')
        break
      }
      case 'masterAura': {
        // 自身本身只产 base
        break
      }
    }

    // 全场盟主光环：所有该 tag 的符号 + allianceBonus（盟主本人不重复加）
    if (allianceBonus > 0 && def.effect.kind !== 'masterAura' && def.tags.includes(allianceTag)) {
      gain += allianceBonus
      parts.push(`盟主光环 +${allianceBonus}`)
    }

    perCellGain[i] = Math.max(0, gain)
    perCellExplain[i] = parts.join(' · ')
  })

  const total = perCellGain.reduce((a, b) => a + b, 0)
  return { cells, perCellGain, perCellExplain, total }
}
