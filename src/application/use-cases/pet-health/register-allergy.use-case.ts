import { PetHealthRepository } from '@/src/domain/repositories/pet-health.repository';
import { validateNewAllergy } from '@/src/application/clinical/pet-health/allergy-rules';
import { PetHealthAuditPort, PetHealthWriter } from './pet-health.shared';

/** Lo que devuelve el alta: el id, el estado y los datos registrados. */
export interface RegisteredAllergy {
  id: string;
  status: string;
  petId: string;
  allergen: string;
  category: string;
  reaction: string | null;
  severity: string;
  notes: string | null;
  source: 'OWNER' | 'CLINIC';
  recordedBy: { userId: string; veterinaryId: string | null };
  createdAt: string;
}

// El dueño declara una alergia como SUSPECTED. Una clínica (con CLINICAL_WRITE) la registra ya CONFIRMED.
export class RegisterAllergyUseCase {
  constructor(
    private readonly repository: PetHealthRepository,
    private readonly audit: PetHealthAuditPort
  ) {}

  async execute(petId: string, writer: PetHealthWriter, body: Record<string, unknown>): Promise<RegisteredAllergy> {
    const input = validateNewAllergy(body);
    const status = writer.source === 'CLINIC' ? 'CONFIRMED' : 'SUSPECTED';

    const id = await this.repository.insertAllergy({
      petId,
      ...input,
      status,
      source: writer.source,
      createdByUserId: writer.userId,
      veterinaryId: writer.veterinaryId,
      employeeId: writer.employeeId,
    });

    await this.audit.record({
      tableName: 'pet_allergies',
      recordId: id,
      action: 'CREATE',
      actorUserId: writer.userId,
      veterinaryId: writer.veterinaryId,
    });

    return {
      id,
      status,
      petId,
      ...input,
      source: writer.source,
      recordedBy: { userId: writer.userId, veterinaryId: writer.veterinaryId },
      createdAt: new Date().toISOString(),
    };
  }
}
