import Link from "next/link";
import { agendaSorrisoUrl } from "@/lib/modules";
import { sections, type Section } from "@/lib/sections";

export function Panel({
  company,
  section,
  base,
  demo,
  session,
  children,
}: {
  company: string;
  section: Section;
  base: string;
  demo?: boolean;
  session: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div className="mx-auto grid min-h-screen max-w-[88rem] gap-5 p-4 md:grid-cols-[14rem_minmax(0,1fr)] md:p-6">
      <aside className="self-start p-4">
        <p className="text-xl font-extrabold tracking-tight">Winp Sistemas AI</p>
        <p className="muted mb-4 mt-1 text-sm">{company}</p>
        <nav aria-label="Área de trabalho" className="flex flex-wrap gap-1 md:block">
          {Object.entries(sections).map(([key, item]) => (
            <Link
              key={key}
              href={`${base}/${key}`}
              aria-current={section === key ? "page" : undefined}
            >
              {item.title}
            </Link>
          ))}
        </nav>
        <div className="mt-4 border-t pt-3 text-xs">
          <p className="muted mb-1 font-medium">Serviço integrado</p>
          <a href={agendaSorrisoUrl} target="_blank" rel="noreferrer">
            Abrir Agenda Sorriso ↗
          </a>
        </div>
        <div className="mt-4 text-sm">{session}</div>
      </aside>
      <main className="min-w-0 px-1 py-3 md:px-5">
        {demo && <p className="muted mb-3 text-sm font-semibold">Piloto LUCOF · dados fictícios</p>}
        <h1 className="text-3xl font-bold tracking-tight md:text-4xl">{sections[section].title}</h1>
        <p className="muted mb-6 mt-2">{sections[section].description}</p>
        {children}
      </main>
    </div>
  );
}

export function Records({
  items,
  empty,
}: {
  items: { title: string; detail: string; href?: string; external?: boolean }[];
  empty: string;
}) {
  if (!items.length) return <p className="panel muted p-5">{empty}</p>;

  return (
    <ul className="grid gap-3 sm:grid-cols-2">
      {items.map((item, index) => (
        <li key={index} className="panel min-w-0 break-words p-5">
          {item.href ? (
            item.external ? (
              <a href={item.href} target="_blank" rel="noreferrer" className="block">
                <p className="text-lg font-semibold">{item.title} ↗</p>
                <p className="muted mt-1 text-sm">{item.detail}</p>
              </a>
            ) : (
              <Link href={item.href} className="block">
                <p className="text-lg font-semibold">{item.title} →</p>
                <p className="muted mt-1 text-sm">{item.detail}</p>
              </Link>
            )
          ) : (
            <>
              <p className="text-lg font-semibold">{item.title}</p>
              <p className="muted mt-1 text-sm">{item.detail}</p>
            </>
          )}
        </li>
      ))}
    </ul>
  );
}
