import { describe, it, expect, jest, beforeEach } from '@jest/globals';
import { PetHealthPublisher } from '../publishers/pet-health.publisher';
import { PUBSUB_TOPICS } from '../constants/pubsub.constants';

// Publicador de datos clínicos: topic, tipo de evento según quién actúa, payload y destinatario.
describe('PetHealthPublisher', () => {
  let publish: jest.Mock<(topic: string, event: Record<string, unknown>, meta?: unknown) => Promise<string>>;
  let publisher: PetHealthPublisher;

  beforeEach(() => {
    publish = jest.fn(async () => 'message-1');
    publisher = new PetHealthPublisher({ publishDomainEvent: publish } as never);
  });

  const allergy = (source: 'CLINIC' | 'OWNER') => ({
    source,
    allergyId: 'alg-1',
    petId: 'pet-1',
    userId: 'owner-1',
    recipient: null,
    veterinaryId: source === 'CLINIC' ? 'vet-a' : null,
    veterinaryName: null,
    allergen: 'Penicilina',
    category: 'DRUG',
    severity: 'SEVERE',
    reaction: 'Urticaria',
    recordedAt: '2026-11-26T10:00:00Z',
  });

  it('alergia registrada por la clínica → ALLERGY_ADDED_BY_CLINIC en el tema de alergias', async () => {
    await publisher.publishAllergyAdded(allergy('CLINIC'));
    const [topic, event, meta] = publish.mock.calls[0];
    expect(topic).toBe(PUBSUB_TOPICS.PET_ALLERGIES);
    expect(event).toMatchObject({ eventType: 'ALLERGY_ADDED_BY_CLINIC', userId: 'owner-1', recipient: null });
    expect(event.payload).toMatchObject({ source: 'CLINIC', allergyId: 'alg-1', allergen: 'Penicilina', veterinaryId: 'vet-a' });
    expect(event.payload).toMatchObject({ originApp: 'MyAnimaLogVet' });
    expect(meta).toMatchObject({ veterinaryId: 'vet-a', source: 'medical-pet-backend' });
  });

  it('alergia registrada por el dueño → ALLERGY_ADDED_BY_OWNER, sin clínica en el sobre', async () => {
    await publisher.publishAllergyAdded(allergy('OWNER'));
    const [topic, event, meta] = publish.mock.calls[0];
    expect(topic).toBe(PUBSUB_TOPICS.PET_ALLERGIES);
    expect(event).toMatchObject({ eventType: 'ALLERGY_ADDED_BY_OWNER', userId: 'owner-1' });
    expect(event.payload).toMatchObject({ source: 'OWNER', veterinaryId: null });
    expect(event.payload).toMatchObject({ originApp: 'MyAnimaLog' });
    expect(meta).toMatchObject({ veterinaryId: null });
  });

  it('alergia confirmada → ALLERGY_CONFIRMED en el tema de alergias', async () => {
    await publisher.publishAllergyConfirmed({
      allergyId: 'alg-1', petId: 'pet-1', userId: 'owner-1', recipient: null,
      veterinaryId: 'vet-a', veterinaryName: 'Clínica A', allergen: 'Penicilina', severity: 'SEVERE',
      confirmedAt: '2026-11-26T11:00:00Z',
    });
    expect(publish.mock.calls[0][0]).toBe(PUBSUB_TOPICS.PET_ALLERGIES);
    expect(publish.mock.calls[0][1]).toMatchObject({ eventType: 'ALLERGY_CONFIRMED' });
  });

  it('esterilización por la clínica → NEUTERING_CONFIRMED; por el dueño → NEUTERING_UPDATED_BY_OWNER', async () => {
    await publisher.publishNeuteringChanged({
      source: 'CLINIC', petId: 'pet-1', userId: 'owner-1', recipient: null, veterinaryId: 'vet-a', veterinaryName: null,
      neuteredStatus: 'YES', neuteredAt: '2024-03-01', confirmedAt: '2026-11-26T12:00:00Z',
    });
    expect(publish.mock.calls[0][0]).toBe(PUBSUB_TOPICS.PET_CLINICAL_PROFILE);
    expect(publish.mock.calls[0][1]).toMatchObject({ eventType: 'NEUTERING_CONFIRMED' });

    await publisher.publishNeuteringChanged({
      source: 'OWNER', petId: 'pet-1', userId: 'owner-1', recipient: null, veterinaryId: null, veterinaryName: null,
      neuteredStatus: 'NO', neuteredAt: null, confirmedAt: null,
    });
    expect(publish.mock.calls[1][1]).toMatchObject({ eventType: 'NEUTERING_UPDATED_BY_OWNER' });
    expect(publish.mock.calls[1][1].payload).toMatchObject({ confirmedAt: null, source: 'OWNER' });
  });

  it('desparasitación por la clínica → DEWORMING_APPLIED_BY_CLINIC; por el dueño → DEWORMING_APPLIED_BY_OWNER', async () => {
    const base = { dewormingId: 'dew-1', petId: 'pet-1', userId: 'owner-1', recipient: null, kind: 'INTERNAL', product: 'Drontal', applicationDate: '2026-11-20' };
    await publisher.publishDewormingApplied({ ...base, source: 'CLINIC', veterinaryId: 'vet-a', veterinaryName: null });
    await publisher.publishDewormingApplied({ ...base, source: 'OWNER', veterinaryId: null, veterinaryName: null });
    expect(publish.mock.calls[0][0]).toBe(PUBSUB_TOPICS.PET_DEWORMINGS);
    expect(publish.mock.calls[0][1]).toMatchObject({ eventType: 'DEWORMING_APPLIED_BY_CLINIC' });
    expect(publish.mock.calls[1][1]).toMatchObject({ eventType: 'DEWORMING_APPLIED_BY_OWNER', userId: 'owner-1' });
  });

  it('dueño sin cuenta: se publica con el contacto en recipient y userId null', async () => {
    const recipient = { name: 'Ana', email: 'ana@correo.com', phone: null };
    await publisher.publishDewormingApplied({
      source: 'CLINIC', dewormingId: 'dew-2', petId: 'pet-1', userId: null, recipient, veterinaryId: 'vet-a',
      veterinaryName: null, kind: 'EXTERNAL', product: 'Frontline', applicationDate: '2026-11-20',
    });
    expect(publish.mock.calls[0][1]).toMatchObject({ userId: null, recipient });
  });

  it('si Pub/Sub falla, el error sube al llamador (la ruta lo registra y no rompe la respuesta)', async () => {
    publish.mockRejectedValueOnce(new Error('pubsub caído'));
    await expect(
      publisher.publishDewormingApplied({
        source: 'OWNER', dewormingId: 'dew-3', petId: 'pet-1', userId: 'owner-1', recipient: null,
        veterinaryId: null, veterinaryName: null, kind: 'INTERNAL', product: 'Drontal', applicationDate: '2026-11-20',
      })
    ).rejects.toThrow('pubsub caído');
  });
});
