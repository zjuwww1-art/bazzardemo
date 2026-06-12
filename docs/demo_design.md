# 武侠 Bazaar DEMO 设计文档

## 1. 战斗框架

### 1.1 基础模型
- 双方各有一个**场地**（行囊/腰带），上面摆放若干"招式物品"。
- 每个物品有自己的 **冷却时间 (cooldown)**，从战斗开始独立计时。
- 冷却走完 → 触发效果（伤害 / 治疗 / 上 buff / 上 debuff / 召唤）→ 重新进入冷却。
- 战斗自动进行，玩家只观战。

### 1.2 战斗状态
| 字段 | 说明 |
|---|---|
| `hp` | 当前生命，归零判负 |
| `maxHp` | 最大生命 |
| `shield` | 护体真气，先于 hp 扣除，可被破甲穿透 |
| `poison` | 中毒层数，每 1s 扣 `poison` 点 hp |
| `burn` | 内伤层数，每 1s 扣 `burn` 点 hp，但击中时一次性结算掉 50% |
| `regen` | 每秒回血量 |
| `hasteStacks` | 加速层数（影响所有物品的冷却进度） |
| `slowStacks` | 减速层数 |

### 1.3 Tick 循环（伪代码）
```ts
function simulate(A: Loadout, B: Loadout): BattleLog {
  const state = initState(A, B)
  const log: Event[] = []
  const DT = 0.1  // 100ms 一 tick
  let t = 0
  while (state.A.hp > 0 && state.B.hp > 0 && t < 30) {
    // 1. DOT 结算（每整秒）
    if (isWholeSecond(t)) applyDots(state, log, t)

    // 2. 每个物品推进冷却
    for (const item of state.A.items.concat(state.B.items)) {
      item.progress += DT * tickRate(item.owner)  // 受 haste/slow 影响
      if (item.progress >= item.cooldown) {
        item.progress -= item.cooldown
        trigger(item, state, log, t)
      }
    }

    t += DT
  }
  return { log, winner: state.A.hp > 0 ? 'A' : 'B', duration: t }
}
```

### 1.4 触发顺序与决胜
- 同 tick 内多个物品触发：按**场地位置从左到右**（A 先于 B 同位置）。
- 30s 仍未分胜负 → **比剩余 hp%**，若仍相同则平局（DEMO 不处理段位变化）。

### 1.5 伤害结算流程
1. 计算原始伤害 `dmg`
2. 若有 `armorPierce`，直接扣 hp；否则先扣 shield，溢出扣 hp
3. 触发"受击时"效果（如反震、激怒）
4. 若 hp ≤ 0，标记战败

---

## 2. 物品系统

### 2.1 物品字段
```ts
type Item = {
  id: string
  name: string
  tier: 1 | 2 | 3          // 品阶：黄/玄/地（DEMO 只做到 3 阶）
  size: 1 | 2              // 占用格子数（1 或 2 格）
  category: '剑' | '掌' | '暗器' | '丹药' | '内功' | '轻功'
  cooldown: number         // 秒
  effects: Effect[]        // 触发时执行的效果列表
  passive?: Passive        // 常驻光环（如"相邻剑类 -10% 冷却"）
  tags: string[]           // 用于光环匹配，如 ['剑', '快']
}

type Effect =
  | { kind: 'damage', amount: number, pierce?: boolean }
  | { kind: 'heal', amount: number }
  | { kind: 'shield', amount: number }
  | { kind: 'poison', stacks: number }
  | { kind: 'burn', stacks: number }
  | { kind: 'haste', stacks: number, duration: number }
  | { kind: 'slow', target: 'enemy', stacks: number, duration: number }
```

### 2.2 场地规则
- 场地 **8 格**，物品大小 1 或 2 格。
- 相邻关系决定光环作用范围（左右各 1 格）。
- DEMO 不做装备孔/合成，只做"购买+摆放+卖出"。

---

## 3. 属性体系（玩家）

| 属性 | 初始值 | 说明 |
|---|---|---|
| maxHp | 100 | 满血 |
| 内力上限 | （DEMO 阶段不用，留扩展） | — |
| 银两 | 每回合 +10 | 用于购买/刷新 |
| 当前段位 (tier) | 1 | 决定对手池和商店品阶 |

### 3.1 段位与节奏
| 回合 | 段位 tier | 商店品阶 | 银两收入 | PVP |
|---|---|---|---|---|
| 1 | 黄 | 1 | 10 | — |
| 2 | 黄 | 1 | 12 | ✓ |
| 3 | 玄 | 1~2 | 14 | — |
| 4 | 玄 | 2 | 16 | ✓ |
| 5 | 地 | 2 | 18 | — |
| 6 | 地 | 2~3 | 20 | ✓ |
| 7 | 地 | 3 | 22 | ✓ (决赛) |

刷新商店 1 两/次，卖出物品返还 50%。

---

## 4. 示例物品表（12 个，覆盖核心机制）

### 黄阶（tier 1）

| ID | 名称 | size | cd | 效果 | 说明 |
|---|---|---|---|---|---|
| t1_jian | 青锋剑 | 1 | 3.0s | 伤害 8 | 基础物品，平稳输出 |
| t1_zhang | 罗汉拳 | 1 | 2.0s | 伤害 5 | 快速小伤害 |
| t1_dan | 金疮药 | 1 | 4.0s | 回血 10 | 续航 |
| t1_dart | 柳叶飞镖 | 1 | 1.5s | 伤害 3 | 极快，配合加速强 |

### 玄阶（tier 2）

| ID | 名称 | size | cd | 效果 | 说明 |
|---|---|---|---|---|---|
| t2_dujian | 见血封喉 | 1 | 5.0s | 中毒 +2 | DOT 流核心 |
| t2_neigong | 易筋经 | 2 | — | 被动：相邻"剑/掌"类 -15% cd；自身每 3s 回 5 hp | 第一个 passive |
| t2_qinggong | 凌波微步 | 1 | 6.0s | 自身加速 +1 持续 4s | 速攻流 |
| t2_jindan | 大还丹 | 1 | 5.0s | 回血 15 + 护盾 10 | 防御核心 |

### 地阶（tier 3）

| ID | 名称 | size | cd | 效果 | 说明 |
|---|---|---|---|---|---|
| t3_dujing | 化骨绵掌 | 2 | 7.0s | 伤害 15（破甲）+ 内伤 +3 | 破盾+DOT |
| t3_jiandao | 独孤九剑 | 2 | 4.0s | 伤害 12，每次触发额外触发一次相邻剑类 | 剑流毕业 |
| t3_huoyan | 火云掌 | 2 | 5.0s | 伤害 10 + 内伤 +5 | 灼烧流毕业 |
| t3_xinfa | 北冥神功 | 2 | — | 被动：每次受击恢复伤害 30% 为护盾（上限 30） | 防御毕业 |

---

## 5. Build 原型（验证平衡）

| 流派 | 推荐组合 | 思路 |
|---|---|---|
| **剑客流** | 独孤九剑 + 青锋剑×2 + 易筋经 + 大还丹 | 易筋经降剑 cd，触发链刷脸 |
| **毒掌流** | 化骨绵掌 + 见血封喉×2 + 金疮药 + 大还丹 | 拖到 DOT 收割 |
| **灼烧速攻** | 火云掌 + 柳叶飞镖×2 + 凌波微步 + 大还丹 | 高频触发+灼烧叠层 |
| **续航坦** | 北冥神功 + 易筋经 + 大还丹×2 + 青锋剑 | 拖时间靠 30s 比血量 |

预期：4 个流派两两对战胜率应在 40–60% 区间，若出现 70%+ 则需调整数值。

---

## 6. PVP 数据结构

### 6.1 上传的"武林档案"
```json
{
  "playerId": "anon_xxx",
  "nickname": "无名小卒",
  "tier": 2,
  "round": 4,
  "maxHp": 100,
  "items": [
    { "id": "t2_dujian", "slot": 0 },
    { "id": "t1_jian",   "slot": 1 },
    { "id": "t2_neigong","slot": 2 },  // size=2，占 2,3
    { "id": "t1_dan",    "slot": 4 }
  ],
  "createdAt": 1234567890
}
```

### 6.2 后端接口
- `POST /api/loadout` — 玩家每个 PVP 回合结束时上传当前 build
- `GET /api/opponent?tier=N` — 随机返回一份同 tier 的档案
- 池子为空时回退到内置 10 个 NPC 档案（数据写死在前端兜底）

### 6.3 防滥用（DEMO 阶段最低限度）
- 单 IP 每分钟最多 30 次请求
- loadout 体积上限 2KB
- 不做账号鉴权，匿名 ID 在 localStorage

---

## 7. 数值校准目标

战斗时长目标：**8–20 秒**（太短无观赏性，太长无聊）。
- 30s 超时局占比应 < 10%
- 平均双方触发次数 8–15 次
- 单个物品对总输出贡献占比 < 50%（防一柱擎天）

---

## 8. 待回答问题（实现前再决定）

1. **加速/减速的具体公式**：建议 `tickRate = 1 + 0.3 * (haste - slow)`，下限 0.3，上限 2.5。
2. **是否做"暴击"**：DEMO 不做，保持确定性，方便调试与回放。
3. **战斗回放**：日志数组可序列化，方便复盘和后续战报分享。
4. **同步 vs 异步动画**：先写演算器（纯函数），UI 用 setInterval 按日志播放即可。

---

## 9. 下一步

数据文档过审后进入第二阶段：搭项目骨架（Vite+TS+React+Cloudflare Workers），核心交付：
- `src/sim/` 战斗演算器（纯 TS，可单测）
- `src/data/items.ts` 物品配置（直接用本文 §4 表）
- 最小 UI：场地预览 + "开打"按钮 + 战斗日志展示
- 用 4 个原型 build 互相对打，验证平衡
