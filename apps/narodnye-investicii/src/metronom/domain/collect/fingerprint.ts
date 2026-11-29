import type { Supplier } from "@m/domain/collect/types";

/** Отпечаток поставщика и реквизитов: любое изменение после публикации видно по нему. */
export function supplierFingerprint(supplier: Supplier): string {
  return [supplier.id, supplier.inn, supplier.requisites.accountNumber, supplier.requisites.bik].join("|");
}
