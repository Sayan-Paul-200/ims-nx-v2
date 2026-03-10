import { createHashRouter } from "react-router-dom";
import { generateRouterConfig } from "./utils";

// Import routes
import { defaultRoutes } from "./routes.default";
import { adminRoutes } from "./routes.admin";
import { staffRoutes } from "./routes.staff";
import { accountantRoutes } from "./routes.accountant";
import { managerRoutes } from "./routes.manager";

const routerConfig = generateRouterConfig([
    ...defaultRoutes,
    adminRoutes,
    staffRoutes,
    accountantRoutes,
    managerRoutes,
])

export const appRouter = createHashRouter(routerConfig)
