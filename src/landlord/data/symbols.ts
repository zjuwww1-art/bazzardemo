// 幸运房东 · 符号配置
// 设计思想：稳定产出 / 相邻协同 / 概率暴击 / 特殊机制 / 稀有传说 五类
// 数值在 sim/spin.ts 中结算，本表只描述规则

export type Rarity = '凡' | '良' | '稀' | '绝'

export interface SymbolDef {
  id: string
  name: string
  emoji: string
  rarity: Rarity
  base: number               // 基础产出（无视相邻）
  desc: string               // 短说明，UI tooltip 用
  // 触发器：在结算阶段读这个 id 走特殊逻辑
  // 'none' 即只产出 base，没有任何特殊效果
  effect:
    | { kind: 'none' }
    // 每个相邻 tag 命中 +bonus 两
    | { kind: 'adjBonus'; tag: string; bonus: number }
    // 相邻有金银类时 +百分比
    | { kind: 'adjPercent'; tag: string; percent: number }
    // 概率 prob 暴击 ×multiplier
    | { kind: 'crit'; prob: number; multiplier: number }
    // 每 N 次出现的第 N 次产 bigPay 两；其余产 base
    | { kind: 'periodic'; everyN: number; bigPay: number }
    // 每个相邻同一 tag，自身 base 增加 add
    | { kind: 'adjPair'; tag: string; add: number }
    // 独占场（场上只有自己）才会产出 lonelyPay
    | { kind: 'lonely'; lonelyPay: number }
    // 占卜：每 N 局产 bigPay；其余产 base
    | { kind: 'oncePerN'; n: number; bigPay: number }
    // 消除自己和八方相邻，产出 = 被消除符号 base 总和 × mult
    | { kind: 'devour'; mult: number }
    // 每个相邻"剑客类" tag 触发，自身 +mult% 输出
    | { kind: 'masterAura'; tag: string; bonus: number }
  tags: string[]
}

export const SYMBOLS: Record<string, SymbolDef> = {
  // ===== 稳定产出（凡）=====
  copper:   { id: 'copper', name: '铜钱', emoji: '🪙', rarity: '凡', base: 1, effect: { kind: 'none' }, tags: ['钱','金银'], desc: '寻常铜板。' },
  silver:   { id: 'silver', name: '银锭', emoji: '💰', rarity: '良', base: 3, effect: { kind: 'none' }, tags: ['银','金银'], desc: '中规中矩的银锭。' },
  gold:     { id: 'gold',   name: '金元宝', emoji: '🟡', rarity: '稀', base: 6, effect: { kind: 'none' }, tags: ['金','金银'], desc: '一锭值千金。' },
  jade:     { id: 'jade',   name: '玉佩', emoji: '🟢', rarity: '良', base: 2, effect: { kind: 'none' }, tags: ['玉','珍宝'], desc: '清贵之物。' },
  pearl:    { id: 'pearl',  name: '夜明珠', emoji: '🔵', rarity: '稀', base: 4, effect: { kind: 'none' }, tags: ['珠','珍宝'], desc: '夜里也会发光。' },
  jar:      { id: 'jar',    name: '酒坛', emoji: '🏺', rarity: '凡', base: 1, effect: { kind: 'adjBonus', tag: '人', bonus: 1 }, tags: ['物'], desc: '相邻每个江湖人物 +1 两。' },

  // ===== 相邻协同（良）=====
  swordsman:{ id: 'swordsman', name: '剑客', emoji: '🗡', rarity: '良', base: 2, effect: { kind: 'adjPair', tag: '剑客', add: 2 }, tags: ['人','剑客'], desc: '相邻每有一名剑客，自身 +2 两。' },
  escort:   { id: 'escort',    name: '镖师', emoji: '🛡', rarity: '良', base: 1, effect: { kind: 'adjPercent', tag: '金银', percent: 0.5 }, tags: ['人','镖师'], desc: '相邻每个金银符号 +50% 自身产出。' },
  master:   { id: 'master',    name: '师父', emoji: '👴', rarity: '良', base: 1, effect: { kind: 'adjBonus', tag: '弟子', bonus: 3 }, tags: ['人','师父'], desc: '相邻每个弟子 +3 两。' },
  apprentice:{ id: 'apprentice', name: '弟子', emoji: '🧒', rarity: '凡', base: 1, effect: { kind: 'adjBonus', tag: '师父', bonus: 1 }, tags: ['人','弟子'], desc: '相邻每个师父 +1 两。' },
  monk:     { id: 'monk',      name: '和尚', emoji: '🧘', rarity: '良', base: 2, effect: { kind: 'adjBonus', tag: '邪', bonus: -1 }, tags: ['人','正派'], desc: '相邻每个邪派 −1 两（也就是降妖）。' },
  poisoner: { id: 'poisoner',  name: '毒士', emoji: '🦂', rarity: '良', base: 3, effect: { kind: 'adjBonus', tag: '人', bonus: -1 }, tags: ['人','邪'], desc: '相邻每个人 −1 两（江湖险恶）。' },

  // ===== 概率暴击（良/稀）=====
  gambler:  { id: 'gambler',  name: '赌徒', emoji: '🎲', rarity: '良', base: 1, effect: { kind: 'crit', prob: 0.3, multiplier: 5 }, tags: ['人','赌'], desc: '30% 概率产出 ×5。' },
  archer:   { id: 'archer',   name: '神箭手', emoji: '🏹', rarity: '稀', base: 3, effect: { kind: 'crit', prob: 0.2, multiplier: 4 }, tags: ['人','远程'], desc: '20% 概率产出 ×4。' },
  flute:    { id: 'flute',    name: '玉箫公子', emoji: '🪈', rarity: '稀', base: 2, effect: { kind: 'crit', prob: 0.5, multiplier: 2 }, tags: ['人','文'], desc: '50% 概率产出 ×2，稳定加成。' },

  // ===== 周期与特殊（稀）=====
  monkBowl: { id: 'monkBowl', name: '化缘钵', emoji: '🥣', rarity: '良', base: 1, effect: { kind: 'periodic', everyN: 3, bigPay: 12 }, tags: ['物'], desc: '每出现 3 次产 12 两，其余 1 两。' },
  diviner:  { id: 'diviner',  name: '算命先生', emoji: '🔮', rarity: '稀', base: 1, effect: { kind: 'oncePerN', n: 5, bigPay: 30 }, tags: ['人'], desc: '每 5 局必产 30 两。' },
  tax:      { id: 'tax',      name: '太监搜身', emoji: '👀', rarity: '稀', base: 0, effect: { kind: 'devour', mult: 2 }, tags: ['人','邪'], desc: '消除自己和八方相邻符号，产出 = 被吃符号基础值之和 ×2。' },
  fortune:  { id: 'fortune',  name: '财神', emoji: '🧧', rarity: '稀', base: 4, effect: { kind: 'adjPercent', tag: '金银', percent: 1.0 }, tags: ['人','财神'], desc: '相邻每个金银符号 +100% 自身产出。' },
  innkeeper:{ id: 'innkeeper', name: '客栈老板', emoji: '🏮', rarity: '良', base: 2, effect: { kind: 'adjBonus', tag: '人', bonus: 1 }, tags: ['物'], desc: '相邻每个江湖人物 +1 两。' },

  // ===== 稀有传说（绝）=====
  alliance: { id: 'alliance', name: '武林盟主', emoji: '👑', rarity: '绝', base: 5, effect: { kind: 'masterAura', tag: '人', bonus: 2 }, tags: ['人','盟主'], desc: '场上每个「人」类符号 +2 两（不只是相邻）。' },
  jianghu:  { id: 'jianghu',  name: '紫禁之巅', emoji: '🏯', rarity: '绝', base: 0, effect: { kind: 'lonely', lonelyPay: 80 }, tags: ['物','地'], desc: '场上仅有自己时产 80 两；否则不产。' },
  dragon:   { id: 'dragon',   name: '九阴真经', emoji: '📜', rarity: '绝', base: 8, effect: { kind: 'adjPercent', tag: '人', percent: 0.4 }, tags: ['物','秘籍'], desc: '相邻每个江湖人物 +40% 自身产出。' },
}

export const SYMBOL_IDS = Object.keys(SYMBOLS)

// 按稀有度抽商店
export function rollShopSlots(rng: () => number, count: number, excludeIds: string[] = []): string[] {
  // 权重：凡 0（商店里不卖）/ 良 60 / 稀 30 / 绝 10
  const weight: Record<Rarity, number> = { 凡: 0, 良: 60, 稀: 30, 绝: 10 }
  const pool: Array<{ id: string; w: number }> = []
  for (const id of SYMBOL_IDS) {
    if (excludeIds.includes(id)) continue
    const r = SYMBOLS[id].rarity
    const w = weight[r]
    if (w > 0) pool.push({ id, w })
  }
  const out: string[] = []
  for (let i = 0; i < count; i++) {
    if (pool.length === 0) break
    const total = pool.reduce((s, p) => s + p.w, 0)
    let r = rng() * total
    for (let j = 0; j < pool.length; j++) {
      r -= pool[j].w
      if (r <= 0) {
        out.push(pool[j].id)
        pool.splice(j, 1) // 商店内不重复
        break
      }
    }
  }
  return out
}

export const RARITY_COLOR: Record<Rarity, string> = {
  凡: '#a89878',
  良: '#7eb0d8',
  稀: '#c9a96e',
  绝: '#c47ad8',
}
