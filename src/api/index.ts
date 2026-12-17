import { buildRouter, type Route } from "../core/router";
import { auditLogRoutes } from "./audit-logs";
import { authRoutes } from "./auth";
import { catalogRoutes } from "./catalog";
import { customerRoutes } from "./customers";
import { disposalRoutes } from "./disposals";
import { inventoryCheckRoutes } from "./inventory-checks";
import { orderRoutes } from "./orders";
import { promotionRoutes } from "./promotions";
import { purchaseOrderRoutes } from "./purchase-orders";
import { rbacRoutes } from "./rbac";
import { reportRoutes } from "./reports";
import { returnRoutes } from "./returns";
import { settingsRoutes } from "./settings";
import { shiftRoutes } from "./shifts";
import { stockRoutes } from "./stock";
import { supplierRoutes } from "./suppliers";
import { transferRoutes } from "./transfers";
import { userRoutes } from "./users";

/**
 * Toàn bộ API theo `SE100-FE/client/docs/API-CONTRACT.md`. Route cụ thể (ví dụ `/orders/drafts`,
 * `/inventory-checks/assignees`) phải đứng trước route có tham số cùng tiền tố.
 */
export const routes: Route[] = [
  ...authRoutes,
  ...userRoutes,
  ...rbacRoutes,
  ...auditLogRoutes,
  ...settingsRoutes,
  ...catalogRoutes,
  ...customerRoutes,
  ...supplierRoutes,
  ...purchaseOrderRoutes,
  ...stockRoutes,
  ...transferRoutes,
  ...inventoryCheckRoutes,
  ...disposalRoutes,
  ...shiftRoutes,
  ...orderRoutes,
  ...returnRoutes,
  ...reportRoutes,
  ...promotionRoutes,
];

export const apiRouter = buildRouter(routes);
