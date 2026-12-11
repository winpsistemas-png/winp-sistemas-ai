import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";

export function connection() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  return url && key ? { url, key } : null;
}

export async function serverClient() {
  const config = connection();
  if (!config) return null;
  const jar = await cookies();

  return createServerClient(config.url, config.key, {
    cookies: {
      getAll: () => jar.getAll(),
      setAll: (values) => {
        try {
          values.forEach(({ name, value, options }) => jar.set(name, value, options));
        } catch {
          // O proxy renova os cookies antes de executar Server Components.
        }
      },
    },
  });
}
