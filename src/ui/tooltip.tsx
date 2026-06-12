import React, { useState, useRef, useEffect } from 'react'
import type { ItemDef, Effect, Passive } from '../sim/types'

// 通用 Tooltip：把事件挂到子元素本身，避免额外 div 破坏布局
export function Tip({ content, children }: { content: React.ReactNode; children: React.ReactElement }) {
  const [show, setShow] = useState(false)
  const [pos, setPos] = useState<{ left: number; top: number; placeBelow: boolean }>({ left: 0, top: 0, placeBelow: false })
  const ref = useRef<HTMLElement | null>(null)

  function updatePos() {
    const el = ref.current
    if (!el) return
    const rect = el.getBoundingClientRect()
    const placeBelow = rect.top < 240
    setPos({
      left: rect.left + rect.width / 2,
      top: placeBelow ? rect.bottom + 8 : rect.top - 8,
      placeBelow,
    })
  }

  useEffect(() => {
    if (!show) return
    updatePos()
    const handler = () => updatePos()
    window.addEventListener('scroll', handler, true)
    window.addEventListener('resize', handler)
    return () => {
      window.removeEventListener('scroll', handler, true)
      window.removeEventListener('resize', handler)
    }
  }, [show])

  const childProps = children.props as any
  const enhanced = React.cloneElement(children, {
    ref: (node: HTMLElement) => { ref.current = node },
    onMouseEnter: (e: any) => { setShow(true); childProps.onMouseEnter?.(e) },
    onMouseLeave: (e: any) => { setShow(false); childProps.onMouseLeave?.(e) },
  } as any)

  return (
    <>
      {enhanced}
      {show && (
        <div
          className={`tipBox ${pos.placeBelow ? 'below' : 'above'}`}
          style={{ left: pos.left, top: pos.top }}
        >
          {content}
        </div>
      )}
    </>
  )
}

// 格式化单条效果
function fmtEffect(e: Effect): string {
  switch (e.kind) {
    case 'damage': return `造成 ${e.amount} 点伤害${e.pierce ? '（无视护盾）' : ''}`
    case 'heal':   return `回复 ${e.amount} 点生命`
    case 'shield': return `获得 ${e.amount} 点护盾`
    case 'poison': return `使敌人中毒 +${e.stacks} 层`
    case 'burn':   return `使敌人内伤 +${e.stacks} 层`
    case 'haste':  return `自身加速 ${e.duration}s（+${e.stacks}层）`
    case 'slow':   return `敌人减速 ${e.duration}s（+${e.stacks}层）`
    case 'triggerAdjacentTag': return `触发相邻所有「${e.tag}」类物品的效果`
  }
}

function fmtPassive(p: Passive): string {
  switch (p.kind) {
    case 'adjacentCdReduce': return `光环：相邻「${p.tag}」类物品冷却 -${(p.percent*100).toFixed(0)}%`
    case 'periodicHeal':     return `光环：每 ${p.interval}s 回复 ${p.amount} 点生命`
    case 'damageToShield':   return `光环：受击时将 ${(p.percent*100).toFixed(0)}% 伤害转为护盾（上限 ${p.cap}）`
  }
}

const TIER_NAME = { 1: '黄阶', 2: '玄阶', 3: '地阶' } as const
const TIER_COLOR = { 1: '#c9a96e', 2: '#5a8cb8', 3: '#a07ab8' } as const

export function ItemTip({ def }: { def: ItemDef }) {
  return (
    <div className="tipContent">
      <div className="tipHeader">
        <span className="tipName" style={{ color: TIER_COLOR[def.tier] }}>{def.name}</span>
        <span className="tipMeta">{TIER_NAME[def.tier]} · {def.category} · {def.size}格</span>
      </div>
      <div className="tipDivider" />
      <div className="tipRow"><span className="tipLabel">冷却：</span>{def.cooldown > 0 ? `${def.cooldown}s` : '被动'}</div>
      {def.effects.length > 0 && (
        <div className="tipRow">
          <span className="tipLabel">效果：</span>
          <ul className="tipList">
            {def.effects.map((e, i) => <li key={i}>{fmtEffect(e)}</li>)}
          </ul>
        </div>
      )}
      {def.passive && (
        <div className="tipRow tipPassive">{fmtPassive(def.passive)}</div>
      )}
      {def.tags.length > 0 && (
        <div className="tipTags">
          {def.tags.map((t) => <span key={t} className="tipTag">#{t}</span>)}
        </div>
      )}
      <div className="tipDesc">{def.desc}</div>
    </div>
  )
}

// 状态徽章 tooltip
export const BADGE_INFO: Record<string, { title: string; desc: string; color: string }> = {
  poison: {
    title: '中毒',
    color: '#a07ab8',
    desc: '每秒扣血量等于当前中毒层数。不随时间衰减，可被多次叠加。',
  },
  burn: {
    title: '内伤',
    color: '#c4513d',
    desc: '每秒扣血量等于当前内伤层数。可与中毒同时存在叠加伤害。',
  },
  haste: {
    title: '加速',
    color: '#6b9c5a',
    desc: '自身所有物品冷却推进速度提高 30%（每层），持续期间生效。',
  },
  slow: {
    title: '减速',
    color: '#888',
    desc: '自身所有物品冷却推进速度降低 30%（每层），持续期间生效。',
  },
  shield: {
    title: '护体真气',
    color: '#5a8cb8',
    desc: '在生命之前承担伤害。被"破甲"类攻击直接穿透。',
  },
}

export function BadgeTip({ kind, children }: { kind: keyof typeof BADGE_INFO; children: React.ReactElement }) {
  const info = BADGE_INFO[kind]
  return (
    <Tip
      content={
        <div className="tipContent">
          <div className="tipName" style={{ color: info.color }}>{info.title}</div>
          <div className="tipDivider" />
          <div className="tipDesc" style={{ color: 'var(--text)' }}>{info.desc}</div>
        </div>
      }
    >
      {children}
    </Tip>
  )
}
