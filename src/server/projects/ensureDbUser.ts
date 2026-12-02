import { currentUser } from '@clerk/nextjs/server';
import { eq } from 'drizzle-orm';

import { db } from '~/server/db';
import { users } from '~/server/db/schema';

/**
 * Returns the signed-in user's id, creating their `users` row from Clerk
 * when the webhook has not written it yet (projects reference that row).
 */
export async function ensureDbUser(): Promise<string> {
  const user = await currentUser();

  if (!user?.id) {
    throw new Error('Usuario no autenticado');
  }
  const userId = user.id;

  const existing = await db.query.users.findFirst({
    where: eq(users.id, userId),
  });
  if (existing) return userId;

  const primaryEmail = user.emailAddresses.find(
    (email) => email.id === user.primaryEmailAddressId
  );
  if (!primaryEmail?.emailAddress) {
    throw new Error('No se pudo obtener el email del usuario');
  }

  try {
    await db.insert(users).values({
      id: userId,
      name:
        user.firstName && user.lastName
          ? `${user.firstName} ${user.lastName}`
          : (user.firstName ?? 'Usuario'),
      email: primaryEmail.emailAddress,
      role: 'estudiante',
      subscriptionStatus: 'inactive',
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    const created = await db.query.users.findFirst({
      where: eq(users.id, userId),
    });
    if (!created) {
      throw new Error('Error al crear el usuario en la base de datos');
    }
  } catch (error) {
    console.error('Error creating user:', error);
    throw new Error('Error al crear el usuario en la base de datos');
  }

  return userId;
}
