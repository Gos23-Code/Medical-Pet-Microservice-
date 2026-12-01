import { EventRecipient } from '../interfaces/pubsub.interface';

// MED-06: contexto de clínica y destinatario que todo evento de historia puede llevar.
// `userId` = dueño de la mascota (lo resuelve Pets, no el body). Si el dueño no tiene cuenta,
// `userId` es null y `recipient` lleva el contacto (CONTRATOS_COMPARTIDOS.md §4.1).
// ACTOR_TYPE_EN_EVENTOS.md: `actorType` y `actorId` salen del token de quien hizo la petición.

/** Quién originó la acción: dueño (USER), clínica (VETERINARY) o un proceso automático (SYSTEM). */
export type ActorType = 'USER' | 'VETERINARY' | 'SYSTEM';

export interface EventContext {
  recipient?: EventRecipient | null;
  veterinaryId?: string | null;
  veterinaryName?: string | null;
  /** Si no viene, se deduce: VETERINARY si hay veterinaryId, USER si no. */
  actorType?: ActorType;
  /** sub del token (USER), vet_id del token (VETERINARY) o null (SYSTEM). */
  actorId?: string | null;
}

/** Campos que van dentro del payload para que la notificación diga "Clínica X aplicó…". */
export function eventContextPayload(data: EventContext): {
  veterinaryId: string | null;
  veterinaryName: string | null;
  /** Quién hizo la acción: CLINIC si hay clínica en el contexto, OWNER si no. */
  source: 'CLINIC' | 'OWNER';
  /** App desde la que se hizo la acción: MyAnimaLogVet (clínica) o MyAnimaLog (dueño). */
  originApp: 'MyAnimaLogVet' | 'MyAnimaLog';
} {
  const isClinic = Boolean(data.veterinaryId);
  return {
    veterinaryId: data.veterinaryId ?? null,
    veterinaryName: data.veterinaryName ?? null,
    source: isClinic ? 'CLINIC' : 'OWNER',
    originApp: isClinic ? 'MyAnimaLogVet' : 'MyAnimaLog',
  };
}

/** Metadata del sobre: veterinaryId, versión 1.1 y quién actuó (actorType, actorId). */
export function eventMetadata(data: EventContext): {
  version: string;
  source: string;
  veterinaryId: string | null;
  actorType: ActorType;
  actorId: string | null;
} {
  const actorType: ActorType = data.actorType ?? (data.veterinaryId ? 'VETERINARY' : 'USER');
  const actorId =
    data.actorId !== undefined
      ? data.actorId
      : actorType === 'VETERINARY'
        ? data.veterinaryId ?? null
        : null;
  return {
    version: '1.1',
    source: 'medical-pet-backend',
    veterinaryId: data.veterinaryId ?? null,
    actorType,
    actorId,
  };
}
