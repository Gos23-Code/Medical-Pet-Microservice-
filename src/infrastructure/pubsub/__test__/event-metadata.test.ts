import { describe, it, expect } from '@jest/globals';
import { eventMetadata } from '../publishers/event-context';
import { actorOf } from '@/src/infrastructure/clinical/event-target';

// ACTOR_TYPE_EN_EVENTOS.md: quién actuó (actorType/actorId) y versión 1.1 del sobre.
describe('metadata del sobre: actorType y actorId', () => {
  it('versión 1.1 y clínica: actorType VETERINARY, actorId = vet_id', () => {
    expect(eventMetadata({ veterinaryId: 'vet-a', actorType: 'VETERINARY', actorId: 'vet-a' })).toMatchObject({
      version: '1.1', actorType: 'VETERINARY', actorId: 'vet-a', veterinaryId: 'vet-a',
    });
  });

  it('dueño (sin clínica): actorType USER y actorId = sub del token', () => {
    expect(eventMetadata({ veterinaryId: null, actorType: 'USER', actorId: 'owner-1' })).toMatchObject({
      actorType: 'USER', actorId: 'owner-1', veterinaryId: null,
    });
  });

  it('proceso automático: actorType SYSTEM y actorId null', () => {
    expect(eventMetadata({ veterinaryId: null, actorType: 'SYSTEM', actorId: null })).toMatchObject({
      actorType: 'SYSTEM', actorId: null,
    });
  });

  it('sin datos explícitos se deduce: con clínica → VETERINARY, sin clínica → USER', () => {
    expect(eventMetadata({ veterinaryId: 'vet-a' })).toMatchObject({ actorType: 'VETERINARY', actorId: 'vet-a' });
    expect(eventMetadata({ veterinaryId: null })).toMatchObject({ actorType: 'USER', actorId: null });
  });
});

describe('actorOf: quién actúa según la autorización', () => {
  it('token de clínica → VETERINARY con vet_id', () => {
    expect(actorOf({ source: 'CLINIC', veterinaryId: 'vet-a', employeeId: 'emp-1', userId: 'emp-user-1' })).toEqual({
      veterinaryId: 'vet-a', actorType: 'VETERINARY', actorId: 'vet-a',
    });
  });

  it('token de dueño o editor → USER con sub', () => {
    expect(actorOf({ source: 'OWNER', veterinaryId: null, employeeId: null, userId: 'owner-1' })).toEqual({
      veterinaryId: null, actorType: 'USER', actorId: 'owner-1',
    });
  });
});
