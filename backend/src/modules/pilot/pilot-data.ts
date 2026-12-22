import type { StoreCategory } from '../stores/stores.schemas.js'

/**
 * 20 tiendas de EJEMPLO para medir los KPIs del entregable (spec 5B-1, alcance 6). Todo es ficticio:
 * nombres inventados, correos `@piloto.example` (dominio reservado, no recibe correo) y teléfonos +569000000xx.
 * Los perfiles están elegidos para cubrir los casos que el cálculo debe distinguir: onboarding completo o a
 * medias, completo sin productos publicados, plan pagado vigente o vencido, con y sin respuesta NPS.
 */

export const PILOT_EMAIL_DOMAIN = 'piloto.example'
export const PILOT_SLUG_SUFFIX = '-piloto'
export const DEFAULT_PILOT_PASSWORD = 'Tiendas de ejemplo del piloto 2026'

export type PilotOnboarding = 'paso_1' | 'paso_2' | 'paso_3' | 'paso_4' | 'completo'
/** `vencido`: pagó el Plan Emprendedor, se le venció y volvió al gratuito. */
export type PilotPlan = 'gratuito' | 'emprendedor' | 'vencido'
/** Pedidos por día: bajo 0–2, medio 1–4, alto 3–7. */
export type PilotVolume = 'bajo' | 'medio' | 'alto'

export interface PilotStore {
  key: string
  name: string
  owner: string
  category: StoreCategory
  description: string
  onboarding: PilotOnboarding
  plan: PilotPlan
  /** Productos (nombre y precio en CLP); se publican los primeros `published`. */
  products: readonly (readonly [string, number])[]
  published: number
  volume: PilotVolume
  /** Respuesta a la encuesta NPS (0–10), o `null` si no respondió. */
  nps: number | null
  npsComment?: string
}

export const PILOT_STORES: readonly PilotStore[] = [
  {
    key: 'almacen-la-esquina',
    name: 'Almacén La Esquina',
    owner: 'Carmen Soto',
    category: 'alimentos',
    description: 'Abarrotes y productos de barrio, con despacho en la villa.',
    onboarding: 'completo',
    plan: 'emprendedor',
    products: [['Arroz grado 1 (1 kg)', 1590], ['Aceite maravilla (1 L)', 2790], ['Azúcar (1 kg)', 1290], ['Fideos spaghetti (400 g)', 990], ['Té en bolsitas (100 u)', 2490], ['Leche entera (1 L)', 1190]],
    published: 6,
    volume: 'alto',
    nps: 10,
    npsComment: 'Ahora mis vecinos me piden por WhatsApp con la lista lista.',
  },
  {
    key: 'verduleria-el-huerto',
    name: 'Verdulería El Huerto',
    owner: 'Luis Muñoz',
    category: 'alimentos',
    description: 'Frutas y verduras frescas de la vega, todos los días.',
    onboarding: 'completo',
    plan: 'gratuito',
    products: [['Tomate (1 kg)', 1490], ['Palta hass (1 kg)', 4990], ['Lechuga escarola', 890], ['Papas (malla 5 kg)', 3990], ['Plátanos (1 kg)', 1290]],
    published: 5,
    volume: 'alto',
    nps: 9,
  },
  {
    key: 'pasteleria-dulce-hogar',
    name: 'Pastelería Dulce Hogar',
    owner: 'Paula Rojas',
    category: 'panaderia',
    description: 'Tortas y kuchenes por encargo para cumpleaños y celebraciones.',
    onboarding: 'completo',
    plan: 'emprendedor',
    products: [['Torta de mil hojas (15 personas)', 24990], ['Kuchen de manzana', 8990], ['Pie de limón', 9990], ['Alfajores de manjar (6 u)', 4500]],
    published: 4,
    volume: 'medio',
    nps: 9,
    npsComment: 'Los reportes me ayudan a saber qué tortas preparar el fin de semana.',
  },
  {
    key: 'empanadas-la-fonda',
    name: 'Empanadas La Fonda',
    owner: 'Jorge Fuentes',
    category: 'panaderia',
    description: 'Empanadas de horno y fritas, por unidad o por docena.',
    onboarding: 'completo',
    plan: 'gratuito',
    products: [['Empanada de pino', 2200], ['Empanada de queso', 1800], ['Empanada napolitana', 2000], ['Docena de pino', 24000]],
    published: 4,
    volume: 'alto',
    nps: 8,
  },
  {
    key: 'pequenos-pasos',
    name: 'Ropa Infantil Pequeños Pasos',
    owner: 'Daniela Vera',
    category: 'ropa',
    description: 'Ropa de algodón para guaguas y niños de 0 a 8 años.',
    onboarding: 'completo',
    plan: 'gratuito',
    products: [['Body manga larga', 6990], ['Pijama polar', 12990], ['Buzo de algodón', 14990], ['Gorro tejido', 5990], ['Calcetines (3 pares)', 3990]],
    published: 5,
    volume: 'medio',
    nps: 10,
  },
  {
    key: 'tejidos-del-sur',
    name: 'Tejidos del Sur',
    owner: 'Rosa Antilef',
    category: 'artesania',
    description: 'Chalecos, bufandas y mantas tejidas a mano con lana natural.',
    onboarding: 'completo',
    plan: 'gratuito',
    products: [['Bufanda de lana', 15990], ['Chaleco tejido', 34990], ['Manta de telar', 49990]],
    published: 3,
    volume: 'bajo',
    nps: 9,
  },
  {
    key: 'cosmetica-raices',
    name: 'Cosmética Natural Raíces',
    owner: 'Valentina Castro',
    category: 'belleza',
    description: 'Jabones, cremas y bálsamos naturales hechos en Valparaíso.',
    onboarding: 'completo',
    plan: 'emprendedor',
    products: [['Jabón de rosa mosqueta', 3990], ['Crema de caléndula', 7990], ['Bálsamo labial', 2990], ['Shampoo sólido', 6490], ['Aceite corporal', 8990]],
    published: 5,
    volume: 'medio',
    nps: 10,
  },
  {
    key: 'barberia-el-puerto',
    name: 'Barbería El Puerto',
    owner: 'Matías Díaz',
    category: 'servicios',
    description: 'Cortes, barba y productos para el cuidado masculino.',
    onboarding: 'completo',
    plan: 'gratuito',
    products: [['Corte de pelo', 9000], ['Perfilado de barba', 6000], ['Cera para peinar', 7990]],
    published: 3,
    volume: 'medio',
    nps: 7,
  },
  {
    key: 'miel-del-valle',
    name: 'Miel del Valle',
    owner: 'Hernán Pizarro',
    category: 'alimentos',
    description: 'Miel de ulmo y multifloral de apicultores del valle.',
    onboarding: 'completo',
    plan: 'gratuito',
    products: [['Miel de ulmo (500 g)', 7990], ['Miel multifloral (1 kg)', 11990], ['Propóleo (gotario)', 5990]],
    published: 3,
    volume: 'bajo',
    nps: 9,
  },
  {
    key: 'floreria-los-aromos',
    name: 'Florería Los Aromos',
    owner: 'Camila Navarro',
    category: 'artesania',
    description: 'Ramos y arreglos florales con entrega en el día.',
    onboarding: 'completo',
    plan: 'gratuito',
    products: [['Ramo de rosas (12 u)', 19990], ['Arreglo de temporada', 24990], ['Plantas suculentas', 4990]],
    published: 3,
    volume: 'bajo',
    nps: 6,
    npsComment: 'Me falta poder programar entregas para una fecha.',
  },
  {
    key: 'huevos-la-granja',
    name: 'Huevos de Campo La Granja',
    owner: 'Pedro Lagos',
    category: 'alimentos',
    description: 'Huevos de gallinas libres, reparto semanal.',
    onboarding: 'completo',
    plan: 'gratuito',
    products: [['Bandeja de 30 huevos', 7500], ['Media docena', 1990]],
    published: 2,
    volume: 'medio',
    nps: 9,
  },
  {
    key: 'cafe-grano-de-oro',
    name: 'Café Grano de Oro',
    owner: 'Ignacio Bravo',
    category: 'alimentos',
    description: 'Café de especialidad tostado en pequeños lotes.',
    onboarding: 'completo',
    plan: 'vencido',
    products: [['Café en grano (250 g)', 8990], ['Café molido (250 g)', 8990], ['Prensa francesa', 19990]],
    published: 3,
    volume: 'bajo',
    nps: 8,
  },
  {
    key: 'cobre-andino',
    name: 'Joyas Cobre Andino',
    owner: 'Francisca Tapia',
    category: 'artesania',
    description: 'Aros, collares y pulseras de cobre y piedras nacionales.',
    onboarding: 'completo',
    plan: 'gratuito',
    products: [['Aros de cobre', 8990], ['Collar de lapislázuli', 18990], ['Pulsera trenzada', 6990]],
    published: 3,
    volume: 'bajo',
    nps: 10,
  },
  {
    key: 'libreria-el-lector',
    name: 'Librería El Lector',
    owner: 'Andrés Salinas',
    category: 'otro',
    description: 'Libros usados y útiles escolares.',
    // Terminó el onboarding pero dejó sus productos sin publicar: no cuenta como activada (D-22).
    onboarding: 'completo',
    plan: 'gratuito',
    products: [['Cuaderno universitario', 1990], ['Set de lápices de colores', 3490]],
    published: 0,
    volume: 'bajo',
    nps: 5,
    npsComment: 'No tuve tiempo de sacar fotos a los productos.',
  },
  {
    key: 'frutos-secos-nogal',
    name: 'Frutos Secos El Nogal',
    owner: 'Marcela Cortés',
    category: 'alimentos',
    description: 'Nueces, almendras y mezclas para picar.',
    // Publicó productos pero no terminó el paso 4: no cuenta como activada (D-22).
    onboarding: 'paso_4',
    plan: 'gratuito',
    products: [['Nueces mariposa (500 g)', 6990], ['Almendras (500 g)', 7990], ['Mix de frutos secos (500 g)', 5990]],
    published: 3,
    volume: 'bajo',
    nps: 7,
  },
  {
    key: 'ferreteria-el-tornillo',
    name: 'Ferretería El Tornillo',
    owner: 'Raúl Espinoza',
    category: 'otro',
    description: 'Herramientas y materiales para la casa.',
    onboarding: 'paso_3',
    plan: 'gratuito',
    products: [],
    published: 0,
    volume: 'bajo',
    nps: null,
  },
  {
    key: 'patitas-felices',
    name: 'Peluquería Canina Patitas Felices',
    owner: 'Javiera Morales',
    category: 'servicios',
    description: 'Baño y corte para perros pequeños y medianos.',
    onboarding: 'paso_2',
    plan: 'gratuito',
    products: [],
    published: 0,
    volume: 'bajo',
    nps: null,
  },
  {
    key: 'moda-calle-ocho',
    name: 'Moda Urbana Calle Ocho',
    owner: 'Benjamín Reyes',
    category: 'ropa',
    description: 'Poleras y polerones con diseños propios.',
    onboarding: 'paso_1',
    plan: 'gratuito',
    products: [],
    published: 0,
    volume: 'bajo',
    nps: null,
  },
  {
    key: 'masa-madre',
    name: 'Panadería Masa Madre',
    owner: 'Sofía Herrera',
    category: 'panaderia',
    description: 'Pan de masa madre horneado cada mañana.',
    onboarding: 'completo',
    plan: 'gratuito',
    products: [['Hogaza de campo', 4500], ['Pan integral con semillas', 4990], ['Baguette', 2490], ['Focaccia de romero', 3990]],
    published: 4,
    volume: 'medio',
    nps: 9,
  },
  {
    key: 'velas-luna',
    name: 'Velas Aroma de Luna',
    owner: 'Antonia Silva',
    category: 'artesania',
    description: 'Velas de soya aromáticas hechas a mano.',
    onboarding: 'paso_3',
    plan: 'gratuito',
    products: [['Vela de lavanda', 7990]],
    published: 0,
    volume: 'bajo',
    nps: 8,
  },
]

/** Clientes ficticios de los pedidos de ejemplo. */
export const PILOT_CUSTOMERS = [
  'Ana P.', 'Bruno G.', 'Catalina R.', 'Diego M.', 'Elena V.', 'Felipe S.', 'Gabriela T.', 'Hugo C.',
  'Isidora L.', 'Joaquín F.', 'Karen O.', 'Lucas B.', 'Martina A.', 'Nicolás E.', 'Olivia N.', 'Pablo H.',
] as const
