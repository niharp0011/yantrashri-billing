export async function register() {
  if (process.env.NEXT_RUNTIME === 'nodejs') {
    const { ensureSystemUsersBootstrap } = await import('@/lib/auth/bootstrap');
    await ensureSystemUsersBootstrap();
  }
}
