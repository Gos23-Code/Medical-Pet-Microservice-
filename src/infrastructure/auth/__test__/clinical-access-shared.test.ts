import { describe, it, expect, jest, beforeEach } from '@jest/globals';
import { authorizePet } from '../clinical-access';
import { getPetShareAccess, isPetOwner } from '@/src/infrastructure/clients/pets.client';
import { Actor } from '../actor';

// Mascota compartida con Pets: VIEWER lee, EDITOR lee y escribe, sin rol informado se mantiene el comportamiento anterior.
jest.mock('@/src/infrastructure/clients/pets.client', () => ({
  isPetOwner: jest.fn(),
  getPetShareAccess: jest.fn(),
}));
jest.mock('@/src/infrastructure/clients/veterinary.client', () => ({
  getPetAccess: jest.fn(),
}));

const mockIsPetOwner = isPetOwner as jest.MockedFunction<typeof isPetOwner>;
const mockShare = getPetShareAccess as jest.MockedFunction<typeof getPetShareAccess>;

const viewer: Actor = { userId: 'viewer-1', email: '', emailVerified: true, platformAdmin: false };

describe('mascota compartida (Pets)', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockIsPetOwner.mockResolvedValue(false);
  });

  it('positivo: VIEWER puede leer el historial (CLINICAL_READ, CLINICAL_READ_BASIC)', async () => {
    mockShare.mockResolvedValue({ hasAccess: true, role: 'VIEWER' });
    await expect(authorizePet(viewer, 'pet-1', 'CLINICAL_READ')).resolves.toMatchObject({ source: 'OWNER' });
    await expect(authorizePet(viewer, 'pet-1', 'CLINICAL_READ_BASIC')).resolves.toMatchObject({ source: 'OWNER' });
  });

  it('negativo: VIEWER no puede escribir (403 VIEWER_READ_ONLY)', async () => {
    mockShare.mockResolvedValue({ hasAccess: true, role: 'VIEWER' });
    await expect(authorizePet(viewer, 'pet-1', 'CLINICAL_WRITE')).rejects.toMatchObject({ status: 403, code: 'VIEWER_READ_ONLY' });
    await expect(authorizePet(viewer, 'pet-1', 'NURSING_WRITE')).rejects.toMatchObject({ status: 403, code: 'VIEWER_READ_ONLY' });
    await expect(authorizePet(viewer, 'pet-1', 'WEIGHT_WRITE')).rejects.toMatchObject({ status: 403, code: 'VIEWER_READ_ONLY' });
  });

  it('positivo: EDITOR puede leer y escribir', async () => {
    mockShare.mockResolvedValue({ hasAccess: true, role: 'EDITOR' });
    await expect(authorizePet(viewer, 'pet-1', 'CLINICAL_WRITE')).resolves.toMatchObject({ source: 'OWNER' });
  });

  it('positivo: si Pets no envía rol, se mantiene el comportamiento anterior (lectura y escritura)', async () => {
    mockShare.mockResolvedValue({ hasAccess: true, role: null });
    await expect(authorizePet(viewer, 'pet-1', 'CLINICAL_WRITE')).resolves.toMatchObject({ source: 'OWNER' });
  });

  it('negativo: sin acceso compartido → 403 PET_NOT_OWNED, aunque pida solo lectura', async () => {
    mockShare.mockResolvedValue({ hasAccess: false, role: null });
    await expect(authorizePet(viewer, 'pet-1', 'CLINICAL_READ')).rejects.toMatchObject({ status: 403, code: 'PET_NOT_OWNED' });
  });
});
