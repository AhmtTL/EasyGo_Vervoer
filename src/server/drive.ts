import type { DriveBetween } from "@/domain/planning";
import { createRouter } from "@/integrations/routing";
import { getEnv } from "@/server/env";
import { driveBetween } from "@/server/planning";

/** Ortamın rota hizmetiyle iki nokta arası sürüş. */
export const currentDrive = (): DriveBetween => driveBetween(createRouter(getEnv()));
