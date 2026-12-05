import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { Resend } from "resend";
import { site } from "../../../lib/site";

// Guarda el lead en Supabase y avisa por mail. Si algo falla, igual responde:
// el formulario abre WhatsApp de todas formas, así el lead nunca se pierde.

type Lead = {
  nombre: string;
  apellido?: string;
  email?: string;
  telefono?: string;
  barrio?: string;
  problema?: string;
  origen?: string;
  web?: string; // honeypot: campo oculto que un humano nunca llena
};

// Escapa HTML para que nadie meta etiquetas o links en el mail.
function esc(s: string) {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

// Limpia un campo: texto, sin espacios de más, con tope de largo.
function limpiar(v: unknown, max: number) {
  return String(v ?? "").trim().slice(0, max);
}

export async function POST(req: Request) {
  let lead: Lead;
  try {
    lead = await req.json();
  } catch {
    return NextResponse.json({ ok: false, error: "JSON inválido" }, { status: 400 });
  }

  if (!lead || typeof lead !== "object") {
    return NextResponse.json({ ok: false, error: "Datos inválidos" }, { status: 400 });
  }

  // Honeypot: si viene lleno es un bot. Respondemos "ok" sin guardar nada.
  if (lead.web) {
    return NextResponse.json({ ok: true, guardado: false, mail: false });
  }

  const nombre = limpiar(lead.nombre, 80);
  if (!nombre) {
    return NextResponse.json({ ok: false, error: "Falta el nombre" }, { status: 400 });
  }

  const datos = {
    nombre,
    apellido: limpiar(lead.apellido, 80) || null,
    email: limpiar(lead.email, 120) || null,
    telefono: limpiar(lead.telefono, 30) || null,
    barrio: limpiar(lead.barrio, 80) || null,
    problema: limpiar(lead.problema, 1000) || null,
    origen: limpiar(lead.origen, 30) || "hero",
  };

  const resultado = { guardado: false, mail: false };

  // 1. Supabase
  try {
    const supabase = createClient(
      process.env.SUPABASE_URL!,
      process.env.SUPABASE_SERVICE_ROLE_KEY!,
      { auth: { persistSession: false } }
    );
    const { error } = await supabase.from("bayres_leads").insert(datos);
    if (error) throw error;
    resultado.guardado = true;
  } catch (e) {
    console.error("[lead] Supabase:", e);
  }

  // 2. Resend
  try {
    if (process.env.RESEND_API_KEY) {
      const resend = new Resend(process.env.RESEND_API_KEY);
      const filas = Object.entries(datos)
        .filter(([, v]) => v)
        .map(
          ([k, v]) =>
            `<tr><td style="padding:4px 12px 4px 0;color:#666">${esc(k)}</td><td style="padding:4px 0"><b>${esc(String(v))}</b></td></tr>`
        )
        .join("");
      const { error: errorMail } = await resend.emails.send({
        from: `${site.nombre} <bayres@bunnytech.ar>`,
        to: site.email,
        subject: `Nuevo lead (${datos.origen}): ${datos.nombre} ${datos.apellido ?? ""}`.trim(),
        html: `<h2 style="font-family:sans-serif">Nueva consulta desde la web</h2><table style="font-family:sans-serif;font-size:14px">${filas}</table>`,
      });
      if (errorMail) throw errorMail;
      resultado.mail = true;
    }
  } catch (e) {
    console.error("[lead] Resend:", e);
  }

  return NextResponse.json({ ok: true, ...resultado });
}