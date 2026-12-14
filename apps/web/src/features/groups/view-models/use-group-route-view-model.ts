'use client';

import { useParams } from 'next/navigation';

export function useGroupRouteViewModel() {
  const params = useParams<{ groupId: string }>();
  return { groupId: params.groupId };
}

export function useGroupRepositoryRouteViewModel() {
  const params = useParams<{ groupId: string; repositoryId: string }>();
  return { groupId: params.groupId, repositoryId: params.repositoryId };
}

export function useGroupSystemRouteViewModel() {
  const params = useParams<{ groupId: string; systemId: string }>();
  return { groupId: params.groupId, systemId: params.systemId };
}

export function useGroupDeliveryProjectRouteViewModel() {
  const params = useParams<{ groupId: string; deliveryProjectId: string }>();
  return {
    groupId: params.groupId,
    deliveryProjectId: params.deliveryProjectId,
  };
}
