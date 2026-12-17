/** Lo que se puede hacer en NeoBanco (F1 a F10 de la spec). Solo funcionalidad que existe. */
const CAPACIDADES = [
  {
    titulo: "Cuentas y transferencias",
    texto: "Abre cuentas con su IBAN, mueve dinero entre ellas y consulta cada movimiento.",
  },
  {
    titulo: "Tarjetas de débito y crédito",
    texto: "Con límite, compras simuladas y liquidación del crédito dispuesto.",
  },
  {
    titulo: "Domiciliaciones y tributos",
    texto: "Mandatos con su cuenta a la vista y pago de tributos con justificante en PDF.",
  },
  {
    titulo: "Depósitos y retiradas",
    texto: "Ingresa con tarjeta mediante Stripe (modo de prueba) y retira hasta lo que tengas.",
  },
  {
    titulo: "Préstamos",
    texto: "Solicítalos, un administrador los valida y tú decides si los aceptas.",
  },
  {
    titulo: "Acceso sin contraseña",
    texto: "Entras con un enlace de un solo uso que llega a tu correo.",
  },
] as const;

export function Capacidades({ compacta = false }: { compacta?: boolean }) {
  return (
    <ul className={compacta ? "capacidades capacidades--compacta" : "capacidades"}>
      {CAPACIDADES.map((c) => (
        <li key={c.titulo}>
          <h3>{c.titulo}</h3>
          <p>{c.texto}</p>
        </li>
      ))}
    </ul>
  );
}
