// 4 个原型 Build —— 对应设计文档 §5
import type { Loadout } from '../sim/types'

export const BUILD_SWORD: Loadout = {
  playerId: 'proto_sword',
  nickname: '剑客流',
  tier: 3, round: 7, maxHp: 100,
  items: [
    { id: 't1_jian',    slot: 0 },
    { id: 't3_jiandao', slot: 1 }, // size=2 → 占 1,2
    { id: 't1_jian',    slot: 3 },
    { id: 't2_neigong', slot: 4 }, // size=2 → 占 4,5
    { id: 't2_jindan',  slot: 6 },
  ],
}

export const BUILD_POISON: Loadout = {
  playerId: 'proto_poison',
  nickname: '毒掌流',
  tier: 3, round: 7, maxHp: 100,
  items: [
    { id: 't3_dujing',  slot: 0 }, // size=2
    { id: 't2_dujian',  slot: 2 },
    { id: 't2_dujian',  slot: 3 },
    { id: 't1_dan',     slot: 4 },
    { id: 't2_jindan',  slot: 5 },
  ],
}

export const BUILD_BURN: Loadout = {
  playerId: 'proto_burn',
  nickname: '灼烧速攻',
  tier: 3, round: 7, maxHp: 100,
  items: [
    { id: 't3_huoyan',  slot: 0 }, // size=2
    { id: 't1_dart',    slot: 2 },
    { id: 't1_dart',    slot: 3 },
    { id: 't2_qinggong',slot: 4 },
    { id: 't2_jindan',  slot: 5 },
  ],
}

export const BUILD_TANK: Loadout = {
  playerId: 'proto_tank',
  nickname: '续航坦',
  tier: 3, round: 7, maxHp: 100,
  items: [
    { id: 't3_xinfa',   slot: 0 }, // size=2
    { id: 't2_neigong', slot: 2 }, // size=2
    { id: 't2_jindan',  slot: 4 },
    { id: 't2_jindan',  slot: 5 },
    { id: 't1_jian',    slot: 6 },
  ],
}

export const ALL_BUILDS = [BUILD_SWORD, BUILD_POISON, BUILD_BURN, BUILD_TANK]
