import { PUBSUB_TOPICS } from './constants/pubsub.constants';
import type { CorrectableTable } from '@/src/domain/repositories/clinical-correction.repository';

// Evento que se publica cuando un acto se corrige (POST .../corrections), por tabla.
// El dueño recibe la notificación lo haga el dueño o la clínica; el campo `source` del payload dice quién fue.
export const CORRECTION_EVENTS: Record<CorrectableTable, { topic: string; eventType: string }> = {
  vaccines: { topic: PUBSUB_TOPICS.VACCINE, eventType: 'VACCINE_UPDATED' },
  veterinary_visits: { topic: PUBSUB_TOPICS.VISITS, eventType: 'VISIT_UPDATED' },
  treatments: { topic: PUBSUB_TOPICS.TREATMENTS, eventType: 'TREATMENT_UPDATED' },
  medications: { topic: PUBSUB_TOPICS.MEDICATIONS, eventType: 'MEDICATION_UPDATED' },
  lab_tests: { topic: PUBSUB_TOPICS.LAB_TEST, eventType: 'LAB_TEST_UPDATED' },
  pet_surgeries: { topic: PUBSUB_TOPICS.SURGERY, eventType: 'SURGERY_UPDATED' },
  WeightRecord: { topic: PUBSUB_TOPICS.WEIGHT_RECORD, eventType: 'WEIGHT_UPDATED' },
  pet_allergies: { topic: PUBSUB_TOPICS.PET_ALLERGIES, eventType: 'ALLERGY_CORRECTED' },
  pet_dewormings: { topic: PUBSUB_TOPICS.PET_DEWORMINGS, eventType: 'DEWORMING_CORRECTED' },
};
