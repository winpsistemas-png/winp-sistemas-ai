"use client";

import { useState } from "react";

export function PasswordField() {
  const [visible, setVisible] = useState(false);
  return (
    <>
      <label htmlFor="password">Senha</label>
      <div className="flex gap-2">
        <input
          className="min-w-0 flex-1"
          id="password"
          name="password"
          type={visible ? "text" : "password"}
          autoComplete="current-password"
          autoCapitalize="none"
          spellCheck={false}
          maxLength={1024}
          required
        />
        <button type="button" aria-controls="password" onClick={() => setVisible(!visible)}>
          {visible ? "Ocultar" : "Mostrar"}
        </button>
      </div>
    </>
  );
}
