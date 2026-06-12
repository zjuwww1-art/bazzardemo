// 招式物品配置表，对应设计文档 §4
import type { ItemDef } from '../sim/types'

export const ITEMS: Record<string, ItemDef> = {
  // ===== 黄阶 tier 1 =====
  t1_jian: {
    id: 't1_jian',
    name: '青锋剑',
    tier: 1, size: 1, category: '剑',
    cooldown: 3.0,
    effects: [{ kind: 'damage', amount: 8 }],
    tags: ['剑', '快'],
    desc: '基础长剑，挥洒间见真章',
  },
  t1_zhang: {
    id: 't1_zhang',
    name: '罗汉拳',
    tier: 1, size: 1, category: '掌',
    cooldown: 2.0,
    effects: [{ kind: 'damage', amount: 5 }],
    tags: ['掌', '快'],
    desc: '少林入门拳法，简洁迅捷',
  },
  t1_dan: {
    id: 't1_dan',
    name: '金疮药',
    tier: 1, size: 1, category: '丹药',
    cooldown: 4.0,
    effects: [{ kind: 'heal', amount: 10 }],
    tags: ['丹药'],
    desc: '江湖必备的疗伤圣品',
  },
  t1_dart: {
    id: 't1_dart',
    name: '柳叶飞镖',
    tier: 1, size: 1, category: '暗器',
    cooldown: 1.5,
    effects: [{ kind: 'damage', amount: 3 }],
    tags: ['暗器', '快'],
    desc: '快如疾风，配合身法可成杀招',
  },

  // ===== 玄阶 tier 2 =====
  t2_dujian: {
    id: 't2_dujian',
    name: '见血封喉',
    tier: 2, size: 1, category: '暗器',
    cooldown: 5.0,
    effects: [{ kind: 'poison', stacks: 2 }],
    tags: ['暗器', '毒'],
    desc: '淬毒之器，染身即亡',
  },
  t2_neigong: {
    id: 't2_neigong',
    name: '易筋经',
    tier: 2, size: 2, category: '内功',
    cooldown: 0,
    effects: [],
    passive: { kind: 'adjacentCdReduce', tag: '剑', percent: 0.15 },
    tags: ['内功'],
    desc: '少林七十二绝技之首，相邻剑类 -15% 冷却',
  },
  t2_qinggong: {
    id: 't2_qinggong',
    name: '凌波微步',
    tier: 2, size: 1, category: '轻功',
    cooldown: 6.0,
    effects: [{ kind: 'haste', stacks: 1, duration: 4 }],
    tags: ['轻功'],
    desc: '逍遥派绝学，身法加速 4 秒',
  },
  t2_jindan: {
    id: 't2_jindan',
    name: '大还丹',
    tier: 2, size: 1, category: '丹药',
    cooldown: 5.0,
    effects: [
      { kind: 'heal', amount: 15 },
      { kind: 'shield', amount: 10 },
    ],
    tags: ['丹药'],
    desc: '回血并附护体真气',
  },

  // ===== 地阶 tier 3 =====
  t3_dujing: {
    id: 't3_dujing',
    name: '化骨绵掌',
    tier: 3, size: 2, category: '掌',
    cooldown: 7.0,
    effects: [
      { kind: 'damage', amount: 15, pierce: true },
      { kind: 'burn', stacks: 3 },
    ],
    tags: ['掌', '毒'],
    desc: '阴柔毒掌，穿盾且留内伤',
  },
  t3_jiandao: {
    id: 't3_jiandao',
    name: '独孤九剑',
    tier: 3, size: 2, category: '剑',
    cooldown: 4.0,
    effects: [
      { kind: 'damage', amount: 12 },
      { kind: 'triggerAdjacentTag', tag: '剑' },
    ],
    tags: ['剑'],
    desc: '料敌机先，触发后引动相邻剑式',
  },
  t3_huoyan: {
    id: 't3_huoyan',
    name: '火云掌',
    tier: 3, size: 2, category: '掌',
    cooldown: 5.0,
    effects: [
      { kind: 'damage', amount: 10 },
      { kind: 'burn', stacks: 5 },
    ],
    tags: ['掌', '火'],
    desc: '掌带烈焰，灼伤经脉',
  },
  t3_xinfa: {
    id: 't3_xinfa',
    name: '北冥神功',
    tier: 3, size: 2, category: '内功',
    cooldown: 0,
    effects: [],
    passive: { kind: 'damageToShield', percent: 0.3, cap: 30 },
    tags: ['内功'],
    desc: '化敌劲为己用，受击转 30% 护盾',
  },
}

export function getItem(id: string): ItemDef {
  const it = ITEMS[id]
  if (!it) throw new Error(`Unknown item: ${id}`)
  return it
}
