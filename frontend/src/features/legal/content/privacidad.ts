import type { LegalDocument } from './types'

/**
 * Política de privacidad de DEMOSTRACIÓN (D-27, RB-08): redactada por la IA a partir de los datos que
 * realmente guarda el MVP, sin revisión de un abogado. La página muestra el aviso. Antes de operar con
 * clientes reales, un abogado debe revisarla o reemplazarla.
 */
export const PRIVACIDAD: LegalDocument = {
  title: 'Política de privacidad',
  updatedAt: '2026-12-21',
  demo: true,
  sections: [
    {
      heading: '1. Quién trata tus datos',
      paragraphs: [
        'DigitalizaTuPyme, un proyecto académico de demostración, trata los datos que se describen aquí según la Ley 19.628 sobre protección de la vida privada.',
      ],
    },
    {
      heading: '2. Qué datos guardamos',
      paragraphs: [
        'De tu cuenta: nombre, correo, teléfono o WhatsApp si lo agregas, la contraseña cifrada (nunca en texto legible) y la fecha en que aceptaste esta política.',
        'De tu tienda: nombre, rubro, descripción, logo, colores, medios de pago aceptados, productos, inventario y pedidos.',
        'De los clientes de tus pedidos: el nombre y, si lo entregan, su correo o teléfono, para que puedas contactarlos.',
        'Para la seguridad de tu sesión: la dirección IP y el navegador desde donde ingresas, asociados a cada sesión.',
        'Además, tus solicitudes de soporte, tus respuestas a la encuesta de satisfacción y el registro de tus pagos (monto, fecha y estado, sin datos de tarjeta).',
      ],
    },
    {
      heading: '3. Para qué los usamos',
      paragraphs: [
        'Para prestarte el servicio: mostrar tu vitrina, gestionar pedidos e inventario, generar reportes, cobrar tu plan y responder tus consultas.',
        'Para proteger tu cuenta: detectar intentos de acceso indebido y registrar cambios importantes.',
        'No vendemos tus datos ni los usamos para publicidad.',
      ],
    },
    {
      heading: '4. Con quién se comparten',
      paragraphs: [
        'Con proveedores que hacen funcionar la plataforma: alojamiento de la aplicación y la base de datos, almacenamiento de imágenes y registro de errores técnicos. Los errores se registran sin tu correo, tus cookies ni tus datos de sesión.',
        'Con WebPay o Mercado Pago, solo para procesar los pagos que tú inicias. Los datos de tu tarjeta los ingresas directamente en ellos.',
      ],
    },
    {
      heading: '5. Cookies',
      paragraphs: [
        'Usamos una cookie necesaria para mantener tu sesión iniciada. No requiere tu consentimiento porque sin ella no puedes ingresar.',
        'Si el sitio tiene activada la analítica, te preguntamos antes de usarla. Solo si aceptas se cargan las cookies de Google Analytics, que miden de forma agregada qué páginas se visitan. Puedes cambiar tu elección cuando quieras desde "Preferencias de cookies", al pie de la página.',
      ],
    },
    {
      heading: '6. Tus derechos',
      paragraphs: [
        'Puedes acceder a tus datos y corregirlos en Mi cuenta. Desde ahí también puedes descargar una copia de tus datos en un archivo y eliminar tu cuenta.',
        'Al eliminarla, tus datos personales y los de los clientes de tus pedidos se anonimizan de inmediato. Se conservan solo registros sin datos personales para estadísticas y seguridad.',
        'Para cualquier otra solicitud sobre tus datos, escríbenos desde la sección de soporte en Mi cuenta.',
      ],
    },
    {
      heading: '7. Seguridad',
      paragraphs: [
        'Las conexiones van cifradas, las contraseñas se guardan con un algoritmo de cifrado de un solo sentido y existe un procedimiento para respaldar y restaurar la base de datos.',
      ],
    },
    {
      heading: '8. Cambios',
      paragraphs: ['Si cambiamos esta política, publicaremos la nueva versión en esta página con su fecha.'],
    },
  ],
}
