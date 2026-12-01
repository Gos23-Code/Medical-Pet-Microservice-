import { NextRequest, NextResponse } from 'next/server';
import { withAuth } from '@/src/infrastructure/auth/with-auth';
import { authorizePet } from '@/src/infrastructure/auth/clinical-access';
import { petIdOfAllergy } from '@/src/infrastructure/database/pet-lookup';
import { ConfirmAllergyUseCase } from '@/src/application/use-cases/pet-health/confirm-allergy.use-case';
import { NotFoundError } from '@/src/infrastructure/http/api-error';
import {
  auditRepository,
  notifyOwner,
  correctionRepository,
  petHealthRepository,
  toWriter,
} from '@/src/infrastructure/clinical/pet-health-http';

// POST /api/allergies/[id]/confirm → una clínica con CLINICAL_WRITE confirma una alergia declarada por el dueño.
// El dueño recibe 403 (OWNER_CANNOT_CONFIRM). Motivo opcional en el body: { "reason": "..." }.
export const POST = withAuth(async (request: NextRequest, context: { params: Promise<{ id: string }> }, actor) => {
  const { id } = await context.params;

  const petId = await petIdOfAllergy(id);
  if (!petId) {
    throw new NotFoundError('ALLERGY_NOT_FOUND', 'La alergia no existe');
  }
  const authorship = await authorizePet(actor, petId, 'CLINICAL_WRITE');

  const body = (await request.json().catch(() => ({}))) as { reason?: unknown };
  const useCase = new ConfirmAllergyUseCase(petHealthRepository(), correctionRepository(), auditRepository());
  const result = await useCase.execute(id, toWriter(authorship), typeof body.reason === 'string' ? body.reason : undefined);

  await notifyOwner(petId, authorship, (target, publisher) =>
    publisher.publishAllergyConfirmed({
      allergyId: id,
      petId,
      userId: target.userId,
      recipient: target.recipient,
      veterinaryId: target.veterinaryId,
      actorType: target.actorType,
      actorId: target.actorId,
      veterinaryName: target.veterinaryName,
      allergen: result.allergen,
      severity: result.severity,
      confirmedAt: new Date().toISOString(),
    })
  );

  return NextResponse.json(
    {
      allergyId: id,
      status: 'CONFIRMED',
      allergen: result.allergen,
      severity: result.severity,
      version: result.version,
      confirmedBy: { userId: authorship.userId, veterinaryId: authorship.veterinaryId },
    },
    { status: 201 }
  );
});
