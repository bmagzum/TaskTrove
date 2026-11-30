export async function register() {
  // Only skip when explicitly running in the edge runtime. In standalone prod builds
  // NEXT_RUNTIME is often undefined, so allow initialization by default.
  if (process.env.NEXT_RUNTIME === "edge") {
    return
  }

  try {
    // Ensure local data/data.json exists before scheduler or API routes read it
    // eslint-disable-next-line no-restricted-syntax -- dynamic import required during instrumentation bootstrap
    const { initializeDataFileIfNeeded } = await import("./lib/utils/data-initialization")
    await initializeDataFileIfNeeded()

    // eslint-disable-next-line no-restricted-syntax -- dynamic import required during instrumentation bootstrap
    const { bootstrapScheduler } = await import("./lib/scheduler/bootstrap")
    await bootstrapScheduler()
  } catch (error) {
    console.error("Failed to initialize server:", error)
  }
}
