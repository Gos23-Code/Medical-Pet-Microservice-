export const PUBSUB_TOPICS = {
  LAB_TEST: 'medical-pet-lab-test',
  MEDICATIONS: 'medical-pet-medications',
  SURGERY: 'medical-pet-surgery',
  TREATMENTS: 'medical-pet-treatments',
  VACCINE: 'medical-pet-vaccine',
  VISITS: 'medical-pet-visits',
  WEIGHT_RECORD: 'medical-pet-weight-record',
  PET_ALLERGIES: 'medical-pet-allergies',
  PET_CLINICAL_PROFILE: 'medical-pet-clinical-profile',
  PET_DEWORMINGS: 'medical-pet-dewormings',
} as const;

// ✅ Usando el naming de notificaciones
export const PUBSUB_SUBSCRIPTIONS = {
  LAB_TEST: 'sub-notificaciones-lab-test',
  MEDICATIONS: 'sub-notificaciones-medications',
  SURGERY: 'sub-notificaciones-surgery',
  TREATMENTS: 'sub-notificaciones-treatments',
  VACCINE: 'sub-notificaciones-vaccine',
  VISITS: 'sub-notificaciones-visits',
  WEIGHT_RECORD: 'sub-notificaciones-weight',
  PET_ALLERGIES: 'sub-notificaciones-allergies',
  PET_CLINICAL_PROFILE: 'sub-notificaciones-clinical-profile',
  PET_DEWORMINGS: 'sub-notificaciones-dewormings',
} as const;

export type PubSubTopic = typeof PUBSUB_TOPICS[keyof typeof PUBSUB_TOPICS];
export type PubSubSubscription = typeof PUBSUB_SUBSCRIPTIONS[keyof typeof PUBSUB_SUBSCRIPTIONS];

export const TOPIC_TO_EVENTS: Record<PubSubTopic, string[]> = {
  [PUBSUB_TOPICS.LAB_TEST]: [
    'LAB_TEST_CREATED',
    'LAB_TEST_RESULT_UPDATED',
    'LAB_TEST_IS_NORMAL_CHECKED',
  ],
  [PUBSUB_TOPICS.MEDICATIONS]: [
    'MEDICATION_PRESCRIBED',
    'MEDICATION_ADMINISTERED',
  ],
  [PUBSUB_TOPICS.SURGERY]: [
    'SURGERY_SCHEDULED',
    'SURGERY_COMPLETED',
  ],
  [PUBSUB_TOPICS.TREATMENTS]: [
    'TREATMENT_STARTED',
    'TREATMENT_UPDATED',
    'TREATMENT_COMPLETED',
  ],
  [PUBSUB_TOPICS.VACCINE]: [
    'VACCINE_APPLIED',
    'VACCINE_DUE_REMINDER',
  ],
  [PUBSUB_TOPICS.VISITS]: [
    'VISIT_SCHEDULED',
    'VISIT_COMPLETED',
  ],
  [PUBSUB_TOPICS.WEIGHT_RECORD]: [
    'WEIGHT_RECORDED',
    'WEIGHT_ALERT',
  ],
  [PUBSUB_TOPICS.PET_ALLERGIES]: ['ALLERGY_ADDED_BY_CLINIC', 'ALLERGY_CONFIRMED'],
  [PUBSUB_TOPICS.PET_CLINICAL_PROFILE]: ['NEUTERING_CONFIRMED'],
  [PUBSUB_TOPICS.PET_DEWORMINGS]: ['DEWORMING_APPLIED_BY_CLINIC'],
};