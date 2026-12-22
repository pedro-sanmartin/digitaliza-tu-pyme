import type { LegalDocument } from './types'

/**
 * Términos y condiciones de DEMOSTRACIÓN (D-27): redactados por la IA a partir de lo que hace el MVP,
 * sin revisión de un abogado. La página muestra el aviso. Antes de operar con clientes reales,
 * un abogado debe revisarlos o reemplazarlos.
 */
export const TERMINOS: LegalDocument = {
  title: 'Términos y condiciones',
  updatedAt: '2026-12-21',
  demo: true,
  sections: [
    {
      heading: '1. Qué es DigitalizaTuPyme',
      paragraphs: [
        'DigitalizaTuPyme es una plataforma web para que pequeños negocios de Chile publiquen su catálogo, reciban pedidos por WhatsApp o desde su vitrina, lleven su inventario y vean reportes de ventas.',
        'Esta versión es una demostración de un proyecto académico. Los pagos funcionan en modo de prueba y no se cobra dinero real.',
      ],
    },
    {
      heading: '2. Tu cuenta',
      paragraphs: [
        'Para usar la plataforma creas una cuenta con tu nombre, tu correo y una contraseña. Eres responsable de mantener tu contraseña en reserva y de la actividad que se realice con tu cuenta.',
        'Cada cuenta administra una tienda. Debes ser mayor de edad y tener derecho a vender los productos que publiques.',
      ],
    },
    {
      heading: '3. Tu contenido',
      paragraphs: [
        'Los productos, precios, fotos y descripciones que publiques siguen siendo tuyos. Nos autorizas a mostrarlos en tu vitrina y dentro de la plataforma mientras tu cuenta esté activa.',
        'No puedes publicar productos ilegales, contenido que infrinja derechos de terceros ni información engañosa sobre precios o disponibilidad.',
      ],
    },
    {
      heading: '4. Planes y pagos',
      paragraphs: [
        'Existe un plan gratuito con un límite de productos y planes de pago con más funciones. Los precios y límites vigentes se muestran en la sección Planes antes de contratar.',
        'Los pagos se procesan a través de WebPay o Mercado Pago. DigitalizaTuPyme no recibe ni guarda los datos de tu tarjeta. Al vencer un plan de pago sin renovación, la tienda vuelve al plan gratuito sin perder sus datos.',
      ],
    },
    {
      heading: '5. Pedidos de tus clientes',
      paragraphs: [
        'La venta es entre tu negocio y tu cliente. Tú defines los precios, la entrega y la atención. La plataforma registra el pedido y te ayuda a gestionarlo, pero no es parte de la compraventa.',
      ],
    },
    {
      heading: '6. Disponibilidad',
      paragraphs: [
        'Hacemos lo posible para que el servicio esté disponible y contamos con un procedimiento de respaldo de la base de datos, pero al ser una demostración no garantizamos un funcionamiento ininterrumpido ni libre de errores.',
      ],
    },
    {
      heading: '7. Término de la cuenta',
      paragraphs: [
        'Puedes eliminar tu cuenta cuando quieras desde Mi cuenta. Podemos suspender una cuenta que incumpla estos términos.',
        'Al eliminarla, tus datos personales y los de los clientes de tus pedidos se anonimizan, y tus productos dejan de mostrarse. Se conservan solo registros sin datos personales para estadísticas y seguridad.',
      ],
    },
    {
      heading: '8. Cambios y contacto',
      paragraphs: [
        'Si cambiamos estos términos, publicaremos la nueva versión en esta página con su fecha. Puedes escribirnos desde Mi cuenta, en la sección de soporte.',
        'Estos términos se rigen por las leyes de la República de Chile.',
      ],
    },
  ],
}
