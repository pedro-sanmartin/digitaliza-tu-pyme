import bcrypt from "bcrypt";
import request from "supertest";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../../src/app.js";
import { createPrisma } from "../../src/shared/db/prisma.js";
import { captureLogger, testEnv } from "../helpers.js";

/** Criterios 1–7 de la spec 1B-1 contra PostgreSQL real. */

const prisma = createPrisma(process.env.DATABASE_URL ?? "");
afterAll(async () => {
  await prisma.$disconnect();
});

beforeEach(async () => {
  await prisma.$executeRawUnsafe(
    'TRUNCATE "auditoria", "sesiones", "movimientos_inventario", "inventarios", "productos", "categorias", "suscripciones", "tiendas", "usuarios" RESTART IDENTITY CASCADE',
  );
});

const PASSWORD = "pan amasado de la casa";
type App = ReturnType<typeof createApp>;

function build(): App {
  return createApp({
    env: testEnv(),
    logger: captureLogger().logger,
    prisma,
    rateLimit: { windowMs: 60_000, limit: 10_000 },
  });
}

/** Registra una cuenta de admin_tienda y devuelve su token de acceso. */
async function signUp(app: App, email = "rosa@panaderia.cl"): Promise<string> {
  const res = await request(app)
    .post("/api/v1/auth/register")
    .send({
      name: "Rosa Pérez",
      email,
      password: PASSWORD,
      acceptPrivacy: true,
    });
  expect(res.status).toBe(201);
  return res.body.accessToken as string;
}

const auth = (token: string) => ({ authorization: `Bearer ${token}` });

const storeBody = (overrides: Record<string, unknown> = {}) => ({
  name: "Almacén La Esquina",
  category: "panaderia",
  whatsapp: "9 1234 5678",
  ...overrides,
});

const createStore = (
  app: App,
  token: string,
  overrides: Record<string, unknown> = {},
) =>
  request(app)
    .post("/api/v1/stores")
    .set(auth(token))
    .send(storeBody(overrides));

const step = (
  app: App,
  token: string,
  n: number,
  body: Record<string, unknown>,
) =>
  request(app)
    .patch(`/api/v1/stores/me/onboarding/${n}`)
    .set(auth(token))
    .send(body);

const createProduct = (
  app: App,
  token: string,
  overrides: Record<string, unknown> = {},
) =>
  request(app)
    .post("/api/v1/products")
    .set(auth(token))
    .send({ name: "Marraqueta", priceClp: 2500, stock: 10, ...overrides });

const auditActions = async (): Promise<string[]> =>
  (await prisma.auditLog.findMany({ orderBy: { createdAt: "asc" } })).map(
    (entry) => entry.action,
  );

describe("creación de la tienda (criterio 1, decisiones 1.a y 2.a)", () => {
  it("crea la tienda con slug, plan gratuito, suscripción activa y el WhatsApp en el usuario", async () => {
    const app = build();
    const token = await signUp(app);
    const res = await createStore(app, token);

    expect(res.status).toBe(201);
    expect(res.body.store).toMatchObject({
      name: "Almacén La Esquina",
      slug: "almacen-la-esquina",
      category: { code: "panaderia", label: expect.any(String) },
      whatsapp: "+56912345678",
      paymentMethods: [],
      plan: { code: "gratuito" },
      products: { total: 0, published: 0 },
      onboardingStatus: "paso_2",
      onboardingStep: 2,
      activated: false,
    });

    const store = await prisma.store.findFirstOrThrow({
      include: { plan: true, subscriptions: true, user: true },
    });
    expect(store.plan.code).toBe("gratuito");
    expect(store.subscriptions).toHaveLength(1);
    expect(store.subscriptions[0]).toMatchObject({
      status: "activa",
      planId: store.planId,
    });
    expect(store.user.phone).toBe("+56912345678");

    const again = await createStore(app, token, { name: "Otra tienda" });
    expect(again.status).toBe(409);
    expect(await prisma.store.count()).toBe(1);
  });

  it("sin tienda, GET /stores/me responde 404 y los datos inválidos responden 422 con cada campo", async () => {
    const app = build();
    const token = await signUp(app);
    const me = await request(app).get("/api/v1/stores/me").set(auth(token));
    expect(me.status).toBe(404);

    const res = await createStore(app, token, {
      name: "x",
      category: "minería",
      whatsapp: "123",
    });
    expect(res.status).toBe(422);
    expect(
      res.body.errors.map((error: { path: string }) => error.path).sort(),
    ).toEqual(["category", "name", "whatsapp"]);
    expect(await prisma.store.count()).toBe(0);
  });

  it("con complete: false crea la tienda sin avanzar del paso 1", async () => {
    const app = build();
    const token = await signUp(app);
    const res = await createStore(app, token, { complete: false });
    expect(res.status).toBe(201);
    expect(res.body.store).toMatchObject({
      onboardingStatus: "paso_1",
      onboardingStep: 1,
    });
  });
});

describe("slugs únicos (criterio 2, decisión 6.a)", () => {
  it("dos tiendas con el mismo nombre reciben slugs distintos", async () => {
    const app = build();
    const first = await createStore(app, await signUp(app, "a@correo.cl"));
    const second = await createStore(app, await signUp(app, "b@correo.cl"));
    expect(first.body.store.slug).toBe("almacen-la-esquina");
    expect(second.body.store.slug).toBe("almacen-la-esquina-2");
  });

  it("creadas en paralelo también obtienen slugs distintos", async () => {
    const app = build();
    const tokens = await Promise.all(
      ["a", "b", "c", "d"].map((name) => signUp(app, `${name}@correo.cl`)),
    );
    const results = await Promise.all(
      tokens.map((token) => createStore(app, token)),
    );
    expect(results.map((res) => res.status)).toEqual([201, 201, 201, 201]);
    const slugs = results.map((res) => res.body.store.slug as string).sort();
    expect(slugs).toEqual([
      "almacen-la-esquina",
      "almacen-la-esquina-2",
      "almacen-la-esquina-3",
      "almacen-la-esquina-4",
    ]);
  });

  it("el mismo usuario con dos POST en paralelo crea una sola tienda", async () => {
    const app = build();
    const token = await signUp(app);
    const results = await Promise.all([
      createStore(app, token),
      createStore(app, token),
    ]);
    expect(results.map((res) => res.status).sort()).toEqual([201, 409]);
    expect(await prisma.store.count()).toBe(1);
    expect(await prisma.subscription.count()).toBe(1);
  });

  it("un nombre que es palabra reservada recibe sufijo", async () => {
    const app = build();
    const res = await createStore(app, await signUp(app), { name: "Admin" });
    expect(res.status).toBe(201);
    expect(res.body.store.slug).toBe("admin-2");
  });

  it("slug-availability: reservado o mal formado 422; propio disponible; ajeno con sugerencia", async () => {
    const app = build();
    const rosa = await signUp(app, "a@correo.cl");
    const otro = await signUp(app, "b@correo.cl");
    await createStore(app, rosa);
    const check = (token: string, slug: string) =>
      request(app)
        .get("/api/v1/stores/slug-availability")
        .query({ slug })
        .set(auth(token));

    const reserved = await check(otro, "admin");
    expect(reserved.status).toBe(422);
    expect(reserved.body.errors).toEqual([
      expect.objectContaining({ path: "slug", code: "reserved" }),
    ]);
    expect((await check(otro, "-Mal_Formado")).status).toBe(422);

    expect((await check(rosa, "almacen-la-esquina")).body).toEqual({
      slug: "almacen-la-esquina",
      available: true,
    });
    expect((await check(otro, "almacen-la-esquina")).body).toEqual({
      slug: "almacen-la-esquina",
      available: false,
      suggestion: "almacen-la-esquina-2",
    });
    expect((await check(otro, "libre")).body).toEqual({
      slug: "libre",
      available: true,
    });
  });
});

describe("onboarding por pasos (criterios 3 y 4, decisiones 3.a y 4.a)", () => {
  it("guarda parcialmente sin avanzar y GET /stores/me devuelve el paso pendiente y los datos", async () => {
    const app = build();
    const token = await signUp(app);
    await createStore(app, token);

    const partial = await step(app, token, 2, {
      primaryColor: "#AA3300",
      complete: false,
    });
    expect(partial.status).toBe(200);
    expect(partial.body.store).toMatchObject({
      primaryColor: "#AA3300",
      onboardingStatus: "paso_2",
      onboardingStep: 2,
    });

    const stepOne = await step(app, token, 1, {
      name: "Almacén Esquina",
      category: "alimentos",
      whatsapp: "+56987654321",
      complete: false,
    });
    expect(stepOne.status).toBe(200);

    const me = await request(app).get("/api/v1/stores/me").set(auth(token));
    expect(me.status).toBe(200);
    expect(me.body.store).toMatchObject({
      name: "Almacén Esquina",
      slug: "almacen-la-esquina",
      category: { code: "alimentos" },
      whatsapp: "+56987654321",
      primaryColor: "#AA3300",
      onboardingStatus: "paso_2",
      onboardingStep: 2,
    });
  });

  it("no se puede saltar pasos, el 3 exige un producto y el 4 un método de pago", async () => {
    const app = build();
    const token = await signUp(app);
    await createStore(app, token);

    const skip = await step(app, token, 4, { paymentMethods: ["efectivo"] });
    expect(skip.status).toBe(409);
    expect(skip.body.detail).toBe("Completa primero el paso 2.");

    expect((await step(app, token, 2, {})).body.store.onboardingStep).toBe(3);

    const noProducts = await step(app, token, 3, {});
    expect(noProducts.status).toBe(409);
    expect(noProducts.body.detail).toBe(
      "Agrega al menos un producto para continuar.",
    );

    expect((await createProduct(app, token)).status).toBe(201);
    expect((await step(app, token, 3, {})).body.store.onboardingStep).toBe(4);

    const noMethods = await step(app, token, 4, { paymentMethods: [] });
    expect(noMethods.status).toBe(422);
    expect(noMethods.body.errors).toEqual([
      expect.objectContaining({ path: "paymentMethods" }),
    ]);

    const bad = await step(app, token, 4, { paymentMethods: ["bitcoin"] });
    expect(bad.status).toBe(422);

    const done = await step(app, token, 4, {
      paymentMethods: ["transferencia", "efectivo", "efectivo"],
    });
    expect(done.status).toBe(200);
    expect(done.body.store).toMatchObject({
      paymentMethods: ["efectivo", "transferencia"],
      onboardingStatus: "completo",
      onboardingStep: null,
      activated: false,
    });

    expect((await step(app, token, 5, {})).status).toBe(422);
  });

  it("activated es verdadero solo al completar con al menos un producto publicado", async () => {
    const app = build();
    const token = await signUp(app);
    await createStore(app, token);
    await step(app, token, 2, {});
    await createProduct(app, token, { published: true });

    const before = await request(app).get("/api/v1/stores/me").set(auth(token));
    expect(before.body.store).toMatchObject({
      products: { total: 1, published: 1 },
      activated: false,
    });

    await step(app, token, 3, {});
    const done = await step(app, token, 4, { paymentMethods: ["a_coordinar"] });
    expect(done.body.store).toMatchObject({
      onboardingStatus: "completo",
      activated: true,
    });
  });
});

describe("alta de productos (criterio 5, decisión 5.a)", () => {
  it("crea producto, inventario y movimiento de stock inicial", async () => {
    const app = build();
    const token = await signUp(app);
    await createStore(app, token);

    const res = await createProduct(app, token, { minimumStock: 2 });
    expect(res.status).toBe(201);
    expect(res.body.product).toMatchObject({
      name: "Marraqueta",
      priceClp: 2500,
      categoryId: null,
      published: false,
      stock: { current: 10, minimum: 2 },
    });

    const inventory = await prisma.inventory.findFirstOrThrow({
      include: { movements: true },
    });
    expect(inventory).toMatchObject({
      productId: res.body.product.id,
      currentStock: 10,
      minimumStock: 2,
    });
    expect(inventory.movements).toEqual([
      expect.objectContaining({
        type: "entrada",
        quantity: 10,
        reason: "Stock inicial",
      }),
    ]);

    const empty = await createProduct(app, token, {
      name: "Hallulla",
      stock: 0,
    });
    expect(empty.status).toBe(201);
    expect(await prisma.inventoryMovement.count()).toBe(1);
  });

  it("sin tienda responde 409 y con datos inválidos 422", async () => {
    const app = build();
    const token = await signUp(app);
    expect((await createProduct(app, token)).status).toBe(409);
    await createStore(app, token);
    const res = await createProduct(app, token, {
      name: "x",
      priceClp: 10.5,
      stock: -1,
    });
    expect(res.status).toBe(422);
    expect(
      res.body.errors.map((error: { path: string }) => error.path).sort(),
    ).toEqual(["name", "priceClp", "stock"]);
  });

  it("respeta el límite del plan gratuito aun con altas en paralelo", async () => {
    const app = build();
    const token = await signUp(app);
    await createStore(app, token);
    const store = await prisma.store.findFirstOrThrow({
      include: { plan: true },
    });
    const limit = store.plan.productLimit ?? 0;
    expect(limit).toBe(100);
    await prisma.product.createMany({
      data: Array.from({ length: limit - 2 }, (_, i) => ({
        storeId: store.id,
        name: `Producto ${i}`,
        priceClp: 1000,
      })),
    });

    const results = await Promise.all(
      Array.from({ length: 5 }, (_, i) =>
        createProduct(app, token, { name: `Paralelo ${i}` }),
      ),
    );
    expect(results.map((res) => res.status).sort()).toEqual([
      201, 201, 409, 409, 409,
    ]);
    const rejected = results.find((res) => res.status === 409);
    expect(rejected?.body.detail).toBe(
      "Llegaste al límite de 100 productos del Plan Gratuito. Cambia de plan para agregar más.",
    );
    expect(await prisma.product.count({ where: { storeId: store.id } })).toBe(
      limit,
    );
  });
});

describe("aislamiento y permisos (criterio 6)", () => {
  it("una categoría de otra tienda responde 404 igual que una inexistente", async () => {
    const app = build();
    const rosa = await signUp(app, "a@correo.cl");
    const otro = await signUp(app, "b@correo.cl");
    await createStore(app, rosa);
    await createStore(app, otro, { name: "Ferretería Don Pepe" });
    const otherStore = await prisma.store.findFirstOrThrow({
      where: { slug: "ferreteria-don-pepe" },
    });
    const foreign = await prisma.category.create({
      data: { storeId: otherStore.id, name: "Herramientas" },
    });

    const res = await createProduct(app, rosa, { categoryId: foreign.id });
    expect(res.status).toBe(404);
    expect(res.body.detail).toBe("No encontramos esa categoría.");
    const missing = await createProduct(app, rosa, { categoryId: 9999 });
    expect(missing.status).toBe(404);
    expect(missing.body.detail).toBe(res.body.detail);
    expect(await prisma.product.count()).toBe(0);
  });

  it("cada usuario ve y modifica solo su tienda", async () => {
    const app = build();
    const rosa = await signUp(app, "a@correo.cl");
    const otro = await signUp(app, "b@correo.cl");
    await createStore(app, rosa);

    expect(
      (await request(app).get("/api/v1/stores/me").set(auth(otro))).status,
    ).toBe(404);
    expect((await step(app, otro, 2, { primaryColor: "#000000" })).status).toBe(
      404,
    );
    const store = await prisma.store.findFirstOrThrow();
    expect(store.primaryColor).toBeNull();
  });

  it("sin sesión responde 401 y admin_plataforma 403", async () => {
    const app = build();
    for (const [method, path] of [
      ["post", "/api/v1/stores"],
      ["get", "/api/v1/stores/me"],
      ["patch", "/api/v1/stores/me/onboarding/1"],
      ["get", "/api/v1/stores/slug-availability?slug=hola"],
      ["post", "/api/v1/products"],
    ] as const) {
      expect(
        (await request(app)[method](path)).status,
        `${method} ${path}`,
      ).toBe(401);
    }

    await prisma.user.create({
      data: {
        name: "Soporte",
        email: "soporte@digitalizatupyme.cl",
        passwordHash: await bcrypt.hash(PASSWORD, 4),
        role: "admin_plataforma",
      },
    });
    const login = await request(app)
      .post("/api/v1/auth/login")
      .send({ email: "soporte@digitalizatupyme.cl", password: PASSWORD });
    const token = login.body.accessToken as string;
    expect((await createStore(app, token)).status).toBe(403);
    expect(
      (await request(app).get("/api/v1/stores/me").set(auth(token))).status,
    ).toBe(403);
    expect((await createProduct(app, token)).status).toBe(403);
  });
});

describe("auditoría y migración (criterio 7)", () => {
  it("audita la creación de la tienda, el alta de producto y el fin del onboarding", async () => {
    const app = build();
    const token = await signUp(app);
    await createStore(app, token);
    await step(app, token, 2, {});
    await createProduct(app, token);
    await step(app, token, 3, {});
    await step(app, token, 4, { paymentMethods: ["efectivo"] });
    await step(app, token, 4, {
      paymentMethods: ["efectivo", "transferencia"],
    });

    expect(await auditActions()).toEqual([
      "auth.registro",
      "store.create",
      "product.create",
      "store.onboarding_complete",
    ]);
    const store = await prisma.store.findFirstOrThrow();
    const entries = await prisma.auditLog.findMany({
      where: { storeId: store.id },
    });
    expect(entries.every((entry) => entry.actorId === store.userId)).toBe(true);
  });

  it("el CHECK de metodos_pago rechaza valores fuera del catálogo", async () => {
    const app = build();
    await createStore(app, await signUp(app));
    await expect(
      prisma.$executeRawUnsafe(
        `UPDATE "tiendas" SET "metodos_pago" = ARRAY['bitcoin']::TEXT[]`,
      ),
    ).rejects.toThrow(/tiendas_metodos_pago_chk/);
    await expect(
      prisma.$executeRawUnsafe(`UPDATE "tiendas" SET "metodos_pago" = NULL`),
    ).rejects.toThrow();
  });
});
