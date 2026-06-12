// 10 局租金曲线
export const RENTS = [8, 15, 25, 40, 60, 85, 115, 150, 200, 280]
// 哪些局后开商店（局编号 1..10，意为打完这局再开店）
export const SHOP_AFTER = new Set([1, 3, 5, 7, 9])
// 每局结算时除符号产出外的固定收入
export const BASE_INCOME = 0
// 商店每个符号售价
export const SHOP_PRICE = 5
// 跳过商店补偿
export const SKIP_BONUS = 2
