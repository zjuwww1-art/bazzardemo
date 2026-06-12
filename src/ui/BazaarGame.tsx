import React, { useEffect, useMemo, useRef, useState } from 'react'
import { simulate } from '../sim/simulate'
import { ALL_BUILDS } from '../data/builds'
import type { BattleEvent, BattleResult, Loadout } from '../sim/types'
import { getItem } from '../data/items'
import { Tip, ItemTip, BadgeTip } from './tooltip'

const SLOTS = 8

type Visual = {
  hpA: number; hpB: number; maxA: number; maxB: number
  shieldA: number; shieldB: number
  poisonA: number; poisonB: number
  burnA: number; burnB: number
  hasteA: number; hasteB: number
  slowA: number; slowB: number
  flashA: Set<number>; flashB: Set<number>
  // 每个 slot 上次触发的模拟时间（用于实时冷却条）
  lastTrigA: Record<number, number>
  lastTrigB: Record<number, number>
  rows: { text: string; cls: string }[]
  ended: boolean; winner?: 'A'|'B'|'draw'; reason?: string
}

// 复用战斗逻辑里的相邻 -CD 计算，给 UI 用一份近似版（不考虑 haste/slow，
// 因为冷却条只是视觉示意，速攻类 buff 的实际效果通过更密的触发动画体现）
function computeEffectiveCds(loadout: Loadout): Record<number, number> {
  const items = loadout.items.map(it => ({ slot: it.slot, def: getItem(it.id) }))
  const out: Record<number, number> = {}
  for (const it of items) {
    if (it.def.cooldown <= 0) continue
    let cd = it.def.cooldown
    const aStart = it.slot, aEnd = it.slot + it.def.size - 1
    for (const other of items) {
      if (other === it) continue
      const oStart = other.slot, oEnd = other.slot + other.def.size - 1
      const adjacent = aEnd + 1 === oStart || oEnd + 1 === aStart
      if (!adjacent) continue
      const p = other.def.passive
      if (p?.kind === 'adjacentCdReduce' && it.def.tags.includes(p.tag)) {
        cd *= (1 - p.percent)
      }
    }
    out[it.slot] = cd
  }
  return out
}

function renderField(
  loadout: Loadout,
  side: 'A'|'B',
  flashSet: Set<number>,
  lastTrig: Record<number, number>,
  effCds: Record<number, number>,
  currentT: number,
) {
  const items = [...loadout.items].sort((a,b)=>a.slot-b.slot)
  const occupied = new Map<number, { id: string; isHead: boolean }>()
  for (const it of items) {
    const def = getItem(it.id)
    occupied.set(it.slot, { id: it.id, isHead: true })
    if (def.size === 2) occupied.set(it.slot+1, { id: it.id, isHead: false })
  }
  const cells: React.ReactNode[] = []
  for (let i = 0; i < SLOTS; i++) {
    const occ = occupied.get(i)
    if (!occ) {
      cells.push(<div key={i} className="slot empty" />)
      continue
    }
    if (!occ.isHead) continue
    const def = getItem(occ.id)
    const tierCls = `tier${def.tier}`
    const flashCls = flashSet.has(i) ? ' flash' : ''
    const sizeCls = def.size === 2 ? ' size2' : ''

    // 冷却进度
    let pct = 0
    let cdLabel: string = def.cooldown > 0 ? `${def.cooldown}s` : '被动'
    if (def.cooldown > 0) {
      const cd = effCds[i] ?? def.cooldown
      const last = lastTrig[i] ?? 0
      const elapsed = Math.max(0, currentT - last)
      pct = Math.min(100, (elapsed / cd) * 100)
      const remain = Math.max(0, cd - elapsed)
      cdLabel = `${remain.toFixed(1)}s / ${cd.toFixed(1)}s`
    }

    cells.push(
      <Tip key={i} content={<ItemTip def={def} />}>
        <div className={`slot ${tierCls}${sizeCls}${flashCls}`}>
          <div className="slotName">{def.name}</div>
          <div className="slotCat">{def.category}·{def.tier}阶</div>
          <div className="slotCd">{cdLabel}</div>
          <div className="cdBar">
            <div className="cdFill" style={{width: `${pct}%`}} />
          </div>
        </div>
      </Tip>
    )
  }
  return <div className="field">{cells}</div>
}

function fmtRow(e: BattleEvent): { text: string; cls: string } {
  const t = `[${e.t.toFixed(1).padStart(4,' ')}s]`
  switch (e.kind) {
    case 'trigger': return { text: `${t} ${e.side} 发动 ${getItem(e.itemId).name}`, cls: '' }
    case 'damage': return {
      text: `${t} ${e.from}→${e.to} 伤害 ${e.amount}${e.pierce?'(破甲)':''}`,
      cls: e.from === 'A' ? 'dmgA' : 'dmgB',
    }
    case 'heal': return { text: `${t} ${e.side} 回血 +${e.amount}`, cls: '' }
    case 'shield': return { text: `${t} ${e.side} 护盾 +${e.amount.toFixed(0)}`, cls: '' }
    case 'poison': return { text: `${t} ${e.side} 中毒 +${e.stacks}`, cls: '' }
    case 'burn': return { text: `${t} ${e.side} 内伤 +${e.stacks}`, cls: '' }
    case 'haste': return { text: `${t} ${e.side} 加速 ${e.duration}s`, cls: '' }
    case 'slow': return { text: `${t} ${e.side} 减速 ${e.duration}s`, cls: '' }
    case 'dot': return { text: `${t} ${e.side} 持续伤害 毒${e.poisonDmg} 内伤${e.burnDmg}`, cls: '' }
    case 'end': return { text: `${t} === ${e.winner === 'draw' ? '平局' : e.winner+' 胜'} (${e.reason}) ===`, cls: 'end' }
  }
}

export function BazaarGame() {
  const [pickA, setPickA] = useState(0)
  const [pickB, setPickB] = useState(1)
  const [playing, setPlaying] = useState(false)
  const [speed, setSpeed] = useState(1)
  const [vis, setVis] = useState<Visual>(() => buildInitial(ALL_BUILDS[0], ALL_BUILDS[1]))
  const [currentT, setCurrentT] = useState(0)
  const cancelRef = useRef<number | null>(null)

  const A = ALL_BUILDS[pickA]
  const B = ALL_BUILDS[pickB]

  const effCdA = useMemo(() => computeEffectiveCds(A), [A])
  const effCdB = useMemo(() => computeEffectiveCds(B), [B])

  useEffect(() => {
    stopPlayback()
    setVis(buildInitial(A, B))
    setCurrentT(0)
  }, [pickA, pickB])

  function stopPlayback() {
    if (cancelRef.current != null) {
      clearTimeout(cancelRef.current)
      cancelRef.current = null
    }
    setPlaying(false)
  }

  function fight() {
    const result = simulate(A, B)
    setVis(buildInitial(A, B))
    setCurrentT(0)
    setPlaying(true)
    playLog(result, A, B, speed, (v, t) => { setVis(v); setCurrentT(t) }, () => setPlaying(false), cancelRef)
  }

  return (
    <>
      <div className="header">
        <div>
          <span className="title">武林集市</span>
          <span className="subtitle">放置战斗 DEMO · v0.1</span>
        </div>
        <div>
          <span className="label">速度</span>
          {[1,2,4].map(s => (
            <button key={s} onClick={()=>setSpeed(s)}
              style={{marginLeft: 4, opacity: speed===s?1:0.5}}>{s}×</button>
          ))}
        </div>
      </div>

      <div className="builds">
        <span className="label">己方 (A):</span>
        {ALL_BUILDS.map((b, i) => (
          <Tip key={i} content={<BuildTipContent loadout={b} />}>
            <div className={`buildPick ${pickA===i?'active':''}`} onClick={()=>setPickA(i)}>{b.nickname}</div>
          </Tip>
        ))}
      </div>
      <div className="builds">
        <span className="label">对手 (B):</span>
        {ALL_BUILDS.map((b, i) => (
          <Tip key={i} content={<BuildTipContent loadout={b} />}>
            <div className={`buildPick ${pickB===i?'active':''}`} onClick={()=>setPickB(i)}>{b.nickname}</div>
          </Tip>
        ))}
      </div>

      <div className="stage">
        <SideView side="A" loadout={A} vis={vis} effCds={effCdA} currentT={currentT} />
        <div className="vs">VS</div>
        <SideView side="B" loadout={B} vis={vis} effCds={effCdB} currentT={currentT} />
      </div>

      <div className="controls">
        <button className="primary" onClick={fight} disabled={playing}>
          {playing ? '激战中…' : '开打！'}
        </button>
        <div className="timer">{currentT.toFixed(1)}s</div>
        <button onClick={stopPlayback} disabled={!playing}>停止</button>
      </div>

      {vis.ended && (
        <div className={`result ${vis.winner === 'A' ? 'win' : vis.winner === 'B' ? 'lose' : ''}`}>
          {vis.winner === 'draw' ? '— 平局 —' :
           vis.winner === 'A' ? '胜！' : '败北'}
          <div style={{fontSize: 14, color: 'var(--text-dim)', marginTop: 4}}>{vis.reason}</div>
        </div>
      )}

      <div className="log">
        {vis.rows.length === 0 && <div className="row">点击「开打」开始演武……</div>}
        {vis.rows.map((r, i) => (
          <div key={i} className={`row ${r.cls}`}>{r.text}</div>
        ))}
      </div>
    </>
  )
}

function BuildTipContent({ loadout }: { loadout: Loadout }) {
  return (
    <div className="tipContent">
      <div className="tipName" style={{color: 'var(--gold)'}}>{loadout.nickname}</div>
      <div className="tipMeta">{loadout.tier} 段 · {loadout.maxHp} HP</div>
      <div className="tipDivider" />
      <ul className="tipList">
        {loadout.items.map((it, i) => {
          const d = getItem(it.id)
          return <li key={i}>{d.name} <span style={{color:'var(--text-dim)'}}>· {d.tier}阶 · {d.cooldown>0?`${d.cooldown}s`:'被动'}</span></li>
        })}
      </ul>
    </div>
  )
}

function SideView({ side, loadout, vis, effCds, currentT }: {
  side: 'A'|'B', loadout: Loadout, vis: Visual,
  effCds: Record<number, number>, currentT: number,
}) {
  const hp = side==='A' ? vis.hpA : vis.hpB
  const max = side==='A' ? vis.maxA : vis.maxB
  const sh = side==='A' ? vis.shieldA : vis.shieldB
  const poison = side==='A' ? vis.poisonA : vis.poisonB
  const burn = side==='A' ? vis.burnA : vis.burnB
  const haste = side==='A' ? vis.hasteA : vis.hasteB
  const slow = side==='A' ? vis.slowA : vis.slowB
  const flashSet = side==='A' ? vis.flashA : vis.flashB
  const lastTrig = side==='A' ? vis.lastTrigA : vis.lastTrigB
  const hpPct = Math.max(0, (hp/max)*100)
  const shPct = Math.min(100, (sh/max)*100)
  return (
    <div className={`side ${side==='B'?'right':''}`}>
      <div className="nameRow">
        <span className="nickname">{loadout.nickname}</span>
        <span className="tier">{loadout.tier} 段</span>
      </div>
      <Tip content={
        <div className="tipContent">
          <div className="tipName" style={{color: 'var(--gold)'}}>生命 / 护盾</div>
          <div className="tipDivider" />
          <div>当前生命：{Math.ceil(hp)} / {max}</div>
          {sh > 0 && <div>护体真气：{Math.ceil(sh)}（优先承伤，破甲穿透）</div>}
        </div>
      }>
        <div className="hpBar">
          <div className="hpFill" style={{width: `${hpPct}%`}} />
          {sh > 0 && <div className="shieldBar" style={{width: `${shPct}%`}} />}
          <div className="hpText">{Math.ceil(hp)} / {max}{sh>0?` (+${Math.ceil(sh)})`:''}</div>
        </div>
      </Tip>
      <div className="dots">
        {poison > 0 && (
          <BadgeTip kind="poison"><span className="dot poison">毒 {poison}</span></BadgeTip>
        )}
        {burn > 0 && (
          <BadgeTip kind="burn"><span className="dot burn">内伤 {burn}</span></BadgeTip>
        )}
        {haste > 0 && (
          <BadgeTip kind="haste"><span className="dot haste">加速</span></BadgeTip>
        )}
        {slow > 0 && (
          <BadgeTip kind="slow"><span className="dot slow">减速</span></BadgeTip>
        )}
      </div>
      {renderField(loadout, side, flashSet, lastTrig, effCds, currentT)}
    </div>
  )
}

function buildInitial(A: Loadout, B: Loadout): Visual {
  return {
    hpA: A.maxHp, hpB: B.maxHp, maxA: A.maxHp, maxB: B.maxHp,
    shieldA: 0, shieldB: 0,
    poisonA: 0, poisonB: 0, burnA: 0, burnB: 0,
    hasteA: 0, hasteB: 0, slowA: 0, slowB: 0,
    flashA: new Set(), flashB: new Set(),
    lastTrigA: {}, lastTrigB: {},
    rows: [], ended: false,
  }
}

function playLog(
  result: BattleResult,
  A: Loadout, B: Loadout,
  speed: number,
  onUpdate: (v: Visual, t: number) => void,
  onDone: () => void,
  cancelRef: React.MutableRefObject<number | null>,
) {
  const v: Visual = buildInitial(A, B)
  let i = 0
  const logs = result.log
  const startReal = performance.now()
  const flashClears: Array<{ at: number; side: 'A'|'B'; slot: number }> = []

  function step() {
    const realElapsed = (performance.now() - startReal) / 1000
    const simT = realElapsed * speed
    for (let k = flashClears.length - 1; k >= 0; k--) {
      if (simT >= flashClears[k].at) {
        const { side, slot } = flashClears[k]
        const s = side === 'A' ? v.flashA : v.flashB
        s.delete(slot)
        flashClears.splice(k, 1)
      }
    }
    while (i < logs.length && logs[i].t <= simT + 1e-9) {
      const e = logs[i++]
      applyEvent(v, e)
    }
    v.flashA = new Set(v.flashA)
    v.flashB = new Set(v.flashB)
    // 浅拷贝 lastTrig 以触发更新
    v.lastTrigA = { ...v.lastTrigA }
    v.lastTrigB = { ...v.lastTrigB }
    onUpdate({ ...v }, Math.min(simT, result.duration))

    if (i >= logs.length && flashClears.length === 0) {
      onDone()
      cancelRef.current = null
      return
    }
    cancelRef.current = window.setTimeout(step, 30) as unknown as number
  }

  function applyEvent(v: Visual, e: BattleEvent) {
    v.rows.push(fmtRow(e))
    switch (e.kind) {
      case 'trigger': {
        const s = e.side === 'A' ? v.flashA : v.flashB
        s.add(e.slot)
        flashClears.push({ at: e.t + 0.35, side: e.side, slot: e.slot })
        // 记录触发时间用于冷却条
        if (e.side === 'A') v.lastTrigA[e.slot] = e.t
        else v.lastTrigB[e.slot] = e.t
        break
      }
      case 'damage': {
        if (e.to === 'A') {
          if (!e.pierce && v.shieldA > 0) {
            const abs = Math.min(v.shieldA, e.amount)
            v.shieldA -= abs
            v.hpA = Math.max(0, v.hpA - (e.amount - abs))
          } else { v.hpA = Math.max(0, v.hpA - e.amount) }
        } else {
          if (!e.pierce && v.shieldB > 0) {
            const abs = Math.min(v.shieldB, e.amount)
            v.shieldB -= abs
            v.hpB = Math.max(0, v.hpB - (e.amount - abs))
          } else { v.hpB = Math.max(0, v.hpB - e.amount) }
        }
        break
      }
      case 'heal':
        if (e.side === 'A') v.hpA = Math.min(v.maxA, v.hpA + e.amount)
        else v.hpB = Math.min(v.maxB, v.hpB + e.amount)
        break
      case 'shield':
        if (e.side === 'A') v.shieldA += e.amount
        else v.shieldB += e.amount
        break
      case 'poison':
        if (e.side === 'A') v.poisonA += e.stacks
        else v.poisonB += e.stacks
        break
      case 'burn':
        if (e.side === 'A') v.burnA += e.stacks
        else v.burnB += e.stacks
        break
      case 'haste':
        if (e.side === 'A') v.hasteA = Math.max(v.hasteA, e.duration)
        else v.hasteB = Math.max(v.hasteB, e.duration)
        break
      case 'slow':
        if (e.side === 'A') v.slowA = Math.max(v.slowA, e.duration)
        else v.slowB = Math.max(v.slowB, e.duration)
        break
      case 'dot':
        if (e.side === 'A') v.hpA = Math.max(0, v.hpA - e.poisonDmg - e.burnDmg)
        else v.hpB = Math.max(0, v.hpB - e.poisonDmg - e.burnDmg)
        break
      case 'end':
        v.ended = true
        v.winner = e.winner
        v.reason = e.reason
        break
    }
  }

  step()
}
