// Installs the Husky Git hooks for local development.
// Skipped in CI and production so `npm install` never fails there.
const isCiOrProduction =
  process.env.NODE_ENV === 'production' || process.env.CI === 'true';

if (!isCiOrProduction) {
  try {
    const { default: installHooks } = await import('husky');
    const message = installHooks();

    if (message) {
      console.log(message);
    }
  } catch (error) {
    console.warn(
      'Husky install skipped:',
      error instanceof Error ? error.message : error
    );
  }
}
