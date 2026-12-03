export async function register() {
  // Tylko w środowisku Node (nie Edge): baza, migracje, harmonogram.
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { bootstrap } = await import("./server/bootstrap");
    await bootstrap();
  }
}
