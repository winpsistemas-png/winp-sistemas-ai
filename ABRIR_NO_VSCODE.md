# Abrir no VS Code

1. Extraia a pasta de entrega em um local seu e abra **a pasta `Winp-Atendimento-VSCode-2026-12-11`** no VS Code (`Arquivo` → `Abrir Pasta`). A raiz contém o Worker; `console/` contém o painel.
2. Leia `CONTINUIDADE_PARA_OUTRA_IA.md` antes de pedir alterações a outra IA.
3. Com Node.js e npm instalados, execute na raiz:

```powershell
npm ci
npm --prefix console ci
npm run check:all
npm run format:check
```

4. Para executar localmente, abra dois terminais na raiz:

```powershell
npm run dev
```

```powershell
npm --prefix console run dev
```

O Worker usa o vínculo da conta Cloudflare para inferência de IA mesmo no desenvolvimento local. O painel abre a demonstração sem Supabase, mas login e dados reais exigem configuração própria. Nenhuma credencial acompanha esta pasta.

Para conversar com a IA já publicada, use <https://atendimento.winp.com.br/assistente>. Para continuar o desenvolvimento em outro computador, configure os acessos nas plataformas oficiais; não transporte sessões ou arquivos de autenticação desta máquina.
