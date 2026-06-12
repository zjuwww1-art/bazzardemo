import React, { useEffect, useRef, useState } from 'react'
import { SYMBOLS, rollShopSlots, RARITY_COLOR } from '../data/symbols'
import { RENTS, SHOP_AFTER, SHOP_PRICE, SKIP_BONUS } from '../data/rents'
import { spin, settle, COLS, ROWS, CELLS } from '../sim/spin'
import { Tip } from '../../ui/tooltip'

type Phase = 'idle' | 'spinning' | 'settled' | 'shop' | 'win' | 'lose'

interface State {
  round: number               // 1..10
  pool: string[]              // 玩家拥有的符号池
  money: number               // 累计已存银两（跨局保留？我们选不保留，每局清零结算）
  layout: string[]            // 当前 5x4 布局
  gains: number[]             // 每格收益
  explain: string[]           // 每格说明
  thisSpinTotal: number       // 本局收入
  phase: Phase
  shopOffers: string[]        // 商店当前 3 选 1
  log: string[]
  // 跨局累积：用于 periodic 类
  globalAppear: Record<string, number>
}

const INITIAL_POOL = ['copper','copper','copper','copper','copper','jade','jade','silver']

function initial(): State {
  return {
    round: 1,
    pool: INITIAL_POOL.slice(),
    money: 0,
    layout: Array(CELLS).fill('copper'),
    gains: Array(CELLS).fill(0),
    explain: Array(CELLS).fill(''),
    thisSpinTotal: 0,
    phase: 'idle',
    shopOffers: [],
    log: [],
    globalAppear: {},
  }
}

export function LandlordGame() {
  const [st, setSt] = useState<State>(initial)
  const [revealed, setRevealed] = useState<Set<number>>(new Set())
  const [floatTexts, setFloatTexts] = useState<Array<{i:number; text:string; key:number}>>([])
  const timersRef = useRef<number[]>([])
  const keyRef = useRef(0)

  useEffect(() => () => {
    timersRef.current.forEach(clearTimeout)
  }, [])

  function clearTimers() {
    timersRef.current.forEach(clearTimeout)
    timersRef.current = []
  }

  function startSpin() {
    clearTimers()
    setSt(s => {
      const newLayout = spin(s.pool)
      const counter = { globalAppear: { ...s.globalAppear }, rentRound: s.round }
      const result = settle(newLayout, Math.random, counter)
      // 演出阶段先不暴露结果数字
      // 但要立即保存进 state 以便回放
      const next: State = {
        ...s,
        layout: newLayout,
        gains: result.perCellGain,
        explain: result.perCellExplain,
        thisSpinTotal: result.total,
        phase: 'spinning',
        globalAppear: counter.globalAppear,
      }
      // 依次揭示动画：每格 60ms 揭示
      setRevealed(new Set())
      setFloatTexts([])
      const order = Array.from({ length: CELLS }, (_, i) => i)
      // 按列从左到右"老虎机"风格
      order.sort((a,b) => {
        const ca = a % COLS, ra = Math.floor(a / COLS)
        const cb = b % COLS, rb = Math.floor(b / COLS)
        return ca - cb || ra - rb
      })
      order.forEach((idx, k) => {
        const t = window.setTimeout(() => {
          setRevealed(prev => {
            const ns = new Set(prev)
            ns.add(idx)
            return ns
          })
        }, 60 + k * 35)
        timersRef.current.push(t as unknown as number)
      })
      // 揭示完毕后逐格飘字
      const spinDoneAt = 60 + (CELLS - 1) * 35 + 250
      order.forEach((idx, k) => {
        const t = window.setTimeout(() => {
          const gain = result.perCellGain[idx]
          if (gain === 0) return
          const key = ++keyRef.current
          setFloatTexts(prev => [...prev, { i: idx, text: `+${gain}`, key }])
          // 4 秒后清掉飘字（让用户看完整 run）
          const t2 = window.setTimeout(() => {
            setFloatTexts(prev => prev.filter(f => f.key !== key))
          }, 2400)
          timersRef.current.push(t2 as unknown as number)
        }, spinDoneAt + k * 70)
        timersRef.current.push(t as unknown as number)
      })
      const settleAt = spinDoneAt + CELLS * 70 + 200
      const finalT = window.setTimeout(() => onSpinSettled(result.total), settleAt)
      timersRef.current.push(finalT as unknown as number)
      return next
    })
  }

  function onSpinSettled(total: number) {
    setSt(s => {
      const rent = RENTS[s.round - 1]
      const after = s.money + total
      const passed = after >= rent
      const newLog = [...s.log, `第 ${s.round} 局：收入 ${total} 两 · 租金 ${rent} 两 · ${passed ? '通过' : '欠租'}`]
      if (!passed) {
        return { ...s, money: after, phase: 'lose', log: newLog }
      }
      // 通过：扣租金
      const remain = after - rent
      // 第 10 局通关
      if (s.round === 10) {
        return { ...s, money: remain, phase: 'win', log: [...newLog, '已通关！'] }
      }
      // 决定接下来：开商店 or 进入下一局空闲
      const openShop = SHOP_AFTER.has(s.round)
      if (openShop) {
        const offers = rollShopSlots(Math.random, 3, [])
        return { ...s, money: remain, phase: 'shop', shopOffers: offers, log: newLog }
      }
      return { ...s, money: remain, round: s.round + 1, phase: 'idle', log: newLog }
    })
  }

  function buy(idx: number) {
    setSt(s => {
      if (s.money < SHOP_PRICE) return s
      const id = s.shopOffers[idx]
      return {
        ...s,
        pool: [...s.pool, id],
        money: s.money - SHOP_PRICE,
        shopOffers: s.shopOffers.filter((_, i) => i !== idx),
        log: [...s.log, `购入 ${SYMBOLS[id].name}`],
      }
    })
  }

  function skipShop() {
    setSt(s => ({
      ...s,
      money: s.money + SKIP_BONUS,
      shopOffers: [],
      round: s.round + 1,
      phase: 'idle',
      log: [...s.log, `跳过商店 +${SKIP_BONUS} 两`],
    }))
  }

  function leaveShop() {
    setSt(s => ({
      ...s,
      shopOffers: [],
      round: s.round + 1,
      phase: 'idle',
      log: [...s.log, '离开商店'],
    }))
  }

  function restart() {
    clearTimers()
    setRevealed(new Set())
    setFloatTexts([])
    setSt(initial())
  }

  const rent = RENTS[Math.min(st.round - 1, RENTS.length - 1)]
  const rentReached = st.money >= rent

  return (
    <div className="landlord">
      <div className="landHeader">
        <div>
          <span className="title">幸运武侠房东</span>
          <span className="subtitle">转轴肉鸽 · 10 局通关</span>
        </div>
        <div className="landStats">
          <Stat label="局数" value={`${Math.min(st.round, 10)} / 10`} />
          <Stat label="本局租金" value={`${rent} 两`} color={rentReached ? 'var(--green)' : 'var(--red)'} />
          <Stat label="存银" value={`${st.money} 两`} color="var(--gold)" />
          <Stat label="符号" value={`${st.pool.length}`} />
        </div>
      </div>

      <div className="landBoard">
        <div className="reels">
          {st.layout.map((id, i) => (
            <Cell
              key={i}
              id={id}
              revealed={revealed.has(i)}
              gain={st.gains[i]}
              explain={st.explain[i]}
              eaten={st.gains[i] === 0 && st.explain[i] === '已被吞噬'}
            />
          ))}
          {floatTexts.map(f => (
            <div
              key={f.key}
              className="floatGain"
              style={{
                left: `${(f.i % COLS) * 20 + 10}%`,
                top: `${Math.floor(f.i / COLS) * 25 + 8}%`,
              }}
            >{f.text}</div>
          ))}
        </div>

        <div className="landSide">
          <button
            className="primary spinBtn"
            onClick={startSpin}
            disabled={st.phase === 'spinning' || st.phase === 'shop' || st.phase === 'win' || st.phase === 'lose'}
          >
            {st.phase === 'spinning' ? '转动中…' : st.phase === 'settled' ? '重新转动' : '转 动'}
          </button>
          {st.phase === 'win' && (
            <div className="resultBox win">
              通关！<br/>
              <span style={{fontSize:14,color:'var(--text-dim)'}}>剩余 {st.money} 两</span>
              <button onClick={restart} style={{marginTop: 12, width: '100%'}}>再来一把</button>
            </div>
          )}
          {st.phase === 'lose' && (
            <div className="resultBox lose">
              欠租被赶走<br/>
              <span style={{fontSize:14,color:'var(--text-dim)'}}>撑过了 {st.round - 1} 局</span>
              <button onClick={restart} style={{marginTop: 12, width: '100%'}}>再战</button>
            </div>
          )}

          <h3 style={{marginTop: 18, marginBottom: 6, fontSize: 14}}>我的符号池</h3>
          <PoolView pool={st.pool} />

          <h3 style={{marginTop: 14, marginBottom: 6, fontSize: 14}}>事件日志</h3>
          <div className="landLog">
            {st.log.length === 0 && <div className="row" style={{color:'var(--text-dim)'}}>点「转动」开始……</div>}
            {st.log.slice().reverse().map((r, i) => <div key={i} className="row">{r}</div>)}
          </div>
        </div>
      </div>

      {st.phase === 'shop' && (
        <div className="shopOverlay" onClick={(e) => { if (e.target === e.currentTarget) leaveShop() }}>
          <div className="shopBox">
            <h2>客栈商市</h2>
            <div className="shopSub">每件 {SHOP_PRICE} 两 · 你当前 {st.money} 两</div>
            <div className="shopOffers">
              {st.shopOffers.map((id, i) => {
                const def = SYMBOLS[id]
                const afford = st.money >= SHOP_PRICE
                return (
                  <Tip key={i} content={<SymbolTipContent id={id} />}>
                    <div
                      className={`shopCard ${afford?'':'no'}`}
                      onClick={() => afford && buy(i)}
                      style={{ borderColor: RARITY_COLOR[def.rarity] }}
                    >
                      <div className="shopEmoji">{def.emoji}</div>
                      <div className="shopName" style={{color: RARITY_COLOR[def.rarity]}}>{def.name}</div>
                      <div className="shopRarity">{def.rarity}</div>
                      <div className="shopPrice">{SHOP_PRICE} 两</div>
                    </div>
                  </Tip>
                )
              })}
              {st.shopOffers.length === 0 && <div style={{color:'var(--text-dim)'}}>已无可购符号</div>}
            </div>
            <div className="shopActions">
              <button onClick={skipShop}>跳过 +{SKIP_BONUS} 两</button>
              <button className="primary" onClick={leaveShop}>离开</button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

function Stat({ label, value, color }: { label: string; value: string; color?: string }) {
  return (
    <div className="stat">
      <div className="statLabel">{label}</div>
      <div className="statValue" style={color ? { color } : undefined}>{value}</div>
    </div>
  )
}

function Cell({ id, revealed, gain, explain, eaten }: { id: string; revealed: boolean; gain: number; explain: string; eaten: boolean }) {
  const def = SYMBOLS[id]
  const cls = `reelCell ${revealed?'reveal':'spin'} ${eaten?'eaten':''}`
  return (
    <Tip content={<SymbolTipContent id={id} live={revealed ? { gain, explain } : undefined} />}>
      <div className={cls} style={{ borderColor: RARITY_COLOR[def.rarity] }}>
        <div className="reelEmoji">{def.emoji}</div>
        <div className="reelName">{def.name}</div>
      </div>
    </Tip>
  )
}

function PoolView({ pool }: { pool: string[] }) {
  // 聚合相同符号
  const counts: Record<string, number> = {}
  pool.forEach(id => { counts[id] = (counts[id] ?? 0) + 1 })
  const entries = Object.entries(counts).sort((a,b) => b[1]-a[1])
  return (
    <div className="poolGrid">
      {entries.map(([id, n]) => {
        const def = SYMBOLS[id]
        return (
          <Tip key={id} content={<SymbolTipContent id={id} />}>
            <div className="poolChip" style={{borderColor: RARITY_COLOR[def.rarity]}}>
              <span className="poolEmoji">{def.emoji}</span>
              <span className="poolName">{def.name}</span>
              <span className="poolCount">×{n}</span>
            </div>
          </Tip>
        )
      })}
    </div>
  )
}

function SymbolTipContent({ id, live }: { id: string; live?: { gain: number; explain: string } }) {
  const def = SYMBOLS[id]
  return (
    <div className="tipContent">
      <div className="tipHeader">
        <span className="tipName" style={{color: RARITY_COLOR[def.rarity]}}>{def.emoji} {def.name}</span>
        <span className="tipMeta">{def.rarity}阶 · 基础 {def.base}</span>
      </div>
      <div className="tipDivider" />
      <div className="tipRow">{def.desc}</div>
      {def.tags.length > 0 && (
        <div className="tipTags">
          {def.tags.map(t => <span key={t} className="tipTag">#{t}</span>)}
        </div>
      )}
      {live && (
        <div className="tipPassive" style={{marginTop: 8}}>
          本格产出：<b>{live.gain}</b> 两<br/>
          <span style={{color:'var(--text-dim)', fontSize: 11}}>{live.explain}</span>
        </div>
      )}
    </div>
  )
}
