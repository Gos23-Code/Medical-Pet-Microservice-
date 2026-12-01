import type { PubSubService } from '../services/pubsub.service';
import { PUBSUB_TOPICS } from '../constants/pubsub.constants';
import { EventContext, eventContextPayload, eventMetadata } from './event-context';
import { EventRecipient } from '../interfaces/pubsub.interface';

// Eventos de datos clínicos de la mascota (NOTIFICACIONES_PUBSUB_DESDE_MEDICAL.md §5).
// Regla: solo se publica desde escrituras (POST, PUT, PATCH). Los GET nunca publican.
// El destinatario es el dueño, resuelto en Pets (resolveEventTarget). Nunca sale del body.
// El tipo de evento depende de quién hizo la acción: CLINIC o OWNER.

type Actor = 'CLINIC' | 'OWNER';

interface ActorContext extends EventContext {
  source: Actor;
}

export interface AllergyAddedData extends ActorContext {
  allergyId: string;
  petId: string;
  userId: string | null;
  allergen: string;
  category: string;
  severity: string;
  reaction: string | null;
  recordedAt: string;
}

export interface AllergyConfirmedData extends EventContext {
  allergyId: string;
  petId: string;
  userId: string | null;
  allergen: string;
  severity: string;
  confirmedAt: string;
}

export interface NeuteringChangedData extends ActorContext {
  petId: string;
  userId: string | null;
  neuteredStatus: string;
  neuteredAt: string | null;
  /** Solo cuando la clínica verifica el dato. */
  confirmedAt: string | null;
}

export interface DewormingAppliedData extends ActorContext {
  dewormingId: string;
  petId: string;
  userId: string | null;
  kind: string;
  product: string;
  applicationDate: string;
}

export interface ClinicalCorrectionData extends ActorContext {
  topic: string;
  eventType: string;
  petId: string;
  userId: string | null;
  recordId: string;
  table: string;
  version: number;
  reason: string;
  /** Nombres de los campos corregidos (no sus valores). */
  changedFields: string[];
}

/** Publica en pubsub sin decoradores de Nest: se instancia con la factory, como los demás publishers. */
export class PetHealthPublisher {
  constructor(private readonly pubSubService: PubSubService) {}

  /** Alergia registrada: CLINIC → ALLERGY_ADDED_BY_CLINIC, OWNER → ALLERGY_ADDED_BY_OWNER. */
  publishAllergyAdded(data: AllergyAddedData): Promise<string> {
    return this.send(PUBSUB_TOPICS.PET_ALLERGIES, data.source === 'CLINIC' ? 'ALLERGY_ADDED_BY_CLINIC' : 'ALLERGY_ADDED_BY_OWNER', data.userId, data.recipient, {
      ...eventContextPayload(data),
      source: data.source,
      allergyId: data.allergyId,
      petId: data.petId,
      userId: data.userId,
      allergen: data.allergen,
      category: data.category,
      severity: data.severity,
      reaction: data.reaction,
      recordedAt: data.recordedAt,
    }, data);
  }

  publishAllergyConfirmed(data: AllergyConfirmedData): Promise<string> {
    return this.send(PUBSUB_TOPICS.PET_ALLERGIES, 'ALLERGY_CONFIRMED', data.userId, data.recipient, {
      ...eventContextPayload(data),
      allergyId: data.allergyId,
      petId: data.petId,
      userId: data.userId,
      allergen: data.allergen,
      severity: data.severity,
      confirmedAt: data.confirmedAt,
    }, data);
  }

  /** Esterilización: CLINIC → NEUTERING_CONFIRMED, OWNER → NEUTERING_UPDATED_BY_OWNER. */
  publishNeuteringChanged(data: NeuteringChangedData): Promise<string> {
    return this.send(PUBSUB_TOPICS.PET_CLINICAL_PROFILE, data.source === 'CLINIC' ? 'NEUTERING_CONFIRMED' : 'NEUTERING_UPDATED_BY_OWNER', data.userId, data.recipient, {
      ...eventContextPayload(data),
      source: data.source,
      petId: data.petId,
      userId: data.userId,
      neuteredStatus: data.neuteredStatus,
      neuteredAt: data.neuteredAt,
      confirmedAt: data.confirmedAt,
      changedAt: new Date().toISOString(),
    }, data);
  }

  /** Desparasitación: CLINIC → DEWORMING_APPLIED_BY_CLINIC, OWNER → DEWORMING_APPLIED_BY_OWNER. */
  publishDewormingApplied(data: DewormingAppliedData): Promise<string> {
    return this.send(PUBSUB_TOPICS.PET_DEWORMINGS, data.source === 'CLINIC' ? 'DEWORMING_APPLIED_BY_CLINIC' : 'DEWORMING_APPLIED_BY_OWNER', data.userId, data.recipient, {
      ...eventContextPayload(data),
      source: data.source,
      dewormingId: data.dewormingId,
      petId: data.petId,
      userId: data.userId,
      kind: data.kind,
      product: data.product,
      applicationDate: data.applicationDate,
    }, data);
  }

  /** Corrección de un acto: el tema y el tipo llegan de correction-events.ts (uno por recurso). */
  publishClinicalCorrection(data: ClinicalCorrectionData): Promise<string> {
    return this.send(data.topic, data.eventType, data.userId, data.recipient, {
      ...eventContextPayload(data),
      source: data.source,
      petId: data.petId,
      userId: data.userId,
      recordId: data.recordId,
      table: data.table,
      version: data.version,
      reason: data.reason,
      changedFields: data.changedFields,
      changedAt: new Date().toISOString(),
    }, data);
  }

  private send(
    topic: string,
    eventType: string,
    userId: string | null,
    recipient: EventRecipient | null | undefined,
    payload: Record<string, unknown>,
    context: EventContext
  ): Promise<string> {
    return this.pubSubService.publishDomainEvent(
      topic,
      {
        eventType,
        userId,
        recipient: recipient ?? null,
        payload,
        occurredAt: new Date().toISOString(),
      },
      eventMetadata(context)
    );
  }
}
