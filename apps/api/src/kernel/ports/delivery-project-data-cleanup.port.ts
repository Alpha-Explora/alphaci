export interface DeliveryProjectDataCleanupPort {
  purgeDeliveryProject(deliveryProjectId: string): Promise<{ removed: number }>;
}

export const DELIVERY_PROJECT_DATA_CLEANUP = Symbol(
  'DeliveryProjectDataCleanupPort',
);
