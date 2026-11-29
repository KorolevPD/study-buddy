import { Button } from "@workspace/ui/components/button"

export default function Page() {
  return (
    <main className="flex min-h-svh items-center justify-center p-6">
      <div className="flex w-full max-w-md flex-col items-center gap-8 text-center">
        <h1 className="font-heading text-4xl font-semibold tracking-tight text-balance sm:text-5xl">
          Study-Buddy
        </h1>
        <div className="flex w-full flex-col gap-3 sm:w-auto sm:flex-row sm:justify-center">
          <Button variant="outline" size="lg" className="sm:min-w-40">
            Войти
          </Button>
          <Button size="lg" className="sm:min-w-40">
            Зарегистрироваться
          </Button>
        </div>
      </div>
    </main>
  )
}
