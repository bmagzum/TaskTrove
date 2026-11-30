"use client"

export function LoadingScreen() {
  return (
    <div className="flex min-h-screen items-center justify-center">
      <div className="text-center">
        <h1 className="mb-4 text-2xl font-bold">TaskTrove</h1>
        <p className="text-muted-foreground">Redirecting to your tasks...</p>
      </div>
    </div>
  )
}
