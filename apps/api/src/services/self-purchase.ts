/**
 * O'z xaridi — sotuvchi o'z mahsulotini o'zi sotib olgan buyurtma
 * (`Order.selfPurchase`).
 *
 * Sotuvchi bunday buyurtmada narxni ataylab eng pastga tushiradi (komissiya
 * kam bo'lsin deb), shuning uchun pozitsiya "zarar" bo'lib chiqadi: 169 000
 * so'mlik tovar 25 000 ga sotilgan, tannarx 73 750 — foyda −62 500, marja
 * −250%. Bu haqiqiy savdo emas, statistikani buzadi.
 *
 * Qoida:
 *  • buyurtmalar SONIGA kiradi (Uzum ham uni buyurtma deb sanaydi);
 *  • tushum, foyda, marja, tannarx, sotilgan dona, o'rtacha chek va ABC'ga
 *    KIRMAYDI;
 *  • pul kalendari, balans va qoldiq hisobi o'zgarmaydi: Uzum bu buyurtma
 *    pulini baribir to'laydi, tovar ham ombordan chiqqan.
 */
import type { Prisma } from '@savdoiq/db';

/** Pozitsiya haqiqiy sotuvga tegishli: buyurtmasi o'z xaridi emas */
export const NOT_SELF_PURCHASE = { order: { selfPurchase: false } } satisfies Prisma.OrderItemWhereInput;

/**
 * Tahlil so'roviga o'z xaridlarini chiqarish shartini qo'shadi.
 *
 * `AND` orqali — `{ ...where, order: … }` deb yoyilsa, `where` dagi
 * `order: { storeId }` sharti ustidan yozilib, boshqa do'konlarning
 * pozitsiyalari ham kelib qolardi.
 */
export function realSales(where: Prisma.OrderItemWhereInput): Prisma.OrderItemWhereInput {
  return { AND: [where, NOT_SELF_PURCHASE] };
}
