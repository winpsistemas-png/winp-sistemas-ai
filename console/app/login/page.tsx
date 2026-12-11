import Link from "next/link";
import { connection } from "@/lib/supabase";
import { signIn } from "./actions";

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ erro?: string }>;
}) {
  const { erro } = await searchParams;
  return (
    <main className="mx-auto max-w-md p-5 pt-14">
      <h1 className="mb-5 text-3xl font-bold">Acesso da equipe</h1>
      <div className="panel mb-4 p-5">
        {connection() ? (
          <form action={signIn} className="grid gap-3">
            <label htmlFor="email">E-mail</label>
            <input
              id="email"
              name="email"
              type="email"
              autoComplete="username"
              maxLength={254}
              required
            />
            <label htmlFor="password">Senha</label>
            <input
              id="password"
              name="password"
              type="password"
              autoComplete="current-password"
              maxLength={1024}
              required
            />
            {erro && <p role="alert">Falha ao entrar. Confira as credenciais e tente novamente.</p>}
            <button type="submit">Entrar</button>
          </form>
        ) : (
          <p>O acesso da equipe estará disponível ao configurar o Supabase.</p>
        )}
      </div>
      <Link href="/demo/dashboard">Abrir demonstração LUCOF</Link>
    </main>
  );
}
