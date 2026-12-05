// Manda el lead a /api/lead y espera la respuesta.
// Devuelve true solo si el aviso por mail salió: es el único canal que el dueño mira.
// Si el mail falla devuelve false y el formulario muestra el botón de WhatsApp.

export type DatosLead = {
  nombre: string;
  apellido: string;
  email: string;
  telefono: string;
  barrio: string;
  problema: string;
  web?: string; // honeypot: campo oculto, una persona lo deja vacío
};

export async function registrarLead(
  datos: DatosLead,
  origen: "hero" | "contacto"
): Promise<boolean> {
  try {
    const res = await fetch("/api/lead", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...datos, origen }),
    });
    if (!res.ok) return false;
    const json = await res.json();
    return Boolean(json.ok && json.mail);
  } catch {
    return false;
  }
}