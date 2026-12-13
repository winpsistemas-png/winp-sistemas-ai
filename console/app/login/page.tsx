import Link from "next/link";
import { connection } from "@/lib/supabase";
import { PasswordField } from "./password-field";

const errors: Record<string, string> = {
  credenciais:
    "O Supabase recusou o e-mail ou a senha. Use a senha do Atendimento e confira se o navegador preencheu outra.",
  campos: "Preencha o e-mail e a senha do Atendimento.",
  origem: "Abra o login diretamente no painel e tente novamente.",
  limite: "Muitas tentativas. Aguarde alguns minutos antes de tentar de novo.",
  servico: "Não foi possível iniciar a sessão. Tente novamente em instantes.",
};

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
          <form method="post" action="/login/entrar" className="grid gap-3">
            <label htmlFor="email">E-mail</label>
            <input
              id="email"
              name="email"
              type="email"
              autoComplete="username"
              maxLength={254}
              required
            />
            <PasswordField />
            {erro && (
              <p role="alert">{Object.hasOwn(errors, erro) ? errors[erro] : errors.servico}</p>
            )}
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
