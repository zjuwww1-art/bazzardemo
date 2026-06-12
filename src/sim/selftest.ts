// 自测脚本：4 个原型 build 两两对战，打印胜负矩阵
import { simulate } from './simulate'
import { ALL_BUILDS } from '../data/builds'
import type { BattleEvent } from './types'

function fmtEvent(e: BattleEvent): string {
  const t = `[${e.t.toFixed(1).padStart(4, ' ')}s]`
  switch (e.kind) {
    case 'trigger': return `${t} ${e.side} 触发 slot${e.slot} ${e.itemId}`
    case 'damage':  return `${t} ${e.from}→${e.to} 伤害 ${e.amount}${e.pierce ? '(破)' : ''}`
    case 'heal':    return `${t} ${e.side} 回血 ${e.amount}`
    case 'shield':  return `${t} ${e.side} +护盾 ${e.amount.toFixed(1)}`
    case 'poison':  return `${t} ${e.side} 中毒 +${e.stacks}`
    case 'burn':    return `${t} ${e.side} 内伤 +${e.stacks}`
    case 'haste':   return `${t} ${e.side} 加速 +${e.stacks} (${e.duration}s)`
    case 'slow':    return `${t} ${e.side} 减速 +${e.stacks} (${e.duration}s)`
    case 'dot':     return `${t} ${e.side} DOT 毒${e.poisonDmg} 内伤${e.burnDmg}`
    case 'end':     return `${t} === ${e.winner} 胜（${e.reason}）===`
  }
}

function main() {
  console.log('\n===== 武林集市 战斗演算器 自测 =====\n')

  // 1. 详细日志：剑客 vs 毒掌
  console.log('--- 样例对战：剑客流 vs 毒掌流 ---')
  const sample = simulate(ALL_BUILDS[0], ALL_BUILDS[1])
  for (const e of sample.log) console.log(fmtEvent(e))
  console.log(`时长 ${sample.duration}s, A血 ${sample.finalHpA}, B血 ${sample.finalHpB}\n`)

  // 2. 两两对战矩阵 + 平衡报告
  const N = ALL_BUILDS.length
  const names = ALL_BUILDS.map((b) => b.nickname)
  const winMat: number[][] = Array.from({ length: N }, () => Array(N).fill(0))
  const durMat: number[][] = Array.from({ length: N }, () => Array(N).fill(0))

  for (let i = 0; i < N; i++) {
    for (let j = 0; j < N; j++) {
      if (i === j) continue
      const r = simulate(ALL_BUILDS[i], ALL_BUILDS[j])
      winMat[i][j] = r.winner === 'A' ? 1 : r.winner === 'B' ? 0 : 0.5
      durMat[i][j] = r.duration
    }
  }

  console.log('--- 胜负矩阵（行 vs 列，1=胜 0=负 0.5=平）---')
  const w = 10
  console.log(' '.repeat(w) + names.map((n) => n.padStart(w)).join(''))
  for (let i = 0; i < N; i++) {
    const row = names[i].padStart(w) + winMat[i].map((v, j) =>
      (i === j ? '—' : v.toString()).padStart(w)
    ).join('')
    console.log(row)
  }

  console.log('\n--- 时长矩阵（秒）---')
  console.log(' '.repeat(w) + names.map((n) => n.padStart(w)).join(''))
  for (let i = 0; i < N; i++) {
    const row = names[i].padStart(w) + durMat[i].map((v, j) =>
      (i === j ? '—' : v.toFixed(1)).padStart(w)
    ).join('')
    console.log(row)
  }

  // 3. 胜率汇总
  console.log('\n--- 胜率汇总 ---')
  for (let i = 0; i < N; i++) {
    let wins = 0, games = 0
    for (let j = 0; j < N; j++) {
      if (i === j) continue
      wins += winMat[i][j]
      games += 1
    }
    const rate = ((wins / games) * 100).toFixed(0)
    const flag = wins / games > 0.7 ? ' ⚠ 过强' : wins / games < 0.3 ? ' ⚠ 过弱' : ''
    console.log(`  ${names[i].padEnd(8)} 胜率 ${rate}%${flag}`)
  }

  // 4. 时长检查
  const allDur = durMat.flat().filter((d) => d > 0)
  const avg = allDur.reduce((a, b) => a + b, 0) / allDur.length
  const timeoutCount = allDur.filter((d) => d >= 30).length
  console.log(`\n--- 节奏检查 ---`)
  console.log(`  平均时长: ${avg.toFixed(1)}s (目标 8-20s)`)
  console.log(`  超时局: ${timeoutCount}/${allDur.length}`)
}

main()
